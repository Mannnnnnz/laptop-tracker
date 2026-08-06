// js/main.js
// Event wiring and app bootstrap. Loaded last, after all other modules.

function resetTableView() {
    // Any time the visible record set changes shape (filter, page size),
    // jump back to page 1 and clear selection so it can't silently point
    // at rows that are no longer visible.
    state.pagination.page = 1;
    state.selectedIds.clear();
}

document.getElementById('addBtn').addEventListener('click', () => openModal(null));
document.getElementById('closeModal').addEventListener('click', closeModal);
document.getElementById('cancelBtn').addEventListener('click', closeModal);
document.getElementById('saveBtn').addEventListener('click', saveModal);
document.getElementById('overlay').addEventListener('click', (e) => { if (e.target.id === 'overlay') closeModal(); });

document.getElementById('closeDetail').addEventListener('click', closeDetail);
document.getElementById('detailCloseBtn').addEventListener('click', closeDetail);
document.getElementById('detailOverlay').addEventListener('click', (e) => { if (e.target.id === 'detailOverlay') closeDetail(); });
document.getElementById('detailEditBtn').addEventListener('click', () => {
    const rec = state.records.find(r => r.id === state.detailId);
    closeDetail();
    if (rec) openModal(rec);
});
document.getElementById('detailDeleteBtn').addEventListener('click', async () => {
    const rec = state.records.find(r => r.id === state.detailId);
    if (!rec) return;
    if (!confirm(`Move ${rec.name || 'this record'} to Trash? You can restore it later from the Trash view.`)) return;
    closeDetail();
    await trashRecord(rec);
});
document.getElementById('detailReclaimBtn').addEventListener('click', () => {
    const rec = state.records.find(r => r.id === state.detailId);
    if (!rec) return;
    rec.returned = true;
    rec.returnDate = rec.returnDate || todayISO();
    saveRecords(); renderAll(); openDetail(rec);
});
document.getElementById('detailReturnToPoolBtn').addEventListener('click', () => {
    const rec = state.records.find(r => r.id === state.detailId);
    if (rec) returnLaptopToPool(rec);
});

document.getElementById('f_photo').addEventListener('change', (e) => {
    previewPhotoLocally(e.target.files[0]);
});

document.getElementById('f_poolLaptop').addEventListener('change', (e) => {
    const id = e.target.value ? parseInt(e.target.value, 10) : null;
    state.selectedInventoryId = id;
    if (id) {
        const item = state.inventory.find(i => i.id === id);
        if (item) {
            document.getElementById('f_assetTag').value = item.assetTag;
            document.getElementById('f_license').value = item.license;
        }
    }
});

document.getElementById('addNoteBtn').addEventListener('click', () => openNoteModal(null));
document.getElementById('closeNoteModal').addEventListener('click', closeNoteModal);
document.getElementById('cancelNoteBtn').addEventListener('click', closeNoteModal);
document.getElementById('saveNoteBtn').addEventListener('click', saveNoteModal);
document.getElementById('noteOverlay').addEventListener('click', (e) => { if (e.target.id === 'noteOverlay') closeNoteModal(); });

// Trash modal
document.getElementById('trashBtn').addEventListener('click', openTrashModal);
document.getElementById('closeTrashModal').addEventListener('click', closeTrashModal);
document.getElementById('trashDoneBtn').addEventListener('click', closeTrashModal);
document.getElementById('trashOverlay').addEventListener('click', (e) => { if (e.target.id === 'trashOverlay') closeTrashModal(); });

// Laptop Pool modal (list)
document.getElementById('inventoryBtn').addEventListener('click', openInventoryModal);
document.getElementById('closeInventoryModal').addEventListener('click', closeInventoryModal);
document.getElementById('inventoryDoneBtn').addEventListener('click', closeInventoryModal);
document.getElementById('addInventoryBtn').addEventListener('click', () => openInventoryFormModal(null));
document.getElementById('inventoryOverlay').addEventListener('click', (e) => { if (e.target.id === 'inventoryOverlay') closeInventoryModal(); });

// Laptop Pool modal (add/edit form)
document.getElementById('closeInventoryFormModal').addEventListener('click', closeInventoryFormModal);
document.getElementById('cancelInventoryFormBtn').addEventListener('click', closeInventoryFormModal);
document.getElementById('saveInventoryFormBtn').addEventListener('click', saveInventoryForm);
document.getElementById('inventoryFormOverlay').addEventListener('click', (e) => { if (e.target.id === 'inventoryFormOverlay') closeInventoryFormModal(); });

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeModal(); closeDetail(); closeNoteModal(); closeTrashModal();
        closeInventoryFormModal(); closeInventoryModal();
    }
});

document.getElementById('exportBtn').addEventListener('click', exportCSV);
document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleCSVImport(file);
    e.target.value = '';
});

document.getElementById('clearMonthFilter').addEventListener('click', () => { state.filters.month = null; resetTableView(); renderAll(); });
document.getElementById('prevYearBtn').addEventListener('click', () => { state.filters.year--; renderMonthStrip(); });
document.getElementById('nextYearBtn').addEventListener('click', () => { state.filters.year++; renderMonthStrip(); });

document.getElementById('searchInput').addEventListener('input', (e) => { state.filters.search = e.target.value; resetTableView(); renderTable(); });
document.getElementById('deptFilter').addEventListener('change', (e) => { state.filters.dept = e.target.value; resetTableView(); renderTable(); });
document.getElementById('licenseFilter').addEventListener('change', (e) => { state.filters.license = e.target.value; resetTableView(); renderTable(); });
document.getElementById('statusFilter').addEventListener('change', (e) => { state.filters.status = e.target.value; resetTableView(); renderTable(); });
document.getElementById('clearFilters').addEventListener('click', () => {
    state.filters = { month: state.filters.month, year: state.filters.year, dept: '', license: '', status: '', search: '', upcomingOnly: false };
    document.getElementById('searchInput').value = '';
    document.getElementById('deptFilter').value = '';
    document.getElementById('licenseFilter').value = '';
    document.getElementById('statusFilter').value = '';
    resetTableView();
    renderTable();
});

document.getElementById('showAllStaffBtn').addEventListener('click', () => {
    state.filters.upcomingOnly = false;
    resetTableView();
    renderTable();
});

// Select-all checkbox in the table header (IT only — the <th> only exists
// in the DOM when isIT() is true, handled in render.js's table head render,
// but the listener is safe to attach unconditionally here since it just
// won't find the element for HR).
document.addEventListener('change', (e) => {
    if (e.target.id === 'selectAllCheckbox') {
        const checked = e.target.checked;
        document.querySelectorAll('#tableBody .row-select').forEach(cb => {
            cb.checked = checked;
            if (checked) state.selectedIds.add(cb.dataset.id);
            else state.selectedIds.delete(cb.dataset.id);
        });
        renderBulkBar();
    }
});

(async () => {
    const user = await checkSession();
    if (!user) return; // checkSession already redirected to login.html
    renderUserBar();
    applyRolePermissions();
    loadRecords();
    loadNotes();
    loadTrashCount();
    loadInventory();
    connectRealtime();
})();
