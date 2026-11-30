/**
 * Lesson Studio · Specimen & Proof Triage Sheet Kit (packages/slide-kit/labs/triage-sheet-kit.js)
 *
 * Implements LS-I5: Configurable N-column archival specimen/proof triage grid with live 8× hover
 * loupe, full-plate lightbox modal, organic wax Keep (○) / Reject (×) markup, Master Editor diff
 * overlay, side-by-side comparison ledger, full keyboard shortcuts (K/R/Space/Arrows), and
 * deterministic scoring.
 *
 * Pure zero-dependency browser ESM. Styled via `--ls-*` tokens inside `@layer ls.kit`.
 */

const STYLE_ID = 'ls-ix-triage-sheet-styles';
let triageSeq = 0;

function reportDiagnostic(code, component, detail, ctx = null) {
  const payload = {
    code: String(code),
    component: String(component),
    detail: detail instanceof Error ? detail.message : String(detail ?? ''),
  };
  if (typeof ctx?.onError === 'function') {
    ctx.onError(payload);
    return;
  }
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error('[lesson-studio]', payload);
  }
}

function resolveAssetUrl(raw, ctx = null) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (typeof ctx?.assetUrl === 'function') return ctx.assetUrl(s);
  if (/^(?:https?:|data:|blob:|\/\/)/i.test(s)) return s;
  const cdn = String(ctx?.config?.cdnOrigin || '').trim().replace(/\/+$/, '');
  if (cdn && s.startsWith('/')) return `${cdn}${s}`;
  return s;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function normalizeRole(role) {
  const r = String(role || 'near').trim().toLowerCase();
  if (r === 'keeper' || r === 'primary' || r === 'keep') return 'keeper';
  if (r === 'keeper-alt' || r === 'alternate' || r === 'alt') return 'keeper-alt';
  if (r === 'reject' || r === 'dud' || r === 'fail' || r === 'cull') return 'reject';
  return 'near';
}

function buildFallbackSpecimenSvg(code, role, idx) {
  const phase = (idx + 1) / 16;
  const cx = Math.round(45 + phase * 210);
  const accent = role === 'keeper' ? '#E4A545' : role === 'keeper-alt' ? '#8FCAFF' : '#B0A99C';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect width="300" height="200" fill="#171614"/><rect x="14" y="14" width="272" height="172" fill="none" stroke="#ECE6DA" stroke-opacity="0.22"/><line x1="150" y1="22" x2="150" y2="178" stroke="#ECE6DA" stroke-opacity="0.16" stroke-dasharray="4 4"/><circle cx="${cx}" cy="100" r="24" fill="none" stroke="${accent}" stroke-width="2.5"/><text x="150" y="170" text-anchor="middle" fill="#ECE6DA" fill-opacity="0.78" font-family="ui-monospace,monospace" font-size="13">${esc(code)}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildDefaultSpecimens(prefix = 'SPEC') {
  const roles = [
    ['reject', 'Pre-event baseline', 'Signal has not entered the target window yet.'],
    ['reject', 'Clipped entry', 'Primary feature is truncated along the entry boundary.'],
    ['reject', 'Incomplete capture', 'Key structural contour remains outside the measurement frame.'],
    ['near', 'Early alignment', 'Whole feature fits, though spacing to the datum remains tight.'],
    ['near', 'Approaching peak', 'Alignment improves but separation from reference boundary is incomplete.'],
    ['keeper-alt', 'Alternate keeper', 'Strong alternate specimen with clean clearance and crisp edge geometry.'],
    ['keeper', 'Primary keeper', 'Optimal spatial balance, unambiguous separation, and peak diagnostic clarity.'],
    ['near', 'Post-peak drift', 'Feature begins drifting toward the far boundary.'],
    ['reject', 'Boundary overlap', 'Primary contour collides with the reference datum line.'],
    ['reject', 'Severe overlap', 'Obstruction obscures the central diagnostic feature.'],
    ['reject', 'Clipped exit', 'Leading edge exits the frame before recording completes.'],
    ['reject', 'Post-event tail', 'Only trailing residue remains inside the observation gate.'],
  ];
  return roles.map(([role, tag, note], idx) => {
    const code = `${prefix} ${pad2(idx + 1)}`;
    return {
      id: `sp-${pad2(idx + 1)}`,
      code,
      src: buildFallbackSpecimenSvg(code, role, idx),
      alt: `${code}: sequential archival study specimen (${tag.toLowerCase()})`,
      role,
      tag,
      note,
    };
  });
}

function normalizeMarkValue(val) {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'keeper' || s === 'keep' || s === 'circle') return 'keeper';
  if (s === 'reject' || s === 'slash' || s === 'cull') return 'reject';
  return '';
}

function readMark(marks, id) {
  if (!marks) return '';
  if (marks instanceof Map) return normalizeMarkValue(marks.get(id));
  if (typeof marks === 'object') return normalizeMarkValue(marks[id]);
  return '';
}

/**
 * Pure testable helper: Deterministically score Keep/Reject triage marks against reference roles.
 *
 * @param {Map<string, string>|Record<string, string>} marks - Learner marks keyed by item ID ('keeper' | 'reject')
 * @param {Array<{ id: string, code?: string, role?: string, tag?: string, note?: string }>} items
 * @param {{ maxKeepers?: number, minRejects?: number, passScore?: number }} [cfg={}]
 * @returns {Object} Structured 0..100 evaluation result
 */
