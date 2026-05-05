// Leads view — table
import { getState } from '../store.js';

const STATUS_CLASS = {
  novo_lead:        'status--new',
  em_contato:       'status--presale',
  reuniao_marcada:  'status--closing',
  em_analise:       'status--closing',
  proposta_enviada: 'status--closing',
  contratado:       'status--closed',
  em_execucao:      'status--closed',
  encerrado:        'status--lost',
};
const STATUS_LABEL = {
  novo_lead:        'NOVO LEAD',
  em_contato:       'EM CONTATO',
  reuniao_marcada:  'REUNIÃO MARCADA',
  em_analise:       'EM ANÁLISE',
  proposta_enviada: 'PROPOSTA ENVIADA',
  contratado:       'CONTRATADO',
  em_execucao:      'EM EXECUÇÃO',
  encerrado:        'ENCERRADO',
};

const fmtDateTime = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    + ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
};

function renderRow(lead) {
  return `<tr data-id="${lead.id}" class="${lead.__new ? 'row-highlight' : ''}">
    <td>
      <div class="cell-lead">
        <div class="avatar">${lead.name.split(' ').map(s => s[0]).slice(0, 2).join('')}</div>
        <div class="cell-lead__name">${lead.name}</div>
      </div>
    </td>
    <td><span class="tag">${lead.source}</span></td>
    <td><span class="status ${STATUS_CLASS[lead.status]}">${STATUS_LABEL[lead.status]}</span></td>
    <td>
      <span class="prob prob--${lead.probability}">
        <span class="prob__bars"><span></span><span></span><span></span></span>
        ${lead.probability.toUpperCase()}
      </span>
    </td>
    <td style="color: var(--text-secondary); white-space: nowrap;">${fmtDateTime(lead.lastAction)}</td>
  </tr>`;
}

export function renderLeads() {
  const view = document.getElementById('view');
  const { leads } = getState();
  const filter = view.dataset.filter || '';
  const visible = filter
    ? leads.filter(l => l.name.toLowerCase().includes(filter) || l.email.toLowerCase().includes(filter))
    : leads;

  view.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Leads</h1>
      <div class="view-actions">
        <button class="btn btn--primary btn--sm" id="newLeadBtn">+ New lead</button>
      </div>
    </div>

    <div class="toolbar">
      <div class="search" style="margin-left: auto;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input class="input" id="leadSearch" placeholder="Search leads…" value="${filter}">
      </div>
    </div>

    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Lead</th>
            <th>Source</th>
            <th>Status</th>
            <th>Probability</th>
            <th>Last Action</th>
          </tr>
        </thead>
        <tbody id="leadsBody">
          ${visible.map(l => renderRow(l)).join('')}
        </tbody>
      </table>
    </div>
  `;

  bindEvents();
}

function bindEvents() {
  const body = document.getElementById('leadsBody');
  const search = document.getElementById('leadSearch');

  body.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) openDrawer(tr.dataset.id);
  });

  let t;
  search?.addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      document.getElementById('view').dataset.filter = e.target.value.toLowerCase();
      renderLeads();
      document.getElementById('leadSearch')?.focus();
    }, 150);
  });
}

function openDrawer(id) {
  const lead = getState().leads.find(l => l.id === id);
  if (!lead) return;
  const drawer = document.getElementById('drawer');
  const panel = document.getElementById('drawerPanel');
  const initials = lead.name.split(' ').map(s => s[0]).slice(0, 2).join('');
  panel.innerHTML = `
    <div class="drawer-head">
      <div style="display: flex; align-items: center; gap: 12px;">
        <div class="avatar" style="width: 40px; height: 40px; font-size: 13px;">${initials}</div>
        <div>
          <div class="drawer-head__name">${lead.name}</div>
          <div style="font-size: 12px; color: var(--text-tertiary);">${lead.email}</div>
        </div>
      </div>
      <button class="icon-btn" data-close>×</button>
    </div>
    <div style="display:flex; gap: 8px; margin-bottom: 12px;">
      <button class="btn btn--primary btn--sm">Engage</button>
      <button class="btn btn--sm">Add activity</button>
      <button class="btn btn--sm">Edit</button>
    </div>
    <div class="drawer-section">
      <div class="drawer-section__label">Details</div>
      <div class="drawer-row"><span>Status</span><span class="status ${STATUS_CLASS[lead.status]}">${STATUS_LABEL[lead.status]}</span></div>
      <div class="drawer-row"><span>Source</span><span class="tag">${lead.source}</span></div>
      <div class="drawer-row"><span>Probability</span><span>${lead.probability.toUpperCase()}</span></div>
      <div class="drawer-row"><span>Last action</span><span>${fmtDateTime(lead.lastAction)}</span></div>
      <div class="drawer-row"><span>Created</span><span>${fmtDateTime(lead.createdAt)}</span></div>
    </div>
  `;
  drawer.hidden = false;
  drawer.querySelectorAll('[data-close]').forEach(el =>
    el.addEventListener('click', () => drawer.hidden = true));
}

