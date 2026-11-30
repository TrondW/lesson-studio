#!/usr/bin/env node
/**
 * Lesson Studio · Deterministic Psychometric Quiz & Exam Linter (quiz-lint.mjs)
 *
 * Enforces `R-QZ-01..07` (Haladyna-Downing-Rodriguez, NBME item-writing standards,
 * Biggs Constructive Alignment, Bloom/DOK hygiene, Roediger & Butler feedback):
 *   - Key position balance & consecutive run caps
 *   - Option length parity (key <= 1.22× average distractor length)
 *   - Pure numeric/unit option logical sort (ascending or descending)
 *   - AOTA/NOTA/Type-K, unbolded negative stem, grammatical article, clang, and absolute-word checks
 *   - `slideRef` range + non-cover + lexical grounding against the referenced slide
 *   - Cross-item clueing detection within a question set
 *   - Quiz <-> Exam and Homework <-> Exam anti-cloning
 *   - Complete 4-element `optionWhy[]` diagnostic feedback and core `why`
 *
 * Usage:
 *   node packages/scripts/lint/quiz-lint.mjs <ID | path/to/spec.json> [--lessons-dir content/lessons]
 *   node packages/scripts/lint/quiz-lint.mjs --all [--lessons-dir content/lessons]
 *   node packages/scripts/lint/quiz-lint.mjs --exam <exam.json|exam.mjs> [--lessons-dir content/lessons]
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AOTA_RE = /\b(?:all of the above|none of the above|all the above|none of these|both\s+[a-d]\s+and\s+[a-d]|[a-d]\s+and\s+[a-d]\s+only)\b/i;
const ABSOLUTE_RE = /\b(?:always|never|only|every|all|none|completely|impossible|strictly|solely|guaranteed|entirely)\b/i;
const NEG_STEM_RE = /\b(?:not|except|least|never|incorrect|false)\b/i;
const NEG_BOLD_RE = /\b(?:NOT|EXCEPT|LEAST|NEVER|INCORRECT|FALSE)\b|<(?:strong|b|em)>\s*(?:not|except|least|never|incorrect|false)\b/i;
const BANNED_AI_RE = /\b(delve|delving|crucial|crucially|seamless|seamlessly|elevate|elevating|unlock|unlocking|unlocked|effortless|effortlessly|masterpiece|journey|testament|tapestry|game-changer|dive into|ever-evolving|razor-sharp)\b/gi;

const STOPWORDS = new Set(
  'about,above,across,after,against,almost,along,already,also,although,always,among,another,around,because,become,before,behind,being,below,between,beyond,cannot,change,changes,choice,choose,closer,comes,could,detail,different,during,either,enough,every,field,first,front,given,ground,inside,instead,into,keeps,larger,least,looks,makes,making,means,middle,might,minutes,more,most,moves,moving,much,need,needs,never,object,often,only,other,outside,over,paper,part,place,plane,plate,point,produce,rather,reach,reading,really,record,remains,result,right,same,second,seconds,setting,short,should,shows,since,single,slide,small,smaller,some,something,space,speed,stage,stand,start,stays,still,strong,subject,subjects,surface,takes,taking,their,there,these,thing,think,those,three,through,times,together,toward,turns,under,until,using,usually,very,what,when,where,which,while,whole,whose,wider,without,would,wrong,years,your'.split(',')
);

const MAX_KEY_LENGTH_RATIO = 1.22;

export function stripHtml(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractTokens(s, minLen = 5) {
  return [...new Set(
    (stripHtml(s).toLowerCase().match(/[a-z0-9]+/g) || [])
      .filter((w) => w.length >= minLen && !STOPWORDS.has(w))
  )];
}

export function slideTextBlob(sl) {
  if (!sl) return '';
  const parts = [
    sl.title, sl.heading, sl.narration, sl.notes, sl.question, sl.why, sl.closing,
    ...(Array.isArray(sl.body) ? sl.body.map((b) => (typeof b === 'string' ? b : b?.html || b?.text)) : []),
    ...(Array.isArray(sl.bullets) ? sl.bullets : []),
    ...(Array.isArray(sl.takeaways) ? sl.takeaways : []),
    sl.plate?.caption, sl.plate?.back?.title, sl.plate?.back?.maker, sl.plate?.back?.description,
    ...(sl.plate?.sparkles || []).flatMap((sp) => [sp.title, sp.detail]),
    sl.photo?.caption, sl.photo?.alt,
    sl.object360?.back?.description,
    ...(sl.stages || []).flatMap((st) => [st.title, st.body, st.text]),
    ...(sl.columns || []).flatMap((c) => [c.heading, c.title, c.body]),
    ...(sl.faultClinic?.cases || []).flatMap((c) => [c.symptom, c.remedy]),
    ...(sl.videos || []).flatMap((v) => [v.title, v.overview, ...(v.watchFor || [])]),
  ];
  return stripHtml(parts.filter(Boolean).join(' '));
}

export function parsePureNumericOption(raw) {
  const s = stripHtml(raw).trim();
  // Pure fraction (e.g. "1/125 s", "1/4")
  let m = s.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\s*([a-zA-Z%°]+)?$/);
  if (m && Number(m[2]) !== 0) {
    return { kind: `frac:${(m[3] || '').toLowerCase()}`, val: Number(m[1]) / Number(m[2]) };
  }
  // Ratio / prefix notation (e.g. "f/2.8", "1:4")
  m = s.match(/^([a-zA-Z]+)\/(\d+(?:\.\d+)?)$/);
  if (m) return { kind: `prefix:${m[1].toLowerCase()}`, val: Number(m[2]) };
  // Pure number with optional SI/general unit
  m = s.match(/^([+−-]?\d+(?:\.\d+)?)\s*(nm|µm|mm|cm|m|km|ms|s|sec|min|hr|Hz|kHz|MHz|GHz|Pa|kPa|MPa|dB|N|J|kJ|W|kW|V|mV|A|mA|Ω|mol|g|kg|°[CF]|K|%|stops?|EV|px|pts?)?(?:\s+(?:faster|slower|higher|lower|more|less))?$/i);
  if (m) {
    return {
      kind: `num:${(m[2] || '').toLowerCase()}`,
      val: Number(m[1].replace('−', '-')),
    };
  }
  return null;
}

export function checkNumericOrder(opts) {
  const parsed = opts.map(parsePureNumericOption);
  if (parsed.some((p) => !p)) return true;
  const firstKind = parsed[0].kind;
  if (!parsed.every((p) => p.kind === firstKind)) return true;
  const vals = parsed.map((p) => p.val);
  const asc = vals.every((v, i) => i === 0 || v >= vals[i - 1]);
  const desc = vals.every((v, i) => i === 0 || v <= vals[i - 1]);
  return asc || desc;
}

/**
 * Audit a question set (lesson quiz or course exam) against R-QZ-01..07.
 */
