---
name: laptop-tracker
description: Internal IT/HR laptop onboarding tracker (PHP + MySQL + vanilla JS, XAMPP). Read this before making ANY change to this codebase — covers rules that are easy to violate by accident (permission enforcement, color palette, save architecture) and aren't obvious just from reading one file in isolation.
---

# Laptop Assignment Tracker — working rules

This file is the **fast-reference checklist** before touching code. For
full architecture, data model, and the reasoning behind every decision,
read [`DOCUMENTATION.md`](./DOCUMENTATION.md) — this file exists so you
don't have to read all of that just to make a small, safe change.

## What this project is

Internal tool tracking laptop assignment for new hires: prepare/deploy
status, software needed, offboarding reclaim, and a pool of laptops
("Laptop Available") freed up from resigned staff for reuse. Two roles —
**IT** (full access) and **HR** (Employee section + Remark only, on
existing or new records — never deletes, never touches laptop fields).

**Stack:** PHP + MySQL via XAMPP, vanilla JS (no framework, no build
step, no npm). Every `.js` file is a plain `<script>` tag loaded in a
specific order — see each HTML file's script list. There is no
`import`/`export`; everything shares one global `state` object
(`js/state.js`).

## The rules that are easy to break by accident

**1. Role permissions are enforced on the server, not just hidden buttons.**
`api/sync.php`'s `POST` handler is where HR's restriction actually lives —
it rebuilds every submitted record from trusted server-side data and only
overlays the fields in `HR_EDITABLE_FIELDS`. If you add a new field to
`assignments`, decide explicitly whether HR should be able to set it, and
update that constant — don't assume hiding it in the form is enough.
Same pattern in `api/trash.php` (`require_role('IT')`) and
`api/inventory.php` (IT-only throughout).

**2. Exactly 4 accent colors app-wide** (blue=`--accent`, green=`--good`,
orange=`--warn`, red=`--danger`), defined once in `css/styles.css` and
reused everywhere. Don't hardcode a 5th color or a new hex value in any
new component. **Exception:** `css/toaster-login.css` (the login page)
deliberately uses its own richer palette — that's documented and
intentional, don't "fix" it to match the 4-color rule, and don't let a
5th color leak from there into the rest of the app either.

**3. Saving is upsert, not delete-and-reinsert.** `api/sync.php`'s `POST`
inserts or updates by `id` — it never wipes the table. This matters
because of soft delete: a trashed record isn't in anyone's browser-side
list, so the old "delete everything, reinsert what was sent" approach
would silently un-delete it on someone else's next save. Deletion only
ever happens through `api/trash.php` (soft) or a `purge` action there
(permanent) — never by omitting a record from a `sync.php` POST.

**4. DB↔JS field names convert in exactly one place.** `snake_case` in
MySQL, `camelCase` in JS, converted only in `api/record_helpers.php`'s
`dbRowToRecord()` / `recordToDbParams()`. Adding a field means updating
the SQL table, both of those functions, and the relevant JS form —
four places, always in sync.

**5. Photos are files, not blobs.** Stored in `upload/` with a random
server-generated filename, not base64 in the database. `js/state.js`'s
`photoSrc()` resolves either an `upload/` filename or (for old records) a
legacy base64 data URL — keep supporting both if you touch this.

**6. Script load order matters.** `state.js` must load first (everything
reads the shared `state` object); page-specific bootstrap (`main.js`,
`dashboard.js`'s `DOMContentLoaded`) loads last. Check the `<script>` tag
order in the relevant HTML file before adding a new JS file — a function
used at module-load time that isn't defined yet will fail silently or
throw depending on where it lands.

**7. Deletion is always explicit, never inferred.** Nothing in this app
auto-moves a laptop to the pool, auto-restores a trashed record, or
auto-marks anything based on a side effect. If you're adding automation
that changes data as a side effect of something unrelated, stop and
reconsider — every existing "state change" feature (Trash, Laptop Pool,
prepare/deploy toggles) is a deliberate user action with a confirm dialog
where destructive.

## Before you add a new field or table

1. Does HR need write access to it? → decide, update `HR_EDITABLE_FIELDS`
   in `api/sync.php` explicitly (default should be **no** unless it's
   clearly Employee-section data).
2. Add the SQL column/table to `sql/laptop_tracker.sql` (fresh installs)
   **and** a new `sql/migration_vN.sql` (existing installs) — never only
   one of the two.
3. Update `dbRowToRecord()` / `recordToDbParams()` in
   `api/record_helpers.php`.
4. Update the relevant form in `index.html` + its handling in `js/modal.js`
   (or wherever else displays/edits it — check `render.js`, `detail.js`,
   `dashboard.js`).
5. If it needs testing, pure functions go through `node --test` (see
   `tests/`) — see DOCUMENTATION.md §15 for why PHP endpoints currently
   aren't unit tested (none of them separate logic from
   `$_SESSION`/PDO yet).

## Before you add a new page

Copy the pattern from `dashboard.html`: load `js/theme.js` +
`js/state.js` first, the small inline anti-flash dark-mode script in
`<head>`, and only the JS files that page actually needs (don't load
`modal.js`/`rowActions.js` on a read-only page). Add a session check via
`checkSession()` from `js/auth.js` unless the page is intentionally public
(only `login.html` is).

## Known-safe vs. needs-a-decision

**Safe to change without asking:** wording, CSS spacing/sizing within the
existing palette, adding a new `sql/migration_vN.sql`, adding tests.

**Needs a deliberate decision, not just an assumption:** anything touching
`HR_EDITABLE_FIELDS`, anything that would add a 5th accent color to the
main app, anything that makes `api/sync.php` delete records again, any
automation that changes data without an explicit user action.

## Full reference

[`DOCUMENTATION.md`](./DOCUMENTATION.md) has the complete picture:
architecture (§1), folder structure (§2), full data model (§3), the save
model in depth (§4), auth in depth (§5), the full API reference (§6),
setup (§7), color system (§8), the dashboard (§9), photo uploads (§10),
dark mode (§12), real-time updates (§14), testing (§15), the login page's
design exception (§16), the Laptop Pool feature (§17), and known
limitations (§18, — read this before assuming something is a bug rather
than a documented tradeoff).

[`README.md`](./README.md) has quick setup steps and default login
accounts.
