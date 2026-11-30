/**
 * Lesson Studio · Mountable Assessment, Hint Ladder, Fault Clinic, Crit Rubric & Lab Data Sheet Kit (assess-kit.js)
 *
 * Implements DESIGN_SYSTEM.md & COMPONENT_GUIDE.md Family 08 & 09:
 *   LS-C4 parsePrefixTolerantNumber — Universal prefix/unit-tolerant numeric parser (`R-INT-04`)
 *   LS-Q1 mountPredictionGate       — Dashed commitment frame locking guess before experiment (`P9`)
 *   LS-Q2/Q3 mountCheck             — MC + numeric knowledge check with graduated `hintLadder[]` & 4-option `optionWhy[]`
 *   LS-Q5a mountFaultClinic         — Symptom → Cause → Remedy diagnostic clinic
 *   LS-Q5b mountCritRoom            — 4-criterion Beginning vs. Strong self-audit persisting via `config.storagePrefix`
 *   LS-T2 mountLabDataSheet         — Collapsible lab measurement log with `+ Log reading` & CSV export
 *
 * Every mount function returns `{ el, destroy, ... }` with full `AbortController` cleanup.
 */

import { DEFAULT_DOMAIN_CONFIG, resolveStorageKey } from '../domain-adapter/load-config.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function typeset(el) {
  if (!el || typeof window === 'undefined' || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '\\(', right: '\\)', display: false },
      ],
      throwOnError: false,
    });
  } catch (err) {
    console.error({
      code: 'LS_ASSESS_KATEX_RENDER',
      component: 'assess-kit',
      detail: err?.message || String(err),
    });
  }
}

/**
 * LS-C4 / R-INT-04: Parse numeric input tolerating currency/symbol prefixes (`$`, `±`, `×`, `~`, `≈`,
 * `f/`, `x=`, `v=`, etc.), Unicode minus (`−`), comma decimals, fractions (`1/4`), and trailing SI/common units.
 */
export function parsePrefixTolerantNumber(raw) {
  let cleaned = String(raw ?? '')
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, '-') // Unicode minus / en-dash / em-dash -> ASCII hyphen
    .replace(/,/g, '.')
    .replace(/^(?:[$€£¥~≈±×]\s*|[a-zA-Z]{1,4}\s*[/=:]\s*)/, '')
    .replace(
      /\s*(?:m\/s\^?2|m\/s|km\/h|rad\/s|kHz|MHz|GHz|Hz|kPa|MPa|Pa|kN|mN|N|mm|cm|km|nm|um|μm|m|ms|sec|min|hr|s|mV|kV|V|mA|A|kW|mW|W|kΩ|MΩ|Ω|ohm|ohms|dB|kg|mg|g|mol|K|°C|°F|°|deg|rad|%|×|x|units?|stops?)$/i,
      ''
    )
    .trim();

  if (!cleaned) return NaN;

  // Handle simple numeric fractions like "3/4" or "-1 / 8"
  if (/^[+-]?\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(cleaned)) {
    const [a, b] = cleaned.split('/').map(Number);
    return b ? a / b : NaN;
  }

  // Require strictly numeric token (including optional scientific notation)
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(cleaned)) {
    return NaN;
  }
  return Number(cleaned);
}

/**
 * LS-Q1: Prediction Gate ("Predict Before You Test", `P9`).
 * Supports either a continuous vernier slider prediction (`mode: 'range'`) or discrete chips (`mode: 'chips'`).
 */