export function auditQuestionSet({
  label = 'QUIZ',
  questions = [],
  isExam = false,
  slides = null,
  lessonMap = null,
  enforceStyle = true,
  maxLengthRatio = MAX_KEY_LENGTH_RATIO,
} = {}) {
  const blockers = [];
  const majors = [];
  const minors = [];

  const n = questions.length;
  const dist = [0, 0, 0, 0];
  let rightLongest = 0;
  let absDistItems = 0;
  let clangItems = 0;
  let maxRun = 1;
  let curRun = 1;
  let prevAns = -1;

  questions.forEach((q, qi) => {
    const qRef = `${label} Q${qi + 1}`;
    const stem = stripHtml(q.q || q.question || '');
    const opts = (q.options || q.opts || []).map((o) => stripHtml(typeof o === 'string' ? o : o?.label));
    const ans = q.answer ?? q.ans;

    if (!stem || stem.length < 15) blockers.push(`${qRef} (R-QZ-03): Missing or too-short stem`);
    if (opts.length !== 4) blockers.push(`${qRef} (R-QZ-04): Expected 4 options (found ${opts.length})`);
    if (!Number.isInteger(ans) || ans < 0 || ans >= opts.length) {
      blockers.push(`${qRef} (R-QZ-01): Out-of-bounds answer index (${ans})`);
      return;
    }

    dist[ans]++;
    if (ans === prevAns) {
      curRun++;
      if (curRun > maxRun) maxRun = curRun;
    } else {
      curRun = 1;
      prevAns = ans;
    }

    // 1. AOTA / NOTA / Type-K ban (R-QZ-04)
    opts.forEach((opt, oi) => {
      if (AOTA_RE.test(opt)) {
        majors.push(`${qRef} Opt ${oi + 1} (R-QZ-04): Banned AOTA/NOTA/Type-K option ("${opt}")`);
      }
    });

    // 2. Unbolded negative exclusion stem (R-QZ-03)
    if (NEG_STEM_RE.test(stem) && !NEG_BOLD_RE.test(q.q || q.question || '')) {
      if (/\b(?:which|what)\b[^?]{0,80}\b(?:not|except|least|never|incorrect|false)\b/i.test(stem)) {
        majors.push(`${qRef} (R-QZ-03): Negative exclusion stem without capitalized/bolded NOT/EXCEPT/LEAST ("${stem.slice(0, 85)}")`);
      }
    }

    // 3. AI-slop style check (R-WRT-02)
    const fullBlob = [stem, ...opts, stripHtml(q.why || ''), ...(q.optionWhy || []).map(stripHtml)].join(' ');
    if (enforceStyle) {
      const aiHits = [...new Set((fullBlob.match(BANNED_AI_RE) || []).map((w) => w.toLowerCase()))];
      if (aiHits.length) {
        majors.push(`${qRef} (R-WRT-02): Banned AI filler word(s) found: ${aiHits.join(', ')}`);
      }
    }

    // 4. Option length parity (R-QZ-04, <= 1.22x)
    const lens = opts.map((o) => o.length);
    const rLen = lens[ans];
    const dLens = lens.filter((_, i) => i !== ans);
    const avgD = dLens.reduce((a, b) => a + b, 0) / Math.max(1, dLens.length);
    const maxD = Math.max(...dLens, 1);
    const minAll = Math.max(1, Math.min(...lens));
    if (rLen > maxD) rightLongest++;
    if (avgD > 12 && rLen / avgD > maxLengthRatio) {
      majors.push(`${qRef} (R-QZ-04): Key (${rLen} chars) is ${(rLen / avgD).toFixed(2)}× longer than avg distractor (${Math.round(avgD)} chars; cap ${maxLengthRatio}×)`);
    }
    if (minAll > 12 && Math.max(...lens) / minAll > 2.35) {
      minors.push(`${qRef} (R-QZ-04): Wide option length spread (${minAll}..${Math.max(...lens)} chars) — tighten toward parallel lengths`);
    }

    // 5. Pure numeric/unit logical sort (R-QZ-04)
    if (!checkNumericOrder(opts)) {
      majors.push(`${qRef} (R-QZ-04): Purely numeric/unit options are not sorted ascending or descending (${opts.join(' | ')})`);
    }

    // 6. Grammatical article cue check ("... an")
    if (/\b(?:an)\s*$/i.test(stem)) {
      const vowelStarts = opts.filter((o) => /^[aeiou]/i.test(o)).length;
      if (vowelStarts === 1) {
        majors.push(`${qRef} (R-QZ-04): Grammatical cue — stem ends with "an" and only 1 option begins with a vowel`);
      }
    }

    // 7. Absolute-word giveaway exclusively in distractors (R-QZ-04)
    const rightAbs = ABSOLUTE_RE.test(opts[ans]);
    const distAbsCount = opts.filter((o, i) => i !== ans && ABSOLUTE_RE.test(o)).length;
    if (distAbsCount >= 1 && !rightAbs) {
      absDistItems++;
      if (distAbsCount >= 2) {
        majors.push(`${qRef} (R-QZ-04): ${distAbsCount} distractors use absolute words (always/never/only/all/none) while the key does not`);
      }
    }

    // 8. Stem-to-key clang association (R-QZ-04)
    const stemToks = extractTokens(stem, 6);
    const rightLower = opts[ans].toLowerCase();
    const distLowers = opts.filter((_, i) => i !== ans).map((o) => o.toLowerCase());
    const clangs = stemToks.filter((t) => rightLower.includes(t) && distLowers.every((d) => !d.includes(t)));
    if (clangs.length > 0) {
      clangItems++;
      if (clangs.length >= 2) {
        minors.push(`${qRef} (R-QZ-04): Multiple stem->key clang echoes (${clangs.slice(0, 3).join(', ')}) absent from all distractors`);
      }
    }

    // 9. Diagnostic `why` and 4-element `optionWhy[]` completeness (R-QZ-05)
    if (!stripHtml(q.why) || stripHtml(q.why).length < 18) {
      majors.push(`${qRef} (R-QZ-05): Missing or too-thin core "why" explanation (>= 18 chars)`);
    }
    if (!Array.isArray(q.optionWhy) || q.optionWhy.length !== opts.length) {
      majors.push(`${qRef} (R-QZ-05): Missing 4-element per-option "optionWhy[]" diagnostic feedback`);
    } else {
      const seenOW = new Set();
      q.optionWhy.forEach((ow, oi) => {
        const clean = stripHtml(ow);
        if (clean.length < 12) {
          majors.push(`${qRef} optionWhy[${oi}] (R-QZ-05): Diagnostic feedback too short or empty (>= 12 chars)`);
        } else if (seenOW.has(clean.toLowerCase())) {
          majors.push(`${qRef} optionWhy[${oi}] (R-QZ-05): Duplicate copy-pasted optionWhy text`);
        } else {
          seenOW.add(clean.toLowerCase());
        }
      });
    }

    // 10. `slideRef` & Provenance Grounding (R-QZ-01)
    let targetSlides = slides;
    let refLessonId = label;
    if (isExam && lessonMap) {
      if (!q.lessonRef || !lessonMap.has(q.lessonRef)) {
        blockers.push(`${qRef} (R-QZ-01): Missing or invalid exam "lessonRef" (${q.lessonRef})`);
      } else {
        targetSlides = lessonMap.get(q.lessonRef).slides;
        refLessonId = q.lessonRef;
      }
    }
    if (targetSlides && targetSlides.length) {
      const sRefNum = Number(q.slideRef);
      if (!Number.isInteger(sRefNum) || sRefNum < 1 || sRefNum > targetSlides.length) {
        majors.push(`${qRef} (R-QZ-01): Missing or out-of-range slideRef (${q.slideRef} for ${refLessonId}, 1..${targetSlides.length})`);
      } else {
        const refSlide = targetSlides[sRefNum - 1];
        if (refSlide.type === 'cover') {
          majors.push(`${qRef} (R-QZ-01): slideRef=${sRefNum} points to Cover slide instead of a teaching slide`);
        }
        const qToks = extractTokens(`${stem} ${opts[ans]}`, 5);
        const sBlob = slideTextBlob(refSlide).toLowerCase();
        const overlap = qToks.filter((t) => sBlob.includes(t));
        if (qToks.length >= 4 && overlap.length === 0) {
          majors.push(`${qRef} (R-QZ-01): Zero keyword overlap between question/key and referenced Slide ${sRefNum} ("${refSlide.title || refSlide.id}") — verify slideRef`);
        }
      }
    }
  });

  // Set-level key balance & run checks (R-QZ-04)
  if (!isExam && n === 10) {
    if (dist.some((c) => c < 2 || c > 3)) {
      majors.push(`${label} (R-QZ-04): Unbalanced 10-Q answer key distribution [${dist.join(',')}] — every letter A–D must appear 2–3 times`);
    }
    if (maxRun >= 3) {
      minors.push(`${label} (R-QZ-04): Answer key repeats ${maxRun} times consecutively — break runs >= 3`);
    }
    if (rightLongest > 4) {
      majors.push(`${label} (R-QZ-04): Key is strictly longest on ${rightLongest}/10 items (max 4/10)`);
    }
    if (absDistItems >= 3) {
      majors.push(`${label} (R-QZ-04): ${absDistItems}/10 items use absolute words exclusively in distractors (max 2/10)`);
    }
    if (clangItems >= 4) {
      majors.push(`${label} (R-QZ-04): ${clangItems}/10 items have stem->key clang echoes absent from distractors (max 3/10)`);
    }
  } else if (isExam && n >= 20) {
    const ideal = n / 4;
    const minBand = Math.floor(ideal * 0.85);
    const maxBand = Math.ceil(ideal * 1.15);
    if (dist.some((c) => c < minBand || c > maxBand)) {
      blockers.push(`${label} (R-QZ-04): Unbalanced ${n}-Q exam answer key distribution [${dist.join(',')}] — require ${minBand}–${maxBand} per letter A–D`);
    }
    if (maxRun >= 4) {
      majors.push(`${label} (R-QZ-04): Exam answer key repeats ${maxRun} times consecutively (max run 3)`);
    }
    if (rightLongest > Math.ceil(n * 0.30)) {
      blockers.push(`${label} (R-QZ-04): Key is strictly longest on ${rightLongest}/${n} exam items (max ${Math.ceil(n * 0.30)}/${n})`);
    }
    if (absDistItems >= Math.ceil(n * 0.16)) {
      majors.push(`${label} (R-QZ-04): ${absDistItems}/${n} exam items use absolute words exclusively in distractors`);
    }
    if (clangItems >= Math.ceil(n * 0.20)) {
      majors.push(`${label} (R-QZ-04): ${clangItems}/${n} exam items have stem->key clang echoes`);
    }
  }

  // Cross-question clueing check within same set (R-QZ-04)
  for (let i = 0; i < n; i++) {
    const ansI = questions[i].answer ?? questions[i].ans;
    const optsI = (questions[i].options || questions[i].opts || []).map((o) => stripHtml(typeof o === 'string' ? o : o?.label));
    const keyToksI = extractTokens(optsI[ansI] || '', 6);
    if (keyToksI.length < 3) continue;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const stemJ = stripHtml(questions[j].q || questions[j].question || '').toLowerCase();
      const hits = keyToksI.filter((t) => stemJ.includes(t));
      if (hits.length >= 3 && hits.length / keyToksI.length >= 0.6) {
        minors.push(`${label} Q${i + 1}<->Q${j + 1} (R-QZ-04): Possible cross-question clueing — Q${j + 1} stem shares ${hits.length} key terms (${hits.slice(0, 4).join(', ')}) with Q${i + 1}'s answer`);
      }
    }
  }

  return {
    label,
    n,
    dist,
    rightLongest,
    absDistItems,
    clangItems,
    maxRun,
    pass: blockers.length === 0 && majors.length === 0,
    blockers,
    majors,
    minors,
  };
}

