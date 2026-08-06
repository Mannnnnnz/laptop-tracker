// js/maintenance.js
// Maintenance History page. Records are identified by asset_tag (free
// text, matched loosely against assignments/laptop_inventory — no FK,
// same reasoning as api/maintenance.php's header comment). Writes are IT
// only; both roles can view.

const MAINTENANCE_TYPES = [
    'Hardware Repair', 'Software Repair', 'Hardware Upgrade',
    'Preventive Maintenance', 'Cleaning', 'Operating System Installation', 'Others'
];

let allMaintenance = [];
let editingMaintenanceId = null;
let currentAttachment = '';

async function initMaintenancePage() {
    const user = await checkSession();
    if (!user) return;
    renderUserBar();

    document.getElementById('addMaintenanceBtn').style.display = isIT() ? 'inline-flex' : 'none';

    document.getElementById('maint_type').innerHTML = MAINTENANCE_TYPES.map(t => `<option value="${t}">${t}</option>`).join('');
    document.getElementById('maintTypeFilter').innerHTML = '<option value="">All types</option>' +
        MAINTENANCE_TYPES.map(t => `<option value="${t}">${t}</option>`).join('');

    await Promise.all([loadMaintenance(), loadAssetTagOptions()]);
    renderMaintTable();
    wireMaintFilters();
}

async function loadMaintenance() {
    try {
        const res = await fetch('api/maintenance.php');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        allMaintenance = await res.json();
    } catch (e) {
        console.error('Load maintenance error', e);
        allMaintenance = [];
    }
}

// Populates the asset-tag datalist in the add/edit form from whatever
// asset tags currently exist — currently assigned laptops (any role can
// see these via sync.php) plus pool laptops (IT only, inventory.php).
// This is a convenience only; the field accepts free text, so a laptop
// that's been removed from both lists can still get a maintenance record.
async function loadAssetTagOptions() {
    const tags = new Set();
    try {
        const res = await fetch('api/sync.php');
        if (res.ok) {
            const records = await res.json();
            records.forEach(r => { if (r.assetTag) tags.add(r.assetTag); });
        }
    } catch (e) { /* non-fatal — datalist just stays shorter */ }

    if (isIT()) {
        try {
            const res = await fetch('api/inventory.php');
            if (res.ok) {
                const items = await res.json();
                items.forEach(i => { if (i.assetTag) tags.add(i.assetTag); });
            }
        } catch (e) { /* non-fatal */ }
    }

    document.getElementById('maintAssetTagList').innerHTML =
        [...tags].sort().map(t => `<option value="${t}">`).join('');
}

function wireMaintFilters() {
    document.getElementById('maintSearchInput').addEventListener('input', renderMaintTable);
    document.getElementById('maintTypeFilter').addEventListener('change', renderMaintTable);
    document.getElementById('maintStatusFilter').addEventListener('change', renderMaintTable);
    document.getElementById('maintClearFilters').addEventListener('click', () => {
        document.getElementById('maintSearchInput').value = '';
        document.getElementById('maintTypeFilter').value = '';
        document.getElementById('maintStatusFilter').value = '';
        renderMaintTable();
    });
}

function getFilteredMaintenance() {
    const search = document.getElementById('maintSearchInput').value.trim().toLowerCase();
    const type = document.getElementById('maintTypeFilter').value;
    const status = document.getElementById('maintStatusFilter').value;
    return allMaintenance.filter(m => {
        if (type && m.maintenanceType !== type) return false;
        if (status && m.status !== status) return false;
        if (search) {
            const hay = [m.assetTag, m.technician, m.description, m.notes].join(' ').toLowerCase();
            if (!hay.includes(search)) return false;
        }
        return true;
    });
}

function maintStatusBadgeClass(status) {
    if (status === 'Completed') return 'badge-maint-completed';
    if (status === 'In Progress') return 'badge-maint-progress';
    if (status === 'Cancelled') return 'badge-maint-cancelled';
    return 'badge-maint-pending';
}

