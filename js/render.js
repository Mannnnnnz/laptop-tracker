// js/render.js
// All DOM rendering: stats, attention list, month timeline, upcoming joiners, main table.

function getFiltered() {
    const filters = state.filters;
    return state.records.filter(r => {
        // upcomingOnly only applies when no specific month is picked — once
        // someone clicks a month in the timeline (past or future), that's
        // an explicit request to browse that month, so it should show
        // regardless of whether it's already passed.
        if (filters.upcomingOnly && filters.month === null && (!r.dateJoin || daysUntil(r.dateJoin) < 0)) return false;
        if (filters.month !== null && (monthIndex(r.dateJoin) !== filters.month || yearOf(r.dateJoin) !== filters.year)) return false;
        if (filters.dept && r.department !== filters.dept) return false;
        if (filters.license && r.license !== filters.license) return false;
        if (filters.status === 'pending-prepare' && r.prepared) return false;
        if (filters.status === 'pending-deploy' && r.deployed) return false;
        if (filters.status === 'complete' && !(r.prepared && r.deployed)) return false;
        if (filters.search) {
            const s = filters.search.toLowerCase();
            const hay = [r.name, r.department, r.assetTag, r.remark].join(' ').toLowerCase();
            if (!hay.includes(s)) return false;
        }
        return true;
    }).sort((a, b) => (a.dateJoin || '').localeCompare(b.dateJoin || ''));
}

function getUpcoming() {
    return state.records
        .filter(r => r.dateJoin && daysUntil(r.dateJoin) > 0)
        .sort((a, b) => a.dateJoin.localeCompare(b.dateJoin));
}

function renderStats() {
    const total = state.records.length;
    const upcoming = getUpcoming().length;
    const pendingPrepare = state.records.filter(r => r.laptopRequired !== false && !r.prepared).length;
    const pendingDeploy = state.records.filter(r => r.laptopRequired !== false && !r.deployed).length;
    const el = document.getElementById('statsRow');
    el.innerHTML = `
    <div class="stat-card"><div class="num">${total}</div><div class="lbl">Total assignments</div></div>
    <div class="stat-card"><div class="num">${upcoming}</div><div class="lbl">Upcoming joiners</div></div>
    <div class="stat-card warn"><div class="num">${pendingPrepare}</div><div class="lbl">Awaiting prepare</div></div>
    <div class="stat-card warn"><div class="num">${pendingDeploy}</div><div class="lbl">Awaiting deploy</div></div>
  `;
}

function avatarHTML(r) {
    const src = photoSrc(r.photo);
    return src ? `<img src="${src}" alt="">` : initials(r.name);
}

function statusBadgeHTML(r) {
    const s = r.status || 'Active';
    const clsMap = { Resigned: 'estatus-resigned', Contract: 'estatus-contract', Incoming: 'estatus-incoming' };
    const cls = clsMap[s] || 'estatus-active';
    return `<span class="estatus ${cls}">${s}</span>`;
}

function getAttentionItems() {
    const items = [];
    state.records.forEach(r => {
        const laptopReq = r.laptopRequired !== false;
        if (laptopReq && r.dateJoin) {
            const d = daysUntil(r.dateJoin);
            if (d <= 0 && r.prepared && !r.deployed) {
                items.push({ r, rank: 0, cls: 'urgent', label: `Joined ${fmtDate(r.dateJoin)} — prepared but not yet deployed` });
            }
        }
        if (r.status === 'Resigned' && laptopReq && !r.returned) {
            items.push({ r, rank: 1, cls: 'reclaim', label: 'Resigned — laptop not yet returned' });
        }
        if (r.status === 'Resigned' && !r.offboardingDone) {
            items.push({ r, rank: 2, cls: 'reclaim', label: 'Resigned — offboarding process not marked done' });
        }
    });
    return items.sort((a, b) => a.rank - b.rank);
}

function renderAttention() {
    const items = getAttentionItems();
    const countEl = document.getElementById('attnCount');
    countEl.textContent = items.length;
    countEl.classList.toggle('zero', items.length === 0);
    const list = document.getElementById('attnList');
    if (items.length === 0) {
        list.innerHTML = `<div class="attn-empty">✓ Nothing needs attention right now.</div>`;
        return;
    }
    list.innerHTML = items.map(it => `
    <div class="attn-item ${it.cls}" data-id="${it.r.id}">
      <div class="attn-flag"></div>
      <div class="attn-body">
        <div class="attn-name">${it.r.name || 'Unnamed'}${it.r.department ? ' · ' + it.r.department : ''}</div>
        <div class="attn-reason">${it.label}</div>
      </div>
    </div>
  `).join('');
    list.querySelectorAll('.attn-item').forEach(el => {
        el.addEventListener('click', () => {
            const rec = state.records.find(r => r.id === el.dataset.id);
            if (rec) openDetail(rec);
        });
    });
}

