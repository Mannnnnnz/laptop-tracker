// js/realtime.js
// Connects to api/events.php (Server-Sent Events) and shows a toast when
// another user's change is detected — deliberately does NOT auto-refresh
// silently, since that could yank data out from under someone mid-edit
// (e.g. typing in the modal). The person chooses when to refresh.

let realtimeSource = null;

function connectRealtime() {
    if (!window.EventSource) return; // very old browser — silently skip, nothing else depends on this
    if (realtimeSource) realtimeSource.close();

    realtimeSource = new EventSource('api/events.php');

    realtimeSource.addEventListener('update', (e) => {
        try {
            const data = JSON.parse(e.data);
            showRealtimeToast(data.type);
        } catch (err) { /* ignore malformed event */ }
    });

    realtimeSource.addEventListener('reconnect', () => {
        // Server closed the connection on purpose after its time limit —
        // EventSource reconnects automatically, nothing to do here.
    });

    realtimeSource.onerror = () => {
        // EventSource retries on its own; if the server is genuinely down
        // this just keeps quietly retrying rather than showing an alert
        // for every dropped connection.
    };
}

function showRealtimeToast(type) {
    if (document.getElementById('realtimeToast')) return; // one at a time

    const label = type === 'notes' ? 'Notes were updated by someone else.' : 'Records were updated by someone else.';
    const toast = document.createElement('div');
    toast.id = 'realtimeToast';
    toast.className = 'realtime-toast';
    toast.innerHTML = `
    <span>${label}</span>
    <button class="btn btn-primary" id="realtimeRefreshBtn">Refresh</button>
    <button class="realtime-dismiss" id="realtimeDismissBtn" aria-label="Dismiss">&times;</button>
  `;
    document.body.appendChild(toast);

    document.getElementById('realtimeRefreshBtn').addEventListener('click', () => {
        if (type === 'notes') { loadNotes(); } else { loadRecords(); if (typeof loadTrashCount === 'function') loadTrashCount(); }
        toast.remove();
    });
    document.getElementById('realtimeDismissBtn').addEventListener('click', () => toast.remove());
}
