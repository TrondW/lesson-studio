# Lesson Studio · Slide Layouts & Responsive Stage Architecture

> **Design System:** [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) · **Component Catalog:** [`COMPONENT_GUIDE.md`](./COMPONENT_GUIDE.md) · **Lesson Template:** [`LESSON_TEMPLATE.md`](./LESSON_TEMPLATE.md) · **Rules:** [`RULES.md`](./RULES.md) (`R-SYS-01`–`R-SYS-04`, `R-SYS-11`, `R-SYS-21`–`R-SYS-23`)

Choose each slide's layout strictly for its instructional content—never by habit or arbitrary quota (`R-SYS-11`). Every layout renders inside the fluid `container-type: size` 16:9 stage of `packages/player/` (`#plStage`) and scales via `cqi`/`cqb` container-query units rather than `transform: scale()`.

---

## 1. Layout Decision Order (Stop at the First "Yes")

| Priority | When This Describes the Slide | Canonical `layout` | Visual Structure & Required Attachments |
|---|---|---|---|
| **1** | **Cover slide (Slide 1)?** | `full-bleed` (`type: "cover"`) | Edge-to-edge hero visual with subtle gradient scrim, lesson code, plain-English title, and `≤2` short intro paragraphs. Zero repeated Hub outcomes and zero `"Begin Lesson →"` CTA fluff (`R-TPL-01`). |
| **2** | **Summary slide (Final slide)?** | `field-card` (`type: "summary"`) | Visually distinct dark-stage Summary card (`--ls-surface-stage`), zero eyebrows, zero multi-column gimmicks, zero `"Up next"`, up to 10 direct plain-English `bullets[]`, and ONE bottom-right **`Finish Lesson →`** button routing to locked `/quiz` (`R-PL3-05`). |
| **3** | **Full-stage interactive technical diagram or slide lab (`LS-D1`–`LS-D8`, `LS-I1`–`LS-I9`)?** | `bleed-diagram` | Diagram or lab fills the 16:9 stage edge-to-edge on its `DESIGN.md` plate substrate. Title and orthogonal controls integrate inside the plate header/footer (`showRebate: false`, `dedupeControls: true`, zero external `<h2>`). Include a `pauseForExperiment` narration cue (`R-DIAG-IMG-01`, `R-SYS-21`). |
| **4** | **Curated YouTube screening clip (`LS-A2`) or full-stage local video (`LS-A3`)?** | `full-bleed` (`type: "video-screening"`) | Click-to-load poster facade with `overview` + `watchFor[]` briefing, one-click `Play Key Moments` auto-skip across transcript-verified `segments[]`, and `Play Full Film` (`R-PL3-03`, `R-SYS-20`). |
| **5** | **Primary uncropped archival plate, specimen, or 360° turntable (`LS-V6` / `LS-V7`)?** | `plate-focus` | Generous uncropped visual (`object-fit: contain` on `--ls-surface-stage` mount, ~60–65% width) alongside top-aligned assertion heading and concise copy (`20–70` words; deeper context in `narration` + `Notes`). Supports `4×`/`8×` loupe, lightbox zoom, `i`-flip archival back (`×` close), and verified click-only sparkles (`R-IMG-05`, `R-IMG-06`). |
| **6** | **Balanced two-zone split: structured explanation paired with an equation machine (`LS-M3`), coupled balance (`LS-M7`), comparison scrubber (`LS-V3`), or compact interactive widget?** | `split` | Asymmetric 2-column grid (`~42%` prose column + `≥40 px` gutter + `~54%` visual/interactive column). Text starts cleanly at the top baseline (`R-SYS-02`, `R-SYS-03`). |
| **7** | **Live 3D scene (`LS-D9` via `extensions.sceneProvider`) or continuous apparatus bench paired directly beside prose & live readouts?** | `beside` | Prose + unboxed telemetry readouts (`LS-C5`) beside the live viewport; enforces One-Number-Once (`R-SYS-09`) and pins any secondary inset to a fixed non-overlapping corner on desktop (`R-SYS-08`). |
| **8** | **Wide 2:1+ scientific chart (`LS-CH1`–`LS-CH6`), wide schematic, or horizontal multi-stage sequence (`LS-D8`)?** | `wide-plate` | Full-width top heading + brief lead above a wide frameless chart/plate so axis ticks stay `≥12 px` (`R-SYS-05`) and collapsible `<details><table>` data tables fit inside `#plStage` with `0 px` clipping (`R-SYS-01`). |
| **9** | **Focused knowledge check (`LS-Q1`–`LS-Q3`), lookup table (`LS-T1`), or 2-case parallel comparison (`LS-D7`)?** | `split` or centered `check` / `table` / `compare` | Single clean column (`≤640 px` centered) for checks and lookup tables; strict 2-column parallel comparison ONLY when both columns present identical metrics in identical order (`R-SYS-03`, `R-TPL-09`). |

---

## 2. Responsive Breakpoints & Container-Query Architecture

The Player shell (`packages/player/lesson-player.css`) separates **viewport breakpoints** (outer navigation chrome) from **container queries** (inner 16:9 slide geometry):

