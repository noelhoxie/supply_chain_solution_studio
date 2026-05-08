'use strict';

// ── Global State ──────────────────────────────────────────────────────────────
let _activeTab  = 'ibp';
let _erpSystem  = 'sap';
let _aiActive   = false;

// Chart instances
let _ibpPlanChart     = null;
let _ibpBuChart       = null;
let _invHealthChart   = null;
let _invWareChart     = null;
let _invDosChart      = null;
let _demFaChart       = null;
let _demMapeChart     = null;
let _demTrendChart    = null;
let _ordVolChart      = null;
let _ordAutoChart     = null;

// ── Chart Defaults ────────────────────────────────────────────────────────────
Chart.defaults.color            = '#6b7280';
Chart.defaults.borderColor      = 'rgba(255,255,255,0.06)';
Chart.defaults.font.family      = 'Inter, system-ui, sans-serif';
Chart.defaults.font.size        = 11;
Chart.defaults.plugins.legend.display = false;
Chart.defaults.plugins.tooltip.backgroundColor = '#1f1f1f';
Chart.defaults.plugins.tooltip.borderColor     = 'rgba(255,255,255,0.1)';
Chart.defaults.plugins.tooltip.borderWidth     = 1;
Chart.defaults.plugins.tooltip.titleColor      = '#f0f0f0';
Chart.defaults.plugins.tooltip.bodyColor       = '#c8c8c8';
Chart.defaults.plugins.tooltip.padding         = 10;
Chart.defaults.plugins.tooltip.cornerRadius    = 8;

const BLUE   = '#1B6FEB';
const GREEN  = '#10b981';
const PURPLE = '#8b5cf6';
const AMBER  = '#f59e0b';
const RED    = '#ef4444';
const ORANGE = '#f97316';
const MUTED  = 'rgba(255,255,255,0.35)';

function _alpha(hex, a) {
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

function esc(s) {
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#039;');
}

// ── Initialise ────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  switchTab('ibp');
  fetchKpis();
  setInterval(fetchKpis, 30000);

  // Cmd/Ctrl+Enter for AI
  document.getElementById('ai-input').addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); submitAi(); }
  });

  // Remove focus from FAB after any click so it never stays highlighted
  document.getElementById('talk-fab').addEventListener('click', e => {
    e.currentTarget.blur();
  });
});

// ── Tab Switching ─────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.nav-tab').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('hidden', p.id !== `tab-${tab}`);
  });
  _activeTab = tab;

  // Lazy-load data on first visit to each tab
  if (tab === 'ibp'       && !_ibpPlanChart)   fetchIbp();
  if (tab === 'inventory' && !_invHealthChart)  fetchInventory();
  if (tab === 'demand'    && !_demFaChart)      fetchDemand();
  if (tab === 'orders'    && !_ordVolChart)     fetchOrders();

  // Refresh open panels
  const ap = document.getElementById('agent-panel');
  if (!ap.classList.contains('hidden')) renderAgentPanel(tab);
  const tm = document.getElementById('talk-modal');
  if (!tm.classList.contains('hidden')) renderTalkTrack(tab);
}

// ── ERP Toggle ────────────────────────────────────────────────────────────────
function setErp(system) {
  _erpSystem = system;
  document.getElementById('erp-sap').classList.toggle('active',    system === 'sap');
  document.getElementById('erp-oracle').classList.toggle('active', system === 'oracle');

  // Update actions drawer sub-text
  const sub = document.getElementById('agent-panel-sub');
  if (sub) {
    sub.textContent = system === 'sap'
      ? 'SAP S/4HANA integrated actions · approve to execute'
      : 'Oracle SCM Cloud integrated actions · approve to execute';
  }

  // Re-render actions if drawer is open
  const ap = document.getElementById('agent-panel');
  if (!ap.classList.contains('hidden')) renderAgentPanel(_activeTab);
}

// ── KPIs ──────────────────────────────────────────────────────────────────────
async function fetchKpis() {
  try {
    const d = await (await fetch('/api/kpis')).json();
    setText('gkpi-plan',  d.plan_attainment + '%');
    setText('gkpi-turns', d.inventory_turns + 'x');
    setText('gkpi-mape',  d.forecast_mape   + '%');
    setText('gkpi-auto',  d.order_automation + '%');
    setText('gkpi-otd',   d.on_time_delivery + '%');
    setText('gkpi-fill',  d.fill_rate        + '%');
  } catch (e) { /* silent */ }
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── IBP ───────────────────────────────────────────────────────────────────────
async function fetchIbp() {
  try {
    const d = await (await fetch('/api/ibp')).json();
    renderIbpKpis(d.kpis);
    renderSopPipeline(d.sop_stages);
    renderIbpPlanChart(d.plan_data);
    renderIbpBuChart(d.bu_attainment);
    renderIbpRiskTable(d.risks);
  } catch (e) { console.error('IBP fetch error', e); }
}

function renderIbpKpis(k) {
  setKpiCard('ibp-k1', k.plan_attainment + '%',   k.plan_attainment < 95 ? '#f59e0b' : '#10b981');
  setKpiCard('ibp-k2', k.forecast_accuracy + '%', '#f0f0f0');
  setKpiCard('ibp-k3', k.consensus_rate + '%',    '#f0f0f0');
  setKpiCard('ibp-k4', k.cycle_days + ' days',    '#f0f0f0');
}

function setKpiCard(id, val, color) {
  const el = document.getElementById(id);
  if (!el) return;
  const v = el.querySelector('.kpi-val');
  if (v) { v.textContent = val; v.style.color = color; }
}

function renderSopPipeline(stages) {
  const el = document.getElementById('sop-stages');
  if (!el) return;
  el.innerHTML = stages.map((s, i) => {
    const statusClass = s.status === 'complete' ? 'complete' : s.status === 'in_progress' ? 'in-progress' : 'pending';
    const icon = s.status === 'complete'
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`
      : s.status === 'in_progress'
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="5"/></svg>`
      : `<span style="font-size:11px;color:var(--text-muted)">${i + 1}</span>`;
    return `
      <div class="sop-stage ${statusClass}">
        <div class="sop-dot">${icon}</div>
        <div class="sop-stage-name">${esc(s.stage)}</div>
        <div class="sop-stage-owner">${esc(s.owner)}</div>
        <div class="sop-stage-date">${esc(s.date)}</div>
      </div>`;
  }).join('');
}

function renderIbpPlanChart(planData) {
  const ctx = document.getElementById('ibp-plan-chart');
  if (!ctx) return;
  if (_ibpPlanChart) _ibpPlanChart.destroy();

  const labels    = planData.map(d => d.month);
  const consensus = planData.map(d => d.consensus);
  const financial = planData.map(d => d.financial);
  const capacity  = planData.map(d => d.capacity);
  const futureIdx = planData.findIndex(d => d.is_future);

  _ibpPlanChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Consensus Plan',
          data: consensus,
          borderColor: BLUE,
          backgroundColor: _alpha(BLUE, 0.1),
          fill: true,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 3,
        },
        {
          label: 'Financial Target',
          data: financial,
          borderColor: GREEN,
          backgroundColor: 'transparent',
          borderDash: [5, 4],
          tension: 0.4,
          borderWidth: 1.5,
          pointRadius: 2,
        },
        {
          label: 'Capacity',
          data: capacity,
          borderColor: _alpha('#ffffff', 0.2),
          backgroundColor: 'transparent',
          borderDash: [3, 4],
          tension: 0.4,
          borderWidth: 1,
          pointRadius: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 12, font: { size: 11 } } },
        annotation: futureIdx >= 0 ? {
          annotations: {
            futureLine: {
              type: 'line',
              xMin: futureIdx,
              xMax: futureIdx,
              borderColor: 'rgba(255,255,255,0.2)',
              borderWidth: 1,
              borderDash: [4, 4],
              label: { content: 'Forecast →', display: true, color: '#9ca3af', font: { size: 10 }, position: 'start' },
            },
          },
        } : {},
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { maxRotation: 45, font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { callback: v => '$' + v + 'M' } },
      },
    },
  });
}

