/**
 * Lesson Studio · Generalized 5-Engine Standalone Homework Runner (homework-kit.js)
 *
 * Mounts any declarative homework task into a host container and syncs directly to
 * `progress-store.js` (`ctx.progress` or default store):
 *   1. `plate-hunt`      — Interactive visual clue hunt on an image plate + optional synthesis questions
 *   2. `loupe-check`     — 4× / 8× inspection loupe (`viewers-kit.js`) + forensic questions
 *   3. `sequence-order`  — Interactive step / chronology / workflow sequencer (buttons + keyboard)
 *   4. `table-challenge` — Multi-row quantitative (prefix-tolerant numeric) & classification workbench
 *   5. `field-check`     — Structured protocol lab (`steps[]`, `logFields[]`, `reflectionPrompt`, checks)
 *
 * Returns `{ el, getScore, setState, destroy }` with full `AbortController` cleanup.
 */

import { mountLoupe } from './viewers-kit.js';
import { parsePrefixTolerantNumber } from './assess-kit.js';
import { resolveAssetUrl } from './asset-url.js';
import {
  getHomeworkId,
  getLessonRecord as defaultGetLessonRecord,
  saveHomeworkResult as defaultSaveHomeworkResult,
} from './progress-store.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function getAssetSrc(url, ctx) {
  if (!url) return '';
  if (typeof ctx?.assetUrl === 'function') return ctx.assetUrl(url);
  return resolveAssetUrl(url, ctx?.config || null);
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
      code: 'LS_HW_KATEX_RENDER',
      component: 'homework-kit',
      detail: err?.message || String(err),
    });
  }
}

function normalizeQuestions(task) {
  if (Array.isArray(task?.questions) && task.questions.length) return task.questions;
  if (task?.question && Array.isArray(task.options)) {
    return [{ question: task.question, options: task.options, why: task.why || '' }];
  }
  return [];
}

function renderMcQuestionBlock(q, qi, totalQs, picked, graded, attrPrefix, headingPrefix = 'QUESTION') {
  const opts = q.options || [];
  const pickedOpt = picked >= 0 ? opts[picked] : null;
  const isOk = graded && Boolean(pickedOpt?.right);
  const fbText = graded && pickedOpt
    ? (pickedOpt.right
      ? (pickedOpt.why || q.why || 'Correct.')
      : (pickedOpt.miss || 'Not quite — review the evidence and try again.'))
    : '';
  return `
    <div class="ls-hw-q-block" data-q-idx="${qi}">
      ${totalQs > 1 ? `<span class="ls-hw-q-num">${esc(headingPrefix)} ${qi + 1} OF ${totalQs}</span>` : ''}
      <p class="ls-hw-q">${q.question}</p>
      <div class="ls-hw-opts" role="radiogroup" aria-label="${esc(q.question)}">
        ${opts.map((opt, oi) => {
          let cls = 'ls-hw-opt';
          if (graded && oi === picked) cls += opt.right ? ' is-right' : ' is-wrong';
          else if (graded && opt.right && picked >= 0 && !pickedOpt?.right) cls += ' is-right';
          else if (!graded && oi === picked) cls += ' is-picked';
          return `
            <button type="button" class="${cls}" data-${attrPrefix}-q="${qi}" data-${attrPrefix}-o="${oi}" role="radio" aria-checked="${oi === picked}">
              <span class="ls-hw-opt-let">${LETTERS[oi] || oi + 1}</span>
              <span>${esc(opt.label)}</span>
            </button>
          `;
        }).join('')}
      </div>
      <p class="ls-hw-fb${graded ? (isOk ? ' is-ok' : ' is-miss') : ''}" aria-live="polite">${fbText}</p>
    </div>
  `;
}

/**
 * Mount a standalone Lesson Studio homework engine (`plate-hunt`, `loupe-check`,
 * `sequence-order`, `table-challenge`, or `field-check`).
 *
 * @param {HTMLElement} host
 * @param {Object} task - Declarative homework task spec
 * @param {Object} [ctx] - Optional context:
 *   { lessonId, hwId, spec, progress, config, assetUrl, onScoreChange, signal }
 * @returns {{ el: HTMLElement, getScore: () => Object, setState: Function, destroy: () => void }}
 */
