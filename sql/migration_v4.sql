-- ============================================================
-- Migration: adds the "Laptop Available" pool — laptops IT can draw
-- from when assigning a laptop to a new joiner (typically ones freed up
-- when a resigned employee's laptop was returned and re-inspected).
-- Run this once on an EXISTING database. If setting up fresh, this is
-- already included in laptop_tracker.sql.
-- ============================================================

USE laptop_tracker;

CREATE TABLE IF NOT EXISTS laptop_inventory (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    asset_tag       VARCHAR(50) NOT NULL UNIQUE,
    model           VARCHAR(150),
    license         ENUM('Basic','Standard') NOT NULL DEFAULT 'Basic',
    condition_note  ENUM('Good','Minor issues','Damaged') NOT NULL DEFAULT 'Good',
    status          ENUM('Available','Assigned') NOT NULL DEFAULT 'Available',
    source_note     VARCHAR(255),
    added_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
