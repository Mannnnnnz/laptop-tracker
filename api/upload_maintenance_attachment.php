<?php
// api/upload_maintenance_attachment.php
// POST (multipart/form-data, field name "attachment") -> saves a photo or
// PDF into maintenance_uploads/ with a random filename, returns that
// filename. Separate folder from upload/ (employee photos) so the two
// don't mix and so maintenance_uploads/ can have its own retention/size
// expectations (invoices, repair photos, diagnostic reports tend to be
// bigger than a 160x160 employee photo).
//
// IT only — maintenance records are a laptop/asset field, same
// restriction line as everything else laptop-related in this app.

header('Content-Type: application/json');
require __DIR__ . '/session_helpers.php';

require_role('IT');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

if (!isset($_FILES['attachment']) || $_FILES['attachment']['error'] !== UPLOAD_ERR_OK) {
    http_response_code(400);
    echo json_encode(['error' => 'No file was uploaded, or the upload failed.']);
    exit;
}

// 10MB — generous enough for a scanned invoice or a few repair photos,
// still bounded.
if ($_FILES['attachment']['size'] > 10 * 1024 * 1024) {
    http_response_code(400);
    echo json_encode(['error' => 'File is too large (max 10MB).']);
    exit;
}

// Check the ACTUAL file content, not the filename or the browser-supplied
// Content-Type — both are spoofable (same approach as upload_photo.php).
$allowedMimes = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'application/pdf' => 'pdf',
];
$finfo = finfo_open(FILEINFO_MIME_TYPE);
$mime = finfo_file($finfo, $_FILES['attachment']['tmp_name']);
finfo_close($finfo);

if (!isset($allowedMimes[$mime])) {
    http_response_code(400);
    echo json_encode(['error' => 'Only JPG, PNG, WEBP, or PDF files are allowed.']);
    exit;
}

$destDir = __DIR__ . '/../maintenance_uploads/';
if (!is_dir($destDir)) {
    mkdir($destDir, 0755, true);
}

// Same "block script execution in this folder" second layer of defense
// as upload/.htaccess — written once here if missing, so a fresh install
// doesn't leave this folder unprotected before anyone remembers to add it.
$htaccessPath = $destDir . '.htaccess';
if (!file_exists($htaccessPath)) {
    file_put_contents($htaccessPath, "php_flag engine off\nAddHandler cgi-script .php .php3 .php4 .php5 .phtml .pl .py .cgi\nOptions -ExecCGI\n");
}

$filename = bin2hex(random_bytes(16)) . '.' . $allowedMimes[$mime];
$destPath = $destDir . $filename;

if (!move_uploaded_file($_FILES['attachment']['tmp_name'], $destPath)) {
    http_response_code(500);
    echo json_encode(['error' => 'Could not save the uploaded file.']);
    exit;
}

echo json_encode(['ok' => true, 'filename' => $filename]);
