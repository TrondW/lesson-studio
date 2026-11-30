/**
 * Lesson Studio · Multi-Channel Visual Forensics & Exhibit Deduction Kit (LS-I6)
 * File: packages/slide-kit/labs/visual-forensics-kit.js
 *
 * Unified visual reverse-engineering & exhibit-forensics workbench supporting two modes:
 *   - mode: 'channels' — Switchable study plates paired with N arbitrary deduction channels
 *     (segmented chips or dropdown selects) and post-submit SVG proof overlays (`vector`,
 *     `line`, `bracket`, `pin`, `zone`) unlocked strictly AFTER filing a deduction.
 *   - mode: 'exhibits' — Multi-exhibit light-table comparison grid pairing each exhibit
 *     plate (with native `<dialog>` inspection modal) to its diagnostic hypothesis.
 *
 * Pure ES Module · Zero External Dependencies · Themeable via `--ls-*` & `@layer ls.kit`.
 */

const STYLE_ID = 'ls-ix-visual-forensics-styles';
let vfSeq = 0;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function escHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

function logDiagnostic(code, detail) {
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error('[LS-I6 visual-forensics]', {
      code,
      component: 'LS-I6',
      detail,
    });
  }
}

function resolveAsset(src, ctx) {
  if (!src) return '';
  if (typeof ctx?.assetUrl === 'function') {
    return ctx.assetUrl(src);
  }
  return src;
}

/**
 * Pure deterministic forensics submission scorer.
 * Works identically for `channels` mode and `exhibits` mode.
 *
 * @param {Record<string, string>} answers - Map of channel/exhibit ID -> selected option ID
 * @param {Array<{ id: string, label?: string, correctId?: string, correct?: string, options?: Array<{ id: string, label?: string, right?: boolean }> }>} expectedChannels
 * @param {{ passThreshold?: number }} [opts]
 */
