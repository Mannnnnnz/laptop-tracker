// js/state.js
// Shared config, global state, and small pure helper functions.

const SOFTWARE_OPTIONS = ['Creo3/11', 'Solidwork', 'Autocad', 'SAP', 'VS Code 2026'];
const EMAIL_DOMAIN = '@nswautomation.com';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STORAGE_KEY = 'laptop-assignments';

// Mutable app state, shared by reference across modules
const state = {
    records: [],
    notes: [],
    trashRecords: [],
    inventory: [],
    editingId: null,
    detailId: null,
    editingNoteId: null,
    selectedInventoryId: null,
    currentPhoto: '',
    currentUser: null,
    selectedIds: new Set(),
    pagination: { page: 1, pageSize: 25 },
    // upcomingOnly starts true: the main table defaults to showing only
    // people who haven't joined yet (or join today) instead of every
    // staff record ever entered. Clicking "Show all staff" (or "Clear
    // filters") turns this off for the rest of the session.
    filters: { month: null, year: new Date().getFullYear(), dept: '', license: '', status: '', search: '', upcomingOnly: true }
};

function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// A new joiner's status starts as "Incoming" (hasn't started yet). Once
// their laptop is actually deployed, that's a reasonable signal they've
// started — so this flips status to "Active" automatically at that point.
// Called from every place `deployed` can be set true: the row toggle
// button (rowActions.js), the bulk "Mark Deployed" action
// (bulkActions.js), and the edit modal (modal.js). Deliberately narrow:
// only fires when status is currently "Incoming" — it never touches
// Contract/Resigned/Active records, so toggling deploy on those is a
// no-op status-wise.
function maybeAutoActivate(rec) {
    if (rec.deployed && rec.status === 'Incoming') {
        rec.status = 'Active';
    }
}

function monthIndex(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d)) return null;
    return d.getMonth();
}

function yearOf(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d)) return null;
    return d.getFullYear();
}

function fmtDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d)) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// e.g. "2027-01-15" -> "Jan/2027"
function fmtMonthYear(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d)) return '—';
    return `${MONTHS[d.getMonth()]}/${d.getFullYear()}`;
}

function todayISO() {
    return new Date().toISOString().slice(0, 10);
}

function daysUntil(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((d - t) / 86400000);
}

function initials(name) {
    if (!name) return '?';
    return name.trim().split(/\s+/).slice(0, 2).map(p => p[0].toUpperCase()).join('');
}

// Photos are now stored as a filename in upload/ (see api/upload_photo.php).
// Records saved before this change may still have a base64 data URL in the
// photo field — keep supporting those so old data doesn't break.
function photoSrc(photo) {
    if (!photo) return null;
    if (photo.startsWith('data:')) return photo; // legacy base64
    return `upload/${photo}`;
}

// Every employee email uses the same company domain, so the form only
// collects the part before the @ — these convert between what's stored
// (a full email) and what's shown in the form (just the username).
// Trims a full email down to the username if it already has the domain
// (or any domain — in case a record was imported with a different one),
// so re-opening a saved record doesn't show "john.tan@nswautomation.com"
// in a field meant to hold just "john.tan".
function emailToUsername(email) {
    if (!email) return '';
    const at = email.indexOf('@');
    return at === -1 ? email : email.slice(0, at);
}

function usernameToEmail(username) {
    if (!username) return '';
    // If someone pastes a full email in by habit, don't double up the domain.
    if (username.includes('@')) return username;
    return username + EMAIL_DOMAIN;
}

// Node-testable exports. This block does nothing in the browser (there's
// no `module` global there) — it only activates when this file is
// require()'d from a test running under Node. See tests/state.test.js.
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        uid, monthIndex, yearOf, fmtDate, fmtMonthYear, todayISO, daysUntil,
        initials, photoSrc, emailToUsername, usernameToEmail, maybeAutoActivate,
        MONTHS, SOFTWARE_OPTIONS, EMAIL_DOMAIN
    };
}
