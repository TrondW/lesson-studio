#!/usr/bin/env node
/**
 * Lesson Studio · Curriculum Ledger Query CLI (lesson-plan.mjs)
 *
 * Reads a generic curriculum JSON ledger (`curriculum.json` or path via `--ledger`)
 * and prints lesson summaries or full JSON records.
 *
 * Supported curriculum JSON shapes:
 *   - `{ lessons: [ { id, title, unit?, domain?, maturityTier?, ... } ] }`
 *   - `{ units: [ { id, title, lessons: [ ... ] } ] }`
 *   - `[ { id, title, ... } ]`
 *
 * Usage:
 *   node packages/scripts/lesson-plan.mjs --list [unitOrPrefix] [--ledger curriculum.json]
 *   node packages/scripts/lesson-plan.mjs <ID> [--ledger curriculum.json]
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function extractLessonsFromLedger(data) {
  const map = new Map();
  const add = (item, unitMeta = null) => {
    if (!item || typeof item !== 'object' || !item.id) return;
    const enriched = unitMeta
      ? { unitId: unitMeta.id || unitMeta.unit || '', unitTitle: unitMeta.title || '', ...item }
      : { ...item };
    map.set(String(item.id), enriched);
  };

  if (Array.isArray(data)) {
    for (const item of data) add(item);
  } else if (data && typeof data === 'object') {
    if (Array.isArray(data.lessons)) {
      for (const item of data.lessons) add(item);
    }
    if (Array.isArray(data.units)) {
      for (const unit of data.units) {
        if (Array.isArray(unit.lessons)) {
          for (const item of unit.lessons) add(item, unit);
        }
      }
    }
    if (Array.isArray(data.courses)) {
      for (const course of data.courses) {
        if (Array.isArray(course.lessons)) {
          for (const item of course.lessons) add(item, course);
        }
        if (Array.isArray(course.units)) {
          for (const unit of course.units) {
            if (Array.isArray(unit.lessons)) {
              for (const item of unit.lessons) add(item, unit);
            }
          }
        }
      }
    }
  }
  return map;
}

export function loadCurriculumLedger(ledgerPath) {
  const candidates = ledgerPath
    ? [resolve(ledgerPath)]
    : [
        resolve(process.cwd(), 'curriculum.json'),
        resolve(process.cwd(), 'content/curriculum.json'),
        resolve(process.cwd(), 'site/lessons/hub-index.json'),
      ];

  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error(
      `No curriculum ledger found. Checked: ${candidates.join(', ')}. Pass --ledger <path/to/curriculum.json>.`
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(found, 'utf8'));
  } catch (err) {
    throw new Error(`Invalid JSON in curriculum ledger (${found}): ${err.message}`);
  }

  return {
    path: found,
    raw: parsed,
    lessons: extractLessonsFromLedger(parsed),
  };
}

function parseArgs(argv) {
  const opts = { ledger: null, list: false, filter: '', id: null, help: false };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--ledger' && argv[i + 1]) opts.ledger = argv[++i];
    else if (arg === '--list') opts.list = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`);
    else positional.push(arg);
  }
  if (opts.list) opts.filter = positional[0] || '';
  else opts.id = positional[0] || null;
  return opts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help || (!opts.list && !opts.id)) {
      console.log('Usage: node packages/scripts/lesson-plan.mjs [--ledger curriculum.json] (--list [prefix] | <ID>)');
      process.exit(opts.help ? 0 : 1);
    }

    const { lessons } = loadCurriculumLedger(opts.ledger);

    if (opts.list) {
      const f = opts.filter.toLowerCase();
      for (const [id, lesson] of lessons) {
        const matches = !f
          || id.toLowerCase().startsWith(f)
          || String(lesson.unitId || lesson.unit || '').toLowerCase() === f
          || String(lesson.domain || '').toLowerCase() === f;
        if (matches) {
          console.log(`${id}\t${lesson.maturityTier || lesson.status || ''}\t${lesson.title || ''}`);
        }
      }
      process.exit(0);
    }

    const record = lessons.get(opts.id)
      || [...lessons.values()].find((l) => String(l.id).toLowerCase() === opts.id.toLowerCase());
    if (!record) {
      console.error(`Lesson "${opts.id}" not found in curriculum ledger.`);
      process.exit(1);
    }
    console.log(JSON.stringify(record, null, 2));
  } catch (err) {
    console.error(`ERROR [lesson-plan]: ${err.message}`);
    process.exit(1);
  }
}
