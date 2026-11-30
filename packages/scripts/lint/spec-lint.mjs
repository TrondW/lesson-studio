#!/usr/bin/env node
/**
 * Lesson Studio · Pass 3 Deterministic Lesson Spec Linter (spec-lint.mjs)
 *
 * Enforces Lesson Studio's canonical rules (`docs/RULES.md`: `R-TPL-*`, `R-PL3-*`,
 * `R-PED-04/08/09`, `R-WRT-02..09`, `R-VIS-01`, `R-MATH-01`, `R-SYS-07/09/20/21`,
 * `R-COP-01`, `R-FACT-01/05`, `R-IMG-01/02/06/07`, `R-HUB-01..03`) directly on
 * `spec.json` before build.
 *
 * Supports pluggable domain rules via `domain.config.json` -> `extensions.domainLintRulesModule`,
 * which exports `lintDomainSpec(spec, context)` (or default export) returning
 * `{ blockers?: string[], majors?: string[], minors?: string[] }`.
 *
 * Usage:
 *   node packages/scripts/lint/spec-lint.mjs <ID | path/to/spec.json> [--config domain.config.json]
 *   node packages/scripts/lint/spec-lint.mjs --all [--lessons-dir content/lessons] [--site-dir site]
 *   node packages/scripts/lint/spec-lint.mjs --audit-reuse [--min 3] [--json] [--strict]
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadDomainConfigNode } from '../../domain-adapter/load-config.js';
import { EXTENDED_HW_ENGINES } from './hw-lint.mjs';

const BANNED_AI_RE = /\b(delve|delving|crucial|crucially|seamless|seamlessly|elevate|elevating|unlock|unlocking|unlocked|effortless|effortlessly|masterpiece|journey|testament|tapestry|game-changer|dive into|ever-evolving|razor-sharp)\b/gi;
const UK_RE = /\b(colour|colours|grey|centre|centres|behaviour|millimetre|millimetres|metre|metres|analyse|catalogue|programme|realise|minimise|maximise|optimise|organise|recognise|focussed|labelled|modelling|travelled)\b/gi;
const FIGURATIVE_RE = /\b(machine wants|device wears|apparatus wears|tries to find|grows by a factor)\b/gi;
const WEAK_VERB_RE = /^(understand|learn|know|appreciate|be aware|familiarize|familiarise)\b/i;
const PICTOGRAPHIC_RE = /[\u26A0\u26A1\u2705\u274C\u{1F300}-\u{1FAFF}]/u;

// Anti-LLM-tic, typography, outcome-drift, and Hint-2 spoiler helpers
const ANTITHESIS_RE = /\b(?:not|never|isn['’]t|aren['’]t|doesn['’]t|don['’]t)(?:\s+[A-Za-z0-9,'’"°.%/-]+){1,9}\s*[—;]\s*[A-Za-z]/gi;
const CRUTCH_FAMILIES = [
  ['strictly', /\bstrictly\b/gi],
  ['physically', /\bphysically\b/gi],
  ['precisely', /\bprecisely\b/gi],
  ['unmistakable', /\bunmistakabl[ey]\b/gi],
  ['cleanly', /\bcleanly\b/gi],
  ['deliberate(ly)', /\bdeliberate(?:ly)?\b/gi],
  ['exact(ly)', /\bexact(?:ly)?\b/gi],
];
const CRUTCH_PHRASE_RE = /\b(?:exact\s+same|strictly\s+zero)\b/gi;
const ASCII_MINUS_RE = /(?<![A-Za-z0-9/–—-])-(?=\d+(?:\.\d+)?\s*(?:EV\b|stops?\b|°[CF]\b|dB\b|mm\b|cm\b|m\b|Hz\b|kHz\b|K\b|V\b|A\b|×|%))/g;
const ABSOLUTE_WORD_RE = /\b(?:only|never|every|always)\b/i;
const CONCEPT_SLIDE_TYPES = new Set(['concept', 'compare', 'stages', 'table', 'equation-machine', 'interactive-law']);

const HINT_STOPWORDS = new Set(
  'that,this,with,from,into,onto,your,their,them,they,then,than,when,where,what,which,while,were,been,have,has,will,would,could,should,does,dont,cant,isnt,arent,wont,about,above,below,under,over,between,through,across,along,around,before,after,during,only,just,also,very,more,most,less,much,many,same,each,both,such,other,some,every,being,make,makes,made,take,takes,give,gives,show,shows,turn,turns,keep,keeps,move,moves,seen,look,looks,read,reads,slide,because,instead'.split(',')
);
const OUTCOME_STOPWORDS = new Set(
  'that,this,with,from,into,your,their,them,they,when,where,what,which,while,using,between,across,through,before,after,explain,predict,compare,calculate,distinguish,separate,identify,apply,classify,diagnose,state,match,plan,build,sweep,name,link,justify,convert,contrast,translate,order,verify,measure,evaluate,describe,interpret'.split(',')
);

const ALLOWED_TTS_TAGS = new Set([
  'argh', 'breath', 'heavy breath', 'exhales',
  'cackle', 'cheer', 'chuckle', 'chuckles', 'cough',
  'cry', 'gasp', 'giggle', 'groan',
  'growl', 'grunt', 'grr', 'hiss',
  'laugh', 'laughter', 'moan', 'pant', 'pff', 'phew',
  'scream', 'shout', 'shriek', 'sigh', 'sighs',
  'sneeze', 'snicker', 'snort', 'sob',
  'throat-clearing', 'tsk', 'whimper', 'whispers', 'whispering',
  'yawn', 'short pause', 'long pause',
]);
const TTS_STAGE_DIR_RE = /\[(?:pause|short pause|long pause|warmly|slowly|excited|laugh|sigh|breath)\]|\b(?:director'?s notes|audio profile):/i;
const TTS_PERSONA_DRIFT_RE = /\b(late fifties|wood[- ]paneled|distinguished professor|maintain identical|do not switch|identical timbre)\b/i;

function stripHtml(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripTex(s) {
  return String(s || '').replace(/\\\([\s\S]*?\\\)/g, ' ').replace(/\\\[[\s\S]*?\\\]/g, ' ');
}

function unwrapTex(s) {
  return String(s || '')
    .replace(/\\\(|\\\)|\\\[|\\\]/g, ' ')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2')
    .replace(/\\(?:times|cdot)\b/g, '×')
    .replace(/\\div\b/g, '/')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\log_(\d+)/g, 'log$1')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordCount(s) {
  const txt = stripHtml(s);
  return txt ? txt.split(/\s+/).length : 0;
}

function contentTokens(s, stopSet) {
  return [...new Set(
    (stripHtml(s).toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => w.length >= 4 && !stopSet.has(w))
  )];
}

function compoundFigures(s) {
  return [...new Set(
    (stripHtml(s).match(/\b\d+[–-]\d+\b|\b\d+\/\d+\b|\b\d+:\d+\b|\b10[⁰¹²³⁴⁵⁶⁷⁸⁹]+\b|\b\d+\.\d+\b|\b\d{1,3}(?:,\d{3})+\b|\b\d{2,}\b/g) || [])
  )];
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pushText(arr, val) {
  if (typeof val === 'string') {
    const clean = stripHtml(val);
    if (clean) arr.push(clean);
  } else if (Array.isArray(val)) {
    for (const item of val) pushText(arr, item);
  } else if (val && typeof val === 'object') {
    if (typeof val.html === 'string') pushText(arr, val.html);
    if (typeof val.text === 'string') pushText(arr, val.text);
  }
}

export function collectLearnerTexts(spec, decks) {
  const prose = [];
  const expositoryProse = [];
  const deckProse = [];
  const citations = [];

  const addProse = (v, isDeck = false, isExpository = true) => {
    const before = prose.length;
    pushText(prose, v);
    for (let i = before; i < prose.length; i++) {
      if (isDeck) deckProse.push(prose[i]);
      if (isExpository) expositoryProse.push(prose[i]);
    }
  };

  addProse([spec.summary, spec.beforeYouStart, spec.cover?.caption], false, true);
  if (Array.isArray(spec.outcomes)) addProse(spec.outcomes, false, true);

  for (const deck of decks) {
    for (const sl of (deck.slides || [])) {
      addProse([sl.heading, sl.question, sl.why, sl.closing, sl.narration], true, true);
      if (Array.isArray(sl.body)) addProse(sl.body, true, true);
      if (Array.isArray(sl.outcomes)) addProse(sl.outcomes, true, true);
      if (Array.isArray(sl.takeaways)) addProse(sl.takeaways, true, true);
      if (Array.isArray(sl.bullets)) addProse(sl.bullets, true, true);
      if (Array.isArray(sl.summaryItems)) {
        for (const it of sl.summaryItems) addProse([it.title, it.body], true, true);
      }
      if (Array.isArray(sl.keyTerms)) {
        for (const kt of sl.keyTerms) addProse([kt.term, kt.def], true, true);
      }
      if (Array.isArray(sl.hintLadder)) addProse(sl.hintLadder, true, true);
      if (sl.reveal) addProse(sl.reveal, true, true);
      if (sl.photo?.caption) addProse(sl.photo.caption, true, true);
      if (sl.plate) {
        addProse([sl.plate.caption, sl.plate.back?.description], true, true);
        for (const sp of (sl.plate.sparkles || [])) addProse([sp.title, sp.detail], true, true);
      }
      if (sl.object360) addProse([sl.object360.back?.description], true, true);
      if (sl.prediction) {
        addProse([sl.prediction.stem, sl.prediction.revealHtml], true, true);
        for (const ch of (sl.prediction.chips || [])) {
          addProse(ch.label, true, true);
          addProse(ch.reveal, true, false);
        }
      }
      if (Array.isArray(sl.options)) {
        for (const o of sl.options) {
          addProse(typeof o === 'string' ? o : o.label, true, true);
          addProse(o?.miss, true, false);
        }
      }
      if (Array.isArray(sl.stages)) {
        for (const st of sl.stages) addProse([st.title, st.body, st.text], true, true);
      }
      if (Array.isArray(sl.columns)) {
        for (const col of sl.columns) addProse([col.heading, col.title, col.body], true, true);
      }
      if (Array.isArray(sl.faultClinic?.cases)) {
        for (const c of sl.faultClinic.cases) {
          addProse([c.symptom, c.remedy], true, true);
          for (const o of (c.options || [])) {
            addProse(o.label, true, true);
            addProse(o.miss, true, false);
          }
        }
      }
      if (sl.type === 'quiz' && Array.isArray(sl.questions)) {
        for (const q of sl.questions) {
          addProse([q.q, q.why], true, true);
          for (const o of (q.options || q.opts || [])) addProse(typeof o === 'string' ? o : o.label, true, true);
          if (Array.isArray(q.optionWhy)) addProse(q.optionWhy, true, false);
        }
      }
      if (sl.notes) {
        const noteList = Array.isArray(sl.notes) ? sl.notes : [sl.notes];
        for (const n of noteList) {
          addProse(typeof n === 'string' ? n : [n.title, n.body, n.detail, n.text], false, true);
        }
      }
      if (Array.isArray(sl.sources)) {
        for (const src of sl.sources) pushText(citations, typeof src === 'string' ? src : [src.title, src.pages, src.detail, src.citation]);
      }
    }
  }

  if (Array.isArray(spec.quiz?.questions)) {
    for (const q of spec.quiz.questions) {
      addProse([q.q, q.why], true, true);
      for (const o of (q.options || q.opts || [])) addProse(typeof o === 'string' ? o : o.label, true, true);
      if (Array.isArray(q.optionWhy)) addProse(q.optionWhy, true, false);
    }
  }

  const hub = spec.hub || {};
  if (hub.assignment) {
    addProse([hub.assignment.brief, hub.assignment.summary, hub.assignment.deliverables, hub.assignment.steps], false, true);
    for (const t of (hub.assignment.tasks || [])) {
      addProse([t.title, t.summary, t.prompt, t.instructions, t.reflectionPrompt, t.question, t.why, t.summaryWhy], false, true);
      if (Array.isArray(t.steps)) addProse(t.steps, false, true);
      for (const lf of (t.logFields || [])) addProse([lf.label, lf.placeholder], false, true);
      for (const item of (t.items || [])) addProse([item.label, item.detail, item.why], false, true);
      for (const row of (t.rows || [])) {
        addProse([row.tag, row.given, row.scenario, row.why], false, true);
        for (const o of (row.options || [])) {
          addProse(o.label, false, true);
          addProse([o.miss, o.why], false, false);
        }
      }
      for (const q of (t.questions || [])) {
        addProse([q.question, q.why], false, true);
        for (const o of (q.options || [])) {
          addProse(o.label, false, true);
          addProse(o.miss, false, false);
        }
      }
    }
  }
  if (Array.isArray(hub.videos)) {
    for (const v of hub.videos) addProse([v.title, v.overview, v.watchFor], false, true);
  }
  if (hub.readings) {
    for (const pc of (hub.readings.printCitations || [])) {
      pushText(citations, typeof pc === 'string' ? pc : [pc.pages, pc.detail, pc.note, pc.title]);
    }
    for (const rn of (hub.readings.referenceNotes || [])) {
      pushText(citations, typeof rn === 'string' ? rn : [rn.title, rn.body, rn.text, rn.detail]);
    }
    for (const er of (hub.readings.errata || [])) {
      pushText(citations, typeof er === 'string' ? er : [er.title, er.body, er.note, er.detail, er.resolution]);
    }
  }

  return { prose, expositoryProse, deckProse, citations };
}

function checkHintSpoilers(sl, sRef, majors) {
  if (!Array.isArray(sl.hintLadder) || !sl.hintLadder.length) return;
  const stemClean = unwrapTex(stripHtml([sl.question, sl.heading].filter(Boolean).join(' ')));

  sl.hintLadder.forEach((hRaw, hi) => {
    const hClean = unwrapTex(stripHtml(hRaw));
    if (!hClean) return;

    if (sl.numeric && Number.isFinite(Number(sl.numeric.answer))) {
      const ans = Number(sl.numeric.answer);
      const tol = Number(sl.numeric.tol) || 0.001;
      for (const m of hClean.matchAll(/=\s*([−-]?\d+(?:\.\d+)?)\b/g)) {
        const rhs = Number(m[1].replace('−', '-'));
        if (Math.abs(rhs - ans) <= tol && !stemClean.includes(m[0])) {
          majors.push(`${sRef} (R-PED-09): Hint ${hi + 1} states the numeric answer verbatim ("${m[0]}") — scaffold without giving the final number`);
          return;
        }
      }

      const unitRaw = String(sl.numeric.unit || sl.numeric.placeholder || '').trim();
      const unitMatch = unitRaw.match(/\b(Hz|kHz|mm|cm|m|s|ms|dB|Pa|kPa|V|A|Ω|K|%|EV|stops?)\b/i);
      if (unitMatch) {
        const uPat = unitMatch[1].toLowerCase().startsWith('stop') ? 'stops?' : escapeRegExp(unitMatch[1]);
        const ansPat = escapeRegExp(String(ans).replace('-', ''));
        const signPat = ans < 0 ? '[−-]' : '(?<!\\d)[+−-]?';
        const withUnitRe = new RegExp(`(?:${signPat}${ansPat}(?:\\.0+)?\\s*${uPat}\\b|\\b${uPat}\\s*${signPat}${ansPat}(?:\\.0+)?\\b)`, 'i');
        const hit = hClean.match(withUnitRe);
        if (hit && !stemClean.toLowerCase().includes(hit[0].toLowerCase())) {
          const before = hClean.slice(Math.max(0, hit.index - 45), hit.index);
          if (!/\b(?:e\.g\.|example|for instance|suppose|parallel)\b/i.test(before)) {
            majors.push(`${sRef} (R-PED-09): Hint ${hi + 1} reveals the answer with unit ("${hit[0]}") — leave the final step to the learner`);
            return;
          }
        }
      }

      const arithRe = /(\d+(?:\.\d+)?)\s*([+−×*/-])\s*(\d+(?:\.\d+)?)/g;
      for (const m of hClean.matchAll(arithRe)) {
        const a = Number(m[1]);
        const op = m[2];
        const b = Number(m[3]);
        if (stemClean.includes(m[0])) continue;
        let val = NaN;
        if (op === '+') val = a + b;
        else if (op === '-' || op === '−') val = a - b;
        else if (op === '*' || op === '×') val = a * b;
        else if (op === '/' && b !== 0) val = a / b;
        if (Number.isFinite(val) && Math.abs(val - ans) <= tol) {
          majors.push(`${sRef} (R-PED-09): Hint ${hi + 1} hands the learner the final calculation ("${m[0]}" = ${ans}) — stop after the first step`);
          return;
        }
      }
      return;
    }

    if (Array.isArray(sl.options)) {
      const rightOpt = sl.options.find((o) => o.right);
      if (!rightOpt) return;
      const rightTxt = stripHtml(rightOpt.label);
      const rightWords = rightTxt.toLowerCase().replace(/[^a-z0-9/–-\s]/g, ' ').split(/\s+/).filter(Boolean);
      const hLower = hClean.toLowerCase().replace(/[^a-z0-9/–-\s]/g, ' ').replace(/\s+/g, ' ');
      const stemLower = stemClean.toLowerCase().replace(/[^a-z0-9/–-\s]/g, ' ').replace(/\s+/g, ' ');

      if (rightWords.length >= 5) {
        for (let i = 0; i <= rightWords.length - 5; i++) {
          const phrase = rightWords.slice(i, i + 5).join(' ');
          if (hLower.includes(phrase) && !stemLower.includes(phrase)) {
            majors.push(`${sRef} (R-PED-09): Hint ${hi + 1} leaks verbatim correct-option phrase ("${phrase}") — scaffold without stating the answer`);
            return;
          }
        }
      }

      const stemSet = new Set(contentTokens(stemClean, HINT_STOPWORDS));
      const rightDistinct = contentTokens(rightTxt, HINT_STOPWORDS).filter((w) => !stemSet.has(w));
      if (rightDistinct.length >= 4) {
        const hintSet = new Set(contentTokens(hClean, HINT_STOPWORDS));
        const shared = rightDistinct.filter((w) => hintSet.has(w));
        if (shared.length / rightDistinct.length >= 0.65) {
          majors.push(`${sRef} (R-PED-09): Hint ${hi + 1} leaks ${shared.length}/${rightDistinct.length} key terms of the right option (${shared.join(', ')})`);
          return;
        }
      }

      const distractorText = sl.options.filter((o) => !o.right).map((o) => stripHtml(o.label)).join(' ');
      const uniqueFigs = compoundFigures(rightTxt).filter(
        (fig) => !stemClean.includes(fig) && !distractorText.includes(fig)
      );
      for (const fig of uniqueFigs) {
        if (hClean.includes(fig)) {
          majors.push(`${sRef} (R-PED-09): Hint ${hi + 1} leaks unique answer figure "${fig}" from the right option`);
          return;
        }
      }
    }
  });
}

