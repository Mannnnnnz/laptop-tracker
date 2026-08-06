# Laptop Assignment Tracker — Developer Documentation

> Making a change? [`SKILL.md`](./SKILL.md) is the short version of the
> rules that matter most — read that first, come back here for depth.

Internal tool for tracking IT onboarding: laptop assignment, software setup,
prepare/deploy status, and offboarding reclaim. Runs on PHP + MySQL via XAMPP,
with a plain HTML/CSS/vanilla-JS frontend (no build step, no frameworks).

Audience: any programmer picking this up after the original author. Read this
before changing anything in `api/` or `js/state.js` — those two are the load-
bearing walls.

---

## 1. Architecture at a glance

```
Browser (index.html)
   │  fetch()
   ▼
PHP endpoints (api/*.php)   ← session-based auth + role check lives here
   │  PDO (prepared statements)
   ▼
MySQL database "laptop_tracker"
```

There is **no framework, no bundler, no npm install**. Every `.js` file in
`js/` is loaded as a plain `<script>` tag in `index.html`, in a specific
order, and they all share one global `state` object (defined in
`js/state.js`). This keeps the project runnable by just opening it through
Apache — no build step — at the cost of everything being globally scoped.
Keep that in mind before introducing anything that assumes modules/bundling.

---

## 2. Folder structure

```
laptop-tracker/
├── login.html            Login page
├── index.html             Main app shell (markup only)
├── dashboard.html          Department overview dashboard (view-only, all roles)
├── css/
│   ├── styles.css          All shared app styling — 4-color palette lives here (see §8)
│   ├── toaster-login.css    Login page visuals (see §17 — deliberately off-palette)
│   ├── theme-switch.css      Animated dark-mode toggle button (see §17)
│   └── dashboard.css          Department dashboard card grid
├── js/
│   ├── state.js             Config constants, shared `state` object, small helpers
│   ├── storage.js            loadRecords()/saveRecords() — talks to api/sync.php
│   ├── auth.js                 Session check, redirect-to-login, role-based UI gating
│   ├── render.js                All DOM rendering (stats, table, timeline, etc.)
│   ├── rowActions.js             Table row button handlers
│   ├── modal.js                   Add/Edit assignment modal (HR field restrictions live here)
│   ├── detail.js                   Read-only employee profile modal
│   ├── notes.js                     Manual "Needs attention" notes (add/edit/delete)
│   ├── csv.js                        CSV import/export
│   ├── dashboard.js                   Department dashboard grouping/rendering
│   ├── realtime.js                     Server-Sent Events client (see §15)
│   ├── inventory.js                     Laptop Pool — list/add/edit, "return to pool" (see §18)
│   └── main.js                         Event wiring + app bootstrap (loaded last, index.html only)
├── api/
│   ├── db_config.php     MySQL credentials — the only file you edit per-environment
│   ├── session_helpers.php  require_login() / require_role() — used by every endpoint
│   ├── login.php            POST username+password → starts session
│   ├── logout.php           Destroys session
│   ├── session.php          GET → current logged-in user, or 401
│   ├── record_helpers.php   Shared DB-row ↔ app-record conversion (used by sync.php + trash.php)
│   ├── sync.php             GET → non-deleted records; POST → upsert (role-aware, see §5)
│   ├── trash.php            Soft-delete / restore / permanently purge (IT-only, see §4a)
│   ├── notes.php            CRUD for manual attention notes
│   ├── upload_photo.php     Saves an uploaded employee photo into upload/
│   ├── inventory.php        Laptop Pool CRUD (IT only, see §18)
│   ├── events.php           Server-Sent Events stream (see §15)
│   └── seed_users.php       One-time script to create default accounts — DELETE after use
├── upload/                 Employee photo files live here (see §10) — .htaccess blocks script execution
├── tests/                  Automated tests — see §16
│   ├── state.test.js
│   └── csv.test.js
└── sql/
    ├── laptop_tracker.sql            Creates DB + assignments + attention_notes tables (fresh installs)
    ├── users_table.sql                Creates users table (login accounts)
    ├── seed_users.sql                  Default IT/HR accounts, pre-hashed
    ├── migration_v2.sql                 Run on an EXISTING db to add Incoming/offboarding_done/notes
    └── dummy_upcoming_joiners.sql        Sample data
```

---

## 3. Data model

### `assignments` table (one row per employee/laptop record)

