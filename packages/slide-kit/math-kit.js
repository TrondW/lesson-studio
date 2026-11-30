/**
 * Lesson Studio · Mathematics, Pluggable Equation Machine & Coupled Balance Kit (math-kit.js)
 *
 * Implements DESIGN_SYSTEM.md & COMPONENT_GUIDE.md Family 04 (`LS-M1`–`LS-M7`):
 *   LS-M1 mountFormulaPlate       — KaTeX formula plate + "Where" table + non-color-only variable badges
 *   LS-M2 mountWorkedDerivation   — Sequential line-by-line derivation reveal
 *   LS-M3 mountEquationMachine    — Pluggable 3-tier Symbolic → Substituted → Evaluated engine
 *                                   + interactive engraved SVG schematic with `direct-manip.js`
 *         registerEquationLaw(id, spec) / getEquationLaw(id) / listEquationLaws()
 *         Built-in domain-neutral laws: `wave-speed` (v = f λ) & `ohms-law` (V = I R)
 *   LS-M5 mountTabs               — Accessible comparison tabs (`role="tablist"`, `hidden="until-found"`)
 *   LS-M6 mountTermPopovers       — Native `popover` term-on-demand reminder wiring
 *   LS-M7 mountCoupledBalance     — Generalized constant-product / constant-ratio / constant-sum tradeoff balance
 *
 * Every mount function returns `{ el, destroy, ... }` with full `AbortController` cleanup.
 */

import { bindSvgDrag, handleSvg } from './direct-manip.js';
import { pal, engravingSvg, engText, engLine, engAsmeDimH } from './engraving-kit.js';
import { renderTexToHtml, typesetMathInElement } from './math-format.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function typeset(el) {
  if (!el) return;
  try {
    typesetMathInElement(el);
  } catch (err) {
    console.error({
      code: 'LS_MATH_KATEX_AUTO',
      component: 'math-kit',
      detail: err?.message || String(err),
    });
  }
}

function setTex(el, tex, displayMode = false) {
  if (!el) return;
  el.innerHTML = renderTexToHtml(tex, displayMode);
}

// ── Pluggable Equation Law Registry (`LS-M3`) ──
const EQUATION_REGISTRY = new Map();

/**
 * Register a custom quantitative equation law for `mountEquationMachine` without forking core.
 *
 * @param {string} id - Unique law identifier (e.g., 'wave-speed', 'ohms-law')
 * @param {Object} spec - Law specification:
 *   { label, symbolicTex, symbolicNote, where, vars, evaluate(values, ctx), renderFigure?(values, ctx), onDrag?(varKey, pt, values, ctx) }
 */
export function registerEquationLaw(id, spec) {
  if (!id || typeof id !== 'string') {
    throw new TypeError('registerEquationLaw requires a non-empty string id.');
  }
  if (!spec || typeof spec.evaluate !== 'function' || !Array.isArray(spec.vars)) {
    throw new TypeError(`registerEquationLaw("${id}") requires { vars: Array, evaluate: Function }.`);
  }
  const normalized = { ...spec, id };
  EQUATION_REGISTRY.set(id, normalized);
  return normalized;
}

export function getEquationLaw(id) {
  return EQUATION_REGISTRY.get(id) || null;
}

export function listEquationLaws() {
  return [...EQUATION_REGISTRY.keys()];
}

