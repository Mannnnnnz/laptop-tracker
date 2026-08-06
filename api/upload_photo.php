<?php
// api/upload_photo.php
// POST (multipart/form-data, field name "photo") -> saves the image into
// the upload/ folder with a random filename and returns that filename.
//
// The frontend (js/modal.js) resizes photos to 160×160 client-side before
// sending them here, so files should always be small — but this endpoint
// re-validates independently since client-side checks can be bypassed.
//
// Available to both IT and HR: photo is part of the "Employee" section,
// which both roles are allowed to set (see api/sync.php's HR_EDITABLE_FIELDS).

header('Content-Type: application/json');
require __DIR__ . '/session_helpers.php';

require_login();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

if (!isset($_FILES['photo']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) {
    http_response_code(400);
    echo json_encode(['error' => 'No photo was uploaded, or the upload failed.']);
    exit;
}

// 2MB is generous headroom — the client resizes to 160×160 first, so a
// legitimate upload should be well under this.
if ($_FILES['photo']['size'] > 2 * 1024 * 1024) {
    http_response_code(400);
    echo json_encode(['error' => 'Photo is too large (max 2MB).']);
    exit;
}

// Check the ACTUAL file content, not the filename or the browser-supplied
// Content-Type — both of those can be spoofed.
$allowedMimes = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
$finfo = finfo_open(FILEINFO_MIME_TYPE);
$mime = finfo_file($finfo, $_FILES['photo']['tmp_name']);
finfo_close($finfo);

if (!isset($allowedMimes[$mime])) {
    http_response_code(400);
    echo json_encode(['error' => 'Only JPG, PNG, or WEBP images are allowed.']);
    exit;
}

$destDir = __DIR__ . '/../upload/';
if (!is_dir($destDir)) {
    mkdir($destDir, 0755, true);
}

// Random filename — never trust or reuse the client's original filename.
$filename = bin2hex(random_bytes(16)) . '.' . $allowedMimes[$mime];
$destPath = $destDir . $filename;

if (!move_uploaded_file($_FILES['photo']['tmp_name'], $destPath)) {
    http_response_code(500);
    echo json_encode(['error' => 'Could not save the uploaded photo.']);
    exit;
}

echo json_encode(['ok' => true, 'filename' => $filename]);