export function scoreTriageMarks(marks, items = [], cfg = {}) {
  const list = (Array.isArray(items) ? items : []).map((it, idx) => ({
    id: String(it.id ?? `sp-${pad2(idx + 1)}`),
    code: String(it.code ?? `${cfg.framePrefix || 'SPEC'} ${pad2(idx + 1)}`),
    role: normalizeRole(it.role),
    tag: String(it.tag ?? ''),
    note: String(it.note ?? ''),
  }));

  const maxKeepers = clamp(Number(cfg.maxKeepers ?? 2), 1, 8);
  const minRejects = clamp(Number(cfg.minRejects ?? 3), 1, Math.max(1, list.length));
  const passScore = Number.isFinite(Number(cfg.passScore)) ? Number(cfg.passScore) : 70;

  const keepers = list.filter((it) => readMark(marks, it.id) === 'keeper');
  const rejects = list.filter((it) => readMark(marks, it.id) === 'reject');

  if (!keepers.length) {
    return {
      score: 0,
      maxScore: 100,
      ratio: 0,
      passed: false,
      keepers: [],
      rejects: rejects.map((it) => it.code),
      matchedPrimary: false,
      matchedAlternate: false,
      trueRejects: rejects.filter((it) => it.role === 'reject').map((it) => it.code),
      falseKeeperRejects: rejects.filter((it) => it.role === 'keeper' || it.role === 'keeper-alt').map((it) => it.code),
      keeperPts: 0,
      rejectPts: 0,
      restraintPts: 0,
      headline: 'Mark at least one keeper specimen (○) before comparing against the Master Key.',
    };
  }

  const primaryKeepers = list.filter((it) => it.role === 'keeper');
  const altKeepers = list.filter((it) => it.role === 'keeper-alt');
  const keeperIds = new Set(keepers.map((it) => it.id));

  const matchedPrimary = primaryKeepers.some((it) => keeperIds.has(it.id));
  const matchedAlternate = altKeepers.some((it) => keeperIds.has(it.id));
  const keeperRejects = keepers.filter((it) => it.role === 'reject');
  const keeperNears = keepers.filter((it) => it.role === 'near');

  // 1. Keeper selection (55 pts)
  let keeperPts = 0;
  if (matchedPrimary) {
    keeperPts = 55;
    if (keeperRejects.length) keeperPts -= 16 * keeperRejects.length;
    else if (keeperNears.length) keeperPts -= 5 * keeperNears.length;
  } else if (matchedAlternate) {
    keeperPts = 46;
    if (keeperRejects.length) keeperPts -= 16 * keeperRejects.length;
    else if (keeperNears.length) keeperPts -= 4 * keeperNears.length;
  } else if (keeperNears.length) {
    keeperPts = 24;
  } else {
    keeperPts = 8;
  }
  keeperPts = clamp(keeperPts, 0, 55);

  // 2. Reject culling discipline (35 pts)
  const trueRejects = rejects.filter((it) => it.role === 'reject');
  const falseKeeperRejects = rejects.filter((it) => it.role === 'keeper' || it.role === 'keeper-alt');
  const availableRejects = list.filter((it) => it.role === 'reject').length;
  const effectiveMinRejects = Math.max(1, Math.min(minRejects, availableRejects || minRejects));
  let rejectPts = Math.round(clamp(trueRejects.length / effectiveMinRejects, 0, 1) * 35);
  rejectPts = clamp(rejectPts - falseKeeperRejects.length * 15, 0, 35);

  // 3. Editorial restraint (10 pts)
  const overLimit = Math.max(0, keepers.length - maxKeepers);
  const restraintPts = clamp(10 - keeperRejects.length * 5 - overLimit * 5, 0, 10);

  const score = clamp(keeperPts + rejectPts + restraintPts, 0, 100);
  const passed = score >= passScore;

  const primaryCodes = primaryKeepers.map((it) => it.code).join(', ') || 'the primary keeper';
  const altCodes = altKeepers.map((it) => it.code).join(', ');
  let headline = '';
  if (matchedPrimary && trueRejects.length >= effectiveMinRejects && !keeperRejects.length && !falseKeeperRejects.length && overLimit === 0) {
    headline = `Disciplined triage — you identified ${primaryCodes} and cleanly rejected ${trueRejects.length} weak specimens.`;
  } else if (matchedPrimary || matchedAlternate) {
    headline = matchedPrimary
      ? `Strong primary selection (${primaryCodes}). ${trueRejects.length < effectiveMinRejects ? `Mark at least ${effectiveMinRejects} clear rejects to complete the triage.` : 'Inspect the side-by-side comparison notes below.'}`
      : `Solid alternate selection (${altCodes || keepers.map((k) => k.code).join(', ')}) — compare its detail against the primary keeper (${primaryCodes}).`;
  } else {
    headline = `Compare your selection against ${primaryCodes}${altCodes ? ` and ${altCodes}` : ''} in the ledger below to review the deciding criteria.`;
  }

  return {
    score,
    maxScore: 100,
    ratio: Number((score / 100).toFixed(4)),
    passed,
    keepers: keepers.map((it) => it.code),
    rejects: rejects.map((it) => it.code),
    matchedPrimary,
    matchedAlternate,
    trueRejects: trueRejects.map((it) => it.code),
    falseKeeperRejects: falseKeeperRejects.map((it) => it.code),
    keeperPts,
    rejectPts,
    restraintPts,
    headline,
  };
}

function renderSheetSpecimenHtml(back, { fallbackCredit = '', isSynthetic = false, aiBadge = '' } = {}) {
  if (!back && !fallbackCredit && !isSynthetic) return '';
  const synthetic = Boolean(isSynthetic || back?.synthetic || back?.aiGenerated);
  const badgeText = synthetic
    ? (aiBadge || (typeof back?.aiBadge === 'string' && back.aiBadge) || 'Synthetic / Generated specimen series')
    : '';
  const parts = [];
  if (back?.maker) parts.push(`<strong>${esc(back.maker)}</strong>`);
  const dateStr = back?.date || back?.year || '';
  if (back?.title && dateStr) parts.push(`<em>${esc(back.title)}</em> (${esc(dateStr)})`);
  else if (back?.title) parts.push(`<em>${esc(back.title)}</em>`);
  else if (dateStr) parts.push(esc(dateStr));
  if (back?.archive) parts.push(esc(back.archive));
  if (back?.license) parts.push(esc(back.license));
  if (!parts.length && fallbackCredit) parts.push(esc(fallbackCredit));

  const note = back?.description || '';
  if (!parts.length && !note && !badgeText) return '';
  return `
    <div class="ls-ix-ts-specimen">
      <div>
        ${badgeText ? `<span class="ls-ix-ts-specimen-badge">${esc(badgeText)}</span>` : ''}
        ${parts.length ? `<span>${parts.join(' · ')}</span>` : ''}
      </div>
      ${note ? `<p class="ls-ix-ts-specimen-note">${esc(note)}</p>` : ''}
    </div>
  `;
}

