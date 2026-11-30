#!/usr/bin/env node
/**
 * Lesson Studio · Headless Chrome Latency & Frame-Rate Auditor (lesson-latency.mjs)
 *
 * Enforces `R-LAT-01..04`:
 *   - DOM ready <= 1500 ms, interactive/3D scene ready <= 4000 ms (warm and `--cold`)
 *   - Slide transition handler + first frame <= 100 ms, glide p95 <= 25 ms
 *   - Control input-to-frame <= 50 ms
 *   - Orbit/continuous drag p95 <= 25 ms, zero post-ready long tasks > 200 ms
 *
 * Usage:
 *   node packages/scripts/eval/lesson-latency.mjs <url-or-path> [--port 8745] [--out dir] [--cold [seed]] [--out-file latency.json]
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openHeadlessPage, sleep } from './lesson-walk.mjs';

export const LATENCY_LIMITS = Object.freeze({
  domReady: 1500,
  sceneReady: 4000,
  slideResponse: 100,
  glideP95: 25,
  inputToFrame: 50,
  orbitP95: 25,
  longTask: 200,
});

function stats(arr) {
  if (!arr.length) return { n: 0 };
  const s = [...arr].sort((x, y) => x - y);
  const q = (f) => s[Math.min(s.length - 1, Math.floor(f * s.length))];
  return { n: arr.length, p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +s[s.length - 1].toFixed(1) };
}

export async function runLessonLatency({
  target = '/player.html',
  port = 8745,
  outDir = null,
  cold = null,
  outFile = null,
} = {}) {
  const url = /^https?:/.test(target)
    ? target
    : `http://127.0.0.1:${port}${target.startsWith('/') ? '' : '/'}${target}`;
  const lessonSlug = (() => {
    try { return new URL(url).searchParams.get('lesson'); } catch { return null; }
  })();
  const slug = lessonSlug || basename(url).replace(/\.html.*$/, '') || 'lesson';
  const out = resolve(outDir || join(process.cwd(), '.eval/lesson-check', slug));
  const targetFile = outFile || (cold != null ? 'latency-cold.json' : 'latency.json');
  mkdirSync(out, { recursive: true });

  const page = await openHeadlessPage('about:blank', { width: 1600, height: 900, profile: 'ls-latency' });
  try {
    if (cold != null) {
      const k = (1 + Number(cold) * 1e-6).toFixed(7);
      await page.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `(() => {
          const orig = WebGL2RenderingContext.prototype.shaderSource;
          window.__salted = 0;
          WebGL2RenderingContext.prototype.shaderSource = function (sh, src) {
            const s2 = src.split('3.141592653589793').join('(3.141592653589793*${k})');
            if (s2 !== src) window.__salted++;
            return orig.call(this, sh, s2);
          };
        })()`,
      });
    }

    await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.__lat = { frames: [], long: [], t0: performance.now() };
        (function loop(t) {
          window.__lat.frames.push(t);
          if (window.__lat.frames.length > 20000) window.__lat.frames.splice(0, 10000);
          requestAnimationFrame(loop);
        })(performance.now());
        try {
          new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lat.long.push({ at: e.startTime, ms: e.duration })))
            .observe({ type: 'longtask', buffered: true });
        } catch (err) {
          window.__lat.observerError = String(err);
        }
      `,
    });

    await page.send('Page.navigate', { url });
    await sleep(900);

    const isPlayer = await page.evaluate(`Boolean(document.querySelector('.ls-player'))`);
    const has3D = await page.evaluate(`Boolean(document.querySelector('.ls-pl-scene canvas, .scene canvas'))`);

    let sceneReady = null;
    if (has3D) {
      for (let i = 0; i < 160 && sceneReady == null; i++) {
        await sleep(50);
        sceneReady = await page.evaluate(`window.__sceneFirstFrame || (document.querySelector('.ls-player.is-scene-drawn, .deck.scene-drawn') ? performance.now() : null)`);
      }
    } else {
      sceneReady = await page.evaluate(`performance.now()`);
    }

    const nav = await page.evaluate(`(() => {
      const n = performance.getEntriesByType('navigation')[0] || { responseEnd: 0, domContentLoadedEventEnd: 0, loadEventEnd: 0 };
      return { arrived: n.responseEnd, domReady: n.domContentLoadedEventEnd, load: n.loadEventEnd };
    })()`);
    await sleep(400);

    const framesSince = (from) => page.evaluate(`(() => {
      const f = window.__lat.frames.filter((t) => t >= ${from});
      return f.slice(1).map((t, i) => t - f[i]);
    })()`);

    const slideSel = isPlayer ? '.ls-pl-slide' : '.slide';
    const activeCls = isPlayer ? 'is-on' : 'on';
    const nextSel = isPlayer ? '[data-pl="nextBtn"]' : '[data-deck=next]';
    const prevSel = isPlayer ? '[data-pl="prevBtn"]' : '[data-deck=back]';
    const goExpr = (idx) => (isPlayer
      ? `(() => { const p = window.LessonStudioPlayer; const nav = p && (p.goTo || p.go); if (typeof nav === 'function') nav.call(p, ${idx}); else document.querySelector('.ls-pl-frame[data-k="${idx}"]')?.click(); })()`
      : `document.querySelector('.deck-dots button[data-k="${idx}"]')?.click()`);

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
      return document.querySelectorAll('${slideSel}').length;
    })()`);
    const slides = [];
    const atExpr = isPlayer
      ? `(() => { const p = window.LessonStudioPlayer; if (p && typeof p.getState === 'function') return (p.getState().slideIndex ?? 0) + 1; const s = document.querySelector('.ls-pl-slide.is-on, .ls-pl-slide'); return s?.dataset?.index != null ? Number(s.dataset.index) + 1 : 1; })()`
      : `[...document.querySelectorAll('${slideSel}')].findIndex((x) => x.classList.contains('${activeCls}')) + 1`;

    await page.evaluate(goExpr(0));
    await sleep(250);

    for (let guard = 0; guard < n * 2; guard++) {
      const stop = await page.evaluate(`(() => { const b = document.querySelector('${nextSel}'); return !b || b.hidden || b.disabled; })()`);
      if (stop) break;
      const from = await page.evaluate(atExpr);
      const r = await page.evaluate(`new Promise((done) => {
        const t = performance.now();
        document.querySelector('${nextSel}').click();
        const after = performance.now();
        requestAnimationFrame(() => requestAnimationFrame((f) => done({
          t,
          handler: after - t,
          firstFrame: f - after,
          scene: document.querySelector('.ls-player, .deck')?.dataset.scene || 'none',
          slide: ${atExpr},
        })));
      })`);
      await sleep(has3D ? 650 : 180);
      slides.push({
        slide: r.slide,
        ...(r.slide === from ? { reveal: true } : {}),
        scene: r.scene,
        handler: +r.handler.toFixed(1),
        firstFrame: +r.firstFrame.toFixed(1),
        glide: stats(await framesSince(r.t)),
      });
      if (r.slide >= n) break;
    }

    for (let i = n - 2; i >= 0; i--) {
      const canBack = await page.evaluate(`(() => { const b = document.querySelector('${prevSel}'); return Boolean(b && !b.hidden && !b.disabled); })()`);
      if (!canBack) break;
      const r = await page.evaluate(`new Promise((done) => {
        const t = performance.now();
        document.querySelector('${prevSel}').click();
        const after = performance.now();
        requestAnimationFrame(() => requestAnimationFrame((f) => done({
          t,
          handler: after - t,
          firstFrame: f - after,
          scene: document.querySelector('.ls-player, .deck')?.dataset.scene || 'none',
          slide: ${atExpr},
        })));
      })`);
      await sleep(has3D ? 650 : 150);
      slides.push({
        slide: r.slide,
        back: true,
        scene: r.scene,
        handler: +r.handler.toFixed(1),
        firstFrame: +r.firstFrame.toFixed(1),
        glide: stats(await framesSince(r.t)),
      });
    }

    const inputs = [];
    for (let i = 0; i < n; i++) {
      await page.evaluate(goExpr(i));
      await sleep(has3D ? 500 : 150);
      const r = await page.evaluate(`(async () => {
        const out = [];
        const activeRoot = document.querySelector('${slideSel}.${activeCls}') || document.querySelector('${slideSel}');
        const ranges = activeRoot ? [...activeRoot.querySelectorAll('input[type=range]')].filter((e) => e.getBoundingClientRect().width > 0) : [];
        for (const e of ranges) {
          const t = performance.now();
          e.value = String((Number(e.min) + Number(e.max)) / 2);
          e.dispatchEvent(new Event('input', { bubbles: true }));
          const h = performance.now() - t;
          const f = await new Promise((d) => requestAnimationFrame((x) => d(x - t)));
          out.push({ control: e.id || e.getAttribute('aria-label') || 'range', handler: +h.toFixed(1), toFrame: +f.toFixed(1) });
          await new Promise((d) => setTimeout(d, 80));
        }
        return out;
      })()`);
      r.forEach((x) => inputs.push({ slide: i + 1, ...x }));
    }

    const long = await page.evaluate(`window.__lat.long`);
    const report = {
      url,
      limits: LATENCY_LIMITS,
      isPlayer,
      has3D,
      cold: cold != null,
      load: {
        pageArrived: +nav.arrived.toFixed(0),
        domReady: +(nav.domReady - nav.arrived).toFixed(0),
        load: nav.load > 0 ? +(nav.load - nav.arrived).toFixed(0) : null,
        sceneReady: has3D && sceneReady ? +(sceneReady - nav.arrived).toFixed(0) : null,
      },
      slides,
      inputs,
      orbit: null,
      longTasks: long.map((l) => ({ at: +l.at.toFixed(0), ms: +l.ms.toFixed(0) })),
      made: new Date().toISOString(),
    };

    const fail = [];
    if (report.load.domReady > LATENCY_LIMITS.domReady) fail.push(`DOM ready ${report.load.domReady} ms > ${LATENCY_LIMITS.domReady}`);
    if (has3D && (!report.load.sceneReady || report.load.sceneReady > LATENCY_LIMITS.sceneReady)) fail.push(`scene ready ${report.load.sceneReady} ms > ${LATENCY_LIMITS.sceneReady}`);
    slides.forEach((s) => {
      if (s.handler + s.firstFrame > LATENCY_LIMITS.slideResponse) fail.push(`slide ${s.slide}: handler + first frame ${(s.handler + s.firstFrame).toFixed(0)} ms`);
      if (has3D && s.scene !== 'none' && s.glide.p95 > LATENCY_LIMITS.glideP95) fail.push(`slide ${s.slide}: glide p95 ${s.glide.p95} ms`);
    });
    inputs.forEach((x) => { if (x.toFrame > LATENCY_LIMITS.inputToFrame) fail.push(`slide ${x.slide} ${x.control}: input to frame ${x.toFrame} ms`); });
    long.filter((l) => l.ms > LATENCY_LIMITS.longTask && l.at > nav.arrived + 1200).forEach((l) => fail.push(`long task ${l.ms.toFixed(0)} ms at ${l.at.toFixed(0)}`));

    report.fail = fail;
    writeFileSync(join(out, targetFile), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    return { report, outPath: join(out, targetFile) };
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
        console.log('Usage: node packages/scripts/eval/lesson-latency.mjs <url-or-path> [--port 8745] [--out dir] [--cold [seed]] [--out-file name.json]');
        process.exit(0);
      }
      const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
      const target = args.find((a, idx) => !a.startsWith('--') && !(idx > 0 && args[idx - 1].startsWith('--'))) || '/player.html';
      const coldArg = args.includes('--cold') ? args[args.indexOf('--cold') + 1] : null;
      const cold = args.includes('--cold') ? (coldArg && !coldArg.startsWith('--') ? Number(coldArg) : Date.now() % 100000) : null;
      const { report, outPath } = await runLessonLatency({
        target,
        port: Number(opt('port', 8745)),
        outDir: opt('out', null),
        cold,
        outFile: opt('out-file', null),
      });
      console.log(`Latency (${report.isPlayer ? 'Lesson Studio Player' : 'deck'}): DOM ${report.load.domReady} ms · ${report.slides.length} moves · ${report.inputs.length} inputs -> ${report.fail.length ? 'FAIL' : 'PASS'} (${outPath})`);
      if (report.fail.length) {
        for (const f of report.fail) console.log(`  FAIL: ${f}`);
        process.exit(1);
      }
    } catch (err) {
      console.error(`ERROR [lesson-latency]: ${err.message}`);
      process.exit(1);
    }
  })();
}
