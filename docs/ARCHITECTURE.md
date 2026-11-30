# Lesson Studio Architecture — Domain-Agnostic Slide & Course Platform

This document defines the clean architectural boundaries for generalizing the Camera School stack (`/Volumes/Loadstar/Code/GlassWorks/School`) into `/Volumes/Loadstar/Code/lesson-studio`.

---

## 1. Core Architectural Principle: Zero-Fork Generalization

Every lesson project built with Lesson Studio separates into **three strict layers**:

```text
┌────────────────────────────────────────────────────────────────────┐
│  Layer 3: Target Course Repo (Domain Content & Optional Extensions)│
│  - domain.config.json (projectId, theme, storagePrefix, archives)  │
│  - content/lessons/<ID>/{outline,dossier,blueprint,spec}.json      │
│  - Optional: domain slide renderers, equation laws, 3D worlds,     │
│    domain-rules.mjs, domain-facts.md, specialist critics           │
└───────────────────────────────┬────────────────────────────────────┘
                                │ imports / configures
┌───────────────────────────────▼────────────────────────────────────┐
│  Layer 2: Theme Pack (packages/themes/<theme>/)                    │
│  - Pure CSS custom properties (--ls-paper, --ls-plate, --ls-stage, │
│    --ls-ink, --ls-accent, typography, hairline geometry)           │
│  - Ships with 3 built-in themes + TEMPLATE                         │
└───────────────────────────────┬────────────────────────────────────┘
                                │ skins
┌───────────────────────────────▼────────────────────────────────────┐
│  Layer 1: Lesson Studio Core (packages/ + skills/ + critics/)      │
│  - Unified 16:9 Container-Query Slide Player + Pluggable Registry  │
│  - LS-* Core Slide Kits, ASME Diagram Engine, LS-I1..LS-I9 Labs    │
│  - 5-Engine Homework Kit, Asset CLIs, Linters, Chrome Eval, QA UI  │
│  - 13 Generalized Skills + 22 Generalized Critics                  │
└────────────────────────────────────────────────────────────────────┘
```

**Hard Rule:** Layer 1 (`lesson-studio`) contains **zero** photography terminology, hardware names, course codes, or Camera School URLs. Enforcement is automated via `node scripts/check-decontamination.mjs`.

---

## 2. Component & Namespace Migration (`CS-*` → `LS-*`)

All CSS selectors, component IDs, and storage keys migrate cleanly from Camera School (`CS-*`, `.cs-*`, `gm.school.*`) to Lesson Studio (`LS-*`, `.ls-*`, `${config.storagePrefix}.*`):

| Family | Camera School IDs | Lesson Studio IDs | Scope |
|---|---|---|---|
| Foundations & Surfaces | `CS-F1`–`CS-F5` | `LS-F1`–`LS-F5` | Three-Surface Rule (`paper` / `plate` / `stage`), typography, `2px` hairline grammar, annotation marks, rail chrome |
| Player & Navigation | `CS-N1`–`CS-N5` | `LS-N1`–`LS-N5` | Unified 16:9 Player shell, collapsible thumbnail rail, `40px` dock + Notes drawer, container-query layouts, 100-pt Lesson Hub |
| Precision Controls | `CS-C1`–`CS-C6` | `LS-C1`–`LS-C6` | Primary/Ghost buttons, vernier slider & detent stepper, segmented chips, prefix-tolerant numeric input, unboxed telemetry readouts, 3D bar |
| Math & Disclosure | `CS-M1`–`CS-M7` | `LS-M1`–`LS-M7` | KaTeX formula plate, worked derivation, pluggable equation machine, Notes drawer, comparison tabs, term popover, coupled-tradeoff balance |
| Technical Diagrams | `CS-D1`–`CS-D9` | `LS-D1`–`LS-D9` | Vector/Ray, Curve/Graph, Spatial Map, Mechanical/Layer Cutaway, Scale/Ruler, Spatial Setup Floorplan, Comparison Matrix, Process Flow, 3D+Inset Viewport |
| Image Viewers | `CS-V1`–`CS-V7` | `LS-V1`–`LS-V7` | Plate mount, 4×/8× loupe, before/after scrubber, annotated pins, `<dialog>` lightbox, Interactive Plate (loupe+flip+sparkles), 360° turntable |
| Media Players | `CS-A1`–`CS-A5` | `LS-A1`–`LS-A5` | Voice bar, `youtube-nocookie.com` Screening Room w/ `segments[]`, local MP4 `-1f/+1f` player, 3D timeline player, watch walkthrough |
| Assessments | `CS-Q1`–`CS-Q5` | `LS-Q1`–`LS-Q5` | Prediction gate, MC check, numeric check + hint ladder, locked `/quiz` & `/exam`, fault clinic & 4-criterion crit room |
| Tables & Summaries | `CS-T1`–`CS-T3` | `LS-T1`–`LS-T3` | Container-query reference table, CSV-exportable lab data sheet, key-number & summary card |
| Scientific Charts | `CS-CH1`–`CS-CH6` | `LS-CH1`–`LS-CH6` | Linear/Log continuous curve, multi-series plot, diverging bar, spectral/area chart, interactive histogram, envelope band |
| **Interactive Slide Labs** | `CS-I1`–`CS-I16` | **`LS-I1`–`LS-I9`** | Consolidated, pluggable domain-agnostic interactive slide archetypes (see §3) |

