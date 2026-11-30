# Lesson Studio · Interactive Technical Diagram Aesthetic Guide

> **Drafting Standards:** [`ENGINEERING_DRAFTING_STANDARDS.md`](./ENGINEERING_DRAFTING_STANDARDS.md) · **Design System:** [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) · **Component Catalog:** [`COMPONENT_GUIDE.md`](./COMPONENT_GUIDE.md) · **Rules:** [`RULES.md`](./RULES.md) (`R-VIS-01`, `R-DIAG-IMG-01`, `R-INT-06`, `R-SYS-14`, `R-SYS-21`)
> **Runtime Modules:** `packages/slide-kit/diagrams/draft.js` · `packages/slide-kit/diagrams/controls.js` · `packages/slide-kit/direct-manip.js` · `packages/slide-kit/engraving-kit.js`

Technical diagrams in Lesson Studio are **not** sterile digital flowcharts or flat programmer boxes dropped onto generic UI cards. They are **museum-grade interactive technical plates**—uniting the dimensional rigor of ISO 128 / ASME Y14.2 mechanical engineering drawings with the luminous tonal clarity, material cross-hatching, and margin dissection insets of classic scientific monographs.

---

## 1. Visual Craft Heritage & The Photos-Beat-SVGs Law

### The Photos-Beat-SVGs Law (`R-VIS-01`, `R-DIAG-IMG-01`)
Never draw a crude static SVG silhouette where a real archival photograph, microscopy plate, studio object reconstruction, or calibrated 3D render communicates physical reality better.
- **Embed real imagery inside interactive plates** (`d.photoPlate()` / image underlay) whenever material texture, biological anatomy, or real-world phenomena matter, and layer live interactive SVG vectors, measurement scales, cross-sections, or filters directly on top.
- **Reserve pure vector drafting** for cross-sections, force/wave/field diagrams, spatial plans, curves, scales, and multi-stage physical mechanisms—always authored at museum drafting quality (`diagram-critic ≥94/100` from a 70-pt clean-SVG baseline, `0` Hard Vetoes, plus `6/6` `diagram-fact-critic`).

### Banned "Programmer SVG" Defects (Hard Vetoes)
- Schematic 2-rectangle apparatus icons, 4-dash sun/lamp doodles, or cartoon clip-art silhouettes.
- Uniform `1px` digital strokes across contours, axes, rays, and grids.
- Labels straddling dense lines, hatching, or vectors without ground-halo knockouts and `≥11 px` clearance.
- Uncomposed empty voids or floating micro-drawings occupying `<45%` of the plate frame.
- Slider-only spatial variables lacking companion on-diagram direct-manipulation handles (`R-INT-06`).

---

## 2. Three Harmonized Plate Substrates (Driven by `DESIGN.md`)

`packages/slide-kit/diagrams/draft.js` resolves every plate color dynamically from the active project's compiled `design-contract.json` / `--ls-*` tokens so custom themes skin all diagrams automatically without rewriting SVG code.

| Substrate Key | Default (`editorial-monograph`) Ground & Frame | Default Ink & Semantic Accents | Best Used For |
|---|---|---|---|
| **`rag`** *(Default)* | Warm rag plate `--ls-diagram-vellum-bg` (`#F4EFE4`), margin `--ls-surface-plate-edge` (`#E8E0CC`), deep ink double-rule border. | Primary ink `--ls-diagram-vellum-ink` (`#191816`), secondary `#595043`, text-safe ochre `--ls-diagram-vellum-accent` (`#8C4A06`, `≥5:1` AA), Prussian `--ls-diagram-vellum-secondary` (`#265675`), mineral sage `--ls-diagram-vellum-tertiary` (`#336355`), alert `--ls-semantic-no-paper` (`#A12328`), verified `--ls-semantic-ok-paper` (`#1F5E32`). | Default for all reading plates, 16:9 slide diagrams, scientific charts, cutaways, vectors, curves, and comparisons. |
| **`blueprint`** | Prussian technical blueprint `--ls-diagram-blueprint-bg` (`#172C3D`), ivory plate frame `--ls-diagram-blueprint-ink` (`#F3EDE0`). | Warm ivory ink `#F3EDE0`, secondary `#BFD1DF`, amber primary `#F2B857`, pale cyan secondary `#A2D4F5`, mint tertiary `#8AD3BA`, alert `#F08578`, verified `#88E096`. | Architectural plans, multi-elevation structural schematics, spatial coverage envelopes, electrical/mechanical blueprints. |
| **`nocturne`** | Matte dark plate `--ls-diagram-nocturne-bg` (`#151412`), warm pewter frame `#CFC6B6`. | Silver ink `--ls-diagram-nocturne-ink` (`#ECE6DA`), secondary `#B5AEA1`, luminous amber `#E8AC4C`, sky cyan `#8FCAFF`, sage `#82C7B2`, alert `#E87766`, verified `#7BD389`. | Phenomena where energy/signal emerges from darkness (wave interference, spectral emission, thermal/acoustic intensity, low-key labs). |

---

## 3. Six Visual Craft Pillars

