// js/orgchart.js
// Organization Chart page. Two independent data sources, joined at read
// time rather than in the database:
//   - state.orgNodes  <- api/org_chart.php  (manually-maintained hierarchy:
//     id, name, parentId, managerName)
//   - allOrgRecords   <- api/sync.php        (the same assignment records
//     the main tracker and dashboard use)
// A department node's staff list is every assignment record whose
// `department` field matches that node's `name` (trimmed, case-insensitive)
// — the same loose string match js/dashboard.js already uses to group the
// dashboard by department. There is no foreign key between the two tables;
// see api/org_chart.php's header comment for why (same reasoning as the
// Laptop Pool in DOCUMENTATION.md §18).
//
// Structure editing (add/edit/delete nodes) is IT only. Both roles can
// view the whole chart and drill into any department's staff, same as the
// department dashboard.

let orgNodes = [];      // flat list from api/org_chart.php
let orgRecords = [];    // flat list from api/sync.php
let selectedOrgId = null;
let editingOrgId = null;

async function initOrgChart() {
    const user = await checkSession();
    if (!user) return;
    renderUserBar();

    document.getElementById('addRootDeptBtn').style.display = isIT() ? 'inline-flex' : 'none';

    await Promise.all([loadOrgNodes(), loadOrgRecords()]);
    renderOrgTree();
    renderOrgDetail(null);
}

async function loadOrgNodes() {
    try {
        const res = await fetch('api/org_chart.php');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        orgNodes = await res.json();
    } catch (e) {
        console.error('Load org chart error', e);
        document.getElementById('orgTree').innerHTML =
            `<div class="dash-empty">Could not load the org chart. Check that XAMPP (Apache + MySQL) is running.</div>`;
        orgNodes = [];
    }
}

async function loadOrgRecords() {
    try {
        const res = await fetch('api/sync.php');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        orgRecords = await res.json();
    } catch (e) {
        console.error('Load records error', e);
        orgRecords = [];
    }
}

function normDeptName(s) {
    return (s || '').trim().toLowerCase();
}

// Splits on the "Parent - Child" convention already used elsewhere in this
// app (see dashboard.js's deptIcon() comments, e.g.
// "Operation - Manufacturing Engineering") and returns just the last
// segment — so a record stored as "Operation - Manufacturing Engineering"
// can still match a node named exactly "Manufacturing Engineering" nested
// under an "Operation" node.
function lastDeptSegment(deptStr) {
    if (!deptStr) return '';
    const parts = deptStr.split(/[-–—]/).map(s => s.trim()).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : deptStr.trim();
}

