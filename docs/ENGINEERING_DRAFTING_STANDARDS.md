# Lesson Studio · Engineering Drafting & Technical Drawing Standards

> **Visual Craft Companion:** [`DIAGRAM_AESTHETIC_GUIDE.md`](./DIAGRAM_AESTHETIC_GUIDE.md) · **Component Runtime:** `packages/slide-kit/diagrams/draft.js`, `packages/slide-kit/diagrams/controls.js`, `packages/slide-kit/direct-manip.js`
>
> Synthesized from ISO 128, ASME Y14.2, NASA SSRI *Engineering Working Drawing Basics*, and MIT OCW 2.007 *Design Handbook: Engineering Drawing and Sketching*, adapted for interactive SVG plates across all Lesson Studio themes.

---

## 1. Alphabet of Lines & 3-Grade Weight Hierarchy (ISO 128 / ASME Y14.2)

Never author a technical diagram with uniform `1 px` digital strokes. Separate visual hierarchy into three disciplined pen grades (paired with a `0.55 px` calibration grid tier when millimeter/log grids are shown):

| Grade | SVG Stroke Width | Line Style | Used For |
|---|---:|---|---|
| **Heavy (`HB`)** | `1.7–2.2 px` | Continuous solid (or heavy chain for cutting planes) | Outer plate frame, primary visible object contours, active data curves, principal datum planes. |
| **Medium (`H`)** | `1.1–1.4 px` | Continuous solid or medium dash | Secondary structural edges, internal walls, force/wave/flow vectors, secondary comparison curves, open L-frame chart axes. |
| **Light (`2H`)** | `0.5–0.8 px` | Continuous thin, long-short-long chain (`9 3 1.5 3`), or short dash | Construction lines, dimension shafts, extension lines, leader lines, symmetry centerlines, `45°` section hatching, hidden edges. |

**Precedence of Coincident Lines:** When two lines occupy the same coordinate path, render in strict priority order:
`Visible outline (HB)` > `Hidden line (2H dashed)` > `Centerline (2H chain)` > `Construction line`.

---

## 2. Dimensioning & Extension-Line Rules

1. **Extension-Line Gap & Overshoot:** Extension (witness) lines **never** touch the measured object edge. Leave a clean **`2–3 px` air gap** from the feature contour and extend **`4–5 px` past** the dimension arrowhead (`d.dimH()` / `d.dimV()`).
2. **Outside the Part:** Place dimensions cleanly outside the object silhouette whenever geometry allows; never crowd measurements inside dense mechanical or anatomical interiors.
3. **Nested Spacing Hierarchy:** Place shorter detail dimensions closest to the feature and longer overall dimensions farther outside so **dimension lines never cross extension lines**.
4. **Chain Alignment & Zero Duplication:** Align sequential detail dimensions along one continuous baseline, and never dimension the same quantity twice (enforcing One-Number-Once, `R-SYS-09`).
5. **Slender 3:1 Arrowheads:** Draw closed, filled arrowheads at an exact **3:1 length-to-width ratio** (`9 px × 3 px`, `d.arrowHead()`), meeting extension lines cleanly without overshooting.
6. **Circles vs. Arcs:** Dimension full circular features by **diameter (`Ø`)** and partial curves or fillets by **radius (`R`)**.

---

## 3. Leader Lines & Callout Placement

1. **Sloped Diagonal + Horizontal Shoulder:** Leader lines MUST slope at **`30°`, `45°`, or `60°`** from horizontal (never purely horizontal or vertical diagonals) and terminate in a **short horizontal shoulder (`12–18 px`)** aligned to the callout text baseline (`d.leader()`).
2. **Proper Terminators:**
   - Pointing to an **edge, axis, or line** → slender 3:1 filled arrowhead.
   - Pointing to an **interior surface or region** → small open or filled draftsman circle (`r = 2.5 px`).
3. **Zero Crossings:** Leaders never cross other leaders, dimension shafts, or unrelated contours.
4. **Halo Knockout & Line Clearance:** Whenever a label sits near hatching, vectors, or grid lines, apply `paint-order: stroke; stroke: <plate-ground>; stroke-width: 5px` AND maintain `≥11 px` perpendicular offset so no glyph straddles a line (`R-SYS-04`).

---

## 4. Section Views & Material Cross-Hatching

