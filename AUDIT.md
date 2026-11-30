# Skills, Slide Systems, Critics & Pipelines Shareability Audit

**Source audited:** `/Volumes/Loadstar/Code/GlassWorks/` (primarily `School/` and `.agent/skills/`)
**Date:** 2026-11-30
**Scope:** 19 skills · 26 critic files (`README.md` + 25 critics) · Unified 16:9 Lesson Player (35 slide types) · 59 Design Kit components + 16 Next-Gen Interactive Labs (`CS-I1`–`CS-I16`) · 33 automation/asset/lint/Chrome-eval scripts · 5-view Studio Dashboard (`tools/dashboard/`) · 11 canonical design & pedagogy specs (`docs/school/`).

---

## Executive Verdict

Approximately **80% of the engineering and pedagogical IP** built for Camera School is domain-agnostic or cleanly separable via a thin **Theme Pack + Domain Adapter** layer:

| Asset Class | Total Audited | Generalize Directly / Parameterize | Extract Pattern Only | Domain-Specific (Leave in GlassWorks) |
|---|---:|---:|---:|---:|
| **Skills** (`.agent/skills/`) | 19 | **13** (+ `impeccable` 3P generic = 14) | 3 (UX patterns folded into Tier 2) | 5 (`metering-lab`, `optics-movements`, `studio-lighting-lab`, `camera-builder`, `camera-critic`) |
| **Player & Core Kits** (`player/`, `kit/`, `diagrams/`) | 16 modules | **14** (10 Class A + 4 Class B) | 2 (`math-kit` presets, `stage3d-kit`) | `kit/physics/*` (5 optics/chemistry math modules) |
| **Interactive Slide Labs** (`CS-I1`–`CS-I16`) | 16 labs | **6** (`I1`, `I2`, `I6`, `I7`, `I8`, `I13`) | **6** (`I4`, `I5`, `I9`, `I11`, `I12`, `I16`) | **4** (`I3` darkroom, `I10` 4×5 view camera, `I14` film tank, `I15` RA-4 enlarger) |
| **Critics** (`.agent/critics/`) | 25 + README | **20** (12 universal + 8 asset/lab) | 2 (`photo-historian`, `curatorial-pairing` templates) | 3 (`craft-challenge` photo specifics, `metering-color`, `optics-movements`) |
| **Scripts** (`scripts/`, `scripts/lesson/`) | 33 | **26** (7 asset + 19 build/lint/eval) | 2 (legacy voice, 3D archiver) | 5 (3 one-off migrations, `test-physics`, `sites.mjs` config) |
| **Studio Dashboard** (`tools/dashboard/`) | 11 files | **11** (behind `studio-config.json`) | 0 | 0 |

---

## 1. Skills Shareability Matrix (19 Skills)

### Tier 1 · Core Lesson, Interactive Slide & Design System (3 Skills)

| Current Skill | Source | Target Generalized Skill | Coupling & Refactoring Needed |
|---|---|---|---|
| `camera-school-lesson` | `School/.agent/skills/camera-school-lesson/` (192L + `homework-craft.md` 73L) | `interactive-lesson-pipeline` | Core 7-pass DAG pipeline, Three-View model (Hub + 16:9 Player + locked Quiz), 100-pt scorebar, 5-Knowledge-Type routing, dual-track voice, 5-engine `/homework`, and bounded auto-repair loop are generic. Parameterize 4-family Tool Audit Matrix, voice ID, Notebook/CDN config, and remove intro-camera/hardware checks. |
| `camera-school-design` | `School/.agent/skills/camera-school-design/` (82L) | `editorial-course-design-system` | Component-routing governance ("reuse first"), typography floor (`≥12px`), SI/Greek casing, WCAG AA ink, CSS isolation, inline-style cap (`≤4`), `cqi`/`cqb` scaling, eyebrow prohibition, direct-manip invariant, and CLI + critic gates are universal. Swap Three-Material palette & `CS-*` → `LS-*` IDs via Theme Pack. |
| `camera-school-diagram` | `School/.agent/skills/camera-school-diagram/` (164L + `ENGINEERING_DRAFTING_STANDARDS.md` 94L) | `interactive-technical-diagram` | `ENGINEERING_DRAFTING_STANDARDS.md` (ASME Y14.2 / ISO 128) is 100% generic. `mountDiagram`, 5-point micro-detail pass, Photos-Beat-SVGs, `R-INT-06` companion handles, and dual-critic gate generalize cleanly. Parameterize substrate palettes & rename `CS-D6` Studio Floorplan → Spatial Setup Floorplan; remove camera/film baseline defaults. |

### Tier 2 · Generalized Interactive Slide Labs (6 Skills — 5 Direct + 1 Abstracted)

