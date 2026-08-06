// js/bulkActions.js
// Bulk actions on selected rows. IT-only — the row checkboxes themselves
// only render for IT in render.js's renderTable(), and every handler here
// also checks isIT() defensively.

function renderBulkBar() {
    const el = document.getElementById('bulkBar');
    if (!el) return;

    if (!isIT() || state.selectedIds.size === 0) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
    }

    const count = state.selectedIds.size;
    el.style.display = 'flex';
    el.innerHTML = `
    <span class="bulk-count">${count} selected</span>
    <div class="bulk-actions">
      <button class="btn btn-ghost" id="bulkPrepareBtn">Mark Prepared</button>
      <button class="btn btn-ghost" id="bulkDeployBtn">Mark Deployed</button>
      <button class="btn btn-danger" id="bulkDeleteBtn">Move to Trash</button>
      <button class="btn btn-ghost" id="bulkClearBtn">Clear selection</button>
    </div>
  `;
    document.getElementById('bulkPrepareBtn').addEventListener('click', () => applyBulkField('prepared'));
    document.getElementById('bulkDeployBtn').addEventListener('click', () => applyBulkField('deployed'));
    document.getElementById('bulkDeleteBtn').addEventListener('click', applyBulkDelete);
    document.getElementById('bulkClearBtn').addEventListener('click', () => {
        state.selectedIds.clear();
        renderTable();
    });
}

async function applyBulkField(field) {
    if (!isIT()) return;
    const ids = [...state.selectedIds];
    const today = todayISO();
    const dateField = field === 'prepared' ? 'preparedDate' : 'deployedDate';
    let skipped = 0;

    ids.forEach(id => {
        const rec = state.records.find(r => r.id === id);
        if (!rec) return;
        if (rec.laptopRequired === false) { skipped++; return; } // nothing to mark for these
        rec[field] = true;
        rec[dateField] = today;
        if (field === 'deployed') maybeAutoActivate(rec);
    });

    await saveRecords();
    state.selectedIds.clear();
    renderAll();

    if (skipped > 0) {
        alert(`${skipped} selected record(s) were skipped — they're marked "laptop not required," so there's nothing to prepare/deploy.`);
    }
}

async function applyBulkDelete() {
    if (!isIT()) return;
    const ids = [...state.selectedIds];
    if (!ids.length) return;
    if (!confirm(`Move ${ids.length} record(s) to Trash? You can restore them later from the Trash view.`)) return;

    try {
        await Promise.all(ids.map(id => fetch('api/trash.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, action: 'trash' })
        })));
    } catch (e) {
        console.error('Bulk trash error', e);
        alert('Some records may not have moved to Trash — check your connection and try again.');
    }

    state.records = state.records.filter(r => !ids.includes(r.id));
    state.selectedIds.clear();
    renderAll();
    loadTrashCount();
}
