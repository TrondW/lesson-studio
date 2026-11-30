/**
 * Lesson Studio · Extensible Slide Renderer Registry & Lifecycle Engine
 *
 * Pre-registers all 19 core slide types (`cover`, `opening`, `photo`/`media`,
 * `concept`, `check`, `compare`, `table`, `stages`, `key-number`, `summary`,
 * `quiz`, `prediction`, `equation-machine`, `balance`, `video-screening`,
 * `field-trip`, `lab-sheet`, `fault-clinic`, `crit-room`) plus lazy-imported
 * loaders for all 9 generalized interactive slide labs (`LS-I1`–`LS-I9`).
 *
 * Every rendered slide returns a normalized lifecycle handle:
 *   `{ el, setState(patch), destroy() }`
 */

import { resolveAssetUrl } from './spec-adapter.js';

const SLIDE_REGISTRY = new Map();

/** Report structured diagnostics without silent error swallowing. */
function reportDiagnostic(code, component, detail, cause = null) {
  const payload = { code, component, detail: String(detail || '') };
  if (cause && cause.stack) payload.stack = cause.stack;
  console.error('[LessonStudio]', payload);
  return payload;
}

/** Escape untrusted text for safe HTML interpolation. */
export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"]/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  })[ch]);
}

/** Typeset inline and display math via local KaTeX auto-render when available. */
export function typesetMath(root) {
  if (!root || typeof window === 'undefined' || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(root, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '\\(', right: '\\)', display: false },
      ],
      throwOnError: false,
    });
  } catch (err) {
    reportDiagnostic('KATEX_TYPESET_ERROR', 'slide-renderers', err?.message || 'KaTeX render failed', err);
  }
}

/** Fit wide display KaTeX equations inside their container without dropping below 12px. */
export function fitDisplayMath(root) {
  if (!root || typeof getComputedStyle !== 'function') return;
  root.querySelectorAll('.katex-display > .katex').forEach((node) => {
    node.style.fontSize = '';
    const box = node.parentElement ? node.parentElement.clientWidth : 0;
    if (!box) return;
    const w = node.scrollWidth;
    if (w > box) {
      const cur = parseFloat(getComputedStyle(node).fontSize) || 18;
      const next = Math.max(12, cur * Math.max(0.68, (box - 2) / w));
      node.style.fontSize = `${next.toFixed(2)}px`;
    }
  });
}

/**
 * Parse learner numeric input tolerating prefixes, fractions, and trailing SI/common units (`LS-C4`).
 */
export function parsePrefixTolerantNumber(raw) {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/,/g, '.')
    .replace(/^(?:[$€£~≈±×x]\s*|f\s*\/\s*)/i, '')
    .replace(/\s*(?:kHz|MHz|GHz|Hz|kPa|MPa|Pa|mm|cm|nm|km|ms|sec|min|dB|mV|mA|kN|kg|mol|°C|°F|°|%|Ω|V|A|W|J|K|N|m|s|g|×)$/i, '')
    .trim();
  if (!cleaned) return NaN;
  if (/^-?\d+(?:\.\d+)?\s*\/\s*-?\d+(?:\.\d+)?$/.test(cleaned)) {
    const [a, b] = cleaned.split('/').map(Number);
    return b ? a / b : NaN;
  }
  return parseFloat(cleaned);
}

/**
 * Register a slide type renderer (either `{ layout, mount, render }` or a renderer function).
 *
 * @param {string} type
 * @param {Function|{ layout?: string, render?: Function, mount?: Function }} def
 */
export function registerSlideType(type, def) {
  const key = String(type || '').trim();
  if (!key) {
    throw new TypeError('registerSlideType requires a non-empty slide type string.');
  }
  if (typeof def === 'function') {
    SLIDE_REGISTRY.set(key, { type: key, layout: 'default', render: def });
    return SLIDE_REGISTRY.get(key);
  }
  if (!def || typeof def !== 'object' || (typeof def.render !== 'function' && typeof def.mount !== 'function')) {
    throw new TypeError(`registerSlideType("${key}") requires a function or an object with a render() or mount() method.`);
  }
  const normalized = {
    type: key,
    layout: String(def.layout || 'default'),
    render: typeof def.render === 'function' ? def.render : null,
    mount: typeof def.mount === 'function' ? def.mount : null,
  };
  SLIDE_REGISTRY.set(key, normalized);
  return normalized;
}

/** Retrieve a registered slide renderer definition by type name (or `null`). */
export function getSlideRenderer(type) {
  const key = String(type || '').trim();
  return SLIDE_REGISTRY.get(key) || null;
}

/** List all currently registered slide type identifiers in alphabetical order. */
export function listRegisteredSlideTypes() {
  return [...SLIDE_REGISTRY.keys()].sort();
}

/* ── Shared Slide Markup Helpers ── */
function asset(url, ctx) {
  if (!url) return '';
  if (typeof ctx?.assetUrl === 'function') return ctx.assetUrl(url);
  return resolveAssetUrl(url, ctx?.config || {});
}

function renderParagraphs(items = []) {
  const list = Array.isArray(items) ? items : (items ? [items] : []);
  return list.map((item) => {
    if (typeof item === 'string') return `<p>${item}</p>`;
    const attrs = [];
    if (item.id) attrs.push(`id="${escapeHtml(item.id)}"`);
    if (item.className) attrs.push(`class="${escapeHtml(item.className)}"`);
    if (item.step != null) attrs.push(`data-step="${Number(item.step)}"`);
    if (item.only != null) attrs.push(`data-only="${Number(item.only)}"`);
    if (item.hidden) attrs.push('hidden');
    return `<p${attrs.length ? ` ${attrs.join(' ')}` : ''}>${item.html || ''}</p>`;
  }).join('');
}

function renderFormula(formula) {
  if (!formula) return '';
  const where = Array.isArray(formula.where) ? formula.where : [];
  const twoCol = where.length > 3 ? ' two' : '';
  return `
    <div class="ls-sl-eq">
      $$${formula.tex}$$
      ${where.length ? `<dl class="ls-where${twoCol}">${where.map(([sym, def]) => `<dt>\\(${sym}\\)</dt><dd>${def}</dd>`).join('')}</dl>` : ''}
    </div>
  `;
}

function renderReadouts(readouts = []) {
  if (!Array.isArray(readouts) || !readouts.length) return '';
  return `
    <div class="ls-sl-read">
      ${readouts.map((r) => `
        <div>${r.label}<b${r.id ? ` id="${escapeHtml(r.id)}"` : ''}${r.key ? ` data-r="${escapeHtml(r.key)}"` : ''}>${r.value ?? '—'}</b></div>
      `).join('')}
    </div>
  `;
}

function renderReveal(reveal) {
  if (!reveal) return '';
  const id = reveal.id && reveal.id.endsWith('-found') ? reveal.id : `${reveal.id || 'reveal'}-found`;
  return `<p class="ls-sl-found" id="${escapeHtml(id)}" hidden>${reveal.html}</p>`;
}

function renderDiagnosticCard(host, code, component, detail) {
  if (!host) return;
  host.innerHTML = `
    <div class="ls-sl-diag-error" role="alert">
      <strong>Interactive module unavailable</strong>
      <p><code>${escapeHtml(code)}</code> · ${escapeHtml(component)}</p>
      <p>${escapeHtml(detail)}</p>
    </div>
  `;
}

function ensureKitStylesheet() {
  if (typeof document === 'undefined') return;
  const href = new URL('../slide-kit/interactive-kit.css', import.meta.url).href;
  if (!document.querySelector(`link[data-ls-kit-css="1"]`)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.lsKitCss = '1';
    document.head.appendChild(link);
  }
}

