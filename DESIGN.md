# Design System: Lesson Studio

**Default Theme:** `editorial-monograph` · **Version:** `1.0.0`

Lesson Studio is a domain-agnostic authoring and delivery system for narrated 16:9 interactive courses, technical diagrams, quantitative labs, and mastery assessments. Any consuming course repository can override this system cleanly by supplying its own `DESIGN.md` with a `design-tokens` JSON block and compiling it via `packages/themes/compile-design-md.mjs`.

---

## Machine-Readable Design Tokens

`compile-design-md.mjs` parses the fenced `json design-tokens` block below to emit `@layer ls.theme` CSS custom properties (`--ls-*`) and `design-contract.json` for the 16:9 player, slide kits, diagram engine, interactive labs, linters, and visual critics. Consuming projects may omit unchanged tokens — partial blocks merge automatically onto these defaults.

```json design-tokens
{
  "themeName": "editorial-monograph",
  "version": "1.0.0",
  "surfaces": {
    "paper": "#F6F6F3",
    "paper2": "#EAEAE5",
    "plate": "#F4EFE4",
    "plateEdge": "#E8E0CC",
    "plateAlt": "#172C3D",
    "plateAltInk": "#F3EDE0",
    "stage": "#111110",
    "stageHi": "#1D1B18",
    "stageMat": "#232220"
  },
  "ink": {
    "paper": "#191816",
    "paper2": "#524E46",
    "paper3": "#645E55",
    "rule": "#D2D2CC",
    "stage": "#ECE6DA",
    "stageMuted": "#B0A99C"
  },
  "accents": {
    "primary": "#C41E25",
    "secondary": "#1E63B0",
    "tertiary": "#2F6354",
    "highlight": "#E4A545",
    "comparePaper": "#1E63B0",
    "compareStage": "#8FCAFF"
  },
  "semantic": {
    "okPaper": "#1F5E32",
    "okStage": "#7BD389",
    "noPaper": "#A12328",
    "noStage": "#E47966",
    "varA": "#8C4804",
    "varB": "#1B4F70",
    "varOut": "#A31D22"
  },
  "diagram": {
    "vellumBg": "#F4EFE4",
    "vellumInk": "#191816",
    "vellumAccent": "#8C4A06",
    "vellumSecondary": "#265675",
    "vellumTertiary": "#336355",
    "blueprintBg": "#172C3D",
    "blueprintInk": "#F3EDE0",
    "nocturneBg": "#151412",
    "nocturneInk": "#ECE6DA"
  },
  "typography": {
    "display": "\"Archivo\", \"Arial Narrow\", system-ui, sans-serif",
    "body": "\"Literata\", Charter, Georgia, serif",
    "mono": "ui-monospace, \"SF Mono\", Menlo, Consolas, monospace",
    "hand": "\"Permanent Marker\", cursive",
    "minFontPx": 12
  },
  "geometry": {
    "radiusSharpPx": 2,
    "radiusControlPx": 2,
    "allowPills": false,
    "allowNestedBoxes": false,
    "allowEyebrows": false,
    "maxInlineStyles": 4
  },
  "layout": {
    "hubShellPx": 1120,
    "hubMeasureCh": 66,
    "stageAspect": "16 / 9"
  }
}
```

---

## 1. Overview & The Three-Surface Rule

Lesson Studio's visual architecture is organized around **The Three-Surface Rule** — three distinct physical materials whose luminance and tactile discipline clarify what kind of work the learner is doing at a glance:

1. **Reading Paper (`--ls-surface-paper` `#F6F6F3` · recessed `--ls-surface-paper-2` `#EAEAE5`)**
   Carries all expository instruction: slide headings, prose, formulas, reference tables, worked derivations, knowledge checks, homework worksheets, quizzes, and the Lesson Hub. Fine unbleached paper warmth reduces glare while maintaining >15:1 contrast with primary ink (`#191816`).
2. **Engraved Monograph Plate (`--ls-surface-plate` `#F4EFE4` · margin `--ls-surface-plate-edge` `#E8E0CC`)**
   Carries measured technical diagrams (`LS-D1`–`LS-D9`), quantitative scientific charts (`LS-CH1`–`LS-CH6`), and default light-ground 3D cutaways. Supports two intentional dark-plate alternates when contrast or luminous phenomena demand them: **Blueprint** (`#172C3D` with `#F3EDE0` ivory ink) and **Nocturne** (`#151412` with `#ECE6DA` light ink).
3. **Exhibition Stage (`--ls-surface-stage` `#111110` · lifted `--ls-surface-stage-hi` `#1D1B18` · mat `--ls-surface-stage-mat` `#232220`)**
   Frames the outer Unified 16:9 Lesson Player shell (quiet `48px` top bar, collapsible thumbnail rail, `40px` bottom dock) and mounts archival specimens, high-magnification inspection loupes, video screening viewports, 360° specimen turntables, and luminous physical simulation stages.

### Cascade Layer Order

Every Lesson Studio stylesheet declares the canonical CSS cascade layer order so consuming `DESIGN.md` themes override tokens deterministically with zero specificity battles and zero `!important` hacks:

```css
@layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme;
```

---

## 2. Color Discipline & Semantic Accents

Every non-neutral hue carries exactly one meaning across the entire platform (**The Single-Meaning Color Rule**):

- **Primary Action & Selection (`--ls-accent-primary` `#C41E25` on paper · `--ls-accent-highlight` `#E4A545` on stage):** Active navigation indicators, selected answer markers, direct-manipulation focus, and primary controls on dark stages. Never applied as decorative background blocks.
- **Secondary Comparison (`--ls-accent-secondary` / `--ls-accent-compare-paper` `#1E63B0` on paper · `--ls-accent-compare-stage` `#8FCAFF` on stage):** Reserved for contrasting a second system, reference curve, secondary vector, or expert baseline beside the primary case.
- **Tertiary / Structural Accent (`--ls-accent-tertiary` `#2F6354`):** Reserved for third series in multi-series diagrams and secondary material regions (always paired with distinct line dash or geometric markers for color-vision accessibility).
- **Verified Correct (`--ls-semantic-ok-paper` `#1F5E32` on paper · `--ls-semantic-ok-stage` `#7BD389` on stage):** Strictly reserved for a verified right answer, completed task, or matched physical target. Never used for starting states, neutral headings, or merely visited slides.
- **Diagnostic Error / Miss (`--ls-semantic-no-paper` `#A12328` on paper · `--ls-semantic-no-stage` `#E47966` on stage):** Incorrect feedback, single-pulse miss border feedback, and diagnostic fault markers.
- **Equation Variable Linking (`--ls-var-a` `#8C4804`, `--ls-var-b` `#1B4F70`, `--ls-var-out` `#A31D22`):** Links symbolic equation terms to their prose definitions and interactive controls, always reinforced with non-color cues (`[1]` solid underline, `[2]` dashed underline, `[=]` double underline).

### Accessibility & Contrast Floor

Every foreground/background pair is enforced automatically by `compile-design-md.mjs`:
- **Body and secondary text:** minimum `4.5:1` WCAG 2.1 AA contrast against its host surface.
- **Large typography and UI accent graphics:** minimum `3.0:1` WCAG 2.1 AA contrast.
- **Pure extremes prohibited:** Never use raw `#000000` or pure `#FFFFFF` text on primary surfaces; use calibrated warm/cool ink tones so extended study remains comfortable.

---

## 3. Typography & Mathematical Typesetting

| Role | Token | Default Stack | Scale & Posture |
|---|---|---|---|
| **Display & Headings** | `--ls-font-display` | `"Archivo", "Arial Narrow", system-ui, sans-serif` | Condensed (`wdth 72–84`), weight `700–800`, tight leading (`0.98–1.12`), negative tracking (`-0.022em` to `-0.014em`). |
| **Body & Stems** | `--ls-font-body` | `"Literata", Charter, Georgia, serif` | Regular `400`, comfortable measure (`54–66ch`), leading `1.58–1.65`. |
| **Telemetry & Code** | `--ls-font-mono` | `ui-monospace, "SF Mono", Menlo, Consolas, monospace` | Weight `600`, `font-variant-numeric: tabular-nums`, sentence-case labels. Never uppercase physical symbols or SI units (`mm`, `Hz`, `dB`, `kPa`, `m/s`). |
| **Paper Annotation** | `--ls-font-hand` | `"Permanent Marker", cursive` | Paper-only editorial tallies, circled marks, and score stamps; never body prose and never inside dark stages. |
| **Minimum Font Floor** | `--ls-min-font-px` | `12px` (`0.75rem`) | Hard floor across all HTML UI and rendered SVG figure labels. |

### Typographic Rules
- **Assertion-Evidence Headings:** Concept slide headings are complete takeaway sentences (≥4 words) rather than vague topic labels.
- **Zero Decorative Eyebrows (`allowEyebrows: false`):** Do not stack category kickers or redundant metadata tags above headings. Only structural sequence indices (`01`, `1.2`), physical specimen mount headers inside `--ls-surface-stage`, and live completion badges are permitted.
- **Typeset Mathematics:** Render equations and inline symbols via local KaTeX. Every display equation includes a plain-English `where` variable definition list with physical units.

---

## 4. Spacing, Geometry & Elevation

Lesson Studio uses a disciplined spacing scale (`4, 8, 12, 16, 22, 28, 40, 56, 72px`) and **architecturally flat geometry**:

- **Machined Sharp Radii (`radiusSharpPx: 2`, `radiusControlPx: 2`):** Controls, buttons, option badges, specimen mounts, and panels use subtle `2px` architectural corners. Circular shapes are reserved strictly for physically circular instruments (magnifier loupes, circular reticles, numbered callout pins). Pill buttons (`999px`) are prohibited (`allowPills: false`).
- **One-Container-Level Rule (`allowNestedBoxes: false`):** A bordered panel may hold content, never another bordered panel. Sub-items, options, formula definitions, and readouts separate using `1px` hairlines (`--ls-ink-rule`).
- **Flat-By-Default Elevation:** Surfaces separate through Three-Surface luminance contrast and `1px`/`2px` hairlines. Subtle grounding shadows appear exclusively beneath dark specimen mounts resting on paper and beneath native `<dialog>` top-layer modals.
- **Inline Style Hygiene (`maxInlineStyles: 4`):** Layout and theme values live in CSS classes and custom properties, not scattered inline style attributes.