function renderIbpBuChart(bus) {
  const ctx = document.getElementById('ibp-bu-chart');
  if (!ctx) return;
  if (_ibpBuChart) _ibpBuChart.destroy();

  _ibpBuChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: bus.map(b => b.bu),
      datasets: [
        {
          label: 'Attainment %',
          data: bus.map(b => b.attainment),
          backgroundColor: bus.map(b => b.attainment >= b.target ? _alpha(GREEN, 0.7) : _alpha(AMBER, 0.7)),
          borderRadius: 5,
          barPercentage: 0.55,
        },
        {
          label: 'Target %',
          data: bus.map(b => b.target),
          backgroundColor: 'transparent',
          borderColor: _alpha('#ffffff', 0.25),
          borderWidth: 1,
          type: 'line',
          pointStyle: 'dash',
          pointRadius: 0,
          tension: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 10, font: { size: 10 } } },
        tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.raw}%` } },
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, min: 70, max: 100, ticks: { callback: v => v + '%' } },
        y: { grid: { display: false } },
      },
    },
  });
}

function renderIbpRiskTable(risks) {
  const tbody = document.querySelector('#ibp-risk-table tbody');
  if (!tbody) return;
  tbody.innerHTML = risks.map(r => `
    <tr>
      <td>${esc(r.item)}</td>
      <td><span class="badge badge-${r.impact.toLowerCase()}">${esc(r.impact)}</span></td>
      <td style="color:var(--accent-amber);font-weight:600">$${r.value_m}M</td>
      <td>${esc(r.owner)}</td>
    </tr>`).join('');
}

// ── Inventory ─────────────────────────────────────────────────────────────────
async function fetchInventory() {
  try {
    const d = await (await fetch('/api/inventory')).json();
    renderInvKpis(d.kpis);
    renderInvHealthChart(d.health);
    renderInvWarehouseChart(d.warehouses);
    renderInvDosChart(d.categories);
    renderInvAlerts(d.alerts);
  } catch (e) { console.error('Inventory fetch error', e); }
}

function renderInvKpis(k) {
  setKpiCard('inv-k1', k.inventory_turns + 'x', '#f0f0f0');
  setKpiCard('inv-k2', k.days_on_hand + ' days', '#f0f0f0');
  setKpiCard('inv-k3', k.fill_rate + '%', k.fill_rate >= 97 ? GREEN : AMBER);
  setKpiCard('inv-k4', '$' + k.excess_value_m + 'M', AMBER);
}

function renderInvHealthChart(health) {
  const ctx = document.getElementById('inv-health-chart');
  if (!ctx) return;
  if (_invHealthChart) _invHealthChart.destroy();

  const data = [health.optimal, health.excess, health.at_risk, health.stockout];
  const labels = ['Optimal', 'Excess', 'At Risk', 'Stockout'];
  const colors = [GREEN, AMBER, ORANGE, RED];

  _invHealthChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data, backgroundColor: colors.map(c => _alpha(c, 0.8)), borderColor: colors, borderWidth: 1, hoverOffset: 6 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '70%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => ` ${c.label}: ${c.raw.toLocaleString()} SKUs` } },
      },
    },
  });

  // Legend
  const legend = document.getElementById('inv-health-legend');
  if (legend) {
    legend.innerHTML = labels.map((l, i) => `
      <div class="legend-item">
        <div class="legend-dot" style="background:${colors[i]}"></div>
        <span>${l}: <strong>${data[i].toLocaleString()}</strong></span>
      </div>`).join('');
  }
}

function renderInvWarehouseChart(warehouses) {
  const ctx = document.getElementById('inv-warehouse-chart');
  if (!ctx) return;
  if (_invWareChart) _invWareChart.destroy();

  _invWareChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: warehouses.map(w => `${w.name} (${w.code})`),
      datasets: [
        {
          label: 'Utilization %',
          data: warehouses.map(w => w.utilization),
          backgroundColor: warehouses.map(w =>
            w.utilization > 88 ? _alpha(RED, 0.7) :
            w.utilization > 80 ? _alpha(AMBER, 0.7) : _alpha(BLUE, 0.7)),
          borderRadius: 5,
          barPercentage: 0.55,
          yAxisID: 'y',
        },
        {
          label: 'Days of Supply',
          data: warehouses.map(w => w.dos),
          type: 'line',
          borderColor: GREEN,
          backgroundColor: 'transparent',
          tension: 0.3,
          pointRadius: 4,
          borderWidth: 2,
          yAxisID: 'y2',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 10, font: { size: 10 } } },
        tooltip: {
          callbacks: {
            label: c => c.datasetIndex === 0
              ? ` Utilization: ${c.raw}%`
              : ` Days of Supply: ${c.raw}d`,
          },
        },
      },
      scales: {
        x:  { grid: { display: false }, ticks: { font: { size: 10 }, maxRotation: 20 } },
        y:  { grid: { color: 'rgba(255,255,255,0.04)' }, min: 0, max: 100, ticks: { callback: v => v + '%' } },
        y2: { position: 'right', grid: { display: false }, ticks: { callback: v => v + 'd', font: { size: 10 } } },
      },
    },
  });
}

function renderInvDosChart(cats) {
  const ctx = document.getElementById('inv-dos-chart');
  if (!ctx) return;
  if (_invDosChart) _invDosChart.destroy();

  _invDosChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: cats.map(c => c.name),
      datasets: [
        {
          label: 'Days of Supply',
          data: cats.map(c => c.dos),
          backgroundColor: cats.map(c =>
            c.dos > c.hi ? _alpha(AMBER, 0.7) :
            c.dos < c.lo ? _alpha(RED, 0.7) : _alpha(GREEN, 0.7)),
          borderRadius: 5,
          barPercentage: 0.6,
        },
        {
          label: 'Optimal Min',
          data: cats.map(c => c.lo),
          type: 'line',
          borderColor: _alpha(GREEN, 0.5),
          borderDash: [4, 3],
          borderWidth: 1,
          pointRadius: 0,
          fill: false,
        },
        {
          label: 'Optimal Max',
          data: cats.map(c => c.hi),
          type: 'line',
          borderColor: _alpha(AMBER, 0.5),
          borderDash: [4, 3],
          borderWidth: 1,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 10, font: { size: 10 } } },
        tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${c.raw} days` } },
      },
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { callback: v => v + 'd' } },
      },
    },
  });
}

