/**
 * Lesson Studio · Mountable Image Viewers & Inspection Kit (viewers-kit.js)
 *
 * Implements DESIGN_SYSTEM.md & COMPONENT_GUIDE.md Family 06:
 *   LS-V1 mountPlate            — Matte stage archival plate mount with rebate & credit
 *   LS-V2 mountLoupe            — 4× / 8× inspection loupe with pointer & keyboard pan
 *   LS-V3 mountBeforeAfter      — Pixel-aligned before/after comparison scrubber
 *   LS-V4 mountAnnotatedPlate   — Numbered callout pins synchronized with legend
 *   LS-V5 mountLightbox         — Top-layer native <dialog closedby="any"> lightbox
 *   LS-V6 mountInteractivePlate — Loupe + lightbox zoom + i-flip archival back + click-only sparkles
 *   LS-V7 mountObject360        — 360° drag-to-rotate turntable (all-intra MP4 or frame ring)
 *
 * Every mount function returns `{ el, destroy, ... }` and guarantees zero listener/RAF leaks.
 */

import { DEFAULT_DOMAIN_CONFIG } from '../domain-adapter/load-config.js';
import { resolveAssetUrl } from './asset-url.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

/** Preserve exact SI/scientific unit casing inside uppercase rebate headers (`R-SYS-15`). */
function escRebate(s) {
  return esc(s).replace(
    /(?<=\d\s)(nm|um|mm|cm|m|km|ms|s|Hz|kHz|MHz|GHz|dB|Pa|kPa|MPa|mV|V|mA|A|W|kW|lx|cd|kg|g|mg)(?=\b)/g,
    '<span class="ls-unit">$1</span>'
  );
}

function getAssetSrc(url, ctx) {
  if (!url) return '';
  if (typeof ctx?.assetUrl === 'function') return ctx.assetUrl(url);
  return resolveAssetUrl(url, ctx?.config || null);
}

