// js/trash.js
// Soft delete, restore, and permanent purge. All actions here are IT-only
// (enforced server-side in api/trash.php via require_role('IT')).

// Called from rowActions.js and main.js's detail-modal Delete button.
// Soft-deletes a record on the server, then removes it from the local
// in-memory list (so it disappears from the table immediately) without
// needing a full saveRecords() round-trip.
async function trashRecord(rec) {
    try {
        const res = await fetch('api/trash.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: rec.id, action: 'trash' })
        });
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            alert(data.error || 'Could not move this record to Trash.');
            return;
        }
    } catch (e) {
        console.error('Trash error', e);
        alert('Could not reach the server. Check your connection.');
        return;
    }
    state.records = state.records.filter(r => r.id !== rec.id);
    state.selectedIds.delete(rec.id);
    renderAll();
    updateTrashCount();
}

async function loadTrashCount() {
    if (!isIT()) return; // HR never sees the Trash button at all
    try {
        const res = await fetch('api/trash.php');
        if (!res.ok) return;
        state.trashRecords = await res.json();
    } catch (e) {
        state.trashRecords = [];
    }
    updateTrashCountBadge();
}

function updateTrashCount() {
    loadTrashCount();
}

function updateTrashCountBadge() {
    const badge = document.getElementById('trashCount');
    if (!badge) return;
    const count = state.trashRecords.length;
    badge.textContent = count > 0 ? count : '';
    badge.style.display = count > 0 ? 'inline-flex' : 'none';
}

async function openTrashModal() {
    document.getElementById('trashOverlay').classList.add('open');
    document.getElementById('trashList').innerHTML = `<div class="notes-empty">Loading…</div>`;
    try {
        const res = await fetch('api/trash.php');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        state.trashRecords = await res.json();
    } catch (e) {
        console.error('Load trash error', e);
        document.getElementById('trashList').innerHTML = `<div class="notes-empty">Could not load Trash. Check your connection to the server.</div>`;
        return;
    }
    updateTrashCountBadge();
    renderTrashList();
}

function closeTrashModal() {
    document.getElementById('trashOverlay').classList.remove('open');
}

function renderTrashList() {
    const el = document.getElementById('trashList');
    if (!state.trashRecords.length) {
        el.innerHTML = `<div class="notes-empty">Trash is empty.</div>`;
        return;
    }
    el.innerHTML = state.trashRecords.map(r => `
    <div class="trash-item">
      <div class="trash-item-body">
        <div class="trash-item-name">${r.name || 'Unnamed'}</div>
        <div class="trash-item-meta">${r.department || 'No department'} · deleted ${fmtDate((r.deletedAt || '').slice(0, 10))}</div>
      </div>
      <div class="trash-item-actions">
        <button class="btn btn-ghost" data-trash-action="restore" data-trash-id="${r.id}">Restore</button>
        <button class="btn btn-danger" data-trash-action="purge" data-trash-id="${r.id}">Delete permanently</button>
      </div>
    </div>
  `).join('');

    el.querySelectorAll('[data-trash-action]').forEach(btn => {
        btn.addEventListener('click', () => onTrashAction(btn.dataset.trashAction, btn.dataset.trashId));
    });
}

async function onTrashAction(action, id) {
    const rec = state.trashRecords.find(r => r.id === id);
    if (!rec) return;

    if (action === 'purge') {
        if (!confirm(`Permanently delete ${rec.name || 'this record'}? This CANNOT be undone.`)) return;
    }

    try {
        const res = await fetch('api/trash.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, action })
        });
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            alert(data.error || 'That action failed.');
            return;
        }
    } catch (e) {
        console.error('Trash action error', e);
        alert('Could not reach the server. Check your connection.');
        return;
    }

    state.trashRecords = state.trashRecords.filter(r => r.id !== id);
    renderTrashList();
    updateTrashCountBadge();

    if (action === 'restore') {
        // Bring it back into the main list immediately.
        loadRecords();
    }
}
