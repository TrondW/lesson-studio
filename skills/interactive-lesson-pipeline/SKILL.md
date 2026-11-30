---
name: interactive-lesson-pipeline
description: Autonomous 7-pass staged workflow for designing, authoring, critiquing, and publishing domain-agnostic interactive lessons (Lesson Hub + Unified 16:9 Narrated Player + 5-Engine Standalone Homework + Locked 10-Q Psychometric Quiz + optional Study Notebook) from curriculum outlines. Integrates domain.config.json, DESIGN.md theme compilation (compile-design-md.mjs), 5-Knowledge-Type pedagogy routing (R-PED-08), LS-I1–LS-I9 interactive slide labs, ASME interactive diagrams, open-archive media sourcing, bounded auto-repair loops, cold cross-model critique (R-CRI-01), and Studio Dashboard sign-off.
---

# Lesson Studio · Autonomous 7-Pass Interactive Lesson Pipeline

> **Path Resolution (Plugin or Standalone Symlink):** Paths starting with `packages/`, `docs/`, `skills/`, or `critics/` resolve against `${LESSON_STUDIO_ROOT}` (the `lesson-studio` repository or plugin root). Skill-local paths (`references/homework-craft.md`) resolve relative to this skill directory. Course content and `domain.config.json` resolve against the active target course repository (`${COURSE_ROOT}`).

Every Lesson Studio course compiles each lesson from a single declarative **`content/lessons/<ID>/spec.json` (v4)** inside an isolated per-lesson workspace (`1` worker = `1` directory; zero merge conflicts) into three coordinated student-facing views plus standalone homework and an optional study notebook:

1. **The Lesson Hub (`/lesson-hub?id=<ID>` on `--ls-surface-paper`):** Minimal header (course/lesson code + full-width plain-English `<h1>` above the cover plate; zero durations, breadcrumb clutter, or marketing slogans), uncropped Cover Plate Launcher (`LS-V1`), **100-Point Live Scorebar** (`40%` Mastery Check Quiz + `20%` Homework + `40%` Core Completion across Lecture, Readings, and Assigned Videos, persisted via `packages/slide-kit/progress-store.js` under `${config.storagePrefix}.*` and rolled up into the course gradebook alongside the 50-question `/exam` worth `25%`), flat single-concept checklist sections with uniform `2px` underlines ordered **Readings** (immediately clickable free HTTPS links only — zero `"Coming soon"` placeholders) → **Assigned Videos** (`/watch?lesson=<ID>&video=<VID_ID>`) → **Interactive Labs / 3D Portals** (only when genuinely instructional) → **Homework** (compact rows opening standalone autoscoreable `/homework?lesson=<ID>&item=<HW_ID>` pages across 5 reusable engines) → **Mastery Check** (`/quiz?lesson=<ID>`) → quiet inline `← Previous` / `Next →` navigation. Zero tabs, zero hidden reading accordions, and **zero classroom `"Discussion"` sections** (`R-HUB-01`–`R-HUB-05`).
2. **The Unified 16:9 Narrated Slide Player (`/player?lesson=<ID>&slide=<N>`):** Surrounded by `--ls-surface-stage-mat`, quiet `48px` top bar, collapsible floating-number thumbnail rail (`↑`/`↓` and `←`/`→`), fluid `container-type: size` 16:9 stage (`cqi`/`cqb` — never `transform: scale()`), spoken `narration` + optional phonetic `tts` track for every slide, synced `CC`, `Auto` advance pausing automatically at `pauseForExperiment` checkpoints, slide-up **`Notes`** drawer holding deeper context and citations, full-bleed Slide 01 Cover (`≤2` short intro paragraphs, zero repeated Hub outcomes), top-aligned assertion headings (`≥4` words, zero decorative eyebrows), Interactive Image Plates (`LS-V6`: `4×`/`8×` loupe, lightbox zoom, `i`-flip with square `×` close, verified click-only sparkles), 360° Object Turntables (`LS-V7`), full-bleed ASME interactive diagrams (`layout: "bleed-diagram"`, engraved 45° hatch frame, zero `ABCD/1234` border letters, zero bottom-right cartouches, companion direct-manipulation handles `R-INT-06`), generalized slide labs (`LS-I1`–`LS-I9`), privacy-first Screening Rooms (`LS-A2`, `youtube-nocookie.com` poster facade + transcript-verified `segments[]` + `Play Key Moments`), and a dark-stage plain-English **Summary Card** (`cardStyle: "field-card"`, `≤10` crisp bullets, zero eyebrows, zero `"Up next"`, single bottom-right **`Finish Lesson →`** CTA).
3. **The Locked 10-Question Mastery Check (`/quiz?lesson=<ID>`):** Separated outside the slide deck (`spec.quiz.questions`) so learners retrieve from memory (`P13`, `R-TPL-13`): pre-start rules gate, locked closed-book attempt with exit-and-reset guard, question jump strip, instant persistence to `progress-store.js`, per-option `optionWhy[]` diagnostic feedback, and `Review Slide N →` deep links. Governed by `skills/psychometric-assessment-craft/SKILL.md`, `packages/scripts/lint/quiz-lint.mjs`, and `critics/quiz-critic.md` (`≥95/100`).

