-- sql/migration_v7.sql
-- Adds Maintenance History: a service log per laptop, identified by
-- asset_tag (free text — matched loosely against assignments.asset_tag
-- OR laptop_inventory.asset_tag, same as everywhere else this app treats
-- asset tag as the shared identifier without a real FK; see
-- DOCUMENTATION.md §18 for why laptop_inventory itself has no FK to
-- assignments either). This table has no FK to either — a maintenance
-- record can exist for a laptop currently assigned, sitting in the pool,
-- or even one that's been removed from both (history should outlive the
-- laptop's current assignment status).
--
-- Run this once on an existing database. Fresh installs: run after
-- sql/laptop_tracker.sql + sql/users_table.sql, same as migration_v2-v6.

CREATE TABLE IF NOT EXISTS maintenance_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    asset_tag VARCHAR(50) NOT NULL,
    maintenance_date DATE NOT NULL,
    maintenance_type ENUM(
        'Hardware Repair', 'Software Repair', 'Hardware Upgrade',
        'Preventive Maintenance', 'Cleaning', 'Operating System Installation', 'Others'
    ) NOT NULL DEFAULT 'Others',
    description TEXT NULL,
    technician VARCHAR(150) NULL,
    cost DECIMAL(10,2) NULL,
    status ENUM('Pending', 'In Progress', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Pending',
    attachment VARCHAR(255) NULL,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_maintenance_asset_tag (asset_tag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
