/**
 * Lesson Studio · Curation & Sequencing Wall Kit (packages/slide-kit/labs/curation-wall-kit.js)
 *
 * Implements LS-I4: Select K from N candidate exhibits/plates, drag-and-drop or keyboard reorder
 * along a numbered presentation rail, inspect plates with a 4×/8× loupe modal, author a concise
 * curatorial statement, score deterministically against expert reference criteria, toggle Master
 * Reference comparison, and optionally hand off to LS-I9 Virtual Critique.
 *
 * Pure zero-dependency browser ESM. Styled via `--ls-*` tokens inside `@layer ls.kit`.
 */

const STYLE_ID = 'ls-ix-curation-wall-styles';
let cwInstanceSeq = 0;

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
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function fallbackExhibitDataUri(code, weight, title) {
  const bg = weight === 'heavy' || weight === 'dark' ? '#1E1D1B'
    : weight === 'light' ? '#E4DFD3' : '#66635C';
  const fg = weight === 'light' ? '#191816' : '#ECE6DA';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 240"><rect width="360" height="240" fill="${bg}"/><rect x="16" y="16" width="328" height="208" fill="none" stroke="${fg}" stroke-opacity="0.3"/><text x="180" y="112" text-anchor="middle" fill="${fg}" font-family="ui-monospace,monospace" font-size="18" font-weight="700">${esc(code)}</text><text x="180" y="142" text-anchor="middle" fill="${fg}" fill-opacity="0.82" font-family="Georgia,serif" font-size="13">${esc(String(title || '').slice(0, 30))}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function normalizeWeight(val) {
  if (typeof val === 'number') {
    if (val <= 3.5) return 'dark';
    if (val >= 6.8) return 'light';
    return 'mid';
  }
  const s = String(val || 'mid').toLowerCase();
  if (s.includes('dark') || s.includes('low') || s.includes('heavy')) return 'dark';
  if (s.includes('light') || s.includes('high') || s.includes('bright')) return 'light';
  return 'mid';
}

function normalizeItems(rawItems, ctx = null) {
  if (Array.isArray(rawItems) && rawItems.length) {
    const dupGroupById = new Map();
    for (const item of rawItems) {
      if (item?.duplicateOf) {
        const anchor = String(item.duplicateOf);
        const grp = `dup-${anchor}`;
        dupGroupById.set(anchor, grp);
        dupGroupById.set(String(item.id), grp);
      }
    }

    return rawItems.map((item, idx) => {
      const id = String(item.id || `item-${idx + 1}`);
      const code = String(item.code || `EX-${pad2(idx + 1)}`);
      const weight = normalizeWeight(item.weight ?? item.tone ?? item.category);
      const role = String(item.role || 'body').toLowerCase();
      const isDud = Boolean(
        item.isDud || item.quality === 'dud' || role === 'dud' || role === 'off-theme' || role === 'outlier'
      );
      const duplicateGroup = item.duplicateGroup || dupGroupById.get(id) || null;
      const defaultDudReason = role === 'outlier' || role === 'off-theme'
        ? 'Thematic outlier outside the core sequence.'
        : 'Weak evidence or flaw reduces sequence coherence.';
      const derivedMaker = item.maker
        || (item.back ? [item.back.maker, item.back.date || item.back.year, item.back.archive].filter(Boolean).join(' · ') : '')
        || item.credit
        || '';

      return {
        id,
        code,
        maker: derivedMaker,
        credit: item.credit || item.back?.credit || '',
        back: item.back || null,
        synthetic: Boolean(item.synthetic || item.aiGenerated || item.back?.synthetic || item.back?.aiGenerated),
        src: item.src ? resolveAssetUrl(item.src, ctx) : fallbackExhibitDataUri(code, weight, item.title || code),
        alt: item.alt || `${item.title || `Exhibit ${code}`}${derivedMaker ? ` — ${derivedMaker}` : ''}`,
        title: item.title || `Exhibit ${code}`,
        note: item.note || item.inspectionNote || '',
        role,
        weight,
        isDud,
        isSecondaryDuplicate: role === 'duplicate' && Boolean(item.duplicateOf),
        dudReason: item.dudReason || item.criticNote || defaultDudReason,
        duplicateGroup,
        openerWeight: item.openerWeight != null ? Number(item.openerWeight) : null,
        closerWeight: item.closerWeight != null ? Number(item.closerWeight) : null,
        refNote: item.refNote || item.criticNote || '',
      };
    });
  }

  // Domain-neutral fallback archival study sequence
  const sample = [
    { id: 'ex-1', code: 'A1', title: 'Primary Overview Diagram', role: 'opener', weight: 'light', openerWeight: 1, closerWeight: 0.5, note: 'Establishes the full system boundary cleanly.' },
    { id: 'ex-2', code: 'A2', title: 'Structural Cross-Section (Rev 1)', role: 'body', weight: 'dark', duplicateGroup: 'section', note: 'Clear internal geometry with annotated load paths.' },
    { id: 'ex-3', code: 'A3', title: 'Structural Cross-Section (Rev 2)', role: 'duplicate', duplicateOf: 'ex-2', weight: 'dark', duplicateGroup: 'section', note: 'Near-duplicate of A2 showing the same plane with tighter framing.' },
    { id: 'ex-4', code: 'A4', title: 'Unlabeled Rough Draft', role: 'dud', isDud: true, weight: 'mid', dudReason: 'Missing scale bar and ambiguous labels.', note: 'Under 4×/8× loupe, key indices are illegible.' },
    { id: 'ex-5', code: 'A5', title: 'Measured Response Curve', role: 'pivot', weight: 'mid', note: 'Empirical turning point connecting theory to observation.' },
    { id: 'ex-6', code: 'A6', title: 'Surface Detail Study', role: 'body', weight: 'light', note: 'High-clarity close inspection providing visual breathing room.' },
    { id: 'ex-7', code: 'A7', title: 'Unrelated Site Map', role: 'off-theme', isDud: true, weight: 'mid', dudReason: 'Off-topic artifact unrelated to the analytical thread.', note: 'Belongs to a different case study.' },
    { id: 'ex-8', code: 'A8', title: 'Synthesis Summary Plate', role: 'closer', weight: 'dark', openerWeight: 0.55, closerWeight: 1, note: 'Resolves the progression with balanced visual weight.' },
  ];
  return normalizeItems(sample, ctx);
}

/**
 * Pure testable helper: Score a learner's curated sequence deterministically against referenceOrder and item metadata.
 *
 * @param {Array<string>} selectedIds - Ordered array of learner-selected item IDs
 * @param {Array<string>} [referenceOrder=[]] - Ordered array of expert reference item IDs
 * @param {Object} [cfg={}] - Optional `{ items, slotCount, passScore }`
 * @returns {Object} Structured evaluation result with 0..100 score, breakdown, and plain-English critiques
 */
