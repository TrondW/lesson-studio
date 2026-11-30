#!/usr/bin/env node
/**
 * Lesson Studio · Unified Tier-1 Lesson Evaluation Runner & Aggregator (lesson-eval.mjs)
 *
 * Orchestrates deterministic linters (`spec-lint`, `quiz-lint`, `hw-lint`), optional
 * headless Chrome runners (`lesson-walk`, `lesson-interact`, `lesson-latency`), and
 * multi-critic report aggregation (`parse-critics`), emitting `<out>/eval.json` and
 * `<out>/eval-history.json` driven by `domain.config.json`.
 *
 * Usage:
 *   node packages/scripts/eval/lesson-eval.mjs <ID | path/to/spec.json>
 *     [--config domain.config.json] [--lessons-dir content/lessons] [--site-dir site]
 *     [--url http://127.0.0.1:8745/player.html?lesson=<ID>] [--port 8745]
 *     [--out .eval/lesson-check/<ID>] [--cold]
 *     [--skip-walk] [--skip-interact] [--skip-latency] [--ingest-only] [--strict]
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDomainConfigNode } from '../../domain-adapter/load-config.js';
import { lintSpecFile } from '../lint/spec-lint.mjs';
import { auditLessonSpecQuiz } from '../lint/quiz-lint.mjs';
import { lintHomeworkSpec } from '../lint/hw-lint.mjs';
import { runLessonWalk } from './lesson-walk.mjs';
import { runLessonInteract } from './lesson-interact.mjs';
import { runLessonLatency } from './lesson-latency.mjs';
import { parseCriticHistory } from './parse-critics.mjs';

function readJsonSafe(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.warn(`[lesson-eval] Could not parse ${filePath}: ${err.message}`);
    return null;
  }
}

function walkIssueToRule(iss) {
  switch (iss.kind) {
    case 'overflow':
    case 'past-frame': return { ruleId: 'R-SYS-01', category: 'layout', severity: 'major' };
    case 'crowding-gap': return { ruleId: 'R-SYS-03', category: 'layout', severity: 'major' };
    case 'text-overlap': return { ruleId: 'R-SYS-04', category: 'layout', severity: 'major' };
    case 'small-text': return { ruleId: 'R-SYS-05', category: 'styleguide', severity: 'major' };
    case 'nested-box': return { ruleId: 'R-SYS-06', category: 'styleguide', severity: 'major' };
    case 'cropped-plate': return { ruleId: 'R-IMG-05', category: 'provenance', severity: 'major' };
    case 'sparkle-hover-text':
    case 'sparkle-redundant-x': return { ruleId: 'R-IMG-06', category: 'interactivity', severity: 'major' };
    case 'katex-error': return { ruleId: 'R-WRT-08', category: 'template', severity: 'blocker' };
    case 'img-broken': return { ruleId: 'R-IMG-01', category: 'provenance', severity: 'blocker' };
    case 'img-no-alt': return { ruleId: 'R-IMG-01', category: 'styleguide', severity: 'major' };
    case 'template': return { ruleId: 'R-TPL-01', category: 'template', severity: 'major' };
    default: return { ruleId: 'R-SYS-01', category: 'layout', severity: 'minor' };
  }
}

function buildCategories(findings, interact, latencyWarm, latencyCold) {
  const catNames = ['spec', 'quiz', 'homework', 'layout', 'template', 'styleguide', 'interactivity', 'provenance'];
  const cats = {};
  for (const c of catNames) {
    const items = findings.filter((f) => f.category === c);
    const blockers = items.filter((f) => f.severity === 'blocker').length;
    const majors = items.filter((f) => f.severity === 'major').length;
    const minors = items.filter((f) => f.severity === 'minor').length;
    let status = blockers || majors ? 'FAIL' : minors ? 'WARN' : 'PASS';
    let passed = blockers || majors ? 0 : 1;
    let total = 1;
    if (c === 'interactivity' && interact) {
      passed = interact.passed;
      total = interact.total;
      if (interact.failed > 0) status = 'FAIL';
    }
    cats[c] = { status, blockers, majors, minors, passed, total };
  }

  const latSummary = (lat) => {
    if (!lat) return { status: 'SKIP', blockers: 0, majors: 0, minors: 0, passed: 0, total: 0 };
    const fails = lat.fail || [];
    return {
      status: fails.length ? 'FAIL' : 'PASS',
      blockers: 0,
      majors: fails.length,
      minors: 0,
      passed: fails.length ? 0 : 1,
      total: 1,
      sceneReadyMs: lat.load?.sceneReady ?? null,
      glideP95Ms: Math.max(0, ...(lat.slides || []).map((s) => s.glide?.p95 || 0)),
      failReasons: fails,
    };
  };

  cats.latencyWarm = latSummary(latencyWarm);
  cats.latencyCold = latSummary(latencyCold);
  return cats;
}

export async function runLessonEval(opts = {}) {
  const tStart = Date.now();
  const config = await loadDomainConfigNode(opts.configPath || null, { allowMissing: true });
  const lessonsDir = resolve(opts.lessonsDir || join(process.cwd(), 'content/lessons'));
  const siteDir = resolve(opts.siteDir || join(process.cwd(), 'site'));
  const target = opts.target;
  const looksLikePath = /[\\/]/.test(String(target)) || /\.json$/i.test(String(target));
  const specPath = looksLikePath ? resolve(target) : join(lessonsDir, target, 'spec.json');
  const spec = existsSync(specPath) ? JSON.parse(readFileSync(specPath, 'utf8')) : null;
  const slug = spec?.id || (looksLikePath ? basename(dirname(specPath)) : target);
  const outDir = resolve(opts.outDir || join(process.cwd(), '.eval/lesson-check', slug));
  const port = Number(opts.port || 8745);
  const targetUrl = opts.url || `http://127.0.0.1:${port}/player.html?lesson=${encodeURIComponent(slug)}`;

  mkdirSync(outDir, { recursive: true });

  const findings = [];
  const pushFinding = (f) => findings.push({ id: `ev-${findings.length + 1}`, ...f });

  // 1. Static deterministic linters (spec, quiz, homework)
  let specRes = null;
  let quizRes = null;
  let hwRes = null;
  if (spec) {
    specRes = await lintSpecFile(specPath, { id: slug, siteDir, checkAssets: existsSync(siteDir), config });
    for (const b of specRes.blockers) pushFinding({ source: 'spec-lint', ruleId: 'R-SPEC', category: 'spec', severity: 'blocker', slide: 0, summary: b });
    for (const m of specRes.majors) pushFinding({ source: 'spec-lint', ruleId: 'R-SPEC', category: 'spec', severity: 'major', slide: 0, summary: m });
    for (const mi of specRes.minors) pushFinding({ source: 'spec-lint', ruleId: 'R-SPEC', category: 'spec', severity: 'minor', slide: 0, summary: mi });

    if (spec.quiz?.questions?.length) {
      quizRes = auditLessonSpecQuiz(spec, { label: slug });
      for (const b of quizRes.blockers) pushFinding({ source: 'quiz-lint', ruleId: 'R-QZ', category: 'quiz', severity: 'blocker', slide: 0, summary: b });
      for (const m of quizRes.majors) pushFinding({ source: 'quiz-lint', ruleId: 'R-QZ', category: 'quiz', severity: 'major', slide: 0, summary: m });
      for (const mi of quizRes.minors) pushFinding({ source: 'quiz-lint', ruleId: 'R-QZ', category: 'quiz', severity: 'minor', slide: 0, summary: mi });
    }

    if (spec.hub?.assignment?.tasks?.length) {
      hwRes = lintHomeworkSpec(spec, { id: slug, siteDir, checkAssets: existsSync(siteDir) });
      for (const b of hwRes.blockers) pushFinding({ source: 'hw-lint', ruleId: 'R-HUB-03', category: 'homework', severity: 'blocker', slide: 0, summary: b });
      for (const m of hwRes.majors) pushFinding({ source: 'hw-lint', ruleId: 'R-HUB-03', category: 'homework', severity: 'major', slide: 0, summary: m });
      for (const mi of hwRes.minors) pushFinding({ source: 'hw-lint', ruleId: 'R-HUB-03', category: 'homework', severity: 'minor', slide: 0, summary: mi });
    }
  }

  // 2. Optional browser checks (skipped in --ingest-only mode)
  if (!opts.ingestOnly) {
    if (!opts.skipWalk) {
      await runLessonWalk({ target: targetUrl, port, outDir });
    }
    if (!opts.skipInteract) {
      await runLessonInteract({ target: targetUrl, port, outDir });
    }
    if (!opts.skipLatency) {
      await runLessonLatency({ target: targetUrl, port, outDir, outFile: 'latency.json' });
      if (opts.cold) {
        await runLessonLatency({ target: targetUrl, port, outDir, cold: Date.now() % 100000, outFile: 'latency-cold.json' });
      }
    }
  }

  const walk = readJsonSafe(join(outDir, 'walk.json'));
  const interact = readJsonSafe(join(outDir, 'interact.json'));
  const latencyWarm = readJsonSafe(join(outDir, 'latency.json'));
  const latencyCold = readJsonSafe(join(outDir, 'latency-cold.json'));
  const critics = parseCriticHistory(outDir);

  if (walk) {
    for (const s of walk.slides || []) {
      for (const iss of s.issues || []) {
        const meta = walkIssueToRule(iss);
        pushFinding({
          source: 'lesson-walk',
          ruleId: meta.ruleId,
          category: meta.category,
          severity: meta.severity,
          slide: s.slide,
          summary: `${iss.kind}: ${iss.what || iss.el || iss.src || ''}`.trim(),
          evidence: JSON.stringify(iss),
        });
      }
    }
    if ((walk.consoleErrors || []).length) {
      pushFinding({ source: 'lesson-walk', ruleId: 'R-INT-05', category: 'interactivity', severity: 'blocker', slide: 0, summary: `${walk.consoleErrors.length} console errors`, evidence: walk.consoleErrors.join(' | ') });
    }
    if ((walk.failedRequests || []).length) {
      pushFinding({ source: 'lesson-walk', ruleId: 'R-INT-05', category: 'provenance', severity: 'blocker', slide: 0, summary: `${walk.failedRequests.length} failed requests`, evidence: walk.failedRequests.join(' | ') });
    }
  }

  if (interact) {
    for (const ch of interact.checks || []) {
      if (ch.ok) continue;
      pushFinding({ source: 'lesson-interact', ruleId: ch.ruleId || 'R-INT-02', category: 'interactivity', severity: 'major', slide: ch.slide, summary: `${ch.name} failed`, evidence: ch.detail });
    }
  }

  for (const [label, lat] of [['warm', latencyWarm], ['cold', latencyCold]]) {
    if (!lat) continue;
    for (const msg of lat.fail || []) {
      pushFinding({ source: `lesson-latency-${label}`, ruleId: 'R-LAT-01', category: 'latency', severity: 'major', slide: 0, summary: `[${label}] ${msg}`, evidence: msg });
    }
  }

  const categories = buildCategories(findings, interact, latencyWarm, latencyCold);
  const blockers = findings.filter((f) => f.severity === 'blocker').length;
  const majors = findings.filter((f) => f.severity === 'major').length;
  const minors = findings.filter((f) => f.severity === 'minor').length;
  const overallTier1 = blockers === 0 && majors === 0 ? 'PASS' : 'FAIL';
  const latestRoundObj = critics.rounds.at(-1) || null;
  const overallWithCritics = latestRoundObj
    ? (overallTier1 === 'PASS' && latestRoundObj.overall === 'PASS' ? 'PASS' : 'FAIL')
    : 'PENDING';

  const evalDoc = {
    version: 3,
    projectId: config.projectId,
    slug,
    title: spec?.title || slug,
    description: spec?.summary || '',
    url: targetUrl,
    specPath: existsSync(specPath) ? specPath : null,
    evaluatedAt: new Date().toISOString(),
    durationMs: Date.now() - tStart,
    overallTier1,
    overallWithCritics,
    counts: { blockers, majors, minors, total: findings.length },
    categories,
    findings,
    walk,
    interact,
    latencyWarm,
    latencyCold,
    critics,
  };

  writeFileSync(join(outDir, 'eval.json'), `${JSON.stringify(evalDoc, null, 2)}\n`, 'utf8');

  const histPath = join(outDir, 'eval-history.json');
  let history = readJsonSafe(histPath) || [];
  const snapshot = {
    evaluatedAt: evalDoc.evaluatedAt,
    overallTier1,
    overallWithCritics,
    blockers,
    majors,
    minors,
    warmSceneReadyMs: latencyWarm?.load?.sceneReady ?? null,
    coldSceneReadyMs: latencyCold?.load?.sceneReady ?? null,
    warmGlideP95Ms: categories.latencyWarm.glideP95Ms ?? null,
    interactPassed: interact?.passed ?? null,
    interactTotal: interact?.total ?? null,
    latestCriticRound: critics.latestRound,
    latestCriticOverall: latestRoundObj?.overall ?? null,
  };
  if (opts.ingestOnly && history.length > 0) history[history.length - 1] = { ...history[history.length - 1], ...snapshot };
  else history.push(snapshot);
  if (history.length > 50) history = history.slice(-50);
  writeFileSync(histPath, `${JSON.stringify(history, null, 2)}\n`, 'utf8');

  return { evalDoc, outDir };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    try {
      const args = process.argv.slice(2);
      if (args.includes('--help') || args.includes('-h') || !args.length) {
        console.log('Usage: node packages/scripts/eval/lesson-eval.mjs <ID | spec.json> [--config domain.config.json] [--port 8745] [--out dir] [--ingest-only] [--skip-walk] [--skip-interact] [--skip-latency] [--cold] [--strict]');
        process.exit(args.includes('--help') ? 0 : 1);
      }
      const has = (k) => args.includes(`--${k}`);
      const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
      const target = args.find((a, idx) => !a.startsWith('--') && !(idx > 0 && args[idx - 1].startsWith('--')));
      if (!target) throw new Error('Missing lesson ID or spec.json path.');

      const { evalDoc, outDir } = await runLessonEval({
        target,
        configPath: opt('config'),
        lessonsDir: opt('lessons-dir'),
        siteDir: opt('site-dir'),
        url: opt('url'),
        port: Number(opt('port', 8745)),
        outDir: opt('out'),
        cold: has('cold'),
        skipWalk: has('skip-walk'),
        skipInteract: has('skip-interact'),
        skipLatency: has('skip-latency'),
        ingestOnly: has('ingest-only'),
      });

      console.log(`\n=== Lesson Studio Tier-1 Eval Summary: ${evalDoc.slug} ===`);
      console.log(`Overall Tier-1: ${evalDoc.overallTier1} (blockers: ${evalDoc.counts.blockers}, majors: ${evalDoc.counts.majors}, minors: ${evalDoc.counts.minors})`);
      for (const [k, v] of Object.entries(evalDoc.categories)) {
        console.log(`  ${k.padEnd(14)} ${v.status.padEnd(4)}  B=${v.blockers} M=${v.majors} m=${v.minors}`);
      }
      console.log(`eval.json written to ${outDir}`);
      if (has('strict') && evalDoc.overallTier1 !== 'PASS') process.exit(1);
    } catch (err) {
      console.error(`ERROR [lesson-eval]: ${err.message}`);
      process.exit(1);
    }
  })();
}