/* ── Lifecycle Scope Builder (Guarantees Zero Leaked Listeners/Timers/Children) ── */
function createSlideScope(slide, ctx) {
  const sec = document.createElement('section');
  sec.className = 'ls-pl-slide';
  sec.dataset.index = String(ctx?.index ?? 0);
  sec.dataset.id = slide.id || `s${String((ctx?.index ?? 0) + 1).padStart(2, '0')}`;
  sec.dataset.type = slide.type || 'concept';
  sec.dataset.layout = slide.layout || 'default';
  sec.dataset.scene = slide.scene || (slide.sharedScenePreset ? 'right' : 'none');
  if (slide.steps) sec.dataset.steps = String(slide.steps);
  if (slide.title) sec.dataset.title = slide.title;

  const ac = new AbortController();
  const children = new Set();
  const timers = new Set();
  const cleanups = [];
  let destroyed = false;

  const trackChild = (inst) => {
    if (!inst) return inst;
    if (destroyed) {
      inst.destroy?.();
      inst.dispose?.();
      return null;
    }
    children.add(inst);
    return inst;
  };

  const trackTimeout = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, ms);
    timers.add(id);
    return id;
  };

  const onCleanup = (fn) => {
    if (typeof fn === 'function') cleanups.push(fn);
  };

  const setState = (patch) => {
    if (destroyed || !patch || typeof patch !== 'object') return;
    for (const child of children) {
      if (typeof child?.setState === 'function') {
        try {
          child.setState(patch);
        } catch (err) {
          reportDiagnostic('SLIDE_SET_STATE_ERROR', slide.type || 'concept', err?.message, err);
        }
      }
    }
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    ac.abort();
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const child of children) {
      try {
        if (typeof child?.destroy === 'function') child.destroy();
        else if (typeof child?.dispose === 'function') child.dispose();
      } catch (err) {
        reportDiagnostic('SLIDE_CHILD_DESTROY_ERROR', slide.type || 'concept', err?.message, err);
      }
    }
    children.clear();
    for (const fn of cleanups) {
      try {
        fn();
      } catch (err) {
        reportDiagnostic('SLIDE_CLEANUP_ERROR', slide.type || 'concept', err?.message, err);
      }
    }
    cleanups.length = 0;
  };

  return {
    el: sec,
    signal: ac.signal,
    isDestroyed: () => destroyed,
    trackChild,
    trackTimeout,
    onCleanup,
    handle: { el: sec, setState, destroy },
  };
}

/* ── Interactive Plate (`LS-V6`: Loupe, Top-Layer Zoom, i-Flip, Click-Only Sparkles) ── */
let sharedPlateLightbox = null;

