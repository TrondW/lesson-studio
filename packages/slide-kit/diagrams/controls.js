/**
 * Lesson Studio · Unified Archival Folio Diagram Controller (diagrams/controls.js)
 *
 * Renders any declarative diagram spec inside a substrate-matched `.ls-folio-plate` with:
 * - Integrated top rebate bar (ID, drag hint, substrate switcher: Rag / Blueprint / Nocturne)
 * - SVG stage wired to `direct-manip.js` (`bindSvgDrag`) for 60 fps two-way pointer-capture
 *   direct manipulation + keyboard isolation (`R-INT-03`, `R-INT-06`)
 * - Scoped engraved instrument control rack (`slider`, `chips`, `toggle`)
 * - Unified KaTeX formula & "Where" footer
 * - Explicit `{ el, setState, getState, setTheme, redraw, destroy }` lifecycle handle
 */

import { createDraft, THEMES } from './draft.js';
import { bindSvgDrag } from '../direct-manip.js';
import { rewriteAssetMarkup } from '../asset-url.js';
import { renderTexToHtml } from '../math-format.js';

let uidCounter = 0;

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function renderKatex(tex, displayMode = false) {
  return renderTexToHtml(tex, displayMode);
}

/**
 * Mount a declarative Lesson Studio diagram plate (`LS-D1`–`LS-D8`).
 *
 * @param {HTMLElement} container
 * @param {Object} spec - Diagram specification ({ family, familyName, defaults, controls, render, onDrag, onKey, onClick, tex, where })
 * @param {Object} [opts]
 * @returns {{ el: HTMLElement, setState: Function, getState: Function, setTheme: Function, redraw: Function, destroy: Function }}
 */
