# Lesson Studio · Canonical Lesson Template & 7-Pass Workflow

> **Learning Science:** [`LEARNING_PRINCIPLES.md`](./LEARNING_PRINCIPLES.md) · **Layouts:** [`LAYOUTS.md`](./LAYOUTS.md) · **Writing & Voice:** [`STYLE.md`](./STYLE.md) · **Components:** [`COMPONENT_GUIDE.md`](./COMPONENT_GUIDE.md) · **Rules:** [`RULES.md`](./RULES.md)

Every Lesson Studio course compiles each lesson from a single declarative **`spec.json` (v4)** into a cohesive, self-paced learning unit—keeping every view synchronized with zero manual copy-paste drift.

---

## 1. The Canonical 3-View Core (+ Standalone Homework & Optional Notebook)

One `content/lessons/<ID>/spec.json` drives every student-facing surface:

### View 1 · Lesson Hub (`/lesson-hub?id=<ID>` on Paper Surface)
- **Minimal Full-Width Header:** Course/lesson identifier + plain-English `<h1>` (zero duration pills, breadcrumb clutter, or marketing slogans, `R-HUB-05`, `R-SYS-23`).
- **Hero Cover Launcher:** Primary plate (`LS-V1`) launching `/player?lesson=<ID>`, paired with a concise lesson brief and `3–6` observable action-verb outcomes (`R-TPL-02`).
- **100-Point Live Scorebar (`R-HUB-04`):** Tracks real-time progress via `progress-store.js` (`${config.storagePrefix}.*`):
  - **40 pts** — Locked 10-Question Mastery Check (`/quiz`)
  - **20 pts** — Standalone Bespoke Homework (`/homework`)
  - **40 pts** — Core Completion Activities (partitioned across Lecture Deck, Readings, and Assigned Videos)
- **Ordered Checklist Sections (`R-HUB-02`):** Identical `2px` underlines and compact checklist rows in natural study order:
  1. **Readings** — Immediately clickable free online HTTPS links only (zero `"Coming soon"` placeholders).
  2. **Assigned Videos** — Longer standalone films/talks opening `/watch?lesson=<ID>&video=<VID_ID>` (`LS-A2` Screening Room with pre-watch briefing, `Play Key Moments`, `Play Full Film`, and completion button).
  3. **Interactive Labs / Field Portals** — Included only when an external bench or 3D environment genuinely teaches the topic.
  4. **Homework** — Compact rows launching standalone `/homework?lesson=<ID>&item=<HW_ID>` across the 5 reusable engines (`plate-hunt`, `loupe-check`, `sequence-order`, `table-challenge`, `field-check`; `scoring: "correctness" | "completion"`, summing to exact `20 pts`, `R-HUB-03`).
  5. **Mastery Check** — Row launching the closed-book locked `/quiz?lesson=<ID>` (`40 pts`).
- **Solo Honesty (`R-HUB-01`):** Zero classroom `"Discuss with classmates"` blocks; quiet inline `← Previous` / `Next →` navigation at the foot.
- **Optional Study Notebook (`R-COP-01`):** When enabled in `domain.config.json`, links a provisioned Gemini Study Notebook built strictly from cleared original Markdown, Socratic study guides, and verified public URLs.

### View 2 · Unified Narrated 16:9 Player (`/player?lesson=<ID>&slide=<N>`)
- Surrounded by `--ls-surface-stage-mat` with quiet `48px` top bar, collapsible floating-number thumbnail rail (`↑`/`↓` and `←`/`→`), and `40px` bottom dock (`Play/Pause`, cue-tick scrubber, speed, `CC`, `Auto` with `pauseForExperiment` pauses, slide-up `Notes` drawer, `?` shortcuts, `Fullscreen`).
- **100% Self-Contained for Mastery:** Every outcome assessed on `/quiz` is taught and practiced inside the deck—never hidden exclusively in `Notes` or external readings.

### View 3 · Locked Closed-Book Mastery Check (`/quiz?lesson=<ID>`)
- Separated outside the slide deck so learners retrieve from memory (`P13`, `R-TPL-13`).
- 10 psychometrically audited items (`R-QZ-01`–`R-QZ-07`) with pre-start rules gate, locked navigation warning, question jump strip (`1–10`), instant grading into `progress-store.js`, full per-option `optionWhy[]` diagnostic feedback (`R-PED-04`), and `Review Slide N →` deep links.
- Rolls up into the Course Gradebook (`75%` accumulated lesson scores + `25%` 50-question Comprehensive Final Exam `/exam`, `R-HUB-04`).

