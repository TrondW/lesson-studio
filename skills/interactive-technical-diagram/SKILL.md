---
name: interactive-technical-diagram
description: Turn any static textbook, scientific, architectural, or conceptual diagram (vector/ray diagram, transfer curve, spatial coverage map, mechanical/biological cutaway, graduated scale/ruler, overhead floorplan, comparison elevation, or multi-stage process flow) into a physically accurate, ASME/ISO-drafted interactive SVG plate using packages/slide-kit/diagrams/{draft,controls}.js and direct-manip.js. Themed dynamically via DESIGN.md diagram substrate tokens, enforcing the Photos-Beat-SVGs rule, companion direct manipulation (R-INT-06), and the mandatory dual-critic gate (diagram-critic >=94/100 + diagram-fact-critic 6/6).
---

# Lesson Studio · Building an Interactive Technical Diagram (`LS-D1`–`LS-D9`)

> **Path Resolution (Plugin or Standalone Symlink):** Paths starting with `packages/`, `docs/`, `skills/`, or `critics/` resolve against `${LESSON_STUDIO_ROOT}` (the `lesson-studio` repository or plugin root). Skill-local paths (`references/ENGINEERING_DRAFTING_STANDARDS.md`) resolve relative to this skill directory. Course `DESIGN.md` and assets resolve against `${COURSE_ROOT}`.

This skill turns any static textbook figure or conceptual schematic into a live, physically accurate, museum-grade interactive SVG plate rendered through Lesson Studio's **Engraved Monograph Plate** engine — dynamically themed by the active project's **`DESIGN.md`** tokens (`rag`, `blueprint`, and `nocturne` substrates).

## Binding References
- **Active `DESIGN.md` & System Spec:** `${COURSE_ROOT}/DESIGN.md`, `docs/DESIGN_SYSTEM.md`, `docs/DIAGRAM_AESTHETIC_GUIDE.md`
- **Drafting Standards:** `references/ENGINEERING_DRAFTING_STANDARDS.md` (ASME Y14.2 / ISO 128 line hierarchy, air-gapped witness extensions, `30°/45°/60°` leaders with shoulders, `3:1` arrowheads, alternating `45°` section hatching, scale-break discipline)
- **Drafting & Runtime Modules (`packages/slide-kit/`):**
  - `diagrams/draft.js` — `THEMES`, `resolveThemeFromCss(themeKey, rootEl)`, `createDraft(id, W, H, themeKey, opts)` returning `{ T, halo, mono, sans, serif, tooth, hatch, folio, arrowHead, dimH, dimV, leader, dragHandle, dragTrack, medallion, scaleBar, graduatedStrip, knurledKnob, machinedHousing, logAxisTicks, contactShadow, t, line, axis }`
  - `diagrams/controls.js` — `mountDiagram(container, spec, opts)` returning `{ el, setState, getState, setTheme, redraw, destroy }`
  - `direct-manip.js` — `injectDirectManipStyles()`, `handleSvg()`, `bindSvgDrag()` / `attachDirectManip()`, `getSvgPointerPoint()` (`.ls-dm-handle`, `≥44×44 px` hit target, CTM-accurate zero-drift drag, keyboard `role="slider"` isolation)
  - `engraving-kit.js` — Lightweight inline engraved SVG helpers (`engravingSvg`, `engAsmeDimH`/`V`, `engAsmeLeader`, `engSectionBox`, `engMedallion`, `engScaleBarTrue`, `engHandle`)
- **Archival Media Skill:** `skills/open-archive-media-sourcing/SKILL.md` (`packages/scripts/assets/archive-sourcing.mjs`, `R-IMG-07`)
- **Mandatory Dual Critics:** `critics/diagram-critic.md` (`≥94/100`, `0` Hard Vetoes) + `critics/diagram-fact-critic.md` (`6/6 + 0 omissions`)

---

## 1. Deconstruct the Source Figure & Select the Family (`LS-D1`–`LS-D9`)

Before writing SVG code, inspect the source textbook figure (or physical specification) and record:

1. **The Governing Physical or Analytical Law (Level 1 Truth Wins):** Always compute geometry from the true mathematical/physical relation (e.g., $v = f\lambda$, $M = FL/4$, $V = IR$, $n_1 \sin\theta_1 = n_2 \sin\theta_2$, $E \propto \cos\theta / r^2$, Michaelis-Menten kinetics, supply-demand elasticity) rather than preserving distorted textbook approximations or print errata. Anchor parameter bounds and units to `domain.config.json` / `domain-facts.md`.
2. **The Canonical Diagram Family (`LS-D1`–`LS-D9`):**
   - **`LS-D1` Vector, Ray & Field Diagram:** Wavefronts, free-body force diagrams, fluid streamlines, magnetic/electric field lines, acoustic reflection/refraction.
   - **`LS-D2` Characteristic Curve & Transfer Plot:** Stress-strain curves, supply/demand shifts, Bode filter responses, enzyme kinetics, phase diagrams, operating-point drop-lines.
   - **`LS-D3` Spatial Geometry & Coverage Map:** Crane reach envelopes, acoustic dispersion patterns, watershed basins, antenna radiation lobes, structural tolerance envelopes.
   - **`LS-D4` Mechanical, Biological or Layered Cutaway:** Centrifugal pumps, geological fault strata, arterial wall cross-sections, architectural wall assemblies, turbine housings.
   - **`LS-D5` Graduated Scale, Ladder & Spectrum Ruler:** Decibel loudness ladders, pH scales, geological epoch columns, electromagnetic spectra, hardness/stress scales.
   - **`LS-D6` Spatial Plan & Overhead Floorplan:** Auditorium speaker layouts, passive-solar daylight plans, cleanroom airflow geometry, architectural sightlines.
   - **`LS-D7` Dual-State Comparison Plate:** Side-by-side structural cross-sections, laminar vs. turbulent pipe profiles, parallel bridge spans, comparative instrument responses.
   - **`LS-D8` Multi-Stage Process Flow:** Four-stroke thermodynamic cycles, cellular mitosis phases, construction sequences, protocol handshakes (`Fig. I–IV`).
   - **`LS-D9` Pluggable 3D Viewport + Corner Inset:** Host-supplied 3D scene (`config.extensions.sceneProvider`) paired with a fixed top-right orthographic inset and dashed elbow leader (`R-SYS-08`, `R-SYS-18`).
3. **The 2–4 Orthogonal Manipulable Variables:** Choose the smallest set of causal parameters that unlock the learner's insight, with zero redundant or overlapping controls.

---

## 2. Dynamic `DESIGN.md` Substrates & Drafting Craft Rules

`createDraft()` calls `resolveThemeFromCss(themeKey)` to read active `--ls-diagram-*` custom properties compiled from the course's `DESIGN.md`, so every plate automatically adopts custom institutional or discipline themes across all three substrates:
- **`rag`** *(default light plate)* — reads `--ls-diagram-vellum-bg`, `--ls-diagram-vellum-ink`, `--ls-diagram-vellum-accent` (`≥5:1` AA text-safe accent), `--ls-diagram-vellum-secondary`, `--ls-diagram-vellum-tertiary`.
- **`blueprint`** *(technical dark drafting ground)* — reads `--ls-diagram-blueprint-bg`, `--ls-diagram-blueprint-ink`.
- **`nocturne`** *(low-key dark plate for luminous/emission phenomena)* — reads `--ls-diagram-nocturne-bg`, `--ls-diagram-nocturne-ink`.

### Six Drafting Invariants
1. **Photos Beat SVGs (`R-VIS-01`, `R-DIAG-IMG-01` — Hard Veto):** Whenever a real archival specimen, microscopy plate, aerial map, architectural photograph, or studio object render teaches physical reality better than vector silhouettes, embed the verified image inside the plate (sourced via `skills/open-archive-media-sourcing/SKILL.md` with companion `.json` provenance and uncropped framing) and layer live interactive SVG vectors, measurements, cross-sections, or filters on top. Never draw schematic 2-rectangle apparatus icons, cartoon stick figures, or 4-dash light doodles.
2. **4-Tier Ruling-Pen Hierarchy:** Separate every drawing into `2.0 px` primary contours/active curves, `1.4 px` secondary edges/vectors/axes, `0.8 px` dimensions/leaders/hatching (`0.7 px` chain-dot symmetry axes `9 3 1.5 3`), and `0.55 px` calibration grids (`6–11%` opacity) — never uniform `1 px` CAD lines.
3. **Engraved 45° Hatch Frame & Zero Cartouche Clutter (`R-SYS-14`, `R-DIAG-IMG-01`):** Use `d.folio(...)` for the double-rule diagonal hatch border with mitered corners. **Never** print `A B C / 1 2 3 4` alphanumeric border letters and **never** draw bottom-right title-block cartouche boxes or invented institutional stamps. Keep lower-right open for geometry or an honest graphic scale bar (`d.scaleBar()`).
4. **100% Mechanically Coupled Geometry & Honest Scale:** Connected assemblies (hinges, pistons, load arrows, focal/nodal planes, supports) share exact computed `(x, y)` coordinates across every slider state — zero floating gaps. Objects on one unbroken ground plane share a single `px/unit` scale; use explicit ASME scale-break lines (`//`) whenever bridging incompatible scales.
5. **Zero-Collision Editorial Typography (`R-SYS-04`, `R-SYS-05`, `R-SYS-15`):** Render labels at `≥10.5 px` native (`≥12 px` rendered at `1600×900`), apply plate-ground halos (`d.halo`, `paint-order="stroke"`) AND `≥11 px` line clearance, place labels strictly in open pockets (never straddling dense rays/hatching), and never apply `text-transform: uppercase` to Greek or SI units (`α`, `λ`, `Ω`, `Hz`, `mm`, `kPa`, `m/s`).
6. **Frameless Slide Economy (`R-SYS-21`):** Inside `layout: "bleed-diagram"` slides, bake the figure title into the plate header (no external slide `<h2>`), set `showRebate: false`, and keep controls integrated cleanly inside `.ls-folio-plate`. Include `tex` + `where` footer ONLY when a real mathematical law clarifies the plate (every displayed symbol defined in `≥3` words with units, `R-WRT-08`).

