<?php
// api/maintenance.php
// CRUD for laptop maintenance records. Identified by asset_tag (free
// text) rather than a foreign key — see migration_v7.sql's header comment
// for why: a maintenance record should outlive whatever assignment or
// pool status the laptop currently has.
//
// GET    -> any logged-in user (IT or HR) — all records, or filtered to
//           one laptop via ?assetTag=... (used by the timeline view).
// POST   -> IT only — add a record.
// PUT    -> IT only — edit a record.
// DELETE -> IT only — remove a record.

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';
require __DIR__ . '/notification_helpers.php';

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
$validTypes = ['Hardware Repair', 'Software Repair', 'Hardware Upgrade', 'Preventive Maintenance', 'Cleaning', 'Operating System Installation', 'Others'];
$validStatuses = ['Pending', 'In Progress', 'Completed', 'Cancelled'];

function maintenanceRowToRecord($row) {
    return [
        'id' => (int) $row['id'],
        'assetTag' => $row['asset_tag'],
        'maintenanceDate' => $row['maintenance_date'],
        'maintenanceType' => $row['maintenance_type'],
        'description' => $row['description'],
        'technician' => $row['technician'],
        'cost' => $row['cost'] !== null ? (float) $row['cost'] : null,
        'status' => $row['status'],
        'attachment' => $row['attachment'],
        'notes' => $row['notes'],
        'createdAt' => $row['created_at'],
    ];
}

if ($method === 'GET') {
    require_login();
    $assetTag = $_GET['assetTag'] ?? null;
    if ($assetTag !== null && $assetTag !== '') {
        $stmt = $pdo->prepare("SELECT * FROM maintenance_records WHERE asset_tag = :asset_tag ORDER BY maintenance_date DESC, id DESC");
        $stmt->execute([':asset_tag' => $assetTag]);
    } else {
        $stmt = $pdo->query("SELECT * FROM maintenance_records ORDER BY maintenance_date DESC, id DESC");
    }
    echo json_encode(array_map('maintenanceRowToRecord', $stmt->fetchAll(PDO::FETCH_ASSOC)));
    exit;
}

// Writes are IT only — maintenance is a laptop/asset field, same line as
// every other laptop-related feature (Trash, Laptop Pool, Org Chart
// structure, License pool edits).
require_role('IT');

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $assetTag = trim($input['assetTag'] ?? '');
    $maintenanceDate = trim($input['maintenanceDate'] ?? '');
    $maintenanceType = in_array($input['maintenanceType'] ?? '', $validTypes, true) ? $input['maintenanceType'] : 'Others';
    $status = in_array($input['status'] ?? '', $validStatuses, true) ? $input['status'] : 'Pending';

    if ($assetTag === '' || $maintenanceDate === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Asset tag and maintenance date are required.']);
        exit;
    }

    $stmt = $pdo->prepare("
        INSERT INTO maintenance_records
            (asset_tag, maintenance_date, maintenance_type, description, technician, cost, status, attachment, notes)
        VALUES
            (:asset_tag, :maintenance_date, :maintenance_type, :description, :technician, :cost, :status, :attachment, :notes)
    ");
    $stmt->execute([
        ':asset_tag' => $assetTag,
        ':maintenance_date' => $maintenanceDate,
        ':maintenance_type' => $maintenanceType,
        ':description' => trim($input['description'] ?? '') ?: null,
        ':technician' => trim($input['technician'] ?? '') ?: null,
        ':cost' => ($input['cost'] ?? '') !== '' ? (float) $input['cost'] : null,
        ':status' => $status,
        ':attachment' => $input['attachment'] ?? null,
        ':notes' => trim($input['notes'] ?? '') ?: null,
    ]);
    echo json_encode(['ok' => true, 'id' => $pdo->lastInsertId()]);
    exit;
}

if ($method === 'PUT') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = $input['id'] ?? null;
    $assetTag = trim($input['assetTag'] ?? '');
    $maintenanceDate = trim($input['maintenanceDate'] ?? '');
    $maintenanceType = in_array($input['maintenanceType'] ?? '', $validTypes, true) ? $input['maintenanceType'] : 'Others';
    $status = in_array($input['status'] ?? '', $validStatuses, true) ? $input['status'] : 'Pending';

    if (!$id || $assetTag === '' || $maintenanceDate === '') {
        http_response_code(400);
        echo json_encode(['error' => 'id, asset tag, and maintenance date are required.']);
        exit;
    }

    $priorStmt = $pdo->prepare("SELECT status FROM maintenance_records WHERE id = :id");
    $priorStmt->execute([':id' => $id]);
    $priorRow = $priorStmt->fetch(PDO::FETCH_ASSOC);
    $wasCompleted = $priorRow && $priorRow['status'] === 'Completed';

    $stmt = $pdo->prepare("
        UPDATE maintenance_records SET
            asset_tag = :asset_tag, maintenance_date = :maintenance_date, maintenance_type = :maintenance_type,
            description = :description, technician = :technician, cost = :cost, status = :status,
            attachment = :attachment, notes = :notes
        WHERE id = :id
    ");
    $stmt->execute([
        ':asset_tag' => $assetTag,
        ':maintenance_date' => $maintenanceDate,
        ':maintenance_type' => $maintenanceType,
        ':description' => trim($input['description'] ?? '') ?: null,
        ':technician' => trim($input['technician'] ?? '') ?: null,
        ':cost' => ($input['cost'] ?? '') !== '' ? (float) $input['cost'] : null,
        ':status' => $status,
        ':attachment' => $input['attachment'] ?? null,
        ':notes' => trim($input['notes'] ?? '') ?: null,
        ':id' => $id,
    ]);

    if ($status === 'Completed' && !$wasCompleted) {
        insertNotification($pdo, 'maintenance_completed', 'Maintenance completed', "{$assetTag} — {$maintenanceType} has been completed.", 'maintenance', (string) $id);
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
    $stmt = $pdo->prepare("DELETE FROM maintenance_records WHERE id = :id");
    $stmt->execute([':id' => $id]);
    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
