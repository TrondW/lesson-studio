---
name: slide-lab-spatial-bench
description: Build 2D spatial layout and calibration workbench labs (LS-I8) using the four composable primitives in packages/slide-kit/labs/spatial-bench-kit.js (mountSpatialFloorplan, mountSampleProbe, mountNomographBench, mountCalibrationRing). Covers cross-domain patterns (acoustics, daylighting, circuits, thermodynamics, clinical calibration, UX layout), active DESIGN.md token styling, companion direct manipulation, explicit destroy() cleanup, and cold cross-model interactive-beauty-critic sign-off (>=95/100).
---

# Lesson Studio · 2D Spatial & Calibration Bench Primitives (`LS-I8`)

Use this skill whenever a lesson teaches **2D spatial geometry coupled to a live physical/visual outcome**, **local scalar-field or pixel-luminance probing**, **2-variable operating-point nomographs**, or **multi-axis iterative calibration** — without writing bespoke widget boilerplate. All four composable primitives live in `packages/slide-kit/labs/spatial-bench-kit.js`, style exclusively via `--ls-*` tokens in `@layer ls.kit`, and mount declaratively through `type: "spatial-bench"` (`specKey: "spatialBench"`).

## Binding References
- Active project `DESIGN.md` (`@layer ls.theme`, `--ls-*` tokens, Three-Surface Rule) and `docs/RULES.md` (`R-FACT-04`, `R-INT-01`, `R-INT-06`, `R-SYS-14`–`R-SYS-16`, `R-VIS-02`)
- Runtime module: `packages/slide-kit/labs/spatial-bench-kit.js` (`mountSpatialFloorplan`, `mountSampleProbe`, `mountNomographBench`, `mountCalibrationRing`, `computeVectorError`)
- Domain calibration / physics gates: `critics/craft-timing-critic.md` and/or `critics/discovery-physics-critic.md` (when embedding custom mathematical models)
- Cold cross-model beauty gate: `critics/interactive-beauty-critic.md` (**PASS `≥ 95/100` + `0` Hard Vetoes**)

---

## 1. Primitive Selection Guide & Cross-Domain Patterns

Choose the exact primitive via `spatialBench.benchMode` (or direct ESM import):

| `benchMode` | Export | Core Mechanism | Cross-Domain Instructional Patterns |
|---|---|---|---|
| **`"floorplan"`** *(default)* | `mountSpatialFloorplan` | Draggable 2D plan objects (`objects[]`) + `computeGeometry(state)` rays/cones ↔ live visual monitor (`renderResult`) + quiet `missions[]` | **Room acoustics** (speaker & absorber placement → early-reflection clarity), **passive-solar daylighting** (window/baffle geometry → illuminance map), **stage/gallery lighting** (emitter/glare cone avoidance), **UX spatial hierarchy** (focal weight & sightline flow), **antenna/sensor coverage**. |
| **`"sample-probe"`** | `mountSampleProbe` | Draggable reticle (`Arrow` + pointer) sampling linearized pixel luminance or a custom `sampleField(u, v)` + toggleable `4–8` band false-color quantization + manual-vs-auto calibration offset | **Clinical imaging / radiology** (tissue attenuation & Hounsfield windowing), **thermal & satellite remote sensing** (surface temperature probing + false-color isotherms), **structural stress maps** (FEA von Mises sampling), **materials reflectance calibration**. |
| **`"nomograph"`** | `mountNomographBench` | Draggable 2D `(x, y)` operating point on a coupled 2-variable chart with iso-response reference curve → live response curve + nominal/warning outcome badge | **Thermodynamics & process chemistry** (temperature vs. duration Arrhenius/Q₁₀ kinetics), **structural load envelopes** (axial load vs. bending moment P–M interaction), **pharmacology** (dose vs. interval therapeutic window), **circuit bias design** (voltage vs. current safe operating area). |
| **`"calibration-ring"`** | `mountCalibrationRing` | Clickable N-patch perturbation grid (`patches[]`) + axis sliders + live vector error readout via `computeVectorError(current, target, { tolerance })` | **Clinical & laboratory instrument calibration** (3-axis bridge/spectrometer zeroing), **audio parametric EQ matching** (low/mid/high trim convergence), **industrial color/coating matching** (L*a*b* or CMY delta minimization), **control-loop PID tuning**. |

---

## 2. Declarative `spec.json` & Programmatic Extension Patterns

### 2A. `benchMode: "floorplan"` (`mountSpatialFloorplan`)
- **Left Pane (`--ls-surface-plate`):** Engraved 2D SVG plan with `.ls-dm-handle` draggable nodes (`minX/maxX/minY/maxY`, `toggleable: true` for optional baffles/flags/shields) and computed geometry rays/cones returned by `computeGeometry(state)`.
- **Right Pane (`--ls-surface-stage`):** Live visual outcome monitor (`renderResult(monitorEl, state, geom)`) paired with unboxed telemetry readouts (`LS-C5`) and top-bar quiet missions (`missions[]`).

```json
{
  "type": "spatial-bench",
  "layout": "bleed-diagram",
  "title": "Position an acoustic absorber to suppress first-order sidewall flutter",
  "spatialBench": {
    "benchMode": "floorplan",
    "plateNo": "PLATE · LS-I8 · ACOUSTIC PLAN",
    "monitorTitle": "Listener Impulse Response",
    "objects": [
      { "id": "emitter", "label": "Monitor", "x": 150, "y": 260 },
      { "id": "baffle", "label": "Absorber", "x": 360, "y": 190, "toggleable": true }
    ]
  }
}
```

