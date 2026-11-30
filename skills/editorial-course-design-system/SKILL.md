---
name: editorial-course-design-system
description: Canonical design-system, DESIGN.md customization, and autocritic runbook for Lesson Studio. Explains how any consuming course repository customizes the entire platform (surfaces, inks, accents, typography, geometry, diagram substrates, lab materials, and design-audit.mjs enforcement) by editing its own DESIGN.md and compiling via compile-design-md.mjs, or choosing a built-in preset (editorial-monograph, blueprint-technical, clean-studio). Routes every UI, slide, diagram, chart, viewer, player, and LS-I1–LS-I9 lab task to its exact canonical module and enforces deterministic + adversarial visual gates.
---

# Lesson Studio · Editorial Course Design System & `DESIGN.md` Customization Runbook

> **Path Resolution (Plugin or Standalone Symlink):** Paths starting with `packages/`, `docs/`, `skills/`, or `critics/` resolve against `${LESSON_STUDIO_ROOT}` (the `lesson-studio` repository or plugin root). Project overrides (`DESIGN.md`, `domain.config.json`, `theme.generated.css`, `design-contract.json`) resolve against the active target course repository (`${COURSE_ROOT}`).
>
> **Optional Peer UI-Craft Skill:** When crafting bespoke marketing shells, institutional landing pages, or refining micro-typography and layout rhythm outside core `LS-*` slide primitives, pair this skill with **`impeccable`** (optional upstream peer UI-craft skill) while keeping every Lesson Studio slide, kit, diagram, and audit contract anchored to your compiled `DESIGN.md`.

Before editing any UI, CSS, SVG, chart, media player, slide lab, or lesson manifest, consult the active project's **`DESIGN.md`** and the canonical platform specs — never invent parallel tokens, hardcoded hex styles, or bespoke primitives:

- **Active Visual Contract:** `${COURSE_ROOT}/DESIGN.md` (or default `${LESSON_STUDIO_ROOT}/DESIGN.md`)
- **System Architecture & Token Spec:** `docs/DESIGN_SYSTEM.md`
- **Component Catalog (`LS-F*`–`LS-I9`):** `docs/COMPONENT_GUIDE.md`
- **Binding Rules Ledger:** `docs/RULES.md` (`R-SYS-01`–`R-SYS-23`, `R-VIS-01`–`R-VIS-02`, `R-INT-01`–`R-INT-06`, `R-IMG-01`–`R-IMG-07`, `R-MATH-01`, `R-HUB-01`–`R-HUB-05`)
- **Domain Manuals:** `docs/LAYOUTS.md`, `docs/DIAGRAM_AESTHETIC_GUIDE.md`, `docs/ENGINEERING_DRAFTING_STANDARDS.md`, `docs/MATH_CHARTS_GUIDE.md`, `docs/STYLE.md`

---

## 1. First-Class `DESIGN.md` Full-System Customization Workflow

Lesson Studio is engineered so **zero core files need to be forked** to give a course its own visual identity. One human-readable **`DESIGN.md`** file controls the Player, all `LS-*` kits, ASME diagram substrates, scientific charts, `LS-I1`–`LS-I9` interactive labs, Studio Dashboard, `design-audit.mjs`, and visual critics simultaneously.

### Option A · Choose a Built-In Theme Preset (`packages/themes/`)
Set `"theme"` in `${COURSE_ROOT}/domain.config.json` to one of three pre-compiled presets (each ships its own `DESIGN.md`, `theme.css`, and `design-contract.json`):

| Preset | Character | Best Fit |
|---|---|---|
| **`editorial-monograph`** *(default)* | Warm archival paper (`#F6F6F3`), engraved vellum plate (`#F4EFE4`), charcoal stage (`#111110`), ochre/Prussian/vermilion accents. | Humanities, natural sciences, acoustics, physics, architecture, museum studies, conservatory craft. |
| **`blueprint-technical`** | Crisp drafting white (`#F7F9FB`), Prussian blueprint plate (`#172C3D`), slate engineering stage (`#121A22`), cyan/amber instrumentation. | Mechanical, civil, aerospace, electrical engineering, systems architecture. |
| **`clean-studio`** | Neutral gallery white (`#FAFAFA`), cool stone plate (`#F2F3F5`), deep graphite stage (`#141518`), indigo/teal accents. | Computer science, economics, data science, contemporary design. |