// Built-in Domain-Neutral Law 1: Wave Speed (v = f λ)
registerEquationLaw('wave-speed', {
  label: 'Wave Speed (v = f\u03BB)',
  symbolicTex: 'v = f \\cdot \\lambda',
  symbolicNote: 'Wave propagation speed equals frequency multiplied by wavelength.',
  where: [
    ['v', 'wave propagation speed through the medium, in meters per second (m/s)'],
    ['f', 'oscillation frequency in cycles per second, in hertz (Hz)'],
    ['\\lambda', 'spatial distance between consecutive wave crests, in meters (m)'],
  ],
  vars: [
    { key: 'f', label: 'Frequency f', unit: 'Hz', min: 1, max: 20, step: 0.5, initial: 4, badge: '[1]', fmt: (v) => `${Number(v).toFixed(1)} Hz` },
    { key: 'lambda', label: 'Wavelength \u03BB', unit: 'm', min: 0.5, max: 5.0, step: 0.1, initial: 2.0, badge: '[2]', fmt: (v) => `${Number(v).toFixed(1)} m` },
  ],
  evaluate({ f, lambda }) {
    const v = f * lambda;
    const period = 1 / Math.max(0.01, f);
    return {
      value: v,
      substitutedTex: `v = ${f.toFixed(1)}\\text{ Hz} \\times ${lambda.toFixed(1)}\\text{ m}`,
      valueText: `${v.toFixed(1)} m/s`,
      meterPct: clamp((v / 100) * 100, 2, 100),
      sensitivity: `Period T = ${(period * 1000).toFixed(0)} ms \u2014 doubling either frequency or wavelength doubles propagation speed.`,
    };
  },
  onDrag(varKey, pt) {
    if (varKey === 'lambda') {
      const startX = 64;
      const pxPerMeter = 76;
      return clamp((pt.x - startX) / pxPerMeter, 0.5, 5.0);
    }
    if (varKey === 'f') {
      const barLeft = 64;
      const barW = 432;
      return clamp(1 + ((pt.x - barLeft) / barW) * 19, 1, 20);
    }
    return null;
  },
  renderFigure({ f, lambda }, ctx = {}) {
    const mode = ctx.mode || 'vellum';
    const P = pal(mode, ctx.el);
    const W = 560;
    const H = 320;
    const x0 = 64;
    const x1 = 496;
    const midY = 148;
    const amp = 44;
    const pxPerMeter = 76;
    const wavePx = lambda * pxPerMeter;
    const crest1X = x0;
    const crest2X = clamp(x0 + wavePx, x0 + 38, x1 - 12);
    const axisY = midY + amp + 14;

    const pts = [];
    const cyclePts = [];
    for (let i = 0; i <= 180; i++) {
      const x = x0 + (i / 180) * (x1 - x0);
      const phase = ((x - x0) / wavePx) * Math.PI * 2;
      const y = midY - Math.cos(phase) * amp;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      if (x <= crest2X + 0.5) {
        cyclePts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
    }
    const cycleFill = cyclePts.length > 1
      ? `M${crest1X.toFixed(1)},${midY} L${cyclePts.join(' L')} L${crest2X.toFixed(1)},${midY} Z`
      : '';

    // Spatial graduated scale along axisY (0 m to 5.5 m)
    const meterTicks = [];
    for (let dm = 0; dm <= 55; dm += 5) {
      const m = dm / 10;
      const tx = x0 + m * pxPerMeter;
      if (tx > x1 + 1) break;
      const major = dm % 10 === 0;
      meterTicks.push(
        `<line x1="${tx.toFixed(1)}" y1="${axisY}" x2="${tx.toFixed(1)}" y2="${axisY + (major ? 7 : 4)}" stroke="${P.ink}" stroke-width="${major ? 1.05 : 0.7}" opacity="0.72"/>`
      );
      if (major) {
        meterTicks.push(
          engText(tx, axisY + 18, `${m.toFixed(0)} m`, mode, { c: P.ink2, a: 'middle', size: 11, w: 600, el: ctx.el })
        );
      }
    }

    // Frequency vernier track ticks (1, 5, 10, 15, 20 Hz)
    const freqTrackY = 272;
    const freqTicks = [1, 5, 10, 15, 20].map((hz) => {
      const fx = x0 + ((hz - 1) / 19) * (x1 - x0);
      return `
        <line x1="${fx.toFixed(1)}" y1="${freqTrackY - 4}" x2="${fx.toFixed(1)}" y2="${freqTrackY + 5}" stroke="${P.ink2}" stroke-width="0.9" opacity="0.65"/>
        ${engText(fx, freqTrackY + 17, hz === 1 || hz === 20 ? `${hz} Hz` : `${hz}`, mode, { c: P.ink2, a: hz === 1 ? 'start' : hz === 20 ? 'end' : 'middle', size: 10.5, w: 600, el: ctx.el })}
      `;
    }).join('');

    const freqHandleX = x0 + ((f - 1) / 19) * (x1 - x0);
    const v = f * lambda;
    const periodMs = (1000 / Math.max(0.01, f)).toFixed(0);

    // Velocity vector arrow positioned cleanly in upper-right pocket
    const arrowLen = clamp(24 + (v / 100) * 44, 24, 68);
    const arrowRight = x1;
    const arrowLeft = arrowRight - arrowLen;
    const arrowY = 82;

    const inner = `
      ${cycleFill ? `<path d="${cycleFill}" fill="${P.secondary}" opacity="0.11"/>` : ''}
      ${engLine(x0, midY, x1, midY, mode, { c: P.ink3, w: 0.85, d: '9 3 1.5 3', el: ctx.el })}
      ${engLine(crest1X, midY - amp, crest1X, axisY, mode, { c: P.secondary, w: 0.8, d: '3 3', el: ctx.el })}
      ${engLine(crest2X, midY - amp, crest2X, axisY, mode, { c: P.secondary, w: 0.8, d: '3 3', el: ctx.el })}
      ${engLine(x0, axisY, x1, axisY, mode, { c: P.ink, w: 1.1, el: ctx.el })}
      ${meterTicks.join('')}
      <path d="M${pts.join(' L')}" fill="none" stroke="${P.secondary}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="${crest1X.toFixed(1)}" cy="${(midY - amp).toFixed(1)}" r="4" fill="${P.accent}" stroke="${P.ink}" stroke-width="1"/>
      <circle cx="${crest2X.toFixed(1)}" cy="${(midY - amp).toFixed(1)}" r="4" fill="${P.accent}" stroke="${P.ink}" stroke-width="1"/>
      ${engAsmeDimH(crest1X, crest2X, 72, midY - amp, midY - amp, `\u03BB = ${lambda.toFixed(1)} m`, mode, { c: P.secondary, el: ctx.el })}
      ${engText(arrowRight, 69, `v = ${v.toFixed(1)} m/s`, mode, { c: P.alert, a: 'end', size: 13.5, w: 700, el: ctx.el })}
      <line x1="${arrowLeft.toFixed(1)}" y1="${arrowY}" x2="${(arrowRight - 7).toFixed(1)}" y2="${arrowY}" stroke="${P.alert}" stroke-width="1.8" stroke-linecap="round"/>
      <polygon points="${arrowRight.toFixed(1)},${arrowY} ${(arrowRight - 9).toFixed(1)},${arrowY - 4} ${(arrowRight - 9).toFixed(1)},${arrowY + 4}" fill="${P.alert}"/>
      ${engLine(x0, freqTrackY, x1, freqTrackY, mode, { c: P.ink2, w: 1.5, el: ctx.el })}
      ${freqTicks}
      ${engText(x0, freqTrackY - 14, `Oscillation rate f = ${f.toFixed(1)} Hz`, mode, { c: P.accentText, a: 'start', size: 11.5, w: 700, el: ctx.el })}
      ${engText(x1, freqTrackY - 14, `Period T = ${periodMs} ms`, mode, { c: P.ink2, a: 'end', size: 11.5, w: 600, el: ctx.el })}
      <rect x="${x0}" y="${midY - amp - 24}" width="${x1 - x0}" height="48" fill="transparent" data-dm-track="lambda"/>
      <rect x="${x0}" y="${freqTrackY - 18}" width="${x1 - x0}" height="36" fill="transparent" data-dm-track="f"/>
      ${handleSvg({
        id: 'lambda',
        x: crest2X,
        y: midY - amp,
        r: 7.5,
        axis: 'x',
        label: 'Wavelength lambda (drag crest horizontally)',
        min: 0.5,
        max: 5.0,
        now: lambda,
        valueText: `${lambda.toFixed(1)} meters`,
        active: ctx.activeDrag === 'lambda',
        dark: mode !== 'vellum',
      })}
      ${handleSvg({
        id: 'f',
        x: freqHandleX,
        y: freqTrackY,
        r: 7.5,
        axis: 'x',
        label: 'Frequency f (drag horizontally)',
        min: 1,
        max: 20,
        now: f,
        valueText: `${f.toFixed(1)} hertz`,
        active: ctx.activeDrag === 'f',
        dark: mode !== 'vellum',
      })}
    `;

    return engravingSvg('eq-wave', W, H, inner, {
      mode,
      plateNo: 'EQUATION PLATE · WAVE PROPAGATION',
      figRef: `v = ${f.toFixed(1)} Hz \u00D7 ${lambda.toFixed(1)} m = ${v.toFixed(1)} m/s`,
      ariaLabel: `Interactive wave schematic: frequency ${f.toFixed(1)} hertz, wavelength ${lambda.toFixed(1)} meters, wave speed ${v.toFixed(1)} meters per second.`,
      el: ctx.el,
    });
  },
});

// Built-in Domain-Neutral Law 2: Ohm's Law (V = I R)
registerEquationLaw('ohms-law', {
  label: "Ohm's Law (V = I R)",
  symbolicTex: 'V = I \\cdot R',
  symbolicNote: 'Voltage drop across an ohmic resistor equals current multiplied by resistance.',
  where: [
    ['V', 'electrical potential difference across the load, in volts (V)'],
    ['I', 'steady direct current flowing through the loop, in amperes (A)'],
    ['R', 'electrical resistance opposing current flow, in ohms (\u03A9)'],
  ],
  vars: [
    { key: 'I', label: 'Current I', unit: 'A', min: 0.2, max: 5.0, step: 0.1, initial: 1.5, badge: '[1]' },
    { key: 'R', label: 'Resistance R', unit: '\u03A9', min: 2, max: 50, step: 1, initial: 12, badge: '[2]' },
  ],
  evaluate({ I, R }) {
    const V = I * R;
    const powerW = V * I;
    return {
      value: V,
      substitutedTex: `V = ${I.toFixed(1)}\\text{ A} \\times ${R.toFixed(0)}\\,\\Omega`,
      valueText: `${V.toFixed(1)} V`,
      meterPct: clamp((V / 250) * 100, 2, 100),
      sensitivity: `Power dissipated P = VI = ${powerW.toFixed(1)} W \u2014 doubling resistance at fixed current doubles voltage drop.`,
    };
  },
  onDrag(varKey, pt) {
    if (varKey === 'R') {
      return clamp(2 + ((pt.x - 190) / 180) * 48, 2, 50);
    }
    if (varKey === 'I') {
      return clamp(0.2 + ((250 - pt.y) / 150) * 4.8, 0.2, 5.0);
    }
    return null;
  },
  renderFigure({ I, R }, ctx = {}) {
    const mode = ctx.mode || 'vellum';
    const P = pal(mode, ctx.el);
    const W = 560;
    const H = 320;
    const V = I * R;
    const powerW = V * I;

    const loopL = 104;
    const loopR = 456;
    const loopT = 98;
    const loopB = 248;
    const resX1 = 200;
    const resX2 = 360;

    // Zig-zag IEEE resistor symbol
    const teeth = 7;
    let resPath = `M${resX1},${loopT}`;
    const span = resX2 - resX1;
    for (let i = 0; i < teeth; i++) {
      const tx = resX1 + ((i + 0.5) / teeth) * span;
      const ty = loopT + (i % 2 === 0 ? -14 : 14);
      resPath += ` L${tx.toFixed(1)},${ty.toFixed(1)}`;
    }
    resPath += ` L${resX2},${loopT}`;

    const rHandleX = 190 + ((R - 2) / 48) * 180;
    const iHandleY = 250 - ((I - 0.2) / 4.8) * 150;
    const currentStroke = 1.4 + (I / 5.0) * 2.2;

    const inner = `
      <!-- Closed circuit loop -->
      <path d="M${loopL},${loopB} V${loopT} H${resX1} M${resX2},${loopT} H${loopR} V${loopB} H${loopL}" fill="none" stroke="${P.ink}" stroke-width="${currentStroke.toFixed(2)}" stroke-linejoin="round"/>
      <!-- DC Source symbol on left branch -->
      <rect x="${loopL - 18}" y="${(loopT + loopB) / 2 - 18}" width="36" height="36" fill="${P.bg}"/>
      ${engLine(loopL - 14, (loopT + loopB) / 2 - 6, loopL + 14, (loopT + loopB) / 2 - 6, mode, { c: P.alert, w: 2.2, el: ctx.el })}
      ${engLine(loopL - 8, (loopT + loopB) / 2 + 6, loopL + 8, (loopT + loopB) / 2 + 6, mode, { c: P.ink, w: 2.2, el: ctx.el })}
      ${engText(loopL - 26, (loopT + loopB) / 2 + 4, `${V.toFixed(1)} V`, mode, { c: P.alert, a: 'end', size: 12.5, w: 700, el: ctx.el })}
      <!-- Resistor load on top branch -->
      <path d="${resPath}" fill="none" stroke="${P.secondary}" stroke-width="2.1" stroke-linejoin="round"/>
      ${engText((resX1 + resX2) / 2, loopT - 26, `R = ${R.toFixed(0)} \u03A9`, mode, { c: P.secondary, size: 12.5, w: 700, el: ctx.el })}
      <!-- Live current & power telemetry inside loop -->
      ${engText((loopL + loopR) / 2, (loopT + loopB) / 2 - 4, `I = ${I.toFixed(1)} A`, mode, { c: P.accentText, size: 14, w: 700, el: ctx.el })}
      ${engText((loopL + loopR) / 2, (loopT + loopB) / 2 + 18, `Dissipated power P = ${powerW.toFixed(1)} W`, mode, { c: P.ink2, size: 11.5, italic: true, el: ctx.el })}
      <rect x="190" y="${loopT - 20}" width="180" height="40" fill="transparent" data-dm-track="R"/>
      <rect x="${loopR - 20}" y="100" width="40" height="150" fill="transparent" data-dm-track="I"/>
      ${handleSvg({
        id: 'R',
        x: rHandleX,
        y: loopT + 26,
        r: 7.5,
        axis: 'x',
        label: 'Resistance R (drag horizontally)',
        min: 2,
        max: 50,
        now: R,
        valueText: `${R.toFixed(0)} ohms`,
        active: ctx.activeDrag === 'R',
        dark: mode !== 'vellum',
      })}
      ${handleSvg({
        id: 'I',
        x: loopR,
        y: iHandleY,
        r: 7.5,
        axis: 'y',
        label: 'Current I (drag vertically)',
        min: 0.2,
        max: 5.0,
        now: I,
        valueText: `${I.toFixed(1)} amperes`,
        active: ctx.activeDrag === 'I',
        dark: mode !== 'vellum',
      })}
    `;

    return engravingSvg('eq-ohm', W, H, inner, {
      mode,
      plateNo: "EQUATION PLATE · OHM'S LAW CIRCUIT",
      figRef: `V = ${I.toFixed(1)} A \u00D7 ${R.toFixed(0)} \u03A9 = ${V.toFixed(1)} V`,
      ariaLabel: `Interactive circuit schematic: current ${I.toFixed(1)} amperes through ${R.toFixed(0)} ohms produces ${V.toFixed(1)} volts and ${powerW.toFixed(1)} watts.`,
      el: ctx.el,
    });
  },
});

/**
 * LS-M1: KaTeX Formula Plate with mandatory "Where" definition list and optional
 * non-color-only variable role badges (`[1]` solid, `[2]` dashed, `[=]` double underline).
 */
export function mountFormulaPlate(host, spec = {}) {
  const { tex = '', where = [], note = '' } = spec;
  const twoCol = where.length > 3 ? ' is-two-col' : '';
  host.innerHTML = `
    <div class="ls-eq">
      <div class="ls-eq-formula">$$${tex}$$</div>
      ${where.length ? `
        <dl class="ls-where${twoCol}">
          ${where.map(([sym, def, role]) => `
            <dt${role ? ` class="is-var-${esc(role)}"` : ''}>\\(${sym}\\)</dt>
            <dd>${def}</dd>
          `).join('')}
        </dl>
      ` : ''}
      ${note ? `<p class="ls-eq-note">${note}</p>` : ''}
    </div>
  `;
  const el = host.firstElementChild;
  typeset(host);
  return {
    el,
    destroy() {
      host.innerHTML = '';
    },
  };
}

/**
 * LS-M2: Worked Derivation, Line by Line (`data-steps`) with plain-English rule notes.
 */
export function mountWorkedDerivation(host, spec = {}, ctx = {}) {
  const { steps = [], initialStep = 1, title = 'Worked derivation' } = spec;
  if (!steps.length) return { el: null, setStep() {}, destroy() {} };

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  let visibleCount = clamp(Number(initialStep) || 1, 1, steps.length);

  host.innerHTML = `
    <div class="ls-derivation" data-steps="${steps.length}">
      <div class="ls-deriv-head">
        <span class="ls-mono-meta">${esc(title)}</span>
        <div class="ls-deriv-actions">
          <button type="button" class="ls-btn is-ghost is-small" data-dv-next>Next step (${visibleCount}/${steps.length})</button>
          <button type="button" class="ls-btn is-ghost is-small" data-dv-all>Show all</button>
        </div>
      </div>
      <ol class="ls-deriv-list">
        ${steps.map((st, i) => `
          <li class="ls-deriv-row" data-dv-row="${i}"${i >= visibleCount ? ' hidden' : ''}>
            <span class="ls-deriv-num">${String(i + 1).padStart(2, '0')}</span>
            <div class="ls-deriv-math">\\(${st.tex || st.math || ''}\\)</div>
            <p class="ls-deriv-rule">${st.note || st.rule || ''}</p>
          </li>
        `).join('')}
      </ol>
    </div>
  `;

  const el = host.firstElementChild;
  const rows = [...host.querySelectorAll('[data-dv-row]')];
  const nextBtn = host.querySelector('[data-dv-next]');
  const allBtn = host.querySelector('[data-dv-all]');

  function setStep(count) {
    visibleCount = clamp(Number(count) || 1, 1, steps.length);
    rows.forEach((r, i) => { r.hidden = i >= visibleCount; });
    if (nextBtn) {
      nextBtn.disabled = visibleCount >= steps.length;
      nextBtn.textContent = visibleCount >= steps.length
        ? `All ${steps.length} steps shown`
        : `Next step (${visibleCount}/${steps.length})`;
    }
    if (allBtn) allBtn.disabled = visibleCount >= steps.length;
  }

  nextBtn?.addEventListener('click', () => setStep(visibleCount + 1), { signal: ac.signal });
  allBtn?.addEventListener('click', () => setStep(steps.length), { signal: ac.signal });

  typeset(host);
  setStep(visibleCount);

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    setStep,
    setState(patch = {}) {
      if (patch.step != null) setStep(patch.step);
    },
    getState: () => ({ step: visibleCount, total: steps.length }),
    destroy,
  };
}