### 2B. `benchMode: "sample-probe"` (`mountSampleProbe`)
- Supports either a real plate (`imageSrc`, automatically linearized from sRGB via `srgbByteToLinear` with CORS-safe canvas handling) OR a pure procedural `sampleField(u, v) => [0..1]` scalar field.
- Keyboard accessible (`Arrow` keys step reticle inside `[data-pr-frame]` with `stopPropagation()`), toggleable `4–8` band false-color quantization overlay (`bands`), and live manual calibration offset slider (`offsetMin` / `offsetMax` / `offsetStep`).

```json
{
  "type": "spatial-bench",
  "layout": "bleed-diagram",
  "title": "Probe roof-envelope heat loss and isolate thermal bridges with false color",
  "spatialBench": {
    "benchMode": "sample-probe",
    "plateNo": "PLATE · LS-I8 · THERMAL PROBE",
    "imageSrc": "/assets/lessons/thermo-05/facade-thermogram.webp",
    "unit": "°C",
    "bands": 8,
    "offsetMin": -4,
    "offsetMax": 4,
    "offsetStep": 0.5,
    "initialX": 0.45,
    "initialY": 0.52
  }
}
```

### 2C. `benchMode: "nomograph"` (`mountNomographBench`)
- Drag the 2D operating handle directly on the nomograph (`xAxis`, `yAxis`) or step with `Arrow` keys. Custom domain evaluators (`evaluate({ x, y })`) return `{ curvePts, metrics, outcomeLabel, outcomeState: "ok" | "warn" | "neutral" }` to drive the live right-hand response curve and nominal/alert badge.

```json
{
  "type": "spatial-bench",
  "layout": "bleed-diagram",
  "title": "Balance curing temperature and soak time along the iso-strength curve",
  "spatialBench": {
    "benchMode": "nomograph",
    "plateNo": "PLATE · LS-I8 · CURE NOMOGRAPH",
    "xAxis": { "label": "Cure Temp", "unit": "°C", "min": 15, "max": 65, "initial": 25 },
    "yAxis": { "label": "Soak Time", "unit": "h", "min": 2, "max": 24, "initial": 12 }
  }
}
```

### 2D. `benchMode: "calibration-ring"` (`mountCalibrationRing`)
- Click any perturbation patch (`patches[]`) to step the live state vector toward a hidden or specified target (`axes[]`, `target`, `tolerance`), watching exact Euclidean, Manhattan, and RMSE vector error (`computeVectorError`) drop into tolerance.

```json
{
  "type": "spatial-bench",
  "layout": "bleed-diagram",
  "title": "Zero a three-band acoustic EQ filter using perturbation ring patches",
  "spatialBench": {
    "benchMode": "calibration-ring",
    "plateNo": "PLATE · LS-I8 · CALIBRATION RING",
    "tolerance": 6.0,
    "patchStep": 10,
    "axes": [
      { "id": "low", "label": "Low Shelf (120 Hz)", "min": 0, "max": 100, "step": 5, "initial": 20, "target": 60 },
      { "id": "mid", "label": "Mid Peak (1 kHz)", "min": 0, "max": 100, "step": 5, "initial": 25, "target": 45 },
      { "id": "high", "label": "High Shelf (8 kHz)", "min": 0, "max": 100, "step": 5, "initial": 15, "target": 55 }
    ]
  }
}
```

---

## 3. Visual Craft, `DESIGN.md` & Lifecycle Rules

- **Surface Pairing (`LS-F1`):** Pair light `--ls-surface-plate` analytical plans/nomographs with dark `--ls-surface-stage` monitors/probes strictly through CSS custom properties so switching between `editorial-monograph`, `blueprint-technical`, `clean-studio`, or a custom `DESIGN.md` works with zero CSS hacks (`R-SYS-17`).
- **Companion Direct Manipulation (`R-INT-06`):** Floorplan objects, probe reticles, and nomograph operating points MUST be directly draggable via `getScreenCTM().inverse()` (or normalized frame bounds) with full `Arrow` key parity — never force learners to manipulate a spatial point exclusively through detached sliders.
- **Honest Visual Feedback (`R-FACT-04`, `R-VIS-02`):** Custom `renderResult` monitors must reflect real computed physical quantities (falloff, angle, occlusion, attenuation) rather than decorative animations or cartoon iconography.
- **Explicit Cleanup (`R-INT-01`):** Every primitive returns `{ el, getState, reset, destroy }` (plus `setState` where applicable) and aborts all event listeners cleanly in `destroy()`.

---

## 4. Mandatory Critic Sign-Off Gate

1. **Domain / Math Check (`craft-timing-critic.md` or `discovery-physics-critic.md`):** Independently verify custom `computeGeometry`, `sampleField`, `evaluate`, and `computeVectorError` tolerance bands against `R-FACT-04` and keyboard/pointer parity.
2. **Cold Cross-Model Beauty Gate (`critics/interactive-beauty-critic.md`):** Inspect 2× DPI screenshots across initial, mid-drag/probed, false-color/target-matched, tablet (`768×1024`), and mobile (`390×844`) states against the active project's `DESIGN.md` (**`≥ 95/100` + `0` Hard Vetoes**).