// Word-set comparison, ignoring case, punctuation, "&"/"and", and simple
// trailing-s plurals ("Operation" vs "Operations") — requires the FULL set
// of words to match (not just an overlap), so e.g. a bare "Operation" node
// doesn't also vacuum up "Operation - Manufacturing Engineering" staff.
function deptTokens(s) {
    return (s || '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .filter(w => !['and', 'the', 'of', 'department', 'dept'].includes(w))
        .map(w => w.replace(/s$/, ''))
        .sort();
}

function tokensEqual(a, b) {
    const ta = deptTokens(a), tb = deptTokens(b);
    return ta.length > 0 && ta.length === tb.length && ta.every((t, i) => t === tb[i]);
}

// A record's department "belongs" to a node if it matches either the
// whole department string, or just the segment after the last " - "
// (see lastDeptSegment above).
function deptMatchesNode(nodeName, recordDept) {
    return tokensEqual(nodeName, recordDept) || tokensEqual(nodeName, lastDeptSegment(recordDept));
}

// Keyword-based routing: catches staff whose `department` field doesn't
// cleanly match an org-chart node's name, but whose position or
// department text still clearly identifies where they belong (typos,
// inconsistent naming, or a role name that implies the group even when
// the department field says something else, e.g. "Mechanical Engineer"
// sitting under a department called "R&D").
//
// A rule only fires for a node whose `name` (trimmed, case-insensitive)
// equals its `targetName` below — if that node doesn't exist yet in
// org_departments, the rule is simply inert. Add more rules here as new
// naming inconsistencies come up; keep each `test` narrow so it doesn't
// accidentally sweep in unrelated staff.
//
// The department-only rules below are best-guess aliases for this org's
// abbreviation-style department names (HR, IT, SSBI, etc.) — check these
// against real data and adjust the regexes if any are too broad/narrow.
const ORG_ROUTING_RULES = [
    {
        // Catches "Internship" and the "Interenship" typo, in position OR department.
        targetName: 'internship',
        test: (r) => /internship|interenship|\bintern\b/i.test(r.position || '') ||
            /internship|interenship|\bintern\b/i.test(r.department || ''),
    },
    {
        // Catches "Mechanical", "Mechanical Engineer", "Mechanic", etc.
        targetName: 'mechanical',
        test: (r) => /mechanic/i.test(r.position || '') || /mechanic/i.test(r.department || ''),
    },
    { targetName: 'hr', test: (r) => /\bhr\b|human resource/i.test(r.department || '') },
    { targetName: 'it', test: (r) => /information technology/i.test(r.department || '') },
    { targetName: 'finance', test: (r) => /financ/i.test(r.department || '') },
    { targetName: 'marketing', test: (r) => /marketing/i.test(r.department || '') },
    { targetName: 'ssbi', test: (r) => /\bssbi\b/i.test(r.department || '') },
    { targetName: 'business development', test: (r) => /business development|\bbd\b/i.test(r.department || '') },
    { targetName: 'business account sales', test: (r) => /business account sales|account sales/i.test(r.department || '') },
    { targetName: 'application & solutions', test: (r) => /application.*solution|app.*solution/i.test(r.department || '') },
    { targetName: 'compliance', test: (r) => /complian/i.test(r.department || '') },
    { targetName: 'facilities', test: (r) => /facilit/i.test(r.department || '') },
    { targetName: 'manufacturing engineering', test: (r) => /manufactur/i.test(r.department || '') },
    { targetName: 'planning', test: (r) => /planning/i.test(r.department || '') },
    { targetName: 'quality', test: (r) => /quality/i.test(r.department || '') },
    { targetName: 'technical support', test: (r) => /technical support|tech support/i.test(r.department || '') },
    { targetName: 'electrical & electronics', test: (r) => /electrical|electronic/i.test(r.department || '') },
    { targetName: 'software', test: (r) => /software/i.test(r.department || '') },
];

// Staff belonging to this node: a whole-string OR last-segment match
// (see deptMatchesNode above), PLUS anyone caught by a routing rule
// targeting this node's name (see ORG_ROUTING_RULES above). A record
// already counted via deptMatchesNode is never double-added by a routing
// rule for the SAME node; if two DIFFERENT nodes both legitimately match
// the same record, it can appear under both — an intentional tradeoff for
// keyword routing working at all without a real foreign key.
function staffForNode(node) {
    const direct = orgRecords.filter(r => deptMatchesNode(node.name, r.department));
    const directIds = new Set(direct.map(r => r.id));
    const routed = orgRecords.filter(r => {
        if (directIds.has(r.id)) return false;
        return ORG_ROUTING_RULES.some(rule => normDeptName(rule.targetName) === normDeptName(node.name) && rule.test(r));
    });
    return direct.concat(routed);
}

function childrenOf(parentId) {
    return orgNodes
        .filter(n => n.parentId === parentId)
        .sort((a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name));
}

// Total headcount for a node including every descendant department —
// shown as a quick "how big is this branch" number in the tree.
function totalStaffCount(node) {
    let count = staffForNode(node).length;
    childrenOf(node.id).forEach(child => { count += totalStaffCount(child); });
    return count;
}

function renderOrgTree() {
    const container = document.getElementById('orgTree');
    const roots = childrenOf(null);

    if (!orgNodes.length) {
        container.innerHTML = isIT()
            ? `<div class="dash-empty">No departments yet. Use "+ Add department" above to start the chart.</div>`
            : `<div class="dash-empty">No departments have been set up yet.</div>`;
        return;
    }

    container.innerHTML = `<ul class="org-tree-list">${roots.map(n => orgNodeHTML(n)).join('')}</ul>`;

    container.querySelectorAll('.org-node-row').forEach(row => {
        row.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(row.dataset.orgId, 10);
            selectedOrgId = id;
            renderOrgTree();
            renderOrgDetail(orgNodes.find(n => n.id === id));
        });
    });
}

