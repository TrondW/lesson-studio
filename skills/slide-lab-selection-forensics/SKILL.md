---
name: slide-lab-selection-forensics
description: Build sequential visual triage sheets (LS-I5 16-Item Visual Triage & Expert-Diff Sheet via triage-sheet-kit.js) and N-channel visual reverse-engineering boards with post-submit SVG proof overlays (LS-I6 Visual Forensics via visual-forensics-kit.js). Enforces zero pre-submit proof leaks, organic markup, 8x loupe inspection, full keyboard shortcuts, active DESIGN.md theming, and mandatory craft-timing-critic + cold cross-model interactive-beauty-critic sign-off (>=95/100).
---

# Lesson Studio · Visual Triage Sheet & N-Channel Forensics Labs (`LS-I5` & `LS-I6`)

Use this skill for **rapid comparative discrimination, quality-control triage, and multi-channel visual reverse-engineering** — training learners to defend selections and deduce hidden physical or historical parameters strictly from visible plate evidence.

## Binding References
- Active project `DESIGN.md` (`@layer ls.theme`, `--ls-*` tokens) and `docs/RULES.md` (`R-IMG-02`, `R-IMG-05`, `R-INT-01`, `R-PED-07`, `R-TPL-11`, `R-VIS-02`)
- Runtime modules:
  - `packages/slide-kit/labs/triage-sheet-kit.js` (`mountTriageSheet`, `scoreTriageMarks`)
  - `packages/slide-kit/labs/visual-forensics-kit.js` (`mountVisualForensics`, `scoreForensicsSubmission`)
- Domain & calibration gate: `critics/craft-timing-critic.md`
- Cold cross-model beauty gate: `critics/interactive-beauty-critic.md` (**PASS `≥ 95/100` + `0` Hard Vetoes**)

---

## 1. Archetype `LS-I5` · 16-Item Visual Triage & Expert-Diff Sheet (`type: "triage-sheet"`)

**Pedagogical Distinction from `LS-I4` (`curation-wall`):** `LS-I4` sequences `4–6` finished exhibits into a narrative progression; **`LS-I5` trains raw proof-sheet triage** — inspecting a sequential grid of `12–16` candidates (pathology fields, manufacturing inspection tiles, video burst cuts, archival print states, UI iteration snapshots) to isolate `1–2` primary keepers and systematically reject flawed frames.

### Built-In Instrument Capabilities (`triage-sheet-kit.js`)
- **Configurable Dark-Stage Proof Grid:** `gridCols` (`2..6`, default `4` for `4×4` 16-item sheets) with numbered specimen headers (`framePrefix`, e.g., `SPEC`, `CUT`, `SLIDE`, `LOT`) and uncropped `object-fit: contain` cells (`R-IMG-05`).
- **Three Precision Tools + Keyboard Shortcuts:**
  - **Inspect (`8× Loupe`):** Live magnified circular hover loupe with crosshair reticle + click-to-open full-plate `<dialog>` lightbox modal (`Space` / loupe button).
  - **Mark Keeper (`○`, key `K`):** Organic turbulence-filtered wax circle overlay (`maxKeepers`, default `2`).
  - **Mark Reject (`×`, key `R`):** Organic wax cross-slash dimming rejected specimens (`minRejects`, default `3`).
  - Full `Arrow` key grid traversal (`stopPropagation()` protects player navigation).
- **Master Key Expert-Diff & Side-by-Side Ledger (`scoreTriageMarks`):** Submitting reveals the **Overlay Both / Master Key / Your Marks** layer switcher plus a deterministic 100-point breakdown (`55 pts` Keeper Selection + `35 pts` Reject Discipline + `10 pts` Editorial Restraint) and cell-by-cell diagnostic notes (`tag`, `note`).

### Declarative `spec.json` Schema (`LS-I5`, `specKey: "triage"`)

```json
{
  "type": "triage-sheet",
  "layout": "bleed-diagram",
  "title": "Triage 16 weld cross-sections to isolate the sound reference and reject defects",
  "triage": {
    "plateNo": "LS-I5 · TRIAGE SHEET",
    "gridCols": 4,
    "framePrefix": "WELD",
    "seriesLabel": "16-Coupon TIG Weld Macro-Etch Series",
    "maxKeepers": 2,
    "minRejects": 4,
    "prompt": "Inspect all 16 macro-etched weld coupons with the 8x loupe. Circle up to 2 sound full-penetration keepers (K), slash at least 4 defective coupons (R), then compare against the Master Key.",
    "back": {
      "maker": "Materials Testing Archive",
      "date": "2024",
      "archive": "Open Engineering Specimens",
      "license": "CC BY 4.0",
      "description": "Sequential amperage and travel-speed weld test coupons sectioned at mid-bead."
    },
    "items": [
      { "id": "w-01", "code": "WELD 01", "src": "/assets/lessons/mat-04/weld-01.webp", "role": "reject", "tag": "Lack of fusion", "note": "Unmelted root gap visible under 8x loupe along lower joint seam." },
      { "id": "w-07", "code": "WELD 07", "src": "/assets/lessons/mat-04/weld-07.webp", "role": "keeper", "tag": "Primary keeper", "note": "Full root penetration, uniform heat-affected zone, zero porosity or undercut." },
      { "id": "w-08", "code": "WELD 08", "src": "/assets/lessons/mat-04/weld-08.webp", "role": "keeper-alt", "tag": "Alternate keeper", "note": "Clean penetration with slight crown asymmetry acceptable within tolerance." }
    ]
  }
}
```

---

## 2. Archetype `LS-I6` · N-Channel Visual Forensics + Post-Submit Proof Overlays (`type: "visual-forensics"`)

