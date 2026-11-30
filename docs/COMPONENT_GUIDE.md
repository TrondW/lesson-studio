# Lesson Studio · Component Guide (`LS-*` Catalog)

> **Design System & Tokens:** [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) · **Slide Layouts:** [`LAYOUTS.md`](./LAYOUTS.md) · **Technical Diagrams:** [`DIAGRAM_AESTHETIC_GUIDE.md`](./DIAGRAM_AESTHETIC_GUIDE.md) · **Math & Charts:** [`MATH_CHARTS_GUIDE.md`](./MATH_CHARTS_GUIDE.md) · **Rules Ledger:** [`RULES.md`](./RULES.md)

Every UI primitive, media viewer, technical diagram, scientific chart, assessment widget, and interactive slide lab in Lesson Studio belongs to the **`LS-*`** component system under `packages/`. All components are **zero-dependency browser ESM** styled through `--ls-*` tokens and `@layer ls.kit` so any project's `DESIGN.md` skins the entire platform cleanly.

---

## 0. Standard Lifecycle, Cue-Sync & Registry Contracts

Every interactive component, diagram, chart, and slide lab implements the same deterministic mounting contract:

### Mount & Cleanup Signature (`destroy()` Mandate)

```js
/**
 * @param {HTMLElement} container - Target DOM element (emptied or owned by component)
 * @param {Object} spec           - Declarative slide/component configuration from spec.json
 * @param {Object} [ctx]          - Optional Player context:
 *   { config, progress, emitCue, pauseNarration, assetUrl, theme, signal }
 * @returns {{ setState?: (patch: Object) => void, getState?: () => Object, destroy: () => void }}
 */
const instance = mountComponent(container, spec, ctx);

// Later, when narration fires a timed cue tick:
instance.setState?.({ frequencyHz: 440, showHarmonics: true });

// Mandatory on slide navigation or unmount (R-INT-01):
instance.destroy();
```

**Mandatory `destroy()` Guarantees:**
1. Removes every `window`, `document`, and element event listener (prefer passing an internal `AbortController` `signal`).
2. Cancels every `requestAnimationFrame`, `setTimeout`, and `setInterval`.
3. Disconnects every `ResizeObserver`, `IntersectionObserver`, and `MutationObserver`.
4. Releases canvas/WebGL contexts, closes open `<dialog>`/popovers, and revokes any object URLs.
5. Never swallows runtime errors in empty `catch {}` blocks—surfaces structured `{ code, component, detail }` diagnostics via `console.error` / eval hooks (`R-INT-05`).

### Pluggable Extensions Without Forking Core

| Extension Point | ESM Module | Registration API |
|---|---|---|
| Custom slide types | `packages/player/slide-renderers.js` | `registerSlideType(type, { layout, mount })` |
| Custom equation laws (`LS-M3`) | `packages/slide-kit/math-kit.js` | `registerEquationLaw(id, lawSpec)` |
| Custom chart renderers (`LS-CH*`) | `packages/slide-kit/charts-kit.js` | `registerChartRenderer(id, rendererFn)` |
| Custom sandbox solvers (`LS-I3`) | `packages/slide-kit/labs/discovery-sandbox-kit.js` | `registerSandboxPreset(id, presetSpec)` |
| Optional 3D scene provider (`LS-D9`) | `domain.config.json` → `extensions.sceneProvider` | `mountScene(stageEl, preset, ctx)` |

---

## Family 01 · Foundations, Surfaces & Chrome (`LS-F1`–`LS-F5`)

*CSS Module:* `packages/slide-kit/interactive-kit.css` + active theme (`@layer ls.theme`)