function renderInvAlerts(alerts) {
  const el = document.getElementById('inv-alerts-list');
  if (!el) return;
  const typeLabel = { excess: 'Excess', stockout: 'Stockout', at_risk: 'At Risk' };
  el.innerHTML = alerts.map(a => `
    <div class="inv-alert-row ${a.type}">
      <div class="inv-alert-sku">${esc(a.sku)}</div>
      <div class="inv-alert-desc">${esc(a.desc)}</div>
      <div class="inv-alert-meta">${esc(a.location)} · ${a.dos}d</div>
      <div><span class="badge badge-${a.type === 'at_risk' ? 'medium' : a.type === 'stockout' ? 'high' : 'medium'}">${typeLabel[a.type]}</span></div>
      <div class="inv-alert-value">$${a.value_k}K</div>
    </div>`).join('');
}

// ── Demand ────────────────────────────────────────────────────────────────────
async function fetchDemand() {
  try {
    const d = await (await fetch('/api/demand')).json();
    renderDemKpis(d.kpis);
    renderDemFaChart(d.forecast_vs_actual);
    renderDemMapeChart(d.category_mape);
    renderDemTrendChart(d.mape_trend);
    renderDemErrorsTable(d.top_errors);
  } catch (e) { console.error('Demand fetch error', e); }
}

function renderDemKpis(k) {
  setKpiCard('dem-k1', k.mape + '%', k.mape <= 10 ? GREEN : AMBER);
  setKpiCard('dem-k2', k.bias + '%', Math.abs(k.bias) < 3 ? GREEN : AMBER);
  setKpiCard('dem-k3', '+' + k.forecast_value_add + '%', '#f0f0f0');
  setKpiCard('dem-k4', k.skus_forecast.toLocaleString(), '#f0f0f0');
}

function renderDemFaChart(data) {
  const ctx = document.getElementById('dem-fa-chart');
  if (!ctx) return;
  if (_demFaChart) _demFaChart.destroy();

  _demFaChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.map(d => d.month),
      datasets: [
        {
          label: 'Forecast',
          data: data.map(d => d.forecast),
          borderColor: PURPLE,
          backgroundColor: _alpha(PURPLE, 0.08),
          fill: true,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 3,
        },
        {
          label: 'Actual',
          data: data.map(d => d.actual),
          borderColor: BLUE,
          backgroundColor: 'transparent',
          borderDash: [5, 3],
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 12, font: { size: 11 } } },
        tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${c.raw.toLocaleString()} units` } },
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { maxRotation: 45, font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { callback: v => (v/1000).toFixed(0) + 'K' } },
      },
    },
  });
}

function renderDemMapeChart(cats) {
  const ctx = document.getElementById('dem-mape-chart');
  if (!ctx) return;
  if (_demMapeChart) _demMapeChart.destroy();

  _demMapeChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: cats.map(c => c.category),
      datasets: [
        {
          label: 'MAPE %',
          data: cats.map(c => c.mape),
          backgroundColor: cats.map(c => c.mape > 15 ? _alpha(RED, 0.7) : c.mape > 10 ? _alpha(AMBER, 0.7) : _alpha(PURPLE, 0.7)),
          borderRadius: 5,
          barPercentage: 0.6,
        },
        {
          label: 'Target 10%',
          data: cats.map(() => 10),
          type: 'line',
          borderColor: _alpha(GREEN, 0.6),
          borderDash: [5, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 10, font: { size: 10 } } },
        tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${c.raw}%` } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 }, maxRotation: 20 } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { callback: v => v + '%' } },
      },
    },
  });
}

function renderDemTrendChart(trend) {
  const ctx = document.getElementById('dem-trend-chart');
  if (!ctx) return;
  if (_demTrendChart) _demTrendChart.destroy();

  _demTrendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trend.map(d => d.month),
      datasets: [
        {
          label: 'MAPE %',
          data: trend.map(d => d.mape),
          borderColor: PURPLE,
          backgroundColor: _alpha(PURPLE, 0.1),
          fill: true,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 3,
        },
        {
          label: 'Target 10%',
          data: trend.map(() => 10),
          borderColor: _alpha(GREEN, 0.5),
          borderDash: [5, 4],
          borderWidth: 1,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 10, font: { size: 10 } } },
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { maxRotation: 45, font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, min: 6, ticks: { callback: v => v + '%' } },
      },
    },
  });
}

function renderDemErrorsTable(errors) {
  const tbody = document.querySelector('#dem-errors-table tbody');
  if (!tbody) return;
  tbody.innerHTML = errors.map(e => {
    const biasColor = e.bias < 0 ? RED : GREEN;
    return `<tr>
      <td style="font-weight:600;color:var(--text-primary)">${esc(e.sku)}</td>
      <td>${esc(e.desc)}</td>
      <td style="color:${e.mape > 20 ? RED : e.mape > 12 ? AMBER : 'var(--text-secondary)'};font-weight:600">${e.mape}%</td>
      <td style="color:${biasColor};font-weight:600">${e.bias > 0 ? '+' : ''}${e.bias}%</td>
    </tr>`;
  }).join('');
}

