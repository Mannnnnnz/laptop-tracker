// js/modal.js
// New/Edit assignment modal: populate, save, and photo resizing.
//
// Role note: HR may open this modal to edit an EXISTING record, but only
// the "Employee" section fields are enabled for them — everything else is
// shown but disabled (view-only), so they can see context without editing
// it. This is a UX convenience only; the real restriction is enforced
// server-side in api/sync.php, which discards any non-Employee-section
// change HR's browser might send regardless of what this form allows.

// Fields disabled for HR — everything outside "Employee" section and Remark.
// Remark stays editable per the latest requirement (Employee + Remark only).
const NON_EMPLOYEE_FIELD_IDS = [
    'f_laptopRequired', 'f_assetTag', 'f_license',
    'f_prepared', 'f_deployed',
    'f_returned', 'f_returnCondition', 'f_returnDate', 'f_offboardingDone'
];

// Shown inside the round preview circle when no photo is set yet — matches
// the upload-cloud icon already in the dropzone markup (index.html).
const PHOTO_PLACEHOLDER_ICON_SVG = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
         stroke-linecap="round" stroke-linejoin="round" style="width:26px;height:26px;">
        <rect x="3" y="3" width="18" height="18" rx="3"></rect>
        <circle cx="9" cy="9" r="1.75"></circle>
        <path d="M21 15l-5-5-9 9"></path>
    </svg>
