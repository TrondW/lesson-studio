#!/usr/bin/env node
/**
 * Lesson Studio · Headless Chrome Interactivity Auditor (lesson-interact.mjs)
 *
 * Audits interactive Lesson Studio 16:9 decks using canonical `.ls-*` selectors:
 *   - Keyboard navigation (`ArrowDown`/`ArrowUp`/`ArrowRight`/`ArrowLeft`) (`R-PL3-01`)
 *   - Compact floating-number thumbnail rail (`R-PL3-01`)
 *   - Click-only `LS-V6` sparkles, outside-click/reclick dismiss, clean flip `×` (`R-IMG-06`)
 *   - `LS-V7` 360° turntable keyboard & slider scrubbing (`R-PL3-04`)
 *   - Interactive diagrams & labs (`ls-sl-bleed-diagram`, `.ls-chip`, `input[type=range]`, zero NaN) (`R-DIAG-IMG-01`, `R-INT-02`)
 *   - Screening room brief (`overview`, `watchFor[]`, `segments[]`) (`R-PL3-03`)
 *   - Summary card finish handoff (`R-PL3-05`)
 *   - Slide-up Notes drawer toggle (`R-PL3-01`)
 *   - Zero console errors and zero failed network requests (`R-INT-05`)
 *
 * Usage:
 *   node packages/scripts/eval/lesson-interact.mjs <url-or-path> [--port 8745] [--out dir]
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openHeadlessPage, sleep } from './lesson-walk.mjs';

export async function runLessonInteract({
  target = '/player.html',
  port = 8745,
  outDir = null,
} = {}) {
  const url = /^https?:/.test(target)
    ? target
    : `http://127.0.0.1:${port}${target.startsWith('/') ? '' : '/'}${target}`;
  const lessonSlug = (() => {
    try { return new URL(url).searchParams.get('lesson'); } catch { return null; }
  })();
  const name = lessonSlug || basename(url).replace(/\.html.*$/, '') || 'lesson';
  const out = resolve(outDir || join(process.cwd(), '.eval/lesson-check', name));
  mkdirSync(out, { recursive: true });

  const page = await openHeadlessPage('about:blank', { width: 1600, height: 900, profile: 'ls-interact' });
  const checks = [];
  const record = (ruleId, slide, checkName, ok, detail) => {
    checks.push({ ruleId, slide, name: checkName, ok: Boolean(ok), detail: String(detail || '') });
  };

  try {
    await page.send('Page.navigate', { url });
    for (let w = 0; w < 80; w++) {
      const ready = await page.evaluate(`Boolean(document.querySelector('.ls-player') ? (window.LessonStudioPlayer && document.querySelectorAll('.ls-pl-slide').length > 0) : document.querySelectorAll('.slide').length > 0)`);
      if (ready) break;
      await sleep(200);
    }
    await sleep(400);

    const isPlayer = await page.evaluate(`Boolean(document.querySelector('.ls-player'))`);
    const n = await page.evaluate(`(() => {
      const p = window.LessonStudioPlayer;
      if (p) {
        const st = typeof p.getState === 'function' ? p.getState() : null;
        if (st && typeof st.count === 'number' && st.count > 0) return st.count;
        if (st && typeof st.totalSlides === 'number' && st.totalSlides > 0) return st.totalSlides;
        if (typeof p.getSlideCount === 'function') {
          const c = p.getSlideCount();
          if (c > 0) return c;
        }
        if (typeof p.count === 'number' && p.count > 0) return p.count;
      }
      const frames = document.querySelectorAll('.ls-pl-frame').length;
      if (frames > 0) return frames;
      return document.querySelectorAll('.ls-pl-slide, .slide').length;
    })()`);
    if (!n) throw new Error('No slides found on target page.');

    if (isPlayer) {
      // 1. Keyboard arrow navigation (R-PL3-01)
      await page.evaluate(`(() => {
        const p = window.LessonStudioPlayer;
        const nav = p && (p.goTo || p.go);
        if (typeof nav === 'function') nav.call(p, 0);
        else document.querySelector('.ls-pl-frame[data-k="0"]')?.click();
      })()`);
      await sleep(200);
      const navRes = await page.evaluate(`(() => {
        const idx = () => {
          const p = window.LessonStudioPlayer;
          if (p && typeof p.getState === 'function') {
            const st = p.getState();
            if (typeof st?.slideIndex === 'number') return st.slideIndex;
          }
          const s = document.querySelector('.ls-pl-slide.is-on, .ls-pl-slide');
          if (s && s.dataset.index != null) return Number(s.dataset.index);
          return [...document.querySelectorAll('.ls-pl-slide')].findIndex((el) => el.classList.contains('is-on'));
        };
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        const afterDown = idx();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        const afterUp = idx();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        const afterRight = idx();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
        const afterLeft = idx();
        return { afterDown, afterUp, afterRight, afterLeft };
      })()`);
      record(
        'R-PL3-01',
        1,
        'keyboard-arrow-nav',
        n === 1 || (navRes.afterDown === 1 && navRes.afterUp === 0 && navRes.afterRight === 1 && navRes.afterLeft === 0),
        `down=${navRes.afterDown} up=${navRes.afterUp} right=${navRes.afterRight} left=${navRes.afterLeft}`
      );

      // 2. Compact floating-number thumbnail rail
      const railInfo = await page.evaluate(`(() => ({
        frames: document.querySelectorAll('.ls-pl-frame').length,
        floatingNums: document.querySelectorAll('.ls-pl-frame-num').length,
      }))()`);
      record(
        'R-PL3-01',
        0,
        'thumbnail-rail-parity',
        railInfo.frames === n && railInfo.floatingNums === n,
        `frames=${railInfo.frames} floatingNums=${railInfo.floatingNums} slides=${n}`
      );

      // 3. Per-slide interactive component checks
      const activeSlideExpr = `(document.querySelector('.ls-pl-slide.is-on') || document.querySelector('.ls-pl-slide'))`;
      for (let i = 0; i < n; i++) {
        const slideNum = i + 1;
        await page.evaluate(`(() => {
          const p = window.LessonStudioPlayer;
          const nav = p && (p.goTo || p.go);
          if (typeof nav === 'function') nav.call(p, ${i});
          else document.querySelector('.ls-pl-frame[data-k="${i}"]')?.click();
        })()`);
        await sleep(300);

        // 3a. Interactive Image Plate (LS-V6)
        const hasPlate = await page.evaluate(`Boolean(${activeSlideExpr}?.querySelector('.ls-ip-card'))`);
        if (hasPlate) {
          const ip = await page.evaluate(`(() => {
            const s = ${activeSlideExpr};
            const tips = s.querySelectorAll('.ls-sparkle-tip').length;
            const popXs = s.querySelectorAll('.ls-sparkle-pop-x').length;
            const spBtn = s.querySelector('.ls-sparkle');
            let spOk = true;
            let spDetail = 'no-sparkles';
            if (spBtn) {
              spBtn.click();
              const open1 = Boolean(s.querySelector('.ls-sparkle-pop:not([hidden])'));
              spBtn.click();
              const closedReclick = !s.querySelector('.ls-sparkle-pop:not([hidden])');
              spBtn.click();
              const open2 = Boolean(s.querySelector('.ls-sparkle-pop:not([hidden])'));
              document.body.click();
              const closedOutside = !s.querySelector('.ls-sparkle-pop:not([hidden])');
              spOk = open1 && closedReclick && open2 && closedOutside;
              spDetail = 'open1=' + open1 + ' reclick=' + closedReclick + ' outside=' + closedOutside;
            }
            const flipFront = s.querySelector('.ls-ip-front [data-ip-flip]');
            const flipBack = s.querySelector('.ls-ip-back [data-ip-flip]');
            let flipOk = true;
            let flipDetail = 'no-flip';
            if (flipFront && flipBack) {
              const backTxt = (flipBack.textContent || '').trim();
              flipFront.click();
              const isFlipped = s.querySelector('.ls-ip-card')?.classList.contains('is-flipped');
              flipBack.click();
              const isBack = !s.querySelector('.ls-ip-card')?.classList.contains('is-flipped');
              flipOk = Boolean(isFlipped && isBack && !/front/i.test(backTxt));
              flipDetail = 'flipped=' + isFlipped + ' returned=' + isBack + ' closeLabel="' + backTxt + '"';
            }
            return { tips, popXs, spOk, spDetail, flipOk, flipDetail };
          })()`);
          record(
            'R-IMG-06',
            slideNum,
            'plate-sparkles-and-flip',
            ip.tips === 0 && ip.popXs === 0 && ip.spOk && ip.flipOk,
            `tips=${ip.tips} popXs=${ip.popXs} sparkle(${ip.spDetail}) flip(${ip.flipDetail})`
          );
        }

        // 3b. 360° Object Turntable (LS-V7)
        const has360 = await page.evaluate(`Boolean(${activeSlideExpr}?.querySelector('.ls-o360-card'))`);
        if (has360) {
          const o360 = await page.evaluate(`(() => {
            const s = ${activeSlideExpr};
            const sl = s.querySelector('.ls-o360-slider');
            const readout = s.querySelector('[data-o360-readout]');
            const before = readout?.textContent?.trim() || '';
            if (sl) {
              sl.value = '180';
              sl.dispatchEvent(new Event('input', { bubbles: true }));
            }
            const after = readout?.textContent?.trim() || '';
            return { before, after };
          })()`);
          record('R-PL3-04', slideNum, 'object-360-scrub', o360.before !== o360.after, `${o360.before} -> ${o360.after}`);
        }

        // 3c. Interactive diagram or lab controls
        const hasDiag = await page.evaluate(`Boolean(${activeSlideExpr}?.querySelector('.ls-sl-bleed-diagram, .ls-folio-plate, .ls-ix-shell, .ls-eq-machine'))`);
        if (hasDiag) {
          const dg = await page.evaluate(`(() => {
            const s = ${activeSlideExpr};
            let acted = 0;
            [...s.querySelectorAll('.ls-chip, .ls-ix-chip, .ls-toggle-btn')].slice(0, 6).forEach((b) => { b.click(); acted++; });
            [...s.querySelectorAll('input[type="range"]')].forEach((r) => {
              r.value = String((Number(r.min) + Number(r.max)) / 2);
              r.dispatchEvent(new Event('input', { bubbles: true }));
              acted++;
            });
            const txt = (s.querySelector('svg')?.textContent || '') + ' ' + (s.textContent || '');
            const hasNan = /\\bNaN\\b|\\bundefined\\b/.test(txt);
            return { acted, hasNan };
          })()`);
          record('R-INT-02', slideNum, 'diagram-controls', !dg.hasNan, `controlsActed=${dg.acted} hasNaN=${dg.hasNan}`);
        }

        // 3d. Screening room brief (R-PL3-03)
        const hasYt = await page.evaluate(`Boolean(${activeSlideExpr}?.querySelector('.ls-yt-bleed'))`);
        if (hasYt) {
          const yt = await page.evaluate(`(() => {
            const s = ${activeSlideExpr};
            return {
              overview: Boolean(s.querySelector('.ls-yt-brief-lead')?.textContent?.trim()),
              watchFor: s.querySelectorAll('.ls-yt-brief-list li').length,
              segments: s.querySelectorAll('[data-yt-seg]').length,
            };
          })()`);
          record('R-PL3-03', slideNum, 'screening-room-brief', yt.overview && yt.watchFor >= 2 && yt.segments >= 1, JSON.stringify(yt));
        }

        // 3e. Summary finish handoff (R-PL3-05)
        const hasSummary = await page.evaluate(`Boolean(${activeSlideExpr}?.querySelector('.ls-sl-fieldcard'))`);
        if (hasSummary) {
          const sm = await page.evaluate(`(() => {
            const s = ${activeSlideExpr};
            return {
              bullets: s.querySelectorAll('.ls-fc-bullets li').length,
              href: s.querySelector('.ls-fc-finish-btn')?.getAttribute('href') || '',
            };
          })()`);
          record('R-PL3-05', slideNum, 'summary-finish-handoff', sm.bullets >= 3 && sm.bullets <= 10 && Boolean(sm.href), JSON.stringify(sm));
        }
      }

      // 4. Slide-up Notes drawer toggle
      const notesOk = await page.evaluate(`(() => {
        const btn = document.querySelector('[data-pl="drawerBtn"]');
        const drawer = document.querySelector('[data-pl="drawer"]');
        if (!btn || !drawer || btn.hidden) return true;
        btn.click();
        const opened = !drawer.hidden;
        btn.click();
        const closed = drawer.hidden;
        return opened && closed;
      })()`);
      record('R-PL3-01', 0, 'notes-drawer-toggle', notesOk, notesOk ? 'opened & closed cleanly' : 'notes drawer toggle failed');
    }

    // Runtime & network hygiene (R-INT-05)
    record('R-INT-05', 0, 'zero-console-errors', page.consoleErrors.length === 0, page.consoleErrors.slice(0, 3).join('; '));
    record('R-INT-05', 0, 'zero-failed-requests', page.failedRequests.length === 0, page.failedRequests.slice(0, 3).join('; '));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      url,
      slug: name,
      made: new Date().toISOString(),
      total: checks.length,
      passed,
      failed,
      checks,
      consoleErrors: page.consoleErrors,
      failedRequests: page.failedRequests,
    };

    writeFileSync(join(out, 'interact.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    return { report, outDir: out };
  } finally {
    await page.close();
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    try {
      const args = process.argv.slice(2);
      if (args.includes('--help') || args.includes('-h')) {
        console.log('Usage: node packages/scripts/eval/lesson-interact.mjs <url-or-path> [--port 8745] [--out dir]');
        process.exit(0);
      }
      const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
      const target = args.find((a, idx) => !a.startsWith('--') && !(idx > 0 && args[idx - 1].startsWith('--'))) || '/player.html';
      const { report, outDir } = await runLessonInteract({ target, port: Number(opt('port', 8745)), outDir: opt('out', null) });
      console.log(`Interact: ${report.passed}/${report.total} passed (failed: ${report.failed}) -> ${outDir}/interact.json`);
      for (const c of report.checks.filter((x) => !x.ok)) {
        console.log(`  FAIL [${c.ruleId}] Slide ${c.slide} ${c.name}: ${c.detail}`);
      }
      process.exit(report.failed > 0 ? 1 : 0);
    } catch (err) {
      console.error(`ERROR [lesson-interact]: ${err.message}`);
      process.exit(1);
    }
  })();
}
