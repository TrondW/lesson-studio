/**
 * Lesson Studio · Dashboard View: Canonical Rules Ledger (view-rules.js)
 */

import { escHtml, renderCoverageBarSvg } from './charts.js';

export function renderRulesView({ root, data, ui, actions }) {
  const rules = data.rules || [];
  const f = ui.rulesFilter;
  const categories = [...new Set(rules.map((r) => r.category).filter(Boolean))].sort();

  const pureAuto = rules.filter((r) => r.enforcement === 'automated').length;
  const paired = rules.filter((r) => r.enforcement.includes('automated') && r.enforcement.includes('critic')).length;
  const criticOnly = rules.filter((r) => !r.enforcement.includes('automated') && r.enforcement.includes('critic')).length;
  const humanOnly = Math.max(0, rules.length - pureAuto - paired - criticOnly);

  const filtered = rules.filter((r) => {
    if (f.enforcement !== 'ALL' && !r.enforcement.includes(f.enforcement)) return false;
    if (f.category !== 'ALL' && r.category !== f.category) return false;
    if (f.query) {
      const q = f.query.toLowerCase();
      if (!`${r.id} ${r.scope} ${r.category} ${r.rule} ${r.enforcedBy}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  root.innerHTML = `
    <div class="kpi-strip">
      <div class="kpi-cell"><div class="kpi-val">${rules.length}</div><div class="kpi-lbl">Canonical rules</div></div>
      <div class="kpi-cell"><div class="kpi-val">${pureAuto + paired}</div><div class="kpi-lbl">Automated / paired</div></div>
      <div class="kpi-cell"><div class="kpi-val">${criticOnly}</div><div class="kpi-lbl">Critic-only</div></div>
      <div class="kpi-cell"><div class="kpi-val">${humanOnly}</div><div class="kpi-lbl">Human / hook</div></div>
    </div>

    <div style="margin-bottom:18px;">
      ${renderCoverageBarSvg({ auto: pureAuto, paired, critic: criticOnly, human: humanOnly })}
    </div>

    <div class="toolbar">
      <input type="search" id="ruleQuery" class="text-input" placeholder="Search rule ID, scope, description…" value="${escHtml(f.query)}">
      <select id="ruleEnf" class="select-input" aria-label="Filter enforcement">
        <option value="ALL">All enforcement modes</option>
        <option value="automated" ${f.enforcement === 'automated' ? 'selected' : ''}>Automated</option>
        <option value="critic" ${f.enforcement === 'critic' ? 'selected' : ''}>Critic</option>
        <option value="human" ${f.enforcement === 'human' ? 'selected' : ''}>Human</option>
      </select>
      <select id="ruleCat" class="select-input" aria-label="Filter category">
        <option value="ALL">All categories (${categories.length})</option>
        ${categories.map((c) => `<option value="${escHtml(c)}" ${f.category === c ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}
      </select>
    </div>

    <table class="data-table">
      <thead><tr><th>ID</th><th>Scope</th><th>Category</th><th>Rule</th><th>Enforcement</th><th>Check / Critic</th></tr></thead>
      <tbody>
        ${filtered.map((r) => `
          <tr>
            <td class="mono"><strong>${escHtml(r.id)}</strong></td>
            <td class="mono">${escHtml(r.scope)}</td>
            <td>${escHtml(r.category)}</td>
            <td>${escHtml(r.rule)}</td>
            <td><span class="badge ${r.enforcement.includes('automated') ? 'badge-pass' : 'badge-warn'}">${escHtml(r.enforcement)}</span></td>
            <td class="mono" style="font-size:12px;">${escHtml(r.enforcedBy)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  root.querySelector('#ruleQuery')?.addEventListener('input', (e) => {
    ui.rulesFilter.query = e.target.value;
    actions.rerender();
  });
  root.querySelector('#ruleEnf')?.addEventListener('change', (e) => {
    ui.rulesFilter.enforcement = e.target.value;
    actions.rerender();
  });
  root.querySelector('#ruleCat')?.addEventListener('change', (e) => {
    ui.rulesFilter.category = e.target.value;
    actions.rerender();
  });
}
