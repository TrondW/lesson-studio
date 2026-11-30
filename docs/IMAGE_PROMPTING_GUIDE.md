# Lesson Studio · Media Sourcing, Image Prompting & 360° Asset Guide

> **Asset CLIs:** `packages/scripts/assets/archive-sourcing.mjs` · `packages/scripts/assets/image-gen.mjs` · `packages/scripts/assets/studio-object.mjs` · `packages/scripts/assets/object-360.mjs` · `packages/scripts/assets/action-video.mjs`
> **Binding Rules:** [`RULES.md`](./RULES.md) (`R-IMG-01`–`R-IMG-07`, `R-HIST-01`, `R-VIS-01`, `R-PL3-04`, `R-COP-01`)

Lesson Studio prioritizes **real, commercial-safe archival media and verified visual evidence** over synthetic imagery. Every visual asset entering a lesson follows a deterministic decision tree, obeys the **Zero-Crop Law (`R-IMG-05`)**, and ships with machine-verifiable **provenance JSON (`R-IMG-02`)**.

---

## 1. Asset Decision Tree (Stop at the First Path That Fits)

1. **Can a commercial-safe open-access museum or scientific archive supply a real artifact?** *(Always check first for `KT-2` Perceptual and `KT-4` Critical/Historical lessons, `R-PED-07`)*
   - Search across 9 zero-auth commercial-safe APIs via `packages/scripts/assets/archive-sourcing.mjs`:
     - **Live Open APIs:** Art Institute of Chicago (`artic`), Cleveland Museum of Art (`cleveland`), Getty Open Content (`getty`), Rijksmuseum (`rijks`), Library of Congress (`loc`), Wikimedia Commons (`commons`, with verified upstream institution), Openverse (`openverse`), NASA (`nasa`), Wellcome Collection (`wellcome`).
     - **Quarantine Rule:** Exclude repositories whose scan licensing restricts commercial or educational derivative use (e.g., non-commercial scan terms).
   - Inspect contact sheets, download uncropped masters, and run live canonical diff validation:
     ```bash
     node packages/scripts/assets/archive-sourcing.mjs validate --lesson <ID> --strict --verify-canonical
     ```
   - Enforce the **Anti-Reuse Budget (`R-IMG-07`)**: `0` repeats across slides/widgets within a lesson, `totalUses ≤ 2` across a course, and `0` shared default plates across showcase labs.
2. **Is it a measured spatial relationship, cross-section, force/wave diagram, or quantitative plot?**
   - Build an interactive SVG technical diagram (`LS-D1`–`LS-D8`) or scientific chart (`LS-CH1`–`LS-CH6`). Never prompt an image generator for labeled diagrams, graphs, or equations.
3. **Is an existing archival photo of a physical instrument marred by display-case glare, cluttered walls, or missing angles?**
   - Reconstruct a clean, reference-grounded studio specimen from `2–5` real reference views via `studio-object.mjs` (§5) or a seamless 360° turntable via `object-360.mjs` + `LS-V7` (§6).
4. **Do we need a clean editorial illustration of an apparatus setup or physical comparison unavailable in archives?**
   - Generate via `packages/scripts/assets/image-gen.mjs`, audit every pixel and claimed ratio (§4), disclose transparently as a generated illustration (`R-IMG-04`), and commit `<name>.webp` + `<name>.json`.

---

## 2. The Zero-Crop Law & House Visual Rules (`R-IMG-05`, `R-IMG-06`)

- **Zero-Crop Display:** Historical, scientific, architectural, and documentary plates ALWAYS render with `object-fit: contain` inside matte `--ls-surface-stage` mounts so 100% of the frame—and every detail referenced in narration or sparkles—remains visible.
- **Click-Only Interactive Sparkles (`LS-V6`):** Sparkles show zero hover text (brighten on hover only), open their detail popover on click, and close on second click, outside click, or `Escape`. Flipped archival backs close via a clean square **`×`** button. Every sparkle slide must pass `packages/scripts/eval/verify-sparkles.mjs`.
- **Mandatory House Suffix for Generated Assets (appended automatically by `image-gen.mjs`):**
  ```text
  Documentary studio photograph, natural calibrated lighting, truthful materials and proportions. No brand logos, no watermarks, no maker's marks or unintended lettering except the exact graduated scale numbers requested.
  ```
- **Visual Restraint:** Matte neutral backdrops matching the target surface (`--ls-surface-stage` dark slate or `--ls-surface-plate` warm rag), natural directional light with honest penumbras, zero neon rim-lighting, zero plastic CGI sheen, zero unrequested studio clutter.

---

## 3. Aspect Ratio, Resolution & Framing Matrix

Match `--aspect` and `--size` to the target `LAYOUTS.md` slot so framing stays generous without cropping:

| Target Layout / Component | `--aspect` | `--size` (px width) | Safe-Zone & Framing Guidance |
|---|---|---|---|
| Cover / Opening Full-Width Banner (`full-bleed`) | `21:9` or `16:9` | `1600` | Keep focal subject inside the central/right 65% so edge-left title copy sits cleanly over quiet scrim. |
| Primary Uncropped Plate (`plate-focus`, `LS-V6`) | `4:3`, `3:2`, or `16:9` | `1400–1600` | Preserve original archive aspect ratio; never force-crop an artifact to `16:9`. |
| Annotated Callout Plate (`LS-V4`) | `16:9` or `4:3` | `1600` | Leave quiet negative space around each of the `2–6` target features so pins never obscure details. |
| Square Specimen / Loupe Inspection (`LS-V2`) | `1:1` | `1200–1400` | Crisp edge-to-edge focus plane so `4×`/`8×` loupe magnification reveals real texture, not blur. |
| Before / After Comparison Pair (`LS-V3`) | `4:3` or `16:9` | `1400` | Generate or capture State A first, then derive State B via pixel-locked edit or exact tripod registration so geometry never shifts across the divider. |
| 360° Turntable Hero (`LS-V7`) | `4:3` or `1:1` | `1200` | Centered object with `15–20%` perimeter breathing room so full 360° rotation never clips extremities. |

