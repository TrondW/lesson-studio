/**
 * Lesson Studio · Open-Discovery Simulation Sandbox Kit (LS-I3)
 * File: packages/slide-kit/labs/discovery-sandbox-kit.js
 *
 * Generalized PhET-grade Implicit Scaffolding framework for any registered solver:
 *   1. Direct-manipulation SVG bench with `.ls-dm-handle` targets & zero duplicate sliders.
 *   2. Toggleable invisible-to-visible representation layers (`layers[]`).
 *   3. Detachable draggable pocket measuring tools (`ruler`, `protractor`, `probe-meter`)
 *      calibrated directly to the active solver's live coordinates and field function.
 *   4. Drop-in misconception obstacle toggle (`obstacle`) interacting physically with the model.
 *   5. Quiet auto-checking discovery mission strip (`missions[]` with `check(state, solved)`).
 *
 * Pure ES Module · Zero External Dependencies · Themeable via `--ls-*` & `@layer ls.kit`.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'ls-ix-discovery-sandbox-styles';
let uidCounter = 0;

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function escHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function fmtNum(value, decimals = 1) {
  if (!Number.isFinite(value)) return '∞';
  const rounded = Number(value.toFixed(decimals));
  const neg = rounded < 0;
  return `${neg ? '−' : ''}${Math.abs(rounded).toFixed(decimals)}`;
}

const SUBSCRIPT_MAP = {
  0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄',
  5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', n: 'ₙ',
};

function subDigit(value) {
  return String(value ?? '').replace(/[0-9n]/g, (ch) => SUBSCRIPT_MAP[ch] || ch);
}

function logDiagnostic(code, detail) {
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error('[LS-I3 discovery-sandbox]', {
      code,
      component: 'LS-I3',
      detail,
    });
  }
}

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clientToSvgPoint(svg, clientX, clientY, vbW = 960, vbH = 440) {
  if (svg && typeof svg.getScreenCTM === 'function') {
    const ctm = svg.getScreenCTM();
    if (ctm && ctm.a !== 0 && ctm.d !== 0) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const inv = pt.matrixTransform(ctm.inverse());
      return { x: inv.x, y: inv.y };
    }
  }
  const rect = svg?.getBoundingClientRect?.();
  if (!rect || !rect.width || !rect.height) return { x: vbW / 2, y: vbH / 2 };
  return {
    x: ((clientX - rect.left) / rect.width) * vbW,
    y: ((clientY - rect.top) / rect.height) * vbH,
  };
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
@layer ls.kit {
  .ls-ix-shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    max-height: 100%;
    min-height: 0;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    overflow: hidden;
  }
  .ls-ix-head {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px 14px;
    padding: 8px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-head-left {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 12px;
  }
  .ls-ix-plate-no {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-title {
    margin: 0;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 16px;
    font-weight: 700;
    color: var(--ls-ink-paper, #191816);
  }
  .ls-ix-status {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-2, #524E46);
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-missions {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    padding: 6px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-mission {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-mission-dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 19px;
    height: 19px;
    border: 1px solid var(--ls-ink-paper-3, #645E55);
    border-radius: var(--ls-radius-sharp, 2px);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    flex: none;
  }
  .ls-ix-mission.is-done {
    color: var(--ls-semantic-ok-paper, #1F5E32);
    font-weight: 600;
  }
  .ls-ix-mission.is-done .ls-ix-mission-dot {
    background: var(--ls-semantic-ok-paper, #1F5E32);
    border-color: var(--ls-semantic-ok-paper, #1F5E32);
    color: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-sandbox-stage {
    flex: 1 1 0;
    min-height: 0;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    background: var(--ls-surface-plate, #F4EFE4);
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-sandbox-svg {
    display: block;
    width: 100%;
    height: 100%;
    max-height: 100%;
    user-select: none;
    touch-action: none;
  }
  @media (max-width: 720px) {
    .ls-ix-shell {
      height: auto;
      max-height: none;
      overflow-y: auto;
    }
    .ls-ix-sandbox-stage {
      flex: 0 0 auto;
      min-height: 220px;
      aspect-ratio: 16 / 9;
    }
  }
  .ls-dm-handle {
    cursor: grab;
    outline: none;
    touch-action: none;
  }
  .ls-dm-handle.is-dragging {
    cursor: grabbing;
  }
  .ls-dm-handle:hover .ls-dm-aura,
  .ls-dm-handle.is-dragging .ls-dm-aura {
    opacity: 0.9;
  }
  .ls-dm-handle:focus-visible .ls-dm-focus {
    stroke: var(--ls-accent-secondary, #1E63B0);
    stroke-width: 2.2;
    stroke-opacity: 1;
  }
  .ls-ix-telemetry {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-metric {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 6px 12px;
    border-right: 1px solid var(--ls-ink-rule, #D2D2CC);
    min-width: 0;
  }
  .ls-ix-metric:last-child {
    border-right: 0;
  }
  .ls-ix-metric-lbl {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-metric-val {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 15px;
    font-weight: 700;
    color: var(--ls-ink-paper, #191816);
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-insight {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 10px;
    padding: 6px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 13px;
    line-height: 1.4;
    color: var(--ls-ink-paper, #191816);
  }
  .ls-ix-insight-tag {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-insight.is-verified .ls-ix-insight-tag {
    color: var(--ls-semantic-ok-paper, #1F5E32);
  }
  .ls-ix-rack {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 8px 16px;
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-rack-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .ls-ix-rack-lbl {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-chips {
    display: inline-flex;
    flex-wrap: wrap;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    overflow: hidden;
  }
  .ls-ix-chip {
    appearance: none;
    min-height: 34px;
    padding: 5px 10px;
    border: 0;
    border-right: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper-2, #524E46);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
  }
  .ls-ix-chip:last-child {
    border-right: 0;
  }
  .ls-ix-chip[aria-pressed="true"] {
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-chip:focus-visible,
  .ls-ix-btn:focus-visible {
    outline: 2px solid var(--ls-accent-secondary, #1E63B0);
    outline-offset: 2px;
  }
  .ls-ix-btn {
    appearance: none;
    min-height: 34px;
    padding: 6px 12px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 650;
    cursor: pointer;
  }
  .ls-ix-btn[aria-pressed="true"] {
    background: var(--ls-accent-secondary, #1E63B0);
    border-color: var(--ls-accent-secondary, #1E63B0);
    color: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-btn.is-primary {
    background: var(--ls-surface-stage, #111110);
    border-color: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  @media (prefers-reduced-motion: reduce) {
    .ls-ix-shell * {
      transition-duration: 0.001ms;
      animation-duration: 0.001ms;
    }
  }
  @media (max-width: 680px) {
    .ls-ix-sandbox-stage {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      min-height: 290px;
      justify-content: flex-start;
    }
    .ls-ix-sandbox-stage svg {
      min-width: 640px;
      height: auto;
      aspect-ratio: 960 / 430;
    }
    .ls-ix-rack-group {
      width: 100%;
    }
    .ls-ix-chips {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      width: 100%;
      gap: 0;
    }
    .ls-ix-chip {
      border-right: 1px solid var(--ls-ink-rule, #D2D2CC);
      border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
      text-align: center;
    }
    .ls-ix-chip:nth-child(2n) {
      border-right: 0;
    }
    .ls-ix-chip:nth-last-child(-n+2) {
      border-bottom: 0;
    }
    .ls-ix-chip,
    .ls-ix-btn {
      min-height: 44px;
    }
    .ls-ix-metric {
      border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    }
  }
}
`;
  document.head.appendChild(style);
}

// ============================================================================
// 1. PURE PHYSICS SOLVER · STANDING-WAVE VIBRATING STRING
// ============================================================================

const STRING_BENCH = Object.freeze({
  W: 960,
  H: 430,
  NUT_X: 110,
  MAX_SPAN_PX: 660,     // 1.20 m maps cleanly across 660 px -> 550 px/m
  PX_PER_M: 550,
  STRING_Y: 205,
  PX_PER_MM_AMP: 3.4,   // 24 mm max amplitude -> 81.6 px excursion
  MIN_L: 0.30,
  MAX_L: 1.20,
  MIN_T: 16,
  MAX_T: 256,
  MIN_MU: 0.00025,
  MAX_MU: 0.0040,
  MIN_N: 1,
  MAX_N: 6,
});

/**
 * Exact 1D standing-wave vibrating string physics solver.
 *
 * Wave speed:  v = sqrt(T / mu)
 * Wavelength:  lambda_n = 2 * L / n
 * Frequency:   f_n = (n / (2 * L)) * sqrt(T / mu)
 * Damping obstacle at x_f = obstaclePosFrac * L:
 *   retention = exp(-4 * sin^2(n * pi * x_f / L)) when enabled (1.0 at exact nodes).
 */
