#!/usr/bin/env node
/**
 * Lesson Studio · Pass 0 Pre-Flight Outline Audit CLI (outline-audit.mjs)
 *
 * Validates `<lessonsDir>/<ID>/outline.json` (`outline-v2` / `outline-v3`) before Pass 1
 * research begins, optionally verifying DAG prerequisite/leadsTo symmetry against a
 * generic `curriculum.json` ledger.
 *
 * Usage:
 *   node packages/scripts/lint/outline-audit.mjs <ID | path/to/outline.json> [--ledger curriculum.json]
 *   node packages/scripts/lint/outline-audit.mjs --all [--lessons-dir content/lessons] [--ledger curriculum.json]
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractLessonsFromLedger } from '../lesson-plan.mjs';

const UK_SPELLING_RE = /\b(colour|colours|grey|centre|centres|behaviour|millimetre|millimetres|metre|metres|analyse|catalogue|programme|realise|minimise|maximise|optimise|organise|recognise|focussed|labelled|modelling|travelled)\b/gi;
const WEAK_VERB_RE = /^(understand|learn|know|appreciate|be aware|familiarize|familiarise)\b/i;
const VALID_SCHEMA_VERSIONS = new Set(['outline-v2', 'outline-v3', 'outline-v4']);

/**
 * Audit a parsed outline.json object.
 */
export function auditOutline(outline, {
  id = '',
  ledgerRecord = null,
  spelling = 'us',
} = {}) {
  const blockers = [];
  const warnings = [];
  const resolvedId = id || outline?.id || 'unknown';

  if (!outline || typeof outline !== 'object') {
    return { id: resolvedId, pass: false, blockers: ['Outline must be a JSON object'], warnings, meta: {} };
  }

  if (!VALID_SCHEMA_VERSIONS.has(outline.schemaVersion)) {
    blockers.push(`Expected schemaVersion one of ${[...VALID_SCHEMA_VERSIONS].join(', ')}, got "${outline.schemaVersion ?? ''}"`);
  }

  if (!String(outline.title || '').trim() || !String(outline.whyItMatters || '').trim()) {
    blockers.push('Missing required "title" or "whyItMatters"');
  }

  if (!Array.isArray(outline.learningOutcomes) || outline.learningOutcomes.length < 2) {
    blockers.push(`Need >= 2 learningOutcomes, found ${outline.learningOutcomes?.length || 0}`);
  } else {
    for (const out of outline.learningOutcomes) {
      const clean = String(out || '').trim();
      if (!clean) {
        blockers.push('Empty string entry in learningOutcomes[]');
      } else if (WEAK_VERB_RE.test(clean)) {
        blockers.push(`Outcome starts with non-observable verb (R-TPL-02): "${clean.slice(0, 60)}"`);
      }
    }
  }

  if (!Array.isArray(outline.knowledgeTypes) || outline.knowledgeTypes.length === 0) {
    blockers.push('Missing non-empty knowledgeTypes[] (R-PED-08)');
  }

  // Optional DAG symmetry check against curriculum ledger
  if (ledgerRecord) {
    const ledPre = new Set(ledgerRecord.prerequisites || []);
    const oPre = new Set(outline.prerequisites || []);
    if (ledPre.size !== oPre.size || [...ledPre].some((x) => !oPre.has(x))) {
      blockers.push(`Prerequisites mismatch curriculum ledger: outline=[${[...oPre]}] vs ledger=[${[...ledPre]}]`);
    }
    const ledNext = new Set(ledgerRecord.leadsTo || ledgerRecord.leads_to || []);
    const oNext = new Set(outline.leadsTo || []);
    if (ledNext.size !== oNext.size || [...ledNext].some((x) => !oNext.has(x))) {
      blockers.push(`leadsTo mismatch curriculum ledger: outline=[${[...oNext]}] vs ledger=[${[...ledNext]}]`);
    }
  }

  // Spelling consistency check (R-WRT-05)
  if (spelling === 'us') {
    const textBlob = JSON.stringify({
      title: outline.title,
      whyItMatters: outline.whyItMatters,
      learningOutcomes: outline.learningOutcomes,
      teachingNotes: outline.teachingNotes,
    });
    const ukHits = [...new Set((textBlob.match(UK_SPELLING_RE) || []).map((w) => w.toLowerCase()))];
    if (ukHits.length) {
      warnings.push(`Residual British spellings (R-WRT-05): ${ukHits.join(', ')}`);
    }
  }

  if (outline.soloLearnerAudit?.needsSoloAdaptation) {
    const flags = Array.isArray(outline.soloLearnerAudit.flags) ? outline.soloLearnerAudit.flags.join(', ') : 'flagged';
    warnings.push(`Classroom assumption flagged (${flags}) — apply soloAdaptationNote in Pass 2/3`);
  }

  if (Array.isArray(outline.toAcquire) && outline.toAcquire.length > 0) {
    warnings.push(`${outline.toAcquire.length} "toAcquire" reference(s) — supplement with open public HTTPS / cleared sources in Pass 1`);
  }

  return {
    id: resolvedId,
    pass: blockers.length === 0,
    blockers,
    warnings,
    meta: {
      title: outline.title || '',
      depth: outline.depth ?? null,
      knowledgeTypes: outline.knowledgeTypes || [],
      parts: outline.recommendedDeckParts ?? 1,
      diagrams: outline.visualMediumPlan?.plannedDiagrams?.length || outline.visualMediumPlan?.matchedDiagrams?.length || 0,
    },
  };
}