/**
 * LS-M3: Pluggable Live Equation Machine (Symbolic → Substituted → Evaluated + Interactive Schematic).
 * Accepts any registered law ID (built-in: `'wave-speed'`, `'ohms-law'`), an array of law IDs,
 * or an inline custom law specification object.
 */
export function mountEquationMachine(host, spec = {}, ctx = {}) {
  const {
    law = 'wave-speed',
    laws = null,
    initial = null,
    mode = 'vellum',
    onChange = () => {},
  } = spec;

  const resolveLaw = (item) => (typeof item === 'string' ? getEquationLaw(item) : item);
  const lawList = Array.isArray(laws) && laws.length
    ? laws.map(resolveLaw).filter(Boolean)
    : [resolveLaw(law)].filter(Boolean);

  if (!lawList.length) {
    console.error({
      code: 'LS_MATH_UNKNOWN_LAW',
      component: 'math-kit',
      detail: `No equation law found for ${JSON.stringify(laws || law)}.`,
    });
    return { el: null, setLaw() {}, setState() {}, getState: () => ({}), destroy() {} };
  }

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  let active = lawList[0];
  let values = {};
  let syncByKey = {};
  let varByKey = {};
  let activeDrag = null;
  let dialsAc = null;

  function resetValues(l) {
    values = {};
    for (const v of l.vars) {
      values[v.key] = (initial && typeof initial[v.key] === 'number') ? initial[v.key] : v.initial;
    }
  }

  host.innerHTML = `
    <div class="ls-eq-machine">
      ${lawList.length > 1 ? `
        <div class="ls-eq-m-head">
          <span class="ls-mono-meta">Select equation law</span>
          <div class="ls-chips" role="group" aria-label="Choose equation">
            ${lawList.map((l, i) => `<button type="button" class="ls-chip" data-law-idx="${i}" aria-pressed="${i === 0}">${esc(l.label)}</button>`).join('')}
          </div>
        </div>
      ` : ''}
      <div class="ls-eq-m-layout">
        <figure class="ls-eq-m-fig" data-eq-fig-wrap>
          <div class="ls-eq-m-fig-stage" data-eq-fig></div>
        </figure>
        <div class="ls-eq-m-tiers">
          <div class="ls-eq-tier">
            <span class="ls-eq-tier-kicker">01 · Symbolic law</span>
            <div class="ls-eq-tier-math" data-eq-sym></div>
            <p class="ls-eq-tier-note" data-eq-note></p>
          </div>
          <div class="ls-eq-tier">
            <span class="ls-eq-tier-kicker">02 · Live substitution</span>
            <div class="ls-eq-tier-math" data-eq-sub></div>
          </div>
          <div class="ls-eq-tier">
            <span class="ls-eq-tier-kicker">03 · Evaluated result [=]</span>
            <output class="ls-eq-out-val" data-eq-out aria-live="polite">\u2014</output>
            <div class="ls-eq-meter" aria-hidden="true"><div class="ls-eq-meter-fill" data-eq-bar></div></div>
            <p class="ls-eq-m-scale" data-eq-sense></p>
          </div>
        </div>
      </div>
      <div class="ls-eq-m-dials" data-eq-dials></div>
      <div class="ls-eq-m-where" data-eq-where></div>
    </div>
  `;

  const el = host.firstElementChild;
  const figWrap = host.querySelector('[data-eq-fig-wrap]');
  const figEl = host.querySelector('[data-eq-fig]');
  const symEl = host.querySelector('[data-eq-sym]');
  const noteEl = host.querySelector('[data-eq-note]');
  const subEl = host.querySelector('[data-eq-sub]');
  const outEl = host.querySelector('[data-eq-out]');
  const barEl = host.querySelector('[data-eq-bar]');
  const senseEl = host.querySelector('[data-eq-sense]');
  const dialsEl = host.querySelector('[data-eq-dials]');
  const whereEl = host.querySelector('[data-eq-where]');
  const lawBtns = [...host.querySelectorAll('[data-law-idx]')];

  const dragBinding = bindSvgDrag(figEl, {
    onStart: ({ id }) => {
      activeDrag = id;
      evaluateAndDraw();
    },
    onDrag: ({ id, pt }) => {
      if (typeof active.onDrag !== 'function' || !syncByKey[id]) return;
      const nextVal = active.onDrag(id, pt, values, { lawId: active.id, mode, activeDrag });
      if (nextVal !== null && nextVal !== undefined && Number.isFinite(nextVal)) {
        syncByKey[id](nextVal);
      }
    },
    onKey: ({ id, key }) => {
      const v = varByKey[id];
      const syncVar = syncByKey[id];
      if (!v || !syncVar) return false;
      let next = null;
      if (key === 'ArrowRight' || key === 'ArrowUp') next = values[id] + v.step;
      else if (key === 'ArrowLeft' || key === 'ArrowDown') next = values[id] - v.step;
      else if (key === 'PageUp') next = values[id] + v.step * 5;
      else if (key === 'PageDown') next = values[id] - v.step * 5;
      else if (key === 'Home') next = v.min;
      else if (key === 'End') next = v.max;
      else return false;
      return syncVar(next);
    },
    onEnd: () => {
      activeDrag = null;
      evaluateAndDraw();
    },
  });

  function evaluateAndDraw() {
    const lawCtx = { lawId: active.id, mode, activeDrag, el: host };
    const res = active.evaluate(values, lawCtx);
    setTex(subEl, res.substitutedTex);
    outEl.textContent = res.valueText;
    barEl.style.width = `${clamp(res.meterPct || 0, 2, 100).toFixed(1)}%`;
    senseEl.innerHTML = res.sensitivity || '';
    if (figEl && figWrap) {
      if (typeof active.renderFigure === 'function') {
        figWrap.hidden = false;
        figEl.innerHTML = active.renderFigure(values, lawCtx);
      } else {
        figWrap.hidden = true;
        figEl.innerHTML = '';
      }
    }
    typeset(senseEl);
    onChange({ law: active.id, values: { ...values }, result: res });
  }

  function renderLaw(l) {
    if (dialsAc) dialsAc.abort();
    dialsAc = new AbortController();
    active = l;
    activeDrag = null;
    syncByKey = {};
    varByKey = {};
    resetValues(l);
    setTex(symEl, l.symbolicTex);
    noteEl.textContent = l.symbolicNote || '';

    if (whereEl) {
      const wList = Array.isArray(l.where) ? l.where : [];
      whereEl.innerHTML = wList.length
        ? `<dl class="ls-where${wList.length > 2 ? ' is-two-col' : ''}">${wList.map(([sym, def]) => `<dt>\\(${sym}\\)</dt><dd>${def}</dd>`).join('')}</dl>`
        : '';
      typeset(whereEl);
    }

    dialsEl.dataset.varCount = String(l.vars.length);
    dialsEl.innerHTML = l.vars.map((v) => {
      const valText = v.fmt ? v.fmt(values[v.key]) : `${values[v.key]}${v.unit ? ` ${v.unit}` : ''}`;
      return `
        <div class="ls-vernier" data-var="${esc(v.key)}">
          <span class="ls-vernier-label">${v.badge ? `<span class="ls-var-badge">${esc(v.badge)}</span> ` : ''}${esc(v.label)}</span>
          <button type="button" class="ls-step-btn" data-eq-step="-1" aria-label="Decrease ${esc(v.label)}">\u2212</button>
          <input type="range" class="ls-range" min="${v.min}" max="${v.max}" step="${v.step}" value="${values[v.key]}" aria-label="${esc(v.label)}">
          <button type="button" class="ls-step-btn" data-eq-step="1" aria-label="Increase ${esc(v.label)}">+</button>
          <output>${esc(valText)}</output>
        </div>
      `;
    }).join('');

    l.vars.forEach((v) => {
      const row = dialsEl.querySelector(`[data-var="${v.key}"]`);
      const range = row.querySelector('input[type="range"]');
      const out = row.querySelector('output');
      const [decBtn, incBtn] = row.querySelectorAll('.ls-step-btn');

      const syncVar = (next) => {
        const stepped = Math.round((next - v.min) / v.step) * v.step + v.min;
        const clamped = clamp(stepped, v.min, v.max);
        const clean = Number(clamped.toFixed(4));
        if (Math.abs(clean - values[v.key]) < 1e-9) return false;
        values[v.key] = clean;
        range.value = String(clean);
        out.textContent = v.fmt ? v.fmt(clean) : `${clean}${v.unit ? ` ${v.unit}` : ''}`;
        decBtn.disabled = clean <= v.min + 1e-9;
        incBtn.disabled = clean >= v.max - 1e-9;
        evaluateAndDraw();
        return true;
      };

      syncByKey[v.key] = syncVar;
      varByKey[v.key] = v;

      range.addEventListener('input', () => syncVar(Number(range.value)), { signal: dialsAc.signal });
      decBtn.addEventListener('click', () => syncVar(values[v.key] - v.step), { signal: dialsAc.signal });
      incBtn.addEventListener('click', () => syncVar(values[v.key] + v.step), { signal: dialsAc.signal });
      decBtn.disabled = values[v.key] <= v.min + 1e-9;
      incBtn.disabled = values[v.key] >= v.max - 1e-9;
    });

    evaluateAndDraw();
  }

  lawBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.lawIdx);
      lawBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === idx)));
      renderLaw(lawList[idx]);
    }, { signal: ac.signal });
  });

  renderLaw(active);

  if (typeof window !== 'undefined') {
    window.addEventListener('ls:theme-change', () => {
      evaluateAndDraw();
    }, { signal: ac.signal });
  }

  function setLaw(id) {
    const found = lawList.find((x) => x.id === id) || getEquationLaw(id);
    if (found) renderLaw(found);
  }

  function setState(patch = {}) {
    if (patch.law) setLaw(patch.law);
    for (const [k, val] of Object.entries(patch)) {
      if (syncByKey[k] && typeof val === 'number') syncByKey[k](val);
    }
  }

  function destroy() {
    if (dialsAc) dialsAc.abort();
    dragBinding.destroy();
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    setLaw,
    setState,
    getState: () => ({ law: active.id, values: { ...values } }),
    destroy,
  };
}