function openPlateLightbox(src, alt, title, caption) {
  if (typeof document === 'undefined') return;
  if (!sharedPlateLightbox || !document.body.contains(sharedPlateLightbox)) {
    const dlg = document.createElement('dialog');
    dlg.className = 'ls-ip-lightbox';
    dlg.setAttribute('closedby', 'any');
    dlg.innerHTML = `
      <div class="ls-ip-lb-bar">
        <span class="ls-ip-lb-title" data-lb-title></span>
        <button type="button" class="ls-ip-tool" data-lb-close aria-label="Close zoom">× Close</button>
      </div>
      <div class="ls-ip-lb-stage">
        <img data-lb-img src="" alt="">
      </div>
      <p class="ls-ip-lb-cap" data-lb-cap></p>
    `;
    dlg.querySelector('[data-lb-close]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.appendChild(dlg);
    sharedPlateLightbox = dlg;
  }
  sharedPlateLightbox.querySelector('[data-lb-title]').textContent = title || 'Full-Frame Specimen Inspection';
  const img = sharedPlateLightbox.querySelector('[data-lb-img]');
  img.src = src;
  img.alt = alt || '';
  const capEl = sharedPlateLightbox.querySelector('[data-lb-cap]');
  capEl.textContent = caption || '';
  capEl.hidden = !caption;
  if (!sharedPlateLightbox.open && typeof sharedPlateLightbox.showModal === 'function') {
    sharedPlateLightbox.showModal();
  }
}

function renderInteractivePlateHtml(plate, ctx) {
  const src = asset(plate.src || '', ctx);
  const alt = plate.alt || '';
  const back = plate.back || null;
  const hasBack = Boolean(back || plate.credit || plate.caption);
  const sparkles = Array.isArray(plate.sparkles) ? plate.sparkles : [];
  const cap = plate.caption || '';
  const eager = (ctx?.index ?? 0) < 2;

  return `
    <div class="ls-ip-card" data-ip-card>
      <div class="ls-ip-inner">
        <div class="ls-ip-face ls-ip-front">
          <div class="ls-ip-toolbar" role="toolbar" aria-label="Specimen plate tools">
            <button type="button" class="ls-ip-tool" data-ip-loupe aria-pressed="false" aria-label="Toggle inspection loupe" title="Inspection loupe (4× / 8×)">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5"/>
                <line x1="12.5" y1="12.5" x2="17" y2="17"/>
              </svg>
            </button>
            <button type="button" class="ls-ip-tool" data-ip-zoom aria-label="Zoom full screen" title="Full-frame zoom">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                <path d="M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4"/>
              </svg>
            </button>
            ${hasBack ? `
              <button type="button" class="ls-ip-tool" data-ip-flip aria-pressed="false" aria-label="Flip plate for details and credits" title="Flip plate for details &amp; credits">
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <circle cx="10" cy="10" r="7.5"/>
                  <line x1="10" y1="9" x2="10" y2="14"/>
                  <circle cx="10" cy="6.2" r="0.8" fill="currentColor" stroke="none"/>
                </svg>
              </button>
            ` : ''}
          </div>
          <div class="ls-ip-stage" data-ip-stage>
            <div class="ls-ip-img-box" data-ip-box>
              <img class="ls-ip-img" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="${eager ? 'eager' : 'lazy'}" draggable="false">
              <div class="ls-ip-loupe-lens" data-ip-lens aria-hidden="true"></div>
              ${sparkles.map((sp) => `
                <button type="button" class="ls-sparkle" data-sparkle="${escapeHtml(sp.id)}"
                  style="left:${Number(sp.x)}%;top:${Number(sp.y)}%"
                  aria-label="Inspect detail: ${escapeHtml(sp.title)}" aria-expanded="false">
                  <span class="ls-sparkle-ring" aria-hidden="true"></span>
                  <svg class="ls-sparkle-star" viewBox="0 0 20 20" width="15" height="15" fill="currentColor" aria-hidden="true">
                    <path d="M10 1.5L12.1 7.9L18.5 10L12.1 12.1L10 18.5L7.9 12.1L1.5 10L7.9 7.9Z"/>
                  </svg>
                </button>
              `).join('')}
              <div class="ls-sparkle-pop" data-ip-pop hidden role="dialog" aria-label="Specimen detail">
                <strong class="ls-sparkle-pop-title" data-ip-pop-title></strong>
                <p data-ip-pop-body></p>
              </div>
            </div>
          </div>
          <span class="ls-ip-loupe-badge" data-ip-loupe-badge hidden>4× Loupe — move pointer · click for 8×</span>
        </div>
        ${hasBack ? `
          <div class="ls-ip-face ls-ip-back" aria-hidden="true">
            <div class="ls-ip-back-head">
              <span class="ls-ip-back-stamp">ARCHIVAL SPECIMEN RECORD</span>
              <button type="button" class="ls-ip-tool" data-ip-flip aria-label="Close details and return to image" title="Return to image">
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true">
                  <line x1="5" y1="5" x2="15" y2="15"/>
                  <line x1="15" y1="5" x2="5" y2="15"/>
                </svg>
              </button>
            </div>
            <div class="ls-ip-back-body">
              ${back?.title ? `<h3>${escapeHtml(back.title)}</h3>` : ''}
              ${back?.maker || back?.date || back?.medium || back?.archive ? `
                <dl class="ls-ip-meta">
                  ${back.maker ? `<div><dt>Creator</dt><dd>${escapeHtml(back.maker)}</dd></div>` : ''}
                  ${back.date ? `<div><dt>Date</dt><dd>${escapeHtml(back.date)}</dd></div>` : ''}
                  ${back.medium ? `<div><dt>Medium</dt><dd>${escapeHtml(back.medium)}</dd></div>` : ''}
                  ${back.archive ? `<div><dt>Collection</dt><dd>${escapeHtml(back.archive)}</dd></div>` : ''}
                </dl>
              ` : ''}
              ${back?.description ? `<p class="ls-ip-back-desc">${back.description}</p>` : (cap ? `<p class="ls-ip-back-desc">${cap}</p>` : '')}
              ${back?.credit || plate.credit ? `<p class="ls-ip-back-credit">${escapeHtml(back?.credit || plate.credit)}</p>` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function wireInteractivePlate(scope, plate, ctx) {
  const { el: sec, signal } = scope;
  const card = sec.querySelector('[data-ip-card]');
  if (!card) return;
  const box = card.querySelector('[data-ip-box]');
  const img = box?.querySelector('.ls-ip-img');
  const lens = card.querySelector('[data-ip-lens]');
  const loupeBtn = card.querySelector('[data-ip-loupe]');
  const loupeBadge = card.querySelector('[data-ip-loupe-badge]');
  const zoomBtn = card.querySelector('[data-ip-zoom]');
  const flipBtns = [...card.querySelectorAll('[data-ip-flip]')];
  const backFace = card.querySelector('.ls-ip-back');
  const pop = card.querySelector('[data-ip-pop]');
  const popTitle = card.querySelector('[data-ip-pop-title]');
  const popBody = card.querySelector('[data-ip-pop-body]');

  let flipped = false;
  let loupeMag = 0;

  const setLoupeMag = (m) => {
    loupeMag = m;
    const on = loupeMag > 0;
    card.classList.toggle('is-loupe-on', on);
    loupeBtn?.setAttribute('aria-pressed', String(on));
    if (loupeBadge) {
      loupeBadge.hidden = !on;
      loupeBadge.textContent = loupeMag === 8 ? '8× Loupe — click to exit' : '4× Loupe — click plate for 8×';
    }
    if (!on && lens) lens.classList.remove('is-on');
  };

  const setFlipped = (next) => {
    flipped = Boolean(next);
    card.classList.toggle('is-flipped', flipped);
    if (backFace) backFace.setAttribute('aria-hidden', String(!flipped));
    flipBtns.forEach((b) => b.setAttribute('aria-pressed', String(flipped)));
    if (flipped && pop) pop.hidden = true;
    if (flipped) setLoupeMag(0);
  };

  flipBtns.forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    setFlipped(!flipped);
  }, { signal }));

  zoomBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    openPlateLightbox(
      asset(plate.src, ctx),
      plate.alt,
      plate.back?.title || plate.caption || '',
      plate.back?.description || plate.caption || ''
    );
  }, { signal });

  loupeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (flipped) setFlipped(false);
    if (pop) pop.hidden = true;
    setLoupeMag(loupeMag === 0 ? 4 : (loupeMag === 4 ? 8 : 0));
  }, { signal });

  const moveLens = (e) => {
    if (!loupeMag || !box || !img || !lens) return;
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = Math.max(0, Math.min(r.width, e.clientX - r.left));
    const y = Math.max(0, Math.min(r.height, e.clientY - r.top));
    const lw = lens.offsetWidth || 148;
    const lh = lens.offsetHeight || 148;
    lens.style.left = `${x}px`;
    lens.style.top = `${y}px`;
    lens.style.backgroundImage = `url("${img.currentSrc || asset(plate.src, ctx)}")`;
    lens.style.backgroundSize = `${r.width * loupeMag}px ${r.height * loupeMag}px`;
    lens.style.backgroundPosition = `${-(x * loupeMag - lw / 2)}px ${-(y * loupeMag - lh / 2)}px`;
    lens.classList.add('is-on');
  };

  box?.addEventListener('pointermove', moveLens, { signal });
  box?.addEventListener('pointerleave', () => lens?.classList.remove('is-on'), { signal });
  box?.addEventListener('click', (e) => {
    if (e.target.closest('.ls-sparkle, .ls-sparkle-pop')) return;
    if (loupeMag === 4) { setLoupeMag(8); moveLens(e); }
    else if (loupeMag === 8) setLoupeMag(0);
    else if (pop && !pop.hidden) pop.hidden = true;
  }, { signal });

  const sparkles = Array.isArray(plate.sparkles) ? plate.sparkles : [];
  let openSparkleId = null;
  const closeSparklePop = () => {
    openSparkleId = null;
    if (pop) pop.hidden = true;
    card.querySelectorAll('.ls-sparkle').forEach((b) => {
      b.classList.remove('is-open');
      b.setAttribute('aria-expanded', 'false');
    });
  };

  card.querySelectorAll('.ls-sparkle').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const spId = btn.dataset.sparkle;
      if (openSparkleId === spId && pop && !pop.hidden) {
        closeSparklePop();
        return;
      }
      const sp = sparkles.find((s) => s.id === spId);
      if (!sp || !pop) return;
      if (loupeMag) setLoupeMag(0);
      ctx?.pauseNarration?.();
      sec.dispatchEvent(new CustomEvent('ls:pause-narration', { bubbles: true }));
      openSparkleId = spId;
      popTitle.textContent = sp.title || '';
      popBody.innerHTML = sp.detail || '';
      const x = Number(sp.x || 50);
      const y = Number(sp.y || 50);
      pop.classList.toggle('is-left', x > 56);
      pop.classList.toggle('is-above', y > 62);
      pop.style.left = `${Math.max(8, Math.min(92, x))}%`;
      pop.style.top = `${Math.max(10, Math.min(90, y))}%`;
      pop.hidden = false;
      card.querySelectorAll('.ls-sparkle').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-open', active);
        b.setAttribute('aria-expanded', String(active));
      });
    }, { signal });
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
      if (!pop || pop.hidden) return;
      if (e.target.closest('.ls-sparkle-pop, .ls-sparkle')) return;
      closeSparklePop();
    }, { signal });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && pop && !pop.hidden) closeSparklePop();
    }, { signal });
  }
}