Synthesizes multiple domain concepts on a single deductive workbench (`visual-forensics-kit.js`), supporting two modes:

1. **`mode: "channels"` (Default — Switchable Plates × N Deduction Channels):**
   - Learner inspects `1–4` switchable high-resolution plates (`plates[]`) and deduces **N arbitrary domain channels** (`channels[]`, e.g., *Structural System*, *Era / Dating*, *Material Process*, *Failure Mechanism*, *Load Direction*) using hairline segmented chips or dropdown selects.
   - **Zero Pre-Submit Spoiler Rule (`R-TPL-11`):** Proof overlays remain 100% locked and absent from the plate until the learner commits and submits all channels.
   - **Post-Submit SVG Proof Overlays (`overlays[]`):** Filing a deduction unlocks interactive toggleable SVG proof layers drawn directly over the uncropped plate across **5 built-in geometric primitives**:
     - `vector`: directional arrow `(x1, y1) → (x2, y2)` with halo contrast stroke
     - `line`: full-span or point-to-point datum / horizon / strike line with end ticks
     - `bracket`: linked comparison pair `(p1, p2)` with dashed leader
     - `pin`: target reticle `(cx, cy, r)` with crosshairs and callout leader
     - `zone`: shaded inspection rectangle `(x, y, width, height)` or polygon `points`
2. **`mode: "exhibits"` (Multi-Exhibit Light-Table Comparison Board):**
   - Displays `3–4` evidence exhibits side by side (each with native `<dialog closedby="any">` full-plate inspection modal) and asks the learner to match each exhibit to its governing physical cause or classification before unlocking diagnostic explanations and proof overlays.

### Declarative `spec.json` Schema (`LS-I6`, `specKey: "forensics"`)

```json
{
  "type": "visual-forensics",
  "layout": "bleed-diagram",
  "title": "Reverse-engineer the geological history of this folded sedimentary outcrop",
  "forensics": {
    "mode": "channels",
    "plateNo": "PLATE · LS-I6 · OUTCROP FORENSICS",
    "prompt": "Deduce all four geological parameters strictly from visible bedding, cleavage, and cross-cutting evidence on the plate, then submit to unlock the structural proof overlays.",
    "plates": [
      {
        "id": "outcrop-a",
        "title": "Plate A · Coastal Syncline",
        "src": "/assets/lessons/geo-08/coastal-syncline.webp",
        "alt": "Stratified coastal sandstone and shale cliff face with folded layers and a cross-cutting dike",
        "viewW": 640,
        "viewH": 400,
        "channels": [
          {
            "id": "fold-type",
            "label": "Primary Fold Geometry",
            "clue": "Trace the dip direction of both limbs relative to the hinge trough.",
            "correctId": "syncline",
            "options": [
              { "id": "anticline", "label": "Anticline (limbs dip away)" },
              { "id": "syncline", "label": "Syncline (limbs dip inward)", "right": true },
              { "id": "monocline", "label": "Monocline step" }
            ],
            "why": "Both limbs dip inward toward the central hinge axis, placing the youngest beds in the core."
          },
          {
            "id": "relative-age",
            "label": "Cross-Cutting Event Order",
            "clue": "Check whether the dark igneous intrusion bends with the strata or cuts cleanly across them.",
            "correctId": "dike-youngest",
            "options": [
              { "id": "dike-oldest", "label": "Intrusion predates folding" },
              { "id": "dike-youngest", "label": "Intrusion postdates folding", "right": true }
            ],
            "why": "The planar dike slices undeformed across folded beds, proving intrusion occurred after tectonic compression."
          }
        ],
        "overlays": [
          { "id": "fold-type", "type": "line", "label": "Hinge axis", "x1": 318, "y1": 52, "x2": 322, "y2": 360 },
          { "id": "fold-type", "type": "vector", "label": "Inward limb dip", "x1": 160, "y1": 140, "x2": 265, "y2": 235 },
          { "id": "relative-age", "type": "zone", "label": "Cross-cutting dike", "x": 420, "y": 70, "width": 56, "height": 270 }
        ]
      }
    ]
  }
}
```

---

## 3. Hard Craft & Lifecycle Rules
- **Verify Every Coordinate Visually:** Overlay SVG coordinates (`viewW × viewH`) and `LS-I5` specimen role notes MUST match the actual pixels of the shipped plate — inspect rendered screenshots via `read_file` to verify every arrow, line, bracket, pin, and zone lands dead-on its visible target (`R-IMG-04`).
- **Visible Archival Provenance (`R-IMG-02`, `R-IMG-07`):** Always populate `back` / `credit` so learners see maker, date, archive, and license directly on the bench.
- **Explicit Cleanup (`R-INT-01`):** Both `mountTriageSheet` and `mountVisualForensics` close open `<dialog>` modals and abort all listeners in `destroy()`.

---

## 4. Mandatory Dual-Critic Sign-Off Gate

Every `LS-I5` and `LS-I6` build MUST pass BOTH critics before release:
1. **`craft-timing-critic`** (`critics/craft-timing-critic.md`) — verifies deterministic scoring (`scoreTriageMarks`, `scoreForensicsSubmission`), zero pre-submit proof leaks (`R-TPL-11`), pixel-accurate overlay registration, loupe/keyboard accessibility, and `destroy()` cleanup.
2. **`interactive-beauty-critic`** (`critics/interactive-beauty-critic.md`) — **cold cross-model visual audit** of 2× DPI screenshots across initial, active marking/deduction, post-submit proof-overlay/expert-diff, lightbox modal, tablet (`768×1024`), and mobile (`390×844`) states (**`≥ 95/100` + `0` Hard Vetoes**).