| Column | Type | Notes |
|---|---|---|
| `id` | VARCHAR(20) PK | Generated client-side (`uid()` in state.js), not auto-increment |
| `date_join` | DATE | |
| `employee_id`, `name`, `position`, `level`, `department`, `reporting_manager`, `email`, `phone` | VARCHAR | |
| `status` | ENUM('Active','Contract','Resigned','Incoming') | "Incoming" is for people who haven't started yet but you want to track ahead of their join date |
| `laptop_required` | TINYINT(1) | If 0, all laptop-related fields are ignored/hidden in the UI |
| `asset_tag`, `license`, `software` (JSON array) | | |
| `prepared`, `prepared_date`, `deployed`, `deployed_date` | | Onboarding progress |
| `returned`, `return_date`, `return_condition` | | Laptop reclaim specifically |
| `offboarding_done` | TINYINT(1) | Separate from `returned` — tracks the overall offboarding process (access revoked, exit interview, etc.), shown as a Done/Not Yet checkbox |
| `remark` | TEXT | Editable by both IT and HR |
| `photo` | VARCHAR/TEXT | A filename referencing a file in `upload/` (e.g. `a1b2c3....jpg`), NOT the image data itself — see §10. Records saved before this change may still hold an old base64 data URL here; `photoSrc()` in `js/state.js` supports both. |
| `deleted_at` | DATETIME NULL | Soft delete — `NULL` means active/visible. Set/cleared only via `api/trash.php`, never `api/sync.php`. See §4a. |

### `attention_notes` table (manual "Needs attention" notes)

Separate from the auto-generated attention items in `render.js`'s
`getAttentionItems()` — these are free-text notes anyone adds by hand (e.g.
"Waiting on procurement approval for 3 laptops"), with a severity level.
Both IT and HR can add/edit/delete these (see `api/notes.php`) — they
aren't employee data, so the IT/HR field restrictions in §5 don't apply.

| Column | Type | Notes |
|---|---|---|
| `id` | INT AUTO_INCREMENT PK | |
| `message` | TEXT | |
| `severity` | ENUM('Low','Medium','High') | |
| `created_by` | VARCHAR(150) | Display name of whoever added it |
| `created_at`, `updated_at` | TIMESTAMP | |

### `laptop_inventory` table (the "Laptop Pool" — see §18)

| Column | Type | Notes |
|---|---|---|
| `id` | INT AUTO_INCREMENT PK | |
| `asset_tag` | VARCHAR(50) UNIQUE | |
| `model` | VARCHAR(150) | Optional |
| `license` | ENUM('Basic','Standard') | |
| `condition_note` | ENUM('Good','Minor issues','Damaged') | |
| `status` | ENUM('Available','Assigned') | Set explicitly, not derived — see §18 |
| `source_note` | VARCHAR(255) | e.g. "Returned from Tan Wei Jian (Finance)" |
| `added_at`, `updated_at` | TIMESTAMP | |

This table has **no foreign key to `assignments`** — a pool laptop isn't
tied to a specific employee record, which is exactly why it's separate.
See §18 for why `status` is a plain field instead of computed.

### `users` table (login accounts)

| Column | Type | Notes |
|---|---|---|
| `id` | INT AUTO_INCREMENT PK | |
| `username` | VARCHAR(50) UNIQUE | |
| `password_hash` | VARCHAR(255) | Always `password_hash()` output — never store plaintext |
| `name` | VARCHAR(150) | Display name |
| `role` | ENUM('IT','HR') | See §5 |

**JS ↔ DB field naming:** the DB uses `snake_case`, the JS app uses
`camelCase`. The conversion happens in exactly one place —
`dbRowToRecord()` / `recordToDbParams()` in `api/sync.php`. If you add a new
field, you must update it in four places: the SQL table, both of those PHP
functions, and wherever the frontend form (`modal.js`) reads/writes it.

---

## 4. How saving works (important — this changed)

**This used to work differently.** Earlier versions of this project had
`api/sync.php`'s `POST` delete every row in `assignments` and reinsert
whatever the browser sent — a "whole blob" model inherited from when this
was a Claude.ai artifact using `window.storage`. **That's no longer true.**

`api/sync.php`'s `POST` now **upserts**: each record in the submitted array
is inserted if it's new, or updated if its `id` already exists
(`INSERT ... ON DUPLICATE KEY UPDATE`). It never deletes anything, and it
never touches a row that isn't in the submitted array. `js/storage.js`'s
`loadRecords()`/`saveRecords()` still round-trip the *currently loaded* set
of records on every change (toggling a checkbox, editing a record, a bulk
action) — that part of the calling pattern didn't change — but what
`sync.php` does with that array on the server did.

**Why this changed:** soft delete (§4a below) is fundamentally incompatible
with "delete everything, reinsert what was sent." A trashed record isn't
in anyone's browser-side record list (it's filtered out of `GET`), so the
old delete-all-reinsert approach would have silently wiped its `deleted_at`
the very next time *anyone* saved an unrelated edit. Upsert fixes that, and
as a side effect also removes a real (if edge-case) data-loss risk the old
design had: two people with stale copies of the record list no longer risk
each other's concurrent additions being wiped out by an unrelated save.

**Deletion is now a separate, explicit action.** `api/trash.php` handles
soft-delete, restore, and permanent purge via targeted `UPDATE`/`DELETE`
statements on a single row by `id` — never through `sync.php`. See §4a.

