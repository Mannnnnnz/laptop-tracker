<?php
// api/seed_users.php
//
// RUN THIS ONCE by opening it in your browser:
//   http://localhost/laptop-tracker/api/seed_users.php
//
// It creates two default accounts so you can log in immediately.
// DELETE THIS FILE after running it once — leaving it on a live server
// lets anyone reset these accounts' passwords back to the defaults below.

require __DIR__ . '/db_config.php';

try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    die('Database connection failed: ' . $e->getMessage());
}

$defaultUsers = [
    ['username' => 'it_admin', 'password' => 'abc123', 'name' => 'IT Administrator', 'role' => 'IT'],
    ['username' => 'hr_admin', 'password' => 'abc123', 'name' => 'HR Administrator', 'role' => 'HR'],
];

$insert = $pdo->prepare("
    INSERT INTO users (username, password_hash, name, role)
    VALUES (:username, :password_hash, :name, :role)
    ON DUPLICATE KEY UPDATE
        password_hash = VALUES(password_hash),
        name = VALUES(name),
        role = VALUES(role)
");

foreach ($defaultUsers as $u) {
    $insert->execute([
        ':username' => $u['username'],
        ':password_hash' => password_hash($u['password'], PASSWORD_DEFAULT),
        ':name' => $u['name'],
        ':role' => $u['role'],
    ]);
}

echo "<h2>Done — accounts created/updated:</h2><ul style='font-family:monospace;'>";
foreach ($defaultUsers as $u) {
    echo "<li><b>{$u['username']}</b> / {$u['password']} — role: {$u['role']}</li>";
}
echo "</ul><p style='color:red;font-weight:bold;'>Now delete api/seed_users.php. "
   . "Anyone who can reach this URL can reset these passwords back to the defaults above.</p>";
