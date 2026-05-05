// Bootstrap
import { startRouter, navigate } from './router.js';
import { connect } from './socket.js';
import { subscribe, getState } from './store.js';

// Toast utility (global)
const toastStack = document.getElementById('toastStack');
export function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  toastStack.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity 200ms ease';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  }, 3500);
}
window.__toast = toast;

// Subscribe to live events for global toasts
subscribe('lead:created', (lead) => toast(`New lead: ${lead.name}`));
subscribe('lead:status_changed', ({ lead, to }) => {
  toast(`${lead.name} → ${to.toUpperCase()}`);
});
subscribe('activity:new', (a) => toast(`Activity: ${a.description}`));

// Re-render current view on data changes
let pending = false;
function scheduleRerender() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    navigate();
  });
}
subscribe('lead:created', scheduleRerender);
subscribe('lead:status_changed', scheduleRerender);
subscribe('lead:updated', scheduleRerender);
subscribe('leads:deleted', scheduleRerender);
subscribe('activity:new', scheduleRerender);
subscribe('calendar:event_added', scheduleRerender);
subscribe('calendar:event_removed', scheduleRerender);
subscribe('metrics:updated', scheduleRerender);

// Sidebar toggle (mobile)
const sidebar = document.getElementById('sidebar');
document.getElementById('sidebarToggle')?.addEventListener('click', () => {
  sidebar.classList.toggle('open');
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.key === '/') {
    e.preventDefault();
    document.querySelector('.input')?.focus();
  } else if (e.key === 'g') {
    let next = '';
    const onSecond = (ev) => {
      if (ev.key === 'l') location.hash = '#leads';
      if (ev.key === 'p') location.hash = '#pipeline';
      if (ev.key === 'd') location.hash = '#dashboard';
      if (ev.key === 'c') location.hash = '#calendar';
      document.removeEventListener('keydown', onSecond);
    };
    document.addEventListener('keydown', onSecond, { once: true });
  }
});

// Boot
startRouter();
connect();

console.log('[app] booted', getState());
