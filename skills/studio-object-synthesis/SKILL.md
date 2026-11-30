---
name: studio-object-synthesis
description: Synthesize museum-clean, fit-for-purpose studio specimen and artifact photographs from 2-4 real multi-angle reference photographs using packages/scripts/assets/studio-object.mjs. Matches backdrops automatically to active DESIGN.md surfaces (--ls-surface-stage or --ls-surface-plate), writes studio-reconstruction provenance JSON (R-IMG-02, R-IMG-04), and enforces mandatory studio-object-critic verification.
---

# Lesson Studio · Multi-Reference Studio Object Synthesis (`studio-object-synthesis`)

Physical instruments, historical artifacts, biological/geological specimens, lab apparatus, and mechanical assemblies are frequently photographed inside crowded museum glass cases with reflections, harsh flash, placards, or awkward angles. Use this skill to synthesize a **clean, reference-grounded studio specimen plate** matched to your active `DESIGN.md` surface without hallucinating geometry (`R-PL3-04`).

## Binding References
- Active project `DESIGN.md` (`--ls-surface-stage`, `--ls-surface-plate`, `design-contract.json`)
- `docs/IMAGE_PROMPTING_GUIDE.md` (§5 Multi-Reference Studio Object Synthesis) and `docs/RULES.md` (`R-IMG-02`, `R-IMG-04`, `R-IMG-05`, `R-PL3-04`)
- CLI engine: `packages/scripts/assets/studio-object.mjs`
- Mandatory QA gate: `critics/studio-object-critic.md` (**PASS required, `0` Blockers/Majors**)

> **When NOT to Use This Skill:** If an uncropped, glare-free commercial-safe archival or museum studio photograph already exists in open archives, use `open-archive-media-sourcing` instead (`R-PED-07`). Never fabricate fictional historical artifacts or disguise a synthesis as a documentary primary source (`R-IMG-04`).

---

## 1. Mandatory 4-Step Synthesis Workflow

### Step 1 · Gather & Inspect `2–4` Real Multi-Angle References
- Source **`2–4` clear real reference photographs** of the exact physical object from distinct angles (front three-quarter, side profile, rear/top detail) via `open-archive-media-sourcing` (Smithsonian NMAH/NMNH, Rijksmuseum, Met, Wikimedia Commons with verified upstream museum, NASA, Wellcome).
- Open **every** reference image with `read_file` before generating. Inventory exact physical features that MUST remain faithful: overall aspect ratios, fasteners, graduated markings, scale dials, material patina, wood/metal/ceramic texture, and base geometry.

### Step 2 · Match Backdrop to the Active `DESIGN.md` Surface
Read the active project's `DESIGN.md` (or compiled `design-contract.json`) and select the matching studio sweep via `--bg`:
- **`--bg stage` (Default for `LS-V6` Interactive Plates & `LS-V7` 360° Turntables):** Seamless matte sweep matched to `--ls-surface-stage` (default charcoal `#111110` / `#141311`).
- **`--bg plate` (For light-ground diagrams `LS-D*` & engraved specimen callouts):** Seamless matte sweep matched to `--ls-surface-plate` (e.g., warm rag `#F4EFE4`, drafting white, or stone depending on the active theme pack).
- **`--bg <hex>`:** Explicit hex color pulled directly from your custom `DESIGN.md` token table when mounting on a specialized theme surface.

### Step 3 · Run `studio-object.mjs` Passing All References Together
```bash
node packages/scripts/assets/studio-object.mjs brass-sextant \
  "Museum studio specimen of an 18th-century brass marine sextant with curved ebony-inlaid arc, vernier index arm, shaded horizon mirrors, and turned mahogany handle, centered in crisp three-quarter front view with 18% perimeter breathing room" \
  --ref scratch/refs/sextant-front.jpg \
  --ref scratch/refs/sextant-side.jpg \
  --ref scratch/refs/sextant-detail.jpg \
  --bg stage \
  --aspect 4:3
```

**Prompt & Visual Discipline:**
- Describe **exact verified geometry and materials** from the references; explicitly forbid display cases, glass reflections, museum placards, stanchions, watermarks, or invented modern logos/lettering.
- Specify **calibrated natural studio lighting**: soft directional key light from upper-left, controlled specular roll-off on polished metal/glass, subtle grounded contact shadow directly beneath the object, zero neon rim light or plastic CGI gloss.
- Preserve **`15–20%` quiet perimeter margin** around extremities so the plate displays cleanly `object-fit: contain` (`R-IMG-05`) and can double as a 360° turntable hero (`object-360-turntable`).

### Step 4 · Emit `"studio-reconstruction"` Provenance & Pass `studio-object-critic`
1. **Companion Provenance JSON (`R-IMG-02`, `R-IMG-04`):** `studio-object.mjs` saves `<slug>.webp` alongside `<slug>.json` recording:
   - `"kind": "studio-reconstruction"`
   - `references[]` (every source URL / local file path + upstream museum credit)
   - `model`, `prompt`, `aspect`, `dimensions`, `backdropToken`, `verifiedAt`
2. **Transparent Learner Disclosure (`R-IMG-04`):** On `plate.back` (or specimen caption), credit the underlying real specimen/institution and state transparently that the plate is a *reference-grounded studio reconstruction*.
3. **Side-by-Side Visual Gate (`critics/studio-object-critic.md`):** Open the synthesized `.webp` **side-by-side against all `2–4` real reference photographs** using `read_file` and grade strictly with `critics/studio-object-critic.md`:
   - Zero hallucinated controls, extra dials, warped symmetry, or melted engravings.
   - Accurate material patina, proportions, and silhouette fidelity across reference angles.
   - Clean uniform backdrop matching active `DESIGN.md`, truthful contact shadow, zero glass glare or artifacting.
   - **PASS with `0` Blockers/Majors** required before committing to a lesson or feeding into `object-360-turntable`.
