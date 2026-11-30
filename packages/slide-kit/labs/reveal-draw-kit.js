/**
 * Lesson Studio · Tactile Reveal & Prediction Sketch Kit (packages/slide-kit/labs/reveal-draw-kit.js)
 *
 * Implements generalized interactive slide labs:
 *   LS-I1  mountTactileReveal — Prediction-gated canvas mask reveal ('mask-wipe' | 'scratch-plate' | 'evidence-budget')
 *   LS-I2  mountDrawPredict   — Freehand "You Draw It" curve prediction & geometric plate overlay sketching
 *
 * Pure zero-dependency browser ESM. Styled exclusively via `--ls-*` tokens inside `@layer ls.kit`.
 */

import { typesetMathInElement } from '../math-format.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'ls-ix-reveal-draw-styles';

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

function svgEl(tag, attrs = {}, text = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  if (text !== null) el.textContent = String(text);
  return el;
}

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str) {
  let h = 2166136261;
  const s = String(str ?? 'ls-ix');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function readToken(el, prop, fallback) {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return fallback;
  const val = window.getComputedStyle(el || document.documentElement).getPropertyValue(prop).trim();
  return val || fallback;
}

function typeset(el, ctx = null) {
  if (!el) return;
  try {
    typesetMathInElement(el);
  } catch (err) {
    reportDiagnostic('KATEX_TYPESET_ERR', 'reveal-draw-kit', err, ctx);
  }
}

function ensureRevealDrawStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
@layer ls.kit {
  .ls-ix-rd-shell {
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
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    overflow: hidden;
  }
  .ls-ix-rd-shell.is-stage {
    border-color: rgba(236, 230, 218, 0.2);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-rd-head {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 10px 18px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-head {
    border-bottom-color: rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-rd-head-left {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .ls-ix-rd-plate-no {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-plate-no {
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-rd-title {
    margin: 0;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 17px;
    font-weight: 720;
    line-height: 1.25;
    text-wrap: balance;
  }
  .ls-ix-rd-status {
    display: flex;
    align-items: center;
    gap: 10px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-rd-readout {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-rd-readout b {
    color: var(--ls-ink-paper, #191816);
    font-weight: 700;
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-readout {
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-readout b {
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-rd-prompt {
    flex: 0 0 auto;
    padding: 10px 18px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    font-size: 14px;
    line-height: 1.48;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-prompt {
    border-bottom-color: rgba(236, 230, 218, 0.14);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-rd-grid {
    flex: 1 1 0;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.45fr) minmax(240px, 1fr);
    grid-template-rows: minmax(0, 1fr);
    align-items: stretch;
    overflow: hidden;
  }
  @media (max-width: 820px) {
    .ls-ix-rd-grid {
      grid-template-columns: 1fr;
      grid-template-rows: auto minmax(0, 1fr);
    }
  }
  .ls-ix-rd-stage {
    min-height: 0;
    overflow: hidden;
    padding: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ls-surface-stage-mat, #232220);
  }
  .ls-ix-rd-frame {
    position: relative;
    width: 100%;
    max-width: 720px;
    max-height: 100%;
    aspect-ratio: 3 / 2;
    background: var(--ls-surface-stage, #111110);
    border: 1px solid rgba(236, 230, 218, 0.22);
    overflow: hidden;
    user-select: none;
  }
  .ls-ix-rd-img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
  }
  .ls-ix-rd-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    cursor: crosshair;
    z-index: 2;
  }
  .ls-ix-rd-canvas.is-locked {
    cursor: not-allowed;
  }
  .ls-ix-rd-canvas:focus-visible {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: -2px;
  }
  .ls-ix-rd-kb-reticle {
    display: none;
    position: absolute;
    z-index: 3;
    pointer-events: none;
    border: 1.5px solid var(--ls-accent-highlight, #E4A545);
    border-radius: 50%;
    transform: translate(-50%, -50%);
    box-shadow: 0 0 0 1px rgba(17, 17, 16, 0.78);
  }
  .ls-ix-rd-kb-reticle.is-on { display: block; }
  .ls-ix-rd-pins {
    position: absolute;
    inset: 0;
    z-index: 4;
    pointer-events: none;
  }
  .ls-ix-rd-pin {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2px solid var(--ls-surface-stage, #111110);
    background: var(--ls-accent-secondary, #1E63B0);
    color: var(--ls-surface-paper, #F6F6F3);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    pointer-events: auto;
    padding: 0;
  }
  .ls-ix-rd-pin.is-verified {
    background: var(--ls-semantic-ok-paper, #1F5E32);
    color: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-rd-pin.is-highlight {
    background: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-rd-pin.is-active-pin,
  .ls-ix-rd-pin:focus-visible {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: 2px;
  }
  .ls-ix-rd-lock {
    position: absolute;
    inset: 0 0 auto 0;
    z-index: 5;
    display: flex;
    justify-content: center;
    padding: 10px 12px 0;
    pointer-events: none;
  }
  .ls-ix-rd-lock.is-hidden { display: none; }
  .ls-ix-rd-lock-badge {
    max-width: calc(100% - 8px);
    padding: 7px 13px;
    border: 1px solid var(--ls-accent-highlight, #E4A545);
    border-radius: var(--ls-radius-sharp, 2px);
    background: rgba(17, 17, 16, 0.92);
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 650;
    line-height: 1.35;
    text-align: center;
    text-wrap: balance;
  }
  .ls-ix-rd-lock-dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 8px;
    vertical-align: 1px;
    background: var(--ls-accent-highlight, #E4A545);
    border-radius: 1px;
  }
  .ls-ix-rd-side {
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    border-left: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-side {
    border-left-color: rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  @media (max-width: 820px) {
    .ls-ix-rd-side {
      border-left: 0;
      border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    }
    .ls-ix-rd-shell.is-stage .ls-ix-rd-side {
      border-top-color: rgba(236, 230, 218, 0.16);
    }
  }
  .ls-ix-rd-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .ls-ix-rd-step-label {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 720;
    letter-spacing: 0.03em;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-step-label {
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-rd-opt-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ls-ix-rd-opt {
    appearance: none;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: transparent;
    color: inherit;
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 13.5px;
    line-height: 1.4;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.16s ease, background-color 0.16s ease;
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-opt {
    border-color: rgba(236, 230, 218, 0.22);
  }
  .ls-ix-rd-opt:hover:not(:disabled) {
    border-color: var(--ls-accent-primary, #C41E25);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-opt:hover:not(:disabled) {
    border-color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-rd-opt:focus-visible {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: 2px;
  }
  .ls-ix-rd-opt.is-picked {
    border-color: var(--ls-accent-secondary, #1E63B0);
    background: rgba(30, 99, 176, 0.08);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-opt.is-picked {
    border-color: var(--ls-accent-highlight, #E4A545);
    background: rgba(228, 165, 69, 0.14);
  }
  .ls-ix-rd-opt.is-right {
    border-color: var(--ls-semantic-ok-paper, #1F5E32);
    background: rgba(31, 94, 50, 0.1);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-opt.is-right {
    border-color: var(--ls-semantic-ok-stage, #7BD389);
    background: rgba(123, 211, 137, 0.14);
  }
  .ls-ix-rd-opt.is-wrong {
    border-color: var(--ls-semantic-no-paper, #A12328);
    background: rgba(161, 35, 40, 0.1);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-opt.is-wrong {
    border-color: var(--ls-semantic-no-stage, #E47966);
    background: rgba(228, 121, 102, 0.15);
  }
  .ls-ix-rd-opt-key {
    flex: none;
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid currentColor;
    border-radius: var(--ls-radius-sharp, 2px);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
  }
  .ls-ix-rd-meter {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ls-ix-rd-meter-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 660;
  }
  .ls-ix-rd-meter-num {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-meter-num {
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-rd-bar {
    width: 100%;
    height: 8px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper-2, #EAEAE5);
    overflow: hidden;
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-bar {
    border-color: rgba(236, 230, 218, 0.22);
    background: var(--ls-surface-stage, #111110);
  }
  .ls-ix-rd-bar-fill {
    height: 100%;
    background: var(--ls-accent-secondary, #1E63B0);
    transition: width 0.14s ease, background-color 0.2s ease;
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-bar-fill,
  .ls-ix-rd-bar-fill.is-highlight {
    background: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-rd-bar-fill.is-warn {
    background: var(--ls-semantic-no-paper, #A12328);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-bar-fill.is-warn {
    background: var(--ls-semantic-no-stage, #E47966);
  }
  .ls-ix-rd-bar-fill.is-done {
    background: var(--ls-semantic-ok-paper, #1F5E32);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-bar-fill.is-done {
    background: var(--ls-semantic-ok-stage, #7BD389);
  }
  .ls-ix-rd-note {
    margin: 2px 0 0;
    font-size: 13px;
    line-height: 1.45;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-note {
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-rd-targets {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-targets {
    border-top-color: rgba(236, 230, 218, 0.16);
  }
  .ls-ix-rd-targets-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12px;
    font-weight: 720;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-targets-head {
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-rd-targets-count {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-variant-numeric: tabular-nums;
  }
  .ls-ix-rd-pin-detail {
    font-size: 13.5px;
    line-height: 1.48;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-pin-detail {
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-rd-pin-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .ls-ix-rd-pin-title {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13.5px;
    font-weight: 740;
  }
  .ls-ix-rd-feedback {
    flex: 0 0 auto;
    padding: 10px 18px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
    color: var(--ls-ink-paper, #191816);
    font-size: 14px;
    line-height: 1.48;
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-feedback {
    border-top-color: rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-rd-feedback.is-warn {
    border-top-color: var(--ls-semantic-no-paper, #A12328);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-feedback.is-warn {
    border-top-color: var(--ls-semantic-no-stage, #E47966);
  }
  .ls-ix-rd-specimen {
    flex: 0 0 auto;
    padding: 8px 18px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    font-size: 12.5px;
    line-height: 1.42;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-specimen {
    border-top-color: rgba(236, 230, 218, 0.14);
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-rd-specimen-badge {
    display: inline-block;
    margin-right: 8px;
    padding: 1px 6px;
    border: 1px solid currentColor;
    border-radius: var(--ls-radius-sharp, 2px);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
  }
  .ls-ix-rd-specimen-note {
    margin: 4px 0 0;
  }
  .ls-ix-rd-rack {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 14px;
    padding: 9px 18px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-rack {
    border-top-color: rgba(236, 230, 218, 0.16);
    background: var(--ls-surface-stage-hi, #1D1B18);
  }
  .ls-ix-rd-rack-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .ls-ix-rd-btn {
    appearance: none;
    min-height: 36px;
    padding: 6px 14px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: transparent;
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 660;
    cursor: pointer;
    transition: border-color 0.16s ease, background-color 0.16s ease;
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-btn {
    border-color: rgba(236, 230, 218, 0.28);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-rd-btn.is-primary {
    border-color: var(--ls-surface-stage, #111110);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-btn.is-primary {
    border-color: var(--ls-accent-highlight, #E4A545);
    background: var(--ls-accent-highlight, #E4A545);
    color: var(--ls-surface-stage, #111110);
  }
  .ls-ix-rd-btn:disabled {
    opacity: 1;
    border-style: dashed;
    border-color: var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
    color: var(--ls-ink-paper-2, #524E46);
    cursor: not-allowed;
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-btn:disabled {
    opacity: 1;
    border-style: dashed;
    border-color: rgba(236, 230, 218, 0.34);
    background: rgba(236, 230, 218, 0.08);
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-rd-btn:focus-visible {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: 2px;
  }
  /* LS-I2 Prediction Plate & Overlay Stage */
  .ls-ix-rd-legend {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 16px;
  }
  .ls-ix-rd-legend-item {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 560;
    color: var(--ls-ink-paper, #191816);
    transition: color 0.2s ease;
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-legend-item {
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-rd-legend-item.is-muted {
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-legend-item.is-muted {
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-rd-swatch {
    display: inline-block;
    width: 18px;
    height: 3px;
    border-radius: 1px;
  }
  .ls-ix-rd-swatch.is-stroke { background: var(--ls-accent-primary, #C41E25); }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-swatch.is-stroke { background: var(--ls-semantic-no-stage, #E47966); }
  .ls-ix-rd-swatch.is-truth { background: var(--ls-accent-compare-paper, #1E63B0); }
  .ls-ix-rd-legend-item.is-muted .ls-ix-rd-swatch.is-truth {
    background: repeating-linear-gradient(
      90deg,
      var(--ls-accent-compare-paper, #1E63B0) 0 5px,
      transparent 5px 8px
    );
  }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-swatch.is-truth { background: var(--ls-accent-compare-stage, #8FCAFF); }
  .ls-ix-rd-shell.is-stage .ls-ix-rd-legend-item.is-muted .ls-ix-rd-swatch.is-truth {
    background: repeating-linear-gradient(
      90deg,
      var(--ls-accent-compare-stage, #8FCAFF) 0 5px,
      transparent 5px 8px
    );
  }
  .ls-ix-rd-draw-stage {
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden;
    padding: 12px 14px;
    background: var(--ls-surface-plate-edge, #E8E0CC);
    display: flex;
    align-items: stretch;
    justify-content: center;
  }
  .ls-ix-rd-draw-stage.is-overlay-stage {
    align-items: center;
    background: var(--ls-surface-stage-mat, #232220);
  }
  .ls-ix-rd-draw-wrap {
    position: relative;
    flex: 1 1 auto;
    width: 100%;
    height: 100%;
    min-height: 240px;
    background: var(--ls-surface-plate, #F4EFE4);
    overflow: hidden;
    user-select: none;
  }
  .ls-ix-rd-draw-wrap.is-overlay-wrap {
    flex: 0 1 auto;
    background: var(--ls-surface-stage, #111110);
    border: 1px solid rgba(236, 230, 218, 0.22);
    width: 100%;
    height: auto;
    max-height: 100%;
    aspect-ratio: 3 / 2;
    max-width: 740px;
  }
  .ls-ix-rd-draw-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 1;
  }
  .ls-ix-rd-draw-svg.is-truth-layer {
    z-index: 3;
  }
  @media (max-width: 600px) {
    .ls-ix-rd-btn,
    .ls-ix-rd-opt {
      min-height: 44px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ls-ix-rd-bar-fill,
    .ls-ix-rd-opt,
    .ls-ix-rd-btn,
    .ls-ix-rd-legend-item {
      transition: none;
    }
  }
}
`;
  document.head.appendChild(style);
}

/* ==========================================================================
 * Pure Testable Helpers (LS-I1 & LS-I2)
 * ========================================================================== */

function extractPointXY(pt) {
  if (Array.isArray(pt) && pt.length >= 2) {
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
  }
  if (pt && typeof pt === 'object') {
    const x = Number(pt.x);
    const y = Number(pt.y);
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
  }
  return null;
}

/** Fritsch-Carlson Monotone Piecewise Cubic Hermite (PCHIP) evaluator — zero overshoot. */
function buildPchipEvaluator(rawPts) {
  const pts = (Array.isArray(rawPts) ? rawPts : [])
    .map(extractPointXY)
    .filter(Boolean)
    .sort((a, b) => a[0] - b[0]);

  if (pts.length === 0) return null;
  if (pts.length === 1) return () => pts[0][1];

  const xs = [];
  const ys = [];
  for (const [x, y] of pts) {
    if (xs.length && Math.abs(x - xs[xs.length - 1]) < 1e-6) {
      ys[ys.length - 1] = y;
    } else {
      xs.push(x);
      ys.push(y);
    }
  }
  const n = xs.length;
  if (n === 1) return () => ys[0];
  if (n === 2) {
    return (x) => {
      const t = clamp((x - xs[0]) / Math.max(1e-9, xs[1] - xs[0]), 0, 1);
      return ys[0] + (ys[1] - ys[0]) * t;
    };
  }

  const h = new Array(n - 1);
  const delta = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = xs[i + 1] - xs[i];
    delta[i] = (ys[i + 1] - ys[i]) / Math.max(1e-9, h[i]);
  }

  const m = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] > 0) {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    } else {
      m[i] = 0;
    }
  }

  m[0] = ((2 * h[0] + h[1]) * delta[0] - h[0] * delta[1]) / Math.max(1e-9, h[0] + h[1]);
  if (m[0] * delta[0] <= 0) m[0] = 0;
  else if (delta[0] * delta[1] <= 0 && Math.abs(m[0]) > 3 * Math.abs(delta[0])) m[0] = 3 * delta[0];

  m[n - 1] = ((2 * h[n - 2] + h[n - 3]) * delta[n - 2] - h[n - 2] * delta[n - 3]) / Math.max(1e-9, h[n - 2] + h[n - 3]);
  if (m[n - 1] * delta[n - 2] <= 0) m[n - 1] = 0;
  else if (delta[n - 2] * delta[n - 3] <= 0 && Math.abs(m[n - 1]) > 3 * Math.abs(delta[n - 2])) m[n - 1] = 3 * delta[n - 2];

  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0;
    let hi = n - 2;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (x < xs[mid]) hi = mid - 1;
      else if (x > xs[mid + 1]) lo = mid + 1;
      else { lo = mid; break; }
    }
    const i = clamp(lo, 0, n - 2);
    const hiLen = h[i];
    const t = (x - xs[i]) / hiLen;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * ys[i] + h10 * hiLen * m[i] + h01 * ys[i + 1] + h11 * hiLen * m[i + 1];
  };
}

/**
 * Pure helper: Compute RMSE, MAE, and normalized RMSE between learner-drawn points and reference truth points.
 * Accepts points as `[x, y]` tuples or `{ x, y }` objects.
 *
 * @param {Array<[number, number]|{x: number, y: number}>} drawnPoints
 * @param {Array<[number, number]|{x: number, y: number}>} truthPoints
 * @param {{ yRange?: [number, number] }} [opts]
 * @returns {{ valid: boolean, rmse: number|null, normalizedRmse: number|null, mae: number|null, sampleCount: number, ySpan: number }}
 */
export function computeCurveRmse(drawnPoints, truthPoints, opts = {}) {
  const drawn = (Array.isArray(drawnPoints) ? drawnPoints : []).map(extractPointXY).filter(Boolean);
  const truth = (Array.isArray(truthPoints) ? truthPoints : []).map(extractPointXY).filter(Boolean);

  if (!drawn.length || !truth.length) {
    return {
      valid: false,
      rmse: null,
      normalizedRmse: null,
      mae: null,
      sampleCount: 0,
      ySpan: 0,
    };
  }

  const evalTruth = buildPchipEvaluator(truth);
  if (!evalTruth) {
    return {
      valid: false,
      rmse: null,
      normalizedRmse: null,
      mae: null,
      sampleCount: 0,
      ySpan: 0,
    };
  }

  let sumSq = 0;
  let sumAbs = 0;
  for (const [x, y] of drawn) {
    const tVal = evalTruth(x);
    const diff = y - tVal;
    sumSq += diff * diff;
    sumAbs += Math.abs(diff);
  }

  const count = drawn.length;
  const rmse = Math.sqrt(sumSq / count);
  const mae = sumAbs / count;

  let ySpan = 0;
  if (Array.isArray(opts?.yRange) && opts.yRange.length >= 2) {
    const r0 = Number(opts.yRange[0]);
    const r1 = Number(opts.yRange[1]);
    if (Number.isFinite(r0) && Number.isFinite(r1) && r1 > r0) {
      ySpan = r1 - r0;
    }
  }
  if (ySpan <= 0) {
    const ys = truth.map((p) => p[1]);
    ySpan = Math.max(...ys) - Math.min(...ys);
  }

  const normalizedRmse = ySpan > 1e-9
    ? rmse / ySpan
    : (rmse <= 1e-12 ? 0 : rmse);

  return {
    valid: true,
    rmse: Number(rmse.toFixed(4)),
    normalizedRmse: Number(normalizedRmse.toFixed(4)),
    mae: Number(mae.toFixed(4)),
    sampleCount: count,
    ySpan: Number(ySpan.toFixed(4)),
  };
}

/**
 * Pure helper: Evaluate target discovery coverage for budgeted or targeted tactile reveals.
 *
 * @param {number|Array<string>|Set<string>} hitTargets - Count, array of target IDs, or Set of target IDs
 * @param {number} totalTargets - Total number of target regions
 * @returns {{ foundCount: number, totalCount: number, ratio: number, percent: number, complete: boolean, remaining: number }}
 */
export function evaluateRevealCoverage(hitTargets, totalTargets) {
  const totalCount = Math.max(0, Math.floor(Number(totalTargets) || 0));
  let rawFound = 0;
  if (hitTargets instanceof Set) {
    rawFound = [...hitTargets].filter((v) => v !== null && v !== undefined && String(v).trim() !== '').length;
  } else if (Array.isArray(hitTargets)) {
    rawFound = new Set(hitTargets.filter((v) => v !== null && v !== undefined && String(v).trim() !== '').map(String)).size;
  } else {
    const n = Number(hitTargets);
    rawFound = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }

  const foundCount = totalCount > 0 ? Math.min(rawFound, totalCount) : rawFound;
  const ratio = totalCount === 0 ? 1 : clamp(foundCount / totalCount, 0, 1);
  const percent = Math.round(ratio * 100);
  const complete = totalCount === 0 ? true : foundCount >= totalCount;
  const remaining = Math.max(0, totalCount - foundCount);

  return {
    foundCount,
    totalCount,
    ratio: Number(ratio.toFixed(4)),
    percent,
    complete,
    remaining,
  };
}

/* ==========================================================================
 * Shared Helpers for LS-I1 & LS-I2 DOM Mounting
 * ========================================================================== */

function renderRevealSpecimenHtml(spec, isRevealed) {
  const back = spec?.back || null;
  const fallbackCredit = spec?.credit || '';
  if (!back && !fallbackCredit) return '';

  const processStr = back?.process || '';
  const isSynthetic = Boolean(
    spec?.synthetic
    || spec?.aiGenerated
    || back?.synthetic
    || back?.aiGenerated
  );
  const badgeText = isSynthetic
    ? (typeof back?.aiBadge === 'string' && back.aiBadge ? back.aiBadge : 'Synthetic / Generated study')
    : '';

  const parts = [];
  if (back?.maker) parts.push(`<strong>${esc(back.maker)}</strong>`);
  const dateStr = back?.date || back?.year || '';
  if (isRevealed) {
    if (back?.title && dateStr) parts.push(`<em>${esc(back.title)}</em> (${esc(dateStr)})`);
    else if (back?.title) parts.push(`<em>${esc(back.title)}</em>`);
    else if (dateStr) parts.push(esc(dateStr));
    if (processStr) parts.push(esc(processStr));
  } else if (dateStr) {
    parts.push(`(${esc(dateStr)})`);
  }

  const archiveRaw = back?.archive || '';
  const archiveId = back?.archiveId || '';
  const archiveFull = archiveRaw && archiveId && !archiveRaw.includes(archiveId)
    ? `${archiveRaw} (${archiveId})`
    : (archiveRaw || archiveId);
  const creditRaw = back?.credit || (!back ? fallbackCredit : '');
  const licenseRaw = back?.license || '';

  if (archiveFull) parts.push(esc(archiveFull));
  if (creditRaw && (!archiveFull || !creditRaw.toLowerCase().includes(archiveRaw.toLowerCase()))) {
    parts.push(esc(creditRaw));
  }
  if (licenseRaw && !creditRaw.toLowerCase().includes(licenseRaw.toLowerCase())) {
    parts.push(esc(licenseRaw));
  }
  if (!parts.length && fallbackCredit) parts.push(esc(fallbackCredit));

  let note = '';
  if (isRevealed) {
    const desc = back?.description || '';
    const lesson = back?.lessonNote && !desc.includes(back.lessonNote) ? back.lessonNote : '';
    note = [desc, lesson].filter(Boolean).join(' ');
  } else if (back?.preRevealNote) {
    note = back.preRevealNote;
  } else if (back?.description) {
    note = 'Full plate title and archival notes unlock once the reference plate is revealed.';
  }

  if (!parts.length && !note && !badgeText) return '';
  return `
    <div class="ls-ix-rd-specimen">
      <div>
        ${badgeText ? `<span class="ls-ix-rd-specimen-badge">${esc(badgeText)}</span>` : ''}
        ${parts.length ? `<span>${parts.join(' · ')}</span>` : ''}
      </div>
      ${note ? `<p class="ls-ix-rd-specimen-note">${esc(note)}</p>` : ''}
    </div>
  `;
}

function resolveAltPair(spec, defaultNeutralAlt) {
  const preExplicit = spec.hiddenAlt || spec.preRevealAlt || spec.maskedAlt || '';
  const revExplicit = spec.revealedAlt || spec.altRevealed || '';
  const baseAlt = spec.baseAlt || spec.alt || '';

  if (preExplicit) {
    return {
      preAlt: preExplicit,
      postAlt: revExplicit || baseAlt || 'Revealed reference study plate',
    };
  }
  if (revExplicit) {
    return {
      preAlt: baseAlt || defaultNeutralAlt,
      postAlt: revExplicit,
    };
  }
  // Never leak descriptive baseAlt prior to reveal (R-TPL-11)
  return {
    preAlt: defaultNeutralAlt,
    postAlt: baseAlt || 'Revealed reference study plate',
  };
}

function normalizeTargets(rawTargets) {
  if (!Array.isArray(rawTargets) || !rawTargets.length) return [];
  const allUnit = rawTargets.every((t) => (
    Number(t.x) >= 0 && Number(t.x) <= 1
    && Number(t.y) >= 0 && Number(t.y) <= 1
    && (t.r == null || Number(t.r) <= 1)
  ));
  const scale = allUnit ? 100 : 1;
  return rawTargets.map((t, idx) => ({
    id: String(t.id ?? `target-${idx + 1}`),
    x: clamp(Number(t.x ?? 50) * scale, 2, 98),
    y: clamp(Number(t.y ?? 50) * scale, 2, 98),
    r: clamp(Number(t.r ?? (allUnit ? 0.1 : 10)) * scale, 3, 45),
    label: String(t.label ?? `Evidence ${idx + 1}`),
    why: String(t.why ?? ''),
  }));
}

function attachFrameAspectFromImage(frameEl, imgEl, maxWidth, maxHeight, explicitAspect, signal) {
  if (explicitAspect) {
    frameEl.style.aspectRatio = String(explicitAspect);
    return;
  }
  const apply = () => {
    const nw = imgEl.naturalWidth;
    const nh = imgEl.naturalHeight;
    if (!nw || !nh) return;
    const ratio = clamp(nw / nh, 0.65, 2.35);
    frameEl.style.aspectRatio = `${nw} / ${nh}`;
    const fittedMaxW = Math.min(maxWidth, Math.round(maxHeight * ratio));
    frameEl.style.maxWidth = `${Math.max(280, fittedMaxW)}px`;
  };
  if (imgEl.complete && imgEl.naturalWidth > 0) {
    apply();
  } else {
    imgEl.addEventListener('load', apply, { once: true, signal });
  }
}

/* ==========================================================================
 * LS-I1 · Tactile Mask Reveal ('mask-wipe' | 'scratch-plate' | 'evidence-budget')
 * ========================================================================== */

const SKIN_META = {
  'mask-wipe': {
    plateDefault: 'LS-I1 · MASK WIPE',
    neutralAlt: 'Concealed archival plate beneath textured cotton-rag cover sheet',
    lockPrompt: 'Commit a prediction on the right to unlock the reveal brush',
    actionVerb: 'Cleared',
    meterLabel: 'Mask cleared',
    brushHint: 'Brush across the cover sheet to uncover the underlying reference plate.',
    ariaStage: 'Mask reveal canvas. Drag pointer or press Arrow keys to aim and Space to brush away the cover.',
  },
  'scratch-plate': {
    plateDefault: 'LS-I1 · SCRATCH PLATE',
    neutralAlt: 'Reference plate obscured beneath matte metallic masking foil',
    lockPrompt: 'Commit a prediction on the right to unlock the scratch stylus',
    actionVerb: 'Uncovered',
    meterLabel: 'Foil cleared',
    brushHint: 'Sweep smoothly across the masking foil to reveal the reference plate beneath.',
    ariaStage: 'Scratch plate canvas. Drag pointer or press Arrow keys to aim and Space to clear masking foil.',
  },
  'evidence-budget': {
    plateDefault: 'LS-I1 · EVIDENCE BUDGET',
    neutralAlt: 'Reference plate obscured beneath matte coordinate inspection veil',
    lockPrompt: 'Commit a prediction on the right to unlock the inspection brush',
    actionVerb: 'Budget left',
    meterLabel: 'Inspection budget remaining',
    brushHint: 'Brush selectively to uncover target evidence zones before your reveal budget runs out.',
    ariaStage: 'Budgeted inspection canvas. Drag pointer or press Arrow keys and Space to inspect targeted zones.',
  },
};

function paintRevealSurface(ctx, w, h, skin, seedBase) {
  const rand = mulberry32(seedBase);
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);

  if (skin === 'scratch-plate') {
    // Deep slate metallic masking foil with micro-grain and precision registration marks
    const grad = ctx.createRadialGradient(w * 0.48, h * 0.44, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    grad.addColorStop(0, 'rgba(34, 52, 68, 0.975)');
    grad.addColorStop(0.68, 'rgba(24, 39, 53, 0.985)');
    grad.addColorStop(1, 'rgba(16, 26, 36, 0.992)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(218, 232, 245, 0.07)');
    sheen.addColorStop(0.45, 'rgba(218, 232, 245, 0)');
    sheen.addColorStop(0.56, 'rgba(218, 232, 245, 0.045)');
    sheen.addColorStop(1, 'rgba(8, 12, 18, 0.12)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 420; i++) {
      const gx = rand() * w;
      const gy = rand() * h;
      const gs = 0.6 + rand() * 1.1;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(220, 234, 248, 0.04)' : 'rgba(6, 12, 18, 0.08)';
      ctx.fillRect(gx, gy, gs, gs);
    }

    const inset = Math.max(18, Math.min(28, Math.min(w, h) * 0.06));
    const arm = 9;
    const corners = [
      [inset, inset],
      [w - inset, inset],
      [inset, h - inset],
      [w - inset, h - inset],
    ];
    ctx.strokeStyle = 'rgba(232, 226, 214, 0.52)';
    ctx.lineWidth = 0.9;
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.moveTo(cx - arm, cy); ctx.lineTo(cx + arm, cy);
      ctx.moveTo(cx, cy - arm); ctx.lineTo(cx, cy + arm);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(232, 226, 214, 0.24)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(inset * 0.55, inset * 0.55, w - inset * 1.1, h - inset * 1.1);
    ctx.fillStyle = 'rgba(232, 226, 214, 0.62)';
    ctx.font = '600 12px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(w < 380 ? 'MASK PLATE' : 'MASKING FOIL · SWEEP TO REVEAL', w - inset - 14, h - inset + 4);
  } else if (skin === 'evidence-budget') {
    // Matte charcoal inspection veil with subtle coordinate hairlines and corner brackets
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    grad.addColorStop(0, '#1D1B18');
    grad.addColorStop(0.75, '#161513');
    grad.addColorStop(1, '#100F0D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 600; i++) {
      const fx = rand() * w;
      const fy = rand() * h;
      const len = 3 + rand() * 11;
      const ang = rand() * Math.PI * 2;
      ctx.strokeStyle = rand() > 0.45 ? 'rgba(236, 230, 218, 0.036)' : 'rgba(0, 0, 0, 0.16)';
      ctx.lineWidth = 0.6 + rand() * 0.7;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(228, 165, 69, 0.09)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let k = 1; k < 10; k++) {
      const gx = Math.round((w * k) / 10) + 0.5;
      ctx.moveTo(gx, 12); ctx.lineTo(gx, h - 12);
    }
    for (let k = 1; k < 6; k++) {
      const gy = Math.round((h * k) / 6) + 0.5;
      ctx.moveTo(12, gy); ctx.lineTo(w - 12, gy);
    }
    ctx.stroke();

    const m = 14;
    const bl = 16;
    ctx.strokeStyle = 'rgba(228, 165, 69, 0.56)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(m, m + bl); ctx.lineTo(m, m); ctx.lineTo(m + bl, m);
    ctx.moveTo(w - m - bl, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + bl);
    ctx.moveTo(m, h - m - bl); ctx.lineTo(m, h - m); ctx.lineTo(m + bl, h - m);
    ctx.moveTo(w - m - bl, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - bl);
    ctx.stroke();

    ctx.fillStyle = 'rgba(228, 165, 69, 0.64)';
    ctx.font = '600 12px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(w < 380 ? 'EVIDENCE VEIL' : 'INSPECTION VEIL · BUDGETED REVEAL', w - m - 6, h - m - 4);
  } else {
    // 'mask-wipe': Warm archival cotton-rag cover paper with organic fibers and blind-ruled border
    const grad = ctx.createRadialGradient(w * 0.48, h * 0.45, Math.min(w, h) * 0.06, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    grad.addColorStop(0, '#F3ECDE');
    grad.addColorStop(0.62, '#EAE0CE');
    grad.addColorStop(0.9, '#DFD3BC');
    grad.addColorStop(1, '#D3C4AA');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 850; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const pr = 0.5 + rand() * 1.3;
      ctx.fillStyle = rand() > 0.45
        ? `rgba(116, 94, 68, ${(0.03 + rand() * 0.05).toFixed(3)})`
        : `rgba(255, 253, 247, ${(0.08 + rand() * 0.11).toFixed(3)})`;
      ctx.fillRect(px, py, pr, pr);
    }

    for (let i = 0; i < 320; i++) {
      const fx = rand() * w;
      const fy = rand() * h;
      const len = 5 + rand() * 16;
      const ang = rand() * Math.PI * 2;
      const bend = (rand() - 0.5) * 5;
      const ex = fx + Math.cos(ang) * len;
      const ey = fy + Math.sin(ang) * len;
      const mx = (fx + ex) * 0.5 - Math.sin(ang) * bend;
      const my = (fy + ey) * 0.5 + Math.cos(ang) * bend;
      ctx.strokeStyle = rand() > 0.35
        ? `rgba(122, 98, 70, ${(0.045 + rand() * 0.06).toFixed(3)})`
        : `rgba(255, 252, 245, ${(0.12 + rand() * 0.11).toFixed(3)})`;
      ctx.lineWidth = 0.55 + rand() * 0.65;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(92, 74, 52, 0.2)';
    ctx.lineWidth = 0.85;
    ctx.strokeRect(10.5, 10.5, w - 21, h - 21);
    ctx.strokeStyle = 'rgba(255, 252, 246, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(11.5, 11.5, w - 23, h - 23);

    ctx.fillStyle = 'rgba(92, 74, 52, 0.52)';
    ctx.font = '600 12px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(w < 380 ? 'COVER SHEET' : 'ARCHIVAL COVER · BRUSH TO REVEAL', w - 18, h - 16);
  }

  ctx.restore();
}

function stampOrganicDab(ctx, cx, cy, radius, skin, seed) {
  const rand = mulberry32(seed);
  ctx.save();

  ctx.globalCompositeOperation = 'source-atop';
  const rimR = radius * (skin === 'mask-wipe' ? 1.26 : 1.16);
  const rimGrad = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, rimR);
  if (skin === 'mask-wipe') {
    rimGrad.addColorStop(0, 'rgba(128, 92, 48, 0.04)');
    rimGrad.addColorStop(0.68, 'rgba(118, 84, 42, 0.15)');
    rimGrad.addColorStop(0.88, 'rgba(138, 102, 56, 0.08)');
    rimGrad.addColorStop(1, 'rgba(138, 102, 56, 0)');
  } else if (skin === 'scratch-plate') {
    rimGrad.addColorStop(0, 'rgba(143, 202, 255, 0)');
    rimGrad.addColorStop(0.75, 'rgba(143, 202, 255, 0.12)');
    rimGrad.addColorStop(1, 'rgba(143, 202, 255, 0)');
  } else {
    rimGrad.addColorStop(0, 'rgba(228, 165, 69, 0)');
    rimGrad.addColorStop(0.76, 'rgba(228, 165, 69, 0.09)');
    rimGrad.addColorStop(1, 'rgba(228, 165, 69, 0)');
  }
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, rimR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'destination-out';
  const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.96);
  coreGrad.addColorStop(0, 'rgba(0, 0, 0, 0.86)');
  coreGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0.62)');
  coreGrad.addColorStop(0.78, 'rgba(0, 0, 0, 0.22)');
  coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.96, 0, Math.PI * 2);
  ctx.fill();

  const lobes = skin === 'mask-wipe' ? 7 : 5;
  for (let i = 0; i < lobes; i++) {
    const theta = (i / lobes) * Math.PI * 2 + (rand() - 0.5) * 0.65;
    const dist = radius * (0.14 + rand() * 0.28);
    const lr = radius * (0.44 + rand() * 0.34);
    const lx = cx + Math.cos(theta) * dist;
    const ly = cy + Math.sin(theta) * dist;
    const alpha = 0.38 + rand() * 0.34;
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
    g.addColorStop(0, `rgba(0, 0, 0, ${alpha.toFixed(3)})`);
    g.addColorStop(0.55, `rgba(0, 0, 0, ${(alpha * 0.48).toFixed(3)})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * LS-I1: Mount a tactile mask reveal lab ('mask-wipe' | 'scratch-plate' | 'evidence-budget').
 *
 * @param {HTMLElement} container
 * @param {Object} [cfg]
 * @param {Object} [ctx]
 * @returns {{ el: HTMLElement, getState: () => Object, reset: () => void, reveal: () => void, destroy: () => void } | null}
 */
export function mountTactileReveal(container, cfg = {}, ctx = {}) {
  if (!container) return null;
  ensureRevealDrawStyles();
  if (typeof container._lsIxCleanup === 'function') {
    container._lsIxCleanup();
  }

  const ac = new AbortController();
  const { signal } = ac;
  if (ctx?.signal) {
    if (ctx.signal.aborted) return null;
    ctx.signal.addEventListener('abort', () => destroy(), { once: true, signal });
  }

  const spec = cfg.reveal && typeof cfg.reveal === 'object' ? { ...cfg, ...cfg.reveal } : { ...cfg };
  const skin = SKIN_META[spec.skin] ? spec.skin : 'mask-wipe';
  const meta = SKIN_META[skin];
  const plateNo = spec.plateNo || meta.plateDefault;
  const title = spec.title || '';
  const prompt = spec.prompt || '';
  const rawImg = spec.baseImage || spec.imageSrc || spec.src || '';
  const imgSrc = resolveAssetUrl(rawImg, ctx);
  const { preAlt, postAlt } = resolveAltPair(spec, meta.neutralAlt);
  const predictOptions = Array.isArray(spec.predictOptions)
    ? spec.predictOptions.map((o) => ({
        ...o,
        right: Boolean(o?.right ?? o?.correct),
        why: o?.why ?? o?.feedback ?? '',
      }))
    : [];
  const targets = normalizeTargets(spec.targets);
  const brushRadiusCss = clamp(Number(spec.brushRadius ?? 36), 14, 80);
  const isBudgetSkin = skin === 'evidence-budget';
  const budgetPct = isBudgetSkin
    ? clamp(Number(spec.budgetPct ?? 28), 8, 95)
    : (spec.budgetPct != null ? clamp(Number(spec.budgetPct), 8, 95) : null);
  const revealThresholdPct = clamp(Number(spec.revealThresholdPct ?? spec.thresholdPct ?? 55), 15, 96);
  const darkSurface = spec.surface === 'stage' || (spec.surface !== 'paper' && spec.theme !== 'paper');
  const onComplete = typeof spec.onComplete === 'function' ? spec.onComplete : null;
  const lockPromptText = spec.lockMessage || meta.lockPrompt;

  const COV_W = 144;
  const COV_H = 96;
  const covGrid = new Float32Array(COV_W * COV_H);

  const surfaceSeed = hashSeed(`${skin}:${title}:${imgSrc}`);
  let dabCounter = 0;
  let dabs = [];
  let uncoveredPct = 0;
  let pickedIndex = null;
  let hasBrushed = false;
  let unlocked = predictOptions.length === 0;
  let revealed = false;
  let budgetExhausted = false;
  let completedFired = false;
  let activePinId = null;
  const foundTargetIds = new Set();

  let kbActive = false;
  let kbU = 0.5;
  let kbV = 0.5;

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const shellClass = darkSurface ? 'ls-ix-rd-shell is-stage' : 'ls-ix-rd-shell';

  container.innerHTML = `
    <section class="${shellClass}" data-ls-ix="tactile-reveal" data-skin="${esc(skin)}">
      <header class="ls-ix-rd-head">
        <div class="ls-ix-rd-head-left">
          <h3 class="ls-ix-rd-title">${esc(title || plateNo)}</h3>
        </div>
        <div class="ls-ix-rd-status" aria-live="polite">
          <span class="ls-ix-rd-readout" data-status-readout>
            <span>${esc(meta.actionVerb)}</span>
            <b data-status-val>${isBudgetSkin ? '100%' : '0%'}</b>
          </span>
        </div>
      </header>
      ${prompt ? `<div class="ls-ix-rd-prompt">${esc(prompt)}</div>` : ''}
      <div class="ls-ix-rd-grid">
        <div class="ls-ix-rd-stage">
          <div class="ls-ix-rd-frame" data-frame>
            ${imgSrc ? `<img class="ls-ix-rd-img" data-base-img src="${esc(imgSrc)}" alt="${esc(preAlt)}" draggable="false">` : ''}
            <canvas class="ls-ix-rd-canvas${unlocked ? '' : ' is-locked'}" data-mask-canvas tabindex="0" role="application" aria-label="${esc(meta.ariaStage)}"></canvas>
            <div class="ls-ix-rd-kb-reticle" data-kb-reticle aria-hidden="true"></div>
            <div class="ls-ix-rd-pins" data-pins-layer></div>
            ${!unlocked ? `
              <div class="ls-ix-rd-lock" data-lock-banner>
                <div class="ls-ix-rd-lock-badge">
                  <span class="ls-ix-rd-lock-dot" aria-hidden="true"></span>${esc(lockPromptText)}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
        <aside class="ls-ix-rd-side" data-side>
          ${predictOptions.length ? `
            <div class="ls-ix-rd-block">
              <div class="ls-ix-rd-step-label">Step 1 · Predict before revealing</div>
              <div class="ls-ix-rd-opt-list" role="group" aria-label="Prediction choices" data-opt-list>
                ${predictOptions.map((opt, idx) => `
                  <button type="button" class="ls-ix-rd-opt" data-opt-idx="${idx}" aria-pressed="false">
                    <span class="ls-ix-rd-opt-key" aria-hidden="true">${letters[idx] || (idx + 1)}</span>
                    <span>${esc(opt.label)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
          <div class="ls-ix-rd-meter" data-meter-block>
            <div class="ls-ix-rd-meter-head">
              <span data-meter-label>${esc(meta.meterLabel)}</span>
              <span class="ls-ix-rd-meter-num" data-meter-num>${isBudgetSkin ? '100%' : `0% / ${revealThresholdPct}%`}</span>
            </div>
            <div class="ls-ix-rd-bar">
              <div class="ls-ix-rd-bar-fill${isBudgetSkin ? ' is-highlight' : ''}" data-meter-fill style="width:${isBudgetSkin ? '100%' : '0%'};"></div>
            </div>
            <p class="ls-ix-rd-note" data-meter-note>${esc(unlocked ? meta.brushHint : 'Select one prediction above to unlock brushing and plate reveal.')}</p>
          </div>
          ${targets.length ? `
            <div class="ls-ix-rd-targets" data-targets-panel>
              <div class="ls-ix-rd-targets-head">
                <span>Evidence markers</span>
                <span class="ls-ix-rd-targets-count" data-targets-count>0 / ${targets.length}</span>
              </div>
              <div class="ls-ix-rd-pin-detail" data-pin-detail>
                ${isBudgetSkin
                  ? `Uncover ≥40% of each target region to drop verification pins (budget: ${budgetPct}% of plate).`
                  : 'Brush across the plate or reveal the reference to inspect verification pins.'}
              </div>
            </div>
          ` : ''}
        </aside>
      </div>
      <div class="ls-ix-rd-feedback" data-feedback hidden role="status" aria-live="polite"></div>
      <div data-rd-specimen>${renderRevealSpecimenHtml(spec, false)}</div>
      <footer class="ls-ix-rd-rack">
        <div class="ls-ix-rd-rack-group">
          <button type="button" class="ls-ix-rd-btn is-primary" data-reveal-btn${!unlocked ? ' disabled' : ''}>Reveal Remaining Plate</button>
          <button type="button" class="ls-ix-rd-btn" data-reset-btn>Reset</button>
        </div>
        <div class="ls-ix-rd-rack-group">
          <span class="ls-ix-rd-readout" data-aux-readout>
            <span>${isBudgetSkin ? 'Area uncovered' : 'Keyboard'}</span>
            <b data-aux-val>${isBudgetSkin ? `0% / ${budgetPct}%` : 'Arrows + Space'}</b>
          </span>
        </div>
      </footer>
    </section>
  `;

  typeset(container, ctx);

  const rootEl = container.querySelector('[data-ls-ix="tactile-reveal"]');
  const frameEl = rootEl.querySelector('[data-frame]');
  const imgEl = rootEl.querySelector('[data-base-img]');
  const canvas = rootEl.querySelector('[data-mask-canvas]');
  const c2d = canvas.getContext('2d');
  const pinsLayer = rootEl.querySelector('[data-pins-layer]');
  const lockBanner = rootEl.querySelector('[data-lock-banner]');
  const kbReticle = rootEl.querySelector('[data-kb-reticle]');
  const optBtns = [...rootEl.querySelectorAll('[data-opt-idx]')];
  const statusVal = rootEl.querySelector('[data-status-val]');
  const meterNum = rootEl.querySelector('[data-meter-num]');
  const meterFill = rootEl.querySelector('[data-meter-fill]');
  const meterNote = rootEl.querySelector('[data-meter-note]');
  const targetsCountEl = rootEl.querySelector('[data-targets-count]');
  const pinDetailEl = rootEl.querySelector('[data-pin-detail]');
  const feedbackEl = rootEl.querySelector('[data-feedback]');
  const specimenEl = rootEl.querySelector('[data-rd-specimen]');
  const revealBtn = rootEl.querySelector('[data-reveal-btn]');
  const resetBtn = rootEl.querySelector('[data-reset-btn]');
  const auxVal = rootEl.querySelector('[data-aux-val]');

  if (imgEl) {
    attachFrameAspectFromImage(frameEl, imgEl, 720, 480, spec.aspectRatio, signal);
  }

  let cssW = 640;
  let cssH = 427;
  let dpr = 1;

  function syncCanvasSize(replayDabs = true) {
    if (!c2d) return;
    const rect = frameEl.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || 640));
    const h = Math.max(90, Math.round(rect.height || 427));
    const nextDpr = Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2);
    if (w === cssW && h === cssH && nextDpr === dpr && canvas.width === Math.round(w * nextDpr)) {
      return;
    }
    cssW = w;
    cssH = h;
    dpr = nextDpr;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintRevealSurface(c2d, cssW, cssH, skin, surfaceSeed);
    if (replayDabs && dabs.length) {
      for (const d of dabs) {
        stampOrganicDab(c2d, d.u * cssW, d.v * cssH, d.rNorm * Math.min(cssW, cssH), skin, d.seed);
      }
    }
    if (kbActive) updateKbReticle();
  }

  function updateKbReticle() {
    if (!kbReticle) return;
    if (!kbActive || revealed || !unlocked) {
      kbReticle.classList.remove('is-on');
      return;
    }
    const rPx = clamp((brushRadiusCss / 640) * cssW, 14, 68);
    kbReticle.classList.add('is-on');
    kbReticle.style.left = `${(kbU * 100).toFixed(2)}%`;
    kbReticle.style.top = `${(kbV * 100).toFixed(2)}%`;
    kbReticle.style.width = `${Math.round(rPx * 2)}px`;
    kbReticle.style.height = `${Math.round(rPx * 2)}px`;
  }

  function applyCoverageDab(u, v, rNorm) {
    const rx = (rNorm * Math.min(cssW, cssH)) / Math.max(1, cssW);
    const ry = (rNorm * Math.min(cssW, cssH)) / Math.max(1, cssH);
    const gx0 = Math.max(0, Math.floor((u - rx * 1.05) * COV_W));
    const gx1 = Math.min(COV_W - 1, Math.ceil((u + rx * 1.05) * COV_W));
    const gy0 = Math.max(0, Math.floor((v - ry * 1.05) * COV_H));
    const gy1 = Math.min(COV_H - 1, Math.ceil((v + ry * 1.05) * COV_H));

    for (let gy = gy0; gy <= gy1; gy++) {
      const py = (gy + 0.5) / COV_H;
      const dy = (py - v) / Math.max(1e-4, ry);
      const dy2 = dy * dy;
      const row = gy * COV_W;
      for (let gx = gx0; gx <= gx1; gx++) {
        const px = (gx + 0.5) / COV_W;
        const dx = (px - u) / Math.max(1e-4, rx);
        const dist = Math.sqrt(dx * dx + dy2);
        if (dist >= 1.0) continue;
        const add = dist < 0.42 ? 0.85 : (1 - dist) * 1.15;
        const idx = row + gx;
        const prev = covGrid[idx];
        covGrid[idx] = prev + (1 - prev) * clamp(add, 0, 1);
      }
    }
  }

  function recomputeCoverage() {
    let sum = 0;
    for (let i = 0; i < covGrid.length; i++) {
      sum += covGrid[i] >= 0.65 ? 1 : covGrid[i] * 0.9;
    }
    uncoveredPct = clamp((sum / covGrid.length) * 100, 0, 100);
    return uncoveredPct;
  }

  function computeTargetUncovered(target) {
    const tu = target.x / 100;
    const tv = target.y / 100;
    const tr = target.r / 100;
    const minDim = Math.min(cssW, cssH);
    const rx = (tr * minDim) / Math.max(1, cssW);
    const ry = (tr * minDim) / Math.max(1, cssH);
    const gx0 = Math.max(0, Math.floor((tu - rx) * COV_W));
    const gx1 = Math.min(COV_W - 1, Math.ceil((tu + rx) * COV_W));
    const gy0 = Math.max(0, Math.floor((tv - ry) * COV_H));
    const gy1 = Math.min(COV_H - 1, Math.ceil((tv + ry) * COV_H));
    let hit = 0;
    let total = 0;
    for (let gy = gy0; gy <= gy1; gy++) {
      const py = (gy + 0.5) / COV_H;
      const dy = (py - tv) / Math.max(1e-4, ry);
      const row = gy * COV_W;
      for (let gx = gx0; gx <= gx1; gx++) {
        const px = (gx + 0.5) / COV_W;
        const dx = (px - tu) / Math.max(1e-4, rx);
        if (dx * dx + dy * dy <= 1) {
          total++;
          hit += covGrid[row + gx];
        }
      }
    }
    return total > 0 ? (hit / total) * 100 : 0;
  }

  function selectPin(targetId) {
    activePinId = targetId;
    const t = targets.find((item) => item.id === targetId);
    pinsLayer.querySelectorAll('.ls-ix-rd-pin').forEach((btn) => {
      const id = btn.dataset.pinId;
      const isAct = id === targetId;
      const isDiscovered = foundTargetIds.has(id);
      btn.classList.toggle('is-verified', isDiscovered);
      btn.classList.toggle('is-highlight', isAct && !isDiscovered);
      btn.classList.toggle('is-active-pin', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    });
    if (pinDetailEl && t) {
      const idx = targets.indexOf(t) + 1;
      pinDetailEl.innerHTML = `
        <div class="ls-ix-rd-pin-card">
          <div class="ls-ix-rd-pin-title">Pin ${idx} · ${esc(t.label)}</div>
          ${t.why ? `<div>${esc(t.why)}</div>` : ''}
        </div>
      `;
      typeset(pinDetailEl, ctx);
    }
  }

  function renderPins(showAll = false) {
    pinsLayer.innerHTML = '';
    const visibleTargets = showAll
      ? targets
      : targets.filter((t) => foundTargetIds.has(t.id));

    visibleTargets.forEach((t) => {
      const num = targets.indexOf(t) + 1;
      const isDiscovered = foundTargetIds.has(t.id);
      const isAct = activePinId === t.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ls-ix-rd-pin';
      if (isDiscovered) btn.classList.add('is-verified');
      if (isAct && !isDiscovered) btn.classList.add('is-highlight');
      if (isAct) btn.classList.add('is-active-pin');
      btn.dataset.pinId = t.id;
      btn.style.left = `${t.x}%`;
      btn.style.top = `${t.y}%`;
      btn.textContent = String(num);
      btn.setAttribute('aria-label', `Evidence pin ${num}: ${t.label}`);
      btn.setAttribute('aria-pressed', String(isAct));
      btn.addEventListener('click', () => selectPin(t.id), { signal });
      pinsLayer.appendChild(btn);
    });

    if (targetsCountEl) {
      const count = showAll ? targets.length : foundTargetIds.size;
      targetsCountEl.textContent = `${count} / ${targets.length}`;
    }
  }

  function updateMeters() {
    const cov = evaluateRevealCoverage(foundTargetIds, targets.length);
    if (isBudgetSkin && budgetPct != null) {
      const remaining = clamp(Math.round((1 - uncoveredPct / budgetPct) * 100), 0, 100);
      const allFound = targets.length > 0 && cov.complete;
      statusVal.textContent = `${remaining}%`;
      meterNum.textContent = `${remaining}%`;
      meterFill.style.width = `${remaining}%`;
      meterFill.classList.toggle('is-done', allFound);
      meterFill.classList.toggle('is-warn', !allFound && remaining <= 15);
      meterFill.classList.toggle('is-highlight', !allFound && remaining > 15);
      if (auxVal) auxVal.textContent = `${Math.round(uncoveredPct)}% / ${budgetPct}%`;
      if (remaining === 0 && !revealed) {
        budgetExhausted = true;
        meterNote.textContent = 'Inspection budget spent — click Reveal Remaining Plate to inspect full reference.';
      }
    } else {
      const pct = revealed ? 100 : Math.round(uncoveredPct);
      statusVal.textContent = `${pct}%`;
      meterNum.textContent = revealed ? '100%' : `${pct}% / ${revealThresholdPct}%`;
      const fillPct = revealed ? 100 : clamp((uncoveredPct / revealThresholdPct) * 100, 0, 100);
      meterFill.style.width = `${fillPct.toFixed(1)}%`;
      meterFill.classList.toggle('is-done', revealed);
      meterFill.classList.remove('is-warn');
    }
  }

  function checkTargets() {
    if (!targets.length) return;
    let newlyFound = null;
    for (const t of targets) {
      if (foundTargetIds.has(t.id)) continue;
      if (computeTargetUncovered(t) >= 40) {
        foundTargetIds.add(t.id);
        newlyFound = t;
      }
    }
    if (newlyFound) {
      renderPins(revealed);
      selectPin(newlyFound.id);
      const cov = evaluateRevealCoverage(foundTargetIds, targets.length);
      if (isBudgetSkin && cov.complete && !revealed) {
        revealAll();
      }
    }
  }

  function fireComplete() {
    if (completedFired || !onComplete) return;
    completedFired = true;
    const cov = evaluateRevealCoverage(foundTargetIds, targets.length);
    const correct = predictOptions.length
      ? Boolean(pickedIndex != null && predictOptions[pickedIndex]?.right)
      : null;
    const ratio = predictOptions.length
      ? (correct ? 1 : 0)
      : (isBudgetSkin && targets.length ? cov.ratio : 1);
    const detail = predictOptions.length
      ? (correct ? 'Prediction verified by reference plate' : 'Prediction revised after plate reveal')
      : (targets.length ? `${cov.foundCount}/${cov.totalCount} evidence markers uncovered` : 'Reference plate revealed');
    try {
      onComplete({
        type: 'tactile-reveal',
        skin,
        revealed: true,
        uncoveredPct: Math.round(uncoveredPct),
        predictionIndex: pickedIndex,
        predictionCorrect: correct,
        targetsFound: [...foundTargetIds],
        totalTargets: targets.length,
        coverage: cov,
        ratio,
        detail,
        state: {
          completed: true,
          pickedIndex,
          targetsFound: [...foundTargetIds],
        },
      });
    } catch (err) {
      reportDiagnostic('CALLBACK_ERR', 'mountTactileReveal', err, ctx);
    }
  }

  function revealAll() {
    if (revealed) return;
    if (predictOptions.length && pickedIndex == null) return;
    revealed = true;
    kbActive = false;
    updateKbReticle();
    canvas.style.transition = prefersReducedMotion() ? 'none' : 'opacity 0.45s ease';
    canvas.style.opacity = '0';
    canvas.style.pointerEvents = 'none';
    if (lockBanner) lockBanner.classList.add('is-hidden');
    if (imgEl) imgEl.alt = postAlt;
    if (specimenEl) specimenEl.innerHTML = renderRevealSpecimenHtml(spec, true);
    revealBtn.disabled = true;

    let isWrong = false;
    const feedbackParts = [];
    const cov = evaluateRevealCoverage(foundTargetIds, targets.length);

    if (predictOptions.length) {
      const pickedOpt = pickedIndex != null ? predictOptions[pickedIndex] : null;
      const rightOpt = predictOptions.find((o) => o.right);
      optBtns.forEach((btn, idx) => {
        btn.disabled = true;
        btn.classList.remove('is-picked');
        const opt = predictOptions[idx];
        if (opt.right) btn.classList.add('is-right');
        else if (idx === pickedIndex) btn.classList.add('is-wrong');
      });

      if (pickedOpt?.right) {
        feedbackParts.push(`<strong>Prediction verified.</strong> ${esc(pickedOpt.why || 'Your prediction matches the reference evidence.')}`);
      } else {
        isWrong = true;
        const chosenWhy = pickedOpt?.why ? esc(pickedOpt.why) : '';
        const rightWhy = rightOpt?.why ? esc(rightOpt.why) : (rightOpt?.label ? `Observed reference: ${esc(rightOpt.label)}.` : '');
        feedbackParts.push(`<strong>Prediction revised by the evidence.</strong> ${chosenWhy}${chosenWhy && rightWhy ? ' ' : ''}${rightWhy}`);
      }
    } else if (isBudgetSkin && targets.length) {
      isWrong = !cov.complete;
      feedbackParts.push(cov.complete
        ? `<strong>All ${cov.totalCount} evidence zones verified within budget.</strong> Inspect each numbered pin on the plate to review the mechanism.`
        : `<strong>Plate revealed (${cov.foundCount} of ${cov.totalCount} evidence zones uncovered before reveal).</strong> Click each numbered pin on the plate to inspect the missed clues.`);
    } else {
      feedbackParts.push(`<strong>Reference plate revealed.</strong> ${esc(spec.revealFeedback || (targets.length ? 'Select each numbered pin on the plate to inspect the verified features.' : 'Compare the revealed plate against your hypothesis.'))}`);
    }

    if (spec.revealFeedback && predictOptions.length) {
      feedbackParts.push(esc(spec.revealFeedback));
    }

    feedbackEl.innerHTML = feedbackParts.join(' ');
    feedbackEl.classList.toggle('is-warn', isWrong);
    feedbackEl.hidden = false;
    typeset(feedbackEl, ctx);

    renderPins(true);
    if (targets.length) {
      selectPin(activePinId || targets[0].id);
    }

    meterNote.textContent = 'Full plate revealed. Inspect numbered pins or reset to test again.';
    updateMeters();
    fireComplete();
  }

  function brushPoint(u, v) {
    if (!unlocked || revealed || !c2d) return;
    if (isBudgetSkin && budgetExhausted) return;
    if (!hasBrushed) {
      hasBrushed = true;
      if (predictOptions.length) {
        optBtns.forEach((b) => { b.disabled = true; });
      }
    }

    const rPx = clamp((brushRadiusCss / 640) * cssW, 14, 68);
    const rNorm = rPx / Math.max(1, Math.min(cssW, cssH));
    const seed = surfaceSeed ^ (++dabCounter * 2654435761);
    dabs.push({ u, v, rNorm, seed });
    stampOrganicDab(c2d, u * cssW, v * cssH, rPx, skin, seed);
    applyCoverageDab(u, v, rNorm);
    recomputeCoverage();
    updateMeters();
    checkTargets();

    if (!isBudgetSkin && uncoveredPct >= revealThresholdPct && !revealed) {
      revealAll();
    }
  }

  function brushSegment(u0, v0, u1, v1) {
    const dx = (u1 - u0) * cssW;
    const dy = (v1 - v0) * cssH;
    const dist = Math.hypot(dx, dy);
    const rPx = clamp((brushRadiusCss / 640) * cssW, 14, 68);
    const stepPx = Math.max(4, rPx * 0.24);
    const steps = Math.max(1, Math.ceil(dist / stepPx));
    for (let i = 1; i <= steps; i++) {
      if (revealed || (isBudgetSkin && budgetExhausted)) break;
      const t = i / steps;
      brushPoint(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t);
    }
  }

  optBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      if (hasBrushed || revealed) return;
      pickedIndex = idx;
      optBtns.forEach((b, i) => {
        const isPicked = i === idx;
        b.classList.toggle('is-picked', isPicked);
        b.setAttribute('aria-pressed', String(isPicked));
      });
      unlocked = true;
      canvas.classList.remove('is-locked');
      if (lockBanner) lockBanner.classList.add('is-hidden');
      revealBtn.disabled = false;
      meterNote.textContent = meta.brushHint;
    }, { signal });
  });

  let activePointerId = null;
  let lastU = null;
  let lastV = null;

  function clientToNorm(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      u: clamp((e.clientX - r.left) / r.width, 0, 1),
      v: clamp((e.clientY - r.top) / r.height, 0, 1),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!unlocked || revealed) return;
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    kbActive = false;
    updateKbReticle();
    activePointerId = e.pointerId;
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        reportDiagnostic('POINTER_CAPTURE_ERR', 'mountTactileReveal', err, ctx);
      }
    }
    const pt = clientToNorm(e);
    if (!pt) return;
    lastU = pt.u;
    lastV = pt.v;
    brushPoint(pt.u, pt.v);
  }, { signal });

  canvas.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId || !unlocked || revealed) return;
    e.preventDefault();
    const pt = clientToNorm(e);
    if (!pt) return;
    if (lastU == null) brushPoint(pt.u, pt.v);
    else brushSegment(lastU, lastV, pt.u, pt.v);
    lastU = pt.u;
    lastV = pt.v;
  }, { signal });

  function endPointer(e) {
    if (activePointerId !== e.pointerId) return;
    if (typeof canvas.releasePointerCapture === 'function' && canvas.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    activePointerId = null;
    lastU = null;
    lastV = null;
  }
  canvas.addEventListener('pointerup', endPointer, { signal });
  canvas.addEventListener('pointercancel', endPointer, { signal });

  canvas.addEventListener('keydown', (e) => {
    if (!unlocked || revealed) return;
    const step = e.shiftKey ? 0.1 : 0.05;
    if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); kbActive = true; kbU = clamp(kbU - step, 0.02, 0.98); updateKbReticle(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); kbActive = true; kbU = clamp(kbU + step, 0.02, 0.98); updateKbReticle(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); kbActive = true; kbV = clamp(kbV - step, 0.02, 0.98); updateKbReticle(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); kbActive = true; kbV = clamp(kbV + step, 0.02, 0.98); updateKbReticle(); }
    else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      kbActive = true;
      updateKbReticle();
      brushPoint(kbU, kbV);
    }
  }, { signal });

  revealBtn.addEventListener('click', () => revealAll(), { signal });

  function reset() {
    covGrid.fill(0);
    dabs = [];
    dabCounter = 0;
    uncoveredPct = 0;
    pickedIndex = null;
    hasBrushed = false;
    unlocked = predictOptions.length === 0;
    revealed = false;
    budgetExhausted = false;
    completedFired = false;
    activePinId = null;
    foundTargetIds.clear();
    kbActive = false;
    kbU = 0.5;
    kbV = 0.5;
    updateKbReticle();

    canvas.style.transition = 'none';
    canvas.style.opacity = '1';
    canvas.style.pointerEvents = 'auto';
    canvas.classList.toggle('is-locked', !unlocked);
    if (lockBanner) lockBanner.classList.toggle('is-hidden', unlocked);
    if (imgEl) imgEl.alt = preAlt;
    if (specimenEl) specimenEl.innerHTML = renderRevealSpecimenHtml(spec, false);

    optBtns.forEach((btn) => {
      btn.disabled = false;
      btn.classList.remove('is-picked', 'is-right', 'is-wrong');
      btn.setAttribute('aria-pressed', 'false');
    });

    pinsLayer.innerHTML = '';
    if (targetsCountEl) targetsCountEl.textContent = `0 / ${targets.length}`;
    if (pinDetailEl) {
      pinDetailEl.textContent = isBudgetSkin
        ? `Uncover ≥40% of each target region to drop verification pins (budget: ${budgetPct}% of plate).`
        : 'Brush across the plate or reveal the reference to inspect verification pins.';
    }

    feedbackEl.hidden = true;
    feedbackEl.innerHTML = '';
    feedbackEl.classList.remove('is-warn');
    revealBtn.disabled = !unlocked;
    meterNote.textContent = unlocked ? meta.brushHint : 'Select one prediction above to unlock brushing and plate reveal.';
    meterFill.classList.remove('is-done', 'is-warn');
    meterFill.classList.toggle('is-highlight', isBudgetSkin);

    if (c2d) {
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintRevealSurface(c2d, cssW, cssH, skin, surfaceSeed);
    }
    updateMeters();
  }

  resetBtn.addEventListener('click', reset, { signal });

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => syncCanvasSize(true));
    ro.observe(frameEl);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => syncCanvasSize(true), { signal });
  }
  syncCanvasSize(false);

  function destroy() {
    ac.abort();
    if (ro) {
      ro.disconnect();
      ro = null;
    }
    if (container._lsIxCleanup === destroy) {
      delete container._lsIxCleanup;
    }
  }
  container._lsIxCleanup = destroy;

  return {
    el: rootEl,
    reset,
    reveal: revealAll,
    destroy,
    getState: () => ({
      skin,
      unlocked,
      revealed,
      uncoveredPct: Math.round(uncoveredPct),
      pickedIndex,
      targetsFound: [...foundTargetIds],
      coverage: evaluateRevealCoverage(foundTargetIds, targets.length),
    }),
  };
}

/* ==========================================================================
 * LS-I2 · "You Draw It" Prediction Canvas ('curve' | 'overlay')
 * ========================================================================== */

function drawTexturedStrokeSegment(ctx, x0, y0, x1, y1, widthPx, isDarkGround, seed) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return;

  const angle = Math.atan2(dy, dx);
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const step = 1.35;
  const steps = Math.max(1, Math.ceil(dist / step));
  const rand = mulberry32(seed);

  const tones = isDarkGround
    ? ['#E47966', '#EC8D7A', '#C85645', '#F3A697']
    : ['#C41E25', '#B0252B', '#96191F', '#D43A40'];

  ctx.save();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    const w = widthPx * (0.9 + rand() * 0.22);

    ctx.fillStyle = isDarkGround ? 'rgba(228, 121, 102, 0.36)' : 'rgba(196, 30, 37, 0.34)';
    ctx.beginPath();
    ctx.ellipse(
      px + (rand() - 0.5) * 0.6,
      py + (rand() - 0.5) * 0.6,
      w * 0.58,
      w * 0.44,
      angle,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.fillStyle = isDarkGround ? 'rgba(244, 152, 134, 0.25)' : 'rgba(146, 22, 26, 0.22)';
    ctx.beginPath();
    ctx.arc(px, py, w * 0.26, 0, Math.PI * 2);
    ctx.fill();

    for (let g = 0; g < 6; g++) {
      const spread = (rand() - 0.5) * w * 1.18;
      const along = (rand() - 0.5) * step * 1.3;
      const gx = px + nx * spread + Math.cos(angle) * along;
      const gy = py + ny * spread + Math.sin(angle) * along;
      const gr = 0.55 + rand() * 1.15;
      ctx.globalAlpha = 0.24 + rand() * 0.44;
      ctx.fillStyle = tones[(rand() * tones.length) | 0];
      ctx.fillRect(gx - gr * 0.5, gy - gr * 0.5, gr, gr * (0.8 + rand() * 0.5));
    }
  }
  ctx.restore();
}

function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-9) return Math.hypot(px - ax, py - ay);
  const t = clamp((wx * vx + wy * vy) / len2, 0, 1);
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function normalizeOverlayPoints(pts) {
  if (!Array.isArray(pts) || !pts.length) return [];
  const parsed = pts.map(extractPointXY).filter(Boolean);
  if (!parsed.length) return [];
  const allUnit = parsed.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1);
  const mult = allUnit ? 100 : 1;
  return parsed.map(([x, y]) => [clamp(x * mult, 0, 100), clamp(y * mult, 0, 100)]);
}

function formatTickNum(v) {
  if (!Number.isFinite(v)) return '0';
  if (Math.abs(v) >= 100 || Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  return Number(v.toFixed(2)).toString();
}

/**
 * LS-I2: Mount a "You Draw It" prediction sketch canvas ('curve' | 'overlay').
 *
 * @param {HTMLElement} container
 * @param {Object} [cfg]
 * @param {Object} [ctx]
 * @returns {{ el: HTMLElement, getState: () => Object, reset: () => void, reveal: () => void, destroy: () => void } | null}
 */
export function mountDrawPredict(container, cfg = {}, ctx = {}) {
  if (!container) return null;
  ensureRevealDrawStyles();
  if (typeof container._lsIxCleanup === 'function') {
    container._lsIxCleanup();
  }

  const ac = new AbortController();
  const { signal } = ac;
  if (ctx?.signal) {
    if (ctx.signal.aborted) return null;
    ctx.signal.addEventListener('abort', () => destroy(), { once: true, signal });
  }

  const spec = cfg.drawPredict && typeof cfg.drawPredict === 'object' ? { ...cfg, ...cfg.drawPredict } : { ...cfg };
  const mode = spec.mode === 'overlay' ? 'overlay' : 'curve';
  const isOverlay = mode === 'overlay';
  const plateNo = spec.plateNo || (isOverlay ? 'LS-I2 · OVERLAY SKETCH' : 'LS-I2 · PREDICTION PLATE');
  const title = spec.title || '';
  const prompt = spec.prompt || '';
  const xLabel = spec.xLabel || '';
  const yLabel = spec.yLabel || '';
  const xTicks = Array.isArray(spec.xTicks) && spec.xTicks.length
    ? spec.xTicks.map(String)
    : ['0%', '25%', '50%', '75%', '100%'];
  const rawYRange = Array.isArray(spec.yRange) && spec.yRange.length >= 2 ? spec.yRange : [0, 100];
  const yMin = Number(rawYRange[0]);
  const yMax = Number(rawYRange[1]) > yMin ? Number(rawYRange[1]) : yMin + 100;
  const ySpan = yMax - yMin;
  const inferredUnit = yLabel.match(/\(([^()]{1,14})\)\s*$/)?.[1] || '';
  const yUnit = spec.yUnit != null ? String(spec.yUnit) : inferredUnit;
  const truthPoints = Array.isArray(spec.truthPoints) ? spec.truthPoints : [];
  const truthGeometry = Array.isArray(spec.truthGeometry) ? spec.truthGeometry : [];
  const truthLabel = spec.truthLabel || 'Reference curve';
  const peakNote = spec.peakNote || '';
  const tolerance = Number.isFinite(Number(spec.tolerance)) && Number(spec.tolerance) > 0
    ? Number(spec.tolerance)
    : (isOverlay ? 8 : ySpan * 0.16);
  const onComplete = typeof spec.onComplete === 'function' ? spec.onComplete : null;

  let curveTruthPts = [];
  if (!isOverlay && truthPoints.length) {
    const extracted = truthPoints.map(extractPointXY).filter(Boolean);
    if (extracted.length) {
      const maxX = Math.max(...extracted.map((p) => p[0]));
      const minX = Math.min(...extracted.map((p) => p[0]));
      const xDiv = maxX > 1.001 || minX < -0.001 ? Math.max(1e-6, maxX - minX) : 1;
      const xOff = maxX > 1.001 || minX < -0.001 ? minX : 0;
      curveTruthPts = extracted
        .map(([x, y]) => [clamp((x - xOff) / xDiv, 0, 1), y])
        .sort((a, b) => a[0] - b[0]);
    }
  }
  const evalTruth = !isOverlay && curveTruthPts.length ? buildPchipEvaluator(curveTruthPts) : null;

  let anchorPt = null;
  if (!isOverlay && spec.anchorStart) {
    if (Array.isArray(spec.anchorStart) && spec.anchorStart.length >= 2) {
      anchorPt = [clamp(Number(spec.anchorStart[0]), 0, 1), clamp(Number(spec.anchorStart[1]), yMin, yMax)];
    } else if (spec.anchorStart === true && curveTruthPts.length) {
      anchorPt = [curveTruthPts[0][0], clamp(curveTruthPts[0][1], yMin, yMax)];
    }
  }

  const rawImg = spec.baseImage || spec.imageSrc || spec.src || '';
  const imgSrc = isOverlay ? resolveAssetUrl(rawImg, ctx) : '';
  const { preAlt, postAlt } = resolveAltPair(spec, 'Unmarked reference plate awaiting geometric prediction sketch');

  const N_BINS = 120;
  const userBins = new Array(N_BINS).fill(null);
  const binVelocity = new Array(N_BINS).fill(0.4);
  let overlayStrokes = [];
  let kbStations = null;
  let kbStationIdx = 0;
  let kbOverlayCursor = { u: 0.5, v: 0.5, down: false, active: false };
  let kbCurveActive = false;

  let revealed = false;
  let animProgress = 0;
  let animRaf = null;
  let completedFired = false;
  let lastFit = null;
  const baseSeed = hashSeed(`ls-i2:${mode}:${title}:${xLabel}:${yLabel}`);

  const shellClass = isOverlay ? 'ls-ix-rd-shell is-stage' : 'ls-ix-rd-shell';

  container.innerHTML = `
    <section class="${shellClass}" data-ls-ix="draw-predict" data-mode="${esc(mode)}">
      <header class="ls-ix-rd-head">
        <div class="ls-ix-rd-head-left">
          <h3 class="ls-ix-rd-title">${esc(title || plateNo)}</h3>
        </div>
        <div class="ls-ix-rd-status" aria-live="polite">
          <div class="ls-ix-rd-legend" aria-label="Plot legend">
            <span class="ls-ix-rd-legend-item">
              <span class="ls-ix-rd-swatch is-stroke" aria-hidden="true"></span>
              <span>Your prediction</span>
            </span>
            <span class="ls-ix-rd-legend-item is-muted" data-truth-chip>
              <span class="ls-ix-rd-swatch is-truth" aria-hidden="true"></span>
              <span>${esc(truthLabel)}</span>
            </span>
          </div>
        </div>
      </header>
      ${prompt ? `<div class="ls-ix-rd-prompt">${esc(prompt)}</div>` : ''}
      <div class="ls-ix-rd-draw-stage${isOverlay ? ' is-overlay-stage' : ''}">
        <div class="ls-ix-rd-draw-wrap${isOverlay ? ' is-overlay-wrap' : ''}" data-draw-wrap>
          ${imgSrc ? `<img class="ls-ix-rd-img" data-overlay-img src="${esc(imgSrc)}" alt="${esc(preAlt)}" draggable="false">` : ''}
          <svg class="ls-ix-rd-draw-svg" data-grid-svg aria-hidden="true"></svg>
          <canvas class="ls-ix-rd-canvas" data-draw-canvas tabindex="0" role="application" aria-label="${esc(isOverlay
            ? 'Prediction geometric sketch canvas over reference plate. Drag to sketch, or use Arrow keys and Space to place strokes.'
            : `Prediction plot of ${yLabel || 'value'} versus ${xLabel || 'x'}. Drag across the grid to sketch, or use Left and Right arrows to pick a station and Up and Down arrows to set height.`)}"></canvas>
          <svg class="ls-ix-rd-draw-svg is-truth-layer" data-truth-svg aria-hidden="true"></svg>
        </div>
      </div>
      <div class="ls-ix-rd-feedback" data-feedback hidden role="status" aria-live="polite"></div>
      <div data-dp-specimen>${renderRevealSpecimenHtml(spec, false)}</div>
      <footer class="ls-ix-rd-rack">
        <div class="ls-ix-rd-rack-group">
          <button type="button" class="ls-ix-rd-btn is-primary" data-compare-btn disabled>Compare to Reference</button>
          ${isOverlay ? `<button type="button" class="ls-ix-rd-btn" data-undo-btn disabled>Undo Stroke</button>` : ''}
          <button type="button" class="ls-ix-rd-btn" data-reset-btn>Reset</button>
        </div>
        <div class="ls-ix-rd-rack-group">
          <span class="ls-ix-rd-readout" data-status-readout aria-live="polite">
            <span data-status-k>Sketch</span>
            <b data-status-v>${isOverlay ? 'Draw over plate' : '0% of grid'}</b>
          </span>
        </div>
      </footer>
    </section>
  `;

  typeset(container, ctx);

  const rootEl = container.querySelector('[data-ls-ix="draw-predict"]');
  const wrapEl = rootEl.querySelector('[data-draw-wrap]');
  const overlayImg = rootEl.querySelector('[data-overlay-img]');
  const gridSvg = rootEl.querySelector('[data-grid-svg]');
  const truthSvg = rootEl.querySelector('[data-truth-svg]');
  const canvas = rootEl.querySelector('[data-draw-canvas]');
  const c2d = canvas.getContext('2d');
  const compareBtn = rootEl.querySelector('[data-compare-btn]');
  const undoBtn = rootEl.querySelector('[data-undo-btn]');
  const resetBtn = rootEl.querySelector('[data-reset-btn]');
  const feedbackEl = rootEl.querySelector('[data-feedback]');
  const dpSpecimenEl = rootEl.querySelector('[data-dp-specimen]');
  const truthChip = rootEl.querySelector('[data-truth-chip]');
  const statusK = rootEl.querySelector('[data-status-k]');
  const statusV = rootEl.querySelector('[data-status-v]');

  if (overlayImg) {
    attachFrameAspectFromImage(wrapEl, overlayImg, 740, 460, spec.aspectRatio, signal);
  }

  let cssW = 760;
  let cssH = 380;
  let dpr = 1;
  let plot = { left: 88, right: 716, top: 40, bottom: 304, w: 628, h: 264 };

  function computePlotBox(w, h) {
    if (isOverlay) return { left: 0, right: w, top: 0, bottom: h, w, h };
    const narrow = w < 460;
    const left = narrow ? 66 : 86;
    const rightPad = narrow ? 24 : 40;
    const top = narrow ? 28 : 34;
    const bottomPad = xLabel ? (narrow ? 64 : 70) : 48;
    const pw = Math.max(80, w - left - rightPad);
    const ph = Math.max(80, h - top - bottomPad);
    return { left, right: left + pw, top, bottom: top + ph, w: pw, h: ph };
  }

  function xNormToPx(u) { return plot.left + clamp(u, 0, 1) * plot.w; }
  function yValToPx(yVal) { return plot.bottom - clamp((yVal - yMin) / ySpan, 0, 1) * plot.h; }
  function pxToXNorm(px) { return clamp((px - plot.left) / Math.max(1, plot.w), 0, 1); }
  function pxToYVal(py) { return yMin + clamp((plot.bottom - py) / Math.max(1, plot.h), 0, 1) * ySpan; }

  function computeYTicks() {
    if (Array.isArray(spec.yTicks) && spec.yTicks.length) {
      return spec.yTicks.map((t) => (
        typeof t === 'object'
          ? { v: Number(t.value), label: String(t.label) }
          : { v: Number(t), label: formatTickNum(Number(t)) }
      ));
    }
    const straddlesZero = yMin < 0 && yMax > 0;
    const count = straddlesZero ? 4 : (cssH < 320 ? 4 : 5);
    const out = [];
    for (let i = 0; i <= count; i++) {
      const v = yMin + (ySpan * i) / count;
      out.push({ v, label: formatTickNum(v) });
    }
    if (straddlesZero && !out.some((tk) => Math.abs(tk.v) < ySpan * 1e-4)) {
      const filtered = out.filter((tk) => Math.abs(tk.v) > ySpan * 0.09);
      filtered.push({ v: 0, label: '0' });
      filtered.sort((a, b) => a.v - b.v);
      return filtered;
    }
    return out;
  }

  function hasSketchData() {
    if (isOverlay) {
      let totalLen = 0;
      for (const s of overlayStrokes) {
        for (let i = 1; i < s.length; i++) {
          totalLen += Math.hypot((s[i].u - s[i - 1].u) * cssW, (s[i].v - s[i - 1].v) * cssH);
        }
      }
      return totalLen >= 34;
    }
    let filled = 0;
    for (let i = 0; i < N_BINS; i++) if (userBins[i] !== null) filled++;
    return (filled / N_BINS) >= 0.35;
  }

  function filledCoveragePct() {
    let filled = 0;
    for (let i = 0; i < N_BINS; i++) if (userBins[i] !== null) filled++;
    return Math.round((filled / N_BINS) * 100);
  }

  function updateControlsState() {
    const ready = hasSketchData();
    compareBtn.disabled = revealed || !ready;
    if (undoBtn) undoBtn.disabled = revealed || overlayStrokes.length === 0;
    if (revealed) return;
    if (isOverlay) {
      statusK.textContent = 'Sketch';
      statusV.textContent = ready
        ? `${overlayStrokes.length} stroke${overlayStrokes.length === 1 ? '' : 's'} · ready`
        : 'Draw over plate';
    } else {
      const pct = filledCoveragePct();
      statusK.textContent = 'Grid sketched';
      statusV.textContent = ready ? `${pct}% · ready` : `${pct}% (min 35%)`;
    }
  }

  function renderGridSvg() {
    gridSvg.innerHTML = '';
    gridSvg.setAttribute('viewBox', `0 0 ${cssW} ${cssH}`);

    if (isOverlay) {
      const m = 10;
      const l = 12;
      const g = svgEl('g', { stroke: 'rgba(236, 230, 218, 0.34)', 'stroke-width': 1, fill: 'none' });
      g.appendChild(svgEl('path', {
        d: `M${m},${m + l} V${m} H${m + l} M${cssW - m - l},${m} H${cssW - m} V${m + l} M${m},${cssH - m - l} V${cssH - m} H${m + l} M${cssW - m - l},${cssH - m} H${cssW - m} V${cssH - m - l}`,
      }));
      gridSvg.appendChild(g);
      return;
    }

    const ink = readToken(rootEl, '--ls-diagram-vellum-ink', '#191816');
    const inkMuted = readToken(rootEl, '--ls-ink-paper-2', '#524E46');
    const plateEdge = readToken(rootEl, '--ls-surface-plate-edge', '#E8E0CC');
    const accentPrimary = readToken(rootEl, '--ls-accent-primary', '#C41E25');
    const paper = readToken(rootEl, '--ls-surface-paper', '#F6F6F3');

    const defs = svgEl('defs');
    const frameHatchId = `ls-ix-frame-hatch-${baseSeed}`;
    const framePat = svgEl('pattern', {
      id: frameHatchId, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)',
    });
    framePat.appendChild(svgEl('line', {
      x1: 0, y1: 0, x2: 0, y2: 7, stroke: ink, 'stroke-opacity': '0.24', 'stroke-width': '0.85',
    }));
    defs.appendChild(framePat);

    const patId = `ls-ix-hatch-${baseSeed}`;
    const pat = svgEl('pattern', {
      id: patId, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)',
    });
    pat.appendChild(svgEl('line', {
      x1: 0, y1: 0, x2: 0, y2: 6, stroke: ink, 'stroke-opacity': '0.075', 'stroke-width': '0.75',
    }));
    defs.appendChild(pat);
    gridSvg.appendChild(defs);

    const narrow = cssW < 460;
    const outer = narrow ? 6 : 10;
    const inner = narrow ? 15 : 22;
    const band = inner - outer;
    const frameGroup = svgEl('g', { 'data-frame-border': '1' });
    frameGroup.appendChild(svgEl('path', {
      d: `M ${outer},${outer} H ${cssW - outer} V ${cssH - outer} H ${outer} Z M ${inner},${inner} V ${cssH - inner} H ${cssW - inner} V ${inner} Z`,
      fill: `url(#${frameHatchId})`,
      'fill-rule': 'evenodd',
    }));
    const corners = [
      [outer, outer], [cssW - inner, outer], [outer, cssH - inner], [cssW - inner, cssH - inner],
    ];
    for (const [cx, cy] of corners) {
      frameGroup.appendChild(svgEl('rect', {
        x: cx, y: cy, width: band, height: band, fill: plateEdge, stroke: ink, 'stroke-width': '0.75', opacity: '0.88',
      }));
    }
    frameGroup.appendChild(svgEl('rect', {
      x: outer, y: outer, width: Math.max(0, cssW - outer * 2), height: Math.max(0, cssH - outer * 2),
      fill: 'none', stroke: ink, 'stroke-width': '1.75',
    }));
    frameGroup.appendChild(svgEl('rect', {
      x: inner, y: inner, width: Math.max(0, cssW - inner * 2), height: Math.max(0, cssH - inner * 2),
      fill: 'none', stroke: ink, 'stroke-width': '0.8', opacity: '0.8',
    }));
    gridSvg.appendChild(frameGroup);

    gridSvg.appendChild(svgEl('rect', {
      x: plot.left, y: plot.bottom, width: plot.w, height: 5, fill: `url(#${patId})`,
    }));

    const yTicks = computeYTicks();
    const hasZeroAxis = yMin < 0 && yMax > 0;
    const plateBg = readToken(rootEl, '--ls-surface-plate', '#F4EFE4');
    const gridGroup = svgEl('g', { fill: 'none' });
    const axisTextGroup = svgEl('g', {
      'font-family': "ui-monospace, 'SF Mono', Menlo, monospace",
      'font-size': '12',
      'font-weight': '600',
      fill: ink,
    });

    let zeroTickDrawn = false;
    yTicks.forEach((tk, idx) => {
      const isZero = hasZeroAxis && Math.abs(tk.v) < ySpan * 1e-4;
      const py = Math.round(yValToPx(tk.v)) + 0.5;
      if (isZero) {
        zeroTickDrawn = true;
        gridGroup.appendChild(svgEl('line', {
          x1: plot.left, y1: py, x2: plot.right, y2: py,
          stroke: ink, 'stroke-opacity': '0.68', 'stroke-width': '1.3', 'stroke-dasharray': '7 4',
          'data-equilibrium-axis': '1',
        }));
      } else {
        gridGroup.appendChild(svgEl('line', {
          x1: plot.left, y1: py, x2: plot.right, y2: py,
          stroke: ink, 'stroke-opacity': idx === 0 ? '0.24' : '0.13', 'stroke-width': idx === 0 ? '0.9' : '0.65',
        }));
      }
      gridGroup.appendChild(svgEl('line', {
        x1: plot.left - 5, y1: py, x2: plot.left, y2: py,
        stroke: ink, 'stroke-opacity': isZero ? '0.92' : '0.78', 'stroke-width': isZero ? '1.35' : '1.05',
      }));
      axisTextGroup.appendChild(svgEl('text', {
        x: plot.left - 9, y: py + 4, 'text-anchor': 'end',
        'font-weight': isZero ? '700' : '600',
      }, isZero ? '0' : tk.label));
    });

    if (hasZeroAxis) {
      const py0 = Math.round(yValToPx(0)) + 0.5;
      if (!zeroTickDrawn) {
        gridGroup.appendChild(svgEl('line', {
          x1: plot.left, y1: py0, x2: plot.right, y2: py0,
          stroke: ink, 'stroke-opacity': '0.68', 'stroke-width': '1.3', 'stroke-dasharray': '7 4',
          'data-equilibrium-axis': '1',
        }));
        gridGroup.appendChild(svgEl('line', {
          x1: plot.left - 5, y1: py0, x2: plot.left, y2: py0,
          stroke: ink, 'stroke-opacity': '0.92', 'stroke-width': '1.35',
        }));
        axisTextGroup.appendChild(svgEl('text', {
          x: plot.left - 9, y: py0 + 4, 'text-anchor': 'end', 'font-weight': '700',
        }, '0'));
      }
      if (plot.w >= 320) {
        axisTextGroup.appendChild(svgEl('text', {
          x: plot.right - 8, y: py0 - 7, 'text-anchor': 'end',
          'font-size': '12', 'font-weight': '700', fill: ink,
          stroke: plateBg, 'stroke-width': '4', 'paint-order': 'stroke',
        }, 'y = 0 equilibrium'));
      }
    }

    const nX = xTicks.length;
    const maxTickChars = Math.max(...xTicks.map((s) => s.length), 3);
    const minLabelPitch = Math.max(44, maxTickChars * 7.8 + 14);
    const maxVisibleLabels = Math.max(2, Math.floor(plot.w / minLabelPitch) + 1);
    const labelStep = nX > maxVisibleLabels ? Math.ceil((nX - 1) / (maxVisibleLabels - 1)) : 1;

    xTicks.forEach((label, idx) => {
      const u = nX > 1 ? idx / (nX - 1) : 0.5;
      const px = Math.round(xNormToPx(u)) + 0.5;
      gridGroup.appendChild(svgEl('line', {
        x1: px, y1: plot.top, x2: px, y2: plot.bottom,
        stroke: ink, 'stroke-opacity': idx === 0 ? '0.18' : '0.10', 'stroke-width': '0.6',
      }));
      gridGroup.appendChild(svgEl('line', {
        x1: px, y1: plot.bottom, x2: px, y2: plot.bottom + 5,
        stroke: ink, 'stroke-opacity': '0.72', 'stroke-width': '1.05',
      }));
      const showLabel = idx === 0 || idx === nX - 1 || (idx % labelStep === 0 && (nX - 1 - idx) >= labelStep * 0.65);
      if (showLabel) {
        const anchor = idx === 0 ? 'start' : (idx === nX - 1 ? 'end' : 'middle');
        axisTextGroup.appendChild(svgEl('text', {
          x: px, y: plot.bottom + 20, 'text-anchor': anchor,
        }, label));
      }
    });

    gridGroup.appendChild(svgEl('path', {
      d: `M${plot.left},${plot.top} V${plot.bottom} H${plot.right}`,
      stroke: ink, 'stroke-width': '1.75', 'stroke-linecap': 'square',
    }));

    gridSvg.appendChild(gridGroup);
    gridSvg.appendChild(axisTextGroup);

    const labelGroup = svgEl('g', {
      'font-family': "'Literata', Georgia, serif", 'font-size': '13.5', 'font-weight': '600', fill: ink,
    });
    if (xLabel) {
      labelGroup.appendChild(svgEl('text', {
        x: plot.left + plot.w * 0.5, y: cssH - (narrow ? 24 : 30), 'text-anchor': 'middle',
      }, xLabel));
    }
    if (yLabel) {
      const yx = narrow ? 28 : 37;
      const yy = plot.top + plot.h * 0.5;
      labelGroup.appendChild(svgEl('text', {
        x: yx, y: yy, 'text-anchor': 'middle', transform: `rotate(-90 ${yx} ${yy})`,
      }, yLabel));
    }
    gridSvg.appendChild(labelGroup);

    if (anchorPt) {
      const ax = xNormToPx(anchorPt[0]);
      const ay = yValToPx(anchorPt[1]);
      const ag = svgEl('g');
      ag.appendChild(svgEl('circle', {
        cx: ax, cy: ay, r: 8.5, fill: 'none', stroke: accentPrimary, 'stroke-opacity': '0.45', 'stroke-width': '1',
      }));
      ag.appendChild(svgEl('circle', {
        cx: ax, cy: ay, r: 4.2, fill: accentPrimary, stroke: paper, 'stroke-width': '1.2',
      }));
      const lx = ax + 49 > plot.right ? ax - 13 : ax + 13;
      const anchorAlign = lx < ax ? 'end' : 'start';
      const ly = clamp(ay - 10, plot.top + 16, plot.bottom - 10);
      ag.appendChild(svgEl('text', {
        x: lx, y: ly, 'text-anchor': anchorAlign,
        'font-family': "'Archivo', system-ui, sans-serif", 'font-size': '12', 'font-weight': '700', fill: accentPrimary,
        stroke: plateBg, 'stroke-width': '4', 'paint-order': 'stroke',
      }, 'Start'));
      gridSvg.appendChild(ag);
    }

    const anySketched = userBins.some((v) => v !== null);
    if (!anySketched && !revealed) {
      gridSvg.appendChild(svgEl('text', {
        x: plot.right - 12, y: plot.top + 20, 'text-anchor': 'end',
        'font-family': "'Literata', Georgia, serif", 'font-style': 'italic', 'font-size': '13',
        fill: ink, opacity: '0.86',
      }, 'Sketch your prediction across the grid →'));
    }
  }

  function renderSketchCanvas() {
    if (!c2d) return;
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    c2d.clearRect(0, 0, cssW, cssH);

    if (isOverlay) {
      overlayStrokes.forEach((stroke, sIdx) => {
        for (let i = 1; i < stroke.length; i++) {
          const p0 = stroke[i - 1];
          const p1 = stroke[i];
          drawTexturedStrokeSegment(
            c2d,
            p0.u * cssW, p0.v * cssH, p1.u * cssW, p1.v * cssH,
            p1.w || 4.2, true, baseSeed ^ ((sIdx + 1) * 100003 + i * 7919),
          );
        }
      });
      if (kbOverlayCursor.active && !revealed) {
        const cx = kbOverlayCursor.u * cssW;
        const cy = kbOverlayCursor.v * cssH;
        c2d.save();
        c2d.strokeStyle = kbOverlayCursor.down ? '#E47966' : '#E4A545';
        c2d.lineWidth = 1.5;
        c2d.beginPath();
        c2d.arc(cx, cy, 8, 0, Math.PI * 2);
        c2d.moveTo(cx - 12, cy); c2d.lineTo(cx + 12, cy);
        c2d.moveTo(cx, cy - 12); c2d.lineTo(cx, cy + 12);
        c2d.stroke();
        c2d.restore();
      }
      return;
    }

    const displayY = userBins.map((val, i) => {
      if (val === null) return null;
      const prev = i > 0 ? userBins[i - 1] : null;
      const next = i < N_BINS - 1 ? userBins[i + 1] : null;
      if (prev !== null && next !== null) return prev * 0.22 + val * 0.56 + next * 0.22;
      return val;
    });

    let prevX = null;
    let prevY = null;
    for (let i = 0; i < N_BINS; i++) {
      const yVal = displayY[i];
      if (yVal === null) {
        prevX = null;
        prevY = null;
        continue;
      }
      const u = i / (N_BINS - 1);
      const px = xNormToPx(u);
      const py = yValToPx(yVal);
      const speed = clamp(binVelocity[i] ?? 0.4, 0, 1);
      const wPx = 5.4 - speed * 2.3;
      if (prevX !== null) {
        drawTexturedStrokeSegment(c2d, prevX, prevY, px, py, wPx, false, baseSeed ^ (i * 2654435761));
      } else {
        drawTexturedStrokeSegment(c2d, px - 0.8, py, px + 0.8, py, wPx, false, baseSeed ^ (i * 2654435761));
      }
      prevX = px;
      prevY = py;
    }

    if (kbCurveActive && !revealed && kbStations) {
      const st = kbStations[kbStationIdx];
      if (st) {
        const sx = xNormToPx(st.u);
        const sy = yValToPx(st.y);
        c2d.save();
        c2d.strokeStyle = readToken(rootEl, '--ls-accent-compare-paper', '#1E63B0');
        c2d.lineWidth = 1.6;
        c2d.setLineDash([3, 3]);
        c2d.beginPath();
        c2d.moveTo(sx, plot.top);
        c2d.lineTo(sx, plot.bottom);
        c2d.stroke();
        c2d.setLineDash([]);
        c2d.fillStyle = readToken(rootEl, '--ls-accent-primary', '#C41E25');
        c2d.strokeStyle = readToken(rootEl, '--ls-surface-plate', '#F4EFE4');
        c2d.lineWidth = 2;
        c2d.beginPath();
        c2d.arc(sx, sy, 6, 0, Math.PI * 2);
        c2d.fill();
        c2d.stroke();
        c2d.restore();
      }
    }
  }

  function renderOverlayTruthSvg(progress) {
    const shapes = truthGeometry.length
      ? truthGeometry
      : (truthPoints.length ? [{ type: 'polyline', points: normalizeOverlayPoints(truthPoints), label: truthLabel }] : []);
    if (!shapes.length) return;

    const p = clamp(progress, 0, 1);
    const g = svgEl('g', { opacity: p.toFixed(3) });
    const shapesGroup = svgEl('g');
    const labelsGroup = svgEl('g');
    g.appendChild(shapesGroup);
    g.appendChild(labelsGroup);
    const placedLabels = [];

    const compareStage = readToken(rootEl, '--ls-accent-compare-stage', '#8FCAFF');
    const highlight = readToken(rootEl, '--ls-accent-highlight', '#E4A545');
    const stageBg = readToken(rootEl, '--ls-surface-stage', '#111110');
    const stageInk = readToken(rootEl, '--ls-ink-stage', '#ECE6DA');

    shapes.forEach((sh) => {
      const type = sh.type || 'polyline';
      const color = sh.color || compareStage;
      const drawStroke = (el) => {
        const casing = el.cloneNode(false);
        casing.setAttribute('stroke', stageBg);
        casing.setAttribute('stroke-opacity', '0.78');
        casing.setAttribute('stroke-width', '5');
        casing.setAttribute('fill', 'none');
        shapesGroup.appendChild(casing);
        el.setAttribute('stroke', color);
        el.setAttribute('stroke-width', '2.35');
        el.setAttribute('fill', type === 'polygon' || type === 'circle' ? 'rgba(143, 202, 255, 0.14)' : 'none');
        shapesGroup.appendChild(el);
      };

      let labelAnchor = null;

      if (type === 'circle') {
        const cx = (Number(sh.cx ?? sh.x ?? 50) / 100) * cssW;
        const cy = (Number(sh.cy ?? sh.y ?? 50) / 100) * cssH;
        const r = (Number(sh.r ?? 12) / 100) * Math.min(cssW, cssH) * (0.4 + 0.6 * p);
        drawStroke(svgEl('circle', { cx: cx.toFixed(1), cy: cy.toFixed(1), r: r.toFixed(1) }));
        shapesGroup.appendChild(svgEl('path', {
          d: `M${cx - 5},${cy} H${cx + 5} M${cx},${cy - 5} V${cy + 5}`,
          stroke: highlight, 'stroke-width': '1.2',
        }));
        labelAnchor = { x: cx, y: Math.max(24, cy - r - 12) };
      } else if (type === 'point') {
        const px = (Number(sh.x ?? 50) / 100) * cssW;
        const py = (Number(sh.y ?? 50) / 100) * cssH;
        shapesGroup.appendChild(svgEl('circle', { cx: px, cy: py, r: 9, fill: 'none', stroke: highlight, 'stroke-width': '1.4' }));
        shapesGroup.appendChild(svgEl('circle', { cx: px, cy: py, r: 3.5, fill: highlight, stroke: stageBg, 'stroke-width': '1' }));
        labelAnchor = { x: px, y: Math.max(24, py - 18) };
      } else {
        const pts = normalizeOverlayPoints(sh.points || []);
        if (pts.length >= 2) {
          const coords = pts.map(([xp, yp]) => [(xp / 100) * cssW, (yp / 100) * cssH]);
          const d = coords.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
            + (type === 'polygon' ? ' Z' : '');
          drawStroke(svgEl('path', {
            d,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'stroke-dasharray': type === 'ray' ? '7 4' : null,
          }));
          coords.forEach(([x, y]) => {
            shapesGroup.appendChild(svgEl('circle', {
              cx: x.toFixed(1), cy: y.toFixed(1), r: 3.2, fill: highlight, stroke: stageBg, 'stroke-width': '1.2',
            }));
          });
          const mid = coords.length === 2
            ? [(coords[0][0] + coords[1][0]) * 0.5, (coords[0][1] + coords[1][1]) * 0.5]
            : coords[Math.floor(coords.length / 2)];
          labelAnchor = { x: mid[0], y: Math.max(24, mid[1] - 14) };
        }
      }

      if (sh.label && labelAnchor && p > 0.65) {
        const textStr = String(sh.label);
        const estW = Math.min(cssW - 24, textStr.length * 7.2 + 16);
        const lx = clamp(labelAnchor.x, estW * 0.5 + 10, cssW - estW * 0.5 - 10);
        let ly = clamp(labelAnchor.y, 24, cssH - 18);
        for (let attempt = 0; attempt < 5; attempt++) {
          const hit = placedLabels.find((prev) => (
            Math.abs(prev.x - lx) < (prev.w + estW) * 0.54 + 8
            && Math.abs(prev.y - ly) < 28
          ));
          if (!hit) break;
          ly = clamp(ly >= hit.y ? hit.y + 28 : hit.y - 28, 24, cssH - 18);
        }
        placedLabels.push({ x: lx, y: ly, w: estW });
        labelsGroup.appendChild(svgEl('rect', {
          x: (lx - estW * 0.5).toFixed(1), y: (ly - 15).toFixed(1),
          width: estW.toFixed(1), height: 22, rx: 2,
          fill: 'rgba(17, 17, 16, 0.90)', stroke: compareStage, 'stroke-opacity': '0.6', 'stroke-width': '1',
        }));
        labelsGroup.appendChild(svgEl('text', {
          x: lx.toFixed(1), y: ly.toFixed(1), 'text-anchor': 'middle',
          'font-family': "'Archivo', system-ui, sans-serif", 'font-size': '12', 'font-weight': '660', fill: stageInk,
        }, textStr));
      }
    });

    truthSvg.appendChild(g);
  }

  function renderTruthSvg(progress) {
    truthSvg.innerHTML = '';
    if (!revealed || progress <= 0) return;
    truthSvg.setAttribute('viewBox', `0 0 ${cssW} ${cssH}`);

    if (isOverlay) {
      renderOverlayTruthSvg(progress);
      return;
    }
    if (!evalTruth) return;

    const compareColor = readToken(rootEl, '--ls-accent-compare-paper', '#1E63B0');
    const plateBg = readToken(rootEl, '--ls-surface-plate', '#F4EFE4');

    const defs = svgEl('defs');
    const clipId = `ls-ix-reveal-clip-${baseSeed}`;
    const clip = svgEl('clipPath', { id: clipId });
    clip.appendChild(svgEl('rect', {
      x: plot.left - 4, y: plot.top - 8,
      width: (plot.w + 8) * clamp(progress, 0, 1), height: plot.h + 16,
    }));
    defs.appendChild(clip);

    const errHatchId = `ls-ix-err-hatch-${baseSeed}`;
    const errPat = svgEl('pattern', {
      id: errHatchId, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-45)',
    });
    errPat.appendChild(svgEl('line', {
      x1: 0, y1: 0, x2: 0, y2: 7, stroke: compareColor, 'stroke-opacity': '0.18', 'stroke-width': '1',
    }));
    defs.appendChild(errPat);
    truthSvg.appendChild(defs);

    const layer = svgEl('g', { 'clip-path': `url(#${clipId})` });

    let segStart = -1;
    const emitRibbon = (a, b) => {
      if (b - a < 1) return;
      const topPts = [];
      const botPts = [];
      let sumErr = 0;
      for (let i = a; i <= b; i++) {
        const u = i / (N_BINS - 1);
        const px = xNormToPx(u);
        const uY = yValToPx(userBins[i]);
        const tVal = evalTruth(u);
        const tY = yValToPx(tVal);
        sumErr += Math.abs(userBins[i] - tVal);
        topPts.push(`${px.toFixed(1)},${uY.toFixed(1)}`);
        botPts.unshift(`${px.toFixed(1)},${tY.toFixed(1)}`);
      }
      const meanSegErr = sumErr / (b - a + 1);
      const polyD = `M${topPts.join(' L')} L${botPts.join(' L')} Z`;
      layer.appendChild(svgEl('path', {
        d: polyD,
        fill: meanSegErr <= tolerance ? 'rgba(31, 94, 50, 0.14)' : 'rgba(30, 99, 176, 0.14)',
      }));
      layer.appendChild(svgEl('path', {
        d: polyD, fill: `url(#${errHatchId})`, opacity: '0.85',
      }));
    };

    for (let i = 0; i < N_BINS; i++) {
      if (userBins[i] !== null) {
        if (segStart < 0) segStart = i;
      } else if (segStart >= 0) {
        emitRibbon(segStart, i - 1);
        segStart = -1;
      }
    }
    if (segStart >= 0) emitRibbon(segStart, N_BINS - 1);

    const sampleN = 140;
    const pathCoords = [];
    for (let i = 0; i <= sampleN; i++) {
      const u = i / sampleN;
      pathCoords.push(`${i === 0 ? 'M' : 'L'}${xNormToPx(u).toFixed(1)},${yValToPx(evalTruth(u)).toFixed(1)}`);
    }
    const curveD = pathCoords.join(' ');

    layer.appendChild(svgEl('path', {
      d: curveD, fill: 'none', stroke: plateBg, 'stroke-width': '5.2', 'stroke-opacity': '0.85',
      'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }));
    layer.appendChild(svgEl('path', {
      d: curveD, fill: 'none', stroke: compareColor, 'stroke-width': '2.6',
      'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }));

    if (curveTruthPts.length <= 18) {
      curveTruthPts.forEach(([u, y]) => {
        layer.appendChild(svgEl('circle', {
          cx: xNormToPx(u).toFixed(1), cy: yValToPx(y).toFixed(1), r: 3.1,
          fill: plateBg, stroke: compareColor, 'stroke-width': '1.6',
        }));
      });
    }

    truthSvg.appendChild(layer);
  }

  function syncSize() {
    const rect = wrapEl.getBoundingClientRect();
    cssW = Math.max(220, Math.round(rect.width || 720));
    cssH = Math.max(220, Math.round(rect.height || 360));
    dpr = Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2);
    plot = computePlotBox(cssW, cssH);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    renderGridSvg();
    renderSketchCanvas();
    if (revealed) renderTruthSvg(animProgress);
  }

  let activePointerId = null;
  let lastBin = null;
  let lastYVal = null;
  let lastTime = 0;
  let lastPx = null;
  let lastPy = null;
  let smoothSpeed = 0.35;

  function writeCurveRange(b0, y0, b1, y1, spd) {
    const lo = Math.min(b0, b1);
    const hi = Math.max(b0, b1);
    for (let b = lo; b <= hi; b++) {
      const t = lo === hi ? 1 : (b - b0) / (b1 - b0);
      userBins[b] = clamp(y0 + (y1 - y0) * clamp(t, 0, 1), yMin, yMax);
      binVelocity[b] = spd;
    }
  }

  function pointerToLocal(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      x: clamp(e.clientX - r.left, 0, r.width),
      y: clamp(e.clientY - r.top, 0, r.height),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (revealed) return;
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    kbCurveActive = false;
    kbOverlayCursor.active = false;
    activePointerId = e.pointerId;
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        reportDiagnostic('POINTER_CAPTURE_ERR', 'mountDrawPredict', err, ctx);
      }
    }
    const pt = pointerToLocal(e);
    if (!pt) return;
    lastTime = performance.now();
    lastPx = pt.x;
    lastPy = pt.y;
    smoothSpeed = 0.25;

    if (isOverlay) {
      const u = clamp(pt.x / Math.max(1, cssW), 0, 1);
      const v = clamp(pt.y / Math.max(1, cssH), 0, 1);
      overlayStrokes.push([{ u, v, w: 4.8 }, { u: clamp(u + 0.001, 0, 1), v, w: 4.8 }]);
      renderSketchCanvas();
      updateControlsState();
      return;
    }

    const hadAny = userBins.some((v) => v !== null);
    const u = pxToXNorm(pt.x);
    const yVal = pxToYVal(pt.y);
    const bin = Math.round(u * (N_BINS - 1));
    userBins[bin] = yVal;
    binVelocity[bin] = smoothSpeed;
    lastBin = bin;
    lastYVal = yVal;
    if (!hadAny) renderGridSvg();
    renderSketchCanvas();
    updateControlsState();
  }, { signal });

  canvas.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId || revealed) return;
    e.preventDefault();
    const pt = pointerToLocal(e);
    if (!pt) return;
    const now = performance.now();
    const dt = Math.max(4, now - lastTime);
    const dist = Math.hypot(pt.x - lastPx, pt.y - lastPy);
    const instSpeed = clamp((dist / dt) / 1.4, 0, 1);
    smoothSpeed = smoothSpeed * 0.72 + instSpeed * 0.28;
    lastTime = now;
    lastPx = pt.x;
    lastPy = pt.y;

    if (isOverlay) {
      const stroke = overlayStrokes[overlayStrokes.length - 1];
      if (!stroke) return;
      const u = clamp(pt.x / Math.max(1, cssW), 0, 1);
      const v = clamp(pt.y / Math.max(1, cssH), 0, 1);
      stroke.push({ u, v, w: 5.4 - smoothSpeed * 2.1 });
      renderSketchCanvas();
      updateControlsState();
      return;
    }

    const u = pxToXNorm(pt.x);
    const yVal = pxToYVal(pt.y);
    const bin = Math.round(u * (N_BINS - 1));
    if (lastBin !== null) writeCurveRange(lastBin, lastYVal, bin, yVal, smoothSpeed);
    else {
      userBins[bin] = yVal;
      binVelocity[bin] = smoothSpeed;
    }
    lastBin = bin;
    lastYVal = yVal;
    renderSketchCanvas();
    updateControlsState();
  }, { signal });

  function endPointer(e) {
    if (activePointerId !== e.pointerId) return;
    if (typeof canvas.releasePointerCapture === 'function' && canvas.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    activePointerId = null;
    lastBin = null;
    lastYVal = null;
  }
  canvas.addEventListener('pointerup', endPointer, { signal });
  canvas.addEventListener('pointercancel', endPointer, { signal });

  function ensureKbStations() {
    if (kbStations) return;
    const count = Math.max(5, Math.min(xTicks.length, 9));
    const midY = yMin + ySpan * 0.5;
    kbStations = Array.from({ length: count }, (_, i) => ({
      u: i / (count - 1),
      y: anchorPt && i === 0 ? anchorPt[1] : midY,
      touched: Boolean(anchorPt && i === 0),
    }));
  }

  function applyKbStationsToBins() {
    if (!kbStations) return;
    const touched = kbStations.filter((s) => s.touched);
    if (!touched.length) return;
    userBins.fill(null);
    if (touched.length === 1) {
      const b = Math.round(touched[0].u * (N_BINS - 1));
      userBins[b] = touched[0].y;
      binVelocity[b] = 0.3;
    } else {
      for (let k = 0; k < touched.length - 1; k++) {
        const s0 = touched[k];
        const s1 = touched[k + 1];
        writeCurveRange(
          Math.round(s0.u * (N_BINS - 1)), s0.y,
          Math.round(s1.u * (N_BINS - 1)), s1.y,
          0.3,
        );
      }
    }
  }

  canvas.addEventListener('keydown', (e) => {
    if (revealed) return;
    if (isOverlay) {
      const step = e.shiftKey ? 0.08 : 0.035;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        kbOverlayCursor.active = true;
        if (e.key === ' ') {
          kbOverlayCursor.down = !kbOverlayCursor.down;
          if (kbOverlayCursor.down) {
            overlayStrokes.push([{ u: kbOverlayCursor.u, v: kbOverlayCursor.v, w: 4.5 }]);
          }
        } else {
          if (e.key === 'ArrowLeft') kbOverlayCursor.u = clamp(kbOverlayCursor.u - step, 0.02, 0.98);
          if (e.key === 'ArrowRight') kbOverlayCursor.u = clamp(kbOverlayCursor.u + step, 0.02, 0.98);
          if (e.key === 'ArrowUp') kbOverlayCursor.v = clamp(kbOverlayCursor.v - step, 0.02, 0.98);
          if (e.key === 'ArrowDown') kbOverlayCursor.v = clamp(kbOverlayCursor.v + step, 0.02, 0.98);
          if (kbOverlayCursor.down && overlayStrokes.length) {
            overlayStrokes[overlayStrokes.length - 1].push({ u: kbOverlayCursor.u, v: kbOverlayCursor.v, w: 4.4 });
          }
        }
        renderSketchCanvas();
        updateControlsState();
      }
      return;
    }

    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      ensureKbStations();
      kbCurveActive = true;
      const yStep = ySpan * (e.shiftKey ? 0.02 : 0.06);
      if (e.key === 'ArrowLeft') kbStationIdx = clamp(kbStationIdx - 1, 0, kbStations.length - 1);
      if (e.key === 'ArrowRight') kbStationIdx = clamp(kbStationIdx + 1, 0, kbStations.length - 1);
      const st = kbStations[kbStationIdx];
      if (e.key === 'ArrowUp') { st.y = clamp(st.y + yStep, yMin, yMax); st.touched = true; }
      if (e.key === 'ArrowDown') { st.y = clamp(st.y - yStep, yMin, yMax); st.touched = true; }
      st.touched = true;
      applyKbStationsToBins();
      renderGridSvg();
      renderSketchCanvas();
      updateControlsState();
      const tickIdx = Math.round(st.u * (xTicks.length - 1));
      statusK.textContent = xTicks[tickIdx] || `x=${Math.round(st.u * 100)}%`;
      statusV.textContent = `${formatTickNum(st.y)}${yUnit ? ` ${yUnit}` : ''}`;
    }
  }, { signal });

  function evaluateFit() {
    if (isOverlay) {
      const shapes = truthGeometry.length
        ? truthGeometry
        : (truthPoints.length ? [{ type: 'polyline', points: normalizeOverlayPoints(truthPoints) }] : []);
      const allPts = [];
      for (const s of overlayStrokes) {
        for (const p of s) allPts.push([p.u * 100, p.v * 100]);
      }
      if (!allPts.length || !shapes.length) {
        return { mae: 0, rmse: 0, normalizedRmse: 0, withinTolerance: true, band: 'Sketch compared', shortBand: 'Compared', isWarn: false };
      }
      let sumD = 0;
      let sumD2 = 0;
      for (const [px, py] of allPts) {
        let best = Infinity;
        for (const sh of shapes) {
          const t = sh.type || 'polyline';
          if (t === 'circle') {
            const cx = Number(sh.cx ?? sh.x ?? 50);
            const cy = Number(sh.cy ?? sh.y ?? 50);
            const r = Number(sh.r ?? 12);
            best = Math.min(best, Math.abs(Math.hypot(px - cx, py - cy) - r));
          } else if (t === 'point') {
            best = Math.min(best, Math.hypot(px - Number(sh.x ?? 50), py - Number(sh.y ?? 50)));
          } else {
            const pts = normalizeOverlayPoints(sh.points || []);
            for (let i = 0; i < pts.length - 1; i++) {
              best = Math.min(best, pointToSegmentDist(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
            }
            if (t === 'polygon' && pts.length > 2) {
              best = Math.min(best, pointToSegmentDist(px, py, pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]));
            }
          }
        }
        if (Number.isFinite(best)) {
          sumD += best;
          sumD2 += best * best;
        }
      }
      const mae = sumD / allPts.length;
      const rmse = Math.sqrt(sumD2 / allPts.length);
      const band = mae <= tolerance * 0.65
        ? 'Close geometric match'
        : (mae <= tolerance ? 'Aligned with reference geometry' : 'Geometry diverges from reference');
      const shortBand = mae <= tolerance * 0.65 ? 'Close match' : (mae <= tolerance ? 'Aligned' : 'Diverged');
      return {
        mae: Number(mae.toFixed(1)),
        rmse: Number(rmse.toFixed(1)),
        normalizedRmse: Number((rmse / 100).toFixed(4)),
        withinTolerance: mae <= tolerance,
        band,
        shortBand,
        isWarn: mae > tolerance,
      };
    }

    if (!evalTruth) {
      return {
        mae: 0, rmse: 0, normalizedRmse: 0, withinTolerance: true,
        band: 'Reference curve revealed', shortBand: 'Revealed', isWarn: false, coveragePct: filledCoveragePct(),
      };
    }

    const drawnPts = [];
    for (let i = 0; i < N_BINS; i++) {
      if (userBins[i] !== null) drawnPts.push([i / (N_BINS - 1), userBins[i]]);
    }
    const stats = computeCurveRmse(drawnPts, curveTruthPts, { yRange: [yMin, yMax] });
    const mae = stats.valid ? stats.mae : ySpan;
    const rmse = stats.valid ? stats.rmse : ySpan;
    const normalizedRmse = stats.valid ? stats.normalizedRmse : 1;

    let band;
    let shortBand;
    if (mae <= tolerance * 0.55) {
      band = 'Close analytical match';
      shortBand = 'Close match';
    } else if (mae <= tolerance) {
      band = 'Right shape, minor offset';
      shortBand = 'Right shape';
    } else if (mae <= tolerance * 1.85) {
      band = 'Partial match — inspect the shaded residual';
      shortBand = 'Partial match';
    } else {
      band = 'Prediction diverged from reference model';
      shortBand = 'Diverged';
    }

    return {
      mae: Number(mae.toFixed(1)),
      rmse: Number(rmse.toFixed(1)),
      normalizedRmse,
      withinTolerance: mae <= tolerance,
      band,
      shortBand,
      isWarn: mae > tolerance,
      coveragePct: filledCoveragePct(),
    };
  }

  function revealTruth() {
    if (revealed || !hasSketchData()) return;
    revealed = true;
    kbCurveActive = false;
    kbOverlayCursor.active = false;
    compareBtn.disabled = true;
    if (undoBtn) undoBtn.disabled = true;
    if (overlayImg) overlayImg.alt = postAlt;
    if (dpSpecimenEl) dpSpecimenEl.innerHTML = renderRevealSpecimenHtml(spec, true);
    if (truthChip) truthChip.classList.remove('is-muted');
    canvas.style.cursor = 'default';
    renderGridSvg();
    renderSketchCanvas();

    const fit = evaluateFit();
    lastFit = fit;
    const errSuffix = isOverlay ? '% plate' : (yUnit ? ` ${yUnit}` : ' units');
    statusK.textContent = 'Fit:';
    statusV.textContent = `${fit.shortBand} · ±${fit.mae}${errSuffix}`;

    const parts = [
      `<strong>${esc(fit.band)}</strong> (mean error ±${esc(fit.mae)}${esc(errSuffix)}, RMSE ${esc(fit.rmse)}${esc(errSuffix)}, NRMSE ${(fit.normalizedRmse * 100).toFixed(1)}%).`,
      `<strong>${esc(truthLabel)}:</strong> ${esc(peakNote || 'Compare your sketched prediction against the verified reference overlay.')}`,
    ];
    feedbackEl.innerHTML = parts.join(' ');
    feedbackEl.classList.toggle('is-warn', fit.isWarn);
    feedbackEl.hidden = false;
    typeset(feedbackEl, ctx);

    if (animRaf) cancelAnimationFrame(animRaf);
    if (prefersReducedMotion()) {
      animProgress = 1;
      renderTruthSvg(1);
    } else {
      const start = performance.now();
      const duration = 720;
      const tick = (now) => {
        const raw = clamp((now - start) / duration, 0, 1);
        animProgress = 1 - Math.pow(1 - raw, 3);
        renderTruthSvg(animProgress);
        if (raw < 1 && revealed) {
          animRaf = requestAnimationFrame(tick);
        } else {
          animRaf = null;
        }
      };
      animRaf = requestAnimationFrame(tick);
    }

    if (!completedFired && onComplete) {
      completedFired = true;
      const ratio = fit.withinTolerance
        ? 1
        : clamp(1 - (fit.mae - tolerance) / Math.max(1e-6, tolerance * 2.5), 0.25, 0.85);
      try {
        onComplete({
          type: 'draw-predict',
          mode,
          revealed: true,
          mae: fit.mae,
          rmse: fit.rmse,
          normalizedRmse: fit.normalizedRmse,
          withinTolerance: fit.withinTolerance,
          band: fit.band,
          coveragePct: isOverlay ? 100 : fit.coveragePct,
          ratio: Number(ratio.toFixed(2)),
          detail: `${fit.band} (mean error ±${fit.mae}${errSuffix})`,
          state: {
            completed: true,
            mae: fit.mae,
            rmse: fit.rmse,
            normalizedRmse: fit.normalizedRmse,
            withinTolerance: fit.withinTolerance,
          },
        });
      } catch (err) {
        reportDiagnostic('CALLBACK_ERR', 'mountDrawPredict', err, ctx);
      }
    }
  }

  function reset() {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = null;
    }
    userBins.fill(null);
    binVelocity.fill(0.4);
    overlayStrokes = [];
    kbStations = null;
    kbStationIdx = 0;
    kbCurveActive = false;
    kbOverlayCursor = { u: 0.5, v: 0.5, down: false, active: false };
    revealed = false;
    animProgress = 0;
    completedFired = false;
    lastFit = null;

    if (overlayImg) overlayImg.alt = preAlt;
    if (dpSpecimenEl) dpSpecimenEl.innerHTML = renderRevealSpecimenHtml(spec, false);
    if (truthChip) truthChip.classList.add('is-muted');
    canvas.style.cursor = 'crosshair';
    truthSvg.innerHTML = '';
    feedbackEl.hidden = true;
    feedbackEl.innerHTML = '';
    feedbackEl.classList.remove('is-warn');

    renderGridSvg();
    renderSketchCanvas();
    updateControlsState();
  }

  compareBtn.addEventListener('click', revealTruth, { signal });
  resetBtn.addEventListener('click', reset, { signal });
  if (undoBtn) {
    undoBtn.addEventListener('click', () => {
      if (revealed || !overlayStrokes.length) return;
      overlayStrokes.pop();
      renderSketchCanvas();
      updateControlsState();
    }, { signal });
  }

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => syncSize());
    ro.observe(wrapEl);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => syncSize(), { signal });
  }
  syncSize();
  updateControlsState();

  function destroy() {
    ac.abort();
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = null;
    }
    if (ro) {
      ro.disconnect();
      ro = null;
    }
    if (container._lsIxCleanup === destroy) {
      delete container._lsIxCleanup;
    }
  }
  container._lsIxCleanup = destroy;

  return {
    el: rootEl,
    reset,
    reveal: revealTruth,
    destroy,
    getState: () => ({
      mode,
      revealed,
      ready: hasSketchData(),
      coveragePct: isOverlay ? (overlayStrokes.length ? 100 : 0) : filledCoveragePct(),
      fit: lastFit,
    }),
  };
}
