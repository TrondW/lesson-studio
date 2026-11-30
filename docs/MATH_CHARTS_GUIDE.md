# Lesson Studio · Mathematical Equations & Scientific Charts Guide

> **Design System:** [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) · **Technical Diagrams:** [`DIAGRAM_AESTHETIC_GUIDE.md`](./DIAGRAM_AESTHETIC_GUIDE.md) · **Component Catalog:** [`COMPONENT_GUIDE.md`](./COMPONENT_GUIDE.md) · **Rules:** [`RULES.md`](./RULES.md) (`R-WRT-08`, `R-SYS-09`, `R-SYS-15`, `R-SYS-19`, `R-MATH-01`, `R-FACT-01`, `R-FACT-04`)
> **Runtime Modules:** `packages/slide-kit/math-kit.js` · `packages/slide-kit/charts-kit.js` · `packages/slide-kit/engraving-kit.js`

In Lesson Studio, mathematics is an interactive physical instrument, never decorative algebra—and scientific charts are calibrated engraved lab plates with full accessible data parity.

---

## 1. Mathematical Equations (`LS-M1`, `LS-M2`, `LS-M3`, `LS-M7`)

*Runtime Module:* `packages/slide-kit/math-kit.js`

### 1.1 Four Canonical Equation Patterns

| ID | Component | When to Use | Core Structure |
|---|---|---|---|
| `LS-M1` | **KaTeX Formula Plate + "Where" Table** | First formal statement of a lesson's quantitative law (`R-WRT-08`, `R-SYS-09`). | `2px` top ink rule + local KaTeX display formula + mandatory `<dl class="ls-where">` (`≥3`-word definitions + physical units) + non-color-only variable linking. |
| `LS-M2` | **Worked Derivation (`data-steps`)** | First multi-step calculation or algebraic rearrangement (`P10`, `R-PED-02`). | `3–4` numbered hairline rows revealed step-by-step: KaTeX line paired with plain-English rule note; locked steps stay hidden until stepped. |
| `LS-M3` | **Pluggable Live Equation Machine** | Whenever learners must feel proportionality (`×2` linear vs. `×4` squared vs. `÷4` inverse-square) live as dials move (`R-MATH-01`, `R-FACT-04`). | 3 hairline-divided tiers: (1) Symbolic Law, (2) Live Substituted KaTeX (`tabular-nums`), (3) `<output>` Result + proportional bar + sensitivity sentence, optionally paired with an interactive SVG schematic (`R-INT-06`). |
| `LS-M7` | **Coupled-Tradeoff Balance** | Any constant-product, constant-ratio, or constant-sum trade-off ($P = VI$, $PV = k$, $f\lambda = v$, budget constraints). | Target constraint chips + two unboxed telemetry columns flanking an inline `LOCKED CONSTANT` hairline band driven by one coupled vernier slider. |

### 1.2 Registering Domain Equation Laws (`registerEquationLaw`)

`math-kit.js` ships with two domain-neutral reference laws (`wave-speed` $v = f\lambda$ and `ohms-law` $V = IR$). Any course adds its own equations without touching core code:

```js
import { registerEquationLaw } from '/packages/slide-kit/math-kit.js';

registerEquationLaw('beam-bending-moment', {
  title: 'Midspan Bending Moment (Point Load)',
  tex: 'M = \\frac{P L}{4}',
  inputs: [
    { key: 'P', label: 'Point load P', unit: 'kN', min: 2, max: 40, step: 2, default: 12, role: 'a' },
    { key: 'L', label: 'Span length L', unit: 'm', min: 2, max: 12, step: 0.5, default: 6, role: 'b' },
  ],
  evaluate({ P, L }) {
    const M = (P * L) / 4;
    return {
      value: M,
      formatted: `${M.toFixed(1)} kN·m`,
      substitutedTex: `M = \\frac{${P.toFixed(0)} \\times ${L.toFixed(1)}}{4}`,
      sensitivity: 'Doubling either the load or the span doubles the midspan bending moment.',
    };
  },
  where: [
    { sym: 'M', def: 'Maximum bending moment at beam midspan', unit: 'kN·m', role: 'out' },
    { sym: 'P', def: 'Concentrated vertical load applied at midspan', unit: 'kN', role: 'a' },
    { sym: 'L', def: 'Clear span between the two pin supports', unit: 'm', role: 'b' },
  ],
});
```