// ── Orders ────────────────────────────────────────────────────────────────────
async function fetchOrders() {
  try {
    const d = await (await fetch('/api/orders')).json();
    renderOrdKpis(d.kpis);
    renderOrdVolChart(d.order_volume);
    renderOrdExceptions(d.exceptions);
    renderOrdAutoChart(d.automation_trend);
    renderOrdSupplierTable(d.suppliers);
  } catch (e) { console.error('Orders fetch error', e); }
}

function renderOrdKpis(k) {
  setKpiCard('ord-k1', k.automation_rate + '%', k.automation_rate >= 80 ? GREEN : AMBER);
  setKpiCard('ord-k2', k.avg_cycle_hours + 'h', '#f0f0f0');
  setKpiCard('ord-k3', k.exceptions_open, k.exceptions_open > 30 ? RED : AMBER);
  setKpiCard('ord-k4', k.on_time_delivery + '%', k.on_time_delivery >= 92 ? GREEN : AMBER);
}

function renderOrdVolChart(vol) {
  const ctx = document.getElementById('ord-vol-chart');
  if (!ctx) return;
  if (_ordVolChart) _ordVolChart.destroy();

  _ordVolChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: vol.map(v => v.month),
      datasets: [
        {
          label: 'Automated',
          data: vol.map(v => v.automated),
          backgroundColor: _alpha(BLUE, 0.75),
          borderRadius: 4,
          stack: 'orders',
        },
        {
          label: 'Manual',
          data: vol.map(v => v.manual),
          backgroundColor: _alpha(MUTED, 0.5),
          borderRadius: 4,
          stack: 'orders',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 10, font: { size: 10 } } },
        tooltip: {
          callbacks: {
            afterBody: items => {
              const auto = items[0]?.raw || 0;
              const total = (items[0]?.raw || 0) + (items[1]?.raw || 0);
              return [`Automation: ${total ? ((auto / total) * 100).toFixed(1) : 0}%`];
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 45, font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, stacked: true },
      },
    },
  });
}

function renderOrdExceptions(exceptions) {
  const el = document.getElementById('exception-list');
  if (!el) return;
  el.innerHTML = exceptions.map(ex => `
    <div class="exception-row ${ex.priority}">
      <div class="exception-count ${ex.priority}">${ex.count}</div>
      <div class="exception-info">
        <div class="exception-type">${esc(ex.type)}</div>
        <div class="exception-meta">Avg age: ${ex.aging_days} days · ${ex.priority === 'high' ? 'High priority' : 'Medium priority'}</div>
      </div>
      <div class="exception-value">$${ex.value_k}K</div>
    </div>`).join('');
}

function renderOrdAutoChart(trend) {
  const ctx = document.getElementById('ord-auto-chart');
  if (!ctx) return;
  if (_ordAutoChart) _ordAutoChart.destroy();

  _ordAutoChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trend.map(d => d.month),
      datasets: [
        {
          label: 'Automation Rate %',
          data: trend.map(d => d.rate),
          borderColor: BLUE,
          backgroundColor: _alpha(BLUE, 0.1),
          fill: true,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 3,
        },
        {
          label: 'Target 80%',
          data: trend.map(() => 80),
          borderColor: _alpha(GREEN, 0.5),
          borderDash: [5, 4],
          borderWidth: 1,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, position: 'top', labels: { color: '#9ca3af', boxWidth: 10, font: { size: 10 } } },
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { maxRotation: 45, font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, min: 60, max: 90, ticks: { callback: v => v + '%' } },
      },
    },
  });
}

function renderOrdSupplierTable(suppliers) {
  const tbody = document.querySelector('#ord-supplier-table tbody');
  if (!tbody) return;
  const sortedSuppliers = [...suppliers].sort((a, b) => b.otd - a.otd);
  tbody.innerHTML = sortedSuppliers.map(s => {
    const cls = s.otd >= 93 ? 'otd-good' : s.otd >= 87 ? 'otd-warn' : 'otd-bad';
    return `<tr>
      <td style="font-weight:600;color:var(--text-primary)">${esc(s.name)}</td>
      <td>${esc(s.country)}</td>
      <td class="${cls}">${s.otd}%</td>
      <td>${s.pos}</td>
      <td>$${s.spend_m}M</td>
    </tr>`;
  }).join('');
}

// ── Talk Track ────────────────────────────────────────────────────────────────
const TAB_LABELS = {
  ibp:       'Integrated Business Planning',
  inventory: 'Inventory & Logistics',
  demand:    'Demand Forecasting',
  orders:    'Order Processing',
  ai:        'Supply Chain AI',
};

