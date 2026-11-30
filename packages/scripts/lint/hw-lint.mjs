#!/usr/bin/env node
/**
 * Lesson Studio · Deterministic Bespoke Homework Linter (hw-lint.mjs)
 *
 * Enforces `R-HUB-03` and psychometric parity across all 5 standalone `/homework` engines:
 *   - `plate-hunt`      (pinned artifact targets + >=1 synthesis MC question)
 *   - `loupe-check`     (high-magnification plate + >=3 forensic MC questions)
 *   - `sequence-order`  (5–6 items, exact permutations, scrambled start, diagnostic `why`)
 *   - `table-challenge` (4–6 cases, numeric or 3–4 option MC)
 *   - `field-check`     (>=4 concrete steps, >=2 structured `logFields[]`, `reflectionPrompt`, >=2 MC checks)
 * Plus optional interactive lab homework types (`tactile-reveal`, `draw-predict`,
 * `discovery-sandbox`, `workbench-lab`, `timing-challenge`, `curation-wall`,
 * `sequence-editor`, `forensics-board`, `ai-critique`, `socratic-mentor`).
 *
 * Checks exact 20-pt sum, mixed `correctness` + `completion` modes, distractor length
 * parity (<= 1.22×), zero AOTA/NOTA, zero absolute-word giveaways, and zero quiz/exam clones.
 *
 * Usage:
 *   node packages/scripts/lint/hw-lint.mjs (<ID | spec.json> | --all) [--lessons-dir content/lessons] [--site-dir site] [--exam exam.json]
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const CORE_HW_ENGINES = new Set([
  'plate-hunt',
  'loupe-check',
  'sequence-order',
  'table-challenge',
  'field-check',
]);

export const EXTENDED_HW_ENGINES = new Set([
  ...CORE_HW_ENGINES,
  'tactile-reveal',
  'draw-predict',
  'discovery-sandbox',
  'workbench-lab',
  'timing-challenge',
  'curation-wall',
  'sequence-editor',
  'forensics-board',
  'ai-critique',
  'socratic-mentor',
]);

const AOTA_RE = /\b(?:all of the above|none of the above|all the above|none of these|both\s+[a-d]\s+and\s+[a-d])\b/i;
const ABSOLUTE_RE = /\b(?:always|never|only|every|all|none|completely|impossible|strictly|solely|guaranteed|entirely)\b/i;
const STOPWORDS = new Set(
  'about,above,after,again,against,always,before,below,between,cannot,change,choose,closer,comes,could,detail,different,during,enough,every,field,first,front,given,ground,inside,instead,into,keeps,larger,least,looks,makes,making,means,middle,might,minutes,more,most,moves,moving,much,need,needs,never,object,often,only,other,outside,over,paper,part,place,plane,plate,point,produce,rather,reach,reading,really,record,remains,result,right,same,second,seconds,setting,short,should,shows,since,single,slide,small,smaller,some,something,space,speed,stage,stand,start,stays,still,strong,subject,subjects,surface,takes,taking,their,there,these,thing,think,those,three,through,times,together,toward,turns,under,until,using,usually,very,what,when,where,which,while,whole,whose,wider,without,would,wrong,years,your'.split(',')
);

const MAX_KEY_LENGTH_RATIO = 1.22;

function stripHtml(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractTokens(s, minLen = 4) {
  return [...new Set(
    (stripHtml(s).toLowerCase().match(/[a-z0-9]+/g) || [])
      .filter((w) => w.length >= minLen && !STOPWORDS.has(w))
  )];
}

function normalizeQuestions(task) {
  if (Array.isArray(task.questions) && task.questions.length) return task.questions;
  if (task.question && Array.isArray(task.options)) {
    return [{ question: task.question, options: task.options, why: task.why || '' }];
  }
  return [];
}

function lintMcQuestion({ ref, q, minOpts = 4, quizIndex = [], examIndex = [], blockers, majors, minors }) {
  const stem = stripHtml(q.question || q.scenario || '');
  const opts = Array.isArray(q.options) ? q.options : [];
  if (stem.length < 15) blockers.push(`${ref}: Missing or too-short question stem (>= 15 chars)`);
  if (opts.length < minOpts || opts.length > 4) {
    majors.push(`${ref}: Expected ${minOpts === 4 ? '4' : `${minOpts}–4`} options (found ${opts.length})`);
  }
  const rights = opts.filter((o) => o?.right);
  if (rights.length !== 1) {
    blockers.push(`${ref}: Must have exactly 1 right option (found ${rights.length})`);
    return;
  }
  const rIdx = opts.findIndex((o) => o.right);
  const labels = opts.map((o) => stripHtml(o.label));

  if (labels.some((l) => AOTA_RE.test(l))) {
    majors.push(`${ref}: Banned AOTA/NOTA/Type-K option`);
  }
  if (!stripHtml(q.why) || stripHtml(q.why).length < 18) {
    majors.push(`${ref}: Missing or too-thin "why" explanation (>= 18 chars)`);
  }
  opts.forEach((o, oi) => {
    if (!o.right && (!stripHtml(o.miss) || stripHtml(o.miss).length < 12)) {
      majors.push(`${ref} Opt ${oi + 1}: Distractor missing diagnostic "miss" feedback (>= 12 chars)`);
    }
  });

  // Option length parity (<= 1.22x)
  const lens = labels.map((l) => l.length);
  const rLen = lens[rIdx];
  const dLens = lens.filter((_, i) => i !== rIdx);
  const avgD = dLens.reduce((a, b) => a + b, 0) / Math.max(1, dLens.length);
  if (avgD > 12 && rLen / avgD > MAX_KEY_LENGTH_RATIO) {
    majors.push(`${ref}: Key (${rLen} chars) is ${(rLen / avgD).toFixed(2)}× longer than avg distractor (${Math.round(avgD)} chars; cap ${MAX_KEY_LENGTH_RATIO}×)`);
  }

  // Absolute-word giveaway exclusively in distractors
  const rightAbs = ABSOLUTE_RE.test(labels[rIdx]);
  const distAbs = labels.filter((l, i) => i !== rIdx && ABSOLUTE_RE.test(l)).length;
  if (distAbs >= 1 && !rightAbs) {
    if (distAbs >= 2) {
      majors.push(`${ref}: ${distAbs} distractors use absolute words while the key does not`);
    } else {
      minors.push(`${ref}: 1 distractor uses an absolute word while the key does not`);
    }
  }

  // Zero verbatim clone against lesson quiz or course exam (R-HUB-03 / R-QZ-06)
  const qToks = extractTokens(stem, 4);
  if (qToks.length >= 4) {
    for (const lq of quizIndex) {
      const shared = qToks.filter((t) => lq.toks.has(t)).length;
      const denom = Math.min(qToks.length, lq.toks.size);
      if (denom >= 4 && shared / denom >= 0.72) {
        majors.push(`${ref}: Near-verbatim clone of Mastery Quiz Q${lq.qi} (${shared}/${denom} overlapping terms)`);
      }
    }
    for (const eq of examIndex) {
      const shared = qToks.filter((t) => eq.toks.has(t)).length;
      const denom = Math.min(qToks.length, eq.toks.size);
      if (denom >= 4 && shared / denom >= 0.72) {
        majors.push(`${ref}: Near-verbatim clone of Final Exam Q${eq.qi} (${shared}/${denom} overlapping terms)`);
      }
    }
  }
}

/**
 * Lint a parsed lesson `spec.json` homework suite (`spec.hub.assignment.tasks`).
 */
