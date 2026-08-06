-- ============================================================
-- Default login accounts (IT + HR), ready to paste into phpMyAdmin.
-- Run this AFTER sql/users_table.sql.
--
-- Passwords (change these after first login in a real deployment):
--   it_admin / ITpass123!   (role: IT)
--   hr_admin / HRpass123!   (role: HR)
--
-- The password_hash values below are real bcrypt hashes generated
-- offline — NOT placeholder text — and will work directly with PHP's
-- password_verify(). You do not need to run api/seed_users.php if you
-- use this file instead (either approach works; don't run both, or
-- the second one will just overwrite the first with the same values).
-- ============================================================

USE laptop_tracker;

INSERT INTO users (username, password_hash, name, role)
VALUES
    ('it_admin', '$2b$10$H5wmsHWxCPAC78K2Brt6wuHLO1VfDzoLdJxH8XI2tjv7URvBu.h6.', 'IT Administrator', 'IT'),
    ('hr_admin', '$2b$10$tkKFqH0A0/q86of2QZzqYe5ElYRjQCcRGN27pFT.8C3iuZC7zhGs.', 'HR Administrator', 'HR')
ON DUPLICATE KEY UPDATE
    password_hash = VALUES(password_hash),
    name = VALUES(name),
    role = VALUES(role);
