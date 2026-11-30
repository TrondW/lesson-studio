---
name: object-360-turntable
description: Turn a verified clean studio hero plate and multi-angle reference views of a physical artifact, specimen, or instrument into a seamless 360-degree turntable MP4 (first == last frame via Gemini Omni 1.2 Flash + ffmpeg -g 1 all-intra faststart + 8-angle QA contact strip) using packages/scripts/assets/object-360.mjs, paired with LS-V7 mountObject360 and mandatory object-360-critic verification.
---

# Lesson Studio · Seamless 360° Object Turntable (`object-360-turntable`)

Use this skill whenever learners benefit from inspecting a physical artifact, scientific instrument, anatomical/geological specimen, or architectural scale model from **every side (`0° → 360°`)** and no procedural 3D asset exists in `config.extensions.sceneProvider` (`R-PL3-04`). The pipeline generates a seamless loopable turntable video via **Gemini Omni 1.2 Flash (`gemini-omni-1.2-flash`)**, re-encodes it all-intra (`-g 1`) for instantaneous 60 fps pointer scrubbing, and mounts it directly inside **`LS-V7` (`mountObject360`)**.

## Binding References
- Active project `DESIGN.md` (`--ls-surface-stage` / `--ls-surface-plate` backdrop matching)
- `docs/IMAGE_PROMPTING_GUIDE.md` (§6 Seamless 360° Turntables) and `docs/RULES.md` (`R-IMG-02`, `R-IMG-04`, `R-IMG-05`, `R-INT-01`, `R-PL3-04`)
- Prerequisite hero workflow: `skills/studio-object-synthesis/SKILL.md`
- CLI engine: `packages/scripts/assets/object-360.mjs`
- Viewer runtime: `packages/slide-kit/viewers-kit.js` (`mountObject360`, component ID `LS-V7`)
- Mandatory QA gate: `critics/object-360-critic.md` (**PASS required, `0` Blockers/Majors**)

---

## 1. Mandatory 5-Step 360° Turntable Pipeline

### Step 1 · Start from a Verified Clean Studio Hero (`studio-object-synthesis`)
- Produce (or source) a clean, centered studio hero plate (`--hero`) on a **perfectly uniform matte backdrop** matched to your active `DESIGN.md` surface (`--ls-surface-stage`, e.g., `#111110` / `#141311`, or `--ls-surface-plate` for light-ground specimens).
- Ensure **`15–20%` perimeter margin** around the object so protruding handles, dials, wings, or appendages never clip against the frame edge during a full `360°` revolution.
- Keep **`2–3` real side/rear reference views (`--ref`)** so Gemini Omni preserves accurate back and side geometry rather than inventing unseen faces.

### Step 2 · Generate Seamless `first == last` 360° Rotation (`object-360.mjs`)
```bash
node packages/scripts/assets/object-360.mjs brass-sextant \
  --hero assets/lessons/nav-02/brass-sextant.webp \
  --ref scratch/refs/sextant-side.jpg \
  --ref scratch/refs/sextant-rear.jpg \
  --desc "18th-century brass marine sextant with curved arc, vernier index arm, and mahogany handle" \
  --bg "#111110"
```
- **Exact Loop Closure:** `object-360.mjs` passes `--hero` as **both `--first-frame` AND `--last-frame`** alongside up to 3 multi-angle `--ref` images at `8 s` duration (`720p` or `1080p`), locking exact `0° ↔ 360°` continuity.
- **Mandatory Motion Prompt Constraints (built into `object-360.mjs`):**
  - Single continuous unbroken studio shot; zero scene cuts, zero camera pan, zero zoom, zero hands entering frame.
  - Locked tripod camera; ONLY the object revolves smoothly at constant angular velocity through one exact `360°` clockwise turntable revolution around its vertical center axis, returning seamlessly to the exact starting pose on the final frame.
  - Constant soft calibrated studio lighting and flat uniform matte backdrop matching `--bg`; silent (audio stripped).

### Step 3 · All-Intra (`-g 1`) Faststart Encode & 8-Angle QA Contact Strip
Interactive pointer drag-to-rotate requires zero decode seek lag across every desktop and mobile browser. `object-360.mjs` automatically re-encodes the raw Omni output to scrub-instant all-intra H.264:
```bash
ffmpeg -y -i raw_omni.mp4 -an \
  -c:v libx264 -pix_fmt yuv420p \
  -g 1 -keyint_min 1 -crf 21 -movflags +faststart \
  <slug>-360.mp4
```
- `-g 1 -keyint_min 1` makes **every frame an independent keyframe**, enabling smooth 60 fps drag scrubbing in `LS-V7` with zero inter-frame stutter.
- Automatically extracts an **8-angle verification contact strip** (`0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°`) into `scratch/object-360/<slug>/strip.jpg` and writes companion provenance JSON (`<slug>-360.json`) recording `"kind": "studio-reconstruction"`, hero/ref sources, ffmpeg flags, and model metadata (`R-IMG-02`, `R-IMG-04`).

### Step 4 · Mount in `spec.json` via `LS-V7` (`mountObject360`)
Attach the `object360` block to any `media` / `plate-focus` slide (or pass a `frames[]` multi-angle still ring if using captured stills):

```json
{
  "type": "media",
  "layout": "plate-focus",
  "title": "Inspect how the index mirror and vernier arc align on a marine sextant",
  "object360": {
    "videoSrc": "/assets/lessons/nav-02/brass-sextant-360.mp4",
    "poster": "/assets/lessons/nav-02/brass-sextant.webp",
    "alt": "360-degree studio turntable of an 18th-century brass marine sextant on matte charcoal ground",
    "back": {
      "title": "Hadley-pattern Brass Marine Sextant (360° Studio Reconstruction)",
      "maker": "After Jesse Ramsden",
      "date": "ca. 1785",
      "medium": "Reference-grounded 360° turntable reconstruction from museum views",
      "archive": "National Maritime Museum reference set",
      "license": "CC0 reference basis · Studio reconstruction",
      "description": "Drag horizontally or press Left/Right arrows to inspect the index mirror, horizon glass, and vernier arc from all sides."
    }
  }
}
```
- **Interaction & Accessibility (`LS-V7`):** Learners drag horizontally across the object (`360°` seamless wrap), scrub the calibrated `0°–360°` slider, step with `←`/`→` keys (`stopPropagation()` protects slide nav), toggle `Auto-Spin` (paused by default under `prefers-reduced-motion: reduce`), or flip `i` for provenance (`×` closes cleanly). `destroy()` releases all listeners and pauses playback on slide exit (`R-INT-01`).

### Step 5 · Mandatory `object-360-critic` Gate
Open the **8-angle QA contact strip** (`scratch/object-360/<slug>/strip.jpg`) alongside the hero/reference photos using `read_file`, test live scrubbing in the player, and grade with **`critics/object-360-critic.md`**:
- Constant angular velocity through one clean `360°` revolution (no reversal, wobble, or stall).
- Zero geometry melting, floating parts, or rear-face hallucinations compared against `--ref` photos.
- Uniform flicker-free backdrop matching active `DESIGN.md` surface and seamless `0° ↔ 360°` loop seam.
- Verified `-g 1` all-intra encode and `0` Blockers/Majors before shipping.