### Option B · Customize the Entire System via Your Own `DESIGN.md`
1. **Scaffold from the Starter:** Copy `packages/themes/TEMPLATE/DESIGN.md` into `${COURSE_ROOT}/DESIGN.md`.
2. **Edit the ```` ```json design-tokens ```` Block:** Override any subset (or all) of the 8 token sections — partial blocks merge cleanly onto `DEFAULT_DESIGN_TOKENS`:
   - `surfaces`: `paper`, `paper2`, `plate`, `plateEdge`, `plateAlt`, `plateAltInk`, `stage`, `stageHi`, `stageMat`
   - `ink`: `paper`, `paper2`, `paper3`, `rule`, `stage`, `stageMuted`
   - `accents`: `primary`, `secondary`, `tertiary`, `highlight`, `comparePaper`, `compareStage`
   - `semantic`: `okPaper`, `okStage`, `noPaper`, `noStage`, `varA`, `varB`, `varOut`
   - `diagram`: `vellumBg`, `vellumInk`, `vellumAccent`, `vellumSecondary`, `vellumTertiary`, `blueprintBg`, `blueprintInk`, `nocturneBg`, `nocturneInk`
   - `typography`: `display`, `body`, `mono`, `hand`, `minFontPx` (hard floor `≥ 12`)
   - `geometry`: `radiusSharpPx`, `radiusControlPx`, `allowPills`, `allowNestedBoxes`, `allowEyebrows`, `maxInlineStyles`
   - `layout`: `hubShellPx`, `hubMeasureCh`, `stageAspect`
3. **Compile & Validate WCAG 2.1/2.2 AA Contrast:**
   ```bash
   node ${LESSON_STUDIO_ROOT}/packages/themes/compile-design-md.mjs \
     --in ./DESIGN.md \
     --out-css ./site/theme.generated.css \
     --out-contract ./design-contract.json

   # CI / pre-flight dry validation (exits 1 if any AA contrast pair or minFontPx < 12 fails):
   node ${LESSON_STUDIO_ROOT}/packages/themes/compile-design-md.mjs --in ./DESIGN.md --check
   ```
4. **Wire into `domain.config.json`:**
   ```json
   {
     "theme": "design-md",
     "designMdPath": "./DESIGN.md",
     "customThemeCss": "./site/theme.generated.css"
   }
   ```
5. **What Updates Automatically:**
   - **`theme.generated.css`** wraps every `--ls-*` variable override in `@layer ls.theme` so it skins the Player, Kits, Diagrams (`resolveThemeFromCss`), Charts, Labs, and Dashboard with **zero `!important` hacks**.
   - **`design-contract.json`** automatically configures `packages/scripts/lint/design-audit.mjs` (palette checks, contrast pairs, radius/pill/nesting rules, inline-style budget).
   - **Visual Critics** (`critics/design-critic.md`, `styleguide-critic.md`, `diagram-critic.md`, `interactive-beauty-critic.md`) read your active `DESIGN.md` first and grade aesthetic fidelity against *your* system rather than hardcoded defaults.

---

## 2. CSS Cascade Layer Order & Scoping Contract (`R-SYS-17`)

Every Lesson Studio stylesheet participates in one deterministic five-layer cascade declared at entry:

```css
@layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme;
```

| Layer | Source | Responsibility |
|---|---|---|
| `ls.tokens` | `packages/player/lesson-player.css` | Fallback `:root` `--ls-*` custom properties. |
| `ls.base` | `packages/slide-kit/interactive-kit.css` | Resets, typography defaults, focus rings, `::selection`, `prefers-reduced-motion`, `forced-colors`. |
| `ls.player` | `packages/player/lesson-player.css` | 16:9 `container-type: size` stage (`cqi`/`cqb`), `48px` top bar, thumbnail rail, `40px` dock, Notes drawer, layouts. |
| `ls.kit` | `packages/slide-kit/interactive-kit.css` + `direct-manip.js` | All `LS-C*`, `LS-M*`, `LS-D*`, `LS-V*`, `LS-A*`, `LS-Q*`, `LS-T*`, `LS-CH*`, and `LS-I1`–`LS-I9` widgets. |
| `ls.theme` | Active preset `theme.css` OR compiled `theme.generated.css` | Clean `--ls-*` overrides with **zero `!important`** and zero specificity conflicts. |

**Scoping Law:** Keep diagram and chart inner control styles scoped strictly inside `.ls-folio-plate` so inner `.ls-chip` and `.ls-vernier` controls never collide with host page controls.

---

## 3. Canonical Component Routing Table (`LS-F1`–`LS-I9` — Reuse First)

Always mount the canonical module rather than hand-coding parallel HTML/CSS/SVG:

| Family / Need | Canonical IDs | Exact Module (`packages/`) | Never Do This |
|---|---|---|---|
| **Surfaces, Type, Hairlines, Marks, Rebates** | `LS-F1`–`LS-F5` | `slide-kit/interactive-kit.css` + active `@layer ls.theme` | Never hardcode hex/rgba in HTML (`R-SYS-07`), nest bordered boxes (`R-SYS-06`), use `999px` pills when `allowPills: false`, or place decorative eyebrows above headings (`R-SYS-23`). |
| **16:9 Player Shell, Dock, Layouts & Lesson Hub** | `LS-N1`–`LS-N5` | `player/{player.html,lesson-player.js,slide-renderers.js,spec-adapter.js,lesson-player.css}` + `slide-kit/progress-store.js` | Never use `transform: scale()` on the 16:9 stage; never allow desktop slide scrolling (`R-SYS-01`); never add `"Coming soon"` readings or classroom `"Discussion"` blocks on solo Hubs (`R-HUB-01..05`). |
| **Buttons, Verniers, Chips, Numeric Input, Readouts, Drag Handles** | `LS-C1`–`LS-C6` | `slide-kit/interactive-kit.css` + `slide-kit/direct-manip.js` (`handleSvg`, `bindSvgDrag` / `attachDirectManip`, `.ls-dm-handle`) | Never use `<input type="number">` with prefix placeholders (`R-INT-04`); never ship spatial variables as slider-only without on-diagram `.ls-dm-handle` (`R-INT-06`); never duplicate readouts (`R-SYS-09`). |
| **Equations, Derivations, Notes Drawer, Tabs, Popovers, Coupled Balance** | `LS-M1`–`LS-M7` | `slide-kit/math-kit.js` (`mountFormulaPlate`, `mountWorkedDerivation`, `mountEquationMachine`, `registerEquationLaw`, `mountTabs`, `mountTermPopovers`, `mountCoupledBalance`) | Never ship static formula-only cards on quantitative lessons (`R-MATH-01`); never omit `"where"` variable glossaries (`R-WRT-08`); never link equation variables by color alone (`R-SYS-19`). |
| **ASME Technical Diagrams & Optional 3D** | `LS-D1`–`LS-D9` | `slide-kit/diagrams/{draft,controls}.js` (`createDraft`, `mountDiagram`), `slide-kit/engraving-kit.js`, optional `config.extensions.sceneProvider` | Never draw crude programmer SVGs where real archival media teaches better (`R-VIS-01`); never draw `ABCD/1234` border letters or bottom-right cartouche boxes (`R-SYS-14`, `R-DIAG-IMG-01`); never wrap frameless `bleed-diagram` plates in duplicate borders or external `<h2>`s (`R-SYS-21`). |
| **Image Plates, Loupes, Scrubbers, Pins, Lightbox, 360°** | `LS-V1`–`LS-V7` | `slide-kit/viewers-kit.js` (`mountPlate`, `mountLoupe`, `mountBeforeAfter`, `mountAnnotatedImage`, `openLightbox`, `mountInteractivePlate`, `mountObject360`) + `asset-url.js` | Never crop archival/scientific plates (`object-fit: contain`, `R-IMG-05`); never add hover tooltip text to `LS-V6` sparkles (`R-IMG-06`); never omit sibling `<name>.json` provenance (`R-IMG-02`). |
| **Voice Bar, Screening Room, Local Video, 3D Timeline** | `LS-A1`–`LS-A5` | `slide-kit/media-kit.js` (`mountVoiceBar`, `mountVideoScreening`, `mountLocalVideo`, `mount3DTimeline`, `mountWalkthroughStrip`) | Never embed eager `youtube.com/embed` iframes (use click-to-load `youtube-nocookie.com` facade, `R-SYS-20`); never guess unverified video timestamps (`R-PL3-03`). |
| **Predictions, Checks, Locked Quiz/Exam, Fault Clinic, Homework** | `LS-Q1`–`LS-Q5` + 5-Engine HW | `slide-kit/assess-kit.js` + `slide-kit/homework-kit.js` (`mountHomework`) + `progress-store.js` | Never omit per-option `miss` / `optionWhy[]` feedback (`R-PED-04`); never spoil answers in titles, captions, `alt`, or Hint 2 (`R-PED-09`); never use green `--ls-semantic-ok-*` on starting states (`R-SYS-10`). |
| **Reference Tables, Lab Data Sheets, Summary Cards** | `LS-T1`–`LS-T3` | `slide-kit/interactive-kit.css` + `player/slide-renderers.js` | Never pre-fill learner measurement cells in `labSheet.initialRows` (`R-PED-08`); never add eyebrows or `"Up next"` to dark-stage Summary cards (`R-PL3-05`). |
| **Scientific Charts (Linear/Log, Multi-Series, Bars, Spectra, Histograms, Envelopes)** | `LS-CH1`–`LS-CH6` | `slide-kit/charts-kit.js` (`mountChart`, `registerChartRenderer`) | Never encode multi-series plots by color alone (use hue + dash + marker `●/■/◆/▲`, `R-SYS-19`); never clip expanded `<details><table>` data tables past `#plStage` (`R-SYS-01`). |
| **9 Interactive Slide Labs** | `LS-I1`–`LS-I9` | `slide-kit/labs/{reveal-draw,discovery-sandbox,curation-wall,triage-sheet,visual-forensics,video-timing,spatial-bench,byok-gemini}-kit.js` (barrel: `slide-kit/labs/index.js`) | Never ship blocky clip-art graphics, redundant external sliders over on-plate handles, or unverified server AI keys (`R-VIS-02`, `R-AI-01`). Every mounted lab MUST return a clean `destroy()` hook (`R-INT-01`). |

