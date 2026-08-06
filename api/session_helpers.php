<?php
// api/session_helpers.php
// Shared helpers for session handling and role checks.
// Include this at the top of any endpoint that needs to know who's logged in.

function start_session_safe() {
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
}

function current_user() {
    start_session_safe();
    if (!isset($_SESSION['user_id'])) return null;
    return [
        'id' => $_SESSION['user_id'],
        'username' => $_SESSION['username'],
        'name' => $_SESSION['name'],
        'role' => $_SESSION['role'],
    ];
}

// Call this at the top of an endpoint that any logged-in user may use.
// Stops execution with a 401 if nobody is logged in.
function require_login() {
    $user = current_user();
    if (!$user) {
        http_response_code(401);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Not logged in']);
        exit;
    }
    return $user;
}

// Call this at the top of an endpoint that only a specific role may use.
// Stops execution with a 403 if the logged-in user has a different role.
function require_role($role) {
    $user = require_login();
    if ($user['role'] !== $role) {
        http_response_code(403);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'You do not have permission to do that']);
        exit;
    }
    return $user;
}