export function lintHomeworkSpec(spec, {
  id = null,
  siteDir = null,
  examQuestions = [],
  checkAssets = Boolean(siteDir),
  allowedEngines = EXTENDED_HW_ENGINES,
} = {}) {
  const lessonId = id || spec?.id || 'LESSON';
  const blockers = [];
  const majors = [];
  const minors = [];

  const assetExists = (src) => {
    if (!src) return false;
    if (!checkAssets || !siteDir) return true;
    const rel = String(src).replace(/^\/+/, '');
    return existsSync(resolve(siteDir, rel));
  };

  const tasks = spec?.hub?.assignment?.tasks || [];
  const quizQs = spec?.quiz?.questions || [];
  const quizIndex = quizQs.map((q, i) => ({ qi: i + 1, toks: new Set(extractTokens(q.q || q.question || '', 4)) }));
  const examIndex = (examQuestions || []).map((q, i) => ({ qi: i + 1, toks: new Set(extractTokens(q.q || q.question || '', 4)) }));

  if (tasks.length < 3 || tasks.length > 4) {
    majors.push(`${lessonId}: Expected 3–4 bespoke homework tasks (found ${tasks.length})`);
  }

  const totalPts = tasks.reduce((acc, t) => acc + Number(t?.points || 0), 0);
  if (totalPts !== 20) {
    majors.push(`${lessonId}: Homework points sum to ${totalPts} (must equal exact 20 pts)`);
  }

  const hasCorrectness = tasks.some((t) => t?.scoring === 'correctness');
  const hasCompletion = tasks.some((t) => t?.scoring === 'completion');
  if (tasks.length > 0 && (!hasCorrectness || !hasCompletion)) {
    majors.push(`${lessonId}: Homework suite should mix both "correctness" and "completion" scoring modes`);
  }

  const seenIds = new Set();
  const types = [];

  tasks.forEach((t, ti) => {
    const hRef = `${lessonId} HW#${ti + 1} (${t?.id || 'unnamed'})`;
    if (!t?.id) blockers.push(`${hRef}: Missing task "id"`);
    else if (seenIds.has(t.id)) blockers.push(`${hRef}: Duplicate task id "${t.id}"`);
    else seenIds.add(t.id);

    if (!stripHtml(t?.title) || !stripHtml(t?.summary)) {
      majors.push(`${hRef}: Missing title or hub summary`);
    }
    if (!allowedEngines.has(t?.type)) {
      blockers.push(`${hRef}: Invalid homework type "${t?.type}" (expected one of ${[...CORE_HW_ENGINES].join(', ')})`);
      return;
    }
    types.push(t.type);

    if (t.type === 'plate-hunt') {
      if (!t.src) blockers.push(`${hRef}: Missing plate-hunt image src`);
      else if (!assetExists(t.src)) blockers.push(`${hRef}: Missing plate-hunt image on disk: ${t.src}`);
      if (!stripHtml(t.alt)) majors.push(`${hRef}: Missing descriptive alt`);

      const tgts = Array.isArray(t.targets) ? t.targets : [];
      if (tgts.length < 3) majors.push(`${hRef}: plate-hunt requires >= 3 targets (found ${tgts.length})`);
      tgts.forEach((tg, k) => {
        const x = Number(tg?.x);
        const y = Number(tg?.y);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 2 || x > 98 || y < 2 || y > 98) {
          majors.push(`${hRef} Target#${k + 1}: Invalid (x, y) coordinate (${tg?.x}, ${tg?.y})`);
        }
        if (Array.isArray(tg?.box) && tg.box.length === 4) {
          const [x1, y1, x2, y2] = tg.box.map(Number);
          if (x2 <= x1 || y2 <= y1 || x < x1 || x > x2 || y < y1 || y > y2) {
            majors.push(`${hRef} Target#${k + 1}: box [${tg.box.join(',')}] does not enclose pin (${x}, ${y})`);
          }
        }
        if (!stripHtml(tg?.clueLabel) || !stripHtml(tg?.hint) || !stripHtml(tg?.title) || !stripHtml(tg?.reveal)) {
          majors.push(`${hRef} Target#${k + 1}: Missing clueLabel/hint/title/reveal`);
        }
      });

      const qs = normalizeQuestions(t);
      if (qs.length < 1) {
        majors.push(`${hRef}: plate-hunt requires >= 1 synthesis question in "questions[]"`);
      } else {
        qs.forEach((q, qi) => lintMcQuestion({ ref: `${hRef} SynthQ${qi + 1}`, q, minOpts: 4, quizIndex, examIndex, blockers, majors, minors }));
      }
    }

    if (t.type === 'loupe-check') {
      if (!t.src) blockers.push(`${hRef}: Missing loupe-check image src`);
      else if (!assetExists(t.src)) blockers.push(`${hRef}: Missing loupe-check image on disk: ${t.src}`);
      if (!stripHtml(t.alt)) majors.push(`${hRef}: Missing descriptive alt`);
      const qs = normalizeQuestions(t);
      if (qs.length < 3) {
        majors.push(`${hRef}: loupe-check requires >= 3 forensic questions (found ${qs.length})`);
      }
      qs.forEach((q, qi) => lintMcQuestion({ ref: `${hRef} Q${qi + 1}`, q, minOpts: 4, quizIndex, examIndex, blockers, majors, minors }));
    }

    if (t.type === 'sequence-order') {
      const items = Array.isArray(t.items) ? t.items : [];
      if (items.length < 5 || items.length > 6) {
        majors.push(`${hRef}: sequence-order requires 5–6 items (found ${items.length})`);
      }
      const idSet = new Set(items.map((it) => it?.id));
      const corr = Array.isArray(t.correctOrder) ? t.correctOrder : [];
      const init = Array.isArray(t.initialOrder) ? t.initialOrder : [];
      if (corr.length !== items.length || !corr.every((cid) => idSet.has(cid)) || new Set(corr).size !== items.length) {
        blockers.push(`${hRef}: correctOrder must be an exact permutation of items[].id`);
      }
      if (init.length !== items.length || !init.every((cid) => idSet.has(cid)) || new Set(init).size !== items.length) {
        blockers.push(`${hRef}: initialOrder must be an exact permutation of items[].id`);
      } else if (JSON.stringify(init) === JSON.stringify(corr)) {
        majors.push(`${hRef}: initialOrder is already identical to correctOrder (must start scrambled)`);
      } else {
        const sameSlots = init.filter((cid, i) => cid === corr[i]).length;
        if (items.length >= 2 && sameSlots >= items.length - 1) {
          majors.push(`${hRef}: initialOrder is nearly solved (${sameSlots}/${items.length} already in final slots)`);
        }
      }
      items.forEach((it, k) => {
        if (!stripHtml(it?.label) || !stripHtml(it?.why) || stripHtml(it?.why).length < 15) {
          majors.push(`${hRef} Item#${k + 1}: Missing label or diagnostic "why" (>= 15 chars)`);
        }
        if (it?.src && !assetExists(it.src)) {
          blockers.push(`${hRef} Item#${k + 1}: Missing thumbnail image on disk: ${it.src}`);
        }
      });
    }

    if (t.type === 'table-challenge') {
      const rows = Array.isArray(t.rows) ? t.rows : [];
      if (rows.length < 4 || rows.length > 6) {
        majors.push(`${hRef}: table-challenge requires 4–6 cases (found ${rows.length})`);
      }
      rows.forEach((r, ri) => {
        const rRef = `${hRef} Case#${ri + 1}`;
        if (!stripHtml(r?.scenario) || stripHtml(r?.scenario).length < 15) {
          blockers.push(`${rRef}: Missing or too-short scenario (>= 15 chars)`);
        }
        if (r?.inputType === 'number') {
          if (!Number.isFinite(Number(r.answer))) blockers.push(`${rRef}: Numeric row missing finite "answer"`);
          if (!stripHtml(r.why) || stripHtml(r.why).length < 15) majors.push(`${rRef}: Numeric row missing "why" (>= 15 chars)`);
        } else {
          lintMcQuestion({ ref: rRef, q: r || {}, minOpts: 3, quizIndex, examIndex, blockers, majors, minors });
        }
      });
    }

    if (t.type === 'field-check') {
      const steps = Array.isArray(t.steps) ? t.steps : [];
      if (steps.length < 4) {
        majors.push(`${hRef}: field-check requires >= 4 concrete steps (found ${steps.length})`);
      }
      const logs = Array.isArray(t.logFields) ? t.logFields : [];
      if (logs.length < 2) {
        majors.push(`${hRef}: field-check requires >= 2 structured "logFields[]" lab-log inputs (found ${logs.length})`);
      }
      if (!stripHtml(t.reflectionPrompt)) {
        majors.push(`${hRef}: field-check missing reflectionPrompt`);
      }
      const qs = normalizeQuestions(t);
      if (qs.length < 2) {
        majors.push(`${hRef}: field-check requires >= 2 verification questions (found ${qs.length})`);
      }
      qs.forEach((q, qi) => lintMcQuestion({ ref: `${hRef} Check${qi + 1}`, q, minOpts: 4, quizIndex, examIndex, blockers, majors, minors }));
    }
  });

  return {
    id: lessonId,
    pass: blockers.length === 0 && majors.length === 0,
    blockers,
    majors,
    minors,
    types,
    totalPts,
  };
}