| Viewport Width | Player Chrome Behavior | Stage & Slide Geometry |
|---|---|---|
| **Large Desktop (`≥1440 px`, e.g., `1600×900`, `2560×1440`)** | Persistent collapsible thumbnail rail (`[` toggle + seam drag), `48px` top bar, `40px` bottom dock, centered 16:9 stage over `--ls-surface-stage-mat`. | `container-type: size` on `#plStage`. Typography, cards, and margins scale smoothly via `clamp(min, Xcqi, max)` (`max ≤ 2.5× min`, WCAG 1.4.4). Zero internal scroll (`R-SYS-01`). |
| **Compact Laptop (`1025–1439 px`, e.g., `1280×720`)** | Thumbnail rail defaults collapsed or narrow (`144–168px`); `Notes` opens as a `360px` overlay drawer without shrinking the 16:9 stage. | Full 16:9 aspect preserved; all type remains `≥12 px`; zero clipping or overlap. |
| **Portrait & Small Tablet (`721–1024 px`, e.g., `768×1024`)** | Thumbnail rail converts dynamically via `matchMedia('(max-width: 1024px)')` into a modal overlay drawer (`role="dialog"`, backdrop dismiss, `Esc` close). | 16:9 stage maximizes available width cleanly without clipping 2-column `plate-focus` / `split` zones. |
| **Mobile Phone (`≤720 px`, e.g., `390×844`)** | `100dvh` shell; `40px` bottom dock wraps into a clean 2-row touch layout (`≥32px` targets); `Notes` opens as a bottom sheet. | 16:9 container unlocks into a clean vertical single-column stack (visual first or heading-then-visual per layout) with natural page scroll; `LS-D9` insets dock into a dedicated top horizontal strip (`R-SYS-08`, `R-SYS-22`). |

---

## 3. Zero-Scroll Desktop Rule (`R-SYS-01`)

On desktop and tablet (`>720 px`), a 16:9 slide is a **single visual frame**, never a miniature scrollable webpage:

1. **No vertical overflow inside `#plStage`:** Every heading, paragraph, plate, chart, control bar, and expanded chart data table must fit inside the 16:9 frame (`scrollHeight <= clientHeight`) without clipping into the `40px` bottom dock.
2. **Word budget:** Keep visible slide text well under `200` words (`20–70` words ideal on narrated `plate-focus` slides). Move historical context, extended derivations, and bibliography into the slide-up **`Notes`** drawer (`slide.notes` and `slide.sources`).
3. **Frameless Spatial Economy (`R-SYS-21`):** Never wrap an already-bordered `LS-D*` diagram or `LS-CH*` chart inside an outer card border with wasted margins, never repeat an external `<h2>` above a `bleed-diagram`, and never render duplicate sliders beneath on-plate direct-manipulation handles (`dedupeControls: true`).

---

## 4. Composable Concept Attachments

Concept slides (`type: "concept"`) compose cleanly by declaring orthogonal attachments in `spec.json` rather than inventing one-off bespoke HTML layouts:

| Attachment Key on `slide` | Rendered Component | Allowed Layouts | Composition Rules |
|---|---|---|---|
| `plate` | `LS-V6` Interactive Plate (loupe, zoom, `i`-flip, sparkles) | `plate-focus`, `split` | `object-fit: contain`; zero hover tooltip text on sparkles; verified coordinates (`R-IMG-06`). |
| `object360` | `LS-V7` 360° Turntable | `plate-focus` | All-intra MP4 or 8-angle studio ring + `i`-flip archival back (`R-PL3-04`). |
| `beforeAfter` | `LS-V3` Before/After Scrubber | `plate-focus`, `split` | Tactile handle mounted directly on the vertical dividing line (`R-SYS-21`). |
| `diagram` | `LS-D1`–`LS-D8` Engraved Plate | `bleed-diagram`, `wide-plate`, `split` | Driven by `diagrams/controls.js`; companion `.ls-dm-handle` for spatial variables (`R-INT-06`). |
| `chart` | `LS-CH1`–`LS-CH6` Scientific Chart | `wide-plate`, `bleed-diagram`, `split` | 3-channel series encoding + collapsible semantic `<details><table>` (`R-SYS-19`). |
| `formula` | `LS-M1` KaTeX Formula Plate | `split`, `wide-plate` | Max 1 primary formula per slide (`R-SYS-09`); complete `"where"` glossary (`R-WRT-08`). |
| `table` | `LS-T1` Container-Query Table | `table`, `split` | `3–8` rows, `tabular-nums`, collapses to cards `<560px` container width. |
| `sharedScenePreset` | `LS-D9` Optional 3D Provider | `beside` | Delegated to `config.extensions.sceneProvider`; zero core Three.js coupling. |
| `cues[]` | Narration Cue Sync | Any | Syncs audio timestamps with `sparkle`, `diagramState`, or `pauseForExperiment` (`LS-N2`). |
| `notes` / `sources` | `LS-M4` Notes & Sources Drawer | Any | Trigger stays hidden if both are empty; never holds prerequisite concepts needed to pass `/quiz`. |

---

## 5. Non-Negotiable Spatial Guardrails

- **Zero decorative eyebrows (`R-PL3-02`, `R-SYS-23`):** Never place breadcrumb or category kickers above slide headings.
- **Standardized top baseline (`R-SYS-02`):** Primary slide headings align to the exact same top coordinate across consecutive concept slides.
- **Single-column prose (`R-SYS-03`):** Never split continuous prose into two columns; reserve 2-column prose strictly for parallel side-by-side comparisons (`compare`), and maintain `≥40 px` separation between prose and figures.
- **Zero cropping (`R-IMG-05`):** Archival, scientific, and documentary plates always display uncropped (`object-fit: contain`).
- **One idea per slide (`R-TPL-09`, `R-PED-06`):** If a slide requires two independent figures or two distinct claims, split it into two consecutive slides.
