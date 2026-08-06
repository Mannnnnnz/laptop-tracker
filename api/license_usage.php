<?php
// api/license_usage.php
// Reserves or releases individual license "seats," called from
// js/modal.js around saving an assignment record — NOT from api/sync.php
// itself, since sync.php only knows about assignments.software (a plain
// JSON array of strings, e.g. ["Autocad","SAP"]), not license quantities.
//
// WHY THE MATCH IS BY NAME, NOT A FOREIGN KEY: assignments.software is a
// free-text-ish checkbox list (SOFTWARE_OPTIONS in js/state.js), and
// software_licenses is a separate table (added in migration_v6.sql,
// deliberately not touching the assignments table's structure). The two
// are joined here by a case-insensitive, trimmed name match — same
// "loose join, not a strict FK" pattern already used for the Org Chart's
// staff-to-department matching (see api/org_chart.php's header comment).
// A software item with no matching software_licenses row is simply not
// tracked (no-op, not an error) — this keeps the feature additive: adding
// license tracking for SOME software doesn't break assignment saving for
// software that isn't tracked yet.
//
// POST { action: 'reserve', names: [...] } -> attempts to deduct one seat
//   per name. ALL-OR-NOTHING: if ANY tracked name in the batch has no
//   available seats, the entire batch is rejected (nothing is deducted)
//   and the response lists which name(s) are out — this is what actually
//   enforces "prevent assignment when no license is available" from the
//   proposal, rather than silently over-allocating.
// POST { action: 'release', names: [...] } -> restores one seat per name
//   (floored at 0, always succeeds).
//
// CONCURRENCY NOTE: each reserve/release runs inside a transaction with
// `SELECT ... FOR UPDATE` row locks, so two people saving at the same
// moment can't both grab the last seat. It is NOT atomic with the
// assignment save itself (a separate call to api/sync.php) — if the
// browser's later saveRecords() call fails after a successful reserve,
// js/modal.js compensates by calling release for the same names. See
// DOCUMENTATION.md's Software License Management section for the full
// sequencing and its limits.

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';
require __DIR__ . '/notification_helpers.php';

require_login(); // both IT and HR can trigger this — either role can add/edit assignments

// Mirrors api/licenses.php's LOW_STOCK_THRESHOLD — kept as a separate
// constant since this file doesn't include licenses.php (it only needs
// the number, not the whole CRUD endpoint). Keep these two in sync if
// you change one.
const LOW_STOCK_THRESHOLD = 2;

try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database connection failed: ' . $e->getMessage()]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
$action = $input['action'] ?? null;
$names = array_filter(array_map('trim', $input['names'] ?? []));

if (!in_array($action, ['reserve', 'release'], true) || !$names) {
    http_response_code(400);
    echo json_encode(['error' => 'action ("reserve"/"release") and a non-empty names array are required.']);
    exit;
}

if ($action === 'reserve') {
    $pdo->beginTransaction();
    try {
        $shortfalls = [];
        $matchedRows = [];

        // Lock every matched row up front so a concurrent request can't
        // slip in between the check and the update.
        foreach ($names as $name) {
            $stmt = $pdo->prepare("SELECT * FROM software_licenses WHERE LOWER(name) = LOWER(:name) FOR UPDATE");
            $stmt->execute([':name' => $name]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row) continue; // not a tracked license — no-op, see header comment

            $available = (int) $row['total_quantity'] - (int) $row['assigned_quantity'];
            if ($available <= 0) {
                $shortfalls[] = $row['name'];
            } else {
                $matchedRows[] = $row;
            }
        }

        if ($shortfalls) {
            $pdo->rollBack();
            http_response_code(409);
            echo json_encode([
                'error' => 'No available seats for: ' . implode(', ', array_unique($shortfalls)),
                'shortfalls' => array_values(array_unique($shortfalls)),
            ]);
            exit;
        }

        $update = $pdo->prepare("UPDATE software_licenses SET assigned_quantity = assigned_quantity + 1 WHERE id = :id");
        foreach ($matchedRows as $row) {
            $update->execute([':id' => $row['id']]);
        }

        $pdo->commit();

        // Post-commit: check whether any reserved license just crossed
        // into "low" territory and notify if so. Dedup window (24h) keeps
        // this from firing on every single reservation while a license
        // sits at 1-2 remaining seats.
        foreach ($matchedRows as $row) {
            $availableNow = (int) $row['total_quantity'] - ((int) $row['assigned_quantity'] + 1);
            if ($availableNow <= LOW_STOCK_THRESHOLD) {
                $status = $availableNow <= 0 ? 'no seats left' : "only {$availableNow} seat(s) left";
                insertNotification(
                    $pdo, 'low_license', 'Low software license',
                    "{$row['name']} has {$status}.",
                    'license', (string) $row['id'], 1440
                );
            }
        }

        echo json_encode(['ok' => true, 'reserved' => array_map(fn($r) => $r['name'], $matchedRows)]);
        exit;
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => 'Could not reserve license seats: ' . $e->getMessage()]);
        exit;
    }
}

if ($action === 'release') {
    $pdo->beginTransaction();
    try {
        $released = [];
        foreach ($names as $name) {
            $stmt = $pdo->prepare("SELECT id, name FROM software_licenses WHERE LOWER(name) = LOWER(:name) FOR UPDATE");
            $stmt->execute([':name' => $name]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row) continue; // not tracked — no-op

            $update = $pdo->prepare("UPDATE software_licenses SET assigned_quantity = GREATEST(0, assigned_quantity - 1) WHERE id = :id");
            $update->execute([':id' => $row['id']]);
            $released[] = $row['name'];
        }
        $pdo->commit();
        echo json_encode(['ok' => true, 'released' => $released]);
        exit;
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => 'Could not release license seats: ' . $e->getMessage()]);
        exit;
    }
}
