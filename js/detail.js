// js/detail.js
// Read-only employee profile modal.

function openDetail(record) {
    state.detailId = record.id;
    document.getElementById('detailAvatar').innerHTML = avatarHTML(record);
    document.getElementById('d_name').textContent = record.name || 'Unnamed';
    document.getElementById('d_positionDept').textContent = [record.position, record.department].filter(Boolean).join(' · ') || '—';
    document.getElementById('d_badges').innerHTML = statusBadgeHTML(record) +
        (record.laptopRequired === false ? '<span class="estatus estatus-resigned">No laptop needed</span>' : '');
    document.getElementById('d_employeeId').textContent = record.employeeId || '—';
    document.getElementById('d_level').textContent = record.level || '—';
    document.getElementById('d_manager').textContent = record.reportingManager || '—';
    document.getElementById('d_dateJoin').textContent = fmtDate(record.dateJoin);
    document.getElementById('d_email').innerHTML = record.email ? `<a href="mailto:${record.email}">${record.email}</a>` : '—';
    document.getElementById('d_phone').innerHTML = record.phone ? `<a href="tel:${record.phone}">${record.phone}</a>` : '—';
    document.getElementById('d_laptop').textContent = record.laptopRequired === false ? 'Not required' : (record.assetTag || 'Required — not yet assigned');
    document.getElementById('d_license').textContent = record.laptopRequired === false ? '—' : record.license;
    document.getElementById('d_software').textContent = (record.software || []).join(', ') || '—';
    document.getElementById('d_prepared').textContent = record.laptopRequired === false ? 'N/A' : (record.prepared ? `Prepared (${fmtDate(record.preparedDate)})` : 'Pending');
    document.getElementById('d_deployed').textContent = record.laptopRequired === false ? 'N/A' : (record.deployed ? `Deployed (${fmtDate(record.deployedDate)})` : 'Pending');

    const offboardWrap = document.getElementById('d_offboardWrap');
    const reclaimBtn = document.getElementById('detailReclaimBtn');
    const returnToPoolBtn = document.getElementById('detailReturnToPoolBtn');
    const needsReclaim = record.status === 'Resigned' && record.laptopRequired !== false;
    if (needsReclaim || record.status === 'Resigned') {
        offboardWrap.style.display = 'flex';
        const parts = [];
        if (record.laptopRequired !== false) {
            parts.push(record.returned
                ? `Laptop returned ${fmtDate(record.returnDate)}${record.returnCondition ? ' · ' + record.returnCondition : ''}`
                : 'Laptop not yet returned');
        }
        parts.push(record.offboardingDone ? 'Offboarding: Done' : 'Offboarding: Not yet');
        document.getElementById('d_offboard').textContent = parts.join(' · ');
        reclaimBtn.style.display = (isIT() && needsReclaim && !record.returned) ? 'inline-flex' : 'none';
        // Once the laptop's actually back in hand (returned) and has an
        // asset tag to track, offer to add it straight to the available
        // pool — this is the "resigned staff's laptop becomes available
        // for the next joiner" workflow.
        returnToPoolBtn.style.display = (isIT() && needsReclaim && record.returned && record.assetTag) ? 'inline-flex' : 'none';
    } else {
        offboardWrap.style.display = 'none';
        reclaimBtn.style.display = 'none';
        returnToPoolBtn.style.display = 'none';
    }

    // Edit is available to both roles (HR is restricted to the Employee
    // section once the modal opens); Delete stays IT-only.
    document.getElementById('detailEditBtn').style.display = '';
    document.getElementById('detailDeleteBtn').style.display = isIT() ? '' : 'none';

    const remarkWrap = document.getElementById('d_remarkWrap');
    if (record.remark) { remarkWrap.style.display = 'flex'; document.getElementById('d_remark').textContent = record.remark; }
    else remarkWrap.style.display = 'none';
    document.getElementById('detailOverlay').classList.add('open');
}

function closeDetail() {
    document.getElementById('detailOverlay').classList.remove('open');
    state.detailId = null;
}