const TALK_TRACKS = {
  ibp: {
    pain: 'Plan vs Reality: The S&OP Alignment Gap',
    body: `Integrated Business Planning fails when financial targets and operational reality diverge without anyone knowing. Sales books the number, supply chain can't support it, and the gap surfaces at month-end — too late to act.

This tab shows a live S&OP pipeline with 18-month consensus, financial, and capacity planning in a single view, driven by Databricks Delta Lake. Every BU's attainment is tracked against its individual target so the gap is visible by region, not buried in an aggregate.

The S&OP pipeline stepper shows exactly which stage the current cycle is in — and who owns the next gate. When supply review and consensus are misaligned, the risk register quantifies the financial exposure before the executive sign-off, not after.

The key value: replacing the end-of-month surprise with a real-time view of plan vs reality — so leadership can make decisions during the S&OP cycle when there is still time to adjust, not after the window has closed.`,
  },
  inventory: {
    pain: 'Simultaneous Stockouts and Excess: The $12M Inventory Paradox',
    body: `Most manufacturers carry too much of the wrong stock and not enough of the right stock at the same time. The result is customer service failures on high-demand SKUs while capital is trapped in slow-moving excess — often in the same warehouse.

This tab surfaces inventory health across 6,247 SKUs and 5 distribution centers, showing which DCs are at utilization risk and which SKUs are critical. The Days of Supply view flags positions outside the optimal range before they become stockouts or write-offs.

The $12.4M in identified excess is not a write-off — it's a redeployment opportunity. The inventory alert panel shows the exact SKUs, locations, and values that a lateral transfer or promotions pull could resolve this week.

The key value: making inventory health visible at SKU and DC level in real time, so supply chain teams can act on the paradox rather than discover it at the end of the quarter.`,
  },
  demand: {
    pain: 'Forecast Error That Compounds Through the Supply Chain',
    body: `A 15% forecast error on a $500M supply chain doesn't just affect the demand planner — it cascades through procurement, production scheduling, and distribution, multiplying inefficiency at every stage.

This tab tracks MAPE at the SKU-category level using a Databricks ML forecasting model trained on 36 months of shipment history. The bias metric is as important as MAPE: a consistent -2.3% under-forecast on Finished Goods means procurement is structurally under-ordered every cycle.

The top SKU error list identifies the 5 items where human override is creating more error than the statistical model. On FG-55102, the model's systematic 34% MAPE is correlated with the stockout position visible on the Inventory tab — closing the loop between forecast accuracy and service level.

The key value: moving from static spreadsheet forecasts to a continuously improving ML model that surfaces bias, errors, and improvement opportunities in one place — cutting MAPE from 14% to 9% in six months.`,
  },
  orders: {
    pain: 'Manual Order Processing Consuming Time That Should Be Insight',
    body: `When 22% of purchase orders require manual intervention, procurement teams spend their time on data entry and exception resolution rather than supplier strategy and risk management. Every price discrepancy, missing PO reference, and unmatched invoice is a delay in a supply chain that measures time in hours.

This tab shows order automation at 78.4% — up from 71.2% six months ago — and the 47 open exceptions that represent $402K of held orders. The Pacific Components price discrepancy cluster is the single action that unlocks the most value: resolving the contract renewal clears 78% of the current exception queue automatically.

The supplier OTD table ranks performance by on-time delivery so procurement knows where to focus contract negotiations. EuroTech at 79.3% OTD on 54 open POs is a concentration risk that the team can address before it becomes a supply disruption.

The key value: replacing manual exception triage with an AI-driven automation pipeline that routes, matches, and confirms orders without human touch — freeing procurement to manage supplier relationships, not spreadsheets.`,
  },
  ai: {
    pain: 'Answering the Questions Leadership Asks Before They Ask Them',
    body: `"What is our exposure if the EMEA shipment is delayed?" "Which supplier is driving the exception queue?" "What will our Q3 inventory turns be if demand holds?" These questions don't have instant answers today — they require a data analyst, a few hours, and a spreadsheet.

Supply Chain AI connects directly to the Databricks Delta Lake through Genie, allowing any supply chain manager to ask natural language questions and get answers grounded in live operational data — not a snapshot from last night's batch.

The simulated responses demonstrate exactly the kind of reasoning that Databricks LLM models apply to supply chain data: cross-referencing stockouts with forecast errors, connecting exception root causes to supplier contracts, quantifying the financial impact of operational decisions.

The key value: putting supply chain analytics in the hands of every manager and planner, not just the analytics team — so the right decision can be made in the meeting, not two days after it.`,
  },
};

function openTalkTrack() {
  document.getElementById('talk-overlay').classList.remove('hidden');
  document.getElementById('talk-modal').classList.remove('hidden');
  renderTalkTrack(_activeTab);
}
function closeTalkTrack() {
  document.getElementById('talk-overlay').classList.add('hidden');
  document.getElementById('talk-modal').classList.add('hidden');
}
function renderTalkTrack(tab) {
  const track = TALK_TRACKS[tab] || TALK_TRACKS.ibp;
  document.getElementById('talk-tab-badge').textContent = TAB_LABELS[tab] || tab;
  document.getElementById('talk-modal-body').innerHTML = `
    <div class="talk-pain-point">
      <div class="talk-pain-label">Pain Point Addressed</div>
      <div class="talk-pain-title">${track.pain}</div>
    </div>
    <div class="talk-body-text">${track.body.split('\n\n').map(p => `<p>${p}</p>`).join('')}</div>
  `;
}

