<?php
// api/login.php
// POST { username, password } -> starts a session on success.

header('Content-Type: application/json');
require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';

start_session_safe();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);

// json_decode failed (e.g. malformed JSON, or no body at all)
if ($input === null) {
    http_response_code(400);
    echo json_encode(['error' => 'Malformed request.']);
    exit;
}

$username = trim($input['username'] ?? '');
$password = $input['password'] ?? '';

// --- Validation: check the shape of the input before touching the database ---
$errors = [];

if ($username === '') {
    $errors[] = 'Username is required.';
} elseif (mb_strlen($username) < 3 || mb_strlen($username) > 50) {
    $errors[] = 'Username must be between 3 and 50 characters.';
} elseif (!preg_match('/^[a-zA-Z0-9_.]+$/', $username)) {
    $errors[] = 'Username can only contain letters, numbers, underscores, and dots.';
}

if ($password === '') {
    $errors[] = 'Password is required.';
} elseif (mb_strlen($password) < 6) {
    $errors[] = 'Password must be at least 6 characters.';
} elseif (mb_strlen($password) > 200) {
    // Reject absurdly long input outright rather than hashing it —
    // cheap guard against deliberately oversized payloads.
    $errors[] = 'Password is too long.';
}

if (!empty($errors)) {
    http_response_code(400);
    echo json_encode(['error' => implode(' ', $errors)]);
    exit;
}
// --- End validation ---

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

$stmt = $pdo->prepare("SELECT * FROM users WHERE username = :username LIMIT 1");
$stmt->execute([':username' => $username]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

// Always run password_verify even if no user was found, so login timing
// doesn't leak whether a username exists.
$hashToCheck = $user['password_hash'] ?? '$2y$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva';
$valid = password_verify($password, $hashToCheck);

if (!$user || !$valid) {
    http_response_code(401);
    echo json_encode(['error' => 'Invalid username or password']);
    exit;
}

// Regenerate the session ID on login to prevent session fixation.
session_regenerate_id(true);

$_SESSION['user_id'] = $user['id'];
$_SESSION['username'] = $user['username'];
$_SESSION['name'] = $user['name'];
$_SESSION['role'] = $user['role'];

echo json_encode([
    'ok' => true,
    'user' => [
        'id' => $user['id'],
        'username' => $user['username'],
        'name' => $user['name'],
        'role' => $user['role'],
    ]
]);