/* ── Before / After Comparison Scrubber (`LS-V3`) ── */
function renderBeforeAfterMarkup(ba, ctx) {
  const init = Math.max(0, Math.min(100, Math.round(Number(ba.initial ?? 50))));
  const ariaLabel = ba.beforeLabel && ba.afterLabel
    ? `Compare ${ba.beforeLabel} and ${ba.afterLabel}`
    : 'Before and after comparison position';
  const valueText = ba.beforeLabel && ba.afterLabel
    ? `${init}% — ${ba.beforeLabel} vs. ${ba.afterLabel}`
    : `${init}%`;
  return `
    <div class="ls-ba-wrap">
      <div class="ls-ba-viewport" data-ba-box style="--ls-ba-pct:${init}%">
        <img class="ls-ba-img" src="${escapeHtml(asset(ba.afterSrc, ctx))}" alt="${escapeHtml(ba.alt || ba.afterLabel || 'After state')}">
        <div class="ls-ba-before" data-ba-before>
          <img class="ls-ba-img" src="${escapeHtml(asset(ba.beforeSrc, ctx))}" alt="${escapeHtml(ba.beforeLabel || 'Before state')}">
        </div>
        <input class="ls-ba-range" type="range" min="0" max="100" step="1" value="${init}" data-ba-range aria-label="${escapeHtml(ariaLabel)}" aria-valuetext="${escapeHtml(valueText)}">
        <div class="ls-ba-line" data-ba-line aria-hidden="true">
          <div class="ls-ba-handle" data-ba-handle>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5.5 4L1.5 8l4 4M10.5 4l4 4-4 4"/></svg>
          </div>
        </div>
        ${ba.beforeLabel ? `<span class="ls-ba-tag is-left">${escapeHtml(ba.beforeLabel)}</span>` : ''}
        ${ba.afterLabel ? `<span class="ls-ba-tag is-right">${escapeHtml(ba.afterLabel)}</span>` : ''}
      </div>
    </div>
  `;
}

function wireBeforeAfter(scope, ba) {
  const { el: sec, signal } = scope;
  const box = sec.querySelector('[data-ba-box]');
  const range = sec.querySelector('[data-ba-range]');
  if (!box || !range) return;
  const formatValueText = (v) => (
    ba.beforeLabel && ba.afterLabel ? `${v}% — ${ba.beforeLabel} vs. ${ba.afterLabel}` : `${v}%`
  );
  const apply = (pct, emit = false) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const changed = Number(range.value) !== clamped;
    box.style.setProperty('--ls-ba-pct', `${clamped}%`);
    range.value = String(clamped);
    range.setAttribute('aria-valuetext', formatValueText(clamped));
    if (emit && changed) range.dispatchEvent(new Event('input', { bubbles: true }));
  };
  apply(ba.initial ?? 50, false);
  range.addEventListener('input', () => apply(Number(range.value), false), { signal });
  const fromPointer = (e) => {
    const r = box.getBoundingClientRect();
    if (!r.width) return;
    apply(((e.clientX - r.left) / r.width) * 100, true);
  };
  box.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    box.classList.add('is-dragging');
    box.setPointerCapture(e.pointerId);
    range.focus({ preventScroll: true });
    fromPointer(e);
  }, { signal });
  box.addEventListener('pointermove', (e) => {
    if (!box.hasPointerCapture(e.pointerId)) return;
    fromPointer(e);
  }, { signal });
  box.addEventListener('lostpointercapture', () => box.classList.remove('is-dragging'), { signal });
}

/* ── Lazy Kit / Lab Mounting Helper ── */
async function lazyMount(scope, host, moduleUrl, pickMountFn, spec, ctx, label) {
  if (!host || scope.isDestroyed()) return null;
  ensureKitStylesheet();
  try {
    const mod = await import(moduleUrl);
    if (scope.isDestroyed()) return null;
    const mountFn = pickMountFn(mod);
    if (typeof mountFn !== 'function') {
      throw new Error(`Expected mount export not found in ${moduleUrl}`);
    }
    const inst = await mountFn(host, spec, { ...ctx, signal: scope.signal });
    return scope.trackChild(inst);
  } catch (err) {
    reportDiagnostic('SLIDE_KIT_LOAD_FAILED', label, err?.message || String(err), err);
    if (!scope.isDestroyed()) {
      renderDiagnosticCard(host, 'SLIDE_KIT_LOAD_FAILED', label, err?.message || 'Module could not be loaded.');
    }
    return null;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   CORE SLIDE TYPE RENDERERS (19 Core Types + `media` Alias)
   ═══════════════════════════════════════════════════════════════════════════ */

function renderCoverSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const { el: sec, signal } = scope;
  const lesson = ctx?.lesson || {};
  const media = slide.media || slide.photo || {};
  const coverImg = asset(media.src || slide.coverImage || lesson.cover?.src || lesson.cover?.image || '', ctx);
  const coverAlt = media.alt || lesson.cover?.alt || `${lesson.title || 'Lesson'} cover visual`;

  if (slide.layout === 'full-bleed' && coverImg) {
    sec.classList.add('is-bleed');
    const code = slide.lessonCode || lesson.code || '';
    sec.innerHTML = `
      <div class="ls-sl-bleed-cover">
        <img class="ls-sl-bleed-bg" src="${escapeHtml(coverImg)}" alt="${escapeHtml(coverAlt)}" loading="eager">
        <div class="ls-sl-bleed-scrim" aria-hidden="true"></div>
        <div class="ls-sl-bleed-copy">
          ${code ? `<span class="ls-sl-bleed-num">${escapeHtml(code)}</span>` : ''}
          <h2 class="ls-sl-bleed-title">${slide.heading || escapeHtml(lesson.title || '')}</h2>
          ${renderParagraphs((slide.body || []).slice(0, 2))}
        </div>
      </div>
    `;
    return scope.handle;
  }

  const hasScene = (slide.scene || 'none') !== 'none';
  if (!hasScene && coverImg) sec.classList.add('is-split-grid');
  sec.innerHTML = `
    <div class="ls-sl-col ls-sl-body">
      ${lesson.code ? `<span class="ls-sl-seq">${escapeHtml(lesson.code)}</span>` : ''}
      <h2 class="ls-sl-h is-cover">${slide.heading || escapeHtml(lesson.title || '')}</h2>
      ${renderParagraphs(slide.body || [])}
      ${slide.prerequisites ? `<p><strong>Prerequisites:</strong> ${slide.prerequisites}</p>` : ''}
      <div style="margin-top:16px">
        <button type="button" class="ls-btn" data-start-lesson>
          ${ctx?.partTotal > 1 ? `Begin Part ${ctx.partNum} →` : 'Begin Lesson →'}
        </button>
      </div>
    </div>
    ${!hasScene && coverImg ? `
      <div class="ls-sl-fig-area">
        <figure class="ls-sl-media-mount">
          <img src="${escapeHtml(coverImg)}" alt="${escapeHtml(coverAlt)}" loading="eager">
        </figure>
      </div>
    ` : ''}
  `;
  sec.querySelector('[data-start-lesson]')?.addEventListener('click', () => ctx?.onNextSlide?.(), { signal });
  return scope.handle;
}

function renderMediaSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const { el: sec } = scope;
  const plate = slide.plate || slide.media || slide.photo || {};
  const isSplitOrFocus = slide.layout === 'split' || slide.layout === 'plate-focus' || Boolean(slide.plate || plate.back || plate.sparkles);

  if (isSplitOrFocus) {
    const focusCls = slide.layout === 'plate-focus' ? ' is-plate-focus' : '';
    sec.innerHTML = `
      <div class="ls-sl-media-wrap is-split${focusCls}">
        <div class="ls-sl-media-cap ls-sl-body">
          <h2 class="ls-sl-h">${slide.heading || ''}</h2>
          ${renderParagraphs(slide.body || [])}
        </div>
        ${renderInteractivePlateHtml(plate, ctx)}
      </div>
    `;
    wireInteractivePlate(scope, plate, ctx);
    return scope.handle;
  }

  sec.innerHTML = `
    <div class="ls-sl-media-wrap">
      <figure class="ls-sl-media-mount">
        <img src="${escapeHtml(asset(plate.src || '', ctx))}" alt="${escapeHtml(plate.alt || '')}" loading="${(ctx?.index ?? 0) < 2 ? 'eager' : 'lazy'}">
      </figure>
      <div class="ls-sl-media-cap ls-sl-body">
        <h2 class="ls-sl-h">${slide.heading || ''}</h2>
        ${renderParagraphs(slide.body || [])}
      </div>
    </div>
  `;
  return scope.handle;
}

function renderCheckSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const { el: sec, signal } = scope;
  const checkId = slide.id || `check-${(ctx?.index ?? 0) + 1}`;
  const isMc = Array.isArray(slide.options) && slide.options.length > 0;
  const ladder = Array.isArray(slide.hintLadder) ? slide.hintLadder.filter(Boolean) : [];
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  let hintStep = 0;

  sec.innerHTML = `
    <div class="ls-sl-center">
      <div class="ls-sl-check" data-check-card="${escapeHtml(checkId)}">
        <p class="ls-sl-check-stem">${slide.question || ''}</p>
        ${isMc
          ? `<div class="ls-sl-opts">${slide.options.map((opt, k) => `
              <button type="button" class="ls-sl-opt-btn" data-opt="${k}">
                <span class="ls-sl-opt-badge" aria-hidden="true">${letters[k] || String(k + 1)}</span>
                <span>${opt.label}</span>
              </button>
            `).join('')}</div>`
          : `<form class="ls-sl-num-form" novalidate>
              <input class="ls-sl-num-input" type="text" inputmode="decimal" autocomplete="off"
                ${slide.numeric?.placeholder ? `placeholder="${escapeHtml(slide.numeric.placeholder)}"` : ''}
                aria-label="${escapeHtml(slide.numeric?.ariaLabel || 'Your numeric answer')}">
              <button type="submit" class="ls-btn is-small">Check</button>
            </form>`}
        ${ladder.length ? `
          <div class="ls-sl-hint-bar">
            <button type="button" class="ls-btn is-ghost is-small" data-hint-btn>Hint (0 / ${ladder.length})</button>
            <div class="ls-sl-hint-list" data-hint-list hidden></div>
          </div>
        ` : ''}
        <p class="ls-sl-fb" data-check-fb aria-live="polite"></p>
      </div>
    </div>
  `;

  const card = sec.querySelector('.ls-sl-check');
  const fb = sec.querySelector('[data-check-fb]');
  const hintBtn = sec.querySelector('[data-hint-btn]');
  const hintList = sec.querySelector('[data-hint-list]');

  if (hintBtn && hintList) {
    hintBtn.addEventListener('click', () => {
      if (hintStep >= ladder.length) return;
      hintStep++;
      hintList.hidden = false;
      const p = document.createElement('p');
      p.className = 'ls-sl-hint-item';
      p.innerHTML = `<strong>Hint ${hintStep}:</strong> ${ladder[hintStep - 1]}`;
      hintList.appendChild(p);
      typesetMath(p);
      hintBtn.textContent = hintStep >= ladder.length
        ? `All ${ladder.length} hints shown`
        : `Next hint (${hintStep} / ${ladder.length})`;
      if (hintStep >= ladder.length) hintBtn.disabled = true;
    }, { signal });
  }

  const say = (ok, html) => {
    fb.className = `ls-sl-fb ${ok ? 'ok' : 'no'}`;
    fb.innerHTML = html;
    typesetMath(fb);
    if (ok) {
      card.classList.add('is-verified');
      ctx?.onCheckVerified?.(ctx.index, checkId);
    }
  };

  if (isMc) {
    const group = sec.querySelector('.ls-sl-opts');
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-opt]');
      if (!btn) return;
      const opt = slide.options[Number(btn.dataset.opt)];
      group.querySelectorAll('button').forEach((b) => b.classList.remove('ok', 'no'));
      btn.classList.add(opt.right ? 'ok' : 'no');
      say(Boolean(opt.right), opt.right ? `Correct. ${slide.why || ''}` : `Not that one. ${opt.miss || ''}`);
    }, { signal });
  } else if (slide.numeric) {
    const form = sec.querySelector('.ls-sl-num-form');
    const input = sec.querySelector('.ls-sl-num-input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = parsePrefixTolerantNumber(input.value);
      if (!Number.isFinite(val)) {
        say(false, 'Type a number first.');
        return;
      }
      const tol = Number(slide.numeric.tol ?? 0.05);
      if (Math.abs(val - Number(slide.numeric.answer)) <= tol + 1e-9) {
        say(true, `Correct. ${slide.numeric.why || slide.why || ''}`);
        return;
      }
      const matched = (slide.numeric.hints || []).find((h) => Math.abs(Number(h.value) - val) < 0.06);
      say(false, `Not quite. ${matched ? matched.text : (slide.numeric.fallbackHint || 'Try again.')}`);
    }, { signal });
  }

  return scope.handle;
}

function renderCompareSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  scope.el.innerHTML = `
    <div class="ls-sl-wide-wrap ls-sl-body">
      <div><h2 class="ls-sl-h">${slide.heading || ''}</h2></div>
      <div class="ls-sl-compare-grid">
        ${(slide.columns || []).map((col) => `
          <div class="ls-sl-compare-col">
            <h3>${col.title || ''}</h3>
            ${renderParagraphs(col.body || [])}
            ${renderReadouts(col.readouts || [])}
          </div>
        `).join('')}
      </div>
    </div>
  `;
  return scope.handle;
}

function renderTableSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const tbl = slide.table || slide;
  const headers = Array.isArray(tbl.headers) ? tbl.headers : [];
  const rows = Array.isArray(tbl.rows) ? tbl.rows : [];
  scope.el.innerHTML = `
    <div class="ls-sl-wide-wrap ls-sl-body">
      <div>
        <h2 class="ls-sl-h">${slide.heading || ''}</h2>
        ${renderParagraphs(slide.body || [])}
      </div>
      <div class="ls-table-wrap" role="region" tabindex="0" aria-label="${escapeHtml(tbl.caption || slide.heading || 'Reference table')}">
        <table class="ls-table">
          ${tbl.caption ? `<caption>${tbl.caption}</caption>` : ''}
          ${headers.length ? `<thead><tr>${headers.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>` : ''}
          <tbody>
            ${rows.map((row) => `<tr>${row.map((cell, ci) => (
              ci === 0
                ? `<th scope="row">${cell}</th>`
                : `<td data-label="${escapeHtml(headers[ci] || '')}">${cell}</td>`
            )).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  return scope.handle;
}

function renderStagesSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  scope.el.innerHTML = `
    <div class="ls-sl-wide-wrap ls-sl-body">
      <div>
        <h2 class="ls-sl-h">${slide.heading || ''}</h2>
        ${renderParagraphs(slide.body || [])}
      </div>
      <div class="ls-sl-stages-grid">
        ${(slide.stages || []).map((st, idx) => `
          <div class="ls-sl-stage-card">
            <span class="ls-sl-stage-num">${escapeHtml(st.badge || st.num || String(idx + 1).padStart(2, '0'))}</span>
            <h3>${st.title || ''}</h3>
            <p>${st.body || ''}</p>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  return scope.handle;
}

function renderKeyNumberSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  scope.el.innerHTML = `
    <div class="ls-sl-keynum-wrap ls-sl-body">
      <p class="ls-sl-keynum-val">${slide.value ?? ''}</p>
      <h2 class="ls-sl-h">${slide.heading || ''}</h2>
      ${renderParagraphs(slide.body || [])}
    </div>
  `;
  return scope.handle;
}

function renderSummarySlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const { el: sec } = scope;
  const lesson = ctx?.lesson || {};
  const hubHref = lesson.hubUrl || (lesson.hasHub ? `/lesson-hub?id=${encodeURIComponent(lesson.id || '')}` : '');
  const quizHref = slide.quizHref || lesson.quizUrl || (lesson.hasQuiz ? `/quiz?lesson=${encodeURIComponent(lesson.id || '')}` : '');
  const finishHref = slide.finishHref || quizHref || hubHref || '#';

  const bullets = Array.isArray(slide.bullets) && slide.bullets.length
    ? slide.bullets
    : (slide.takeaways || []).map((t) => (typeof t === 'string' ? t : (t.body || t.title || '')));

  if (slide.layout === 'field-card' || slide.cardStyle === 'field-card' || bullets.length) {
    sec.classList.add('is-bleed');
    sec.innerHTML = `
      <div class="ls-sl-fieldcard">
        <h2 class="ls-fc-title">${slide.heading || 'Key takeaways'}</h2>
        <ul class="ls-fc-bullets">
          ${bullets.slice(0, 10).map((b) => `<li>${b}</li>`).join('')}
        </ul>
        <div class="ls-fc-foot">
          <a class="ls-fc-finish-btn" href="${escapeHtml(finishHref)}">${escapeHtml(slide.finishLabel || 'Finish Lesson →')}</a>
        </div>
      </div>
    `;
    return scope.handle;
  }

  sec.innerHTML = `
    <div class="ls-sl-wide-wrap ls-sl-body">
      <h2 class="ls-sl-h">${slide.heading || 'Summary'}</h2>
      ${renderParagraphs(slide.body || [])}
    </div>
  `;
  return scope.handle;
}

function renderQuizSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const { el: sec } = scope;
  sec.innerHTML = `
    <div class="ls-sl-wide-plate ls-sl-body">
      <div class="ls-sl-wide-head">
        <div><h2 class="ls-sl-h">${slide.heading || 'Mastery Check'}</h2></div>
        <div class="ls-sl-wide-lede">${renderParagraphs(slide.body || [])}</div>
      </div>
      <div class="ls-sl-wide-stage" data-quiz-host></div>
    </div>
  `;
  const host = sec.querySelector('[data-quiz-host]');
  const quizSpec = {
    lessonId: ctx?.lesson?.id || 'lesson',
    title: ctx?.lesson?.title || '',
    questions: slide.questions || [],
    paged: true,
    onSubmit: (result) => ctx?.onQuizSubmit?.(ctx.index, result),
  };
  lazyMount(
    scope,
    host,
    new URL('../slide-kit/assess-kit.js', import.meta.url).href,
    (m) => m.mountLockedQuiz || m.mountQuiz || m.createQuiz,
    quizSpec,
    ctx,
    'quiz'
  );
  return scope.handle;
}

function renderWideKitSlide(slide, ctx, { moduleRel, pickMount, specKey, label }) {
  const scope = createSlideScope(slide, ctx);
  const { el: sec } = scope;
  sec.innerHTML = `
    <div class="ls-sl-wide-plate ls-sl-body">
      <div class="ls-sl-wide-head">
        <div>${slide.heading ? `<h2 class="ls-sl-h">${slide.heading}</h2>` : ''}</div>
        <div class="ls-sl-wide-lede">${renderParagraphs(slide.body || [])}</div>
      </div>
      <div class="ls-sl-wide-stage" data-kit-host></div>
    </div>
  `;
  const host = sec.querySelector('[data-kit-host]');
  lazyMount(
    scope,
    host,
    new URL(moduleRel, import.meta.url).href,
    pickMount,
    (specKey && slide[specKey]) ? slide[specKey] : slide,
    ctx,
    label
  );
  return scope.handle;
}

function renderVideoScreeningSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const { el: sec } = scope;
  const isBleed = slide.layout === 'full-bleed';
  if (isBleed) {
    sec.classList.add('is-bleed');
    sec.innerHTML = `
      <div class="ls-sl-bleed-video">
        <div class="ls-sl-video-host is-full-bleed" data-video-host></div>
      </div>
    `;
  } else {
    sec.innerHTML = `
      <div class="ls-sl-wide-plate ls-sl-body">
        <div class="ls-sl-wide-head">
          <div>${slide.heading ? `<h2 class="ls-sl-h">${slide.heading}</h2>` : ''}</div>
          <div class="ls-sl-wide-lede">${renderParagraphs(slide.body || [])}</div>
        </div>
        <div class="ls-sl-wide-stage" data-video-host></div>
      </div>
    `;
  }
  const host = sec.querySelector('[data-video-host]');
  const isLocal = Boolean(slide.video?.src);
  lazyMount(
    scope,
    host,
    new URL('../slide-kit/media-kit.js', import.meta.url).href,
    (m) => (isLocal ? (m.mountLocalVideo || m.mountVideoPlayer) : (m.mountVideoScreening || m.mountYouTubeFacade)),
    isLocal
      ? slide.video
      : { videos: slide.videos || [], video: slide.video || null, fullBleed: isBleed, heading: slide.heading || '' },
    ctx,
    'video-screening'
  );
  return scope.handle;
}

function renderFieldTripSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const portals = Array.isArray(slide.portals)
    ? slide.portals
    : Array.isArray(slide.destinations)
      ? slide.destinations
      : (slide.portal ? [slide.portal] : (slide.destination ? [slide.destination] : []));
  scope.el.innerHTML = `
    <div class="ls-sl-wide-wrap ls-sl-body">
      <div>
        ${slide.heading ? `<h2 class="ls-sl-h">${slide.heading}</h2>` : ''}
        ${renderParagraphs(slide.body || slide.intro || [])}
      </div>
      <div class="ls-portal-grid">
        ${portals.map((p) => `
          <div class="ls-portal-card">
            <div class="ls-rebate">
              <span>${escapeHtml(p.rebateLeft || 'FIELD ENVIRONMENT')}</span>
              <span>${escapeHtml(p.rebateRight || 'INTERACTIVE')}</span>
            </div>
            <div>
              <h4>${escapeHtml(p.title || '')}</h4>
              <p>${p.brief || p.description || ''}</p>
            </div>
            <a href="${escapeHtml(p.href || '#')}" class="ls-btn is-small" target="_blank" rel="noopener noreferrer">${escapeHtml(p.cta || 'Launch Environment ↗')}</a>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  return scope.handle;
}

