---
name: slide-lab-discovery-sandbox
description: Build PhET-grade open-discovery simulation sandboxes (LS-I3) using packages/slide-kit/labs/discovery-sandbox-kit.js and registerSandboxPreset(). Enforces all 5 PhET Implicit Scaffolding pillars (direct manipulation without duplicate sliders, toggleable invisible-to-visible layers, calibrated draggable pocket tools, misconception-breaking obstacles, quiet auto-checking discovery missions), active DESIGN.md theming, Level-1 physical accuracy, discovery-physics-critic, discovery-scaffolding-critic, and cold cross-model interactive-beauty-critic (>=95/100).
---

# Lesson Studio · Open-Discovery Simulation Sandbox (`LS-I3`)

Use this skill when a physical, mathematical, biological, economic, or engineering law is best mastered through **open-ended PhET-style direct discovery** rather than a single constrained diagram slider (e.g., standing waves, wave interference, truss equilibrium, RC/RLC circuits, thermal conduction, projectile mechanics, fluid Bernoulli tubes, enzyme kinetics, market equilibrium).

> **Core Distinction from `LS-D1`–`LS-D8` Technical Diagrams:**
> Technical diagrams are *guided plates* answering one visual argument. **`LS-I3` Discovery Sandboxes** are *open interactive benches* where learners manipulate physical apparatus directly on the plate, toggle invisible representations, drag calibrated pocket measuring instruments onto the apparatus, drop in misconception-breaking obstacles, and complete quiet auto-checking discovery missions — all rendered cleanly in the active project's `DESIGN.md` editorial/technical aesthetic (never bright cartoon clip art).

## Binding References
- Active project `DESIGN.md` (`@layer ls.theme`, `--ls-*` tokens) and `docs/RULES.md` (`R-FACT-04`, `R-INT-01`, `R-INT-06`, `R-MATH-01`, `R-SYS-14`–`R-SYS-16`, `R-SYS-21`, `R-VIS-02`)
- Runtime module: `packages/slide-kit/labs/discovery-sandbox-kit.js` (`mountDiscoverySandbox`, `registerSandboxPreset`, `getSandboxPreset`, `listSandboxPresets`, reference preset `'standing-wave-string'` + `solveStandingWaveString`)
- Physics / model gate: `critics/discovery-physics-critic.md` (**100% Level-1 Model Fidelity**)
- Scaffolding gate: `critics/discovery-scaffolding-critic.md` (**Implicit Scaffolding Gate**)
- Cold cross-model beauty gate: `critics/interactive-beauty-critic.md` (**PASS `≥ 95/100` + `0` Hard Vetoes**)

---

## 1. The Five PhET Implicit Scaffolding Pillars

Every `LS-I3` sandbox MUST implement at least **4 of these 5 pillars** (Pillars 1 and 2 are mandatory):

1. **Direct On-Bench Manipulation (`R-INT-06`, Zero Duplicate Sliders `R-SYS-21`):**
   - Primary spatial variables (movable supports, weights, emitters, nodes, walls, boundary probes) live directly on the SVG bench as `.ls-dm-handle` targets (`≥ 44×44 px` touch hit circle, calibration aura, directional chevrons, `getScreenCTM().inverse()` pointer tracking, keyboard `role="slider"` with `Arrow`/`Home`/`End` + `stopPropagation()`).
   - Never duplicate a draggable bench position with an external bottom range slider. Reserve the bottom segmented chip rack (`controls[]`) strictly for discrete categorical properties (mode index `n`, material/gauge, boundary condition, discrete load preset).
2. **Make the Invisible Visible (`layers[]` Toggle Chips):**
   - Provide clean segmented toggle chips exposing hidden physical structure on demand (e.g., `Standing envelope`, `Nodes & antinodes`, `Velocity vectors`, `Traveling wave components`; or force vectors, electric field lines, streamlines, concentration gradients, free-body shear diagrams).
