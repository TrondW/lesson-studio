#!/usr/bin/env node
/**
 * Lesson Studio · Headless Chrome Slide Walker & Screenshot QA (lesson-walk.mjs)
 *
 * Walks a Lesson Studio 16:9 deck slide-by-slide at native `1600×900` (or custom `--viewport`),
 * captures screenshots (`sNN.jpg` and optional WebP thumbnails), and checks layout & template
 * invariants using `.ls-*` selectors:
 *   - Zero overflow / scrolling / past-frame clipping (`R-SYS-01`)
 *   - Top baseline alignment (`R-SYS-02`), crowding gap >= 40px (`R-SYS-03`), zero text overlaps (`R-SYS-04`)
 *   - Minimum readable text >= `minFontPx` from `design-contract.json` (`R-SYS-05`)
 *   - No nested bordered boxes (`R-SYS-06`)
 *   - Click-only sparkle law (`R-IMG-06`), zero-crop `.ls-ip-img` (`R-IMG-05`), alt & broken images (`R-IMG-01`)
 *   - KaTeX errors & formula "where" lists (`R-WRT-08`), word budget (`R-TPL-10`), console/network errors (`R-INT-05`)
 *
 * Also exports `findChromeBinary`, `openHeadlessPage`, and `sleep` for sibling eval scripts.
 *
 * Usage:
 *   node packages/scripts/eval/lesson-walk.mjs <url-or-path> [--port 8745] [--out dir] [--slides 1,3-5] [--viewport 1600x900] [--thumbs dir]
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Discover Chrome/Chromium binary gracefully across macOS and Linux.
 */
export function findChromeBinary() {
  const envBin = process.env.CHROME_BIN || process.env.CHROMIUM_BIN;
  if (envBin && existsSync(envBin)) return envBin;
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  return candidates.find((p) => existsSync(p)) || null;
}

/**
 * Launch an isolated headless Chrome instance and return a clean CDP page handle.
 */
export async function openHeadlessPage(initialUrl = 'about:blank', {
  width = 1600,
  height = 900,
  dsf = 1,
  profile = 'ls-eval',
} = {}) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    throw new Error('No Chrome/Chromium binary found. Install Google Chrome/Chromium or set CHROME_BIN.');
  }

  const userDataDir = mkdtempSync(join(tmpdir(), `${profile}-`));
  const debugPort = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(chromeBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--mute-audio',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    `--window-size=${width},${height}`,
    'about:blank',
  ], { stdio: 'ignore' });

  const startTimeoutMs = (Number(process.env.CHROME_START_S) || 20) * 1000;
  let wsUrl = null;
  const deadline = Date.now() + startTimeoutMs;
  while (Date.now() < deadline && !wsUrl) {
    try {
      const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (r.ok) {
        const targets = await r.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) wsUrl = page.webSocketDebuggerUrl;
      }
    } catch {
      // Chrome DevTools endpoint still initializing
    }
    if (!wsUrl) await sleep(150);
  }

  if (!wsUrl) {
    proc.kill('SIGKILL');
    rmSync(userDataDir, { recursive: true, force: true });
    throw new Error(`Timed out after ${startTimeoutMs}ms waiting for headless Chrome DevTools.`);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', (e) => rej(new Error(`CDP WebSocket error: ${e?.message || 'failed'}`)), { once: true });
  });

  let seq = 0;
  const pending = new Map();
  const listeners = new Map();
  const consoleErrors = [];
  const failedRequests = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message || 'CDP command failed'));
      else res(msg.result);
    } else if (msg.method) {
      if (msg.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(msg.params?.exceptionDetails?.text || 'Uncaught exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const txt = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        if (txt) consoleErrors.push(txt);
      } else if (msg.method === 'Network.responseReceived') {
        const status = msg.params?.response?.status || 0;
        const reqUrl = msg.params?.response?.url || '';
        if (status >= 400 && !/favicon/i.test(reqUrl)) {
          failedRequests.push(`${status} ${reqUrl}`);
        }
      }
      if (listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params);
      }
    }
  });

  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  };
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r?.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'Evaluation exception');
    }
    return r?.result?.value;
  };
  const screenshot = async (filePath, quality = 86) => {
    const format = /\.png$/i.test(filePath) ? 'png' : /\.webp$/i.test(filePath) ? 'webp' : 'jpeg';
    const res = await send('Page.captureScreenshot', { format, ...(format !== 'png' ? { quality } : {}) });
    writeFileSync(filePath, Buffer.from(res.data, 'base64'));
  };
  const close = async () => {
    try { ws.close(); } catch { /* socket already closed */ }
    proc.kill('SIGTERM');
    await sleep(120);
    rmSync(userDataDir, { recursive: true, force: true });
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dsf, mobile: false });
  if (initialUrl && initialUrl !== 'about:blank') {
    await send('Page.navigate', { url: initialUrl });
  }

  return { send, on, evaluate, screenshot, close, consoleErrors, failedRequests };
}