function buildWaxMarkSvg(uid, idx, studentMark, masterRole, showMaster, isMatched) {
  const tilt = ((idx * 7) % 9) - 4;
  const dx = ((idx * 5) % 7) - 3;
  const dy = ((idx * 3) % 5) - 2;
  const filterId = `${uid}-wax-${idx}`;
  const hasWax = studentMark === 'keeper' || studentMark === 'reject';
  const defs = hasWax ? `
    <defs>
      <filter id="${filterId}" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.16" numOctaves="2" seed="${idx + 3}" result="noise"/>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.0" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
  ` : '';
  const layers = [];

  if (studentMark === 'keeper') {
    layers.push(`
      <g transform="rotate(${tilt * 0.45} 150 100)" filter="url(#${filterId})">
        <path class="ls-ix-ts-wax-shadow" stroke-width="11"
          d="M ${36 + dx} ${34 + dy} C ${86} ${11 - dy}, ${228} ${10 + dy}, ${267 - dx} ${44} C ${291} ${72}, ${289} ${138}, ${256} ${168 - dy} C ${212} ${194}, ${82} ${194 + dy}, ${36} ${163} C ${12} ${136}, ${12 - dx} ${66}, ${44 + dx} ${29} C ${62} ${16}, ${92} ${12}, ${114} ${14}"/>
        <path class="ls-ix-ts-wax-keeper-main" stroke-width="8.5"
          d="M ${36 + dx} ${34 + dy} C ${86} ${11 - dy}, ${228} ${10 + dy}, ${267 - dx} ${44} C ${291} ${72}, ${289} ${138}, ${256} ${168 - dy} C ${212} ${194}, ${82} ${194 + dy}, ${36} ${163} C ${12} ${136}, ${12 - dx} ${66}, ${44 + dx} ${29} C ${62} ${16}, ${92} ${12}, ${114} ${14}"/>
        <path class="ls-ix-ts-wax-keeper-tooth" stroke-width="3.2" stroke-dasharray="12 5 22 7 8 6"
          d="M ${39 + dx} ${36 + dy} C ${89} ${15 - dy}, ${224} ${14 + dy}, ${263 - dx} ${46} C ${286} ${74}, ${284} ${134}, ${252} ${164 - dy} C ${210} ${189}, ${86} ${190 + dy}, ${40} ${160} C ${17} ${134}, ${18 - dx} ${68}, ${48 + dx} ${31}"/>
      </g>
    `);
  } else if (studentMark === 'reject') {
    layers.push(`
      <g transform="rotate(${tilt * 0.35} 150 100)" filter="url(#${filterId})">
        <path class="ls-ix-ts-wax-shadow" stroke-width="10.5"
          d="M ${42 + dx} ${28 + dy} Q ${152} ${96} ${258 - dx} ${173 - dy} M ${255 + dy} ${26 - dx} Q ${146} ${102} ${44 - dy} ${175 + dx}"/>
        <path class="ls-ix-ts-wax-reject-main" stroke-width="7.8"
          d="M ${42 + dx} ${28 + dy} Q ${152} ${96} ${258 - dx} ${173 - dy}"/>
        <path class="ls-ix-ts-wax-reject-main" stroke-width="7.4"
          d="M ${255 + dy} ${26 - dx} Q ${146} ${102} ${44 - dy} ${175 + dx}"/>
        <path class="ls-ix-ts-wax-reject-tooth" stroke-width="2.8" stroke-dasharray="16 6 9 7"
          d="M ${46 + dx} ${32 + dy} Q ${154} ${99} ${254 - dx} ${170 - dy} M ${251 + dy} ${30 - dx} Q ${149} ${105} ${48 - dy} ${172 + dx}"/>
      </g>
    `);
  }

  if (showMaster) {
    if (masterRole === 'keeper') {
      layers.push(`
        <g>
          <path class="ls-ix-ts-master-halo" stroke-width="7.5"
            d="M 24 26 C 84 6, 224 6, 276 34 C 294 68, 294 134, 268 170 C 222 194, 80 194, 28 168 C 8 136, 8 64, 34 22"/>
          <path class="ls-ix-ts-master-keeper" stroke-width="4.2"
            d="M 24 26 C 84 6, 224 6, 276 34 C 294 68, 294 134, 268 170 C 222 194, 80 194, 28 168 C 8 136, 8 64, 34 22"/>
          <rect class="ls-ix-ts-master-tag-bg${isMatched ? ' is-match' : ''}" x="132" y="160" width="156" height="28" rx="2"/>
          <text class="ls-ix-ts-master-tag-text${isMatched ? ' is-match' : ''}" x="210" y="179" text-anchor="middle">Master #1 Keeper</text>
        </g>
      `);
    } else if (masterRole === 'keeper-alt') {
      layers.push(`
        <g>
          <path class="ls-ix-ts-master-halo" stroke-width="6.5"
            d="M 28 30 C 86 12, 220 12, 272 38 C 288 70, 288 132, 264 166 C 218 190, 82 190, 32 164 C 12 134, 14 66, 36 28"/>
          <path class="ls-ix-ts-master-alt" stroke-width="3.6"
            d="M 28 30 C 86 12, 220 12, 272 38 C 288 70, 288 132, 264 166 C 218 190, 82 190, 32 164 C 12 134, 14 66, 36 28"/>
          <rect class="ls-ix-ts-master-tag-bg${isMatched ? ' is-match' : ''}" x="136" y="160" width="152" height="28" rx="2"/>
          <text class="ls-ix-ts-master-tag-text${isMatched ? ' is-match' : ''}" x="212" y="179" text-anchor="middle">Master Alt Keeper</text>
        </g>
      `);
    } else if (masterRole === 'reject') {
      layers.push(`
        <g>
          <path class="ls-ix-ts-master-halo" stroke-width="5.5" d="M 252 16 L 284 48 M 284 16 L 252 48"/>
          <path class="ls-ix-ts-master-reject" stroke-width="3" d="M 252 16 L 284 48 M 284 16 L 252 48"/>
        </g>
      `);
    }
  }

  if (!layers.length) return '';
  return `<svg class="ls-ix-ts-mark-svg" viewBox="0 0 300 200" aria-hidden="true">${defs}${layers.join('')}</svg>`;
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
@layer ls.kit {
  .ls-ix-ts-shell {
    border: 1px solid rgba(236, 230, 218, 0.2);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    overflow: hidden;
  }
  .ls-ix-ts-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 12px 18px;
    border-bottom: 1px solid rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-ts-plate-no {
    display: block;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-ts-title {
    margin: 2px 0 0;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 17px;
    font-weight: 720;
    line-height: 1.25;
  }
  .ls-ix-ts-status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-ts-prompt {
    padding: 11px 18px;
    border-bottom: 1px solid rgba(236, 230, 218, 0.14);
    font-size: 14px;
    line-height: 1.5;
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-ts-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
    padding: 10px 18px;
    border-bottom: 1px solid rgba(236, 230, 218, 0.14);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-ts-tool-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .ls-ix-ts-tool-label {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 660;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-ts-chips {
    display: inline-flex;
    border: 1px solid rgba(236, 230, 218, 0.24);
    border-radius: var(--ls-radius-control, 2px);
    overflow: hidden;
  }
  .ls-ix-ts-chip {
    appearance: none;
    min-height: 34px;
    padding: 5px 12px;
    border: 0;
    border-right: 1px solid rgba(236, 230, 218, 0.2);
    background: transparent;
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 660;
    cursor: pointer;
  }
  .ls-ix-ts-chip:last-child { border-right: 0; }
  .ls-ix-ts-chip[aria-pressed="true"] {
    background: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-ts-chip-glyph {
    display: inline-block;
    margin-right: 4px;
    color: var(--ls-semantic-no-stage, #E47966);
    font-weight: 800;
  }
  .ls-ix-ts-chip[aria-pressed="true"] .ls-ix-ts-chip-glyph {
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-ts-series-tag {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-accent-highlight, #E4A545);
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-ts-notice {
    padding: 8px 18px;
    border-bottom: 1px solid rgba(236, 230, 218, 0.14);
    background: rgba(161, 35, 40, 0.22);
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    line-height: 1.4;
  }
  .ls-ix-ts-sheet {
    padding: 14px 16px 16px;
    background: var(--ls-surface-stage, #111110);
    user-select: none;
  }
  .ls-ix-ts-grid {
    display: grid;
    grid-template-columns: repeat(var(--ls-ts-cols, 4), minmax(0, 1fr));
    gap: 10px 6px;
  }
  .ls-ix-ts-cell {
    position: relative;
    display: flex;
    flex-direction: column;
    background: var(--ls-surface-stage-hi, #1D1B18);
    outline: 1px solid rgba(236, 230, 218, 0.12);
    outline-offset: -1px;
    cursor: pointer;
    transition: outline-color 0.14s ease;
  }
  .ls-ix-ts-cell:hover {
    outline-color: rgba(228, 165, 69, 0.56);
  }
  .ls-ix-ts-cell:focus-visible,
  .ls-ix-ts-cell.is-active-ledger {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: -2px;
    z-index: 2;
  }
  .ls-ix-ts-cell[data-tool-cursor="loupe"] .ls-ix-ts-gate { cursor: zoom-in; }
  .ls-ix-ts-cell[data-tool-cursor="keeper"] .ls-ix-ts-gate,
  .ls-ix-ts-cell[data-tool-cursor="reject"] .ls-ix-ts-gate { cursor: crosshair; }
  .ls-ix-ts-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 4px 7px;
    background: var(--ls-surface-stage, #111110);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-ts-bar-top { border-bottom: 1px solid rgba(236, 230, 218, 0.08); }
  .ls-ix-ts-bar-bot { border-top: 1px solid rgba(236, 230, 218, 0.08); }
  .ls-ix-ts-code {
    color: var(--ls-accent-highlight, #E4A545);
    font-weight: 700;
  }
  .ls-ix-ts-index-tag {
    color: var(--ls-ink-stage-muted, #B0A99C);
    font-size: 12px;
  }
  .ls-ix-ts-mini-loupe {
    appearance: none;
    border: 0;
    padding: 1px 5px;
    background: transparent;
    color: var(--ls-ink-stage-muted, #B0A99C);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    cursor: zoom-in;
  }
  .ls-ix-ts-mini-loupe:hover,
  .ls-ix-ts-mini-loupe:focus-visible {
    color: var(--ls-accent-highlight, #E4A545);
    outline: none;
  }
  .ls-ix-ts-gate {
    position: relative;
    width: 100%;
    aspect-ratio: 3 / 2;
    background: var(--ls-surface-stage, #111110);
    overflow: hidden;
  }
  .ls-ix-ts-img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
  }
  .ls-ix-ts-cell.is-rejected .ls-ix-ts-img {
    filter: brightness(0.75) contrast(0.92);
  }
  .ls-ix-ts-mark-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    overflow: visible;
  }
  .ls-ix-ts-wax-shadow { fill: none; stroke: rgba(17, 17, 16, 0.56); stroke-linecap: round; stroke-linejoin: round; }
  .ls-ix-ts-wax-keeper-main { fill: none; stroke: var(--ls-semantic-no-stage, #E47966); stroke-linecap: round; stroke-linejoin: round; opacity: 0.95; }
  .ls-ix-ts-wax-keeper-tooth { fill: none; stroke: #F3A293; stroke-linecap: round; stroke-linejoin: round; opacity: 0.56; }
  .ls-ix-ts-wax-reject-main { fill: none; stroke: var(--ls-accent-primary, #C41E25); stroke-linecap: round; stroke-linejoin: round; opacity: 0.92; }
  .ls-ix-ts-wax-reject-tooth { fill: none; stroke: var(--ls-semantic-no-stage, #E47966); stroke-linecap: round; stroke-linejoin: round; opacity: 0.52; }
  .ls-ix-ts-master-halo { fill: none; stroke: rgba(17, 17, 16, 0.8); stroke-linecap: round; stroke-linejoin: round; }
  .ls-ix-ts-master-keeper { fill: none; stroke: var(--ls-accent-highlight, #E4A545); stroke-linecap: round; stroke-linejoin: round; }
  .ls-ix-ts-master-alt { fill: none; stroke: var(--ls-accent-highlight, #E4A545); stroke-dasharray: 9 6; stroke-linecap: round; stroke-linejoin: round; opacity: 0.9; }
  .ls-ix-ts-master-reject { fill: none; stroke: var(--ls-accent-highlight, #E4A545); stroke-linecap: round; opacity: 0.85; }
  .ls-ix-ts-master-tag-bg { fill: rgba(17, 17, 16, 0.9); stroke: var(--ls-accent-highlight, #E4A545); stroke-width: 1.1; }
  .ls-ix-ts-master-tag-bg.is-match { stroke: var(--ls-semantic-ok-stage, #7BD389); }
  .ls-ix-ts-master-tag-text { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 13px; font-weight: 700; fill: var(--ls-accent-highlight, #E4A545); }
  .ls-ix-ts-master-tag-text.is-match { fill: var(--ls-semantic-ok-stage, #7BD389); }
  .ls-ix-ts-hover-loupe {
    position: absolute;
    left: var(--ls-loupe-x, 50%);
    top: var(--ls-loupe-y, 50%);
    width: 118px;
    height: 118px;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    border: 3px solid var(--ls-accent-highlight, #E4A545);
    box-shadow: inset 0 0 0 2px var(--ls-surface-stage, #111110), 0 4px 16px rgba(0, 0, 0, 0.65);
    background-color: var(--ls-surface-stage, #111110);
    background-repeat: no-repeat;
    background-size: 360% 360%;
    background-position: var(--ls-bg-x, 50%) var(--ls-bg-y, 50%);
    pointer-events: none;
    z-index: 6;
    opacity: 0;
    transition: opacity 0.1s ease;
  }
  .ls-ix-ts-hover-loupe.is-visible { opacity: 1; }
  .ls-ix-ts-hover-loupe::before,
  .ls-ix-ts-hover-loupe::after {
    content: '';
    position: absolute;
    background: rgba(228, 165, 69, 0.45);
    pointer-events: none;
  }
  .ls-ix-ts-hover-loupe::before { left: 50%; top: 12%; bottom: 12%; width: 1px; transform: translateX(-50%); }
  .ls-ix-ts-hover-loupe::after { top: 50%; left: 12%; right: 12%; height: 1px; transform: translateY(-50%); }
  .ls-ix-ts-hover-loupe-tag {
    position: absolute;
    bottom: 5px;
    left: 50%;
    transform: translateX(-50%);
    padding: 1px 6px;
    background: rgba(17, 17, 16, 0.88);
    color: var(--ls-accent-highlight, #E4A545);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
  }
  .ls-ix-ts-mark-state { font-weight: 700; color: var(--ls-ink-stage-muted, #B0A99C); }
  .ls-ix-ts-mark-state.is-keeper { color: var(--ls-semantic-no-stage, #E47966); }
  .ls-ix-ts-mark-state.is-reject { color: #C99389; }
  .ls-ix-ts-mark-state.is-verified { color: var(--ls-semantic-ok-stage, #7BD389); }
  .ls-ix-ts-specimen {
    padding: 9px 18px;
    border-top: 1px solid rgba(236, 230, 218, 0.14);
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-ts-specimen-badge {
    display: inline-block;
    margin-right: 8px;
    padding: 1px 6px;
    border: 1px solid var(--ls-accent-highlight, #E4A545);
    border-radius: var(--ls-radius-sharp, 2px);
    color: var(--ls-accent-highlight, #E4A545);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
  }
  .ls-ix-ts-specimen-note { margin: 4px 0 0; }
  .ls-ix-ts-ledger {
    border-top: 1px solid rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
    padding: 14px 18px 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .ls-ix-ts-ledger-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 14px;
    padding-bottom: 10px;
    border-bottom: 1px solid rgba(236, 230, 218, 0.16);
  }
  .ls-ix-ts-ledger-title {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 14px;
    font-weight: 760;
  }
  .ls-ix-ts-score-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-ts-score-row strong { color: var(--ls-accent-highlight, #E4A545); }
  .ls-ix-ts-score-row strong.is-pass { color: var(--ls-semantic-ok-stage, #7BD389); }
  .ls-ix-ts-score-row strong.is-miss { color: var(--ls-semantic-no-stage, #E47966); }
  .ls-ix-ts-ledger-cols {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 22px;
  }
  .ls-ix-ts-col-label {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 700;
    color: var(--ls-accent-highlight, #E4A545);
    padding-bottom: 6px;
    border-bottom: 1px solid rgba(228, 165, 69, 0.34);
  }
  .ls-ix-ts-note-row {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr);
    gap: 8px;
    padding: 8px 0;
    border-bottom: 1px solid rgba(236, 230, 218, 0.14);
    font-size: 13.5px;
    line-height: 1.46;
  }
  .ls-ix-ts-note-row:last-child { border-bottom: 0; }
  .ls-ix-ts-note-code {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-ts-note-tag {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 700;
    margin-right: 6px;
  }
  .ls-ix-ts-note-tag.is-good { color: var(--ls-semantic-ok-stage, #7BD389); }
  .ls-ix-ts-note-tag.is-warn { color: var(--ls-semantic-no-stage, #E47966); }
  .ls-ix-ts-inspector {
    padding-top: 10px;
    border-top: 1px solid rgba(236, 230, 218, 0.14);
    font-size: 13.5px;
    line-height: 1.48;
  }
  .ls-ix-ts-inspector b {
    color: var(--ls-accent-highlight, #E4A545);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12.5px;
    margin-right: 6px;
  }
  .ls-ix-ts-rack {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 14px;
    padding: 10px 18px;
    border-top: 1px solid rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-ts-rack-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .ls-ix-ts-btn {
    appearance: none;
    min-height: 36px;
    padding: 6px 14px;
    border: 1px solid rgba(236, 230, 218, 0.28);
    border-radius: var(--ls-radius-control, 2px);
    background: transparent;
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 660;
    cursor: pointer;
  }
  .ls-ix-ts-btn.is-primary {
    border-color: var(--ls-accent-highlight, #E4A545);
    background: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-ts-btn:disabled { opacity: 0.42; cursor: not-allowed; }
  .ls-ix-ts-btn:focus-visible { outline: 2px solid var(--ls-accent-highlight, #E4A545); outline-offset: 2px; }
  .ls-ix-ts-readout {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-stage-muted, #B0A99C);
    font-variant-numeric: tabular-nums;
  }
  /* Lightbox modal on paper/plate surface */
  .ls-ix-ts-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 9999;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(17, 17, 16, 0.74);
  }
  .ls-ix-ts-modal {
    width: 100%;
    max-width: 740px;
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-plate, #F4EFE4);
    color: var(--ls-ink-paper, #191816);
    box-shadow: 0 28px 68px rgba(17, 17, 16, 0.52);
  }
  .ls-ix-ts-modal-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 10px;
    border-bottom: 2px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-ts-modal-code {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 13px;
    font-weight: 800;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-ts-modal-title {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 16px;
    font-weight: 760;
    margin-left: 8px;
  }
  .ls-ix-ts-modal-plate {
    position: relative;
    width: 100%;
    aspect-ratio: 3 / 2;
    background: var(--ls-surface-stage, #111110);
    overflow: hidden;
    cursor: zoom-in;
  }
  .ls-ix-ts-modal-plate.is-zoomed { cursor: zoom-out; }
  .ls-ix-ts-modal-plate img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    transition: transform 0.16s ease;
    transform-origin: var(--ls-zoom-x, 50%) var(--ls-zoom-y, 50%);
  }
  .ls-ix-ts-modal-plate.is-zoomed img { transform: scale(2.6); }
  .ls-ix-ts-modal-btn {
    appearance: none;
    min-height: 36px;
    padding: 6px 12px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 660;
    cursor: pointer;
  }
  .ls-ix-ts-modal-btn.is-primary {
    border-color: var(--ls-surface-stage, #111110);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-ts-modal-btn.is-marked {
    border-color: var(--ls-accent-primary, #C41E25);
    background: var(--ls-accent-primary, #C41E25);
    color: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-ts-modal-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .ls-ix-ts-modal-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-ts-modal-ed-note {
    padding-top: 8px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    font-size: 13.5px;
    line-height: 1.5;
  }
  @media (max-width: 920px) {
    .ls-ix-ts-ledger-cols { grid-template-columns: 1fr; }
  }
  @media (max-width: 600px) {
    .ls-ix-ts-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .ls-ix-ts-hover-loupe { display: none; }
    .ls-ix-ts-btn,
    .ls-ix-ts-chip,
    .ls-ix-ts-modal-btn { min-height: 44px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ls-ix-ts-cell,
    .ls-ix-ts-hover-loupe,
    .ls-ix-ts-modal-plate img { transition: none; }
  }
}
`;
  document.head.appendChild(style);
}

/**
 * LS-I5: Mount an Archival Specimen / Proof Triage Sheet.
 *
 * @param {HTMLElement} container
 * @param {Object} [cfg]
 * @param {Object} [ctx]
 * @returns {{ el: HTMLElement, getState: () => Object, setTool: (t: string) => void, evaluate: () => Object|null, reset: () => void, openLoupe: (id: string) => void, destroy: () => void } | null}
 */
export function mountTriageSheet(container, cfg = {}, ctx = {}) {
  if (!container) return null;
  ensureStyles();
  if (typeof container._lsIxCleanup === 'function') {
    container._lsIxCleanup();
  }

  const ac = new AbortController();
  const { signal } = ac;
  if (ctx?.signal) {
    if (ctx.signal.aborted) return null;
    ctx.signal.addEventListener('abort', () => destroy(), { once: true, signal });
  }

  const uid = `ls-triage-${++triageSeq}`;
  const gridCols = clamp(Math.round(Number(cfg.gridCols ?? 4)), 2, 6);
  const framePrefix = String(cfg.framePrefix ?? 'SPEC').trim() || 'SPEC';
  const rawItems = Array.isArray(cfg.items) && cfg.items.length
    ? cfg.items
    : buildDefaultSpecimens(framePrefix);

  const items = rawItems.map((it, idx) => {
    const code = String(it.code || `${framePrefix} ${pad2(idx + 1)}`);
    const role = normalizeRole(it.role);
    return {
      id: String(it.id || `sp-${pad2(idx + 1)}`),
      code,
      src: it.src ? resolveAssetUrl(it.src, ctx) : buildFallbackSpecimenSvg(code, role, idx),
      alt: String(it.alt || `Triage specimen ${code}`),
      role,
      tag: String(it.tag || ''),
      note: String(it.note || ''),
    };
  });

  const itemById = new Map(items.map((it) => [it.id, it]));
  const maxKeepers = clamp(Number(cfg.maxKeepers ?? 2), 1, Math.max(1, items.length));
  const minRejects = clamp(Number(cfg.minRejects ?? 3), 1, Math.max(1, items.length));
  const plateNo = cfg.plateNo || 'LS-I5 · TRIAGE SHEET';
  const title = cfg.title || 'Archival Specimen Triage & Markup Sheet';
  const seriesLabel = cfg.seriesLabel || `${items.length}-Specimen Proof Series`;
  const promptText = cfg.prompt || (
    `Inspect this ${items.length}-item sequence with the 8× loupe, circle up to ${maxKeepers} keeper${maxKeepers === 1 ? '' : 's'} (○, key K), `
    + `slash at least ${minRejects} weak specimens (×, key R), then compare against the Master Key.`
  );
  const specimenHtml = renderSheetSpecimenHtml(cfg.back || null, {
    fallbackCredit: cfg.credit || '',
    isSynthetic: Boolean(cfg.synthetic || cfg.aiGenerated),
  });

  const state = {
    tool: 'loupe', // 'loupe' | 'keeper' | 'reject'
    marks: new Map(),
    compared: false,
    compareLayer: 'both', // 'both' | 'master' | 'yours'
    activeItemId: items.find((it) => it.role === 'keeper')?.id || items[0]?.id || '',
    notice: '',
    lastEval: null,
  };

  let activeModalClose = null;

  container.innerHTML = `
    <section class="ls-ix-ts-shell" id="${uid}" data-ls-ix="triage-sheet" aria-label="${esc(title)}">
      <header class="ls-ix-ts-head">
        <div>
          <span class="ls-ix-ts-plate-no">${esc(plateNo)}</span>
          <h3 class="ls-ix-ts-title">${esc(title)}</h3>
        </div>
        <div class="ls-ix-ts-status" data-ts-status aria-live="polite"></div>
      </header>

      <div class="ls-ix-ts-prompt">${esc(promptText)}</div>

      <div class="ls-ix-ts-toolbar" role="toolbar" aria-label="Triage sheet tools">
        <div class="ls-ix-ts-tool-group">
          <span class="ls-ix-ts-tool-label">Tool</span>
          <div class="ls-ix-ts-chips" data-tool-group role="group" aria-label="Active triage tool">
            <button type="button" class="ls-ix-ts-chip" data-tool="loupe" aria-pressed="true">Inspect (8× Loupe)</button>
            <button type="button" class="ls-ix-ts-chip" data-tool="keeper" aria-pressed="false"><span class="ls-ix-ts-chip-glyph" aria-hidden="true">○</span>Mark Keeper (K)</button>
            <button type="button" class="ls-ix-ts-chip" data-tool="reject" aria-pressed="false"><span class="ls-ix-ts-chip-glyph" aria-hidden="true">×</span>Mark Reject (R)</button>
          </div>
        </div>
        <div class="ls-ix-ts-tool-group">
          <div class="ls-ix-ts-chips" data-compare-toggle hidden role="group" aria-label="Comparison layer">
            <button type="button" class="ls-ix-ts-chip" data-layer="both" aria-pressed="true">Overlay Both</button>
            <button type="button" class="ls-ix-ts-chip" data-layer="master" aria-pressed="false">Master Key</button>
            <button type="button" class="ls-ix-ts-chip" data-layer="yours" aria-pressed="false">Your Marks</button>
          </div>
          <span class="ls-ix-ts-series-tag">${esc(seriesLabel)}</span>
        </div>
      </div>

      <div class="ls-ix-ts-notice" data-ts-notice hidden role="status"></div>

      <div class="ls-ix-ts-sheet">
        <div class="ls-ix-ts-grid" data-ts-grid role="grid" style="--ls-ts-cols:${gridCols};" aria-label="${esc(seriesLabel)}"></div>
      </div>

      ${specimenHtml}

      <div class="ls-ix-ts-ledger" data-ts-ledger hidden></div>

      <footer class="ls-ix-ts-rack">
        <div class="ls-ix-ts-rack-group">
          <button type="button" class="ls-ix-ts-btn is-primary" data-ts-compare disabled>Compare to Master Key</button>
          <span class="ls-ix-ts-readout" data-ts-readout></span>
        </div>
        <div class="ls-ix-ts-rack-group">
          <button type="button" class="ls-ix-ts-btn" data-ts-clear>Clear Marks</button>
        </div>
      </footer>
    </section>
  `;

  const rootEl = container.querySelector('[data-ls-ix="triage-sheet"]');
  const statusEl = rootEl.querySelector('[data-ts-status]');
  const noticeEl = rootEl.querySelector('[data-ts-notice]');
  const gridEl = rootEl.querySelector('[data-ts-grid]');
  const ledgerEl = rootEl.querySelector('[data-ts-ledger]');
  const compareBtn = rootEl.querySelector('[data-ts-compare]');
  const clearBtn = rootEl.querySelector('[data-ts-clear]');
  const readoutEl = rootEl.querySelector('[data-ts-readout]');
  const compareToggleEl = rootEl.querySelector('[data-compare-toggle]');
  const toolBtns = [...rootEl.querySelectorAll('[data-tool]')];
  const layerBtns = [...rootEl.querySelectorAll('[data-layer]')];

  function getKeepers() { return items.filter((it) => state.marks.get(it.id) === 'keeper'); }
  function getRejects() { return items.filter((it) => state.marks.get(it.id) === 'reject'); }

  function showNotice(msg) {
    state.notice = msg || '';
    noticeEl.hidden = !state.notice;
    noticeEl.textContent = state.notice;
  }

  function setTool(nextTool) {
    if (nextTool !== 'loupe' && nextTool !== 'keeper' && nextTool !== 'reject') return;
    state.tool = nextTool;
    toolBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === nextTool)));
    gridEl.querySelectorAll('.ls-ix-ts-cell').forEach((cell) => {
      cell.dataset.toolCursor = nextTool;
    });
    showNotice('');
  }

  function setCompareLayer(layer) {
    if (layer !== 'both' && layer !== 'master' && layer !== 'yours') return;
    state.compareLayer = layer;
    layerBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layer === layer)));
    renderGrid();
  }

  function toggleMark(itemId, markKind) {
    const it = itemById.get(itemId);
    if (!it) return;
    const prev = state.marks.get(itemId);
    if (prev === markKind) {
      state.marks.delete(itemId);
      showNotice('');
    } else if (markKind === 'keeper') {
      if (getKeepers().length >= maxKeepers) {
        showNotice(`Selection budget: limit keeper circles (○) to ${maxKeepers} item${maxKeepers === 1 ? '' : 's'}. Remove an existing circle before marking ${it.code}.`);
        return;
      }
      state.marks.set(itemId, 'keeper');
      showNotice('');
    } else if (markKind === 'reject') {
      state.marks.set(itemId, 'reject');
      showNotice('');
    }
    state.activeItemId = itemId;
    render();
  }

  function clearMark(itemId) {
    state.marks.delete(itemId);
    showNotice('');
    render();
  }

  function evaluateSheet() {
    if (!getKeepers().length) return null;
    const result = scoreTriageMarks(state.marks, items, { maxKeepers, minRejects, passScore: cfg.passScore });
    state.compared = true;
    state.compareLayer = 'both';
    state.lastEval = result;
    compareToggleEl.hidden = false;
    layerBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layer === 'both')));
    render();

    if (typeof cfg.onComplete === 'function') {
      try {
        cfg.onComplete(result);
      } catch (err) {
        reportDiagnostic('CALLBACK_ERR', 'mountTriageSheet', err, ctx);
      }
    }
    return result;
  }

  function openLoupeModal(itemId) {
    if (activeModalClose) activeModalClose();
    if (typeof document === 'undefined') return;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let currentIdx = items.findIndex((it) => it.id === itemId);
    if (currentIdx === -1) currentIdx = 0;

    const modalAc = new AbortController();
    const backdrop = document.createElement('div');
    backdrop.className = 'ls-ix-ts-modal-backdrop';
    let zoomed = false;

    const renderModal = () => {
      const it = items[currentIdx];
      state.activeItemId = it.id;
      const mark = state.marks.get(it.id) || '';
      const masterTag = it.role === 'keeper'
        ? 'Master #1 Keeper (○)'
        : it.role === 'keeper-alt'
          ? 'Master Alternate Keeper (○)'
          : it.role === 'reject'
            ? 'Master Reject (×)'
            : 'Near-miss / Hold';

      backdrop.innerHTML = `
        <div class="ls-ix-ts-modal" role="dialog" aria-modal="true" aria-label="8× Loupe inspection: ${esc(it.code)}">
          <div class="ls-ix-ts-modal-head">
            <div>
              <span class="ls-ix-ts-modal-code">${esc(it.code)}</span>
              <strong class="ls-ix-ts-modal-title">Full-Plate Lightbox &amp; 8× Loupe</strong>
            </div>
            <div class="ls-ix-ts-rack-group">
              <button type="button" class="ls-ix-ts-modal-btn" data-prev ${currentIdx === 0 ? 'disabled' : ''}>← Prev</button>
              <button type="button" class="ls-ix-ts-modal-btn" data-next ${currentIdx === items.length - 1 ? 'disabled' : ''}>Next →</button>
              <button type="button" class="ls-ix-ts-modal-btn" data-close>Close</button>
            </div>
          </div>

          <div class="ls-ix-ts-modal-plate${zoomed ? ' is-zoomed' : ''}" data-zoom-plate>
            <img src="${esc(it.src)}" alt="${esc(it.alt)}">
          </div>

          <div class="ls-ix-ts-modal-ed-note">
            <span>Specimen ${currentIdx + 1} of ${items.length} · ${zoomed ? 'Detail zoom active — move pointer or click to reset' : 'Click plate to toggle high-magnification zoom'}</span>
          </div>

          ${state.compared && it.note ? `
            <div class="ls-ix-ts-modal-ed-note">
              <strong>${esc(masterTag)}:</strong> ${esc(it.note)}
            </div>
          ` : ''}

          <div class="ls-ix-ts-modal-actions">
            <div class="ls-ix-ts-rack-group">
              <button type="button" class="ls-ix-ts-modal-btn${mark === 'keeper' ? ' is-marked' : ''}" data-mark-keeper>
                ${mark === 'keeper' ? 'Circled ○ Keeper' : 'Mark ○ Keeper (K)'}
              </button>
              <button type="button" class="ls-ix-ts-modal-btn${mark === 'reject' ? ' is-marked' : ''}" data-mark-reject>
                ${mark === 'reject' ? 'Slashed × Reject' : 'Mark × Reject (R)'}
              </button>
              ${mark ? `<button type="button" class="ls-ix-ts-modal-btn" data-mark-clear>Clear Mark</button>` : ''}
            </div>
            <button type="button" class="ls-ix-ts-modal-btn is-primary" data-done>Done</button>
          </div>
        </div>
      `;

      const plateEl = backdrop.querySelector('[data-zoom-plate]');
      const updateZoomOrigin = (e) => {
        const rect = plateEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        plateEl.style.setProperty('--ls-zoom-x', `${clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100).toFixed(1)}%`);
        plateEl.style.setProperty('--ls-zoom-y', `${clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100).toFixed(1)}%`);
      };
      plateEl.addEventListener('click', (e) => {
        updateZoomOrigin(e);
        zoomed = !zoomed;
        plateEl.classList.toggle('is-zoomed', zoomed);
      }, { signal: modalAc.signal });
      plateEl.addEventListener('pointermove', (e) => { if (zoomed) updateZoomOrigin(e); }, { signal: modalAc.signal });

      backdrop.querySelector('[data-prev]')?.addEventListener('click', () => {
        if (currentIdx > 0) { currentIdx -= 1; zoomed = false; renderModal(); }
      }, { signal: modalAc.signal });
      backdrop.querySelector('[data-next]')?.addEventListener('click', () => {
        if (currentIdx < items.length - 1) { currentIdx += 1; zoomed = false; renderModal(); }
      }, { signal: modalAc.signal });
      backdrop.querySelector('[data-close]')?.addEventListener('click', close, { signal: modalAc.signal });
      backdrop.querySelector('[data-done]')?.addEventListener('click', close, { signal: modalAc.signal });
      backdrop.querySelector('[data-mark-keeper]')?.addEventListener('click', () => { toggleMark(it.id, 'keeper'); renderModal(); }, { signal: modalAc.signal });
      backdrop.querySelector('[data-mark-reject]')?.addEventListener('click', () => { toggleMark(it.id, 'reject'); renderModal(); }, { signal: modalAc.signal });
      backdrop.querySelector('[data-mark-clear]')?.addEventListener('click', () => { clearMark(it.id); renderModal(); }, { signal: modalAc.signal });
    };

    const close = () => {
      modalAc.abort();
      backdrop.remove();
      activeModalClose = null;
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
    };

    activeModalClose = close;
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft' && currentIdx > 0) { e.preventDefault(); currentIdx -= 1; zoomed = false; renderModal(); }
      else if (e.key === 'ArrowRight' && currentIdx < items.length - 1) { e.preventDefault(); currentIdx += 1; zoomed = false; renderModal(); }
      else if (e.key === 'k' || e.key === 'K') { e.preventDefault(); toggleMark(items[currentIdx].id, 'keeper'); renderModal(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); toggleMark(items[currentIdx].id, 'reject'); renderModal(); }
    }, { signal: modalAc.signal });
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); }, { signal: modalAc.signal });
    renderModal();
    document.body.appendChild(backdrop);

    if (typeof cfg.onInspect === 'function') {
      try { cfg.onInspect(items[currentIdx]); } catch (err) { reportDiagnostic('CALLBACK_ERR', 'mountTriageSheet', err, ctx); }
    }
  }

  function renderGrid() {
    const showYours = !state.compared || state.compareLayer === 'both' || state.compareLayer === 'yours';
    const showMaster = state.compared && (state.compareLayer === 'both' || state.compareLayer === 'master');

    gridEl.innerHTML = items.map((it, idx) => {
      const studentMark = state.marks.get(it.id) || '';
      const displayMark = showYours ? studentMark : '';
      const isVerifiedMatch = state.compared && (
        (studentMark === 'keeper' && (it.role === 'keeper' || it.role === 'keeper-alt'))
        || (studentMark === 'reject' && it.role === 'reject')
      );
      const isRejectedVisual = displayMark === 'reject' || (!showYours && showMaster && it.role === 'reject');

      let markLabel = 'Unmarked';
      let markClass = '';
      if (state.compared && isVerifiedMatch) {
        markLabel = studentMark === 'keeper' ? '✓ Keeper ○' : '✓ Culled ×';
        markClass = ' is-verified';
      } else if (studentMark === 'keeper') {
        markLabel = 'Keeper ○';
        markClass = ' is-keeper';
      } else if (studentMark === 'reject') {
        markLabel = 'Reject ×';
        markClass = ' is-reject';
      }

      return `
        <div class="ls-ix-ts-cell${isRejectedVisual ? ' is-rejected' : ''}${state.compared && state.activeItemId === it.id ? ' is-active-ledger' : ''}"
          role="gridcell" tabindex="0"
          data-item-id="${esc(it.id)}" data-item-idx="${idx}" data-tool-cursor="${esc(state.tool)}"
          aria-label="${esc(it.code)}, ${esc(markLabel)}. Press K for keeper, R for reject, Space to inspect or mark, Arrows to move.">
          <div class="ls-ix-ts-bar ls-ix-ts-bar-top" aria-hidden="true">
            <span class="ls-ix-ts-code">▸ ${esc(it.code)}</span>
            <span class="ls-ix-ts-index-tag">${pad2(idx + 1)} / ${pad2(items.length)}</span>
          </div>
          <div class="ls-ix-ts-gate" data-gate>
            <img class="ls-ix-ts-img" src="${esc(it.src)}" alt="${esc(it.alt)}" loading="lazy">
            ${buildWaxMarkSvg(uid, idx, displayMark, it.role, showMaster, isVerifiedMatch)}
            <div class="ls-ix-ts-hover-loupe" data-hover-loupe aria-hidden="true">
              <span class="ls-ix-ts-hover-loupe-tag">8×</span>
            </div>
          </div>
          <div class="ls-ix-ts-bar ls-ix-ts-bar-bot">
            <span class="ls-ix-ts-mark-state${markClass}">${esc(markLabel)}</span>
            <button type="button" class="ls-ix-ts-mini-loupe" data-open-loupe="${esc(it.id)}" aria-label="Open 8× loupe for ${esc(it.code)}">8× Loupe</button>
          </div>
        </div>
      `;
    }).join('');

    gridEl.querySelectorAll('.ls-ix-ts-cell').forEach((cell) => {
      const iid = cell.dataset.itemId;
      const idx = Number(cell.dataset.itemIdx);
      const it = itemById.get(iid);
      const gate = cell.querySelector('[data-gate]');
      const hoverLoupe = cell.querySelector('[data-hover-loupe]');

      cell.addEventListener('click', (e) => {
        if (e.target.closest('[data-open-loupe]')) return;
        state.activeItemId = iid;
        if (state.tool === 'loupe') openLoupeModal(iid);
        else toggleMark(iid, state.tool);
        if (state.compared) renderLedger();
      }, { signal });

      cell.addEventListener('keydown', (e) => {
        if (e.target.closest('[data-open-loupe]')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          if (state.tool === 'loupe') openLoupeModal(iid);
          else toggleMark(iid, state.tool);
          return;
        }
        if (e.key === 'k' || e.key === 'K') { e.preventDefault(); e.stopPropagation(); toggleMark(iid, 'keeper'); return; }
        if (e.key === 'r' || e.key === 'R' || e.key === 'x' || e.key === 'X') { e.preventDefault(); e.stopPropagation(); toggleMark(iid, 'reject'); return; }
        if (e.key === 'l' || e.key === 'L') { e.preventDefault(); e.stopPropagation(); openLoupeModal(iid); return; }

        const cols = (typeof window !== 'undefined' && window.innerWidth <= 600) ? 2 : gridCols;
        let nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = Math.min(items.length - 1, idx + 1);
        else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, idx - 1);
        else if (e.key === 'ArrowDown') nextIdx = Math.min(items.length - 1, idx + cols);
        else if (e.key === 'ArrowUp') nextIdx = Math.max(0, idx - cols);
        if (nextIdx !== -1 && nextIdx !== idx) {
          e.preventDefault();
          e.stopPropagation();
          gridEl.querySelector(`[data-item-idx="${nextIdx}"]`)?.focus();
        }
      }, { signal });

      if (gate && hoverLoupe && it) {
        gate.addEventListener('pointerenter', (e) => {
          if (state.tool !== 'loupe' || e.pointerType === 'touch') return;
          hoverLoupe.style.backgroundImage = `url("${it.src.replace(/"/g, '\\"')}")`;
          hoverLoupe.classList.add('is-visible');
        }, { signal });
        gate.addEventListener('pointermove', (e) => {
          if (state.tool !== 'loupe' || e.pointerType === 'touch') return;
          const rect = gate.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const rx = clamp(((e.clientX - rect.left) / rect.width) * 100, 8, 92);
          const ry = clamp(((e.clientY - rect.top) / rect.height) * 100, 12, 88);
          hoverLoupe.style.setProperty('--ls-loupe-x', `${rx.toFixed(1)}%`);
          hoverLoupe.style.setProperty('--ls-loupe-y', `${ry.toFixed(1)}%`);
          hoverLoupe.style.setProperty('--ls-bg-x', `${rx.toFixed(1)}%`);
          hoverLoupe.style.setProperty('--ls-bg-y', `${ry.toFixed(1)}%`);
        }, { signal });
        gate.addEventListener('pointerleave', () => hoverLoupe.classList.remove('is-visible'), { signal });
      }
    });

    gridEl.querySelectorAll('[data-open-loupe]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openLoupeModal(btn.dataset.openLoupe);
      }, { signal });
    });
  }

  function renderLedger() {
    if (!state.compared || !state.lastEval) {
      ledgerEl.hidden = true;
      return;
    }
    const ev = state.lastEval;
    const keepers = getKeepers();
    const rejects = getRejects();
    const activeItem = itemById.get(state.activeItemId) || items[0];

    const masterHighlights = [
      ...items.filter((it) => it.role === 'keeper').slice(0, 1),
      ...items.filter((it) => it.role === 'keeper-alt').slice(0, 1),
      ...items.filter((it) => it.role === 'reject').slice(0, 3),
    ];

    const studentRows = [
      ...keepers.map((it) => {
        const good = it.role === 'keeper' || it.role === 'keeper-alt';
        const verdictTag = it.role === 'keeper'
          ? '✓ Primary Keeper'
          : it.role === 'keeper-alt'
            ? '✓ Strong Alternate'
            : it.role === 'near' ? 'Near-miss' : 'Weak / Reject';
        return `
          <div class="ls-ix-ts-note-row">
            <span class="ls-ix-ts-note-code">${esc(it.code)} ○</span>
            <div><span class="ls-ix-ts-note-tag${good ? ' is-good' : ' is-warn'}">${esc(verdictTag)}</span>${esc(it.note)}</div>
          </div>
        `;
      }),
      ...rejects.slice(0, 4).map((it) => {
        const good = it.role === 'reject';
        const verdictTag = good ? '✓ Valid cull' : (it.role === 'near' ? 'Strict cull' : 'Keep — do not reject');
        return `
          <div class="ls-ix-ts-note-row">
            <span class="ls-ix-ts-note-code">${esc(it.code)} ×</span>
            <div><span class="ls-ix-ts-note-tag${good ? ' is-good' : ' is-warn'}">${esc(verdictTag)}</span>${esc(it.note)}</div>
          </div>
        `;
      }),
    ];

    ledgerEl.hidden = false;
    ledgerEl.innerHTML = `
      <div class="ls-ix-ts-ledger-head">
        <span class="ls-ix-ts-ledger-title">Master Key Comparison · ${esc(ev.headline)}</span>
        <div class="ls-ix-ts-score-row">
          <span>Score <strong class="${ev.passed ? 'is-pass' : 'is-miss'}">${ev.score}/100</strong></span>
          <span>Keepers <strong>${ev.keeperPts}/55</strong></span>
          <span>Rejects <strong>${ev.rejectPts}/35</strong></span>
          <span>Restraint <strong>${ev.restraintPts}/10</strong></span>
        </div>
      </div>
      <div class="ls-ix-ts-ledger-cols">
        <div>
          <div class="ls-ix-ts-col-label">Your Markup (${esc(ev.keepers.join(', ') || 'None')} circled · ${rejects.length} slashed)</div>
          ${studentRows.join('')}
        </div>
        <div>
          <div class="ls-ix-ts-col-label">Master Key Notes</div>
          ${masterHighlights.map((it) => `
            <div class="ls-ix-ts-note-row">
              <span class="ls-ix-ts-note-code">${esc(it.code)} ${it.role === 'reject' ? '×' : '○'}</span>
              <div><span class="ls-ix-ts-note-tag">${esc(it.tag || it.role)}</span>${esc(it.note)}</div>
            </div>
          `).join('')}
        </div>
      </div>
      ${activeItem ? `
        <div class="ls-ix-ts-inspector">
          <b>${esc(activeItem.code)}</b>${esc(activeItem.note || activeItem.alt)}
        </div>
      ` : ''}
    `;
  }

  function render() {
    const kCount = getKeepers().length;
    const rCount = getRejects().length;
    statusEl.textContent = `Keepers ${kCount}/${maxKeepers} · Rejects ${rCount} (min ${minRejects})`;
    compareBtn.disabled = kCount === 0;
    readoutEl.textContent = state.compared && state.lastEval
      ? `Last score: ${state.lastEval.score}/100`
      : 'Shortcuts: K Keep · R Reject · Space Open/Mark · Arrows Move';
    renderGrid();
    renderLedger();
  }

  function reset() {
    state.marks.clear();
    state.compared = false;
    state.compareLayer = 'both';
    state.lastEval = null;
    compareToggleEl.hidden = true;
    showNotice('');
    render();
  }

  toolBtns.forEach((btn) => btn.addEventListener('click', () => setTool(btn.dataset.tool), { signal }));
  layerBtns.forEach((btn) => btn.addEventListener('click', () => setCompareLayer(btn.dataset.layer), { signal }));
  compareBtn.addEventListener('click', () => evaluateSheet(), { signal });
  clearBtn.addEventListener('click', reset, { signal });

  render();

  function destroy() {
    if (activeModalClose) activeModalClose();
    ac.abort();
    if (container._lsIxCleanup === destroy) {
      delete container._lsIxCleanup;
    }
  }
  container._lsIxCleanup = destroy;

  return {
    el: rootEl,
    setTool,
    evaluate: evaluateSheet,
    reset,
    openLoupe: openLoupeModal,
    destroy,
    getState: () => ({
      tool: state.tool,
      marks: Object.fromEntries(state.marks.entries()),
      compared: state.compared,
      compareLayer: state.compareLayer,
      lastEval: state.lastEval,
    }),
  };
}