// ── Agent Actions ─────────────────────────────────────────────────────────────
const AGENT_ACTIONS = {
  ibp: {
    sap: [
      {
        sys: 'SAP',
        title: 'Publish the May Consensus Plan to SAP Integrated Business Planning',
        desc: 'Push the agreed consensus plan figures from Databricks to SAP IBP, updating the statistical forecast baseline and triggering the supply planning run across all BUs — so SAP\'s MRP reflects the latest consensus without manual re-entry.',
        result: 'Consensus plan published · SAP IBP updated · Supply planning run triggered · IDoc PORDCR01 0000000051482910 confirmed · 18-month horizon loaded for 5 BUs',
      },
      {
        sys: 'Teams',
        title: 'Post the S&OP Risk Summary to the Steering Committee Channel',
        desc: 'Send an executive summary of the 5 open risk items, their financial exposure ($12.7M combined), and the recommended mitigations to the #sop-steering-committee channel in Teams — so leadership has the brief before the May 14th sign-off.',
        result: 'Risk summary posted to #sop-steering-committee · 5 risks · $12.7M total exposure · EMEA shortfall flagged HIGH · 4 leadership members notified · Posted 14:02',
      },
      {
        sys: 'SAP',
        title: 'Create a Financial Variance Notification for the EMEA Capacity Gap',
        desc: 'Raise a formal variance notification in SAP against the EMEA BU plan, documenting the $4.2M capacity shortfall and attaching the Databricks-generated root cause analysis — creating the audit trail for the S&OP record.',
        result: 'Variance notification created · SAP Document 900047821 · EMEA BU · $4.2M variance · IDoc FINSTA01 0000000051482987 confirmed · Attached to S&OP record 20250507',
      },
    ],
    oracle: [
      {
        sys: 'Oracle',
        title: 'Publish the May Consensus Plan to Oracle IBP Cloud',
        desc: 'Push the agreed consensus plan from Databricks to Oracle Integrated Business Planning via the REST API, updating the demand and supply plan across all planning buckets so Oracle\'s supply network planning reflects the latest consensus.',
        result: 'Consensus plan published to Oracle IBP Cloud · Transaction IBP-CNS-20250507-001 · 18-month horizon · 5 BUs updated · Oracle PlanID 78421093 confirmed',
      },
      {
        sys: 'Teams',
        title: 'Post the S&OP Risk Summary to the Steering Committee Channel',
        desc: 'Send an executive summary of the 5 open risk items, their financial exposure ($12.7M combined), and the recommended mitigations to the #sop-steering-committee channel in Teams — so leadership has the brief before the May 14th sign-off.',
        result: 'Risk summary posted to #sop-steering-committee · 5 risks · $12.7M total exposure · EMEA shortfall flagged HIGH · 4 leadership members notified · Posted 14:02',
      },
      {
        sys: 'Oracle',
        title: 'Create a Financial Variance Record in Oracle EPM Planning',
        desc: 'Log the EMEA capacity variance against the financial plan in Oracle EPM Cloud, attaching the Databricks root cause analysis and flagging it for the CFO review cycle — creating a permanent audit record linked to the S&OP cycle.',
        result: 'Variance record created in Oracle EPM · Scenario: Actuals vs Plan · EMEA BU · $4.2M gap · Oracle Task ID EPM-VAR-20250507-014 · CFO review queue updated',
      },
    ],
  },
  inventory: {
    sap: [
      {
        sys: 'SAP',
        title: 'Create Replenishment Purchase Orders for Chicago DC Stockout SKUs',
        desc: 'Raise emergency purchase orders in SAP Materials Management for FG-55102 (Hydraulic Pump Unit) and FG-91033 (Drive Belt XL) — the two critical stockout items in Chicago DC — with expedited lead time and preferred supplier pre-selected.',
        result: 'PO 4500892147 created for FG-55102 · 400 units · Apex Industrial · Expedited · IDoc ORDERS05 0000000051483001 confirmed\nPO 4500892148 created for FG-91033 · 600 units · Allied Materials · Standard · IDoc ORDERS05 0000000051483002 confirmed',
      },
      {
        sys: 'SAP',
        title: 'Post Inventory Transfer from Chicago to Rotterdam for FG-78421',
        desc: 'Issue a warehouse transfer order in SAP Warehouse Management to move 200 units of FG-78421 (Premium Sprocket Assembly) from Chicago DC to Rotterdam DC — relieving Rotterdam\'s 91% utilization and redeploying $56K of excess stock.',
        result: 'Transfer Order 0000023841 posted · 200 units FG-78421 · Chicago ORD → Rotterdam RTM · IDoc WMMBXY 0000000051483050 confirmed · Rotterdam utilization reduced to 87%',
      },
      {
        sys: 'Teams',
        title: 'Alert the Logistics Team to the Rotterdam Capacity Risk',
        desc: 'Post a warehouse utilization alert to the #logistics-ops channel covering Rotterdam DC at 91% — including the 3 SKUs driving the overfill and the proposed lateral transfer plan — so the team can action it before the next inbound shipment arrives.',
        result: 'Alert posted to #logistics-ops · Rotterdam DC 91% utilization · 3 SKUs flagged · Lateral transfer plan attached · Logistics Manager K. van der Berg notified · Posted 14:07',
      },
    ],
    oracle: [
      {
        sys: 'Oracle',
        title: 'Create Replenishment Purchase Orders in Oracle Inventory Management',
        desc: 'Raise emergency purchase orders via the Oracle SCM Cloud Procurement REST API for FG-55102 and FG-91033 at Chicago DC, triggering Oracle\'s sourcing rules to select the best available supplier with the required lead time.',
        result: 'PO OM-2025-089241 created · FG-55102 400 units · Apex Industrial · Oracle Transaction 0082941C\nPO OM-2025-089242 created · FG-91033 600 units · Allied Materials · Oracle Transaction 0082942C',
      },
      {
        sys: 'Oracle',
        title: 'Post an Inter-Org Transfer in Oracle WMS for FG-78421',
        desc: 'Create an inter-organization transfer in Oracle Warehouse Management to move 200 units of FG-78421 from Chicago to Rotterdam, automatically updating on-hand balances and generating the inter-company accounting entries.',
        result: 'Inter-org transfer created · Oracle WMS Transaction 1047821 · 200 units FG-78421 · ORD → RTM · Accounting entries generated · Oracle Inventory Balance updated',
      },
      {
        sys: 'Teams',
        title: 'Alert the Logistics Team to the Rotterdam Capacity Risk',
        desc: 'Post a warehouse utilization alert to the #logistics-ops channel covering Rotterdam DC at 91% — including the 3 SKUs driving the overfill and the proposed lateral transfer plan — so the team can action it before the next inbound shipment arrives.',
        result: 'Alert posted to #logistics-ops · Rotterdam DC 91% utilization · 3 SKUs flagged · Lateral transfer plan attached · Logistics Manager K. van der Berg notified · Posted 14:07',
      },
    ],
  },
  demand: {
    sap: [
      {
        sys: 'SAP',
        title: 'Push the Updated Statistical Forecast to SAP IBP Demand Planning',
        desc: 'Upload the Databricks ML forecast for all 6,248 SKUs to SAP IBP, replacing the legacy statistical forecast with the improved model output — reducing MAPE from the 14% baseline to the 9.1% achieved in Databricks.',
        result: 'Forecast upload complete · 6,248 SKUs · SAP IBP Demand Plan updated · IDoc SUPFAL01 0000000051484100 confirmed · MAPE baseline adjusted to 9.1% in SAP',
      },
      {
        sys: 'SAP',
        title: 'Trigger a Demand Review Workflow for High-Error SKUs in SAP',
        desc: 'Create demand review tasks in SAP for the top 5 high-error SKUs, assigning them to the responsible demand planners with the Databricks-generated error analysis attached — so root causes are investigated before the next consensus cycle.',
        result: '5 demand review tasks created in SAP · FG-55102 assigned to T. Reyes · FG-78421 assigned to M. Chen · IDoc HRMD_A07 0000000051484201 confirmed · Due date: May 10',
      },
      {
        sys: 'Teams',
        title: 'Notify the Commercial Team of the Systematic Under-Forecast Bias',
        desc: 'Post an analysis of the -2.3% under-forecast bias on Finished Goods to the #commercial-planning channel, explaining the link to the FG-55102 stockout and requesting input from the sales team on whether pipeline data should be added to the model.',
        result: 'Bias analysis posted to #commercial-planning · -2.3% FG under-forecast identified · Link to FG-55102 stockout highlighted · Sales data request raised · VP Commercial J. Walsh notified',
      },
    ],
    oracle: [
      {
        sys: 'Oracle',
        title: 'Push the Updated Forecast to Oracle Demand Management Cloud',
        desc: 'Upload the Databricks ML forecast to Oracle Demand Management via the REST API, updating the demand plan for all 6,248 SKUs and triggering a refresh of the supply network planning run in Oracle SCM Cloud.',
        result: 'Forecast loaded to Oracle Demand Management · 6,248 SKUs · Oracle Scenario: Databricks-ML-v3 · Transaction DMC-20250507-001 · Supply network plan refresh triggered',
      },
      {
        sys: 'Oracle',
        title: 'Create High-Error SKU Review Tasks in Oracle Work Management',
        desc: 'Create demand review tasks in Oracle Work Management for the 5 highest-error SKUs, routed to the responsible planners with the Databricks error report attached — so corrective action is taken before the next planning cycle.',
        result: '5 review tasks created in Oracle Work Management · Oracle Task IDs WM-8421 through WM-8425 · Assigned by SKU owner · Due: May 10 · Email notifications sent',
      },
      {
        sys: 'Teams',
        title: 'Notify the Commercial Team of the Systematic Under-Forecast Bias',
        desc: 'Post an analysis of the -2.3% under-forecast bias on Finished Goods to the #commercial-planning channel, explaining the link to the FG-55102 stockout and requesting input from the sales team on whether pipeline data should be added to the model.',
        result: 'Bias analysis posted to #commercial-planning · -2.3% FG under-forecast identified · Link to FG-55102 stockout highlighted · Sales data request raised · VP Commercial J. Walsh notified',
      },
    ],
  },
  orders: {
    sap: [
      {
        sys: 'SAP',
        title: 'Auto-Create Purchase Orders for the 18 Pacific Components Exceptions',
        desc: 'Apply the renewed contract pricing to the 18 Pacific Components price discrepancy exceptions and create confirmed purchase orders in SAP Materials Management — converting $143K of held orders to confirmed POs without manual planner intervention.',
        result: '18 POs confirmed · Pacific Components · $143K released · Contract 4600082941 applied · IDoc ORDERS05 batch 0000000051485001–51485018 confirmed · Automation rate +2.1%',
      },
      {
        sys: 'SAP',
        title: 'Update Advance Shipment Notifications for Q2 Open Deliveries',
        desc: 'Refresh ASN records in SAP Sales & Distribution for all Q2 open deliveries where supplier OTD is below 88% — flagging late shipments and triggering the exception workflow so procurement can expedite before delivery dates are missed.',
        result: 'ASN refresh complete · 31 deliveries updated · 7 late flags raised · IDoc DESADV batch 0000000051485101–51485131 confirmed · Expedite workflow triggered for 7 orders',
      },
      {
        sys: 'Teams',
        title: 'Escalate High-Priority Order Exceptions to the Procurement Team',
        desc: 'Post a ranked exception report to the #procurement-ops channel covering the 32 high-priority exceptions — price discrepancies, missing references, and unmatched invoices — with the root cause and recommended action for each, so the team can clear the queue in a single review session.',
        result: 'Exception report posted to #procurement-ops · 32 high-priority items · $292K held · Root causes attached · Procurement Lead D. Okafor acknowledged · Posted 14:14',
      },
    ],
    oracle: [
      {
        sys: 'Oracle',
        title: 'Auto-Create Purchase Orders for the 18 Pacific Components Exceptions',
        desc: 'Apply the renewed Oracle contract pricing to the 18 Pacific Components exceptions and confirm purchase orders via the Oracle Procurement Cloud REST API — converting $143K of held orders to confirmed POs without manual intervention.',
        result: '18 POs confirmed in Oracle Procurement · Pacific Components · $143K released · Oracle Contract CON-2025-0842 applied · Oracle PO IDs OP-892401 through OP-892418 confirmed',
      },
      {
        sys: 'Oracle',
        title: 'Update Shipping Lines for Q2 Open Deliveries in Oracle Order Management',
        desc: 'Refresh the shipping line status in Oracle Order Management for all Q2 deliveries from suppliers with OTD below 88%, generating late-delivery exceptions and routing them to the procurement exception queue for expediting.',
        result: 'Shipping lines updated in Oracle OM · 31 deliveries · 7 late flags generated · Oracle Exception IDs EX-2025-0091 through EX-2025-0097 · Expedite queue refreshed',
      },
      {
        sys: 'Teams',
        title: 'Escalate High-Priority Order Exceptions to the Procurement Team',
        desc: 'Post a ranked exception report to the #procurement-ops channel covering the 32 high-priority exceptions — price discrepancies, missing references, and unmatched invoices — with the root cause and recommended action for each, so the team can clear the queue in a single review session.',
        result: 'Exception report posted to #procurement-ops · 32 high-priority items · $292K held · Root causes attached · Procurement Lead D. Okafor acknowledged · Posted 14:14',
      },
    ],
  },
  ai: {
    sap: [
      {
        sys: 'SAP',
        title: 'Log the AI-Generated Supply Chain Findings to SAP Business Workplace',
        desc: 'Append a timestamped briefing to the active supply chain review workflow in SAP, capturing the AI-generated recommendations from this session — creating a permanent record linking the AI analysis to the resulting business decisions.',
        result: 'AI findings logged to SAP Business Workplace · Workflow 800094821 · 1,024 characters · IDoc HRMD_A07 0000000051486200 confirmed · Linked to S&OP cycle 20250507',
      },
      {
        sys: 'Teams',
        title: 'Post the AI Session Summary to the Supply Chain Leadership Channel',
        desc: 'Share a concise summary of today\'s AI-identified insights — top risks, recommended actions, and financial quantification — to the #supply-chain-leadership channel so the leadership team can review and prioritize before the next steering meeting.',
        result: 'AI session summary posted to #supply-chain-leadership · 4 insights · $17.3M total risk identified · 3 recommended actions · 5 leadership members notified · Posted 14:18',
      },
      {
        sys: 'Email',
        title: 'Email the AI Supply Chain Summary to the CFO and COO',
        desc: 'Send a concise briefing to the CFO and COO distribution list summarizing the AI-identified supply chain risks, financial exposures, and recommended escalations for this week — so decisions can be made before the Friday leadership review.',
        result: 'Email sent · "Supply Chain AI Brief — Week 19" · CFO P. Lawson, COO M. Torres · 4 key findings · $17.3M exposure · 3 actions recommended · Sent 14:19',
      },
    ],
    oracle: [
      {
        sys: 'Oracle',
        title: 'Log the AI-Generated Findings to Oracle Work Management',
        desc: 'Create a task in Oracle Work Management capturing the AI session\'s key findings and recommended actions, linked to the active supply chain review cycle — so there is an auditable record of what the AI identified and what was decided.',
        result: 'AI findings logged to Oracle Work Management · Task ID WM-9001 · 1,024 characters · Linked to Review Cycle ORC-20250507 · Owner: Supply Chain Director',
      },
      {
        sys: 'Teams',
        title: 'Post the AI Session Summary to the Supply Chain Leadership Channel',
        desc: 'Share a concise summary of today\'s AI-identified insights — top risks, recommended actions, and financial quantification — to the #supply-chain-leadership channel so the leadership team can review and prioritize before the next steering meeting.',
        result: 'AI session summary posted to #supply-chain-leadership · 4 insights · $17.3M total risk identified · 3 recommended actions · 5 leadership members notified · Posted 14:18',
      },
      {
        sys: 'Email',
        title: 'Email the AI Supply Chain Summary to the CFO and COO',
        desc: 'Send a concise briefing to the CFO and COO distribution list summarizing the AI-identified supply chain risks, financial exposures, and recommended escalations for this week — so decisions can be made before the Friday leadership review.',
        result: 'Email sent · "Supply Chain AI Brief — Week 19" · CFO P. Lawson, COO M. Torres · 4 key findings · $17.3M exposure · 3 actions recommended · Sent 14:19',
      },
    ],
  },
};