---

## Mandatory Pre-Read (Binding Contracts)

- **Active Course Config & Design System:** `${COURSE_ROOT}/domain.config.json`, `${COURSE_ROOT}/DESIGN.md` (compiled via `packages/themes/compile-design-md.mjs` into `theme.generated.css` + `design-contract.json`; falls back to `${LESSON_STUDIO_ROOT}/DESIGN.md`), and optional `${COURSE_ROOT}/docs/domain-facts.md`
- **Platform Specs (`docs/`):** `DESIGN_SYSTEM.md`, `COMPONENT_GUIDE.md`, `LAYOUTS.md`, `LESSON_TEMPLATE.md`, `LEARNING_PRINCIPLES.md` (`P1`–`P22` + `KT-1`–`KT-5`), `RULES.md`, `STYLE.md`, `spec.schema.json`
- **Companion Core Skills:**
  - `skills/editorial-course-design-system/SKILL.md` (`DESIGN.md` customization + component routing)
  - `skills/open-archive-media-sourcing/SKILL.md` (`R-IMG-07` 9-API archival sourcing + anti-reuse index)
  - `skills/psychometric-assessment-craft/SKILL.md` (`R-QZ-01`–`R-QZ-07` assessment standard)
  - `references/homework-craft.md` (`R-HUB-03` 5-engine bespoke homework standard)

---

## Six Non-Negotiable Craft & Quality Laws

1. **Zero Janky SVGs, Zero Cropped Plates & Open-Archive Sourcing (`R-VIS-01`, `R-IMG-05`, `R-IMG-07`, `R-HIST-01` — Hard Veto):** Never draw crude static SVGs where a real archival plate, specimen photograph, calibrated 3D render, or clean multi-reference studio reconstruction (`studio-object-synthesis` / `object-360-turntable`) teaches better. Source primary imagery through `packages/scripts/assets/archive-sourcing.mjs` (`9` commercial-safe zero-auth APIs + bulk CC0 catalogs) AFTER inspecting the course image reuse index (`0` within-lesson repeats, `totalUses ≤ 2` across the course, `0` shared defaults across interactive labs). Preserve uncropped framing (`object-fit: contain` on `--ls-surface-stage`), ship sibling `<name>.json` provenance (`R-IMG-02`), and visually inspect rendered screenshots of every slide and interactive state.
2. **Active `DESIGN.md` Fidelity & Editorial Restraint (`R-SYS-01..23`, `R-HUB-01..05`):** Compile the course's `DESIGN.md` before authoring (`compile-design-md.mjs --check`). Maintain the Three-Surface Rule (`paper` / `plate` / `stage`), `≥12px` typography floor, WCAG AA contrast, zero decorative eyebrows (`R-SYS-23`), zero nested bordered boxes (`R-SYS-06`), exact SI/Greek casing (`R-SYS-15`), `≤200` words per desktop 16:9 slide with zero desktop vertical scroll (`R-SYS-01`), and solo-learner Hub honesty (`R-HUB-01`).
3. **5-Knowledge-Type Pedagogy Routing (`R-PED-08`):** Tag every learning outcome in `blueprint.json` with its Knowledge Type (`KT-1` Physical/Quantitative Law, `KT-2` Perceptual/Visual Discrimination, `KT-3` Procedural/Embodied Craft, `KT-4` Critical/Historical/Analytical, `KT-5` Integrative Studio/Field Practice) and bind real matching teaching moves and `LS-*` components — never invent fake formulas on historical/analytical lessons and never settle for static formula cards on quantitative lessons (`R-MATH-01`).
4. **Companion Direct Manipulation & Visual Beauty Gate (`R-INT-06`, `R-VIS-02` — Hard Veto):** Every spatially visible variable in a diagram (`LS-D1`–`LS-D8`), equation schematic (`LS-M3`), or slide lab (`LS-I1`–`LS-I8`) MUST expose a direct on-graphic drag handle (`packages/slide-kit/direct-manip.js`, `.ls-dm-handle`, `≥44×44 px` touch hit target, `getScreenCTM().inverse()`, keyboard `role="slider"` calling `preventDefault()` + `stopPropagation()` per `R-INT-03`) in 60 fps two-way sync alongside precision vernier controls. Every `LS-I1`–`LS-I9` slide lab MUST pass its domain critic(s) PLUS an independent cold cross-model `critics/interactive-beauty-critic.md` (`≥95/100`, `0` Hard Vetoes).
5. **Psychometric Rigor, Writing Discipline & Copyright Hygiene (`R-QZ-01..07`, `R-WRT-01..10`, `R-FACT-01..06`, `R-COP-01`):** Active, clear prose (`≤24` words target per sentence, literal physical verbs, Unicode `−` and `×`, zero AI-slop clichés or `"not X—Y"` tics); verified printed page citations (never relabeled PDF indices, `R-FACT-05`); per-option `optionWhy[]` on every MC quiz question and `miss` on every check/homework distractor (`R-PED-04`); zero cross-slide/alt-text leaks and zero spoiler Hint-2s (`R-PED-09`); copyright-clean media and study notebooks (`R-COP-01`).
6. **Cold Cross-Model Pass-6 Audit & Anti-Regression (`R-CRI-01`):** Never allow the authoring model family to grant Pass-6 PASS alone. Dispatch an independent cold cross-model critic, maintain a Prior-Round Residual Tracking table (`fixed | disputed | open`), and re-run affected critics after any post-critique edit.