### 1.3 Non-Negotiable Equation Grammar Rules

1. **Local KaTeX & Precision (`R-FACT-01`, `R-WRT-08`):** Always typeset display equations and inline variables via KaTeX—never ASCII hacks (`v = f*lambda`, `d^2`). Use true Unicode minus `−` (`U+2212`), multiplication `×` (`U+00D7`), consistent SI spacing (`440 Hz`, `2.0 m`), and exact casing (`R-SYS-15`).
2. **Complete `"where"` Table (`R-WRT-08`):** Every visible symbol gets a `≥3`-word plain-English definition and its physical unit (`<dl class="ls-where">`, switching to 2 columns for `4+` symbols). One symbol means one quantity across consecutive lessons.
3. **Non-Color-Only Variable Linking (`R-SYS-19`, WCAG 1.4.1):** Pair semantic hues with distinct structural underline styles and text badges (tokens customizable in `DESIGN.md`):
   - **Role A (Primary Input):** `--ls-var-a` + **solid `2px` underline** + **`[1]`**
   - **Role B (Secondary Input):** `--ls-var-b` + **dashed `2px` underline** + **`[2]`**
   - **Role C (Derived Output):** `--ls-var-out` + **double bottom rule** + **`[=]`**
   - Always ship `@media (forced-colors: active)` fallbacks (`Highlight` / `CanvasText`).
4. **Screen-Reader Discipline:** Debounce polite `aria-live` status updates (~`350 ms`) during continuous slider or handle drags so assistive tech stays calm and clear.
5. **One Formula Per Slide (`R-SYS-09`):** Never stack two competing equation plates on a single 16:9 concept slide.

---

## 2. Scientific Charts & Quantitative Plots (`LS-CH1`–`LS-CH6`)

*Runtime Module:* `packages/slide-kit/charts-kit.js` (extensible via `registerChartRenderer(id, fn)`)

### 2.1 The Six Canonical Chart Archetypes

| ID | Archetype | Cross-Domain Use Cases | Visual & Interactive Signature |
|---|---|---|---|
| `LS-CH1` | **Continuous Function & Operating-Point Curve** | Acoustic decay, RC capacitor charging, compound growth, enzyme saturation | `2.0 px` primary curve, draggable operating crosshair, dashed drop-lines, **Linear / Log₂ / Log₁₀** vertical scale toggle. |
| `LS-CH2` | **Multi-Series Comparison Plot** | Comparing `2–4` alloys, market equilibria, thermal profiles, or filter orders | Strict 3-channel encoding (`hue + dash + glyph`), direct end-of-curve italic labels, interactive focus-key chips. |
| `LS-CH3` | **Engraved Bar & Diverging Ladder Chart** | Signed deltas around a datum (`0`), energy efficiency comparisons, budget variance | Sharp `2 px` bars with `45°`/`−45°` hatching + translucent wash, `tabular-nums` value labels beside each bar. |
| `LS-CH4` | **Spectral / Banded Area Chart** | Acoustic frequency response (`20 Hz–20 kHz`), absorption spectra, filter passbands | Continuous axis with band strip, translucent passband wash, stippled attenuated cutoff zone, live attenuation readout. |
| `LS-CH5` | **Interactive Histogram & Threshold Distribution** | Exam score distributions, sensor noise floors, income percentiles, signal clipping | Hatched distribution silhouette over vertical datum hairlines, target operating band, draggable threshold/shift scrubber, non-color overflow triangles (`▲`). |
| `LS-CH6` | **Parametric Range & Envelope Band Chart** | Stability envelopes, confidence intervals, bridge load envelopes, operating bounds | Translucent shaded band between solid upper and dashed lower limit curves, axis-break glyph (`∞`) when asymptotic, live slice bracket. |