export function mountDiagram(container, spec, opts = {}) {
  const uid = `lsd${++uidCounter}`;
  const ac = new AbortController();
  if (opts?.signal) opts.signal.addEventListener('abort', () => destroy(), { once: true });

  const state = { ...(spec.defaults || {}), ...(opts.initial || {}) };
  let themeKey = THEMES[opts.theme] ? opts.theme : 'rag';
  let activeDrag = null;
  let lastGeom = {};
  let clickAc = null;

  const stageW = opts.width || spec.width || 1080;
  const stageH = opts.height || spec.height || 540;
  const allControls = spec.controls || [];
  const onPlateSet = new Set(spec.onPlateKeys || []);
  const dedupeControls = opts.dedupeControls === true;
  const controls = (dedupeControls && onPlateSet.size)
    ? allControls.filter((c) => !onPlateSet.has(c.key))
    : allControls;
  const showRebate = opts.showRebate !== false;
  const showControls = opts.showControls !== false && controls.length > 0;
  const showFormula = opts.showFormula !== false && (spec.tex || spec.where);
  const showSubstrateTabs = opts.showSubstrateTabs !== false;
  const showFamilyCode = opts.showFamilyCode !== false;
  const hasDuplicateControls = showControls && controls.some((c) => onPlateSet.has(c.key));
  const rewriteMarkup = typeof opts.rewriteMarkup === 'function'
    ? opts.rewriteMarkup
    : (html) => rewriteAssetMarkup(html, opts.config || null);

  container.innerHTML = '';
  const root = document.createElement('section');
  root.className = 'ls-folio-plate';
  root.dataset.plateTheme = themeKey;
  if (hasDuplicateControls) root.dataset.duplicateControls = '1';
  if (allControls.length > 0 && allControls.every((c) => onPlateSet.has(c.key))) {
    root.dataset.onplateAll = '1';
  }
  if (!showRebate && !showControls && !showFormula) {
    root.classList.add('is-frameless');
  }

  // 1. Top Folio Rebate Bar
  let rebate = null;
  if (showRebate) {
    rebate = document.createElement('header');
    rebate.className = 'ls-plate-rebate';
    const titleLabel = showFamilyCode
      ? `${spec.family || 'LS-D1'} · ${spec.familyName ? spec.familyName.toUpperCase() : 'PLATE'}`
      : (spec.familyName ? spec.familyName.toUpperCase() : 'INTERACTIVE PLATE');
    rebate.innerHTML = `
      <div class="ls-plate-rebate-id">
        <b>${esc(titleLabel)}</b>
        ${spec.dragHint ? `<span class="ls-plate-rebate-hint">◈ ${esc(spec.dragHint)}</span>` : ''}
        ${spec.source ? `<span class="ls-plate-rebate-src">${esc(spec.source)}</span>` : ''}
      </div>
      ${showSubstrateTabs ? `
        <div class="ls-substrate-tabs" role="tablist" aria-label="Plate substrate">
          <button type="button" class="ls-sub-btn${themeKey === 'rag' ? ' is-on' : ''}" data-theme="rag" role="tab" aria-selected="${themeKey === 'rag'}">1 · Archival Rag</button>
          <button type="button" class="ls-sub-btn${themeKey === 'blueprint' ? ' is-on' : ''}" data-theme="blueprint" role="tab" aria-selected="${themeKey === 'blueprint'}">2 · Blueprint</button>
          <button type="button" class="ls-sub-btn${themeKey === 'nocturne' ? ' is-on' : ''}" data-theme="nocturne" role="tab" aria-selected="${themeKey === 'nocturne'}">3 · Nocturne</button>
        </div>
      ` : ''}
    `;
    root.appendChild(rebate);
  }

  // 2. SVG Stage
  const stageEl = document.createElement('div');
  stageEl.className = 'ls-folio-stage';
  root.appendChild(stageEl);

  // 3. Substrate-Matched Instrument Control Rack
  let ctrlEl = null;
  if (showControls) {
    ctrlEl = document.createElement('div');
    ctrlEl.className = 'ls-folio-controls';
    root.appendChild(ctrlEl);
  }

  // 4. Unified KaTeX Formula & "Where" Footer
  let formulaEl = null;
  if (showFormula) {
    const footer = document.createElement('div');
    footer.className = 'ls-formula-plate';
    if (spec.tex) {
      formulaEl = document.createElement('div');
      formulaEl.className = 'ls-formula-eq';
      footer.appendChild(formulaEl);
    }
    if (spec.where && spec.where.length) {
      const wrap = document.createElement('div');
      wrap.className = 'ls-formula-where-wrap';
      wrap.innerHTML = '<span class="ls-formula-where-label">Where</span>';
      const dl = document.createElement('dl');
      dl.className = 'ls-formula-where';
      dl.innerHTML = spec.where
        .map(([sym, def]) => `<dt>${renderKatex(sym, false)}</dt><dd>${def}</dd>`)
        .join('');
      wrap.appendChild(dl);
      footer.appendChild(wrap);
    }
    root.appendChild(footer);
  }

  container.appendChild(root);

  if (rebate) {
    rebate.querySelectorAll('.ls-sub-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTheme(btn.dataset.theme), { signal: ac.signal });
    });
  }

  function formatChipLabel(c, val) {
    const opt = c.options.find((o) => String(typeof o === 'object' ? o.value : o) === String(val));
    return opt ? (typeof opt === 'object' ? opt.label : String(opt)) : String(val);
  }

  // Build controls
  const controlRefs = {};
  if (ctrlEl) {
    ctrlEl.style.gridTemplateColumns = controls.length === 1
      ? '1fr'
      : controls.length === 2
        ? '1fr 1fr'
        : `repeat(${Math.min(controls.length, 4)}, minmax(0, 1fr))`;

    controls.forEach((c) => {
      const wrap = document.createElement('div');
      wrap.className = 'ls-ctrl';
      if (c.type === 'slider') {
        const fmt = c.format || ((v) => `${v}${c.unit ? ` ${c.unit}` : ''}`);
        const ticks = c.ticks || [c.min, Math.round(((c.min + c.max) / 2) * 10) / 10, c.max].map(fmt);
        wrap.innerHTML = `
          <div class="ls-ctrl-top">
            <label for="${uid}-${esc(c.key)}">${esc(c.label)}</label>
            <b data-out="${esc(c.key)}">${esc(fmt(state[c.key]))}</b>
          </div>
          <div class="ls-vernier-wrap">
            <input class="ls-vernier" id="${uid}-${esc(c.key)}" type="range"
              min="${c.min}" max="${c.max}" step="${c.step ?? 1}" value="${state[c.key]}" />
            <div class="ls-vernier-scale">${ticks.map((tk) => `<span>${esc(tk)}</span>`).join('')}</div>
          </div>
        `;
        const input = wrap.querySelector('input');
        const out = wrap.querySelector('[data-out]');
        input.addEventListener('input', () => {
          state[c.key] = Number(input.value);
          out.textContent = fmt(state[c.key]);
          redraw();
          opts.onChange?.({ ...state });
        }, { signal: ac.signal });
        controlRefs[c.key] = { input, out, fmt, type: 'slider' };
      } else if (c.type === 'chips') {
        wrap.innerHTML = `
          <div class="ls-ctrl-top">
            <span>${esc(c.label)}</span>
            <b data-out="${esc(c.key)}">${esc(formatChipLabel(c, state[c.key]))}</b>
          </div>
          <div class="ls-chips" role="group" aria-label="${esc(c.label)}">
            ${c.options.map((o) => {
              const val = typeof o === 'object' ? o.value : o;
              const lbl = typeof o === 'object' ? o.label : o;
              const isOn = String(state[c.key]) === String(val);
              return `<button type="button" class="ls-chip${isOn ? ' is-on' : ''}" data-val="${esc(val)}" aria-pressed="${isOn}">${esc(lbl)}</button>`;
            }).join('')}
          </div>
        `;
        const btns = [...wrap.querySelectorAll('.ls-chip')];
        const out = wrap.querySelector('[data-out]');
        btns.forEach((b) => {
          b.addEventListener('click', () => {
            const raw = b.dataset.val;
            const opt = c.options.find((o) => String(typeof o === 'object' ? o.value : o) === raw);
            state[c.key] = typeof opt === 'object' ? opt.value : (Number.isNaN(Number(raw)) ? raw : Number(raw));
            btns.forEach((x) => {
              const active = x === b;
              x.classList.toggle('is-on', active);
              x.setAttribute('aria-pressed', String(active));
            });
            out.textContent = formatChipLabel(c, state[c.key]);
            redraw();
            opts.onChange?.({ ...state });
          }, { signal: ac.signal });
        });
        controlRefs[c.key] = { btns, out, c, type: 'chips' };
      } else if (c.type === 'toggle') {
        const isOn = Boolean(state[c.key]);
        wrap.innerHTML = `
          <div class="ls-ctrl-top"><span>${esc(c.label)}</span></div>
          <button type="button" class="ls-toggle-btn${isOn ? ' is-on' : ''}" aria-pressed="${isOn}">${esc(isOn ? (c.onLabel || 'ON') : (c.offLabel || 'OFF'))}</button>
        `;
        const btn = wrap.querySelector('button');
        btn.addEventListener('click', () => {
          state[c.key] = !state[c.key];
          btn.classList.toggle('is-on', state[c.key]);
          btn.setAttribute('aria-pressed', String(state[c.key]));
          btn.textContent = state[c.key] ? (c.onLabel || 'ON') : (c.offLabel || 'OFF');
          redraw();
          opts.onChange?.({ ...state });
        }, { signal: ac.signal });
        controlRefs[c.key] = { btn, c, type: 'toggle' };
      }
      ctrlEl.appendChild(wrap);
    });
    if (!showRebate && spec.dragHint) {
      const hint = document.createElement('div');
      hint.className = 'ls-folio-hint';
      hint.textContent = `\u25C8 ${spec.dragHint}`;
      ctrlEl.appendChild(hint);
    }
  }

  function syncControlsFromState() {
    Object.entries(controlRefs).forEach(([k, ref]) => {
      if (ref.type === 'slider') {
        ref.input.value = state[k];
        ref.out.textContent = ref.fmt(state[k]);
      } else if (ref.type === 'chips') {
        ref.btns.forEach((b) => {
          const active = String(b.dataset.val) === String(state[k]);
          b.classList.toggle('is-on', active);
          b.setAttribute('aria-pressed', String(active));
        });
        ref.out.textContent = formatChipLabel(ref.c, state[k]);
      } else if (ref.type === 'toggle') {
        const active = Boolean(state[k]);
        ref.btn.classList.toggle('is-on', active);
        ref.btn.setAttribute('aria-pressed', String(active));
        ref.btn.textContent = active ? (ref.c.onLabel || 'ON') : (ref.c.offLabel || 'OFF');
      }
    });
  }

  // Persistent delegated drag & keyboard binding via direct-manip.js (survives SVG innerHTML redraws!)
  const dragBinding = (typeof spec.onDrag === 'function' || typeof spec.onKey === 'function')
    ? bindSvgDrag(stageEl, {
      onStart: ({ id }) => {
        activeDrag = id;
        redraw();
      },
      onDrag: ({ id, pt }) => {
        if (typeof spec.onDrag !== 'function') return;
        const changed = spec.onDrag(id, pt, state, lastGeom);
        if (changed !== false) {
          syncControlsFromState();
          redraw();
          opts.onChange?.({ ...state });
        }
      },
      onKey: ({ id, key }) => {
        if (typeof spec.onKey !== 'function') return false;
        const changed = spec.onKey(id, key, state);
        if (changed) {
          syncControlsFromState();
          redraw();
          opts.onChange?.({ ...state });
          return true;
        }
        return false;
      },
      onEnd: () => {
        activeDrag = null;
        redraw();
      },
    })
    : { destroy() {} };

  function bindClickHotspots() {
    if (clickAc) clickAc.abort();
    if (typeof spec.onClick !== 'function') return;
    const svgEl = stageEl.querySelector('svg');
    if (!svgEl) return;
    clickAc = new AbortController();

    svgEl.querySelectorAll('[data-click]').forEach((el) => {
      const trigger = (refocus = false) => {
        const action = el.dataset.click;
        const changed = spec.onClick(action, state);
        if (changed !== false) {
          syncControlsFromState();
          redraw();
          opts.onChange?.({ ...state });
          if (refocus) {
            const escAct = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(action) : action;
            stageEl.querySelector(`[data-click="${escAct}"]`)?.focus({ preventScroll: true });
          }
        }
      };
      el.addEventListener('click', () => trigger(false), { signal: clickAc.signal });
      if (el.getAttribute('tabindex') === '0') {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Enter') trigger(true);
          }
        }, { signal: clickAc.signal });
        el.addEventListener('keyup', (e) => {
          if (e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            trigger(true);
          }
        }, { signal: clickAc.signal });
      }
    });
  }

  function redraw() {
    const d = createDraft(uid, stageW, stageH, themeKey, { rootEl: root });
    const res = spec.render(d, state, { activeDrag, themeKey });
    if (typeof res === 'string') {
      stageEl.innerHTML = rewriteMarkup(res);
      lastGeom = {};
    } else {
      stageEl.innerHTML = rewriteMarkup(res?.svg || '');
      lastGeom = res?.geom || {};
    }
    bindClickHotspots();

    if (formulaEl && spec.tex) {
      const texStr = typeof spec.tex === 'function' ? spec.tex(state) : spec.tex;
      formulaEl.innerHTML = renderKatex(texStr, true);
    }
  }

  function setTheme(nextTheme) {
    if (!THEMES[nextTheme]) return;
    themeKey = nextTheme;
    root.dataset.plateTheme = themeKey;
    if (rebate) {
      rebate.querySelectorAll('.ls-sub-btn').forEach((b) => {
        const on = b.dataset.theme === themeKey;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
      });
    }
    redraw();
  }

  function setState(patch = {}) {
    Object.assign(state, patch);
    syncControlsFromState();
    redraw();
  }

  function destroy() {
    if (clickAc) clickAc.abort();
    dragBinding.destroy();
    ac.abort();
    container.innerHTML = '';
  }

  redraw();

  if (typeof window !== 'undefined') {
    window.addEventListener('ls:theme-change', () => {
      redraw();
    }, { signal: ac.signal });
  }

  return {
    el: root,
    getState: () => ({ ...state }),
    setTheme,
    setState,
    redraw,
    destroy,
  };
}