function renderUpcoming() {
    const upcoming = getUpcoming();
    document.getElementById('upcomingCount').textContent = upcoming.length
        ? `${upcoming.length} joiner${upcoming.length > 1 ? 's' : ''} on the way`
        : '';
    const strip = document.getElementById('upcomingStrip');
    if (upcoming.length === 0) {
        strip.innerHTML = `<div class="upcoming-empty">No future join dates logged. Add an assignment with a date join ahead of today to see it here.</div>`;
        document.getElementById('upcomingTableWrap').style.display = 'none';
        return;
    }
    strip.innerHTML = upcoming.map(r => {
        const dleft = daysUntil(r.dateJoin);
        const badgeClass = dleft <= 7 ? 'urgent' : (dleft <= 14 ? 'soon' : 'later');
        const badgeText = dleft === 1 ? '1 day' : `${dleft} days`;
        const sw = (r.software || []).slice(0, 3).map(s => `<span class="sw-pill">${s}</span>`).join('');
        return `
      <div class="up-card" data-id="${r.id}">
        <div class="up-top">
          <div>
            <div class="up-name">${r.name || 'Unnamed'}</div>
            <div class="up-dept">${r.department || 'No department set'}</div>
          </div>
          <span class="up-badge ${badgeClass}">${badgeText}</span>
        </div>
        <div class="up-date">${fmtDate(r.dateJoin)} <span class="up-month">${fmtMonthYear(r.dateJoin)}</span> · ${r.license}</div>
        <div class="up-sw">${sw}</div>
        <div class="up-status">
          <span>${r.prepared ? '<span class="dot done"></span><span class="lbl-done">Prepared</span>' : '<span class="dot"></span>Not prepared'}</span>
          <span>${r.deployed ? '<span class="dot done"></span><span class="lbl-done">Deployed</span>' : '<span class="dot"></span>Not deployed'}</span>
        </div>
      </div>`;
    }).join('');
    strip.querySelectorAll('.up-card').forEach(card => {
        card.addEventListener('click', () => {
            const rec = state.records.find(r => r.id === card.dataset.id);
            if (rec) openDetail(rec);
        });
    });
    renderUpcomingTable(upcoming);
}

function renderUpcomingTable(upcoming) {
    const body = document.getElementById('upcomingTableBody');
    const wrap = document.getElementById('upcomingTableWrap');
    if (!upcoming.length) { wrap.style.display = 'none'; return; }
    wrap.style.display = 'block';
    body.innerHTML = upcoming.map(r => {
        const dleft = daysUntil(r.dateJoin);
        return `<tr data-id="${r.id}">
      <td>${fmtDate(r.dateJoin)}</td>
      <td>${dleft} day${dleft === 1 ? '' : 's'}</td>
      <td><span class="up-month">${fmtMonthYear(r.dateJoin)}</span></td>
      <td>${r.name || '—'}</td>
      <td>${r.department || '—'}</td>
      <td>${r.position || '—'}</td>
      <td>${statusBadgeHTML(r)}</td>
      <td>${r.laptopRequired === false ? '<span class="no-laptop">Not required</span>' : (r.assetTag || 'Pending assignment')}</td>
      <td>${r.laptopRequired === false ? '—' : r.license}</td>
    </tr>`;
    }).join('');
    body.querySelectorAll('tr').forEach(tr => {
        tr.addEventListener('click', () => {
            const rec = state.records.find(r => r.id === tr.dataset.id);
            if (rec) openDetail(rec);
        });
    });
}

function renderMonthStrip() {
    const year = state.filters.year;
    const counts = MONTHS.map((_, i) => state.records.filter(r => monthIndex(r.dateJoin) === i && yearOf(r.dateJoin) === year).length);
    const max = Math.max(1, ...counts);
    const now = new Date();
    const curMonth = now.getMonth();
    const isCurrentYear = year === now.getFullYear();
    const el = document.getElementById('monthStrip');
    document.getElementById('monthStripYearLabel').textContent = year;
    el.innerHTML = MONTHS.map((m, i) => {
        const h = counts[i] === 0 ? 3 : Math.max(8, Math.round((counts[i] / max) * 44));
        const active = (state.filters.month === i && state.filters.year === year) ? 'active' : '';
        const current = (isCurrentYear && i === curMonth) ? 'current' : '';
        return `<div class="month-seg ${active} ${current}" data-month="${i}" title="${m} ${year}: ${counts[i]} joiner(s)">
      <div class="bar" style="height:${h}px"></div>
      <span class="lbl">${m}</span>
    </div>`;
    }).join('');
    el.querySelectorAll('.month-seg').forEach(seg => {
        seg.addEventListener('click', () => {
            const m = parseInt(seg.dataset.month);
            const alreadyActive = state.filters.month === m && state.filters.year === year;
            state.filters.month = alreadyActive ? null : m;
            state.filters.year = year;
            resetTableView();
            renderAll();
        });
    });
}