export function mountHomework(host, task = {}, ctx = {}) {
  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const lessonId = ctx.lessonId || ctx.spec?.id || task.lessonId || 'lesson';
  const hwId = ctx.hwId || getHomeworkId(task, 0);
  const scoringMode = task.scoring || (task.type === 'completion-task' ? 'completion' : 'correctness');

  const getRec = ctx.progress?.getLessonRecord || defaultGetLessonRecord;
  const saveResult = ctx.progress?.saveHomeworkResult || defaultSaveHomeworkResult;

  const savedRec = getRec(lessonId)?.homework?.[hwId] || null;
  const savedState = savedRec?.state || {};

  let currentScore = {
    done: Boolean(savedRec?.done),
    ratio: Number(savedRec?.ratio) || 0,
    scoring: scoringMode,
    detail: savedRec?.detail || '',
  };

  let subAc = null;
  let childDestroy = null;
  const timers = new Set();

  host.innerHTML = `<div class="ls-hw-workspace" data-hw-type="${esc(task.type || 'field-check')}"></div>`;
  const workspace = host.firstElementChild;

  function persist(next) {
    currentScore = {
      done: Boolean(next.done),
      ratio: Math.max(0, Math.min(1, Number(next.ratio) || 0)),
      scoring: scoringMode,
      detail: next.detail || '',
    };
    saveResult(lessonId, hwId, {
      ...currentScore,
      state: next.state ?? null,
    }, ctx.spec || null);
    ctx.onScoreChange?.({ ...currentScore, hwId, lessonId });
  }

  function resetSubAc() {
    if (subAc) subAc.abort();
    subAc = new AbortController();
    return subAc.signal;
  }

  // ── ENGINE 1: PLATE HUNT ──
  if (task.type === 'plate-hunt') {
    const targets = Array.isArray(task.targets) ? task.targets : [];
    const found = new Set(savedState.found || []);
    const revealed = new Set(savedState.revealed || []);
    const synthQs = normalizeQuestions(task);
    const synthPicks = Array.isArray(savedState.synthPicks) && savedState.synthPicks.length === synthQs.length
      ? [...savedState.synthPicks]
      : new Array(synthQs.length).fill(-1);
    let synthGraded = Boolean(savedState.synthGraded || (synthQs.length > 0 && savedRec?.done));

    workspace.innerHTML = `
      <div class="ls-hw-split">
        <figure class="ls-mount ls-hw-plate-mount">
          <div class="ls-rebate">
            <span>${esc(task.rebateLeft || 'CLICK ON THE PLATE TO INSPECT')}</span>
            <span class="ls-reb-right">${esc(task.rebateRight || `FIND ${targets.length} CLUES`)}</span>
          </div>
          <div class="ls-hw-plate-stage" data-hunt-stage role="application" aria-label="${esc(task.title || 'Plate hunt')} — click target regions to identify clues">
            <img src="${esc(getAssetSrc(task.src, ctx))}" alt="${esc(task.alt || task.title || '')}" draggable="false">
            <div class="ls-hw-pins" data-hunt-pins></div>
          </div>
        </figure>
        <div class="ls-hw-side">
          <ol class="ls-hw-clues" data-hunt-clues>
            ${targets.map((tg, k) => `
              <li class="ls-hw-clue" data-clue-id="${esc(tg.id)}">
                <span class="ls-hw-clue-badge">${k + 1}</span>
                <div>
                  <strong>${esc(tg.clueLabel || `Clue ${k + 1}`)}</strong>
                  <p>${esc(tg.hint || 'Click this detail on the plate.')}</p>
                </div>
              </li>
            `).join('')}
          </ol>
          <p class="ls-hw-fb" data-hunt-fb aria-live="polite"></p>
          <div class="ls-hw-actions">
            <button type="button" class="ls-btn is-ghost is-small" data-hunt-reveal>Reveal next clue (half credit)</button>
            <button type="button" class="ls-btn is-ghost is-small" data-hunt-reset>Reset plate</button>
          </div>
        </div>
      </div>
      ${synthQs.length ? '<section class="ls-hw-synth" data-hunt-synth aria-label="Plate synthesis check"></section>' : ''}
    `;

    const stage = workspace.querySelector('[data-hunt-stage]');
    const pinsHost = workspace.querySelector('[data-hunt-pins]');
    const fbEl = workspace.querySelector('[data-hunt-fb]');
    const revealBtn = workspace.querySelector('[data-hunt-reveal]');
    const resetBtn = workspace.querySelector('[data-hunt-reset]');
    const synthHost = workspace.querySelector('[data-hunt-synth]');

    const persistHunt = () => {
      const totalClues = targets.length;
      const clueUnit = targets.reduce((acc, tg) => {
        if (!found.has(tg.id)) return acc;
        return acc + (revealed.has(tg.id) ? 0.5 : 1);
      }, 0);
      const clueRatio = totalClues ? clueUnit / totalClues : 1;
      const allCluesFound = found.size >= totalClues;
      const cleanCount = [...found].filter((cid) => !revealed.has(cid)).length;

      let ratio = clueRatio;
      let done = allCluesFound;
      let detail = allCluesFound
        ? `${cleanCount}/${totalClues} clues found${revealed.size ? ` (${revealed.size} revealed)` : ''}`
        : `${found.size}/${totalClues} clues found`;

      if (synthQs.length) {
        const synthCorrect = synthGraded
          ? synthQs.reduce((acc, q, qi) => acc + (q.options[synthPicks[qi]]?.right ? 1 : 0), 0)
          : 0;
        const synthRatio = synthGraded ? (synthCorrect / synthQs.length) : 0;
        ratio = 0.6 * clueRatio + 0.4 * synthRatio;
        done = allCluesFound && synthGraded;
        detail = `${cleanCount}/${totalClues} clues${synthGraded ? ` · ${synthCorrect}/${synthQs.length} synthesis` : ' · synthesis pending'}`;
      }

      persist({
        done,
        ratio,
        detail,
        state: { found: [...found], revealed: [...revealed], synthPicks, synthGraded },
      });
    };

    const renderSynth = () => {
      if (!synthHost || !synthQs.length) return;
      const sig = resetSubAc();
      const allFound = found.size >= targets.length;
      const unanswered = synthPicks.filter((p) => p < 0).length;
      synthHost.innerHTML = `
        <div class="ls-hw-synth-head">
          <h2>Synthesis Check</h2>
          <span class="ls-hw-synth-tag">${allFound ? 'Ready to score' : `Find all ${targets.length} clues above, then answer below`}</span>
        </div>
        ${synthQs.map((q, qi) => renderMcQuestionBlock(q, qi, synthQs.length, synthPicks[qi], synthGraded, 'spick', 'SYNTHESIS')).join('')}
        <div class="ls-hw-actions">
          <button type="button" class="ls-btn" data-synth-grade${(!allFound || unanswered > 0) ? ' disabled' : ''}>${synthGraded ? 'Re-Score Synthesis' : 'Check & Score Synthesis'}</button>
          ${synthGraded ? '<button type="button" class="ls-btn is-ghost is-small" data-synth-retry>Try Synthesis Again</button>' : ''}
        </div>
      `;

      synthHost.querySelectorAll('[data-spick-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          synthPicks[Number(btn.dataset.spickQ)] = Number(btn.dataset.spickO);
          if (synthGraded) synthGraded = false;
          renderSynth();
        }, { signal: sig });
      });

      synthHost.querySelector('[data-synth-grade]')?.addEventListener('click', () => {
        if (found.size < targets.length || synthPicks.some((p) => p < 0)) return;
        synthGraded = true;
        renderSynth();
        persistHunt();
      }, { signal: sig });

      synthHost.querySelector('[data-synth-retry]')?.addEventListener('click', () => {
        synthPicks.fill(-1);
        synthGraded = false;
        renderSynth();
      }, { signal: sig });

      typeset(synthHost);
    };

    const syncUI = () => {
      if (revealBtn) revealBtn.hidden = found.size >= targets.length;
      pinsHost.innerHTML = targets
        .map((tg, k) => found.has(tg.id)
          ? `<span class="ls-hw-pin" style="left:${Number(tg.x)}%;top:${Number(tg.y)}%" title="${esc(tg.title)}">${k + 1}</span>`
          : '')
        .join('');
      targets.forEach((tg, k) => {
        const escId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(tg.id) : tg.id;
        const li = workspace.querySelector(`[data-clue-id="${escId}"]`);
        if (!li) return;
        const ok = found.has(tg.id);
        li.classList.toggle('is-found', ok);
        li.querySelector('.ls-hw-clue-badge').textContent = ok ? '\u2713' : String(k + 1);
        li.querySelector('strong').textContent = ok ? tg.title : (tg.clueLabel || `Clue ${k + 1}`);
        li.querySelector('p').innerHTML = ok ? (tg.reveal || '') : esc(tg.hint || 'Click this detail on the plate.');
      });
      renderSynth();
    };

    const markTarget = (tg, viaReveal = false) => {
      found.add(tg.id);
      if (viaReveal) revealed.add(tg.id);
      syncUI();
      persistHunt();
      if (fbEl) {
        fbEl.className = 'ls-hw-fb is-ok';
        fbEl.innerHTML = `<strong>${viaReveal ? 'Revealed' : 'Found'} — ${esc(tg.title)}:</strong> ${tg.reveal || ''}`;
      }
    };

    stage.addEventListener('click', (ev) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = ((ev.clientX - rect.left) / rect.width) * 100;
      const py = ((ev.clientY - rect.top) / rect.height) * 100;
      const hitTarget = (tg) => {
        if (Array.isArray(tg.box) && tg.box.length === 4) {
          const [x1, y1, x2, y2] = tg.box;
          return px >= x1 && px <= x2 && py >= y1 && py <= y2;
        }
        return Math.hypot(px - Number(tg.x), py - Number(tg.y)) <= Number(tg.r || 10);
      };

      const unfound = targets.find((tg) => !found.has(tg.id) && hitTarget(tg));
      if (unfound) { markTarget(unfound, false); return; }
      const already = targets.find((tg) => found.has(tg.id) && hitTarget(tg));
      if (already) {
        fbEl.className = 'ls-hw-fb is-ok';
        fbEl.textContent = `Already found: ${already.title}.`;
        return;
      }
      const pulse = document.createElement('span');
      pulse.className = 'ls-hw-miss-pulse';
      pulse.style.left = `${px.toFixed(1)}%`;
      pulse.style.top = `${py.toFixed(1)}%`;
      pinsHost.appendChild(pulse);
      const t = setTimeout(() => { pulse.remove(); timers.delete(t); }, 650);
      timers.add(t);

      fbEl.className = 'ls-hw-fb is-miss';
      fbEl.textContent = task.missFeedback || 'Look closely at the clues and try another region of the plate.';
    }, { signal: ac.signal });

    revealBtn?.addEventListener('click', () => {
      const next = targets.find((tg) => !found.has(tg.id));
      if (next) markTarget(next, true);
    }, { signal: ac.signal });

    resetBtn?.addEventListener('click', () => {
      found.clear();
      revealed.clear();
      synthPicks.fill(-1);
      synthGraded = false;
      fbEl.textContent = '';
      syncUI();
      persistHunt();
    }, { signal: ac.signal });

    syncUI();
    typeset(workspace);
  }

  // ── ENGINE 2: LOUPE CHECK ──
  else if (task.type === 'loupe-check') {
    const questions = normalizeQuestions(task);
    const picks = Array.isArray(savedState.picks) && savedState.picks.length === questions.length
      ? [...savedState.picks]
      : new Array(questions.length).fill(-1);
    let graded = Boolean(savedRec?.done || savedState.graded);

    workspace.innerHTML = `
      <div class="ls-hw-split">
        <div class="ls-hw-loupe-host" data-hw-loupe></div>
        <div class="ls-hw-side" data-hw-loupe-qs></div>
      </div>
    `;

    const loupeHandle = mountLoupe(workspace.querySelector('[data-hw-loupe]'), {
      src: task.src,
      alt: task.alt || task.title,
      rebateLeft: task.rebateLeft || 'INSPECTION LOUPE',
      caption: task.caption || 'Move across the plate and toggle 4× / 8× magnification to inspect fine detail.',
      initialMag: task.initialMag || 4,
    }, ctx);
    childDestroy = () => loupeHandle.destroy();

    const qHost = workspace.querySelector('[data-hw-loupe-qs]');

    function renderLoupeQuestions() {
      const sig = resetSubAc();
      const unanswered = picks.filter((p) => p < 0).length;
      qHost.innerHTML = `
        ${questions.map((q, qi) => renderMcQuestionBlock(q, qi, questions.length, picks[qi], graded, 'pick', 'QUESTION')).join('')}
        <div class="ls-hw-actions">
          <button type="button" class="ls-btn" data-hw-grade${unanswered > 0 ? ' disabled' : ''}>${graded ? 'Re-Score Answers' : 'Check & Score Homework'}</button>
          ${graded ? '<button type="button" class="ls-btn is-ghost is-small" data-hw-retry>Try Again</button>' : ''}
        </div>
      `;

      qHost.querySelectorAll('[data-pick-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          picks[Number(btn.dataset.pickQ)] = Number(btn.dataset.pickO);
          if (graded) graded = false;
          renderLoupeQuestions();
        }, { signal: sig });
      });

      qHost.querySelector('[data-hw-grade]')?.addEventListener('click', () => {
        if (picks.some((p) => p < 0)) return;
        graded = true;
        const correct = questions.reduce((acc, q, qi) => acc + (q.options[picks[qi]]?.right ? 1 : 0), 0);
        const ratio = questions.length ? correct / questions.length : 1;
        persist({
          done: true,
          ratio,
          detail: `${correct} / ${questions.length} correct`,
          state: { picks, graded: true },
        });
        renderLoupeQuestions();
      }, { signal: sig });

      qHost.querySelector('[data-hw-retry]')?.addEventListener('click', () => {
        picks.fill(-1);
        graded = false;
        renderLoupeQuestions();
      }, { signal: sig });

      typeset(qHost);
    }

    renderLoupeQuestions();
  }

  // ── ENGINE 3: SEQUENCE ORDER ──
  else if (task.type === 'sequence-order') {
    const items = Array.isArray(task.items) ? task.items : [];
    const byId = new Map(items.map((it) => [it.id, it]));
    const correctOrder = Array.isArray(task.correctOrder) && task.correctOrder.length === items.length
      ? task.correctOrder
      : items.map((it) => it.id);
    const defaultInit = Array.isArray(task.initialOrder) && task.initialOrder.length === items.length
      ? [...task.initialOrder]
      : [...correctOrder].reverse();
    let order = Array.isArray(savedState.order) && savedState.order.length === items.length && savedState.order.every((id) => byId.has(id))
      ? [...savedState.order]
      : [...defaultInit];
    let graded = Boolean(savedRec?.done || savedState.graded);

    function renderSequence() {
      const sig = resetSubAc();
      const slotLabels = Array.isArray(task.slotLabels) ? task.slotLabels : [];
      workspace.innerHTML = `
        <div class="ls-hw-single ls-hw-seq-wrap">
          <div class="ls-hw-seq-head">
            <span class="ls-hw-note-label">${esc(task.listHeading || `Arrange all ${items.length} steps in exact order`)}</span>
            <span class="ls-hw-synth-tag">Use ↑ / ↓ buttons to reorder</span>
          </div>
          <ol class="ls-hw-seq-list">
            ${order.map((itemId, idx) => {
              const it = byId.get(itemId);
              if (!it) return '';
              const isRight = graded && correctOrder[idx] === itemId;
              const expectedPos = correctOrder.indexOf(itemId) + 1;
              const slotName = slotLabels[idx] || `Step ${idx + 1}`;
              return `
                <li class="ls-hw-seq-item${graded ? (isRight ? ' is-right' : ' is-wrong') : ''}">
                  <div class="ls-hw-seq-num">
                    <span>${String(idx + 1).padStart(2, '0')}</span>
                    ${slotLabels[idx] ? `<small>${esc(slotLabels[idx])}</small>` : ''}
                  </div>
                  ${it.src ? `<img class="ls-hw-seq-thumb" src="${esc(getAssetSrc(it.src, ctx))}" alt="${esc(it.alt || it.label)}">` : ''}
                  <div class="ls-hw-seq-body">
                    <strong>${esc(it.label)}</strong>
                    ${it.detail ? `<p>${it.detail}</p>` : ''}
                    ${graded ? `
                      <p class="ls-hw-fb ${isRight ? 'is-ok' : 'is-miss'}">
                        ${isRight
                          ? `\u2713 Correct (${esc(slotName)}): ${it.why || 'Right position.'}`
                          : `\u00D7 Belongs at position #${expectedPos}: ${it.why || 'Check the logical sequence.'}`}
                      </p>
                    ` : ''}
                  </div>
                  <div class="ls-hw-seq-ctrls">
                    <button type="button" class="ls-hw-move-btn" data-move-up="${idx}" aria-label="Move ${esc(it.label)} up"${idx === 0 ? ' disabled' : ''}>↑</button>
                    <button type="button" class="ls-hw-move-btn" data-move-dn="${idx}" aria-label="Move ${esc(it.label)} down"${idx === order.length - 1 ? ' disabled' : ''}>↓</button>
                  </div>
                </li>
              `;
            }).join('')}
          </ol>
          <div class="ls-hw-actions">
            <button type="button" class="ls-btn" data-seq-grade>${graded ? 'Re-Score Sequence' : 'Check & Score Order'}</button>
            <button type="button" class="ls-btn is-ghost is-small" data-seq-reset>Reset Order</button>
          </div>
          ${graded && task.summaryWhy ? `<p class="ls-hw-fb is-ok">${task.summaryWhy}</p>` : ''}
        </div>
      `;

      workspace.querySelectorAll('[data-move-up]').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.dataset.moveUp);
          if (i > 0) {
            [order[i - 1], order[i]] = [order[i], order[i - 1]];
            graded = false;
            renderSequence();
          }
        }, { signal: sig });
      });

      workspace.querySelectorAll('[data-move-dn]').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.dataset.moveDn);
          if (i < order.length - 1) {
            [order[i + 1], order[i]] = [order[i], order[i + 1]];
            graded = false;
            renderSequence();
          }
        }, { signal: sig });
      });

      workspace.querySelector('[data-seq-grade]')?.addEventListener('click', () => {
        graded = true;
        const correct = order.reduce((acc, cid, i) => acc + (cid === correctOrder[i] ? 1 : 0), 0);
        const ratio = items.length ? correct / items.length : 1;
        persist({
          done: true,
          ratio,
          detail: `${correct} / ${items.length} in exact order`,
          state: { order, graded: true },
        });
        renderSequence();
      }, { signal: sig });

      workspace.querySelector('[data-seq-reset]')?.addEventListener('click', () => {
        order = [...defaultInit];
        graded = false;
        renderSequence();
      }, { signal: sig });

      typeset(workspace);
    }

    renderSequence();
  }

  // ── ENGINE 4: TABLE CHALLENGE ──
  else if (task.type === 'table-challenge') {
    const rows = Array.isArray(task.rows) ? task.rows : [];
    const answers = Array.isArray(savedState.answers) && savedState.answers.length === rows.length
      ? [...savedState.answers]
      : rows.map((r) => (r.inputType === 'number' ? '' : -1));
    let graded = Boolean(savedRec?.done || savedState.graded);

    function rowIsAnswered(r, val) {
      if (r.inputType === 'number') {
        return Number.isFinite(parsePrefixTolerantNumber(val));
      }
      return Number.isInteger(val) && val >= 0;
    }

    function rowIsCorrect(r, val) {
      if (r.inputType === 'number') {
        const num = parsePrefixTolerantNumber(val);
        if (!Number.isFinite(num)) return false;
        return Math.abs(num - Number(r.answer)) <= (Number(r.tol ?? 0.05) + 1e-9);
      }
      return Boolean(r.options?.[val]?.right);
    }

    function renderTableChallenge() {
      const sig = resetSubAc();
      const allAnswered = rows.every((r, i) => rowIsAnswered(r, answers[i]));
      workspace.innerHTML = `
        <div class="ls-hw-workbench">
          ${task.referenceBar ? `<div class="ls-hw-refbar">${task.referenceBar}</div>` : ''}
          <div class="ls-hw-wb-rows">
            ${rows.map((r, ri) => {
              const val = answers[ri];
              const ok = graded && rowIsCorrect(r, val);
              let fb = '';
              if (graded) {
                if (r.inputType === 'number') {
                  fb = ok
                    ? `\u2713 Correct (${r.answer}${r.unit ? ` ${r.unit}` : ''}): ${r.why || ''}`
                    : `\u00D7 Expected ${r.answer}${r.unit ? ` ${r.unit}` : ''}: ${r.why || ''}`;
                } else {
                  const pickedOpt = r.options?.[val];
                  fb = ok
                    ? `\u2713 ${pickedOpt?.why || r.why || 'Correct.'}`
                    : `\u00D7 ${pickedOpt?.miss || ''} ${r.why || ''}`.trim();
                }
              }
              return `
                <article class="ls-hw-wb-row${graded ? (ok ? ' is-right' : ' is-wrong') : ''}">
                  <div class="ls-hw-wb-head">
                    <span class="ls-hw-q-num">CASE ${ri + 1} OF ${rows.length}${r.tag ? ` · ${esc(r.tag)}` : ''}</span>
                    ${r.given ? `<span class="ls-hw-wb-given">${r.given}</span>` : ''}
                  </div>
                  <p class="ls-hw-q">${r.scenario}</p>
                  ${r.inputType === 'number' ? `
                    <div class="ls-hw-num-row">
                      <input type="text" inputmode="decimal" autocomplete="off" class="ls-hw-num-in" data-wb-num="${ri}"
                        value="${esc(val)}" placeholder="${esc(r.placeholder || 'Enter value')}" aria-label="${esc(r.scenario)}">
                      ${r.unit ? `<span class="ls-hw-num-unit">${esc(r.unit)}</span>` : ''}
                    </div>
                  ` : `
                    <div class="ls-hw-opts is-compact" role="radiogroup" aria-label="${esc(r.scenario)}">
                      ${(r.options || []).map((opt, oi) => {
                        let cls = 'ls-hw-opt';
                        if (graded && oi === val) cls += opt.right ? ' is-right' : ' is-wrong';
                        else if (graded && opt.right && !ok) cls += ' is-right';
                        else if (!graded && oi === val) cls += ' is-picked';
                        return `
                          <button type="button" class="${cls}" data-wb-row="${ri}" data-wb-opt="${oi}" role="radio" aria-checked="${oi === val}">
                            <span class="ls-hw-opt-let">${LETTERS[oi] || oi + 1}</span>
                            <span>${esc(opt.label)}</span>
                          </button>
                        `;
                      }).join('')}
                    </div>
                  `}
                  ${graded ? `<p class="ls-hw-fb ${ok ? 'is-ok' : 'is-miss'}" aria-live="polite">${fb}</p>` : ''}
                </article>
              `;
            }).join('')}
          </div>
          <div class="ls-hw-actions">
            <button type="button" class="ls-btn" data-wb-grade${allAnswered ? '' : ' disabled'}>${graded ? 'Re-Score Workbench' : 'Check & Score Workbench'}</button>
            ${graded ? '<button type="button" class="ls-btn is-ghost is-small" data-wb-retry>Reset Workbench</button>' : ''}
          </div>
        </div>
      `;

      workspace.querySelectorAll('[data-wb-row]').forEach((b) => {
        b.addEventListener('click', () => {
          answers[Number(b.dataset.wbRow)] = Number(b.dataset.wbOpt);
          if (graded) graded = false;
          renderTableChallenge();
        }, { signal: sig });
      });

      workspace.querySelectorAll('[data-wb-num]').forEach((inp) => {
        inp.addEventListener('input', () => {
          answers[Number(inp.dataset.wbNum)] = inp.value;
          const btn = workspace.querySelector('[data-wb-grade]');
          if (btn) btn.disabled = !rows.every((r, i) => rowIsAnswered(r, answers[i]));
        }, { signal: sig });
      });

      workspace.querySelector('[data-wb-grade]')?.addEventListener('click', () => {
        if (!rows.every((r, i) => rowIsAnswered(r, answers[i]))) return;
        graded = true;
        const correct = rows.reduce((acc, r, i) => acc + (rowIsCorrect(r, answers[i]) ? 1 : 0), 0);
        const ratio = rows.length ? correct / rows.length : 1;
        persist({
          done: true,
          ratio,
          detail: `${correct} / ${rows.length} cases solved`,
          state: { answers, graded: true },
        });
        renderTableChallenge();
      }, { signal: sig });

      workspace.querySelector('[data-wb-retry]')?.addEventListener('click', () => {
        rows.forEach((r, i) => { answers[i] = r.inputType === 'number' ? '' : -1; });
        graded = false;
        renderTableChallenge();
      }, { signal: sig });

      typeset(workspace);
    }

    renderTableChallenge();
  }

  // ── ENGINE 5: FIELD CHECK / PROTOCOL LAB ──
  else {
    const steps = Array.isArray(task.steps) ? task.steps : [];
    const logFields = Array.isArray(task.logFields) ? task.logFields : [];
    const questions = normalizeQuestions(task);
    const checkedSteps = new Set(savedState.checkedSteps || []);
    const logValues = { ...(savedState.logValues || {}) };
    let noteText = String(savedState.note || '');
    const minChars = Number(task.minReflectionChars || (logFields.length ? 30 : 40));
    const picks = Array.isArray(savedState.picks) && savedState.picks.length === questions.length
      ? [...savedState.picks]
      : new Array(questions.length).fill(-1);
    let submitted = Boolean(savedRec?.done || savedState.submitted);

    function computeFieldReady() {
      const allStepsDone = steps.length === 0 || checkedSteps.size >= steps.length;
      const logsOk = logFields.every((f, idx) => String(logValues[f.id || `f${idx}`] || '').trim().length >= 2);
      const noteOk = !task.reflectionPrompt || noteText.trim().length >= minChars;
      const allQsPicked = questions.length === 0 || picks.every((p) => p >= 0);
      return { allStepsDone, logsOk, noteOk, allQsPicked, canSubmit: allStepsDone && logsOk && noteOk && allQsPicked };
    }

    function renderFieldWorkspace() {
      const sig = resetSubAc();
      const { canSubmit } = computeFieldReady();
      const labLink = task.labLink || task.studioLink || null;

      workspace.innerHTML = `
        <div class="ls-hw-single">
          ${labLink?.href ? `
            <div class="ls-hw-portal-bar">
              <div>
                <strong>${esc(labLink.label || 'Open Interactive Lab')}</strong>
                ${labLink.note ? `<p>${esc(labLink.note)}</p>` : ''}
              </div>
              <a class="ls-btn is-small" href="${esc(labLink.href)}" target="_blank" rel="noopener noreferrer">Launch Lab ↗</a>
            </div>
          ` : ''}

          ${steps.length ? `
            <div>
              <p class="ls-hw-note-label">Protocol steps (${checkedSteps.size} of ${steps.length} checked)</p>
              <ol class="ls-hw-steps">
                ${steps.map((st, i) => `
                  <li class="ls-hw-step-row">
                    <input class="ls-hw-step-chk" type="checkbox" id="lsHwStep-${esc(hwId)}-${i}" data-step-idx="${i}"${checkedSteps.has(i) ? ' checked' : ''}>
                    <label for="lsHwStep-${esc(hwId)}-${i}">${st}</label>
                  </li>
                `).join('')}
              </ol>
            </div>
          ` : ''}

          ${logFields.length ? `
            <div class="ls-hw-log-grid">
              <p class="ls-hw-note-label">Observation &amp; Measurement Log</p>
              <div class="ls-hw-log-fields">
                ${logFields.map((f, idx) => {
                  const fid = f.id || `f${idx}`;
                  return `
                    <label class="ls-hw-log-field">
                      <span>${esc(f.label)}</span>
                      <input type="text" class="ls-hw-log-input" data-log-id="${esc(fid)}" value="${esc(logValues[fid] || '')}" placeholder="${esc(f.placeholder || '')}">
                    </label>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          ${task.reflectionPrompt ? `
            <div>
              <div class="ls-hw-note-head">
                <label class="ls-hw-note-label" for="lsHwNote-${esc(hwId)}">${esc(task.reflectionPrompt)}</label>
                <span class="ls-hw-char-count" data-hw-char-count>${noteText.trim().length} / ${minChars}+ chars</span>
              </div>
              <textarea class="ls-hw-textarea" id="lsHwNote-${esc(hwId)}" data-hw-note placeholder="${esc(task.reflectionPlaceholder || 'Record your specific measurements, observations, and conclusions (at least 2 sentences)\u2026')}">${esc(noteText)}</textarea>
            </div>
          ` : ''}

          ${questions.map((q, qi) => renderMcQuestionBlock(q, qi, questions.length, picks[qi], submitted, 'fpick', 'CHECK')).join('')}

          <div class="ls-hw-actions">
            <button type="button" class="ls-btn" data-field-submit${canSubmit ? '' : ' disabled'}>
              ${scoringMode === 'completion' ? 'Submit & Mark Complete' : 'Submit & Score Homework'}
            </button>
            ${!canSubmit ? `<span class="ls-hw-bar-tag">Complete all steps${logFields.length ? ', fill the measurement log' : ''}${task.reflectionPrompt ? `, write ${minChars}+ chars of notes` : ''}${questions.length ? ', and answer every check' : ''} to submit.</span>` : ''}
          </div>
        </div>
      `;

      const syncSubmitBtn = () => {
        const btn = workspace.querySelector('[data-field-submit]');
        if (btn) btn.disabled = !computeFieldReady().canSubmit;
      };

      workspace.querySelectorAll('[data-step-idx]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const idx = Number(inp.dataset.stepIdx);
          if (inp.checked) checkedSteps.add(idx);
          else checkedSteps.delete(idx);
          renderFieldWorkspace();
        }, { signal: sig });
      });

      workspace.querySelectorAll('[data-log-id]').forEach((inp) => {
        inp.addEventListener('input', () => {
          logValues[inp.dataset.logId] = inp.value;
          syncSubmitBtn();
        }, { signal: sig });
      });

      const noteInput = workspace.querySelector('[data-hw-note]');
      noteInput?.addEventListener('input', () => {
        noteText = noteInput.value;
        const cnt = workspace.querySelector('[data-hw-char-count]');
        if (cnt) cnt.textContent = `${noteText.trim().length} / ${minChars}+ chars`;
        syncSubmitBtn();
      }, { signal: sig });

      workspace.querySelectorAll('[data-fpick-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          picks[Number(btn.dataset.fpickQ)] = Number(btn.dataset.fpickO);
          if (submitted) submitted = false;
          renderFieldWorkspace();
        }, { signal: sig });
      });

      workspace.querySelector('[data-field-submit]')?.addEventListener('click', () => {
        submitted = true;
        let ratio = 1;
        let detail = 'Completed';
        if (scoringMode === 'correctness' && questions.length) {
          const correct = questions.reduce((acc, q, qi) => acc + (q.options[picks[qi]]?.right ? 1 : 0), 0);
          ratio = correct / questions.length;
          detail = `${correct} / ${questions.length} correct`;
        } else if (questions.length) {
          const correct = questions.reduce((acc, q, qi) => acc + (q.options[picks[qi]]?.right ? 1 : 0), 0);
          detail = `Completed (${correct}/${questions.length} checks verified)`;
        }
        persist({
          done: true,
          ratio,
          detail,
          state: { checkedSteps: [...checkedSteps], logValues, note: noteText, picks, submitted: true },
        });
        renderFieldWorkspace();
      }, { signal: sig });

      typeset(workspace);
    }

    renderFieldWorkspace();
  }

  function destroy() {
    for (const t of timers) clearTimeout(t);
    timers.clear();
    if (childDestroy) childDestroy();
    if (subAc) subAc.abort();
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el: workspace,
    getScore: () => ({ ...currentScore }),
    setState() {},
    destroy,
  };
}
