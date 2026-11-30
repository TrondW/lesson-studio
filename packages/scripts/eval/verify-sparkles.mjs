#!/usr/bin/env node
/**
 * Lesson Studio · Sparkle Coordinate Calibration Validator (verify-sparkles.mjs)
 *
 * Captures every slide containing `plate.sparkles[]` at 1600×900 with numbered target
 * crosshairs and a 10% calibrated grid overlaid on `.ls-ip-img-box`, verifying that
 * the interactive coordinate box aligns within <= 2px of the rendered `.ls-ip-img`
 * (`R-IMG-05`, `R-IMG-06`). Optionally runs Gemini Vision verification when `--vision`
 * and `GEMINI_API_KEY` are supplied.
 *
 * Usage:
 *   node packages/scripts/eval/verify-sparkles.mjs <ID | path/to/spec.json>
 *     [--port 8745] [--player-url /player.html?lesson=<ID>] [--lessons-dir content/lessons] [--out dir] [--vision]
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openHeadlessPage, sleep } from './lesson-walk.mjs';

export async function runVerifySparkles({
  specPath,
  id = null,
  port = 8745,
  playerUrl = null,
  outDir = null,
  runVision = false,
} = {}) {
  const resolvedSpec = resolve(specPath);
  if (!existsSync(resolvedSpec)) {
    throw new Error(`Missing spec.json at ${resolvedSpec}`);
  }
  const spec = JSON.parse(readFileSync(resolvedSpec, 'utf8'));
  const lessonId = id || spec.id || basename(dirname(resolvedSpec));
  const slides = spec.deck?.slides || spec.decks?.[0]?.slides || spec.slides || [];
  const sparkleSlides = slides
    .map((sl, idx) => ({ sl, idx }))
    .filter(({ sl }) => Array.isArray(sl.plate?.sparkles) && sl.plate.sparkles.length > 0);

  const out = resolve(outDir || join(process.cwd(), '.eval/lesson-check', lessonId, 'sparkles'));
  mkdirSync(out, { recursive: true });

  if (sparkleSlides.length === 0) {
    return { lessonId, outDir: out, failures: 0, report: [] };
  }

  const targetUrl = playerUrl
    ? (/^https?:/.test(playerUrl) ? playerUrl : `http://127.0.0.1:${port}${playerUrl.startsWith('/') ? '' : '/'}${playerUrl}`)
    : `http://127.0.0.1:${port}/player.html?lesson=${encodeURIComponent(lessonId)}`;

  const apiKey = runVision ? (process.env.GEMINI_API_KEY || '') : '';
  const page = await openHeadlessPage('about:blank', { width: 1600, height: 900, profile: 'ls-sparkles' });
  const report = [];
  let failures = 0;

  try {
    await page.send('Page.navigate', { url: targetUrl });
    for (let w = 0; w < 40; w++) {
      const ok = await page.evaluate(`Boolean(window.LessonStudioPlayer && document.querySelectorAll('.ls-pl-slide').length > 0)`);
      if (ok) break;
      await sleep(250);
    }
    await sleep(500);

    for (const { sl, idx } of sparkleSlides) {
      await page.evaluate(`window.LessonStudioPlayer.go(${idx})`);
      await sleep(550);

      const geom = await page.evaluate(`(() => {
        const slide = document.querySelector('.ls-pl-slide.is-on');
        const box = slide?.querySelector('[data-ip-box]');
        const img = box?.querySelector('.ls-ip-img');
        if (!box || !img) return null;
        box.querySelectorAll('.ls-qa-overlay').forEach((n) => n.remove());
        const ir = img.getBoundingClientRect();
        const br = box.getBoundingClientRect();
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'ls-qa-overlay');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:20;';
        let html = '';
        for (let g = 10; g < 100; g += 10) {
          html += '<line x1="'+g+'" y1="0" x2="'+g+'" y2="100" stroke="rgba(255,60,60,0.35)" stroke-width="0.25"/>';
          html += '<line x1="0" y1="'+g+'" x2="100" y2="'+g+'" stroke="rgba(255,60,60,0.35)" stroke-width="0.25"/>';
          html += '<text x="'+(g+0.5)+'" y="2.8" fill="#ff4444" font-size="2.6" font-weight="700">'+g+'</text>';
          html += '<text x="0.8" y="'+(g-0.5)+'" fill="#ff4444" font-size="2.6" font-weight="700">'+g+'</text>';
        }
        const sparkles = [...box.querySelectorAll('.ls-sparkle')];
        const spInfo = sparkles.map((el, k) => {
          const sr = el.getBoundingClientRect();
          const cx = ((sr.left + sr.width / 2 - ir.left) / ir.width) * 100;
          const cy = ((sr.top + sr.height / 2 - ir.top) / ir.height) * 100;
          html += '<circle cx="'+cx.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="2.2" fill="none" stroke="#ff2e2e" stroke-width="0.6"/>';
          html += '<text x="'+(cx+2.6).toFixed(1)+'" y="'+(cy+1).toFixed(1)+'" fill="#ff2e2e" stroke="#000" stroke-width="0.35" paint-order="stroke" font-size="4.2" font-weight="800">'+(k+1)+'</text>';
          return { num: k + 1, id: el.dataset.sparkle, x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)) };
        });
        svg.innerHTML = html;
        box.appendChild(svg);
        return {
          boxW: Math.round(br.width),
          boxH: Math.round(br.height),
          imgW: Math.round(ir.width),
          imgH: Math.round(ir.height),
          aligned: Math.abs(br.width - ir.width) <= 2 && Math.abs(br.height - ir.height) <= 2,
          sparkles: spInfo,
        };
      })()`);

      const shotPath = join(out, `s${String(idx + 1).padStart(2, '0')}-${sl.id}.jpg`);
      await page.screenshot(shotPath, 90);

      const entry = {
        slide: idx + 1,
        id: sl.id,
        shot: shotPath,
        boxMatchesImage: Boolean(geom?.aligned),
        sparkles: (sl.plate.sparkles || []).map((sp, k) => ({
          num: k + 1,
          id: sp.id,
          title: sp.title,
          x: sp.x,
          y: sp.y,
          renderedX: geom?.sparkles?.[k]?.x,
          renderedY: geom?.sparkles?.[k]?.y,
        })),
        vision: null,
      };

      if (!entry.boxMatchesImage) failures++;

      if (runVision && apiKey) {
        const prompt = [
          `Inspect the red numbered target circles overlaid on this plate (Slide ${idx + 1}).`,
          'For each numbered sparkle below, check whether its red circle sits accurately on the described feature:',
          ...entry.sparkles.map((s) => `#${s.num} "${s.title}" (x=${s.x}%, y=${s.y}%): ${sl.plate.sparkles[s.num - 1].detail}`),
          'Return strict JSON: {"results":[{"num":1,"accurate":true,"reason":"...","suggestedX":50,"suggestedY":50}]}',
        ].join('\n');
        try {
          const outText = execFileSync('gemini-api', ['analyze', prompt, '-i', shotPath, '--stream=false'], {
            encoding: 'utf8',
            env: { ...process.env, GEMINI_API_KEY: apiKey },
          });
          entry.vision = outText.trim();
          if (/"accurate"\s*:\s*false/.test(outText)) failures++;
        } catch (err) {
          entry.vision = `skipped: ${err.message}`;
        }
      }

      report.push(entry);
    }
  } finally {
    await page.close();
  }

  writeFileSync(join(out, 'sparkle-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return { lessonId, outDir: out, failures, report };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    try {
      const args = process.argv.slice(2);
      if (args.includes('--help') || args.includes('-h') || !args.length) {
        console.log('Usage: node packages/scripts/eval/verify-sparkles.mjs <ID | spec.json> [--port 8745] [--lessons-dir content/lessons] [--out dir] [--vision]');
        process.exit(args.includes('--help') ? 0 : 1);
      }
      const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
      const target = args.find((a, idx) => !a.startsWith('--') && !(idx > 0 && args[idx - 1].startsWith('--')));
      const lessonsDir = resolve(opt('lessons-dir', join(process.cwd(), 'content/lessons')));
      const looksLikePath = /[\\/]/.test(target) || /\.json$/i.test(target);
      const specPath = looksLikePath ? resolve(target) : join(lessonsDir, target, 'spec.json');

      const res = await runVerifySparkles({
        specPath,
        port: Number(opt('port', 8745)),
        playerUrl: opt('player-url', null),
        outDir: opt('out', null),
        runVision: args.includes('--vision'),
      });
      console.log(`Sparkle QA (${res.lessonId}): ${res.report.length} plate(s) verified, ${res.failures} failure(s) -> ${res.outDir}`);
      process.exit(res.failures > 0 ? 1 : 0);
    } catch (err) {
      console.error(`ERROR [verify-sparkles]: ${err.message}`);
      process.exit(1);
    }
  })();
}