function orgNodeHTML(node) {
    const kids = childrenOf(node.id);
    const staffCount = staffForNode(node).length;
    const total = totalStaffCount(node);
    const active = node.id === selectedOrgId ? 'active' : '';
    return `
    <li class="org-tree-item">
      <div class="org-node-row ${active}" data-org-id="${node.id}">
        <span class="org-node-name">${escapeHtmlOrg(node.name)}</span>
        <span class="org-node-count" title="${staffCount} direct, ${total} including sub-departments">${total}</span>
      </div>
      ${kids.length ? `<ul class="org-tree-list nested">${kids.map(k => orgNodeHTML(k)).join('')}</ul>` : ''}
    </li>
  `;
}

function renderOrgDetail(node) {
    const el = document.getElementById('orgDetail');
    if (!node) {
        el.innerHTML = `<div class="org-detail-empty">Select a department on the left to see its manager, sub-departments, and staff.</div>`;
        return;
    }

    const kids = childrenOf(node.id);
    const staff = staffForNode(node).slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const itControls = isIT() ? `
    <div class="org-detail-actions">
      <button class="btn btn-ghost" id="orgAddChildBtn">+ Add sub-department</button>
      <button class="btn btn-ghost" id="orgEditBtn">Edit</button>
      <button class="btn btn-danger" id="orgDeleteBtn">Delete</button>
    </div>
  ` : '';

    el.innerHTML = `
    <div class="org-detail-head">
      <div>
        <h2>${escapeHtmlOrg(node.name)}</h2>
        <div class="org-detail-sub">${node.managerName ? 'Manager: ' + escapeHtmlOrg(node.managerName) : 'No manager set'}</div>
      </div>
      ${itControls}
    </div>

    ${kids.length ? `
    <div class="org-subdept-list">
      <h4>Sub-departments</h4>
      <div class="org-subdept-chips">
        ${kids.map(k => `<button class="org-subdept-chip" data-org-id="${k.id}">${escapeHtmlOrg(k.name)} <span>${totalStaffCount(k)}</span></button>`).join('')}
      </div>
    </div>` : ''}

    <div class="org-staff-list">
      <h4>Staff in this department <span class="org-staff-count">${staff.length}</span></h4>
      ${staff.length ? `<div class="dept-grid">${staff.map(orgPersonCardHTML).join('')}</div>`
            : `<div class="notes-empty">No assignment records currently list this department. (Matched by exact department name — check spelling/spacing on the assignment record if you expected someone here.)</div>`}
    </div>
  `;

    if (isIT()) {
        document.getElementById('orgAddChildBtn').addEventListener('click', () => openOrgFormModal(null, node.id));
        document.getElementById('orgEditBtn').addEventListener('click', () => openOrgFormModal(node, node.parentId));
        document.getElementById('orgDeleteBtn').addEventListener('click', () => deleteOrgNode(node));
    }
    el.querySelectorAll('.org-subdept-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            const id = parseInt(chip.dataset.orgId, 10);
            selectedOrgId = id;
            renderOrgTree();
            renderOrgDetail(orgNodes.find(n => n.id === id));
        });
    });
}

function orgPersonCardHTML(r) {
    const badge = r.laptopRequired === false
        ? `<span class="dept-badge nolaptop">No laptop</span>`
        : (r.deployed ? `<span class="dept-badge deployed">Deployed</span>` : `<span class="dept-badge pending">Pending</span>`);
    return `
    <div class="person-card">
      ${badge}
      <div class="person-avatar">${avatarHTML(r)}</div>
      <div>
        <div class="person-name">${r.name || 'Unnamed'}</div>
        <div class="person-position">${r.position || '—'}</div>
        <div class="person-email">${r.email ? `<a href="mailto:${r.email}">${r.email}</a>` : '—'}</div>
      </div>
    </div>
  `;
}