| Current Skill | Source | Target Generalized Skill | Coupling & Refactoring Needed |
|---|---|---|---|
| `camera-school-tactile-reveal` | `School/.agent/skills/camera-school-tactile-reveal/` (103L) | `slide-lab-tactile-reveal` | **Very high portability.** `LS-I1` mask-reveal + budgeted clue hunt + keyboard region fallback and `LS-I2` NYT "You Draw It" curve RMSE & image-overlay prediction work for any subject. Parameterize reveal skins (`developer-tray`/`rubylith` → neutral `mask-reveal`/`scratch-plate`/`evidence-budget`). |
| `camera-school-phet-sandbox` | `School/.agent/skills/camera-school-phet-sandbox/` (66L) | `slide-lab-discovery-sandbox` | **Very high portability.** All 5 CU Boulder PhET Implicit Scaffolding pillars (direct manipulation without redundant sliders, toggleable invisible-to-visible layers, detachable pocket instruments, misconception obstacles, quiet `check(state)` missions) transfer directly. Decouple solver registration & pocket tools from optical bench presets. |
| `camera-school-ai-studio` | `School/.agent/skills/camera-school-ai-studio/` (81L) | `slide-lab-byok-ai-critique` | **Very high portability.** Zero-server BYOK key vault, client JPEG resize (`≤1024px`), turn/round caps, course AI placement budget, structured JSON `(x, y)` pins, anti-sycophancy prompt contract, and 100%-credit deterministic fallback generalize directly. Parameterize critic personas & Socratic drill stages. |
| `camera-school-craft-challenge` | `School/.agent/skills/camera-school-craft-challenge/` (71L) | `slide-lab-curation-timing` | **Split:** Keep `CS-I6` Exhibition Curation & Sequencing Wall (`LS-I4`) + `CS-I4` video timing/reaction capture (`0.5×` practice speed, calibrated `peakTimeSec` post-mortem, `LS-I7`) + `forensics-board`. Leave `CS-I3` wet-darkroom enlarger in photography domain. |
| `camera-school-editorial-forensics` | `School/.agent/skills/camera-school-editorial-forensics/` (36L) | `slide-lab-selection-forensics` | **High portability.** `CS-I13` 16-frame burst triage (`LS-I5` with 8× loupe, Keep/Reject markup, master-editor diff) and `CS-I16` multi-channel visual reverse-engineering + post-submit SVG proof overlays (`LS-I6`) generalize by parameterizing grid chrome and deduction channels. |
| *(Abstracted from `studio-lighting-lab`, `metering-lab`, `optics-movements`)* | `lighting-floorplan-kit.js`, `metering-zone-kit.js`, `film-chem-lab-kit.js`, `color-enlarger-kit.js`, `perspective-matcher-kit.js` | `slide-lab-spatial-bench` *(new generalized skill)* | Extracts the 4 reusable interactive slide mechanics without photography physics: (1) 2D draggable spatial floorplan ↔ live visual monitor, (2) spatial sample-probe reticle over real images, (3) 2D nomograph operating point driving live curves/outcomes, (4) clickable N-patch calibration ring-around. |

### Tier 3 · Asset Creation & Archival Sourcing (3 Skills)

| Current Skill | Source | Target Generalized Skill | Coupling & Refactoring Needed |
|---|---|---|---|
| `camera-school-photo-sourcing` | `School/.agent/skills/camera-school-photo-sourcing/` (206L + `ARCHIVE_DIRECTORY.md` 251L) | `open-archive-media-sourcing` | **Very high portability.** 9 live zero-auth commercial-safe APIs (ArtIC, Cleveland, Getty, Rijksmuseum, LoC, Commons, Openverse, NASA, Wellcome) + 5 bulk catalogs, non-commercial rights quarantine (V&A/BnF), contact-sheet vetting, uncropped WebP + JSON provenance, `--verify-canonical` live diff, anti-reuse budget, and diversity rule generalize cleanly. Parameterize media-type filters (`Photograph` → `Blueprint`/`Drawing`/`Map`/`Specimen`/any) and remove photography chronology & LoC negative-size rules into an optional domain plugin. |
| `camera-school-studio-object` | `School/.agent/skills/camera-school-studio-object/` (36L) | `studio-object-synthesis` | **~100% portable.** Multi-reference (`2–4` real photos) Nano Banana clean-backdrop object synthesis + side-by-side reference critic + honest `"studio-reconstruction"` provenance JSON works for any physical artifact, specimen, or instrument. Parameterize backdrop presets. |
| `camera-school-object-360` | `School/.agent/skills/camera-school-object-360/` (44L) | `object-360-turntable` | **100% portable.** Gemini Omni 1.2 Flash seamless `first == last` frame loop + `ffmpeg` all-intra (`-g 1`) instant-scrub MP4 + 8-angle QA contact strip + `LS-V7` drag-to-rotate viewer works for any physical 3D object. |