| ID | Component | Surface | Purpose & Key Rules |
|---|---|---|---|
| `LS-F1` | **Three-Surface Token Matrix** | All Three | Semantic CSS custom properties (`--ls-surface-paper`, `--ls-surface-plate`, `--ls-surface-stage`, `--ls-ink*`, `--ls-accent*`). Zero raw inline hex/rgba (`R-SYS-07`), WCAG 2.2 AA contrast (`R-SYS-16`). |
| `LS-F2` | **Typography Scale & Hierarchy** | All Three | Condensed display/slide headings, optical-size serif body prose, `tabular-nums` monospace telemetry, KaTeX mathematics. Hard `≥12px` floor (`R-SYS-05`), exact SI/Greek casing (`R-SYS-15`), zero decorative eyebrows (`R-SYS-23`). |
| `LS-F3` | **Hairline, Spacing & Geometry Grammar** | All Three | `4–72px` rhythm, `1px`/`2px` hairlines, flat geometry (`--ls-radius-sharp: 2px`), One-Container-Level rule (`R-SYS-06`). |
| `LS-F4` | **Editorial Annotation Marks** | Paper only | One-shot SVG margin marks (mastered circles, checkmarks, score tallies) with `prefers-reduced-motion` static fallback; never inside dark stage diagrams or looping. |
| `LS-F5` | **Archival Plate & Media Rebate Chrome** | Stage on Paper | Frame-edge classification headers (`PLATE 01 · 16:9`, frame indices) imprinted strictly inside matte `--ls-surface-stage` mounts (`≥12px`, `.ls-unit` for SI casing). |

---

## Family 02 · Unified 16:9 Player Shell, Navigation & Hub (`LS-N1`–`LS-N5`)

*ESM Modules:* `packages/player/lesson-player.js`, `packages/player/slide-renderers.js`, `packages/player/spec-adapter.js`, `packages/player/lesson-player.css`

| ID | Component | Surface | Purpose & Accessibility |
|---|---|---|---|
| `LS-N1` | **Unified 16:9 Player Shell & Collapsible Thumbnail Rail** | Stage (`48px` top bar, `--ls-surface-stage-mat` surround, rail, `40px` dock) | Quiet top bar (`← Lesson`, code, title); collapsible thumbnail rail with floating slide numbers over WebP stills, single active frame border, `[` toggle, seam drag, dynamic `role="dialog"` drawer at `≤1024px`, `<dialog closedby="any">` shortcuts modal (`?`), and `↑`/`↓` + `←`/`→` keyboard nav. |
| `LS-N2` | **40 px Bottom Dock & Slide-Up Notes Drawer** | Stage (`40px` dock; 2-row `≤720px`) | Left `← [02 / 19] →` stepper; Center narration transport (`Play/Pause`, cue-tick scrubber, speed, `CC`, `Auto` with `pauseForExperiment`); Right slide-up **`Notes`** drawer trigger, `?` shortcuts, and `Fullscreen` (`F`, 2.5 s idle fade). |
| `LS-N3` | **Fluid Container-Query 16:9 Stage & Layouts** | Paper / Plate / Stage | `container-type: size` stage scaling fluidly with `cqi`/`cqb` across `1280×720` → `2560×1440` and stacking cleanly `≤720px` (`LAYOUTS.md`). Zero desktop scrolling (`R-SYS-01`). |
| `LS-N4` | **Vertical Reading Rail & Course Breadcrumb** | Stage on Paper | Sticky left navigation strip for long-form reading companions and multi-lesson unit rolls; collapses to horizontal scroll strip `≤760px`. |
| `LS-N5` | **Lesson Hub & 100-Point Gradebook Chrome** | Paper | Minimal Hub header, Cover Launcher, live 100-pt scorebar (`40%` Quiz + `20%` Homework + `40%` Core Completion via `progress-store.js`), identically underlined checklist sections (`R-HUB-01`–`R-HUB-05`), and DAG prerequisite chips. |

---

## Family 03 · Precision Controls & Telemetry (`LS-C1`–`LS-C6`)

*ESM Modules:* `packages/slide-kit/direct-manip.js`, `packages/slide-kit/interactive-kit.css`

