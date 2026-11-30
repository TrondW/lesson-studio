---
name: psychometric-assessment-craft
description: Research-backed psychometric and pedagogical standard for designing, auditing, and upgrading Lesson Studio closed-book mastery quizzes (/quiz), course final exams (/exam), inline knowledge checks, fault clinics, and correctness-scored homework exercises. Grounded in Haladyna-Downing-Rodriguez (2002), NBME item-writing standards, Biggs Constructive Alignment, Revised Bloom's / Webb's DOK, Brame's higher-order MCQ craft, Wieman diagnostic misconception items, and Roediger & Butler testing-effect corrective feedback. Enforces R-QZ-01..07, quiz-lint.mjs, and critics/quiz-critic.md (>=95/100).
---

# Lesson Studio · Psychometric Assessment & Quiz Craft (`psychometric-assessment-craft`)

> **Path Resolution (Plugin or Standalone Symlink):** Paths starting with `packages/`, `docs/`, `skills/`, or `critics/` resolve against `${LESSON_STUDIO_ROOT}` (the `lesson-studio` repository or plugin root). Course configs (`domain.config.json`), fact ledgers (`domain-facts.md`), and lesson specs resolve against `${COURSE_ROOT}`.

Every graded assessment in a Lesson Studio course — **locked 10-question Lesson Mastery Checks (`/quiz`, `40%` of lesson grade)**, **50-question Course Final Exams (`/exam`, `25%` of course grade)**, **inline concept checks / fault clinics (`LS-Q1`–`LS-Q5`)**, and **correctness-scored `/homework` items** — must meet rigorous psychometric validity and domain truth. A learner's score must reflect genuine mastery of mechanisms, judgment, and transfer — never test-taking tricks, guessing bias, or trivia recognition.

---

## 1. Research Foundation (Binding Psychometric Standards)

1. **Haladyna, Downing & Rodriguez (2002) 31-Item Taxonomy (*Applied Measurement in Education*):** Construct validity, single central problem in the stem, positive framing, option homogeneity/parallelism, logical ordering, and elimination of construct-irrelevant variance.
2. **NBME *Constructing Written Test Questions* (6th ed.):** Authentic **Practitioner Vignettes** (real measurements, waveforms, diagnostic symptoms, structural/clinical/analytical scenarios), the **Cover-the-Options Rule** (a competent practitioner can formulate the answer from the stem BEFORE seeing A–D), and zero tolerance for test-wiseness cues.
3. **Constructive Alignment (Biggs), Revised Bloom's Taxonomy (Anderson & Krathwohl) & Webb's DOK:** Every quiz and exam begins from a **Table of Specifications (Blueprint)** synchronizing lesson `outcomes[]`, on-deck teaching slides, and higher-order cognitive tasks (`Apply / Analyze / Evaluate`, `DOK 2–3`), eliminating "verb traps" where memorized slide examples masquerade as application.
4. **Diagnostic Distractors & Testing-Effect Feedback (Brame / Wieman / Roediger & Butler):** Multiple-choice lures can implant false memories (the Lure/Misinformation Effect) unless every wrong option targets a genuine same-domain misconception AND is paired with immediate, tailored corrective explanation (`optionWhy[]` + `why`).

---

## 2. Assessment Blueprints (Table of Specifications)

### A. Locked 10-Question Lesson Mastery Check (`spec.quiz.questions` → `/quiz?lesson=<ID>`)
- **100% Outcome Coverage (`R-QZ-01`):** Every `spec.outcomes[]` item MUST be assessed proportionally (`2–3` questions per outcome on a 4-outcome lesson; zero outcomes left at `0` questions). Every item declares `outcomeId` and a valid 1-based `slideRef`.
- **100% On-Deck Provenance:** Every law, symbol, unit, historical fact, or workflow step needed to solve an item MUST be taught explicitly inside the lesson's slides (`2 .. N−1`, never Slide 1 Cover, never buried solely in external readings or `Notes`).
- **Cognitive Depth Distribution (`R-QZ-02`):**
  - **Remember / DOK 1:** **`≤ 20%` (`≤ 2 of 10`)** — reserved strictly for essential non-negotiable conventions, definitions, or safety interlocks.
  - **Apply / Analyze / Evaluate / DOK 2–3:** **`≥ 60%` (`≥ 6 of 10`)** — fresh-number and fresh-scenario Practitioner Vignettes (`≥ 2 of 10` at Analyze/Evaluate `DOK 3`: multi-variable fault diagnosis, competing trade-offs, design/critique evaluation).