### Tier 4 · Quality, Critique & Psychometric Assessment (3 Skills)

| Current Skill | Source | Target Generalized Skill | Coupling & Refactoring Needed |
|---|---|---|---|
| `camera-school-critique` | `School/.agent/skills/camera-school-critique/` (68L) | `lesson-critic-panel` | Stage-gated panel (Pre-Build + Final Multimodal), deterministic-before-LLM execution, cold cross-model adversary, independent finding verification, Prior-Round Residual Tracking, and Regression Re-Check are universal. Parameterize domain-specific specialist critics via `domain.config.json`. |
| `camera-school-quiz-craft` | `School/.agent/skills/camera-school-quiz-craft/` (107L) | `psychometric-assessment-craft` | **~95% portable.** Haladyna-Downing-Rodriguez / NBME / Biggs / Bloom-DOK / Wieman / Roediger-Butler item-writing laws (`R-QZ-01..07`), `slideRef` grounding, option-length parity, balanced keys, `optionWhy[]` anti-misinformation feedback, and `quiz-lint` + `quiz-critic` (`≥95/100`) transfer intact. Swap course exam blueprints & vignette examples. |
| `impeccable` | `.agent/skills/impeccable/` (v4.8.0 Apache 2.0) | *(Reference upstream / keep as peer skill)* | Already 100% domain-agnostic third-party UI/UX design & live-browser polish toolkit. Do not fork inside `lesson-studio`; document as a recommended companion skill. |

### Domain-Specific / Leave in GlassWorks (5 Skills)

- `camera-school-metering-lab` (1° spot meter/Zones, Q10 film tank, RA-4 color enlarger) — *patterns extracted into `slide-lab-spatial-bench`.*
- `camera-school-optics-movements` (4×5 Scheimpflug view camera + dolly-vs-focal-length) — *all-intra video scrub extracted into `slide-lab-curation-timing`.*
- `camera-school-studio-lighting-lab` (Family of Angles portrait/glass studio) — *2D floorplan↔monitor extracted into `slide-lab-spatial-bench`.*
- `camera-builder` & `camera-critic` (Three.js procedural camera CAD + 5-plate WebGL auditor) — *photography/3D-camera specific; optionally note the multi-view 3D visual audit as a future meta-pattern.*

---

## 2. Interactive Slide Design System & Runtime Shareability

### Class A — Immediately Domain-Agnostic Runtime (10 Core Pieces)
1. **Unified 16:9 Container-Query Player** (`player.html`, `lesson-player.js`, `spec-adapter.js`, `lesson-player.css`, core `slide-renderers.js`): `48px` top bar, resizable thumbnail rail, `container-type: size` 16:9 stage (zero `transform: scale()`), `cqi`/`cqb` typography, slide-up Notes drawer, `40px` bottom dock, dual-mode audio + virtual-script caption engine, cue actions (`sparkle`, `diagramState`, `pauseForExperiment`), strict keyboard/Esc unwind, `≤1024px` drawer & `≤720px` vertical stack, `requestIdleCallback` slide prefetch.
2. **Core 19 Slide Types**: `cover`, `opening`, `photo`/`media`, `concept`, `check`, `compare`, `table`, `stages`, `key-number`, `summary` (`field-card`), `quiz`, `prediction`, `equation-machine`, `balance` (generalized from `reciprocity`), `video-screening`, `field-trip`, `lab-sheet`, `fault-clinic`, `crit-room` + **pluggable `registerSlideType(type, renderer)`** registry.
3. **Composable Concept Attachments**: interactive image plate (`LS-V6`), 360° turntable (`LS-V7`), declarative interactive diagram (`folioDiagram`), custom ES lab mount (`customLab`), scientific chart (`chart`), before/after scrubber (`beforeAfter`), loupe (`loupe`), annotated image (`annotatedImage`), KaTeX formula + `where[]`, live readouts, earned-reveal (`reveal`), progressive `steps`.
4. **`kit/direct-manip.js`** (487L): CTM-accurate SVG pointer-capture handles, `44×44px` WCAG touch targets, DOM re-render resilience, keyboard step isolation.
5. **`kit/viewers-kit.js`** (503L): Proof mount, 4×/8× loupe, before/after wipe, callout pins, `<dialog>` lightbox, 360° video/frame turntable.
6. **`kit/media-kit.js`** (571L): Privacy-first `youtube-nocookie.com` Screening Room (`segments[]` highlight auto-skip + `watchFor[]`), local MP4 (`-1f/+1f` frame step + WebVTT), voice bar.
7. **`kit/assess-kit.js`** (449L): Prefix-tolerant numeric parser, prediction gate, MC/numeric checks with graduated hint ladders, fault clinic, 4-criterion crit room, live CSV-exportable lab data sheet.
8. **`kit/progress-store.js`** (544L): Versioned `localStorage` 100-pt lesson + course gradebook (parameterize `storagePrefix` and grade weights).
9. **`kit/asset-url.js`** (93L): CDN rewriting with automatic same-origin fallback.
10. **`diagrams/cs-draft.js` + `diagrams/cs-controls.js` + generic `engraving-kit.js`**: Declarative ASME/ISO interactive SVG plate & control runner with `setState()` cue-sync API.