function getBrandLabel(cfg, ctx) {
  return cfg?.label || ctx?.config?.displayName || DEFAULT_DOMAIN_CONFIG.displayName;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * LS-V1: Archival Plate Mount with matte stage frame, uncropped `object-fit: contain` image,
 * rebate header, caption, and archive credit.
 */
export function mountPlate(host, spec = {}, ctx = {}) {
  const {
    src = '',
    alt = '',
    rebateLeft = `${getBrandLabel(spec, ctx).toUpperCase()} · ARCHIVAL PLATE`,
    rebateRight = 'PLATE',
    caption = '',
    credit = '',
    loading = 'lazy',
  } = spec;

  const resolvedSrc = getAssetSrc(src, ctx);
  host.innerHTML = `
    <figure class="ls-mount">
      <div class="ls-rebate">
        <span>${escRebate(rebateLeft)}</span>
        <span class="ls-reb-right">${escRebate(rebateRight)}</span>
      </div>
      <img src="${esc(resolvedSrc)}" alt="${esc(alt)}" loading="${esc(loading)}">
      ${caption || credit ? `
        <figcaption>
          ${caption ? `<span>${caption}</span>` : ''}
          ${credit ? ` <span class="ls-credit">${esc(credit)}</span>` : ''}
        </figcaption>
      ` : ''}
    </figure>
  `;
  const el = host.firstElementChild;
  return {
    el,
    destroy() {
      host.innerHTML = '';
    },
  };
}

/**
 * LS-V2: 4× / 8× Inspection Loupe with circular reticle, coordinate readout,
 * pointer lock, and Arrow/Escape keyboard pan (`R-INT-03` isolated).
 */
export function mountLoupe(host, spec = {}, ctx = {}) {
  const {
    src = '',
    alt = '',
    rebateLeft = `${getBrandLabel(spec, ctx).toUpperCase()} · INSPECTION PLATE`,
    caption = '',
    initialMag = 4,
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const resolvedSrc = getAssetSrc(src, ctx);
  let mag = initialMag === 8 ? 8 : 4;
  let locked = false;
  let cx = 50;
  let cy = 50;

  host.innerHTML = `
    <figure class="ls-mount">
      <div class="ls-rebate">
        <span>${escRebate(rebateLeft)}</span>
        <span class="ls-reb-right" data-loupe-coord>INSPECTION LOUPE · ${mag}× MAGNIFICATION</span>
      </div>
      <div class="ls-loupe-stage" tabindex="0" role="application"
        aria-label="Inspection loupe. Move pointer or use arrow keys to inspect detail.">
        <img src="${esc(resolvedSrc)}" alt="${esc(alt)}" loading="lazy" draggable="false">
        <div class="ls-loupe-lens" aria-hidden="true"></div>
      </div>
      <div class="ls-mount-foot">
        <div class="ls-chips" role="group" aria-label="Loupe magnification">
          <button type="button" class="ls-chip" data-mag="4" aria-pressed="${mag === 4}">4× Loupe</button>
          <button type="button" class="ls-chip" data-mag="8" aria-pressed="${mag === 8}">8× Detail</button>
        </div>
        <button type="button" class="ls-btn is-ghost is-small" data-loupe-lock aria-pressed="false">Lock loupe center</button>
      </div>
      ${caption ? `<figcaption>${caption}</figcaption>` : ''}
    </figure>
  `;

  const el = host.firstElementChild;
  const stage = host.querySelector('.ls-loupe-stage');
  const img = stage.querySelector('img');
  const lens = stage.querySelector('.ls-loupe-lens');
  const coord = host.querySelector('[data-loupe-coord]');
  const lockBtn = host.querySelector('[data-loupe-lock]');
  const magBtns = [...host.querySelectorAll('[data-mag]')];

  function updateLens(pctX, pctY, show = true) {
    cx = Math.max(4, Math.min(96, pctX));
    cy = Math.max(4, Math.min(96, pctY));
    const r = stage.getBoundingClientRect();
    const lw = lens.offsetWidth || 148;
    const lh = lens.offsetHeight || 148;
    const px = (cx / 100) * r.width;
    const py = (cy / 100) * r.height;
    lens.style.left = `${px}px`;
    lens.style.top = `${py}px`;
    lens.style.backgroundImage = `url("${img.currentSrc || resolvedSrc}")`;
    lens.style.backgroundSize = `${r.width * mag}px ${r.height * mag}px`;
    lens.style.backgroundPosition = `${-(px * mag - lw / 2)}px ${-(py * mag - lh / 2)}px`;
    lens.classList.toggle('is-on', show);
    if (coord) coord.textContent = `INSPECTION LOUPE · ${mag}× · X ${Math.round(cx)}% Y ${Math.round(cy)}%`;
  }

  stage.addEventListener('pointermove', (e) => {
    if (locked) return;
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    updateLens(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100, true);
  }, { signal: ac.signal });

  stage.addEventListener('pointerleave', () => {
    if (!locked) lens.classList.remove('is-on');
  }, { signal: ac.signal });

  stage.addEventListener('click', () => {
    locked = !locked;
    lockBtn.setAttribute('aria-pressed', String(locked));
    lockBtn.textContent = locked ? 'Unlock loupe' : 'Lock loupe center';
    updateLens(cx, cy, locked);
  }, { signal: ac.signal });

  stage.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 10 : 4;
    if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); locked = true; updateLens(cx + step, cy, true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); locked = true; updateLens(cx - step, cy, true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); locked = true; updateLens(cx, cy - step, true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); locked = true; updateLens(cx, cy + step, true); }
    else if (e.key === 'Escape') { e.stopPropagation(); locked = false; lens.classList.remove('is-on'); }
    else return;
    lockBtn.setAttribute('aria-pressed', String(locked));
    lockBtn.textContent = locked ? 'Unlock loupe' : 'Lock loupe center';
  }, { signal: ac.signal });

  lockBtn.addEventListener('click', () => {
    locked = !locked;
    lockBtn.setAttribute('aria-pressed', String(locked));
    lockBtn.textContent = locked ? 'Unlock loupe' : 'Lock loupe center';
    updateLens(cx, cy, locked);
  }, { signal: ac.signal });

  magBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mag = Number(btn.dataset.mag) || 4;
      magBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (locked || lens.classList.contains('is-on')) updateLens(cx, cy, true);
      else if (coord) coord.textContent = `INSPECTION LOUPE · ${mag}× MAGNIFICATION`;
    }, { signal: ac.signal });
  });

  function setMag(m) {
    mag = m === 8 ? 8 : 4;
    magBtns.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.mag) === mag)));
    updateLens(cx, cy, locked);
  }

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    setMag,
    setState(patch = {}) {
      if (patch.mag != null) setMag(patch.mag);
      if (patch.x != null || patch.y != null) updateLens(patch.x ?? cx, patch.y ?? cy, true);
    },
    getState: () => ({ mag, locked, x: cx, y: cy }),
    destroy,
  };
}

/**
 * LS-V3: Before / After Comparison Scrubber with vertical divider, handle mounted on
 * the dividing line, pointer scrubbing, and `←`/`→` keyboard support.
 */
