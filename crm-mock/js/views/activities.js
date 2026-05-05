// Activities timeline
import { getState } from '../store.js';

const ICONS = {
  call: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/></svg>',
  email: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
  meeting: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  note: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg>',
};

const TYPE_LABELS = { call: 'Call', email: 'Email', meeting: 'Meeting', note: 'Note' };

function timeAgo(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

let typeFilter = 'all';

export function renderActivities() {
  const view = document.getElementById('view');
  const { activities } = getState();
  const filtered = typeFilter === 'all' ? activities : activities.filter(a => a.type === typeFilter);

  view.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Activities</h1>
      <div class="view-actions">
        <button class="btn btn--primary btn--sm">+ Log activity</button>
      </div>
    </div>
    <div class="toolbar">
      <div class="tabs">
        ${['all','call','email','meeting','note'].map(t => `
          <button class="tab ${typeFilter === t ? 'active' : ''}" data-filter="${t}">${t === 'all' ? 'All' : TYPE_LABELS[t]}</button>
        `).join('')}
      </div>
      <span style="margin-left: auto; font-size: 12px; color: var(--text-tertiary);">${filtered.length} activities</span>
    </div>
    <div class="timeline">
      ${filtered.map(a => `
        <div class="timeline-item fade-in">
          <div class="timeline-item__icon">${ICONS[a.type] || ICONS.note}</div>
          <div class="timeline-item__body">
            <div class="timeline-item__title">${a.description}</div>
            <div class="timeline-item__meta">${TYPE_LABELS[a.type]} · ${a.leadName}</div>
          </div>
          <div class="timeline-item__time">${timeAgo(a.timestamp)}</div>
        </div>
      `).join('') || '<div class="empty">No activities yet.</div>'}
    </div>
  `;

  view.querySelectorAll('[data-filter]').forEach(b => {
    b.addEventListener('click', () => { typeFilter = b.dataset.filter; renderActivities(); });
  });
}
