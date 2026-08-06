-- sql/migration_v8.sql
-- Adds the Notification Center: a notifications table, populated two ways:
--   1. Event-triggered — inserted directly by the endpoint where the event
--      happens (api/inventory.php on new asset, api/sync.php on laptop
--      assigned/returned, api/license_usage.php on low stock,
--      api/maintenance.php on maintenance completed).
--   2. Lazy-generated — date-based checks (maintenance due today, warranty
--      expiring soon) that can't fire "at write time" since nothing is
--      being written when a date simply arrives. api/notifications.php's
--      GET runs these checks on every call (cheap, indexed queries) and
--      inserts a notification if one doesn't already exist for that
--      reminder — this project has no cron/task scheduler, so "check
--      whenever the bell is opened/polled" is the pragmatic equivalent.
--
-- Also adds `warranty_expiry` to laptop_inventory — nothing in this app
-- tracked a laptop's warranty date before now, and it's needed for the
-- "Warranty Expiring" notification type. Nullable — leave blank for
-- laptops where you don't track this.
--
-- Run this once on an existing database. Fresh installs: run after
-- sql/laptop_tracker.sql + sql/users_table.sql, same as migration_v2-v7.

CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type ENUM(
        'low_license', 'warranty_expiring', 'maintenance_reminder', 'maintenance_completed',
        'laptop_assigned', 'laptop_returned', 'new_asset'
    ) NOT NULL,
    title VARCHAR(200) NOT NULL,
    message VARCHAR(500) NOT NULL,
    -- ref_type/ref_id identify the underlying record (e.g. ref_type='license',
    -- ref_id=<software_licenses.id>) — used only for de-duplication (don't
    -- re-notify about the same low-stock license every few minutes, don't
    -- re-notify about the same maintenance reminder every time the bell is
    -- opened today). Not a real FK — the referenced table varies by type.
    ref_type VARCHAR(50) NULL,
    ref_id VARCHAR(50) NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notifications_dedup (type, ref_type, ref_id, created_at),
    INDEX idx_notifications_read (is_read, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE laptop_inventory
    ADD COLUMN IF NOT EXISTS warranty_expiry DATE NULL AFTER condition_note;