export function scoreCurationSequence(selectedIds, referenceOrder = [], cfg = {}) {
  const cleanSelected = (Array.isArray(selectedIds) ? selectedIds : []).filter(Boolean).map(String);
  const cleanRef = (Array.isArray(referenceOrder) ? referenceOrder : []).filter(Boolean).map(String);
  const targetCount = Math.max(1, Number(cfg.slotCount) || cleanRef.length || cleanSelected.length || 1);
  const passScore = Number.isFinite(Number(cfg.passScore)) ? Number(cfg.passScore) : 75;

  const hasItemsMeta = Array.isArray(cfg.items) && cfg.items.length > 0;
  const normalized = hasItemsMeta ? normalizeItems(cfg.items) : [];
  const itemById = new Map(normalized.map((it) => [it.id, it]));

  if (!cleanSelected.length) {
    return {
      score: 0,
      maxScore: 100,
      ratio: 0,
      passed: false,
      complete: false,
      exactMatch: false,
      overlapCount: 0,
      positionalMatches: 0,
      duplicatePairs: [],
      dudIds: [],
      sequence: [],
      codes: [],
      breakdown: {
        duplicates: { pts: 0, max: 25, ok: false },
        editing: { pts: 0, max: 25, ok: false },
        anchors: { pts: 0, max: 25, ok: false },
        rhythm: { pts: 0, max: 25, ok: false },
      },
      critiques: ['Select exhibits onto the curation rail before evaluating.'],
    };
  }

  const complete = cleanSelected.length >= targetCount;
  const refSet = new Set(cleanRef);
  const overlapCount = cleanSelected.filter((id) => refSet.has(id)).length;
  let positionalMatches = 0;
  for (let i = 0; i < Math.min(cleanSelected.length, cleanRef.length); i++) {
    if (cleanSelected[i] === cleanRef[i]) positionalMatches += 1;
  }
  const exactMatch = cleanRef.length > 0
    && cleanSelected.length === cleanRef.length
    && positionalMatches === cleanRef.length;

  // Mode A: Pure ID-order comparison when item metadata is not provided
  if (!hasItemsMeta) {
    const uniqueIds = new Set(cleanSelected);
    const hasExactDups = uniqueIds.size < cleanSelected.length;
    const dupPts = hasExactDups ? Math.max(0, 25 - (cleanSelected.length - uniqueIds.size) * 15) : 25;

    const inclusionRatio = cleanRef.length ? clamp(overlapCount / cleanRef.length, 0, 1) : 1;
    const editingPts = Math.round(inclusionRatio * 25);

    let openerPts = 0;
    let closerPts = 0;
    if (cleanRef.length) {
      openerPts = cleanSelected[0] === cleanRef[0] ? 13 : (refSet.has(cleanSelected[0]) ? 6 : 0);
      closerPts = cleanSelected[cleanSelected.length - 1] === cleanRef[cleanRef.length - 1]
        ? 12
        : (refSet.has(cleanSelected[cleanSelected.length - 1]) ? 6 : 0);
    } else {
      openerPts = 13;
      closerPts = 12;
    }
    const anchorPts = openerPts + closerPts;

    // Order concordance (pairwise order agreement among shared items + positional alignment)
    const refIndex = new Map(cleanRef.map((id, i) => [id, i]));
    const shared = cleanSelected.filter((id) => refIndex.has(id));
    let orderPts = 0;
    if (shared.length >= 2) {
      let concordant = 0;
      let totalPairs = 0;
      for (let i = 0; i < shared.length; i++) {
        for (let j = i + 1; j < shared.length; j++) {
          totalPairs += 1;
          if (refIndex.get(shared[i]) < refIndex.get(shared[j])) concordant += 1;
        }
      }
      const pairRatio = totalPairs ? concordant / totalPairs : 0;
      const posRatio = cleanRef.length ? positionalMatches / cleanRef.length : 0;
      orderPts = Math.round((pairRatio * 0.65 + posRatio * 0.35) * 25);
    } else if (shared.length === 1 && cleanRef.length === 1) {
      orderPts = 25;
    }

    const completenessScale = complete ? 1 : clamp(cleanSelected.length / targetCount, 0.2, 1);
    const rawTotal = dupPts + editingPts + anchorPts + orderPts;
    const score = clamp(Math.round(rawTotal * completenessScale), 0, 100);
    const passed = complete && score >= passScore && !hasExactDups;

    const critiques = [];
    if (!complete) critiques.push(`Only ${cleanSelected.length} of ${targetCount} slots filled.`);
    if (hasExactDups) critiques.push('Remove repeated item IDs so every slot carries distinct evidence.');
    if (cleanRef.length && overlapCount < cleanRef.length) {
      critiques.push(`Matched ${overlapCount} of ${cleanRef.length} core reference items.`);
    }
    if (cleanRef.length && positionalMatches < cleanRef.length) {
      critiques.push('Review opening, progression, and closing order against the Master Reference.');
    }
    if (!critiques.length) {
      critiques.push('Sequence matches the Master Reference selection and ordering.');
    }

    return {
      score,
      maxScore: 100,
      ratio: Number((score / 100).toFixed(4)),
      passed,
      complete,
      exactMatch,
      overlapCount,
      positionalMatches,
      duplicatePairs: [],
      dudIds: [],
      sequence: cleanSelected,
      codes: cleanSelected,
      breakdown: {
        duplicates: { pts: dupPts, max: 25, ok: !hasExactDups },
        editing: { pts: editingPts, max: 25, ok: inclusionRatio >= 0.8 },
        anchors: { pts: anchorPts, max: 25, ok: anchorPts >= 19 },
        rhythm: { pts: orderPts, max: 25, ok: orderPts >= 19 },
      },
      critiques,
    };
  }

  // Mode B: Rich metadata evaluation (duplicates, weak/outlier cuts, opener/closer weight, rhythm/pacing)
  const seq = cleanSelected.map((id) => itemById.get(id)).filter(Boolean);

  // 1. Duplicate Rejection (25 pts)
  const groupSeen = new Map();
  const idSeen = new Set();
  const duplicatePairs = [];
  for (const item of seq) {
    if (idSeen.has(item.id)) {
      duplicatePairs.push([item.code, item.code]);
    } else {
      idSeen.add(item.id);
    }
    if (item.duplicateGroup) {
      if (groupSeen.has(item.duplicateGroup)) {
        duplicatePairs.push([groupSeen.get(item.duplicateGroup).code, item.code]);
      } else {
        groupSeen.set(item.duplicateGroup, item);
      }
    }
  }
  const dupPts = duplicatePairs.length === 0 ? 25 : Math.max(0, 25 - duplicatePairs.length * 15);

  // 2. Weak / Outlier Elimination (25 pts)
  const duds = seq.filter((it) => it.isDud);
  const dudPts = duds.length === 0 ? 25 : Math.max(0, 25 - duds.length * 14);

  // 3. Opener & Closer Anchoring (25 pts)
  const opener = seq[0];
  const closer = seq[seq.length - 1];
  const openerW = opener
    ? (opener.openerWeight != null
      ? opener.openerWeight
      : (opener.role === 'opener' || (cleanRef.length && opener.id === cleanRef[0]) ? 1 : (opener.isDud ? 0 : 0.62)))
    : 0;
  const closerW = closer
    ? (closer.closerWeight != null
      ? closer.closerWeight
      : (closer.role === 'closer' || (cleanRef.length && closer.id === cleanRef[cleanRef.length - 1]) ? 1 : (closer.isDud ? 0 : 0.62)))
    : 0;
  const openerPts = Math.round(clamp(openerW, 0, 1) * 13);
  const closerPts = Math.round(clamp(closerW, 0, 1) * 12);
  const anchorPts = openerPts + closerPts;

  // 4. Visual/Structural Rhythm & Pacing (25 pts)
  const weights = seq.map((it) => it.weight);
  const uniqueWeights = new Set(weights).size;
  let transitions = 0;
  let maxRun = 1;
  let curRun = 1;
  for (let i = 1; i < weights.length; i++) {
    if (weights[i] !== weights[i - 1]) {
      transitions += 1;
      curRun = 1;
    } else {
      curRun += 1;
      if (curRun > maxRun) maxRun = curRun;
    }
  }
  let rhythmPts = 10;
  if (uniqueWeights >= 3) rhythmPts += 8;
  else if (uniqueWeights === 2) rhythmPts += 5;
  if (transitions >= Math.floor(targetCount * 0.55)) rhythmPts += 7;
  else if (transitions >= 2) rhythmPts += 4;
  if (maxRun >= 3) rhythmPts = Math.max(8, rhythmPts - 5);
  rhythmPts = clamp(rhythmPts, 0, 25);

  const completenessScale = complete ? 1 : clamp(seq.length / targetCount, 0.2, 1);
  const score = clamp(Math.round((dupPts + dudPts + anchorPts + rhythmPts) * completenessScale), 0, 100);
  const passed = complete && score >= passScore && duds.length === 0 && duplicatePairs.length === 0;

  const critiques = [];
  if (!complete) critiques.push(`Only ${seq.length} of ${targetCount} rail slots filled.`);
  if (duplicatePairs.length) {
    critiques.push(`Near-duplicate pair left on rail (${duplicatePairs.map((p) => p.join(' & ')).join('; ')}) — choose the stronger exhibit and cut its twin.`);
  }
  if (duds.length) {
    critiques.push(`Weak or off-theme exhibit included (${duds.map((d) => `${d.code}: ${d.dudReason}`).join(' ')})`);
  }
  if (opener && openerPts < 10) {
    critiques.push(`Slot 01 (${opener.code}) opens softly — lead with a clearer establishing exhibit.`);
  }
  if (closer && closerPts < 9) {
    critiques.push(`Slot ${pad2(targetCount)} (${closer.code}) leaves the sequence unresolved — close on a stronger synthesis plate.`);
  }
  if (maxRun >= 3 || uniqueWeights < 2) {
    critiques.push(`Sequence pacing runs flat (${weights.join(' → ')}) — alternate visual weight so neighboring plates contrast clearly.`);
  }
  if (!critiques.length) {
    critiques.push(`Disciplined curation: zero duplicates, all weak items cut, clear opener/closer framing, and balanced rhythm (${weights.join(' → ')}).`);
  }

  return {
    score,
    maxScore: 100,
    ratio: Number((score / 100).toFixed(4)),
    passed,
    complete,
    exactMatch,
    overlapCount,
    positionalMatches,
    duplicatePairs,
    dudIds: duds.map((d) => d.id),
    sequence: seq.map((it) => it.id),
    codes: seq.map((it) => it.code),
    breakdown: {
      duplicates: { pts: dupPts, max: 25, ok: duplicatePairs.length === 0 },
      editing: { pts: dudPts, max: 25, ok: duds.length === 0 },
      anchors: { pts: anchorPts, max: 25, ok: anchorPts >= 19 },
      rhythm: { pts: rhythmPts, max: 25, ok: rhythmPts >= 19 },
    },
    critiques,
  };
}

