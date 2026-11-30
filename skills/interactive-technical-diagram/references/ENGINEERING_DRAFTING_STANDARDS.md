# Lesson Studio · Engineering Drafting & Technical Drawing Standards

> Synthesized from **ISO 128**, **ASME Y14.2**, **NASA SSRI / MENG 204** (*Engineering Working Drawing Basics*), and **MIT OCW 2.007** (*Design Handbook: Engineering Drawing and Sketching*), adapted for Lesson Studio's interactive SVG plates (`packages/slide-kit/diagrams/{draft,controls}.js` + `packages/slide-kit/direct-manip.js`) across all `DESIGN.md` themes.

---

## 1. Alphabet of Lines & 4-Tier Weight Hierarchy (ISO 128 / ASME Y14.2)

Never author a technical diagram with uniform `1 px` digital strokes. Separate visual hierarchy into calibrated ruling-pen grades (at native `viewBox="0 0 820 H"`–`1080 × 540`):

| Grade | SVG Stroke Width | Line Style | Used For |
|---|---:|---|---|
| **Heavy (`HB` · Tier 1)** | `1.7–2.2 px` | Continuous solid (or heavy chain for cutting planes) | Outer plate frame, primary visible object contours, active data curves, principal datum planes. |
| **Medium (`H` · Tier 2)** | `1.1–1.4 px` | Continuous solid or medium dash | Secondary structural edges, internal walls, force/wave/flow vectors, secondary curves, open L-frame chart axes. |
| **Light (`2H` · Tier 3)** | `0.55–0.8 px` | Continuous thin, long-short-long chain (`9 3 1.5 3`), or short dash | Construction lines, dimension shafts, extension (witness) lines, callout leaders, symmetry centerlines (`0.7 px`), `45°` section hatching, hidden edges. |
| **Calibration Grid (Tier 4)** | `0.55 px` (`6–11%` opacity) | Continuous fine hairline | Subtle millimeter or logarithmic reference grid sitting strictly behind geometry and curves. |

**Precedence of Coincident Lines:** When two lines share a coordinate path, render strictly in priority order:
`Visible outline (HB)` > `Hidden line (2H dashed)` > `Centerline (2H chain)` > `Construction line`.

---

## 2. Dimensioning & Extension-Line Rules

1. **Extension-Line Air Gap & Overshoot:** Extension (witness) lines **never** touch the measured feature outline. Leave a crisp **`2–3 px` air gap** from the object edge and extend **`4–5 px` past** the dimension arrowhead (`d.dimH()` / `d.dimV()`).
2. **Outside the Feature Silhouette:** Place dimensions cleanly outside the part outline whenever geometry permits; never crowd numerals inside dense mechanical, structural, or anatomical interiors.
3. **Nested Spacing Hierarchy:** Place shorter detail dimensions closest to the object and longer overall dimensions farther outside so **dimension lines never cross extension lines**.
4. **Chain Alignment & One-Number-Once (`R-SYS-09`):** Align sequential detail dimensions along a single continuous baseline, and never dimension the exact same quantity twice across the drawing and live telemetry readout.
5. **Slender 3:1 Arrowheads (`d.arrowHead()`):** Use closed filled dart arrowheads at a **3:1 length-to-width ratio** (`9 px × 3 px`), touching extension lines cleanly without overshooting.
6. **Circles vs. Arcs:** Dimension full circular bores/features by **diameter (`Ø`)** and partial arcs or fillets by **radius (`R`)**.

---

## 3. Leader Lines & Callout Placement

1. **Sloped Diagonal + Horizontal Shoulder (`d.leader()`):** Leader lines MUST slope at **`30°`, `45°`, or `60°`** from horizontal (avoid purely horizontal or vertical diagonals) and terminate in a **short horizontal shoulder (`12–18 px`)** aligned cleanly to the callout text baseline.
2. **Proper Terminators:**
   - Pointing to an **edge, axis, or contour** → slender 3:1 filled arrowhead.
   - Pointing to an **interior surface or material zone** → small open or filled draftsman circle (`r = 2.5 px`).
3. **Zero Crossings:** Leaders never cross other leaders, dimension shafts, or unrelated object contours.
4. **Ground-Halo Knockout & Line Clearance (`R-SYS-04`):** Whenever a label sits near hatching, grid lines, or vectors, apply a `4.2–5 px` plate-ground halo (`paint-order: stroke; stroke: <plate-bg>`) AND keep `≥11 px` perpendicular clearance so no glyph ever straddles a line.

---

## 4. Section Views & Material Cross-Hatching