function renderMaintTable() {
    const filtered = getFilteredMaintenance();
    const body = document.getElementById('maintTableBody');
    const empty = document.getElementById('maintEmptyState');

    if (!filtered.length) {
        body.innerHTML = '';
        empty.style.display = 'block';
        empty.querySelector('.display').textContent = allMaintenance.length ? 'No records match your filters' : 'No maintenance records yet';
        return;
    }
    empty.style.display = 'none';

    body.innerHTML = filtered.map(m => `
    <tr>
      <td>${fmtDate(m.maintenanceDate)}</td>
      <td><button class="asset-link" data-timeline-tag="${escapeHtmlMaint(m.assetTag)}">${escapeHtmlMaint(m.assetTag)}</button></td>
      <td>${escapeHtmlMaint(m.maintenanceType)}</td>
      <td>${m.technician ? escapeHtmlMaint(m.technician) : '—'}</td>
      <td class="mono">${m.cost !== null ? 'RM ' + Number(m.cost).toFixed(2) : '—'}</td>
      <td><span class="badge-maint ${maintStatusBadgeClass(m.status)}">${m.status}</span></td>
      <td class="remark-cell">${m.description ? escapeHtmlMaint(m.description) : '—'}</td>
      <td>
        <div class="row-actions">
          ${m.attachment ? `<a class="icon-btn" href="maintenance_uploads/${m.attachment}" target="_blank" rel="noopener" title="View attachment" aria-label="View attachment">📎</a>` : ''}
          ${isIT() ? `
          <button class="icon-btn" data-maint-action="edit" data-maint-id="${m.id}" title="Edit" aria-label="Edit">✎</button>
          <button class="icon-btn danger" data-maint-action="delete" data-maint-id="${m.id}" title="Delete" aria-label="Delete">🗑</button>
          ` : ''}
        </div>
      </td>
    </tr>
  `).join('');

    body.querySelectorAll('[data-timeline-tag]').forEach(btn => {
        btn.addEventListener('click', () => openTimeline(btn.dataset.timelineTag));
    });
    body.querySelectorAll('[data-maint-action]').forEach(btn => {
        btn.addEventListener('click', () => onMaintAction(btn.dataset.maintAction, btn.dataset.maintId));
    });
}

function escapeHtmlMaint(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

function onMaintAction(action, id) {
    const rec = allMaintenance.find(m => String(m.id) === String(id));
    if (!rec) return;
    if (action === 'edit') openMaintFormModal(rec);
    else if (action === 'delete') deleteMaintenance(rec);
}

// --- Add/Edit form ---

function openMaintFormModal(rec) {
    editingMaintenanceId = rec ? rec.id : null;
    currentAttachment = rec ? (rec.attachment || '') : '';
    document.getElementById('maintFormTitle').textContent = rec ? 'Edit maintenance record' : 'Add maintenance record';
    document.getElementById('maint_assetTag').value = rec ? rec.assetTag : '';
    document.getElementById('maint_date').value = rec ? rec.maintenanceDate : todayISO();
    document.getElementById('maint_type').value = rec ? rec.maintenanceType : 'Others';
    document.getElementById('maint_status').value = rec ? rec.status : 'Pending';
    document.getElementById('maint_technician').value = rec ? (rec.technician || '') : '';
    document.getElementById('maint_cost').value = rec && rec.cost !== null ? rec.cost : '';
    document.getElementById('maint_description').value = rec ? (rec.description || '') : '';
    document.getElementById('maint_notes').value = rec ? (rec.notes || '') : '';
    document.getElementById('maint_attachment').value = '';
    document.getElementById('maint_attachmentCurrent').innerHTML = currentAttachment
        ? `Current: <a href="maintenance_uploads/${currentAttachment}" target="_blank" rel="noopener">${currentAttachment}</a>`
        : '';
    document.getElementById('maintFormOverlay').classList.add('open');
    document.getElementById('maint_assetTag').focus();
}

function closeMaintFormModal() {
    document.getElementById('maintFormOverlay').classList.remove('open');
    editingMaintenanceId = null;
}

async function uploadMaintAttachment(file) {
    const formData = new FormData();
    formData.append('attachment', file);
    try {
        const res = await fetch('api/upload_maintenance_attachment.php', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Attachment upload failed.'); return null; }
        return data.filename;
    } catch (e) {
        alert('Could not upload the attachment. Check your connection.');
        return null;
    }
}

async function saveMaintForm() {
    const assetTag = document.getElementById('maint_assetTag').value.trim();
    const maintenanceDate = document.getElementById('maint_date').value;
    if (!assetTag || !maintenanceDate) {
        alert('Asset tag and maintenance date are required.');
        return;
    }

    const saveBtn = document.getElementById('saveMaintFormBtn');
    const file = document.getElementById('maint_attachment').files[0];
    let attachment = currentAttachment;

    if (file) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Uploading…';
        const filename = await uploadMaintAttachment(file);
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save';
        if (filename) attachment = filename;
        // upload failure: keep whatever attachment was already on the
        // record (or blank for a new one) and continue saving the rest.
    }

    const payload = {
        assetTag,
        maintenanceDate,
        maintenanceType: document.getElementById('maint_type').value,
        status: document.getElementById('maint_status').value,
        technician: document.getElementById('maint_technician').value.trim(),
        cost: document.getElementById('maint_cost').value,
        description: document.getElementById('maint_description').value.trim(),
        notes: document.getElementById('maint_notes').value.trim(),
        attachment,
    };

    try {
        let res;
        if (editingMaintenanceId) {
            res = await fetch('api/maintenance.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...payload, id: editingMaintenanceId })
            });
        } else {
            res = await fetch('api/maintenance.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        }
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Could not save this record.'); return; }
    } catch (e) {
        alert('Could not reach the server. Check your connection.');
        return;
    }

    closeMaintFormModal();
    await Promise.all([loadMaintenance(), loadAssetTagOptions()]);
    renderMaintTable();
}

async function deleteMaintenance(rec) {
    if (!confirm(`Delete this maintenance record for ${rec.assetTag} (${fmtDate(rec.maintenanceDate)})? This cannot be undone.`)) return;
    try {
        const res = await fetch('api/maintenance.php', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: rec.id })
        });
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            alert(data.error || 'Could not delete this record.');
            return;
        }
    } catch (e) {
        alert('Could not reach the server. Check your connection.');
        return;
    }
    await loadMaintenance();
    renderMaintTable();
}