function openAgentPanel() {
  document.getElementById('agent-overlay').classList.remove('hidden');
  document.getElementById('agent-panel').classList.remove('hidden');
  renderAgentPanel(_activeTab);
}
function closeAgentPanel() {
  document.getElementById('agent-overlay').classList.add('hidden');
  document.getElementById('agent-panel').classList.add('hidden');
}

function renderAgentPanel(tab) {
  const badge = document.getElementById('agent-tab-badge');
  if (badge) badge.textContent = TAB_LABELS[tab] || tab;

  const sub = document.getElementById('agent-panel-sub');
  if (sub) {
    sub.textContent = _erpSystem === 'sap'
      ? 'SAP S/4HANA integrated actions · approve to execute'
      : 'Oracle SCM Cloud integrated actions · approve to execute';
  }

  const tabActions = AGENT_ACTIONS[tab] || AGENT_ACTIONS.ibp;
  const actions = tabActions[_erpSystem] || tabActions.sap;

  const list = document.getElementById('agent-actions-list');
  if (!list) return;
  list.innerHTML = actions.map((a, i) => {
    const sysClass  = a.sys === 'SAP' ? 'badge-sap' : a.sys === 'Oracle' ? 'badge-oracle' : a.sys === 'Teams' ? 'badge-teams' : 'badge-email';
    const btnClass  = _erpSystem === 'oracle' && a.sys === 'Oracle' ? 'oracle-btn' : '';
    return `
      <div class="agent-action-card" id="action-card-${tab}-${i}">
        <div class="agent-action-header-row">
          <span class="agent-sys-badge ${sysClass}">${esc(a.sys)}</span>
          <div class="agent-action-title">${esc(a.title)}</div>
        </div>
        <div class="agent-action-desc">${esc(a.desc)}</div>
        <button class="agent-approve-btn ${btnClass}" onclick="runAgentAction('${tab}',${i})">Approve &amp; Execute</button>
      </div>`;
  }).join('');
}

