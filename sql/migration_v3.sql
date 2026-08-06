-- ============================================================
-- Migration: run this once on an EXISTING database to add soft-delete
-- support (Trash / Restore / Permanent delete).
-- If setting up fresh, this is already included in laptop_tracker.sql.
-- ============================================================

USE laptop_tracker;

ALTER TABLE assignments
    ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER photo;

ALTER TABLE assignments
    ADD INDEX IF NOT EXISTS idx_deleted_at (deleted_at);

-- Note: this migration does NOT change the `photo` column type. Older
-- installs may still have it as LONGTEXT (for legacy base64 photos before
-- the upload/ folder was introduced) — that's fine, it doesn't need to
-- change for soft delete to work, and shrinking it risks truncating any
-- old base64 data still sitting in there.