This is still not built for true concurrent multi-editor use (§14 covers
what's still a known limitation), but it's meaningfully more robust than
the original design.

### 4a. Soft delete (Trash)

Deleting a record from the table or detail modal doesn't remove it from the
database — it sets `deleted_at = NOW()` via `POST api/trash.php`
(`{id, action: 'trash'}`). `GET api/sync.php` filters
`WHERE deleted_at IS NULL`, so trashed records simply stop appearing
everywhere in the app (main table, dashboard, notes are unrelated) without
actually being gone.

`js/trash.js` handles the client side: `trashRecord()` is called from both
`rowActions.js`'s delete button and `main.js`'s detail-modal delete
handler — it posts the soft-delete, then removes the record from
`state.records` locally so it disappears from the UI immediately without a
full reload. The **Trash button** in the top bar (IT-only — hidden for HR
via `applyRolePermissions()`) opens a modal listing trashed records
(`GET api/trash.php`) with **Restore** (`{action: 'restore'}`, clears
`deleted_at`) and **Delete permanently** (`{action: 'purge'}`, a real `DELETE`
statement — the endpoint only allows purging rows that are already
trashed, so it can't be used to hard-delete something live by mistake).
Bulk delete (§4b) reuses the same `trash` action, just for multiple `id`s
in parallel via `Promise.all`.

### 4b. Bulk actions

The checkbox column in the main table (IT-only — hidden for HR via a CSS
rule, `body.role-hr .select-col { display: none; }`, so the column count
between `<thead>` and `<tbody>` always matches regardless of role) lets you
select multiple rows. When `state.selectedIds` is non-empty, `js/bulkActions.js`'s
`renderBulkBar()` shows a toolbar above the table with:
- **Mark Prepared** / **Mark Deployed** — sets the field + today's date on
  every selected record locally, then a single `saveRecords()` call
  upserts them all in one request. Records with `laptopRequired: false`
  are silently skipped (with a summary alert) since there's nothing to
  prepare/deploy for them.
- **Move to Trash** — soft-deletes every selected record via `Promise.all`
  against `api/trash.php`, then removes them from `state.records` locally.

Selection is cleared automatically whenever filters, search, sort, or the
page changes (`resetTableView()` in `main.js`) — it never silently persists
across a view change in a way that could apply a bulk action to rows the
person isn't currently looking at.

### 4c. Pagination

The main table paginates client-side: `getFiltered()` (unchanged — still
filters/sorts the full `state.records`) feeds into `renderTable()`, which
slices to `state.pagination.page`/`pageSize` before rendering rows.
Page size is adjustable (10/25/50/100) via `#pageSizeSelect`. Changing any
filter, the search term, or the page size resets to page 1
(`resetTableView()`) so you're never silently stuck looking at an empty
page 4 after a search narrows the results. This is pure front-end slicing —
`GET api/sync.php` still returns everything in one response; if the table
ever needs to handle thousands of records, this is the point where you'd
want to move pagination server-side (`LIMIT`/`OFFSET` in the query) instead.

---

## 5. Authentication & roles

**Flow:**
1. `login.html` posts `{username, password}` to `api/login.php`.
2. On success, `login.php` starts a PHP session (`$_SESSION['user_id']`,
   `['role']`, etc.) and redirects the browser to `index.html`.
3. On every load, `index.html` → `js/main.js` calls `checkSession()`
   (in `js/auth.js`), which hits `GET api/session.php`. If that returns 401,
   the browser is redirected to `login.html`. Otherwise the user's info is
   stored in `state.currentUser` and the app boots normally.
4. Session cookie (`PHPSESSID`) is what keeps you logged in — standard PHP
   session mechanics, nothing custom.

**Input validation on login:** `login.php` validates before ever touching
the database — malformed JSON, empty fields, username length (3–50 chars,
letters/numbers/`_`/`.` only), and password length (6–200 chars) are all
rejected with a 400 and a specific message. `login.html` repeats the same
rules client-side (for instant feedback, no round-trip), but the server
checks are what actually matter — never trust the client-side copy alone.
Invalid *credentials* (right shape, wrong username/password) return a
generic 401 "Invalid username or password" rather than saying which part
was wrong, and `password_verify()` always runs (against a dummy hash if the
username doesn't exist) so response timing doesn't leak whether a username
is registered.

**Roles — current permission model:**
- **IT**: full access — add, edit, delete, toggle prepare/deploy/return,
  import CSV, everything.
- **HR**: can view everything, and can **add new records and edit existing
  ones, limited to the Employee section fields plus Remark** (name,
  position, level, department, reporting manager, email, phone, employee
  ID, employment status, join date, photo, remark). HR cannot delete
  records, import CSV, or set anything under Laptop & Software or
  Offboarding — when HR creates a new record, those fields are filled with
  safe defaults (laptop required = true, nothing prepared/deployed/returned
  yet) for IT to fill in properly later.

**Where each side of this is enforced:**
- **Server (the part that actually matters):** `api/sync.php`'s `POST`
  handler checks the logged-in user's role. For `IT`, the submitted array is
  used as-is. For `HR`, it first rejects the request outright if any
  existing record is missing from what was submitted (HR can't delete),
  then rebuilds every record: an edit to an existing record starts from the
  **current database values**; a brand new record starts from
  `HR_NEW_RECORD_DEFAULTS`. Either way, only the fields listed in
  `HR_EDITABLE_FIELDS` are then overlaid from what HR actually submitted.
  Anything else HR's browser sent (e.g. a tampered `assetTag` or `deployed`
  value) is discarded here, not just ignored client-side.
  `session_helpers.php` provides `require_login()` / `require_role()`,
  used across all endpoints.
- **Client (UX only — never trust this alone):** `js/modal.js` disables
  every field outside the "Employee" section (and leaves Remark enabled)
  when a non-IT user opens the modal, whether for a new or existing record
  (`NON_EMPLOYEE_FIELD_IDS`); `render.js` and `detail.js` hide
  Delete/Reclaim controls for HR while still showing Edit; `rowActions.js`
  has a defensive `if (!isIT()) return;` on non-edit actions.

**Adding a new role or changing permissions:** update the `role` ENUM in
`sql/users_table.sql` (and migrate the live table), then adjust
`require_role()` calls in the relevant `api/*.php` files, then adjust
`isIT()`-style checks (rename/generalize) across `js/auth.js`, `render.js`,
`detail.js`, `rowActions.js`, `modal.js`, `csv.js`. There is currently no
central permissions table/config — checks are scattered by design, since
there are only two roles and one binary permission (can-write). If a third
role or more granular permissions get added, introduce a proper
`can(action, role)` helper in `auth.js`/a PHP equivalent rather than adding
more scattered `if` checks.

---

## 6. API reference

All endpoints are under `api/`, return JSON, and (except `login.php`,
`logout.php`, `seed_users.php`) require an active session.

| Endpoint | Method | Auth | Body | Response |
|---|---|---|---|---|
| `login.php` | POST | none | `{username, password}` | `{ok, user}`, 400 `{error}` if input fails validation, or 401 `{error}` if credentials are wrong |
| `logout.php` | GET/POST | none | — | `{ok: true}` |
| `session.php` | GET | any logged-in user | — | `{id, username, name, role}` or 401 |
| `sync.php` | GET | any logged-in user | — | `[record, ...]` (camelCase) |
| `sync.php` | POST | IT: full write. HR: add/edit limited to Employee section + Remark (see §5) | `[record, ...]` (camelCase) | `{ok, count}` — upserts, never deletes (see §4) |
| `trash.php` | GET | IT only | — | `[record, ...]` — soft-deleted records only |
| `trash.php` | POST | IT only | `{id, action}` where action is `trash`/`restore`/`purge` | `{ok, affected}` |
| `notes.php` | GET | any logged-in user | — | `[note, ...]` |
| `notes.php` | POST | any logged-in user | `{message, severity}` | `{ok, id}` |
| `notes.php` | PUT | any logged-in user | `{id, message, severity}` | `{ok: true}` |
| `notes.php` | DELETE | any logged-in user | `{id}` | `{ok: true}` |
| `upload_photo.php` | POST | any logged-in user | multipart form, field `photo` | `{ok, filename}` or 400/500 `{error}` |
| `inventory.php` | GET | IT only | — | `[item, ...]` |
| `inventory.php` | POST | IT only | `{assetTag, model, license, conditionNote, sourceNote}` | `{ok, id}` or 409 if asset tag already exists |
| `inventory.php` | PUT | IT only | `{id, assetTag, model, license, conditionNote, status, sourceNote}` | `{ok: true}` |
| `inventory.php` | DELETE | IT only | `{id}` | `{ok: true}` |
| `events.php` | GET | any logged-in user | — | SSE stream (`event: update`), see §15 |
| `seed_users.php` | GET | none (delete after one use!) | — | HTML status page |

All DB access uses PDO with prepared statements (`:param` placeholders) —
never string-concatenate user input into SQL. Follow that pattern for any
new endpoint.

---

## 7. Setup (fresh XAMPP environment)

1. Start Apache + MySQL in the XAMPP control panel.
2. In phpMyAdmin, run `sql/laptop_tracker.sql`, then `sql/users_table.sql`.
   Optionally run `sql/dummy_upcoming_joiners.sql` for sample data.
3. Place the whole `laptop-tracker` folder inside XAMPP's `htdocs`
   (PHP requires Apache — opening `index.html` as a `file://` won't work).
4. Check `api/db_config.php` matches your MySQL credentials (defaults are
   stock XAMPP: `root`, no password).
5. Create the default accounts (`it_admin` / `ITpass123!` and `hr_admin` /
   `HRpass123!`) using **one** of two equivalent options:
   - Run `sql/seed_users.sql` directly in phpMyAdmin — contains real,
     pre-computed bcrypt hashes, no PHP execution needed.
   - Or visit `http://localhost/laptop-tracker/api/seed_users.php` once in
     your browser (it hashes the passwords itself via PHP's
     `password_hash()`), then **delete that file**.
   Both produce identical `password_hash` values in the `users` table —
   use whichever is more convenient; there's no need to run both.
6. Go to `http://localhost/laptop-tracker/login.html` and sign in.

To verify the API independently of the frontend, hit
`http://localhost/laptop-tracker/api/sync.php` directly in a browser after
logging in — you should see a JSON array. A 401 there while logged into the
app usually means cookies aren't being sent (check you're on the same
`http://localhost/...` origin, not mixing `127.0.0.1` and `localhost`).

---

## 8. Color palette

The whole app deliberately uses only **4 non-neutral colors**, defined once
as CSS variables in `css/styles.css` and reused everywhere — don't add a 5th
without a good reason, and don't hardcode hex values in new components.

| Variable | Color | Meaning |
|---|---|---|
| `--accent` | Blue | Primary actions, IT role, "Incoming" status |
| `--good` | Green | Success — deployed, prepared, HR role |
| `--warn` | Orange | Pending / needs-attention (medium) / edit action |
| `--danger` | Red | Delete, log out, needs-attention (high) |

Everything else (backgrounds, borders, text) is grayscale (`--bg`,
`--surface`, `--ink*`, `--border`), which isn't counted against the 4 —
grayscale is structural, not "color."

## 9. Department dashboard

`dashboard.html` (+ `js/dashboard.js`, `css/dashboard.css`) is a separate,
read-only page for both roles. It calls `GET api/sync.php` (same endpoint
the main tracker uses), groups records by `department`, and renders:
- A **clickable bar chart** (`renderDeptChart()`) of headcount per
  department. Clicking a bar calls `scrollToDept()`, which scrolls smoothly
  to that department's section (matched by a slugified `id`, e.g.
  `dept-operation-quality`) and briefly highlights it.
- A **card per employee** below, grouped under each department's heading,
  showing photo, name, position, email, asset tag, and a
  deployed/pending/no-laptop badge.

It intentionally does **not** load `js/main.js`, `modal.js`, `rowActions.js`,
`csv.js`, or `notes.js` — those files assume DOM elements that only exist in
`index.html`; only `state.js`, `auth.js` (session check + user bar), and
`render.js` (for shared helpers like `avatarHTML()`) are reused.

## 10. Photo uploads

Photos are **files on disk in `upload/`**, not base64 blobs in the database.
The upload control (`#photoDropzone` in `index.html`) accepts a photo two
ways — clicking it opens the normal file picker (a transparent
`<input type="file">` sits over the whole dropzone), or dragging an image
file onto it (`initPhotoDropzone()` in `js/modal.js`, wired once on
`DOMContentLoaded` since the dropzone markup is static, not re-created
per modal open). A dropped file is written into the real
`<input>`'s `FileList` via the `DataTransfer` API — the standard way to
set a file input's value from a drop event — so everything downstream
(preview, resize, upload) works identically regardless of which path the
file came in through.

Flow: `js/modal.js` resizes the selected image client-side to 160×160
(`resizePhotoToBlob()`), uploads that blob to `api/upload_photo.php` via
`FormData`, and stores the **filename** the server returns (not the image
itself) in the record's `photo` field. `js/state.js`'s `photoSrc()` turns
that filename into `upload/<filename>` for `<img src>` wherever a photo is
shown; it also still recognizes old `data:image/...` base64 values in case
any records were saved before this change, so nothing breaks retroactively.

`api/upload_photo.php` re-validates independently of the browser: it checks
the actual file bytes (`finfo_file`, not the filename or the
browser-supplied Content-Type — both are spoofable), enforces a 2MB cap, and
writes with a random filename (never the client's original name) into
`upload/`. `upload/.htaccess` blocks execution of any script-like file
extension in that folder as a second layer of defense.

**Note for anyone deploying this beyond a single XAMPP box:** the `upload/`
folder needs to be writable by the web server user, and if you ever run
multiple app servers behind a load balancer, `upload/` needs to be shared
storage (e.g. a network share or object storage) — right now it assumes a
single server with local disk.

## 11. Form field conventions: fixed-choice fields and the email domain

A few Employee-section fields intentionally constrain input rather than
accept free text, to match how this organization's HR data is actually
structured:

- **Level** (`#f_level`) — a plain `<select>` with a fixed list of numeric
  levels (currently `0,1,2,4,5,11,12,13,15,16`). To change the available
  levels, edit the `<option>` list directly in `index.html` — there's no
  central config for this one since it almost never changes.
- **Reporting manager** (`#f_reportingManager`) — a `<select>` with a fixed
  list of manager names, same reasoning. Same place to edit if the list of
  managers changes.
- **Email** (`#f_emailUser` + the visible `@nswautomation.com` suffix) —
  the form only collects the part before the `@`; the domain is fixed and
  not editable in the UI. `EMAIL_DOMAIN` in `js/state.js` is the single
  place that constant lives. Two helpers do the conversion:
  `usernameToEmail()` (called on save, in `js/modal.js`) appends the
  domain — unless the person pasted a full email in by habit (detected by
  the presence of `@`), in which case it's left alone rather than doubled
  up. `emailToUsername()` (called when opening the modal to edit an
  existing record) strips whatever domain is on the stored value back off,
  so re-editing a record shows just the username, not the full address.
  **The stored `email` field itself is unchanged** — still a complete
  email address in the database, in CSV export/import, on the dashboard's
  `mailto:` links, everywhere except this one input control. If the
  company's domain ever changes, update `EMAIL_DOMAIN` in `js/state.js`
  — existing stored emails won't retroactively change, only what gets
  appended for records saved after the update.

## 12. Dashboard search

The search box on `dashboard.html` filters only the employee cards
(`js/dashboard.js`'s `wireDashSearch()`), matching against name, email,
asset tag, department, and position. The summary stat cards and the bar
chart intentionally keep showing organization-wide totals regardless of the
search term — same pattern as the main tracker, where search filters the
table but not the stat cards up top. A department section is simply omitted
if none of its people match the current search term.

## 13. Dark mode

Toggled via the 🌙/☀️ button (in the user bar on `index.html`/`dashboard.html`,
and top-right on `login.html`). All logic lives in `js/theme.js`
(`toggleTheme()`, `updateThemeToggleIcon()`) and is shared across all three
pages. The preference is stored in `localStorage` (a real browser feature —
not the artifact sandbox restriction that applies to Claude-generated
in-chat visuals, since this is a normal deployed web app) so it persists
across visits, per browser.

To avoid a flash of the wrong theme on load, each page has a small
**inline, blocking** `<script>` in `<head>` — before the stylesheet and
before `js/theme.js` — that reads `localStorage` and sets
`<html data-theme="dark">` immediately if needed. `css/styles.css` then
overrides the same CSS variables under `:root[data-theme="dark"] { ... }`.
If you add a 4th HTML page later, copy that inline snippet into its
`<head>` too, or dark mode will flash light-then-dark on first paint there.

Colors follow the same 4-accent rule as light mode (§8) — only backgrounds,
text, and borders change between themes; blue/green/orange/red keep their
meaning, just brightened slightly for contrast on dark backgrounds.

## 14. Multiple people logging in

Nothing prevents two people from logging in with the *same* username/password
at the same time — PHP sessions are per-browser (a cookie), not per-account,
so this already works with zero extra code. That said, sharing one login
across a team isn't great practice: `created_by` on notes and any future
audit trail will just say "IT Administrator" for everyone, so you can't tell
who actually did what.

**The better approach: one account per person, same role.** The `role`
column isn't limited to exactly two rows — add as many `IT` or `HR` accounts
as you have people. See the commented-out example at the bottom of
`sql/migration_v2.sql`, or copy the pattern in `sql/seed_users.sql` with a
freshly generated bcrypt hash for each new password.

## 15. Real-time updates (Server-Sent Events)

`api/events.php` + `js/realtime.js` give a lightweight "someone else changed
something" notification, without WebSockets or extra infrastructure.

**How it works:** `api/events.php` is a long-lived connection
(`EventSource` on the client) that polls `SELECT MAX(updated_at)` on
`assignments` and `attention_notes` every 2 seconds server-side, and only
sends an SSE `update` event to the browser when that timestamp actually
changes. So under the hood it's still polling — just polling the database
from the server instead of the browser polling the server, which means the
browser gets pushed a message instead of asking "anything new?" over and
over. This is a legitimate, common pattern for "real-time-ish" features
without a message broker.

**The one non-obvious gotcha, and why it matters:** PHP locks a session
file for the entire duration of any request that has the session open. If
`events.php` kept the session open for its full ~55-second loop, every
*other* request from that same browser tab (literally every `fetch()` call
the app makes) would hang waiting for that lock — the whole app would
freeze while a person had this tab open. The fix is
`session_write_close()` immediately after `require_login()` confirms who's
asking, which releases the lock while `$_SESSION` data already read stays
usable for the rest of the script. If you ever add a new SSE-style
endpoint, copy this pattern — it's easy to forget and the symptom (random
hangs, only while a specific tab is open) is a nasty one to debug blind.

**On the client**, `connectRealtime()` opens the `EventSource` after login
and shows a small toast ("Records were updated by someone else — Refresh")
rather than silently refreshing. Deliberately not automatic: silently
replacing `state.records` while someone's mid-edit in the modal would be
worse than the problem it's solving. The person chooses when to pull in
the change.

**Limitations worth knowing:**
- The script ends itself after 55 seconds and `EventSource` auto-reconnects
  — this avoids tying up an Apache worker per open tab indefinitely, but
  means each browser tab holds one Apache/PHP worker busy while connected.
  Fine for a handful of concurrent users on XAMPP; would need a different
  approach (a dedicated Node/WebSocket service, or a queue) at real scale.
- No delivery guarantee if the connection drops between polls — a person
  who's offline for a moment might miss an update notification, though
  they'll always get fresh data on their next manual `loadRecords()` (e.g.
  clicking Refresh, or reloading the page) regardless.
- Only wired into `index.html` currently. `dashboard.html` doesn't
  subscribe — it's read-only, so staleness matters less there, but it
  would be a small addition (reuse the same `js/realtime.js`) if you want it.

## 16. Automated testing

There's one active test suite (JavaScript). This project doesn't have a
build step or framework, so "add tests" meant first figuring out *what's
actually testable* without pulling in a bundler — see the PHP subsection
below for why there isn't a PHP suite yet, and what it would take to add one.

### JavaScript (`tests/*.test.js`)

Uses Node's **built-in** test runner (`node:test`, available since Node
18) — no npm install, no dependency to manage. Run with:

```
node --test
```

(from the project root — not `node --test tests/`, which Node interprets
as a single module path rather than a directory to scan; `node --test`
with no argument uses its own default discovery of `*.test.js` files.)

The trick that makes this possible: `js/state.js` and `js/csv.js` are
written as plain global-scope scripts (loaded via `<script>` tags, no
`import`/`export`) so they work with zero build step in the browser. To
also make their pure functions importable from Node, both files end with:

```js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { /* ... */ };
}
```

`module` doesn't exist in a browser, so this block is a silent no-op there
— it only activates when Node's `require()` loads the file. This is a
standard "dual environment" technique for exposing plain scripts to a test
runner without converting the whole codebase to ES modules.

Only genuinely **pure** functions are tested this way (`fmtDate`,
`daysUntil`, `parseCSV`, `parseBoolField`, etc.) — anything that touches
`document`, `fetch`, or `state` directly (basically everything in
`render.js`, `modal.js`, `main.js`) isn't, since testing DOM-manipulating
code needs a different tool (e.g. jsdom + a real test framework) and would
be a much bigger lift than this project currently needs.

### PHP

No automated PHP test suite currently — deliberately, not an oversight.
Testing `api/`'s endpoints properly would first mean refactoring: none of
them (`sync.php`, `login.php`, `trash.php`, ...) separate their actual
logic (validation rules, HR field-merging, etc.) from the
`$_SESSION`/`$_SERVER`/PDO calls around it, so there's nothing pure to unit
test yet without pulling that logic out first — the same way
`api/record_helpers.php` already *is* pure (no dependency on session or
database), which is why it'd be the natural first target if this grows a
PHP test suite later, most likely with [PHPUnit](https://phpunit.de) via
Composer. `login.php`'s validation block and `sync.php`'s HR
field-merging logic are the two best candidates — they're the most
important logic to get right and currently the hardest to verify without
manually testing through the UI.

## 17. Toaster login & the animated theme-switch button

Both of these came from demos the user provided and were adapted to
actually work with this app's real backend and theme system, rather than
just dropped in as-is. If you're touching either, read this first.

### The toaster login (`login.html`, `css/toaster-login.css`)

The login page is a toaster you "pull the lever" on — sound effects (Web
Audio API, procedurally generated, no audio files), a sinking/popping card
animation, steam puffs on success. All of that is cosmetic and untouched
from the original demo. What *did* change: the original always "succeeded"
after a non-empty check — `pullLever()` in `login.html` is now `async` and
actually calls `POST api/login.php`. A real failure (wrong password, a
validation error) interrupts the animation partway through the same
"lever pull" sequence and shows the real server error in `.status` instead
of playing the success animation — it doesn't fake success. On real
success, instead of the original's "reset back to the form after 3
seconds" demo loop, it redirects to `index.html` after the success
animation plays.

**Deliberate color palette exception:** this page doesn't use the app's
4-color system (§8) — it has its own palette (bright warm peach-to-gold
background,
light blue toaster, warm cream/gold card, red lever), kept in its own
file (`css/toaster-login.css`) specifically so it never gets accidentally
merged into `styles.css` and treated as "the app's colors." See that
file's header comment for the reasoning. It also doesn't visually respond
to dark mode (its colors are fixed by design) — the theme toggle on this
page still sets the preference for when the person reaches the rest of
the app, it just has no visible effect here. The toggle button itself
uses a fixed frosted-glass style on this page rather than the app's normal
`var(--surface)`/`var(--border)` colors, so it stays visible against the
dark backdrop regardless of which theme is active.

### The theme toggle button (`css/theme-switch.css`, and the
### `themeSwitchButtonHTML()` function in `js/theme.js`)

**This went through two versions — worth knowing if you see references to
the first one anywhere (old chat logs, git history).** The first attempt
adapted a demo's elaborate glowing-lightbulb animation (CSS cascade
layers, SVG masks, blend-modes, filters). It didn't render correctly in
practice — the button showed up as a bare, mostly-unstyled shape instead
of the intended layered graphic. Rather than debug a deep chain of
interacting modern-CSS features blind (no way to inspect a live render
from here), it was replaced with something deliberately simple: two SVG
icons (sun, moon) stacked in the same spot, cross-faded via `opacity` and
`transform` based on the button's `aria-pressed` attribute. No layers, no
masks, no filters — just two properties transitioning, which is much
harder to get subtly wrong and was already all "click to swap sun/moon
icon" actually needed.

`aria-pressed="true"` means dark mode is ON (moon shown);
`aria-pressed="false"`/absent means light mode (sun shown). `syncThemeSwitchButton()`
in `js/theme.js` sets that attribute to match the current theme; the CSS
does the actual icon swap off of it, not JavaScript directly.

**One markup source, three places it's used.** `themeSwitchButtonHTML()`
in `js/theme.js` is the single source of truth for the button's markup —
`login.html` and `auth.js`'s `renderUserBar()` (used by both `index.html`
and `dashboard.html`) both call it and insert the result, rather than
each having their own copy to keep in sync.

