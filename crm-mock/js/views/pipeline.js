// Pipeline (Kanban) view with drag-and-drop
import { getState, changeLeadStatus } from '../store.js';

const COLUMNS = [
  { key: 'novo_lead',        label: 'Novo Lead',        cls: 'status--new' },
  { key: 'em_contato',       label: 'Em Contato',       cls: 'status--presale' },
  { key: 'reuniao_marcada',  label: 'Reunião Marcada',  cls: 'status--closing' },
  { key: 'em_analise',       label: 'Em Análise',       cls: 'status--closing' },
  { key: 'proposta_enviada', label: 'Proposta Enviada', cls: 'status--closing' },
  { key: 'contratado',       label: 'Contratado',       cls: 'status--closed' },
  { key: 'em_execucao',      label: 'Em Execução',      cls: 'status--closed' },
  { key: 'encerrado',        label: 'Encerrado',        cls: 'status--lost' },
];

const fmtMoney = (n) => '$' + (n >= 1000 ? (n/1000).toFixed(0) + 'k' : n);

function card(lead) {
  const initials = lead.name.split(' ').map(s => s[0]).slice(0, 2).join('');
  return `<div class="kanban-card" draggable="true" data-id="${lead.id}">
    <div class="kanban-card__name">${lead.name}</div>
    <div class="kanban-card__meta">
      <span class="tag">${lead.source}</span>
      <span style="display: flex; align-items: center; gap: 8px;">
        <strong style="color: var(--text-primary); font-variant-numeric: tabular-nums;">${fmtMoney(lead.size)}</strong>
        <span class="avatar" style="width:20px; height:20px; font-size:9px;">${initials}</span>
      </span>
    </div>
  </div>`;
}

export function renderPipeline() {
  const view = document.getElementById('view');
  const { leads } = getState();

  view.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Pipeline</h1>
      <div class="view-actions">
        <button class="btn btn--sm">Last 30 days ▾</button>
        <button class="btn btn--primary btn--sm">+ New deal</button>
      </div>
    </div>
    <div class="kanban">
      ${COLUMNS.map(col => {
        const items = leads.filter(l => l.status === col.key);
        const total = items.reduce((s, l) => s + l.size, 0);
        return `<div class="kanban-col" data-col="${col.key}">
          <div class="kanban-col__header">
            <span class="status ${col.cls}">${col.label}</span>
            <span class="kanban-col__total">${items.length} · ${fmtMoney(total)}</span>
          </div>
          <div class="kanban-col__body">
            ${items.map(card).join('')}
          </div>
        </div>`;
      }).join('')}
    </div>
  `;

  bindDnd();
}

function bindDnd() {
  let dragId = null;

  document.querySelectorAll('.kanban-card').forEach(c => {
    c.addEventListener('dragstart', (e) => {
      dragId = c.dataset.id;
      c.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    c.addEventListener('dragend', () => c.classList.remove('dragging'));
  });

  document.querySelectorAll('.kanban-col').forEach(col => {
    col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      if (dragId) changeLeadStatus(dragId, col.dataset.col);
      dragId = null;
    });
  });
}