---

## Best-in-Class Tool & Slide Lab Selection Matrix

Before drafting slides in Pass 2 (`blueprint.json`), evaluate all four platform capabilities (logging selected slides/kits OR a concrete `assetAuditNote` explaining why another medium teaches better):

| # | Capability Family | Canonical Runtime & Skill | Best Fit |
|---|---|---|---|
| **1** | **Interactive Slide Labs (`LS-I1`–`LS-I9`)** | `packages/slide-kit/labs/*` + `skills/slide-lab-*/SKILL.md` | `LS-I1` `tactile-reveal` (prediction-gated wipe/clue hunt); `LS-I2` `draw-predict` (freehand XY curve/geometry prediction); `LS-I3` `discovery-sandbox` (PhET-style open bench + pocket measuring tools + obstacles + missions); `LS-I4` `curation-wall` (select `K` of `N` + sequence + rationale); `LS-I5` `triage-sheet` (16-item specimen grid + `8×` loupe + expert diff); `LS-I6` `visual-forensics` (N-channel deduction + SVG proof overlay); `LS-I7` `video-timing` (all-intra timing capture or spatial scrub compare); `LS-I8` `spatial-bench` (floorplan, sample probe, nomograph, calibration ring); `LS-I9` `virtual-crit` / `socratic-mentor` (BYOK Gemini AI, max `3–5` per course, 100% deterministic fallback, `R-AI-01..05`). Never place identical lab archetypes on consecutive slides. |
| **2** | **Live Visual Equations & Charts (`LS-M3`, `LS-M7`, `LS-CH1`–`LS-CH6`)** | `packages/slide-kit/math-kit.js` (`registerEquationLaw`), `charts-kit.js` (`registerChartRenderer`) | Quantitative (`KT-1`) lessons: live 3-tier KaTeX Equation Machine (`type: "equation-machine"`), Coupled-Tradeoff Balance (`type: "balance"`), and 3-channel accessible scientific charts with collapsible `<details><table>` (`R-MATH-01`, `R-SYS-19`). |
| **3** | **ASME Interactive Diagrams & Optional 3D (`LS-D1`–`LS-D9`)** | `packages/slide-kit/diagrams/{draft,controls}.js` + `skills/interactive-technical-diagram/SKILL.md`; optional `config.extensions.sceneProvider` (`LS-D9`) | Mechanisms, vectors, cutaways, curves, scales, floorplans, and multi-stage flows (`diagram-critic ≥94/100` + `diagram-fact-critic 6/6`). Embed domain 3D scenes via `sharedScenePreset` when `extensions.sceneProvider` is configured (`R-SYS-08`, `R-SYS-18`). |
| **4** | **Open-Archive Media, Studio Objects & 360° Turntables (`LS-V1`–`LS-V7`)** | `packages/scripts/assets/{archive-sourcing,studio-object,object-360,action-video}.mjs` + `skills/{open-archive-media-sourcing,studio-object-synthesis,object-360-turntable}/SKILL.md` | All historical, anatomical, architectural, natural-science, and artifact plates (`R-IMG-07`, `R-HIST-01`, `R-PL3-04`). |