### Class B — High-Leverage Configurable Slide Kits (7 Modules)
- `kit/interactive-kit.css` (1,594L) → Pure CSS custom-property theming (`--ls-*`).
- `kit/reveal-draw-kit.js` (2,948L) → `LS-I1` Tactile Reveal + `LS-I2` Draw-to-Predict.
- `kit/curation-wall-kit.js` (1,097L) → `LS-I4` Drag/Keyboard Curation & Sequencing Board.
- `kit/byok-gemini-kit.js` (3,006L) → `LS-I9` BYOK Multi-Voice Pin Critique + Socratic Mentor.
- `kit/contact-sheet-edit-kit.js` (1,675L) → `LS-I5` Visual Triage & Expert-Diff Sheet.
- `kit/math-kit.js` (2,800L) → Keep `mountFormulaPlate` + generic `mountEquationMachine` runtime; move photography `EQUATION_LAWS` out to domain adapters.
- `charts-kit.js` (852L) → Keep axes/markers/ground/accessible data table; move 6 photography datasets out to domain adapters.

### Class C — Domain Simulations Abstracted into Generic Slide Lab Frameworks
- `phet-sandbox-kit.js` → Split into generic `LS-I3` **Discovery Sandbox Framework** (stage chrome, draggable pocket measuring tools tray, layer toggle bar, obstacle drop-in slot, quiet mission auto-checker, collision-free callout manager) accepting any domain solver plugin.
- `shoot-forensics-kit.js` + `viewfinder-challenge-kit.js` (`forensics-board`) → Unified `LS-I6` **Multi-Channel Visual Forensics** accepting arbitrary `channels[]` and post-submit SVG proof overlay primitives.
- `viewfinder-challenge-kit.js` (video timing) + `perspective-matcher-kit.js` (all-intra `-g 1` scrub + crop) → Unified `LS-I7` **Video Timing & Scrub-Comparator Lab**.
- `lighting-floorplan-kit.js` + `metering-zone-kit.js` + `film-chem-lab-kit.js` + `color-enlarger-kit.js` → Reusable `LS-I8` **2D Spatial Floorplan / Sample-Probe / Nomograph / Ring-Around Primitives**.

---

## 3. Critics, Scripts & Dashboard Shareability

- **Critics (20 generalized + 2 domain-adaptable templates):**
  - **12 Universal Lesson/Slide Critics:** `fact-critic`, `pedagogy-critic`, `learning-critic`, `curriculum-continuity-critic`, `visual-critic`, `interactivity-auditor`, `latency-critic`, `styleguide-critic`, `writing-critic`, `design-critic`, `quiz-critic`, `interactive-beauty-critic`.
  - **8 Generalized Asset/Lab Critics:** `diagram-critic`, `diagram-fact-critic`, `tactile-reveal-critic`, `discovery-physics-critic`, `discovery-scaffolding-critic`, `ai-pedagogy-critic`, `studio-object-critic`, `object-360-critic`.
  - **2 Template Critics (parameterized by domain):** `domain-historian-critic` (generalized from `photo-historian-critic`), `curatorial-pairing-critic` (generalized from `curatorial-pairing-critic`), plus `craft-timing-critic` (generalized from `craft-challenge-critic`'s deterministic scoring & `0.5×` accessibility pattern).
- **Scripts (26 generalized):**
  - *Asset & Media (7):* `archive-sourcing.mjs`, `image-gen.mjs`, `studio-object.mjs`, `object-360.mjs`, `action-video.mjs`, `lesson-voice.py`, `lesson-notebook.mjs`.
  - *Build, Lint & Eval (19):* `curriculum-snap.mjs`, `lesson-plan.mjs`, `assemble.mjs`, `serve.mjs`, `deploy.sh`, `deploy_cdn.sh`, `outline-audit.mjs`, `spec-lint.mjs`, `quiz-lint.mjs`, `hw-lint.mjs`, `lesson-lint.mjs`, `design-audit.mjs`, `lesson-walk.mjs`, `lesson-interact.mjs`, `lesson-latency.mjs`, `verify-sparkles.mjs`, `parse-critics.mjs`, `lesson-eval.mjs`, plus `sites.config.example.mjs`.
- **Studio Dashboard (`tools/dashboard/`):** 100% portable once `server.mjs` reads `studio-config.json` instead of importing Camera School curriculum JS files directly.