function runAgentAction(tab, idx) {
  const tabActions = AGENT_ACTIONS[tab] || AGENT_ACTIONS.ibp;
  const actions = tabActions[_erpSystem] || tabActions.sap;
  const a = actions[idx];
  if (!a) return;

  const card = document.getElementById(`action-card-${tab}-${idx}`);
  if (!card) return;

  const btn = card.querySelector('.agent-approve-btn');
  if (btn) btn.remove();

  const running = document.createElement('div');
  running.className = 'agent-running';
  running.innerHTML = `<span class="spinner sm"></span><span>Executing — connecting to ${a.sys}…</span>`;
  card.appendChild(running);

  setTimeout(() => {
    running.remove();
    const result = document.createElement('div');
    result.className = 'agent-result';
    result.textContent = a.result;
    card.appendChild(result);
  }, 2200 + Math.random() * 600);
}

// ── AI Chat ───────────────────────────────────────────────────────────────────
function setAiQ(btn) {
  const inp = document.getElementById('ai-input');
  if (inp) { inp.value = btn.textContent; inp.focus(); }
}

async function submitAi() {
  const inp      = document.getElementById('ai-input');
  const question = inp ? inp.value.trim() : '';
  if (!question || _aiActive) return;
  _aiActive = true;

  const btn = document.getElementById('ai-btn');
  if (btn) btn.disabled = true;

  const starters = document.getElementById('ai-starters');
  if (starters) starters.classList.add('hidden');
  const thread = document.getElementById('ai-thread');
  if (thread) thread.classList.remove('hidden');

  appendAiMsg('user', question);
  if (inp) inp.value = '';

  const loading = document.getElementById('ai-loading');
  if (loading) { loading.classList.remove('hidden'); loading.style.display = 'flex'; }

  try {
    const res  = await fetch('/api/ai-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    const data = await res.json();
    if (loading) { loading.classList.add('hidden'); loading.style.display = 'none'; }

    const source = data.sources ? `Sources: ${data.sources.join(', ')}` : '';
    appendAiMsg('ai', data.answer, source, data.follow_ups || []);
  } catch (e) {
    if (loading) { loading.classList.add('hidden'); loading.style.display = 'none'; }
    appendAiMsg('ai', 'Network error — please try again.');
  }

  _aiActive = false;
  if (btn) btn.disabled = false;

  const chatBody = document.querySelector('.ai-chat-body');
  if (chatBody) chatBody.scrollTop = chatBody.scrollHeight;
}

function appendAiMsg(role, content, source, followUps) {
  const thread = document.getElementById('ai-thread');
  if (!thread) return;

  const div = document.createElement('div');
  div.className = `ai-msg ai-msg-${role}`;

  const av = document.createElement('div');
  av.className = 'ai-avatar';
  if (role === 'ai') {
    av.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M12 2C12 7.8 7.8 12 2 12C7.8 12 12 16.2 12 22C12 16.2 16.2 12 22 12C16.2 12 12 7.8 12 2Z"/></svg>`;
  } else {
    av.textContent = 'ME';
  }

  const wrap   = document.createElement('div');
  const bubble = document.createElement('div');
  bubble.className = 'ai-bubble';
  if (role === 'ai' && typeof marked !== 'undefined') {
    bubble.innerHTML = marked.parse(content);
  } else {
    bubble.textContent = content;
  }
  wrap.appendChild(bubble);

  if (source) {
    const s = document.createElement('div');
    s.className = 'msg-source';
    s.textContent = source;
    wrap.appendChild(s);
  }

  if (followUps && followUps.length) {
    const fups = document.createElement('div');
    fups.className = 'follow-ups';
    followUps.forEach(fu => {
      const b = document.createElement('button');
      b.className   = 'follow-up-btn';
      b.textContent = fu;
      b.onclick     = () => { document.getElementById('ai-input').value = fu; submitAi(); };
      fups.appendChild(b);
    });
    wrap.appendChild(fups);
  }

  div.appendChild(av);
  div.appendChild(wrap);
  thread.appendChild(div);
}
