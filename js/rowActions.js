// js/rowActions.js
// Handlers for the per-row action buttons in the main table.

function onRowAction(e) {
    const btn = e.currentTarget;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const rec = state.records.find(r => r.id === id);
    if (!rec) return;

    if (action === 'edit') {
        openModal(rec); // openModal itself restricts which fields HR can change
        return;
    }

    if (!isIT()) return; // defense in depth — these buttons are already hidden for HR

    if (action === 'toggle-prepare') {
        rec.prepared = !rec.prepared;
        rec.preparedDate = rec.prepared ? todayISO() : null;
        saveRecords(); renderAll();
    } else if (action === 'toggle-deploy') {
        rec.deployed = !rec.deployed;
        rec.deployedDate = rec.deployed ? todayISO() : null;
        maybeAutoActivate(rec);
        saveRecords(); renderAll();
    } else if (action === 'toggle-returned') {
        rec.returned = true;
        rec.returnDate = rec.returnDate || todayISO();
        saveRecords(); renderAll();
    } else if (action === 'delete') {
        if (confirm(`Move ${rec.name || 'this record'} to Trash? You can restore it later from the Trash view.`)) {
            trashRecord(rec);
        }
    }
}
