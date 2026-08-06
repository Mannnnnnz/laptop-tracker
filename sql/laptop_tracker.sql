-- ============================================================
-- Laptop Assignment Tracker — Database setup for XAMPP
-- Run this in phpMyAdmin (Import tab) or via the MySQL CLI:
--   mysql -u root -p < laptop_tracker.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS laptop_tracker
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE laptop_tracker;

-- ------------------------------------------------------------
-- Main table: one row per employee/laptop assignment
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS assignments (
    id                  VARCHAR(20) PRIMARY KEY,        -- matches the app's uid() string id
    date_join           DATE        NOT NULL,
    employee_id         VARCHAR(50),
    name                VARCHAR(150) NOT NULL,
    position            VARCHAR(150),
    level               VARCHAR(100),
    department          VARCHAR(150),
    reporting_manager   VARCHAR(150),
    email               VARCHAR(150),
    phone               VARCHAR(50),

    status              ENUM('Active','Contract','Resigned','Incoming') NOT NULL DEFAULT 'Active',

    laptop_required     TINYINT(1)  NOT NULL DEFAULT 1,
    asset_tag           VARCHAR(50),
    license             ENUM('Basic','Standard') DEFAULT 'Basic',
    software            JSON,                            -- e.g. ["Creo3/11","SAP"]

    prepared            TINYINT(1)  NOT NULL DEFAULT 0,
    prepared_date       DATE        NULL,
    deployed            TINYINT(1)  NOT NULL DEFAULT 0,
    deployed_date       DATE        NULL,

    returned            TINYINT(1)  NOT NULL DEFAULT 0,
    return_date         DATE        NULL,
    return_condition    ENUM('Good','Minor issues','Damaged') NULL,
    offboarding_done    TINYINT(1)  NOT NULL DEFAULT 0,

    remark              TEXT,
    photo               VARCHAR(255),                    -- filename in the upload/ folder
    deleted_at          DATETIME    NULL,                -- soft delete — NULL means active/visible

    created_at          TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
                                     ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_date_join (date_join),
    INDEX idx_department (department),
    INDEX idx_status (status),
    INDEX idx_deleted_at (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Manual "Needs attention" notes (separate from auto-generated ones)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attention_notes (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    message       TEXT NOT NULL,
    severity      ENUM('Low','Medium','High') NOT NULL DEFAULT 'Medium',
    created_by    VARCHAR(150),
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Laptop Available pool — laptops IT can draw from when assigning a
-- laptop to a new joiner (typically freed up when a resigned employee's
-- laptop was returned and re-inspected).
-- ------------------------------------------------------------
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

-- ------------------------------------------------------------
-- Optional: sample row so you can confirm it worked
-- ------------------------------------------------------------
INSERT INTO assignments
    (id, date_join, employee_id, name, position, department, status,
     laptop_required, asset_tag, license, software, prepared, deployed)
VALUES
    ('sample001', '2026-07-15', 'EMP-0001', 'Test Employee', 'Network Engineer',
     'IT', 'Active', 1, 'LT-2026-001', 'Standard',
     JSON_ARRAY('Autocad', 'VS Code 2026'), 0, 0);