---

## 3. Companion Direct Manipulation on the Plate (`R-INT-06` — Mandatory)

Whenever a diagram controls a **spatially visible physical variable**, that element MUST be directly draggable ON the SVG plate via `.ls-dm-handle` (`d.dragHandle(...)` / `handleSvg(...)` wired automatically by `mountDiagram` through `packages/slide-kit/direct-manip.js` `bindSvgDrag`):

- **Touch & Precision Parity:** Invisible `r = 22` (`≥44×44 px`) touch hit zone, dashed calibration aura, directional chevrons (`◄ ►` or `▲ ▼`), machined collar, hover/drag micro-tooltip, `getScreenCTM().inverse()` pointer projection (zero drift across redraws), and `role="slider"` keyboard `Arrow`/`Home`/`End` calling `e.preventDefault(); e.stopPropagation()` (`R-INT-03`).
- **Two-Way Companion Sync:** Keep companion precision vernier sliders visible alongside on-diagram handles on spatial plates (`onPlateKeys: []`) so learners can both drag intuitively on the geometry AND dial exact numeric values. Only list keys in `onPlateKeys` when the SVG itself renders a complete self-contained numeric control rack (`dedupeControls: true`).

| Spatially Visible Variable | Direct On-Diagram Handle (`data-dm-handle` / `data-drag`) | Companion Precision Control |
|---|---|---|
| **Angular Pivot / Vector Angle** *(force inclination, truss brace, incidence ray, phase angle)* | Rotational handle on pivot nose or protractor arc | Angle vernier slider + `<output>` |
| **Linear Position / Elevation** *(beam point load, string fret node, cut plane, piston travel)* | Horizontal/vertical carriage handle + clickable `d.dragTrack()` rail | Position / length / height vernier slider |
| **Radial Size / Aperture / Span** *(pipe bore, circular membrane, coverage radius)* | Radial rim handle on circle boundary | Diameter / radius slider or discrete chips |
| **2D Plotted Operating Point or Floorplan Node** *(curve equilibrium point, speaker/sensor fixture, sample probe)* | 2D draggable operating dot or fixture handle on plot/plan | Coupled X + Y vernier sliders |

---

## 4. Declarative Diagram Spec Contract (`packages/slide-kit/diagrams/controls.js`)

