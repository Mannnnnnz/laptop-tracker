// js/inventory.js
// The "Laptop Available" pool — IT only. A list of laptops (typically
// freed up when a resigned employee's laptop was returned and
// re-inspected) that can be drawn from when setting up a new joiner,
// instead of always assuming a fresh asset tag.
//
// Two ways this connects to the rest of the app:
//   1. The "Laptop Pool" modal (this file) — add/edit/delete/retire items,
//      opened via the topbar button (IT only).
//   2. js/modal.js's assignment form has an "Assign from available pool"
//      dropdown that reads state.inventory (populated here) and, on save,
//      calls markInventoryItemAssigned() for whichever item was picked.

// Called from js/modal.js's saveModal() when a new/edited assignment used
// a pool laptop via the "Assign from available pool" dropdown — flips
// that pool item to Assigned so it drops out of the available list.
async function markInventoryItemAssigned(id) {
    const item = state.inventory.find(i => i.id === id);
    if (!item) return;
    try {
        await fetch('api/inventory.php', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...inventoryItemToPayload(item), status: 'Assigned' })
        });
    } catch (e) {
        console.error('Could not mark pool item as assigned', e);
    }
    loadInventory();
}

async function loadInventory() {
    if (!isIT()) return; // HR never sees this feature
    try {
        const res = await fetch('api/inventory.php');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        state.inventory = await res.json();
    } catch (e) {
        console.error('Load inventory error', e);
        state.inventory = [];
    }
    updateInventoryCountBadge();
}

function getAvailableInventory() {
    return state.inventory.filter(i => i.status === 'Available');
}

function updateInventoryCountBadge() {
    const badge = document.getElementById('inventoryCount');
    if (!badge) return;
    const count = getAvailableInventory().length;
    badge.textContent = count > 0 ? count : '';
    badge.style.display = count > 0 ? 'inline-flex' : 'none';
}

async function openInventoryModal() {
    document.getElementById('inventoryOverlay').classList.add('open');
    document.getElementById('inventoryList').innerHTML = `<div class="notes-empty">Loading…</div>`;
    await loadInventory();
    renderInventoryList();
}

function closeInventoryModal() {
    document.getElementById('inventoryOverlay').classList.remove('open');
}

function renderInventoryList() {
    const el = document.getElementById('inventoryList');
    if (!state.inventory.length) {
        el.innerHTML = `<div class="notes-empty">No laptops in the pool yet. Add one below, or use "Return to pool" on a resigned employee's record.</div>`;
        return;
    }
    el.innerHTML = state.inventory.map(item => `
    <div class="inventory-item">
      <div class="inventory-item-body">
        <div class="inventory-item-top">
          <span class="asset inventory-item-tag">${item.assetTag}</span>
          <span class="inv-status-badge inv-status-${item.status.toLowerCase()}">${item.status}</span>
        </div>
        <div class="inventory-item-meta">
          ${item.model ? item.model + ' · ' : ''}${item.license} · Condition: ${item.conditionNote}
        </div>
        ${item.sourceNote ? `<div class="inventory-item-source">${escapeHtmlInv(item.sourceNote)}</div>` : ''}
      </div>
      <div class="inventory-item-actions">
        ${item.status === 'Assigned'
            ? `<button class="btn btn-ghost" data-inv-action="mark-available" data-inv-id="${item.id}">Mark Available</button>`
            : `<button class="btn btn-ghost" data-inv-action="mark-assigned" data-inv-id="${item.id}">Mark Assigned</button>`}
        <button class="icon-btn" data-inv-action="edit" data-inv-id="${item.id}" title="Edit" aria-label="Edit">✎</button>
        <button class="icon-btn danger" data-inv-action="delete" data-inv-id="${item.id}" title="Remove from pool" aria-label="Remove from pool">🗑</button>
      </div>
    </div>
  `).join('');

    el.querySelectorAll('[data-inv-action]').forEach(btn => {
        btn.addEventListener('click', () => onInventoryAction(btn.dataset.invAction, btn.dataset.invId));
    });
}