| ID | Component | Surface | Purpose & Rules |
|---|---|---|---|
| `LS-C1` | **Action Buttons** | Paper & Stage | One Primary button per view (`--ls-surface-stage` fill on paper; `--ls-accent-highlight` fill on stage); secondary actions use `1px` hairline ghost borders (`R-SYS-13`). |
| `LS-C2` | **Machined Vernier Slider & Detent Stepper** | Paper, Plate, Stage | Custom hairline rail, machined rectangular thumb, right-aligned `tabular-nums` output, optional borderless `−`/`+` detent steppers disabling at end-stops (`R-INT-02`). Compact variant omits steppers inside tight plate footers. |
| `LS-C3` | **Segmented Chips & Discrete Ladder** | Paper, Plate, Stage | `2–8` discrete states using `aria-pressed="true/false"` and hairline geometry. Use for categorical presets rather than continuous variables. |
| `LS-C4` | **Prefix-Tolerant Numeric Input** | Paper & Stage | Always `<input type="text" inputmode="decimal" autocomplete="off">` with unit/prefix stripping (e.g., `$`, `±`, `%`, `Hz`, `mm`, `kN`) before numeric tolerance checks (`R-INT-04`). Bottom hairline only. |
| `LS-C5` | **Unboxed Telemetry Readouts** | Paper, Plate, Stage | Unboxed grid: sentence-case `≥12px` mono label stacked over `20–22px` `tabular-nums` value. Obeys One-Number-Once (`R-SYS-09`). |
| `LS-C6` | **Direct-Manipulation SVG/Canvas Handle (`attachDirectManip`)** | Plate & Stage | Standardized `.ls-dm-handle` (`≥44×44 px` touch hit target, calibration aura, directional chevrons, hover/drag micro-tooltip, `getScreenCTM().inverse()` pointer tracking, keyboard `role="slider"` with `stopPropagation()`, `R-INT-06`). |

---

## Family 04 · Mathematics, Pluggable Equations & Progressive Disclosure (`LS-M1`–`LS-M7`)

*ESM Module:* `packages/slide-kit/math-kit.js` · *Standard:* [`MATH_CHARTS_GUIDE.md`](./MATH_CHARTS_GUIDE.md)