export function lintHomeworkFile(specPath, opts = {}) {
  const resolved = resolve(specPath);
  const fallbackId = opts.id || basename(dirname(resolved));
  if (!existsSync(resolved)) {
    return { id: fallbackId, pass: false, blockers: [`Missing ${resolved}`], majors: [], minors: [], types: [], totalPts: 0 };
  }
  const spec = JSON.parse(readFileSync(resolved, 'utf8'));
  return lintHomeworkSpec(spec, { ...opts, id: spec.id || fallbackId });
}

function parseCliArgs(argv) {
  const opts = {
    all: false,
    lessonsDir: resolve(process.cwd(), 'content/lessons'),
    siteDir: resolve(process.cwd(), 'site'),
    examPath: null,
    targets: [],
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all') opts.all = true;
    else if (arg === '--lessons-dir' && argv[i + 1]) opts.lessonsDir = resolve(argv[++i]);
    else if (arg === '--site-dir' && argv[i + 1]) opts.siteDir = resolve(argv[++i]);
    else if (arg === '--exam' && argv[i + 1]) opts.examPath = resolve(argv[++i]);
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`);
    else opts.targets.push(arg);
  }
  return opts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    try {
      const opts = parseCliArgs(process.argv.slice(2));
      if (opts.help || (!opts.all && opts.targets.length === 0)) {
        console.log('Usage: node packages/scripts/lint/hw-lint.mjs (<ID | spec.json> | --all) [--lessons-dir content/lessons] [--site-dir site] [--exam exam.json] [--json]');
        process.exit(opts.help ? 0 : 1);
      }

      let examQuestions = [];
      if (opts.examPath && existsSync(opts.examPath)) {
        if (opts.examPath.endsWith('.json')) {
          examQuestions = JSON.parse(readFileSync(opts.examPath, 'utf8')).questions || [];
        } else {
          const mod = await import(pathToFileURL(opts.examPath).href);
          const examObj = mod.EXAM || mod.default || Object.values(mod)[0];
          examQuestions = examObj?.questions || [];
        }
      }

      const items = opts.all
        ? (existsSync(opts.lessonsDir)
            ? readdirSync(opts.lessonsDir)
                .filter((d) => existsSync(resolve(opts.lessonsDir, d, 'spec.json')))
                .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
                .map((id) => ({ id, path: resolve(opts.lessonsDir, id, 'spec.json') }))
            : [])
        : opts.targets.map((t) => {
            const looksLikePath = /[\\/]/.test(t) || /\.json$/i.test(t);
            const p = looksLikePath ? resolve(t) : resolve(opts.lessonsDir, t, 'spec.json');
            return { id: looksLikePath ? basename(dirname(p)) : t, path: p };
          });

      const checkAssets = existsSync(opts.siteDir);
      const results = items.map((item) =>
        lintHomeworkFile(item.path, {
          id: item.id,
          siteDir: opts.siteDir,
          checkAssets,
          examQuestions,
        })
      );

      const failed = results.filter((r) => !r.pass).length;
      const typeTotals = {};
      for (const r of results) {
        for (const ty of r.types) typeTotals[ty] = (typeTotals[ty] || 0) + 1;
      }

      if (opts.json) {
        console.log(JSON.stringify({ total: results.length, failed, typeTotals, results }, null, 2));
      } else {
        for (const r of results) {
          console.log(
            `[${r.pass ? 'PASS' : 'FAIL'}] hw-lint ${String(r.id).padEnd(10)} pts=${r.totalPts ?? 0} types=[${r.types.join(', ')}] (blockers: ${r.blockers.length}, majors: ${r.majors.length}, minors: ${r.minors.length})`
          );
          for (const b of r.blockers) console.log(`   BLOCKER: ${b}`);
          for (const m of r.majors) console.log(`   MAJOR:   ${m}`);
          for (const mi of r.minors) console.log(`   MINOR:   ${mi}`);
        }
        console.log('\nEngine mix across audited lessons:', typeTotals);
      }
      process.exit(failed > 0 ? 1 : 0);
    } catch (err) {
      console.error(`ERROR [hw-lint]: ${err.message}`);
      process.exit(1);
    }
  })();
}