function escapeHtmlOrg(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

// --- Add/Edit/Delete (IT only) ---

function openOrgFormModal(node, defaultParentId) {
    editingOrgId = node ? node.id : null;
    document.getElementById('orgFormTitle').textContent = node ? 'Edit department' : 'Add department';
    document.getElementById('org_name').value = node ? node.name : '';
    document.getElementById('org_managerName').value = node ? (node.managerName || '') : '';

    const parentSelect = document.getElementById('org_parentId');
    // Can't parent a node under itself or one of its own descendants —
    // filter those out of the dropdown (server re-validates regardless).
    const disallowed = node ? descendantIdsOf(node.id).concat([node.id]) : [];
    const options = orgNodes.filter(n => !disallowed.includes(n.id));
    parentSelect.innerHTML = '<option value="">— Top level —</option>' +
        options.map(n => `<option value="${n.id}">${escapeHtmlOrg(n.name)}</option>`).join('');
    parentSelect.value = (node ? node.parentId : defaultParentId) ?? '';

    document.getElementById('orgFormOverlay').classList.add('open');
    document.getElementById('org_name').focus();
}

function descendantIdsOf(id) {
    const ids = [];
    childrenOf(id).forEach(c => { ids.push(c.id); ids.push(...descendantIdsOf(c.id)); });
    return ids;
}

function closeOrgFormModal() {
    document.getElementById('orgFormOverlay').classList.remove('open');
    editingOrgId = null;
}

async function saveOrgForm() {
    const name = document.getElementById('org_name').value.trim();
    if (!name) { alert('Department name is required.'); return; }
    const parentVal = document.getElementById('org_parentId').value;
    const payload = {
        name,
        parentId: parentVal ? parseInt(parentVal, 10) : null,
        managerName: document.getElementById('org_managerName').value.trim(),
    };

    try {
        let res;
        if (editingOrgId) {
            res = await fetch('api/org_chart.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...payload, id: editingOrgId })
            });
        } else {
            res = await fetch('api/org_chart.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        }
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Could not save this department.'); return; }
    } catch (e) {
        alert('Could not reach the server. Check your connection.');
        return;
    }

    closeOrgFormModal();
    await loadOrgNodes();
    renderOrgTree();
    const cur = orgNodes.find(n => n.id === selectedOrgId);
    renderOrgDetail(cur || null);
}

async function deleteOrgNode(node) {
    const descendantCount = descendantIdsOf(node.id).length;
    const warning = descendantCount > 0
        ? `Delete "${node.name}"? This will also delete its ${descendantCount} sub-department(s). This cannot be undone.`
        : `Delete "${node.name}"? This cannot be undone.`;
    if (!confirm(warning)) return;

    try {
        const res = await fetch('api/org_chart.php', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: node.id })
        });
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            alert(data.error || 'Could not delete this department.');
            return;
        }
    } catch (e) {
        alert('Could not reach the server. Check your connection.');
        return;
    }

    selectedOrgId = null;
    await loadOrgNodes();
    renderOrgTree();
    renderOrgDetail(null);
}

document.getElementById('addRootDeptBtn').addEventListener('click', () => openOrgFormModal(null, null));
document.getElementById('closeOrgFormModal').addEventListener('click', closeOrgFormModal);
document.getElementById('cancelOrgFormBtn').addEventListener('click', closeOrgFormModal);
document.getElementById('saveOrgFormBtn').addEventListener('click', saveOrgForm);
document.getElementById('orgFormOverlay').addEventListener('click', (e) => { if (e.target.id === 'orgFormOverlay') closeOrgFormModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOrgFormModal(); });

document.addEventListener('DOMContentLoaded', initOrgChart);
