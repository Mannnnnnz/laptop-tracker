-- sql/migration_v6.sql
-- Adds Software License Management: a pool of license "seats" per
-- software product (e.g. "Microsoft Office Standard" x50), with a
-- server-maintained assigned_quantity that's incremented/decremented by
-- api/license_usage.php whenever software is checked/unchecked on an
-- assignment record (js/modal.js's saveModal()).
--
-- This is intentionally a SEPARATE concept from two existing fields:
--   - assignments.license (Basic/Standard) — a laptop hardware/service
--     tier, unrelated to software.
--   - SOFTWARE_OPTIONS in js/state.js (Creo3/11, Solidwork, Autocad, SAP,
--     VS Code 2026) — the checkbox list on the assignment form for
--     "software needed." software_licenses.name is matched against these
--     checkbox values (case-insensitive, trimmed) to link the two — see
--     api/license_usage.php's header comment for why there's no FK.
--
-- Run this once on an existing database. Fresh installs: run after
-- sql/laptop_tracker.sql + sql/users_table.sql, same as migration_v2-v5.

CREATE TABLE IF NOT EXISTS software_licenses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    version VARCHAR(50) NULL,
    license_type ENUM('Perpetual', 'Subscription', 'Volume', 'Trial') NOT NULL DEFAULT 'Perpetual',
    total_quantity INT NOT NULL DEFAULT 0,
    assigned_quantity INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seed rows for the software options already in js/state.js's
-- SOFTWARE_OPTIONS, so the license dashboard isn't empty on first load and
-- existing "software needed" checkboxes have something to link against
-- immediately. Quantities are placeholders — edit them from the License
-- Management page (IT only) to match what you actually have.
INSERT INTO software_licenses (name, license_type, total_quantity, assigned_quantity) VALUES
    ('Creo3/11', 'Perpetual', 10, 0),
    ('Solidwork', 'Perpetual', 10, 0),
    ('Autocad', 'Subscription', 10, 0),
    ('SAP', 'Volume', 10, 0),
    ('VS Code 2026', 'Perpetual', 50, 0);
