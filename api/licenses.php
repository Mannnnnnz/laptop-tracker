<?php
// api/licenses.php
// CRUD for software license pools. Actual seat assignment/release (the
// "deduct one available license when assigned" behavior) is handled by
// api/license_usage.php, not here — this endpoint only manages the pool
// definitions (name, version, type, total quantity).
//
// GET    -> any logged-in user (IT or HR) — list all licenses with a
//           computed `available` count and `status` (OK/Low/None).
// POST   -> IT only — add a new license: { name, version, licenseType, totalQuantity }
// PUT    -> IT only — edit a license: { id, name, version, licenseType, totalQuantity }
//           (rejected if totalQuantity would drop below the current
//           assigned_quantity — reduce assignments first)
// DELETE -> IT only — remove a license: { id }
//           (rejected if assigned_quantity > 0 — unassign everyone first,
//           same "deletion never silently orphans data" principle as the
//           rest of this app)

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';

// A license shows as "Low" once its available count drops to this many
// seats or fewer (but still above zero). Purely a display hint for now —
// wiring this into the Notification Center (when that's built) is the
// natural next step.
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

$method = $_SERVER['REQUEST_METHOD'];
$validTypes = ['Perpetual', 'Subscription', 'Volume', 'Trial'];

function licenseRowToItem($row) {
    $total = (int) $row['total_quantity'];
    $assigned = (int) $row['assigned_quantity'];
    $available = max(0, $total - $assigned);
    $status = $available <= 0 ? 'None' : ($available <= LOW_STOCK_THRESHOLD ? 'Low' : 'OK');
    return [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'version' => $row['version'],
        'licenseType' => $row['license_type'],
        'totalQuantity' => $total,
        'assignedQuantity' => $assigned,
        'available' => $available,
        'status' => $status,
    ];
}

if ($method === 'GET') {
    require_login();
    $stmt = $pdo->query("SELECT * FROM software_licenses ORDER BY name ASC");
    echo json_encode(array_map('licenseRowToItem', $stmt->fetchAll(PDO::FETCH_ASSOC)));
    exit;
}

// Everything below changes the license pool — IT only, same line as
// Trash, the Laptop Pool, and the Org Chart's structure edits.
require_role('IT');

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $name = trim($input['name'] ?? '');
    $version = trim($input['version'] ?? '');
    $licenseType = in_array($input['licenseType'] ?? '', $validTypes, true) ? $input['licenseType'] : 'Perpetual';
    $totalQuantity = max(0, (int) ($input['totalQuantity'] ?? 0));

    if ($name === '') {
        http_response_code(400);
        echo json_encode(['error' => 'License name is required.']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("
            INSERT INTO software_licenses (name, version, license_type, total_quantity, assigned_quantity)
            VALUES (:name, :version, :license_type, :total_quantity, 0)
        ");
        $stmt->execute([
            ':name' => $name,
            ':version' => $version ?: null,
            ':license_type' => $licenseType,
            ':total_quantity' => $totalQuantity,
        ]);
    } catch (PDOException $e) {
        http_response_code(409);
        echo json_encode(['error' => 'A license with that name already exists.']);
        exit;
    }

    echo json_encode(['ok' => true, 'id' => $pdo->lastInsertId()]);
    exit;
}

if ($method === 'PUT') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = $input['id'] ?? null;
    $name = trim($input['name'] ?? '');
    $version = trim($input['version'] ?? '');
    $licenseType = in_array($input['licenseType'] ?? '', $validTypes, true) ? $input['licenseType'] : 'Perpetual';
    $totalQuantity = max(0, (int) ($input['totalQuantity'] ?? 0));

    if (!$id || $name === '') {
        http_response_code(400);
        echo json_encode(['error' => 'id and name are required.']);
        exit;
    }

    $check = $pdo->prepare("SELECT assigned_quantity FROM software_licenses WHERE id = :id");
    $check->execute([':id' => $id]);
    $row = $check->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        http_response_code(404);
        echo json_encode(['error' => 'License not found.']);
        exit;
    }
    if ($totalQuantity < (int) $row['assigned_quantity']) {
        http_response_code(400);
        echo json_encode(['error' => "Can't set total below the currently assigned count ({$row['assigned_quantity']}). Unassign some seats first, or raise the total instead."]);
        exit;
    }

    try {
        $stmt = $pdo->prepare("
            UPDATE software_licenses
            SET name = :name, version = :version, license_type = :license_type, total_quantity = :total_quantity
            WHERE id = :id
        ");
        $stmt->execute([
            ':name' => $name,
            ':version' => $version ?: null,
            ':license_type' => $licenseType,
            ':total_quantity' => $totalQuantity,
            ':id' => $id,
        ]);
    } catch (PDOException $e) {
        http_response_code(409);
        echo json_encode(['error' => 'A license with that name already exists.']);
        exit;
    }

    echo json_encode(['ok' => true]);
    exit;
}

if ($method === 'DELETE') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = $input['id'] ?? null;
    if (!$id) {
        http_response_code(400);
        echo json_encode(['error' => 'id is required.']);
        exit;
    }

    $check = $pdo->prepare("SELECT assigned_quantity, name FROM software_licenses WHERE id = :id");
    $check->execute([':id' => $id]);
    $row = $check->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        http_response_code(404);
        echo json_encode(['error' => 'License not found.']);
        exit;
    }
    if ((int) $row['assigned_quantity'] > 0) {
        http_response_code(409);
        echo json_encode(['error' => "{$row['name']} still has {$row['assigned_quantity']} seat(s) assigned — unassign it from those employees first."]);
        exit;
    }

    $stmt = $pdo->prepare("DELETE FROM software_licenses WHERE id = :id");
    $stmt->execute([':id' => $id]);
    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