---

## 4. Six Generalized Shot Archetypes & Pixel-Measurement Audit (`R-IMG-03`)

Every generated prompt uses the same 6-part engineering structure:
`[1. Exact physical subject & config] + [2. Orthogonality & viewing angle] + [3. Exact graduated markings or explicit blankness] + [4. Framing & perimeter margin] + [5. True materials & micro-texture] + [6. Calibrated lighting & backdrop]`

| Archetype | Use Cases Across Domains | Key Prompt Constraint |
|---|---|---|
| **1. Straight-On Graduated Scale Macro** | Vernier calipers, barometer dials, torque wrenches, pH meters, tuning pegs | Perfectly level and perpendicular to scale plane; spell out exact ordered scale numerals left-to-right. |
| **2. Head-On Side-by-Side Comparison Pair** | Two pipe diameters, two timber joinery profiles, two airfoil cross-sections, two crystal habits | Identical plane, camera axis centered between both objects so perspective scale is equal; **requires Pixel-Measurement Audit**. |
| **3. Tabletop Material & Form Study** | Structural load blocks, mineral samples, acoustic resonators, botanical specimens | Natural directional window light on raw linen/slate bench; honest core shadow and bounce. |
| **4. Bench & Laboratory Apparatus Close-Up** | Titration burettes, oscilloscope probes, wind-tunnel models, lathe toolposts | Natural bench lighting, blank unbranded containers, sharp focus on the active mechanism. |
| **5. Field & Environmental Context Plate** | Geological strata outcrops, bridge trusses, watershed hydrology, passive-solar facades | Level horizon, documentary neutral color balance, zero HDR halos, zero tourists or modern signage. |
| **6. Overhead Flat-Lay Specimen Grid** | Leaf venation series, PCB revisions, soil core slices, architectural timber samples | Camera strictly parallel (`90°` nadir) over neutral backlit or matte table; uniform illumination across edges. |

### Physical Pixel-Measurement Audit (`R-IMG-03`)
Whenever lesson text makes a quantitative visual claim (*"the hollow shaft's outer diameter is 1.5× the solid shaft's"*), measure the generated pixels before shipping:
1. Open the asset visually and reject immediately for phantom lettering, garbled numerals, or tilted orthogonal planes.
2. Measure the claimed feature widths across a 25-row median slice in Python/PIL or ImageMagick.
3. Require **`±3%` accuracy** against the stated ratio; if off, apply deterministic calibration or regenerate, and log the raw vs. verified pixel measurements in `<name>.json`.

---

## 5. Multi-Reference Studio Object Synthesis (`studio-object.mjs`)

Use `skills/studio-object-synthesis/SKILL.md` when museum artifacts suffer from glass reflections, stanchions, or distracting cases (`R-PL3-04`):

```bash
node packages/scripts/assets/studio-object.mjs brass-sextant \
  "Museum studio specimen of an 18th-century brass marine sextant..." \
  --ref refs/sextant-front.jpg --ref refs/sextant-side.jpg \
  --bg dark --aspect 4:3
```

- Pass `2–5` verified real reference angles (`--ref`).
- Record `"kind": "studio-reconstruction"` and every reference URL in `<slug>.json`, disclose visibly on `plate.back` (`R-IMG-04`), and pass **`critics/studio-object-critic.md`** side-by-side against the real references.

---

## 6. Seamless 360° Turntables (`object-360.mjs` + `LS-V7`)

Use `skills/object-360-turntable/SKILL.md` when inspecting all sides of an artifact teaches mechanics or structure:

```bash
node packages/scripts/assets/object-360.mjs brass-sextant \
  --hero assets/brass-sextant.webp \
  --ref refs/sextant-side.jpg --ref refs/sextant-rear.jpg \
  --bg "#141311"
```

- Feeds the verified studio hero as both `--first-frame` and `--last-frame` into Gemini Omni 1.2 Flash for seamless `0° → 360°` looping, then re-encodes all-intra (`ffmpeg -g 1 -keyint_min 1 -movflags +faststart`) for instantaneous 60 fps pointer scrubbing in `LS-V7` (`mountObject360`).
- Verify every 360° clip on its auto-generated 8-angle (`0°`–`315°`) QA contact strip using **`critics/object-360-critic.md`**.

---

## 7. Mandatory Provenance JSON Schema (`R-IMG-02`)

Every image in `content/lessons/<ID>/assets/<name>.webp` ships with a sibling `<name>.json`:

```json
{
  "name": "brass-sextant",
  "kind": "archival | generated-illustration | studio-reconstruction",
  "title": "Hadley Octant and Brass Sextant",
  "maker": "Jesse Ramsden",
  "date": "ca. 1785",
  "archive": "National Maritime Museum / Wikimedia Commons (upstream verified)",
  "canonicalUrl": "https://collections.example.org/item/12345",
  "license": "CC0 1.0 Public Domain",
  "commercialSafe": true,
  "uncropped": true,
  "aspect": "4:3",
  "dimensions": [1400, 1050],
  "model": null,
  "prompt": null,
  "references": [],
  "measurementAudit": {
    "claimedRatio": null,
    "measuredPx": null,
    "verifiedRatio": null
  },
  "verifiedAt": "2026-11-30"
}
```