/**
 * LS-M5: Accessible Comparison Tabs (`role="tablist"`, `aria-selected`, `hidden="until-found"`).
 */
export function mountTabs(host, spec = {}, ctx = {}) {
  const { tabs = [], label = 'Compare states', initialIndex = 0 } = spec;
  if (!tabs.length) return { el: null, select() {}, destroy() {} };

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const uid = `lstab-${Math.random().toString(36).slice(2, 8)}`;
  let active = clamp(Number(initialIndex) || 0, 0, tabs.length - 1);

  host.innerHTML = `
    <div class="ls-tabs">
      <div class="ls-tablist" role="tablist" aria-label="${esc(label)}">
        ${tabs.map((t, i) => `
          <button type="button" class="ls-tab" role="tab" id="${uid}-t-${i}" aria-controls="${uid}-p-${i}"
            aria-selected="${i === active}" tabindex="${i === active ? 0 : -1}" data-tab-idx="${i}">${esc(t.label)}</button>
        `).join('')}
      </div>
      ${tabs.map((t, i) => `
        <div class="ls-tabpanel" role="tabpanel" id="${uid}-p-${i}" aria-labelledby="${uid}-t-${i}"
          data-panel-idx="${i}"${i === active ? '' : ' hidden="until-found"'}>${t.html || t.content || ''}</div>
      `).join('')}
    </div>
  `;

  const el = host.firstElementChild;
  const tabBtns = [...host.querySelectorAll('[role="tab"]')];
  const panels = [...host.querySelectorAll('[role="tabpanel"]')];

  function select(idx) {
    active = ((Number(idx) || 0) % tabs.length + tabs.length) % tabs.length;
    tabBtns.forEach((b, i) => {
      const on = i === active;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    panels.forEach((p, i) => {
      if (i === active) p.removeAttribute('hidden');
      else p.setAttribute('hidden', 'until-found');
    });
  }

  tabBtns.forEach((b, i) => {
    b.addEventListener('click', () => select(i), { signal: ac.signal });
    b.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); select(active + 1); tabBtns[active].focus(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); select(active - 1); tabBtns[active].focus(); }
    }, { signal: ac.signal });
  });

  typeset(host);

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    select,
    setState(patch = {}) {
      if (patch.index != null) select(patch.index);
    },
    getState: () => ({ index: active }),
    destroy,
  };
}