function renderDeptOptions() {
    const depts = [...new Set(state.records.map(r => r.department).filter(Boolean))].sort();
    const sel = document.getElementById('deptFilter');
    const cur = sel.value;
    sel.innerHTML = '<option value="">All departments</option>' + depts.map(d => `<option value="${d}">${d}</option>`).join('');
    sel.value = depts.includes(cur) ? cur : '';
    document.getElementById('deptList').innerHTML = depts.map(d => `<option value="${d}">`).join('');
}

function renderTable() {
    const filtered = getFiltered();
    const body = document.getElementById('tableBody');
    const empty = document.getElementById('emptyState');

    // The "upcoming only" restriction (and its banner) only actually
    // applies when no specific month is selected — see the matching note
    // in getFiltered(). While browsing a month, the banner would be
    // misleading (nothing's being hidden by it at that point).
    const upcomingActive = state.filters.upcomingOnly && state.filters.month === null;
    const banner = document.getElementById('showAllStaffBtn');
    if (banner) banner.style.display = upcomingActive ? 'inline-block' : 'none';

    if (filtered.length === 0) {
        body.innerHTML = '';
        empty.style.display = 'block';
        empty.querySelector('.display').textContent = upcomingActive ? 'No upcoming joiners' : 'No assignments yet';
        empty.querySelector('div:last-child').textContent = upcomingActive
            ? 'Nobody has an upcoming or today\'s join date right now — click "Show all staff" above to see everyone.'
            : 'Add your first onboarding record to start tracking.';
        renderPagination(0);
        renderBulkBar();
        return;
    }
    empty.style.display = 'none';

    // Clamp the current page in case filtering shrank the result set out
    // from under it (e.g. searching while on page 3 of a longer list).
    const pageSize = state.pagination.pageSize;
    const maxPage = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (state.pagination.page > maxPage) state.pagination.page = maxPage;
    const start = (state.pagination.page - 1) * pageSize;
    const pageItems = filtered.slice(start, start + pageSize);

    body.innerHTML = pageItems.map(r => {
        const swPills = (r.software || []).map(s => `<span class="sw-pill">${s}</span>`).join('');
        const laptopReq = r.laptopRequired !== false;
        const needsReclaim = r.status === 'Resigned' && laptopReq && !r.returned;
        const checked = state.selectedIds.has(r.id) ? 'checked' : '';
        return `
    <tr data-id="${r.id}">
      <td class="select-col"><input type="checkbox" class="row-select" data-id="${r.id}" ${checked}></td>
      <td>${fmtDate(r.dateJoin)}</td>
      <td class="name-cell">
        <div class="name-wrap">
          <div class="row-avatar">${avatarHTML(r)}</div>
          <div>
            <div>${r.name || '—'}</div>
            ${statusBadgeHTML(r)}${needsReclaim ? '<span class="reclaim-badge">Pending return</span>' : ''}
          </div>
        </div>
      </td>
      <td><span class="dept-tag">${r.department || '—'}</span></td>
      <td class="asset">${laptopReq ? (r.assetTag || '—') : '<span class="no-laptop">Not required</span>'}</td>
      <td>${laptopReq ? `<span class="badge ${r.license === 'Standard' ? 'badge-standard' : 'badge-basic'}">${r.license}</span>` : '—'}</td>
      <td>${laptopReq ? (swPills || '<span class="dept-tag">—</span>') : '<span class="dept-tag">—</span>'}</td>
      <td>
        ${laptopReq ? (isIT() ? `
        <button class="status-dot ${r.prepared ? 'done' : 'pending'}" data-action="toggle-prepare" data-id="${r.id}">
          <span class="dot"></span>${r.prepared ? 'Prepared' : 'Pending'}
        </button>
        ` : `
        <span class="status-dot readonly ${r.prepared ? 'done' : 'pending'}">
          <span class="dot"></span>${r.prepared ? 'Prepared' : 'Pending'}
        </span>
        `) : '<span class="no-laptop">N/A</span>'}
        ${r.prepared && r.preparedDate ? `<span class="status-date">${fmtDate(r.preparedDate)}</span>` : ''}
      </td>
      <td>
        ${laptopReq ? (isIT() ? `
        <button class="status-dot ${r.deployed ? 'done' : 'pending'}" data-action="toggle-deploy" data-id="${r.id}">
          <span class="dot"></span>${r.deployed ? 'Deployed' : 'Pending'}
        </button>
        ` : `
        <span class="status-dot readonly ${r.deployed ? 'done' : 'pending'}">
          <span class="dot"></span>${r.deployed ? 'Deployed' : 'Pending'}
        </span>
        `) : '<span class="no-laptop">N/A</span>'}
        ${r.deployed && r.deployedDate ? `<span class="status-date">${fmtDate(r.deployedDate)}</span>` : ''}
      </td>
      <td class="remark-cell">${r.remark || ''}</td>
      <td>
        <div class="row-actions">
          ${isIT() && needsReclaim ? `<button class="icon-btn reclaim-btn" data-action="toggle-returned" data-id="${r.id}" title="Mark laptop returned" aria-label="Mark laptop returned">↩</button>` : ''}
          <button class="icon-btn" data-action="edit" data-id="${r.id}" title="Edit" aria-label="Edit">✎</button>
          ${isIT() ? `<button class="icon-btn danger" data-action="delete" data-id="${r.id}" title="Delete" aria-label="Delete">🗑</button>` : ''}
        </div>
      </td>
    </tr>`;
    }).join('');

    body.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); onRowAction(e); });
    });
    body.querySelectorAll('.row-select').forEach(cb => {
        cb.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', (e) => {
            if (e.target.checked) state.selectedIds.add(e.target.dataset.id);
            else state.selectedIds.delete(e.target.dataset.id);
            updateSelectAllCheckbox(pageItems);
            renderBulkBar();
        });
    });
    body.querySelectorAll('tr').forEach(tr => {
        tr.addEventListener('click', () => {
            const rec = state.records.find(r => r.id === tr.dataset.id);
            if (rec) openDetail(rec);
        });
    });

    if (isIT()) updateSelectAllCheckbox(pageItems);
    renderPagination(filtered.length);
    renderBulkBar();
}