// --- Per-laptop timeline ---

async function openTimeline(assetTag) {
    document.getElementById('maintTimelineTitle').textContent = `Timeline — ${assetTag}`;
    document.getElementById('maintTimelineList').innerHTML = `<div class="notes-empty">Loading…</div>`;
    document.getElementById('maintTimelineOverlay').classList.add('open');

    let records;
    try {
        const res = await fetch(`api/maintenance.php?assetTag=${encodeURIComponent(assetTag)}`);
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        records = await res.json();
    } catch (e) {
        document.getElementById('maintTimelineList').innerHTML = `<div class="notes-empty">Could not load history. Check your connection.</div>`;
        return;
    }

    // Server returns newest-first (for the table); the timeline reads
    // more naturally oldest-first, top to bottom.
    records = records.slice().reverse();

    if (!records.length) {
        document.getElementById('maintTimelineList').innerHTML = `<div class="notes-empty">No maintenance history recorded for this laptop yet.</div>`;
        return;
    }

    document.getElementById('maintTimelineList').innerHTML = records.map((m, i) => `
    <div class="maint-timeline-item">
      <div class="maint-timeline-marker">
        <span class="maint-timeline-dot"></span>
        ${i < records.length - 1 ? '<span class="maint-timeline-line"></span>' : ''}
      </div>
      <div class="maint-timeline-body">
        <div class="maint-timeline-date">${fmtDate(m.maintenanceDate)}</div>
        <div class="maint-timeline-title">${escapeHtmlMaint(m.maintenanceType)}</div>
        ${m.description ? `<div class="maint-timeline-desc">${escapeHtmlMaint(m.description)}</div>` : ''}
        <div class="maint-timeline-meta">
          <span class="badge-maint ${maintStatusBadgeClass(m.status)}">${m.status}</span>
          ${m.technician ? `<span>${escapeHtmlMaint(m.technician)}</span>` : ''}
          ${m.cost !== null ? `<span>RM ${Number(m.cost).toFixed(2)}</span>` : ''}
          ${m.attachment ? `<a href="maintenance_uploads/${m.attachment}" target="_blank" rel="noopener">📎 Attachment</a>` : ''}
        </div>
        ${m.notes ? `<div class="maint-timeline-notes">${escapeHtmlMaint(m.notes)}</div>` : ''}
      </div>
    </div>
  `).join('');
}

function closeTimelineModal() {
    document.getElementById('maintTimelineOverlay').classList.remove('open');
}

document.getElementById('addMaintenanceBtn').addEventListener('click', () => openMaintFormModal(null));
document.getElementById('closeMaintFormModal').addEventListener('click', closeMaintFormModal);
document.getElementById('cancelMaintFormBtn').addEventListener('click', closeMaintFormModal);
document.getElementById('saveMaintFormBtn').addEventListener('click', saveMaintForm);
document.getElementById('maintFormOverlay').addEventListener('click', (e) => { if (e.target.id === 'maintFormOverlay') closeMaintFormModal(); });

document.getElementById('closeMaintTimelineModal').addEventListener('click', closeTimelineModal);
document.getElementById('maintTimelineDoneBtn').addEventListener('click', closeTimelineModal);
document.getElementById('maintTimelineOverlay').addEventListener('click', (e) => { if (e.target.id === 'maintTimelineOverlay') closeTimelineModal(); });

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMaintFormModal(); closeTimelineModal(); } });

document.addEventListener('DOMContentLoaded', initMaintenancePage);