---

## 4. Universal Non-Negotiable Craft Invariants (Cannot Be Relaxed by `DESIGN.md`)

1. **Three-Surface Discipline (`R-SYS-13`):** Separate reading prose (`--ls-surface-paper`), analytical/technical substrates (`--ls-surface-plate` with `rag` / `blueprint` / `nocturne`), and media/player frames (`--ls-surface-stage`).
2. **Typography Floor & Exact SI/Greek Casing (`R-SYS-05`, `R-SYS-15`):** Minimum `12px` across HTML and rendered SVG; never uppercase symbols/units (`α`, `λ`, `Ω`, `Hz`, `mm`, `nm`, `dB`, `kPa`, `m/s`; wrap units in `.ls-unit`).
3. **WCAG 2.1/2.2 AA Contrast & Calibrated Inks (`R-SYS-16`):** `≥4.5:1` body/secondary text, `≥3.0:1` large/UI accents; avoid raw `#000000`/`#FFFFFF` primaries; use text-safe accent tokens on SVG `<text>`.
4. **Fluid Container-Query Stage & Zero Desktop Scroll (`R-SYS-01`, `R-SYS-21`):** Scale via `container-type: size` + `clamp()` with `cqi`/`cqb` (`max ≤ 2.5× min`); verify `1440×900`, `1600×900`, `2560×1440`, `768×1024`, and `390×844` (`R-SYS-22`).
5. **Single-Meaning Color & Non-Color Encoding (`R-SYS-10`, `R-SYS-19`):** `--ls-semantic-ok-*` strictly means verified correct/matched; pair hue with dashes, underlines (`[1]`, `[2]`, `[=]`), or glyphs (`●`, `■`, `◆`, `▲`) + `forced-colors` fallbacks.
6. **Zero Eyebrows, Zero Nested Boxes, Zero Cartouches (`R-SYS-06`, `R-SYS-14`, `R-SYS-23`):** Default to zero decorative eyebrows above headings, one container level max, and zero bottom-right title-block boxes on diagrams.
7. **Lifecycle Cleanup & Zero Silent Errors (`R-INT-01`, `R-INT-05`):** Every mounted slide, diagram, chart, and lab exposes `destroy()` removing all listeners, timers, observers, and RAF loops, and reports structured error diagnostics rather than empty `catch {}`.

