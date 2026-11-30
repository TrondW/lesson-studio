# Lesson Studio · Homework Craft Standard (`R-HUB-03`)

Reference guide for designing, authoring, and auditing bespoke standalone Homework exercises (`/homework?lesson=<ID>&item=<HW_ID>`, worth **20% / 20 pts** of every lesson grade) inside `content/lessons/<ID>/spec.json` (`hub.assignment.tasks[]` / `hub.homework[]`), rendered by `packages/slide-kit/homework-kit.js`.

---

## 1. Core Instructional Philosophy

- **Never copy-paste one cookie-cutter homework template across every lesson.** Each lesson's homework suite must feel tailored to the exact discipline and Knowledge Type (`KT-1`–`KT-5`) taught in that lesson — whether quantitative calculations, visual specimen discrimination, procedural workflow ordering, fault diagnosis, archival analysis, or real-world field observation.
- **Focused, tactile, and substantive:** Assign **3 bespoke tasks per lesson summing to exact `20 pts`** (e.g., `7 + 7 + 6` or `7 + 6 + 7`), mixing **`scoring: "correctness"`** (autoscoreable analytical/visual/quantitative workbenches, typically 2 tasks = `13–14 pts`) and **`scoring: "completion"`** (real-world home, bench, or virtual-sandbox practice with structured log inputs + verification checks, typically 1 task = `6–7 pts`).
- **Zero Quiz / Exam Cloning (`R-QZ-06`):** Homework is active **practice and transfer**, NEVER a spoiler or clone of the locked 10-question `/quiz` or 50-question `/exam`. Every homework scenario, numeric case, and specimen must be distinct from Mastery Check and Final Exam items.
- **Course Equipment & Scope Purity:** Only reference tools, apparatus, software, or materials declared in the active course's `domain.config.json` and realistically accessible to a solo self-learner (never require a classmate or specialized institutional lab unavailable to the learner, `R-HUB-01`).
- **Psychometric Parity (`skills/psychometric-assessment-craft/SKILL.md`):** Every scored MC question inside homework (`plate-hunt` synthesis, `loupe-check`, `table-challenge`, `field-check`) must follow `R-QZ-01`–`R-QZ-07`: 4 homogeneous options (`3–4` on compact `table-challenge` rows), balanced option lengths (`≤1.22×`), logical numeric ordering, zero AOTA/NOTA or absolute-word giveaways, zero comical throwaways, and rich diagnostic `miss` + `why` feedback.

---

## 2. The Five Reusable Homework Engines (`packages/slide-kit/homework-kit.js`)

Select the **best-fit combination of 3 engines** for each lesson's Knowledge Type rather than forcing identical engines onto every lesson:

### Engine 1 · `plate-hunt` (Interactive Visual Evidence Hunt + Synthesis Check)
- **Best for:** Perceptual (`KT-2`), historical/critical (`KT-4`), geological, anatomical, architectural, cartographic, or waveform-reading lessons where locating physical evidence directly on a plate builds visual discrimination.
- **Required structure:**
  - High-resolution uncropped image (`src`, descriptive spoiler-free `alt`, `rebateLeft`, `rebateRight`; companion `<name>.json` provenance per `R-IMG-02`).
  - `targets[]` (`3–4` verified visual regions with exact `x, y` inside `2..98%`, generous `box: [x1, y1, x2, y2]` enclosing `(x, y)`, `clueLabel`, `hint`, `title`, and `reveal` explaining *why* that evidence matters).
  - **Mandatory `questions[]` (`1–2` Synthesis Questions, 4 parallel options each):** Elevates visual spotting into higher-order reasoning (scored `60%` target finds + `40%` synthesis accuracy).

### Engine 2 · `loupe-check` (4× / 8× Inspection Loupe + 3 Forensic Questions)
- **Best for:** Inspecting fine physical structure, microscopy stains, weave/material grain, engraving marks, hairline stress fractures, PCB solder joints, or fine chart anomalies at `4×` / `8×` magnification (`packages/slide-kit/viewers-kit.js` `mountLoupe`).
- **Required structure:**
  - High-resolution uncropped plate (`src`, spoiler-free `alt`, `rebateLeft`, `caption`, `initialMag: 4`).
  - **`3` sharp forensic `questions[]`** (`4` homogeneous options each, distinct `miss` + `why`), where every question genuinely rewards zooming in with the `4×`/`8×` loupe rather than guessing from memory.

### Engine 3 · `sequence-order` (Interactive Workflow, Chronology, or Portfolio Sequencer)
- **Best for:** Procedural workflows (`KT-3`), historical chronologies (`KT-4`), physiological/chemical causal chains, engineering assembly sequences, or visual storyboard/portfolio curation (`KT-5`).
- **Required structure:**
  - `items[]` (**`5–6`** steps or visual items: `{ id, label, detail, why, src?, alt? }` — include `src` thumbnails on visual sequencing tasks).
  - `correctOrder[]` (exact ID sequence) and `initialOrder[]` (deliberately scrambled so it is NEVER already solved on initial load).
  - Optional `slotLabels[]` (e.g., `["Stage 1 · Intake", …]` or `["Opener", "Escalation", "Pivot", "Counterpoint", "Resolution"]`) and `summaryWhy`.
  - Autoscores by exact slot accuracy with per-step diagnostic explanations and full button + keyboard reordering accessibility.