function updateSelectAllCheckbox(pageItems) {
    const selectAll = document.getElementById('selectAllCheckbox');
    if (!selectAll) return;
    const pageIds = pageItems.map(r => r.id);
    const allSelected = pageIds.length > 0 && pageIds.every(id => state.selectedIds.has(id));
    selectAll.checked = allSelected;
    selectAll.indeterminate = !allSelected && pageIds.some(id => state.selectedIds.has(id));
}

function renderPagination(totalCount) {
    const el = document.getElementById('paginationBar');
    if (!el) return;
    const pageSize = state.pagination.pageSize;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const page = Math.min(state.pagination.page, totalPages);
    const start = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
    const end = Math.min(page * pageSize, totalCount);

    el.innerHTML = `
    <span class="pagination-info">${totalCount === 0 ? 'No results' : `Showing ${start}–${end} of ${totalCount}`}</span>
    <div class="pagination-controls">
      <select id="pageSizeSelect" class="pagination-size">
        <option value="10" ${pageSize === 10 ? 'selected' : ''}>10 / page</option>
        <option value="25" ${pageSize === 25 ? 'selected' : ''}>25 / page</option>
        <option value="50" ${pageSize === 50 ? 'selected' : ''}>50 / page</option>
        <option value="100" ${pageSize === 100 ? 'selected' : ''}>100 / page</option>
      </select>
      <button class="btn btn-ghost pagination-btn" id="prevPageBtn" ${page <= 1 ? 'disabled' : ''}>‹ Prev</button>
      <span class="pagination-page">Page ${page} of ${totalPages}</span>
      <button class="btn btn-ghost pagination-btn" id="nextPageBtn" ${page >= totalPages ? 'disabled' : ''}>Next ›</button>
    </div>
  `;

    document.getElementById('prevPageBtn').addEventListener('click', () => {
        if (state.pagination.page > 1) { state.pagination.page--; renderTable(); }
    });
    document.getElementById('nextPageBtn').addEventListener('click', () => {
        state.pagination.page++; renderTable();
    });
    document.getElementById('pageSizeSelect').addEventListener('change', (e) => {
        state.pagination.pageSize = parseInt(e.target.value, 10);
        state.pagination.page = 1;
        renderTable();
    });
}

function renderAll() {
    renderStats();
    renderAttention();
    renderMonthStrip();
    renderUpcoming();
    renderDeptOptions();
    renderTable();
}
