/**
 * Lesson Studio · 2D Spatial & Calibration Bench Primitives (LS-I8)
 * File: packages/slide-kit/labs/spatial-bench-kit.js
 *
 * Four composable, domain-neutral 2D spatial & calibration interactive labs:
 *   1. `mountSpatialFloorplan(container, cfg, ctx)` — Draggable 2D spatial plan elements
 *      (`cfg.objects[]`) + computed geometry cones/rays (`cfg.computeGeometry(state)`)
 *      coupled to a live visual result monitor (`cfg.renderResult(monitorEl, state, geom)`)
 *      and auto-checked spatial missions (`cfg.missions[]`).
 *   2. `mountSampleProbe(container, cfg, ctx)` — Draggable reticle reading live linearized
 *      pixel or 2D scalar-field values over a plate with false-color quantization overlay
 *      toggle & manual-vs-auto calibration readout.
 *   3. `mountNomographBench(container, cfg, ctx)` — 2D draggable operating point on a
 *      coupled 2-variable nomograph driving a live response curve & simulated outcome badge.
 *   4. `mountCalibrationRing(container, cfg, ctx)` — Clickable N-patch perturbation
 *      ring-around grid + live vector error-distance readout (`computeVectorError`).
 *
 * Pure ES Module · Zero External Dependencies · Themeable via `--ls-*` & `@layer ls.kit`.
 */

