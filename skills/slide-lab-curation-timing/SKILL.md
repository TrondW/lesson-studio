---
name: slide-lab-curation-timing
description: Build hands-on curation sequencing boards (LS-I4 Curation & Sequencing Wall via curation-wall-kit.js) and all-intra (-g 1) reference-video timing capture and spatial scrub-comparator labs (LS-I7 via video-timing-kit.js + packages/scripts/assets/action-video.mjs). Enforces calibrated peakTimeSec post-mortem workflows, 0.5x practice speed, keyboard/touch parity, active DESIGN.md theming, and mandatory craft-timing-critic + cold cross-model interactive-beauty-critic sign-off (>=95/100).
---

# Lesson Studio · Curation Wall & All-Intra Video Timing Labs (`LS-I4` & `LS-I7`)

Use this skill whenever a lesson teaches **editorial selection & sequencing** (`LS-I4`), **real-time observation & decisive timing capture** (`LS-I7a`), or **decoupling spatial viewpoint position from viewport crop/zoom** (`LS-I7b`) — turning abstract criteria into embodied craft decisions.

## Binding References
- Active project `DESIGN.md` (`@layer ls.theme`, `--ls-*` tokens) and `docs/RULES.md` (`R-IMG-02`, `R-IMG-05`, `R-INT-01`, `R-INT-06`, `R-PED-07`, `R-VIS-02`)
- Runtime modules:
  - `packages/slide-kit/labs/curation-wall-kit.js` (`mountCurationWall`, `scoreCurationSequence`)
  - `packages/slide-kit/labs/video-timing-kit.js` (`mountVideoTiming`, `mountVideoScrubCompare`, `scoreTimingCapture`, `computeScrubAndCrop`)
- Reference video generator CLI: `packages/scripts/assets/action-video.mjs`
- Domain & calibration gate: `critics/craft-timing-critic.md`
- Cold cross-model beauty gate: `critics/interactive-beauty-critic.md` (**PASS `≥ 95/100` + `0` Hard Vetoes**)

---

## 1. Archetype `LS-I4` · Curation & Sequencing Board (`type: "curation-wall"`)

Presents `N` candidate exhibits (`8–12` cleared archival plates, diagrams, case-study cards, or specimens) in a dark `--ls-surface-stage` tray below an upper `--ls-surface-plate` numbered **Curation Rail** (`slotCount: 4–6`, clamped `2..8`).

### Core Capabilities (`curation-wall-kit.js`)
- **Select, Reorder & Inspect:** Click or drag candidates onto numbered rail slots (`01`–`0K`); reorder via drag-and-drop or keyboard (`←`/`→` move buttons + focusable slots); open any plate in a full-size `4×/8×` loupe modal with visible archival provenance (`back` metadata).
- **Curatorial Statement:** Optional 1–2 sentence thesis input (`showStatement: true`) articulating the governing criterion of the sequence.
- **Deterministic 100-Point Scoring (`scoreCurationSequence`):** Evaluates four `25 pt` axes — Duplicate Rejection (`duplicateGroup` / `duplicateOf`), Weak/Outlier Elimination (`isDud` / `role: "dud" | "off-theme"`), Opener/Closer Anchoring (`openerWeight` / `closerWeight` / `role: "opener" | "closer"`), and Visual/Structural Rhythm (`weight: "light" | "mid" | "dark"`) — then unlocks one-click **Your Sequence ↔ Master Reference** comparison.
- **Optional `LS-I9` Handoff:** Set `enableAiCrit: true` (or pass `onSubmitForCrit`) to hand the learner's sequence and statement directly into a Virtual Critique Panel.

### Declarative `spec.json` Schema (`LS-I4`, `specKey: "curation"`)

