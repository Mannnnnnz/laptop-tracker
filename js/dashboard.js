// js/dashboard.js
// Groups all assignment records by department, renders a clickable bar
// chart of headcount per department, and renders a card grid per employee
// showing photo, name, email, asset tag, and deployment status.

let allDashRecords = [];

async function initDashboard() {
    const user = await checkSession(); // redirects to login.html if not logged in
    if (!user) return;
    renderUserBar();

    try {
        const res = await fetch('api/sync.php');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        allDashRecords = await res.json();
    } catch (e) {
        console.error('Dashboard load error', e);
        document.getElementById('dashboardContent').innerHTML =
            `<div class="dash-empty">Could not load data. Check that XAMPP (Apache + MySQL) is running.</div>`;
        return;
    }

    // Summary stats and the chart always reflect everyone — only the card
    // grid below responds to search, same as how the main table's search
    // filters rows without changing the stat cards up top.
    renderDashSummary(allDashRecords);
    renderDeptChart(groupByDepartment(allDashRecords));
    renderDashboard(groupByDepartment(allDashRecords));
    wireDashSearch();
}

function wireDashSearch() {
    const input = document.getElementById('dashSearchInput');
    const clearBtn = document.getElementById('dashClearFilter');

    const applyFilter = () => {
        const term = input.value.trim().toLowerCase();
        clearBtn.style.display = term ? 'inline-block' : 'none';
        if (!term) {
            renderDashboard(groupByDepartment(allDashRecords));
            return;
        }
        const filtered = allDashRecords.filter(r => {
            const hay = [r.name, r.email, r.assetTag, r.department, r.position].join(' ').toLowerCase();
            return hay.includes(term);
        });
        renderDashboard(groupByDepartment(filtered), term);
    };

    input.addEventListener('input', applyFilter);
    clearBtn.addEventListener('click', () => {
        input.value = '';
        applyFilter();
        input.focus();
    });
}

function groupByDepartment(records) {
    const grouped = {};
    records.forEach(r => {
        const dept = r.department || 'Unassigned';
        (grouped[dept] = grouped[dept] || []).push(r);
    });
    return grouped;
}

function renderDashSummary(records) {
    const total = records.length;
    const deployed = records.filter(r => r.laptopRequired !== false && r.deployed).length;
    const pending = records.filter(r => r.laptopRequired !== false && !r.deployed).length;
    const deptCount = new Set(records.map(r => r.department || 'Unassigned')).size;
    document.getElementById('dashSummary').innerHTML = `
    <div class="stat-card"><div class="num">${total}</div><div class="lbl">Total employees</div></div>
    <div class="stat-card"><div class="num">${deployed}</div><div class="lbl">Laptops deployed</div></div>
    <div class="stat-card"><div class="num">${pending}</div><div class="lbl">Laptops pending</div></div>
    <div class="stat-card"><div class="num">${deptCount}</div><div class="lbl">Departments</div></div>
  `;
}