---

## 3. The 9 Generalized Interactive Slide Lab Archetypes (`LS-I1`–`LS-I9`)

Every interactive slide capability invented in Camera School maps to one of 9 reusable, data-driven interactive lab modules in `packages/slide-kit/labs/`:

| ID | Slide `type` | Module | General Capability | Example Non-Photo Uses |
|---|---|---|---|---|
| **`LS-I1`** | `tactile-reveal` | `reveal-draw-kit.js` | Prediction-gated brush/mask reveal & budgeted clue hunt with keyboard region fallback and zero pre-reveal DOM leak | Radiology scans, geological strata, historical palimpsests, circuit fault reveals |
| **`LS-I2`** | `draw-predict` | `reveal-draw-kit.js` | Freehand NYT "You Draw It" XY curve sketching (RMSE vs. truth) or image-overlay geometric prediction | Economics supply/demand, thermodynamics curves, stress diagrams, anatomy sketching |
| **`LS-I3`** | `discovery-sandbox` | `discovery-sandbox-kit.js` | PhET-grade open-discovery bench: direct manipulation, toggleable invisible-to-visible layers, detachable pocket measuring tools, drop-in misconception obstacles, quiet `check(state)` discovery missions | Wave interference, structural trusses, circuits, acoustics, fluid dynamics, chemical kinetics |
| **`LS-I4`** | `curation-wall` | `curation-wall-kit.js` | Select `K` from `N` candidates, drag/keyboard sequencing rail, loupe inspect, curatorial statement, deterministic score + expert reference compare | Architecture portfolios, editorial storyboards, UX flow sequencing, historical exhibit curation |
| **`LS-I5`** | `triage-sheet` | `triage-sheet-kit.js` | 16-item sequential contact/specimen sheet with 8× loupe, Keep/Reject markup, and expert-diff overlay | Microscopy/pathology triage, video cut selection, industrial QA defect sorting, design iteration picking |
| **`LS-I6`** | `visual-forensics` | `visual-forensics-kit.js` | N-channel parameter deduction board over switchable plates or exhibits with post-submit SVG proof-overlay reveal | Art/architecture dating, geological outcrop forensics, UX heuristic teardown, forensic failure analysis |
| **`LS-I7`** | `video-timing` | `video-timing-kit.js` | All-intra (`-g 1`) reference video timing capture (`0.5×` practice speed, calibrated peak-window post-mortem) + scrubbed dual-variable position-vs-crop comparator | Biomechanics gait timing, musical conducting cues, machining/process timing, spatial dolly/scale comparisons |
| **`LS-I8`** | `spatial-bench` | `spatial-bench-kit.js` | Four composable 2D spatial/calibration primitives: (a) draggable 2D floorplan ↔ live visual monitor, (b) spatial pixel/data sample probe reticle, (c) 2D nomograph operating point → live curve/outcome, (d) clickable N-patch calibration ring-around | Acoustic room layout, passive solar daylighting, stage lighting, process-control nomographs, color/material calibration |
| **`LS-I9`** | `virtual-crit` / `socratic-mentor` | `byok-gemini-kit.js` | Zero-server student-BYOK Gemini AI: multi-voice structured critique with clickable `(x, y)` coordinate pins + capped 4–5 turn Socratic text/oral coach + mandatory 100%-credit deterministic non-AI fallback | Design crits, writing workshops, clinical case defense, code/architecture review, engineering fault interviews |

---

## 4. Pluggable Player & Slide Registry Contract

`packages/player/slide-renderers.js` exports a clean registration API so domains can extend the 16:9 Player without modifying core player code:

```js
import { registerSlideType } from './packages/player/slide-renderers.js';

registerSlideType('acoustics-string-bench', {
  layout: 'bleed-diagram',
  mount(stageEl, slideSpec, ctx) {
    // ctx provides: { config, progress, emitCue, pauseNarration, assetUrl, theme }
    // returns optional cleanup() + setState(cueState) API
  },
});
```

