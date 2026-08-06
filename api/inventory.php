<?php
// api/inventory.php
// The "Laptop Available" pool — IT only, same as every other laptop-
// related field in this app (HR is restricted to Employee section + Remark
// everywhere else, so this follows that same line).
//
// GET    -> list all inventory items, Available first, then by asset_tag
// POST   -> add a new item: { assetTag, model, license, conditionNote, sourceNote }
// PUT    -> update an item: { id, assetTag, model, license, conditionNote, status, sourceNote }
// DELETE -> remove an item: { id }

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';
require __DIR__ . '/notification_helpers.php';

require_role('IT');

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
$validLicenses = ['Basic', 'Standard'];
$validConditions = ['Good', 'Minor issues', 'Damaged'];
$validStatuses = ['Available', 'Assigned'];

function inventoryRowToItem($row) {
    return [
        'id' => (int) $row['id'],
        'assetTag' => $row['asset_tag'],
        'model' => $row['model'],
        'license' => $row['license'],
        'conditionNote' => $row['condition_note'],
        'warrantyExpiry' => $row['warranty_expiry'],
        'status' => $row['status'],
        'sourceNote' => $row['source_note'],
        'addedAt' => $row['added_at'],
    ];
}

if ($method === 'GET') {
    $stmt = $pdo->query("
        SELECT * FROM laptop_inventory
        ORDER BY (status = 'Available') DESC, asset_tag ASC
    ");
    echo json_encode(array_map('inventoryRowToItem', $stmt->fetchAll(PDO::FETCH_ASSOC)));
    exit;
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $assetTag = trim($input['assetTag'] ?? '');
    $model = trim($input['model'] ?? '');
    $license = in_array($input['license'] ?? '', $validLicenses, true) ? $input['license'] : 'Basic';
    $conditionNote = in_array($input['conditionNote'] ?? '', $validConditions, true) ? $input['conditionNote'] : 'Good';
    $sourceNote = trim($input['sourceNote'] ?? '');
    $warrantyExpiry = trim($input['warrantyExpiry'] ?? '') ?: null;

    if ($assetTag === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Asset tag is required.']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("
            INSERT INTO laptop_inventory (asset_tag, model, license, condition_note, warranty_expiry, status, source_note)
            VALUES (:asset_tag, :model, :license, :condition_note, :warranty_expiry, 'Available', :source_note)
        ");
        $stmt->execute([
            ':asset_tag' => $assetTag,
            ':model' => $model,
            ':license' => $license,
            ':condition_note' => $conditionNote,
            ':warranty_expiry' => $warrantyExpiry,
            ':source_note' => $sourceNote,
        ]);
    } catch (PDOException $e) {
        // Most likely cause: asset_tag UNIQUE constraint.
        http_response_code(409);
        echo json_encode(['error' => 'That asset tag is already in the pool.']);
        exit;
    }

    $newId = $pdo->lastInsertId();
    insertNotification($pdo, 'new_asset', 'New laptop added', "{$assetTag} was successfully added into inventory.", 'inventory', (string) $newId);

    echo json_encode(['ok' => true, 'id' => $newId]);
    exit;
}

if ($method === 'PUT') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = $input['id'] ?? null;
    if (!$id) {
        http_response_code(400);
        echo json_encode(['error' => 'id is required.']);
        exit;
    }

    $assetTag = trim($input['assetTag'] ?? '');
    $model = trim($input['model'] ?? '');
    $license = in_array($input['license'] ?? '', $validLicenses, true) ? $input['license'] : 'Basic';
    $conditionNote = in_array($input['conditionNote'] ?? '', $validConditions, true) ? $input['conditionNote'] : 'Good';
    $status = in_array($input['status'] ?? '', $validStatuses, true) ? $input['status'] : 'Available';
    $sourceNote = trim($input['sourceNote'] ?? '');
    $warrantyExpiry = trim($input['warrantyExpiry'] ?? '') ?: null;

    if ($assetTag === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Asset tag is required.']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("
            UPDATE laptop_inventory
            SET asset_tag = :asset_tag, model = :model, license = :license,
                condition_note = :condition_note, warranty_expiry = :warranty_expiry,
                status = :status, source_note = :source_note
            WHERE id = :id
        ");
        $stmt->execute([
            ':asset_tag' => $assetTag,
            ':model' => $model,
            ':license' => $license,
            ':condition_note' => $conditionNote,
            ':warranty_expiry' => $warrantyExpiry,
            ':status' => $status,
            ':source_note' => $sourceNote,
            ':id' => $id,
        ]);
    } catch (PDOException $e) {
        http_response_code(409);
        echo json_encode(['error' => 'That asset tag is already used by another pool item.']);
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
    $stmt = $pdo->prepare("DELETE FROM laptop_inventory WHERE id = :id");
    $stmt->execute([':id' => $id]);
    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