export function mountPredictionGate(host, spec = {}, ctx = {}) {
  const {
    kicker = 'Predict before measuring',
    stem = '',
    mode = 'range',
    min = 0,
    max = 10,
    step = 0.5,
    initial = 3,
    unit = 'units',
    chips = [],
    options = [],
    buttonLabel = 'Lock prediction & reveal',
    actualValue = null,
    revealHtml = '',
    onLock = () => {},
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const chipList = (Array.isArray(chips) && chips.length ? chips : (Array.isArray(options) ? options : []))
    .map((c, idx) => (typeof c === 'string'
      ? { value: String(idx), label: c }
      : { value: String(c.value ?? idx), label: String(c.label ?? '') }));

  let picked = mode === 'chips' ? null : Number(initial);
  let locked = false;

  host.innerHTML = `
    <div class="ls-predict">
      <p class="ls-predict-head">${esc(kicker)}</p>
      <p class="ls-predict-stem">${stem}</p>
      ${mode === 'chips' ? `
        <div class="ls-chips" role="group" aria-label="Choose your prediction">
          ${chipList.map((c) => `<button type="button" class="ls-chip" data-pred-chip="${esc(c.value)}" aria-pressed="false">${esc(c.label)}</button>`).join('')}
        </div>
      ` : `
        <div class="ls-vernier">
          <span class="ls-vernier-label">Your guess</span>
          <span></span>
          <input type="range" class="ls-range" min="${min}" max="${max}" step="${step}" value="${initial}" data-pred-range aria-label="Predicted value">
          <span></span>
          <output data-pred-out>${Number(initial).toFixed(step < 1 ? 1 : 0)}${unit ? ` ${esc(unit)}` : ''}</output>
        </div>
      `}
      <button type="button" class="ls-btn is-ghost is-small" data-pred-lock${mode === 'chips' ? ' disabled' : ''}>${esc(buttonLabel)}</button>
      <div class="ls-reveal" data-pred-result hidden></div>
    </div>
  `;

  const el = host.firstElementChild;
  const lockBtn = host.querySelector('[data-pred-lock]');
  const resultEl = host.querySelector('[data-pred-result]');

  if (mode === 'chips') {
    const chipBtns = [...host.querySelectorAll('[data-pred-chip]')];
    chipBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (locked) return;
        picked = btn.dataset.predChip;
        chipBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        lockBtn.disabled = false;
      }, { signal: ac.signal });
    });
  } else {
    const range = host.querySelector('[data-pred-range]');
    const out = host.querySelector('[data-pred-out]');
    range.addEventListener('input', () => {
      if (locked) return;
      picked = Number(range.value);
      out.textContent = `${picked.toFixed(step < 1 ? 1 : 0)}${unit ? ` ${unit}` : ''}`;
    }, { signal: ac.signal });
  }

  lockBtn.addEventListener('click', () => {
    locked = true;
    lockBtn.disabled = true;
    const range = host.querySelector('[data-pred-range]');
    if (range) range.disabled = true;
    host.querySelectorAll('[data-pred-chip]').forEach((b) => { b.disabled = true; });
    const guessStr = mode === 'chips'
      ? (chipList.find((c) => String(c.value) === String(picked))?.label || String(picked))
      : `${Number(picked).toFixed(step < 1 ? 1 : 0)}${unit ? ` ${unit}` : ''}`;
    const diffNote = (mode === 'range' && actualValue != null && Number.isFinite(Number(actualValue)))
      ? (Math.abs(Number(picked) - Number(actualValue)) <= step
        ? `Your prediction (${esc(guessStr)}) landed right on the measured value. `
        : `You predicted <strong>${esc(guessStr)}</strong>. `)
      : `You predicted <strong>${esc(guessStr)}</strong>. `;
    resultEl.innerHTML = `${diffNote}${revealHtml}`;
    resultEl.hidden = false;
    resultEl.classList.add('is-earned');
    typeset(resultEl);
    onLock({ prediction: picked, actualValue });
  }, { signal: ac.signal });

  typeset(host);

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    isLocked: () => locked,
    getPrediction: () => picked,
    getState: () => ({ locked, prediction: picked }),
    destroy,
  };
}

/**
 * LS-Q2 / LS-Q3: Knowledge Check (Multiple Choice or Prefix-Tolerant Numeric) with
 * graduated `hintLadder[]` (`R-PED-09`) and per-option `optionWhy[]` / `miss` diagnostics (`R-PED-04`).
 */
