// js/notes.js
// Manual "Needs attention" notes with severity levels. Both IT and HR can
// add/edit/delete these — they're general operational notes, not employee
// data, so they aren't subject to the IT/HR field restrictions in modal.js.

async function loadNotes() {
    try {
        const res = await fetch('api/notes.php');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        state.notes = await res.json();
    } catch (e) {
        console.error('Load notes error', e);
        state.notes = [];
    }
    renderNotes();
}

function renderNotes() {
    const el = document.getElementById('notesList');
    if (!el) return;
    if (!state.notes.length) {
        el.innerHTML = `<div class="notes-empty">No general notes yet.</div>`;
        return;
    }
    const severityRank = { High: 0, Medium: 1, Low: 2 };
    const sorted = [...state.notes].sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
    el.innerHTML = sorted.map(n => `
    <div class="note-item">
      <span class="severity-badge severity-${n.severity.toLowerCase()}">${n.severity}</span>
      <div class="note-body">
        <div class="note-message">${escapeHtml(n.message)}</div>
        <div class="note-meta">${n.created_by ? escapeHtml(n.created_by) + ' · ' : ''}${fmtDate((n.created_at || '').slice(0, 10))}</div>
      </div>
      <div class="note-actions">
        <button class="icon-btn" data-note-action="edit" data-note-id="${n.id}" title="Edit note" aria-label="Edit note">✎</button>
        <button class="icon-btn danger" data-note-action="delete" data-note-id="${n.id}" title="Delete note" aria-label="Delete note">🗑</button>
      </div>
    </div>
  `).join('');

    el.querySelectorAll('[data-note-action]').forEach(btn => {
        btn.addEventListener('click', () => onNoteAction(btn.dataset.noteAction, btn.dataset.noteId));
    });
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

function onNoteAction(action, id) {
    const note = state.notes.find(n => String(n.id) === String(id));
    if (!note) return;
    if (action === 'edit') openNoteModal(note);
    else if (action === 'delete') deleteNote(note);
}

function openNoteModal(note) {
    state.editingNoteId = note ? note.id : null;
    document.getElementById('noteModalTitle').textContent = note ? 'Edit note' : 'Add note';
    document.getElementById('noteMessage').value = note ? note.message : '';
    document.getElementById('noteSeverity').value = note ? note.severity : 'Medium';
    document.getElementById('noteOverlay').classList.add('open');
    document.getElementById('noteMessage').focus();
}

function closeNoteModal() {
    document.getElementById('noteOverlay').classList.remove('open');
    state.editingNoteId = null;
}

async function saveNoteModal() {
    const message = document.getElementById('noteMessage').value.trim();
    const severity = document.getElementById('noteSeverity').value;
    if (!message) {
        alert('Please enter a note.');
        return;
    }

    try {
        if (state.editingNoteId) {
            await fetch('api/notes.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: state.editingNoteId, message, severity })
            });
        } else {
            await fetch('api/notes.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message, severity })
            });
        }
    } catch (e) {
        console.error('Save note error', e);
        alert('Could not save the note. Check your connection to the server.');
        return;
    }

    closeNoteModal();
    await loadNotes();
}

async function deleteNote(note) {
    if (!confirm('Delete this note? This cannot be undone.')) return;
    try {
        await fetch('api/notes.php', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: note.id })
        });
    } catch (e) {
        console.error('Delete note error', e);
        alert('Could not delete the note. Check your connection to the server.');
        return;
    }
    await loadNotes();
}