export function mountBeforeAfter(host, spec = {}, ctx = {}) {
  const {
    beforeSrc = '',
    afterSrc = '',
    beforeLabel = 'Before',
    afterLabel = 'After',
    alt = '',
    rebateLeft = 'BEFORE / AFTER COMPARISON',
    rebateRight = 'SCRUBBER',
    caption = '',
    initial = 50,
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  let pos = Math.max(0, Math.min(100, Number(initial) || 50));
  const beforeUrl = getAssetSrc(beforeSrc, ctx);
  const afterUrl = getAssetSrc(afterSrc, ctx);

  host.innerHTML = `
    <figure class="ls-mount">
      <div class="ls-rebate">
        <span>${escRebate(rebateLeft)}</span>
        <span class="ls-reb-right">${escRebate(rebateRight)}</span>
      </div>
      <div class="ls-ba" data-ba-stage>
        <img class="ls-ba-after" src="${esc(afterUrl)}" alt="${esc(alt || afterLabel)}" draggable="false">
        <div class="ls-ba-before" data-ba-before>
          <img src="${esc(beforeUrl)}" alt="${esc(beforeLabel)}" draggable="false">
        </div>
        <div class="ls-ba-divider" data-ba-div aria-hidden="true"></div>
        <div class="ls-ba-handle" data-ba-handle aria-hidden="true">◂▸</div>
        <span class="ls-ba-tag is-left">${esc(beforeLabel)}</span>
        <span class="ls-ba-tag is-right">${esc(afterLabel)}</span>
        <input class="ls-ba-range" type="range" min="0" max="100" step="1" value="${pos}"
          aria-label="Before and after comparison position">
      </div>
      ${caption ? `<figcaption>${caption}</figcaption>` : ''}
    </figure>
  `;

  const el = host.firstElementChild;
  const stage = host.querySelector('[data-ba-stage]');
  const before = host.querySelector('[data-ba-before]');
  const div = host.querySelector('[data-ba-div]');
  const handle = host.querySelector('[data-ba-handle]');
  const range = host.querySelector('.ls-ba-range');

  const apply = (pct) => {
    pos = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    stage.style.setProperty('--ba-pos', `${pos}%`);
    if (before) before.style.clipPath = `inset(0 ${100 - pos}% 0 0)`;
    if (div) div.style.left = `${pos}%`;
    if (handle) handle.style.left = `${pos}%`;
    range.value = String(pos);
  };
  apply(pos);

  range.addEventListener('input', () => apply(Number(range.value)), { signal: ac.signal });
  range.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.stopPropagation();
    }
  }, { signal: ac.signal });

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    setPosition: apply,
    setState(patch = {}) {
      if (patch.position != null) apply(patch.position);
    },
    getState: () => ({ position: pos }),
    destroy,
  };
}

/**
 * LS-V4: Annotated Plate with 2–6 percentage-positioned numbered callout pins
 * synchronized bi-directionally with a hairline legend.
 */
export function mountAnnotatedPlate(host, spec = {}, ctx = {}) {
  const {
    src = '',
    alt = '',
    rebateLeft = 'ANNOTATED PLATE',
    rebateRight = 'CALLOUT PINS',
    pins = [],
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const resolvedSrc = getAssetSrc(src, ctx);
  let activeIdx = 0;

  host.innerHTML = `
    <div class="ls-annot-wrap">
      <figure class="ls-mount">
        <div class="ls-rebate">
          <span>${escRebate(rebateLeft)}</span>
          <span class="ls-reb-right">${escRebate(rebateRight)}</span>
        </div>
        <div class="ls-annot-stage">
          <img src="${esc(resolvedSrc)}" alt="${esc(alt)}" loading="lazy" draggable="false">
          ${pins.map((p, i) => `
            <button type="button" class="ls-pin" data-pin="${i}" aria-pressed="${i === 0}"
              aria-label="Part ${i + 1}: ${esc(p.title)}"
              style="left:${Number(p.x)}%;top:${Number(p.y)}%">${i + 1}</button>
          `).join('')}
        </div>
      </figure>
      <ol class="ls-pin-legend">
        ${pins.map((p, i) => `
          <li data-pin-row="${i}" class="${i === 0 ? 'is-on' : ''}">
            <b>${i + 1}</b>
            <span><strong>${esc(p.title)}</strong>${p.detail ? ` — ${p.detail}` : ''}</span>
          </li>
        `).join('')}
      </ol>
    </div>
  `;

  const el = host.firstElementChild;
  const pinBtns = [...host.querySelectorAll('[data-pin]')];
  const rows = [...host.querySelectorAll('[data-pin-row]')];

  const select = (idx) => {
    activeIdx = Math.max(0, Math.min(pins.length - 1, Number(idx) || 0));
    pinBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === activeIdx)));
    rows.forEach((r, k) => r.classList.toggle('is-on', k === activeIdx));
  };

  pinBtns.forEach((b, k) => b.addEventListener('click', () => select(k), { signal: ac.signal }));
  rows.forEach((r, k) => r.addEventListener('click', () => select(k), { signal: ac.signal }));

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    select,
    setState(patch = {}) {
      if (patch.selected != null) select(patch.selected);
    },
    getState: () => ({ selected: activeIdx }),
    destroy,
  };
}

