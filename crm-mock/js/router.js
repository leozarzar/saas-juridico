// Hash-based router
import { renderLeads }     from './views/leads.js';
import { renderPipeline }  from './views/pipeline.js';
import { renderCalendar }  from './views/calendar.js';
import { renderActivities } from './views/activities.js';

const routes = {
  leads:       renderLeads,
  pipeline:    renderPipeline,
  calendar:    renderCalendar,
  activities:  renderActivities,
};

const view = document.getElementById('view');

function emptyView(title) {
  view.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">${title}</h1>
    </div>
    <div class="empty">This section is coming soon.</div>
  `;
}

export function navigate() {
  const route = (location.hash.replace('#', '') || 'leads').split('/')[0];
  document.querySelectorAll('.nav-item[data-route]').forEach(el => {
    el.classList.toggle('active', el.dataset.route === route);
  });
  const fn = routes[route] || routes.leads;
  fn();
}

export function startRouter() {
  window.addEventListener('hashchange', navigate);
  if (!location.hash) location.hash = '#leads';
  else navigate();
}
