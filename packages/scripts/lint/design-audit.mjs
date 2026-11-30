#!/usr/bin/env node
/**
 * Lesson Studio · Dynamic DESIGN.md Contract Design-System Auditor (design-audit.mjs)
 *
 * Major Quality Upgrade:
 *   Reads `design-contract.json` (compiled from the consuming project's `DESIGN.md` via
 *   `packages/themes/compile-design-md.mjs`) OR compiles `--design-md <path>` on the fly,
 *   so every geometry rule (`allowPills`, `allowNestedBoxes`, `allowEyebrows`,
 *   `maxInlineStyles`, `minFontPx`), surface/ink token contrast check, and `.ls-*`
 *   cascade rule validates dynamically against **the active project's own DESIGN.md**!
 *
 * Supports:
 *   - Static auditing of CSS, HTML, JS/MJS files
 *   - Optional `--url <http://...>` live headless Chrome audit (macOS/Linux auto-discovery)
 *
 * Usage:
 *   node packages/scripts/lint/design-audit.mjs <files...>
 *     [--contract design-contract.json] [--design-md DESIGN.md]
 *     [--url http://127.0.0.1:8745/player.html] [--json] [--out report.json]
 *
 * Exits 0 on PASS (0 blockers, 0 majors), exits 1 on FAIL.
 */

import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  compileDesignMd,
  DEFAULT_DESIGN_TOKENS,
  generateDesignContract,
  validateDesignTokens,
} from '../../themes/compile-design-md.mjs';

const execFileAsync = promisify(execFile);

function lineOfIndex(text, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function stripHtmlNonLearner(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<script\b[\s\S]*?<\/script>/gi, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<style\b[\s\S]*?<\/style>/gi, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, (m) => m.replace(/[^\n]/g, ' '));
}

/**
 * Load a `design-contract.json` from disk, compile a `DESIGN.md`, or fall back to default contract.
 */
export function loadDesignContract({ contract = null, contractPath = null, designMdPath = null } = {}) {
  if (contract && typeof contract === 'object' && contract.guardrails) {
    return contract;
  }
  if (contractPath) {
    const resolved = resolve(contractPath);
    if (!existsSync(resolved)) {
      throw new Error(`Design contract not found: ${resolved}`);
    }
    const parsed = JSON.parse(readFileSync(resolved, 'utf8'));
    if (!parsed.guardrails || !parsed.tokens) {
      throw new Error(`Invalid design-contract.json (${resolved}): missing "tokens" or "guardrails".`);
    }
    return parsed;
  }
  if (designMdPath) {
    const compiled = compileDesignMd({ inputPath: designMdPath, check: true });
    return compiled.contract;
  }
  return generateDesignContract(DEFAULT_DESIGN_TOKENS);
}

/**
 * Discover Chrome/Chromium binary gracefully on macOS and Linux.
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
 * Audit static CSS, HTML, and JS/MJS files against the active `design-contract.json`.
 */
