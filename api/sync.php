<?php
// api/sync.php
// GET  -> returns all NON-DELETED assignment records as a JSON array
//         (camelCase keys, matching the app's format)
// POST -> UPSERTS the records in the JSON array sent in the request body
//         (creates new ones, updates existing ones by id) — it never
//         deletes anything. Deletion goes through api/trash.php instead.
//
// IMPORTANT ARCHITECTURE NOTE: earlier versions of this endpoint deleted
// every row and reinserted whatever the browser sent, mirroring the old
// window.storage blob model. That approach is fundamentally incompatible
// with soft delete: a trashed record's deleted_at would get silently wiped
// the next time ANYONE saved an unrelated edit, since the trashed record
// wouldn't be in that browser's in-memory record list. So this endpoint now
// upserts instead — each save only touches the records actually included
// in it, nothing else is affected. Deletion (soft) and restore/purge are
// handled by dedicated, explicit endpoints in api/trash.php.
//
// Role enforcement (see DOCUMENTATION.md for the full picture):
//   - GET:  any logged-in user (IT or HR) may view all non-deleted records.
//   - POST: IT may change anything, or add records.
//           HR may only change the "Employee" section fields (+ Remark) of
//           records — including adding new ones — never laptop/software/
//           offboarding fields, even if their browser sends different
//           values for those. This is enforced below by re-merging HR's
//           submission against the current DB state (or safe defaults for
//           a new record) before writing anything.
//   - Deleting records (soft delete) is IT-only and lives in api/trash.php,
//     not here.

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';
require __DIR__ . '/record_helpers.php';
require __DIR__ . '/notification_helpers.php';

// Fields HR accounts are allowed to change — must match the "Employee"
// section plus the Remark field of the modal in js/modal.js exactly.
const HR_EDITABLE_FIELDS = [
    'employeeId', 'name', 'position', 'level', 'department',
    'reportingManager', 'email', 'phone', 'status', 'dateJoin', 'photo',
    'remark'
];

// Safe defaults for everything HR is NOT allowed to set, used only when
// HR creates a brand new record (an edit to an existing record instead
// keeps that record's real current values for these fields).
const HR_NEW_RECORD_DEFAULTS = [
    'laptopRequired' => true,
    'assetTag' => '',
    'license' => 'Basic',
    'software' => [],
    'prepared' => false,
    'preparedDate' => null,
    'deployed' => false,
    'deployedDate' => null,
    'returned' => false,
    'returnDate' => null,
    'returnCondition' => null,
    'offboardingDone' => false,
];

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

if ($method === 'GET') {
    // Both IT and HR may view records. Soft-deleted (trashed) records are
    // excluded — see api/trash.php to view/manage those.
    require_login();

    $stmt = $pdo->query("SELECT * FROM assignments WHERE deleted_at IS NULL ORDER BY date_join ASC");
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    echo json_encode(array_map('dbRowToRecord', $rows));
    exit;
}

