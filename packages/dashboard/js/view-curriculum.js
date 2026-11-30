/**
 * Lesson Studio · Dashboard View: Curriculum & Prerequisite DAG Queue (view-curriculum.js)
 */

import { escHtml } from './charts.js';

const STATUS_OPTIONS = ['planned', 'outlined', 'prototyping', 'eval-failing', 'in-review', 'approved', 'shipped'];

export function renderCurriculumView({ root, data, planCache, ui, actions }) {
  const rows = data.curriculum || [];
  const f = ui.curriculumFilter;
  const units = [...new Set(rows.map((r) => r.unit).filter(Boolean))].sort();

  const filtered = rows.filter((r) => {
    if (f.unit !== 'ALL' && r.unit !== f.unit) return false;
    if (f.status !== 'ALL' && r.status !== f.status) return false;
    if (f.readyOnly && !r.readyToBuild) return false;
    if (f.query) {
      const q = f.query.toLowerCase();
      const hay = `${r.id} ${r.title} ${r.unit} ${(r.knowledgeTypes || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const selected = rows.find((r) => r.id === ui.selectedLessonId) || filtered[0] || null;
  const plan = selected ? planCache[selected.id] : null;

  root.innerHTML = `
    <div class="kpi-strip">
      <div class="kpi-cell"><div class="kpi-val">${data.totals.curriculum}</div><div class="kpi-lbl">Curriculum lessons</div></div>
      <div class="kpi-cell"><div class="kpi-val">${data.totals.createdLessons}</div><div class="kpi-lbl">Compiled specs</div></div>
      <div class="kpi-cell"><div class="kpi-val">${data.totals.passingEval}</div><div class="kpi-lbl">Tier-1 PASS</div></div>
      <div class="kpi-cell"><div class="kpi-val">${data.totals.readyToBuildCount}</div><div class="kpi-lbl">Unblocked to build</div></div>
    </div>

    <div class="toolbar">
      <input type="search" id="currQuery" class="text-input" placeholder="Search lesson ID, title, unit…" value="${escHtml(f.query)}">
      <select id="currUnit" class="select-input" aria-label="Filter by unit">
        <option value="ALL">All units (${units.length})</option>
        ${units.map((u) => `<option value="${escHtml(u)}" ${f.unit === u ? 'selected' : ''}>${escHtml(u)}</option>`).join('')}
      </select>
      <select id="currStatus" class="select-input" aria-label="Filter by status">
        <option value="ALL">All statuses</option>
        ${STATUS_OPTIONS.map((s) => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
      <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;">
        <input type="checkbox" id="currReadyOnly" ${f.readyOnly ? 'checked' : ''}> Unblocked prerequisites only
      </label>
    </div>

    ${rows.length === 0 ? `
      <div class="empty-state">
        No curriculum lessons found yet. Add a <code>curriculum.json</code> ledger or lesson folders under <code>content/lessons/&lt;ID&gt;/spec.json</code> and configure <code>studio-config.json</code>.
      </div>
    ` : `
      <div class="split-layout">
        <div>
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Lesson</th>
                <th>Unit</th>
                <th>Prereqs</th>
                <th>Eval</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map((r) => `
                <tr data-select-id="${escHtml(r.id)}" style="cursor:pointer;${selected?.id === r.id ? 'background:var(--ls-surface-plate);' : ''}">
                  <td class="mono"><strong>${escHtml(r.id)}</strong></td>
                  <td>
                    <div>${escHtml(r.title)}</div>
                    ${r.createdSlug ? `<button type="button" class="btn-ghost btn-sm" data-open-slug="${escHtml(r.createdSlug)}" style="margin-top:4px;">Inspect build →</button>` : ''}
                  </td>
                  <td>${escHtml(r.unit)}</td>
                  <td class="mono">${r.prerequisites.length ? escHtml(r.prerequisites.join(', ')) : 'Root'}</td>
                  <td>
                    <span class="badge ${r.evalStatus === 'PASS' ? 'badge-pass' : r.evalStatus === 'FAIL' ? 'badge-fail' : ''}">
                      ${escHtml(r.evalStatus)}
                    </span>
                  </td>
                  <td>
                    <select class="select-input" data-status-id="${escHtml(r.id)}" aria-label="Status for ${escHtml(r.id)}">
                      ${STATUS_OPTIONS.map((st) => `<option value="${st}" ${r.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <aside class="side-panel">
          ${selected ? `
            <div class="mono" style="font-size:12px;color:var(--ls-ink-paper-3);">${escHtml(selected.id)} · ${escHtml(selected.unit)}</div>
            <h3>${escHtml(selected.title)}</h3>
            <p style="font-size:13px;color:var(--ls-ink-paper-2);margin:0 0 12px;">
              ${escHtml(plan?.specSummary?.summary || plan?.outline?.whyItMatters || 'No outline.json or spec.json loaded yet.')}
            </p>
            <div style="font-size:12px;margin-bottom:10px;">
              <strong>Prerequisites:</strong> ${selected.prerequisites.length ? escHtml(selected.prerequisites.join(', ')) : 'None (root)'}<br>
              <strong>Leads to:</strong> ${selected.leadsTo.length ? escHtml(selected.leadsTo.join(', ')) : '—'}<br>
              <strong>Artifacts:</strong> ${selected.hasOutline ? 'outline.json' : 'no outline'} · ${selected.hasSpec ? 'spec.json' : 'no spec'}
            </div>
            ${Array.isArray(plan?.specSummary?.outcomes) && plan.specSummary.outcomes.length ? `
              <strong style="font-size:12px;">Outcomes</strong>
              <ul style="margin:6px 0 12px 18px;padding:0;font-size:12.5px;">
                ${plan.specSummary.outcomes.map((o) => `<li>${escHtml(o)}</li>`).join('')}
              </ul>
            ` : ''}
            ${selected.createdSlug ? `
              <button type="button" class="btn-primary btn-sm" id="sideInspectBtn">Open Lesson Inspector →</button>
            ` : ''}
          ` : '<p class="muted-note">Select a lesson to inspect its DAG and outcomes.</p>'}
        </aside>
      </div>
    `}
  `;

  root.querySelector('#currQuery')?.addEventListener('input', (e) => {
    ui.curriculumFilter.query = e.target.value;
    actions.rerender();
  });
  root.querySelector('#currUnit')?.addEventListener('change', (e) => {
    ui.curriculumFilter.unit = e.target.value;
    actions.rerender();
  });
  root.querySelector('#currStatus')?.addEventListener('change', (e) => {
    ui.curriculumFilter.status = e.target.value;
    actions.rerender();
  });
  root.querySelector('#currReadyOnly')?.addEventListener('change', (e) => {
    ui.curriculumFilter.readyOnly = e.target.checked;
    actions.rerender();
  });

  root.querySelectorAll('tr[data-select-id]').forEach((tr) => {
    tr.addEventListener('click', (e) => {
      if (e.target.closest('select, button')) return;
      actions.selectCurriculumLesson(tr.dataset.selectId);
    });
  });

  root.querySelectorAll('button[data-open-slug]').forEach((btn) => {
    btn.addEventListener('click', () => actions.openCreatedLesson(btn.dataset.openSlug));
  });

  root.querySelectorAll('select[data-status-id]').forEach((sel) => {
    sel.addEventListener('change', () => actions.updateCurriculumStatus(sel.dataset.statusId, sel.value));
  });

  root.querySelector('#sideInspectBtn')?.addEventListener('click', () => {
    if (selected?.createdSlug) actions.openCreatedLesson(selected.createdSlug);
  });
}