/**
 * Audit auxiliary checks (inline slide checks & homework questions) in a spec for AOTA/absolute giveaways
 * and check quiz <-> inline check anti-cloning (R-QZ-06).
 */
export function auditLessonSpecQuiz(spec, { label = null, enforceStyle = true } = {}) {
  const id = label || spec?.id || 'LESSON';
  const slides = spec.deck?.slides || spec.decks?.flatMap((d) => d.slides || []) || spec.slides || [];
  const quizQs = spec.quiz?.questions || slides.find((s) => s.type === 'quiz')?.questions || [];

  const res = auditQuestionSet({
    label: id,
    questions: quizQs,
    isExam: false,
    slides,
    enforceStyle,
  });

  // Check inline slide checks for AOTA / absolute giveaways and quiz anti-cloning
  const inlineStems = [];
  slides.forEach((sl, idx) => {
    if (sl.type === 'check' && Array.isArray(sl.options)) {
      const rIdx = sl.options.findIndex((o) => o.right);
      const opts = sl.options.map((o) => stripHtml(o.label));
      if (opts.some((o) => AOTA_RE.test(o))) {
        res.majors.push(`${id} Slide ${idx + 1} check (R-QZ-04): AOTA/NOTA banned`);
      }
      if (rIdx >= 0) {
        const dAbs = opts.filter((o, i) => i !== rIdx && ABSOLUTE_RE.test(o)).length;
        if (dAbs >= 2 && !ABSOLUTE_RE.test(opts[rIdx])) {
          res.majors.push(`${id} Slide ${idx + 1} check (R-QZ-04): ${dAbs} distractors use absolute words while key does not`);
        }
      }
      if (sl.question) {
        inlineStems.push({ slideNum: idx + 1, toks: new Set(extractTokens(sl.question, 4)) });
      }
    }
  });

  quizQs.forEach((q, qi) => {
    const qToks = extractTokens(q.q || q.question || '', 4);
    if (qToks.length < 4) return;
    for (const ic of inlineStems) {
      const shared = qToks.filter((t) => ic.toks.has(t)).length;
      const denom = Math.min(qToks.length, ic.toks.size);
      if (denom >= 4 && shared / denom >= 0.72) {
        res.majors.push(`${id} Q${qi + 1} (R-QZ-06): Near-verbatim clone of inline Slide ${ic.slideNum} check (${shared}/${denom} overlapping terms)`);
      }
    }
  });

  res.pass = res.blockers.length === 0 && res.majors.length === 0;
  return res;
}

