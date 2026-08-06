<?php
// api/trash.php
// All actions here are IT-only — HR cannot delete, restore, or purge.
//
// GET                              -> list soft-deleted records
// POST { id, action: 'trash' }     -> soft-delete a record (sets deleted_at)
// POST { id, action: 'restore' }   -> restore a soft-deleted record
// POST { id, action: 'purge' }     -> PERMANENTLY delete a record
//                                      (only allowed if it's already trashed
//                                      — you can't purge a live record by
//                                      accident through this endpoint)

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';
require __DIR__ . '/record_helpers.php';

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

if ($method === 'GET') {
    $stmt = $pdo->query("SELECT * FROM assignments WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC");
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    echo json_encode(array_map('dbRowToRecord', $rows));
    exit;
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = $input['id'] ?? null;
    $action = $input['action'] ?? null;

    if (!$id || !in_array($action, ['trash', 'restore', 'purge'], true)) {
        http_response_code(400);
        echo json_encode(['error' => 'id and a valid action (trash/restore/purge) are required.']);
        exit;
    }

    if ($action === 'trash') {
        $stmt = $pdo->prepare("UPDATE assignments SET deleted_at = NOW() WHERE id = :id AND deleted_at IS NULL");
        $stmt->execute([':id' => $id]);
        echo json_encode(['ok' => true, 'affected' => $stmt->rowCount()]);
        exit;
    }

    if ($action === 'restore') {
        $stmt = $pdo->prepare("UPDATE assignments SET deleted_at = NULL WHERE id = :id AND deleted_at IS NOT NULL");
        $stmt->execute([':id' => $id]);
        echo json_encode(['ok' => true, 'affected' => $stmt->rowCount()]);
        exit;
    }

    if ($action === 'purge') {
        // Deliberately restricted to rows already in the trash — this
        // endpoint can never be used to hard-delete a live record.
        $stmt = $pdo->prepare("DELETE FROM assignments WHERE id = :id AND deleted_at IS NOT NULL");
        $stmt->execute([':id' => $id]);
        echo json_encode(['ok' => true, 'affected' => $stmt->rowCount()]);
        exit;
    }
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