```json
{
  "type": "curation-wall",
  "layout": "bleed-diagram",
  "title": "Curate a 5-plate architectural progression cutting duplicates and outliers",
  "curation": {
    "plateNo": "LS-I4 · CURATION WALL",
    "slotCount": 5,
    "showStatement": true,
    "prompt": "Select and sequence 5 exhibits from the 8 candidates below. Cut the near-duplicate section and off-topic map, anchor your opener and closer, and alternate tonal density.",
    "referenceOrder": ["ex-1", "ex-2", "ex-5", "ex-6", "ex-8"],
    "referenceRationale": "Opens with the full site context, pairs section and empirical curve without duplicating Rev 2, adds a bright material relief plate, and closes cleanly.",
    "items": [
      { "id": "ex-1", "code": "A1", "src": "/assets/lessons/arch-06/site-plan.webp", "title": "Full Site Context Plan", "role": "opener", "weight": "light", "openerWeight": 1.0, "back": { "maker": "Historic American Buildings Survey", "date": "1936", "archive": "Library of Congress", "license": "Public Domain" } },
      { "id": "ex-2", "code": "A2", "src": "/assets/lessons/arch-06/section-rev1.webp", "title": "Longitudinal Section (Full Span)", "role": "body", "weight": "dark", "duplicateGroup": "sec-a" },
      { "id": "ex-3", "code": "A3", "src": "/assets/lessons/arch-06/section-rev2.webp", "title": "Longitudinal Section (Tighter Variant)", "role": "duplicate", "duplicateOf": "ex-2", "weight": "dark", "duplicateGroup": "sec-a" },
      { "id": "ex-4", "code": "A4", "src": "/assets/lessons/arch-06/unlabeled-sketch.webp", "title": "Unscaled Margin Sketch", "role": "dud", "isDud": true, "weight": "mid", "dudReason": "Lacks scale bar and legible structural callouts." }
    ]
  }
}
```

---

## 2. Archetype `LS-I7a` · All-Intra Reference Video Timing Capture (`type: "video-timing"`)

Trains anticipatory timing over a **real locked-off reference video clip** (biomechanics gait peak, musical conducting cue, structural pendulum release, mechanical indexing alignment, fluid vortex shedding, documentary gesture) — **never** a static image slid across a canvas or arcade sprites.

### Mandatory Reference-Guided All-Intra Video Workflow (`action-video.mjs`)
1. **Generate or Ingest Grounded Clip:** Run `packages/scripts/assets/action-video.mjs` with `1–4` cleared reference images (`--ref`), locking single unbroken tripod framing (zero scene cuts, zero unintended zoom/pan) and clean entry → peak → exit loop beats.
2. **All-Intra (`-g 1`) Faststart Encode + 24-Frame QA Contact Strip:** `action-video.mjs` strips audio (`-an`), encodes scrub-instant H.264 (`-g 1 -keyint_min 1 -crf 21 -movflags +faststart`), extracts the calibrated peak poster (`idealFrameSrc`), writes sibling `<slug>.json` provenance (`R-IMG-02`), and generates a timestamped **24-frame QA contact strip**.
3. **Mandatory Frame-by-Frame Calibration:** Visually inspect the 24-frame QA strip via `read_file` to verify rock-solid framing, zero warping/morphing, clean loop endpoints, and measure exact `peakTimeSec` and `toleranceSec` BEFORE wiring `spec.json`.

### Timing Fairness & Post-Mortem Contract (`mountVideoTiming`)
- **Human-Achievable Windows:** Set `toleranceSec` realistically (`0.20–0.45 s` half-width depending on event speed), allow unlimited resets (`P8`), and ship built-in **`0.5× Practice Speed`** (`video.playbackRate = 0.5`) plus `Pause` and `Space` / button capture (`maxCaptures: 3`).
- **Deterministic Post-Mortem (`scoreTimingCapture`):** Captures the exact live video frame onto a `16:9` thumbnail strip (`100` at exact peak, smooth quadratic falloff to `75` at `±toleranceSec`, tiering `peak` / `near` / `miss`, reporting `±ms` and `early` / `on-target` / `late`) alongside one-click **`Show Reference Peak`** (`idealFrameSrc`) comparison.

### Declarative `spec.json` Schema (`LS-I7a`, `specKey: "videoTiming"`)