/**
 * Audit a course exam against R-QZ-01..07 and anti-cloning against all course lesson quizzes/homeworks.
 */
export function auditExamQuestions(exam, lessonMap = new Map(), { label = 'EXAM', enforceStyle = true } = {}) {
  const questions = exam?.questions || [];
  const res = auditQuestionSet({
    label,
    questions,
    isExam: true,
    lessonMap: lessonMap.size ? lessonMap : null,
    enforceStyle,
  });

  if (lessonMap.size > 0) {
    const quizIndex = [];
    const hwIndex = [];
    for (const [lid, data] of lessonMap.entries()) {
      (data.quiz || []).forEach((lq, lqi) => {
        quizIndex.push({ lid, lqi: lqi + 1, toks: new Set(extractTokens(lq.q || lq.question || '', 4)) });
      });
      for (const t of (data.spec?.hub?.assignment?.tasks || [])) {
        const hwItems = [
          ...(Array.isArray(t.questions) ? t.questions.map((x, idx) => ({ tag: `${t.id}#q${idx + 1}`, txt: x.question || x.q })) : []),
          ...(Array.isArray(t.rows) ? t.rows.map((x, idx) => ({ tag: `${t.id}#${x.id || idx + 1}`, txt: `${x.given || ''} ${x.scenario || ''}` })) : []),
          ...(t.question ? [{ tag: t.id || 'hw', txt: t.question }] : []),
        ];
        for (const item of hwItems) {
          hwIndex.push({ lid, tag: item.tag, toks: new Set(extractTokens(item.txt, 4)) });
        }
      }
    }

    questions.forEach((eq, eqi) => {
      const etoks = extractTokens(eq.q || eq.question || '', 4);
      if (etoks.length < 4) return;
      for (const lq of quizIndex) {
        const shared = etoks.filter((t) => lq.toks.has(t)).length;
        const denom = Math.min(etoks.length, lq.toks.size);
        if (denom >= 4 && shared / denom >= 0.72) {
          res.majors.push(`${label} Q${eqi + 1} (R-QZ-06): Near-verbatim clone of ${lq.lid} Quiz Q${lq.lqi} (${shared}/${denom} overlapping terms)`);
        }
      }
      for (const hq of hwIndex) {
        const shared = etoks.filter((t) => hq.toks.has(t)).length;
        const denom = Math.min(etoks.length, hq.toks.size);
        if (denom >= 4 && shared / denom >= 0.72) {
          res.majors.push(`${label} Q${eqi + 1} (R-QZ-06): Near-verbatim clone of ${hq.lid} Homework ${hq.tag} (${shared}/${denom} overlapping terms)`);
        }
      }
    });
  }

  res.pass = res.blockers.length === 0 && res.majors.length === 0;
  return res;
}

