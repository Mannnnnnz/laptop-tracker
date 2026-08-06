<?php
// api/session.php
// GET -> returns the current logged-in user as JSON, or 401 if not logged in.
// The frontend calls this on every page load to decide: show login page,
// or show the tracker (and which buttons to show based on role).

header('Content-Type: application/json');
require __DIR__ . '/session_helpers.php';

$user = current_user();
if (!$user) {
    http_response_code(401);
    echo json_encode(['error' => 'Not logged in']);
    exit;
}

echo json_encode($user);