export function mountCheck(host, spec = {}, ctx = {}) {
  const {
    id = 'check',
    label = 'Knowledge check',
    question = '',
    options = null,
    optionWhy = null,
    numeric = null,
    why = '',
    hintLadder = [],
    onVerified = () => {},
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const isMc = Array.isArray(options) && options.length > 0;
  const ladder = Array.isArray(hintLadder) ? hintLadder.filter(Boolean) : [];
  let hintStep = 0;
  let verified = false;

  host.innerHTML = `
    <div class="ls-check" data-check-card="${esc(id)}">
      <span class="ls-check-label">${esc(label)}</span>
      <p class="ls-check-stem">${question}</p>
      ${isMc ? `
        <div class="ls-opts">
          ${options.map((o, i) => `
            <button type="button" class="ls-opt" data-opt="${i}">
              <span class="ls-opt-key">${String.fromCharCode(65 + i)}</span>
              <span>${typeof o === 'string' ? esc(o) : o.label}</span>
            </button>
          `).join('')}
        </div>
      ` : `
        <form class="ls-num-form" novalidate>
          <input class="ls-num-input" type="text" inputmode="decimal" autocomplete="off"
            ${numeric?.placeholder ? `placeholder="${esc(numeric.placeholder)}"` : ''}
            aria-label="${esc(numeric?.ariaLabel || 'Your numeric answer')}">
          <button type="submit" class="ls-btn is-ghost is-small">Check</button>
        </form>
      `}
      ${ladder.length ? `
        <div class="ls-hint-ladder">
          <button type="button" class="ls-btn is-ghost is-small" data-hint-btn>Hint (0 / ${ladder.length})</button>
          <div class="ls-hint-list" data-hint-list hidden></div>
        </div>
      ` : ''}
      <p class="ls-fb" data-check-fb aria-live="polite"></p>
    </div>
  `;

  const card = host.querySelector('.ls-check');
  const fb = host.querySelector('[data-check-fb]');
  const hintBtn = host.querySelector('[data-hint-btn]');
  const hintList = host.querySelector('[data-hint-list]');

  const say = (ok, html) => {
    fb.className = `ls-fb ${ok ? 'is-ok' : 'is-no'}`;
    fb.innerHTML = html;
    typeset(fb);
    if (ok) {
      verified = true;
      card.classList.add('is-verified');
      onVerified(id);
    }
  };

  if (hintBtn && hintList) {
    hintBtn.addEventListener('click', () => {
      if (hintStep >= ladder.length) return;
      hintStep++;
      hintList.hidden = false;
      const p = document.createElement('p');
      p.className = 'ls-hint-item';
      p.innerHTML = `<strong>Hint ${hintStep}:</strong> ${ladder[hintStep - 1]}`;
      hintList.appendChild(p);
      typeset(p);
      hintBtn.textContent = hintStep >= ladder.length
        ? `All ${ladder.length} hints shown`
        : `Next hint (${hintStep} / ${ladder.length})`;
      if (hintStep >= ladder.length) hintBtn.disabled = true;
    }, { signal: ac.signal });
  }

  if (isMc) {
    const group = host.querySelector('.ls-opts');
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-opt]');
      if (!btn) return;
      const idx = Number(btn.dataset.opt);
      const rawOpt = options[idx];
      const opt = typeof rawOpt === 'string'
        ? { label: rawOpt, right: idx === spec.correctIndex }
        : rawOpt;
      const isRight = Boolean(opt?.right || (spec.correctIndex != null && idx === Number(spec.correctIndex)));
      const perOptionReason = (Array.isArray(optionWhy) && optionWhy[idx])
        ? optionWhy[idx]
        : (isRight ? (opt?.why || why) : (opt?.miss || ''));

      group.querySelectorAll('.ls-opt').forEach((b) => b.classList.remove('is-ok', 'is-no'));
      btn.classList.add(isRight ? 'is-ok' : 'is-no');
      say(isRight, isRight ? `Right. ${perOptionReason}`.trim() : `Not that one. ${perOptionReason}`.trim());
    }, { signal: ac.signal });
  } else if (numeric) {
    const form = host.querySelector('.ls-num-form');
    const input = host.querySelector('.ls-num-input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = parsePrefixTolerantNumber(input.value);
      if (!Number.isFinite(val)) {
        say(false, 'Type a number first.');
        return;
      }
      const tol = Number(numeric.tol ?? 0.05);
      if (Math.abs(val - Number(numeric.answer)) <= tol + 1e-9) {
        say(true, `Right. ${numeric.why || why}`.trim());
        return;
      }
      const matched = (numeric.hints || []).find((h) => Math.abs(Number(h.value) - val) <= Math.max(0.06, tol));
      say(false, `Not quite. ${matched ? matched.text : (numeric.fallbackHint || 'Check the relationship and try again.')}`);
    }, { signal: ac.signal });
  }

  typeset(host);

  function reset() {
    verified = false;
    hintStep = 0;
    card.classList.remove('is-verified');
    fb.className = 'ls-fb';
    fb.textContent = '';
    host.querySelectorAll('.ls-opt').forEach((b) => b.classList.remove('is-ok', 'is-no'));
    const inp = host.querySelector('.ls-num-input');
    if (inp) inp.value = '';
    if (hintList) {
      hintList.innerHTML = '';
      hintList.hidden = true;
    }
    if (hintBtn) {
      hintBtn.disabled = false;
      hintBtn.textContent = `Hint (0 / ${ladder.length})`;
    }
  }

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el: card,
    reset,
    getState: () => ({ verified, hintStep }),
    destroy,
  };
}

