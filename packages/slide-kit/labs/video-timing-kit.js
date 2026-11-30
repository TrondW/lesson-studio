/**
 * Lesson Studio · All-Intra Reference Video Timing & Scrub-Compare Kit (LS-I7)
 * File: packages/slide-kit/labs/video-timing-kit.js
 *
 * Extracts two domain-neutral all-intra (`-g 1`) reference-video interactive engines:
 *   1. `mountVideoTiming(container, cfg, ctx)` + `scoreTimingCapture(capturedSec, peakSec, toleranceSec)`:
 *      Video screening viewport with 0.5× practice speed, Spacebar/button capture,
 *      calibrated `peakTimeSec` window post-mortem, and captured-frame thumbnail strip.
 *   2. `mountVideoScrubCompare(container, cfg, ctx)` + `computeScrubAndCrop(posNorm, zoomFactor, opts)`:
 *      2D overhead track handle (`.ls-dm-handle`) scrubbing an all-intra (`-g 1`) traversal
 *      video independently from a live canvas viewport crop/zoom, with discovery missions.
 *
 * Pure ES Module · Zero External Dependencies · Themeable via `--ls-*` & `@layer ls.kit`.
 */

const STYLE_ID = 'ls-ix-video-timing-styles';
let vtSeq = 0;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function escHtml(v) {
  return String(v ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function logDiagnostic(code, component, detail) {
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error(`[${component}]`, { code, component, detail });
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

// ============================================================================
// 1. PURE HELPERS · scoreTimingCapture & computeScrubAndCrop
// ============================================================================

/**
 * Deterministically score a captured video timestamp against a calibrated peak window.
 *
 * @param {number} capturedSec  - Timestamp (seconds) captured by the learner
 * @param {number} peakSec      - Target peak event timestamp (seconds)
 * @param {number} [toleranceSec=0.35] - Half-width of the passing peak window (seconds)
 */
export function scoreTimingCapture(capturedSec, peakSec, toleranceSec = 0.35) {
  const captured = Number(capturedSec);
  const peak = Number(peakSec);
  if (!Number.isFinite(captured) || !Number.isFinite(peak)) {
    throw new TypeError('scoreTimingCapture requires finite numeric capturedSec and peakSec.');
  }
  const tolerance = Math.max(0.01, Number(toleranceSec) || 0.35);
  const deltaSec = captured - peak;
  const absDeltaSec = Math.abs(deltaSec);
  const deltaMs = Math.round(deltaSec * 1000);
  const absDeltaMs = Math.abs(deltaMs);
  const eps = 1e-9;
  const withinWindow = absDeltaSec <= tolerance + eps;
  const normalizedError = absDeltaSec / tolerance;

  let score;
  let tier;
  if (withinWindow) {
    // 100 at exact peak, smooth quadratic falloff to 75 at ±tolerance
    const clampedErr = Math.min(1, normalizedError);
    score = Math.round(100 - 25 * clampedErr * clampedErr);
    tier = 'peak';
  } else if (absDeltaSec <= tolerance * 2 + eps) {
    const t = clamp((absDeltaSec - tolerance) / tolerance, 0, 1); // 0..1
    score = Math.round(74 - 34 * t);
    tier = 'near';
  } else {
    const excess = (absDeltaSec - tolerance * 2) / tolerance;
    score = Math.max(0, Math.round(39 * Math.exp(-0.65 * excess)));
    tier = 'miss';
  }

  const direction = absDeltaMs <= 15 ? 'on-target' : (deltaSec < 0 ? 'early' : 'late');

  return {
    capturedSec: captured,
    peakSec: peak,
    toleranceSec: tolerance,
    deltaSec,
    absDeltaSec,
    deltaMs,
    absDeltaMs,
    normalizedError,
    withinWindow,
    passed: withinWindow,
    score: clamp(score, 0, 100),
    ratio: clamp(score, 0, 100) / 100,
    tier,
    direction,
  };
}

/**
 * Pure scrub-position & central viewport crop solver for all-intra traversal videos.
 * Position along the track strictly controls temporal scrub (`videoTimeSec`);
 * `zoomFactor` strictly controls the central viewport crop box without shifting perspective.
 *
 * @param {number} posNorm - Normalized track position in [0, 1]
 * @param {number} zoomFactor - Viewport crop magnification (>= 1.0)
 * @param {object} [opts]
 */
export function computeScrubAndCrop(posNorm = 0, zoomFactor = 1, opts = {}) {
  const minZoom = Math.max(1, Number(opts.minZoom ?? 1));
  const maxZoom = Math.max(minZoom, Number(opts.maxZoom ?? 8));
  const pos = clamp(Number.isFinite(Number(posNorm)) ? Number(posNorm) : 0, 0, 1);
  const zoom = clamp(Number.isFinite(Number(zoomFactor)) ? Number(zoomFactor) : 1, minZoom, maxZoom);

  const timeMinSec = Number.isFinite(Number(opts.timeMinSec)) ? Number(opts.timeMinSec) : 0;
  const timeMaxSec = Number.isFinite(Number(opts.timeMaxSec)) ? Number(opts.timeMaxSec) : 6.0;
  const videoTimeSec = timeMinSec + pos * (timeMaxSec - timeMinSec);

  const cropWidthNorm = 1 / zoom;
  const cropHeightNorm = 1 / zoom;
  const cropXNorm = (1 - cropWidthNorm) / 2;
  const cropYNorm = (1 - cropHeightNorm) / 2;
  const visibleAreaFraction = cropWidthNorm * cropHeightNorm;

  const srcW = Number(opts.sourceWidth);
  const srcH = Number(opts.sourceHeight);
  const sourceRect = (Number.isFinite(srcW) && srcW > 0 && Number.isFinite(srcH) && srcH > 0)
    ? {
        sx: cropXNorm * srcW,
        sy: cropYNorm * srcH,
        sw: cropWidthNorm * srcW,
        sh: cropHeightNorm * srcH,
      }
    : null;

  return {
    posNorm: pos,
    zoomFactor: zoom,
    videoTimeSec,
    cropXNorm,
    cropYNorm,
    cropWidthNorm,
    cropHeightNorm,
    visibleAreaFraction,
    sourceRect,
  };
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
@layer ls.kit {
  .ls-ix-vt-shell {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
    overflow: hidden;
  }
  .ls-ix-vt-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 10px 16px;
    border-bottom: 1px solid rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-vt-head-left {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 12px;
  }
  .ls-ix-vt-plate-no {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-vt-title {
    margin: 0;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 16px;
    font-weight: 700;
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-vt-status {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-stage-muted, #B0A99C);
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-vt-prompt {
    padding: 9px 16px;
    border-bottom: 1px solid rgba(236, 230, 218, 0.14);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 13.5px;
    line-height: 1.46;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-vt-stage {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
  }
  .ls-ix-vt-viewport {
    position: relative;
    width: 100%;
    max-width: 780px;
    aspect-ratio: 16 / 9;
    background: var(--ls-surface-stage, #111110);
    border: 1px solid rgba(236, 230, 218, 0.24);
    overflow: hidden;
    outline: none;
  }
  .ls-ix-vt-viewport:focus-visible {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: 2px;
  }
  .ls-ix-vt-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .ls-ix-vt-hud {
    width: 100%;
    max-width: 780px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px 14px;
    padding: 7px 12px;
    background: var(--ls-surface-stage-hi, #1D1B18);
    border: 1px solid rgba(236, 230, 218, 0.16);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-vt-controls {
    width: 100%;
    max-width: 780px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
  }
  .ls-ix-vt-strip {
    width: 100%;
    max-width: 780px;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }
  .ls-ix-vt-thumb {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 8px;
    border: 1px solid rgba(236, 230, 218, 0.18);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-vt-thumb.is-peak { border-color: var(--ls-semantic-ok-stage, #7BD389); }
  .ls-ix-vt-thumb.is-near { border-color: var(--ls-accent-highlight, #E4A545); }
  .ls-ix-vt-thumb.is-miss { border-color: var(--ls-semantic-no-stage, #E47966); }
  .ls-ix-vt-thumb img {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    background: var(--ls-surface-stage, #111110);
  }
  .ls-ix-vt-thumb-empty {
    aspect-ratio: 16 / 9;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px dashed rgba(236, 230, 218, 0.22);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-vt-thumb-meta {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-vt-badge-peak { color: var(--ls-semantic-ok-stage, #7BD389); font-weight: 700; }
  .ls-ix-vt-badge-near { color: var(--ls-accent-highlight, #E4A545); font-weight: 700; }
  .ls-ix-vt-badge-miss { color: var(--ls-semantic-no-stage, #E47966); font-weight: 700; }
  .ls-ix-vt-btn {
    appearance: none;
    min-height: 36px;
    padding: 6px 13px;
    border: 1px solid rgba(236, 230, 218, 0.28);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-stage-hi, #1D1B18);
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 650;
    cursor: pointer;
  }
  .ls-ix-vt-btn[aria-pressed="true"] {
    background: var(--ls-accent-compare-stage, #8FCAFF);
    border-color: var(--ls-accent-compare-stage, #8FCAFF);
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-vt-btn.is-primary {
    background: var(--ls-accent-highlight, #E4A545);
    border-color: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-vt-btn:disabled { opacity: 0.42; cursor: not-allowed; }
  .ls-ix-vt-feedback {
    padding: 10px 16px;
    border-top: 1px solid rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 13.5px;
    line-height: 1.46;
  }
  .ls-ix-vt-feedback[hidden] { display: none; }
  .ls-ix-vt-rack {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 14px;
    padding: 10px 16px;
    border-top: 1px solid rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage, #111110);
  }
  /* Scrub-compare specific layout */
  .ls-ix-sc-split {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    padding: 14px 16px;
  }
  .ls-ix-sc-pane {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ls-ix-sc-pane-head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-stage-muted, #B0A99C);
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-sc-pane-head strong {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-sc-frame {
    position: relative;
    aspect-ratio: 16 / 9;
    background: var(--ls-surface-stage, #111110);
    border: 1px solid rgba(236, 230, 218, 0.24);
    overflow: hidden;
  }
  .ls-ix-sc-frame.is-live {
    border-color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-sc-proof-band {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    align-items: center;
    gap: 12px 18px;
    padding: 12px 16px;
    background: var(--ls-surface-plate, #F4EFE4);
    color: var(--ls-ink-paper, #191816);
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-sc-metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .ls-ix-sc-metric {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-left: 10px;
    border-left: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-sc-metric:first-child { padding-left: 0; border-left: 0; }
  .ls-ix-sc-metric-lbl {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-sc-metric-val {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 16px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-sc-track-svg {
    display: block;
    width: 100%;
    height: auto;
    user-select: none;
    touch-action: none;
  }
  .ls-ix-sc-zoom-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
    padding: 10px 16px;
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-sc-chips {
    display: inline-flex;
    flex-wrap: wrap;
    border: 1px solid rgba(236, 230, 218, 0.24);
    border-radius: var(--ls-radius-control, 2px);
    overflow: hidden;
  }
  .ls-ix-sc-chip {
    appearance: none;
    min-height: 34px;
    padding: 5px 11px;
    border: 0;
    border-right: 1px solid rgba(236, 230, 218, 0.18);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage-muted, #B0A99C);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .ls-ix-sc-chip:last-child { border-right: 0; }
  .ls-ix-sc-chip[aria-pressed="true"] {
    background: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-surface-stage, #111110);
    font-weight: 700;
  }
  @media (max-width: 820px) {
    .ls-ix-vt-strip,
    .ls-ix-sc-split,
    .ls-ix-sc-proof-band {
      grid-template-columns: 1fr;
    }
  }
}
`;
  document.head.appendChild(style);
}

/**
 * Draw a clean procedural motion reference scene when no `<video>` source is supplied
 * (or while a video is loading / unavailable in headless test environments).
 */
function drawProceduralTimingFrame(ctx, w, h, currentSec, durationSec, peakSec) {
  const norm = clamp(currentSec / Math.max(0.1, durationSec), 0, 1);
  const peakNorm = clamp(peakSec / Math.max(0.1, durationSec), 0.1, 0.9);
  ctx.fillStyle = '#141311';
  ctx.fillRect(0, 0, w, h);

  // Subtle calibrated grid
  ctx.strokeStyle = 'rgba(236, 230, 218, 0.10)';
  ctx.lineWidth = 1;
  for (let gx = 80; gx < w; gx += 80) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, h * 0.5);
  ctx.lineTo(w, h * 0.5);
  ctx.stroke();

  // Target alignment gate at peakNorm
  const gateX = 72 + peakNorm * (w - 144);
  ctx.strokeStyle = 'rgba(228, 165, 69, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(gateX, 32);
  ctx.lineTo(gateX, h - 42);
  ctx.stroke();
  ctx.setLineDash([]);

  // Moving calibration marker
  const curX = 72 + norm * (w - 144);
  const cy = h * 0.5;
  ctx.fillStyle = '#ECE6DA';
  ctx.beginPath();
  ctx.arc(curX, cy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#E4A545';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(curX, cy, 24, 0, Math.PI * 2);
  ctx.stroke();
}

function drawScreeningChrome(ctx, w, h, progressNorm) {
  // Subtle neutral corner framing guides (zero camera hardware chrome!)
  const pad = 16;
  const arm = 18;
  ctx.strokeStyle = 'rgba(236, 230, 218, 0.45)';
  ctx.lineWidth = 1.4;
  const seg = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  seg(pad, pad, pad + arm, pad);
  seg(pad, pad, pad, pad + arm);
  seg(w - pad - arm, pad, w - pad, pad);
  seg(w - pad, pad, w - pad, pad + arm);
  seg(pad, h - pad - arm, pad, h - pad);
  seg(pad, h - pad, pad + arm, h - pad);
  seg(w - pad - arm, h - pad, w - pad, h - pad);
  seg(w - pad, h - pad - arm, w - pad, h - pad);

  // Hairline bottom playback scrub bar
  ctx.fillStyle = 'rgba(236, 230, 218, 0.16)';
  ctx.fillRect(pad, h - 8, w - pad * 2, 3);
  ctx.fillStyle = '#E4A545';
  ctx.fillRect(pad, h - 8, (w - pad * 2) * clamp(progressNorm, 0, 1), 3);
}

// ============================================================================
// 2. ENGINE A · mountVideoTiming(container, cfg, ctx)
// ============================================================================

/**
 * Mount `LS-I7a` Reference Video Timing Capture Lab.
 * @param {HTMLElement} container
 * @param {object} [cfg]
 * @param {object} [ctx]
 * @returns {{ el: HTMLElement, getState: () => object, reset: () => void, destroy: () => void }}
 */
export function mountVideoTiming(container, cfg = {}, ctx = {}) {
  if (!container) {
    throw new Error('mountVideoTiming requires a DOM container element.');
  }
  ensureStyles();

  const uid = `ls-vt-${++vtSeq}`;
  const ac = new AbortController();
  const { signal } = ac;

  const title = cfg.title || 'Reference Video Timing Capture';
  const plateNo = cfg.plateNo || 'PLATE · LS-I7';
  const durationSec = Math.max(1.0, Number(cfg.durationSec ?? 6.0));
  const peakTimeSec = clamp(Number(cfg.peakTimeSec ?? durationSec * 0.5), 0.1, durationSec - 0.1);
  const toleranceSec = Math.max(0.05, Number(cfg.toleranceSec ?? 0.35));
  const maxCaptures = clamp(Math.round(Number(cfg.maxCaptures ?? 3)), 1, 6);
  const videoUrl = resolveAsset(cfg.videoSrc, ctx);
  const idealFrameUrl = resolveAsset(cfg.idealFrameSrc || cfg.posterSrc, ctx);

  const CANVAS_W = 640;
  const CANVAS_H = 360;

  let practiceSlow = false;
  let paused = false;
  let currentSec = 0;
  let videoReady = false;
  let videoActive = Boolean(videoUrl);
  let captures = [];
  let showIdeal = false;
  let rafId = null;
  let lastTs = 0;
  let destroyed = false;

  container.innerHTML = `
    <section class="ls-ix-vt-shell" id="${uid}" aria-label="${escHtml(title)}">
      <header class="ls-ix-vt-head">
        <div class="ls-ix-vt-head-left">
          <span class="ls-ix-vt-plate-no">${escHtml(plateNo)}</span>
          <h3 class="ls-ix-vt-title">${escHtml(title)}</h3>
        </div>
        <div class="ls-ix-vt-status" data-vt-status aria-live="polite">0 / ${maxCaptures} captures</div>
      </header>
      <div class="ls-ix-vt-prompt">${escHtml(cfg.prompt || 'Observe the motion cycle and press Space or Capture Moment when the event reaches its calibrated peak.')}</div>

      <div class="ls-ix-vt-stage">
        <div class="ls-ix-vt-viewport" tabindex="0" role="application" aria-label="Timing screening viewport. Press Space to capture moment." data-vt-viewport>
          <canvas class="ls-ix-vt-canvas" width="${CANVAS_W}" height="${CANVAS_H}" data-vt-canvas></canvas>
        </div>

        <div class="ls-ix-vt-hud" aria-live="polite">
          <span data-vt-time>t = 0.00 s / ${durationSec.toFixed(2)} s</span>
          <span data-vt-speed>Speed: 1.0×</span>
          <span data-vt-window>Window: ±${Math.round(toleranceSec * 1000)} ms</span>
        </div>

        <div class="ls-ix-vt-controls">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="ls-ix-vt-btn" data-vt-slow aria-pressed="false">0.5× Practice Speed</button>
            <button type="button" class="ls-ix-vt-btn" data-vt-pause aria-pressed="false">Pause</button>
          </div>
          <button type="button" class="ls-ix-vt-btn is-primary" data-vt-capture>Capture Moment [Space]</button>
        </div>

        <div class="ls-ix-vt-strip" data-vt-strip aria-label="Captured frame post-mortem strip"></div>
      </div>

      <div class="ls-ix-vt-feedback" data-vt-feedback hidden aria-live="polite"></div>

      <footer class="ls-ix-vt-rack">
        <button type="button" class="ls-ix-vt-btn" data-vt-ideal disabled>Show Reference Peak</button>
        <button type="button" class="ls-ix-vt-btn" data-vt-reset>Reset Sequence</button>
      </footer>
    </section>
  `;

  const shell = container.querySelector(`#${uid}`);
  const viewportEl = shell.querySelector('[data-vt-viewport]');
  const canvas = shell.querySelector('[data-vt-canvas]');
  const g = canvas.getContext('2d');
  const statusEl = shell.querySelector('[data-vt-status]');
  const timeEl = shell.querySelector('[data-vt-time]');
  const speedEl = shell.querySelector('[data-vt-speed]');
  const stripEl = shell.querySelector('[data-vt-strip]');
  const feedbackEl = shell.querySelector('[data-vt-feedback]');
  const slowBtn = shell.querySelector('[data-vt-slow]');
  const pauseBtn = shell.querySelector('[data-vt-pause]');
  const captureBtn = shell.querySelector('[data-vt-capture]');
  const idealBtn = shell.querySelector('[data-vt-ideal]');
  const resetBtn = shell.querySelector('[data-vt-reset]');

  let videoEl = null;
  if (videoActive && typeof document !== 'undefined') {
    videoEl = document.createElement('video');
    videoEl.crossOrigin = 'anonymous';
    videoEl.muted = true;
    videoEl.loop = true;
    videoEl.playsInline = true;
    videoEl.preload = 'auto';
    videoEl.src = videoUrl;
    videoEl.addEventListener('loadeddata', () => {
      if (destroyed) return;
      videoReady = true;
      videoEl.playbackRate = practiceSlow ? 0.5 : 1.0;
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => logDiagnostic('VIDEO_AUTOPLAY_BLOCKED', 'LS-I7', err?.message || String(err)));
      }
    }, { signal });
    videoEl.addEventListener('error', () => {
      if (destroyed) return;
      videoActive = false;
      videoReady = false;
      logDiagnostic('VIDEO_LOAD_FALLBACK', 'LS-I7', `Fallback procedural viewport active for ${videoUrl}`);
    }, { signal });
    try {
      videoEl.load();
    } catch (err) {
      logDiagnostic('VIDEO_LOAD_ERROR', 'LS-I7', err?.message || String(err));
    }
  }

  function renderFrame() {
    if (!g) return;
    const effDur = (videoReady && Number.isFinite(videoEl?.duration) && videoEl.duration > 0.1)
      ? videoEl.duration
      : durationSec;
    if (videoReady && videoEl && videoEl.readyState >= 2) {
      currentSec = videoEl.currentTime || 0;
      g.drawImage(videoEl, 0, 0, CANVAS_W, CANVAS_H);
    } else {
      drawProceduralTimingFrame(g, CANVAS_W, CANVAS_H, currentSec, effDur, peakTimeSec);
    }
    drawScreeningChrome(g, CANVAS_W, CANVAS_H, currentSec / effDur);
    timeEl.textContent = `t = ${currentSec.toFixed(2)} s / ${effDur.toFixed(2)} s`;
  }

  function renderStrip() {
    const slots = [];
    for (let i = 0; i < maxCaptures; i += 1) {
      const cap = captures[i];
      if (!cap) {
        slots.push(`
          <div class="ls-ix-vt-thumb">
            <div class="ls-ix-vt-thumb-empty">Frame ${i + 1}</div>
            <div class="ls-ix-vt-thumb-meta"><span>Waiting</span><span>—</span></div>
          </div>
        `);
      } else {
        const badgeCls = cap.tier === 'peak' ? 'ls-ix-vt-badge-peak' : cap.tier === 'near' ? 'ls-ix-vt-badge-near' : 'ls-ix-vt-badge-miss';
        const sign = cap.deltaMs >= 0 ? '+' : '−';
        slots.push(`
          <div class="ls-ix-vt-thumb is-${cap.tier}">
            <img src="${cap.dataUrl}" alt="Captured moment ${i + 1} at ${cap.capturedSec.toFixed(2)} seconds">
            <div class="ls-ix-vt-thumb-meta">
              <span>${cap.capturedSec.toFixed(2)} s (${sign}${cap.absDeltaMs} ms)</span>
              <span class="${badgeCls}">${cap.tier.toUpperCase()} · ${cap.score}%</span>
            </div>
          </div>
        `);
      }
    }
    if (showIdeal) {
      const idealMedia = idealFrameUrl
        ? `<img src="${escHtml(idealFrameUrl)}" alt="Reference peak frame at ${peakTimeSec.toFixed(2)} s" style="max-width:260px;aspect-ratio:16/9;object-fit:cover;">`
        : '';
      slots.push(`
        <div class="ls-ix-vt-thumb is-peak" style="grid-column:1 / -1;">
          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
            ${idealMedia}
            <div>
              <strong>Calibrated Peak Reference · t = ${peakTimeSec.toFixed(2)} s (±${Math.round(toleranceSec * 1000)} ms)</strong>
              <p style="margin:4px 0 0;font-size:13px;color:var(--ls-ink-stage-muted,#B0A99C);">${escHtml(cfg.idealNote || 'Compare your captured frames against the calibrated peak window above.')}</p>
            </div>
          </div>
        </div>
      `);
    }
    stripEl.innerHTML = slots.join('');
    statusEl.textContent = `${captures.length} / ${maxCaptures} captures`;
    captureBtn.disabled = captures.length >= maxCaptures;
    idealBtn.disabled = captures.length === 0;
  }

  function captureMoment() {
    if (captures.length >= maxCaptures) return null;
    renderFrame();
    const res = scoreTimingCapture(currentSec, peakTimeSec, toleranceSec);
    let dataUrl = '';
    try {
      dataUrl = canvas.toDataURL('image/png');
    } catch (err) {
      logDiagnostic('CANVAS_CAPTURE_ERROR', 'LS-I7', err?.message || String(err));
    }
    const entry = { ...res, dataUrl };
    captures.push(entry);
    renderStrip();

    const best = captures.reduce((acc, c) => (c.score > acc.score ? c : acc), captures[0]);
    feedbackEl.hidden = false;
    feedbackEl.innerHTML = `<strong>Capture ${captures.length} (${res.score}% · ${res.direction}):</strong> t = ${res.capturedSec.toFixed(2)} s vs calibrated peak ${peakTimeSec.toFixed(2)} s (${res.deltaMs >= 0 ? '+' : '−'}${res.absDeltaMs} ms). Best score: ${best.score}%.`;

    if (captures.length >= maxCaptures && typeof cfg.onComplete === 'function') {
      cfg.onComplete({ captures: [...captures], bestScore: best.score, passed: best.passed });
    }
    return entry;
  }

  slowBtn.addEventListener('click', () => {
    practiceSlow = !practiceSlow;
    slowBtn.setAttribute('aria-pressed', String(practiceSlow));
    speedEl.textContent = practiceSlow ? 'Speed: 0.5× (Practice)' : 'Speed: 1.0×';
    if (videoEl) videoEl.playbackRate = practiceSlow ? 0.5 : 1.0;
  }, { signal });

  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    if (videoEl && videoReady) {
      if (paused) videoEl.pause();
      else {
        const p = videoEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err) => logDiagnostic('VIDEO_RESUME_WARN', 'LS-I7', err?.message || String(err)));
        }
      }
    }
  }, { signal });

  captureBtn.addEventListener('click', captureMoment, { signal });

  idealBtn.addEventListener('click', () => {
    showIdeal = !showIdeal;
    idealBtn.setAttribute('aria-pressed', String(showIdeal));
    renderStrip();
  }, { signal });

  resetBtn.addEventListener('click', () => api.reset(), { signal });

  viewportEl.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      captureMoment();
    }
  }, { signal });

  function tick(ts) {
    if (destroyed) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (!paused && !videoReady) {
      const rate = practiceSlow ? 0.5 : 1.0;
      currentSec = (currentSec + dt * rate) % durationSec;
    }
    renderFrame();
    rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(tick) : null;
  }

  renderStrip();
  renderFrame();
  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tick);
  }

  if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
    ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
  }

  const api = {
    el: shell,
    capture: captureMoment,
    getState() {
      return {
        currentSec,
        peakTimeSec,
        toleranceSec,
        practiceSlow,
        paused,
        captures: captures.map(({ dataUrl: _omit, ...rest }) => rest),
      };
    },
    reset() {
      captures = [];
      showIdeal = false;
      currentSec = 0;
      if (videoEl && videoReady) {
        try { videoEl.currentTime = 0; } catch (err) {
          logDiagnostic('VIDEO_RESET_WARN', 'LS-I7', err?.message || String(err));
        }
      }
      idealBtn.setAttribute('aria-pressed', 'false');
      feedbackEl.hidden = true;
      renderStrip();
      renderFrame();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (videoEl) {
        try { videoEl.pause(); } catch (err) {
          logDiagnostic('VIDEO_PAUSE_ERROR', 'LS-I7', err?.message || String(err));
        }
        videoEl.removeAttribute('src');
        try { videoEl.load(); } catch (err) {
          logDiagnostic('VIDEO_TEARDOWN_ERROR', 'LS-I7', err?.message || String(err));
        }
        videoEl = null;
      }
      container.innerHTML = '';
    },
  };

  return api;
}

// ============================================================================
// 3. ENGINE B · mountVideoScrubCompare(container, cfg, ctx)
// ============================================================================

function drawProceduralTraversalFrame(ctx, w, h, posNorm, zoomFactor, showCropProof) {
  ctx.save();
  ctx.fillStyle = '#141311';
  ctx.fillRect(0, 0, w, h);

  // Perspective scale changes ONLY with posNorm (near vs far foreground/background ratio)
  const nearSize = 180 - posNorm * 115;
  const farSize = 46 + posNorm * 92;

  const drawScene = (scale) => {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);
    ctx.translate(-w / 2, -h / 2);

    // Horizon & perspective corridor lines
    ctx.strokeStyle = 'rgba(236, 230, 218, 0.22)';
    ctx.lineWidth = 1.2 / scale;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.55);
    ctx.lineTo(w, h * 0.55);
    ctx.stroke();

    // Far reference landmark
    ctx.fillStyle = '#524E46';
    ctx.fillRect(w * 0.5 - farSize * 0.7, h * 0.55 - farSize, farSize * 1.4, farSize);
    ctx.strokeStyle = '#ECE6DA';
    ctx.strokeRect(w * 0.5 - farSize * 0.7, h * 0.55 - farSize, farSize * 1.4, farSize);

    // Foreground landmark offset slightly left
    ctx.fillStyle = '#C98A2E';
    ctx.fillRect(w * 0.42 - nearSize * 0.12, h * 0.55 - nearSize * 0.75, nearSize * 0.24, nearSize);

    ctx.restore();
  };

  if (showCropProof) {
    drawScene(1);
    const crop = computeScrubAndCrop(posNorm, zoomFactor);
    const bx = crop.cropXNorm * w;
    const by = crop.cropYNorm * h;
    const bw = crop.cropWidthNorm * w;
    const bh = crop.cropHeightNorm * h;
    ctx.fillStyle = 'rgba(17, 17, 16, 0.62)';
    ctx.fillRect(0, 0, w, by);
    ctx.fillRect(0, by + bh, w, h - (by + bh));
    ctx.fillRect(0, by, bx, bh);
    ctx.fillRect(bx + bw, by, w - (bx + bw), bh);
    ctx.strokeStyle = '#E4A545';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
  } else {
    drawScene(zoomFactor);
  }
  ctx.restore();
}

/**
 * Mount `LS-I7b` All-Intra Video Scrub & Viewport Crop Comparison Lab.
 * @param {HTMLElement} container
 * @param {object} [cfg]
 * @param {object} [ctx]
 * @returns {{ el: HTMLElement, getState: () => object, reset: () => void, destroy: () => void }}
 */
export function mountVideoScrubCompare(container, cfg = {}, ctx = {}) {
  if (!container) {
    throw new Error('mountVideoScrubCompare requires a DOM container element.');
  }
  ensureStyles();

  const uid = `ls-sc-${++vtSeq}`;
  const ac = new AbortController();
  const { signal } = ac;

  const title = cfg.title || 'Spatial Traversal Scrub & Viewport Crop Comparison';
  const plateNo = cfg.plateNo || 'PLATE · LS-I7';
  const trackLabel = cfg.trackLabel || 'Track position';
  const zoomLabel = cfg.zoomLabel || 'Viewport zoom';
  const minPosValue = Number(cfg.minPosValue ?? 0);
  const maxPosValue = Number(cfg.maxPosValue ?? 10);
  const posUnit = cfg.posUnit ?? 'm';
  const timeMinSec = Number(cfg.timeMinSec ?? 0.05);
  const timeMaxSec = Number(cfg.timeMaxSec ?? 5.9);
  const zoomLevels = Array.isArray(cfg.zoomLevels) && cfg.zoomLevels.length
    ? cfg.zoomLevels.map(Number)
    : [1, 1.25, 1.75, 2.5, 3.5];

  const missions = Array.isArray(cfg.missions) && cfg.missions.length
    ? cfg.missions
    : [
        {
          id: 'far-tight',
          label: 'Mission 1 · Far compressed',
          brief: 'Scrub farther along the track to compress foreground/background scale, then crop tighter with viewport zoom.',
          targetPosNorm: 0.78,
          targetZoomFactor: zoomLevels[Math.min(3, zoomLevels.length - 1)],
          startPosNorm: 0.15,
          startZoomFactor: zoomLevels[0],
        },
        {
          id: 'near-wide',
          label: 'Mission 2 · Near wide',
          brief: 'Scrub close to the foreground station and widen the viewport crop to match the target plate.',
          targetPosNorm: 0.12,
          targetZoomFactor: zoomLevels[0],
          startPosNorm: 0.82,
          startZoomFactor: zoomLevels[Math.min(3, zoomLevels.length - 1)],
        },
      ];

  const videoUrl = resolveAsset(cfg.videoSrc, ctx);
  const CANVAS_W = 640;
  const CANVAS_H = 360;
  const TRACK_X0 = 36;
  const TRACK_X1 = 384;
  const TRACK_Y = 52;

  let activeMissionIdx = clamp(Number(cfg.missionIndex ?? 0), 0, missions.length - 1);
  let posNorm = missions[activeMissionIdx].startPosNorm ?? 0.2;
  let zoomFactor = missions[activeMissionIdx].startZoomFactor ?? zoomLevels[0];
  let showCropProof = false;
  let revealedTarget = false;
  let draggingTrack = false;
  let matchedIds = new Set();
  let liveVideoReady = false;
  let refVideoReady = false;
  let destroyed = false;

  container.innerHTML = `
    <section class="ls-ix-vt-shell" id="${uid}" aria-label="${escHtml(title)}">
      <header class="ls-ix-vt-head">
        <div class="ls-ix-vt-head-left">
          <span class="ls-ix-vt-plate-no">${escHtml(plateNo)}</span>
          <h3 class="ls-ix-vt-title">${escHtml(title)}</h3>
        </div>
        <div class="ls-ix-sc-chips" role="group" aria-label="Select mission" data-sc-missions>
          ${missions.map((m, idx) => `
            <button type="button" class="ls-ix-sc-chip" data-sc-mission="${idx}" aria-pressed="${idx === activeMissionIdx}">${escHtml(m.label || `Mission ${idx + 1}`)}</button>
          `).join('')}
        </div>
      </header>

      <div class="ls-ix-vt-prompt" data-sc-prompt></div>

      <div class="ls-ix-sc-split">
        <div class="ls-ix-sc-pane">
          <div class="ls-ix-sc-pane-head">
            <strong>Target reference plate</strong>
            <span data-sc-target-meta>Match by eye</span>
          </div>
          <div class="ls-ix-sc-frame">
            <canvas class="ls-ix-vt-canvas" width="${CANVAS_W}" height="${CANVAS_H}" data-sc-target-canvas></canvas>
          </div>
        </div>
        <div class="ls-ix-sc-pane">
          <div class="ls-ix-sc-pane-head">
            <strong>Live viewport</strong>
            <span data-sc-live-meta></span>
          </div>
          <div class="ls-ix-sc-frame is-live">
            <canvas class="ls-ix-vt-canvas" width="${CANVAS_W}" height="${CANVAS_H}" data-sc-live-canvas></canvas>
          </div>
        </div>
      </div>

      <div class="ls-ix-sc-proof-band">
        <div class="ls-ix-sc-metrics">
          <div class="ls-ix-sc-metric">
            <span class="ls-ix-sc-metric-lbl">${escHtml(trackLabel)}</span>
            <span class="ls-ix-sc-metric-val" data-sc-val-pos></span>
          </div>
          <div class="ls-ix-sc-metric">
            <span class="ls-ix-sc-metric-lbl">${escHtml(zoomLabel)}</span>
            <span class="ls-ix-sc-metric-val" data-sc-val-zoom></span>
          </div>
          <div class="ls-ix-sc-metric">
            <span class="ls-ix-sc-metric-lbl">Visible frame</span>
            <span class="ls-ix-sc-metric-val" data-sc-val-area></span>
          </div>
        </div>
        <svg class="ls-ix-sc-track-svg" viewBox="0 0 420 96" role="group" aria-label="2D overhead traversal track" data-sc-track></svg>
      </div>

      <div class="ls-ix-sc-zoom-row">
        <span class="ls-ix-vt-status">${escHtml(zoomLabel)} (pure central viewport crop)</span>
        <div class="ls-ix-sc-chips" role="group" aria-label="${escHtml(zoomLabel)}" data-sc-zooms>
          ${zoomLevels.map((z) => `
            <button type="button" class="ls-ix-sc-chip" data-sc-zoom="${z}" aria-pressed="${z === zoomFactor}">${z}×</button>
          `).join('')}
        </div>
      </div>

      <div class="ls-ix-vt-feedback" data-sc-feedback hidden aria-live="polite"></div>

      <footer class="ls-ix-vt-rack">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="ls-ix-vt-btn is-primary" data-sc-check>Check Match</button>
          <button type="button" class="ls-ix-vt-btn" data-sc-proof aria-pressed="false">Show Crop Box</button>
          <button type="button" class="ls-ix-vt-btn" data-sc-reset>Reset</button>
        </div>
        <span class="ls-ix-vt-status" data-sc-progress></span>
      </footer>
    </section>
  `;

  const shell = container.querySelector(`#${uid}`);
  const promptEl = shell.querySelector('[data-sc-prompt]');
  const targetMetaEl = shell.querySelector('[data-sc-target-meta]');
  const liveMetaEl = shell.querySelector('[data-sc-live-meta]');
  const targetCanvas = shell.querySelector('[data-sc-target-canvas]');
  const targetCtx = targetCanvas.getContext('2d');
  const liveCanvas = shell.querySelector('[data-sc-live-canvas]');
  const liveCtx = liveCanvas.getContext('2d');
  const valPosEl = shell.querySelector('[data-sc-val-pos]');
  const valZoomEl = shell.querySelector('[data-sc-val-zoom]');
  const valAreaEl = shell.querySelector('[data-sc-val-area]');
  const trackSvg = shell.querySelector('[data-sc-track]');
  const feedbackEl = shell.querySelector('[data-sc-feedback]');
  const progressEl = shell.querySelector('[data-sc-progress]');
  const checkBtn = shell.querySelector('[data-sc-check]');
  const proofBtn = shell.querySelector('[data-sc-proof]');
  const resetBtn = shell.querySelector('[data-sc-reset]');

  let liveVideo = null;
  let refVideo = null;
  if (videoUrl && typeof document !== 'undefined') {
    const makeVid = () => {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous';
      v.muted = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.src = videoUrl;
      return v;
    };
    liveVideo = makeVid();
    refVideo = makeVid();
    liveVideo.addEventListener('loadeddata', () => {
      if (destroyed) return;
      liveVideoReady = true;
      seekAndRenderLive();
    }, { signal });
    liveVideo.addEventListener('seeked', () => {
      if (!destroyed) renderCanvases();
    }, { signal });
    refVideo.addEventListener('loadeddata', () => {
      if (destroyed) return;
      refVideoReady = true;
      seekRefVideo();
    }, { signal });
    refVideo.addEventListener('seeked', () => {
      if (!destroyed) renderCanvases();
    }, { signal });
  }

  const currentMission = () => missions[activeMissionIdx] || missions[0];
  const formatPosVal = (norm) => `${(minPosValue + norm * (maxPosValue - minPosValue)).toFixed(1)} ${posUnit}`.trim();

  function seekVideo(v, sec) {
    if (!v || v.readyState < 1) return;
    const dur = Number.isFinite(v.duration) && v.duration > 0.1 ? v.duration : timeMaxSec;
    const target = clamp(sec, 0.01, Math.max(0.05, dur - 0.04));
    if (Math.abs((v.currentTime || 0) - target) < 0.01) return;
    try {
      v.currentTime = target;
    } catch (err) {
      logDiagnostic('VIDEO_SEEK_ERROR', 'LS-I7', err?.message || String(err));
    }
  }

  function seekRefVideo() {
    const m = currentMission();
    const res = computeScrubAndCrop(m.targetPosNorm, m.targetZoomFactor, { timeMinSec, timeMaxSec });
    if (refVideoReady) seekVideo(refVideo, res.videoTimeSec);
    renderCanvases();
  }

  function seekAndRenderLive() {
    const res = computeScrubAndCrop(posNorm, zoomFactor, { timeMinSec, timeMaxSec });
    if (liveVideoReady) seekVideo(liveVideo, res.videoTimeSec);
    renderCanvases();
  }

  function drawCroppedVideo(ctx2d, video, crop, showBox) {
    const sw = video.videoWidth || CANVAS_W;
    const sh = video.videoHeight || CANVAS_H;
    ctx2d.fillStyle = '#111110';
    ctx2d.fillRect(0, 0, CANVAS_W, CANVAS_H);
    if (showBox) {
      ctx2d.drawImage(video, 0, 0, sw, sh, 0, 0, CANVAS_W, CANVAS_H);
      const bx = crop.cropXNorm * CANVAS_W;
      const by = crop.cropYNorm * CANVAS_H;
      const bw = crop.cropWidthNorm * CANVAS_W;
      const bh = crop.cropHeightNorm * CANVAS_H;
      ctx2d.fillStyle = 'rgba(17, 17, 16, 0.6)';
      ctx2d.fillRect(0, 0, CANVAS_W, by);
      ctx2d.fillRect(0, by + bh, CANVAS_W, CANVAS_H - (by + bh));
      ctx2d.fillRect(0, by, bx, bh);
      ctx2d.fillRect(bx + bw, by, CANVAS_W - (bx + bw), bh);
      ctx2d.strokeStyle = '#E4A545';
      ctx2d.lineWidth = 2;
      ctx2d.strokeRect(bx, by, bw, bh);
    } else {
      ctx2d.drawImage(
        video,
        crop.cropXNorm * sw,
        crop.cropYNorm * sh,
        crop.cropWidthNorm * sw,
        crop.cropHeightNorm * sh,
        0,
        0,
        CANVAS_W,
        CANVAS_H
      );
    }
  }

  function renderCanvases() {
    const m = currentMission();
    const liveCrop = computeScrubAndCrop(posNorm, zoomFactor, { timeMinSec, timeMaxSec });
    const targetCrop = computeScrubAndCrop(m.targetPosNorm, m.targetZoomFactor, { timeMinSec, timeMaxSec });

    if (refVideoReady && refVideo && refVideo.readyState >= 2) {
      drawCroppedVideo(targetCtx, refVideo, targetCrop, false);
    } else if (targetCtx) {
      drawProceduralTraversalFrame(targetCtx, CANVAS_W, CANVAS_H, m.targetPosNorm, m.targetZoomFactor, false);
    }

    if (liveVideoReady && liveVideo && liveVideo.readyState >= 2) {
      drawCroppedVideo(liveCtx, liveVideo, liveCrop, showCropProof);
    } else if (liveCtx) {
      drawProceduralTraversalFrame(liveCtx, CANVAS_W, CANVAS_H, posNorm, zoomFactor, showCropProof);
    }
  }

  function renderTrackAndMeta() {
    const m = currentMission();
    const liveCrop = computeScrubAndCrop(posNorm, zoomFactor, { timeMinSec, timeMaxSec });
    const hx = TRACK_X0 + posNorm * (TRACK_X1 - TRACK_X0);

    promptEl.textContent = m.brief || '';
    targetMetaEl.textContent = revealedTarget
      ? `${formatPosVal(m.targetPosNorm)} · ${m.targetZoomFactor}×`
      : 'Station hidden · Match by eye';
    liveMetaEl.textContent = `${formatPosVal(posNorm)} · ${zoomFactor}×`;
    valPosEl.textContent = formatPosVal(posNorm);
    valZoomEl.textContent = `${zoomFactor}×`;
    valAreaEl.textContent = `${Math.round(liveCrop.visibleAreaFraction * 100)}%`;
    progressEl.textContent = `Missions matched ${matchedIds.size} / ${missions.length}`;

    shell.querySelectorAll('[data-sc-mission]').forEach((b, idx) => {
      b.setAttribute('aria-pressed', String(idx === activeMissionIdx));
    });
    shell.querySelectorAll('[data-sc-zoom]').forEach((b) => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.scZoom) === zoomFactor));
    });
    proofBtn.setAttribute('aria-pressed', String(showCropProof));

    trackSvg.innerHTML = `
      <line x1="${TRACK_X0}" y1="${TRACK_Y}" x2="${TRACK_X1}" y2="${TRACK_Y}" stroke="var(--ls-diagram-vellum-accent, #8C4A06)" stroke-width="2.2"/>
      <line x1="${TRACK_X0}" y1="${TRACK_Y - 7}" x2="${TRACK_X0}" y2="${TRACK_Y + 7}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.4"/>
      <line x1="${(TRACK_X0 + TRACK_X1) / 2}" y1="${TRACK_Y - 5}" x2="${(TRACK_X0 + TRACK_X1) / 2}" y2="${TRACK_Y + 5}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1"/>
      <line x1="${TRACK_X1}" y1="${TRACK_Y - 7}" x2="${TRACK_X1}" y2="${TRACK_Y + 7}" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.4"/>
      <rect x="${TRACK_X0 - 12}" y="${TRACK_Y - 22}" width="${TRACK_X1 - TRACK_X0 + 24}" height="44" fill="transparent" data-sc-track-hit/>
      <g class="ls-dm-handle${draggingTrack ? ' is-dragging' : ''}" data-dm-handle="track" tabindex="0" role="slider"
        aria-label="${escHtml(trackLabel)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(posNorm * 100)}"
        aria-valuetext="${escHtml(formatPosVal(posNorm))}">
        <circle cx="${hx.toFixed(1)}" cy="${TRACK_Y}" r="22" fill="transparent"/>
        <circle cx="${hx.toFixed(1)}" cy="${TRACK_Y}" r="9" fill="var(--ls-accent-highlight, #E4A545)" stroke="var(--ls-diagram-vellum-ink, #191816)" stroke-width="1.5"/>
        <circle cx="${hx.toFixed(1)}" cy="${TRACK_Y}" r="2.5" fill="var(--ls-diagram-vellum-ink, #191816)"/>
      </g>
      <text x="${TRACK_X0}" y="22" font-family="var(--ls-font-mono, monospace)" font-size="12" font-weight="700" fill="var(--ls-diagram-vellum-accent, #8C4A06)">Drag track handle · ${escHtml(formatPosVal(posNorm))}</text>
      <text x="${TRACK_X0}" y="84" font-family="var(--ls-font-mono, monospace)" font-size="12" fill="var(--ls-ink-paper-2, #524E46)">${escHtml(formatPosVal(0))}</text>
      <text x="${TRACK_X1}" y="84" text-anchor="end" font-family="var(--ls-font-mono, monospace)" font-size="12" fill="var(--ls-ink-paper-2, #524E46)">${escHtml(formatPosVal(1))}</text>
    `;
  }

  function loadMission(idx) {
    activeMissionIdx = clamp(idx, 0, missions.length - 1);
    const m = currentMission();
    posNorm = m.startPosNorm ?? 0.2;
    zoomFactor = m.startZoomFactor ?? zoomLevels[0];
    showCropProof = false;
    revealedTarget = false;
    feedbackEl.hidden = true;
    renderTrackAndMeta();
    seekRefVideo();
    seekAndRenderLive();
  }

  function checkMatch() {
    const m = currentMission();
    const posErr = Math.abs(posNorm - m.targetPosNorm);
    const zoomErr = Math.abs(zoomFactor - m.targetZoomFactor);
    const customCheck = typeof m.check === 'function' ? Boolean(m.check({ posNorm, zoomFactor })) : null;
    const passed = customCheck !== null ? customCheck : (posErr <= 0.12 && zoomErr <= 0.55);
    const score = Math.round(clamp(100 - posErr * 180 - zoomErr * 28, 0, 100));
    revealedTarget = true;
    if (passed) matchedIds.add(m.id || activeMissionIdx);
    feedbackEl.hidden = false;
    feedbackEl.innerHTML = `<strong>${passed ? 'Matched' : 'Adjust station'} (${score}%):</strong> Your station is ${escHtml(formatPosVal(posNorm))} at ${zoomFactor}× vs target ${escHtml(formatPosVal(m.targetPosNorm))} at ${m.targetZoomFactor}×.`;
    renderTrackAndMeta();
    renderCanvases();
    if (typeof cfg.onComplete === 'function') {
      cfg.onComplete({ missionId: m.id, posNorm, zoomFactor, score, passed, matchedCount: matchedIds.size });
    }
    return { score, passed, posNorm, zoomFactor };
  }

  shell.addEventListener('click', (e) => {
    const mBtn = e.target.closest('[data-sc-mission]');
    if (mBtn) {
      loadMission(Number(mBtn.dataset.scMission));
      return;
    }
    const zBtn = e.target.closest('[data-sc-zoom]');
    if (zBtn) {
      zoomFactor = Number(zBtn.dataset.scZoom);
      renderTrackAndMeta();
      renderCanvases();
    }
  }, { signal });

  trackSvg.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('[data-dm-handle="track"], [data-sc-track-hit]')) return;
    draggingTrack = true;
    const pt = clientToSvgPoint(trackSvg, e.clientX, e.clientY, 420, 96);
    posNorm = clamp((pt.x - TRACK_X0) / (TRACK_X1 - TRACK_X0), 0, 1);
    try { trackSvg.setPointerCapture(e.pointerId); } catch (err) {
      logDiagnostic('POINTER_CAPTURE_WARN', 'LS-I7', err?.message || String(err));
    }
    e.preventDefault();
    renderTrackAndMeta();
    seekAndRenderLive();
  }, { signal });

  trackSvg.addEventListener('pointermove', (e) => {
    if (!draggingTrack) return;
    const pt = clientToSvgPoint(trackSvg, e.clientX, e.clientY, 420, 96);
    posNorm = clamp((pt.x - TRACK_X0) / (TRACK_X1 - TRACK_X0), 0, 1);
    renderTrackAndMeta();
    seekAndRenderLive();
  }, { signal });

  const stopTrackDrag = () => {
    if (!draggingTrack) return;
    draggingTrack = false;
    renderTrackAndMeta();
  };
  trackSvg.addEventListener('pointerup', stopTrackDrag, { signal });
  trackSvg.addEventListener('pointercancel', stopTrackDrag, { signal });

  trackSvg.addEventListener('keydown', (e) => {
    if (!e.target.closest('[data-dm-handle="track"]')) return;
    const step = e.shiftKey ? 0.1 : 0.025;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') posNorm = clamp(posNorm + step, 0, 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') posNorm = clamp(posNorm - step, 0, 1);
    else if (e.key === 'Home') posNorm = 0;
    else if (e.key === 'End') posNorm = 1;
    else return;
    e.preventDefault();
    e.stopPropagation();
    renderTrackAndMeta();
    seekAndRenderLive();
    trackSvg.querySelector('[data-dm-handle="track"]')?.focus?.();
  }, { signal });

  checkBtn.addEventListener('click', checkMatch, { signal });
  proofBtn.addEventListener('click', () => {
    showCropProof = !showCropProof;
    renderTrackAndMeta();
    renderCanvases();
  }, { signal });
  resetBtn.addEventListener('click', () => api.reset(), { signal });

  loadMission(activeMissionIdx);

  if (ctx?.signal && typeof ctx.signal.addEventListener === 'function') {
    ctx.signal.addEventListener('abort', () => api.destroy(), { once: true });
  }

  const api = {
    el: shell,
    checkMatch,
    getState() {
      return {
        missionIndex: activeMissionIdx,
        posNorm,
        zoomFactor,
        showCropProof,
        matchedIds: [...matchedIds],
        computed: computeScrubAndCrop(posNorm, zoomFactor, { timeMinSec, timeMaxSec }),
      };
    },
    reset() {
      loadMission(activeMissionIdx);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      for (const v of [liveVideo, refVideo]) {
        if (!v) continue;
        try { v.pause(); } catch (err) {
          logDiagnostic('VIDEO_PAUSE_ERROR', 'LS-I7', err?.message || String(err));
        }
        v.removeAttribute('src');
        try { v.load(); } catch (err) {
          logDiagnostic('VIDEO_TEARDOWN_ERROR', 'LS-I7', err?.message || String(err));
        }
      }
      liveVideo = null;
      refVideo = null;
      container.innerHTML = '';
    },
  };

  return api;
}