export function solveStandingWaveString({
  lengthM = 0.65,
  tensionN = 64,
  linearDensityKgPerM,
  mu,
  harmonic = 2,
  amplitudeMm = 12,
  obstacleEnabled = false,
  obstaclePosFrac = 0.5,
} = {}) {
  const L = clamp(Number(lengthM) || 0.65, STRING_BENCH.MIN_L, STRING_BENCH.MAX_L);
  const T = clamp(Number(tensionN) || 64, STRING_BENCH.MIN_T, STRING_BENCH.MAX_T);
  const rawMu = linearDensityKgPerM ?? mu ?? 0.001;
  const density = clamp(Number(rawMu) || 0.001, STRING_BENCH.MIN_MU, STRING_BENCH.MAX_MU);
  const n = clamp(Math.round(Number(harmonic) || 1), STRING_BENCH.MIN_N, STRING_BENCH.MAX_N);
  const A0 = clamp(Number(amplitudeMm) || 12, 2, 24);
  const fingerFrac = clamp(Number(obstaclePosFrac) ?? 0.5, 0.05, 0.95);
  const fingerActive = Boolean(obstacleEnabled);

  const waveSpeedMs = Math.sqrt(T / density);
  const fundamentalHz = waveSpeedMs / (2 * L);
  const frequencyHz = n * fundamentalHz;
  const wavelengthM = (2 * L) / n;
  const periodSec = 1 / frequencyHz;
  const angularFreqRadPerS = 2 * Math.PI * frequencyHz;
  const waveNumberRadPerM = (n * Math.PI) / L;

  // Node and antinode coordinates along [0, L]
  const nodePositionsM = [];
  for (let m = 0; m <= n; m += 1) {
    nodePositionsM.push((m / n) * L);
  }
  const antinodePositionsM = [];
  for (let j = 0; j < n; j += 1) {
    antinodePositionsM.push(((2 * j + 1) / (2 * n)) * L);
  }

  // Movable node-damping finger physics
  const obstacleXM = fingerFrac * L;
  const sinAtFinger = Math.sin(n * Math.PI * fingerFrac);
  const dampingRetention = fingerActive ? Math.exp(-4.0 * sinAtFinger * sinAtFinger) : 1.0;
  const effectiveAmplitudeMm = A0 * dampingRetention;

  let nearestNodeDistM = Infinity;
  for (const nx of nodePositionsM) {
    const d = Math.abs(obstacleXM - nx);
    if (d < nearestNodeDistM) nearestNodeDistM = d;
  }

  const displacementMm = (xM, phaseRad = 0) => {
    if (xM <= 0 || xM >= L) return 0;
    return effectiveAmplitudeMm * Math.sin(waveNumberRadPerM * xM) * Math.cos(phaseRad);
  };

  const velocityMmPerS = (xM, phaseRad = 0) => {
    if (xM <= 0 || xM >= L) return 0;
    return -effectiveAmplitudeMm * angularFreqRadPerS * Math.sin(waveNumberRadPerM * xM) * Math.sin(phaseRad);
  };

  const envelopeMm = (xM) => {
    if (xM <= 0 || xM >= L) return 0;
    return Math.abs(effectiveAmplitudeMm * Math.sin(waveNumberRadPerM * xM));
  };

  const bridgeX = STRING_BENCH.NUT_X + L * STRING_BENCH.PX_PER_M;
  const obstacleX = STRING_BENCH.NUT_X + obstacleXM * STRING_BENCH.PX_PER_M;
  const tensionNorm = (T - STRING_BENCH.MIN_T) / (STRING_BENCH.MAX_T - STRING_BENCH.MIN_T);
  const weightY = 232 + tensionNorm * 96;

  return {
    lengthM: L,
    tensionN: T,
    linearDensityKgPerM: density,
    mu: density,
    harmonic: n,
    amplitudeMm: A0,
    effectiveAmplitudeMm,
    waveSpeedMs,
    fundamentalHz,
    frequencyHz,
    wavelengthM,
    periodSec,
    angularFreqRadPerS,
    waveNumberRadPerM,
    nodePositionsM,
    antinodePositionsM,
    nodeCount: nodePositionsM.length,
    interiorNodeCount: Math.max(0, nodePositionsM.length - 2),
    antinodeCount: antinodePositionsM.length,
    obstacleEnabled: fingerActive,
    obstaclePosFrac: fingerFrac,
    obstacleXM,
    dampingRetention,
    nearestNodeDistM,
    displacementMm,
    velocityMmPerS,
    envelopeMm,
    bench: {
      nutX: STRING_BENCH.NUT_X,
      bridgeX,
      stringY: STRING_BENCH.STRING_Y,
      obstacleX,
      weightY,
      pxPerM: STRING_BENCH.PX_PER_M,
    },
  };
}

// ============================================================================
// 2. SANDBOX PRESET REGISTRY
// ============================================================================

const PRESET_REGISTRY = new Map();

/**
 * Register a custom simulation preset for `LS-I3` (`mountDiscoverySandbox`).
 * @param {string} id
 * @param {object} presetSpec
 */
export function registerSandboxPreset(id, presetSpec) {
  const key = String(id ?? '').trim();
  if (!key) {
    throw new Error('registerSandboxPreset requires a non-empty string preset id.');
  }
  if (!presetSpec || typeof presetSpec !== 'object') {
    throw new TypeError(`Sandbox preset "${key}" must be an object specification.`);
  }
  if (typeof presetSpec.solve !== 'function') {
    throw new TypeError(`Sandbox preset "${key}" must provide a solve(state) function.`);
  }
  const normalized = {
    id: key,
    title: presetSpec.title || key,
    plateNo: presetSpec.plateNo || 'PLATE · LS-I3',
    viewBox: presetSpec.viewBox || { w: 960, h: 430 },
    pxPerUnit: Number(presetSpec.pxPerUnit) || 550,
    unitLabel: presetSpec.unitLabel || 'm',
    availableTools: Array.isArray(presetSpec.availableTools) ? [...presetSpec.availableTools] : null,
    defaultState: { ...(presetSpec.defaultState || {}) },
    layers: Array.isArray(presetSpec.layers) ? presetSpec.layers.map((l) => ({ ...l })) : [],
    controls: Array.isArray(presetSpec.controls) ? presetSpec.controls.map((c) => ({ ...c })) : [],
    obstacle: presetSpec.obstacle ? { ...presetSpec.obstacle } : null,
    missions: Array.isArray(presetSpec.missions) ? presetSpec.missions.map((m) => ({ ...m })) : [],
    solve: presetSpec.solve,
    renderBench: presetSpec.renderBench || null,
    handles: Array.isArray(presetSpec.handles) ? presetSpec.handles.map((h) => ({ ...h })) : [],
    sampleProbe: typeof presetSpec.sampleProbe === 'function' ? presetSpec.sampleProbe : null,
    metrics: typeof presetSpec.metrics === 'function' ? presetSpec.metrics : null,
    statusText: typeof presetSpec.statusText === 'function' ? presetSpec.statusText : null,
    animated: presetSpec.animated !== false,
  };
  PRESET_REGISTRY.set(key, normalized);
  return normalized;
}

export function getSandboxPreset(id) {
  return PRESET_REGISTRY.get(String(id ?? '').trim()) || null;
}

export function listSandboxPresets() {
  return [...PRESET_REGISTRY.keys()];
}

// ============================================================================
// 3. SHARED SVG HANDLE & POCKET TOOL RENDERERS
// ============================================================================

function renderDmHandleMarkup({
  id,
  x,
  y,
  r = 10,
  hitR = 24,
  label,
  valueText,
  min,
  max,
  now,
  axis = 'x',
  dragging = false,
  fillVar = 'var(--ls-accent-highlight, #E4A545)',
}) {
  const arrowLeft = axis === 'x' || axis === 'xy'
    ? `<path d="M ${(x - r - 10).toFixed(1)},${y.toFixed(1)} l 5.5,-3.8 v 7.6 z" fill="var(--ls-diagram-vellum-ink, #191816)" stroke="var(--ls-surface-plate, #F4EFE4)" stroke-width="1.2" paint-order="stroke"/>`
    : '';
  const arrowRight = axis === 'x' || axis === 'xy'
    ? `<path d="M ${(x + r + 10).toFixed(1)},${y.toFixed(1)} l -5.5,-3.8 v 7.6 z" fill="var(--ls-diagram-vellum-ink, #191816)" stroke="var(--ls-surface-plate, #F4EFE4)" stroke-width="1.2" paint-order="stroke"/>`
    : '';
  const arrowUp = axis === 'y' || axis === 'xy'
    ? `<path d="M ${x.toFixed(1)},${(y - r - 10).toFixed(1)} l -3.8,5.5 h 7.6 z" fill="var(--ls-diagram-vellum-ink, #191816)" stroke="var(--ls-surface-plate, #F4EFE4)" stroke-width="1.2" paint-order="stroke"/>`
    : '';
  const arrowDown = axis === 'y' || axis === 'xy'
    ? `<path d="M ${x.toFixed(1)},${(y + r + 10).toFixed(1)} l -3.8,-5.5 h 7.6 z" fill="var(--ls-diagram-vellum-ink, #191816)" stroke="var(--ls-surface-plate, #F4EFE4)" stroke-width="1.2" paint-order="stroke"/>`
    : '';

  return `
    <g class="ls-dm-handle${dragging ? ' is-dragging' : ''}"
      data-dm-handle="${escHtml(id)}"
      tabindex="0"
      role="slider"
      aria-label="${escHtml(label)}"
      aria-valuemin="${min}"
      aria-valuemax="${max}"
      aria-valuenow="${now}"
      aria-valuetext="${escHtml(valueText)}">
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(22, hitR)}" fill="transparent"/>
      <circle class="ls-dm-focus" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r + 6}" fill="none" stroke="none" stroke-opacity="0"/>
      <circle class="ls-dm-aura" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r + 3.5}" fill="none" stroke="var(--ls-diagram-vellum-accent, #8C4A06)" stroke-width="1.2" opacity="0.32"/>
      ${arrowLeft}${arrowRight}${arrowUp}${arrowDown}
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fillVar}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.5"/>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="var(--ls-diagram-vellum-ink, #191816)"/>
      <title>${escHtml(label)}: ${escHtml(valueText)}</title>
    </g>
  `;
}

