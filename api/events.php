<?php
// api/events.php
// Server-Sent Events endpoint. The browser opens one long-lived connection
// (via EventSource) and this script pushes an "update" event whenever it
// notices assignments or attention_notes changed since it last checked.
//
// HOW THIS WORKS (since there's no message queue or WebSocket server here):
// this is polling under the hood — the loop below checks
// `SELECT MAX(updated_at)` every 2 seconds — but delivered to the browser
// as a real push (SSE), so the client doesn't need to poll itself. That's
// a legitimate, common way to get "real-time-ish" updates out of plain
// PHP + MySQL without extra infrastructure.
//
// IMPORTANT GOTCHA — PHP sessions and long connections:
// PHP locks the session file for the whole duration of a request that has
// the session open. If we left the session open while this script sits in
// a loop for 55 seconds, every OTHER request from the same browser tab
// (every fetch() call the app makes) would hang waiting for that lock —
// the whole app would freeze while this connection is alive. The fix is
// session_write_close() immediately after we've confirmed the user is
// logged in, which releases the lock while keeping $_SESSION's data
// available to read (we don't need to write to it again here).

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';

$user = require_login(); // must be logged in to subscribe
session_write_close();   // release the session lock — see note above

header('Content-Type: text/event-stream');
header('Cache-Control: no-cache');
header('Connection: keep-alive');
header('X-Accel-Buffering: no'); // disable proxy buffering if this ever sits behind nginx

// Turn off PHP's own output buffering for this response so echo+flush
// actually reaches the browser immediately instead of queuing up.
while (ob_get_level() > 0) { ob_end_flush(); }
ini_set('output_buffering', 'off');
ini_set('zlib.output_compression', false);

try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    echo "event: error\ndata: " . json_encode(['error' => 'Database connection failed']) . "\n\n";
    flush();
    exit;
}

function latestTimestamp(PDO $pdo, string $table): ?string {
    $stmt = $pdo->query("SELECT MAX(updated_at) AS m FROM $table");
    return $stmt->fetch(PDO::FETCH_ASSOC)['m'] ?? null;
}

$lastRecords = latestTimestamp($pdo, 'assignments');
$lastNotes = latestTimestamp($pdo, 'attention_notes');

$startTime = time();
$maxDuration = 55; // end the script before typical timeouts; EventSource auto-reconnects

while (true) {
    if (connection_aborted()) {
        exit;
    }

    if (time() - $startTime > $maxDuration) {
        // Tell the browser we're closing on purpose. EventSource will
        // automatically open a new connection a moment later — this isn't
        // an error, just how long-polling-style SSE avoids tying up an
        // Apache worker indefinitely.
        echo "event: reconnect\ndata: {}\n\n";
        flush();
        exit;
    }

    $curRecords = latestTimestamp($pdo, 'assignments');
    $curNotes = latestTimestamp($pdo, 'attention_notes');

    if ($curRecords !== $lastRecords) {
        echo "event: update\ndata: " . json_encode(['type' => 'records']) . "\n\n";
        $lastRecords = $curRecords;
    }
    if ($curNotes !== $lastNotes) {
        echo "event: update\ndata: " . json_encode(['type' => 'notes']) . "\n\n";
        $lastNotes = $curNotes;
    }

    // Heartbeat comment line — keeps intermediate proxies/browsers from
    // deciding the connection is dead during quiet periods.
    echo ": heartbeat\n\n";

    flush();
    sleep(2);
}
