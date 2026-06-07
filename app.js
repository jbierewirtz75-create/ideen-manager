'use strict';

// ── Data layer ──────────────────────────────────────────────
const STORAGE_KEY = 'ideenmanager_v1';

function loadIdeas() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

function saveIdeas(ideas) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ideas));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ── State ────────────────────────────────────────────────────
let ideas = loadIdeas();
let editingId = null;
let filterPriority = 'alle';
let filterStatus = 'alle';
let filterCategory = 'alle';
let searchQuery = '';
let sortBy = 'priority';
let viewMode = localStorage.getItem('ideenmanager_view') || 'grid';

// ── DOM refs ─────────────────────────────────────────────────
const container      = document.getElementById('ideas-container');
const searchInput    = document.getElementById('search-input');
const sortSelect     = document.getElementById('sort-select');
const statusFilter   = document.getElementById('status-filter');
const categoryFilter = document.getElementById('category-filter');
const modalOverlay   = document.getElementById('modal-overlay');
const confirmOverlay = document.getElementById('confirm-overlay');
const toastContainer = document.getElementById('toast-container');
const form           = document.getElementById('idea-form');

// ── Priority order ───────────────────────────────────────────
const PRIORITY_ORDER = { kritisch: 0, hoch: 1, mittel: 2, niedrig: 3 };
const PRIORITY_LABELS = { kritisch: 'Kritisch', hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' };
const STATUS_LABELS   = { offen: 'Offen', 'in-arbeit': 'In Arbeit', umgesetzt: 'Umgesetzt', verworfen: 'Verworfen' };
const PRIORITY_ICONS  = { kritisch: '🔴', hoch: '🟠', mittel: '🟡', niedrig: '🟢' };

// ── Render ────────────────────────────────────────────────────
function getFilteredSorted() {
  let list = [...ideas];

  if (filterPriority !== 'alle') list = list.filter(i => i.priority === filterPriority);
  if (filterStatus   !== 'alle') list = list.filter(i => i.status   === filterStatus);
  if (filterCategory !== 'alle') list = list.filter(i => i.category === filterCategory);

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    list = list.filter(i =>
      i.title.toLowerCase().includes(q) ||
      (i.description || '').toLowerCase().includes(q) ||
      (i.category || '').toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => {
    if (sortBy === 'priority') {
      const pd = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      return pd !== 0 ? pd : b.createdAt - a.createdAt;
    }
    if (sortBy === 'date-desc') return b.createdAt - a.createdAt;
    if (sortBy === 'date-asc')  return a.createdAt - b.createdAt;
    if (sortBy === 'title')     return a.title.localeCompare(b.title, 'de');
    return 0;
  });

  return list;
}

function renderStats() {
  document.getElementById('stat-alle').textContent     = ideas.length;
  document.getElementById('stat-kritisch').textContent = ideas.filter(i => i.priority === 'kritisch').length;
  document.getElementById('stat-hoch').textContent     = ideas.filter(i => i.priority === 'hoch').length;
  document.getElementById('stat-mittel').textContent   = ideas.filter(i => i.priority === 'mittel').length;
  document.getElementById('stat-niedrig').textContent  = ideas.filter(i => i.priority === 'niedrig').length;

  document.querySelectorAll('.stat-card').forEach(c => c.classList.toggle('active', c.dataset.filter === filterPriority));
}

function renderCategories() {
  const cats = [...new Set(ideas.map(i => i.category).filter(Boolean))].sort();
  const current = categoryFilter;
  categoryFilter === 'alle';
  const sel = document.getElementById('category-filter');
  sel.innerHTML = '<option value="alle">Alle Kategorien</option>' +
    cats.map(c => `<option value="${esc(c)}" ${c === current ? 'selected' : ''}>${esc(c)}</option>`).join('');
}

function renderIdeas() {
  renderStats();
  renderCategories();

  const list = getFilteredSorted();
  container.className = viewMode === 'list' ? 'list-view' : 'grid-view';

  if (list.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9.663 17h4.673M12 3v1m6.364 1.636-.707.707M21 12h-1M4 12H3m3.343-5.657-.707-.707m2.828 9.9a5 5 0 1 1 7.072 0l-.548.547A3.374 3.374 0 0 0 14 18.469V19a2 2 0 1 1-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>
        <h3>Keine Ideen gefunden</h3>
        <p>${ideas.length === 0 ? 'Füge deine erste Idee hinzu!' : 'Versuche andere Filteroptionen.'}</p>
      </div>`;
    return;
  }

  container.innerHTML = list.map(idea => renderCard(idea)).join('');

  container.querySelectorAll('.idea-card').forEach(card => {
    card.querySelector('.btn-edit')?.addEventListener('click', () => openEdit(card.dataset.id));
    card.querySelector('.btn-delete')?.addEventListener('click', () => confirmDelete(card.dataset.id));
    card.querySelector('.btn-status')?.addEventListener('click', e => cycleStatus(card.dataset.id, e));
    card.querySelector('.idea-title')?.addEventListener('click', () => openEdit(card.dataset.id));
  });
}

function renderCard(idea) {
  const dateStr = new Date(idea.createdAt).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `
    <div class="idea-card" data-id="${idea.id}" data-priority="${idea.priority}">
      <div class="idea-card-header">
        <div class="idea-title" style="cursor:pointer">${esc(idea.title)}</div>
        <div class="card-actions">
          <button class="btn-icon btn-sm btn-status" title="Status wechseln">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
          </button>
          <button class="btn-icon btn-sm btn-edit" title="Bearbeiten">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn-icon btn-sm btn-delete" title="Löschen">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
        </div>
      </div>
      ${idea.description ? `<div class="idea-desc truncated">${esc(idea.description)}</div>` : ''}
      <div class="idea-meta">
        <span class="badge badge-priority-${idea.priority}">${PRIORITY_ICONS[idea.priority]} ${PRIORITY_LABELS[idea.priority]}</span>
        <span class="badge badge-status-${idea.status}">${STATUS_LABELS[idea.status]}</span>
        ${idea.category ? `<span class="badge badge-category">${esc(idea.category)}</span>` : ''}
        <span class="idea-date">${dateStr}</span>
      </div>
    </div>`;
}

// ── Escape HTML ───────────────────────────────────────────────
function esc(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Status cycle ──────────────────────────────────────────────
const STATUS_CYCLE = ['offen', 'in-arbeit', 'umgesetzt', 'verworfen'];
function cycleStatus(id, e) {
  e.stopPropagation();
  const idea = ideas.find(i => i.id === id);
  if (!idea) return;
  const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(idea.status) + 1) % STATUS_CYCLE.length];
  idea.status = next;
  saveIdeas(ideas);
  renderIdeas();
  toast(`Status: ${STATUS_LABELS[next]}`, 'success');
}

// ── Modal ─────────────────────────────────────────────────────
function openAdd() {
  editingId = null;
  form.reset();
  document.querySelector('.priority-option[data-val="mittel"] input').checked = true;
  document.querySelector('#modal-title').textContent = 'Neue Idee';
  document.querySelector('#submit-btn').textContent = 'Speichern';
  modalOverlay.classList.add('open');
  document.getElementById('idea-title-input').focus();
}

function openEdit(id) {
  const idea = ideas.find(i => i.id === id);
  if (!idea) return;
  editingId = id;
  document.getElementById('idea-title-input').value       = idea.title;
  document.getElementById('idea-desc-input').value        = idea.description || '';
  document.getElementById('idea-category-input').value    = idea.category || '';
  document.getElementById('idea-status-select').value     = idea.status;
  document.querySelector(`.priority-option[data-val="${idea.priority}"] input`).checked = true;
  document.querySelector('#modal-title').textContent = 'Idee bearbeiten';
  document.querySelector('#submit-btn').textContent = 'Aktualisieren';
  modalOverlay.classList.add('open');
  document.getElementById('idea-title-input').focus();
}

function closeModal() {
  modalOverlay.classList.remove('open');
  editingId = null;
}

form.addEventListener('submit', e => {
  e.preventDefault();
  const title = document.getElementById('idea-title-input').value.trim();
  if (!title) return;

  const priority = document.querySelector('.priority-option input:checked')?.value || 'mittel';
  const data = {
    title,
    description: document.getElementById('idea-desc-input').value.trim(),
    category:    document.getElementById('idea-category-input').value.trim(),
    status:      document.getElementById('idea-status-select').value,
    priority,
  };

  if (editingId) {
    const idx = ideas.findIndex(i => i.id === editingId);
    if (idx !== -1) { ideas[idx] = { ...ideas[idx], ...data }; }
    toast('Idee aktualisiert', 'success');
  } else {
    ideas.unshift({ id: generateId(), createdAt: Date.now(), ...data });
    toast('Idee hinzugefügt', 'success');
  }

  saveIdeas(ideas);
  closeModal();
  renderIdeas();
});

// ── Delete ────────────────────────────────────────────────────
let pendingDeleteId = null;

function confirmDelete(id) {
  pendingDeleteId = id;
  const idea = ideas.find(i => i.id === id);
  document.getElementById('confirm-title').textContent = idea ? `"${idea.title}"` : 'diese Idee';
  confirmOverlay.classList.add('open');
}

document.getElementById('confirm-yes').addEventListener('click', () => {
  if (!pendingDeleteId) return;
  ideas = ideas.filter(i => i.id !== pendingDeleteId);
  saveIdeas(ideas);
  pendingDeleteId = null;
  confirmOverlay.classList.remove('open');
  renderIdeas();
  toast('Idee gelöscht', 'success');
});

document.getElementById('confirm-no').addEventListener('click', () => {
  pendingDeleteId = null;
  confirmOverlay.classList.remove('open');
});

// ── Stats filter ──────────────────────────────────────────────
document.querySelectorAll('.stat-card').forEach(card => {
  card.addEventListener('click', () => {
    filterPriority = card.dataset.filter;
    renderIdeas();
  });
});

// ── Toolbar events ────────────────────────────────────────────
searchInput.addEventListener('input', () => { searchQuery = searchInput.value; renderIdeas(); });
sortSelect.addEventListener('change', () => { sortBy = sortSelect.value; renderIdeas(); });
statusFilter.addEventListener('change', () => { filterStatus = statusFilter.value; renderIdeas(); });
document.getElementById('category-filter').addEventListener('change', e => { filterCategory = e.target.value; renderIdeas(); });

// ── View toggle ───────────────────────────────────────────────
document.querySelectorAll('.view-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    viewMode = btn.dataset.view;
    localStorage.setItem('ideenmanager_view', viewMode);
    document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('active', b.dataset.view === viewMode));
    renderIdeas();
  });
});

// ── Modal open/close ──────────────────────────────────────────
document.getElementById('btn-add').addEventListener('click', openAdd);
document.getElementById('btn-add-2').addEventListener('click', openAdd);
document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-cancel').addEventListener('click', closeModal);
modalOverlay.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });
confirmOverlay.addEventListener('click', e => { if (e.target === confirmOverlay) confirmOverlay.classList.remove('open'); });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal();
    confirmOverlay.classList.remove('open');
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'n') { e.preventDefault(); openAdd(); }
});

// ── Export / Import ───────────────────────────────────────────
document.getElementById('btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(ideas, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ideen-export-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Exportiert', 'success');
});

document.getElementById('btn-import').addEventListener('click', () => {
  document.getElementById('file-import').click();
});

document.getElementById('file-import').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => {
    try {
      const imported = JSON.parse(evt.target.result);
      if (!Array.isArray(imported)) throw new Error('Ungültiges Format');
      const merged = [...ideas];
      let count = 0;
      imported.forEach(idea => {
        if (!merged.find(i => i.id === idea.id)) { merged.push(idea); count++; }
      });
      ideas = merged;
      saveIdeas(ideas);
      renderIdeas();
      toast(`${count} Idee(n) importiert`, 'success');
    } catch {
      toast('Import fehlgeschlagen', 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

// ── Toast ─────────────────────────────────────────────────────
function toast(msg, type = 'success') {
  const icons = { success: '✓', error: '✕' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon ${type}">${icons[type]}</span> ${esc(msg)}`;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

// ── Init ──────────────────────────────────────────────────────
document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('active', b.dataset.view === viewMode));

// Seed demo data if empty
if (ideas.length === 0) {
  ideas = [
    { id: generateId(), title: 'KI-gestützte Suchfunktion', description: 'Integration eines Sprachmodells für semantische Suche in der App, um Nutzern bessere Ergebnisse zu liefern.', priority: 'kritisch', status: 'offen', category: 'KI / ML', createdAt: Date.now() - 86400000 * 3 },
    { id: generateId(), title: 'Dark Mode verbessern', description: 'Kontraste und Farbpalette für den Dark Mode überarbeiten, barrierefreie Grenzwerte einhalten.', priority: 'hoch', status: 'in-arbeit', category: 'Design', createdAt: Date.now() - 86400000 * 2 },
    { id: generateId(), title: 'Onboarding-Tutorial', description: 'Geführtes Onboarding für neue Nutzer erstellen – interaktive Tooltips und kurze Erklärvideos.', priority: 'hoch', status: 'offen', category: 'UX', createdAt: Date.now() - 86400000 },
    { id: generateId(), title: 'API-Rate-Limiting', description: 'Anfragen pro Nutzer begrenzen, um Serverüberlastung zu vermeiden.', priority: 'mittel', status: 'umgesetzt', category: 'Backend', createdAt: Date.now() - 86400000 * 5 },
    { id: generateId(), title: 'Blog-Bereich', description: 'Einfacher Blog mit Markdown-Support für Produkt-Updates und Tutorials.', priority: 'niedrig', status: 'offen', category: 'Marketing', createdAt: Date.now() - 86400000 * 7 },
  ];
  saveIdeas(ideas);
}

renderIdeas();