export async function auditDesignFiles(filePaths, opts = {}) {
  const contract = loadDesignContract(opts);
  const g = contract.guardrails;
  const resolved = filePaths.map((p) => resolve(p)).filter((p) => existsSync(p));
  const findings = [];
  const push = (f) => findings.push({ id: `da-${findings.length + 1}`, ...f });

  // 0. Validate active design contract tokens for WCAG 2.1 AA contrast & invariants (R-SYS-16)
  if (contract.tokens) {
    const tokenReport = validateDesignTokens(contract.tokens);
    if (!tokenReport.valid) {
      for (const err of tokenReport.errors) {
        push({
          ruleId: err.code === 'CONTRAST_FAIL' ? 'R-SYS-16' : 'R-SYS-13',
          severity: 'blocker',
          file: opts.contractPath || opts.designMdPath || 'design-contract.json',
          line: 0,
          summary: `Active DESIGN.md contract failed validation [${err.code}]: ${err.message}`,
          evidence: err.pair || err.token || '',
          fix: 'Update DESIGN.md tokens and recompile via packages/themes/compile-design-md.mjs.',
        });
      }
    }
  }

  // Does the active theme permit pure #000/#fff? (Only if contract explicitly uses them)
  const contractColors = new Set(
    ['surfaces', 'ink']
      .flatMap((sec) => Object.values(contract.tokens?.[sec] || {}))
      .map((c) => String(c).toUpperCase())
  );
  const allowsPureExtremes = contractColors.has('#000000') || contractColors.has('#FFFFFF');

  // 1. JS Syntax Check (node --check)
  for (const fp of resolved) {
    const ext = extname(fp).toLowerCase();
    if (ext === '.js' || ext === '.mjs') {
      try {
        await execFileAsync(process.execPath, ['--check', fp]);
      } catch (err) {
        push({
          ruleId: 'R-JS-SYNTAX',
          severity: 'blocker',
          file: fp,
          line: 1,
          summary: `JavaScript syntax error in ${basename(fp)}`,
          evidence: (err.stderr || err.message || '').trim().slice(0, 260),
          fix: 'Fix syntax error before running browser or critic checks.',
        });
      }
    }
  }

  // 2. Per-file deterministic design-system rules driven by design-contract.json
  for (const fp of resolved) {
    const ext = extname(fp).toLowerCase();
    const raw = readFileSync(fp, 'utf8');
    const rel = fp;

    // ── CSS Rules ──
    if (ext === '.css') {
      const css = stripCssComments(raw);
      const minFontPx = Number(g.minFontPx ?? 12);

      // R-SYS-05: Dynamic font-size floor from DESIGN.md contract
      for (const m of css.matchAll(/font-size\s*:\s*([0-9.]+)(px|rem)\b/gi)) {
        const val = parseFloat(m[1]);
        const unit = m[2].toLowerCase();
        const px = unit === 'rem' ? val * 16 : val;
        if (px < minFontPx) {
          push({
            ruleId: 'R-SYS-05',
            severity: 'major',
            file: rel,
            line: lineOfIndex(css, m.index),
            summary: `CSS font-size (${m[1]}${m[2]} = ${px}px) breaches active DESIGN.md minFontPx floor (${minFontPx}px)`,
            evidence: m[0],
            fix: `Raise font-size to at least ${minFontPx}px (${(minFontPx / 16).toFixed(3).replace(/\.?0+$/, '')}rem).`,
          });
        }
      }

      // R-SYS-13: Dynamic pill border-radius check governed by contract.guardrails.allowPills
      if (g.allowPills === false) {
        for (const m of css.matchAll(/border-radius\s*:\s*(999+px|100px)\b/gi)) {
          push({
            ruleId: 'R-SYS-13',
            severity: 'major',
            file: rel,
            line: lineOfIndex(css, m.index),
            summary: `Banned pill border-radius (${m[1]}) — active DESIGN.md sets allowPills: false (radiusControlPx=${g.radiusControlPx}px)`,
            evidence: m[0],
            fix: `Use var(--ls-radius-control) (${g.radiusControlPx}px) or enable allowPills in DESIGN.md.`,
          });
        }
      }

      // R-SYS-13: Glassmorphism blur & hard offset shadows on flat sharp themes
      if (Number(g.radiusSharpPx ?? 2) <= 4) {
        for (const m of css.matchAll(/backdrop-filter\s*:\s*[^;]*blur\(/gi)) {
          push({
            ruleId: 'R-SYS-13',
            severity: 'major',
            file: rel,
            line: lineOfIndex(css, m.index),
            summary: 'Banned glassmorphism backdrop-filter blur() on sharp flat theme',
            evidence: m[0],
            fix: 'Remove backdrop-filter blur; separate planes with Three-Surface contrast and 1px hairlines.',
          });
        }
        for (const m of css.matchAll(/box-shadow\s*:\s*[^;]*\b[3-9]px\s+[3-9]px\s+0(?:px)?\b/gi)) {
          push({
            ruleId: 'R-SYS-13',
            severity: 'major',
            file: rel,
            line: lineOfIndex(css, m.index),
            summary: 'Banned hard offset shadow (neo-brutalist style)',
            evidence: m[0],
            fix: 'Use flat 1px/2px hairlines or subtle grounding shadows on dark mounts only.',
          });
        }
      }

      // R-SYS-16: Pure #000000 or #FFFFFF text color ban (unless theme explicitly permits)
      if (!allowsPureExtremes) {
        for (const m of css.matchAll(/(?:^|[;{\s])color\s*:\s*(#000000|#000|#ffffff|#fff)\b/gi)) {
          push({
            ruleId: 'R-SYS-16',
            severity: 'major',
            file: rel,
            line: lineOfIndex(css, m.index),
            summary: `Pure black/white text color (${m[1]}) violates DESIGN.md calibrated ink tokens`,
            evidence: m[0].trim(),
            fix: 'Use var(--ls-ink-paper) on paper or var(--ls-ink-stage) on stage.',
          });
        }
      }

      // R-SYS-17: CSS cascade layer discipline for theme stylesheets & zero legacy selectors
      if (/theme(?:\.generated)?\.css$/i.test(basename(fp))) {
        if (!/@layer\s+ls\.theme\b/.test(css)) {
          push({
            ruleId: 'R-SYS-17',
            severity: 'major',
            file: rel,
            line: 1,
            summary: 'Theme stylesheet must wrap token overrides inside `@layer ls.theme`',
            evidence: basename(fp),
            fix: 'Declare `@layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme;` and wrap overrides in `@layer ls.theme { ... }`.',
          });
        }
        for (const imp of css.matchAll(/!important\b/gi)) {
          push({
            ruleId: 'R-SYS-17',
            severity: 'major',
            file: rel,
            line: lineOfIndex(css, imp.index),
            summary: 'Avoid `!important` inside `@layer ls.theme` stylesheet — rely on cascade layer order',
            evidence: '!important',
            fix: 'Remove !important; @layer ls.theme already outranks ls.tokens/ls.base/ls.player/ls.kit.',
          });
        }
      }
    }

    // ── HTML Rules ──
    if (ext === '.html') {
      const htmlNoScripts = raw.replace(/<script\b[\s\S]*?<\/script>/gi, (m) => m.replace(/[^\n]/g, ' '));
      const inlineStyles = [...htmlNoScripts.matchAll(/\sstyle=(["'])([\s\S]*?)\1/gi)];
      const maxInline = Number(g.maxInlineStyles ?? 4);

      // R-SYS-07: Dynamic inline style cap from DESIGN.md contract
      if (inlineStyles.length > maxInline) {
        push({
          ruleId: 'R-SYS-07',
          severity: 'major',
          file: rel,
          line: lineOfIndex(htmlNoScripts, inlineStyles[maxInline].index),
          summary: `Too many authored inline style= attributes (${inlineStyles.length}; active DESIGN.md maxInlineStyles=${maxInline})`,
          evidence: inlineStyles.slice(0, 5).map((x) => x[0].trim().slice(0, 50)).join(' | '),
          fix: 'Move inline styles into semantic `.ls-*` stylesheet classes.',
        });
      }
      for (const sm of inlineStyles) {
        if (/(#[0-9a-fA-F]{3,8}|rgba?\()/i.test(sm[2])) {
          push({
            ruleId: 'R-SYS-07',
            severity: 'major',
            file: rel,
            line: lineOfIndex(htmlNoScripts, sm.index),
            summary: 'Raw hex/rgba color inside HTML inline style=',
            evidence: sm[0].trim(),
            fix: 'Use `--ls-*` CSS custom properties inside a stylesheet class.',
          });
        }
      }

      // R-SYS-23: Dynamic eyebrow prohibition governed by contract.guardrails.allowEyebrows
      if (g.allowEyebrows === false) {
        for (const em of htmlNoScripts.matchAll(/<([a-z0-9]+)\b[^>]*class=["']([^"']*\b(?:eyebrow|kicker|ls-eyebrow|ls-kicker)\b[^"']*)["'][^>]*>/gi)) {
          const cls = em[2];
          if (/\bls-(?:hub-kicker|eq-tier-kicker|rubric-kicker|method-num)\b/.test(cls)) continue;
          push({
            ruleId: 'R-SYS-23',
            severity: 'major',
            file: rel,
            line: lineOfIndex(htmlNoScripts, em.index),
            summary: `Decorative eyebrow/kicker element violates active DESIGN.md (allowEyebrows: false)`,
            evidence: em[0].slice(0, 120),
            fix: 'Remove decorative eyebrow element or set allowEyebrows: true in DESIGN.md.',
          });
        }
      }

      // R-SYS-06: Static nested box check governed by contract.guardrails.allowNestedBoxes
      if (g.allowNestedBoxes === false) {
        const nestedBoxRe = /<div\b[^>]*class=["'][^"']*\bls-(?:card|panel|box)\b[^"']*["'][^>]*>[\s\S]{0,600}<div\b[^>]*class=["'][^"']*\bls-(?:card|panel|box)\b[^"']*["'][^>]*>/gi;
        for (const nm of htmlNoScripts.matchAll(nestedBoxRe)) {
          push({
            ruleId: 'R-SYS-06',
            severity: 'major',
            file: rel,
            line: lineOfIndex(htmlNoScripts, nm.index),
            summary: 'Nested bordered container detected — active DESIGN.md sets allowNestedBoxes: false',
            evidence: nm[0].slice(0, 120).replace(/\s+/g, ' '),
            fix: 'Flatten to one container level and separate sub-items with 1px hairlines (var(--ls-ink-rule)).',
          });
        }
      }

      // R-SYS-07: Emoji ban in learner HTML
      const learnerHtml = stripHtmlNonLearner(raw);
      const allowedSymbols = new Set(['©', '®', '™', '↔', '↕', '↖', '↗', '↘', '↙', '▶', '◀', '▸', '▾', '◼', '◻', '▪', '▫', '☀', '★', '☆']);
      for (const em of learnerHtml.matchAll(/[\p{Extended_Pictographic}]/gu)) {
        if (allowedSymbols.has(em[0]) || em[0].codePointAt(0) < 0x2600) continue;
        push({
          ruleId: 'R-SYS-07',
          severity: 'major',
          file: rel,
          line: lineOfIndex(learnerHtml, em.index),
          summary: `Emoji character "${em[0]}" banned in instructional UI/prose`,
          evidence: em[0],
          fix: 'Replace emoji with plain text, hairline ticks, or typographic symbols.',
        });
      }

      // R-SYS-20: Privacy-first YouTube facade rule
      for (const yt of raw.matchAll(/<iframe\b[^>]*src=["'][^"']*youtube\.com\/embed/gi)) {
        push({
          ruleId: 'R-SYS-20',
          severity: 'major',
          file: rel,
          line: lineOfIndex(raw, yt.index),
          summary: 'Direct youtube.com/embed <iframe> violates privacy-first click-to-load facade rule',
          evidence: yt[0].slice(0, 120),
          fix: 'Use LS-A2 click-to-load poster facade mounting https://www.youtube-nocookie.com/embed/<id> only on click.',
        });
      }

      // R-WRT-02: Banned AI filler words in visible learner text
      const plainText = learnerHtml.replace(/<[^>]+>/g, ' ');
      for (const bw of plainText.matchAll(/\b(delve|delving|crucial|crucially|seamless|seamlessly|elevate|elevating|effortless|effortlessly|masterpiece|journey|testament|tapestry|game-changer|dive into|ever-evolving|razor-sharp)\b/gi)) {
        const ctx = plainText.slice(Math.max(0, bw.index - 45), bw.index + 45).replace(/\s+/g, ' ');
        if (/zero AI filler|banned|never/i.test(ctx)) continue;
        push({
          ruleId: 'R-WRT-02',
          severity: 'major',
          file: rel,
          line: lineOfIndex(plainText, bw.index),
          summary: `Banned AI filler word "${bw[0]}" in learner copy`,
          evidence: ctx.trim(),
          fix: `Replace "${bw[0]}" with plain literal instructional prose.`,
        });
      }

      // R-IMG-06: Click-only sparkle law (.ls-sparkle-tip / .ls-sparkle-pop-x)
      for (const sp of raw.matchAll(/\b(ls-sparkle-tip|ls-sparkle-pop-x)\b/g)) {
        const ctx = raw.slice(Math.max(0, sp.index - 35), sp.index + 45).replace(/\s+/g, ' ');
        if (/zero|0|never|no\s+internal/i.test(ctx)) continue;
        push({
          ruleId: 'R-IMG-06',
          severity: 'major',
          file: rel,
          line: lineOfIndex(raw, sp.index),
          summary: `Banned sparkle markup "${sp[1]}" violates click-only sparkle law (R-IMG-06)`,
          evidence: ctx.trim(),
          fix: 'Remove .ls-sparkle-tip hover tooltips and redundant .ls-sparkle-pop-x close button.',
        });
      }

      // R-SYS-15: Uppercased physical SI units in visible HTML
      for (const um of plainText.matchAll(/\b\d+(?:\.\d+)?\s*(?:MM|NM|KHZ|MHZ|DB)\b/g)) {
        const ctx = plainText.slice(Math.max(0, um.index - 30), um.index + 30).replace(/\s+/g, ' ');
        if (/never|not\b/i.test(ctx)) continue;
        push({
          ruleId: 'R-SYS-15',
          severity: 'major',
          file: rel,
          line: lineOfIndex(plainText, um.index),
          summary: `Uppercased SI unit "${um[0]}" breaches exact scientific casing`,
          evidence: ctx.trim(),
          fix: 'Preserve exact SI casing (mm, nm, kHz, MHz, dB) and wrap in .ls-unit inside uppercase rebates.',
        });
      }
    }

    // ── JS / SVG Engine Rules ──
    if (ext === '.js' || ext === '.mjs') {
      const isEngravingCore = basename(fp) === 'engraving-kit.js';

      // R-DIAG-IMG-01: Ban alphanumeric ABCD / 1234 diagram border zone letters
      for (const zm of raw.matchAll(/\b(?:hZones|vZones)\s*=\s*\[\s*['"][A-D1-4]['"]/g)) {
        push({
          ruleId: 'R-DIAG-IMG-01',
          severity: 'major',
          file: rel,
          line: lineOfIndex(raw, zm.index),
          summary: 'Retired alphanumeric ABCD/1234 diagram border letters detected',
          evidence: zm[0],
          fix: 'Use engraved 45° diagonal hatch double-rule borders with mitered corners.',
        });
      }

      // R-IMG-06: Click-only sparkle law in JS renderers
      for (const sp of raw.matchAll(/class=["'][^"']*\b(ls-sparkle-tip|ls-sparkle-pop-x)\b/g)) {
        push({
          ruleId: 'R-IMG-06',
          severity: 'major',
          file: rel,
          line: lineOfIndex(raw, sp.index),
          summary: `Banned sparkle element "${sp[1]}" in JS renderer (R-IMG-06)`,
          evidence: sp[0],
          fix: 'Sparkles must be click-only with zero hover tooltips and zero redundant popover close X.',
        });
      }

      // R-SYS-14: Zero bottom-right title cartouche boxes (`dwgNo: '...'`)
      if (!isEngravingCore) {
        for (const dm of raw.matchAll(/\bdwgNo\s*:\s*(['"`])[^'"`]+\1/g)) {
          push({
            ruleId: 'R-SYS-14',
            severity: 'major',
            file: rel,
            line: lineOfIndex(raw, dm.index),
            summary: 'Bottom-right title cartouche box (dwgNo) prohibited by R-SYS-14',
            evidence: dm[0],
            fix: 'Place plate ID, title, and telemetry in top header/rebate bar.',
          });
        }
      }

      // R-SYS-20: Non-nocookie YouTube embed in JS
      for (const yt of raw.matchAll(/https?:\/\/(?:www\.)?youtube\.com\/embed/gi)) {
        push({
          ruleId: 'R-SYS-20',
          severity: 'major',
          file: rel,
          line: lineOfIndex(raw, yt.index),
          summary: 'Non-privacy youtube.com/embed URL found in JS',
          evidence: yt[0],
          fix: 'Use https://www.youtube-nocookie.com/embed/<id>.',
        });
      }
    }
  }

  return {
    themeName: contract.themeName || 'default',
    guardrails: g,
    findings,
  };
}

/**
 * Minimal self-contained Chrome DevTools Protocol (CDP) client for live URL auditing.
 */
async function openCdpPage(url, { width = 1440, height = 960 } = {}) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) return null;

  const userDataDir = mkdtempSync(join(tmpdir(), 'ls-cdp-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(chromeBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    `--window-size=${width},${height}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let wsUrl = null;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && !wsUrl) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const targets = await r.json();
        const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (pageTarget) wsUrl = pageTarget.webSocketDebuggerUrl;
      }
    } catch {
      // Chrome is still starting
    }
    if (!wsUrl) await new Promise((r) => setTimeout(r, 150));
  }

  if (!wsUrl) {
    proc.kill('SIGKILL');
    rmSync(userDataDir, { recursive: true, force: true });
    throw new Error('Timed out waiting for headless Chrome DevTools endpoint.');
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message || 'CDP error'));
      else res(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params);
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
    if (r?.exceptionDetails) throw new Error(r.exceptionDetails.text || 'Evaluation failed');
    return r?.result?.value;
  };
  const close = async () => {
    try { ws.close(); } catch { /* already closed */ }
    proc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 120));
    rmSync(userDataDir, { recursive: true, force: true });
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  if (url && url !== 'about:blank') {
    await send('Page.navigate', { url });
  }

  return { send, on, evaluate, close };
}

/**
 * Audit a live URL in headless Chrome against the active `design-contract.json`.
 */
export async function auditLiveUrl(url, opts = {}) {
  const contract = loadDesignContract(opts);
  const g = contract.guardrails;
  const page = await openCdpPage('about:blank', { width: 1440, height: 960 });
  if (!page) {
    return {
      skipped: true,
      reason: 'Chrome/Chromium binary not found (set CHROME_BIN to enable live auditing)',
      findings: [],
    };
  }

  const findings = [];
  const push = (f) => findings.push({ id: `live-${findings.length + 1}`, ...f });
  const runtimeErrors = [];
  const failedNet = [];

  try {
    page.on('Runtime.exceptionThrown', (e) => runtimeErrors.push(e.exceptionDetails?.text || 'Runtime exception'));
    page.on('Network.responseReceived', (e) => {
      if (e.response?.status >= 400 && !/favicon/i.test(e.response.url || '')) {
        failedNet.push(`${e.response.status} ${e.response.url}`);
      }
    });

    await page.send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 2000));

    const desktop = await page.evaluate(`(async () => {
      const minFontPx = ${Number(g.minFontPx ?? 12)};
      const allowEyebrows = ${Boolean(g.allowEyebrows)};
      const fonts = [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family))];
      const horizOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
      const imgs = [...document.querySelectorAll('img')].filter((im) => {
        const r = im.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(im).visibility !== 'hidden';
      }).map((im) => ({
        src: im.getAttribute('src') || '',
        alt: (im.getAttribute('alt') || '').trim(),
        decorative: im.getAttribute('aria-hidden') === 'true' || im.getAttribute('role') === 'presentation',
        lazy: im.getAttribute('loading') === 'lazy',
        complete: im.complete,
        w: im.naturalWidth,
      }));
      const brokenImgs = imgs.filter((x) => x.complete && !x.lazy && x.w === 0);
      const shortAlts = imgs.filter((x) => !x.decorative && x.alt.length < 10);

      const cartoucheCount = document.querySelectorAll('.ls-plate-card .eng-cartouche, .ls-chart-card .eng-cartouche, .ls-folio-plate .eng-cartouche').length;
      const bannedSparkleEls = document.querySelectorAll('.ls-sparkle-tip, .ls-sparkle-pop-x').length;
      const croppedPlates = [...document.querySelectorAll('.ls-ip-img')]
        .filter((im) => getComputedStyle(im).objectFit !== 'contain')
        .map((im) => im.getAttribute('src') || 'img');

      const badEyebrows = [];
      if (!allowEyebrows) {
        for (const h of document.querySelectorAll('h1, h2, h3, h4')) {
          const hr = h.getBoundingClientRect();
          if (hr.width === 0 || hr.height === 0) continue;
          const prev = h.previousElementSibling;
          if (!prev) continue;
          const clsList = [...(prev.classList || [])];
          if (clsList.some((c) => /(?:^|-)eyebrow\\b|(?:^|-)kicker\\b/i.test(c))) {
            badEyebrows.push({ cls: clsList.join('.'), text: (prev.textContent || '').trim().slice(0, 60) });
          }
        }
      }

      const tinyTextCount = [...document.querySelectorAll('p, li, td, th, button, label, span')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && (el.textContent || '').trim().length > 2 && parseFloat(getComputedStyle(el).fontSize) < minFontPx - 0.5;
        }).length;

      return {
        fonts,
        horizOverflow,
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        imgCount: imgs.length,
        brokenImgs,
        shortAlts,
        cartoucheCount,
        bannedSparkleEls,
        croppedPlates,
        badEyebrows,
        tinyTextCount,
      };
    })()`);

    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await new Promise((r) => setTimeout(r, 350));
    const mobile = await page.evaluate(`({
      horizOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    })`);

    if (runtimeErrors.length) {
      push({ ruleId: 'R-INT-05', severity: 'blocker', file: url, line: 0, summary: `${runtimeErrors.length} JS runtime error(s)`, evidence: runtimeErrors.slice(0, 3).join('; '), fix: 'Fix uncaught runtime exceptions.' });
    }
    if (failedNet.length) {
      push({ ruleId: 'R-INT-05', severity: 'blocker', file: url, line: 0, summary: `${failedNet.length} failed HTTP request(s)`, evidence: failedNet.slice(0, 3).join('; '), fix: 'Fix broken asset or module URLs.' });
    }
    if (desktop.horizOverflow) {
      push({ ruleId: 'R-SYS-01', severity: 'major', file: url, line: 0, summary: `Desktop horizontal overflow (${desktop.scrollW}px > ${desktop.innerW}px)`, evidence: `${desktop.scrollW}/${desktop.innerW}`, fix: 'Eliminate horizontal overflow at 1440px.' });
    }
    if (mobile.horizOverflow) {
      push({ ruleId: 'R-SYS-01', severity: 'major', file: url, line: 0, summary: `Mobile 390px horizontal overflow (${mobile.scrollW}px > ${mobile.innerW}px)`, evidence: `${mobile.scrollW}/${mobile.innerW}`, fix: 'Ensure responsive mobile wrapping at 390px.' });
    }
    if (desktop.tinyTextCount > 0) {
      push({ ruleId: 'R-SYS-05', severity: 'major', file: url, line: 0, summary: `${desktop.tinyTextCount} visible text element(s) render below DESIGN.md minFontPx (${g.minFontPx}px)`, evidence: `tinyTextCount=${desktop.tinyTextCount}`, fix: `Raise computed font-size to >= ${g.minFontPx}px.` });
    }
    for (const bi of desktop.brokenImgs) {
      push({ ruleId: 'R-IMG-01', severity: 'blocker', file: url, line: 0, summary: `Broken image (naturalWidth=0): ${bi.src}`, evidence: bi.src, fix: 'Fix image asset path.' });
    }
    for (const sa of desktop.shortAlts) {
      push({ ruleId: 'R-IMG-01', severity: 'major', file: url, line: 0, summary: `Missing/short alt text on ${sa.src}`, evidence: `alt="${sa.alt}"`, fix: 'Provide descriptive alt text (>=10 chars).' });
    }
    if (desktop.cartoucheCount > 0) {
      push({ ruleId: 'R-SYS-14', severity: 'major', file: url, line: 0, summary: `${desktop.cartoucheCount} prohibited bottom-right .eng-cartouche box(es) rendered`, evidence: `cartoucheCount=${desktop.cartoucheCount}`, fix: 'Remove dwgNo cartouche boxes.' });
    }
    if (desktop.bannedSparkleEls > 0) {
      push({ ruleId: 'R-IMG-06', severity: 'major', file: url, line: 0, summary: `${desktop.bannedSparkleEls} prohibited sparkle tooltip/close elements rendered`, evidence: `bannedSparkleEls=${desktop.bannedSparkleEls}`, fix: 'Remove .ls-sparkle-tip and .ls-sparkle-pop-x.' });
    }
    for (const cp of desktop.croppedPlates) {
      push({ ruleId: 'R-IMG-05', severity: 'major', file: url, line: 0, summary: `Cropped interactive plate (${cp}): .ls-ip-img must use object-fit: contain`, evidence: cp, fix: 'Set object-fit: contain on .ls-ip-img.' });
    }
    for (const eb of desktop.badEyebrows) {
      push({ ruleId: 'R-SYS-23', severity: 'major', file: url, line: 0, summary: `Decorative eyebrow "${eb.text}" violates DESIGN.md (allowEyebrows: false)`, evidence: eb.cls, fix: 'Remove decorative eyebrow.' });
    }

    return { skipped: false, desktop, mobile, findings };
  } finally {
    await page.close();
  }
}

function parseCliArgs(argv) {
  const opts = {
    files: [],
    contractPath: null,
    designMdPath: null,
    url: null,
    outPath: null,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--contract' && argv[i + 1]) opts.contractPath = argv[++i];
    else if (arg === '--design-md' && argv[i + 1]) opts.designMdPath = argv[++i];
    else if (arg === '--url' && argv[i + 1]) opts.url = argv[++i];
    else if (arg === '--out' && argv[i + 1]) opts.outPath = argv[++i];
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`);
    else opts.files.push(arg);
  }
  return opts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    try {
      const opts = parseCliArgs(process.argv.slice(2));
      if (opts.help || (opts.files.length === 0 && !opts.url)) {
        console.log('Usage: node packages/scripts/lint/design-audit.mjs <files...> [--contract design-contract.json] [--design-md DESIGN.md] [--url http://...] [--json] [--out report.json]');
        process.exit(opts.help ? 0 : 1);
      }

      const staticRes = await auditDesignFiles(opts.files, {
        contractPath: opts.contractPath,
        designMdPath: opts.designMdPath,
      });
      const liveRes = opts.url
        ? await auditLiveUrl(opts.url, { contractPath: opts.contractPath, designMdPath: opts.designMdPath })
        : { skipped: true, findings: [] };

      const findings = [...staticRes.findings, ...liveRes.findings];
      const counts = {
        blockers: findings.filter((f) => f.severity === 'blocker').length,
        majors: findings.filter((f) => f.severity === 'major').length,
        minors: findings.filter((f) => f.severity === 'minor').length,
      };
      const verdict = counts.blockers === 0 && counts.majors === 0 ? 'PASS' : 'FAIL';
      const report = {
        verdict,
        themeName: staticRes.themeName,
        guardrails: staticRes.guardrails,
        checkedAt: new Date().toISOString(),
        files: opts.files.map((f) => resolve(f)),
        url: opts.url || null,
        counts,
        live: liveRes.skipped ? { skipped: true, reason: liveRes.reason || null } : { desktop: liveRes.desktop, mobile: liveRes.mobile },
        findings,
      };

      if (opts.outPath) writeFileSync(resolve(opts.outPath), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

      if (opts.json) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(`Lesson Studio Design Audit [${staticRes.themeName}]: ${verdict} (blockers: ${counts.blockers}, majors: ${counts.majors}, minors: ${counts.minors})`);
        for (const f of findings) {
          const loc = f.line ? `${f.file}:${f.line}` : f.file;
          console.log(`  [${f.severity.toUpperCase()}] (${f.ruleId}) ${loc} — ${f.summary}`);
          if (f.evidence) console.log(`    Evidence: ${f.evidence}`);
          if (f.fix) console.log(`    Fix: ${f.fix}`);
        }
      }
      process.exit(verdict === 'PASS' ? 0 : 1);
    } catch (err) {
      console.error(`ERROR [design-audit]: ${err.message}`);
      process.exit(1);
    }
  })();
}