/** Aliases matching `docs/COMPONENT_GUIDE.md` (`LS-Q2`, `LS-Q3`). */
export const mountMcCheck = mountCheck;
export const mountNumericCheck = mountCheck;

/**
 * LS-Q5 (Part A): Fault Diagnosis Clinic (Symptom → Cause → Remedy).
 */
export function mountFaultClinic(host, spec = {}, ctx = {}) {
  const {
    kicker = 'Fault Clinic · Symptom → Cause → Remedy',
    cases = [],
    onSolved = () => {},
  } = spec;

  if (!cases.length) return { el: null, selectCase() {}, destroy() {} };

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  let idx = 0;
  let bodyAc = null;
  const solved = new Set();

  host.innerHTML = `
    <div class="ls-rubric-box">
      <div class="ls-rubric-head">
        <span class="ls-rubric-kicker">${esc(kicker)}</span>
        ${cases.length > 1 ? `
          <div class="ls-chips" role="group" aria-label="Select fault case">
            ${cases.map((_, i) => `<button type="button" class="ls-chip" data-fc-idx="${i}" aria-pressed="${i === 0}">Case ${String(i + 1).padStart(2, '0')}</button>`).join('')}
          </div>
        ` : ''}
      </div>
      <div data-fc-body></div>
    </div>
  `;

  const el = host.firstElementChild;
  const body = host.querySelector('[data-fc-body]');
  const tabs = [...host.querySelectorAll('[data-fc-idx]')];

  function renderCase(i) {
    if (bodyAc) bodyAc.abort();
    bodyAc = new AbortController();
    idx = Math.max(0, Math.min(cases.length - 1, Number(i) || 0));
    const c = cases[idx];
    tabs.forEach((b, k) => b.setAttribute('aria-pressed', String(k === idx)));
    body.innerHTML = `
      <p class="ls-fault-symptom"><strong>Symptom:</strong> ${c.symptom}</p>
      <div class="ls-opts">
        ${(c.options || []).map((o, k) => `
          <button type="button" class="ls-opt" data-fopt="${k}">
            <span class="ls-opt-key">${String.fromCharCode(65 + k)}</span>
            <span>${o.label}</span>
          </button>
        `).join('')}
      </div>
      <p class="ls-fb" data-fc-fb aria-live="polite"></p>
    `;
    const fb = body.querySelector('[data-fc-fb]');
    body.querySelector('.ls-opts')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fopt]');
      if (!btn) return;
      const opt = c.options[Number(btn.dataset.fopt)];
      body.querySelectorAll('.ls-opt').forEach((b) => b.classList.remove('is-ok', 'is-no'));
      btn.classList.add(opt.right ? 'is-ok' : 'is-no');
      fb.className = `ls-fb ${opt.right ? 'is-ok' : 'is-no'}`;
      fb.innerHTML = opt.right
        ? `<strong>Diagnosis confirmed.</strong> ${c.remedy || c.why || ''}`
        : `Not this cause. ${opt.miss || ''}`;
      typeset(fb);
      if (opt.right) {
        solved.add(idx);
        onSolved(idx);
      }
    }, { signal: bodyAc.signal });
    typeset(body);
  }

  tabs.forEach((b) => b.addEventListener('click', () => renderCase(Number(b.dataset.fcIdx)), { signal: ac.signal }));
  renderCase(0);

  function destroy() {
    if (bodyAc) bodyAc.abort();
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    selectCase: renderCase,
    getState: () => ({ activeCase: idx, solved: [...solved] }),
    destroy,
  };
}