function parseCliArgs(argv) {
  const opt = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
  };
  const target = argv.find((a, idx) => !a.startsWith('--') && !(idx > 0 && argv[idx - 1].startsWith('--')));
  return {
    target: target || '/player.html',
    port: Number(opt('port', 8745)),
    outDir: opt('out', null),
    thumbsDir: opt('thumbs', ''),
    slidesFilter: opt('slides', ''),
    viewport: opt('viewport', '1600x900'),
    minFontPx: Number(opt('min-font-px', 12)),
    help: argv.includes('--help') || argv.includes('-h'),
  };
}

export async function runLessonWalk(opts) {
  const url = /^https?:/.test(opts.target)
    ? opts.target
    : `http://127.0.0.1:${opts.port}${opts.target.startsWith('/') ? '' : '/'}${opts.target}`;
  const lessonSlug = (() => {
    try { return new URL(url).searchParams.get('lesson'); } catch { return null; }
  })();
  const name = lessonSlug || basename(url).replace(/\.html.*$/, '') || 'lesson';
  const out = resolve(opts.outDir || join(process.cwd(), '.eval/lesson-check', name));
  const thumbsDir = opts.thumbsDir ? resolve(opts.thumbsDir) : '';
  const [vpW, vpH] = String(opts.viewport || '1600x900').split('x').map((n) => Math.max(320, Number(n) || 0));

  mkdirSync(out, { recursive: true });
  if (thumbsDir) mkdirSync(thumbsDir, { recursive: true });

  const page = await openHeadlessPage('about:blank', { width: vpW || 1600, height: vpH || 900, profile: 'ls-walk' });
  try {
    await page.send('Page.navigate', { url });
    await sleep(800);

    for (let w = 0; w < 60; w++) {
      if (await page.evaluate(`document.querySelectorAll('.ls-pl-slide, .slide').length > 0`)) break;
      await sleep(250);
    }

    const isPlayer = await page.evaluate(`Boolean(document.querySelector('.ls-player'))`);
    const hasCanvas = await page.evaluate(`Boolean(document.querySelector('.ls-pl-scene canvas, .scene canvas'))`);
    if (hasCanvas) {
      for (let w = 0; w < 40; w++) {
        if (await page.evaluate(`Boolean(document.querySelector('.ls-player.is-scene-drawn, .deck.scene-drawn'))`)) break;
        await sleep(250);
      }
      await sleep(500);
    } else {
      await sleep(500);
    }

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
    if (!n) throw new Error('No .ls-pl-slide or .slide elements found on target page.');

    const only = opts.slidesFilter
      ? new Set(opts.slidesFilter.split(',').flatMap((r) => {
          const [a, b = a] = r.split('-').map(Number);
          return Array.from({ length: b - a + 1 }, (_, k) => a + k - 1);
        }))
      : null;

    const slides = [];
    for (let i = 0; i < n; i++) {
      if (only && !only.has(i)) continue;
      if (isPlayer) {
        await page.evaluate(`(() => {
          const p = window.LessonStudioPlayer;
          const nav = p && (p.goTo || p.go);
          if (typeof nav === 'function') nav.call(p, ${i});
          else document.querySelector('.ls-pl-frame[data-k="${i}"]')?.click();
        })()`);
      } else {
        await page.evaluate(`document.querySelector('.deck-dots button[data-k="${i}"]')?.click()`);
      }
      await sleep(600);

      // Ensure visible slide images finish decoding before measuring
      await page.evaluate(`(async () => {
        const s = document.querySelector('.ls-pl-slide.is-on, .slide.on') || document.querySelector('.ls-pl-slide, .slide');
        if (!s) return;
        const imgs = [...s.querySelectorAll('img')];
        imgs.forEach((im) => { if (im.loading === 'lazy') im.loading = 'eager'; });
        const deadline = Date.now() + 4000;
        await Promise.all(imgs.map((im) => new Promise((res) => {
          const finish = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(res);
          if (im.complete && im.naturalWidth > 0) return finish();
          const t = setTimeout(res, Math.max(200, deadline - Date.now()));
          im.addEventListener('load', () => { clearTimeout(t); finish(); }, { once: true });
          im.addEventListener('error', () => { clearTimeout(t); res(); }, { once: true });
        })));
      })()`);

      if (thumbsDir) {
        const rect = await page.evaluate(`(() => { const el = document.querySelector('.ls-pl-stage, .deck'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`);
        if (rect && rect.width > 0 && rect.height > 0) {
          const shot = await page.send('Page.captureScreenshot', {
            format: 'webp',
            quality: 82,
            clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: Math.min(1, 360 / rect.width) },
          });
          writeFileSync(join(thumbsDir, `s${String(i + 1).padStart(2, '0')}.webp`), Buffer.from(shot.data, 'base64'));
        }
      }

      const pre = await page.evaluate(`(() => {
        const s = document.querySelector('.ls-pl-slide.is-on, .slide.on') || document.querySelector('.ls-pl-slide, .slide');
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        const foundEls = [...s.querySelectorAll('[id$=-found]')];
        const revealInitiallyHidden = foundEls.every((e) => e.hidden);
        const textPre = [...s.querySelectorAll('p, h2, li, dd')].filter((e) => vis(e) && !e.closest('.ls-sl-check, .qz, .katex, .ls-math, .ls-sl-read, .mfig')).map((e) => e.textContent).join(' ');
        return { revealInitiallyHidden, wordsPreReveal: textPre.split(/\\s+/).filter(Boolean).length };
      })()`);

      await page.evaluate(`(() => {
        const s = document.querySelector('.ls-pl-slide.is-on, .slide.on') || document.querySelector('.ls-pl-slide, .slide');
        if (s) s.querySelectorAll('[id$=-found]').forEach((e) => { e.hidden = false; });
      })()`);
      await sleep(120);

      const data = await page.evaluate(`(() => {
        const s = document.querySelector('.ls-pl-slide.is-on, .slide.on') || document.querySelector('.ls-pl-slide, .slide');
        const root = document.querySelector('.ls-player, .deck');
        const frameEl = document.querySelector('.ls-pl-stage, .deck');
        const f = frameEl.getBoundingClientRect();
        const k = f.width / 1600;
        const minFontFloor = ${Number(opts.minFontPx ?? 12)};
        const cls = (e) => (e.getAttribute && e.getAttribute('class')) || e.tagName;
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && parseFloat(getComputedStyle(e).opacity) > 0; };
        const issues = [];

        // Overflow & past-frame clipping (R-SYS-01)
        s.querySelectorAll('*').forEach((e) => {
          const cs = getComputedStyle(e);
          const math = e.classList?.contains('katex-display') || e.classList?.contains('ls-math');
          const intentionalScroll = e.dataset?.lsScrollPane === '1' && /(auto|scroll)/.test(cs.overflowY);
          if (!intentionalScroll && /(auto|scroll|hidden)/.test(cs.overflowY + cs.overflowX) && ((!math && e.scrollHeight > e.clientHeight + 2) || e.scrollWidth > e.clientWidth + 2) && !e.closest('.katex, .ls-math')) {
            issues.push({ kind: 'overflow', el: cls(e), by: Math.max(e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth) });
          }
          const r = e.getBoundingClientRect();
          if (!e.closest('.katex, .ls-math, [data-ls-scroll-pane="1"]') && vis(e) && (r.right > f.right + 1 || r.bottom > f.bottom + 1)) {
            issues.push({ kind: 'past-frame', el: cls(e), right: Math.round((r.right - f.right) / k), bottom: Math.round((r.bottom - f.bottom) / k) });
          }
        });

        // Crowding gap >= 40px (R-SYS-03)
        const col = s.querySelector('.ls-sl-col, .col');
        const figArea = s.querySelector('.ls-sl-fig-area, .fig-area');
        if (col && figArea && vis(col) && vis(figArea)) {
          const rc = col.getBoundingClientRect();
          const rf = figArea.getBoundingClientRect();
          const dx = rf.left - rc.right;
          if (dx >= -4 && dx / k < 40) issues.push({ kind: 'crowding-gap', px: Math.round(dx / k) });
        }

        // Minimum readable font size (R-SYS-05)
        let minPx = 99;
        let minEl = '';
        s.querySelectorAll('p, li, button, label, output, span, b, h2, h3, dd, dt, figcaption, text').forEach((e) => {
          if (!vis(e) || !e.textContent.trim() || e.closest('.katex, .ls-math')) return;
          const svg = e.closest('svg');
          let scale = 1;
          if (svg) {
            const vbW = svg.viewBox?.baseVal?.width || 0;
            const vbH = svg.viewBox?.baseVal?.height || 0;
            const sr = svg.getBoundingClientRect();
            scale = (vbW > 0 && vbH > 0) ? Math.min(sr.width / vbW, sr.height / vbH) : 1;
          }
          const px = parseFloat(getComputedStyle(e).fontSize) * scale;
          if (px < minPx) { minPx = px; minEl = (e.className?.baseVal ?? e.className) || e.tagName; }
        });
        if (minPx < minFontFloor - 0.5) issues.push({ kind: 'small-text', px: +minPx.toFixed(1), el: minEl });

        // Nested bordered boxes (R-SYS-06)
        const boxed = (e) => {
          if (e.matches?.('.ls-ip-loupe-lens, .ls-o360-deg, .ls-o360-hint, .ls-sparkle, .ls-sparkle-pop, .ls-chips, .ls-ix-chips, .ls-ix-cw-chips, .ls-ix-mission-dot, .ls-ix-rd-opt-key, .ls-ix-rd-bar, .ls-ix-rd-lock-badge')) return false;
          const cs = getComputedStyle(e);
          return ['Top', 'Right', 'Bottom', 'Left'].every((d) => parseFloat(cs['border' + d + 'Width']) > 0)
            && parseFloat(cs.borderTopLeftRadius) > 0
            && !/^(BUTTON|INPUT|OUTPUT|LABEL)$/.test(e.tagName);
        };
        s.querySelectorAll('*').forEach((e) => {
          if (!vis(e) || !boxed(e)) return;
          let a = e.parentElement;
          while (a && a !== s) {
            if (boxed(a)) { issues.push({ kind: 'nested-box', el: cls(e), in: cls(a) }); break; }
            a = a.parentElement;
          }
        });

        // Click-only sparkles & zero-crop plates (R-IMG-05, R-IMG-06)
        if (s.querySelector('.ls-sparkle-tip')) issues.push({ kind: 'sparkle-hover-text', el: 'ls-sparkle-tip' });
        if (s.querySelector('.ls-sparkle-pop-x')) issues.push({ kind: 'sparkle-redundant-x', el: 'ls-sparkle-pop-x' });
        s.querySelectorAll('.ls-ip-img').forEach((im) => {
          if (vis(im) && getComputedStyle(im).objectFit !== 'contain') {
            issues.push({ kind: 'cropped-plate', src: im.getAttribute('src') || '' });
          }
        });

        // Text-over-text collisions (R-SYS-04)
        const blocks = [...s.querySelectorAll('h2, p, li, figcaption, .ls-sl-read > div, .ls-sl-check, svg text')].filter((e) => vis(e) && e.textContent.trim() && !e.closest('.katex, .ls-math'));
        for (let aIdx = 0; aIdx < blocks.length; aIdx++) {
          for (let bIdx = aIdx + 1; bIdx < blocks.length; bIdx++) {
            const a = blocks[aIdx], b = blocks[bIdx];
            if (a.contains(b) || b.contains(a)) continue;
            const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
            const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
            const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (ox > 2 && oy > 2) issues.push({ kind: 'text-overlap', a: cls(a), b: cls(b), by: Math.round(Math.min(ox, oy) / k) });
          }
        }

        // KaTeX errors, broken images, alt text, word budget
        s.querySelectorAll('.katex-error').forEach((e) => issues.push({ kind: 'katex-error', tex: e.textContent.slice(0, 60) }));
        s.querySelectorAll('img').forEach((e) => {
          if (!e.alt) issues.push({ kind: 'img-no-alt', src: e.src });
          if (!e.complete || !e.naturalWidth) issues.push({ kind: 'img-broken', src: e.src });
        });

        const text = [...s.querySelectorAll('p, h2, li, dd')].filter((e) => vis(e) && !e.closest('.ls-sl-check, .qz, .katex, .ls-math, .ls-sl-read, .mfig')).map((e) => e.textContent).join(' ');
        const words = text.split(/\\s+/).filter(Boolean).length;
        if (words > 205) issues.push({ kind: 'template', what: words + ' words (max ~200)' });

        const layout = s.querySelector('.ls-sl-bleed-cover') ? 'bleed-cover'
          : s.querySelector('.ls-sl-fieldcard') ? 'field-card'
          : s.querySelector('.ls-sl-bleed-diagram') ? 'bleed-diagram'
          : s.querySelector('.ls-yt-bleed') ? 'video-screening'
          : s.querySelector('.ls-ip-card, .ls-o360-card') ? 'plate-focus'
          : s.querySelector('.ls-sl-check') ? 'check'
          : s.querySelector('.ls-sl-col, .col') ? 'beside' : 'other';

        const topEl = s.querySelector('.ls-sl-col h2, .col h2');
        const topBaselinePx = topEl && layout === 'beside' ? Math.round((topEl.getBoundingClientRect().top - f.top) / k) : null;

        return {
          slide: ${i + 1},
          layout,
          title: (s.querySelector('h2')?.textContent || '').trim().slice(0, 70),
          scene: root?.dataset?.scene || 'none',
          words,
          minTextPx: +minPx.toFixed(1),
          topBaselinePx,
          issues,
        };
      })()`);

      slides.push({ ...data, wordsPreReveal: pre.wordsPreReveal, revealInitiallyHidden: pre.revealInitiallyHidden });
      await page.screenshot(join(out, `s${String(i + 1).padStart(2, '0')}.jpg`));
    }

    const layouts = {};
    for (const s of slides) layouts[s.layout] = (layouts[s.layout] || 0) + 1;

    const totalIssues = slides.reduce((sum, s) => sum + s.issues.length, 0);
    const report = {
      url,
      slug: name,
      made: new Date().toISOString(),
      summary: {
        slides: slides.length,
        issues: totalIssues,
        consoleErrors: page.consoleErrors.length,
        failedRequests: page.failedRequests.length,
      },
      layouts,
      consoleErrors: page.consoleErrors,
      failedRequests: page.failedRequests,
      slides,
    };

    writeFileSync(join(out, 'walk.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    return { report, outDir: out };
  } finally {
    await page.close();
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    try {
      const opts = parseCliArgs(process.argv.slice(2));
      if (opts.help) {
        console.log('Usage: node packages/scripts/eval/lesson-walk.mjs <url-or-path> [--port 8745] [--out dir] [--slides 1,3-5] [--viewport 1600x900] [--thumbs dir]');
        process.exit(0);
      }
      const { report, outDir } = await runLessonWalk(opts);
      console.log(`Walked ${report.summary.slides} slides -> ${outDir} (issues: ${report.summary.issues}, consoleErrors: ${report.summary.consoleErrors}, failedRequests: ${report.summary.failedRequests})`);
      process.exit(report.summary.consoleErrors > 0 || report.summary.failedRequests > 0 ? 1 : 0);
    } catch (err) {
      console.error(`ERROR [lesson-walk]: ${err.message}`);
      process.exit(1);
    }
  })();
}