/**
 * Load and audit an outline.json file on disk.
 */
export function auditOutlineFile(filePath, opts = {}) {
  const resolved = resolve(filePath);
  const id = opts.id || basename(dirname(resolved));
  if (!existsSync(resolved)) {
    return { id, pass: false, blockers: [`Missing ${resolved}`], warnings: [], meta: {} };
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(resolved, 'utf8'));
  } catch (err) {
    return { id, pass: false, blockers: [`Invalid JSON in ${resolved}: ${err.message}`], warnings: [], meta: {} };
  }
  return auditOutline(parsed, { ...opts, id: parsed.id || id });
}

function parseCliArgs(argv) {
  const opts = {
    all: false,
    lessonsDir: resolve(process.cwd(), 'content/lessons'),
    ledgerPath: null,
    targets: [],
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all') opts.all = true;
    else if (arg === '--lessons-dir' && argv[i + 1]) opts.lessonsDir = resolve(argv[++i]);
    else if (arg === '--ledger' && argv[i + 1]) opts.ledgerPath = resolve(argv[++i]);
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`);
    else opts.targets.push(arg);
  }
  return opts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help || (!opts.all && opts.targets.length === 0)) {
      console.log('Usage: node packages/scripts/lint/outline-audit.mjs (<ID | path/to/outline.json> | --all) [--lessons-dir content/lessons] [--ledger curriculum.json] [--json]');
      process.exit(opts.help ? 0 : 1);
    }

    let ledgerMap = new Map();
    if (opts.ledgerPath && existsSync(opts.ledgerPath)) {
      ledgerMap = extractLessonsFromLedger(JSON.parse(readFileSync(opts.ledgerPath, 'utf8')));
    }

    const items = opts.all
      ? (existsSync(opts.lessonsDir)
          ? readdirSync(opts.lessonsDir)
              .filter((d) => existsSync(resolve(opts.lessonsDir, d, 'outline.json')))
              .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
              .map((id) => ({ id, path: resolve(opts.lessonsDir, id, 'outline.json') }))
          : [])
      : opts.targets.map((t) => {
          const looksLikePath = /[\\/]/.test(t) || /\.json$/i.test(t);
          const p = looksLikePath ? resolve(t) : resolve(opts.lessonsDir, t, 'outline.json');
          return { id: looksLikePath ? basename(dirname(p)) : t, path: p };
        });

    const results = items.map((item) =>
      auditOutlineFile(item.path, { id: item.id, ledgerRecord: ledgerMap.get(item.id) || null })
    );

    const failCount = results.filter((r) => !r.pass).length;
    if (opts.json) {
      console.log(JSON.stringify({ total: results.length, passed: results.length - failCount, failed: failCount, results }, null, 2));
    } else {
      for (const r of results) {
        const status = r.pass ? 'PASS' : 'FAIL';
        console.log(`[${status}] ${r.id} · ${r.meta?.title || ''} (parts=${r.meta?.parts ?? '?'}, types=${(r.meta?.knowledgeTypes || []).join('+')}, diagrams=${r.meta?.diagrams ?? 0})`);
        for (const b of r.blockers) console.log(`   BLOCKER: ${b}`);
        for (const w of r.warnings) console.log(`   WARN:    ${w}`);
      }
      console.log(`\nOutline Audit Summary: ${results.length - failCount}/${results.length} PASS`);
    }
    process.exit(failCount > 0 ? 1 : 0);
  } catch (err) {
    console.error(`ERROR [outline-audit]: ${err.message}`);
    process.exit(1);
  }
}