export function scoreForensicsSubmission(answers = {}, expectedChannels = [], opts = {}) {
  const list = Array.isArray(expectedChannels) ? expectedChannels : [];
  const totalChannels = list.length;
  const passThreshold = clamp(Number(opts.passThreshold ?? 0.75), 0, 1);

  let rightCount = 0;
  let answeredCount = 0;

  const breakdown = list.map((ch, idx) => {
    const channelId = String(ch.id ?? idx);
    const pickedId = answers && answers[channelId] != null ? String(answers[channelId]) : '';
    if (pickedId) answeredCount += 1;

    const options = Array.isArray(ch.options) ? ch.options : [];
    const rightOpt = options.find((o) => Boolean(o.right));
    const expectedId = String(
      ch.correctId
      ?? ch.correct
      ?? ch.correctAnswer
      ?? rightOpt?.id
      ?? ''
    );
    const matchedOpt = options.find((o) => String(o.id) === expectedId);
    const isRight = Boolean(expectedId) && pickedId === expectedId;
    if (isRight) rightCount += 1;

    return {
      channelId,
      label: ch.label || ch.title || `Channel ${idx + 1}`,
      pickedId,
      correctId: expectedId,
      correctLabel: matchedOpt?.label || rightOpt?.label || expectedId,
      isRight,
    };
  });

  const ratio = totalChannels > 0 ? rightCount / totalChannels : 0;
  const score = Math.round(ratio * 100);
  const passed = totalChannels > 0 && ratio >= passThreshold;

  return {
    rightCount,
    totalChannels,
    answeredCount,
    score,
    ratio,
    passed,
    breakdown,
  };
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
@layer ls.kit {
  .ls-ix-vf-shell {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    overflow: hidden;
  }
  .ls-ix-vf-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-vf-head-left {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 12px;
  }
  .ls-ix-vf-plate-no {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-vf-title {
    margin: 0;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 16px;
    font-weight: 700;
    color: var(--ls-ink-paper, #191816);
  }
  .ls-ix-vf-status {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-2, #524E46);
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-vf-prompt {
    padding: 10px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 14px;
    line-height: 1.48;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-vf-tabbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 9px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-vf-tabs {
    display: inline-flex;
    flex-wrap: wrap;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    overflow: hidden;
  }
  .ls-ix-vf-tab {
    appearance: none;
    min-height: 34px;
    padding: 5px 11px;
    border: 0;
    border-right: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper-2, #524E46);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
  }
  .ls-ix-vf-tab:last-child { border-right: 0; }
  .ls-ix-vf-tab[aria-pressed="true"] {
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-vf-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  }
  .ls-ix-vf-stage {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-vf-plate-wrap {
    position: relative;
    display: inline-block;
    max-width: 100%;
    line-height: 0;
    background: var(--ls-surface-stage, #111110);
    border: 1px solid var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-vf-plate-img {
    display: block;
    max-width: 100%;
    max-height: 520px;
    width: auto;
    height: auto;
    object-fit: contain;
  }
  .ls-ix-vf-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    overflow: visible;
  }
  .ls-ix-vf-ov-group { transition: opacity 0.16s ease; }
  .ls-ix-vf-ov-group.is-dim { opacity: 0.22; }
  .ls-ix-vf-stage-foot {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid rgba(236, 230, 218, 0.18);
  }
  .ls-ix-vf-meta-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-vf-layer-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .ls-ix-vf-stage-btn {
    appearance: none;
    min-height: 32px;
    padding: 4px 10px;
    border: 1px solid rgba(236, 230, 218, 0.28);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-stage-hi, #1D1B18);
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .ls-ix-vf-stage-btn[aria-pressed="true"] {
    background: var(--ls-accent-highlight, #E4A545);
    border-color: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-vf-panel {
    display: flex;
    flex-direction: column;
    padding: 14px 18px;
    border-left: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-vf-panel-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 6px 12px;
    padding-bottom: 8px;
    border-bottom: 2px solid var(--ls-ink-paper, #191816);
  }
  .ls-ix-vf-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 0;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-vf-row:last-child { border-bottom: 0; }
  .ls-ix-vf-row-top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  .ls-ix-vf-row-label {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 14px;
    font-weight: 700;
    color: var(--ls-ink-paper, #191816);
  }
  .ls-ix-vf-row-num {
    margin-right: 6px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-vf-row-clue {
    margin: 0;
    font-size: 13px;
    line-height: 1.44;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-vf-choices {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    overflow: hidden;
  }
  .ls-ix-vf-choice {
    appearance: none;
    min-height: 36px;
    padding: 6px 8px;
    border: 0;
    border-right: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper-2, #524E46);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 600;
    text-align: center;
    cursor: pointer;
  }
  .ls-ix-vf-choice:last-child { border-right: 0; }
  .ls-ix-vf-choice[aria-pressed="true"] {
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-vf-choice.is-verified-right {
    background: var(--ls-semantic-ok-paper, #1F5E32);
    color: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-vf-choice.is-verified-wrong {
    background: var(--ls-semantic-no-paper, #A12328);
    color: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-vf-choice.is-answer-key {
    background: var(--ls-surface-plate, #F4EFE4);
    color: var(--ls-semantic-ok-paper, #1F5E32);
    font-weight: 700;
  }
  .ls-ix-vf-select {
    width: 100%;
    min-height: 38px;
    padding: 6px 10px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
  }
  .ls-ix-vf-badge-right {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-semantic-ok-paper, #1F5E32);
  }
  .ls-ix-vf-badge-wrong {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-semantic-no-paper, #A12328);
  }
  .ls-ix-vf-evidence {
    margin: 2px 0 0;
    padding-left: 10px;
    border-left: 1px solid var(--ls-ink-rule, #D2D2CC);
    font-size: 13px;
    line-height: 1.46;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-vf-focus-btn {
    appearance: none;
    border: 0;
    padding: 0;
    margin-left: 8px;
    background: transparent;
    color: var(--ls-accent-secondary, #1E63B0);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
  /* Exhibits mode grid */
  .ls-ix-vf-exhibits {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 14px;
    padding: 16px;
    background: var(--ls-surface-stage, #111110);
  }
  .ls-ix-vf-exhibit {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border: 1px solid rgba(236, 230, 218, 0.2);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-stage-hi, #1D1B18);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-vf-exhibit.is-right { border-color: var(--ls-semantic-ok-stage, #7BD389); }
  .ls-ix-vf-exhibit.is-wrong { border-color: var(--ls-semantic-no-stage, #E47966); }
  .ls-ix-vf-ex-code {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-vf-ex-title {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 14px;
    font-weight: 700;
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-vf-ex-plate {
    position: relative;
    aspect-ratio: 3 / 2;
    background: var(--ls-surface-stage, #111110);
    border: 1px solid rgba(236, 230, 218, 0.2);
    cursor: zoom-in;
    overflow: hidden;
  }
  .ls-ix-vf-ex-plate img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .ls-ix-vf-ex-select {
    width: 100%;
    min-height: 38px;
    padding: 6px 10px;
    border: 1px solid rgba(236, 230, 218, 0.28);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
  }
  .ls-ix-vf-feedback {
    padding: 10px 16px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 13.5px;
    line-height: 1.48;
  }
  .ls-ix-vf-feedback[hidden] { display: none; }
  .ls-ix-vf-rack {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 14px;
    padding: 10px 16px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-vf-btn {
    appearance: none;
    min-height: 36px;
    padding: 6px 14px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 650;
    cursor: pointer;
  }
  .ls-ix-vf-btn.is-primary {
    background: var(--ls-surface-stage, #111110);
    border-color: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-vf-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .ls-ix-vf-dialog {
    max-width: min(820px, 94vw);
    padding: 16px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
  }
  .ls-ix-vf-dialog::backdrop {
    background: rgba(17, 17, 16, 0.72);
  }
  .ls-ix-vf-dialog img {
    display: block;
    max-width: 100%;
    max-height: 70vh;
    margin: 10px auto;
    object-fit: contain;
    background: var(--ls-surface-stage, #111110);
  }
  @media (max-width: 880px) {
    .ls-ix-vf-grid { grid-template-columns: 1fr; }
    .ls-ix-vf-panel { border-left: 0; border-top: 1px solid var(--ls-ink-rule, #D2D2CC); }
  }
}
`;
  document.head.appendChild(style);
}

/**
 * Render generic post-submit SVG proof overlays supporting all 5 overlay primitives:
 *   - `vector`: directional arrow `(x1, y1) -> (x2, y2)` + optional dashed reference segment
 *   - `line`:   full-width or point-to-point reference line with end ticks
 *   - `bracket`: pair of linked comparison points `(p1, p2)` with leader lines
 *   - `pin`:    circular target reticle `(cx, cy, r)` with crosshairs & callout leader
 *   - `zone`:   shaded inspection rectangle `(x, y, width, height)` or polygon `points`
 */
function renderProofOverlaySvg(overlays, viewW, viewH, activeLayer, title) {
  if (!Array.isArray(overlays) || !overlays.length) return '';

  const colorToken = (tone) => {
    if (tone === 'secondary' || tone === 'compare') return 'var(--ls-accent-compare-stage, #8FCAFF)';
    if (tone === 'alert' || tone === 'primary') return 'var(--ls-semantic-no-stage, #E47966)';
    if (tone === 'ok') return 'var(--ls-semantic-ok-stage, #7BD389)';
    return 'var(--ls-accent-highlight, #E4A545)';
  };

  const badge = (x, y, text, stroke) => {
    if (!text) return '';
    const estW = Math.max(84, String(text).length * 7.8 + 18);
    const bx = clamp(x, 8, Math.max(8, viewW - estW - 8));
    const by = clamp(y, 8, Math.max(8, viewH - 30));
    return `
      <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${estW.toFixed(1)}" height="24" rx="2"
        fill="var(--ls-surface-stage, #111110)" fill-opacity="0.92" stroke="${stroke}" stroke-width="1.2"/>
      <text x="${(bx + 8).toFixed(1)}" y="${(by + 16).toFixed(1)}"
        font-family="var(--ls-font-mono, monospace)" font-size="12" font-weight="700" fill="var(--ls-ink-stage, #ECE6DA)">${escHtml(text)}</text>
    `;
  };

  const groups = overlays.map((ov, idx) => {
    const key = String(ov.layer || ov.channelId || ov.id || idx);
    const dimCls = (activeLayer === 'all' || activeLayer === key) ? '' : ' is-dim';
    const stroke = colorToken(ov.tone);
    const halo = 'stroke="rgba(17,17,16,0.85)" fill="none" stroke-linecap="round"';
    let body = '';

    if (ov.type === 'line') {
      const x1 = ov.x1 ?? 10;
      const y1 = ov.y1 ?? ov.y ?? viewH * 0.5;
      const x2 = ov.x2 ?? (viewW - 10);
      const y2 = ov.y2 ?? ov.y ?? viewH * 0.5;
      body = `
        <line ${halo} stroke-width="4.5" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="2" stroke-dasharray="8 5"/>
        <line x1="${x1}" y1="${y1 - 7}" x2="${x1}" y2="${y1 + 7}" stroke="${stroke}" stroke-width="1.8"/>
        <line x1="${x2}" y1="${y2 - 7}" x2="${x2}" y2="${y2 + 7}" stroke="${stroke}" stroke-width="1.8"/>
        ${badge(ov.labelX ?? 16, ov.labelY ?? (y1 - 30), ov.label || ov.text, stroke)}
      `;
    } else if (ov.type === 'vector') {
      const x1 = ov.x1 ?? 80;
      const y1 = ov.y1 ?? 80;
      const x2 = ov.x2 ?? 220;
      const y2 = ov.y2 ?? 160;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const len = 11;
      const p1x = x2 - len * Math.cos(ang - 0.45);
      const p1y = y2 - len * Math.sin(ang - 0.45);
      const p2x = x2 - len * Math.cos(ang + 0.45);
      const p2y = y2 - len * Math.sin(ang + 0.45);
      body = `
        <line ${halo} stroke-width="5" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="${x2},${y2} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${stroke}"/>
        ${badge(ov.labelX ?? x1, ov.labelY ?? (y1 - 28), ov.label || ov.text, stroke)}
      `;
    } else if (ov.type === 'bracket') {
      const [ax, ay] = ov.p1 || [ov.x1 ?? 140, ov.y1 ?? 140];
      const [bx, by] = ov.p2 || [ov.x2 ?? 420, ov.y2 ?? 280];
      body = `
        <line ${halo} stroke-width="4" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"/>
        <line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${stroke}" stroke-width="1.7" stroke-dasharray="5 3"/>
        <circle ${halo} stroke-width="4.5" cx="${ax}" cy="${ay}" r="10"/>
        <circle cx="${ax}" cy="${ay}" r="10" fill="none" stroke="${stroke}" stroke-width="2"/>
        <circle ${halo} stroke-width="4.5" cx="${bx}" cy="${by}" r="10"/>
        <circle cx="${bx}" cy="${by}" r="10" fill="none" stroke="${stroke}" stroke-width="2"/>
        ${badge(ov.labelX ?? ((ax + bx) / 2 - 40), ov.labelY ?? (Math.min(ay, by) - 32), ov.label || ov.text, stroke)}
      `;
    } else if (ov.type === 'pin') {
      const cx = ov.cx ?? ov.x ?? viewW * 0.5;
      const cy = ov.cy ?? ov.y ?? viewH * 0.5;
      const r = ov.r ?? 22;
      body = `
        <circle ${halo} stroke-width="5" cx="${cx}" cy="${cy}" r="${r}"/>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${stroke}" stroke-width="2.2"/>
        <line x1="${cx - r - 6}" y1="${cy}" x2="${cx - r + 4}" y2="${cy}" stroke="${stroke}" stroke-width="1.5"/>
        <line x1="${cx + r - 4}" y1="${cy}" x2="${cx + r + 6}" y2="${cy}" stroke="${stroke}" stroke-width="1.5"/>
        <line x1="${cx}" y1="${cy - r - 6}" x2="${cx}" y2="${cy - r + 4}" stroke="${stroke}" stroke-width="1.5"/>
        <line x1="${cx}" y1="${cy + r - 4}" x2="${cx}" y2="${cy + r + 6}" stroke="${stroke}" stroke-width="1.5"/>
        ${badge(ov.labelX ?? (cx + r + 10), ov.labelY ?? (cy - 12), ov.label || ov.text, stroke)}
      `;
    } else if (ov.type === 'zone') {
      if (ov.points) {
        body = `
          <polygon points="${escHtml(ov.points)}" fill="${stroke}" fill-opacity="0.16" stroke="${stroke}" stroke-width="2" stroke-dasharray="6 3"/>
          ${badge(ov.labelX ?? 16, ov.labelY ?? 16, ov.label || ov.text, stroke)}
        `;
      } else {
        const x = ov.x ?? 80;
        const y = ov.y ?? 80;
        const w = ov.width ?? 160;
        const h = ov.height ?? 100;
        body = `
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${stroke}" fill-opacity="0.16" stroke="${stroke}" stroke-width="2" stroke-dasharray="6 3"/>
          ${badge(ov.labelX ?? x, ov.labelY ?? (y - 28), ov.label || ov.text, stroke)}
        `;
      }
    }

    return `<g class="ls-ix-vf-ov-group${dimCls}" data-ov-layer="${escHtml(key)}">${body}</g>`;
  });

  return `
    <svg class="ls-ix-vf-svg" viewBox="0 0 ${viewW} ${viewH}" role="img"
      aria-label="Verified visual proof overlays for ${escHtml(title || 'plate')}">
      ${groups.join('')}
    </svg>
  `;
}

function buildFallbackPlateDataUri(label = 'Study Specimen') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
    <rect width="640" height="400" fill="#1D1B18"/>
    <rect x="24" y="24" width="592" height="352" fill="none" stroke="#ECE6DA" stroke-opacity="0.35" stroke-width="1.5"/>
    <line x1="24" y1="200" x2="616" y2="200" stroke="#ECE6DA" stroke-opacity="0.18" stroke-dasharray="6 6"/>
    <line x1="320" y1="24" x2="320" y2="376" stroke="#ECE6DA" stroke-opacity="0.18" stroke-dasharray="6 6"/>
    <text x="320" y="206" text-anchor="middle" font-family="monospace" font-size="16" fill="#ECE6DA">${escHtml(label)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Mount `LS-I6` Visual Forensics workbench (`mode: 'channels' | 'exhibits'`).
 * @param {HTMLElement} container
 * @param {object} [cfg]
 * @param {object} [ctx]
 * @returns {{ el: HTMLElement, getState: () => object, reset: () => void, destroy: () => void }}
 */
export function mountVisualForensics(container, cfg = {}, ctx = {}) {
  if (!container) {
    throw new Error('mountVisualForensics requires a DOM container element.');
  }
  ensureStyles();

  const uid = `ls-vf-${++vfSeq}`;
  const ac = new AbortController();
  const { signal } = ac;
  const mode = cfg.mode === 'exhibits' ? 'exhibits' : 'channels';
  const title = cfg.title || (mode === 'exhibits' ? 'Visual Exhibit Forensics Board' : 'Multi-Channel Visual Forensics');
  const plateNo = cfg.plateNo || 'PLATE · LS-I6';
  const promptText = cfg.prompt || (
    mode === 'exhibits'
      ? 'Inspect each exhibit plate and match every specimen to its underlying mechanism, then file your diagnostic verdict.'
      : 'Deduce each parameter channel from visible evidence on the plate. Submit all channels to unlock the verified proof overlays.'
  );

  let openDialog = null;
  let destroyed = false;

  function showPlateDialog(plateTitle, imgSrc, alt, note) {
    if (openDialog) {
      openDialog.close();
      openDialog.remove();
      openDialog = null;
    }
    const dlg = document.createElement('dialog');
    dlg.className = 'ls-ix-vf-dialog';
    dlg.setAttribute('closedby', 'any');
    dlg.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;">
        <strong>${escHtml(plateTitle)}</strong>
        <button type="button" class="ls-ix-vf-btn" data-dlg-close>Close</button>
      </div>
      <img src="${escHtml(imgSrc)}" alt="${escHtml(alt || plateTitle)}">
      ${note ? `<p style="margin:6px 0 0;font-size:13px;">${escHtml(note)}</p>` : ''}
    `;
    dlg.querySelector('[data-dlg-close]').addEventListener('click', () => dlg.close(), { signal });
    dlg.addEventListener('close', () => {
      dlg.remove();
      if (openDialog === dlg) openDialog = null;
    }, { signal });
    document.body.appendChild(dlg);
    openDialog = dlg;
    try {
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', 'open');
    } catch (err) {
      logDiagnostic('DIALOG_OPEN_ERROR', err?.message || String(err));
    }
  }

  // ── MODE B: EXHIBITS BOARD ────────────────────────────────────────────────
  if (mode === 'exhibits') {
    const rawExhibits = Array.isArray(cfg.exhibits) && cfg.exhibits.length
      ? cfg.exhibits
      : (Array.isArray(cfg.plates) && cfg.plates.length ? cfg.plates : [{
          id: 'ex-1',
          code: 'EX-01',
          title: 'Reference Exhibit A',
          clue: 'Supply cfg.plates[] or cfg.exhibits[] to populate forensic specimens.',
          correctId: 'opt-a',
          options: [
            { id: 'opt-a', label: 'Primary mechanism', right: true },
            { id: 'opt-b', label: 'Secondary artifact', right: false },
          ],
          explanation: 'Primary mechanism verified.',
        }]);

    const sharedOptions = Array.isArray(cfg.options) ? cfg.options : (Array.isArray(cfg.channels) ? cfg.channels : []);
    const exhibits = rawExhibits.map((ex, idx) => ({
      ...ex,
      id: String(ex.id ?? `ex-${idx + 1}`),
      src: resolveAsset(ex.src || ex.imageSrc, ctx) || buildFallbackPlateDataUri(ex.title || `Exhibit ${idx + 1}`),
      options: Array.isArray(ex.options) && ex.options.length ? ex.options : sharedOptions,
      overlays: Array.isArray(ex.overlays) ? ex.overlays : (Array.isArray(cfg.overlays) ? cfg.overlays : []),
      viewW: Number(ex.viewW) || 640,
      viewH: Number(ex.viewH) || 400,
    }));

    let picks = {};
    let submitted = false;
    let lastResult = null;

    container.innerHTML = `
      <section class="ls-ix-vf-shell" id="${uid}" aria-label="${escHtml(title)}">
        <header class="ls-ix-vf-head">
          <div class="ls-ix-vf-head-left">
            <span class="ls-ix-vf-plate-no">${escHtml(plateNo)}</span>
            <h3 class="ls-ix-vf-title">${escHtml(title)}</h3>
          </div>
          <div class="ls-ix-vf-status" data-vf-status aria-live="polite"></div>
        </header>
        <div class="ls-ix-vf-prompt">${escHtml(promptText)}</div>
        <div class="ls-ix-vf-exhibits" data-vf-exhibits></div>
        <div class="ls-ix-vf-feedback" data-vf-feedback hidden aria-live="polite"></div>
        <footer class="ls-ix-vf-rack">
          <button type="button" class="ls-ix-vf-btn is-primary" data-vf-submit disabled>${escHtml(cfg.submitLabel || 'Submit Verdict')}</button>
          <button type="button" class="ls-ix-vf-btn" data-vf-reset>Reset</button>
        </footer>
      </section>
    `;

    const shell = container.querySelector(`#${uid}`);
    const statusEl = shell.querySelector('[data-vf-status]');
    const exhibitsEl = shell.querySelector('[data-vf-exhibits]');
    const feedbackEl = shell.querySelector('[data-vf-feedback]');
    const submitBtn = shell.querySelector('[data-vf-submit]');
    const resetBtn = shell.querySelector('[data-vf-reset]');

    function renderExhibits() {
      const answered = exhibits.filter((ex) => Boolean(picks[ex.id])).length;
      statusEl.textContent = submitted && lastResult
        ? `${lastResult.rightCount}/${lastResult.totalChannels} verified (${lastResult.score}%)`
        : `${answered}/${exhibits.length} exhibits linked`;
      submitBtn.disabled = submitted || answered < exhibits.length;

      exhibitsEl.innerHTML = exhibits.map((ex, idx) => {
        const res = lastResult?.breakdown.find((b) => b.channelId === ex.id);
        const cardCls = submitted ? (res?.isRight ? ' is-right' : ' is-wrong') : '';
        return `
          <article class="ls-ix-vf-exhibit${cardCls}" data-ex-id="${escHtml(ex.id)}">
            <div>
              <div class="ls-ix-vf-ex-code">${escHtml(ex.code || `EX-0${idx + 1}`)}</div>
              <div class="ls-ix-vf-ex-title">${escHtml(ex.title || `Exhibit ${idx + 1}`)}</div>
            </div>
            <div class="ls-ix-vf-ex-plate" role="button" tabindex="0" data-ex-zoom="${idx}" aria-label="Inspect ${escHtml(ex.title || ex.id)}">
              <img src="${escHtml(ex.src)}" alt="${escHtml(ex.alt || ex.title || 'Forensic exhibit')}">
              ${submitted && ex.overlays.length ? renderProofOverlaySvg(ex.overlays, ex.viewW, ex.viewH, 'all', ex.title) : ''}
            </div>
            ${ex.clue ? `<p class="ls-ix-vf-row-clue" style="color:var(--ls-ink-stage-muted, #B0A99C);">${escHtml(ex.clue)}</p>` : ''}
            <select class="ls-ix-vf-ex-select" data-ex-pick="${escHtml(ex.id)}" aria-label="Diagnosis for ${escHtml(ex.title || ex.id)}" ${submitted ? 'disabled' : ''}>
              <option value="">${escHtml(cfg.selectPlaceholder || 'Select deduction…')}</option>
              ${ex.options.map((o) => `<option value="${escHtml(o.id)}" ${picks[ex.id] === String(o.id) ? 'selected' : ''}>${escHtml(o.label)}</option>`).join('')}
            </select>
            ${submitted ? `<div style="font-size:12.5px;line-height:1.45;"><strong>${res?.isRight ? 'Confirmed' : 'Mismatch'}</strong>${ex.explanation ? ` — ${escHtml(ex.explanation)}` : ''}</div>` : ''}
          </article>
        `;
      }).join('');
    }

    exhibitsEl.addEventListener('change', (e) => {
      const sel = e.target.closest('[data-ex-pick]');
      if (!sel || submitted) return;
      picks[sel.dataset.exPick] = sel.value;
      renderExhibits();
    }, { signal });

    exhibitsEl.addEventListener('click', (e) => {
      const zoomEl = e.target.closest('[data-ex-zoom]');
      if (!zoomEl) return;
      const ex = exhibits[Number(zoomEl.dataset.exZoom)];
      if (ex) showPlateDialog(`${ex.code || ''} ${ex.title || ''}`.trim(), ex.src, ex.alt, ex.clue);
    }, { signal });

    function submitExhibits() {
      if (submitted) return lastResult;
      const answered = exhibits.filter((ex) => Boolean(picks[ex.id])).length;
      if (answered < exhibits.length) return null;
      lastResult = scoreForensicsSubmission(picks, exhibits, { passThreshold: cfg.passThreshold });
      submitted = true;
      feedbackEl.hidden = false;
      feedbackEl.innerHTML = `<strong>Diagnostic Verdict (${lastResult.rightCount}/${lastResult.totalChannels} · ${lastResult.score}%):</strong> ${escHtml(cfg.masterReport || 'Review each confirmed exhibit card above.')}`;
      renderExhibits();
      if (typeof cfg.onComplete === 'function') cfg.onComplete({ mode, ...lastResult, picks: { ...picks } });
      return lastResult;
    }

    submitBtn.addEventListener('click', submitExhibits, { signal });
    resetBtn.addEventListener('click', () => api.reset(), { signal });
    renderExhibits();

    if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
      ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
    }

    const api = {
      el: shell,
      submit: submitExhibits,
      getState() {
        return { mode, submitted, picks: { ...picks }, result: lastResult };
      },
      reset() {
        picks = {};
        submitted = false;
        lastResult = null;
        feedbackEl.hidden = true;
        renderExhibits();
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        ac.abort();
        if (openDialog) {
          openDialog.close();
          openDialog.remove();
          openDialog = null;
        }
        container.innerHTML = '';
      },
    };
    return api;
  }

  // ── MODE A: MULTI-CHANNEL PLATE DEDUCTION ────────────────────────────────
  const fallbackChannels = Array.isArray(cfg.channels) && cfg.channels.length
    ? cfg.channels
    : [
        {
          id: 'ch-1',
          label: 'Primary diagnostic channel',
          clue: 'Inspect the visible evidence on the plate.',
          options: [
            { id: 'a', label: 'Hypothesis A', right: true },
            { id: 'b', label: 'Hypothesis B', right: false },
            { id: 'c', label: 'Hypothesis C', right: false },
          ],
          evidence: 'Visual overlay confirms Hypothesis A.',
        },
      ];

  const rawPlates = Array.isArray(cfg.plates) && cfg.plates.length
    ? cfg.plates
    : [{
        id: 'plate-1',
        title: cfg.plateTitle || 'Study Plate 01',
        src: cfg.src || '',
        alt: cfg.alt || 'Forensic study plate',
        viewW: Number(cfg.viewW) || 640,
        viewH: Number(cfg.viewH) || 400,
        channels: fallbackChannels,
        overlays: Array.isArray(cfg.overlays) ? cfg.overlays : [],
      }];

  const plates = rawPlates.map((p, idx) => ({
    ...p,
    id: String(p.id ?? `plate-${idx + 1}`),
    src: resolveAsset(p.src || p.imageSrc, ctx) || buildFallbackPlateDataUri(p.title || `Plate ${idx + 1}`),
    viewW: Number(p.viewW) || 640,
    viewH: Number(p.viewH) || 400,
    channels: Array.isArray(p.channels) && p.channels.length ? p.channels : fallbackChannels,
    overlays: Array.isArray(p.overlays) ? p.overlays : (Array.isArray(cfg.overlays) ? cfg.overlays : []),
  }));

  const plateStates = new Map(plates.map((p) => [p.id, {
    picks: {},
    submitted: false,
    activeLayer: 'all',
    result: null,
  }]));
  let activePlateId = plates.some((p) => p.id === cfg.initialPlate) ? cfg.initialPlate : plates[0].id;

  container.innerHTML = `
    <section class="ls-ix-vf-shell" id="${uid}" aria-label="${escHtml(title)}">
      <header class="ls-ix-vf-head">
        <div class="ls-ix-vf-head-left">
          <span class="ls-ix-vf-plate-no">${escHtml(plateNo)}</span>
          <h3 class="ls-ix-vf-title">${escHtml(title)}</h3>
        </div>
        <div class="ls-ix-vf-status" data-vf-status aria-live="polite"></div>
      </header>
      <div class="ls-ix-vf-prompt">${escHtml(promptText)}</div>
      ${plates.length > 1 ? `
        <div class="ls-ix-vf-tabbar">
          <div class="ls-ix-vf-tabs" role="group" aria-label="Select study plate" data-vf-tabs></div>
          <span class="ls-ix-vf-status" data-vf-count></span>
        </div>
      ` : ''}
      <div class="ls-ix-vf-grid">
        <div class="ls-ix-vf-stage" data-vf-stage></div>
        <div class="ls-ix-vf-panel" data-vf-panel></div>
      </div>
      <div class="ls-ix-vf-feedback" data-vf-feedback hidden aria-live="polite"></div>
      <footer class="ls-ix-vf-rack">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <button type="button" class="ls-ix-vf-btn is-primary" data-vf-submit disabled>${escHtml(cfg.submitLabel || 'File Deduction')}</button>
          <span class="ls-ix-vf-status" data-vf-readout></span>
        </div>
        <button type="button" class="ls-ix-vf-btn" data-vf-reset>Reset Plate</button>
      </footer>
    </section>
  `;

  const shell = container.querySelector(`#${uid}`);
  const statusEl = shell.querySelector('[data-vf-status]');
  const tabsEl = shell.querySelector('[data-vf-tabs]');
  const countEl = shell.querySelector('[data-vf-count]');
  const stageEl = shell.querySelector('[data-vf-stage]');
  const panelEl = shell.querySelector('[data-vf-panel]');
  const feedbackEl = shell.querySelector('[data-vf-feedback]');
  const submitBtn = shell.querySelector('[data-vf-submit]');
  const readoutEl = shell.querySelector('[data-vf-readout]');
  const resetBtn = shell.querySelector('[data-vf-reset]');

  const getPlate = () => plates.find((p) => p.id === activePlateId) || plates[0];
  const getStateObj = () => plateStates.get(activePlateId);

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.innerHTML = plates.map((p) => {
      const st = plateStates.get(p.id);
      const badge = st.submitted && st.result ? ` (${st.result.rightCount}/${st.result.totalChannels})` : '';
      return `<button type="button" class="ls-ix-vf-tab" data-plate-id="${escHtml(p.id)}" aria-pressed="${p.id === activePlateId}">${escHtml(p.tabLabel || p.title)}${badge}</button>`;
    }).join('');
    if (countEl) {
      const done = plates.filter((p) => plateStates.get(p.id)?.submitted).length;
      countEl.textContent = `${done} / ${plates.length} plates analyzed`;
    }
  }

  function renderStage() {
    const plate = getPlate();
    const st = getStateObj();
    const layerKeys = [];
    const seen = new Set();
    for (const ov of plate.overlays) {
      const k = String(ov.layer || ov.channelId || ov.id || '');
      if (k && !seen.has(k)) {
        seen.add(k);
        layerKeys.push({ key: k, label: ov.layerLabel || ov.label || k });
      }
    }

    // Zero pre-submit spoilers: SVG proof overlays mount strictly AFTER submission
    stageEl.innerHTML = `
      <div class="ls-ix-vf-plate-wrap">
        <img class="ls-ix-vf-plate-img" src="${escHtml(plate.src)}" alt="${escHtml(plate.alt || plate.title)}">
        ${st.submitted ? renderProofOverlaySvg(plate.overlays, plate.viewW, plate.viewH, st.activeLayer, plate.title) : ''}
      </div>
      <div class="ls-ix-vf-stage-foot">
        <div class="ls-ix-vf-meta-row">
          <span>${st.submitted ? 'Verified proof overlays unlocked.' : 'Submit all channels to unlock visual proof overlays.'}</span>
          <button type="button" class="ls-ix-vf-stage-btn" data-open-loupe>Inspect Full Plate</button>
        </div>
        ${plate.credit ? `<div class="ls-ix-vf-meta-row"><span>${escHtml(plate.credit)}</span></div>` : ''}
        ${st.submitted && layerKeys.length ? `
          <div class="ls-ix-vf-layer-bar" role="group" aria-label="Filter proof overlays">
            <button type="button" class="ls-ix-vf-stage-btn" data-ov-key="all" aria-pressed="${st.activeLayer === 'all'}">All Overlays</button>
            ${layerKeys.map((lk) => `
              <button type="button" class="ls-ix-vf-stage-btn" data-ov-key="${escHtml(lk.key)}" aria-pressed="${st.activeLayer === lk.key}">${escHtml(lk.label)}</button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderPanel() {
    const plate = getPlate();
    const st = getStateObj();
    const answered = plate.channels.filter((ch) => Boolean(st.picks[ch.id])).length;

    panelEl.innerHTML = `
      <div class="ls-ix-vf-panel-head">
        <strong>${escHtml(cfg.sheetTitle || `${plate.channels.length}-Channel Deduction Sheet`)}</strong>
        <span class="ls-ix-vf-status">${answered} / ${plate.channels.length} set</span>
      </div>
      ${plate.channels.map((ch, idx) => {
        const picked = st.picks[ch.id] || '';
        const res = st.result?.breakdown.find((b) => b.channelId === String(ch.id));
        const useSelect = ch.input === 'select' || (ch.options && ch.options.length > 4);
        const hasLayer = plate.overlays.some((ov) => String(ov.layer || ov.channelId || '') === String(ch.id));
        return `
          <div class="ls-ix-vf-row">
            <div class="ls-ix-vf-row-top">
              <span class="ls-ix-vf-row-label"><span class="ls-ix-vf-row-num">${String(idx + 1).padStart(2, '0')}</span>${escHtml(ch.label)}</span>
              ${st.submitted && res ? `<span class="${res.isRight ? 'ls-ix-vf-badge-right' : 'ls-ix-vf-badge-wrong'}">${res.isRight ? '✓ Verified' : '× Revisit'}</span>` : ''}
            </div>
            ${ch.clue ? `<p class="ls-ix-vf-row-clue">${escHtml(ch.clue)}</p>` : ''}
            ${useSelect ? `
              <select class="ls-ix-vf-select" data-ch-select="${escHtml(ch.id)}" aria-label="${escHtml(ch.label)}" ${st.submitted ? 'disabled' : ''}>
                <option value="">Select…</option>
                ${ch.options.map((o) => `<option value="${escHtml(o.id)}" ${picked === String(o.id) ? 'selected' : ''}>${escHtml(o.label)}</option>`).join('')}
              </select>
            ` : `
              <div class="ls-ix-vf-choices" role="group" aria-label="${escHtml(ch.label)}">
                ${ch.options.map((o) => {
                  const pressed = picked === String(o.id);
                  const isRightOpt = Boolean(o.right) || String(o.id) === String(ch.correctId ?? '');
                  let extra = '';
                  if (st.submitted) {
                    if (pressed && isRightOpt) extra = ' is-verified-right';
                    else if (pressed && !isRightOpt) extra = ' is-verified-wrong';
                    else if (!pressed && isRightOpt) extra = ' is-answer-key';
                  }
                  return `<button type="button" class="ls-ix-vf-choice${extra}" data-ch-id="${escHtml(ch.id)}" data-opt-id="${escHtml(o.id)}" aria-pressed="${pressed}" ${st.submitted ? 'disabled' : ''}>${escHtml(o.label)}</button>`;
                }).join('')}
              </div>
            `}
            ${st.submitted && ch.evidence ? `
              <p class="ls-ix-vf-evidence">
                ${escHtml(ch.evidence)}
                ${hasLayer ? `<button type="button" class="ls-ix-vf-focus-btn" data-focus-layer="${escHtml(ch.id)}">Highlight overlay</button>` : ''}
              </p>
            ` : ''}
          </div>
        `;
      }).join('')}
    `;
  }

  function renderFooter() {
    const plate = getPlate();
    const st = getStateObj();
    const answered = plate.channels.filter((ch) => Boolean(st.picks[ch.id])).length;
    statusEl.textContent = st.submitted && st.result
      ? `${st.result.rightCount}/${st.result.totalChannels} verified (${st.result.score}%)`
      : `${answered}/${plate.channels.length} channels set`;
    submitBtn.disabled = st.submitted || answered < plate.channels.length;
    readoutEl.textContent = st.submitted && st.result
      ? `Score ${st.result.score}% (${st.result.rightCount}/${st.result.totalChannels})`
      : (answered < plate.channels.length ? `Set all ${plate.channels.length} channels to submit` : 'Ready to file deduction');

    if (st.submitted && st.result) {
      feedbackEl.hidden = false;
      feedbackEl.innerHTML = `<strong>Forensic Filing (${st.result.rightCount}/${st.result.totalChannels} · ${st.result.score}%):</strong> ${
        st.result.rightCount === st.result.totalChannels
          ? `All ${st.result.totalChannels} channels verified on ${escHtml(plate.title)}. Toggle individual proof overlays on the plate to inspect each evidence vector.`
          : `${st.result.rightCount} of ${st.result.totalChannels} channels matched on ${escHtml(plate.title)}. Review the unlocked proof overlays above.`
      }`;
    } else {
      feedbackEl.hidden = true;
    }
  }

  function render() {
    renderTabs();
    renderStage();
    renderPanel();
    renderFooter();
  }

  function submitCurrent() {
    const plate = getPlate();
    const st = getStateObj();
    if (st.submitted) return st.result;
    const answered = plate.channels.filter((ch) => Boolean(st.picks[ch.id])).length;
    if (answered < plate.channels.length) return null;
    st.result = scoreForensicsSubmission(st.picks, plate.channels, { passThreshold: cfg.passThreshold });
    st.submitted = true;
    st.activeLayer = 'all';
    render();
    if (typeof cfg.onComplete === 'function') {
      cfg.onComplete({ mode, plateId: plate.id, ...st.result });
    }
    return st.result;
  }

  shell.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-plate-id]');
    if (tabBtn) {
      activePlateId = tabBtn.dataset.plateId;
      render();
      return;
    }
    const chBtn = e.target.closest('[data-ch-id]');
    if (chBtn) {
      const st = getStateObj();
      if (st.submitted) return;
      st.picks[chBtn.dataset.chId] = chBtn.dataset.optId;
      render();
      return;
    }
    const ovBtn = e.target.closest('[data-ov-key]');
    if (ovBtn) {
      getStateObj().activeLayer = ovBtn.dataset.ovKey;
      renderStage();
      return;
    }
    const focusBtn = e.target.closest('[data-focus-layer]');
    if (focusBtn) {
      getStateObj().activeLayer = focusBtn.dataset.focusLayer;
      renderStage();
      return;
    }
    if (e.target.closest('[data-open-loupe]')) {
      const p = getPlate();
      showPlateDialog(p.title, p.src, p.alt, p.credit);
    }
  }, { signal });

  shell.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-ch-select]');
    if (!sel) return;
    const st = getStateObj();
    if (st.submitted) return;
    st.picks[sel.dataset.chSelect] = sel.value;
    render();
  }, { signal });

  submitBtn.addEventListener('click', submitCurrent, { signal });
  resetBtn.addEventListener('click', () => api.reset(), { signal });
  render();

  if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
    ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
  }

  const api = {
    el: shell,
    selectPlate(id) {
      if (plateStates.has(id)) {
        activePlateId = id;
        render();
      }
    },
    submit: submitCurrent,
    getState() {
      return {
        mode,
        activePlateId,
        plateStates: Object.fromEntries(
          plates.map((p) => [p.id, { ...plateStates.get(p.id), picks: { ...plateStates.get(p.id).picks } }])
        ),
      };
    },
    reset() {
      const st = getStateObj();
      st.picks = {};
      st.submitted = false;
      st.activeLayer = 'all';
      st.result = null;
      render();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      if (openDialog) {
        openDialog.close();
        openDialog.remove();
        openDialog = null;
      }
      container.innerHTML = '';
    },
  };

  return api;
}