function renderConceptSlide(slide, ctx) {
  const scope = createSlideScope(slide, ctx);
  const { el: sec } = scope;
  const diagramSpec = slide.diagram || slide.folioDiagram || null;
  const hasRightPlate = Boolean(
    slide.plate || slide.object360 || diagramSpec || slide.chart || slide.beforeAfter
    || slide.loupe || slide.annotatedImage || slide.rightHtml || slide.customLab
  );

  // Full-stage interactive diagram or custom lab (`bleed-diagram`)
  if (slide.layout === 'bleed-diagram' && (diagramSpec || slide.customLab || slide.chart)) {
    sec.classList.add('is-bleed');
    sec.innerHTML = `<div class="ls-sl-bleed-diagram"><div class="ls-bd-stage" data-bleed-host></div></div>`;
    const host = sec.querySelector('[data-bleed-host]');
    if (slide.customLab?.module) {
      lazyMount(scope, host, slide.customLab.module, (m) => m[slide.customLab.exportName || 'mount'] || m.default, slide.customLab.opts || {}, ctx, 'customLab');
    } else if (diagramSpec) {
      mountDiagramAttachment(scope, host, diagramSpec, ctx);
    } else if (slide.chart) {
      lazyMount(scope, host, new URL('../slide-kit/charts-kit.js', import.meta.url).href, (m) => m.mountChart, slide.chart, ctx, 'chart');
    }
    return scope.handle;
  }

  // 360° Interactive Object Turntable (`LS-V7`)
  if (slide.object360) {
    const focusCls = slide.layout === 'plate-focus' ? ' is-plate-focus' : '';
    sec.innerHTML = `
      <div class="ls-sl-media-wrap is-split${focusCls}">
        <div class="ls-sl-media-cap ls-sl-body">
          ${slide.heading ? `<h2 class="ls-sl-h">${slide.heading}</h2>` : ''}
          ${renderParagraphs(slide.body || [])}
          ${renderReadouts(slide.readouts || [])}
        </div>
        <div class="ls-sl-fig-area" data-o360-host></div>
      </div>
    `;
    lazyMount(
      scope,
      sec.querySelector('[data-o360-host]'),
      new URL('../slide-kit/viewers-kit.js', import.meta.url).href,
      (m) => m.mountObject360,
      slide.object360,
      ctx,
      'object360'
    );
    return scope.handle;
  }

  // Interactive Plate (`LS-V6`)
  if (slide.plate) {
    const focusCls = slide.layout === 'plate-focus' ? ' is-plate-focus' : '';
    sec.innerHTML = `
      <div class="ls-sl-media-wrap is-split${focusCls}">
        <div class="ls-sl-media-cap ls-sl-body">
          ${slide.heading ? `<h2 class="ls-sl-h">${slide.heading}</h2>` : ''}
          ${renderParagraphs(slide.body || [])}
          ${renderFormula(slide.formula)}
          ${renderReadouts(slide.readouts || [])}
          ${renderReveal(slide.reveal)}
        </div>
        ${renderInteractivePlateHtml(slide.plate, ctx)}
      </div>
    `;
    wireInteractivePlate(scope, slide.plate, ctx);
    return scope.handle;
  }

  // Wide Plate (`wide-plate`)
  if (slide.layout === 'wide-plate' && hasRightPlate) {
    sec.innerHTML = `
      <div class="ls-sl-wide-plate ls-sl-body">
        <div class="ls-sl-wide-head">
          <div>${slide.heading ? `<h2 class="ls-sl-h">${slide.heading}</h2>` : ''}</div>
          <div class="ls-sl-wide-lede">${renderParagraphs(slide.body || [])}</div>
        </div>
        <div class="ls-sl-wide-stage" data-stage-host>
          ${slide.beforeAfter ? renderBeforeAfterMarkup(slide.beforeAfter, ctx) : ''}
          ${slide.rightHtml || ''}
        </div>
      </div>
    `;
    hydrateConceptAttachments(scope, sec.querySelector('[data-stage-host]'), slide, diagramSpec, ctx);
    return scope.handle;
  }

  // Standard `split` or `beside` (for shared 3D scene) or single-column prose
  if (slide.layout === 'beside' || slide.sharedScenePreset || (slide.scene && slide.scene !== 'none')) {
    sec.classList.add('is-beside-grid');
  } else if (hasRightPlate) {
    sec.classList.add('is-split-grid');
  }

  sec.innerHTML = `
    <div class="ls-sl-col ls-sl-body">
      ${slide.heading ? `<h2 class="ls-sl-h">${slide.heading}</h2>` : ''}
      ${renderParagraphs(slide.body || [])}
      ${renderFormula(slide.formula)}
      ${renderReadouts(slide.readouts || [])}
      ${slide.colControlsHtml || ''}
      ${renderParagraphs(slide.afterReadouts || [])}
      ${renderReveal(slide.reveal)}
    </div>
    ${hasRightPlate ? `
      <div class="ls-sl-fig-area" data-stage-host>
        ${slide.beforeAfter ? renderBeforeAfterMarkup(slide.beforeAfter, ctx) : ''}
        ${slide.rightHtml || ''}
      </div>
    ` : ''}
  `;

  if (hasRightPlate) {
    hydrateConceptAttachments(scope, sec.querySelector('[data-stage-host]'), slide, diagramSpec, ctx);
  }
  return scope.handle;
}

function mountDiagramAttachment(scope, host, diagramSpec, ctx) {
  lazyMount(
    scope,
    host,
    new URL('../slide-kit/diagrams/controls.js', import.meta.url).href,
    (m) => m.mountDiagram,
    diagramSpec.spec || diagramSpec,
    {
      ...ctx,
      theme: diagramSpec.theme || 'rag',
      showRebate: diagramSpec.showRebate ?? false,
      showControls: diagramSpec.showControls ?? true,
      dedupeControls: diagramSpec.dedupeControls ?? true,
      showFormula: diagramSpec.showFormula ?? false,
      ...(diagramSpec.opts || {}),
    },
    'diagram'
  );
}

function hydrateConceptAttachments(scope, host, slide, diagramSpec, ctx) {
  if (!host) return;
  if (slide.beforeAfter) wireBeforeAfter(scope, slide.beforeAfter);
  if (diagramSpec) mountDiagramAttachment(scope, host, diagramSpec, ctx);
  if (slide.chart) {
    lazyMount(scope, host, new URL('../slide-kit/charts-kit.js', import.meta.url).href, (m) => m.mountChart, slide.chart, ctx, 'chart');
  }
  if (slide.loupe) {
    lazyMount(scope, host, new URL('../slide-kit/viewers-kit.js', import.meta.url).href, (m) => m.mountLoupe, slide.loupe, ctx, 'loupe');
  }
  if (slide.annotatedImage) {
    lazyMount(scope, host, new URL('../slide-kit/viewers-kit.js', import.meta.url).href, (m) => m.mountAnnotatedImage, slide.annotatedImage, ctx, 'annotatedImage');
  }
  if (slide.customLab?.module) {
    lazyMount(scope, host, slide.customLab.module, (m) => m[slide.customLab.exportName || 'mount'] || m.default, slide.customLab.opts || {}, ctx, 'customLab');
  }
}

/* ── Generalized Interactive Slide Lab Renderer Factory (`LS-I1`–`LS-I9`) ── */
function makeInteractiveLabRenderer({ moduleRel, pickMount, specKey, label }) {
  return (slide, ctx) => {
    const scope = createSlideScope(slide, ctx);
    scope.el.classList.add('is-bleed');
    scope.el.innerHTML = `<div class="ls-sl-bleed-wrap"><div class="ls-sl-ix-host" data-ix-type="${escapeHtml(label)}"></div></div>`;
    const host = scope.el.querySelector('.ls-sl-ix-host');
    const labSpec = (specKey && slide[specKey]) ? slide[specKey] : slide;
    lazyMount(
      scope,
      host,
      new URL(moduleRel, import.meta.url).href,
      (mod) => pickMount(mod, labSpec, slide),
      labSpec,
      ctx,
      label
    );
    return scope.handle;
  };
}