### Pillar 1 · Strict 4-Tier Ruling-Pen Line-Weight Hierarchy
Never draw technical diagrams with uniform `1px` strokes. Use four calibrated weights at native `viewBox="0 0 820 H"`–`1080 × 540`:
1. **Tier 1 (`2.0 px`) — Primary Contours & Active Curves:** Outer structural profiles, cutaway walls, primary signal/transfer curves, datum planes.
2. **Tier 2 (`1.4 px`) — Secondary Mechanisms, Vectors & Open Axes:** Secondary comparison curves, force/ray vectors, moving linkages, open L-frame chart spines.
3. **Tier 3 (`0.8 px`; `0.7 px` chain-dot axis) — Dimensions, Drop-Lines, Leaders & Hatching:** Extension lines (`2–3 px` air gap from object edge), `30°/45°/60°` callout leaders, `45°`/`−45°` section hatching, and `0.7 px` chain-dot centerlines (`stroke-dasharray="9 3 1.5 3"`).
4. **Tier 4 (`0.55 px`) — Calibration Grid:** Faint millimeter or logarithmic grid at `6–11%` opacity so geometry and data always read first.

### Pillar 2 · Material Cross-Hatching, Translucent Washes & Organic Stippling
Flat solid color blocks read as sterile clip art. Give every physical material a distinct drafting fill (`draft.js` SVG `<pattern>` library):
- **Sectioned Structural Material A (Steel / Cast Metal / Stone):** `+45°` thin ruling-pen hatching (`6 px` spacing).
- **Adjacent Sectioned Material B (Brass / Timber / Polymer):** Opposing `−45°` hatching (`5 px` spacing) or alternating ANSI solid+dashed pattern so touching parts separate cleanly.
- **Translucent Media / Membranes / Fluid Layers:** Translucent `14–20%` watercolor wash (`--ls-diagram-vellum-secondary` / `--ls-diagram-vellum-tertiary`) overlaid with fine `60°`/`−60°` specular hatch lines.
- **Continuous Energy Fields, Intensity Cones & Uncertainty Zones:** Translucent wash paired with organic stipple-dot shading for smooth visual falloff.

### Pillar 3 · Engraved 45° Diagonal Hatch Framing & Zero Cartouche Clutter
- **Engraved Hatch Border (`frameBorder()`, `R-DIAG-IMG-01`):** Crisp outer heavy frame (`1.75 px`) + inner hairline (`0.65 px`) filled with a fine 45° diagonal hatch mat and mitered corner squares. **Never** print `A B C / 1 2 3 4` border grid letters.
- **Plate Header Band:** Place plate ID, title, and live telemetry cleanly inside the top header band (`≥10.5 px` native → `≥12 px` rendered, `R-SYS-05`).
- **Zero Bottom-Right Cartouche Boxes (`R-SYS-14`):** Never draw bottom-right title-block boxes or invented institutional stamps. Keep the lower-right quiet margin open for geometry or an honest graphic scale bar (`scaleBar()`).
- **Frameless Slide Economy (`R-SYS-21`):** Inside `layout: "bleed-diagram"` slides, bake the slide title into the plate header (no external `<h2>`), omit outer wrapper borders and redundant rebates (`showRebate: false`), and deduplicate external sliders covered by on-plate handles (`dedupeControls: true`).

### Pillar 4 · Magnified Dissection Medallion Insets
When a lesson needs to show a microscopic detail or secondary localized effect (e.g., grain boundary dislocation, acoustic pressure antinode, arterial valve leaflet, rivet shear plane), float a circular magnified medallion inset (`d.loupe(cx, cy, r, opts)`) in a quiet plate margin, linked by a thin dashed projection line, with its italic serif caption (*Detail A · 10× Shear Zone*) positioned cleanly *outside* the bezel with `≥12 px` clearance.

### Pillar 5 · Engraved Serif & Technical Typography
- **Variables, Axis Titles & Callout Keys:** Italic body serif (`font-style: italic`, zero decorative underlines) for mathematical variables, direct curve labels, figure subtitles, and circled lowercase callout letters (`a–g`). Use text-safe `--ls-diagram-vellum-accent` (`≥5:1` AA) for ochre labels on light plates (`R-SYS-16`).
- **Dimensions & Ticks:** Upright `tabular-nums`, true Unicode minus `−` (`U+2212`), ASME air-gapped extension lines, and slender 3:1 filled dart arrowheads (`dimH` / `dimV`).
- **Exact Scientific Casing (`R-SYS-15`):** Never apply `text-transform: uppercase` to labels containing SI units or Greek symbols (`Hz`, `mm`, `kPa`, `Ω`, `α`, `λ`).
- **Ground-Halo Knockouts:** Every label over or near lines carries a `4.2–5 px` plate-ground halo (`paint-order="stroke"`) plus `≥11 px` line offset.

### Pillar 6 · Subtle Tactile Ink Warmth
Optional restrained SVG displacement (`feTurbulence` + `feDisplacementMap` at `scale="0.45"`, `d.tooth`) softens digital vector edges into subtle ink-on-paper warmth without altering geometric coordinates, breaking `≤5 px` drag precision (`R-INT-03`), or blurring text.