---

## 2. Standard 16:9 Deck Arc (12–25 Narrated Slides)

| Position | `type` | `layout` | Instructional Job & Invariants |
|---|---|---|---|
| **Slide 1** | `cover` | `full-bleed` | Edge-to-edge hero visual, lesson code, plain-English title, and `≤2` short intro paragraphs. Never repeat Hub outcomes or `"Begin Lesson →"` fluff (`R-TPL-01`). |
| **Slide 2** | `opening` *(or optional prerequisite `check` warm-up followed by `opening`)* | `plate-focus` | Poses the central domain question (heading ends in `?`) beside a real, uncropped visual (`LS-V6`). Frames what the learner already knows and sets up the mystery without answering it (`R-TPL-04`, `R-TPL-05`). |
| **Slides 3 .. n−1** | `concept`, `video-screening`, `equation-machine`, `coupled-balance`, `tactile-reveal`, `draw-predict`, `discovery-sandbox`, `curation-wall`, `triage-sheet`, `visual-forensics`, `video-timing`, `spatial-bench`, `virtual-crit`, `socratic-mentor`, `prediction`, `check` | Per `LAYOUTS.md` (`plate-focus`, `bleed-diagram`, `split`, `wide-plate`, `beside`, `full-bleed`) | **Strictly one idea per slide (`R-TPL-09`).** Match teaching moves to the outcome's Knowledge Type (`KT-1`–`KT-5`, `R-PED-08`). Lead with an early learner action (`P19`), pair equations with live visual simulators (`R-MATH-01`), place `pauseForExperiment` cues on interactive diagrams/labs, and end the concept arc with an integrative "Put It Together" synthesis before the Summary (`P15`). |
| **Final Slide (`n`)** | `summary` | `field-card` | Distinct dark-stage Summary card: zero eyebrows, zero `"Up next"`, up to `10` crisp plain-English `bullets[]` answering the opening question strictly from on-deck premises, and ONE bottom-right **`Finish Lesson →`** CTA to `/quiz?lesson=<ID>` (`R-TPL-12`, `R-PL3-05`). |

---

## 3. The 7-Pass Autonomous Lesson Pipeline

Every lesson built with `skills/interactive-lesson-pipeline/SKILL.md` progresses through seven explicit passes with stage-embedded verification gates:

| Pass | Artifact Produced | Core Work & Embedded Gate |
|---|---|---|
| **Pass 0 · Intake & Audit** | `outline.json` | Validate curriculum placement, upstream prerequisites (`assumes[]`), and vocabulary DAG via `outline-audit.mjs` (`R-PED-10`). |
| **Pass 1 · Domain Dossier** | `dossier.json` | Gather verified facts, primary citations (`R-FACT-03`, `R-FACT-05`), commercial-safe archival media (`archive-sourcing.mjs`), and candidate videos/transcripts. Gate: `fact-critic` + `curriculum-continuity-critic`. |
| **Pass 2 · Pedagogical Blueprint** | `blueprint.json` | Tag every outcome with Knowledge Type (`KT-1`–`KT-5`), map Misconception Attack Table, pick interactive labs (`LS-I1`–`LS-I9`) and diagram families (`LS-D1`–`LS-D8`), check AI placement budget (`R-AI-04`), and map `outcomeMatrix`. Gate: `pedagogy-critic` + `learning-critic`. |
| **Pass 3 · Media, Diagrams & Labs** | Assets + provenance `.json` + interactive configs | Source archival plates (`--verify-canonical`), synthesize studio objects / 360° turntables (`studio-object-critic`, `object-360-critic`), draft ASME interactive diagrams (`diagram-critic ≥94`, `diagram-fact-critic 6/6`), and build labs. |
| **Pass 4 · Author `spec.json` & Voice** | `spec.json` + mastered `.m4a` clips | Author slides, dual-track `narration` + `tts`, `notes`, `sources`, 5-engine `homework[]`, and 10-question `quiz`. Compile via `curriculum-snap.mjs`; record/master audio via `lesson-voice.py`. |
| **Pass 5 · Deterministic Evaluation** | Eval report + screenshots | Run `spec-lint.mjs`, `quiz-lint.mjs`, `hw-lint.mjs`, `design-audit.mjs`, `verify-sparkles.mjs`, and headless Chrome `lesson-walk.mjs` (`1600×900`, `2560×1440`, `768×1024`, `390×844`), `lesson-interact.mjs`, `lesson-latency.mjs`. Fix every failure to `0` errors. |
| **Pass 6 · Cold Cross-Model Critique** | `critique-round-N.json` | Independent cross-model critic panel (`lesson-critic-panel` + `interactive-beauty-critic ≥95`, `quiz-critic ≥95`) audits live 2× DPI screenshots and `spec.json` cold (`R-CRI-01`). Bounded repair loop until `0` Blockers and `0` Majors. |
| **Pass 7 · Publish & Notebook** | QA Dashboard sign-off | Provision optional copyright-clean study notebook (`lesson-notebook.mjs`), verify live staging routes, and mark ready in `packages/dashboard/`. |