function renderPocketRuler(tool, pxPerUnit, unitLabel) {
  const spanW = 275; // 0.50 m at 550 px/m
  const padL = 12;
  const padR = 34;
  const w = spanW + padL + padR;
  const h = 38;
  const x = tool.x;
  const y = tool.y;
  const majorStepPx = pxPerUnit * 0.1; // every 0.10 unit (10 cm)
  const ticks = [];
  const count = Math.floor(spanW / (majorStepPx / 2));
  for (let i = 0; i <= count; i += 1) {
    const tx = x + padL + i * (majorStepPx / 2);
    const isMajor = i % 2 === 0;
    const th = isMajor ? 14 : 8;
    ticks.push(`<line x1="${tx.toFixed(1)}" y1="${y}" x2="${tx.toFixed(1)}" y2="${y + th}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="${isMajor ? 1.2 : 0.75}"/>`);
    if (isMajor) {
      const val = (i / 2) * 0.1;
      const lbl = unitLabel === 'm' ? `${Math.round(val * 100)}` : val.toFixed(1);
      ticks.push(`<text x="${tx.toFixed(1)}" y="${y + 29}" text-anchor="middle" font-family="var(--ls-font-mono, monospace)" font-size="11" font-weight="600" fill="var(--ls-diagram-vellum-ink, #191816)">${lbl}</text>`);
    }
  }
  const suffix = unitLabel === 'm' ? 'cm' : unitLabel;
  return `
    <g class="ls-dm-handle" data-dm-handle="tool-ruler" tabindex="0" role="slider"
      aria-label="Calibrated pocket ruler" aria-valuemin="0" aria-valuemax="960" aria-valuenow="${Math.round(x)}"
      aria-valuetext="Ruler at x=${Math.round(x)}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2"
        fill="var(--ls-surface-plate-edge, #E8E0CC)" fill-opacity="0.95"
        stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.3"/>
      ${ticks.join('')}
      <text x="${x + w - 9}" y="${y + 29}" text-anchor="end" font-family="var(--ls-font-mono, monospace)" font-size="11" font-weight="700" fill="var(--ls-diagram-vellum-accent, #8C4A06)">${escHtml(suffix)}</text>
    </g>
  `;
}

function renderPocketProtractor(tool) {
  const cx = tool.x;
  const cy = tool.y;
  const r = 68;
  const ticks = [];
  for (let deg = 0; deg <= 180; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const rIn = r - (isMajor ? 12 : 6);
    const x1 = cx + rIn * Math.cos(rad);
    const y1 = cy - rIn * Math.sin(rad);
    const x2 = cx + r * Math.cos(rad);
    const y2 = cy - r * Math.sin(rad);
    ticks.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="${isMajor ? 1.2 : 0.7}"/>`);
    if (deg % 45 === 0) {
      const lx = cx + (r - 22) * Math.cos(rad);
      const ly = cy - (r - 22) * Math.sin(rad) + 4;
      ticks.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family="var(--ls-font-mono, monospace)" font-size="10.5" fill="var(--ls-diagram-vellum-ink, #191816)">${deg}°</text>`);
    }
  }
  return `
    <g class="ls-dm-handle" data-dm-handle="tool-protractor" tabindex="0" role="slider"
      aria-label="Calibrated pocket protractor" aria-valuemin="0" aria-valuemax="960" aria-valuenow="${Math.round(cx)}"
      aria-valuetext="Protractor centered at (${Math.round(cx)}, ${Math.round(cy)})">
      <path d="M ${cx - r},${cy} A ${r},${r} 0 0 1 ${cx + r},${cy} Z"
        fill="var(--ls-surface-plate-edge, #E8E0CC)" fill-opacity="0.78"
        stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.3"/>
      <line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="var(--ls-diagram-vellum-accent, #8C4A06)" stroke-width="1.2"/>
      ${ticks.join('')}
      <circle cx="${cx}" cy="${cy}" r="3.5" fill="var(--ls-diagram-vellum-accent, #8C4A06)"/>
    </g>
  `;
}

function renderPocketProbe(tool, reading) {
  const px = tool.x;
  const py = tool.y;
  // Place readout card cleanly in the upper open sky band or left-offset when near the right bridge
  const placeLeft = px > 540;
  const boxX = clamp(placeLeft ? px - 216 : px + 26, 26, 740);
  const boxY = clamp(py < 180 ? py + 34 : 32, 24, 344);
  const anchorX = placeLeft ? boxX + 190 : boxX;
  const anchorY = boxY + 29;
  return `
    <g class="ls-dm-handle" data-dm-handle="tool-probe" tabindex="0" role="slider"
      aria-label="Calibrated pocket probe meter" aria-valuemin="0" aria-valuemax="960" aria-valuenow="${Math.round(px)}"
      aria-valuetext="${escHtml(reading.summary || '')}">
      <circle cx="${px}" cy="${py}" r="22" fill="transparent"/>
      <circle cx="${px}" cy="${py}" r="11" fill="none" stroke="var(--ls-accent-secondary, #1E63B0)" stroke-width="1.8"/>
      <line x1="${px - 16}" y1="${py}" x2="${px + 16}" y2="${py}" stroke="var(--ls-accent-secondary, #1E63B0)" stroke-width="1.1"/>
      <line x1="${px}" y1="${py - 16}" x2="${px}" y2="${py + 16}" stroke="var(--ls-accent-secondary, #1E63B0)" stroke-width="1.1"/>
      <line x1="${px}" y1="${py - 11}" x2="${anchorX}" y2="${anchorY}" stroke="var(--ls-accent-secondary, #1E63B0)" stroke-width="1.1" stroke-dasharray="3 2"/>
      <rect x="${boxX}" y="${boxY}" width="190" height="58" rx="2"
        fill="var(--ls-surface-stage, #111110)" stroke="var(--ls-accent-highlight, #E4A545)" stroke-width="1.2"/>
      <text x="${boxX + 10}" y="${boxY + 18}" font-family="var(--ls-font-mono, monospace)" font-size="11.5" font-weight="700" fill="var(--ls-accent-highlight, #E4A545)">${escHtml(reading.zone || 'PROBE')}</text>
      <text x="${boxX + 10}" y="${boxY + 35}" font-family="var(--ls-font-mono, monospace)" font-size="12" fill="var(--ls-ink-stage, #ECE6DA)">${escHtml(reading.primary || '')}</text>
      <text x="${boxX + 10}" y="${boxY + 50}" font-family="var(--ls-font-mono, monospace)" font-size="11" fill="var(--ls-ink-stage-muted, #B0A99C)">${escHtml(reading.secondary || '')}</text>
    </g>
  `;
}

// ============================================================================
// 4. BUILT-IN PRESET · 'standing-wave-string'
// ============================================================================