async function loadDomainLintRules(config) {
  const modRef = config?.extensions?.domainLintRulesModule;
  if (!modRef) return null;
  const baseDir = config._meta?.configDir || process.cwd();
  const absPath = isAbsolute(modRef) ? modRef : resolve(baseDir, modRef);
  if (!existsSync(absPath)) {
    throw new Error(`Configured domainLintRulesModule not found: ${absPath}`);
  }
  const mod = await import(pathToFileURL(absPath).href);
  const fn = mod.lintDomainSpec || mod.default;
  if (typeof fn !== 'function') {
    throw new Error(`domainLintRulesModule (${absPath}) must export lintDomainSpec(spec, ctx) or a default function.`);
  }
  return fn;
}

/**
 * Lint a parsed lesson `spec.json` object against Lesson Studio's canonical rules
 * and any pluggable domain lint rules configured via `config.extensions.domainLintRulesModule`.
 */
export async function lintSpec(spec, {
  id = null,
  siteDir = null,
  config = null,
  domainLintFn = null,
  checkAssets = Boolean(siteDir),
  spelling = 'us',
} = {}) {
  const lessonId = id || spec?.id || 'LESSON';
  const blockers = [];
  const majors = [];
  const minors = [];

  if (!spec || typeof spec !== 'object') {
    return { id: lessonId, pass: false, blockers: ['spec must be a JSON object'], majors, minors };
  }

  const isRoot = !spec.prerequisites || spec.prerequisites.length === 0;
  const assetBasePath = String(config?.assetBasePath || '/assets/lessons/').replace(/\/+$/, '') + '/';

  // 1. Core metadata & Hub requirements
  if (!spec.title || !spec.summary) blockers.push('Missing spec.title or spec.summary');
  if (!spec.duration) majors.push('R-TPL-03: Missing honest single-sitting duration estimate');
  if (!spec.beforeYouStart) majors.push('R-TPL-14: Missing testable beforeYouStart prerequisites');
  if (!Array.isArray(spec.outcomes) || spec.outcomes.length < 3 || spec.outcomes.length > 6) {
    majors.push(`R-TPL-01: Expected 3–6 outcomes (found ${spec.outcomes?.length || 0})`);
  } else {
    for (const o of spec.outcomes) {
      if (WEAK_VERB_RE.test(stripHtml(o))) {
        blockers.push(`R-TPL-02: Outcome starts with non-observable verb ("${stripHtml(o).slice(0, 60)}")`);
      }
    }
  }

  // Cover image check (R-VIS-01)
  if (!spec.cover?.src || !spec.cover?.alt) {
    blockers.push('R-VIS-01: Missing cover.src or cover.alt for Lesson Hub launcher');
  } else if (/\.svg$/i.test(spec.cover.src)) {
    blockers.push(`R-VIS-01 (Zero Janky SVGs): Cover image "${spec.cover.src}" must be a raster archival/studio image, never an SVG`);
  }

  const decks = Array.isArray(spec.decks) && spec.decks.length
    ? spec.decks
    : [{ part: 1, title: 'Main Deck', slides: spec.deck?.slides || spec.slides || [] }];

  const isStudioFormat = spec.format === 'studio' || Array.isArray(spec.quiz?.questions);

  for (const deck of decks) {
    const slides = deck.slides || [];
    const tag = decks.length > 1 ? `Part ${deck.part}` : 'Deck';
    if (slides.length < 6) blockers.push(`${tag}: Too few slides (${slides.length}; minimum 6)`);

    // Slide ID uniqueness & sequential s01..sNN positional parity
    const seenSlideIds = new Set();
    const seenSlideNums = new Map();
    slides.forEach((sl, idx) => {
      if (!sl?.id) {
        majors.push(`${tag} Slide ${idx + 1}: Missing slide "id"`);
        return;
      }
      if (seenSlideIds.has(sl.id)) majors.push(`${tag} Slide ${idx + 1}: Duplicate slide id "${sl.id}"`);
      seenSlideIds.add(sl.id);
      const numMatch = String(sl.id).match(/(?:^|-)s(\d+)(?:-|$)/i);
      if (numMatch) {
        const sNum = Number(numMatch[1]);
        if (seenSlideNums.has(sNum)) {
          majors.push(`${tag} Slide ${idx + 1}: Duplicate slide number s${String(sNum).padStart(2, '0')} in "${sl.id}"`);
        } else {
          seenSlideNums.set(sNum, sl.id);
        }
        if (sNum !== idx + 1) {
          majors.push(`${tag} Slide ${idx + 1}: Slide id "${sl.id}" number s${String(sNum).padStart(2, '0')} does not match 1-based position ${idx + 1}`);
        }
      }
    });

    // Slide 1 Cover (R-TPL-01)
    if (slides[0]?.type !== 'cover') blockers.push(`${tag} Slide 1 (R-TPL-01): Must be type "cover"`);

    // Opening slide check (R-TPL-04)
    const openSlide = slides.find((s) => s.type === 'opening');
    if (!openSlide) {
      majors.push(`${tag} (R-TPL-04): Missing type "opening" slide with central learner question and real visual`);
    } else {
      const openImg = openSlide.plate || openSlide.photo;
      if (!String(openSlide.heading || '').trim().endsWith('?')) {
        majors.push(`${tag} Opening (R-TPL-04): Heading must end with "?"`);
      }
      if (!openImg?.src || !openImg?.alt) {
        blockers.push(`${tag} Opening (R-TPL-04 / R-IMG-01): Opening slide requires plate/photo src and alt`);
      } else if (/\.svg$/i.test(openImg.src)) {
        blockers.push(`${tag} Opening (R-VIS-01): Opening visual must be a raster archival/studio image, never an SVG`);
      } else if (spec.cover?.src && openImg.src === spec.cover.src) {
        majors.push(`${tag} Opening (R-IMG-07): Opening slide reuses exact cover image — pair a distinct visual hook`);
      }
    }

    // Within-lesson duplicate plate image check (R-IMG-07)
    const seenPlateSrcs = new Map();
    slides.forEach((sl, idx) => {
      const src = sl.plate?.src || sl.photo?.src;
      if (!src || sl.type === 'cover') return;
      if (seenPlateSrcs.has(src)) {
        majors.push(`${tag} Slide ${idx + 1} (R-IMG-07): Reuses image "${src}" already shown on ${seenPlateSrcs.get(src)} (0 within-lesson repeats)`);
      } else {
        seenPlateSrcs.set(src, `Slide ${idx + 1}`);
      }
    });

    // Summary & Quiz structure (R-TPL-12 / R-TPL-13)
    const isFinalPart = deck === decks[decks.length - 1];
    const hasExternalQuiz = Array.isArray(spec.quiz?.questions) && spec.quiz.questions.length > 0;
    const summarySlide = hasExternalQuiz ? slides[slides.length - 1] : slides[slides.length - 2];
    const quizSlide = hasExternalQuiz ? null : slides[slides.length - 1];
    const quizQuestions = hasExternalQuiz ? spec.quiz.questions : (quizSlide?.questions || []);
    const quizLabel = hasExternalQuiz ? 'Mastery Quiz (/quiz)' : `${tag} Quiz`;

    if (isFinalPart) {
      if (summarySlide?.type !== 'summary') {
        blockers.push(`${tag} (R-TPL-12): ${hasExternalQuiz ? 'Final' : 'Second-to-last'} slide must be type "summary"`);
      }
      const qCount = quizQuestions.length;
      if (!hasExternalQuiz && quizSlide?.type !== 'quiz') {
        blockers.push(`${tag} (R-TPL-13): Declare top-level spec.quiz.questions (10 Qs) for locked /quiz or a final "quiz" slide`);
      } else if (qCount !== 10) {
        blockers.push(`${quizLabel} (R-TPL-13): Mastery quiz must have exact 10 questions (found ${qCount})`);
      } else {
        const mcAnswers = [];
        let mcRightLongest = 0;
        let mcCount = 0;
        quizQuestions.forEach((q, qi) => {
          const opts = q.options || q.opts;
          const ans = q.answer ?? q.ans;
          if (hasExternalQuiz && (!Number.isInteger(q.slideRef) || q.slideRef < 1 || q.slideRef > slides.length)) {
            majors.push(`${quizLabel} Q${qi + 1}: Missing valid 1-based "slideRef" (1..${slides.length})`);
          }
          if (!q.numeric && (!Array.isArray(opts) || opts.length < 3 || !Number.isInteger(ans) || ans < 0 || ans >= opts.length)) {
            blockers.push(`${quizLabel} Q${qi + 1}: Missing options[] or out-of-bounds answer index (${ans})`);
          } else if (!q.numeric) {
            mcAnswers.push(ans);
            mcCount++;
            const labels = opts.map((o) => stripHtml(typeof o === 'string' ? o : o.label));
            const lens = labels.map((l) => l.length);
            const rLen = lens[ans] || 0;
            const dLens = lens.filter((_, i) => i !== ans);
            const avgD = dLens.reduce((a, b) => a + b, 0) / Math.max(1, dLens.length);
            const maxD = Math.max(...dLens);
            if (rLen > maxD) mcRightLongest++;
            if (avgD > 12 && rLen / avgD > 1.22) {
              majors.push(`${quizLabel} Q${qi + 1} (R-WRT-09): Correct option (${rLen} chars) is ${(rLen / avgD).toFixed(2)}× longer than avg distractor (${Math.round(avgD)} chars)`);
            }
            if (!Array.isArray(q.optionWhy) || q.optionWhy.length !== opts.length) {
              majors.push(`${quizLabel} Q${qi + 1} (R-PED-04): MC quiz question missing "optionWhy[]" matching options length (${opts.length})`);
            } else {
              for (let k = 0; k < opts.length; k++) {
                if (k === ans) continue;
                const ow = typeof q.optionWhy[k] === 'string' ? stripHtml(q.optionWhy[k]) : '';
                if (ow.length < 8) {
                  majors.push(`${quizLabel} Q${qi + 1} (R-PED-04): Distractor option ${k + 1} missing diagnostic "optionWhy[${k}]" feedback`);
                }
              }
            }
            const rightLabel = labels[ans] || '';
            const absDistractors = labels.filter((l, i) => i !== ans && ABSOLUTE_WORD_RE.test(l)).length;
            if (absDistractors >= 2 && !ABSOLUTE_WORD_RE.test(rightLabel)) {
              minors.push(`${quizLabel} Q${qi + 1} (R-WRT-09): ${absDistractors} distractors use absolute words while key does not`);
            }
          }
        });
        if (mcAnswers.length >= 6 && new Set(mcAnswers).size < 2) {
          majors.push(`${quizLabel} (R-PED-03): All MC quiz answers sit at the same index (${mcAnswers[0]}) — balance across A–D`);
        }
        if (mcCount >= 6 && mcRightLongest / mcCount > 0.6) {
          majors.push(`${quizLabel} (R-WRT-09): Correct answer is strictly longest on ${mcRightLongest}/${mcCount} MC items`);
        }
      }
    }

    // Per-slide checks
    slides.forEach((sl, idx) => {
      const sRef = `${tag} Slide ${idx + 1} (${sl.id || sl.type})`;

      // Word budget (R-TPL-10)
      if (!['quiz', 'cover'].includes(sl.type)) {
        const bodyText = [
          sl.heading,
          ...(sl.body || []).map((p) => (typeof p === 'string' ? p : p.html)),
          sl.reveal?.html,
        ].join(' ');
        const wc = wordCount(bodyText);
        if (wc > 215) majors.push(`${sRef} (R-TPL-10): Exceeds ~200-word slide budget (${wc} words)`);
      }

      // Concept heading assertion rule (R-TPL-07)
      if (sl.type === 'concept' && sl.heading) {
        const h = stripHtml(sl.heading);
        if (h.endsWith('?')) majors.push(`${sRef} (R-TPL-07): Concept heading must be an assertion sentence, not a question ("${h}")`);
        if (wordCount(h) < 4) majors.push(`${sRef} (R-TPL-07): Concept heading too short (<4 words: "${h}")`);
      }

      // Formula "where" completeness (R-WRT-08) & single-equation rule (R-SYS-09)
      if (sl.formula?.tex) {
        if (/\\qquad|\\quad.*,.*=|;\s*[A-Za-z\\]+.*=/.test(sl.formula.tex)) {
          majors.push(`${sRef} (R-SYS-09): Pack only one primary equation per formula plate`);
        }
        const where = sl.formula.where || [];
        if (!where.length) {
          blockers.push(`${sRef} (R-WRT-08): Formula missing "where" symbol definitions`);
        } else {
          for (const [sym, def] of where) {
            if (wordCount(def) < 3) majors.push(`${sRef} (R-WRT-08): Symbol "${sym}" definition must be >=3 words with unit ("${def}")`);
          }
        }
      }

      // Numeric placeholder spoiler & truncation check (R-INT-04)
      if (sl.numeric) {
        const ph = String(sl.numeric.placeholder || '');
        const ansNum = Number(sl.numeric.answer);
        if (ph && Number.isFinite(ansNum)) {
          const phNums = [...ph.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
          if (phNums.some((n) => Math.abs(n - ansNum) <= (Number(sl.numeric.tol) || 0.001))) {
            blockers.push(`${sRef} (R-INT-04): Numeric placeholder "${ph}" reveals the exact answer (${ansNum})`);
          }
        }
        if (ph.length > 16) {
          majors.push(`${sRef} (R-SYS-05): Numeric placeholder "${ph}" (${ph.length} chars) exceeds 16-char input budget`);
        }
      }

      // Zero raw inline <svg> (R-VIS-01) and zero raw youtube.com/embed (R-SYS-20)
      const htmlBlob = [sl.rightHtml, sl.controlsHtml, ...(sl.body || []).map((p) => (typeof p === 'string' ? p : p.html))].join(' ');
      if (/<svg[\s>]/i.test(htmlBlob)) {
        blockers.push(`${sRef} (R-VIS-01): Raw inline <svg> inside slide HTML is banned — use archival images, folioDiagram, or chart`);
      }
      if (/youtube\.com\/embed/i.test(htmlBlob)) {
        blockers.push(`${sRef} (R-SYS-20): Raw youtube.com/embed iframe banned — use video-screening (LS-A2 youtube-nocookie facade)`);
      }

      // Check & fault-clinic distractor feedback (R-PED-04)
      if (sl.type === 'check' && Array.isArray(sl.options)) {
        const rights = sl.options.filter((o) => o.right);
        if (rights.length !== 1) blockers.push(`${sRef} (R-PED-04): MC check must have exactly 1 right option`);
        for (const o of sl.options) {
          if (!o.right && (typeof o.miss !== 'string' || stripHtml(o.miss).length < 6)) {
            majors.push(`${sRef} (R-PED-04): Distractor "${stripHtml(o.label).slice(0, 40)}" missing misconception-specific "miss" feedback`);
          }
        }
      }
      if (sl.type === 'fault-clinic' && Array.isArray(sl.faultClinic?.cases)) {
        sl.faultClinic.cases.forEach((c, ci) => {
          if (!Array.isArray(c.options)) return;
          const rights = c.options.filter((o) => o.right);
          if (rights.length !== 1) blockers.push(`${sRef} Case ${ci + 1} (R-PED-04): Fault-clinic case must have exactly 1 right option`);
          for (const o of c.options) {
            if (!o.right && (typeof o.miss !== 'string' || stripHtml(o.miss).length < 6)) {
              majors.push(`${sRef} Case ${ci + 1} (R-PED-04): Fault-clinic distractor missing "miss" feedback`);
            }
          }
        });
      }

      // Hint spoiler check (R-PED-09)
      if (Array.isArray(sl.hintLadder) && sl.hintLadder.length) {
        checkHintSpoilers(sl, sRef, majors);
      }

      // Image alt text & sparkle checks (R-IMG-01, R-IMG-06, R-PL3-04)
      if (sl.photo && (!sl.photo.src || !sl.photo.alt)) blockers.push(`${sRef} (R-IMG-01): Photo missing src or descriptive alt`);
      if (sl.plate && (!sl.plate.src || !sl.plate.alt)) blockers.push(`${sRef} (R-IMG-01): Interactive plate missing src or descriptive alt`);
      if (Array.isArray(sl.plate?.sparkles)) {
        sl.plate.sparkles.forEach((sp, si) => {
          const x = Number(sp?.x);
          const y = Number(sp?.y);
          if (!Number.isFinite(x) || !Number.isFinite(y) || x < 2 || x > 98 || y < 2 || y > 98) {
            majors.push(`${sRef} Sparkle #${si + 1} (R-IMG-06): Invalid coordinate (${sp?.x}, ${sp?.y}) — must be 2..98%`);
          }
          if (!stripHtml(sp?.title) || !stripHtml(sp?.detail)) {
            majors.push(`${sRef} Sparkle #${si + 1} (R-IMG-06): Missing title or detail`);
          }
        });
      }
      if (sl.object360) {
        if (!sl.object360.alt) blockers.push(`${sRef} (R-IMG-01): object360 turntable missing descriptive alt`);
        const hasVid = Boolean(sl.object360.videoSrc);
        const hasFrames = Array.isArray(sl.object360.frames) && sl.object360.frames.length >= 4;
        if (!hasVid && !hasFrames) {
          majors.push(`${sRef} (R-PL3-04): object360 requires either videoSrc or >= 4 frames[]`);
        }
        if (checkAssets && siteDir && hasVid && !existsSync(resolve(siteDir, String(sl.object360.videoSrc).replace(/^\/+/, '')))) {
          majors.push(`${sRef} (R-PL3-04): object360 videoSrc not found on disk: ${sl.object360.videoSrc}`);
        }
      }

      // Folio diagram spatial economy check (R-SYS-21)
      if (sl.folioDiagram?.showRebate === true) {
        majors.push(`R-SYS-21: Slide "${sl.id}" sets folioDiagram.showRebate=true inside a 16:9 slide (creates frame-in-a-frame chrome)`);
      }

      // Player v3/v4 checks (R-PL3-01..05)
      if (hasExternalQuiz && isStudioFormat) {
        if (sl.kicker && ['opening', 'concept', 'video-screening', 'summary'].includes(sl.type)) {
          majors.push(`${sRef} (R-PL3-02): Remove decorative eyebrow kicker "${stripHtml(sl.kicker)}"`);
        }
        if (wordCount(sl.narration) < 12) {
          majors.push(`${sRef} (R-PL3-01): Slide requires natural spoken "narration" script (>= 12 words)`);
        } else if (/<(?:short pause|long pause|breath|heavy breath|exhales|chuckle|sigh|laugh|gasp|cough|throat-clearing|whispers?)>/i.test(String(sl.narration || ''))) {
          majors.push(`${sRef} (R-PL3-01): Inline TTS tag leaked into readable "narration" — keep inline tags strictly in "tts.script"`);
        }
        if (sl.tts && typeof sl.tts === 'object') {
          const tScript = String(sl.tts.script || '').trim();
          const tStyle = String(sl.tts.style || '').trim();
          if (wordCount(tScript.replace(/<[^>]+>/g, ' ')) < 12) {
            majors.push(`${sRef} (R-PL3-01): "tts.script" must contain >= 12 spoken words`);
          }
          for (const m of tScript.matchAll(/<([^<>]+)>/g)) {
            if (!ALLOWED_TTS_TAGS.has(m[1].trim().toLowerCase())) {
              majors.push(`${sRef} (R-PL3-01): Invalid inline TTS tag "<${m[1]}>" in "tts.script"`);
            }
          }
          if (TTS_STAGE_DIR_RE.test(tScript)) {
            majors.push(`${sRef} (R-PL3-01): Legacy bracketed/director stage direction found in "tts.script"`);
          }
          if (tStyle.length > 95) {
            majors.push(`${sRef} (R-PL3-01): "tts.style" exceeds 95 chars (${tStyle.length}) — keep concise turn delivery only`);
          }
          if (TTS_PERSONA_DRIFT_RE.test(tStyle)) {
            majors.push(`${sRef} (R-PL3-01): "tts.style" repeats permanent persona traits — configure voice persona in domain.config.json`);
          }
        }
        if (sl.type === 'cover' && sl.layout === 'full-bleed') {
          if (Array.isArray(sl.body) && sl.body.length > 2) {
            majors.push(`${sRef} (R-TPL-01): Full-bleed Cover allows at most 2 intro paragraphs (found ${sl.body.length})`);
          }
          if (Array.isArray(sl.outcomes) && sl.outcomes.length > 0) {
            majors.push(`${sRef} (R-TPL-01): Full-bleed Cover must not duplicate Hub outcomes list`);
          }
        }
        if (sl.type === 'video-screening' && Array.isArray(sl.videos)) {
          sl.videos.forEach((v, vi) => {
            if (!stripHtml(v.overview)) majors.push(`${sRef} Video ${vi + 1} (R-PL3-03): Missing pre-watch "overview"`);
            if (!Array.isArray(v.watchFor) || v.watchFor.length < 2) {
              majors.push(`${sRef} Video ${vi + 1} (R-PL3-03): Requires >= 2 "watchFor" bullets`);
            }
            if (!Array.isArray(v.segments) || !v.segments.length) {
              majors.push(`${sRef} Video ${vi + 1} (R-PL3-03): Missing transcript-verified "segments[]"`);
            } else {
              for (const seg of v.segments) {
                if (!Number.isFinite(seg.start) || !Number.isFinite(seg.end) || seg.end <= seg.start) {
                  majors.push(`${sRef} Video ${vi + 1} (R-PL3-03): Invalid segment range (${seg.start}..${seg.end})`);
                }
              }
            }
          });
        }
        if (sl.type === 'summary' && sl.cardStyle === 'field-card') {
          if (!Array.isArray(sl.bullets) || sl.bullets.length < 3 || sl.bullets.length > 10) {
            majors.push(`${sRef} (R-PL3-05): Summary card must provide 3–10 plain-English "bullets[]" (found ${sl.bullets?.length || 0})`);
          }
          if (Array.isArray(sl.summaryItems) && sl.summaryItems.length) {
            majors.push(`${sRef} (R-PL3-05): Replace legacy "summaryItems" with direct plain-English "bullets[]"`);
          }
          if (sl.nextUp) {
            majors.push(`${sRef} (R-PL3-05): Remove "nextUp" clutter from Summary slide (use single bottom-right Finish Lesson button)`);
          }
          for (const b of (sl.bullets || [])) {
            const cleanB = stripHtml(b);
            if (/\bnot\s+just\b|\bnot\b[^.]{2,36},?\s*but\b/i.test(cleanB)) {
              majors.push(`${sRef} (R-PL3-05): Avoid "not X, but Y" AI cliché in summary bullet ("${cleanB.slice(0, 70)}")`);
            }
          }
        }
      }
    });
  }

  // Cover vs. Hub outcome sync on non-full-bleed covers (R-TPL-01)
  const specOutcomes = Array.isArray(spec.outcomes) ? spec.outcomes : [];
  const isFullBleedCover = decks[0]?.slides?.[0]?.layout === 'full-bleed';
  if (specOutcomes.length && !isFullBleedCover && decks.length === 1) {
    const coverOutcomes = Array.isArray(decks[0]?.slides?.[0]?.outcomes) ? decks[0].slides[0].outcomes : [];
    if (coverOutcomes.length !== specOutcomes.length) {
      majors.push(`R-TPL-01: Cover slide has ${coverOutcomes.length} outcomes while Hub spec.outcomes has ${specOutcomes.length}`);
    } else {
      specOutcomes.forEach((hubOut, oi) => {
        const a = new Set(contentTokens(hubOut, OUTCOME_STOPWORDS));
        const b = new Set(contentTokens(coverOutcomes[oi] || '', OUTCOME_STOPWORDS));
        const denom = Math.min(a.size, b.size);
        if (denom >= 4) {
          const shared = [...a].filter((t) => b.has(t)).length;
          if (shared / denom < 0.28) {
            majors.push(`R-TPL-01: Cover outcome #${oi + 1} drifts from Hub spec.outcomes[${oi + 1}]`);
          }
        }
      });
    }
  }

  // Prose craft, anti-LLM-tic, typography, and bibliographic guards (R-WRT-02..05, R-FACT-01/05)
  const { prose: learnerProse, expositoryProse, deckProse, citations: citationTexts } = collectLearnerTexts(spec, decks);

  // 1. LLM antithesis cadence ("not X—Y" / "not X; Y")
  const antiHits = [];
  for (const s of expositoryProse) {
    for (const m of s.matchAll(ANTITHESIS_RE)) antiHits.push(m[0]);
  }
  if (antiHits.length >= 5) {
    majors.push(`R-WRT-02: High-frequency LLM antithesis cadence ("not X—Y") found ${antiHits.length} times (e.g., "${antiHits[0]}")`);
  } else if (antiHits.length >= 2) {
    minors.push(`R-WRT-02: Repeated LLM antithesis cadence ("not X—Y") found ${antiHits.length} times (e.g., "${antiHits[0]}")`);
  }

  // 2. Crutch-word density
  const crutchTotals = [];
  let crutchSum = 0;
  const crutchPhraseHits = [];
  for (const [label, re] of CRUTCH_FAMILIES) {
    let count = 0;
    for (const s of learnerProse) count += (s.match(re) || []).length;
    if (count) {
      crutchSum += count;
      crutchTotals.push([label, count]);
    }
  }
  for (const s of learnerProse) {
    for (const m of s.matchAll(CRUTCH_PHRASE_RE)) crutchPhraseHits.push(m[0].toLowerCase());
  }
  if (crutchTotals.some(([, c]) => c >= 6) || crutchSum >= 18) {
    const topStr = crutchTotals.sort((a, b) => b[1] - a[1]).slice(0, 4).map(([l, c]) => `${l} ×${c}`).join(', ');
    minors.push(`R-WRT-02: High crutch-word density (${crutchSum} total: ${topStr})`);
  }
  if (crutchPhraseHits.length) {
    minors.push(`R-WRT-02: Filler intensifier phrase found (${[...new Set(crutchPhraseHits)].join(', ')})`);
  }

  // 3. ASCII hyphen used as minus sign (R-FACT-01)
  const asciiMinusSamples = [];
  for (const s of learnerProse) {
    const plain = stripTex(s);
    for (const m of plain.matchAll(ASCII_MINUS_RE)) {
      asciiMinusSamples.push(plain.slice(Math.max(0, m.index - 2), Math.min(plain.length, m.index + 12)).trim());
    }
  }
  if (asciiMinusSamples.length) {
    majors.push(`R-FACT-01: ASCII hyphen used as minus sign (${[...new Set(asciiMinusSamples)].slice(0, 4).join(', ')}) — use Unicode minus "−" (U+2212)`);
  }

  // 4. Em-dash spacing consistency (R-WRT-04)
  let spacedEm = 0;
  let unspacedEm = 0;
  for (const s of deckProse) {
    spacedEm += (s.match(/\s—\s/g) || []).length;
    unspacedEm += (s.match(/\S—\S/g) || []).length;
  }
  if (spacedEm >= 2 && unspacedEm >= 2) {
    minors.push(`R-WRT-04: Mixed em-dash spacing in deck prose (${spacedEm} spaced vs ${unspacedEm} unspaced)`);
  }

  // 5. PDF-vs-print page leak guard (R-FACT-05)
  for (const s of learnerProse) {
    const m = s.match(/\bpdf\s+p(?:p)?\.?\s*\d+/i);
    if (m) {
      majors.push(`R-FACT-05: Raw "${m[0]}" PDF page index leaked into learner-facing prose`);
      break;
    }
  }
  for (const s of citationTexts) {
    if (/\bpdf\s+p(?:p)?\.?\s*\d+/i.test(s) && !/\bprinted\s+p(?:p)?\.?\s*\d+/i.test(s)) {
      minors.push(`R-FACT-05: Citation still uses PDF page index ("${s.slice(0, 60)}") — verify printed folios`);
      break;
    }
  }

  // Global prose scan
  const fullJson = JSON.stringify(spec);
  const proseJson = fullJson
    .replace(/"tts"\s*:\s*\{[^{}]*\}/g, '""')
    .replace(/"(?:href|url|src|thumbDir|path)"\s*:\s*"[^"]*"/g, '""')
    .replace(/href=\\?"[^"\\]*\\?"/g, '');

  const aiHits = [...new Set((proseJson.match(BANNED_AI_RE) || []).map((w) => w.toLowerCase()))];
  if (aiHits.length) majors.push(`R-WRT-02: Banned AI filler words found: ${aiHits.join(', ')}`);
  if (/\bbegin lesson\s*→\s*or press\b/i.test(proseJson)) {
    majors.push('R-TPL-01: Remove unnecessary "Begin Lesson → or press →" cover CTA fluff');
  }
  if (PICTOGRAPHIC_RE.test(proseJson)) {
    majors.push('R-SYS-07: Banned pictographic/emoji glyph found in learner prose');
  }
  if (spelling === 'us') {
    const ukHits = [...new Set((proseJson.match(UK_RE) || []).map((w) => w.toLowerCase()))];
    if (ukHits.length) majors.push(`R-WRT-05: British spellings found (expected American): ${ukHits.join(', ')}`);
  }
  const figHits = [...new Set((proseJson.match(FIGURATIVE_RE) || []).map((w) => w.toLowerCase()))];
  if (figHits.length) majors.push(`R-WRT-03: Figurative mechanical verbs found: ${figHits.join(', ')}`);

  // Solo Hub checks (R-HUB-01..03)
  if (Array.isArray(spec.hub?.discussionPrompts) && spec.hub.discussionPrompts.length > 0) {
    majors.push('R-HUB-01: Solo Lesson Hub must not include classroom "discussionPrompts"');
  }
  const pubReadings = Array.isArray(spec.hub?.readings?.publicLinks)
    ? spec.hub.readings.publicLinks
    : (Array.isArray(spec.hub?.readings) ? spec.hub.readings : []);
  for (const r of pubReadings) {
    const url = String(r?.url || r?.href || '').trim();
    const label = stripHtml(r?.title || r?.label || '');
    if (!/^https?:\/\//i.test(url)) {
      majors.push(`R-HUB-02: Hub reading "${label || 'item'}" missing live https:// URL`);
    }
    if (/\b(?:coming soon|not available|unavailable)\b/i.test(`${label} ${stripHtml(r?.note || r?.why || '')}`)) {
      majors.push(`R-HUB-02: Hub reading "${label}" appears unavailable`);
    }
  }
  if (Array.isArray(spec.hub?.assignment?.tasks)) {
    const seenHwIds = new Set();
    spec.hub.assignment.tasks.forEach((t, ti) => {
      const hRef = `Hub Homework #${ti + 1} (${t?.id || 'item'})`;
      if (!t?.id) majors.push(`${hRef} (R-HUB-03): Missing stable task "id"`);
      else if (seenHwIds.has(t.id)) majors.push(`${hRef} (R-HUB-03): Duplicate homework id "${t.id}"`);
      else seenHwIds.add(t.id);
      if (t?.scoring && !['correctness', 'completion'].includes(t.scoring)) {
        majors.push(`${hRef} (R-HUB-03): Invalid scoring mode "${t.scoring}"`);
      }
      if (t?.type && !EXTENDED_HW_ENGINES.has(t.type)) {
        majors.push(`${hRef} (R-HUB-03): Unknown homework engine "${t.type}"`);
      }
    });
  }

  // Provenance check for referenced local lesson images (R-IMG-01 / R-IMG-02)
  if (checkAssets && siteDir) {
    const escapedBase = escapeRegExp(assetBasePath);
    const imgRe = new RegExp(`${escapedBase}([a-zA-Z0-9._/-]+\\.(?:webp|png|jpe?g|avif))`, 'g');
    const imgPaths = [...new Set([...fullJson.matchAll(imgRe)].map((m) => m[1]))];
    const baseSub = assetBasePath.replace(/^\/+/, '');
    for (const rel of imgPaths) {
      if (rel.startsWith('thumbs/')) continue;
      const absImg = resolve(siteDir, baseSub, rel);
      const absJson = absImg.replace(/\.(webp|png|jpe?g|avif)$/i, '.json');
      if (!existsSync(absImg)) {
        majors.push(`R-IMG-01: Referenced image not found on disk: ${assetBasePath}${rel}`);
      } else if (!existsSync(absJson)) {
        minors.push(`R-IMG-02: Missing companion provenance JSON for ${assetBasePath}${rel}`);
      }
    }
  }

  // Non-root concept-to-check density advisory for non-studio decks
  const allSlides = decks.flatMap((d) => d.slides || []);
  if (!isRoot && !isStudioFormat) {
    const conceptCount = allSlides.filter((s) => CONCEPT_SLIDE_TYPES.has(s.type)).length;
    const gradedCheckCount = allSlides.filter((s) => (s.type === 'check' && s.role !== 'warmup') || s.type === 'fault-clinic').length;
    const neededChecks = Math.ceil(conceptCount / 2);
    if (conceptCount >= 2 && gradedCheckCount < neededChecks) {
      majors.push(`R-PED-08: Non-root lesson has ${gradedCheckCount} concept checks for ${conceptCount} concept slides (require >= ${neededChecks})`);
    }
  }

  // Pluggable domain lint rules hook (`config.extensions.domainLintRulesModule`)
  const activeDomainFn = domainLintFn || (config ? await loadDomainLintRules(config) : null);
  if (activeDomainFn) {
    const domainRes = await activeDomainFn(spec, {
      id: lessonId,
      config,
      decks,
      slides: allSlides,
      prose: learnerProse,
      expositoryProse,
    });
    if (domainRes && typeof domainRes === 'object') {
      if (Array.isArray(domainRes.blockers)) blockers.push(...domainRes.blockers);
      if (Array.isArray(domainRes.majors)) majors.push(...domainRes.majors);
      if (Array.isArray(domainRes.minors)) minors.push(...domainRes.minors);
    }
  }

  return {
    id: lessonId,
    pass: blockers.length === 0 && majors.length === 0,
    blockers,
    majors,
    minors,
  };
}

export async function lintSpecFile(specPath, opts = {}) {
  const resolved = resolve(specPath);
  const fallbackId = opts.id || basename(dirname(resolved));
  if (!existsSync(resolved)) {
    return { id: fallbackId, pass: false, blockers: [`Missing ${resolved}`], majors: [], minors: [] };
  }
  let spec;
  try {
    spec = JSON.parse(readFileSync(resolved, 'utf8'));
  } catch (err) {
    return { id: fallbackId, pass: false, blockers: [`Invalid JSON in ${resolved}: ${err.message}`], majors: [], minors: [] };
  }
  return lintSpec(spec, { ...opts, id: spec.id || fallbackId });
}

const REUSE_SKIP_KEYS = new Set([
  'readings', 'notebook', 'sources', 'printCitations', 'referenceNotes', 'errata',
  'clearedSources', 'sourceUrl', 'archive', 'url', 'href', 'citation',
]);
const ASSET_IMAGE_RE = /\/assets\/[^\s"'<>)]+\.(?:webp|png|jpe?g|avif|gif)/gi;
const IMG_TAG_SRC_RE = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;

function collectSpecImagePaths(node, out) {
  if (typeof node === 'string') {
    for (const m of node.matchAll(ASSET_IMAGE_RE)) {
      const clean = m[0].split(/[?#]/)[0];
      if (!/\/thumbs\//i.test(clean)) out.add(clean);
    }
    for (const m of node.matchAll(IMG_TAG_SRC_RE)) {
      const clean = String(m[1] || '').trim().split(/[?#]/)[0];
      if (clean && !/\/thumbs\//i.test(clean) && /\.(?:webp|png|jpe?g|avif|gif)$/i.test(clean)) {
        out.add(clean);
      }
    }
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectSpecImagePaths(item, out);
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (REUSE_SKIP_KEYS.has(k)) continue;
      collectSpecImagePaths(v, out);
    }
  }
}

/**
 * Audit cross-curriculum image reuse across all lessons under `lessonsDir` (R-IMG-07).
 */
export function auditImageReuse(lessonsDir, { minReuse = 3 } = {}) {
  const dir = resolve(lessonsDir);
  const lessonIds = existsSync(dir)
    ? readdirSync(dir)
        .filter((d) => existsSync(resolve(dir, d, 'spec.json')))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    : [];

  const usageMap = new Map();
  for (const id of lessonIds) {
    const spec = JSON.parse(readFileSync(resolve(dir, id, 'spec.json'), 'utf8'));
    const imgs = new Set();
    collectSpecImagePaths(spec, imgs);
    for (const imgPath of imgs) {
      if (!usageMap.has(imgPath)) usageMap.set(imgPath, []);
      usageMap.get(imgPath).push(spec.id || id);
    }
  }

  let usedOnce = 0;
  let usedTwice = 0;
  const overused = [];
  for (const [imgPath, lessons] of usageMap.entries()) {
    if (lessons.length === 1) usedOnce++;
    else if (lessons.length === 2) usedTwice++;
    if (lessons.length >= minReuse) overused.push({ path: imgPath, count: lessons.length, lessons });
  }
  overused.sort((a, b) => (b.count - a.count) || a.path.localeCompare(b.path));

  return {
    rule: 'R-IMG-07',
    threshold: minReuse,
    lessonsScanned: lessonIds.length,
    uniqueImages: usageMap.size,
    usedOnce,
    usedTwice,
    overBudgetCount: overused.length,
    overused,
    pass: overused.length === 0,
  };
}

function parseCliArgs(argv) {
  const opts = {
    configPath: null,
    lessonsDir: resolve(process.cwd(), 'content/lessons'),
    siteDir: resolve(process.cwd(), 'site'),
    all: false,
    auditReuse: false,
    minReuse: null,
    strict: false,
    json: false,
    targets: [],
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--config' && argv[i + 1]) opts.configPath = resolve(argv[++i]);
    else if (arg === '--lessons-dir' && argv[i + 1]) opts.lessonsDir = resolve(argv[++i]);
    else if (arg === '--site-dir' && argv[i + 1]) opts.siteDir = resolve(argv[++i]);
    else if (arg === '--all') opts.all = true;
    else if (arg === '--audit-reuse') opts.auditReuse = true;
    else if (arg === '--min' && argv[i + 1]) opts.minReuse = Number(argv[++i]);
    else if (arg === '--strict') opts.strict = true;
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
      if (opts.help || (!opts.all && !opts.auditReuse && opts.targets.length === 0)) {
        console.log('Usage: node packages/scripts/lint/spec-lint.mjs (<ID | spec.json> | --all | --audit-reuse) [--config domain.config.json] [--lessons-dir dir] [--site-dir dir] [--json]');
        process.exit(opts.help ? 0 : 1);
      }

      const defaultCfg = resolve(process.cwd(), 'domain.config.json');
      const cfgPath = opts.configPath || (existsSync(defaultCfg) ? defaultCfg : null);
      const config = await loadDomainConfigNode(cfgPath, { allowMissing: true });

      if (opts.auditReuse) {
        const minReuse = Number.isInteger(opts.minReuse) && opts.minReuse >= 2
          ? opts.minReuse
          : (config.archives?.maxCurriculumReuse || 2) + 1;
        const report = auditImageReuse(opts.lessonsDir, { minReuse });
        if (opts.json) {
          console.log(JSON.stringify(report, null, 2));
        } else {
          console.log('=== Lesson Studio · Cross-Curriculum Image Reuse Audit (R-IMG-07) ===');
          console.log(`Lessons scanned: ${report.lessonsScanned} | Unique images: ${report.uniqueImages} | 1x: ${report.usedOnce} | 2x: ${report.usedTwice} | >=${minReuse}x: ${report.overBudgetCount}`);
          for (const item of report.overused) {
            console.log(`  ${String(item.count).padStart(2)}x  ${item.path}  (${item.lessons.join(', ')})`);
          }
        }
        process.exit(opts.strict && !report.pass ? 1 : 0);
      }

      const domainLintFn = await loadDomainLintRules(config);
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
      const results = [];
      for (const item of items) {
        results.push(await lintSpecFile(item.path, {
          id: item.id,
          siteDir: opts.siteDir,
          checkAssets,
          config,
          domainLintFn,
        }));
      }

      const failed = results.filter((r) => !r.pass).length;
      if (opts.json) {
        console.log(JSON.stringify({ total: results.length, failed, results }, null, 2));
      } else {
        for (const r of results) {
          console.log(`[${r.pass ? 'PASS' : 'FAIL'}] spec-lint ${r.id} (blockers: ${r.blockers.length}, majors: ${r.majors.length}, minors: ${r.minors.length})`);
          for (const b of r.blockers) console.log(`   BLOCKER: ${b}`);
          for (const m of r.majors) console.log(`   MAJOR:   ${m}`);
          for (const mi of r.minors) console.log(`   MINOR:   ${mi}`);
        }
      }
      process.exit(failed > 0 ? 1 : 0);
    } catch (err) {
      console.error(`ERROR [spec-lint]: ${err.message}`);
      process.exit(1);
    }
  })();
}