---

## 4. The 9 Canonical Technical Diagram Families (`LS-D1`–`LS-D9`)

| ID | Family | Signature Visual Treatment | Cross-Domain Examples |
|---|---|---|---|
| `LS-D1` | **Vector, Ray & Field Diagram** | Hatched emitter/boundary + translucent directional wave/field washes + 3:1 arrowheads + optional Detail A medallion inset. | Acoustic wavefront reflection, beam free-body forces, Snell refraction, electrostatic field lines. |
| `LS-D2` | **Characteristic Curve & Transfer Plot** | Ruled calibration grid + hand-tinted operating regime bands + `2.0 px` active curve + dashed reference curve + live drop-lines. | Material stress-strain curve, supply-demand equilibrium, Michaelis-Menten kinetics, filter Bode curve. |
| `LS-D3` | **Spatial Geometry & Coverage Map** | Concentric range arcs, azimuth ticks, stippled boundary danger margin, and draggable envelope datum. | Crane load-radius envelope, speaker dispersion pattern, watershed contour map, radar coverage zone. |
| `LS-D4` | **Mechanical, Biological or Layered Cutaway** | True-scale section with alternating `+45°`/`−45°` hatching, sloped `30°–60°` callout leaders (`a–g`), nested dimensions, and honest scale bar. | Centrifugal pump cutaway, layered sedimentary fault, heart valve cross-section, insulated wall section. |
| `LS-D5` | **Graduated Scale, Ladder & Spectrum Ruler** | Double-bordered stepped reference swatches, Roman/numeric tick headers, bracketed safe/active ranges, and draggable pointer darts. | Decibel intensity ladder, pH indicator scale, geological epoch column, electromagnetic spectrum bar. |
| `LS-D6` | **Spatial Plan & Overhead Floorplan** | Architectural plan datum, stippled coverage/reflection wedge, compass angle arc, and draggable fixture/observer handles. | Auditorium acoustic plan, passive-solar window shading plan, hospital cleanroom airflow layout. |
| `LS-D7` | **Dual-State Comparison Plate** | Twin ruled elevation frames comparing two configurations side-by-side with identical witnessed dimensions and aligned tabular readouts. | Hollow tube vs. solid shaft torsion, laminar vs. turbulent flow profile, two airfoil cambers. |
| `LS-D8` | **Multi-Stage Process Flow** | Three or four synchronized vignette frames (`Fig. I–IV`) linked by directional sequence darts along a shared datum axis. | Carnot thermodynamic cycle, DNA replication steps, bridge cantilever erection sequence. |
| `LS-D9` | **Pluggable 3D Viewport + Corner Inset** | Host-supplied 3D stage (`extensions.sceneProvider`) on plate ground (`theme: 'plate'`) paired with a fixed top-right orthographic inset and dashed elbow leader (`R-SYS-08`). | Interactive 3D cutaway mechanism, molecular orbital stage, architectural daylight model. |

---

## 5. Companion Direct Manipulation & Substrate-Matched Controls (`R-INT-06`)

An interactive diagram is a **physical scientific instrument**, never a static drawing stapled above unrelated web form inputs:

1. **Direct-Manipulation Handles (`packages/slide-kit/direct-manip.js`, `.ls-dm-handle`):**
   - Every spatially visible physical variable on the plate (force point, pivot angle, operating point, emitter position, cut plane, boundary limit) MUST be directly draggable ON the SVG graphic in live 60 fps two-way sync with any precision vernier slider.
   - Standard handle anatomy: invisible `≥44×44 px` (`r = 22 px`) touch hit target, subtle dashed calibration aura (`r = 11.5 px` idle → `16.5 px` active), directional micro-chevrons (`◄ ►` or `▲ ▼`), machined collar (`r = 6.2 px` → `8 px`) with `2.2 px` center pip, and hover/drag engraved micro-tooltip (`DRAG · LENGTH L = 0.65 m`).
   - Capture pointer events on the stable SVG container (never on replaced child elements), project coordinates via `getScreenCTM().inverse()`, and support keyboard `role="slider"` (`Arrow`/`Home`/`End` calling `preventDefault()` + `stopPropagation()`, `R-INT-03`).
2. **Unified Substrate Instrument Rack (`packages/slide-kit/diagrams/controls.js`):**
   - Top header, SVG plate, instrument rack, and optional stacked KaTeX formula footer share the active substrate tokens (`--p-bg`, `--p-panel`, `--p-rule`, `--p-ink`, `--p-accent`), separated by a `3 px double` hairline.
   - Mounting returns `{ setState, getState, destroy }`:

```js
import { mountDiagram } from '/packages/slide-kit/diagrams/controls.js';

const plate = mountDiagram(containerEl, diagramSpec, {
  theme: 'rag',          // 'rag' | 'blueprint' | 'nocturne'
  showRebate: false,     // frameless inside 16:9 bleed-diagram slides
  dedupeControls: true,  // hide external sliders already driven by on-plate handles
});

// Sync from narration cue tick:
plate.setState({ harmonic: 3, tensionN: 120 });

// Mandatory cleanup on slide exit:
plate.destroy();
```
