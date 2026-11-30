/**
 * Lesson Studio · Dashboard SVG Charts & Critic Label Helpers (charts.js)
 * Zero-dependency inline SVG charts styled via `--ls-*` CSS custom properties.
 */

export const CRITIC_LABELS = Object.freeze({
  'design-critic': 'Design',
  'fact-critic': 'Facts',
  'pedagogy-critic': 'Pedagogy',
  'learning-critic': 'Learning',
  'curriculum-continuity-critic': 'Continuity',
  'visual-critic': 'Visual',
  'interactivity-auditor': 'Interact',
  'latency-critic': 'Latency',
  'styleguide-critic': 'Style',
  'writing-critic': 'Writing',
});

export function criticShortLabel(id) {
  return CRITIC_LABELS[id] || String(id || '').replace(/-critic$|-auditor$/, '');
}

export function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Render an inline SVG horizontal coverage bar for automated vs critic vs human rules.
 */
export function renderCoverageBarSvg({ auto = 0, paired = 0, critic = 0, human = 0 } = {}) {
  const total = Math.max(1, auto + paired + critic + human);
  const w = 480;
  const h = 18;
  const wAuto = (auto / total) * w;
  const wPaired = (paired / total) * w;
  const wCritic = (critic / total) * w;
  const wHuman = Math.max(0, w - wAuto - wPaired - wCritic);
  return `
    <svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Rule enforcement breakdown" style="max-width:100%;height:auto;display:block;">
      <rect x="0" y="0" width="${wAuto.toFixed(1)}" height="${h}" fill="var(--ls-semantic-ok-paper)"/>
      <rect x="${wAuto.toFixed(1)}" y="0" width="${wPaired.toFixed(1)}" height="${h}" fill="var(--ls-accent-secondary)"/>
      <rect x="${(wAuto + wPaired).toFixed(1)}" y="0" width="${wCritic.toFixed(1)}" height="${h}" fill="var(--ls-accent-highlight)"/>
      <rect x="${(wAuto + wPaired + wCritic).toFixed(1)}" y="0" width="${wHuman.toFixed(1)}" height="${h}" fill="var(--ls-ink-rule)"/>
    </svg>
  `;
}

/**
 * Render a compact SVG score bar chart across critic verdicts in a round.
 */
export function renderCriticBarsSvg(criticsMap = {}) {
  const entries = Object.entries(criticsMap);
  if (!entries.length) return '';
  const rowH = 24;
  const labelW = 104;
  const barW = 220;
  const h = entries.length * rowH + 8;
  const rows = entries.map(([id, c], i) => {
    const y = i * rowH + 4;
    const maxS = Number(c.maxScore || 5);
    const val = Number(c.score ?? (c.verdict === 'PASS' ? maxS : 0));
    const pct = Math.max(0, Math.min(1, val / Math.max(1, maxS)));
    const fill = c.verdict === 'PASS' ? 'var(--ls-semantic-ok-paper)' : 'var(--ls-semantic-no-paper)';
    return `
      <text x="0" y="${y + 15}" font-size="12" fill="var(--ls-ink-paper)" font-family="var(--ls-font-display)">${escHtml(criticShortLabel(id))}</text>
      <rect x="${labelW}" y="${y + 4}" width="${barW}" height="14" fill="var(--ls-surface-paper-2)" stroke="var(--ls-ink-rule)" stroke-width="1"/>
      <rect x="${labelW}" y="${y + 4}" width="${(pct * barW).toFixed(1)}" height="14" fill="${fill}"/>
      <text x="${labelW + barW + 8}" y="${y + 15}" font-size="12" fill="var(--ls-ink-paper-2)" font-family="var(--ls-font-mono)">${val}/${maxS}</text>
    `;
  }).join('');

  return `<svg viewBox="0 0 ${labelW + barW + 58} ${h}" width="${labelW + barW + 58}" height="${h}" role="img" aria-label="Critic round scores" style="max-width:100%;height:auto;">${rows}</svg>`;
}

/**
 * Render an SVG sparkline for evaluation history blocker+major counts.
 */
export function renderHistorySparklineSvg(history = []) {
  if (!history.length) return '';
  const w = 260;
  const h = 44;
  const vals = history.map((s) => Number(s.blockers || 0) + Number(s.majors || 0));
  const maxV = Math.max(1, ...vals);
  const pts = vals.map((v, i) => {
    const x = vals.length === 1 ? w / 2 : (i / (vals.length - 1)) * (w - 12) + 6;
    const y = h - 6 - (v / maxV) * (h - 14);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return `
    <svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Evaluation defect history" style="max-width:100%;height:auto;">
      <polyline fill="none" stroke="var(--ls-accent-primary)" stroke-width="2" points="${pts}"/>
    </svg>
  `;
}