3. **Detachable Calibrated Pocket Measuring Tools (`ruler`, `protractor`, `probe`):**
   - Built-in toolbar toggles detach draggable pocket instruments directly onto the bench, calibrated to the preset's exact `pxPerUnit`, `unitLabel`, and `sampleProbe(pt, state, solved)` callback:
     - **Calibrated Pocket Ruler (`tool-ruler`):** Ticks scaled exactly to `preset.pxPerUnit` and `preset.unitLabel`.
     - **Calibrated Pocket Protractor (`tool-protractor`):** `0°–180°` arc with `15°`/`30°`/`45°` engraved graduations.
     - **Live Pocket Probe Meter (`tool-probe`):** Crosshair reticle + live dark-stage readout box reporting `{ zone, primary, secondary, summary }` computed directly from the solver at the probe's SVG coordinate.
4. **Misconception-Breaking Physical Obstacles (`obstacle`):**
   - Include at least ONE toggleable or draggable physical perturbation engineered to confront a documented learner misconception (`P12`) — for example:
     - *Acoustics:* Movable node-damping finger proving touching an exact node preserves the harmonic (`retention ≈ 100%`) while touching an antinode kills oscillation.
     - *Circuits:* Shunt/open-branch fault switch proving voltage redistribution across series vs. parallel branches.
     - *Fluid Mechanics:* Local constriction collar demonstrating continuity acceleration and static pressure drop simultaneously.
     - *Structures:* Pin-to-roller support release revealing statically determinate vs. unstable mechanisms.
5. **Quiet Self-Checking Discovery Missions (`missions[]`):**
   - A compact top strip holds `2–3` concrete, testable discovery challenges (`{ id, label, insight, check: (state, solved) => boolean }`).
   - Missions auto-verify live from the pure solver output, turning `--ls-semantic-ok-paper` silently and updating the single-line insight bar (`[data-sb-insight]`) — **never** modal popups, sound effects, or arcade confetti.

---

## 2. Registering a Domain Sandbox Preset (`registerSandboxPreset`)

Register domain solvers in your course repo's `extensions.sandboxSolversModule` (configured in `domain.config.json`) without modifying Lesson Studio core:

```js
import { registerSandboxPreset } from 'lesson-studio/packages/slide-kit/labs/discovery-sandbox-kit.js';

export function solveRcCircuit({ resistanceKOhm = 10, capacitanceUf = 100, voltageV = 5, loadFault = false }) {
  const rOhm = resistanceKOhm * 1000;
  const cF = capacitanceUf * 1e-6;
  const tauSec = rOhm * cF;
  const iPeakMa = (voltageV / rOhm) * 1000;
  return { resistanceKOhm, capacitanceUf, voltageV, tauSec, iPeakMa, loadFault };
}

registerSandboxPreset('rc-charging-bench', {
  title: 'RC Charging Time Constant Bench',
  plateNo: 'PLATE · LS-I3 · CIRCUIT BENCH',
  viewBox: { w: 960, h: 430 },
  pxPerUnit: 120,
  unitLabel: 's',
  animated: true,
  defaultState: { resistanceKOhm: 10, capacitanceUf: 100, voltageV: 5, loadFault: false },
  layers: [
    { id: 'voltage-curve', label: 'Capacitor V(t)', defaultOn: true },
    { id: 'current-curve', label: 'Current I(t)', defaultOn: false },
    { id: 'tangent-tau', label: 'Initial slope τ', defaultOn: true },
  ],
  controls: [
    {
      key: 'capacitanceUf',
      label: 'Capacitance C',
      options: [
        { value: 50, label: '50 μF' },
        { value: 100, label: '100 μF' },
        { value: 220, label: '220 μF' },
      ],
    },
  ],
  obstacle: { label: 'Leakage shunt', toggleKey: 'loadFault' },
  missions: [
    {
      id: 'rc-m1',
      label: 'Adjust R and C to reach τ = 2.0 s (±0.15 s)',
      insight: 'Doubling either resistance or capacitance doubles τ = RC, slowing the 63.2% charging landmark identically.',
      check: (_st, sol) => Math.abs(sol.tauSec - 2.0) <= 0.15,
    },
  ],
  solve: solveRcCircuit,
  handles: [/* { id, label, axis, min, max, step, fromPoint, fromKey } */],
  sampleProbe: (pt, state, solved) => ({
    zone: 'PROBE',
    primary: `τ = ${solved.tauSec.toFixed(2)} s`,
    secondary: `I₀ = ${solved.iPeakMa.toFixed(2)} mA`,
    summary: `Time constant ${solved.tauSec.toFixed(2)} seconds`,
  }),
  metrics: (_st, sol) => [
    { label: 'Time constant τ', value: `${sol.tauSec.toFixed(2)} s` },
    { label: 'Peak current I₀', value: `${sol.iPeakMa.toFixed(2)} mA` },
  ],
  renderBench: (state, solved, ctx) => {
    // Return clean SVG markup styled strictly with var(--ls-*) tokens; use ctx.renderDmHandle(...)
    return '';
  },
});
```