---

## The Autonomous 7-Pass Staged Workflow

**Swarm Isolation:** Author all lesson artifacts strictly inside **`${COURSE_ROOT}/content/lessons/<ID>/`**. Never hand-edit shared registries (`registry.js`, `hub-index.json`) — Pass 5/7 compiles them deterministically via `packages/scripts/curriculum-snap.mjs`.

**Bounded Auto-Repair Loop:** Passes **0–6 run autonomously** (max **2** bounded repair retries per failed gate; unresolved failures pause cleanly as `NEEDS_ATTENTION` in the Studio Dashboard). **Human sign-off occurs once in `packages/dashboard/` before Pass 7.**

### Pass 0 · Pre-Flight Configuration, Design Contract & Outline Audit
```bash
node ${LESSON_STUDIO_ROOT}/packages/themes/compile-design-md.mjs --in ./DESIGN.md --check
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/outline-audit.mjs <ID> --config ./domain.config.json
```
- Verify `domain.config.json` resolves cleanly (`storagePrefix`, `theme` / `designMdPath`, `voice`, `archives`, `extensions`).
- Validate `DESIGN.md` contrast and geometry tokens (`--check` exits `0`), compiling `theme.generated.css` + `design-contract.json` if `DESIGN.md` changed.
- Confirm `content/lessons/<ID>/outline.json` exists, prerequisite DAG is acyclic (`assumes[]` only references existing upstream lessons, `R-PED-10`), spelling matches `domain.config.json` (`R-WRT-05`), and solo-learner scope is clean.

### Pass 1 · Domain Research Dossier & Verified Sources → **Gate 1 (`critics/fact-critic.md` Pre-Build)**
Author **`content/lessons/<ID>/dossier.md`** and **`facts.json`**:
- Extract verified physical constants, equations, domain chronologies, and reference specifications from `config.extensions.domainFactsDoc` (`domain-facts.md`) and primary print/open references (recording `pageBasis`, single `edition`, and `year`; never relabeling PDF page indices as printed pages or inventing figure numbers, `R-FACT-05`).
- Verify every candidate public HTTPS reading (HTTP 200 + URL actually supports its rationale) and every candidate YouTube video (`LS-A2`: `youtube-nocookie.com` ID, transcript-verified `start → end` `segments[]`, `overview`, `watchFor[]`, `R-PL3-03`).
- Verify provenance, date, medium, and rights of every named primary artifact (`R-FACT-06`, `R-COP-01`).
- **Gate 1:** Run `critics/fact-critic.md` in Pass-1 Pre-Build Mode (injecting `domain-facts.md`). Must return `PASS` (`0` blockers, `0` majors; max 2 repairs).

### Pass 2 · Pedagogical Blueprint & Visual Medium Plan → **Gate 2 (Pedagogy + Learning + Continuity)**
Author a complete (never stub) **`content/lessons/<ID>/blueprint.json`**:
1. **Outcome → Knowledge Type (`KT-1`–`KT-5`) → Slide/Lab → Homework → Quiz Matrix:** Guarantee `100%` of quiz-assessed outcomes are taught on-deck (`R-PED-08`, `P2`), and check `config.pedagogy.aiPlacementBudget` if any `LS-I9` slide is planned (`R-AI-04`).
2. **Misconception Attack Table (`P12`):** Map each misconception to the exact interactive lab, prediction gate, homework exercise, or quiz distractor that provokes and resolves it (`≥2/3` distractors per MC item trace here).
3. **Slide-by-Slide Arc, Layout Selection (`docs/LAYOUTS.md`) & DAG Vocabulary (`introduces[]`, `assumes[]` per `R-PED-10`):** Follow the clean 12–25 slide arc: Full-Bleed Cover → Opening Question (`?`) → Concept / Diagram / Equation / Slide Lab / Screening slides → Dark-Stage Plain-English Summary (`Finish Lesson →`) → Locked 10-Q `/quiz`.
4. **Tool Audit, Direct-Manipulation Plan (`R-INT-06`) & Homework Mix (`references/homework-craft.md`):** Record exact visual medium per slide, direct-manipulation handle pairings, and a tailored 3-task homework mix summing to `20 pts`.
- **Gate 2:** Run `critics/pedagogy-critic.md`, `critics/learning-critic.md`, and `critics/curriculum-continuity-critic.md` in parallel (Pre-Build Mode). All three must `PASS` (max 2 repairs).