/** Alias matching `docs/COMPONENT_GUIDE.md` (`LS-V4`). */
export const mountAnnotatedImage = mountAnnotatedPlate;

/**
 * LS-V5: Top-Layer Native `<dialog closedby="any">` Lightbox Modal with Safari backdrop
 * click fallback, keyboard `←`/`→` stepping, and explicit `destroy()`.
 */
export function mountLightbox(items = [], opts = {}) {
  const ac = new AbortController();
  const list = Array.isArray(items) ? items : [];
  const label = opts.ariaLabel || 'Full-frame plate inspection';

  const dlg = document.createElement('dialog');
  dlg.className = 'ls-lightbox';
  dlg.setAttribute('closedby', 'any');
  dlg.setAttribute('aria-label', label);
  dlg.innerHTML = `
    <div class="ls-lb-head">
      <span class="ls-lb-meta" data-lb-meta>Frame 01</span>
      <div class="ls-lb-actions">
        ${list.length > 1 ? `
          <button type="button" class="ls-btn is-ghost is-small" data-lb-prev aria-label="Previous frame">← Prev</button>
          <button type="button" class="ls-btn is-ghost is-small" data-lb-next aria-label="Next frame">Next →</button>
        ` : ''}
        <button type="button" class="ls-btn is-ghost is-small" data-lb-close aria-label="Close lightbox">× Close</button>
      </div>
    </div>
    <figure class="ls-lb-body">
      <img data-lb-img src="" alt="">
      <figcaption data-lb-cap></figcaption>
    </figure>
  `;
  document.body.appendChild(dlg);

  let idx = 0;
  let lastTrigger = null;
  const img = dlg.querySelector('[data-lb-img]');
  const meta = dlg.querySelector('[data-lb-meta]');
  const cap = dlg.querySelector('[data-lb-cap]');

  function show(i) {
    if (!list.length) return;
    idx = ((Number(i) || 0) % list.length + list.length) % list.length;
    const item = list[idx];
    img.src = getAssetSrc(item.src || '', opts.ctx);
    img.alt = item.alt || item.title || '';
    meta.textContent = list.length > 1
      ? `${String(idx + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}${item.title ? ` · ${item.title}` : ''}`
      : (item.title || 'Full-Frame Inspection');
    cap.innerHTML = item.caption || '';
    cap.hidden = !item.caption;
  }

  dlg.querySelector('[data-lb-prev]')?.addEventListener('click', () => show(idx - 1), { signal: ac.signal });
  dlg.querySelector('[data-lb-next]')?.addEventListener('click', () => show(idx + 1), { signal: ac.signal });
  dlg.querySelector('[data-lb-close]')?.addEventListener('click', () => dlg.close(), { signal: ac.signal });

  if (typeof HTMLDialogElement === 'undefined' || !('closedBy' in HTMLDialogElement.prototype)) {
    dlg.addEventListener('click', (e) => {
      if (e.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        dlg.close();
      }
    }, { signal: ac.signal });
  }

  dlg.addEventListener('keydown', (e) => {
    if (list.length > 1 && e.key === 'ArrowRight') { e.preventDefault(); show(idx + 1); }
    if (list.length > 1 && e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
  }, { signal: ac.signal });

  dlg.addEventListener('close', () => {
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus({ preventScroll: true });
      lastTrigger = null;
    }
  }, { signal: ac.signal });

  function open(i = 0) {
    lastTrigger = typeof document !== 'undefined' ? document.activeElement : null;
    show(i);
    if (!dlg.open) dlg.showModal();
  }

  function close() {
    if (dlg.open) dlg.close();
  }

  function destroy() {
    close();
    ac.abort();
    dlg.remove();
  }

  return { el: dlg, open, close, show, destroy };
}

/** Convenience one-shot lightbox helper matching `docs/COMPONENT_GUIDE.md` (`LS-V5`). */
export function openLightbox(items = [], startIdx = 0, opts = {}) {
  const lb = mountLightbox(items, opts);
  lb.el.addEventListener('close', () => lb.destroy(), { once: true });
  lb.open(startIdx);
  return lb;
}