## 18. Laptop Pool ("Laptop Available")

A pool of laptops IT can draw from when setting up a new joiner, instead
of always assuming a fresh asset tag — typically laptops freed up when a
resigned employee's returned theirs. IT-only throughout (same restriction
as every other laptop-related field — HR is limited to Employee section +
Remark everywhere in this app, so this follows that same line).

**Data model:** its own table, `laptop_inventory` — deliberately
*not* folded into `assignments`. A pool laptop isn't tied to any specific
employee (it might sit unassigned for a while, or never have been assigned
to anyone before — e.g. a freshly purchased spare), so it doesn't belong
as a sub-field of an assignment record. `status` is `Available` or
`Assigned`, set explicitly rather than derived from whether some
assignment currently references its asset tag — simpler and more robust
than trying to keep two tables in perfect sync automatically. See
`api/inventory.php` for the CRUD endpoint (GET/POST/PUT/DELETE, all
`require_role('IT')`).

**Two ways a laptop gets into the pool:**
1. **Manually** — the "Laptop Pool" button (topbar, IT only) opens a list
   with an "+ Add laptop" form. Free-form: any asset tag, model, license,
   condition.
2. **"Return to pool"** — on a resigned employee's profile, once their
   laptop is marked returned (`record.returned`) and has an asset tag,
   a "Return to pool" button appears (`js/detail.js`'s `openDetail()`,
   wired in `main.js`) that calls `returnLaptopToPool()` in
   `js/inventory.js`. It pre-fills the new pool entry from that record —
   asset tag, license, condition (from `returnCondition`), and a
   `sourceNote` like "Returned from Tan Wei Jian (Finance)" — after a
   confirm dialog showing exactly what will be added.