/**
 * LS-M6: Native `popover` Term-on-Demand wiring for previously defined terminology (`P4`).
 */
export function mountTermPopovers(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return { destroy() {} };
  const ac = new AbortController();
  const triggers = [...root.querySelectorAll('[data-term-popover]')];
  triggers.forEach((btn) => {
    const targetId = btn.getAttribute('popovertarget') || btn.dataset.termPopover;
    const pop = targetId ? document.getElementById(targetId) : null;
    if (!pop) return;
    if (!pop.hasAttribute('popover')) pop.setAttribute('popover', 'auto');
    if (!btn.hasAttribute('popovertarget')) btn.setAttribute('popovertarget', pop.id);
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && pop.matches?.(':popover-open')) {
        pop.hidePopover?.();
      }
    }, { signal: ac.signal });
  });
  return {
    destroy() {
      ac.abort();
    },
  };
}

/**
 * LS-M7: Generalized Coupled-Tradeoff Balance.
 * Supports three exact conservation/coupling laws:
 *   - `'product'` (default): `a * b = target` (e.g., P = V I, P V = k, f λ = v)
 *   - `'ratio'`:             `a / b = target` (constant proportionality)
 *   - `'sum'`:               `a + b = target` (constant budget / energy conservation)
 * Shifting input `a` forces the exact compensating shift in its coupled partner `b`.
 */