// e.g. "Operation - Manufacturing Engineering" -> "dept-operation-manufacturing-engineering"
function deptSlug(dept) {
    return 'dept-' + (dept || 'unassigned').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

// A friendly little icon per department, matched by keyword. Purely
// decorative — falls back to a generic building icon for anything
// unmatched, so new/custom department names never look broken.
function deptIcon(dept) {
    const d = (dept || '').toLowerCase();
    if (d.includes('it') || d.includes('technical') || d.includes('technology')) return '💻';
    if (d.includes('hr') || d.includes('human')) return '🧑‍💼';
    if (d.includes('finance')) return '💰';
    if (d.includes('ssbi')) return '📊';
    if (d.includes('production') || d.includes('manufactur')) return '🏭';
    if (d.includes('quality')) return '🔍';
    if (d.includes('supply chain') || d.includes('planning')) return '📦';
    if (d.includes('facility')) return '🏢';
    if (d.includes('compliance')) return '📋';
    if (d.includes('sales') || d.includes('account')) return '📈';
    if (d.includes('business development')) return '🤝';
    if (d.includes('application') || d.includes('solution')) return '🧩';
    if (d.includes('product development') || d.includes('mechanical') || d.includes('electrical') || d.includes('software') || d.includes('product')) return '🛠️';
    if (d.includes('internship') || d.includes('intern')) return '🎓';
    if (d.includes('pending') || d.includes('unassigned')) return '❔';
    return '🏢';
}

function renderDeptChart(grouped) {
    const depts = Object.keys(grouped).sort((a, b) => grouped[b].length - grouped[a].length);
    const max = Math.max(...depts.map(d => grouped[d].length), 1);
    const container = document.getElementById('deptChart');

    if (!depts.length) {
        container.innerHTML = `<div class="dash-empty">No data yet.</div>`;
        return;
    }

    container.innerHTML = depts.map(dept => {
        const count = grouped[dept].length;
        const heightPct = Math.max(8, Math.round((count / max) * 100));
        return `
      <button class="chart-bar-col" data-dept="${encodeURIComponent(dept)}" title="${escapeHtmlDash(dept)}: ${count} employee${count === 1 ? '' : 's'}">
        <span class="chart-bar-count">${count}</span>
        <span class="chart-bar" style="height:${heightPct}%"></span>
        <span class="chart-bar-label">${escapeHtmlDash(dept)}</span>
      </button>
    `;
    }).join('');

    container.querySelectorAll('.chart-bar-col').forEach(btn => {
        btn.addEventListener('click', () => scrollToDept(decodeURIComponent(btn.dataset.dept)));
    });
}

function scrollToDept(dept) {
    const el = document.getElementById(deptSlug(dept));
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('dept-highlight');
    setTimeout(() => el.classList.remove('dept-highlight'), 1600);
}

function escapeHtmlDash(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

// A small original SVG illustration (not a photo or third-party asset) for
// empty states, so an empty dashboard feels less like an error and more
// like "nothing here yet."
function emptyStateIllustration(message) {
    return `
    <div class="dash-empty-illustration">
      <svg viewBox="0 0 160 120" xmlns="http://www.w3.org/2000/svg" width="140" height="105">
        <ellipse cx="80" cy="104" rx="52" ry="8" fill="var(--surface-alt)"/>
        <rect x="34" y="40" width="92" height="56" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2"/>
        <rect x="46" y="54" width="68" height="8" rx="4" fill="var(--accent)" opacity="0.5"/>
        <rect x="46" y="68" width="46" height="8" rx="4" fill="var(--accent)" opacity="0.3"/>
        <circle cx="118" cy="30" r="16" fill="var(--good-soft)" stroke="var(--good)" stroke-width="2"/>
        <path d="M111 30l5 5 9-10" stroke="var(--good)" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="26" cy="24" r="10" fill="var(--warn-soft)" stroke="var(--warn)" stroke-width="2"/>
        <circle cx="26" cy="24" r="2.5" fill="var(--warn)"/>
      </svg>
      <p>${message}</p>
    </div>
  `;
}

function renderDashboard(grouped, searchTerm) {
    const depts = Object.keys(grouped).sort();
    const container = document.getElementById('dashboardContent');

    if (!depts.length) {
        container.innerHTML = searchTerm
            ? emptyStateIllustration(`No employees match "${escapeHtmlDash(searchTerm)}".`)
            : emptyStateIllustration('No records yet. Add assignments in the tracker to see them here.');
        return;
    }

    container.innerHTML = depts.map(dept => {
        const people = grouped[dept].slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        const laptopPeople = people.filter(p => p.laptopRequired !== false);
        const deployedCount = laptopPeople.filter(p => p.deployed).length;
        return `
      <section class="dept-section" id="${deptSlug(dept)}">
        <div class="dept-head">
          <h2><span class="dept-icon">${deptIcon(dept)}</span> ${escapeHtmlDash(dept)}</h2>
          <span class="dept-count">${deployedCount}/${laptopPeople.length} deployed · ${people.length} total</span>
        </div>
        <div class="dept-grid">
          ${people.map(personCardHTML).join('')}
        </div>
      </section>
    `;
    }).join('');
}

function personCardHTML(r) {
    const badge = r.laptopRequired === false
        ? `<span class="dept-badge nolaptop">No laptop</span>`
        : (r.deployed
            ? `<span class="dept-badge deployed">Deployed</span>`
            : `<span class="dept-badge pending">Pending</span>`);
    return `
    <div class="person-card">
      ${badge}
      <div class="person-avatar">${avatarHTML(r)}</div>
      <div>
        <div class="person-name">${r.name || 'Unnamed'}</div>
        <div class="person-position">${r.position || '—'}</div>
        <div class="person-email">${r.email ? `<a href="mailto:${r.email}">${r.email}</a>` : '—'}</div>
        <div class="person-asset">${r.laptopRequired === false ? '—' : (r.assetTag || 'Not yet assigned')}</div>
      </div>
    </div>
  `;
}

document.addEventListener('DOMContentLoaded', initDashboard);