---

## 5. Mandatory Pre-Completion Autocritic Gates

Never declare a UI, theme, diagram, chart, lab, or lesson edit complete until every applicable gate exits green:

### Step A · Deterministic Design-Contract & Live Audit CLI (Mandatory for ALL Edits)
```bash
node ${LESSON_STUDIO_ROOT}/packages/themes/compile-design-md.mjs --in ./DESIGN.md --check
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs \
  --contract ./design-contract.json \
  --url "http://localhost:8769/<route>" \
  <edited-files...>
```
- Must exit **`0`** (`0` blockers, `0` majors, `0` WCAG AA contrast failures, desktop `1440` + tablet `768×1024` + mobile `390×844` zero overflow, `0` console/HTTP errors, `0` cartouches, `0` clipped SVG labels).
- Start the local dev server first if needed: `node ${LESSON_STUDIO_ROOT}/packages/scripts/serve.mjs --port 8769`.

### Step B · Visual Inspection & Independent Adversarial Critics (By Scope)
- **Any UI, Theme, Component, Chart, Hub, or Player change:** Inspect `2×` DPI desktop + tablet + mobile screenshots and run **`critics/design-critic.md`** (and `critics/styleguide-critic.md` when copy/notation changed). Must return **`PASS`** (`0` blockers, `0` majors) graded against the active `DESIGN.md`.
- **Any Technical Diagram (`LS-D1`–`LS-D8`):** Run BOTH **`critics/diagram-critic.md`** (`≥94/100` from 70-pt baseline, `0` Hard Vetoes) AND **`critics/diagram-fact-critic.md`** (`6/6 + 0 omissions`) across `min`, `default`, `max`, and every discrete state.
- **Any Interactive Slide Lab (`LS-I1`–`LS-I9`):** Run its domain critic(s) (`tactile-reveal-critic`, `discovery-physics-critic` + `discovery-scaffolding-critic`, `craft-timing-critic`, `ai-pedagogy-critic`) PLUS a **cold cross-model `critics/interactive-beauty-critic.md`** (`≥95/100`, `0` Hard Vetoes) across 2× DPI multi-state and multi-viewport screenshots.
- **Any Full 16:9 Lesson:** Run the full Tier-1 deterministic suite (`spec-lint`, `quiz-lint`, `hw-lint`, `lesson-walk`, `lesson-interact`, `lesson-latency`, `verify-sparkles`, `design-audit`) followed by **`skills/lesson-critic-panel/SKILL.md`** including the cold cross-model adversary (`R-CRI-01`).
