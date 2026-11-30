/**
 * Lesson Studio · Shared Companion Direct-Manipulation System (direct-manip.js)
 *
 * Implements LS-C6 (`R-INT-03`, `R-INT-06`):
 * - Precision tactile SVG handles driven 100% by `--ls-*` tokens
 * - 44×44 px WCAG touch hit targets (`r="22"`)
 * - CTM-accurate `getScreenCTM().inverse()` pointer tracking resilient to full
 *   `innerHTML` SVG re-renders
 * - Keyboard Arrow/Home/End/PageUp/PageDown isolation (`preventDefault` + `stopPropagation`)
 * - Explicit `destroy()` cleanup via `AbortController`
 */

const STYLE_ID = 'ls-direct-manip-styles';

function escAttr(v) {
  return String(v ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

export const DIRECT_MANIP_CSS = `@layer ls.kit {
  .ls-dm-handle {
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    outline: none;
  }
  .ls-dm-handle .ls-dm-halo {
    opacity: 0.56;
    transition: opacity 0.14s ease, stroke-width 0.14s ease, fill-opacity 0.14s ease;
  }
  .ls-dm-handle .ls-dm-arrows {
    opacity: 0.72;
    transition: opacity 0.14s ease;
  }
  .ls-dm-handle .ls-dm-focus {
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease;
  }
  .ls-dm-handle .ls-dm-rim {
    transition: stroke-width 0.14s ease, fill 0.14s ease;
  }
  .ls-dm-handle:hover .ls-dm-halo,
  .ls-dm-handle.is-dragging .ls-dm-halo,
  .ls-dm-handle:focus-visible .ls-dm-halo {
    opacity: 0.96;
    fill-opacity: 0.24;
    stroke: var(--ls-accent-highlight, #E4A545);
    stroke-width: 1.35;
  }
  .ls-dm-handle:hover .ls-dm-arrows,
  .ls-dm-handle.is-dragging .ls-dm-arrows,
  .ls-dm-handle:focus-visible .ls-dm-arrows {
    opacity: 1;
  }
  .ls-dm-handle:hover .ls-dm-rim,
  .ls-dm-handle.is-dragging .ls-dm-rim {
    stroke-width: 1.65;
  }
  .ls-dm-handle:focus-visible {
    outline: 2px solid var(--ls-accent-primary, #C41E25);
    outline-offset: 2px;
  }
  .ls-ix-shell.is-stage .ls-dm-handle:focus-visible {
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: 2px;
  }
  .ls-dm-handle:focus-visible .ls-dm-focus {
    opacity: 1;
  }
  .ls-dm-handle:active,
  .ls-dm-handle.is-dragging {
    cursor: grabbing;
  }
  .ls-dm-handle .ls-dm-tip {
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.14s ease;
  }
  .ls-dm-handle:hover .ls-dm-tip,
  .ls-dm-handle:focus-visible .ls-dm-tip,
  .ls-dm-handle.is-dragging .ls-dm-tip,
  .ls-dm-handle .ls-dm-tip.is-pinned {
    opacity: 1;
  }
  .ls-dm-draggable {
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    outline: none;
  }
  .ls-dm-draggable:focus-visible {
    outline: 2px solid var(--ls-accent-primary, #C41E25);
    outline-offset: 2px;
  }
  .ls-dm-draggable:active,
  .ls-dm-draggable.is-dragging {
    cursor: grabbing;
  }
  [data-dm-track] {
    cursor: pointer;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  svg.is-dm-dragging,
  svg.is-dm-dragging * {
    cursor: grabbing;
  }
  @media (prefers-reduced-motion: reduce) {
    .ls-dm-handle .ls-dm-halo,
    .ls-dm-handle .ls-dm-arrows,
    .ls-dm-handle .ls-dm-focus,
    .ls-dm-handle .ls-dm-rim,
    .ls-dm-handle .ls-dm-tip {
      transition: none;
    }
  }
}`;

/** Inject shared direct-manipulation handle CSS once into document.head. */
export function injectDirectManipStyles() {
  if (typeof document === 'undefined' || !document.head || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = DIRECT_MANIP_CSS;
  document.head.appendChild(style);
}

/**
 * Convert a Pointer/Mouse event's client coordinates to SVG user-space coordinates via
 * `getScreenCTM().inverse()`. Accurate under CSS container-query scaling, responsive layout,
 * or non-zero viewBox origins.
 */
export function getSvgPointerPoint(svgEl, event) {
  if (!svgEl || !event) return { x: 0, y: 0 };
  if (typeof svgEl.getScreenCTM === 'function' && typeof svgEl.createSVGPoint === 'function') {
    const ctm = svgEl.getScreenCTM();
    if (ctm) {
      try {
        const pt = svgEl.createSVGPoint();
        pt.x = event.clientX;
        pt.y = event.clientY;
        const p = pt.matrixTransform(ctm.inverse());
        if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
          return { x: p.x, y: p.y };
        }
      } catch (err) {
        console.error({
          code: 'LS_DM_CTM_INVERSE',
          component: 'direct-manip',
          detail: err?.message || String(err),
        });
      }
    }
  }
  const rect = typeof svgEl.getBoundingClientRect === 'function'
    ? svgEl.getBoundingClientRect()
    : { left: 0, top: 0, width: 0, height: 0 };
  const vb = svgEl.viewBox?.baseVal;
  if (rect.width > 0 && rect.height > 0 && vb && vb.width > 0 && vb.height > 0) {
    return {
      x: vb.x + ((event.clientX - rect.left) / rect.width) * vb.width,
      y: vb.y + ((event.clientY - rect.top) / rect.height) * vb.height,
    };
  }
  return { x: (event.clientX ?? 0) - rect.left, y: (event.clientY ?? 0) - rect.top };
}

function buildAxisArrows(axis, r, color) {
  const tip = r + 7.2;
  const base = r + 3.8;
  const half = 2.35;
  if (axis === 'x') {
    return [
      `<polygon points="${(-tip).toFixed(1)},0 ${(-base).toFixed(1)},${(-half).toFixed(1)} ${(-base).toFixed(1)},${half.toFixed(1)}" fill="${color}"/>`,
      `<polygon points="${tip.toFixed(1)},0 ${base.toFixed(1)},${(-half).toFixed(1)} ${base.toFixed(1)},${half.toFixed(1)}" fill="${color}"/>`,
    ].join('');
  }
  if (axis === 'y') {
    return [
      `<polygon points="0,${(-tip).toFixed(1)} ${(-half).toFixed(1)},${(-base).toFixed(1)} ${half.toFixed(1)},${(-base).toFixed(1)}" fill="${color}"/>`,
      `<polygon points="0,${tip.toFixed(1)} ${(-half).toFixed(1)},${base.toFixed(1)} ${half.toFixed(1)},${base.toFixed(1)}" fill="${color}"/>`,
    ].join('');
  }
  if (axis === 'arc' || axis === 'rot') {
    const ar = r + 5.2;
    const ax = ar * 0.78;
    const ay = -ar * 0.62;
    return [
      `<path d="M ${(-ax).toFixed(1)},${ay.toFixed(1)} A ${ar.toFixed(1)},${ar.toFixed(1)} 0 0,1 ${ax.toFixed(1)},${ay.toFixed(1)}" fill="none" stroke="${color}" stroke-width="1.25" stroke-linecap="round"/>`,
      `<polygon points="${(-ax - 2.6).toFixed(1)},${(ay + 2.6).toFixed(1)} ${(-ax + 1.8).toFixed(1)},${(ay - 1.6).toFixed(1)} ${(-ax + 2.8).toFixed(1)},${(ay + 2.5).toFixed(1)}" fill="${color}"/>`,
      `<polygon points="${(ax + 2.6).toFixed(1)},${(ay + 2.6).toFixed(1)} ${(ax - 1.8).toFixed(1)},${(ay - 1.6).toFixed(1)} ${(ax - 2.8).toFixed(1)},${(ay + 2.5).toFixed(1)}" fill="${color}"/>`,
    ].join('');
  }
  if (axis === 'diag') {
    const dTip = (r + 6.8) * 0.7071;
    const dBase = (r + 3.4) * 0.7071;
    const dPerp = 2.25 * 0.7071;
    return [
      `<polygon points="${(-dTip).toFixed(1)},${(-dTip).toFixed(1)} ${(-dBase + dPerp).toFixed(1)},${(-dBase - dPerp).toFixed(1)} ${(-dBase - dPerp).toFixed(1)},${(-dBase + dPerp).toFixed(1)}" fill="${color}"/>`,
      `<polygon points="${dTip.toFixed(1)},${dTip.toFixed(1)} ${(dBase - dPerp).toFixed(1)},${(dBase + dPerp).toFixed(1)} ${(dBase + dPerp).toFixed(1)},${(dBase - dPerp).toFixed(1)}" fill="${color}"/>`,
    ].join('');
  }
  const tip4 = r + 6.8;
  const base4 = r + 3.6;
  const h4 = 2.15;
  return [
    `<polygon points="${(-tip4).toFixed(1)},0 ${(-base4).toFixed(1)},${(-h4).toFixed(1)} ${(-base4).toFixed(1)},${h4.toFixed(1)}" fill="${color}"/>`,
    `<polygon points="${tip4.toFixed(1)},0 ${base4.toFixed(1)},${(-h4).toFixed(1)} ${base4.toFixed(1)},${h4.toFixed(1)}" fill="${color}"/>`,
    `<polygon points="0,${(-tip4).toFixed(1)} ${(-h4).toFixed(1)},${(-base4).toFixed(1)} ${h4.toFixed(1)},${(-base4).toFixed(1)}" fill="${color}"/>`,
    `<polygon points="0,${tip4.toFixed(1)} ${(-h4).toFixed(1)},${base4.toFixed(1)} ${h4.toFixed(1)},${base4.toFixed(1)}" fill="${color}"/>`,
  ].join('');
}

/**
 * Render a precision direct-manipulation SVG handle (`LS-C6`) with a 44×44 px WCAG touch
 * hit target (`r >= 22`), calibration aura, fine radial knurl ticks, directional arrows,
 * optional hover/drag micro-tooltip, and full ARIA slider attributes.
 */
export function handleSvg({
  id = 'handle',
  x = 0,
  y = 0,
  r = 9.0,
  label = 'Adjust control',
  valueText = '',
  tipLabel = '',
  tipY = null,
  alwaysShowTip = false,
  min,
  max,
  now,
  axis = 'xy',
  active = false,
  hint = '',
  hitR = 22,
  dark = false,
  extraHit = '',
} = {}) {
  const radVal = Math.max(5.5, Number(r) || 9.0);
  const safeHitR = Math.max(22, Number(hitR) || 22);
  const haloR = radVal + 4.5;
  const focusR = radVal + 6.5;
  const innerR = Math.max(2.8, radVal - 2.2);
  const coreR = Math.max(1.8, radVal * 0.34);
  const pipR = Math.max(1.1, radVal * 0.16);

  const accentCol = dark
    ? 'var(--ls-accent-highlight, #E4A545)'
    : 'var(--ls-diagram-vellum-accent, #8C4A06)';
  const rimFill = 'var(--ls-accent-highlight, #E4A545)';
  const inkCol = dark
    ? 'var(--ls-ink-stage, #ECE6DA)'
    : 'var(--ls-ink-paper, #191816)';
  const surfaceCol = dark
    ? 'var(--ls-surface-stage, #111110)'
    : 'var(--ls-surface-plate, #F4EFE4)';
  const focusCol = dark
    ? 'var(--ls-accent-highlight, #E4A545)'
    : 'var(--ls-accent-primary, #C41E25)';

  let knurl = '';
  const stepDeg = radVal >= 8 ? 30 : 45;
  for (let deg = 0; deg < 360; deg += stepDeg) {
    const a = (deg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    knurl += `<line x1="${(innerR * c).toFixed(1)}" y1="${(innerR * s).toFixed(1)}" x2="${((radVal - 0.5) * c).toFixed(1)}" y2="${((radVal - 0.5) * s).toFixed(1)}" stroke="${inkCol}" stroke-width="0.7" opacity="0.65"/>`;
  }

  const ariaParts = [
    'role="slider"',
    'tabindex="0"',
    `aria-label="${escAttr(label)}"`,
    min != null ? `aria-valuemin="${escAttr(min)}"` : '',
    max != null ? `aria-valuemax="${escAttr(max)}"` : '',
    now != null ? `aria-valuenow="${escAttr(now)}"` : '',
    valueText ? `aria-valuetext="${escAttr(valueText)}"` : '',
    hint ? `aria-description="${escAttr(hint)}"` : '',
    hint ? `data-dm-hint="${escAttr(hint)}"` : '',
  ].filter(Boolean).join(' ');

  let tipMarkup = '';
  if (tipLabel) {
    const tipW = Math.max(120, String(tipLabel).length * 7.8 + 20);
    const resolvedTipY = tipY != null ? Number(tipY) : (Number(y) < 88 ? 28 : -30);
    tipMarkup = `<g class="ls-dm-tip${alwaysShowTip ? ' is-pinned' : ''}" transform="translate(0,${resolvedTipY.toFixed(1)})">
      <rect x="${(-tipW / 2).toFixed(1)}" y="-12" width="${tipW.toFixed(1)}" height="22" rx="2" fill="${inkCol}" stroke="${accentCol}" stroke-width="0.9"/>
      <text x="0" y="2.5" text-anchor="middle" font-family="var(--ls-font-mono, ui-monospace, monospace)" font-size="12" font-weight="700" fill="${surfaceCol}">${escAttr(tipLabel)}</text>
    </g>`;
  }

  return `<g class="ls-dm-handle${active ? ' is-dragging' : ''}" data-dm-handle="${escAttr(id)}" data-dm-axis="${escAttr(axis)}" data-hx="${Number(x).toFixed(2)}" data-hy="${Number(y).toFixed(2)}" transform="translate(${Number(x).toFixed(1)},${Number(y).toFixed(1)})" ${ariaParts}>
    ${extraHit}
    <circle class="ls-dm-hit" cx="0" cy="0" r="${safeHitR.toFixed(1)}" fill="transparent"/>
    <circle class="ls-dm-focus" cx="0" cy="0" r="${focusR.toFixed(1)}" fill="none" stroke="${focusCol}" stroke-width="2"/>
    <circle class="ls-dm-halo" cx="0" cy="0" r="${haloR.toFixed(1)}" fill="${rimFill}" fill-opacity="0.14" stroke="${accentCol}" stroke-width="1" stroke-dasharray="2.6 2.1"/>
    <g class="ls-dm-arrows" pointer-events="none">${buildAxisArrows(axis, radVal, accentCol)}</g>
    <circle class="ls-dm-rim" cx="0" cy="0" r="${radVal.toFixed(1)}" fill="${rimFill}" stroke="${inkCol}" stroke-width="1.35"/>
    <circle cx="0" cy="0" r="${innerR.toFixed(1)}" fill="${surfaceCol}" stroke="${accentCol}" stroke-width="0.9"/>
    ${knurl}
    <circle cx="0" cy="0" r="${coreR.toFixed(1)}" fill="${surfaceCol}" stroke="${accentCol}" stroke-width="0.65"/>
    <circle cx="0" cy="0" r="${pipR.toFixed(1)}" fill="${inkCol}"/>
    ${tipMarkup}
  </g>`;
}

/**
 * Bind delegated pointer-capture drag + keyboard interaction onto an SVG element OR a
 * persistent host container wrapping a re-rendered SVG. Survives full `innerHTML`
 * replacement every frame and enforces `R-INT-03` keyboard isolation.
 *
 * Returns `{ destroy() }` cleanup handle.
 */
export function bindSvgDrag(svgEl, {
  handles = null,
  getSvgPoint = null,
  onStart = null,
  onDrag = null,
  onKey = null,
  onEnd = null,
  signal = null,
} = {}) {
  if (!svgEl || typeof svgEl.addEventListener !== 'function') {
    return { destroy() {} };
  }
  injectDirectManipStyles();

  const ac = new AbortController();
  if (signal) {
    if (signal.aborted) {
      return { destroy() {} };
    }
    signal.addEventListener('abort', () => destroy(), { once: true });
  }

  const resolveSvg = () => (
    svgEl.tagName && svgEl.tagName.toLowerCase() === 'svg'
      ? svgEl
      : svgEl.querySelector?.('svg') || null
  );

  const isAllowedHandle = (id) => {
    if (!id) return false;
    if (!handles) return true;
    if (Array.isArray(handles)) return handles.includes(id);
    if (handles instanceof Set) return handles.has(id);
    if (typeof handles === 'object') return Object.prototype.hasOwnProperty.call(handles, id);
    return true;
  };

  const getHandleCallback = (id, hookName) => {
    if (handles && typeof handles === 'object' && !Array.isArray(handles) && !(handles instanceof Set)) {
      const entry = handles[id];
      if (typeof entry === 'function' && hookName === 'onDrag') return entry;
      if (entry && typeof entry[hookName] === 'function') return entry[hookName];
    }
    return null;
  };

  const toSvgPt = (ev) => {
    const svg = resolveSvg();
    if (typeof getSvgPoint === 'function') return getSvgPoint(ev, svg);
    return getSvgPointerPoint(svg, ev);
  };

  let active = null;
  let dragAc = null;

  const setDraggingSvgClass = (dragging) => {
    const svg = resolveSvg();
    if (svg?.classList) svg.classList.toggle('is-dm-dragging', dragging);
  };

  const onPointerMove = (ev) => {
    if (!active) return;
    if (active.pointerId != null && ev.pointerId != null && ev.pointerId !== active.pointerId) return;
    const rawPt = toSvgPt(ev);
    const pt = { x: rawPt.x - active.grabDx, y: rawPt.y - active.grabDy };
    const dx = pt.x - active.startPt.x;
    const dy = pt.y - active.startPt.y;
    if (Math.hypot(dx, dy) >= 2.5) active.moved = true;
    active.lastPt = pt;

    const payload = {
      id: active.id,
      pt,
      rawPt,
      startPt: active.startPt,
      dx,
      dy,
      isTrack: active.isTrack,
      moved: active.moved,
      event: ev,
    };
    const perHandleDrag = getHandleCallback(active.id, 'onDrag');
    if (perHandleDrag) perHandleDrag(payload);
    if (typeof onDrag === 'function') onDrag(payload);
    setDraggingSvgClass(true);
  };

  const finishDrag = (ev, cancelled = false) => {
    if (!active) return;
    if (active.pointerId != null && ev?.pointerId != null && ev.pointerId !== active.pointerId) return;
    const done = active;
    active = null;
    if (dragAc) {
      dragAc.abort();
      dragAc = null;
    }
    if (done.pointerId != null && typeof svgEl.releasePointerCapture === 'function') {
      try {
        if (typeof svgEl.hasPointerCapture !== 'function' || svgEl.hasPointerCapture(done.pointerId)) {
          svgEl.releasePointerCapture(done.pointerId);
        }
      } catch (err) {
        console.error({
          code: 'LS_DM_RELEASE_CAPTURE',
          component: 'direct-manip',
          detail: err?.message || String(err),
        });
      }
    }
    setDraggingSvgClass(false);

    const rawPt = ev ? toSvgPt(ev) : done.lastPt;
    const pt = ev ? { x: rawPt.x - done.grabDx, y: rawPt.y - done.grabDy } : done.lastPt;
    const payload = {
      id: done.id,
      pt,
      rawPt,
      startPt: done.startPt,
      dx: pt.x - done.startPt.x,
      dy: pt.y - done.startPt.y,
      isTrack: done.isTrack,
      moved: done.moved,
      cancelled,
      event: ev,
    };
    const perHandleEnd = getHandleCallback(done.id, 'onEnd');
    if (perHandleEnd) perHandleEnd(payload);
    if (typeof onEnd === 'function') onEnd(payload);
  };

  const onPointerUp = (ev) => finishDrag(ev, false);
  const onPointerCancel = (ev) => finishDrag(ev, true);

  const onPointerDown = (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const target = ev.target;
    if (!target || typeof target.closest !== 'function') return;

    const handleEl = target.closest('[data-dm-handle]');
    const trackEl = !handleEl ? target.closest('[data-dm-track]') : null;
    const hitEl = handleEl || trackEl;
    if (!hitEl || !svgEl.contains(hitEl)) return;

    const isTrack = !handleEl;
    const id = isTrack
      ? hitEl.getAttribute('data-dm-track')
      : hitEl.getAttribute('data-dm-handle');
    if (!isAllowedHandle(id)) return;

    ev.preventDefault();
    const rawStart = toSvgPt(ev);
    let grabDx = 0;
    let grabDy = 0;
    if (!isTrack && hitEl.dataset) {
      const hx = Number(hitEl.dataset.hx);
      const hy = Number(hitEl.dataset.hy);
      if (Number.isFinite(hx)) grabDx = rawStart.x - hx;
      if (Number.isFinite(hy)) grabDy = rawStart.y - hy;
    }
    const startPt = { x: rawStart.x - grabDx, y: rawStart.y - grabDy };
    active = {
      id,
      isTrack,
      pointerId: ev.pointerId,
      startPt,
      lastPt: startPt,
      grabDx,
      grabDy,
      moved: false,
    };

    if (ev.pointerId != null && typeof svgEl.setPointerCapture === 'function') {
      try {
        svgEl.setPointerCapture(ev.pointerId);
      } catch (err) {
        console.error({
          code: 'LS_DM_SET_CAPTURE',
          component: 'direct-manip',
          detail: err?.message || String(err),
        });
      }
    }

    if (dragAc) dragAc.abort();
    dragAc = new AbortController();
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', onPointerMove, { signal: dragAc.signal });
      window.addEventListener('pointerup', onPointerUp, { signal: dragAc.signal });
      window.addEventListener('pointercancel', onPointerCancel, { signal: dragAc.signal });
    }

    const startPayload = {
      id,
      pt: startPt,
      rawPt: rawStart,
      startPt,
      dx: 0,
      dy: 0,
      isTrack,
      moved: false,
      event: ev,
      handleEl: hitEl,
    };
    const perHandleStart = getHandleCallback(id, 'onStart');
    if (perHandleStart) perHandleStart(startPayload);
    if (typeof onStart === 'function') onStart(startPayload);

    if (isTrack) {
      const perHandleDrag = getHandleCallback(id, 'onDrag');
      if (perHandleDrag) perHandleDrag(startPayload);
      if (typeof onDrag === 'function') onDrag(startPayload);
    }
    setDraggingSvgClass(true);
  };

  const NAV_KEYS = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown',
  ]);

  const onKeyDown = (ev) => {
    const target = ev.target;
    if (!target || typeof target.closest !== 'function') return;
    const handleEl = target.closest('[data-dm-handle]');
    if (!handleEl || !svgEl.contains(handleEl)) return;

    const key = ev.key;
    const isNav = NAV_KEYS.has(key);
    const isActivate = key === 'Enter' || key === ' ';
    if (!isNav && !isActivate) return;

    const id = handleEl.getAttribute('data-dm-handle');
    if (!isAllowedHandle(id)) return;

    // R-INT-03: Prevent Arrow/Home/End keys from leaking into Lesson Player slide navigation
    if (isNav) {
      ev.preventDefault();
      ev.stopPropagation();
    }

    const perHandleKey = getHandleCallback(id, 'onKey');
    const fn = perHandleKey || onKey;
    if (typeof fn !== 'function') return;

    const result = fn({ id, key, shiftKey: ev.shiftKey, event: ev, handleEl });
    if (isActivate && result !== false) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    if (result !== false && typeof document !== 'undefined') {
      const escId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id;
      const selector = `[data-dm-handle="${escId}"]`;
      const nextEl = svgEl.querySelector(`${selector}[tabindex]`) || svgEl.querySelector(selector);
      if (nextEl && document.activeElement !== nextEl && typeof nextEl.focus === 'function') {
        nextEl.focus({ preventScroll: true });
      }
    }
  };

  svgEl.addEventListener('pointerdown', onPointerDown, { signal: ac.signal });
  svgEl.addEventListener('keydown', onKeyDown, { signal: ac.signal });

  function destroy() {
    if (active) finishDrag(null, true);
    if (dragAc) {
      dragAc.abort();
      dragAc = null;
    }
    ac.abort();
  }

  return { destroy };
}

/** Alias matching `docs/COMPONENT_GUIDE.md` (`LS-C6`). */
export const attachDirectManip = bindSvgDrag;
