-- ============================================================
-- Migration: run this once on an EXISTING database to pick up
-- the new features (Incoming status, offboarding checkbox,
-- Needs Attention notes). If you're setting up fresh, these
-- changes are already included in laptop_tracker.sql — skip this file.
-- ============================================================

USE laptop_tracker;

-- 1. New employment status: "Incoming" (for people who haven't started yet
--    but you want to track ahead of their join date)
ALTER TABLE assignments
    MODIFY COLUMN status ENUM('Active','Contract','Resigned','Incoming') NOT NULL DEFAULT 'Active';

-- 2. Offboarding completion checkbox (separate from "laptop returned" —
--    this tracks the overall offboarding process, e.g. access revoked,
--    exit interview done, etc.)
ALTER TABLE assignments
    ADD COLUMN IF NOT EXISTS offboarding_done TINYINT(1) NOT NULL DEFAULT 0 AFTER return_condition;

-- 3. Manual "Needs attention" notes — separate from the automatic
--    system-generated attention items, these are notes anyone adds by hand
--    (e.g. "Waiting on procurement approval for 3 laptops")
CREATE TABLE IF NOT EXISTS attention_notes (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    message       TEXT NOT NULL,
    severity      ENUM('Low','Medium','High') NOT NULL DEFAULT 'Medium',
    created_by    VARCHAR(150),
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. (Optional) Add more login accounts sharing the same role — see §13
--    in the chat answer. Example: a second IT person and a second HR person.
--    Passwords must be bcrypt-hashed; easiest is to copy sql/seed_users.sql's
--    pattern and generate a new hash, or reuse api/seed_users.php's approach.
-- INSERT INTO users (username, password_hash, name, role) VALUES
--   ('john_it', '<bcrypt-hash-here>', 'John (IT)', 'IT'),
--   ('mary_hr', '<bcrypt-hash-here>', 'Mary (HR)', 'HR');
