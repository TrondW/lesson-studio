/**
 * Lesson Studio · Dashboard View: Lesson Deep Inspector (view-lesson.js)
 * Slide contact strip, Tier-1 deterministic gates, latency summary, and critic rounds.
 */

import { escHtml, renderCriticBarsSvg, renderHistorySparklineSvg } from './charts.js';

export function renderLessonView({ root, data, ui, actions }) {
  const created = data.createdLessons || [];
  if (created.length === 0) {
    root.innerHTML = `<div class="empty-state">No compiled lessons found under <code>content/lessons/&lt;ID&gt;/spec.json</code> yet.</div>`;
    return;
  }

  const lesson = created.find((c) => c.slug === ui.selectedCreatedSlug) || created[0];
  const ev = lesson.eval;
  const latestRound = lesson.critics?.rounds?.at(-1) || null;
  const sub = ui.lessonSubTab || 'contact';

  root.innerHTML = `
    <div class="toolbar">
      <select id="lessonPicker" class="select-input" aria-label="Select lesson">
        ${created.map((c) => `<option value="${escHtml(c.slug)}" ${c.slug === lesson.slug ? 'selected' : ''}>${escHtml(c.slug)} — ${escHtml(c.title)}</option>`).join('')}
      </select>
      <button type="button" class="btn-primary btn-sm" id="runEvalBtn">Run Tier-1 Eval</button>
      <button type="button" class="btn-ghost btn-sm" id="runIngestBtn">Re-Ingest Reports</button>
      <button type="button" class="btn-ghost btn-sm" id="editMapBtn">Edit Mapping</button>
      <a class="btn-ghost btn-sm" href="${escHtml(data.siteOrigin + lesson.playerUrlPath)}" target="_blank" rel="noopener">Open Live Player ↗</a>
    </div>

    <div class="kpi-strip">
      <div class="kpi-cell"><div class="kpi-val">${lesson.slideCount}</div><div class="kpi-lbl">Slides</div></div>
      <div class="kpi-cell"><div class="kpi-val">${lesson.quizCount} / ${lesson.homeworkCount}</div><div class="kpi-lbl">Quiz Qs / HW tasks</div></div>
      <div class="kpi-cell"><div class="kpi-val">${ev ? escHtml(ev.overallTier1) : 'NONE'}</div><div class="kpi-lbl">Tier-1 Gate (${ev ? `${ev.counts.blockers}B ${ev.counts.majors}M` : 'unrun'})</div></div>
      <div class="kpi-cell"><div class="kpi-val">${latestRound ? `R${latestRound.round} ${escHtml(latestRound.overall)}` : 'PENDING'}</div><div class="kpi-lbl">Latest Critic Panel</div></div>
    </div>

    <div class="subtabs" role="tablist">
      <button type="button" class="subtab ${sub === 'contact' ? 'is-active' : ''}" data-sub="contact">Slide Contact Strip (${lesson.slides.length})</button>
      <button type="button" class="subtab ${sub === 'findings' ? 'is-active' : ''}" data-sub="findings">Tier-1 Findings (${ev?.findings?.length || 0})</button>
      <button type="button" class="subtab ${sub === 'critics' ? 'is-active' : ''}" data-sub="critics">Critic Rounds (${lesson.critics?.rounds?.length || 0})</button>
    </div>

    <div id="lessonSubContent"></div>
  `;

  const host = root.querySelector('#lessonSubContent');
  if (sub === 'contact') {
    host.innerHTML = `
      <div class="contact-grid">
        ${lesson.slides.map((sl) => `
          <button type="button" class="contact-frame" data-slide-num="${sl.slide}">
            <div class="contact-thumb">
              ${sl.screenshotUrl
                ? `<img src="${escHtml(sl.screenshotUrl)}" alt="Slide ${sl.slide} preview" loading="lazy">`
                : `<span class="mono" style="font-size:12px;color:var(--ls-ink-stage-muted);">Slide ${sl.slide} (${escHtml(sl.type)})</span>`}
            </div>
            <div class="contact-meta">
              <div style="display:flex;justify-content:space-between;gap:8px;">
                <span class="contact-num">${String(sl.slide).padStart(2, '0')} · ${escHtml(sl.type)}</span>
                <span>${sl.issues.length ? `${sl.issues.length} issue(s)` : 'OK'}</span>
              </div>
              <div style="margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(sl.title)}</div>
            </div>
          </button>
        `).join('')}
      </div>
    `;
    host.querySelectorAll('.contact-frame').forEach((btn) => {
      btn.addEventListener('click', () => actions.openSlideModal(lesson.slug, Number(btn.dataset.slideNum)));
    });
  } else if (sub === 'findings') {
    const items = ev?.findings || [];
    host.innerHTML = `
      ${lesson.evalHistory?.length ? `<div style="margin-bottom:14px;"><strong>Defect Trend:</strong> ${renderHistorySparklineSvg(lesson.evalHistory)}</div>` : ''}
      ${items.length === 0 ? '<div class="empty-state">Zero deterministic Tier-1 findings recorded.</div>' : `
        <table class="data-table">
          <thead><tr><th>Severity</th><th>Rule</th><th>Source</th><th>Slide</th><th>Summary</th></tr></thead>
          <tbody>
            ${items.map((it) => `
              <tr>
                <td><span class="badge ${it.severity === 'blocker' || it.severity === 'major' ? 'badge-fail' : 'badge-warn'}">${escHtml(it.severity)}</span></td>
                <td class="mono">${escHtml(it.ruleId)}</td>
                <td class="mono">${escHtml(it.source)}</td>
                <td class="mono">${it.slide || '—'}</td>
                <td>${escHtml(it.summary)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `}
    `;
  } else if (sub === 'critics') {
    const rounds = lesson.critics?.rounds || [];
    if (!rounds.length) {
      host.innerHTML = '<div class="empty-state">No critic reports found in this lesson evaluation folder yet.</div>';
    } else {
      const r = rounds.find((x) => x.round === ui.selectedCriticRound) || rounds.at(-1);
      host.innerHTML = `
        <div class="toolbar">
          <select id="roundPicker" class="select-input" aria-label="Select critic round">
            ${rounds.map((x) => `<option value="${x.round}" ${x.round === r.round ? 'selected' : ''}>Round ${x.round} (${x.date || 'undated'}) — ${x.overall}</option>`).join('')}
          </select>
          <span class="mono">${r.totals.passCount}/${r.totals.criticCount} PASS · ${r.totals.blockers}B ${r.totals.majors}M ${r.totals.minors}m</span>
        </div>
        <div style="margin-bottom:18px;">${renderCriticBarsSvg(r.critics)}</div>
        ${r.allFindings?.length ? `
          <table class="data-table">
            <thead><tr><th>Critic</th><th>Severity</th><th>Slide</th><th>Finding</th></tr></thead>
            <tbody>
              ${r.allFindings.map((fi) => `
                <tr>
                  <td class="mono">${escHtml(fi.critic)}</td>
                  <td><span class="badge ${fi.severity === 'blocker' || fi.severity === 'major' ? 'badge-fail' : 'badge-warn'}">${escHtml(fi.severity)}</span></td>
                  <td class="mono">${escHtml(fi.slide ?? '—')}</td>
                  <td><div>${escHtml(fi.summary)}</div>${fi.fix ? `<div style="font-size:12px;color:var(--ls-ink-paper-2);margin-top:3px;">Fix: ${escHtml(fi.fix)}</div>` : ''}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '<div class="empty-state">No individual critic findings in this round.</div>'}
      `;
      host.querySelector('#roundPicker')?.addEventListener('change', (e) => {
        ui.selectedCriticRound = Number(e.target.value);
        actions.rerender();
      });
    }
  }

  root.querySelector('#lessonPicker')?.addEventListener('change', (e) => {
    ui.selectedCreatedSlug = e.target.value;
    ui.selectedCriticRound = null;
    actions.rerender();
  });
  root.querySelectorAll('.subtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.lessonSubTab = btn.dataset.sub;
      actions.rerender();
    });
  });
  root.querySelector('#runEvalBtn')?.addEventListener('click', () => actions.startEvalJob(lesson.slug, false));
  root.querySelector('#runIngestBtn')?.addEventListener('click', () => actions.startEvalJob(lesson.slug, true));
  root.querySelector('#editMapBtn')?.addEventListener('click', () => actions.openMappingModal(lesson));
}
