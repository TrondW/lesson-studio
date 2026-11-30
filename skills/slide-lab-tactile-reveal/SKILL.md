---
name: slide-lab-tactile-reveal
description: Build tactile prediction-gated reveal slides and freehand "You Draw It" prediction canvases (LS-I1 Tactile Mask-Reveal and LS-I2 Prediction Sketch Canvas) using packages/slide-kit/labs/reveal-draw-kit.js. Enforces active DESIGN.md token theming, zero pre-reveal DOM/alt leaks, organic feathered/wax strokes, full keyboard and touch accessibility, explicit destroy() lifecycle cleanup, and mandatory tactile-reveal-critic + cold cross-model interactive-beauty-critic sign-off (>=95/100).
---

# Lesson Studio · Tactile Reveal & Prediction Sketch Lab (`LS-I1` & `LS-I2`)

Use this skill whenever a lesson teaches **prediction before reveal (`P9`)**, **evidence-first visual discovery**, or **productive-failure curve sketching (`P13`)** without writing bespoke canvas code. Both engines live in `packages/slide-kit/labs/reveal-draw-kit.js`, style exclusively via `--ls-*` tokens inside `@layer ls.kit`, and mount declaratively inside both the 16:9 slide player (`packages/player/slide-renderers.js`) and standalone `/homework` pages.

## Binding References
- Active project `DESIGN.md` (compiled to `design-contract.json` & `@layer ls.theme`) and `docs/RULES.md` (`R-TPL-11`, `R-PED-09`, `R-IMG-05`, `R-INT-01`, `R-VIS-02`)
- Runtime module: `packages/slide-kit/labs/reveal-draw-kit.js` (`mountTactileReveal`, `mountDrawPredict`, `computeCurveRmse`, `evaluateRevealCoverage`)
- Domain gate: `critics/tactile-reveal-critic.md`
- Cold cross-model beauty gate: `critics/interactive-beauty-critic.md` (**PASS `≥ 95/100` + `0` Hard Vetoes**)

