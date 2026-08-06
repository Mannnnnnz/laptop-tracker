<?php
// api/notifications.php
// GET  -> runs the date-based ("lazy") notification generators (see
//         header comment in migration_v8.sql), deletes anything past the
//         retention window, then returns the notification list + unread
//         count. Event-triggered notifications (asset added, laptop
//         assigned/returned, license low, maintenance completed) are
//         inserted directly by their respective endpoints — this file
//         only handles the two that are date-based rather than
//         event-based, plus reading/marking the list.
// POST { action: 'markRead', id }   -> marks one notification read
// POST { action: 'markAllRead' }    -> marks every notification read
//
// READ STATE IS SHARED, NOT PER-USER — same simplification this app
// already makes elsewhere (e.g. a single shared "Trash count" badge, not
// a per-person one). If IT and HR are both logged in, one person marking
// a notification read marks it read for everyone. Documented as a known
// limitation, not an oversight — a per-user read table would need a
// join table keyed on user_id + notification_id, which is more machinery
// than this feature currently justifies.

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';
require __DIR__ . '/notification_helpers.php';

require_login(); // any logged-in user (IT or HR) can view/mark notifications

// How long a notification stays before being cleaned up automatically —
// the proposal's "configurable period," implemented as a constant here
// since there's no settings UI in this app. Change this number to adjust.
const NOTIFICATION_RETENTION_DAYS = 30;

// Same threshold used in api/licenses.php — kept here too since the
// warranty/maintenance generators below run independently of that file.
const WARRANTY_WARNING_DAYS = 30;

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

function notificationRowToItem($row) {
    return [
        'id' => (int) $row['id'],
        'type' => $row['type'],
        'title' => $row['title'],
        'message' => $row['message'],
        'refType' => $row['ref_type'],
        'refId' => $row['ref_id'],
        'isRead' => (bool) $row['is_read'],
        'createdAt' => $row['created_at'],
    ];
}

if ($method === 'GET') {
    // --- Lazy generator 1: maintenance due today ---
    // Dedup window is 1 day (1440 min) so this only fires once per day per
    // record, even though the bell/list may be opened many times today.
    $stmt = $pdo->query("
        SELECT id, asset_tag, maintenance_type FROM maintenance_records
        WHERE maintenance_date = CURDATE() AND status IN ('Pending', 'In Progress')
    ");
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        insertNotification(
            $pdo,
            'maintenance_reminder',
            'Maintenance due today',
            "{$row['asset_tag']} — {$row['maintenance_type']} is scheduled for today.",
            'maintenance',
            (string) $row['id'],
            1440
        );
    }

    // --- Lazy generator 2: warranty expiring within WARRANTY_WARNING_DAYS ---
    // Dedup window is 7 days so it re-surfaces periodically as the date
    // gets closer, without spamming on every single page load.
    $stmt = $pdo->prepare("
        SELECT id, asset_tag, warranty_expiry FROM laptop_inventory
        WHERE warranty_expiry IS NOT NULL
          AND warranty_expiry BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL :days DAY)
    ");
    $stmt->execute([':days' => WARRANTY_WARNING_DAYS]);
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $daysLeft = (new DateTime())->diff(new DateTime($row['warranty_expiry']))->days;
        insertNotification(
            $pdo,
            'warranty_expiring',
            'Warranty expiring soon',
            "{$row['asset_tag']} — warranty expires in {$daysLeft} day" . ($daysLeft === 1 ? '' : 's') . '.',
            'inventory',
            (string) $row['id'],
            10080
        );
    }

    // --- Retention cleanup ---
    $cleanup = $pdo->prepare("DELETE FROM notifications WHERE created_at < (NOW() - INTERVAL :days DAY)");
    $cleanup->bindValue(':days', NOTIFICATION_RETENTION_DAYS, PDO::PARAM_INT);
    $cleanup->execute();

    // --- List + unread count ---
    $stmt = $pdo->query("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100");
    $items = array_map('notificationRowToItem', $stmt->fetchAll(PDO::FETCH_ASSOC));
    $unread = $pdo->query("SELECT COUNT(*) AS c FROM notifications WHERE is_read = 0")->fetch(PDO::FETCH_ASSOC)['c'];

    echo json_encode(['items' => $items, 'unreadCount' => (int) $unread]);
    exit;
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $action = $input['action'] ?? null;

    if ($action === 'markRead') {
        $id = $input['id'] ?? null;
        if (!$id) {
            http_response_code(400);
            echo json_encode(['error' => 'id is required.']);
            exit;
        }
        $stmt = $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE id = :id");
        $stmt->execute([':id' => $id]);
        echo json_encode(['ok' => true]);
        exit;
    }

    if ($action === 'markAllRead') {
        $pdo->exec("UPDATE notifications SET is_read = 1 WHERE is_read = 0");
        echo json_encode(['ok' => true]);
        exit;
    }

    http_response_code(400);
    echo json_encode(['error' => 'Unknown action.']);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