---

## 5. Layout Architecture & Responsive Scaling

1. **Unified 16:9 Narrated Stage (`stageAspect: "16 / 9"`):**
   - Outer exhibition stage shell (`--ls-surface-stage`) with a quiet `48px` top bar, collapsible thumbnail rail, centered `16 / 9` stage resting on `--ls-surface-stage-mat`, and `40px` bottom dock with slide-up `Notes` drawer.
   - Driven by CSS container queries (`container-type: size`) and fluid `clamp()` typography (`rem` + `cqi`/`cqb`) — zero `transform: scale()` hacks.
   - **Zero-Scroll Desktop Invariant:** Desktop and tablet 16:9 slides never clip or scroll internally; optional depth moves into the slide-up `Notes` drawer. Below `720px` viewport width, slides reflow cleanly into a single vertical reading stack.
   - **Top-Aligned Baseline:** Instructional prose always begins at the top of its column; never float body paragraphs vertically in dead space.
   - **One-Number-Once:** Never duplicate a live readout in both the prose telemetry column and the companion SVG/3D figure.
2. **Lesson Hub & Course Workspace (`hubShellPx: 1120`, `hubMeasureCh: 66`):**
   - Clean single-column reading measure paired with flat `2px`-underlined activity rows (Readings, Assigned Media, Interactive Labs, Homework, Mastery Quiz) and a live 100-point progress bar (`40%` Quiz + `20%` Homework + `40%` Completion).

---

## 6. Diagram Substrate Palettes & Technical Drafting (`LS-D1`–`LS-D9`, `LS-CH1`–`LS-CH6`)

Technical diagrams and quantitative scientific charts are crafted as **Engraved Monograph Plates** using calibrated four-tier line weights rather than uniform `1px` digital strokes:
- **Primary contours & curves:** `2.0px`
- **Secondary curves & open axes:** `1.4px`
- **Dimensions, drop-lines, witness lines & section hatching:** `0.8px` (chain-dot symmetry axes `0.7px` with `stroke-dasharray="9 3 1.5 3"`)
- **Calibration grids:** `0.55px`

Three harmonized plate substrates are defined in `tokens.diagram`:
- **Vellum (Default):** Warm rag ground (`#F4EFE4`), iron-gall ink (`#191816`), ochre primary accent (`#8C4A06`), Prussian blue secondary (`#265675`), mineral sage tertiary (`#336355`).
- **Blueprint:** Deep drafting ground (`#172C3D`) with crisp ivory linework (`#F3EDE0`).
- **Nocturne:** Deep matte charcoal (`#151412`) with warm light ink (`#ECE6DA`) for luminous phenomena or dark-stage pairings.

**Images Beat Crude SVGs:** Use real archival imagery, calibrated specimen plates, or 3D renders whenever visual fidelity teaches better than vector artwork. Reserve engraved SVGs for vectors, cutaways, measurements, equations, and interactive overlays.

---

## 7. Interactive Slide Lab Materials (`LS-I1`–`LS-I9`)

All 9 generalized interactive lab archetypes inherit their surfaces, ink contrast, hairline borders, and vernier controls directly from compiled `--ls-*` tokens:
- **Direct Manipulation First (`LS-I1`–`LS-I3`, `LS-I8`):** Draggable brass-accented handles, detachable pocket measuring tools, and live canvas overlays sit directly on the specimen or diagram plate — never duplicated by redundant external sliders.
- **Forensic & Curatorial Workbenches (`LS-I4`–`LS-I7`):** High-contrast stage trays (`--ls-surface-stage`) frame sequential contact strips, frame-accurate video comparators, and evidence boards while diagnostic scorecards and rationales return to `--ls-surface-paper`.
- **AI Critique & Socratic Coaching (`LS-I9`):** Structured multi-voice critique pins and turn-capped Socratic dialogue adopt the active paper/plate typography and always provide a 100%-credit deterministic non-AI fallback.

---

## 8. Customizing Lesson Studio with Your Own `DESIGN.md`

To skin Lesson Studio for a new course or discipline without touching core code:
1. Create a `DESIGN.md` in your course repository containing a fenced ```` ```json design-tokens ```` block overriding any subset of tokens (or all of them).
2. Point `domain.config.json` to `"theme": "design-md"` and `"designMdPath": "./DESIGN.md"`.
3. Run:
   ```bash
   node packages/themes/compile-design-md.mjs --in ./DESIGN.md --out-css ./theme.generated.css --out-contract ./design-contract.json
   ```
4. The compiler merges your overrides with Lesson Studio defaults, verifies every WCAG 2.1 AA contrast pair and `minFontPx >= 12`, and emits both `@layer ls.theme` CSS and `design-contract.json`.
