// js/auth.js
// Runs before the rest of the app: confirms the user is logged in
// (redirecting to login.html if not), then renders the user bar and
// hides/disables IT-only controls if the logged-in role is HR.
//
// NOTE: this only controls what's shown in the browser. The real
// enforcement is server-side in api/sync.php (require_role('IT') on
// POST) — a determined HR user could still call the API directly,
// and the server will reject the write. Never rely on hidden buttons
// alone for permissions.

async function checkSession() {
    try {
        const res = await fetch('api/session.php');
        if (!res.ok) {
            window.location.href = 'login.html';
            return null;
        }
        const user = await res.json();
        state.currentUser = user;
        return user;
    } catch (e) {
        window.location.href = 'login.html';
        return null;
    }
}

function isIT() {
    return !!(state.currentUser && state.currentUser.role === 'IT');
}

function isHR() {
    return !!(state.currentUser && state.currentUser.role === 'HR');
}

// --- Notification Center ---
// Self-contained here (rather than a separate notifications.js) so every
// page that already loads auth.js — index.html, dashboard.html,
// orgchart.html, licenses.html, maintenance.html — gets the bell for
// free, without needing a new <script> tag added to each one individually.

let notificationItems = [];
let notificationUnreadCount = 0;
let notificationPanelOpen = false;
let notificationPollTimer = null;

async function fetchNotifications() {
    try {
        const res = await fetch('api/notifications.php');
        if (!res.ok) return;
        const data = await res.json();
        notificationItems = data.items || [];
        notificationUnreadCount = data.unreadCount || 0;
        updateNotificationBadge();
        if (notificationPanelOpen) renderNotificationPanel();
    } catch (e) {
        // silent — same tolerance as loadTrashCount()/loadInventory() etc.
    }
}

function updateNotificationBadge() {
    const badge = document.getElementById('notifBadge');
    if (!badge) return;
    badge.textContent = notificationUnreadCount > 9 ? '9+' : notificationUnreadCount;
    badge.style.display = notificationUnreadCount > 0 ? 'inline-flex' : 'none';
}

// Rough "x minutes/hours/days ago" — good enough for a notification list,
// no need for a date-math library for this.
function notifRelativeTime(isoLike) {
    const then = new Date((isoLike || '').replace(' ', 'T'));
    if (isNaN(then)) return '';
    const diffMs = Date.now() - then.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

const NOTIF_TYPE_ICON = {
    low_license: '📉',
    warranty_expiring: '🛡️',
    maintenance_reminder: '🔧',
    maintenance_completed: '✅',
    laptop_assigned: '💻',
    laptop_returned: '↩️',
    new_asset: '📦',
};

function toggleNotificationPanel() {
    notificationPanelOpen = !notificationPanelOpen;
    if (notificationPanelOpen) {
        renderNotificationPanel();
        fetchNotifications(); // refresh on open
    } else {
        const panel = document.getElementById('notifPanel');
        if (panel) panel.remove();
    }
}

function renderNotificationPanel() {
    let panel = document.getElementById('notifPanel');
    if (!panel) {
        panel = document.createElement('div');
        panel.id = 'notifPanel';
        panel.className = 'notif-panel';
        const bellWrap = document.getElementById('notifBellWrap');
        if (bellWrap) bellWrap.appendChild(panel);
    }

    panel.innerHTML = `
    <div class="notif-panel-head">
      <span>Notifications</span>
      <button class="notif-mark-all" id="notifMarkAllBtn" ${notificationUnreadCount === 0 ? 'disabled' : ''}>Mark all read</button>
    </div>
    <div class="notif-panel-list">
      ${notificationItems.length ? notificationItems.map(n => `
        <div class="notif-item ${n.isRead ? '' : 'unread'}" data-notif-id="${n.id}">
          <span class="notif-icon">${NOTIF_TYPE_ICON[n.type] || '🔔'}</span>
          <div class="notif-body">
            <div class="notif-title">${escapeHtmlNotif(n.title)}</div>
            <div class="notif-message">${escapeHtmlNotif(n.message)}</div>
            <div class="notif-time">${notifRelativeTime(n.createdAt)}</div>
          </div>
          ${!n.isRead ? '<span class="notif-dot"></span>' : ''}
        </div>
      `).join('') : '<div class="notif-empty">No notifications yet.</div>'}
    </div>
  `;

    document.getElementById('notifMarkAllBtn').addEventListener('click', markAllNotificationsRead);
    panel.querySelectorAll('.notif-item.unread').forEach(el => {
        el.addEventListener('click', () => markNotificationRead(el.dataset.notifId));
    });
}

function escapeHtmlNotif(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

async function markNotificationRead(id) {
    const item = notificationItems.find(n => String(n.id) === String(id));
    if (item) item.isRead = true; // optimistic UI update
    notificationUnreadCount = notificationItems.filter(n => !n.isRead).length;
    updateNotificationBadge();
    renderNotificationPanel();
    try {
        await fetch('api/notifications.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'markRead', id })
        });
    } catch (e) { /* worst case it re-syncs on next poll */ }
}

async function markAllNotificationsRead() {
    notificationItems.forEach(n => { n.isRead = true; });
    notificationUnreadCount = 0;
    updateNotificationBadge();
    renderNotificationPanel();
    try {
        await fetch('api/notifications.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'markAllRead' })
        });
    } catch (e) { /* worst case it re-syncs on next poll */ }
}