function renderItemSpecimenHtml(item, { bar = false, inModal = false } = {}) {
  if (!item) return '';
  const back = item.back || null;
  const fallbackCredit = item.credit || item.maker || '';
  if (!back && !fallbackCredit) return '';

  const parts = [];
  if (bar && item.code) parts.push(`<strong>Exhibit ${esc(item.code)}</strong>`);
  if (back?.maker) parts.push(`<strong>${esc(back.maker)}</strong>`);
  const dateStr = back?.date || back?.year || '';
  if (back?.title && dateStr) parts.push(`<em>${esc(back.title)}</em> (${esc(dateStr)})`);
  else if (back?.title) parts.push(`<em>${esc(back.title)}</em>`);
  else if (dateStr) parts.push(esc(dateStr));
  if (back?.archive) parts.push(esc(back.archive));
  if (back?.license) parts.push(esc(back.license));
  if (!parts.length && fallbackCredit) parts.push(esc(fallbackCredit));

  const note = back?.description || (inModal ? item.note : '');
  if (!parts.length && !note) return '';
  return `
    <div class="ls-ix-cw-specimen${inModal ? ' is-modal' : ''}">
      <div class="ls-ix-cw-specimen-meta">${parts.join(' · ')}</div>
      ${note ? `<p class="ls-ix-cw-specimen-note">${esc(note)}</p>` : ''}
    </div>
  `;
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
@layer ls.kit {
  .ls-ix-cw-shell {
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    overflow: hidden;
  }
  .ls-ix-cw-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 12px 18px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-cw-plate-no {
    display: block;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-cw-title {
    margin: 2px 0 0;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 17px;
    font-weight: 720;
    line-height: 1.25;
  }
  .ls-ix-cw-status {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-cw-prompt {
    padding: 11px 18px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    font-size: 14px;
    line-height: 1.5;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-cw-rail {
    padding: 14px 18px 16px;
    background: var(--ls-surface-plate, #F4EFE4);
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-cw-rail-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 14px;
    margin-bottom: 12px;
    padding-bottom: 8px;
    border-bottom: 2px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-cw-rail-label {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 700;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-cw-chips {
    display: inline-flex;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    overflow: hidden;
  }
  .ls-ix-cw-chip {
    appearance: none;
    min-height: 32px;
    padding: 4px 11px;
    border: 0;
    border-right: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 660;
    cursor: pointer;
  }
  .ls-ix-cw-chip:last-child { border-right: 0; }
  .ls-ix-cw-chip[aria-pressed="true"] {
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-cw-chip:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }
  .ls-ix-cw-slots {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
  }
  .ls-ix-cw-slot {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px;
    border: 1px dashed var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    transition: border-color 0.14s ease, background-color 0.14s ease;
  }
  .ls-ix-cw-slot.is-filled {
    border-style: solid;
    border-color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-cw-slot:focus-visible {
    outline: 2px solid var(--ls-accent-secondary, #1E63B0);
    outline-offset: 2px;
  }
  .ls-ix-cw-slot.is-drag-over {
    border-color: var(--ls-accent-secondary, #1E63B0);
    background: rgba(30, 99, 176, 0.08);
  }
  .ls-ix-cw-slot-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px;
  }
  .ls-ix-cw-slot-num {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 800;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-cw-slot-role {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-cw-mat {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 82px;
    background: var(--ls-surface-stage, #111110);
    padding: 3px;
  }
  .ls-ix-cw-mat img {
    display: block;
    width: 100%;
    height: 76px;
    object-fit: contain;
  }
  .ls-ix-cw-empty-mat {
    width: 100%;
    min-height: 82px;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 8px;
    font-size: 12.5px;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-cw-slot-meta {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 6px;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 660;
    line-height: 1.3;
  }
  .ls-ix-cw-slot-title {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    min-width: 0;
  }
  .ls-ix-cw-slot-code {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
    flex: none;
  }
  .ls-ix-cw-slot-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: auto;
  }
  .ls-ix-cw-mini {
    appearance: none;
    flex: 1;
    min-height: 30px;
    padding: 2px 6px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
  }
  .ls-ix-cw-mini:hover:not(:disabled) {
    border-color: var(--ls-ink-paper, #191816);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-cw-mini:disabled { opacity: 0.35; cursor: not-allowed; }
  .ls-ix-cw-mini.is-remove:hover:not(:disabled) {
    border-color: var(--ls-semantic-no-paper, #A12328);
    color: var(--ls-semantic-no-paper, #A12328);
  }
  .ls-ix-cw-ref-note {
    font-size: 12.5px;
    line-height: 1.44;
    color: var(--ls-ink-paper-2, #524E46);
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    padding-top: 6px;
  }
  .ls-ix-cw-statement {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 18px;
    background: var(--ls-surface-plate-edge, #E8E0CC);
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-cw-statement-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 700;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-cw-input {
    width: 100%;
    box-sizing: border-box;
    min-height: 36px;
    padding: 6px 10px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 14px;
  }
  .ls-ix-cw-tray-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px 14px;
    padding: 10px 18px 8px;
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-accent-highlight, #E4A545);
    border-bottom: 1px solid rgba(236, 230, 218, 0.14);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 700;
  }
  .ls-ix-cw-tray-head span:last-child {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 500;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-cw-tray {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(158px, 1fr));
    gap: 10px;
    padding: 14px 18px 16px;
    background: var(--ls-surface-stage, #111110);
  }
  .ls-ix-cw-tile {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border: 1px solid rgba(236, 230, 218, 0.18);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-stage-hi, #1D1B18);
    color: var(--ls-ink-stage, #ECE6DA);
    cursor: pointer;
    transition: border-color 0.14s ease;
  }
  .ls-ix-cw-tile:hover {
    border-color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-cw-tile:focus-visible {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: 2px;
  }
  .ls-ix-cw-tile.is-selected {
    border-color: var(--ls-accent-highlight, #E4A545);
    box-shadow: inset 0 0 0 1px var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-cw-tile-stage {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 70px;
    width: 100%;
    background: var(--ls-surface-stage, #111110);
  }
  .ls-ix-cw-tile-stage img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .ls-ix-cw-tile-title {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 640;
    line-height: 1.3;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .ls-ix-cw-tile-maker {
    font-size: 12px;
    line-height: 1.3;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-cw-tile-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    margin-top: auto;
    padding-top: 4px;
  }
  .ls-ix-cw-code {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-cw-loupe-btn {
    appearance: none;
    padding: 3px 8px;
    border: 1px solid rgba(236, 230, 218, 0.28);
    border-radius: var(--ls-radius-control, 2px);
    background: transparent;
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    cursor: pointer;
  }
  .ls-ix-cw-loupe-btn:hover {
    border-color: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-cw-specimen {
    padding: 9px 18px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-cw-specimen-note { margin: 4px 0 0; }
  .ls-ix-cw-feedback {
    padding: 12px 18px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
    font-size: 13.5px;
    line-height: 1.48;
  }
  .ls-ix-cw-feedback.is-warn {
    border-top-color: var(--ls-semantic-no-paper, #A12328);
  }
  .ls-ix-cw-eval-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
  }
  .ls-ix-cw-score-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .ls-ix-cw-score-chip {
    padding: 2px 8px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-cw-score-chip.is-good {
    border-color: var(--ls-semantic-ok-paper, #1F5E32);
    color: var(--ls-semantic-ok-paper, #1F5E32);
  }
  .ls-ix-cw-score-chip.is-warn {
    border-color: var(--ls-semantic-no-paper, #A12328);
    color: var(--ls-semantic-no-paper, #A12328);
  }
  .ls-ix-cw-eval-body { margin-top: 6px; color: var(--ls-ink-paper, #191816); }
  .ls-ix-cw-ref-rationale { margin-top: 4px; color: var(--ls-ink-paper-2, #524E46); }
  .ls-ix-cw-sent-note {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    color: var(--ls-semantic-ok-paper, #1F5E32);
  }
  .ls-ix-cw-rack {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 14px;
    padding: 10px 18px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-cw-rack-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .ls-ix-cw-btn {
    appearance: none;
    min-height: 36px;
    padding: 6px 14px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 660;
    cursor: pointer;
  }
  .ls-ix-cw-btn.is-primary {
    border-color: var(--ls-surface-stage, #111110);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-cw-btn:disabled {
    opacity: 1;
    border-style: dashed;
    border-color: var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper-2, #524E46);
    cursor: not-allowed;
  }
  .ls-ix-cw-btn:focus-visible {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: 2px;
  }
  .ls-ix-cw-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 9999;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(17, 17, 16, 0.72);
  }
  .ls-ix-cw-modal {
    width: 100%;
    max-width: 720px;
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
  .ls-ix-cw-modal-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .ls-ix-cw-modal-title {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 16px;
    font-weight: 740;
  }
  .ls-ix-cw-modal-stage {
    position: relative;
    background: var(--ls-surface-stage, #111110);
    padding: 10px;
    border: 1px solid rgba(236, 230, 218, 0.2);
    overflow: hidden;
    cursor: zoom-in;
  }
  .ls-ix-cw-modal-stage.is-zoomed { cursor: zoom-out; }
  .ls-ix-cw-modal-stage img {
    width: 100%;
    max-height: 380px;
    object-fit: contain;
    display: block;
    transition: transform 0.16s ease;
    transform-origin: var(--ls-zoom-x, 50%) var(--ls-zoom-y, 50%);
  }
  .ls-ix-cw-modal-stage[data-zoom="4"] img { transform: scale(2.2); }
  .ls-ix-cw-modal-stage[data-zoom="8"] img { transform: scale(3.6); }
  .ls-ix-cw-modal-foot {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .ls-ix-cw-modal-meta {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-2, #524E46);
  }
  @media (max-width: 600px) {
    .ls-ix-cw-mini,
    .ls-ix-cw-loupe-btn,
    .ls-ix-cw-input,
    .ls-ix-cw-btn {
      min-height: 44px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ls-ix-cw-slot,
    .ls-ix-cw-tile,
    .ls-ix-cw-modal-stage img {
      transition: none;
    }
  }
}
`;
  document.head.appendChild(style);
}

/**
 * LS-I4: Mount a data-driven Curation & Sequencing Wall.
 *
 * @param {HTMLElement} container
 * @param {Object} [cfg]
 * @param {Object} [ctx]
 * @returns {{ el: HTMLElement, getState: () => Object, getSequence: () => Array, getStatement: () => string, evaluate: () => Object|null, setViewMode: (m: string) => void, reset: () => void, destroy: () => void } | null}
 */
export function mountCurationWall(container, cfg = {}, ctx = {}) {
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

  const uid = ++cwInstanceSeq;
  const items = normalizeItems(cfg.items || cfg.plates || cfg.cards, ctx);
  const itemById = new Map(items.map((it) => [it.id, it]));
  const slotCount = clamp(Number(cfg.slotCount ?? 5), 2, Math.min(8, Math.max(2, items.length)));
  const showStatement = cfg.showStatement !== false;
  const onSubmitForCrit = typeof cfg.onSubmitForCrit === 'function'
    ? cfg.onSubmitForCrit
    : (typeof ctx?.onSubmitForCrit === 'function' ? ctx.onSubmitForCrit : null);
  const canSubmitCrit = Boolean(cfg.enableAiCrit || onSubmitForCrit);

  const refInput = Array.isArray(cfg.referenceOrder) ? cfg.referenceOrder : cfg.referenceSequence;
  const referenceIds = (Array.isArray(refInput) && refInput.length >= 1)
    ? refInput.map(String).slice(0, slotCount)
    : (() => {
        const clean = items.filter((p) => !p.isDud && !p.isSecondaryDuplicate);
        const seenGroups = new Set();
        const deduped = [];
        for (const p of clean) {
          if (p.duplicateGroup && seenGroups.has(p.duplicateGroup)) continue;
          if (p.duplicateGroup) seenGroups.add(p.duplicateGroup);
          deduped.push(p);
        }
        const opener = deduped.find((p) => p.role === 'opener') || deduped[0];
        const closer = [...deduped].reverse().find((p) => p.role === 'closer' && p.id !== opener?.id) || deduped[deduped.length - 1];
        const middle = deduped.filter((p) => p.id !== opener?.id && p.id !== closer?.id).slice(0, Math.max(0, slotCount - 2));
        return [opener, ...middle, closer].filter(Boolean).slice(0, slotCount).map((p) => p.id);
      })();

  const rubricNotesById = cfg.rubricNotes || cfg.referenceNotes || {};
  const referenceRationale = cfg.referenceRationale || cfg.referenceNote
    || 'Master Reference opens with an unambiguous establishing plate, cuts near-duplicates and weak outliers, balances visual rhythm across slots, and closes with clear resolution.';

  const state = {
    slots: Array(slotCount).fill(null),
    statement: '',
    viewMode: 'yours',
    evaluated: false,
    lastEval: null,
    dragPayload: null,
    activeSpecimenId: items.find((p) => p.back)?.id || items[0]?.id || null,
  };

  let activeModalClose = null;

  container.innerHTML = `
    <section class="ls-ix-cw-shell" data-ls-ix="curation-wall" aria-label="${esc(cfg.title || 'Curation & Sequencing Wall')}">
      <header class="ls-ix-cw-head">
        <div>
          <h3 class="ls-ix-cw-title">${esc(cfg.title || 'Curation & Sequencing Wall')}</h3>
        </div>
        <div class="ls-ix-cw-status" aria-live="polite">
          <span data-cw-status>0 / ${slotCount} Exhibits Placed</span>
        </div>
      </header>
      <div class="ls-ix-cw-prompt">
        ${esc(cfg.prompt || `Select and sequence ${slotCount} exhibits from the ${items.length} candidates below. Cut duplicates and outliers, anchor your opener and closer, and balance progression across the rail.`)}
      </div>

      <div class="ls-ix-cw-rail">
        <div class="ls-ix-cw-rail-head">
          <span class="ls-ix-cw-rail-label" data-cw-rail-label>Curation rail · ${slotCount} slots</span>
          <div class="ls-ix-cw-chips" role="group" aria-label="Sequence view">
            <button type="button" class="ls-ix-cw-chip" data-cw-view="yours" aria-pressed="true">Your Sequence</button>
            <button type="button" class="ls-ix-cw-chip" data-cw-view="reference" aria-pressed="false" disabled title="Place at least one exhibit to unlock the Master Reference">Master Reference</button>
          </div>
        </div>
        <div class="ls-ix-cw-slots" data-cw-slots></div>
      </div>

      ${showStatement ? `
        <div class="ls-ix-cw-statement">
          <div class="ls-ix-cw-statement-head">
            <label for="ls-cw-stmt-${uid}">${esc(cfg.statementPrompt || cfg.statementLabel || 'Curatorial Rationale (optional · 1 sentence)')}</label>
            <span data-cw-word-count>0 words</span>
          </div>
          <input id="ls-cw-stmt-${uid}" type="text" class="ls-ix-cw-input" maxlength="240"
            placeholder="${esc(cfg.statementPlaceholder || 'State in one concise sentence the organizing principle behind your sequence…')}"
            data-cw-statement>
        </div>
      ` : ''}

      <div class="ls-ix-cw-tray-head">
        <span>Candidate exhibits · ${items.length} items</span>
        <span>Click or press Enter/Space to place · Use Loupe for 4×/8× inspection</span>
      </div>
      <div class="ls-ix-cw-tray" data-cw-tray></div>
      <div data-cw-specimen></div>

      <div class="ls-ix-cw-feedback" data-cw-feedback hidden role="status" aria-live="polite"></div>

      <footer class="ls-ix-cw-rack">
        <div class="ls-ix-cw-rack-group">
          <button type="button" class="ls-ix-cw-btn is-primary" data-cw-eval disabled>Evaluate Sequence</button>
          ${canSubmitCrit ? `<button type="button" class="ls-ix-cw-btn" data-cw-crit disabled>Send to AI Critique Panel →</button>` : ''}
        </div>
        <div class="ls-ix-cw-rack-group">
          <button type="button" class="ls-ix-cw-btn" data-cw-clear>Clear Rail</button>
        </div>
      </footer>
    </section>
  `;

  const rootEl = container.querySelector('[data-ls-ix="curation-wall"]');
  const statusEl = rootEl.querySelector('[data-cw-status]');
  const railLabelEl = rootEl.querySelector('[data-cw-rail-label]');
  const slotsEl = rootEl.querySelector('[data-cw-slots]');
  const trayEl = rootEl.querySelector('[data-cw-tray]');
  const specimenEl = rootEl.querySelector('[data-cw-specimen]');
  const statementInput = rootEl.querySelector('[data-cw-statement]');
  const wordCountEl = rootEl.querySelector('[data-cw-word-count]');
  const feedbackEl = rootEl.querySelector('[data-cw-feedback]');
  const evalBtn = rootEl.querySelector('[data-cw-eval]');
  const critBtn = rootEl.querySelector('[data-cw-crit]');
  const clearBtn = rootEl.querySelector('[data-cw-clear]');
  const viewYoursBtn = rootEl.querySelector('[data-cw-view="yours"]');
  const viewRefBtn = rootEl.querySelector('[data-cw-view="reference"]');

  function filledCount() { return state.slots.filter(Boolean).length; }
  function firstEmptySlot() { return state.slots.findIndex((id) => !id); }
  function slotIndexOf(itemId) { return state.slots.indexOf(itemId); }

  function openLoupeModal(itemId) {
    if (activeModalClose) activeModalClose();
    const item = itemById.get(itemId);
    if (!item || typeof document === 'undefined') return;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const isPlaced = slotIndexOf(item.id) !== -1;
    let zoomLevel = 1; // 1 | 4 | 8

    const modalAc = new AbortController();
    const backdrop = document.createElement('div');
    backdrop.className = 'ls-ix-cw-modal-backdrop';
    backdrop.innerHTML = `
      <div class="ls-ix-cw-modal" role="dialog" aria-modal="true" aria-label="Loupe inspection: ${esc(item.title)}">
        <div class="ls-ix-cw-modal-head">
          <strong class="ls-ix-cw-modal-title">${esc(item.code)} · ${esc(item.title)}</strong>
          <div class="ls-ix-cw-rack-group">
            <div class="ls-ix-cw-chips" role="group" aria-label="Magnification level">
              <button type="button" class="ls-ix-cw-chip" data-zoom-btn="1" aria-pressed="true">1×</button>
              <button type="button" class="ls-ix-cw-chip" data-zoom-btn="4" aria-pressed="false">4×</button>
              <button type="button" class="ls-ix-cw-chip" data-zoom-btn="8" aria-pressed="false">8×</button>
            </div>
            <button type="button" class="ls-ix-cw-btn" data-close>Close</button>
          </div>
        </div>
        <div class="ls-ix-cw-modal-stage" data-zoom-stage data-zoom="1">
          <img src="${esc(item.src)}" alt="${esc(item.alt)}">
        </div>
        ${renderItemSpecimenHtml(item, { inModal: true })}
        <div class="ls-ix-cw-modal-foot">
          <span class="ls-ix-cw-modal-meta">
            Weight: ${esc(item.weight)}${item.note ? ` · ${esc(item.note)}` : ''}
          </span>
          <button type="button" class="ls-ix-cw-btn is-primary" data-toggle-place>
            ${isPlaced ? 'Remove from Rail' : 'Place on Rail'}
          </button>
        </div>
      </div>
    `;

    const stage = backdrop.querySelector('[data-zoom-stage]');
    const zoomBtns = [...backdrop.querySelectorAll('[data-zoom-btn]')];

    const applyZoom = (nextZoom) => {
      zoomLevel = nextZoom;
      stage.dataset.zoom = String(zoomLevel);
      stage.classList.toggle('is-zoomed', zoomLevel > 1);
      zoomBtns.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.zoomBtn) === zoomLevel)));
    };

    const updatePan = (e) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
      const py = clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100);
      stage.style.setProperty('--ls-zoom-x', `${px.toFixed(1)}%`);
      stage.style.setProperty('--ls-zoom-y', `${py.toFixed(1)}%`);
    };

    stage.addEventListener('click', (e) => {
      updatePan(e);
      applyZoom(zoomLevel === 1 ? 4 : zoomLevel === 4 ? 8 : 1);
    }, { signal: modalAc.signal });
    stage.addEventListener('pointermove', (e) => {
      if (zoomLevel > 1) updatePan(e);
    }, { signal: modalAc.signal });
    zoomBtns.forEach((btn) => {
      btn.addEventListener('click', () => applyZoom(Number(btn.dataset.zoomBtn)), { signal: modalAc.signal });
    });

    const close = () => {
      modalAc.abort();
      backdrop.remove();
      activeModalClose = null;
      if (prevFocus && typeof prevFocus.focus === 'function') {
        prevFocus.focus();
      }
    };

    activeModalClose = close;
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); }, { signal: modalAc.signal });
    backdrop.querySelector('[data-close]').addEventListener('click', close, { signal: modalAc.signal });
    backdrop.querySelector('[data-toggle-place]').addEventListener('click', () => {
      togglePlaceItem(item.id);
      close();
    }, { signal: modalAc.signal });
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); }, { signal: modalAc.signal });

    document.body.appendChild(backdrop);
  }

  function togglePlaceItem(itemId) {
    if (state.viewMode === 'reference') setViewMode('yours');
    const existing = slotIndexOf(itemId);
    if (existing !== -1) {
      state.slots[existing] = null;
    } else {
      const idx = firstEmptySlot();
      if (idx === -1) return;
      state.slots[idx] = itemId;
    }
    render();
  }

  function moveSlot(idx, delta, focusMoved = false) {
    const target = idx + delta;
    if (target < 0 || target >= slotCount) return;
    const tmp = state.slots[idx];
    state.slots[idx] = state.slots[target];
    state.slots[target] = tmp;
    render();
    if (focusMoved) {
      slotsEl.querySelector(`[data-drop-slot="${target}"]`)?.focus();
    }
  }

  function removeSlot(idx) {
    state.slots[idx] = null;
    render();
  }

  function setViewMode(mode) {
    if (mode !== 'yours' && mode !== 'reference') return;
    if (mode === 'reference' && !state.evaluated && filledCount() === 0) return;
    state.viewMode = mode;
    viewYoursBtn.setAttribute('aria-pressed', String(mode === 'yours'));
    viewRefBtn.setAttribute('aria-pressed', String(mode === 'reference'));
    renderWall();
  }

  function evaluateSequence() {
    const ids = state.slots.filter(Boolean);
    if (ids.length < slotCount) return null;

    const evalResult = scoreCurationSequence(ids, referenceIds, { items, slotCount, passScore: cfg.passScore });
    state.evaluated = true;
    state.lastEval = {
      ...evalResult,
      detail: `Sequence scored ${evalResult.score}/100 (${evalResult.codes.join(' → ')})`,
      statement: state.statement.trim(),
    };

    viewRefBtn.disabled = false;
    feedbackEl.hidden = false;
    feedbackEl.classList.toggle('is-warn', !evalResult.passed);
    const { duplicates, editing, anchors, rhythm } = evalResult.breakdown;
    feedbackEl.innerHTML = `
      <div class="ls-ix-cw-eval-head">
        <strong>Curation Evaluation · ${evalResult.score}/100</strong>
        <div class="ls-ix-cw-score-chips">
          <span class="ls-ix-cw-score-chip ${duplicates.ok ? 'is-good' : 'is-warn'}">Duplicates: ${duplicates.pts}/25</span>
          <span class="ls-ix-cw-score-chip ${editing.ok ? 'is-good' : 'is-warn'}">Selection Cut: ${editing.pts}/25</span>
          <span class="ls-ix-cw-score-chip ${anchors.ok ? 'is-good' : ''}">Opener/Closer: ${anchors.pts}/25</span>
          <span class="ls-ix-cw-score-chip ${rhythm.ok ? 'is-good' : ''}">Rhythm: ${rhythm.pts}/25</span>
        </div>
      </div>
      <div class="ls-ix-cw-eval-body">${esc(evalResult.critiques.join(' '))}</div>
      <div class="ls-ix-cw-ref-rationale">
        <strong>Master Reference:</strong> ${esc(referenceRationale)}
        <em>Use "Master Reference" above to compare the annotated sequence.</em>
      </div>
    `;

    try {
      if (typeof cfg.onScore === 'function') cfg.onScore(state.lastEval.ratio, state.lastEval);
      if (typeof cfg.onComplete === 'function') cfg.onComplete(state.lastEval);
    } catch (err) {
      reportDiagnostic('CALLBACK_ERR', 'mountCurationWall', err, ctx);
    }
    return state.lastEval;
  }

  function renderWall() {
    const isRef = state.viewMode === 'reference';
    const activeIds = isRef ? referenceIds : state.slots;
    railLabelEl.textContent = isRef
      ? `Master reference sequence · ${slotCount} annotated slots`
      : `Curation rail · ${slotCount} slots`;

    slotsEl.innerHTML = Array.from({ length: slotCount }, (_, idx) => {
      const id = activeIds[idx] || null;
      const item = id ? itemById.get(id) : null;
      const roleTag = idx === 0 ? 'Opener' : idx === slotCount - 1 ? 'Closer' : `Slot ${idx + 1}`;
      if (!item) {
        return `
          <div class="ls-ix-cw-slot" data-drop-slot="${idx}">
            <div class="ls-ix-cw-slot-head">
              <span class="ls-ix-cw-slot-num">${pad2(idx + 1)}</span>
              <span class="ls-ix-cw-slot-role">${roleTag}</span>
            </div>
            <div class="ls-ix-cw-empty-mat">Assign an exhibit from the candidate tray below</div>
          </div>
        `;
      }

      const refNote = rubricNotesById[item.id] || item.refNote || item.note || '';
      return `
        <div class="ls-ix-cw-slot is-filled" data-drop-slot="${idx}" draggable="${!isRef}" data-drag-slot="${idx}"
          tabindex="${isRef ? -1 : 0}"
          aria-label="Slot ${idx + 1} (${roleTag}): ${esc(item.title)}. Use Left and Right arrows to reorder, Delete to remove.">
          <div class="ls-ix-cw-slot-head">
            <span class="ls-ix-cw-slot-num">${pad2(idx + 1)}</span>
            <span class="ls-ix-cw-slot-role">${roleTag}</span>
          </div>
          <div class="ls-ix-cw-mat">
            <img src="${esc(item.src)}" alt="${esc(item.alt)}" loading="lazy">
          </div>
          <div class="ls-ix-cw-slot-meta">
            <span class="ls-ix-cw-slot-title" title="${esc(item.title)}">${esc(item.title)}</span>
            <span class="ls-ix-cw-slot-code">${esc(item.code)}</span>
          </div>
          ${isRef
            ? (refNote ? `<div class="ls-ix-cw-ref-note">${esc(refNote)}</div>` : '')
            : `
              <div class="ls-ix-cw-slot-actions">
                <button type="button" class="ls-ix-cw-mini" data-act="left" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Move slot ${idx + 1} left">←</button>
                <button type="button" class="ls-ix-cw-mini" data-act="right" data-idx="${idx}" ${idx === slotCount - 1 ? 'disabled' : ''} aria-label="Move slot ${idx + 1} right">→</button>
                <button type="button" class="ls-ix-cw-mini" data-act="loupe" data-id="${esc(item.id)}" aria-label="Inspect ${esc(item.code)} in loupe">⊕</button>
                <button type="button" class="ls-ix-cw-mini is-remove" data-act="remove" data-idx="${idx}" aria-label="Remove ${esc(item.code)} from slot ${idx + 1}">×</button>
              </div>
            `}
        </div>
      `;
    }).join('');

    slotsEl.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.act;
        if (act === 'left') moveSlot(Number(btn.dataset.idx), -1, false);
        else if (act === 'right') moveSlot(Number(btn.dataset.idx), 1, false);
        else if (act === 'remove') removeSlot(Number(btn.dataset.idx));
        else if (act === 'loupe') openLoupeModal(btn.dataset.id);
      }, { signal });
    });

    if (!isRef) {
      slotsEl.querySelectorAll('[data-drop-slot]').forEach((slotEl) => {
        const targetIdx = Number(slotEl.dataset.dropSlot);
        slotEl.addEventListener('keydown', (e) => {
          if (e.target.closest('button')) return;
          if (!state.slots[targetIdx]) return;
          if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); moveSlot(targetIdx, -1, true); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); moveSlot(targetIdx, 1, true); }
          else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); removeSlot(targetIdx); }
        }, { signal });
        slotEl.addEventListener('dragstart', (e) => {
          const fromIdx = Number(slotEl.dataset.dragSlot);
          if (!state.slots[fromIdx]) { e.preventDefault(); return; }
          state.dragPayload = { kind: 'slot', index: fromIdx };
          e.dataTransfer?.setData('text/plain', String(fromIdx));
        }, { signal });
        slotEl.addEventListener('dragover', (e) => {
          e.preventDefault();
          slotEl.classList.add('is-drag-over');
        }, { signal });
        slotEl.addEventListener('dragleave', () => slotEl.classList.remove('is-drag-over'), { signal });
        slotEl.addEventListener('drop', (e) => {
          e.preventDefault();
          slotEl.classList.remove('is-drag-over');
          const p = state.dragPayload;
          state.dragPayload = null;
          if (!p) return;
          if (p.kind === 'slot' && p.index !== targetIdx) {
            const tmp = state.slots[targetIdx];
            state.slots[targetIdx] = state.slots[p.index];
            state.slots[p.index] = tmp;
            render();
          } else if (p.kind === 'candidate' && p.id) {
            const prevIdx = slotIndexOf(p.id);
            if (prevIdx !== -1) state.slots[prevIdx] = null;
            state.slots[targetIdx] = p.id;
            render();
          }
        }, { signal });
      });
    }
  }

  function renderTray() {
    trayEl.innerHTML = items.map((item) => {
      const placedIdx = slotIndexOf(item.id);
      const isPlaced = placedIdx !== -1;
      return `
        <div class="ls-ix-cw-tile${isPlaced ? ' is-selected' : ''}" role="button" tabindex="0"
          draggable="true" data-item-id="${esc(item.id)}"
          aria-pressed="${isPlaced}"
          aria-label="Exhibit ${esc(item.code)}, ${esc(item.title)}${isPlaced ? `, placed in slot ${placedIdx + 1}` : ', press Enter or Space to assign'}">
          <div class="ls-ix-cw-tile-stage">
            <img src="${esc(item.src)}" alt="${esc(item.alt)}" loading="lazy">
          </div>
          <div class="ls-ix-cw-tile-title">${esc(item.title)}</div>
          ${item.maker ? `<div class="ls-ix-cw-tile-maker">${esc(item.maker)}</div>` : ''}
          <div class="ls-ix-cw-tile-foot">
            <span class="ls-ix-cw-code">${esc(item.code)}${isPlaced ? ` · ${pad2(placedIdx + 1)}` : ''}</span>
            <button type="button" class="ls-ix-cw-loupe-btn" data-loupe-id="${esc(item.id)}" aria-label="Loupe inspect ${esc(item.code)}">4×/8× Loupe</button>
          </div>
        </div>
      `;
    }).join('');

    trayEl.querySelectorAll('[data-item-id]').forEach((tile) => {
      const id = tile.dataset.itemId;
      const showSpec = () => {
        if (state.activeSpecimenId !== id) {
          state.activeSpecimenId = id;
          renderSpecimenBar();
        }
      };
      tile.addEventListener('pointerenter', showSpec, { signal });
      tile.addEventListener('focus', showSpec, { signal });
      tile.addEventListener('click', (e) => {
        if (e.target.closest('[data-loupe-id]')) return;
        showSpec();
        togglePlaceItem(id);
      }, { signal });
      tile.addEventListener('keydown', (e) => {
        if (e.target.closest('[data-loupe-id]')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePlaceItem(id);
        }
      }, { signal });
      tile.addEventListener('dragstart', (e) => {
        state.dragPayload = { kind: 'candidate', id };
        e.dataTransfer?.setData('text/plain', id);
      }, { signal });
    });

    trayEl.querySelectorAll('[data-loupe-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openLoupeModal(btn.dataset.loupeId);
      }, { signal });
    });
  }

  function renderSpecimenBar() {
    if (!specimenEl) return;
    const active = (state.activeSpecimenId && itemById.get(state.activeSpecimenId))
      || items.find((p) => p.back)
      || items[0];
    specimenEl.innerHTML = active && active.back
      ? renderItemSpecimenHtml(active, { bar: true })
      : '';
  }

  function render() {
    const count = filledCount();
    const refLocked = !state.evaluated && count === 0;
    statusEl.textContent = `${count} / ${slotCount} Exhibits Placed`;
    evalBtn.disabled = count < slotCount;
    if (critBtn) critBtn.disabled = count < slotCount;
    viewRefBtn.disabled = refLocked;
    viewRefBtn.title = refLocked
      ? 'Place at least one exhibit to unlock the Master Reference'
      : 'Compare your sequence with the Master Reference';
    if (refLocked && state.viewMode === 'reference') {
      state.viewMode = 'yours';
      viewYoursBtn.setAttribute('aria-pressed', 'true');
      viewRefBtn.setAttribute('aria-pressed', 'false');
    }
    renderWall();
    renderTray();
    renderSpecimenBar();
  }

  if (statementInput) {
    statementInput.addEventListener('input', () => {
      state.statement = statementInput.value;
      const words = state.statement.trim() ? state.statement.trim().split(/\s+/).length : 0;
      if (wordCountEl) wordCountEl.textContent = `${words} word${words === 1 ? '' : 's'}`;
    }, { signal });
  }

  viewYoursBtn.addEventListener('click', () => setViewMode('yours'), { signal });
  viewRefBtn.addEventListener('click', () => setViewMode('reference'), { signal });
  evalBtn.addEventListener('click', () => evaluateSequence(), { signal });

  if (critBtn) {
    critBtn.addEventListener('click', () => {
      const seq = state.slots.filter(Boolean).map((id) => itemById.get(id)).filter(Boolean);
      const evaluation = state.lastEval || evaluateSequence();
      const payload = {
        sequence: seq.map((p) => ({ id: p.id, code: p.code, title: p.title, src: p.src, weight: p.weight })),
        statement: state.statement.trim(),
        evaluation,
      };
      if (onSubmitForCrit) {
        try {
          onSubmitForCrit(payload);
        } catch (err) {
          reportDiagnostic('CRIT_HANDOFF_ERR', 'mountCurationWall', err, ctx);
        }
      }
      const sentNote = `<div class="ls-ix-cw-sent-note"><strong>Sequence submitted (${esc(seq.map((p) => p.code).join(' → '))})</strong> — handed to the Virtual Critique Panel.</div>`;
      if (feedbackEl.hidden) {
        feedbackEl.hidden = false;
        feedbackEl.classList.remove('is-warn');
        feedbackEl.innerHTML = sentNote;
      } else if (!feedbackEl.innerHTML.includes('handed to the Virtual Critique Panel')) {
        feedbackEl.insertAdjacentHTML('beforeend', sentNote);
      }
    }, { signal });
  }

  function reset() {
    state.slots = Array(slotCount).fill(null);
    state.evaluated = false;
    state.lastEval = null;
    state.viewMode = 'yours';
    viewYoursBtn.setAttribute('aria-pressed', 'true');
    viewRefBtn.setAttribute('aria-pressed', 'false');
    feedbackEl.hidden = true;
    feedbackEl.innerHTML = '';
    render();
  }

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
    getState: () => ({
      slots: [...state.slots],
      statement: state.statement.trim(),
      viewMode: state.viewMode,
      evaluated: state.evaluated,
      lastEval: state.lastEval,
    }),
    getSequence: () => state.slots.map((id) => (id ? itemById.get(id) : null)),
    getStatement: () => state.statement.trim(),
    evaluate: evaluateSequence,
    setViewMode,
    reset,
    destroy,
  };
}
