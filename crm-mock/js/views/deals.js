// Deals view (simple table)
import { getState } from '../store.js';

const STATUS_CLASS = {
  new: 'status--new', presale: 'status--presale', closing: 'status--closing',
  closed: 'status--closed', lost: 'status--lost',
};
const fmtMoney = (n) => '$' + n.toLocaleString('en-US');
const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function renderDeals() {
  const view = document.getElementById('view');
  const { deals } = getState();

  view.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Deals</h1>
      <div class="view-actions">
        <button class="btn btn--primary btn--sm">+ New deal</button>
      </div>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Deal</th>
            <th>Lead</th>
            <th>Stage</th>
            <th>Value</th>
            <th>Close date</th>
          </tr>
        </thead>
        <tbody>
          ${deals.map(d => `
            <tr>
              <td style="font-weight: 500;">${d.name}</td>
              <td style="color: var(--text-secondary);">${d.leadName}</td>
              <td><span class="status ${STATUS_CLASS[d.stage]}">${d.stage.toUpperCase()}</span></td>
              <td class="cell-money">${fmtMoney(d.value)}</td>
              <td style="color: var(--text-secondary);">${fmtDate(d.closeDate)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