- **Zero Cloning Across Surfaces (`R-QZ-06`, `P16`):** NEVER copy an inline slide check, fault-clinic case, homework item, or slide worked example into `/quiz`. Always supply fresh numbers, contexts, or specimens to test genuine transfer.
- **Domain Scope Purity:** Use only equipment, units, constants, and terminology declared in `domain.config.json` / `domain-facts.md` and introduced by the lesson or an *existing, completed* upstream prerequisite (`R-PED-10`).

### B. 50-Question Comprehensive Course Final Exam (`/exam`)
- **Proportional Blueprint:** Every lesson in the course is represented proportionally (typically `2–3` items per lesson across a 16–22 lesson course; zero lessons starved at `0–1`, zero lessons dominating).
- **Zero Verbatim Clones:** Every Final Exam item is a fresh synthesis or cross-lesson transfer vignette — never copied from a lesson's `/quiz` or `/homework`.
- **Full Structured Metadata:** Each item carries `unit`, `lessonRef`, verified `slideRef`, `outcomeId`, `bloom` (`Remember` | `Understand` | `Apply` | `Analyze` | `Evaluate`), `stem` / `q`, `4` homogeneous `options[]`, balanced `answer` (`0–3`), `4`-element `optionWhy[]`, and `why`.

---

## 3. Seven Non-Negotiable Item-Writing Laws (`R-QZ-01`–`R-QZ-07`)

### `R-QZ-01` · Constructive Alignment & Single Indisputable Truth
- Map every item cleanly to its `outcomeId` and verified `slideRef`.
- Independently verify every equation, unit conversion, constant, chronology, and diagnostic claim against `domain-facts.md`. Exactly **one** option must be indisputably defensible with zero hidden edge-case ambiguity.

### `R-QZ-02` · Higher-Order Cognitive Rigor (Bloom / Webb DOK)
- Keep `≥ 60%` of items at `Apply / Analyze / Evaluate` (`DOK 2–3`) and cap `Remember` (`DOK 1`) at `≤ 20%`.
- Ground `KT-1` (Quantitative) items in fresh numerical transfer, `KT-2` (Perceptual) items in authentic visual/waveform discrimination (`≥ 2` image-backed items when `KT-2` leads), `KT-3` (Procedural) items in fault recovery/sequence decisions, and `KT-4`/`KT-5` items in evidence-based evaluation.

### `R-QZ-03` · Stem Discipline & Cover-the-Options Rule
- **Single focused problem:** Move all shared phrasing and context into the stem so options stay concise and non-repetitive.
- **Cover-the-Options Test:** A domain-competent learner reading ONLY the stem should be able to formulate the answer before scanning A–D. Ban vague scavenger-hunt stems like *"Which of the following statements about waves is true?"*
- **Positive framing:** Avoid `NOT` / `EXCEPT` / `LEAST` stems unless testing a critical safety or diagnostic exclusion; when unavoidable, **capitalize and bold** the negative (`**NOT**`, `**EXCEPT**`). Ban double negatives.
- **Zero window dressing:** Every number or detail in a vignette must serve the reasoning.

### `R-QZ-04` · Anti-Test-Wiseness, Option Homogeneity & Key Balance
Eliminate ALL seven psychometric giveaways:
1. **Option Parallelism & Length Parity:** All 4 options share identical grammatical form, specificity, and semantic category. Keep the correct option within **`≤ 1.22×`** the average distractor length (never pad the key with extra caveats or `"because..."` clauses). Across a 10-question quiz, the key may be strictly longest on at most **`≤ 4/10`** items (`≤ 15/50` on a 50-question exam).
2. **Logical / Numeric Ordering:** Order numeric, chronological, magnitude, or scale options strictly ascending or descending (e.g., `120 Hz`, `200 Hz`, `400 Hz`, `480 Hz`).
3. **Balanced Key Distribution:**
   - **10-Question `/quiz`:** Each index (`A`, `B`, `C`, `D`) appears **2 or 3 times** (`[2, 3, 3, 2]` permutations), with **zero runs of `≥ 3` consecutive identical keys**.
   - **50-Question `/exam`:** Each index appears **`11–14` times** (target `[12, 13, 13, 12]`), with **zero runs of `≥ 4` consecutive identical keys**.