/* ── Register All 19 Core Slide Types (+ `media` alias) ── */
registerSlideType('cover', { layout: 'full-bleed', render: renderCoverSlide });
registerSlideType('opening', { layout: 'plate-focus', render: renderMediaSlide });
registerSlideType('photo', { layout: 'plate-focus', render: renderMediaSlide });
registerSlideType('media', { layout: 'plate-focus', render: renderMediaSlide });
registerSlideType('concept', { layout: 'split', render: renderConceptSlide });
registerSlideType('check', { layout: 'centered', render: renderCheckSlide });
registerSlideType('compare', { layout: 'wide-plate', render: renderCompareSlide });
registerSlideType('table', { layout: 'wide-plate', render: renderTableSlide });
registerSlideType('stages', { layout: 'wide-plate', render: renderStagesSlide });
registerSlideType('key-number', { layout: 'centered', render: renderKeyNumberSlide });
registerSlideType('summary', { layout: 'field-card', render: renderSummarySlide });
registerSlideType('quiz', { layout: 'wide-plate', render: renderQuizSlide });
registerSlideType('prediction', {
  layout: 'wide-plate',
  render: (s, ctx) => renderWideKitSlide(s, ctx, {
    moduleRel: '../slide-kit/assess-kit.js',
    pickMount: (m) => m.mountPredictionGate,
    specKey: 'prediction',
    label: 'prediction',
  }),
});
registerSlideType('equation-machine', {
  layout: 'wide-plate',
  render: (s, ctx) => renderWideKitSlide(s, ctx, {
    moduleRel: '../slide-kit/math-kit.js',
    pickMount: (m) => m.mountEquationMachine,
    specKey: 'equationMachine',
    label: 'equation-machine',
  }),
});
registerSlideType('balance', {
  layout: 'wide-plate',
  render: (s, ctx) => renderWideKitSlide(s, ctx, {
    moduleRel: '../slide-kit/math-kit.js',
    pickMount: (m) => m.mountCoupledBalance,
    specKey: 'balance',
    label: 'balance',
  }),
});
registerSlideType('video-screening', { layout: 'full-bleed', render: renderVideoScreeningSlide });
registerSlideType('field-trip', { layout: 'wide-plate', render: renderFieldTripSlide });
registerSlideType('lab-sheet', {
  layout: 'wide-plate',
  render: (s, ctx) => renderWideKitSlide(s, ctx, {
    moduleRel: '../slide-kit/assess-kit.js',
    pickMount: (m) => m.mountLabDataSheet || m.mountLabSheet,
    specKey: 'labSheet',
    label: 'lab-sheet',
  }),
});
registerSlideType('fault-clinic', {
  layout: 'wide-plate',
  render: (s, ctx) => renderWideKitSlide(s, ctx, {
    moduleRel: '../slide-kit/assess-kit.js',
    pickMount: (m) => m.mountFaultClinic,
    specKey: 'faultClinic',
    label: 'fault-clinic',
  }),
});
registerSlideType('crit-room', {
  layout: 'wide-plate',
  render: (s, ctx) => renderWideKitSlide(s, ctx, {
    moduleRel: '../slide-kit/assess-kit.js',
    pickMount: (m) => m.mountCritRubric || m.mountCritRoom,
    specKey: 'critRoom',
    label: 'crit-room',
  }),
});

/* ── Register All 9 Generalized Interactive Slide Labs (`LS-I1`–`LS-I9`) ── */
registerSlideType('tactile-reveal', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/reveal-draw-kit.js',
    pickMount: (m) => m.mountTactileReveal,
    specKey: 'reveal',
    label: 'tactile-reveal',
  }),
});
registerSlideType('draw-predict', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/reveal-draw-kit.js',
    pickMount: (m) => m.mountDrawPredict,
    specKey: 'drawPredict',
    label: 'draw-predict',
  }),
});
registerSlideType('discovery-sandbox', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/discovery-sandbox-kit.js',
    pickMount: (m) => m.mountDiscoverySandbox,
    specKey: 'sandbox',
    label: 'discovery-sandbox',
  }),
});
registerSlideType('curation-wall', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/curation-wall-kit.js',
    pickMount: (m) => m.mountCurationWall,
    specKey: 'curation',
    label: 'curation-wall',
  }),
});
registerSlideType('triage-sheet', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/triage-sheet-kit.js',
    pickMount: (m) => m.mountTriageSheet,
    specKey: 'triage',
    label: 'triage-sheet',
  }),
});
registerSlideType('visual-forensics', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/visual-forensics-kit.js',
    pickMount: (m) => m.mountVisualForensics,
    specKey: 'forensics',
    label: 'visual-forensics',
  }),
});
registerSlideType('video-timing', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/video-timing-kit.js',
    pickMount: (m, spec, slide) => (
      (spec?.mode === 'scrub-compare' || slide?.mode === 'scrub-compare')
        ? m.mountVideoScrubCompare
        : m.mountVideoTiming
    ),
    specKey: 'videoTiming',
    label: 'video-timing',
  }),
});
registerSlideType('spatial-bench', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/spatial-bench-kit.js',
    pickMount: (m, spec, slide) => {
      const mode = spec?.benchMode || spec?.mode || slide?.benchMode || 'floorplan';
      if (mode === 'sample-probe' || mode === 'probe') return m.mountSampleProbe;
      if (mode === 'nomograph') return m.mountNomographBench;
      if (mode === 'calibration-ring' || mode === 'ring') return m.mountCalibrationRing;
      return m.mountSpatialFloorplan;
    },
    specKey: 'spatialBench',
    label: 'spatial-bench',
  }),
});
registerSlideType('virtual-crit', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/byok-gemini-kit.js',
    pickMount: (m) => m.mountVirtualCrit,
    specKey: 'critique',
    label: 'virtual-crit',
  }),
});
registerSlideType('socratic-mentor', {
  layout: 'bleed-diagram',
  render: makeInteractiveLabRenderer({
    moduleRel: '../slide-kit/labs/byok-gemini-kit.js',
    pickMount: (m) => m.mountSocraticMentor,
    specKey: 'mentor',
    label: 'socratic-mentor',
  }),
});

/**
 * Render any declarative slide object using the registered slide renderer,
 * returning a normalized lifecycle handle `{ el, destroy, setState }`.
 *
 * @param {Object} slide
 * @param {Object} [ctx]
 * @returns {{ el: HTMLElement, setState: (patch: Object) => void, destroy: () => void }}
 */
export function renderSlide(slide, ctx = {}) {
  const safeSlide = slide && typeof slide === 'object' ? slide : { type: 'concept', heading: '', body: [] };
  const requestedType = String(safeSlide.type || 'concept').trim();
  const def = getSlideRenderer(requestedType) || getSlideRenderer('concept');

  let rawResult;
  if (def.render) {
    rawResult = def.render(safeSlide, ctx);
  } else if (def.mount) {
    const scope = createSlideScope(safeSlide, ctx);
    if (def.layout === 'bleed-diagram' || def.layout === 'full-bleed') {
      scope.el.classList.add('is-bleed');
    }
    const inst = def.mount(scope.el, safeSlide, { ...ctx, signal: scope.signal });
    if (inst && typeof inst === 'object') scope.trackChild(inst);
    rawResult = scope.handle;
  }

  const el = rawResult?.el || rawResult;
  const userSetState = typeof rawResult?.setState === 'function' ? rawResult.setState : () => {};
  const userDestroy = typeof rawResult?.destroy === 'function'
    ? rawResult.destroy
    : (typeof rawResult?.cleanup === 'function' ? rawResult.cleanup : () => {});

  // Invoke optional declarative slide.mount(el, ctx) hook and wrap cleanup safely
  let hookCleanup = null;
  if (typeof safeSlide.mount === 'function' && el) {
    try {
      const hookRet = safeSlide.mount(el, ctx);
      if (typeof hookRet === 'function') hookCleanup = hookRet;
      else if (hookRet && typeof hookRet.destroy === 'function') hookCleanup = () => hookRet.destroy();
    } catch (err) {
      reportDiagnostic('SLIDE_CUSTOM_MOUNT_ERROR', requestedType, err?.message, err);
    }
  }

  let tornDown = false;
  return {
    el,
    setState(patch) {
      if (tornDown) return;
      userSetState(patch);
    },
    destroy() {
      if (tornDown) return;
      tornDown = true;
      try {
        hookCleanup?.();
      } catch (err) {
        reportDiagnostic('SLIDE_HOOK_DESTROY_ERROR', requestedType, err?.message, err);
      }
      userDestroy();
    },
  };
}
