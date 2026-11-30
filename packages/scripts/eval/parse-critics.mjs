#!/usr/bin/env node
/**
 * Lesson Studio · Multi-Critic Report Aggregator & History Parser (parse-critics.mjs)
 *
 * Parses structured (`critic-*-rN.json`, `critics-rN.json`) and markdown
 * (`CRITIQUE*.md`, `critic-*.md`) evaluation reports across the 10 canonical
 * Lesson Studio critics (plus any domain specialist critics).
 *
 * Usage:
 *   node packages/scripts/eval/parse-critics.mjs <eval-dir> [--json]
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CANONICAL_CRITICS = Object.freeze([
  'design-critic',
  'fact-critic',
  'pedagogy-critic',
  'learning-critic',
  'curriculum-continuity-critic',
  'visual-critic',
  'interactivity-auditor',
  'latency-critic',
  'styleguide-critic',
  'writing-critic',
]);

const SHORT_TO_CANONICAL = {
  design: 'design-critic',
  'design-critic': 'design-critic',
  'ls-design-critic': 'design-critic',
  fact: 'fact-critic',
  'fact-critic': 'fact-critic',
  'ls-fact-critic': 'fact-critic',
  pedagogy: 'pedagogy-critic',
  'pedagogy-critic': 'pedagogy-critic',
  'ls-pedagogy-critic': 'pedagogy-critic',
  learning: 'learning-critic',
  'learning-critic': 'learning-critic',
  'ls-learning-critic': 'learning-critic',
  continuity: 'curriculum-continuity-critic',
  'curriculum-continuity': 'curriculum-continuity-critic',
  'curriculum-continuity-critic': 'curriculum-continuity-critic',
  'ls-curriculum-continuity-critic': 'curriculum-continuity-critic',
  visual: 'visual-critic',
  'visual-critic': 'visual-critic',
  'ls-visual-critic': 'visual-critic',
  interactivity: 'interactivity-auditor',
  'interactivity-auditor': 'interactivity-auditor',
  'ls-interactivity-auditor': 'interactivity-auditor',
  latency: 'latency-critic',
  'latency-critic': 'latency-critic',
  'ls-latency-critic': 'latency-critic',
  styleguide: 'styleguide-critic',
  'styleguide-critic': 'styleguide-critic',
  'ls-styleguide-critic': 'styleguide-critic',
  writing: 'writing-critic',
  'writing-critic': 'writing-critic',
  'ls-writing-critic': 'writing-critic',
};

export function normalizeCriticName(raw) {
  const clean = String(raw || '')
    .toLowerCase()
    .replace(/\(new\)/g, '')
    .replace(/[`*]/g, '')
    .trim();
  return SHORT_TO_CANONICAL[clean] || clean;
}

function parseBulletSection(md, headingRe) {
  const lines = md.split(/\r?\n/);
  const items = [];
  let inSec = false;
  for (const line of lines) {
    if (/^##\s+/.test(line)) {
      if (headingRe.test(line)) { inSec = true; continue; }
      if (inSec) break;
    }
    if (inSec && /^\s*-\s+/.test(line)) {
      items.push(line.replace(/^\s*-\s+/, '').trim());
    }
  }
  return items;
}

export function parseSingleCriticMd(filePath) {
  const md = readFileSync(filePath, 'utf8');
  const lines = md.split(/\r?\n/);
  const header = lines[0] || '';
  const dateMatch = header.match(/(20\d\d-\d\d-\d\d)/);
  const verdictLine = lines.find((l) => /^Verdict:/i.test(l)) || '';
  const verdict = /\bPASS\b/i.test(verdictLine) ? 'PASS' : 'FAIL';
  const scoreMatch = verdictLine.match(/Score:\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+)/i);
  const score = scoreMatch ? Number(scoreMatch[1]) : null;
  const maxScore = scoreMatch ? Number(scoreMatch[2]) : 5;

  const firstWord = header.replace(/^#\s*/, '').split(/\s|·/)[0];
  const critic = normalizeCriticName(firstWord);

  const findings = [];
  let section = '';
  let cur = null;
  for (const line of lines) {
    if (/^##\s+/.test(line)) {
      if (cur) { findings.push(cur); cur = null; }
      section = line.replace(/^##\s+/, '').trim().toLowerCase();
      continue;
    }
    if (section.startsWith('findings')) {
      const m = line.match(/^\s*\d+\.\s+\[(blocker|major|minor)\]\s+(.+)$/i);
      if (m) {
        if (cur) findings.push(cur);
        const body = m[2].trim();
        const slideMatch = body.match(/^(Slides?\s+[\d,\s–-]+|Quiz(?:\s+Q\d+)?|Cover|Summary|All|Load)/i);
        const slideNumMatch = body.match(/^Slide\s+(\d+)\b/i);
        const principleMatch = body.match(/\b(P\d{1,2})\b/);
        cur = {
          critic,
          severity: m[1].toLowerCase(),
          slide: slideNumMatch ? Number(slideNumMatch[1]) : (slideMatch ? slideMatch[1].trim() : null),
          principle: principleMatch ? principleMatch[1] : null,
          summary: body,
          evidence: '',
          fix: '',
        };
      } else if (cur && /^\s*Evidence:/i.test(line)) {
        cur.evidence = line.replace(/^\s*Evidence:\s*/i, '').trim();
      } else if (cur && /^\s*Fix:/i.test(line)) {
        cur.fix = line.replace(/^\s*Fix:\s*/i, '').trim();
      } else if (cur && line.trim()) {
        if (cur.fix) cur.fix += ` ${line.trim()}`;
        else if (cur.evidence) cur.evidence += ` ${line.trim()}`;
        else cur.summary += ` ${line.trim()}`;
      }
    }
  }
  if (cur) findings.push(cur);

  const whatWorks = parseBulletSection(md, /^##\s+What works/i);
  const counts = {
    blockers: findings.filter((f) => f.severity === 'blocker').length,
    majors: findings.filter((f) => f.severity === 'major').length,
    minors: findings.filter((f) => f.severity === 'minor').length,
  };

  return {
    critic,
    date: dateMatch ? dateMatch[1] : null,
    verdict,
    score,
    maxScore,
    counts,
    findings,
    whatWorks,
  };
}

export function parseCritiqueSummaryMd(filePath, explicitRound = null, extraCritics = []) {
  const md = readFileSync(filePath, 'utf8');
  const lines = md.split(/\r?\n/);
  const header = lines[0] || '';
  const dateMatch = header.match(/(20\d\d-\d\d-\d\d)/);
  const roundMatch = header.match(/round\s+(\d+)/i);
  const round = explicitRound ?? (roundMatch ? Number(roundMatch[1]) : 1);
  const overallLine = lines.find((l) => /^Overall:/i.test(l)) || '';
  const overall = /^Overall:\s*PASS\b/i.test(overallLine) ? 'PASS' : 'FAIL';

  const allowedSet = new Set([...CANONICAL_CRITICS, ...extraCritics.map(normalizeCriticName)]);
  const tableRows = {};
  const headers = [];

  for (const line of lines) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (!cells.length || /^[-:]+$/.test(cells[0])) continue;
    if (cells[0].toLowerCase() === 'critic') {
      headers.length = 0;
      headers.push(...cells.map((h) => h.toLowerCase()));
      continue;
    }
    const critic = normalizeCriticName(cells[0]);
    if (!allowedSet.has(critic) && !/-critic$|-auditor$/.test(critic)) continue;

    const verdictIdx = headers.indexOf('verdict');
    const scoreIdx = headers.indexOf('score');
    const bIdx = headers.indexOf('blockers');
    const mIdx = headers.indexOf('majors');
    const nIdx = headers.indexOf('minors');

    let verdict = 'FAIL';
    let score = null;
    if (verdictIdx >= 0 && scoreIdx >= 0) {
      verdict = /\bPASS\b/i.test(cells[verdictIdx]) ? 'PASS' : 'FAIL';
      const sm = (cells[scoreIdx] || '').match(/(\d+(?:\.\d+)?)\s*\/\s*\d+/);
      score = sm ? Number(sm[1]) : null;
    } else {
      const latestCell = bIdx > 1 ? cells[bIdx - 1] : cells[2] || cells[1] || '';
      verdict = /\bPASS\b/i.test(latestCell) ? 'PASS' : 'FAIL';
      const sm = latestCell.match(/(\d+(?:\.\d+)?)\s*\/\s*\d+/);
      score = sm ? Number(sm[1]) : null;
    }

    tableRows[critic] = {
      critic,
      verdict,
      score,
      maxScore: 5,
      blockers: bIdx >= 0 ? Number(cells[bIdx] || 0) : 0,
      majors: mIdx >= 0 ? Number(cells[mIdx] || 0) : 0,
      minors: nIdx >= 0 ? Number(cells[nIdx] || 0) : 0,
    };
  }

  return {
    round,
    date: dateMatch ? dateMatch[1] : null,
    overall,
    overallNote: overallLine.replace(/^Overall:\s*/i, '').trim(),
    critics: tableRows,
    fixed: parseBulletSection(md, /^##\s+Fixed/i),
    open: parseBulletSection(md, /^##\s+Open/i),
    disputed: parseBulletSection(md, /^##\s+Disputed/i),
    whatToKeep: parseBulletSection(md, /^##\s+What to keep/i),
  };
}

function attachIndividualFiles(roundsMap, checkDir, files) {
  for (const f of files) {
    if (!/^critic-/.test(f)) continue;
    const isJson = f.endsWith('.json');
    const isMd = f.endsWith('.md');
    if (!isJson && !isMd) continue;

    const rNumMatch = f.match(/-r(\d+)\.(md|json)$/);
    const targetRound = rNumMatch ? Number(rNumMatch[1]) : (roundsMap.size ? Math.max(...roundsMap.keys()) : 1);
    if (!roundsMap.has(targetRound)) {
      roundsMap.set(targetRound, {
        round: targetRound,
        date: null,
        overall: 'FAIL',
        overallNote: '',
        critics: {},
        fixed: [],
        open: [],
        disputed: [],
        whatToKeep: [],
        sourceFile: f,
      });
    }
    const roundObj = roundsMap.get(targetRound);

    if (isJson) {
      let parsed;
      try {
        parsed = JSON.parse(readFileSync(join(checkDir, f), 'utf8'));
      } catch (err) {
        console.warn(`[parse-critics] Malformed JSON in ${f}: ${err.message}`);
        continue;
      }
      const critic = normalizeCriticName(parsed.critic);
      roundObj.critics[critic] = {
        ...(roundObj.critics[critic] || {}),
        critic,
        verdict: parsed.verdict,
        score: parsed.score,
        maxScore: parsed.maxScore || 5,
        blockers: parsed.counts?.blockers ?? parsed.findings?.filter((x) => x.severity === 'blocker').length ?? 0,
        majors: parsed.counts?.majors ?? parsed.findings?.filter((x) => x.severity === 'major').length ?? 0,
        minors: parsed.counts?.minors ?? parsed.findings?.filter((x) => x.severity === 'minor').length ?? 0,
        findings: parsed.findings || [],
        whatWorks: parsed.whatWorks || [],
        jsonFile: f,
      };
    } else if (isMd) {
      const parsed = parseSingleCriticMd(join(checkDir, f));
      const existing = roundObj.critics[parsed.critic] || {};
      if (existing.jsonFile) {
        existing.reportFile = f;
        roundObj.critics[parsed.critic] = existing;
      } else {
        roundObj.critics[parsed.critic] = {
          ...existing,
          critic: parsed.critic,
          verdict: existing.verdict || parsed.verdict,
          score: existing.score ?? parsed.score,
          maxScore: parsed.maxScore,
          blockers: existing.blockers ?? parsed.counts.blockers,
          majors: existing.majors ?? parsed.counts.majors,
          minors: existing.minors ?? parsed.counts.minors,
          findings: parsed.findings,
          whatWorks: parsed.whatWorks,
          reportFile: f,
        };
      }
    }
  }
}

export function parseCriticHistory(checkDir, { extraCritics = [] } = {}) {
  if (!checkDir || !existsSync(checkDir)) return { latestRound: 0, rounds: [] };
  const files = readdirSync(checkDir).sort();
  const roundsMap = new Map();

  for (const f of files) {
    const m = f.match(/^CRITIQUE-r(\d+)\.md$/);
    if (!m) continue;
    const r = Number(m[1]);
    roundsMap.set(r, { ...parseCritiqueSummaryMd(join(checkDir, f), r, extraCritics), sourceFile: f });
  }

  if (files.includes('CRITIQUE.md')) {
    const parsed = parseCritiqueSummaryMd(join(checkDir, 'CRITIQUE.md'), null, extraCritics);
    if (!roundsMap.has(parsed.round)) {
      roundsMap.set(parsed.round, { ...parsed, sourceFile: 'CRITIQUE.md' });
    }
  }

  for (const f of files) {
    const m = f.match(/^critics-r(\d+)\.json$/);
    if (!m) continue;
    const r = Number(m[1]);
    try {
      const data = JSON.parse(readFileSync(join(checkDir, f), 'utf8'));
      const prev = roundsMap.get(r) || {};
      roundsMap.set(r, { ...prev, ...data, round: r, sourceFile: f });
    } catch (err) {
      console.warn(`[parse-critics] Malformed JSON in ${f}: ${err.message}`);
    }
  }

  attachIndividualFiles(roundsMap, checkDir, files);

  const rounds = [...roundsMap.values()]
    .sort((a, b) => a.round - b.round)
    .map((r) => {
      const criticVals = Object.values(r.critics || {});
      const allFindings = criticVals.flatMap((c) => c.findings || []);
      const totals = {
        passCount: criticVals.filter((c) => c.verdict === 'PASS').length,
        criticCount: criticVals.length,
        blockers: criticVals.reduce((s, c) => s + (c.blockers || 0), 0),
        majors: criticVals.reduce((s, c) => s + (c.majors || 0), 0),
        minors: criticVals.reduce((s, c) => s + (c.minors || 0), 0),
      };
      const overall = r.overall || (totals.criticCount > 0 && totals.passCount === totals.criticCount && totals.blockers === 0 && totals.majors === 0 ? 'PASS' : 'FAIL');
      return { ...r, overall, totals, allFindings };
    });

  return {
    latestRound: rounds.length ? rounds.at(-1).round : 0,
    rounds,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const dir = args.find((a) => !a.startsWith('--'));
  if (!dir) {
    console.error('Usage: node packages/scripts/eval/parse-critics.mjs <eval-dir> [--json]');
    process.exit(1);
  }
  const res = parseCriticHistory(resolve(dir));
  if (asJson) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`Parsed ${res.rounds.length} round(s) (latest: R${res.latestRound})`);
    for (const r of res.rounds) {
      console.log(`  R${r.round} (${r.date || 'n/a'}) ${r.overall}: ${r.totals.passCount}/${r.totals.criticCount} pass, B=${r.totals.blockers} M=${r.totals.majors} m=${r.totals.minors}, findings=${r.allFindings.length}`);
    }
  }
}
