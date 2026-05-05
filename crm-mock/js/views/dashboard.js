// Dashboard view — KPIs + revenue chart + funnel + hot leads
import { getState } from '../store.js';

const fmtMoney = (n) => '$' + n.toLocaleString('en-US');
const fmtMoneyK = (n) => n >= 1e6 ? `$${(n/1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n/1e3).toFixed(0)}k` : `$${n}`;

function lineChart(data, w = 600, h = 200) {
  const min = Math.min(...data), max = Math.max(...data), range = max - min || 1;
  const step = w / (data.length - 1);
  const pts = data.map((v, i) => `${(i*step).toFixed(1)},${(h - ((v - min) / range) * (h - 20) - 10).toFixed(1)}`).join(' ');
  const area = `M0,${h} L${pts.split(' ').join(' L')} L${w},${h} Z`;
  return `<svg width="100%" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display: block;">
    <defs>
      <linearGradient id="grad" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%"   stop-color="var(--accent)" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="${area}" fill="url(#grad)"/>
    <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2"/>
  </svg>`;
}

export function renderDashboard() {
  const view = document.getElementById('view');
  const { leads, metrics, activities } = getState();

  // Funnel data
  const funnel = ['new','presale','closing','closed'].map(s => ({
    label: s.toUpperCase(),
    count: leads.filter(l => l.status === s).length,
  }));
  const maxFunnel = Math.max(...funnel.map(f => f.count), 1);

  const hot = [...leads]
    .filter(l => l.probability === 'high')
    .sort((a, b) => b.size - a.size)
    .slice(0, 5);

  const revenueSeries = Array.from({ length: 14 }, (_, i) => 50 + Math.sin(i / 2) * 20 + i * 4 + Math.random() * 8);

  view.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Dashboard</h1>
      <div class="view-actions">
        <button class="btn btn--sm">Last 14 days ▾</button>
      </div>
    </div>

    <div class="kpi-grid">
      ${[
        { l: 'Total leads',     v: metrics.totalLeads.value, d: metrics.totalLeads.delta },
        { l: 'Pipeline value',  v: fmtMoneyK(metrics.revenue.value), d: metrics.revenue.delta },
        { l: 'Closed deals',    v: metrics.closedDeals.value, d: metrics.closedDeals.delta },
        { l: 'Avg deal size',   v: fmtMoneyK(metrics.avgDealSize.value), d: metrics.avgDealSize.delta },
      ].map(k => `
        <div class="kpi-card">
          <div class="kpi-card__label">${k.l}</div>
          <div class="kpi-card__value">${k.v}</div>
          <div class="kpi-card__delta ${k.d >= 0 ? 'kpi-card__delta--up' : 'kpi-card__delta--down'}">${k.d >= 0 ? '▲' : '▼'} ${Math.abs(k.d)}%</div>
        </div>`).join('')}
    </div>

    <div class="widget-grid">
      <div class="widget">
        <div class="widget__title">Revenue over time</div>
        ${lineChart(revenueSeries)}
      </div>
      <div class="widget">
        <div class="widget__title">Pipeline funnel</div>
        ${funnel.map(f => `
          <div class="funnel-row">
            <span style="width: 80px; color: var(--text-secondary);">${f.label}</span>
            <div class="funnel-row__bar"><div class="funnel-row__fill" style="width: ${(f.count/maxFunnel)*100}%"></div></div>
            <span style="width: 24px; text-align: right; font-variant-numeric: tabular-nums;">${f.count}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="widget-grid" style="margin-top: 16px;">
      <div class="widget">
        <div class="widget__title">Hot leads</div>
        ${hot.map(l => `
          <div style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--border);">
            <div>
              <div style="font-weight: 500; font-size: 13px;">${l.name}</div>
              <div style="font-size: 11px; color: var(--text-tertiary);">${l.email}</div>
            </div>
            <div style="text-align: right;">
              <div style="font-weight: 500; font-size: 13px;">${fmtMoney(l.size)}</div>
              <div style="font-size: 11px;"><span class="tag">${l.source}</span></div>
            </div>
          </div>`).join('')}
      </div>
      <div class="widget">
        <div class="widget__title">Recent activities</div>
        ${activities.slice(0, 6).map(a => `
          <div style="padding: 8px 0; border-bottom: 1px solid var(--border); font-size: 12px;">
            <div style="font-weight: 500; color: var(--text-primary);">${a.description}</div>
            <div style="color: var(--text-tertiary); font-size: 11px;">${new Date(a.timestamp).toLocaleString()}</div>
          </div>`).join('')}
      </div>
    </div>
  `;
}