export function mountCoupledBalance(host, spec = {}, ctx = {}) {
  const {
    relation = 'product', // 'product' | 'ratio' | 'sum'
    intro = 'Lock a conserved target and shift one variable — its coupled partner compensates automatically.',
    targetLabel = 'CONSERVED TARGET',
    targetUnit = 'W',
    targets = [
      { value: 60, label: '60 W · Low Load' },
      { value: 120, label: '120 W · Nominal' },
      { value: 240, label: '240 W · High Load' },
    ],
    initialTarget = null,
    a = {
      symbol: 'V',
      label: 'Voltage',
      unit: 'V',
      values: [6, 12, 24, 48, 60, 120],
      initialIndex: 2,
      note: (val) => (val <= 12 ? 'Low voltage requires higher current for equal power.' : val <= 48 ? 'Balanced distribution voltage.' : 'High voltage reduces line current and resistive loss.'),
    },
    b = {
      symbol: 'I',
      label: 'Current',
      unit: 'A',
      note: (val) => (val >= 10 ? 'Heavy current — thicker conductors required.' : val >= 2.5 ? 'Moderate operating current.' : 'Light current with minimal thermal dissipation.'),
    },
    onChange = () => {},
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const aValues = Array.isArray(a.values) && a.values.length ? a.values : [1, 2, 4, 8, 16];
  const anchorIdx = clamp(Number(a.initialIndex ?? Math.floor(aValues.length / 2)), 0, aValues.length - 1);
  let idx = anchorIdx;
  let targetVal = Number(initialTarget ?? targets[Math.min(1, targets.length - 1)]?.value ?? 100);

  function computePartner(aVal, k) {
    if (relation === 'sum') return k - aVal;
    if (relation === 'ratio') return k !== 0 ? aVal / k : NaN;
    return aVal !== 0 ? k / aVal : NaN;
  }

  const fmtVal = (val, cfg) => {
    if (typeof cfg?.format === 'function') return cfg.format(val);
    if (!Number.isFinite(val)) return '\u2014';
    const rounded = Math.abs(val) >= 100 ? val.toFixed(0) : Math.abs(val) >= 10 ? val.toFixed(1) : val.toFixed(2);
    return `${rounded}${cfg?.unit ? ` ${cfg.unit}` : ''}`;
  };

  host.innerHTML = `
    <div class="ls-coupled">
      <div class="ls-coupled-top">
        <span class="ls-coupled-intro">${intro}</span>
        ${targets.length ? `
          <div class="ls-chips" role="group" aria-label="${esc(targetLabel)}">
            ${targets.map((t) => `<button type="button" class="ls-chip" data-cp-target="${t.value}" aria-pressed="${Number(t.value) === targetVal}">${esc(t.label)}</button>`).join('')}
          </div>
        ` : ''}
      </div>
      <div class="ls-coupled-grid">
        <div class="ls-coupled-col">
          <div class="ls-coupled-col-head">
            <span>[1] ${esc(a.label)} <span class="ls-sym">${esc(a.symbol || 'a')}</span></span>
            <span class="ls-coupled-delta" data-cp-adelta>Anchor</span>
          </div>
          <output class="ls-coupled-big" data-cp-a>\u2014</output>
          <p class="ls-coupled-note" data-cp-anote></p>
        </div>
        <div class="ls-coupled-fulcrum">
          <span>${esc(targetLabel)}</span>
          <strong data-cp-target-out>${targetVal}${targetUnit ? ` ${esc(targetUnit)}` : ''}</strong>
        </div>
        <div class="ls-coupled-col">
          <div class="ls-coupled-col-head">
            <span>[2] ${esc(b.label)} <span class="ls-sym">${esc(b.symbol || 'b')}</span></span>
            <span class="ls-coupled-delta" data-cp-bdelta>Anchor</span>
          </div>
          <output class="ls-coupled-big" data-cp-b>\u2014</output>
          <p class="ls-coupled-note" data-cp-bnote></p>
        </div>
      </div>
      <div class="ls-vernier">
        <span class="ls-vernier-label">Coupled shift</span>
        <button type="button" class="ls-step-btn" data-cp-step="-1" aria-label="Decrease ${esc(a.label)}">\u2212</button>
        <input type="range" class="ls-range" min="0" max="${aValues.length - 1}" step="1" value="${idx}" data-cp-range aria-label="Coupled tradeoff position">
        <button type="button" class="ls-step-btn" data-cp-step="1" aria-label="Increase ${esc(a.label)}">+</button>
        <output data-cp-pos>Anchor</output>
      </div>
    </div>
  `;

  const el = host.firstElementChild;
  const aOut = host.querySelector('[data-cp-a]');
  const bOut = host.querySelector('[data-cp-b]');
  const aDelta = host.querySelector('[data-cp-adelta]');
  const bDelta = host.querySelector('[data-cp-bdelta]');
  const aNote = host.querySelector('[data-cp-anote]');
  const bNote = host.querySelector('[data-cp-bnote]');
  const targetOut = host.querySelector('[data-cp-target-out]');
  const range = host.querySelector('[data-cp-range]');
  const posOut = host.querySelector('[data-cp-pos]');
  const [decBtn, incBtn] = host.querySelectorAll('[data-cp-step]');
  const targetBtns = [...host.querySelectorAll('[data-cp-target]')];

  function render() {
    const aVal = Number(aValues[idx]);
    const bVal = computePartner(aVal, targetVal);
    const aAnchor = Number(aValues[anchorIdx]);
    const bAnchor = computePartner(aAnchor, targetVal);
    const shift = idx - anchorIdx;

    aOut.textContent = fmtVal(aVal, a);
    bOut.textContent = fmtVal(bVal, b);
    targetOut.textContent = `${targetVal}${targetUnit ? ` ${targetUnit}` : ''}`;

    if (relation === 'sum') {
      const da = aVal - aAnchor;
      const db = bVal - bAnchor;
      aDelta.textContent = da === 0 ? 'Anchor' : `${da > 0 ? '+' : '\u2212'}${Math.abs(da).toFixed(1)}`;
      bDelta.textContent = db === 0 ? 'Anchor' : `${db > 0 ? '+' : '\u2212'}${Math.abs(db).toFixed(1)}`;
    } else {
      const ra = aAnchor ? aVal / aAnchor : 1;
      const rb = bAnchor ? bVal / bAnchor : 1;
      aDelta.textContent = shift === 0 ? '1.0\u00D7 anchor' : `${ra.toFixed(2)}\u00D7`;
      bDelta.textContent = shift === 0 ? '1.0\u00D7 anchor' : `${rb.toFixed(2)}\u00D7`;
    }

    aNote.textContent = typeof a.note === 'function' ? a.note(aVal, bVal, targetVal) : (a.note || '');
    bNote.textContent = typeof b.note === 'function' ? b.note(bVal, aVal, targetVal) : (b.note || '');
    posOut.textContent = shift === 0 ? 'Anchor' : `${shift > 0 ? `+${shift}` : `\u2212${Math.abs(shift)}`} step${Math.abs(shift) === 1 ? '' : 's'}`;
    range.value = String(idx);
    decBtn.disabled = idx <= 0;
    incBtn.disabled = idx >= aValues.length - 1;

    onChange({ target: targetVal, relation, a: aVal, b: bVal, index: idx, shift });
  }

  range.addEventListener('input', () => { idx = Number(range.value); render(); }, { signal: ac.signal });
  decBtn.addEventListener('click', () => { idx = Math.max(0, idx - 1); render(); }, { signal: ac.signal });
  incBtn.addEventListener('click', () => { idx = Math.min(aValues.length - 1, idx + 1); render(); }, { signal: ac.signal });

  targetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      targetVal = Number(btn.dataset.cpTarget);
      targetBtns.forEach((bEl) => bEl.setAttribute('aria-pressed', String(bEl === btn)));
      render();
    }, { signal: ac.signal });
  });

  typeset(host);
  render();

  function setTarget(nextTarget) {
    targetVal = Number(nextTarget);
    targetBtns.forEach((bEl) => bEl.setAttribute('aria-pressed', String(Number(bEl.dataset.cpTarget) === targetVal)));
    render();
  }

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    setTarget,
    setState(patch = {}) {
      if (patch.target != null) setTarget(patch.target);
      if (patch.index != null) {
        idx = clamp(Number(patch.index) || 0, 0, aValues.length - 1);
        render();
      }
    },
    getState: () => ({
      target: targetVal,
      relation,
      index: idx,
      a: Number(aValues[idx]),
      b: computePartner(Number(aValues[idx]), targetVal),
    }),
    destroy,
  };
}