if ($method === 'POST') {
    $user = require_login();

    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode(['error' => 'Expected a JSON array of records']);
        exit;
    }

    if ($user['role'] === 'HR') {
        // Load what's actually in the database right now for any records
        // being edited — this is the source of truth for everything HR is
        // not allowed to touch.
        $ids = array_filter(array_map(fn($r) => $r['id'] ?? null, $input));
        $existingById = [];
        if ($ids) {
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $stmt = $pdo->prepare("SELECT * FROM assignments WHERE id IN ($placeholders)");
            $stmt->execute(array_values($ids));
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $existingById[$row['id']] = dbRowToRecord($row);
            }
        }

        // Rebuild each record starting from a trusted base, then overlay
        // ONLY the HR-editable fields (Employee section + Remark) from
        // what was submitted:
        //   - Editing an existing record: base = that record's real
        //     current DB values, so laptop/offboarding fields can't be
        //     changed no matter what HR's browser sent.
        //   - Creating a new record: base = safe defaults (laptop
        //     required=true, nothing prepared/deployed/returned yet) —
        //     IT fills in the actual laptop details later.
        $sanitized = [];
        foreach ($input as $r) {
            $id = $r['id'] ?? uniqid();
            $base = $existingById[$id] ?? array_merge(HR_NEW_RECORD_DEFAULTS, ['id' => $id]);
            $merged = $base;
            foreach (HR_EDITABLE_FIELDS as $field) {
                if (array_key_exists($field, $r)) {
                    $merged[$field] = $r[$field];
                }
            }
            $sanitized[] = $merged;
        }
        $input = $sanitized;
    }
    // IT: no restrictions — $input is used as submitted.

    // Snapshot deployed/returned BEFORE the upsert, so we can tell after
    // the fact whether this save is what actually flipped either one —
    // that's the moment "Laptop Assignment" / "Laptop Returned"
    // notifications should fire, not just "software checked/whatever
    // fields happened to be in this save."
    $priorState = [];
    $priorIds = array_filter(array_map(fn($r) => $r['id'] ?? null, $input));
    if ($priorIds) {
        $placeholders = implode(',', array_fill(0, count($priorIds), '?'));
        $stmt = $pdo->prepare("SELECT id, deployed, returned FROM assignments WHERE id IN ($placeholders)");
        $stmt->execute(array_values($priorIds));
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $priorState[$row['id']] = ['deployed' => (bool) $row['deployed'], 'returned' => (bool) $row['returned']];
        }
    }

    $pdo->beginTransaction();
    try {
        $upsert = $pdo->prepare("
            INSERT INTO assignments
                (id, date_join, employee_id, name, position, level, department, reporting_manager,
                 email, phone, status, laptop_required, asset_tag, license, software,
                 prepared, prepared_date, deployed, deployed_date, returned, return_date,
                 return_condition, offboarding_done, remark, photo)
            VALUES
                (:id, :date_join, :employee_id, :name, :position, :level, :department, :reporting_manager,
                 :email, :phone, :status, :laptop_required, :asset_tag, :license, :software,
                 :prepared, :prepared_date, :deployed, :deployed_date, :returned, :return_date,
                 :return_condition, :offboarding_done, :remark, :photo)
            ON DUPLICATE KEY UPDATE
                date_join = VALUES(date_join),
                employee_id = VALUES(employee_id),
                name = VALUES(name),
                position = VALUES(position),
                level = VALUES(level),
                department = VALUES(department),
                reporting_manager = VALUES(reporting_manager),
                email = VALUES(email),
                phone = VALUES(phone),
                status = VALUES(status),
                laptop_required = VALUES(laptop_required),
                asset_tag = VALUES(asset_tag),
                license = VALUES(license),
                software = VALUES(software),
                prepared = VALUES(prepared),
                prepared_date = VALUES(prepared_date),
                deployed = VALUES(deployed),
                deployed_date = VALUES(deployed_date),
                returned = VALUES(returned),
                return_date = VALUES(return_date),
                return_condition = VALUES(return_condition),
                offboarding_done = VALUES(offboarding_done),
                remark = VALUES(remark),
                photo = VALUES(photo)
        ");
        foreach ($input as $r) {
            $upsert->execute(recordToDbParams($r));
        }
        $pdo->commit();
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => 'Save failed: ' . $e->getMessage()]);
        exit;
    }

    // Notifications AFTER commit — only for transitions (false -> true),
    // not just "this field happens to be true in the submitted record."
    // A brand new record (no entry in $priorState) is never treated as a
    // "return," but CAN be treated as an "assignment" if it's created
    // already deployed (e.g. via CSV import) — same "the state actually
    // changed to true" rule either way.
    foreach ($input as $r) {
        $id = $r['id'] ?? null;
        if (!$id) continue;
        $wasDeployed = $priorState[$id]['deployed'] ?? false;
        $wasReturned = $priorState[$id]['returned'] ?? false;
        $nowDeployed = !empty($r['deployed']);
        $nowReturned = !empty($r['returned']);
        $name = $r['name'] ?? 'Unnamed';
        $assetTag = $r['assetTag'] ?? '';

        if ($nowDeployed && !$wasDeployed && $assetTag !== '') {
            insertNotification($pdo, 'laptop_assigned', 'Laptop assigned', "{$assetTag} assigned to {$name}.", 'assignment', $id);
        }
        if ($nowReturned && !$wasReturned) {
            insertNotification($pdo, 'laptop_returned', 'Laptop returned', ($assetTag !== '' ? "{$assetTag} r" : 'A laptop was r') . "eturned by {$name}.", 'assignment', $id);
        }
    }

    echo json_encode(['ok' => true, 'count' => count($input)]);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