```json
{
  "type": "video-timing",
  "layout": "bleed-diagram",
  "title": "Capture heel-strike impact at peak vertical ground-reaction loading",
  "videoTiming": {
    "plateNo": "PLATE · LS-I7 · TIMING CAPTURE",
    "videoSrc": "/assets/lessons/bio-05/gait-cycle-intra.mp4",
    "idealFrameSrc": "/assets/lessons/bio-05/gait-cycle-peak.webp",
    "durationSec": 6.0,
    "peakTimeSec": 2.84,
    "toleranceSec": 0.30,
    "maxCaptures": 3,
    "prompt": "Watch one full stride cycle, then press Space or Capture Moment at exact initial heel contact. Toggle 0.5x Practice Speed to train anticipation."
  }
}
```

---

## 3. Archetype `LS-I7b` · Spatial Traversal Scrub & Viewport Crop Comparator (`mode: "scrub-compare"`)

Uses `mountVideoScrubCompare` (`type: "video-timing"`, `videoTiming.mode: "scrub-compare"`) to prove that **changing observer position along a traversal track** alters foreground-to-background perspective geometry while **cropping/zooming the viewport** (`computeScrubAndCrop`) changes only magnification and framing without altering perspective ratios.

- **All-Intra (`-g 1`) Requirement:** Because the `.ls-dm-handle` track handle scrubs `video.currentTime` at 60 fps (`R-INT-06`, `R-LAT-03`), the traversal MP4 MUST be encoded all-intra (`-g 1 -keyint_min 1 -movflags +faststart`).
- **Dual Independent Controls:** Draggable 2D track handle (`posNorm ∈ [0, 1]` mapped across `minPosValue..maxPosValue` + `posUnit`) paired with discrete `zoomLevels[]` chips (e.g., `[1, 1.25, 1.75, 2.5, 3.5]`), side-by-side target mission comparison (`missions[]`), and a toggleable crop-proof box proving identical perspective geometry at matched track stations.

### Declarative `spec.json` Schema (`LS-I7b`, `specKey: "videoTiming"`)

```json
{
  "type": "video-timing",
  "layout": "bleed-diagram",
  "title": "Separate viewpoint distance from viewport magnification along a corridor",
  "videoTiming": {
    "mode": "scrub-compare",
    "plateNo": "PLATE · LS-I7 · SPATIAL SCRUB",
    "videoSrc": "/assets/lessons/arch-03/colonnade-dolly-intra.mp4",
    "trackLabel": "Station distance",
    "zoomLabel": "Viewport crop",
    "minPosValue": 2,
    "maxPosValue": 18,
    "posUnit": "m",
    "timeMinSec": 0.05,
    "timeMaxSec": 5.9,
    "zoomLevels": [1, 1.25, 1.75, 2.5, 3.5],
    "missions": [
      {
        "id": "far-compressed",
        "label": "Mission 1 · Far compressed",
        "brief": "Move to the distant station so column bays compress, then crop tight to match framing.",
        "targetPosNorm": 0.80,
        "targetZoomFactor": 2.5,
        "startPosNorm": 0.15,
        "startZoomFactor": 1.0
      }
    ]
  }
}
```

---

## 4. Mandatory Dual-Critic Sign-Off Gate

Every `LS-I4` and `LS-I7` build MUST pass BOTH critics before release:
1. **`craft-timing-critic`** (`critics/craft-timing-critic.md`) — verifies deterministic scoring (`scoreCurationSequence`, `scoreTimingCapture`, `computeScrubAndCrop`), 24-frame QA strip calibration of `peakTimeSec`, `-g 1` all-intra scrub smoothness, fair timing windows + `0.5×` practice mode, zero-crop framing (`R-IMG-05`), and full keyboard/touch accessibility + `destroy()` cleanup.
2. **`interactive-beauty-critic`** (`critics/interactive-beauty-critic.md`) — **cold cross-model visual audit** of 2× DPI screenshots across initial, active interaction, post-mortem/reference compare, tablet (`768×1024`), and mobile (`390×844`) states (**`≥ 95/100` + `0` Hard Vetoes**).
