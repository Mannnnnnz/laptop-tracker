<?php
// api/notification_helpers.php
// Shared helper for inserting notifications from wherever the triggering
// event happens (api/inventory.php, api/sync.php, api/license_usage.php,
// api/maintenance.php) plus the lazy date-based generator in
// api/notifications.php. Kept in its own file (like record_helpers.php)
// so it can be require()'d without pulling in any one endpoint's request
// handling.

// Inserts a notification, optionally skipping the insert if a
// notification of the same type+ref already exists within the last
// $dedupMinutes — prevents e.g. re-notifying "low on toner" every single
// time someone reserves a seat while a license is already sitting at 1
// available. Pass $dedupMinutes = null to always insert (used for
// one-off events like "laptop assigned" where the same ref_id/type
// combination genuinely means a new occurrence each time — see
// api/sync.php's calls for exactly that case: it passes a fresh ref_id
// tag per event rather than relying on dedup).
function insertNotification(PDO $pdo, string $type, string $title, string $message, ?string $refType = null, ?string $refId = null, ?int $dedupMinutes = null) {
    if ($dedupMinutes !== null && $refType !== null && $refId !== null) {
        $check = $pdo->prepare("
            SELECT id FROM notifications
            WHERE type = :type AND ref_type = :ref_type AND ref_id = :ref_id
              AND created_at >= (NOW() - INTERVAL :mins MINUTE)
            LIMIT 1
        ");
        $check->bindValue(':type', $type);
        $check->bindValue(':ref_type', $refType);
        $check->bindValue(':ref_id', $refId);
        $check->bindValue(':mins', $dedupMinutes, PDO::PARAM_INT);
        $check->execute();
        if ($check->fetch()) {
            return; // recent duplicate — skip
        }
    }

    $stmt = $pdo->prepare("
        INSERT INTO notifications (type, title, message, ref_type, ref_id)
        VALUES (:type, :title, :message, :ref_type, :ref_id)
    ");
    $stmt->execute([
        ':type' => $type,
        ':title' => $title,
        ':message' => $message,
        ':ref_type' => $refType,
        ':ref_id' => $refId,
    ]);
}