1. **`45°` Thin Hatching (`d.hatch()`):** Cut solid parts use thin (`0.55–0.8 px`) parallel lines at `45°`, with spacing scaled to part width (`5–6 px` for thin walls, `8–10 px` for broad sections).
2. **Adjacent Parts Alternate:** Wherever two sectioned assemblies touch (e.g., steel flange against bronze sleeve, upper rock stratum against lower fault block, outer pipe wall against inner liner), **reverse the hatch angle (`+45°` vs. `−45°`)** or switch pattern density so parts separate unmistakably.
3. **Omit Hidden Lines in Sections:** Avoid cluttering cross-hatched interiors with hidden dashed lines unless one specific hidden feature is essential to the teaching point.
4. **Centerlines on All Circular/Cylindrical Features (`d.axis()`):** Every bore, shaft, pipe, pivot pin, wave axis, and symmetrical cross-section carries a `0.7 px` long-short-long chain centerline (`stroke-dasharray="9 3 1.5 3"`) extending `4–6 px` past the feature edge.

---

## 5. Sheet Framing, Margin Notes & Scale Bars

1. **Engraved 45° Hatch Double-Rule Frame (`d.folio()`, `R-DIAG-IMG-01`):** Outer heavy border (`1.75 px`), inner light border (`0.65 px`, `6–12 px` inset) filled with fine 45° diagonal hatching and mitered corner squares. **Never** print `A B C / 1 2 3 4` alphanumeric zoning letters in the outer border (they create visual noise and confuse learners).
2. **Zero Bottom-Right Cartouche Boxes (`R-SYS-14`):** Never draw bottom-right drafting title-block boxes or invented institutional stamps. Place plate ID, figure title, and live telemetry cleanly in the top header/rebate band, leaving lower-right open for geometry or a graphic scale bar.
3. **Numbered Technical Notes (Lower-Left):** Anchor brief boundary assumptions or tolerance notes cleanly in the lower-left quiet margin, numbered downward.
4. **Honest Graphic Scale Bar (`d.scaleBar()`):** Include an alternating dark/light graphic scale bar in the lower-right quiet margin for true-scale elevations, floorplans, or cross-sections, matching the exact `px/unit` ratio of the drawing. For schematic (non-scaled) diagrams, omit the scale bar and mark `Not to scale` in the header.

---

## 6. Direct Manipulation & Unified Instrument Controls (`R-INT-06`)

An interactive technical plate is a **calibrated physical instrument**, never a static graphic stapled above disconnected web inputs:

1. **Direct-Manipulation Handles (`packages/slide-kit/direct-manip.js`, `.ls-dm-handle`):**
   - Every spatially visible physical variable on the plate (load position, pivot angle, operating point, emitter/fixture location, cut plane, threshold boundary) MUST be directly draggable ON the SVG plate in 60 fps two-way sync with its companion precision control.
   - **Standardized Handle Anatomy:**
     - Invisible generous hit target (`r = 22 px`, `≥44×44 px` touch target).
     - Subtle dashed calibration aura (`r = 11.5 px` idle → `16.5 px` hover/drag).
     - Directional micro-chevrons (`◄ ►` horizontal/rotational, `▲ ▼` vertical) communicating the degree of freedom.
     - Machined collar (`r = 6.2 px` → `8 px` active) with a crisp `2.2 px` center pip in the semantic accent token.
     - Engraved micro-tooltip (`DRAG · LOAD a = 3.0 m`) fading in only on `:hover`, `:focus-visible`, or `.is-dragging` (zero clutter at rest).
   - **Pointer Capture & Keyboard Parity (`R-INT-03`):** Attach pointer capture to the stable SVG host (never to replaced inner nodes) so 60 fps full-SVG redraws never drop a drag; project pointer coordinates via `getScreenCTM().inverse()`; expose `tabindex="0"` and `role="slider"` with `Arrow`/`Home`/`End` calling `e.preventDefault(); e.stopPropagation()` so Player slide navigation is never hijacked.
2. **Unified Substrate-Matched Instrument Rack (`packages/slide-kit/diagrams/controls.js`):**
   - Top header/rebate, SVG drawing, instrument control rack, and optional KaTeX formula footer share the active `DESIGN.md` substrate (`rag`, `blueprint`, or `nocturne`) separated by a `3 px double` hairline.
   - Continuous inputs render as calibrated **vernier scales** (`LS-C2`); discrete steps render as hairline **detent chips** (`LS-C3`).

---

## 7. Proportional Scale Integrity & Scale-Break Discipline

Scale dishonesty (for example, drawing a `12 m` bridge pier at waist height beside a `1.8 m` technician) corrupts spatial intuition and misleads learners about physical proportions.

1. **Single-Scale Ground Consistency:** Every object standing on one unbroken ground plane or elevation axis MUST share the same `px/unit` physical scale. Never mix miniature trees, buildings, people, or apparatus onto an unbroken true-scale elevation.
2. **Explicit ASME Scale-Break Lines (`//`):** Whenever a plate bridges two incompatible spatial scales (e.g., a `2 m` acoustic test rig and a `30 m` hall wall, or a `10 mm` beam notch and a `6 m` span), draw an **explicit ASME zig-zag break line** along the axis/ground separating the true-scale near zone from the compressed far zone.
3. **Honest Scale Bars:** Every printed scale bar must match the exact pixel-per-unit ratio of the zone it labels (`ELEVATION SCALE (1.0 m)` = exact `pxPerMeter` in SVG user units).
