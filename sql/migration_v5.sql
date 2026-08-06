-- sql/migration_v5.sql
-- Adds the Org Chart feature: a manually-maintained department hierarchy
-- (org_departments), separate from the free-text `assignments.department`
-- field. Staff lists on the org chart page are NOT stored here — they're
-- resolved at read time by matching assignments.department to an
-- org_departments.name (case-insensitive, trimmed), the same way
-- js/dashboard.js already groups assignment records by department string.
-- This keeps the two tables independent (no FK from assignments), which
-- matches the existing laptop_inventory precedent (see DOCUMENTATION.md
-- §18) of "don't force two tables into strict sync automatically."
--
-- Run this once on an existing database (in phpMyAdmin, or via the CLI).
-- Fresh installs: run this after sql/laptop_tracker.sql + sql/users_table.sql,
-- same as migration_v2/v3/v4.

CREATE TABLE IF NOT EXISTS org_departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    parent_id INT NULL,
    manager_name VARCHAR(150) NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_org_departments_parent
        FOREIGN KEY (parent_id) REFERENCES org_departments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seed the top of the tree so the chart isn't empty on first load — edit/
-- delete/rebuild freely from the Org Chart page (IT only). Matches the
-- example hierarchy in the enhancement proposal.
INSERT INTO org_departments (name, parent_id, manager_name, sort_order) VALUES
    ('Managing Director', NULL, NULL, 0);