---

## 4. `spec.json` v4 Authoring Conventions

`spec.json` is validated against `docs/spec.schema.json` (and `packages/scripts/lint/spec-lint.mjs`). Keep every lesson spec clean, declarative, and self-describing:

```json
{
  "schemaVersion": 4,
  "id": "ACOU-101",
  "courseId": "ACOUSTICS-1",
  "title": "Standing Waves & String Harmonics",
  "duration": "25 min",
  "prerequisites": [
    "Convert between wave period T (s) and frequency f (Hz) using f = 1/T"
  ],
  "outcomes": [
    {
      "id": "O1",
      "knowledgeType": "KT-1",
      "text": "Calculate the fundamental frequency of a taut string from its wave speed and length."
    }
  ],
  "hub": {
    "brief": "Why plucking the same string at different points changes timbre while fretting it changes pitch.",
    "readings": [
      { "id": "R1", "title": "OpenStax University Physics: Standing Waves", "url": "https://openstax.org/..." }
    ],
    "videos": [],
    "homework": [
      { "id": "HW1", "engine": "table-challenge", "scoring": "correctness", "points": 20, "title": "Harmonic Series Lab" }
    ],
    "leadsTo": ["ACOU-102"]
  },
  "slides": [
    {
      "id": "s01",
      "type": "cover",
      "layout": "full-bleed",
      "heading": "Standing Waves & String Harmonics",
      "body": ["Every musical string vibrates in whole-number ratios locked to its fixed endpoints."],
      "hero": { "src": "assets/cover.webp", "alt": "Close-up of bronze harp strings stretched across a spruce soundboard." },
      "narration": "A taut string can only sustain waves that drop to zero motion at both fixed ends.",
      "tts": "A taut string can only sustain waves that drop to zero motion at both fixed ends."
    }
  ],
  "quiz": {
    "passingScore": 80,
    "questions": [
      {
        "id": "Q1",
        "outcomeId": "O1",
        "slideRef": 4,
        "type": "mc",
        "stem": "A 0.60 m guitar string carries transverse waves at 240 m/s. What is its fundamental frequency?",
        "options": ["120 Hz", "200 Hz", "400 Hz", "480 Hz"],
        "answer": 1,
        "optionWhy": [
          "120 Hz uses a full wavelength equal to 2.0 m instead of 2L = 1.20 m.",
          "Correct: the fundamental wavelength is λ₁ = 2L = 1.20 m, so f₁ = 240 / 1.20 = 200 Hz.",
          "400 Hz sets λ equal to L (the second harmonic) rather than 2L.",
          "480 Hz divides by half the string length instead of twice the length."
        ],
        "why": "Fixed ends require half a wavelength across the string (L = λ₁/2), giving f₁ = v / (2L)."
      }
    ]
  }
}
```

### Key Authoring Invariants
1. **Unique Slide IDs (`s01`..`sNN`):** Every `slideRef` in `quiz.questions[]` and `homework[]` resolves to an exact 1-based slide index or slide `id`.
2. **Dual-Track Speech (`narration` + `tts`):** Always author screen-caption `narration` (clean mathematical/editorial prose) alongside optional `tts` overrides when symbols, formulas, or abbreviations need spoken phonetics (`STYLE.md §6`).
3. **Explicit Provenance:** Every image path in `hero`, `plate`, `beforeAfter`, `object360`, or lab `items[]` must have a sibling `<name>.json` provenance file (`R-IMG-02`) and non-spoiling `alt` text (`R-IMG-01`).
4. **No Inline Business Logic:** Keep `spec.json` pure data—complex solvers, equation laws, and custom slide renderers register in ESM modules via `registerSlideType()`, `registerEquationLaw()`, and `registerSandboxPreset()`.