### Engine 4 · `table-challenge` (Structured Multi-Row Quantitative & Diagnostic Workbench)
- **Best for:** Quantitative law calculations (`KT-1`), unit conversions, structural load/beam cases, circuit analysis, economic shift tables, differential diagnosis matrices, or analytical framework classifications.
- **Required structure:**
  - Optional `referenceBar` (concise non-spoiling constant/reference strip, e.g., `Speed of sound in dry air (20 °C): c = 343 m/s · Reference p₀ = 20 μPa`).
  - `rows[]` (**`4–5` concrete transfer cases**): `{ id, tag, given, scenario, inputType: "choice" | "number", options?: [...], answer?, tol?, unit?, placeholder?, why }`.
  - Mix crisp `choice` rows (`3–4` parallel options with `miss`) and/or prefix-tolerant `number` rows (`parsePrefixTolerantNumber`, `answer`, `tol`, `unit`, `R-INT-04`) for hands-on quantitative mastery.

### Engine 5 · `field-check` (Hands-On Real-World / Bench Protocol + Structured Log + Checks)
- **Best for:** Embodied procedural drills (`KT-3`), solo home/field measurements (`KT-5`), instrument calibration logs, or interactive-sandbox experiments.
- **Required structure:**
  - Optional **`studioLink` / `portalLink`: `{ label, href, note }`** launching an interactive sandbox or course lab whenever a virtual apparatus supports the drill.
  - **`4–5` concrete, physically feasible `steps[]`** any solo learner can complete with everyday tools or the course's declared kit (never requiring classmates or inaccessible equipment).
  - **`logFields[]` (`2–4` structured data-log inputs: `{ id, label, placeholder }`)** so learners record actual measurements, observations, or calculations rather than typing one vague sentence.
  - Specific `reflectionPrompt` + `reflectionPlaceholder` (`minReflectionChars: 35–50`).
  - **`2` sharp post-lab verification `questions[]`** (`4` homogeneous options each, `why` + `miss`) confirming the learner extracted the physical or analytical takeaway of the hands-on activity.

---

## 3. Knowledge-Type → Bespoke Homework Mix Matrix

| Primary Knowledge Type | Recommended 3-Task Homework Suite (`20 pts` total) |
|---|---|
| **`KT-1` · Physical / Quantitative Law** *(e.g., acoustics, statics, circuits, thermodynamics, elasticity)* | 1. **`table-challenge`** (`4–5` fresh quantitative cases, `7 pts`, `correctness`) + 2. **`loupe-check`** or **`plate-hunt` + synthesis** (`7 pts`, `correctness`) + 3. **`field-check`** with real/virtual measurement log + `logFields[]` + 2 verification checks (`6 pts`, `completion`) |
| **`KT-2` · Perceptual / Visual Discrimination** *(e.g., histology, geology, architecture, ECG, typography)* | 1. **`plate-hunt` + synthesis** (`7 pts`, `correctness`) + 2. **`loupe-check`** (`4×`/`8×` fine-detail inspection, `7 pts`, `correctness`) OR **`table-challenge`** (diagnostic case classification) + 3. **`field-check`** paired-specimen observation walk + `logFields[]` + 2 checks (`6 pts`, `completion`) |
| **`KT-3` · Procedural / Embodied Craft** *(e.g., titration, joinery, clinical triage, signal routing, assembly)* | 1. **`sequence-order`** (`5–6` safe workflow/protocol steps, `7 pts`, `correctness`) + 2. **`table-challenge`** or **`loupe-check`** (fault-symptom diagnosis workbench, `7 pts`, `correctness`) + 3. **`field-check`** dry-run / bench drill + `logFields[]` + 2 checks (`6 pts`, `completion`) |
| **`KT-4` · Critical, Historical & Analytical** *(e.g., architectural history, cartography, policy analysis, design criticism)* | 1. **`plate-hunt` + synthesis** on a cleared archival plate (`7 pts`, `correctness`) + 2. **`sequence-order`** (chronology / causal chain / visual exhibition sequence) OR **`loupe-check`** (`7 pts`, `correctness`) + 3. **`field-check`** primary-source audit / comparative critique log + `logFields[]` + 2 checks (`6 pts`, `completion`) |
| **`KT-5` · Integrative Studio / Field Practice** *(e.g., acoustic room siting, watershed survey, load testing)* | 1. **`table-challenge`** (pre-field prediction & constraint-tradeoff matrix, `7 pts`, `correctness`) + 2. **`sequence-order`** or **`plate-hunt`** (commissioning & visual QA verification, `7 pts`, `correctness`) + 3. **`field-check`** full field protocol + structured `logFields[]` + 2 synthesis checks (`6 pts`, `completion`) |

---

## 4. Mandatory Automated & Live Verification Gates

- **Deterministic Homework Linter:**
  ```bash
  node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/hw-lint.mjs <ID> --config ./domain.config.json
  ```
  Must exit **`0`** (`0` blockers, `0` majors, `0` minors), confirming exact `20 pts` sum, valid engine schemas, verified image paths & hit-boxes, scrambled `initialOrder`, structured `logFields[]`, and zero quiz↔homework clones.
- **Combined Spec & Psychometric Lint:** `spec-lint.mjs` and `quiz-lint.mjs` must exit `0` across all homework MC items.
- **Live Browser Check (`design-audit.mjs` + `progress-store.js`):** Verify `/homework?lesson=<ID>&item=<HW_ID>` renders cleanly on desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`), grades accurately, persists via `progress-store.js` under `${config.storagePrefix}.*`, updates the Lesson Hub 100-point scorebar, and cleans up cleanly on unmount (`destroy()`, `0` console/HTTP errors).
