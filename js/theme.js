// js/theme.js
// Dark mode toggle. The actual theme is applied even earlier, by a tiny
// inline script in each page's <head> (before this file even loads) so
// there's no flash of the wrong theme on page load — this file handles
// the toggle button's click behavior and icon swap afterward.
//
// aria-pressed="true" means dark mode is ON (moon icon shown).
// aria-pressed="false" (or absent) means light mode (sun icon shown).

function toggleTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('theme', 'light');
    } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('theme', 'dark');
    }
    syncThemeSwitchButton();
}

// Updates the button's aria-pressed to match the current theme — the CSS
// (see .theme-btn[aria-pressed] rules in css/theme-switch.css) does the
// actual sun/moon icon swap off of that attribute, not JavaScript directly.
function syncThemeSwitchButton() {
    const btn = document.getElementById('themeSwitchBtn');
    if (!btn) return;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    btn.setAttribute('aria-pressed', String(isDark));
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
}

document.addEventListener('DOMContentLoaded', syncThemeSwitchButton);

// The toggle button's markup — defined once here so login.html and
// auth.js's renderUserBar() both insert the exact same button instead of
// duplicating it. Two SVG icons (sun, moon) stacked in the same spot;
// css/theme-switch.css cross-fades between them based on aria-pressed.
function themeSwitchButtonHTML() {
    return `
    <button class="theme-btn" id="themeSwitchBtn" aria-pressed="false" aria-label="Toggle dark mode" title="Toggle dark mode">
        <svg class="theme-btn-icon theme-btn-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4.5"></circle>
            <line x1="12" y1="1.5" x2="12" y2="3.5"></line>
            <line x1="12" y1="20.5" x2="12" y2="22.5"></line>
            <line x1="4.2" y1="4.2" x2="5.6" y2="5.6"></line>
            <line x1="18.4" y1="18.4" x2="19.8" y2="19.8"></line>
            <line x1="1.5" y1="12" x2="3.5" y2="12"></line>
            <line x1="20.5" y1="12" x2="22.5" y2="12"></line>
            <line x1="4.2" y1="19.8" x2="5.6" y2="18.4"></line>
            <line x1="18.4" y1="5.6" x2="19.8" y2="4.2"></line>
        </svg>
        <svg class="theme-btn-icon theme-btn-moon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.5 14.5a8.5 8.5 0 0 1-10-10 8.5 8.5 0 1 0 10 10z"></path>
        </svg>
    </button>
    `;
}