### 2.2 Engraved Chart Drafting & Accessibility Laws (`R-SYS-19`, `R-SYS-05`)

1. **4-Tier Ruling-Pen Hierarchy:** Match `DIAGRAM_AESTHETIC_GUIDE.md` identically at native `viewBox="0 0 820 H"` (`2.0 px` primary data · `1.4 px` secondary curves & open L-frame axes · `0.8 px` drop-lines/hatching & `0.7 px` chain-dot reference axes · `0.55 px` calibration grid at `6–11%` opacity). Never box a chart inside a heavy 4-sided rectangle.
2. **Strict 3-Channel Multi-Series Encoding (Max 4 Series, WCAG 1.4.1):**
   - **Series 1:** Primary accent (`--ls-diagram-vellum-accent`) · **Solid** · **Filled Circle (`●`)**
   - **Series 2:** Secondary (`--ls-diagram-vellum-secondary`) · **Long Dash (`7 3.5`)** · **Square (`■`)**
   - **Series 3:** Tertiary (`--ls-diagram-vellum-tertiary`) · **Short Dash (`2.5 2.5`)** · **Diamond (`◆`)**
   - **Series 4:** Alert accent (`--ls-semantic-no-paper`) · **Chain-Dot (`9 3 1.5 3`)** · **Triangle (`▲`)**
   - Split `>4` series into small multiples or `LS-M5` comparison tabs.
3. **Typography & Direct Labeling:**
   - Italic body serif (`≥11.5 px` native → `≥12 px` rendered) for axis titles and direct end-of-curve labels—never rotated 45° tick labels or detached legend hunts.
   - Upright `tabular-nums` for ticks with true Unicode minus `−` (`U+2212`).
   - Always label both axes with **quantity + case-sensitive unit** and explicitly declare **Linear vs. Log** scale (`Log₁₀ Frequency (Hz)`, `Linear Amplitude`).
   - Zero bottom-right title-block cartouches (`R-SYS-14`).
4. **Mandatory Accessible Data Table Parity:**
   - Wrap every chart in `<figure>` with a takeaway `<figcaption>` (never merely repeating the heading).
   - Give every chart `<svg>` `role="img"` and a dynamic `aria-label` announcing axes, active series, and the live operating point.
   - Pair every chart with a collapsible `<details class="ls-chart-table-details">` containing a semantic `<table>` (`<caption>`, `<th scope="col">`, `<th scope="row">`, `tabular-nums`) sized cleanly so opening it never clips `#plStage` (`R-SYS-01`). Never place heading elements (`<h3>`/`<h4>`) inside `<summary>`.

---

## 3. Decision Rubric: Choosing the Right Quantitative Representation

| What the Learner Needs to Grasp | Canonical Component | Why |
|---|---|---|
| Exact lookup values for `3–8` discrete rows | **Reference Table (`LS-T1`)** | Faster and cleaner to read exact decimals than interpolating off a curve. |
| How live inputs plug into one formula right now | **Live Equation Machine (`LS-M3`)** | Shows symbolic law, live substitution, and scaling sensitivity side by side. |
| A nonlinear trend, slope, threshold, or distribution | **Scientific Chart (`LS-CH1`–`LS-CH6`)** | Exposes curvature, asymptotes, passbands, or clipping immediately. |
| Spatial geometry, vectors, cutaways, or floorplans | **Interactive Technical Diagram (`LS-D1`–`LS-D8`)** | Ties mathematical quantities directly to physical geometry with drag handles. |
| Open-ended multi-variable system exploration with measuring tools | **Discovery Sandbox (`LS-I3`)** | Combines direct manipulation, invisible-to-visible layers, pocket tools, and missions. |