```js
import { mountDiagram } from '/packages/slide-kit/diagrams/controls.js';

export const beamBendingSpec = {
  id: 'ls-d1-beam-bending',
  family: 'LS-D1',
  familyName: 'Vector & Field Diagram',
  title: 'Simply Supported Beam · Shear & Bending Moment',
  source: 'Timoshenko & Gere, Mechanics of Materials (verified Level-1 statics)',
  width: 1080,
  height: 540,
  dragHint: 'DRAG LOAD HANDLE DIRECTLY ON BEAM',
  defaults: { loadPosM: 3.0, loadKn: 20, spanM: 6.0 },
  onPlateKeys: [], // keep companion vernier sliders synced alongside on-plate handle (R-INT-06)
  controls: [
    { key: 'loadPosM', label: 'Load Position (a)', type: 'slider', min: 0.6, max: 5.4, step: 0.2, format: (v) => `${v.toFixed(1)} m` },
    { key: 'loadKn', label: 'Point Load (P)', type: 'slider', min: 5, max: 40, step: 5, format: (v) => `${v} kN` },
    { key: 'spanM', label: 'Beam Span (L)', type: 'chips', options: [4, 6, 8].map((L) => ({ value: L, label: `${L} m` })) },
  ],
  status: (s) => {
    const a = Math.min(s.loadPosM, s.spanM - 0.5);
    const b = s.spanM - a;
    const mMax = (s.loadKn * a * b) / s.spanM;
    return { text: `L = ${s.spanM} m · a = ${a.toFixed(1)} m · Mmax = ${mMax.toFixed(1)} kN·m`, warn: mMax > 45 };
  },
  tex: (s) => {
    const a = Math.min(s.loadPosM, s.spanM - 0.5);
    const b = s.spanM - a;
    const mMax = (s.loadKn * a * b) / s.spanM;
    return `M_{\\max} = \\frac{P a b}{L} = \\frac{${s.loadKn} \\times ${a.toFixed(1)} \\times ${b.toFixed(1)}}{${s.spanM}} = ${mMax.toFixed(1)}\\text{ kN}\\cdot\\text{m}`;
  },
  where: [
    ['P', 'downward concentrated point load applied to the beam, in kilonewtons (kN)'],
    ['a, b', 'horizontal distances from the load to the left and right pin/roller supports, in meters (m)'],
    ['L', 'total clear span between the left and right supports, in meters (m)'],
  ],
  onDrag(mode, pt, state, geom) {
    if (mode === 'load') {
      const frac = Math.max(0.1, Math.min(0.9, (pt.x - geom.x0) / (geom.x1 - geom.x0)));
      return { loadPosM: +(frac * state.spanM).toFixed(1) };
    }
    return null;
  },
  render(d, state, { activeDrag }) {
    // Draft with d.folio(), d.machinedHousing(), d.dimH(), d.leader(), d.dragHandle(), d.scaleBar(), d.contactShadow()
    return { svg: d.folio(`...`), geom: { x0: 140, x1: 940 } };
  },
};

// Mount and guarantee clean unmount via destroy():
const plate = mountDiagram(containerEl, beamBendingSpec, {
  theme: 'rag',         // 'rag' | 'blueprint' | 'nocturne' (resolved from DESIGN.md tokens)
  showRebate: false,    // frameless inside 16:9 bleed-diagram slides
});
// plate.setState({ loadPosM: 2.0 });
// plate.destroy();
```

---

## 5. Mandatory 5-Point Micro-Detail Polish Pass (Before Critic Sign-Off)

Before sending screenshots to critics, refine the plate with `draft.js` primitives:
1. **Structural Wall Thickness & Fasteners (`d.machinedHousing`, `d.knurledKnob`):** Never draw housings or apparatus frames as bare single `<rect>` outlines — add double walls, cross-hatched thickness, rivets/fasteners, and knurled knobs.
2. **True Sub-Graduations (`d.logAxisTicks`, `d.graduatedStrip`):** Render authentic logarithmic decade sub-ticks (`2..9`) on log axes and calibrated minor subdivisions on linear/rotary scales.
3. **Material Hatching & Translucent Washes (`d.hatch`):** Alternate `+45°` / `−45°` hatching across adjacent cut parts and layer subtle translucent washes (`T.accentWash`, `T.secondaryWash`, `T.tertiaryWash`) behind crisp ink geometry.
4. **Grounded Contact Shadows (`d.contactShadow`):** Place delicate horizontal engraved shadow hachures beneath standing structures, supports, or instruments.
5. **Magnified Dissection Medallion (`d.medallion`) or Archival Visual Proof:** When a localized phenomenon (node, stress concentration, valve, boundary layer) benefits from zoom, add a clean circular medallion inset in a quiet margin with caption placed strictly outside the bezel (`≥12 px` clearance).

---

## 6. Mandatory Dual-Critic Verification Gate

Every interactive diagram MUST clear **both** critics before shipping:

1. **Factual & Source-Reference Critic (`critics/diagram-fact-critic.md`):**
   - Compare the rendered `2×` DPI plate against `domain-facts.md` and (when adapting a textbook figure) the original source figure using an Element-by-Element Diff Table (`MATCHED` or `CORRECTED (LEVEL 1 PHYSICS)` — `0` silent omissions).
   - **Hard Gate:** **`6/6` checks passed + `0` omissions**. Any mathematical, sign, direction, unit, or scale error is a Critical Fail.
2. **Visual & Drafting Craft Critic (`critics/diagram-critic.md`):**
   - Capture **`2×` DPI headless Chrome screenshots** at **`min`**, **`default`**, **`max`**, **every discrete chip/toggle state**, **all active substrates (`rag` / `blueprint` / `nocturne`)**, AND **embedded inside `/player?lesson=<ID>` at `1600×900`**.
   - Visually inspect every rendered screenshot via `read_file`, verifying zero label collisions, zero disconnected vertices, zero scale lies, full `R-INT-06` companion handle sync (pointer + keyboard), and active `DESIGN.md` token fidelity.
   - **Hard Gate:** **`≥ 94 / 100`** (graded from a calibrated 70-point clean-SVG baseline) with **`0` Hard Vetoes**.