const STANDING_WAVE_PRESET = {
  id: 'standing-wave-string',
  title: 'Standing Waves on a Tensioned String',
  plateNo: 'PLATE · LS-I3 · ACOUSTIC BENCH',
  viewBox: { w: 960, h: 430 },
  pxPerUnit: STRING_BENCH.PX_PER_M,
  unitLabel: 'm',
  availableTools: ['ruler', 'probe'],
  defaultState: {
    lengthM: 0.65,
    tensionN: 64,
    linearDensityKgPerM: 0.001,
    harmonic: 2,
    amplitudeMm: 14,
    obstacleEnabled: false,
    obstaclePosFrac: 0.35,
  },
  layers: [
    { id: 'envelope', label: 'Standing envelope', defaultOn: true },
    { id: 'nodes', label: 'Nodes & antinodes', defaultOn: true },
    { id: 'velocity', label: 'Velocity vectors', defaultOn: false },
    { id: 'traveling', label: 'Traveling waves', defaultOn: false },
  ],
  controls: [
    {
      key: 'harmonic',
      label: 'Harmonic n',
      options: [
        { value: 1, label: 'n = 1' },
        { value: 2, label: 'n = 2' },
        { value: 3, label: 'n = 3' },
        { value: 4, label: 'n = 4' },
        { value: 5, label: 'n = 5' },
        { value: 6, label: 'n = 6' },
      ],
    },
    {
      key: 'linearDensityKgPerM',
      label: 'String gauge μ',
      options: [
        { value: 0.0005, label: '0.5 g/m' },
        { value: 0.001, label: '1.0 g/m' },
        { value: 0.002, label: '2.0 g/m' },
        { value: 0.004, label: '4.0 g/m' },
      ],
    },
  ],
  obstacle: {
    label: 'Node-damping finger',
    toggleKey: 'obstacleEnabled',
  },
  missions: [
    {
      id: 'sw-m1',
      label: 'Excite the 3rd harmonic (n = 3) with 2 interior nodes',
      insight: 'At n = 3, three half-wavelengths fit between nut and bridge (λ₃ = 2L/3), creating two stationary interior nodes where displacement is always zero.',
      check: (st, sol) => st.harmonic === 3 && sol.interiorNodeCount === 2,
    },
    {
      id: 'sw-m2',
      label: 'Raise tension T ≥ 200 N to accelerate wave speed',
      insight: 'Wave speed scales as v = √(T/μ): quadrupling tension doubles both wave speed and harmonic frequency fₙ.',
      check: (st) => st.tensionN >= 200,
    },
    {
      id: 'sw-m3',
      label: 'Enable damping finger on an interior node (retention ≥ 92%)',
      insight: 'Touching an exact node preserves the harmonic at full amplitude because a node never moves; touching an antinode kills the oscillation.',
      check: (st, sol) => Boolean(st.obstacleEnabled) && st.harmonic >= 2 && sol.dampingRetention >= 0.92 && sol.obstaclePosFrac > 0.1 && sol.obstaclePosFrac < 0.9,
    },
  ],
  solve: solveStandingWaveString,
  handles: [
    {
      id: 'bridge',
      label: 'Movable bridge (string length L)',
      axis: 'x',
      min: STRING_BENCH.MIN_L,
      max: STRING_BENCH.MAX_L,
      step: 0.02,
      fromPoint: (pt, state) => ({
        ...state,
        lengthM: clamp(
          Math.round(((pt.x - STRING_BENCH.NUT_X) / STRING_BENCH.PX_PER_M) * 50) / 50,
          STRING_BENCH.MIN_L,
          STRING_BENCH.MAX_L
        ),
      }),
      fromKey: (delta, state) => ({
        ...state,
        lengthM: clamp(Number((state.lengthM + delta * 0.02).toFixed(2)), STRING_BENCH.MIN_L, STRING_BENCH.MAX_L),
      }),
    },
    {
      id: 'tension',
      label: 'Suspended tension mass (tension T)',
      axis: 'y',
      min: STRING_BENCH.MIN_T,
      max: STRING_BENCH.MAX_T,
      step: 4,
      fromPoint: (pt, state) => {
        const norm = clamp((pt.y - 256) / 96, 0, 1);
        const t = STRING_BENCH.MIN_T + norm * (STRING_BENCH.MAX_T - STRING_BENCH.MIN_T);
        return {
          ...state,
          tensionN: clamp(Math.round(t / 4) * 4, STRING_BENCH.MIN_T, STRING_BENCH.MAX_T),
        };
      },
      fromKey: (delta, state) => ({
        ...state,
        tensionN: clamp(Math.round(state.tensionN + delta * 4), STRING_BENCH.MIN_T, STRING_BENCH.MAX_T),
      }),
    },
    {
      id: 'obstacle',
      label: 'Damping finger position along string',
      axis: 'x',
      min: 0.05,
      max: 0.95,
      step: 0.02,
      fromPoint: (pt, state, sol) => {
        const span = Math.max(40, sol.bench.bridgeX - STRING_BENCH.NUT_X);
        const frac = clamp((pt.x - STRING_BENCH.NUT_X) / span, 0.05, 0.95);
        return { ...state, obstaclePosFrac: Number(frac.toFixed(3)) };
      },
      fromKey: (delta, state) => ({
        ...state,
        obstaclePosFrac: clamp(Number((state.obstaclePosFrac + delta * 0.02).toFixed(3)), 0.05, 0.95),
      }),
    },
  ],
  sampleProbe: (state, sol, pt, phaseRad) => {
    const xM = (pt.x - STRING_BENCH.NUT_X) / STRING_BENCH.PX_PER_M;
    const fSub = `f${subDigit(sol.harmonic)}`;
    const onString = xM >= 0 && xM <= sol.lengthM && Math.abs(pt.y - STRING_BENCH.STRING_Y) <= 115;
    if (!onString) {
      return {
        zone: 'OFF STRING',
        primary: `${fSub} = ${fmtNum(sol.frequencyHz, 1)} Hz`,
        secondary: 'Move reticle over vibrating span',
        summary: `Probe off string; harmonic frequency ${fmtNum(sol.frequencyHz, 1)} Hz`,
      };
    }
    const env = sol.envelopeMm(xM);
    const disp = sol.displacementMm(xM, phaseRad);
    const nearNode = sol.nodePositionsM.some((nx) => Math.abs(nx - xM) <= 0.025 * sol.lengthM);
    const nearAnti = sol.antinodePositionsM.some((ax) => Math.abs(ax - xM) <= 0.025 * sol.lengthM);
    const zone = nearNode ? 'AT NODE' : nearAnti ? 'AT ANTINODE' : `x = ${fmtNum(xM, 2)} m`;
    return {
      zone,
      primary: `Amp ${fmtNum(env, 1)} mm · y ${fmtNum(disp, 1)} mm`,
      secondary: `${fSub} ${fmtNum(sol.frequencyHz, 1)} Hz · λ ${fmtNum(sol.wavelengthM, 2)} m`,
      summary: `${zone}, envelope amplitude ${fmtNum(env, 1)} mm, frequency ${fmtNum(sol.frequencyHz, 1)} Hz`,
    };
  },
  metrics: (_state, sol) => [
    { label: 'Length L', value: `${fmtNum(sol.lengthM, 2)} m` },
    { label: 'Tension T', value: `${fmtNum(sol.tensionN, 0)} N` },
    { label: 'Wave speed v', value: `${fmtNum(sol.waveSpeedMs, 1)} m/s` },
    { label: `Frequency f${subDigit(sol.harmonic)}`, value: `${fmtNum(sol.frequencyHz, 1)} Hz` },
    { label: `Wavelength λ${subDigit(sol.harmonic)}`, value: `${fmtNum(sol.wavelengthM, 2)} m` },
    { label: 'Retention', value: `${Math.round(sol.dampingRetention * 100)}%` },
  ],
  statusText: (_state, sol) => (
    `n = ${sol.harmonic} · L = ${fmtNum(sol.lengthM, 2)} m · T = ${fmtNum(sol.tensionN, 0)} N · f${subDigit(sol.harmonic)} = ${fmtNum(sol.frequencyHz, 1)} Hz`
  ),
  renderBench: ({ state, solved, layers, phaseRad, activeDrag }) => {
    const { W, H, NUT_X, STRING_Y, PX_PER_M, PX_PER_MM_AMP } = STRING_BENCH;
    const bx = solved.bench.bridgeX;
    const spanPx = bx - NUT_X;
    const pulleyX = 846;
    const pulleyR = 16;
    const pulleyCY = STRING_Y + pulleyR;
    const wireDropX = pulleyX + pulleyR;
    const weightY = solved.bench.weightY;
    const fSub = `f${subDigit(solved.harmonic)}`;
    const railTopY = 316;
    const railH = 16;
    const halo = 'stroke="var(--ls-surface-plate, #F4EFE4)" stroke-width="4.2" stroke-linejoin="round" paint-order="stroke"';

    // Build gridlines & scale ruler along machined bench bed
    const bedTicks = [];
    for (let cm = 0; cm <= 120; cm += 5) {
      const tx = NUT_X + (cm / 100) * PX_PER_M;
      const major = cm % 20 === 0;
      const mid = cm % 10 === 0 && !major;
      bedTicks.push(`
        <line x1="${tx.toFixed(1)}" y1="${railTopY + railH}" x2="${tx.toFixed(1)}" y2="${railTopY + railH + (major ? 12 : mid ? 8 : 5)}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="${major ? 1.15 : 0.7}" opacity="${major ? 0.78 : 0.55}"/>
        ${major ? `<text x="${tx.toFixed(1)}" y="${railTopY + railH + 28}" text-anchor="middle" font-family="var(--ls-font-mono, monospace)" font-size="11.5" font-weight="600" fill="var(--ls-diagram-vellum-ink, #191816)">${(cm / 100).toFixed(1)} m</text>` : ''}
      `);
    }

    // Build wave paths across [0, L]
    const samples = 120;
    const wavePts = [];
    const envTopPts = [];
    const envBotPts = [];
    const rightWavePts = [];
    const leftWavePts = [];

    for (let i = 0; i <= samples; i += 1) {
      const frac = i / samples;
      const xM = frac * solved.lengthM;
      const sx = NUT_X + frac * spanPx;
      const yDisp = solved.displacementMm(xM, phaseRad) * PX_PER_MM_AMP;
      const yEnv = solved.envelopeMm(xM) * PX_PER_MM_AMP;
      wavePts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)},${(STRING_Y - yDisp).toFixed(1)}`);
      envTopPts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)},${(STRING_Y - yEnv).toFixed(1)}`);
      envBotPts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)},${(STRING_Y + yEnv).toFixed(1)}`);

      if (layers.traveling) {
        const halfA = solved.effectiveAmplitudeMm * 0.5 * PX_PER_MM_AMP;
        const kx = solved.waveNumberRadPerM * xM;
        const yR = halfA * Math.sin(kx - phaseRad);
        const yL = halfA * Math.sin(kx + phaseRad);
        rightWavePts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)},${(STRING_Y - yR).toFixed(1)}`);
        leftWavePts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)},${(STRING_Y - yL).toFixed(1)}`);
      }
    }

    // Envelope fill & dashed lines
    const envelopeMarkup = layers.envelope ? `
      <path d="${envTopPts.join(' ')}" fill="none" stroke="var(--ls-diagram-vellum-secondary, #265675)" stroke-width="1.35" stroke-dasharray="5 4" opacity="0.72"/>
      <path d="${envBotPts.join(' ')}" fill="none" stroke="var(--ls-diagram-vellum-secondary, #265675)" stroke-width="1.35" stroke-dasharray="5 4" opacity="0.72"/>
    ` : '';

    // Superposed traveling waves
    const travelingMarkup = layers.traveling ? `
      <path d="${rightWavePts.join(' ')}" fill="none" stroke="var(--ls-accent-primary, #C41E25)" stroke-width="1.25" stroke-dasharray="4 3" opacity="0.65"/>
      <path d="${leftWavePts.join(' ')}" fill="none" stroke="var(--ls-diagram-vellum-tertiary, #336355)" stroke-width="1.25" stroke-dasharray="2 3" opacity="0.65"/>
    ` : '';

    // Particle velocity vectors
    let velocityMarkup = '';
    if (layers.velocity) {
      const arrows = [];
      const arrowCount = 16;
      const maxVel = Math.max(1, solved.effectiveAmplitudeMm * solved.angularFreqRadPerS);
      for (let i = 1; i < arrowCount; i += 1) {
        const frac = i / arrowCount;
        const xM = frac * solved.lengthM;
        const sx = NUT_X + frac * spanPx;
        const yPos = STRING_Y - solved.displacementMm(xM, phaseRad) * PX_PER_MM_AMP;
        const vel = solved.velocityMmPerS(xM, phaseRad);
        const lenPx = (vel / maxVel) * 44;
        if (Math.abs(lenPx) < 2) continue;
        const yEnd = yPos - lenPx;
        const dir = lenPx > 0 ? -1 : 1;
        arrows.push(`
          <line x1="${sx.toFixed(1)}" y1="${yPos.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${yEnd.toFixed(1)}" stroke="var(--ls-accent-primary, #C41E25)" stroke-width="1.5"/>
          <polygon points="${sx.toFixed(1)},${(yEnd + dir * 6).toFixed(1)} ${(sx - 3.5).toFixed(1)},${yEnd.toFixed(1)} ${(sx + 3.5).toFixed(1)},${yEnd.toFixed(1)}" fill="var(--ls-accent-primary, #C41E25)"/>
        `);
      }
      velocityMarkup = arrows.join('');
    }

    // Node & antinode markers (interior nodes placed below string so upper Finger handle never overlaps N₁)
    let nodesMarkup = '';
    if (layers.nodes) {
      const nDots = solved.nodePositionsM.map((nx, idx) => {
        const sx = NUT_X + nx * PX_PER_M;
        const isInterior = idx > 0 && idx < solved.nodePositionsM.length - 1;
        return `
          ${isInterior ? `<line x1="${sx.toFixed(1)}" y1="${STRING_Y + 7}" x2="${sx.toFixed(1)}" y2="${STRING_Y + 20}" stroke="var(--ls-accent-primary, #C41E25)" stroke-width="0.95" stroke-dasharray="2 2" opacity="0.65"/>` : ''}
          <circle cx="${sx.toFixed(1)}" cy="${STRING_Y}" r="${isInterior ? 5.2 : 4.0}"
            fill="var(--ls-surface-plate, #F4EFE4)" stroke="var(--ls-accent-primary, #C41E25)" stroke-width="2"/>
          ${isInterior ? `<text x="${sx.toFixed(1)}" y="${STRING_Y + 34}" text-anchor="middle" font-family="var(--ls-font-mono, monospace)" font-size="12" font-weight="700" fill="var(--ls-accent-primary, #C41E25)" ${halo}>N${subDigit(idx)}</text>` : ''}
        `;
      }).join('');
      const aDots = solved.antinodePositionsM.map((ax) => {
        const sx = NUT_X + ax * PX_PER_M;
        const envPx = solved.envelopeMm(ax) * PX_PER_MM_AMP;
        return `
          <line x1="${sx.toFixed(1)}" y1="${(STRING_Y - envPx).toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(STRING_Y + envPx).toFixed(1)}"
            stroke="var(--ls-diagram-vellum-tertiary, #336355)" stroke-width="1.1" stroke-dasharray="2 2" opacity="0.6"/>
          <text x="${sx.toFixed(1)}" y="${(STRING_Y - Math.max(22, envPx + 12)).toFixed(1)}" text-anchor="middle"
            font-family="var(--ls-font-mono, monospace)" font-size="12" font-weight="700" fill="var(--ls-diagram-vellum-tertiary, #336355)" ${halo}>A</text>
        `;
      }).join('');
      nodesMarkup = aDots + nDots;
    }

    // Movable node-damping finger obstacle
    let obstacleMarkup = '';
    if (state.obstacleEnabled) {
      const ox = solved.bench.obstacleX;
      const pct = Math.round(solved.dampingRetention * 100);
      obstacleMarkup = `
        <line x1="${ox.toFixed(1)}" y1="74" x2="${ox.toFixed(1)}" y2="${STRING_Y - 6}"
          stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="3.2" stroke-linecap="round"/>
        <rect x="${(ox - 54).toFixed(1)}" y="50" width="108" height="24" rx="2"
          fill="var(--ls-surface-stage, #111110)" stroke="var(--ls-accent-highlight, #E4A545)" stroke-width="1"/>
        <text x="${ox.toFixed(1)}" y="66" text-anchor="middle" font-family="var(--ls-font-mono, monospace)" font-size="11.5" font-weight="700" fill="var(--ls-ink-stage, #ECE6DA)">Finger · ${pct}%</text>
        ${renderDmHandleMarkup({
          id: 'obstacle',
          x: ox,
          y: STRING_Y - 22,
          r: 8.5,
          label: 'Damping finger position along string',
          valueText: `${Math.round(state.obstaclePosFrac * 100)}% of L (${pct}% amplitude retained)`,
          min: 0.05,
          max: 0.95,
          now: state.obstaclePosFrac,
          axis: 'x',
          dragging: activeDrag === 'obstacle',
          fillVar: 'var(--ls-accent-secondary, #1E63B0)',
        })}
      `;
    }

    // Turned-brass hanging cylindrical tension weight geometry
    const wtW = 42;
    const wtH = 44;
    const wtLeft = wireDropX - wtW / 2;
    const wtRight = wireDropX + wtW / 2;
    const wtBot = weightY + wtH;

    return `
      <defs>
        <pattern id="ls-sb-border-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-opacity="0.22" stroke-width="0.85"/>
        </pattern>
        <pattern id="ls-sb-bench-grain" width="10" height="6" patternUnits="userSpaceOnUse">
          <line x1="0" y1="3" x2="10" y2="3" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-opacity="0.09" stroke-width="0.7"/>
        </pattern>
      </defs>

      <!-- Mitered 45° hatched double-rule ASME plate border -->
      <path d="M 10,10 H ${W - 10} V ${H - 10} H 10 Z M 19,19 V ${H - 19} H ${W - 19} V 19 Z"
        fill="url(#ls-sb-border-hatch)" fill-rule="evenodd"/>
      <rect x="10" y="10" width="9" height="9" fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.75"/>
      <rect x="${W - 19}" y="10" width="9" height="9" fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.75"/>
      <rect x="10" y="${H - 19}" width="9" height="9" fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.75"/>
      <rect x="${W - 19}" y="${H - 19}" width="9" height="9" fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.75"/>
      <rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.6"/>
      <rect x="19" y="19" width="${W - 38}" height="${H - 38}" fill="none" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.75" opacity="0.72"/>

      <!-- Machined acoustic bench rail & recessed metric scale -->
      <path d="M 74,${railTopY} H 826 L 832,${railTopY + 5} V ${railTopY + railH} H 68 V ${railTopY + 5} Z"
        fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.35"/>
      <rect x="74" y="${railTopY + 4}" width="752" height="${railH - 7}" fill="url(#ls-sb-bench-grain)"/>
      <line x1="72" y1="${railTopY + 3}" x2="828" y2="${railTopY + 3}" stroke="var(--ls-surface-paper, #F6F6F3)" stroke-width="1.1" opacity="0.65"/>
      <circle cx="84" cy="${railTopY + 8}" r="2.2" fill="var(--ls-diagram-vellum-ink, #191816)" opacity="0.65"/>
      <circle cx="816" cy="${railTopY + 8}" r="2.2" fill="var(--ls-diagram-vellum-ink, #191816)" opacity="0.65"/>
      ${bedTicks.join('')}

      <!-- Equilibrium axis -->
      <line x1="${NUT_X}" y1="${STRING_Y}" x2="${pulleyX}" y2="${STRING_Y}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.9" stroke-dasharray="6 3 1.5 3" opacity="0.4"/>

      <!-- Chamfered machined brass nut anchor (x = 0) -->
      <g class="ls-sb-nut">
        <!-- Flanged mounting baseplate -->
        <path d="M ${NUT_X - 24},${railTopY} H ${NUT_X + 18} V ${railTopY - 7} L ${NUT_X + 14},${railTopY - 11} H ${NUT_X - 20} L ${NUT_X - 24},${railTopY - 7} Z"
          fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.3"/>
        <!-- Tapered chamfered pedestal column -->
        <path d="M ${NUT_X - 16},${railTopY - 11} L ${NUT_X - 10},${STRING_Y + 6} L ${NUT_X - 4},${STRING_Y} H ${NUT_X + 3} L ${NUT_X + 8},${STRING_Y + 8} L ${NUT_X + 11},${railTopY - 11} Z"
          fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.35" stroke-linejoin="round"/>
        <!-- Subtle bevel highlight & recessed shadow edge -->
        <line x1="${NUT_X - 12}" y1="${railTopY - 13}" x2="${NUT_X - 7}" y2="${STRING_Y + 8}" stroke="var(--ls-surface-paper, #F6F6F3)" stroke-width="2" opacity="0.72"/>
        <line x1="${NUT_X + 4}" y1="${STRING_Y + 8}" x2="${NUT_X + 7}" y2="${railTopY - 13}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.4" opacity="0.22"/>
        <!-- Precision grooved brass string saddle & anchor pin -->
        <polygon points="${NUT_X},${STRING_Y} ${NUT_X - 7},${STRING_Y + 9} ${NUT_X + 7},${STRING_Y + 9}"
          fill="var(--ls-accent-highlight, #E4A545)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.2"/>
        <circle cx="${NUT_X - 16}" cy="${railTopY - 5}" r="1.8" fill="var(--ls-diagram-vellum-ink, #191816)"/>
        <circle cx="${NUT_X + 11}" cy="${railTopY - 5}" r="1.8" fill="var(--ls-diagram-vellum-ink, #191816)"/>
      </g>
      <text x="${NUT_X}" y="388" text-anchor="middle" font-family="var(--ls-font-display, sans-serif)" font-size="12" font-weight="700" fill="var(--ls-diagram-vellum-ink, #191816)">Fixed nut</text>

      <!-- Pulley stanchion, spoked grooved pulley wheel & tangent string path -->
      <g class="ls-sb-pulley">
        <!-- Cast mounting bracket bolted to bench end -->
        <path d="M 812,${railTopY} L 838,${pulleyCY + 6} L 852,${pulleyCY + 6} L 826,${railTopY} Z"
          fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.25" stroke-linejoin="round"/>
        <!-- Tangent string path from bridge over pulley quadrant down to weight eye -->
        <path d="M ${bx.toFixed(1)},${STRING_Y} H ${pulleyX} A ${pulleyR},${pulleyR} 0 0 1 ${wireDropX},${pulleyCY} V ${(weightY - 11).toFixed(1)}"
          fill="none" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.85" stroke-linecap="round"/>
        <!-- Spoked grooved pulley wheel -->
        <circle cx="${pulleyX}" cy="${pulleyCY}" r="${pulleyR + 3}" fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.45"/>
        <circle cx="${pulleyX}" cy="${pulleyCY}" r="${pulleyR}" fill="var(--ls-surface-plate, #F4EFE4)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.9" stroke-dasharray="3 2"/>
        <circle cx="${pulleyX}" cy="${pulleyCY}" r="${pulleyR - 4}" fill="var(--ls-surface-plate, #F4EFE4)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.1"/>
        <!-- 4 radial spokes -->
        <line x1="${pulleyX - 11}" y1="${pulleyCY}" x2="${pulleyX + 11}" y2="${pulleyCY}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.35"/>
        <line x1="${pulleyX}" y1="${pulleyCY - 11}" x2="${pulleyX}" y2="${pulleyCY + 11}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.35"/>
        <line x1="${pulleyX - 8}" y1="${pulleyCY - 8}" x2="${pulleyX + 8}" y2="${pulleyCY + 8}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.9" opacity="0.6"/>
        <line x1="${pulleyX - 8}" y1="${pulleyCY + 8}" x2="${pulleyX + 8}" y2="${pulleyCY - 8}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.9" opacity="0.6"/>
        <!-- Brass hub & axle pin -->
        <circle cx="${pulleyX}" cy="${pulleyCY}" r="4.6" fill="var(--ls-accent-highlight, #E4A545)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.2"/>
        <circle cx="${pulleyX}" cy="${pulleyCY}" r="1.6" fill="var(--ls-diagram-vellum-ink, #191816)"/>
      </g>

      <!-- Turned-brass cylindrical hanging tension weight with collar hook, shoulder bevel & knurl lines -->
      <g class="ls-sb-weight">
        <!-- Suspension hook eye & neck collar -->
        <circle cx="${wireDropX}" cy="${(weightY - 8).toFixed(1)}" r="4.2" fill="none" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.5"/>
        <rect x="${(wireDropX - 6).toFixed(1)}" y="${(weightY - 4).toFixed(1)}" width="12" height="5" rx="1"
          fill="var(--ls-accent-highlight, #E4A545)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.2"/>
        <!-- Chamfered cylindrical turned-brass body -->
        <path d="M ${(wtLeft + 5).toFixed(1)},${weightY.toFixed(1)} H ${(wtRight - 5).toFixed(1)} L ${wtRight.toFixed(1)},${(weightY + 5).toFixed(1)} V ${(wtBot - 4).toFixed(1)} L ${(wtRight - 3).toFixed(1)},${wtBot.toFixed(1)} H ${(wtLeft + 3).toFixed(1)} L ${wtLeft.toFixed(1)},${(wtBot - 4).toFixed(1)} V ${(weightY + 5).toFixed(1)} Z"
          fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.4" stroke-linejoin="round"/>
        <!-- Cylindrical specular bevel highlight & shadow flute -->
        <rect x="${(wtLeft + 4).toFixed(1)}" y="${(weightY + 5).toFixed(1)}" width="6" height="${(wtH - 9).toFixed(1)}" fill="var(--ls-surface-paper, #F6F6F3)" opacity="0.65"/>
        <rect x="${(wtRight - 9).toFixed(1)}" y="${(weightY + 5).toFixed(1)}" width="7" height="${(wtH - 9).toFixed(1)}" fill="var(--ls-diagram-vellum-ink, #191816)" opacity="0.14"/>
        <!-- Fine machined knurl bands near top and bottom collars -->
        <line x1="${(wtLeft + 1).toFixed(1)}" y1="${(weightY + 8).toFixed(1)}" x2="${(wtRight - 1).toFixed(1)}" y2="${(weightY + 8).toFixed(1)}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.9" stroke-dasharray="2 2" opacity="0.55"/>
        <line x1="${(wtLeft + 1).toFixed(1)}" y1="${(weightY + 11).toFixed(1)}" x2="${(wtRight - 1).toFixed(1)}" y2="${(weightY + 11).toFixed(1)}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.8" opacity="0.4"/>
        <line x1="${(wtLeft + 1).toFixed(1)}" y1="${(wtBot - 9).toFixed(1)}" x2="${(wtRight - 1).toFixed(1)}" y2="${(wtBot - 9).toFixed(1)}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.9" stroke-dasharray="2 2" opacity="0.55"/>
        <line x1="${(wtLeft + 1).toFixed(1)}" y1="${(wtBot - 6).toFixed(1)}" x2="${(wtRight - 1).toFixed(1)}" y2="${(wtBot - 6).toFixed(1)}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.8" opacity="0.4"/>
      </g>
      <text x="${wireDropX}" y="${(wtBot + 17).toFixed(1)}" text-anchor="middle" font-family="var(--ls-font-mono, monospace)" font-size="12.5" font-weight="700" fill="var(--ls-diagram-vellum-ink, #191816)" ${halo}>T = ${Math.round(solved.tensionN)} N</text>

      <!-- Wave layers -->
      ${envelopeMarkup}
      ${travelingMarkup}
      <path d="${wavePts.join(' ')}" fill="none" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="2.6" stroke-linecap="round"/>
      ${velocityMarkup}
      ${nodesMarkup}

      <!-- Movable chamfered brass bridge saddle & sliding foot -->
      <g class="ls-sb-bridge">
        <!-- Sliding dovetail foot on bench rail -->
        <path d="M ${(bx - 19).toFixed(1)},${railTopY} H ${(bx + 19).toFixed(1)} L ${(bx + 15).toFixed(1)},${railTopY - 8} H ${(bx - 15).toFixed(1)} Z"
          fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.3" stroke-linejoin="round"/>
        <!-- Tapered beveled brass bridge body -->
        <path d="M ${(bx - 13).toFixed(1)},${railTopY - 8} L ${(bx - 4).toFixed(1)},${STRING_Y + 5} L ${bx.toFixed(1)},${STRING_Y} L ${(bx + 4).toFixed(1)},${STRING_Y + 5} L ${(bx + 13).toFixed(1)},${railTopY - 8} Z"
          fill="var(--ls-surface-plate-edge, #E8E0CC)" stroke="var(--ls-diagram-vellum-accent, #8C4A06)" stroke-width="1.55" stroke-linejoin="round"/>
        <!-- Bevel highlight & vertical center rib -->
        <line x1="${(bx - 9).toFixed(1)}" y1="${railTopY - 10}" x2="${(bx - 2.5).toFixed(1)}" y2="${STRING_Y + 7}" stroke="var(--ls-surface-paper, #F6F6F3)" stroke-width="1.9" opacity="0.72"/>
        <line x1="${bx.toFixed(1)}" y1="${STRING_Y + 4}" x2="${bx.toFixed(1)}" y2="${railTopY - 9}" stroke="var(--ls-diagram-vellum-accent, #8C4A06)" stroke-width="1.05" opacity="0.65"/>
        <!-- Precision saddle cap -->
        <circle cx="${bx.toFixed(1)}" cy="${STRING_Y}" r="3.4" fill="var(--ls-accent-highlight, #E4A545)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.2"/>
      </g>
      <text x="${bx.toFixed(1)}" y="388" text-anchor="middle" font-family="var(--ls-font-mono, monospace)" font-size="12" font-weight="700" fill="var(--ls-diagram-vellum-accent, #8C4A06)" ${halo}>Bridge L = ${fmtNum(solved.lengthM, 2)} m</text>

      ${renderDmHandleMarkup({
        id: 'bridge',
        x: bx,
        y: 284,
        r: 9.5,
        label: 'Movable bridge string length',
        valueText: `${fmtNum(solved.lengthM, 2)} m`,
        min: STRING_BENCH.MIN_L,
        max: STRING_BENCH.MAX_L,
        now: solved.lengthM,
        axis: 'x',
        dragging: activeDrag === 'bridge',
      })}

      ${renderDmHandleMarkup({
        id: 'tension',
        x: wireDropX,
        y: weightY + wtH / 2,
        r: 8.5,
        label: 'Tension mass weight',
        valueText: `${Math.round(solved.tensionN)} N`,
        min: STRING_BENCH.MIN_T,
        max: STRING_BENCH.MAX_T,
        now: solved.tensionN,
        axis: 'y',
        dragging: activeDrag === 'tension',
      })}

      ${obstacleMarkup}

      <!-- Top-left equation summary inside plate -->
      <text x="36" y="46" font-family="var(--ls-font-mono, monospace)" font-size="12.5" font-weight="700" fill="var(--ls-diagram-vellum-ink, #191816)">v = √(T/μ) = ${fmtNum(solved.waveSpeedMs, 1)} m/s   ·   ${fSub} = (n/2L)v = ${fmtNum(solved.frequencyHz, 1)} Hz</text>
    `;
  },
};

registerSandboxPreset('standing-wave-string', STANDING_WAVE_PRESET);

// ============================================================================
// 5. MAIN MOUNT FUNCTION · mountDiscoverySandbox(container, cfg, ctx)
// ============================================================================

/**
 * Mount an `LS-I3` Discovery Simulation Sandbox for any registered preset or inline spec.
 * @param {HTMLElement} container
 * @param {object} [cfg]
 * @param {object} [ctx]
 * @returns {{ el: HTMLElement, getState: () => object, setState: (patch: object) => object, reset: () => object, destroy: () => void }}
 */
export function mountDiscoverySandbox(container, cfg = {}, ctx = {}) {
  if (!container) {
    throw new Error('mountDiscoverySandbox requires a DOM container element.');
  }
  ensureStyles();

  const preset = cfg.presetSpec
    ? registerSandboxPreset(cfg.preset || `inline-${++uidCounter}`, cfg.presetSpec)
    : (getSandboxPreset(cfg.preset || 'standing-wave-string') || STANDING_WAVE_PRESET);

  const uid = `ls-sb-${++uidCounter}`;
  const ac = new AbortController();
  const { signal } = ac;

  const layersSpec = Array.isArray(cfg.layers) && cfg.layers.length ? cfg.layers : preset.layers;
  const missionsSpec = Array.isArray(cfg.missions) && cfg.missions.length ? cfg.missions : preset.missions;
  const obstacleSpec = cfg.obstacle !== undefined ? cfg.obstacle : preset.obstacle;
  const vb = preset.viewBox || { w: 960, h: 430 };

  const initialLayers = {};
  for (const l of layersSpec) {
    initialLayers[l.id] = l.defaultOn !== false;
  }

  const initialTools = {
    ruler: { enabled: Boolean(cfg.showRuler), x: 140, y: 264 },
    protractor: { enabled: Boolean(cfg.showProtractor), x: 420, y: 205 },
    probe: { enabled: Boolean(cfg.showProbe), x: 310, y: 205 },
  };

  const baseState = {
    ...preset.defaultState,
    ...(cfg.initialState || {}),
  };

  let state = { ...baseState };
  let layers = { ...initialLayers };
  let tools = {
    ruler: { ...initialTools.ruler },
    protractor: { ...initialTools.protractor },
    probe: { ...initialTools.probe },
  };
  let missionDone = new Set();
  let latestInsight = null;
  let activeDrag = null;
  let dragOffset = { x: 0, y: 0 };
  let phaseRad = 0;
  let paused = prefersReducedMotion();
  let rafId = null;
  let lastTs = 0;
  let destroyed = false;

  const title = cfg.title || preset.title;
  const availableTools = new Set(
    Array.isArray(cfg.tools) && cfg.tools.length
      ? cfg.tools
      : (Array.isArray(preset.availableTools) && preset.availableTools.length
          ? preset.availableTools
          : ['ruler', 'protractor', 'probe'])
  );

  container.innerHTML = `
    <section class="ls-ix-shell" id="${uid}" aria-label="${escHtml(title)}">
      <header class="ls-ix-head">
        <div class="ls-ix-head-left">
          <h3 class="ls-ix-title">${escHtml(title)}</h3>
        </div>
        <div class="ls-ix-status" data-sb-status aria-live="polite"></div>
      </header>

      ${missionsSpec.length ? `
        <div class="ls-ix-missions" role="list" aria-label="Discovery missions" data-sb-missions>
          ${missionsSpec.map((m, idx) => `
            <div class="ls-ix-mission" role="listitem" data-mission-id="${escHtml(m.id || idx)}">
              <span class="ls-ix-mission-dot" aria-hidden="true">${idx + 1}</span>
              <span>${escHtml(m.label || '')}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div class="ls-ix-sandbox-stage">
        <svg class="ls-ix-sandbox-svg" data-sb-svg viewBox="0 0 ${vb.w} ${vb.h}" preserveAspectRatio="xMidYMid meet" role="group"
          aria-label="${escHtml(title)} interactive simulation bench"></svg>
      </div>

      <div class="ls-ix-telemetry" data-sb-telemetry></div>

      <div class="ls-ix-insight" data-sb-insight aria-live="polite">
        <span class="ls-ix-insight-tag">Explore</span>
        <span>Drag handles directly on the bench or attach pocket measuring tools to test hypotheses.</span>
      </div>

      <footer class="ls-ix-rack">
        <div class="ls-ix-rack-group" data-sb-controls></div>
        <div class="ls-ix-rack-group" data-sb-layers></div>
        <div class="ls-ix-rack-group" data-sb-tools>
          <span class="ls-ix-rack-lbl">Tools</span>
          ${availableTools.has('ruler') ? '<button type="button" class="ls-ix-btn" data-tool-toggle="ruler" aria-pressed="false">Ruler</button>' : ''}
          ${availableTools.has('protractor') ? '<button type="button" class="ls-ix-btn" data-tool-toggle="protractor" aria-pressed="false">Protractor</button>' : ''}
          ${availableTools.has('probe') ? '<button type="button" class="ls-ix-btn" data-tool-toggle="probe" aria-pressed="false">Probe meter</button>' : ''}
          ${obstacleSpec ? `<button type="button" class="ls-ix-btn" data-obstacle-toggle aria-pressed="false">${escHtml(obstacleSpec.label || 'Obstacle')}</button>` : ''}
        </div>
        <div class="ls-ix-rack-group">
          ${preset.animated ? `<button type="button" class="ls-ix-btn" data-sb-pause aria-pressed="${paused}">${paused ? 'Play' : 'Pause'}</button>` : ''}
          <button type="button" class="ls-ix-btn" data-sb-reset>Reset</button>
        </div>
      </footer>
    </section>
  `;

  const shell = container.querySelector(`#${uid}`);
  const svg = shell.querySelector('[data-sb-svg]');
  const statusEl = shell.querySelector('[data-sb-status]');
  const telemetryEl = shell.querySelector('[data-sb-telemetry]');
  const insightEl = shell.querySelector('[data-sb-insight]');
  const controlsHost = shell.querySelector('[data-sb-controls]');
  const layersHost = shell.querySelector('[data-sb-layers]');
  const pauseBtn = shell.querySelector('[data-sb-pause]');
  const resetBtn = shell.querySelector('[data-sb-reset]');
  const obstacleBtn = shell.querySelector('[data-obstacle-toggle]');

  function solveCurrent() {
    try {
      return preset.solve(state);
    } catch (err) {
      logDiagnostic('SOLVER_ERROR', err?.message || String(err));
      return {};
    }
  }

  function renderControls() {
    if (!preset.controls.length) {
      controlsHost.hidden = true;
    } else {
      controlsHost.innerHTML = preset.controls.map((ctrl) => `
        <span class="ls-ix-rack-lbl">${escHtml(ctrl.label)}</span>
        <div class="ls-ix-chips" role="group" aria-label="${escHtml(ctrl.label)}">
          ${ctrl.options.map((opt) => {
            const active = state[ctrl.key] === opt.value;
            return `<button type="button" class="ls-ix-chip" data-ctrl-key="${escHtml(ctrl.key)}" data-ctrl-val="${escHtml(opt.value)}" aria-pressed="${active}">${escHtml(opt.label)}</button>`;
          }).join('')}
        </div>
      `).join('');
    }

    if (!layersSpec.length) {
      layersHost.hidden = true;
    } else {
      layersHost.innerHTML = `
        <span class="ls-ix-rack-lbl">Layers</span>
        <div class="ls-ix-chips" role="group" aria-label="Representation layers">
          ${layersSpec.map((l) => `
            <button type="button" class="ls-ix-chip" data-layer-id="${escHtml(l.id)}" aria-pressed="${Boolean(layers[l.id])}">${escHtml(l.label)}</button>
          `).join('')}
        </div>
      `;
    }

    shell.querySelectorAll('[data-tool-toggle]').forEach((btn) => {
      const k = btn.dataset.toolToggle;
      btn.setAttribute('aria-pressed', String(Boolean(tools[k]?.enabled)));
    });

    if (obstacleBtn && obstacleSpec) {
      const key = obstacleSpec.toggleKey || 'obstacleEnabled';
      obstacleBtn.setAttribute('aria-pressed', String(Boolean(state[key])));
    }
  }

  function evaluateMissions(solved) {
    let newlyVerified = null;
    missionsSpec.forEach((m, idx) => {
      const mid = String(m.id || idx);
      let ok = false;
      try {
        ok = typeof m.check === 'function' ? Boolean(m.check(state, solved)) : false;
      } catch (err) {
        logDiagnostic('MISSION_CHECK_ERROR', err?.message || String(err));
      }
      if (ok && !missionDone.has(mid)) {
        missionDone.add(mid);
        newlyVerified = m;
      }
      const el = shell.querySelector(`[data-mission-id="${CSS.escape(mid)}"]`);
      if (el) {
        el.classList.toggle('is-done', missionDone.has(mid));
        const dot = el.querySelector('.ls-ix-mission-dot');
        if (dot) dot.textContent = missionDone.has(mid) ? '✓' : String(idx + 1);
      }
    });

    if (newlyVerified) {
      latestInsight = newlyVerified.insight || newlyVerified.label;
      if (typeof cfg.onMissionComplete === 'function') {
        cfg.onMissionComplete({ missionId: newlyVerified.id, completed: missionDone.size, total: missionsSpec.length });
      }
      if (missionDone.size === missionsSpec.length && typeof cfg.onComplete === 'function') {
        cfg.onComplete({ preset: preset.id, completed: missionDone.size, total: missionsSpec.length, state: { ...state } });
      }
    }

    if (latestInsight) {
      insightEl.classList.add('is-verified');
      insightEl.innerHTML = `<span class="ls-ix-insight-tag">Verified (${missionDone.size}/${missionsSpec.length})</span><span>${escHtml(latestInsight)}</span>`;
    } else {
      insightEl.classList.remove('is-verified');
      insightEl.innerHTML = `<span class="ls-ix-insight-tag">Explore</span><span>Drag handles directly on the bench or attach pocket measuring tools to investigate.</span>`;
    }
  }

  function renderBenchAndTelemetry() {
    const solved = solveCurrent();
    if (statusEl) {
      statusEl.textContent = preset.statusText ? preset.statusText(state, solved) : '';
    }

    let benchMarkup = '';
    if (typeof preset.renderBench === 'function') {
      benchMarkup = preset.renderBench({ state, solved, layers, phaseRad, activeDrag });
    } else {
      benchMarkup = `<text x="${vb.w / 2}" y="${vb.h / 2}" text-anchor="middle" font-family="var(--ls-font-mono, monospace)" font-size="14" fill="var(--ls-diagram-vellum-ink, #191816)">Custom solver active</text>`;
    }

    let toolsMarkup = '';
    if (tools.ruler.enabled) {
      toolsMarkup += renderPocketRuler(tools.ruler, preset.pxPerUnit, preset.unitLabel);
    }
    if (tools.protractor.enabled) {
      toolsMarkup += renderPocketProtractor(tools.protractor);
    }
    if (tools.probe.enabled) {
      const reading = preset.sampleProbe
        ? preset.sampleProbe(state, solved, tools.probe, phaseRad)
        : { zone: 'PROBE', primary: `(${Math.round(tools.probe.x)}, ${Math.round(tools.probe.y)})`, secondary: '' };
      toolsMarkup += renderPocketProbe(tools.probe, reading);
    }

    svg.innerHTML = `${benchMarkup}${toolsMarkup}`;

    if (preset.metrics && telemetryEl) {
      const items = preset.metrics(state, solved) || [];
      telemetryEl.innerHTML = items.map((item) => `
        <div class="ls-ix-metric">
          <span class="ls-ix-metric-lbl">${escHtml(item.label)}</span>
          <span class="ls-ix-metric-val">${escHtml(item.value)}</span>
        </div>
      `).join('');
    }

    evaluateMissions(solved);
  }

  function renderAll() {
    renderControls();
    renderBenchAndTelemetry();
  }

  // Event delegation for chips, layers, tools, obstacle, pause, reset
  shell.addEventListener('click', (e) => {
    const ctrlBtn = e.target.closest('[data-ctrl-key]');
    if (ctrlBtn) {
      const key = ctrlBtn.dataset.ctrlKey;
      const raw = ctrlBtn.dataset.ctrlVal;
      const ctrl = preset.controls.find((c) => c.key === key);
      const match = ctrl?.options.find((o) => String(o.value) === raw);
      if (match) {
        state = { ...state, [key]: match.value };
        renderAll();
      }
      return;
    }

    const layerBtn = e.target.closest('[data-layer-id]');
    if (layerBtn) {
      const id = layerBtn.dataset.layerId;
      layers[id] = !layers[id];
      renderAll();
      return;
    }

    const toolBtn = e.target.closest('[data-tool-toggle]');
    if (toolBtn) {
      const k = toolBtn.dataset.toolToggle;
      if (tools[k]) {
        tools[k].enabled = !tools[k].enabled;
        renderAll();
      }
      return;
    }

    if (obstacleBtn && e.target.closest('[data-obstacle-toggle]') && obstacleSpec) {
      const key = obstacleSpec.toggleKey || 'obstacleEnabled';
      state = { ...state, [key]: !state[key] };
      renderAll();
    }
  }, { signal });

  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-pressed', String(paused));
      pauseBtn.textContent = paused ? 'Play' : 'Pause';
    }, { signal });
  }

  resetBtn.addEventListener('click', () => {
    api.reset();
  }, { signal });

  // Pointer drag for direct-manip bench handles AND pocket tools
  svg.addEventListener('pointerdown', (e) => {
    const handleEl = e.target.closest('[data-dm-handle]');
    if (!handleEl) return;
    const handleId = handleEl.dataset.dmHandle;
    const pt = clientToSvgPoint(svg, e.clientX, e.clientY, vb.w, vb.h);
    activeDrag = handleId;
    if (handleId === 'tool-ruler') {
      dragOffset = { x: pt.x - tools.ruler.x, y: pt.y - tools.ruler.y };
    } else if (handleId === 'tool-protractor') {
      dragOffset = { x: pt.x - tools.protractor.x, y: pt.y - tools.protractor.y };
    } else if (handleId === 'tool-probe') {
      dragOffset = { x: pt.x - tools.probe.x, y: pt.y - tools.probe.y };
    } else {
      dragOffset = { x: 0, y: 0 };
    }
    try {
      svg.setPointerCapture(e.pointerId);
    } catch (err) {
      logDiagnostic('POINTER_CAPTURE_WARN', err?.message || String(err));
    }
    e.preventDefault();
    renderBenchAndTelemetry();
  }, { signal });

  svg.addEventListener('pointermove', (e) => {
    if (!activeDrag) return;
    const pt = clientToSvgPoint(svg, e.clientX, e.clientY, vb.w, vb.h);
    if (activeDrag === 'tool-ruler') {
      tools.ruler.x = clamp(pt.x - dragOffset.x, 18, vb.w - 295);
      tools.ruler.y = clamp(pt.y - dragOffset.y, 20, vb.h - 56);
    } else if (activeDrag === 'tool-protractor') {
      tools.protractor.x = clamp(pt.x - dragOffset.x, 86, vb.w - 86);
      tools.protractor.y = clamp(pt.y - dragOffset.y, 86, vb.h - 28);
    } else if (activeDrag === 'tool-probe') {
      tools.probe.x = clamp(pt.x - dragOffset.x, 26, vb.w - 26);
      tools.probe.y = clamp(pt.y - dragOffset.y, 26, vb.h - 26);
    } else {
      const hSpec = preset.handles.find((h) => h.id === activeDrag);
      if (hSpec && typeof hSpec.fromPoint === 'function') {
        const solved = solveCurrent();
        state = hSpec.fromPoint(pt, state, solved);
      }
    }
    renderBenchAndTelemetry();
  }, { signal });

  const endDrag = () => {
    if (!activeDrag) return;
    activeDrag = null;
    renderBenchAndTelemetry();
  };
  svg.addEventListener('pointerup', endDrag, { signal });
  svg.addEventListener('pointercancel', endDrag, { signal });

  // Keyboard support for .ls-dm-handle elements (R-INT-06: stops propagation to player)
  svg.addEventListener('keydown', (e) => {
    const handleEl = e.target.closest('[data-dm-handle]');
    if (!handleEl) return;
    const id = handleEl.dataset.dmHandle;
    const mult = e.shiftKey ? 5 : 1;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowRight') dx = 1;
    else if (e.key === 'ArrowLeft') dx = -1;
    else if (e.key === 'ArrowUp') dy = -1;
    else if (e.key === 'ArrowDown') dy = 1;
    else return;

    e.preventDefault();
    e.stopPropagation();

    if (id === 'tool-ruler') {
      tools.ruler.x = clamp(tools.ruler.x + dx * 12 * mult, 18, vb.w - 295);
      tools.ruler.y = clamp(tools.ruler.y + dy * 12 * mult, 20, vb.h - 56);
    } else if (id === 'tool-protractor') {
      tools.protractor.x = clamp(tools.protractor.x + dx * 12 * mult, 86, vb.w - 86);
      tools.protractor.y = clamp(tools.protractor.y + dy * 12 * mult, 86, vb.h - 28);
    } else if (id === 'tool-probe') {
      tools.probe.x = clamp(tools.probe.x + dx * 12 * mult, 26, vb.w - 26);
      tools.probe.y = clamp(tools.probe.y + dy * 12 * mult, 26, vb.h - 26);
    } else {
      const hSpec = preset.handles.find((h) => h.id === id);
      if (hSpec && typeof hSpec.fromKey === 'function') {
        const delta = (hSpec.axis === 'y' ? dy : dx) * mult;
        state = hSpec.fromKey(delta, state);
      }
    }
    renderBenchAndTelemetry();
    const refocused = svg.querySelector(`[data-dm-handle="${CSS.escape(id)}"]`);
    refocused?.focus?.();
  }, { signal });

  // Gentle animation loop (visual oscillation slowed for legibility; halted on reduced-motion/pause/destroy)
  function tick(ts) {
    if (destroyed) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (!paused && preset.animated && !activeDrag) {
      const solved = solveCurrent();
      const visualRate = Math.min(9.5, 2.2 + (solved.harmonic || 1) * 0.9);
      phaseRad = (phaseRad + dt * visualRate) % (Math.PI * 2);
      renderBenchAndTelemetry();
    }
    rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(tick) : null;
  }

  renderAll();
  if (preset.animated && typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tick);
  }

  if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
    ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
  }

  const api = {
    el: shell,
    getState() {
      const solved = solveCurrent();
      return {
        preset: preset.id,
        ...state,
        layers: { ...layers },
        tools: {
          ruler: { ...tools.ruler },
          protractor: { ...tools.protractor },
          probe: { ...tools.probe },
        },
        missionsCompleted: [...missionDone],
        solved,
      };
    },
    setState(patch = {}) {
      if (!patch || typeof patch !== 'object') return api.getState();
      if (patch.layers && typeof patch.layers === 'object') {
        layers = { ...layers, ...patch.layers };
      }
      if (patch.tools && typeof patch.tools === 'object') {
        for (const k of ['ruler', 'protractor', 'probe']) {
          if (patch.tools[k]) tools[k] = { ...tools[k], ...patch.tools[k] };
        }
      }
      const next = { ...state };
      for (const [k, v] of Object.entries(patch)) {
        if (k === 'layers' || k === 'tools') continue;
        next[k] = v;
      }
      state = next;
      renderAll();
      return api.getState();
    },
    reset() {
      state = { ...baseState };
      layers = { ...initialLayers };
      tools = {
        ruler: { ...initialTools.ruler },
        protractor: { ...initialTools.protractor },
        probe: { ...initialTools.probe },
      };
      missionDone = new Set();
      latestInsight = null;
      phaseRad = 0;
      renderAll();
      return api.getState();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      container.innerHTML = '';
    },
  };

  return api;
}