/**
 * LS-V6: Interactive Plate (`plate-focus` primary viewer) with:
 * - Uncropped `object-fit: contain` plate image
 * - 4× / 8× optical loupe
 * - Full-frame native `<dialog>` lightbox zoom
 * - `i`-flip archival metadata back closing via square `×`
 * - Click-only narration-synced sparkle hotspots (`setState({ litSparkles })`)
 */
export function mountInteractivePlate(host, spec = {}, ctx = {}) {
  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const src = getAssetSrc(spec.src || '', ctx);
  const alt = spec.alt || '';
  const back = spec.back || null;
  const hasBack = Boolean(back || spec.credit || spec.caption);
  const sparkles = Array.isArray(spec.sparkles) ? spec.sparkles : [];
  const cap = spec.caption || '';
  const eager = Boolean(spec.eager);
  const recordStamp = spec.recordStamp || 'ARCHIVAL PLATE RECORD';

  host.innerHTML = `
    <div class="ls-ip-card" data-ip-card>
      <div class="ls-ip-inner">
        <div class="ls-ip-face ls-ip-front">
          <div class="ls-ip-toolbar" role="toolbar" aria-label="Image plate tools">
            <button type="button" class="ls-ip-tool" data-ip-loupe aria-pressed="false"
              aria-label="Toggle inspection loupe" title="Inspection loupe (4× / 8×)">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5"/>
                <line x1="12.5" y1="12.5" x2="17" y2="17"/>
              </svg>
            </button>
            <button type="button" class="ls-ip-tool" data-ip-zoom
              aria-label="Zoom full screen" title="Full-frame zoom">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                <path d="M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4"/>
              </svg>
            </button>
            ${hasBack ? `
              <button type="button" class="ls-ip-tool" data-ip-flip aria-pressed="false"
                aria-label="Flip plate for details and credits" title="Flip plate for details &amp; credits">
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
              <img class="ls-ip-img" src="${esc(src)}" alt="${esc(alt)}" loading="${eager ? 'eager' : 'lazy'}" draggable="false">
              <div class="ls-ip-loupe-lens" data-ip-lens aria-hidden="true"></div>
              ${sparkles.map((sp) => `
                <button type="button" class="ls-sparkle" data-sparkle="${esc(sp.id)}"
                  style="left:${Number(sp.x)}%;top:${Number(sp.y)}%"
                  aria-label="Inspect detail: ${esc(sp.title)}" aria-expanded="false">
                  <span class="ls-sparkle-ring" aria-hidden="true"></span>
                  <svg class="ls-sparkle-star" viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path d="M10 1.5L12.1 7.9L18.5 10L12.1 12.1L10 18.5L7.9 12.1L1.5 10L7.9 7.9Z"/>
                  </svg>
                </button>
              `).join('')}
              <div class="ls-sparkle-pop" data-ip-pop hidden role="dialog" aria-label="Plate detail">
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
              <span class="ls-ip-back-stamp">${esc(recordStamp)}</span>
              <button type="button" class="ls-ip-tool" data-ip-flip
                aria-label="Close details and return to plate" title="Return to plate">
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true">
                  <line x1="5" y1="5" x2="15" y2="15"/>
                  <line x1="15" y1="5" x2="5" y2="15"/>
                </svg>
              </button>
            </div>
            <div class="ls-ip-back-body">
              ${back?.title ? `<h3>${esc(back.title)}</h3>` : ''}
              ${back?.maker || back?.date || back?.medium || back?.process || back?.archive ? `
                <dl class="ls-ip-meta">
                  ${back.maker ? `<div><dt>Creator</dt><dd>${esc(back.maker)}</dd></div>` : ''}
                  ${back.date ? `<div><dt>Date</dt><dd>${esc(back.date)}</dd></div>` : ''}
                  ${back.medium || back.process ? `<div><dt>Medium</dt><dd>${esc(back.medium || back.process)}</dd></div>` : ''}
                  ${back.archive ? `<div><dt>Collection</dt><dd>${esc(back.archive)}</dd></div>` : ''}
                </dl>
              ` : ''}
              ${back?.description ? `<p class="ls-ip-back-desc">${back.description}</p>` : (cap ? `<p class="ls-ip-back-desc">${cap}</p>` : '')}
              ${back?.credit || spec.credit ? `<p class="ls-ip-back-credit">${esc(back?.credit || spec.credit)}</p>` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  const card = host.querySelector('[data-ip-card]');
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
  let openSparkleId = null;
  let activeLightbox = null;
  const litSparkles = new Set();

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

  const closeSparklePop = () => {
    openSparkleId = null;
    if (pop) pop.hidden = true;
    card.querySelectorAll('.ls-sparkle').forEach((b) => {
      b.classList.remove('is-open');
      b.setAttribute('aria-expanded', 'false');
    });
  };

  const setFlipped = (next) => {
    flipped = Boolean(next);
    card.classList.toggle('is-flipped', flipped);
    if (backFace) backFace.setAttribute('aria-hidden', String(!flipped));
    flipBtns.forEach((b) => b.setAttribute('aria-pressed', String(flipped)));
    if (flipped) {
      closeSparklePop();
      setLoupeMag(0);
    }
  };

  flipBtns.forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    setFlipped(!flipped);
  }, { signal: ac.signal }));

  zoomBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (activeLightbox) activeLightbox.destroy();
    activeLightbox = mountLightbox([{
      src,
      alt,
      title: back?.title || spec.rebateRight || '',
      caption: back?.description || cap,
    }], { ctx });
    activeLightbox.open(0);
  }, { signal: ac.signal });

  loupeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (flipped) setFlipped(false);
    closeSparklePop();
    setLoupeMag(loupeMag === 0 ? 4 : (loupeMag === 4 ? 8 : 0));
  }, { signal: ac.signal });

  const moveLens = (e) => {
    if (!loupeMag || !box || !img || !lens) return;
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = Math.max(0, Math.min(r.width, e.clientX - r.left));
    const y = Math.max(0, Math.min(r.height, e.clientY - r.top));
    const lw = lens.offsetWidth || 152;
    const lh = lens.offsetHeight || 152;
    lens.style.left = `${x}px`;
    lens.style.top = `${y}px`;
    lens.style.backgroundImage = `url("${img.currentSrc || src}")`;
    lens.style.backgroundSize = `${r.width * loupeMag}px ${r.height * loupeMag}px`;
    lens.style.backgroundPosition = `${-(x * loupeMag - lw / 2)}px ${-(y * loupeMag - lh / 2)}px`;
    lens.classList.add('is-on');
  };

  box?.addEventListener('pointermove', moveLens, { signal: ac.signal });
  box?.addEventListener('pointerleave', () => lens?.classList.remove('is-on'), { signal: ac.signal });
  box?.addEventListener('click', (e) => {
    if (e.target.closest('.ls-sparkle, .ls-sparkle-pop')) return;
    if (loupeMag === 4) { setLoupeMag(8); moveLens(e); }
    else if (loupeMag === 8) setLoupeMag(0);
    else if (pop && !pop.hidden) closeSparklePop();
  }, { signal: ac.signal });

  card.querySelectorAll('.ls-sparkle').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const spId = btn.dataset.sparkle;
      if (openSparkleId === spId && pop && !pop.hidden) {
        closeSparklePop();
        return;
      }
      const sp = sparkles.find((s) => String(s.id) === String(spId));
      if (!sp || !pop) return;
      if (loupeMag) setLoupeMag(0);
      ctx?.pauseNarration?.();
      host.dispatchEvent(new CustomEvent('ls:pause-narration', { bubbles: true }));
      openSparkleId = spId;
      popTitle.textContent = sp.title || '';
      popBody.innerHTML = sp.detail || '';
      const x = Number(sp.x ?? 50);
      const y = Number(sp.y ?? 50);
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
    }, { signal: ac.signal });
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
      if (!pop || pop.hidden) return;
      if (e.target.closest('.ls-sparkle-pop, .ls-sparkle')) return;
      closeSparklePop();
    }, { signal: ac.signal });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && pop && !pop.hidden) closeSparklePop();
    }, { signal: ac.signal });
  }

  function setLitSparkles(ids = []) {
    litSparkles.clear();
    for (const id of ids) litSparkles.add(String(id));
    card.querySelectorAll('.ls-sparkle').forEach((b) => {
      b.classList.toggle('is-lit', litSparkles.has(String(b.dataset.sparkle)));
    });
  }

  function destroy() {
    if (activeLightbox) {
      activeLightbox.destroy();
      activeLightbox = null;
    }
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el: card,
    setFlipped,
    setLoupeMag,
    setLitSparkles,
    closeSparklePop,
    setState(patch = {}) {
      if (typeof patch.flipped === 'boolean') setFlipped(patch.flipped);
      if (patch.loupeMag != null) setLoupeMag(patch.loupeMag);
      if (Array.isArray(patch.litSparkles)) setLitSparkles(patch.litSparkles);
      if (patch.sparkleId != null) setLitSparkles([patch.sparkleId]);
    },
    getState: () => ({
      flipped,
      loupeMag,
      openSparkleId,
      litSparkles: [...litSparkles],
    }),
    destroy,
  };
}