> **Standalone / Symlink Portability:** Resolve module and critic paths relative to `${LESSON_STUDIO_ROOT}` (or the consuming repo's Lesson Studio install path). Never hardcode project-specific asset origins; route all asset paths through `ctx.assetUrl` / `asset-url.js`.

---

## 1. Archetype `LS-I1` · Tactile Mask-Reveal (`type: "tactile-reveal"`)

Never style a reveal as a cheap metallic scratch-off card or hard-edged square eraser. Choose one of **three tactile surface skins** styled automatically from the active project's `DESIGN.md` tokens:

1. **`skin: "mask-wipe"` (Feathered Rag Cover Wipe):**
   - Archival paper cover textured with organic fiber noise and a blind-ruled hairline border obscures the target visual plate.
   - Learner locks a 1-click **prediction choice** (`predictOptions[]`) first, then brushes across the stage: a soft-feathered multi-lobe wet-edge bloom uncovers the real specimen, scan, diagram, or evidence plate underneath.
2. **`skin: "scratch-plate"` (Translucent Masking Film Peel):**
   - Deep translucent lithographic masking film with ruled register hairlines obscures proof annotations, fault locations, or structural overlays.
   - Dragging peels away the mask cleanly along a feathered edge to uncover the underlying visual proof.
3. **`skin: "evidence-budget"` (Budgeted Clue Hunt):**
   - Opaque matte masking sheet hides a real plate under a **strict area budget** (e.g., `budgetPct: 28` — the learner may uncover at most 28% of the plate).
   - Challenges the learner to uncover `2–3` diagnostic evidence regions (`targets: [{ id, x, y, r, label, why }]`) strategically rather than scribbling everywhere. Verified numbered pins unlock automatically as each target crosses `≥ 45%` uncovered coverage.

### Declarative `spec.json` Schema (`LS-I1`, `specKey: "reveal"`)

```json
{
  "type": "tactile-reveal",
  "layout": "bleed-diagram",
  "title": "Predict where flexural cracking initiates before uncovering the test beam",
  "reveal": {
    "skin": "mask-wipe",
    "surface": "stage",
    "plateNo": "LS-I1 · EVIDENCE PLATE",
    "baseImage": "/assets/lessons/struct-04/rc-beam-flexure.webp",
    "preRevealAlt": "Masked reinforced concrete test beam awaiting prediction and brush reveal",
    "postRevealAlt": "Three-point bending test showing vertical tensile cracks rising from the bottom midspan face",
    "prompt": "A simply supported concrete beam carries a central point load. Predict where vertical tensile cracks open first, then brush away the cover to verify.",
    "predictOptions": [
      {
        "label": "Top midspan compression flange",
        "right": false,
        "why": "Concrete resists compression strongly; peak tension develops on the opposite face."
      },
      {
        "label": "Bottom midspan tension face",
        "right": true,
        "why": "Bending moment peaks at midspan, putting the bottom fibers into maximum tension where unreinforced concrete cracks first."
      },
      {
        "label": "Directly above the two end supports",
        "right": false,
        "why": "Bending moment drops to zero at simple pin supports; shear dominates near supports rather than midspan flexural cracking."
      }
    ],
    "brushRadius": 36,
    "budgetPct": null,
    "targets": [
      {
        "id": "midspan-tension",
        "x": 50,
        "y": 76,
        "r": 12,
        "label": "Midspan tensile crack zone",
        "why": "Vertical cracks propagate upward from the bottom extreme fiber under peak positive bending moment."
      }
    ],
    "revealThresholdPct": 55
  }
}
```

### Hard Craft Rules (`LS-I1`)
- **Zero Pre-Reveal DOM / Alt Leaks (`R-TPL-11`, `R-PED-09`):** Never leak the answer inside `preRevealAlt`, initial captions, `aria-label`, or rendered DOM text before reveal. Always supply distinct neutral `preRevealAlt` and full diagnostic `postRevealAlt`; `mountTactileReveal` swaps `alt` only after reveal.
- **Organic Multi-Lobe Feathering (`R-VIS-02`):** `reveal-draw-kit.js` uses radial soft-alpha dabs with seeded jitter (`hashSeed` + `mulberry32`). Never replace with sharp square `clearRect` blocks.
- **Full Keyboard & Touch Parity (`R-INT-03`):** Canvas supports focusable reticle stepping (`Arrow` keys + `Space`/`Enter` dab, with `preventDefault()` + `stopPropagation()` so player slide arrows are never hijacked) plus explicit `"Reveal Remaining Proof"` button unlocked after committing a prediction or uncovering sufficient area.
- **Zero-Crop Display (`R-IMG-05`):** Underlying image renders strictly `object-fit: contain` on the `--ls-surface-stage` frame.
- **Lifecycle Cleanup (`R-INT-01`):** `mountTactileReveal` binds all listeners via an internal `AbortController` and returns `{ el, getState, reset, reveal, destroy }`. Always call `destroy()` on slide exit.

---

## 2. Archetype `LS-I2` · "You Draw It" Prediction Sketch Canvas (`type: "draw-predict"`)

Brings productive-failure prediction sketching into Lesson Studio using textured wax-pencil strokes over either an **engraved coordinate plot** (`mode: "curve"`) or an **uncropped reference image** (`mode: "overlay"`):

- **`mode: "curve"`:** Renders engraved open L-frame axes on `--ls-surface-plate` with exact domain tick marks (e.g., frequency vs. attenuation, dosage vs. response, price vs. quantity, strain vs. stress), optional `anchorStart`, and lets learners drag freehand across 120 X-bins (or step keyboard stations) to sketch their predicted function. Clicking **Compare to Truth** animates the monotone PCHIP reference curve (`buildPchipEvaluator`) in `--ls-accent-compare-*` with residual shading, deterministic RMSE (`computeCurveRmse`), and diagnostic misconception feedback.
- **`mode: "overlay"`:** Mounts an uncropped archival or scientific plate on `--ls-surface-stage`; the learner sketches geometric constructions (fault trace, horizon line, flow boundary, anatomical contour, reflection plane) before clicking **Compare to Truth** to reveal verified SVG `truthGeometry[]`.

### Declarative `spec.json` Schema (`LS-I2`, `specKey: "drawPredict"`)

```json
{
  "type": "draw-predict",
  "layout": "bleed-diagram",
  "title": "Sketch how pipe head loss scales as flow velocity doubles",
  "drawPredict": {
    "mode": "curve",
    "plateNo": "LS-I2 · PREDICTION PLATE",
    "xLabel": "Mean Flow Velocity (m/s)",
    "yLabel": "Frictional Head Loss (m)",
    "yUnit": "m",
    "xTicks": ["0", "0.5", "1.0", "1.5", "2.0", "2.5", "3.0"],
    "yRange": [0, 18],
    "anchorStart": [0, 0],
    "prompt": "Many students expect doubling pipe velocity to double friction loss. Sketch your predicted head-loss curve from 0 to 3.0 m/s, then compare against the Darcy-Weisbach curve.",
    "truthPoints": [
      [0.0, 0.0],
      [0.167, 0.5],
      [0.333, 2.0],
      [0.5, 4.5],
      [0.667, 8.0],
      [0.833, 12.5],
      [1.0, 18.0]
    ],
    "truthLabel": "Darcy-Weisbach turbulent head loss (h_f proportional to v^2)",
    "peakNote": "Turbulent head loss scales with velocity squared: tripling velocity from 1 to 3 m/s multiplies head loss by 9x (2 m to 18 m).",
    "tolerance": 2.4
  }
}
```

### Hard Craft Rules (`LS-I2`)
- **Textured Sketch Stroke & Theme Fidelity:** Stroke colors read from `--ls-accent-primary` / `--ls-semantic-no-stage` and truth curves from `--ls-accent-compare-paper` / `--ls-accent-compare-stage` so any consuming project's `DESIGN.md` skins the canvas cleanly with WCAG AA contrast (`R-SYS-16`).
- **Computed Analytical Truth (`R-FACT-04`):** `truthPoints` MUST be computed from the exact mathematical law or verified published dataset — never hand-eyeballed. Verify RMSE thresholds using `computeCurveRmse(drawnPoints, truthPoints, { ySpan })`.
- **Keyboard Curve Entry & Reduced Motion:** Support keyboard station stepping across X-bins, honor `prefers-reduced-motion: reduce` (instant truth reveal without animation frames), and show both learner sketch and truth simultaneously after reveal with exact diagnostic explanation of any divergence.

---

## 3. Mandatory Dual-Critic Sign-Off Gate

Every `LS-I1` and `LS-I2` slide or homework MUST pass BOTH critics before release:
1. **`tactile-reveal-critic`** (`critics/tactile-reveal-critic.md`) — verifies zero pre-reveal DOM/alt leaks (`R-TPL-11`), accurate coverage/RMSE math (`evaluateRevealCoverage`, `computeCurveRmse`), keyboard + touch parity, `destroy()` cleanup, and pedagogical alignment (`P9`/`P12`/`P13`).
2. **`interactive-beauty-critic`** (`critics/interactive-beauty-critic.md`) — **cold cross-model visual audit** of 2× DPI screenshots across initial, mid-brush/mid-sketch, revealed, tablet (`768×1024`), and mobile (`390×844`) states against the active project's `DESIGN.md` (**`≥ 95/100` + `0` Hard Vetoes**).