### Pass 3 · Author Canonical `spec.json` (v4) Copy, Homework & Quiz → **Gate 3 (Linters + Writing + Quiz + Fact Delta)**
Author **`content/lessons/<ID>/spec.json`** conforming to `docs/spec.schema.json`:
- Author declarative slides using registered types in `packages/player/slide-renderers.js` (`cover`, `opening`, `concept`, `photo`, `media`, `equation-machine`, `balance`, `video-screening`, `prediction`, `check`, `compare`, `table`, `stages`, `key-number`, `field-trip`, `lab-sheet`, `fault-clinic`, `crit-room`, `tactile-reveal`, `draw-predict`, `discovery-sandbox`, `curation-wall`, `triage-sheet`, `visual-forensics`, `video-timing`, `spatial-bench`, `virtual-crit`, `socratic-mentor`, `summary`, plus any domain-registered types via `registerSlideType()`).
- Author dual-track speech on every slide: clean screen-caption `narration` (exact printed notation, zero inline TTS tags) AND optional `tts` overrides (`{ voiceId, style, script }` using `domain.config.json` voice & pronunciation lexicon) + timed `cues[]` (`sparkle`, `diagramState`, `pauseForExperiment`).
- Author `hub` cleanly for solo study (`R-HUB-01..05`): verified free HTTPS `readings`, standalone `videos[]`, optional labs/portals, bespoke `homework[]` summing to `20 pts` (`references/homework-craft.md`), and top-level locked 10-question `quiz.questions[]` (`skills/psychometric-assessment-craft/SKILL.md`).
- **Gate 3:** Run all three deterministic linters first (all must exit `0`):
  ```bash
  node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/spec-lint.mjs <ID> --config ./domain.config.json
  node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/quiz-lint.mjs <ID> --config ./domain.config.json
  node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/hw-lint.mjs <ID> --config ./domain.config.json
  ```
  Then run `critics/writing-critic.md`, `critics/quiz-critic.md` (`≥95/100`, `0` Hard Vetoes), and `critics/fact-critic.md` delta. All must `PASS` (max 2 repairs).

### Pass 4 · Parallel Multimodal Asset, Diagram & Interactive Lab Production → **Gate 4 (Per-Asset Critics)**
Fan out cleanly across tracks:
- **4A · Archival Media, Studio Objects & 360° Turntables (`assets/`):**
  - Source primary plates via `packages/scripts/assets/archive-sourcing.mjs` (`index` → `search --sheet` → visual inspection → `fetch` → `validate --strict --verify-canonical`, `R-IMG-07`, `R-HIST-01`), clearing `critics/domain-historian-critic.md` (`≥92/100`) and `critics/curatorial-pairing-critic.md` (`≥92/100`).
  - Use `studio-object.mjs` (`critics/studio-object-critic.md`) for clean multi-reference artifact reconstructions, `object-360.mjs` (`critics/object-360-critic.md` + `LS-V7`) for 360° turntables, `action-video.mjs` for dense-keyframe timing/traversal clips (`LS-I7`), and `image-gen.mjs` ONLY as a disclosed illustration fallback when no real archival plate fits (`R-IMG-02`, `R-IMG-04`).
- **4B · ASME Interactive Diagrams & `LS-I1`–`LS-I9` Slide Labs (`diagrams/` & `spec.json`):**
  - Build technical diagrams via `packages/slide-kit/diagrams/{draft,controls}.js` + `direct-manip.js` (`skills/interactive-technical-diagram/SKILL.md`), passing BOTH `critics/diagram-critic.md` (`≥94/100`, `0` Hard Vetoes across `min`/`default`/`max` + all discrete states) AND `critics/diagram-fact-critic.md` (`6/6 + 0 omissions`).
  - Build slide labs via their dedicated `skills/slide-lab-*/SKILL.md`, passing BOTH their domain critic(s) (`tactile-reveal-critic`, `discovery-physics-critic` + `discovery-scaffolding-critic`, `craft-timing-critic`, or `ai-pedagogy-critic`) AND a mandatory cold cross-model **`critics/interactive-beauty-critic.md`** round (`≥95/100`, `0` Hard Vetoes across 2× DPI multi-state screenshots).
