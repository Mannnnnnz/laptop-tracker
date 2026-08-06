// js/storage.js
// Load/save records via the PHP + MySQL backend in api/sync.php.
// (Previously this used window.storage, which only works inside a Claude artifact.)

async function loadRecords() {
    try {
        const res = await fetch('api/sync.php');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        state.records = await res.json();
    } catch (e) {
        console.error('Load error', e);
        alert('Could not load data from the database. Check that XAMPP (Apache + MySQL) is running and api/db_config.php has the right credentials.');
        state.records = [];
    }
    renderAll();
}

// Returns true/false so callers can react to a failed save — e.g.
// js/modal.js compensates a successful license-seat reservation by
// releasing it again if the actual record save fails afterward. Existing
// callers that don't check the return value are unaffected (they never
// used it before either).
async function saveRecords() {
    try {
        const res = await fetch('api/sync.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(state.records)
        });
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        return true;
    } catch (e) {
        console.error('Storage error', e);
        alert('Could not save to the database. Your latest change may not have been saved — check the browser console and that MySQL is running.');
        return false;
    }
}