`;

// Drag-and-drop wiring for the photo dropzone. Set up once at load (the
// dropzone element itself is static markup in index.html, never
// re-created), rather than re-attached every time the modal opens.
function initPhotoDropzone() {
    const zone = document.getElementById('photoDropzone');
    const input = document.getElementById('f_photo');
    if (!zone || !input) return;

    // Dragging over: highlight. 'dragover' must preventDefault or the
    // browser won't allow a drop at all.
    ['dragenter', 'dragover'].forEach(evt => {
        zone.addEventListener(evt, (e) => {
            e.preventDefault();
            zone.classList.add('dragover');
        });
    });
    ['dragleave', 'dragend'].forEach(evt => {
        zone.addEventListener(evt, () => zone.classList.remove('dragover'));
    });
    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            alert('Please drop an image file (JPG, PNG, or WEBP).');
            return;
        }
        // Reflect the dropped file into the real <input type="file"> so
        // the rest of the form (saveModal's FileList read) works exactly
        // the same whether the photo came from a click or a drop —
        // DataTransfer is the standard way to set a file input's value
        // programmatically, since you can't assign to .files directly.
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        previewPhotoLocally(file);
    });

    // Enter/Space activates the click, since the dropzone is a
    // role="button" for keyboard/screen-reader users.
    zone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            input.click();
        }
    });
}

function buildSoftwareChecks(selected, disabled) {
    const el = document.getElementById('softwareChecks');
    el.innerHTML = SOFTWARE_OPTIONS.map(opt => `
    <label class="chk">
      <input type="checkbox" value="${opt}" ${selected.includes(opt) ? 'checked' : ''} ${disabled ? 'disabled' : ''}> ${opt}
    </label>
  `).join('');
}

function resizePhotoToBlob(file, cb) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const size = 160;
            const canvas = document.createElement('canvas');
            canvas.width = size; canvas.height = size;
            const ctx = canvas.getContext('2d');
            const scale = Math.max(size / img.width, size / img.height);
            const w = img.width * scale, h = img.height * scale;
            ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
            canvas.toBlob(cb, 'image/jpeg', 0.82);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

// Uploads an already-resized photo blob to the server and returns the
// filename it was saved as (or null on failure, with an alert shown).
async function uploadPhotoBlob(blob) {
    const formData = new FormData();
    formData.append('photo', blob, 'photo.jpg');
    try {
        const res = await fetch('api/upload_photo.php', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || 'Photo upload failed.');
            return null;
        }
        return data.filename;
    } catch (e) {
        alert('Could not upload the photo. Check your connection to the server.');
        return null;
    }
}

// Instant local preview the moment a file is picked, before it's uploaded —
// pure UX, doesn't touch the server.
function previewPhotoLocally(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        document.getElementById('photoPreview').innerHTML = `<img src="${e.target.result}" alt="">`;
    };
    reader.readAsDataURL(file);
}

function openModal(record) {
    // Both IT and HR may open this modal now, for new or existing records.
    // HR just has most fields disabled below.
    const readOnlyMode = !isIT(); // HR — Employee section + Remark only

    state.editingId = record ? record.id : null;
    document.getElementById('modalTitle').textContent = record ? 'Edit assignment' : 'New assignment';

    let hint = document.getElementById('modalRoleHint');
    if (readOnlyMode) {
        if (!hint) {
            hint = document.createElement('p');
            hint.id = 'modalRoleHint';
            hint.style.cssText = 'font-size:12px;color:var(--ink-faint);margin:-4px 24px 0;';
            document.querySelector('#overlay .modal-head').insertAdjacentElement('afterend', hint);
        }
        hint.textContent = 'HR accounts can set Employee details and Remark only — laptop and offboarding fields are handled by IT.';
        hint.style.display = 'block';
    } else if (hint) {
        hint.style.display = 'none';
    }

    document.getElementById('f_dateJoin').value = record ? record.dateJoin : todayISO();
    document.getElementById('f_name').value = record ? record.name : '';
    document.getElementById('f_department').value = record ? record.department : '';
    document.getElementById('f_assetTag').value = record ? record.assetTag : '';
    document.getElementById('f_license').value = record ? record.license : 'Basic';
    document.getElementById('f_prepared').checked = record ? !!record.prepared : false;
    document.getElementById('f_deployed').checked = record ? !!record.deployed : false;
    document.getElementById('f_remark').value = record ? record.remark : '';
    document.getElementById('f_employeeId').value = record ? (record.employeeId || '') : '';
    document.getElementById('f_position').value = record ? (record.position || '') : '';
    document.getElementById('f_level').value = record ? (record.level || '') : '';
    document.getElementById('f_reportingManager').value = record ? (record.reportingManager || '') : '';
    document.getElementById('f_emailUser').value = record ? emailToUsername(record.email || '') : '';
    document.getElementById('f_phone').value = record ? (record.phone || '') : '';
    document.getElementById('f_status').value = record ? (record.status || 'Active') : 'Active';
    document.getElementById('f_laptopRequired').checked = record ? record.laptopRequired !== false : true;
    document.getElementById('f_returned').checked = record ? !!record.returned : false;
    document.getElementById('f_returnCondition').value = record ? (record.returnCondition || '') : '';
    document.getElementById('f_returnDate').value = record ? (record.returnDate || '') : '';
    document.getElementById('f_offboardingDone').checked = record ? !!record.offboardingDone : false;
    document.getElementById('f_photo').value = '';
    state.currentPhoto = record ? (record.photo || '') : '';
    const preview = document.getElementById('photoPreview');
    const existingSrc = photoSrc(state.currentPhoto);
    preview.innerHTML = existingSrc ? `<img src="${existingSrc}" alt="">` : PHOTO_PLACEHOLDER_ICON_SVG;
    buildSoftwareChecks(record ? (record.software || []) : [], readOnlyMode);

    // Enable everything first, then disable the non-Employee fields if HR.
    NON_EMPLOYEE_FIELD_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = readOnlyMode;
    });
    document.querySelectorAll('#softwareChecks input').forEach(cb => cb.disabled = readOnlyMode);

    // "Assign from available pool" dropdown — IT only, since it's a
    // laptop-field convenience, same restriction as everything else under
    // Laptop & Software.
    state.selectedInventoryId = null;
    const poolField = document.getElementById('poolFieldWrap');
    const poolSelect = document.getElementById('f_poolLaptop');
    if (poolField && poolSelect) {
        if (readOnlyMode) {
            poolField.style.display = 'none';
        } else {
            poolField.style.display = '';
            const available = getAvailableInventory();
            poolSelect.innerHTML = '<option value="">— Enter asset tag manually —</option>' +
                available.map(item => `<option value="${item.id}">${item.assetTag} — ${item.conditionNote}, ${item.license}${item.model ? ' — ' + item.model : ''}</option>`).join('');
            poolSelect.value = '';
        }
    }

    document.getElementById('overlay').classList.add('open');
    document.getElementById('f_name').focus();
}

function closeModal() {
    document.getElementById('overlay').classList.remove('open');
    state.editingId = null;
}

// Reserves one license seat per name in `names` (see api/license_usage.php
// for the matching/locking rules). Returns { ok: true } on success, or
// { ok: false, shortfalls: [...] } if one or more names have no seats
// left — nothing is deducted in that case (the endpoint is all-or-nothing).
async function reserveLicenseSeats(names) {
    if (!names.length) return { ok: true };
    try {
        const res = await fetch('api/license_usage.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'reserve', names })
        });
        const data = await res.json();
        if (!res.ok) return { ok: false, shortfalls: data.shortfalls || names, error: data.error };
        return { ok: true };
    } catch (e) {
        // Network failure — fail closed (don't let the save proceed as if
        // seats were reserved when we can't actually confirm that).
        return { ok: false, shortfalls: names, error: 'Could not reach the server to check license availability.' };
    }
}

// Restores one license seat per name in `names`. Fire-and-forget from the
// caller's point of view (always "succeeds" — worst case a seat count is
// off until someone notices, same tolerance as other best-effort syncs in
// this app like loadTrashCount()).
async function releaseLicenseSeats(names) {
    if (!names.length) return;
    try {
        await fetch('api/license_usage.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'release', names })
        });
    } catch (e) {
        console.error('Could not release license seat(s) for', names, e);
    }
}

async function saveModal() {
    const name = document.getElementById('f_name').value.trim();
    const dateJoin = document.getElementById('f_dateJoin').value;
    if (!name || !dateJoin) {
        alert('Please fill in Date join and Name — both are required.');
        return;
    }
    const software = [...document.querySelectorAll('#softwareChecks input:checked')].map(c => c.value);

    // Diff against whatever this record's software list was before, so we
    // only reserve/release the DELTA — not the whole list every save.
    // New record: prevSoftware is empty, so everything checked is "added."
    const existingRecord = state.editingId ? state.records.find(r => r.id === state.editingId) : null;
    const prevSoftware = existingRecord ? (existingRecord.software || []) : [];
    const addedSoftware = software.filter(s => !prevSoftware.includes(s));
    const removedSoftware = prevSoftware.filter(s => !software.includes(s));

    if (addedSoftware.length) {
        const reserveResult = await reserveLicenseSeats(addedSoftware);
        if (!reserveResult.ok) {
            alert(
                (reserveResult.shortfalls && reserveResult.shortfalls.length
                    ? `No license seats available for: ${reserveResult.shortfalls.join(', ')}.`
                    : (reserveResult.error || 'Could not reserve license seats.')) +
                '\n\nUncheck the software above, free up a seat from another employee, or increase the total on the Software Licenses page.'
            );
            return; // block the save entirely — nothing was reserved
        }
    }

    const prepared = document.getElementById('f_prepared').checked;
    const deployed = document.getElementById('f_deployed').checked;
    const returned = document.getElementById('f_returned').checked;
    const returnDate = returned ? (document.getElementById('f_returnDate').value || todayISO()) : null;
    const commonFields = {
        dateJoin, name,
        department: document.getElementById('f_department').value.trim(),
        assetTag: document.getElementById('f_assetTag').value.trim(),
        license: document.getElementById('f_license').value,
        software, prepared, deployed,
        returned, returnDate,
        returnCondition: document.getElementById('f_returnCondition').value,
        offboardingDone: document.getElementById('f_offboardingDone').checked,
        remark: document.getElementById('f_remark').value.trim(),
        employeeId: document.getElementById('f_employeeId').value.trim(),
        position: document.getElementById('f_position').value.trim(),
        level: document.getElementById('f_level').value.trim(),
        reportingManager: document.getElementById('f_reportingManager').value.trim(),
        email: usernameToEmail(document.getElementById('f_emailUser').value.trim()),
        phone: document.getElementById('f_phone').value.trim(),
        status: document.getElementById('f_status').value,
        laptopRequired: document.getElementById('f_laptopRequired').checked,
        photo: state.currentPhoto,
    };

    const finishSave = async () => {
        if (state.editingId) {
            const rec = state.records.find(r => r.id === state.editingId);
            const wasPrepared = rec.prepared, wasDeployed = rec.deployed;
            Object.assign(rec, commonFields);
            if (prepared && !wasPrepared) rec.preparedDate = todayISO();
            if (!prepared) rec.preparedDate = null;
            if (deployed && !wasDeployed) rec.deployedDate = todayISO();
            if (!deployed) rec.deployedDate = null;
            maybeAutoActivate(rec);
        } else {
            const newRec = {
                id: uid(), ...commonFields,
                preparedDate: prepared ? todayISO() : null,
                deployedDate: deployed ? todayISO() : null,
            };
            maybeAutoActivate(newRec);
            state.records.push(newRec);
        }
        const saved = await saveRecords();
        renderAll();
        closeModal();

        // Only now — after we know whether the record actually saved —
        // settle the license seats. A successful save means the newly
        // checked software (already reserved above) and newly unchecked
        // software both really happened, so: release the removed seats,
        // and leave the added ones reserved. A failed save means the
        // added reservation from earlier doesn't correspond to anything
        // that actually got saved, so give those seats back; the removed
        // seats never left the pool (the record's old software list is
        // still what's on record until a save actually succeeds), so
        // there's nothing to release for those.
        if (saved) {
            releaseLicenseSeats(removedSoftware);
        } else if (addedSoftware.length) {
            releaseLicenseSeats(addedSoftware);
        }

        // If this assignment used a laptop from the available pool, flip
        // that pool item to Assigned so it drops out of the available list.
        if (state.selectedInventoryId) {
            markInventoryItemAssigned(state.selectedInventoryId);
            state.selectedInventoryId = null;
        }
    };

    const photoFile = document.getElementById('f_photo').files[0];
    if (photoFile) {
        const saveBtn = document.getElementById('saveBtn');
        saveBtn.disabled = true;
        saveBtn.textContent = 'Uploading photo…';
        resizePhotoToBlob(photoFile, async (blob) => {
            const filename = await uploadPhotoBlob(blob);
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save assignment';
            if (filename) {
                state.currentPhoto = filename;
                commonFields.photo = filename;
            }
            // If the upload failed, filename is null and commonFields.photo
            // keeps whatever photo was already on the record (or blank for
            // a new one) — the rest of the save still goes through.
            finishSave();
        });
    } else {
        finishSave();
    }
}

document.addEventListener('DOMContentLoaded', initPhotoDropzone);