/**
 * LS-V7: 360° Interactive Object Turntable Viewer.
 * Supports either an all-intra scrub-encoded MP4 (`videoSrc`) OR a multi-angle frame ring
 * (`frames[]`), with horizontal pointer drag-to-rotate, calibrated 0°–360° slider,
 * keyboard `←`/`→` stepping, Auto-Spin toggle, and optional `i`-flip archival back.
 */
export function mountObject360(host, spec = {}, ctx = {}) {
  const {
    videoSrc = '',
    frames = [],
    poster = '',
    alt = 'Interactive 360-degree object turntable',
    initialAngle = 0,
    back = null,
    recordStamp = 'ARCHIVAL OBJECT RECORD',
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const resolvedVideo = getAssetSrc(videoSrc, ctx);
  const frameList = Array.isArray(frames) ? frames.map((f) => getAssetSrc(f, ctx)) : [];
  const resolvedPoster = getAssetSrc(poster, ctx);
  const hasVideo = Boolean(resolvedVideo);
  const hasFrames = !hasVideo && frameList.length > 0;
  const hasBack = Boolean(back);

  let angle = ((Number(initialAngle) || 0) % 360 + 360) % 360;
  let spinning = false;
  let spinRaf = null;
  let lastTs = 0;
  let flipped = false;

  host.innerHTML = `
    <div class="ls-ip-card ls-o360-card" data-o360-card>
      <div class="ls-ip-inner">
        <div class="ls-ip-face ls-ip-front ls-o360-front">
          <div class="ls-ip-toolbar" role="toolbar" aria-label="Object turntable tools">
            <button type="button" class="ls-ip-tool ls-o360-spin-btn" data-o360-spin aria-pressed="false"
              title="Auto-rotate 360°" aria-label="Toggle automatic 360-degree rotation">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                <path d="M16 10a6 6 0 1 1-1.7-4.2"/>
                <polyline points="16 3.5 16 7 12.5 7"/>
              </svg>
            </button>
            ${hasBack ? `
              <button type="button" class="ls-ip-tool" data-o360-flip aria-pressed="false"
                aria-label="Show object details and credits" title="Object details &amp; credits">
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <circle cx="10" cy="10" r="7.5"/>
                  <line x1="10" y1="9" x2="10" y2="14"/>
                  <circle cx="10" cy="6.2" r="0.8" fill="currentColor" stroke="none"/>
                </svg>
              </button>
            ` : ''}
          </div>

          <div class="ls-o360-stage" data-o360-stage tabindex="0" role="application"
            aria-label="${esc(alt)}. Drag left or right or use arrow keys to rotate 360 degrees.">
            ${hasVideo ? `
              <video class="ls-o360-media" data-o360-video muted playsinline preload="auto" ${resolvedPoster ? `poster="${esc(resolvedPoster)}"` : ''}>
                <source src="${esc(resolvedVideo)}" type="video/mp4">
              </video>
            ` : `
              <img class="ls-o360-media" data-o360-img src="${esc(frameList[0] || resolvedPoster)}" alt="${esc(alt)}" draggable="false">
            `}
          </div>

          <div class="ls-o360-bar">
            <span class="ls-o360-bar-lbl">360° ROTATE</span>
            <input type="range" class="ls-o360-slider" data-o360-slider min="0" max="360" step="1"
              value="${Math.round(angle)}" aria-label="Object rotation angle in degrees">
            <span class="ls-o360-bar-val" data-o360-readout>${Math.round(angle)}°</span>
          </div>
        </div>

        ${hasBack ? `
          <div class="ls-ip-face ls-ip-back" aria-hidden="true">
            <div class="ls-ip-back-head">
              <span class="ls-ip-back-stamp">${esc(recordStamp)}</span>
              <button type="button" class="ls-ip-tool" data-o360-flip
                aria-label="Close details and return to object" title="Return to object">
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true">
                  <line x1="5" y1="5" x2="15" y2="15"/>
                  <line x1="15" y1="5" x2="5" y2="15"/>
                </svg>
              </button>
            </div>
            <div class="ls-ip-back-body">
              ${back.title ? `<h3>${esc(back.title)}</h3>` : ''}
              ${back.maker || back.date || back.medium || back.process || back.archive ? `
                <dl class="ls-ip-meta">
                  ${back.maker ? `<div><dt>Creator</dt><dd>${esc(back.maker)}</dd></div>` : ''}
                  ${back.date ? `<div><dt>Date</dt><dd>${esc(back.date)}</dd></div>` : ''}
                  ${back.medium || back.process ? `<div><dt>Medium</dt><dd>${esc(back.medium || back.process)}</dd></div>` : ''}
                  ${back.archive ? `<div><dt>Collection</dt><dd>${esc(back.archive)}</dd></div>` : ''}
                </dl>
              ` : ''}
              ${back.description ? `<p class="ls-ip-back-desc">${back.description}</p>` : ''}
              ${back.credit ? `<p class="ls-ip-back-credit">${esc(back.credit)}</p>` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  const card = host.querySelector('[data-o360-card]');
  const stage = host.querySelector('[data-o360-stage]');
  const video = host.querySelector('[data-o360-video]');
  const img = host.querySelector('[data-o360-img]');
  const slider = host.querySelector('[data-o360-slider]');
  const readout = host.querySelector('[data-o360-readout]');
  const spinBtn = host.querySelector('[data-o360-spin]');
  const flipBtns = [...host.querySelectorAll('[data-o360-flip]')];
  const backFace = host.querySelector('.ls-ip-back');

  if (hasFrames && typeof Image !== 'undefined') {
    frameList.forEach((fSrc) => {
      const im = new Image();
      im.src = fSrc;
    });
  }

  function applyAngle(nextDeg) {
    angle = ((Number(nextDeg) || 0) % 360 + 360) % 360;
    const rounded = Math.round(angle);
    if (slider) slider.value = String(rounded);
    if (readout) readout.textContent = `${rounded}°`;
    if (hasVideo && video && Number.isFinite(video.duration) && video.duration > 0) {
      const targetT = (angle / 360) * Math.max(0.05, video.duration - 0.04);
      if (Math.abs(video.currentTime - targetT) > 0.015) video.currentTime = targetT;
    } else if (hasFrames && img) {
      const idx = Math.round((angle / 360) * frameList.length) % frameList.length;
      if (img.getAttribute('src') !== frameList[idx]) img.src = frameList[idx];
    }
  }

  if (video) {
    video.addEventListener('loadedmetadata', () => applyAngle(angle), { once: true, signal: ac.signal });
  }

  let dragStartX = 0;
  let dragStartAngle = 0;
  let dragging = false;

  stage.addEventListener('pointerdown', (e) => {
    dragging = true;
    stopSpin();
    dragStartX = e.clientX;
    dragStartAngle = angle;
    stage.setPointerCapture?.(e.pointerId);
    stage.classList.add('is-dragging');
  }, { signal: ac.signal });

  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartX;
    const w = Math.max(240, stage.clientWidth || 500);
    applyAngle(dragStartAngle + (dx / w) * 360);
  }, { signal: ac.signal });

  const endDrag = () => {
    dragging = false;
    stage.classList.remove('is-dragging');
  };
  stage.addEventListener('pointerup', endDrag, { signal: ac.signal });
  stage.addEventListener('pointercancel', endDrag, { signal: ac.signal });

  stage.addEventListener('keydown', (e) => {
    const baseStep = hasFrames ? (360 / frameList.length) : 10;
    const step = e.shiftKey ? baseStep * 2 : baseStep;
    if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); stopSpin(); applyAngle(angle + step); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); stopSpin(); applyAngle(angle - step); }
  }, { signal: ac.signal });

  slider?.addEventListener('input', () => {
    stopSpin();
    applyAngle(Number(slider.value));
  }, { signal: ac.signal });

  function tickSpin(ts) {
    if (!spinning) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;
    const degPerSec = prefersReducedMotion() ? 18 : 48;
    applyAngle(angle + dt * degPerSec);
    spinRaf = requestAnimationFrame(tickSpin);
  }

  function stopSpin() {
    spinning = false;
    lastTs = 0;
    if (spinRaf) cancelAnimationFrame(spinRaf);
    spinRaf = null;
    spinBtn?.setAttribute('aria-pressed', 'false');
  }

  function startSpin() {
    if (spinning) return;
    spinning = true;
    lastTs = 0;
    spinBtn?.setAttribute('aria-pressed', 'true');
    spinRaf = requestAnimationFrame(tickSpin);
  }

  spinBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (spinning) stopSpin();
    else startSpin();
  }, { signal: ac.signal });

  flipBtns.forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    flipped = !flipped;
    if (flipped) stopSpin();
    card.classList.toggle('is-flipped', flipped);
    if (backFace) backFace.setAttribute('aria-hidden', String(!flipped));
    flipBtns.forEach((x) => x.setAttribute('aria-pressed', String(flipped)));
  }, { signal: ac.signal }));

  applyAngle(angle);

  function destroy() {
    stopSpin();
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el: card,
    setAngle: applyAngle,
    startSpin,
    stopSpin,
    setState(patch = {}) {
      if (patch.angle != null) applyAngle(patch.angle);
      if (patch.spinning === true) startSpin();
      if (patch.spinning === false) stopSpin();
    },
    getState: () => ({ angle, spinning, flipped }),
    destroy,
  };
}