1. **`45°` Thin Hatching:** Cut solids use thin (`0.55–0.8 px`) parallel lines at `45°`, with spacing scaled to part area (`5–6 px` for narrow walls, `8–10 px` for broad sections).
2. **Adjacent Parts Alternate:** Wherever two cut assemblies touch (e.g., steel flange against bronze bushing, or upper bedrock stratum against lower fault block), **reverse the hatch angle (`+45°` vs. `−45°`)** or switch pattern density so parts separate unmistakably.
3. **Omit Hidden Lines in Sections:** Do not clutter cross-hatched interiors with hidden dashed lines unless a single hidden feature is essential to the teaching claim.
4. **Centerlines on All Circular/Cylindrical Features:** Every bore, shaft, pipe, pivot pin, and symmetrical axis carries a `0.7 px` long-short-long chain centerline (`stroke-dasharray="9 3 1.5 3"`) extending `4–6 px` beyond the part boundary.

---

## 5. Sheet Framing, Margin Notes & Scale Bars

1. **Double-Rule Hatch Frame (`frameBorder()`):** Outer heavy border (`1.75 px`), inner light border (`0.65 px`, `6–12 px` inset) filled with fine 45° diagonal hatching and mitered corner squares. **Never** print `A B C / 1 2 3 4` alphanumeric letters inside the border (`R-DIAG-IMG-01`).
2. **Zero Bottom-Right Cartouche Boxes (`R-SYS-14`):** Never draw bottom-right title-block boxes or invented institutional stamps. Place plate ID, figure title, and live telemetry cleanly in the top header band and integrated rebate bar.
3. **Numbered Technical Notes (Lower-Left):** When tolerance notes or boundary assumptions are required, anchor them cleanly in the lower-left quiet margin numbered downward.
4. **Honest Graphic Scale Bar (Lower-Right):** For true-scale elevations, floorplans, or cross-sections, render an alternating dark/light graphic scale bar (`d.scaleBar()`) matching the exact pixel-to-unit ratio of the drawing. If a diagram is schematic rather than true-scale, omit the scale bar and note `Not to scale` in the top header.

---

## 6. Direct Manipulation & Unified Instrument Controls (`R-INT-06`)

An interactive technical plate is a **calibrated physical instrument**, never a static graphic bolted onto unrelated form controls:

1. **Direct-Manipulation Handles (`packages/slide-kit/direct-manip.js`, `.ls-dm-handle`):**
   - Every spatially visible controlled variable on the plate (load point, pivot angle, operating point, emitter position, cut plane, threshold boundary) MUST be draggable **directly on the SVG plate** in 60 fps two-way sync with any precision slider below.
   - **Standardized Handle Anatomy:**
     - Invisible generous hit target (`r = 22 px`, `≥44×44 px` touch target).
     - Subtle dashed calibration aura (`r = 11.5 px` idle → `16.5 px` on hover/drag).
     - Directional micro-chevrons (`◄ ►` horizontal/rotational, `▲ ▼` vertical) showing the permitted degree of freedom.
     - Machined collar (`r = 6.2 px` → `8 px` active) with a crisp `2.2 px` center pip in the semantic accent ink.
     - Engraved micro-tooltip (`DRAG · LOAD x = 2.4 m`) fading in only on `:hover` or `.is-dragging` (zero clutter at rest).
   - **Pointer Capture & Keyboard Parity (`R-INT-03`):** Attach pointer capture to the stable SVG/stage host (never to replaced inner nodes) so 60 fps redraws never drop a drag; map pointer coordinates through `getScreenCTM().inverse()`; expose `tabindex="0"` and `role="slider"` with `Arrow`/`Home`/`End` calling `preventDefault()` + `stopPropagation()` so Player slide navigation is never hijacked.
2. **Unified Substrate-Matched Instrument Rack:**
   - The plate header, SVG drawing, control rack, and optional stacked KaTeX formula footer share the active substrate tokens (`rag`, `blueprint`, or `nocturne`) separated by a `3 px double` hairline.
   - Style continuous inputs as calibrated **vernier scales** (`LS-C2`) and discrete steps as tactile **detent chips** (`LS-C3`).

---

## 7. Proportional Scale Integrity & Scale-Break Discipline

Scale dishonesty (for instance, drawing a `12 m` bridge pier at waist height beside a `1.8 m` technician) breaks spatial intuition and misleads learners about real physical proportions.

1. **Single-Scale Ground Consistency:** Every object resting on one unbroken ground plane or axis MUST share the same physical scale (`px/m` or `px/mm`). Never draw miniature trees, buildings, people, or apparatus on an unbroken true-scale elevation.
2. **Explicit ASME Scale-Break Lines (`//`):** Whenever a plate bridges two incompatible spatial scales (e.g., a `2 m` test bench and a `500 m` transmission tower, or a `10 mm` beam notch and a `6 m` span), draw an **explicit ASME zig-zag break line** along the axis/ground separating the true-scale near zone from the compressed far zone.
3. **Honest Scale Bars:** Every printed scale bar must match the exact pixel-per-unit ratio of the zone it measures (`ELEVATION SCALE (1.0 m)` = exact `pxPerMeter` in SVG user units).