/**
 * LS-Q5 (Part B): Interactive 4-Criterion Self-Audit Rubric with Beginning (1) vs. Strong (3)
 * concrete anchors. Persists cleanly to `${storagePrefix}.crit.${lessonId}`.
 */
export function mountCritRoom(host, spec = {}, ctx = {}) {
  const {
    lessonId = 'lesson',
    kicker = 'Critique Rubric · 4-Criterion Self-Audit',
    criteria = [],
    onChange = () => {},
  } = spec;

  if (!criteria.length) return { el: null, getScores: () => [], destroy() {} };

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const storagePrefix = ctx?.config?.storagePrefix || spec.storagePrefix || DEFAULT_DOMAIN_CONFIG.storagePrefix;
  const storeKey = resolveStorageKey(storagePrefix, `crit.${lessonId}`);

  let saved = {};
  if (typeof localStorage !== 'undefined') {
    try {
      saved = JSON.parse(localStorage.getItem(storeKey) || '{}');
    } catch (err) {
      console.error({
        code: 'LS_CRIT_STORAGE_READ',
        component: 'assess-kit',
        detail: err?.message || String(err),
      });
    }
  }

  const scores = criteria.map((c, i) => Number(saved[c.id || i] || 0));
  const maxScore = criteria.length * 3;

  host.innerHTML = `
    <div class="ls-rubric-box">
      <div class="ls-rubric-head">
        <span class="ls-rubric-kicker">${esc(kicker)}</span>
        <span class="ls-rubric-score" data-crit-total>0 / ${maxScore}</span>
      </div>
      <div class="ls-rubric-list">
        ${criteria.map((c, i) => `
          <div class="ls-rubric-row" data-crit-row="${i}">
            <div class="ls-rubric-info">
              <strong>${esc(c.criterion || c.title)}</strong>
              ${c.beginning || c.strong ? `
                <div class="ls-rubric-anchors">
                  ${c.beginning ? `<span><em>Beginning (1):</em> ${esc(c.beginning)}</span>` : ''}
                  ${c.strong ? `<span><em>Strong (3):</em> ${esc(c.strong)}</span>` : ''}
                </div>
              ` : (c.description ? `<p>${esc(c.description)}</p>` : '')}
            </div>
            <div class="ls-chips" role="group" aria-label="Score ${esc(c.criterion || c.title)}">
              ${[1, 2, 3].map((n) => `
                <button type="button" class="ls-chip" data-cidx="${i}" data-score="${n}" aria-pressed="${scores[i] === n}">${n}</button>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  const el = host.firstElementChild;
  const totalEl = host.querySelector('[data-crit-total]');

  function syncTotal() {
    const sum = scores.reduce((a, b) => a + b, 0);
    totalEl.textContent = `${sum} / ${maxScore}`;
    const payload = {};
    criteria.forEach((c, i) => { payload[c.id || i] = scores[i]; });
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(storeKey, JSON.stringify(payload));
      } catch (err) {
        console.error({
          code: 'LS_CRIT_STORAGE_WRITE',
          component: 'assess-kit',
          detail: err?.message || String(err),
        });
      }
    }
    onChange({ total: sum, max: maxScore, scores: [...scores] });
  }

  host.querySelectorAll('[data-cidx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.cidx);
      const val = Number(btn.dataset.score);
      scores[i] = val;
      host.querySelectorAll(`[data-cidx="${i}"]`).forEach((b) => {
        b.setAttribute('aria-pressed', String(Number(b.dataset.score) === val));
      });
      syncTotal();
    }, { signal: ac.signal });
  });

  syncTotal();

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    getScores: () => [...scores],
    getState: () => ({ scores: [...scores], total: scores.reduce((a, b) => a + b, 0), max: maxScore }),
    destroy,
  };
}

/** Alias matching `docs/COMPONENT_GUIDE.md` (`LS-Q5`). */
export const mountCritRubric = mountCritRoom;

/**
 * LS-T2: Live Lab Data Sheet with blank initial measurement rows (`R-PED-08`),
 * `+ Log reading` capture, highlight flash, and one-click CSV export.
 */
export function mountLabDataSheet(host, spec = {}, ctx = {}) {
  const {
    title = 'LIVE LAB DATA SHEET',
    columns = ['#', 'Trial', 'Input', 'Measured', 'Expected', 'Notes'],
    initialRows = [],
    onRequestReading = null,
    filename = 'lesson-studio-lab-log.csv',
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const rows = initialRows.map((r) => [...r]);
  const revokeTimers = new Set();
  const pendingUrls = new Set();

  host.innerHTML = `
    <div class="ls-datasheet">
      <div class="ls-datasheet-bar">
        <span class="ls-deck-code">${esc(title)} · <span data-ds-count>${rows.length} ${rows.length === 1 ? 'reading' : 'readings'}</span></span>
        <div class="ls-ds-actions">
          ${onRequestReading ? '<button type="button" class="ls-btn is-small" data-ds-log>+ Log current reading</button>' : ''}
          <button type="button" class="ls-btn is-ghost is-small" data-ds-csv>Export CSV</button>
        </div>
      </div>
      <div class="ls-scroll-x" tabindex="0" role="region" aria-label="${esc(title)}">
        <table class="ls-table">
          <thead><tr>${columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
          <tbody data-ds-body></tbody>
        </table>
      </div>
    </div>
  `;

  const el = host.firstElementChild;
  const tbody = host.querySelector('[data-ds-body]');
  const countEl = host.querySelector('[data-ds-count]');
  const logBtn = host.querySelector('[data-ds-log]');
  const csvBtn = host.querySelector('[data-ds-csv]');

  function render(flashLast = false) {
    countEl.textContent = `${rows.length} ${rows.length === 1 ? 'reading' : 'readings'}`;
    tbody.innerHTML = rows.length
      ? rows.map((r, i) => `
          <tr class="${flashLast && i === rows.length - 1 ? 'is-new' : ''}">
            ${r.map((cell, ci) => `<td data-label="${esc(columns[ci] || '')}">${esc(cell)}</td>`).join('')}
          </tr>
        `).join('')
      : `<tr><td colspan="${columns.length}">No readings logged yet.</td></tr>`;
  }

  function addRow(cells) {
    rows.push([...cells]);
    render(true);
  }

  function clearRows() {
    rows.length = 0;
    render(false);
  }

  if (logBtn && onRequestReading) {
    logBtn.addEventListener('click', () => {
      const row = onRequestReading(rows.length + 1);
      if (Array.isArray(row)) addRow(row);
    }, { signal: ac.signal });
  }

  csvBtn.addEventListener('click', () => {
    const csvLines = [columns, ...rows].map(
      (r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
    );
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    pendingUrls.add(url);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    const t = setTimeout(() => {
      URL.revokeObjectURL(url);
      pendingUrls.delete(url);
      revokeTimers.delete(t);
    }, 500);
    revokeTimers.add(t);
  }, { signal: ac.signal });

  render(false);

  function destroy() {
    for (const t of revokeTimers) clearTimeout(t);
    revokeTimers.clear();
    for (const url of pendingUrls) URL.revokeObjectURL(url);
    pendingUrls.clear();
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    addRow,
    clearRows,
    getRows: () => rows.map((r) => [...r]),
    getState: () => ({ rows: rows.map((r) => [...r]) }),
    destroy,
  };
}