**Using a pool laptop for a new/edited assignment:** the modal's "Laptop &
Software" section has an "Assign from available pool" dropdown
(`#f_poolLaptop`, only shown/enabled for IT — same as the rest of that
section) listing current `Available` items. Picking one auto-fills the
Asset tag and License fields (`main.js`'s change listener). On save, if a
pool item was used, `markInventoryItemAssigned()` flips that item's status
to `Assigned` — but only *after* `saveRecords()` succeeds
(`js/modal.js`'s `finishSave()`), so a failed save doesn't incorrectly
remove a laptop from the available list.

**What this deliberately does NOT do:** automatically return a laptop to
the pool just because an assignment gets deleted, trashed, or its asset
tag changes — that would risk marking something "Available" that's
actually still sitting on someone's desk. Moving something into the pool
is always an explicit action (the two paths above), never inferred.

## 19. Known limitations / things a future contributor should know

- **No CSRF protection.** Since this is an internal LAN tool behind a login,
  it hasn't been a priority, but if this is ever exposed beyond a trusted
  network, add CSRF tokens to the POST in `sync.php`.
- **No rate limiting on login.** `login.php` has constant-time password
  comparison (via `password_verify`) but no lockout/throttling — fine for
  an internal tool, not fine if exposed publicly.
- **No automated tests.** Everything here is manually verified. If you add
  significant logic (especially in `csv.js`'s parsing or `sync.php`'s field
  mapping), consider adding basic tests before it grows further.
- **Client-side pagination.** `GET api/sync.php` still returns every
  non-deleted record in one response; only the display is paginated (§4c).
  Fine for hundreds of records, but if this grows into the thousands,
  move pagination server-side (`LIMIT`/`OFFSET`).
- **Bulk actions and sync still aren't built for true concurrent
  multi-editor use** — upsert (§4) removed the worst failure mode (an
  unrelated save silently deleting someone else's new record), but two
  people editing the *same* record at the same moment still has last-write-wins
  semantics, no conflict detection.