Similarly:
- `packages/slide-kit/math-kit.js` exposes `registerEquationLaw(id, lawSpec)`.
- `packages/slide-kit/charts-kit.js` exposes `registerChartRenderer(id, rendererFn)`.
- `packages/slide-kit/labs/discovery-sandbox-kit.js` exposes `registerSandboxPreset(id, solverAndRendererSpec)`.
- `packages/scripts/lint/spec-lint.mjs` loads `config.extensions.domainLintRulesModule` if configured.
- `packages/dashboard/server.mjs` reads `studio-config.json` for curriculum files, asset catalogs, and routes.

---

## 5. `DESIGN.md` Full-System Customization & Theme Packs

Camera School's **Three-Material Rule** (Paper / Engraved Plate / Dark Stage) is preserved structurally as the **Three-Surface Rule** (`--ls-surface-paper`, `--ls-surface-plate`, `--ls-surface-stage`), and the **entire system is customizable from any consuming project's `DESIGN.md`**:

### How `DESIGN.md` Drives the Whole Platform
1. **Authoritative Source (`DESIGN.md`):** Every consuming repo may ship its own `DESIGN.md` containing a structured ```` ```json design-tokens ```` block (surfaces, inks, accents, semantic ok/no/compare, font families, border-radius scale, hairline/elevation style, diagram substrate palette, interactive lab accents, and optional component/geometry guardrails). If omitted, Lesson Studio's default root `DESIGN.md` applies.
2. **Compiler (`packages/themes/compile-design-md.mjs`):** Parses `DESIGN.md` into two generated artifacts:
   - `theme.generated.css` — wrapped in `@layer ls.theme` so it cleanly overrides `--ls-*` tokens across Player, Kits, Diagrams, Labs, and Dashboard with zero `!important` wars.
   - `design-contract.json` — machine-readable contract (palette contrast pairs, typography floor, radius rules, allowed/banned component classes, diagram palette) consumed automatically by `design-audit.mjs`, `diagrams/draft.js`, and `lesson-player.js`.
3. **Critic & Skill Alignment:** Visual skills (`editorial-course-design-system`, `interactive-technical-diagram`, `slide-lab-*`) and visual critics (`design-critic.md`, `styleguide-critic.md`, `diagram-critic.md`, `interactive-beauty-critic.md`) read the active project's `DESIGN.md` first and grade aesthetic fidelity against *that* system while upholding universal craft invariants (WCAG AA contrast, `≥12px` floor, zero janky SVGs, zero overlap/cropping, responsive container queries, companion direct manipulation).
4. **Built-In Preset Themes (all compiled through the same token contract):**
   - **`editorial-monograph` (Default):** Warm archival rag (`#F6F6F3`), engraved vellum (`#F4EFE4`), charcoal stage (`#111110`), ochre/Prussian/vermilion accents.
   - **`blueprint-technical`:** Crisp drafting white, Prussian blueprint plate (`#172C3D`), slate engineering stage, cyan/amber instrumentation tokens.
   - **`clean-studio`:** Neutral gallery white, cool stone plate, deep graphite stage — minimal baseline for arbitrary domains.
   - **`TEMPLATE`:** Copy-and-edit `DESIGN.md` + token starter validated for WCAG AA contrast by `compile-design-md.mjs` and `design-audit.mjs`.

### Quality-Upgrade Standards Over Legacy Source
- **CSS Cascade Layers:** `@layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme;` for deterministic theme overrides.
- **Explicit Lifecycle Cleanup:** Every slide renderer and interactive lab returns a `destroy()` cleanup function so slide navigation leaks zero DOM listeners, timers, `ResizeObserver`s, or canvas contexts.
- **Zero Silent Errors:** Replace swallowed `catch {}` blocks with structured diagnostics surfaced in debug/eval logs.
- **Automated Verification (`npm test`):** Pure Node test suite covering decontamination, `DESIGN.md` compilation + WCAG AA contrast validation, `spec-lint`, `quiz-lint`, `hw-lint`, and core kit logic.

---

## 6. Shareability & Packaging Strategy

`lesson-studio` supports both **Antigravity Plugin** distribution and **npm/ESM workspace** usage:
- **Plugin Root (`plugin.json`):** Registers `skills/*`, `critics/*` (and `rules/AGENTS.md`) as a single toggleable plugin.
- **Individual Skill Symlinking:** Every `skills/<name>/SKILL.md` is self-contained (references its own relative scripts/critics via `${LESSON_STUDIO_ROOT}` or repo-relative paths) so another project can symlink just `open-archive-media-sourcing` or `interactive-technical-diagram` without adopting the full player.
- **Runtime Packages (`packages/*`):** Zero build-step ESM (`type: "module"`), zero runtime npm dependencies (matching Camera School's fast static Cloudflare Workers philosophy).