| ID | Component | Export / Mount Signature | Purpose & Rules |
|---|---|---|---|
| `LS-M1` | **KaTeX Formula Plate + "Where" Table** | `mountFormulaPlate(el, spec, ctx)` | Single quantitative law (`R-SYS-09`) under `2px` top ink rule + mandatory `<dl class="ls-where">` (`≥3`-word definitions + units, `R-WRT-08`) + non-color-only variable linking (`[1]` solid, `[2]` dashed, `[=]` double underline, `R-SYS-19`). |
| `LS-M2` | **Worked Derivation, Line by Line** | `mountWorkedDerivation(el, spec, ctx)` | Sequential 3–4 line algebraic/numeric reveal (`data-steps`) with plain-English rule notes beside each line (`P10`). |
| `LS-M3` | **Pluggable Live Equation Machine** | `mountEquationMachine(el, spec, ctx)` + `registerEquationLaw(id, lawSpec)` | 3-tier live engine (Symbolic Law → Substituted KaTeX → `<output>` Result + proportional bar + sensitivity sentence) with optional interactive schematic. Ships with domain-neutral reference laws (`wave-speed` $v = f\lambda$, `ohms-law` $V = IR$). |
| `LS-M4` | **Notes & Sources Drawer** | Built into `lesson-player.js` | Slide-up or right slide-over drawer holding optional depth (`Notes`) and `R-FACT-03` citations (`Sources`), hidden when empty, never shrinking the 16:9 stage. |
| `LS-M5` | **Accessible Comparison Tabs** | `mountTabs(el, spec, ctx)` | Horizontal `role="tablist"` with `aria-selected` and `hidden="until-found"` panels for 2–3 sequential mechanism states. |
| `LS-M6` | **Term-on-Demand Popover** | `mountTermPopovers(root)` | Native `popover` reminder cards for previously defined terms (`P4`: never used for a term's first introduction). |
| `LS-M7` | **Coupled-Tradeoff Balance** | `mountCoupledBalance(el, spec, ctx)` | Generalized constant-product / constant-ratio / constant-sum balance (e.g., $P = VI$, $PV = k$, $f\lambda = v$, budget tradeoffs) where shifting one input forces the exact compensating shift in its coupled partner. |

---

## Family 05 · Technical Diagrams (`LS-D1`–`LS-D9`)

*ESM Modules:* `packages/slide-kit/diagrams/draft.js`, `packages/slide-kit/diagrams/controls.js`, `packages/slide-kit/engraving-kit.js` · *Standards:* [`DIAGRAM_AESTHETIC_GUIDE.md`](./DIAGRAM_AESTHETIC_GUIDE.md), [`ENGINEERING_DRAFTING_STANDARDS.md`](./ENGINEERING_DRAFTING_STANDARDS.md)

All `LS-D1`–`LS-D8` plates mount via `mountDiagram(container, plateSpec, { theme, showRebate, showFormula, dedupeControls })`, return `{ setState, getState, destroy }`, support `rag` / `blueprint` / `nocturne` substrates driven by `DESIGN.md`, and enforce companion direct manipulation (`R-INT-06`).

| ID | Diagram Family | Interactivity Archetype | Cross-Domain Examples |
|---|---|---|---|
| `LS-D1` | **Vector, Ray & Field Diagram** | Parameter-driven vector/ray trace | Acoustic wave fronts, truss force vectors, refraction rays, magnetic field lines. |
| `LS-D2` | **Characteristic Curve & Transfer Plot** | Interactive operating-point curve explorer | Stress-strain curves, supply/demand shifts, enzyme kinetics, filter response. |
| `LS-D3` | **Spatial Geometry & Coverage Map** | Draggable 2D envelope / tolerance map | Crane reach envelope, acoustic dispersion coverage, watershed basin boundary, antenna lobe. |
| `LS-D4` | **Mechanical, Biological or Layered Cutaway** | Clickable anatomy + phase/cross-section stepper | Turbine housing, geological fault strata, arterial wall cross-section, architectural wall assembly. |
| `LS-D5` | **Graduated Scale, Ladder & Spectrum Ruler** | Linked marker & range placement ruler | Decibel loudness ladder, pH scale, geologic time scale, Mohs hardness & stress thresholds. |
| `LS-D6` | **Spatial Plan & Overhead Floorplan** | Draggable fixture/node plan with live geometry cones | Concert-hall speaker layout, passive-solar daylight plan, cleanroom airflow plan, traffic sightlines. |
| `LS-D7` | **Dual-State Comparison Plate** | Synchronized parallel spec / proportion elevation | Steel I-beam vs. timber beam section, laminar vs. turbulent pipe flow, two bridge spans. |
| `LS-D8` | **Multi-Stage Process Flow** | Step-through synchronized sequence (`Fig. I–IV`) | Four-stroke thermodynamic cycle, cellular mitosis phases, concrete curing stages, packet handshake. |
| `LS-D9` | **Pluggable 3D Scene + Corner Inset Viewport** | Host-supplied 3D provider (`extensions.sceneProvider`) | Optional domain WebGL stage with fixed top-right orthographic inset (`R-SYS-08`, `R-SYS-18`, `R-LAT-04`). |

---

## Family 06 · Image Viewers & Inspection Tools (`LS-V1`–`LS-V7`)

*ESM Module:* `packages/slide-kit/viewers-kit.js` · *Asset Helper:* `packages/slide-kit/asset-url.js`

| ID | Component | Mount Signature | Purpose & Rules |
|---|---|---|---|
| `LS-V1` | **Archival Plate Mount** | `mountPlate(el, spec, ctx)` | Matte stage frame with rebate header, uncropped `object-fit: contain` image (`R-IMG-05`), descriptive `alt` (`R-IMG-01`), caption, and archive credit. |
| `LS-V2` | **4× / 8× Inspection Loupe** | `mountLoupe(el, spec, ctx)` | Circular optical magnification overlay with crosshair reticle, coordinate readout, and keyboard pan support. |
| `LS-V3` | **Before / After Comparison Scrubber** | `mountBeforeAfter(el, spec, ctx)` | Pixel-aligned dual image comparator with vertical divider and tactile drag handle mounted directly on the dividing line (`R-SYS-21`) + `←`/`→` keyboard support. |
| `LS-V4` | **Annotated Image with Callout Pins** | `mountAnnotatedImage(el, spec, ctx)` | `2–6` percentage-positioned numbered pins synchronized bi-directionally with a hairline legend. |
| `LS-V5` | **Top-Layer Lightbox Modal** | `openLightbox(items, startIdx)` | Native `<dialog closedby="any">` (`showModal()`) with `@starting-style` transitions, `overscroll-behavior: contain`, `←`/`→` stepping, and focus return. |
| `LS-V6` | **Interactive Plate (Loupe, Zoom, `i`-Flip & Click-Only Sparkles)** | `mountInteractivePlate(el, spec, ctx)` | Primary `plate-focus` viewer: uncropped image, `4×`/`8×` loupe, lightbox zoom, `i`-flip archival back closing via square **`×`**, and click-only narration-synced sparkles verified by `verify-sparkles.mjs` (`R-IMG-06`). |
| `LS-V7` | **360° Interactive Object Turntable** | `mountObject360(el, spec, ctx)` | Horizontal drag-to-rotate (`360°` wrap), calibrated `0°–360°` slider, `Auto-Spin` toggle, keyboard `←`/`→`, and `i`-flip archival back over all-intra MP4 or multi-angle frame ring (`R-PL3-04`). |

---

## Family 07 · Media Players (`LS-A1`–`LS-A5`)

*ESM Module:* `packages/slide-kit/media-kit.js`

| ID | Component | Mount Signature | Purpose & Rules |
|---|---|---|---|
| `LS-A1` | **Instructor Voice Narrator Bar** | `mountVoiceBar(el, spec, ctx)` | Play/Pause, hairline cue-tick scrubber, `tabular-nums` elapsed/duration, `1×`/`1.25×` speed, Mute, and live `CC` captions. Never auto-plays unrequested. |
| `LS-A2` | **Privacy-First YouTube Screening Room** | `mountVideoScreening(el, spec, ctx)` | Click-to-load poster facade (`0` cookies before click, mounting `youtube-nocookie.com/embed/<id>` on click, `R-SYS-20`), `overview` + `watchFor[]` briefing, `Play Key Moments` auto-skipping across transcript-verified `segments[]`, `Play Full Film`, and optional verified timed callouts (`R-PL3-03`). |
| `LS-A3` | **First-Party Self-Hosted `<video>` Player** | `mountLocalVideo(el, spec, ctx)` | Native `<video preload="none" playsinline poster="…">` with WebVTT `<track kind="captions">`, `−1f`/`+1f` frame stepping, `0.25×`–`1.5×` speed, chapter cues, and verbatim `<details>` transcript. |
| `LS-A4` | **Interactive 3D Timeline Player** | `mount3DTimeline(el, spec, ctx)` | On-demand launch delegating to `config.extensions.sceneProvider`: scrubbable beat timeline, `−1f`/`+1f`, free orbit when paused, and `IntersectionObserver` idle halt (`R-LAT-04`). |
| `LS-A5` | **Synchronized Watch-Mode Walkthrough Strip** | `mountWalkthroughStrip(el, spec, ctx)` | Numbered step rail pairing timed narration beats with `setState()` cues on an adjacent diagram or lab. |

---

## Family 08 · Assessments, Quizzes & Homework (`LS-Q1`–`LS-Q5`)

*ESM Modules:* `packages/slide-kit/assess-kit.js`, `packages/slide-kit/homework-kit.js`, `packages/slide-kit/progress-store.js`

| ID | Component | Mount Signature | Purpose & Rules |
|---|---|---|---|
| `LS-Q1` | **Prediction Gate** | `mountPredictionGate(el, spec, ctx)` | Dashed commitment frame (`P9`) locking a learner's guess (chips/slider) before unlocking the live experiment and comparing guess vs. result (`R-TPL-11`). |
| `LS-Q2` | **Multiple-Choice Knowledge Check** | `mountMcCheck(el, spec, ctx)` | Hairline option rows with square `28×28 px` letter badges (`A–D`), immediate per-option `miss` misconception feedback (`R-PED-04`), and optional 2-step non-spoiling `hintLadder[]` (`R-PED-09`). |
| `LS-Q3` | **Numeric Transfer Check** | `mountNumericCheck(el, spec, ctx)` | Uses `LS-C4` prefix-tolerant numeric field + tolerance comparison + wrong-formula diagnostic `hints[]` + `"Type a number first."` guard. |
| `LS-Q4` | **Locked Mastery Quiz (`/quiz`) & Final Exam (`/exam`)** | `mountLockedQuiz(el, spec, ctx)` | Closed-book 10-question Mastery Check (`40%` lesson grade) and 50-question Course Final Exam (`25%` course grade): rules gate, exit-and-reset confirmation, question jump strip, instant `progress-store.js` persistence, full `optionWhy[]` review, and `Review Slide N →` links (`R-TPL-13`, `R-QZ-01`–`R-QZ-07`). |
| `LS-Q5` | **Fault Clinic & 4-Criterion Crit Rubric** | `mountFaultClinic(el, spec, ctx)` / `mountCritRubric(el, spec, ctx)` | Symptom/cause/fix diagnostic rows paired with a `1 / 2 / 3` anchored 4-criterion self-critique rubric (`/ 12`). |

**Standalone 5-Engine Homework Runner (`packages/slide-kit/homework-kit.js`):**
`mountHomework(el, hwSpec, ctx)` renders standalone `/homework?lesson=<ID>&item=<HW_ID>` pages across five reusable engines—`plate-hunt` (click target regions + synthesis), `loupe-check` (`4×`/`8×` detail diagnosis), `sequence-order` (drag/keyboard step ordering), `table-challenge` (editable quantitative/classification table), and `field-check` (structured real-world protocol log)—supporting `scoring: "correctness" | "completion"` and syncing directly to `progress-store.js` (`R-HUB-03`).

---

## Family 09 · Tables, Data Sheets & Summary Cards (`LS-T1`–`LS-T3`)

*ESM Modules:* `packages/slide-kit/interactive-kit.css`, `packages/player/slide-renderers.js`

| ID | Component | Surface | Purpose & Rules |
|---|---|---|---|
| `LS-T1` | **Container-Query Reference Table** | Paper | `3–8` rows of lookup values inside a `container-type: inline-size` region (`tabindex="0"`, `role="region"`), heavy `2px` top header rule, `tabular-nums`, collapsing to labeled stacked cards at `@container (width < 560px)`. |
| `LS-T2` | **CSV-Exportable Lab Data Sheet** | Stage (collapsible) | Live measurement log paired with sandboxes or field labs: blank `initialRows` for learner measurements (`R-PED-08`), `+ Log reading` capture, row highlight, and one-click CSV download. |
| `LS-T3` | **Key Number & Summary Field Card (`field-card`)** | Paper / Stage | Key Number highlights a striking ratio; Dark-Stage Summary Card renders the final slide's `≤10` plain-English bullets and single **`Finish Lesson →`** CTA (`R-PL3-05`). |

---

## Family 10 · Scientific Charts & Quantitative Plots (`LS-CH1`–`LS-CH6`)

*ESM Module:* `packages/slide-kit/charts-kit.js` · *Standard:* [`MATH_CHARTS_GUIDE.md`](./MATH_CHARTS_GUIDE.md)

Every chart mounts via `mountChart(el, chartSpec, ctx)`, returns `{ setState, getState, destroy }`, enforces 4-tier ruling-pen strokes, open L-frame axes, 3-channel WCAG 1.4.1 series encoding (`hue + dash + glyph`), `role="img"` dynamic `aria-label`, and a collapsible semantic `<details><table>` data table (`R-SYS-19`).

| ID | Chart Family | Best Uses |
|---|---|---|
| `LS-CH1` | **Continuous Function & Operating-Point Curve** | Single-law nonlinear falloff, response curves, Linear / Log₂ / Log₁₀ vertical scale toggle, draggable operating crosshair & drop-lines. |
| `LS-CH2` | **Multi-Series Comparison Plot** | Comparing `2–4` quantitative series with direct end-of-curve labels and interactive focus-key chips. |
| `LS-CH3` | **Engraved Bar & Diverging Ladder Chart** | Signed deltas around a datum (`0`), categorical magnitudes, hatched `2px` bars with `tabular-nums` value labels. |
| `LS-CH4` | **Spectral / Banded Area Chart** | Continuous spectrum or frequency-band transmission/absorption with translucent passband wash and stippled cutoff zone. |
| `LS-CH5` | **Interactive Histogram & Threshold Distribution** | Binned distribution with draggable threshold/shift scrubber, target range band, and non-color clipping warning triangles (`▲`). |
| `LS-CH6` | **Parametric Range & Envelope Band Chart** | Asymmetric upper/lower operating limits, asymptote markers, axis-break glyph (`∞`), and live slice bracket. |

---

## Family 11 · The 9 Generalized Interactive Slide Labs (`LS-I1`–`LS-I9`)

*Barrel Import:* `packages/slide-kit/labs/index.js` · Every lab is registered as a first-class slide `type` in `packages/player/slide-renderers.js`, obeys `R-INT-06` companion direct manipulation, returns `{ setState, getState, destroy }`, and requires cold cross-model `interactive-beauty-critic` (`≥95/100`, `R-VIS-02`).

| ID | Slide `type` | ESM Module (`packages/slide-kit/labs/`) | Mount Function | Core Interactive Capability |
|---|---|---|---|---|
| **`LS-I1`** | `tactile-reveal` | `reveal-draw-kit.js` | `mountTactileReveal(el, spec, ctx)` | Prediction-gated brush/mask wipe (`mask-wipe`, `scratch-plate`, `evidence-budget`) with budgeted clue hunt, keyboard region fallback, and zero pre-reveal DOM/alt leak (`R-TPL-11`). |
| **`LS-I2`** | `draw-predict` | `reveal-draw-kit.js` | `mountDrawPredict(el, spec, ctx)` | Freehand "You Draw It" XY curve sketching (live RMSE vs. truth curve) or image-overlay geometric prediction with truth reveal. |
| **`LS-I3`** | `discovery-sandbox` | `discovery-sandbox-kit.js` | `mountDiscoverySandbox(el, spec, ctx)` + `registerSandboxPreset(id, preset)` | Open-discovery physics/systems bench: direct-manip SVG canvas, toggleable invisible-to-visible representation layers, detachable draggable pocket measuring tools (`ruler`, `protractor`, `probe-meter`), drop-in misconception obstacles, and quiet `check(state)` discovery missions. |
| **`LS-I4`** | `curation-wall` | `curation-wall-kit.js` | `mountCurationWall(el, spec, ctx)` | Select `K` from `N` candidate plates, drag/keyboard sequence rail, loupe inspection, brief rationale statement, deterministic scoring, expert reference comparison, and optional `LS-I9` handoff. |
| **`LS-I5`** | `triage-sheet` | `triage-sheet-kit.js` | `mountTriageSheet(el, spec, ctx)` | 16-item sequential specimen/contact grid with `8×` loupe, Keep/Reject/Star markup, expert-diff overlay, and deterministic scoring. |
| **`LS-I6`** | `visual-forensics` | `visual-forensics-kit.js` | `mountVisualForensics(el, spec, ctx)` | N-channel parameter deduction board over switchable plates or exhibits (`cfg.channels[]`, `cfg.plates[]`, `cfg.overlays[]`) with post-submit SVG proof-overlay reveal (vectors, grids, callout brackets). |
| **`LS-I7`** | `video-timing` | `video-timing-kit.js` | `mountVideoTiming(el, spec, ctx)` / `mountVideoScrubCompare(el, spec, ctx)` | (a) Reference video timing capture (`0.5×` practice mode, Spacebar/button capture, calibrated peak-window post-mortem + contact strip); (b) all-intra (`-g 1`) spatial traversal video scrubbed by a 2D handle paired with live canvas zoom/crop comparison. |
| **`LS-I8`** | `spatial-bench` | `spatial-bench-kit.js` | `mountSpatialFloorplan`, `mountSampleProbe`, `mountNomographBench`, `mountCalibrationRing` | Four composable 2D spatial/calibration primitives: draggable floorplan ↔ live result monitor; draggable pixel/data sample probe reticle; 2D nomograph operating point → live curve/outcome; clickable N-patch calibration perturbation ring. |
| **`LS-I9`** | `virtual-crit` / `socratic-mentor` | `byok-gemini-kit.js` | `mountVirtualCrit(el, spec, ctx)` / `mountSocraticMentor(el, spec, ctx)` | Zero-server student-BYOK Gemini AI: multi-voice structured critique with clickable `[4..96]%` `(x, y)` coordinate pins + capped `4–5` turn Socratic coach + mandatory 100%-credit deterministic non-AI fallback (`R-AI-01`–`R-AI-05`). |