- **4C · Optional Domain 3D Provider (`extensions.sceneProvider`):** Verify live readout parity (`R-FACT-04`), plate-ground integration (`R-SYS-18`), corner inset positioning (`R-SYS-08`), idle draw halt (`R-LAT-04`), and visual extreme-state inspection.

### Pass 5 · Compile Bundle, Synthesize Voice, Verify Sparkles & Run Deterministic Eval → **Gate 5 (Tier-1 Automated Suite)**
```bash
node ${LESSON_STUDIO_ROOT}/packages/scripts/curriculum-snap.mjs --lesson <ID> --config ./domain.config.json
python3 ${LESSON_STUDIO_ROOT}/packages/scripts/assets/lesson-voice.py <ID> --config ./domain.config.json
node ${LESSON_STUDIO_ROOT}/packages/scripts/serve.mjs --port 8769 &
node ${LESSON_STUDIO_ROOT}/packages/scripts/eval/lesson-walk.mjs "http://localhost:8769/player?lesson=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/eval/lesson-interact.mjs "http://localhost:8769/player?lesson=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/eval/lesson-latency.mjs "http://localhost:8769/player?lesson=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/eval/verify-sparkles.mjs <ID> --port 8769
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs --contract ./design-contract.json --url "http://localhost:8769/lesson-hub?id=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs --contract ./design-contract.json --url "http://localhost:8769/player?lesson=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs --contract ./design-contract.json --url "http://localhost:8769/homework?lesson=<ID>&item=<HW_ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs --contract ./design-contract.json --url "http://localhost:8769/quiz?lesson=<ID>"
```
- Confirm `lesson-voice.py` masters `-18 LUFS` `.m4a` clips via SHA256 cache with Whisper timestamp alignment (`R-OPS-01`) and `0` missing clips.
- Confirm `lesson-walk.mjs` captures `1600×900`, `2560×1440`, `768×1024`, and `390×844` screenshots with `0` overflow, `0` text collisions, `0` console/HTTP errors, and `0` leaked listeners across slide transitions (`lesson-interact.mjs`, `R-INT-01`).
- Visually inspect rendered screenshots of every slide, interactive state, calibrated sparkle grid, and responsive viewport (`R-SYS-22`).

### Pass 6 · Final Multimodal Critique & Cold Cross-Model Adversary → **Dashboard Human Gate**
Invoke **`skills/lesson-critic-panel/SKILL.md`** in Final Multimodal Mode:
- Run visual/runtime/continuity critics (`design-critic`, `visual-critic`, `interactivity-auditor`, `latency-critic`, `curriculum-continuity-critic`, plus any configured `config.extensions.specialistCriticsDir` critics) in parallel.
- **Mandatory Cold Cross-Model Adversary (`R-CRI-01`):** Dispatch an independent critic on a different model family reading `spec.json`, `dossier.md`, `blueprint.json`, live 2× DPI screenshots, and lab code cold (without prior critique logs).
- Fix every verified Blocker and Major (max 2 bounded repair loops), maintain Prior-Round Residual Tracking (`fixed | disputed | open`), and run Regression Re-Checks on every edited slide.
- Write merged report to `content/lessons/<ID>/critiques/CRITIQUE.md` and `critique-summary.json`.
- **STOP FOR HUMAN SIGN-OFF:** Surface the lesson's Review Packet (Cover Plate, Hub preview, slide contact strip, critic scoreboard including Cross-Model verdict, optional Notebook dry-run) in **`packages/dashboard/`** (`node ${LESSON_STUDIO_ROOT}/packages/dashboard/server.mjs`).

### Pass 7 · Post-Approval Publication & Optional Study Notebook (`R-OPS-01`, `R-COP-01`)
Only after explicit owner approval in the Studio Dashboard:
```bash
# Optional copyright-clean study notebook (run SEQUENTIALLY across lessons to avoid 429 limits):
node ${LESSON_STUDIO_ROOT}/packages/scripts/assets/lesson-notebook.mjs <ID> --config ./domain.config.json --publish
node ${LESSON_STUDIO_ROOT}/packages/scripts/curriculum-snap.mjs --config ./domain.config.json
```
- Package and preview via `packages/scripts/assemble.mjs` and `packages/scripts/deploy.sh` (Cloudflare Workers Static Assets template; media paths routed via `packages/slide-kit/asset-url.js`). **Never commit, push, or run production deploys without explicit owner approval.**
