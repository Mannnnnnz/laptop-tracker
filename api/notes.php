<?php
// api/notes.php
// Manual "Needs attention" notes — separate from the auto-generated
// attention items in render.js. Both IT and HR may add/edit/delete these;
// they're general operational notes (e.g. "waiting on procurement"), not
// employee data, so they aren't subject to the IT/HR field restrictions
// that apply to api/sync.php.
//
// GET    -> list all notes, newest first
// POST   -> create a note: { message, severity }
// PUT    -> update a note: { id, message, severity }
// DELETE -> remove a note: { id }

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';

$user = require_login(); // any logged-in user (IT or HR)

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
$validSeverities = ['Low', 'Medium', 'High'];

if ($method === 'GET') {
    $stmt = $pdo->query("SELECT * FROM attention_notes ORDER BY created_at DESC");
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $message = trim($input['message'] ?? '');
    $severity = $input['severity'] ?? 'Medium';

    if ($message === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Note message is required.']);
        exit;
    }
    if (!in_array($severity, $validSeverities, true)) {
        $severity = 'Medium';
    }

    $stmt = $pdo->prepare("INSERT INTO attention_notes (message, severity, created_by) VALUES (:message, :severity, :created_by)");
    $stmt->execute([
        ':message' => $message,
        ':severity' => $severity,
        ':created_by' => $user['name'],
    ]);
    echo json_encode(['ok' => true, 'id' => $pdo->lastInsertId()]);
    exit;
}

if ($method === 'PUT') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = $input['id'] ?? null;
    $message = trim($input['message'] ?? '');
    $severity = $input['severity'] ?? 'Medium';

    if (!$id || $message === '') {
        http_response_code(400);
        echo json_encode(['error' => 'id and message are required.']);
        exit;
    }
    if (!in_array($severity, $validSeverities, true)) {
        $severity = 'Medium';
    }

    $stmt = $pdo->prepare("UPDATE attention_notes SET message = :message, severity = :severity WHERE id = :id");
    $stmt->execute([':message' => $message, ':severity' => $severity, ':id' => $id]);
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
    $stmt = $pdo->prepare("DELETE FROM attention_notes WHERE id = :id");
    $stmt->execute([':id' => $id]);
    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