function escapeHtmlInv(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

function onInventoryAction(action, id) {
    const item = state.inventory.find(i => String(i.id) === String(id));
    if (!item) return;

    if (action === 'edit') {
        openInventoryFormModal(item);
    } else if (action === 'delete') {
        deleteInventoryItem(item);
    } else if (action === 'mark-available') {
        setInventoryStatus(item, 'Available');
    } else if (action === 'mark-assigned') {
        setInventoryStatus(item, 'Assigned');
    }
}

async function setInventoryStatus(item, status) {
    try {
        await fetch('api/inventory.php', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...inventoryItemToPayload(item), status })
        });
    } catch (e) {
        alert('Could not update the pool item. Check your connection.');
        return;
    }
    await loadInventory();
    renderInventoryList();
}

async function deleteInventoryItem(item) {
    if (!confirm(`Remove ${item.assetTag} from the pool? This cannot be undone.`)) return;
    try {
        await fetch('api/inventory.php', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: item.id })
        });
    } catch (e) {
        alert('Could not remove the item. Check your connection.');
        return;
    }
    await loadInventory();
    renderInventoryList();
}

function inventoryItemToPayload(item) {
    return {
        id: item.id, assetTag: item.assetTag, model: item.model,
        license: item.license, conditionNote: item.conditionNote,
        status: item.status, sourceNote: item.sourceNote
    };
}

// --- Add/Edit pool item form (a small nested modal over the pool list) ---

let editingInventoryId = null;

function openInventoryFormModal(item) {
    editingInventoryId = item ? item.id : null;
    document.getElementById('invFormTitle').textContent = item ? 'Edit laptop' : 'Add laptop to pool';
    document.getElementById('inv_assetTag').value = item ? item.assetTag : '';
    document.getElementById('inv_model').value = item ? (item.model || '') : '';
    document.getElementById('inv_license').value = item ? item.license : 'Basic';
    document.getElementById('inv_condition').value = item ? item.conditionNote : 'Good';
    document.getElementById('inv_sourceNote').value = item ? (item.sourceNote || '') : '';
    document.getElementById('inv_warrantyExpiry').value = item ? (item.warrantyExpiry || '') : '';
    document.getElementById('inventoryFormOverlay').classList.add('open');
    document.getElementById('inv_assetTag').focus();
}

function closeInventoryFormModal() {
    document.getElementById('inventoryFormOverlay').classList.remove('open');
    editingInventoryId = null;
}

async function saveInventoryForm() {
    const assetTag = document.getElementById('inv_assetTag').value.trim();
    if (!assetTag) {
        alert('Asset tag is required.');
        return;
    }
    const payload = {
        assetTag,
        model: document.getElementById('inv_model').value.trim(),
        license: document.getElementById('inv_license').value,
        conditionNote: document.getElementById('inv_condition').value,
        sourceNote: document.getElementById('inv_sourceNote').value.trim(),
        warrantyExpiry: document.getElementById('inv_warrantyExpiry').value || null,
    };

    try {
        if (editingInventoryId) {
            const existing = state.inventory.find(i => i.id === editingInventoryId);
            await fetch('api/inventory.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...payload, id: editingInventoryId, status: existing ? existing.status : 'Available' })
            });
        } else {
            const res = await fetch('api/inventory.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Could not add this laptop.');
                return;
            }
        }
    } catch (e) {
        alert('Could not save. Check your connection to the server.');
        return;
    }

    closeInventoryFormModal();
    await loadInventory();
    renderInventoryList();
}

// --- "Return to pool" quick action, used on resigned + returned records ---
// (wired from detail.js / rowActions.js)

async function returnLaptopToPool(record) {
    if (!record.assetTag) {
        alert('This record has no asset tag to add to the pool.');
        return;
    }
    const prefillNote = `Returned from ${record.name || 'unknown employee'}${record.department ? ' (' + record.department + ')' : ''}`;
    if (!confirm(`Add ${record.assetTag} to the Available pool?\n\n${prefillNote}\nCondition: ${record.returnCondition || 'Good'}`)) return;

    try {
        const res = await fetch('api/inventory.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                assetTag: record.assetTag,
                license: record.license || 'Basic',
                conditionNote: record.returnCondition || 'Good',
                sourceNote: prefillNote
            })
        });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || 'Could not add this laptop to the pool.');
            return;
        }
    } catch (e) {
        alert('Could not reach the server. Check your connection.');
        return;
    }

    await loadInventory();
    alert(`${record.assetTag} added to the Available pool.`);
}
