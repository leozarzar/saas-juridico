// Inbox view
import { getState } from '../store.js';

const fmtTime = (iso) => {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

let activeId = null;

export function renderInbox() {
  const { inboxMessages } = getState();
  if (!activeId && inboxMessages[0]) activeId = inboxMessages[0].id;
  const active = inboxMessages.find(m => m.id === activeId);

  const view = document.getElementById('view');
  view.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Inbox</h1>
      <div class="view-actions">
        <button class="btn btn--sm">All ▾</button>
        <button class="btn btn--primary btn--sm">+ Compose</button>
      </div>
    </div>
    <div class="inbox-layout">
      <div class="inbox-list">
        ${inboxMessages.map(m => `
          <div class="inbox-item ${m.id === activeId ? 'active' : ''}" data-id="${m.id}">
            <div class="inbox-item__head">
              <span class="inbox-item__name">${m.from}${m.unread ? ' •' : ''}</span>
              <span class="inbox-item__time">${fmtTime(m.time)}</span>
            </div>
            <div class="inbox-item__subject">${m.subject}</div>
            <div class="inbox-item__preview">${m.preview}</div>
          </div>
        `).join('')}
      </div>
      <div class="inbox-content">
        ${active ? `
          <div class="inbox-content__subject">${active.subject}</div>
          <div class="inbox-content__meta">From <strong>${active.from}</strong> &lt;${active.email}&gt; · ${new Date(active.time).toLocaleString()}</div>
          <div class="inbox-content__body">${active.body.replace(/\n/g, '<br>')}</div>
        ` : '<div class="empty">Select a message</div>'}
      </div>
    </div>
  `;

  view.querySelectorAll('[data-id]').forEach(el => {
    el.addEventListener('click', () => {
      activeId = el.dataset.id;
      renderInbox();
    });
  });
}