### Declarative `spec.json` Slide Mount (`specKey: "sandbox"`)

```json
{
  "type": "discovery-sandbox",
  "layout": "bleed-diagram",
  "title": "Explore how tension, length, and nodes govern standing waves",
  "sandbox": {
    "preset": "standing-wave-string",
    "plateNo": "PLATE · LS-I3 · ACOUSTIC BENCH",
    "initialState": { "lengthM": 0.65, "tensionN": 64, "harmonic": 2 },
    "showRuler": false,
    "showProtractor": false,
    "showProbe": false
  }
}
```

---

## 3. Visual Craft, Performance & Lifecycle Rules

- **Theme Fidelity (`DESIGN.md`):** Use `--ls-surface-plate` for the engraved bench background, `--ls-surface-paper` for the shell, `--ls-diagram-vellum-*` / `--ls-accent-*` for curves and handles, and `--ls-semantic-ok-paper` strictly for completed missions (`R-SYS-10`). Zero raw inline hex overrides in presets.
- **Collision-Free Dynamic Labels (`R-SYS-04`):** Clamp dynamic callouts across the entire drag range (including extremes `min`/`max` and active pocket tools) so SVG text never overlaps handles, walls, or borders.
- **No Bottom-Right Cartouche (`R-SYS-14`):** Plate code and live status live strictly in `.ls-ix-head`.
- **Animation & Lifecycle Hygiene (`R-INT-01`, `R-LAT-04`):** Respect `prefers-reduced-motion: reduce` (start paused automatically), halt `requestAnimationFrame` cleanly when paused or destroyed, and verify `instance.destroy()` releases all `AbortController` listeners and animation frames.

---

## 4. Mandatory Triple-Critic Sign-Off Gate

Every `LS-I3` sandbox MUST pass ALL THREE critics before release:
1. **`discovery-physics-critic`** (`critics/discovery-physics-critic.md`) — independently verifies every formula, unit conversion, sign convention, extreme boundary state, obstacle response, and pocket-tool calibration in Node/Python against `solve(state)` (`R-FACT-04`).
2. **`discovery-scaffolding-critic`** (`critics/discovery-scaffolding-critic.md`) — verifies zero wall-of-text instructions, orthogonal direct manipulation (no duplicate sliders), genuine misconception confrontation, meaningful pocket tools, and accurate live mission verification.
3. **`interactive-beauty-critic`** (`critics/interactive-beauty-critic.md`) — **cold cross-model visual audit** of 2× DPI screenshots across default, obstacle-active, extreme-parameter, pocket-tool-deployed, tablet (`768×1024`), and mobile (`390×844`) states (**`≥ 95/100` + `0` Hard Vetoes**).