const STYLE_ID = 'ls-ix-spatial-bench-styles';
let sbSeq = 0;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function escHtml(v) {
  return String(v ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function logDiagnostic(code, detail) {
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error('[LS-I8 spatial-bench]', { code, component: 'LS-I8', detail });
  }
}

function resolveAsset(src, ctx) {
  if (!src) return '';
  if (typeof ctx?.assetUrl === 'function') return ctx.assetUrl(src);
  return src;
}

function clientToSvgPoint(svg, clientX, clientY, vbW, vbH) {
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

function srgbByteToLinear(c255) {
  const c = clamp(c255 / 255, 0, 1);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

// ============================================================================
// 1. PURE HELPER · computeVectorError(current, target, opts)
// ============================================================================

/**
 * Compute exact multi-dimensional vector error metrics between `current` and `target`.
 * Accepts either numeric arrays (`[a, b, c]`) or keyed numeric objects (`{ x: 1, y: 2 }`).
 *
 * @param {number[]|Record<string, number>} current
 * @param {number[]|Record<string, number>} target
 * @param {{ tolerance?: number }} [opts]
 */
export function computeVectorError(current, target, opts = {}) {
  if (!current || !target || typeof current !== 'object' || typeof target !== 'object') {
    throw new TypeError('computeVectorError expects array or plain object vectors for current and target.');
  }

  let keys;
  let deltas;
  if (Array.isArray(current) && Array.isArray(target)) {
    const len = Math.max(current.length, target.length);
    keys = Array.from({ length: len }, (_, i) => i);
    deltas = keys.map((i) => (Number(current[i]) || 0) - (Number(target[i]) || 0));
  } else {
    const keySet = new Set([...Object.keys(current), ...Object.keys(target)]);
    keys = [...keySet];
    deltas = {};
    for (const k of keys) {
      deltas[k] = (Number(current[k]) || 0) - (Number(target[k]) || 0);
    }
  }

  const deltaValues = Array.isArray(deltas) ? deltas : keys.map((k) => deltas[k]);
  const dimensions = deltaValues.length;
  let sumSq = 0;
  let manhattan = 0;
  let chebyshev = 0;
  for (const d of deltaValues) {
    const abs = Math.abs(d);
    sumSq += d * d;
    manhattan += abs;
    if (abs > chebyshev) chebyshev = abs;
  }

  const euclidean = Math.sqrt(sumSq);
  const rmse = dimensions > 0 ? Math.sqrt(sumSq / dimensions) : 0;
  const tolerance = opts.tolerance != null ? Math.max(0, Number(opts.tolerance)) : null;

  return {
    dimensions,
    deltas,
    euclidean,
    manhattan,
    chebyshev,
    rmse,
    passed: tolerance !== null ? euclidean <= tolerance : null,
  };
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
@layer ls.kit {
  .ls-ix-sb-shell {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    overflow: hidden;
  }
  .ls-ix-sb-shell.is-stage {
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-sb-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-sb-shell.is-stage .ls-ix-sb-head {
    border-bottom-color: rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-sb-head-left {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 12px;
  }
  .ls-ix-sb-plate-no {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-sb-shell.is-stage .ls-ix-sb-plate-no {
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-sb-title {
    margin: 0;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 16px;
    font-weight: 700;
  }
  .ls-ix-sb-status {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-sb-shell.is-stage .ls-ix-sb-status {
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-sb-missions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    padding: 8px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-sb-mission {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-sb-mission-dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border: 1px solid var(--ls-ink-paper-3, #645E55);
    border-radius: var(--ls-radius-sharp, 2px);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
  }
  .ls-ix-sb-mission.is-done {
    color: var(--ls-semantic-ok-paper, #1F5E32);
    font-weight: 650;
  }
  .ls-ix-sb-mission.is-done .ls-ix-sb-mission-dot {
    background: var(--ls-semantic-ok-paper, #1F5E32);
    border-color: var(--ls-semantic-ok-paper, #1F5E32);
    color: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-sb-split {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  }
  .ls-ix-sb-plate-pane {
    padding: 12px 14px;
    background: var(--ls-surface-plate, #F4EFE4);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .ls-ix-sb-monitor-pane {
    padding: 12px 16px;
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
    border-left: 1px solid var(--ls-ink-rule, #D2D2CC);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .ls-ix-sb-svg {
    display: block;
    width: 100%;
    height: auto;
    user-select: none;
    touch-action: none;
  }
  .ls-ix-sb-telemetry {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-sb-metric {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 12px;
    border-right: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-sb-metric:last-child { border-right: 0; }
  .ls-ix-sb-metric-lbl {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-sb-metric-val {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 15px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-sb-rack {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 14px;
    padding: 10px 16px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-sb-shell.is-stage .ls-ix-sb-rack {
    border-top-color: rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage, #111110);
  }
  .ls-ix-sb-btn {
    appearance: none;
    min-height: 34px;
    padding: 5px 12px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 650;
    cursor: pointer;
  }
  .ls-ix-sb-shell.is-stage .ls-ix-sb-btn {
    border-color: rgba(236, 230, 218, 0.28);
    background: var(--ls-surface-stage-hi, #1D1B18);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-sb-btn[aria-pressed="true"] {
    background: var(--ls-accent-secondary, #1E63B0);
    border-color: var(--ls-accent-secondary, #1E63B0);
    color: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-sb-btn.is-primary {
    background: var(--ls-surface-stage, #111110);
    border-color: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-sb-shell.is-stage .ls-ix-sb-btn.is-primary {
    background: var(--ls-accent-highlight, #E4A545);
    border-color: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-sb-badge {
    display: inline-block;
    padding: 3px 9px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
  }
  .ls-ix-sb-badge.is-ok {
    border-color: var(--ls-semantic-ok-paper, #1F5E32);
    color: var(--ls-semantic-ok-paper, #1F5E32);
  }
  .ls-ix-sb-badge.is-warn {
    border-color: var(--ls-semantic-no-paper, #A12328);
    color: var(--ls-semantic-no-paper, #A12328);
  }
  /* Sample Probe */
  .ls-ix-pr-frame {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 3;
    background: var(--ls-surface-stage, #111110);
    border: 1px solid rgba(236, 230, 218, 0.24);
    cursor: crosshair;
    touch-action: none;
    overflow: hidden;
  }
  .ls-ix-pr-frame canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  /* Calibration Ring */
  .ls-ix-cr-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .ls-ix-cr-patch {
    appearance: none;
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 7px;
    border: 1px solid rgba(236, 230, 218, 0.22);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-stage-hi, #1D1B18);
    color: var(--ls-ink-stage, #ECE6DA);
    text-align: left;
    cursor: pointer;
  }
  .ls-ix-cr-patch:hover {
    border-color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-cr-patch.is-center {
    border-color: var(--ls-accent-highlight, #E4A545);
    cursor: default;
  }
  .ls-ix-cr-swatch {
    width: 100%;
    height: 54px;
    border: 1px solid rgba(236, 230, 218, 0.16);
    border-radius: 1px;
  }
  .ls-ix-cr-meta {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-cr-axis-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px 0;
    border-bottom: 1px solid rgba(236, 230, 218, 0.14);
  }
  .ls-ix-cr-axis-row:last-child { border-bottom: 0; }
  @media (max-width: 860px) {
    .ls-ix-sb-split { grid-template-columns: 1fr; }
    .ls-ix-sb-monitor-pane { border-left: 0; border-top: 1px solid var(--ls-ink-rule, #D2D2CC); }
  }
}
`;
  document.head.appendChild(style);
}

// ============================================================================
// 2. PRIMITIVE 1 · mountSpatialFloorplan(container, cfg, ctx)
// ============================================================================

function defaultFloorplanGeometry(state) {
  const src = state.objects.find((o) => o.id === 'emitter') || state.objects[0];
  const obs = state.objects.find((o) => o.id === 'baffle') || state.objects[1];
  const target = { x: 260, y: 120 };
  const dx = src.x - target.x;
  const dy = src.y - target.y;
  const distM = Math.max(0.4, Math.hypot(dx, dy) / 70);
  const angleDeg = (Math.atan2(dx, dy) * 180) / Math.PI;
  const intensity = 1 / (distM * distM);

  const cones = [
    {
      points: `${src.x.toFixed(1)},${src.y.toFixed(1)} ${(target.x - 42).toFixed(1)},${target.y} ${(target.x + 42).toFixed(1)},${target.y}`,
      tone: 'secondary',
      label: 'Coverage cone',
    },
  ];
  const rays = [
    { x1: src.x, y1: src.y, x2: target.x, y2: target.y, dashed: false, tone: 'accent' },
  ];
  let attenuated = false;
  if (obs && obs.enabled !== false) {
    const dObs = Math.hypot(obs.x - target.x, obs.y - target.y);
    attenuated = dObs < 110;
  }

  return {
    distM,
    angleDeg,
    intensity,
    attenuated,
    cones,
    rays,
    metrics: [
      { label: 'Distance', value: `${distM.toFixed(2)} m` },
      { label: 'Azimuth', value: `${angleDeg.toFixed(0)}°` },
      { label: 'Relative flux', value: `${(intensity * 100).toFixed(0)}%` },
      { label: 'Baffle', value: attenuated ? 'Active' : 'Clear' },
    ],
  };
}

function defaultFloorplanMonitor(monitorEl, state, geom) {
  let canvas = monitorEl.querySelector('canvas');
  if (!canvas) {
    monitorEl.innerHTML = `<canvas width="420" height="280" style="width:100%;height:auto;display:block;"></canvas>`;
    canvas = monitorEl.querySelector('canvas');
  }
  const g = canvas.getContext('2d');
  if (!g) return;
  const w = canvas.width;
  const h = canvas.height;
  g.fillStyle = '#111110';
  g.fillRect(0, 0, w, h);

  const src = state.objects[0] || { x: 260, y: 260 };
  const normX = clamp(src.x / 520, 0.1, 0.9);
  const strength = clamp((geom.intensity || 0.4) * (geom.attenuated ? 0.55 : 1.0), 0.12, 1.0);
  const grad = g.createRadialGradient(w * normX, h * 0.45, 16, w * normX, h * 0.45, w * 0.65);
  grad.addColorStop(0, `rgba(228, 165, 69, ${strength.toFixed(2)})`);
  grad.addColorStop(0.55, `rgba(143, 202, 255, ${(strength * 0.35).toFixed(2)})`);
  grad.addColorStop(1, 'rgba(17, 17, 16, 0.95)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  g.strokeStyle = 'rgba(236, 230, 218, 0.25)';
  g.strokeRect(16, 16, w - 32, h - 32);
  g.fillStyle = '#ECE6DA';
  g.font = '600 13px ui-monospace, monospace';
  g.fillText(`Flux ${(strength * 100).toFixed(0)}% · Azimuth ${(geom.angleDeg || 0).toFixed(0)}°`, 24, h - 26);
}

/**
 * Mount `LS-I8a` Draggable 2D Spatial Floorplan coupled to a Live Visual Result Monitor.
 */
export function mountSpatialFloorplan(container, cfg = {}, ctx = {}) {
  if (!container) throw new Error('mountSpatialFloorplan requires a DOM container element.');
  ensureStyles();

  const uid = `ls-fp-${++sbSeq}`;
  const ac = new AbortController();
  const { signal } = ac;
  const vb = cfg.viewBox || { w: 520, h: 400 };
  const title = cfg.title || '2D Spatial Floorplan & Live Response Monitor';
  const plateNo = cfg.plateNo || 'PLATE · LS-I8 · SPATIAL PLAN';

  const defaultObjects = [
    { id: 'emitter', label: 'Source', x: 170, y: 270, minX: 44, maxX: 476, minY: 60, maxY: 360, enabled: true },
    { id: 'baffle', label: 'Baffle', x: 350, y: 220, minX: 44, maxX: 476, minY: 60, maxY: 360, enabled: true, toggleable: true },
  ];
  const initialObjects = (Array.isArray(cfg.objects) && cfg.objects.length ? cfg.objects : defaultObjects)
    .map((o) => ({
      minX: 36,
      maxX: vb.w - 36,
      minY: 36,
      maxY: vb.h - 36,
      enabled: true,
      ...o,
    }));

  const missions = Array.isArray(cfg.missions) ? cfg.missions : [];
  const computeGeom = typeof cfg.computeGeometry === 'function' ? cfg.computeGeometry : defaultFloorplanGeometry;
  const renderResult = typeof cfg.renderResult === 'function' ? cfg.renderResult : defaultFloorplanMonitor;

  let state = {
    objects: initialObjects.map((o) => ({ ...o })),
    params: { ...(cfg.initialParams || {}) },
  };
  let activeDragId = null;
  let completedMissions = new Set();
  let destroyed = false;

  container.innerHTML = `
    <section class="ls-ix-sb-shell" id="${uid}" aria-label="${escHtml(title)}">
      <header class="ls-ix-sb-head">
        <div class="ls-ix-sb-head-left">
          <span class="ls-ix-sb-plate-no">${escHtml(plateNo)}</span>
          <h3 class="ls-ix-sb-title">${escHtml(title)}</h3>
        </div>
        <div class="ls-ix-sb-status" data-fp-status aria-live="polite"></div>
      </header>
      ${missions.length ? `
        <div class="ls-ix-sb-missions" role="list" aria-label="Spatial missions">
          ${missions.map((m, idx) => `
            <div class="ls-ix-sb-mission" role="listitem" data-fp-mission="${escHtml(m.id || idx)}">
              <span class="ls-ix-sb-mission-dot" aria-hidden="true">${idx + 1}</span>
              <span>${escHtml(m.label || m.text || '')}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
      <div class="ls-ix-sb-split">
        <div class="ls-ix-sb-plate-pane">
          <svg class="ls-ix-sb-svg" viewBox="0 0 ${vb.w} ${vb.h}" role="group" aria-label="Interactive 2D spatial floorplan" data-fp-svg></svg>
        </div>
        <div class="ls-ix-sb-monitor-pane">
          <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:12.5px;">
            <strong>${escHtml(cfg.monitorTitle || 'Live Result Monitor')}</strong>
            <span class="ls-ix-sb-status" style="color:var(--ls-ink-stage-muted,#B0A99C);" data-fp-mon-meta></span>
          </div>
          <div data-fp-monitor></div>
        </div>
      </div>
      <div class="ls-ix-sb-telemetry" data-fp-telemetry></div>
      <footer class="ls-ix-sb-rack">
        <div style="display:flex;gap:8px;flex-wrap:wrap;" data-fp-toggles></div>
        <button type="button" class="ls-ix-sb-btn" data-fp-reset>Reset Plan</button>
      </footer>
    </section>
  `;

  const shell = container.querySelector(`#${uid}`);
  const svg = shell.querySelector('[data-fp-svg]');
  const monitorEl = shell.querySelector('[data-fp-monitor]');
  const monMetaEl = shell.querySelector('[data-fp-mon-meta]');
  const telemetryEl = shell.querySelector('[data-fp-telemetry]');
  const statusEl = shell.querySelector('[data-fp-status]');
  const togglesEl = shell.querySelector('[data-fp-toggles]');
  const resetBtn = shell.querySelector('[data-fp-reset]');

  function render() {
    let geom = {};
    try {
      geom = computeGeom(state) || {};
    } catch (err) {
      logDiagnostic('FLOORPLAN_GEOMETRY_ERROR', err?.message || String(err));
    }

    // Calibrated reference rings + grid
    const cx = vb.w / 2;
    const cy = 120;
    const rings = [70, 140, 210].map((r) => (
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="0.7" stroke-dasharray="3 3" opacity="0.25"/>`
    )).join('');

    const cones = (geom.cones || []).map((c) => (
      `<polygon points="${escHtml(c.points)}" fill="var(--ls-diagram-vellum-secondary, #265675)" fill-opacity="0.14" stroke="var(--ls-diagram-vellum-secondary, #265675)" stroke-width="1.3"/>`
    )).join('');

    const rays = (geom.rays || []).map((r) => (
      `<line x1="${r.x1}" y1="${r.y1}" x2="${r.x2}" y2="${r.y2}" stroke="var(--ls-diagram-vellum-accent, #8C4A06)" stroke-width="1.6" ${r.dashed ? 'stroke-dasharray="5 4"' : ''}/>`
    )).join('');

    const shapes = (geom.shapes || []).map((s) => s.svg || '').join('');

    const handles = state.objects.map((o) => {
      if (o.enabled === false) return '';
      const active = activeDragId === o.id;
      return `
        <g class="ls-dm-handle${active ? ' is-dragging' : ''}" data-dm-handle="${escHtml(o.id)}" tabindex="0" role="slider"
          aria-label="${escHtml(o.label)}" aria-valuemin="${o.minX}" aria-valuemax="${o.maxX}" aria-valuenow="${Math.round(o.x)}"
          aria-valuetext="(${Math.round(o.x)}, ${Math.round(o.y)})">
          <circle cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="22" fill="transparent"/>
          <circle cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="10" fill="var(--ls-accent-highlight, #E4A545)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.6"/>
          <text x="${o.x.toFixed(1)}" y="${(o.y + 24).toFixed(1)}" text-anchor="middle" font-family="var(--ls-font-display, sans-serif)" font-size="12" font-weight="700" fill="var(--ls-diagram-vellum-ink, #191816)">${escHtml(o.label)}</text>
        </g>
      `;
    }).join('');

    svg.innerHTML = `
      <rect x="8" y="8" width="${vb.w - 16}" height="${vb.h - 16}" fill="none" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.5"/>
      ${rings}
      <circle cx="${cx}" cy="${cy}" r="7" fill="var(--ls-diagram-vellum-ink, #191816)"/>
      <text x="${cx}" y="${cy - 14}" text-anchor="middle" font-family="var(--ls-font-display, sans-serif)" font-size="12" font-weight="700" fill="var(--ls-diagram-vellum-ink, #191816)">${escHtml(cfg.datumLabel || 'Datum')}</text>
      ${cones}${rays}${shapes}${handles}
    `;

    try {
      renderResult(monitorEl, state, geom);
    } catch (err) {
      logDiagnostic('FLOORPLAN_MONITOR_ERROR', err?.message || String(err));
    }

    const metrics = Array.isArray(geom.metrics) ? geom.metrics : [];
    telemetryEl.innerHTML = metrics.map((m) => `
      <div class="ls-ix-sb-metric">
        <span class="ls-ix-sb-metric-lbl">${escHtml(m.label)}</span>
        <span class="ls-ix-sb-metric-val">${escHtml(m.value)}</span>
      </div>
    `).join('');
    if (monMetaEl && metrics[0]) monMetaEl.textContent = `${metrics[0].label}: ${metrics[0].value}`;

    const toggleables = state.objects.filter((o) => o.toggleable);
    togglesEl.innerHTML = toggleables.map((o) => `
      <button type="button" class="ls-ix-sb-btn" data-fp-toggle="${escHtml(o.id)}" aria-pressed="${o.enabled !== false}">
        ${escHtml(o.label)}: ${o.enabled !== false ? 'On' : 'Off'}
      </button>
    `).join('');

    missions.forEach((m, idx) => {
      const id = String(m.id || idx);
      let ok = false;
      try {
        ok = typeof m.check === 'function' ? Boolean(m.check(state, geom)) : false;
      } catch (err) {
        logDiagnostic('FLOORPLAN_MISSION_ERROR', err?.message || String(err));
      }
      if (ok) completedMissions.add(id);
      const el = shell.querySelector(`[data-fp-mission="${CSS.escape(id)}"]`);
      if (el) {
        el.classList.toggle('is-done', completedMissions.has(id));
        const dot = el.querySelector('.ls-ix-sb-mission-dot');
        if (dot) dot.textContent = completedMissions.has(id) ? '✓' : String(idx + 1);
      }
    });
    statusEl.textContent = missions.length
      ? `${completedMissions.size} / ${missions.length} missions verified`
      : `${state.objects.filter((o) => o.enabled !== false).length} elements active`;
  }

  svg.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('[data-dm-handle]');
    if (!h) return;
    activeDragId = h.dataset.dmHandle;
    try { svg.setPointerCapture(e.pointerId); } catch (err) {
      logDiagnostic('POINTER_CAPTURE_WARN', err?.message || String(err));
    }
    e.preventDefault();
    render();
  }, { signal });

  svg.addEventListener('pointermove', (e) => {
    if (!activeDragId) return;
    const obj = state.objects.find((o) => o.id === activeDragId);
    if (!obj) return;
    const pt = clientToSvgPoint(svg, e.clientX, e.clientY, vb.w, vb.h);
    obj.x = clamp(pt.x, obj.minX, obj.maxX);
    obj.y = clamp(pt.y, obj.minY, obj.maxY);
    render();
  }, { signal });

  const endDrag = () => {
    if (!activeDragId) return;
    activeDragId = null;
    render();
  };
  svg.addEventListener('pointerup', endDrag, { signal });
  svg.addEventListener('pointercancel', endDrag, { signal });

  svg.addEventListener('keydown', (e) => {
    const h = e.target.closest('[data-dm-handle]');
    if (!h) return;
    const obj = state.objects.find((o) => o.id === h.dataset.dmHandle);
    if (!obj) return;
    const step = e.shiftKey ? 20 : 6;
    if (e.key === 'ArrowLeft') obj.x = clamp(obj.x - step, obj.minX, obj.maxX);
    else if (e.key === 'ArrowRight') obj.x = clamp(obj.x + step, obj.minX, obj.maxX);
    else if (e.key === 'ArrowUp') obj.y = clamp(obj.y - step, obj.minY, obj.maxY);
    else if (e.key === 'ArrowDown') obj.y = clamp(obj.y + step, obj.minY, obj.maxY);
    else return;
    e.preventDefault();
    e.stopPropagation();
    render();
    svg.querySelector(`[data-dm-handle="${CSS.escape(obj.id)}"]`)?.focus?.();
  }, { signal });

  togglesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fp-toggle]');
    if (!btn) return;
    const obj = state.objects.find((o) => o.id === btn.dataset.fpToggle);
    if (obj) {
      obj.enabled = !(obj.enabled !== false);
      render();
    }
  }, { signal });

  resetBtn.addEventListener('click', () => api.reset(), { signal });
  render();

  if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
    ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
  }

  const api = {
    el: shell,
    getState() {
      return {
        objects: state.objects.map((o) => ({ ...o })),
        params: { ...state.params },
        completedMissions: [...completedMissions],
      };
    },
    setState(patch = {}) {
      if (Array.isArray(patch.objects)) state.objects = patch.objects.map((o) => ({ ...o }));
      if (patch.params) state.params = { ...state.params, ...patch.params };
      render();
      return api.getState();
    },
    reset() {
      state = {
        objects: initialObjects.map((o) => ({ ...o })),
        params: { ...(cfg.initialParams || {}) },
      };
      completedMissions = new Set();
      render();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      container.innerHTML = '';
    },
  };
  return api;
}

// ============================================================================
// 3. PRIMITIVE 2 · mountSampleProbe(container, cfg, ctx)
// ============================================================================

const QUANT_PALETTE = [
  [24, 34, 68],
  [36, 78, 128],
  [44, 124, 142],
  [58, 158, 118],
  [124, 184, 92],
  [198, 188, 76],
  [226, 138, 64],
  [212, 72, 58],
];

function defaultScalarField(u, v) {
  const peak1 = Math.exp(-((u - 0.32) ** 2 + (v - 0.42) ** 2) / 0.045);
  const peak2 = 0.65 * Math.exp(-((u - 0.72) ** 2 + (v - 0.65) ** 2) / 0.06);
  const base = 0.14 + 0.18 * (1 - v);
  return clamp(base + 0.72 * peak1 + 0.35 * peak2, 0, 1);
}

/**
 * Mount `LS-I8b` Draggable Sample Probe with Linearized Pixel/Field Readout,
 * False-Color Quantization Overlay, and Manual-vs-Auto Calibration Offset.
 */
export function mountSampleProbe(container, cfg = {}, ctx = {}) {
  if (!container) throw new Error('mountSampleProbe requires a DOM container element.');
  ensureStyles();

  const uid = `ls-pr-${++sbSeq}`;
  const ac = new AbortController();
  const { signal } = ac;

  const title = cfg.title || '2D Sample Probe & Calibration Bench';
  const plateNo = cfg.plateNo || 'PLATE · LS-I8 · SAMPLE PROBE';
  const unit = cfg.unit || 'norm';
  const offsetMin = Number(cfg.offsetMin ?? -3);
  const offsetMax = Number(cfg.offsetMax ?? 3);
  const offsetStep = Number(cfg.offsetStep ?? 0.25);
  const bands = clamp(Math.round(Number(cfg.bands ?? 8)), 4, 8);
  const imageSrc = resolveAsset(cfg.imageSrc, ctx);
  const sampleField = typeof cfg.sampleField === 'function' ? cfg.sampleField : defaultScalarField;

  const W = 480;
  const H = 360;

  let reticleX = clamp(Number(cfg.initialX ?? 0.5), 0.04, 0.96);
  let reticleY = clamp(Number(cfg.initialY ?? 0.5), 0.04, 0.96);
  let manualOffset = clamp(Number(cfg.initialOffset ?? 0), offsetMin, offsetMax);
  let showQuantOverlay = Boolean(cfg.initialQuantOverlay);
  let dragging = false;
  let sourceImage = null;
  let fieldBuffer = new Float32Array(W * H);
  let destroyed = false;

  container.innerHTML = `
    <section class="ls-ix-sb-shell is-stage" id="${uid}" aria-label="${escHtml(title)}">
      <header class="ls-ix-sb-head">
        <div class="ls-ix-sb-head-left">
          <span class="ls-ix-sb-plate-no">${escHtml(plateNo)}</span>
          <h3 class="ls-ix-sb-title">${escHtml(title)}</h3>
        </div>
        <div class="ls-ix-sb-status" data-pr-status aria-live="polite"></div>
      </header>
      <div class="ls-ix-sb-split">
        <div style="padding:14px 16px;">
          <div class="ls-ix-pr-frame" tabindex="0" role="application" aria-label="Sample probe viewport. Drag or press arrow keys to move reticle." data-pr-frame>
            <canvas width="${W}" height="${H}" data-pr-canvas></canvas>
          </div>
        </div>
        <div class="ls-ix-sb-monitor-pane" style="border-left-color:rgba(236,230,218,0.16);">
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;" data-pr-readouts></div>
          <div style="display:flex;flex-direction:column;gap:6px;padding-top:10px;border-top:1px solid rgba(236,230,218,0.16);">
            <label for="${uid}-offset" style="display:flex;justify-content:space-between;font-size:12.5px;">
              <span>Manual calibration offset</span>
              <output data-pr-off-val>0.00</output>
            </label>
            <input id="${uid}-offset" type="range" min="${offsetMin}" max="${offsetMax}" step="${offsetStep}" value="${manualOffset}" data-pr-offset>
          </div>
          <div style="font-size:13px;line-height:1.45;color:var(--ls-ink-stage-muted,#B0A99C);" data-pr-note>
            Auto calibration normalizes the probed sample to mid-scale (0.50); apply manual offset to preserve true physical intensity.
          </div>
        </div>
      </div>
      <footer class="ls-ix-sb-rack">
        <button type="button" class="ls-ix-sb-btn" data-pr-quant aria-pressed="${showQuantOverlay}">False-Color Quantization (${bands} bands)</button>
        <button type="button" class="ls-ix-sb-btn" data-pr-reset>Reset Probe</button>
      </footer>
    </section>
  `;

  const shell = container.querySelector(`#${uid}`);
  const frameEl = shell.querySelector('[data-pr-frame]');
  const canvas = shell.querySelector('[data-pr-canvas]');
  const g = canvas.getContext('2d');
  const statusEl = shell.querySelector('[data-pr-status]');
  const readoutsEl = shell.querySelector('[data-pr-readouts]');
  const offsetInput = shell.querySelector('[data-pr-offset]');
  const offsetValEl = shell.querySelector('[data-pr-off-val]');
  const quantBtn = shell.querySelector('[data-pr-quant]');
  const resetBtn = shell.querySelector('[data-pr-reset]');

  function populateFieldBuffer() {
    if (sourceImage && g) {
      g.drawImage(sourceImage, 0, 0, W, H);
      try {
        const imgData = g.getImageData(0, 0, W, H).data;
        for (let i = 0; i < W * H; i += 1) {
          const r = srgbByteToLinear(imgData[i * 4]);
          const gr = srgbByteToLinear(imgData[i * 4 + 1]);
          const b = srgbByteToLinear(imgData[i * 4 + 2]);
          fieldBuffer[i] = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
        }
        return;
      } catch (err) {
        logDiagnostic('IMAGE_PIXEL_SAMPLE_FALLBACK', err?.message || String(err));
      }
    }
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        fieldBuffer[y * W + x] = clamp(sampleField(x / (W - 1), y / (H - 1)), 0, 1);
      }
    }
  }

  function readSampleAt(u, v) {
    const cx = clamp(Math.round(u * (W - 1)), 2, W - 3);
    const cy = clamp(Math.round(v * (H - 1)), 2, H - 3);
    let sum = 0;
    let count = 0;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        sum += fieldBuffer[(cy + dy) * W + (cx + dx)];
        count += 1;
      }
    }
    const rawLinear = sum / Math.max(1, count);
    const autoNormalized = 0.5; // Auto meter centers sampled region at mid-scale
    const manualValue = clamp(autoNormalized + manualOffset * 0.14, 0, 1);
    const bandIndex = clamp(Math.floor(rawLinear * bands), 0, bands - 1) + 1;
    return { u, v, rawLinear, autoNormalized, manualValue, bandIndex };
  }

  function render() {
    if (!g) return;
    const sample = readSampleAt(reticleX, reticleY);
    const imgData = g.createImageData(W, H);
    const data = imgData.data;

    for (let i = 0; i < W * H; i += 1) {
      const val = fieldBuffer[i];
      if (showQuantOverlay) {
        const idx = clamp(Math.floor(val * bands), 0, QUANT_PALETTE.length - 1);
        const rgb = QUANT_PALETTE[idx];
        data[i * 4] = rgb[0];
        data[i * 4 + 1] = rgb[1];
        data[i * 4 + 2] = rgb[2];
        data[i * 4 + 3] = 255;
      } else {
        const calibrated = clamp(val * Math.pow(2, manualOffset * 0.35), 0, 1);
        const srgb = Math.round(clamp(calibrated <= 0.0031308 ? 12.92 * calibrated : 1.055 * Math.pow(calibrated, 1 / 2.4) - 0.055, 0, 1) * 255);
        data[i * 4] = srgb;
        data[i * 4 + 1] = srgb;
        data[i * 4 + 2] = srgb;
        data[i * 4 + 3] = 255;
      }
    }
    g.putImageData(imgData, 0, 0);

    // Draw crosshair reticle
    const rx = reticleX * W;
    const ry = reticleY * H;
    g.strokeStyle = '#E4A545';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(rx, ry, 14, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(rx - 22, ry);
    g.lineTo(rx - 8, ry);
    g.moveTo(rx + 8, ry);
    g.lineTo(rx + 22, ry);
    g.moveTo(rx, ry - 22);
    g.lineTo(rx, ry - 8);
    g.moveTo(rx, ry + 8);
    g.lineTo(rx, ry + 22);
    g.stroke();

    statusEl.textContent = `(${(reticleX * 100).toFixed(0)}%, ${(reticleY * 100).toFixed(0)}%) · Band ${sample.bandIndex}/${bands}`;
    offsetValEl.textContent = `${manualOffset >= 0 ? '+' : '−'}${Math.abs(manualOffset).toFixed(2)}`;
    offsetInput.value = String(manualOffset);
    quantBtn.setAttribute('aria-pressed', String(showQuantOverlay));

    readoutsEl.innerHTML = `
      <div><div style="font-size:12px;color:var(--ls-ink-stage-muted,#B0A99C);">Linear sample</div><strong style="font-family:var(--ls-font-mono,monospace);font-size:16px;">${sample.rawLinear.toFixed(3)} ${escHtml(unit)}</strong></div>
      <div><div style="font-size:12px;color:var(--ls-ink-stage-muted,#B0A99C);">Quantized band</div><strong style="font-family:var(--ls-font-mono,monospace);font-size:16px;color:var(--ls-accent-highlight,#E4A545);">Band ${sample.bandIndex} / ${bands}</strong></div>
      <div><div style="font-size:12px;color:var(--ls-ink-stage-muted,#B0A99C);">Auto target</div><strong style="font-family:var(--ls-font-mono,monospace);font-size:16px;">${sample.autoNormalized.toFixed(2)}</strong></div>
      <div><div style="font-size:12px;color:var(--ls-ink-stage-muted,#B0A99C);">Manual calibrated</div><strong style="font-family:var(--ls-font-mono,monospace);font-size:16px;color:var(--ls-accent-compare-stage,#8FCAFF);">${sample.manualValue.toFixed(2)}</strong></div>
    `;
  }

  function updateReticleFromEvent(e) {
    const rect = frameEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    reticleX = clamp((e.clientX - rect.left) / rect.width, 0.03, 0.97);
    reticleY = clamp((e.clientY - rect.top) / rect.height, 0.03, 0.97);
    render();
  }

  frameEl.addEventListener('pointerdown', (e) => {
    dragging = true;
    try { frameEl.setPointerCapture(e.pointerId); } catch (err) {
      logDiagnostic('POINTER_CAPTURE_WARN', err?.message || String(err));
    }
    updateReticleFromEvent(e);
  }, { signal });
  frameEl.addEventListener('pointermove', (e) => {
    if (dragging) updateReticleFromEvent(e);
  }, { signal });
  const stopDrag = () => { dragging = false; };
  frameEl.addEventListener('pointerup', stopDrag, { signal });
  frameEl.addEventListener('pointercancel', stopDrag, { signal });

  frameEl.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.08 : 0.025;
    if (e.key === 'ArrowLeft') reticleX = clamp(reticleX - step, 0.03, 0.97);
    else if (e.key === 'ArrowRight') reticleX = clamp(reticleX + step, 0.03, 0.97);
    else if (e.key === 'ArrowUp') reticleY = clamp(reticleY - step, 0.03, 0.97);
    else if (e.key === 'ArrowDown') reticleY = clamp(reticleY + step, 0.03, 0.97);
    else return;
    e.preventDefault();
    e.stopPropagation();
    render();
  }, { signal });

  offsetInput.addEventListener('input', () => {
    manualOffset = clamp(Number(offsetInput.value), offsetMin, offsetMax);
    render();
  }, { signal });
  quantBtn.addEventListener('click', () => {
    showQuantOverlay = !showQuantOverlay;
    render();
  }, { signal });
  resetBtn.addEventListener('click', () => api.reset(), { signal });

  populateFieldBuffer();
  render();

  if (imageSrc && typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (destroyed) return;
      sourceImage = img;
      populateFieldBuffer();
      render();
    };
    img.onerror = () => {
      logDiagnostic('PROBE_IMAGE_FALLBACK', `Using procedural scalar field for ${imageSrc}`);
    };
    img.src = imageSrc;
  }

  if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
    ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
  }

  const api = {
    el: shell,
    getState() {
      return {
        reticleX,
        reticleY,
        manualOffset,
        showQuantOverlay,
        sample: readSampleAt(reticleX, reticleY),
      };
    },
    setState(patch = {}) {
      if (patch.reticleX != null) reticleX = clamp(Number(patch.reticleX), 0.03, 0.97);
      if (patch.reticleY != null) reticleY = clamp(Number(patch.reticleY), 0.03, 0.97);
      if (patch.manualOffset != null) manualOffset = clamp(Number(patch.manualOffset), offsetMin, offsetMax);
      if (patch.showQuantOverlay != null) showQuantOverlay = Boolean(patch.showQuantOverlay);
      render();
      return api.getState();
    },
    reset() {
      reticleX = clamp(Number(cfg.initialX ?? 0.5), 0.04, 0.96);
      reticleY = clamp(Number(cfg.initialY ?? 0.5), 0.04, 0.96);
      manualOffset = clamp(Number(cfg.initialOffset ?? 0), offsetMin, offsetMax);
      showQuantOverlay = Boolean(cfg.initialQuantOverlay);
      render();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      container.innerHTML = '';
    },
  };
  return api;
}

// ============================================================================
// 4. PRIMITIVE 3 · mountNomographBench(container, cfg, ctx)
// ============================================================================

function defaultNomographEval({ x, y }) {
  // Domain-neutral Q10 thermal reaction-kinetics response model (reference T0 = 20 °C, t0 = 10 min)
  const q10 = 2.0;
  const rate = Math.pow(q10, (x - 20) / 10);
  const progressIndex = (y / 10) * rate; // 1.0 = nominal completion
  const slope = clamp(0.65 * Math.pow(progressIndex, 0.65), 0.15, 1.8);
  const points = [];
  for (let i = 0; i <= 20; i += 1) {
    const u = i / 20;
    const response = clamp(Math.tanh(slope * u * 1.65), 0, 1);
    points.push({ x: u, y: response });
  }
  const err = Math.abs(progressIndex - 1.0);
  const outcomeState = err <= 0.12 ? 'ok' : (progressIndex > 1.35 || progressIndex < 0.7 ? 'warn' : 'neutral');
  const outcomeLabel = err <= 0.12 ? 'Nominal Target' : (progressIndex > 1.12 ? 'Over-driven' : 'Under-driven');
  return {
    progressIndex,
    slope,
    points,
    metricLabel: 'Normalized yield',
    metricValue: `${progressIndex.toFixed(2)}×`,
    outcomeLabel,
    outcomeState,
  };
}

/**
 * Mount `LS-I8c` 2D Coupled Nomograph Operating Point -> Live Response Curve & Outcome Badge.
 */
export function mountNomographBench(container, cfg = {}, ctx = {}) {
  if (!container) throw new Error('mountNomographBench requires a DOM container element.');
  ensureStyles();

  const uid = `ls-nm-${++sbSeq}`;
  const ac = new AbortController();
  const { signal } = ac;

  const title = cfg.title || 'Coupled 2-Variable Nomograph & Live Response Bench';
  const plateNo = cfg.plateNo || 'PLATE · LS-I8 · NOMOGRAPH';
  const xAxis = { label: 'Temperature', unit: '°C', min: 10, max: 30, initial: 22, ...(cfg.xAxis || {}) };
  const yAxis = { label: 'Duration', unit: 'min', min: 2, max: 20, initial: 10, ...(cfg.yAxis || {}) };
  const evaluate = typeof cfg.evaluate === 'function' ? cfg.evaluate : defaultNomographEval;

  const X0 = 64;
  const X1 = 388;
  const Y0 = 38;
  const Y1 = 210;

  let varX = clamp(Number(xAxis.initial), xAxis.min, xAxis.max);
  let varY = clamp(Number(yAxis.initial), yAxis.min, yAxis.max);
  let dragging = false;
  let destroyed = false;

  container.innerHTML = `
    <section class="ls-ix-sb-shell" id="${uid}" aria-label="${escHtml(title)}">
      <header class="ls-ix-sb-head">
        <div class="ls-ix-sb-head-left">
          <span class="ls-ix-sb-plate-no">${escHtml(plateNo)}</span>
          <h3 class="ls-ix-sb-title">${escHtml(title)}</h3>
        </div>
        <span class="ls-ix-sb-badge" data-nm-badge>Nominal</span>
      </header>
      <div class="ls-ix-sb-split">
        <div class="ls-ix-sb-plate-pane">
          <svg class="ls-ix-sb-svg" viewBox="0 0 430 256" role="group" aria-label="2D coupled nomograph" data-nm-nomo></svg>
        </div>
        <div class="ls-ix-sb-plate-pane" style="border-left:1px solid var(--ls-ink-rule,#D2D2CC);">
          <svg class="ls-ix-sb-svg" viewBox="0 0 430 256" role="img" aria-label="Live response curve" data-nm-curve></svg>
        </div>
      </div>
      <div class="ls-ix-sb-telemetry" data-nm-telemetry></div>
      <footer class="ls-ix-sb-rack">
        <span class="ls-ix-sb-status">Drag operating point directly on the nomograph or use arrow keys.</span>
        <button type="button" class="ls-ix-sb-btn" data-nm-reset>Reset Point</button>
      </footer>
    </section>
  `;

  const shell = container.querySelector(`#${uid}`);
  const nomoSvg = shell.querySelector('[data-nm-nomo]');
  const curveSvg = shell.querySelector('[data-nm-curve]');
  const badgeEl = shell.querySelector('[data-nm-badge]');
  const telemetryEl = shell.querySelector('[data-nm-telemetry]');
  const resetBtn = shell.querySelector('[data-nm-reset]');

  const xToPx = (val) => X0 + ((val - xAxis.min) / (xAxis.max - xAxis.min)) * (X1 - X0);
  const yToPx = (val) => Y1 - ((val - yAxis.min) / (yAxis.max - yAxis.min)) * (Y1 - Y0);

  function render() {
    let ev;
    try {
      ev = evaluate({ x: varX, y: varY }) || defaultNomographEval({ x: varX, y: varY });
    } catch (err) {
      logDiagnostic('NOMOGRAPH_EVAL_ERROR', err?.message || String(err));
      ev = defaultNomographEval({ x: varX, y: varY });
    }

    const px = xToPx(varX);
    const py = yToPx(varY);

    // Iso-response reference curve (for default Q10 = 2.0, t = 10 * 2^((20 - T)/10))
    const isoPts = [];
    for (let i = 0; i <= 24; i += 1) {
      const xv = xAxis.min + (i / 24) * (xAxis.max - xAxis.min);
      const yv = clamp(10 * Math.pow(2.0, (20 - xv) / 10), yAxis.min, yAxis.max);
      isoPts.push(`${i === 0 ? 'M' : 'L'} ${xToPx(xv).toFixed(1)},${yToPx(yv).toFixed(1)}`);
    }

    nomoSvg.innerHTML = `
      <rect x="6" y="6" width="418" height="244" fill="none" stroke="var(--ls-diagram-vellum-ink,#191816)" stroke-width="1.3"/>
      <line x1="${X0}" y1="${Y0}" x2="${X0}" y2="${Y1}" stroke="var(--ls-diagram-vellum-ink,#191816)" stroke-width="1.4"/>
      <line x1="${X0}" y1="${Y1}" x2="${X1}" y2="${Y1}" stroke="var(--ls-diagram-vellum-ink,#191816)" stroke-width="1.4"/>
      <path d="${isoPts.join(' ')}" fill="none" stroke="var(--ls-diagram-vellum-secondary,#265675)" stroke-width="1.7" stroke-dasharray="5 3"/>
      <line x1="${px.toFixed(1)}" y1="${Y1}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="var(--ls-diagram-vellum-accent,#8C4A06)" stroke-width="1" stroke-dasharray="3 3"/>
      <line x1="${X0}" y1="${py.toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="var(--ls-diagram-vellum-accent,#8C4A06)" stroke-width="1" stroke-dasharray="3 3"/>
      <g class="ls-dm-handle${dragging ? ' is-dragging' : ''}" data-dm-handle="op-point" tabindex="0" role="slider"
        aria-label="${escHtml(xAxis.label)} and ${escHtml(yAxis.label)} operating point"
        aria-valuemin="${xAxis.min}" aria-valuemax="${xAxis.max}" aria-valuenow="${varX.toFixed(1)}"
        aria-valuetext="${varX.toFixed(1)} ${xAxis.unit}, ${varY.toFixed(1)} ${yAxis.unit}">
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="22" fill="transparent"/>
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="9" fill="var(--ls-accent-highlight,#E4A545)" stroke="var(--ls-diagram-vellum-ink,#191816)" stroke-width="1.6"/>
      </g>
      <text x="${(X0 + X1) / 2}" y="24" text-anchor="middle" font-family="var(--ls-font-display,sans-serif)" font-size="12.5" font-weight="700" fill="var(--ls-diagram-vellum-ink,#191816)">Coupled Nomograph</text>
      <text x="${(X0 + X1) / 2}" y="238" text-anchor="middle" font-family="var(--ls-font-mono,monospace)" font-size="12" fill="var(--ls-ink-paper-2,#524E46)">${escHtml(xAxis.label)} (${escHtml(xAxis.unit)})</text>
      <text x="18" y="${(Y0 + Y1) / 2}" text-anchor="middle" transform="rotate(-90 18 ${(Y0 + Y1) / 2})" font-family="var(--ls-font-mono,monospace)" font-size="12" fill="var(--ls-ink-paper-2,#524E46)">${escHtml(yAxis.label)} (${escHtml(yAxis.unit)})</text>
    `;

    // Response curve plate
    const curvePts = (ev.points || []).map((pt, idx) => {
      const cx = X0 + clamp(pt.x, 0, 1) * (X1 - X0);
      const cy = Y1 - clamp(pt.y, 0, 1) * (Y1 - Y0);
      return `${idx === 0 ? 'M' : 'L'} ${cx.toFixed(1)},${cy.toFixed(1)}`;
    });

    curveSvg.innerHTML = `
      <rect x="6" y="6" width="418" height="244" fill="none" stroke="var(--ls-diagram-vellum-ink,#191816)" stroke-width="1.3"/>
      <line x1="${X0}" y1="${Y0}" x2="${X0}" y2="${Y1}" stroke="var(--ls-diagram-vellum-ink,#191816)" stroke-width="1.4"/>
      <line x1="${X0}" y1="${Y1}" x2="${X1}" y2="${Y1}" stroke="var(--ls-diagram-vellum-ink,#191816)" stroke-width="1.4"/>
      <path d="${curvePts.join(' ')}" fill="none" stroke="var(--ls-accent-primary,#C41E25)" stroke-width="2.4" stroke-linecap="round"/>
      <text x="${(X0 + X1) / 2}" y="24" text-anchor="middle" font-family="var(--ls-font-display,sans-serif)" font-size="12.5" font-weight="700" fill="var(--ls-diagram-vellum-ink,#191816)">Live Response Curve</text>
      <text x="${(X0 + X1) / 2}" y="238" text-anchor="middle" font-family="var(--ls-font-mono,monospace)" font-size="12" fill="var(--ls-ink-paper-2,#524E46)">Input stimulus (normalized)</text>
    `;

    badgeEl.textContent = ev.outcomeLabel || 'Active';
    badgeEl.className = `ls-ix-sb-badge${ev.outcomeState === 'ok' ? ' is-ok' : ev.outcomeState === 'warn' ? ' is-warn' : ''}`;

    telemetryEl.innerHTML = `
      <div class="ls-ix-sb-metric"><span class="ls-ix-sb-metric-lbl">${escHtml(xAxis.label)}</span><span class="ls-ix-sb-metric-val">${varX.toFixed(1)} ${escHtml(xAxis.unit)}</span></div>
      <div class="ls-ix-sb-metric"><span class="ls-ix-sb-metric-lbl">${escHtml(yAxis.label)}</span><span class="ls-ix-sb-metric-val">${varY.toFixed(1)} ${escHtml(yAxis.unit)}</span></div>
      <div class="ls-ix-sb-metric"><span class="ls-ix-sb-metric-lbl">${escHtml(ev.metricLabel || 'Response')}</span><span class="ls-ix-sb-metric-val">${escHtml(ev.metricValue || '—')}</span></div>
      <div class="ls-ix-sb-metric"><span class="ls-ix-sb-metric-lbl">Outcome</span><span class="ls-ix-sb-metric-val">${escHtml(ev.outcomeLabel || '—')}</span></div>
    `;
  }

  function updateFromSvgPoint(pt) {
    const nx = clamp((pt.x - X0) / (X1 - X0), 0, 1);
    const ny = clamp((Y1 - pt.y) / (Y1 - Y0), 0, 1);
    varX = xAxis.min + nx * (xAxis.max - xAxis.min);
    varY = yAxis.min + ny * (yAxis.max - yAxis.min);
    render();
  }

  nomoSvg.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('[data-dm-handle="op-point"]')) return;
    dragging = true;
    try { nomoSvg.setPointerCapture(e.pointerId); } catch (err) {
      logDiagnostic('POINTER_CAPTURE_WARN', err?.message || String(err));
    }
    e.preventDefault();
    updateFromSvgPoint(clientToSvgPoint(nomoSvg, e.clientX, e.clientY, 430, 256));
  }, { signal });
  nomoSvg.addEventListener('pointermove', (e) => {
    if (dragging) updateFromSvgPoint(clientToSvgPoint(nomoSvg, e.clientX, e.clientY, 430, 256));
  }, { signal });
  const stopDrag = () => { dragging = false; render(); };
  nomoSvg.addEventListener('pointerup', stopDrag, { signal });
  nomoSvg.addEventListener('pointercancel', stopDrag, { signal });

  nomoSvg.addEventListener('keydown', (e) => {
    if (!e.target.closest('[data-dm-handle="op-point"]')) return;
    const dx = (xAxis.max - xAxis.min) * (e.shiftKey ? 0.1 : 0.025);
    const dy = (yAxis.max - yAxis.min) * (e.shiftKey ? 0.1 : 0.025);
    if (e.key === 'ArrowRight') varX = clamp(varX + dx, xAxis.min, xAxis.max);
    else if (e.key === 'ArrowLeft') varX = clamp(varX - dx, xAxis.min, xAxis.max);
    else if (e.key === 'ArrowUp') varY = clamp(varY + dy, yAxis.min, yAxis.max);
    else if (e.key === 'ArrowDown') varY = clamp(varY - dy, yAxis.min, yAxis.max);
    else return;
    e.preventDefault();
    e.stopPropagation();
    render();
    nomoSvg.querySelector('[data-dm-handle="op-point"]')?.focus?.();
  }, { signal });

  resetBtn.addEventListener('click', () => api.reset(), { signal });
  render();

  if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
    ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
  }

  const api = {
    el: shell,
    getState() {
      return { x: varX, y: varY, evaluated: evaluate({ x: varX, y: varY }) };
    },
    setState(patch = {}) {
      if (patch.x != null) varX = clamp(Number(patch.x), xAxis.min, xAxis.max);
      if (patch.y != null) varY = clamp(Number(patch.y), yAxis.min, yAxis.max);
      render();
      return api.getState();
    },
    reset() {
      varX = clamp(Number(xAxis.initial), xAxis.min, xAxis.max);
      varY = clamp(Number(yAxis.initial), yAxis.min, yAxis.max);
      render();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      container.innerHTML = '';
    },
  };
  return api;
}

// ============================================================================
// 5. PRIMITIVE 4 · mountCalibrationRing(container, cfg, ctx)
// ============================================================================

/**
 * Mount `LS-I8d` Clickable N-Patch Perturbation Ring-Around Calibration Bench
 * with live vector error-distance readout powered by `computeVectorError(current, target)`.
 */
export function mountCalibrationRing(container, cfg = {}, ctx = {}) {
  if (!container) throw new Error('mountCalibrationRing requires a DOM container element.');
  ensureStyles();

  const uid = `ls-cr-${++sbSeq}`;
  const ac = new AbortController();
  const { signal } = ac;

  const title = cfg.title || 'N-Patch Perturbation Calibration Ring';
  const plateNo = cfg.plateNo || 'PLATE · LS-I8 · CALIBRATION RING';
  const axes = Array.isArray(cfg.axes) && cfg.axes.length
    ? cfg.axes
    : [
        { id: 'a', label: 'Axis A (Gain)', min: 0, max: 100, step: 5, initial: 20, target: 60 },
        { id: 'b', label: 'Axis B (Balance)', min: 0, max: 100, step: 5, initial: 20, target: 40 },
        { id: 'c', label: 'Axis C (Trim)', min: 0, max: 100, step: 5, initial: 15, target: 55 },
      ];
  const tolerance = Math.max(0.1, Number(cfg.tolerance ?? 6.0));
  const stepDelta = Number(cfg.patchStep ?? 10);

  const defaultPatches = [
    { id: 'p-a-up', label: `+${stepDelta} ${axes[0].id.toUpperCase()}`, delta: { [axes[0].id]: stepDelta } },
    { id: 'p-b-up', label: `+${stepDelta} ${axes[1]?.id?.toUpperCase() || 'B'}`, delta: axes[1] ? { [axes[1].id]: stepDelta } : {} },
    { id: 'p-c-up', label: `+${stepDelta} ${axes[2]?.id?.toUpperCase() || 'C'}`, delta: axes[2] ? { [axes[2].id]: stepDelta } : {} },
    { id: 'p-a-dn', label: `−${stepDelta} ${axes[0].id.toUpperCase()}`, delta: { [axes[0].id]: -stepDelta } },
    { id: 'p-b-dn', label: `−${stepDelta} ${axes[1]?.id?.toUpperCase() || 'B'}`, delta: axes[1] ? { [axes[1].id]: -stepDelta } : {} },
    { id: 'p-c-dn', label: `−${stepDelta} ${axes[2]?.id?.toUpperCase() || 'C'}`, delta: axes[2] ? { [axes[2].id]: -stepDelta } : {} },
  ];
  const patches = Array.isArray(cfg.patches) && cfg.patches.length ? cfg.patches : defaultPatches;

  const targetVec = {};
  const initVec = {};
  for (const ax of axes) {
    initVec[ax.id] = clamp(Number(ax.initial ?? 0), ax.min ?? 0, ax.max ?? 100);
    targetVec[ax.id] = clamp(Number(cfg.target?.[ax.id] ?? ax.target ?? 50), ax.min ?? 0, ax.max ?? 100);
  }

  let current = { ...initVec };
  let destroyed = false;

  container.innerHTML = `
    <section class="ls-ix-sb-shell is-stage" id="${uid}" aria-label="${escHtml(title)}">
      <header class="ls-ix-sb-head">
        <div class="ls-ix-sb-head-left">
          <span class="ls-ix-sb-plate-no">${escHtml(plateNo)}</span>
          <h3 class="ls-ix-sb-title">${escHtml(title)}</h3>
        </div>
        <div class="ls-ix-sb-status" data-cr-status aria-live="polite"></div>
      </header>
      <div class="ls-ix-sb-split">
        <div style="padding:14px 16px;">
          <div class="ls-ix-cr-grid" data-cr-ring></div>
        </div>
        <div class="ls-ix-sb-monitor-pane" style="border-left-color:rgba(236,230,218,0.16);">
          <div data-cr-axes></div>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding-top:8px;border-top:1px solid rgba(236,230,218,0.16);" data-cr-error></div>
        </div>
      </div>
      <footer class="ls-ix-sb-rack">
        <span class="ls-ix-sb-status" data-cr-verdict>Click any perturbation patch or tune axes to minimize vector error.</span>
        <button type="button" class="ls-ix-sb-btn" data-cr-reset>Reset Calibration</button>
      </footer>
    </section>
  `;

  const shell = container.querySelector(`#${uid}`);
  const statusEl = shell.querySelector('[data-cr-status]');
  const ringEl = shell.querySelector('[data-cr-ring]');
  const axesEl = shell.querySelector('[data-cr-axes]');
  const errorEl = shell.querySelector('[data-cr-error]');
  const verdictEl = shell.querySelector('[data-cr-verdict]');
  const resetBtn = shell.querySelector('[data-cr-reset]');

  function applyDelta(base, delta) {
    const out = { ...base };
    for (const ax of axes) {
      if (delta && delta[ax.id] != null) {
        out[ax.id] = clamp(out[ax.id] + Number(delta[ax.id]), ax.min ?? 0, ax.max ?? 100);
      }
    }
    return out;
  }

  function swatchBg(vec) {
    const err = computeVectorError(vec, targetVec, { tolerance });
    const d0 = (vec[axes[0].id] - targetVec[axes[0].id]) * 1.4;
    const d1 = axes[1] ? (vec[axes[1].id] - targetVec[axes[1].id]) * 1.4 : 0;
    const d2 = axes[2] ? (vec[axes[2].id] - targetVec[axes[2].id]) * 1.4 : 0;
    const r = clamp(Math.round(128 + d0), 28, 232);
    const g = clamp(Math.round(128 + d1), 28, 232);
    const b = clamp(Math.round(128 + d2), 28, 232);
    return { css: `rgb(${r}, ${g}, ${b})`, err };
  }

  function render() {
    const err = computeVectorError(current, targetVec, { tolerance });
    statusEl.textContent = `L₂ error ${err.euclidean.toFixed(2)} · Tolerance ≤ ${tolerance.toFixed(1)}`;
    verdictEl.textContent = err.passed
      ? `Calibrated within tolerance (L₂ = ${err.euclidean.toFixed(2)} ≤ ${tolerance.toFixed(1)}).`
      : `Vector distance L₂ = ${err.euclidean.toFixed(2)} — click a closer ring patch or step individual axes.`;

    const slots = [...patches];
    const centerIdx = Math.floor(slots.length / 2);
    slots.splice(centerIdx, 0, { id: '__center__', isCenter: true, label: 'Current State' });

    ringEl.innerHTML = slots.map((slot) => {
      if (slot.isCenter) {
        const sw = swatchBg(current);
        return `
          <div class="ls-ix-cr-patch is-center">
            <div class="ls-ix-cr-swatch" style="background:${sw.css};"></div>
            <div class="ls-ix-cr-meta"><strong>Current</strong> · L₂ ${sw.err.euclidean.toFixed(1)}</div>
          </div>
        `;
      }
      const cand = applyDelta(current, slot.delta);
      const sw = swatchBg(cand);
      return `
        <button type="button" class="ls-ix-cr-patch" data-cr-patch="${escHtml(slot.id)}">
          <div class="ls-ix-cr-swatch" style="background:${sw.css};"></div>
          <div class="ls-ix-cr-meta"><strong>${escHtml(slot.label)}</strong> · L₂ ${sw.err.euclidean.toFixed(1)}</div>
        </button>
      `;
    }).join('');

    axesEl.innerHTML = axes.map((ax) => `
      <div class="ls-ix-cr-axis-row">
        <label style="display:flex;justify-content:space-between;font-size:12.5px;">
          <span>${escHtml(ax.label)}</span>
          <strong style="font-family:var(--ls-font-mono,monospace);">${current[ax.id]}</strong>
        </label>
        <input type="range" min="${ax.min ?? 0}" max="${ax.max ?? 100}" step="${ax.step ?? 1}" value="${current[ax.id]}" data-cr-axis="${escHtml(ax.id)}">
      </div>
    `).join('');

    errorEl.innerHTML = `
      <div><div style="font-size:12px;color:var(--ls-ink-stage-muted,#B0A99C);">Euclidean (L₂)</div><strong style="font-family:var(--ls-font-mono,monospace);font-size:16px;color:${err.passed ? 'var(--ls-semantic-ok-stage,#7BD389)' : 'var(--ls-accent-highlight,#E4A545)'};">${err.euclidean.toFixed(2)}</strong></div>
      <div><div style="font-size:12px;color:var(--ls-ink-stage-muted,#B0A99C);">Manhattan (L₁)</div><strong style="font-family:var(--ls-font-mono,monospace);font-size:16px;">${err.manhattan.toFixed(1)}</strong></div>
      <div><div style="font-size:12px;color:var(--ls-ink-stage-muted,#B0A99C);">Max axis (L∞)</div><strong style="font-family:var(--ls-font-mono,monospace);font-size:16px;">${err.chebyshev.toFixed(1)}</strong></div>
    `;

    if (err.passed && typeof cfg.onComplete === 'function') {
      cfg.onComplete({ current: { ...current }, target: { ...targetVec }, error: err });
    }
  }

  ringEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cr-patch]');
    if (!btn) return;
    const p = patches.find((item) => String(item.id) === btn.dataset.crPatch);
    if (!p) return;
    current = applyDelta(current, p.delta);
    render();
  }, { signal });

  axesEl.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-cr-axis]');
    if (!inp) return;
    const ax = axes.find((a) => a.id === inp.dataset.crAxis);
    if (!ax) return;
    current[ax.id] = clamp(Number(inp.value), ax.min ?? 0, ax.max ?? 100);
    render();
  }, { signal });

  resetBtn.addEventListener('click', () => api.reset(), { signal });
  render();

  if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
    ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
  }

  const api = {
    el: shell,
    getState() {
      return {
        current: { ...current },
        target: { ...targetVec },
        error: computeVectorError(current, targetVec, { tolerance }),
      };
    },
    setState(patch = {}) {
      if (patch.current && typeof patch.current === 'object') {
        for (const ax of axes) {
          if (patch.current[ax.id] != null) {
            current[ax.id] = clamp(Number(patch.current[ax.id]), ax.min ?? 0, ax.max ?? 100);
          }
        }
      }
      render();
      return api.getState();
    },
    reset() {
      current = { ...initVec };
      render();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      container.innerHTML = '';
    },
  };
  return api;
}