function parseCliArgs(argv) {
  const opts = {
    all: false,
    lessonsDir: resolve(process.cwd(), 'content/lessons'),
    examPaths: [],
    targets: [],
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all') opts.all = true;
    else if (arg === '--lessons-dir' && argv[i + 1]) opts.lessonsDir = resolve(argv[++i]);
    else if (arg === '--exam' && argv[i + 1]) opts.examPaths.push(resolve(argv[++i]));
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
      if (opts.help || (!opts.all && opts.targets.length === 0 && opts.examPaths.length === 0)) {
        console.log('Usage: node packages/scripts/lint/quiz-lint.mjs (<ID | spec.json> | --all | --exam exam.json) [--lessons-dir content/lessons] [--json]');
        process.exit(opts.help ? 0 : 1);
      }

      const lessonMap = new Map();
      const loadSpec = (id, specPath) => {
        if (!existsSync(specPath)) return null;
        const spec = JSON.parse(readFileSync(specPath, 'utf8'));
        const slides = spec.deck?.slides || spec.decks?.flatMap((d) => d.slides || []) || spec.slides || [];
        const quiz = spec.quiz?.questions || slides.find((s) => s.type === 'quiz')?.questions || [];
        const resolvedId = spec.id || id;
        const entry = { id: resolvedId, spec, slides, quiz };
        lessonMap.set(resolvedId, entry);
        return entry;
      };

      const targetIds = [];
      if (opts.all || opts.examPaths.length > 0) {
        if (existsSync(opts.lessonsDir)) {
          const dirs = readdirSync(opts.lessonsDir)
            .filter((d) => existsSync(resolve(opts.lessonsDir, d, 'spec.json')))
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          for (const d of dirs) {
            const entry = loadSpec(d, resolve(opts.lessonsDir, d, 'spec.json'));
            if (opts.all && entry) targetIds.push(entry.id);
          }
        }
      }
      for (const t of opts.targets) {
        const looksLikePath = /[\\/]/.test(t) || /\.json$/i.test(t);
        const p = looksLikePath ? resolve(t) : resolve(opts.lessonsDir, t, 'spec.json');
        const id = looksLikePath ? basename(dirname(p)) : t;
        const entry = loadSpec(id, p);
        targetIds.push(entry ? entry.id : id);
      }

      const results = [];
      for (const id of targetIds) {
        const entry = lessonMap.get(id);
        if (!entry) {
          results.push({ label: id, pass: false, blockers: [`spec.json not found for "${id}"`], majors: [], minors: [], n: 0, dist: [0, 0, 0, 0] });
          continue;
        }
        results.push(auditLessonSpecQuiz(entry.spec, { label: id }));
      }

      for (const examPath of opts.examPaths) {
        if (!existsSync(examPath)) {
          results.push({ label: basename(examPath), pass: false, blockers: [`Exam file not found: ${examPath}`], majors: [], minors: [], n: 0, dist: [0, 0, 0, 0] });
          continue;
        }
        let examObj;
        if (examPath.endsWith('.json')) {
          examObj = JSON.parse(readFileSync(examPath, 'utf8'));
        } else {
          const mod = await import(pathToFileURL(examPath).href);
          examObj = mod.EXAM || mod.default || Object.values(mod)[0];
        }
        results.push(auditExamQuestions(examObj, lessonMap, { label: examObj?.id || basename(examPath) }));
      }

      const failed = results.filter((r) => !r.pass).length;
      if (opts.json) {
        console.log(JSON.stringify({ total: results.length, failed, results }, null, 2));
      } else {
        for (const r of results) {
          console.log(
            `[${r.pass ? 'PASS' : 'FAIL'}] quiz-lint ${String(r.label).padEnd(10)} n=${r.n} dist=[${(r.dist || []).join(',')}] longest=${r.rightLongest ?? 0} abs=${r.absDistItems ?? 0} clang=${r.clangItems ?? 0} (blockers: ${r.blockers.length}, majors: ${r.majors.length}, minors: ${r.minors.length})`
          );
          for (const b of r.blockers) console.log(`   BLOCKER: ${b}`);
          for (const m of r.majors) console.log(`   MAJOR:   ${m}`);
          for (const mi of r.minors) console.log(`   MINOR:   ${mi}`);
        }
      }
      process.exit(failed > 0 ? 1 : 0);
    } catch (err) {
      console.error(`ERROR [quiz-lint]: ${err.message}`);
      process.exit(1);
    }
  })();
}