// Closes the panel on an outside click, same UX as the app's other
// dropdowns/overlays.
document.addEventListener('click', (e) => {
    if (!notificationPanelOpen) return;
    const wrap = document.getElementById('notifBellWrap');
    if (wrap && !wrap.contains(e.target)) {
        notificationPanelOpen = false;
        const panel = document.getElementById('notifPanel');
        if (panel) panel.remove();
    }
});

function notifBellHTML() {
    return `
    <div class="notif-bell-wrap" id="notifBellWrap">
        <button class="notif-bell-btn" id="notifBellBtn" aria-label="Notifications" title="Notifications">
            🔔
            <span class="notif-badge" id="notifBadge" style="display:none;"></span>
        </button>
    </div>
    `;
}

function startNotificationPolling() {
    fetchNotifications();
    if (notificationPollTimer) clearInterval(notificationPollTimer);
    // 60s polling — same lightweight, no-infrastructure spirit as the
    // rest of this app's real-time-ish features (see events.php).
    notificationPollTimer = setInterval(fetchNotifications, 60000);
}

function renderUserBar() {
    const el = document.getElementById('userBar');
    if (!el || !state.currentUser) return;
    const roleClass = state.currentUser.role.toLowerCase();
    el.innerHTML = `
        ${notifBellHTML()}
        ${themeSwitchButtonHTML()}
        <span class="user-chip">
            <span class="user-name">${state.currentUser.name}</span>
            <span class="role-badge role-${roleClass}">${state.currentUser.role}</span>
        </span>
        <button class="btn btn-danger" id="logoutBtn">Log out</button>
    `;
    document.getElementById('themeSwitchBtn').addEventListener('click', toggleTheme);
    syncThemeSwitchButton();
    document.getElementById('notifBellBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        toggleNotificationPanel();
    });
    updateNotificationBadge();
    startNotificationPolling();
    document.getElementById('logoutBtn').addEventListener('click', async () => {
        try { await fetch('api/logout.php'); } catch (e) { /* ignore */ }
        window.location.href = 'login.html';
    });
}

// Both IT and HR can add/edit assignments now (HR limited to Employee +
// Remark fields — enforced in modal.js and, for real, in api/sync.php).
// Import CSV stays IT-only since it can set every field at once.
function applyRolePermissions() {
    const it = isIT();
    document.body.classList.toggle('role-hr', !it);
    const importBtn = document.getElementById('importBtn');
    const trashBtn = document.getElementById('trashBtn');
    const inventoryBtn = document.getElementById('inventoryBtn');
    if (importBtn) importBtn.style.display = it ? '' : 'none';
    if (trashBtn) trashBtn.style.display = it ? '' : 'none';
    if (inventoryBtn) inventoryBtn.style.display = it ? '' : 'none';
}