4. **Zero AOTA / NOTA / Type-K:** Ban *"All of the above"*, *"None of the above"*, and *"Both A and C"*.
5. **Zero Absolute-Word Distractor Giveaways:** Never place *only*, *always*, *never*, *all*, *every*, *none*, *completely*, *impossible*, or *strictly* exclusively in distractors while leaving the key hedged.
6. **Zero Stem-to-Key Clangs & Grammatical Cues:** Never echo a distinctive technical phrase from the stem solely inside the key; verify `a`/`an`, tense, and singular/plural agreement across all 4 options.
7. **Zero Subset Overlap & Cross-Question Clueing:** Keep options mutually exclusive, and audit the entire quiz as one unit so Question `M` never reveals Question `N`.

### `R-QZ-05` · Diagnostic Misconceptions & Corrective Feedback
- **Beginner Elimination Test (Hard Veto):** Every distractor MUST represent a genuine same-domain error, reversed sign/ratio, or misconception mapped from `blueprint.json` (`≥ 2/3` distractors per item). If a smart adult who never took the lesson can eliminate `≥ 2` options as absurd or cross-domain throwaways, rewrite them.
- **Anti-Misinformation Feedback:** Ship a distinct 1-sentence **`optionWhy[0..3]`** for every option (diagnosing the exact error on each distractor and affirming the mechanism on the key) plus a crisp 1–2 sentence **`why`** tying back to `slideRef`. In graded review, quote the learner's selection verbatim (`R-WRT-10`). Use clean domain prose (Unicode `−` and `×`, proper SI spacing, zero AI-slop clichés, `R-WRT-02`, `R-FACT-01`).

### `R-QZ-06` · Zero Cloning & Zero Answer Leakage
- Zero overlap between inline checks, standalone `/homework`, locked `/quiz`, and `/exam` (`jaccard` and semantic transfer checks in `quiz-lint.mjs` + `hw-lint.mjs`).
- Zero pre-reveal or cross-slide leakage in preceding headings, captions, readouts, `img.alt`, or Hint 2 (`R-PED-09`).

### `R-QZ-07` · Closed-Book Integrity & Prefix-Tolerant Numeric Inputs
- Locked `/quiz` and `/exam` run outside the slide deck (`LS-Q4`, `packages/slide-kit/assess-kit.js`) with a pre-start rules gate, exit-and-reset confirmation, and instant persistence via `progress-store.js`.
- Numeric assessment fields use `<input type="text" inputmode="decimal">` (`LS-C4`, `parsePrefixTolerantNumber`, `R-INT-04`) accepting valid unit prefixes/symbols with explicit tolerance bands (`tol`) and placeholders that never hint the answer.

---

## 4. Mandatory Automated + Adversarial Verification Workflow

Whenever authoring or auditing ANY Lesson Studio quiz, inline check, homework item, or course final exam:

### Step 1 · Deterministic Psychometric Linter (Exit `0` Required)
```bash
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/quiz-lint.mjs <ID> --config ./domain.config.json
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/hw-lint.mjs <ID> --config ./domain.config.json
# For a full course exam:
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/quiz-lint.mjs --exam <COURSE_ID> --config ./domain.config.json
```
Fix every reported Blocker and Major before invoking LLM critics.

### Step 2 · Independent Adversarial Quiz Critique (`critics/quiz-critic.md`)
Dispatch **`critics/quiz-critic.md`** (prefer an independent cross-model adversary per `R-CRI-01`, injecting `domain-facts.md` and `spec.json`) to audit:
- Factual/mathematical/unit truth and single-answer defensibility of every item
- Exact `slideRef` verification against actual slide text, diagrams, and narration (`0` untaught items, `0` off-by-one links)
- Outcome coverage, Bloom/DOK distribution, Cover-the-Options stem quality, Beginner Elimination Test, cross-question clueing, and `optionWhy[]` / `why` clarity.

**Sign-Off Bar:** **`≥ 95 / 100`** on the 8-Dimension Quiz-Craft Rubric AND **`0` Hard Veto failures** AND **`0` Blockers/Majors** across both `quiz-lint.mjs` and `critics/quiz-critic.md`.
