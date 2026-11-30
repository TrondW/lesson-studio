# Lesson Studio · Design System Contract

> **Architecture Overview:** [`ARCHITECTURE.md`](./ARCHITECTURE.md) · **Component Catalog:** [`COMPONENT_GUIDE.md`](./COMPONENT_GUIDE.md) · **Slide Layouts:** [`LAYOUTS.md`](./LAYOUTS.md) · **Diagrams:** [`DIAGRAM_AESTHETIC_GUIDE.md`](./DIAGRAM_AESTHETIC_GUIDE.md) · **Math & Charts:** [`MATH_CHARTS_GUIDE.md`](./MATH_CHARTS_GUIDE.md) · **Rules Ledger:** [`RULES.md`](./RULES.md)

Lesson Studio ships a **three-surface editorial design architecture** whose visual identity—colors, typography, radii, hairline weights, diagram substrates, and elevation—is **100% customizable from any consuming course repository's `DESIGN.md`**. Universal structural, typographic, contrast, and accessibility invariants remain constant across all themes.

---

## 1. The Three-Surface Rule

Every view, slide, diagram, chart, and interactive lab occupies one of three semantic physical surfaces:

| Surface Role | CSS Token | Default (`editorial-monograph`) | Purpose |
|---|---|---|---|
| **Paper** *(Instructional Canvas)* | `--ls-surface-paper` / `--ls-surface-paper-2` | `#F6F6F3` / `#EAEAE5` | Reading prose, slide copy, headings, formula plates (`LS-M1`–`LS-M3`), reference tables (`LS-T1`), knowledge checks (`LS-Q1`–`LS-Q5`), Lesson Hub, and locked quizzes. |
| **Plate** *(Technical & Analytical Substrate)* | `--ls-surface-plate` / `--ls-surface-plate-edge` | `#F4EFE4` / `#E8E0CC` *(rag)* | Technical diagrams (`LS-D1`–`LS-D8`), scientific charts (`LS-CH1`–`LS-CH6`), and precision interactive benches. Supports three harmonized modes: `rag` *(default)*, `blueprint`, and `nocturne`. |
| **Stage** *(Immersive Frame & Media Mount)* | `--ls-surface-stage` / `--ls-surface-stage-hi` | `#111110` / `#1D1B18` | Outer 16:9 Player shell (`48px` top bar, `#232220` stage mat, thumbnail rail, `40px` bottom dock), uncropped archival media mounts (`LS-V1`–`LS-V7`), video screening viewports (`LS-A2`–`LS-A3`), and low-key interactive labs. |

**Why three surfaces matter:** Separating reading prose (`paper`), precision technical drawings (`plate`), and photographic/media viewports (`stage`) eliminates visual muddiness, gives diagrams and photographs natural figure-ground contrast, and removes the need for heavy drop shadows or nested rounded cards.

---

## 2. CSS Cascade Layer Architecture

Every stylesheet in Lesson Studio participates in a single deterministic cascade order declared at entry:

```css
@layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme;
```

| Layer | Loaded From | Responsibility |
|---|---|---|
| `ls.tokens` | `packages/player/lesson-player.css` / theme base | Fallback `:root` custom property definitions (`--ls-*`). |
| `ls.base` | `packages/slide-kit/interactive-kit.css` | Resets, typography defaults, focus rings, selection, `prefers-reduced-motion`, forced-colors fallbacks. |
| `ls.player` | `packages/player/lesson-player.css` | 16:9 container-query stage, top bar, thumbnail rail, bottom dock, Notes drawer, slide layouts. |
| `ls.kit` | `packages/slide-kit/interactive-kit.css` + scoped diagram/chart styles | All `LS-C*`, `LS-M*`, `LS-D*`, `LS-V*`, `LS-A*`, `LS-Q*`, `LS-T*`, `LS-CH*`, and `LS-I1`–`LS-I9` components. |
| `ls.theme` | Active preset (`packages/themes/<name>/theme.css`) OR compiled `theme.generated.css` from a project's `DESIGN.md` | Overrides `--ls-*` tokens and optional theme hooks cleanly with **zero `!important` declarations** and zero selector specificity wars. |

**CSS Scoping Invariant (`R-SYS-17`):** Diagram and chart plate controls are scoped strictly inside `.ls-folio-plate` so inner `.ls-chip` and `.ls-vernier` styling never leaks onto host page controls.

---

## 3. Complete `--ls-*` Token Contract

All components consume semantic tokens exclusively—raw hex or `rgba()` values are prohibited inside HTML markup and component JS (`R-SYS-07`).

### 3.1 Surfaces, Hairlines & Inks

| Token | Short Alias | Default (`editorial-monograph`) | Role & Contrast Contract |
|---|---|---|---|
| `--ls-surface-paper` | `--ls-paper` | `#F6F6F3` | Primary reading and light slide canvas. |
| `--ls-surface-paper-2` | `--ls-paper-2` | `#EAEAE5` | Recessed formula plates, checks, hover rows. |
| `--ls-surface-plate` | `--ls-plate` | `#F4EFE4` | Default diagram/chart substrate (`rag` / `vellum`). |
| `--ls-surface-plate-edge` | `--ls-plate-edge` | `#E8E0CC` | Plate border mat / quiet margin tint. |
| `--ls-surface-plate-alt` | — | `#172C3D` | Alternate technical blueprint plate ground. |
| `--ls-surface-plate-alt-ink` | — | `#F3EDE0` | Primary ink on alternate blueprint plate (`≥12:1` AA). |
| `--ls-surface-stage` | `--ls-stage` | `#111110` | Outer player shell, media mounts, video frames. |
| `--ls-surface-stage-hi` | `--ls-stage-hi` | `#1D1B18` | Lifted stage bar / active media control tray. |
| `--ls-surface-stage-mat` | `--ls-stage-mat` | `#232220` | Surround mat behind the centered 16:9 stage. |
| `--ls-ink-paper` | `--ls-ink` | `#191816` | Primary text on paper (`≥14:1` AA/AAA; never pure `#000000`). |
| `--ls-ink-paper-2` | `--ls-ink-2` | `#524E46` | Secondary captions and metadata (`≥7:1` AA). |
| `--ls-ink-paper-3` | `--ls-ink-3` | `#645E55` | Tertiary labels (`≥5.5:1` AA; `≥12px` only). |
| `--ls-ink-rule` | `--ls-rule` | `#D2D2CC` | `1px` structural hairline on paper. |
| `--ls-ink-stage` | — | `#ECE6DA` | Primary text on stage (`≥13:1` AA; never pure `#FFFFFF`). |
| `--ls-ink-stage-muted` | — | `#B0A99C` | Secondary text and captions on stage (`≥7:1` AA). |

### 3.2 Semantic Accents, Feedback, Diagram Substrates & Equation Roles

| Token | Short Alias | Default (`editorial-monograph`) | Role & Single-Meaning Rule (`R-SYS-10`) |
|---|---|---|---|
| `--ls-accent-primary` | `--ls-accent` | `#C41E25` | Primary action hover, active selection, critical indicator on paper. |
| `--ls-accent-secondary` | — | `#1E63B0` | Secondary accent / interactive tool border on paper. |
| `--ls-accent-tertiary` | — | `#2F6354` | Tertiary structural accent on paper. |
| `--ls-accent-highlight` | `--ls-highlight` | `#E4A545` | Active border, primary CTA, and telemetry highlight on dark stage. |
| `--ls-accent-compare-paper` | — | `#1E63B0` | Secondary comparison series or case on paper. |
| `--ls-accent-compare-stage` | — | `#8FCAFF` | Secondary comparison series or case on dark stage. |
| `--ls-semantic-ok-paper` / `--ls-semantic-ok-stage` | — | `#1F5E32` / `#7BD389` | Strictly reserved for verified correct answers or matched tolerances—never starting state or visited tabs. |
| `--ls-semantic-no-paper` / `--ls-semantic-no-stage` | — | `#A12328` / `#E47966` | Incorrect answer feedback, miss border pulse, fault alerts. |
| `--ls-diagram-vellum-bg` / `--ls-diagram-vellum-ink` | — | `#F4EFE4` / `#191816` | Default light diagram substrate and ruling-pen ink. |
| `--ls-diagram-vellum-accent` | — | `#8C4A06` | WCAG AA (`≥5:1`) primary diagram text & vector accent on light plate (`R-SYS-16`). |
| `--ls-diagram-vellum-secondary` / `--ls-diagram-vellum-tertiary` | — | `#265675` / `#336355` | Secondary (Prussian slate) and tertiary (mineral sage) diagram series & materials. |
| `--ls-diagram-blueprint-bg` / `--ls-diagram-blueprint-ink` | — | `#172C3D` / `#F3EDE0` | Blueprint substrate ground and warm ivory ink. |
| `--ls-diagram-nocturne-bg` / `--ls-diagram-nocturne-ink` | — | `#151412` / `#ECE6DA` | Nocturne dark substrate ground and silver ink. |
| `--ls-var-a` | — | `#8C4804` | Equation Role A (`[1]`, solid `2px` underline). |
| `--ls-var-b` | — | `#1B4F70` | Equation Role B (`[2]`, dashed `2px` underline). |
| `--ls-var-out` | — | `#A31D22` | Equation Role C output (`[=]`, double bottom rule). |

### 3.3 Typography, Spacing, Geometry & Layout Tokens

| Token Group | Tokens & Default Values |
|---|---|
| **Font Families** | `--ls-font-display`: `"Archivo", "Arial Narrow", system-ui, sans-serif`<br>`--ls-font-body`: `"Literata", Charter, Georgia, serif`<br>`--ls-font-mono`: `ui-monospace, "SF Mono", Menlo, Consolas, monospace`<br>`--ls-font-hand`: `"Permanent Marker", cursive` *(paper marks only)* |
| **Type Floor & Scale** | `--ls-min-font-px: 12px` *(hard floor across HTML & rendered SVG, `R-SYS-05`)*<br>`0.75rem` mono · `0.9375rem` UI · `1.125rem` body · `1.25rem` title · `2.25rem` headline · `3.25rem` display |
| **Spacing Rhythm** | `4px`, `8px`, `12px`, `16px`, `22px`, `28px`, `40px`, `56px`, `72px` |
| **Geometry & Layout** | `--ls-radius-sharp: 2px`, `--ls-radius-control: 2px`, `--ls-hub-shell-px: 1120px`, `--ls-hub-measure-ch: 66ch`, `--ls-stage-aspect: 16 / 9` *(customizable via `DESIGN.md` `geometry` & `layout` blocks)* |
| **Elevation** | Subtle mount contact shadow (`0 16px 34px -24px rgba(17, 17, 16, 0.55)`) for stage mounts resting on paper only; modal elevation (`0 28px 68px rgba(17, 17, 16, 0.52)`) for top-layer `<dialog>` only. |
| **Motion** | Fast hover `0.16s`, slide cross-fade `0.38s`, glide `0.65s`, one-shot mark `1.0s` *(all reduced under `prefers-reduced-motion: reduce`)*. |

---

## 4. Full-System Customization via `DESIGN.md`

Any course repository can override the entire visual identity—without modifying Lesson Studio core files—by authoring a root `DESIGN.md` containing a fenced ```` ```json design-tokens ```` block (partial overrides merge cleanly onto `DEFAULT_DESIGN_TOKENS`) and running the compiler.

### 4.1 `DESIGN.md` Token Block Schema Example

````markdown
```json design-tokens
{
  "themeName": "acoustic-conservatory",
  "version": "1.0.0",
  "surfaces": {
    "paper": "#F8F7F2",
    "paper2": "#ECEAE2",
    "plate": "#F2EEE5",
    "plateEdge": "#E5DFD0",
    "plateAlt": "#162A3C",
    "plateAltInk": "#F3EDE0",
    "stage": "#121316",
    "stageHi": "#1E2026",
    "stageMat": "#22242A"
  },
  "ink": {
    "paper": "#18191D",
    "paper2": "#4C4F59",
    "paper3": "#5E626F",
    "rule": "#D0D2D8",
    "stage": "#ECEFF4",
    "stageMuted": "#B4BAC6"
  },
  "accents": {
    "primary": "#C43E2F",
    "secondary": "#225D8E",
    "tertiary": "#2B6656",
    "highlight": "#E6A844",
    "comparePaper": "#225D8E",
    "compareStage": "#8AC4F2"
  },
  "semantic": {
    "okPaper": "#1D6036",
    "okStage": "#7AD490",
    "noPaper": "#A4252A",
    "noStage": "#E47564",
    "varA": "#8C4804",
    "varB": "#1B4F70",
    "varOut": "#A31D22"
  },
  "diagram": {
    "vellumBg": "#F2EEE5",
    "vellumInk": "#18191D",
    "vellumAccent": "#8C4A06",
    "vellumSecondary": "#225D8E",
    "vellumTertiary": "#2B6656",
    "blueprintBg": "#162A3C",
    "blueprintInk": "#F3EDE0",
    "nocturneBg": "#141416",
    "nocturneInk": "#ECEFF4"
  },
  "typography": {
    "display": "\"Space Grotesk\", system-ui, sans-serif",
    "body": "\"Newsreader\", Georgia, serif",
    "mono": "ui-monospace, \"SF Mono\", Menlo, monospace",
    "hand": "\"Permanent Marker\", cursive",
    "minFontPx": 12
  },
  "geometry": {
    "radiusSharpPx": 2,
    "radiusControlPx": 2,
    "allowPills": false,
    "allowNestedBoxes": false,
    "allowEyebrows": false,
    "maxInlineStyles": 4
  },
  "layout": {
    "hubShellPx": 1120,
    "hubMeasureCh": 66,
    "stageAspect": "16 / 9"
  }
}
```
````

### 4.2 Compilation Pipeline (`packages/themes/compile-design-md.mjs`)

```bash
node packages/themes/compile-design-md.mjs \
  --in ./DESIGN.md \
  --out-css ./theme.generated.css \
  --out-contract ./design-contract.json

# Validate contrast & schema without writing files (CI gate):
node packages/themes/compile-design-md.mjs --in ./DESIGN.md --check
```

The compiler validates every foreground/background color pair against **WCAG 2.1/2.2 AA** (`≥4.5:1` normal text, `≥3.0:1` UI/large accents), enforces `typography.minFontPx >= 12`, warns on pure `#000000`/`#FFFFFF` extremes, and emits two artifacts:

1. **`theme.generated.css`** — Wrapped in `@layer ls.theme { :root { ... } }`, overriding every `--ls-*` token across the Player, Slide Kit, Diagrams, Charts, Labs, and QA Dashboard with zero `!important` rules.
2. **`design-contract.json`** — Machine-readable design contract consumed by:
   - `packages/scripts/lint/design-audit.mjs` (validates rendered CSS, contrast, radii, and banned patterns against *your* contract),
   - `packages/slide-kit/diagrams/draft.js` and `charts-kit.js` (syncs SVG plate substrates and ink palettes),
   - `critics/design-critic.md`, `styleguide-critic.md`, `diagram-critic.md`, and `interactive-beauty-critic.md` (grades aesthetic fidelity against the active project's `DESIGN.md` rather than hardcoded colors).

### 4.3 Built-In Preset Themes (`packages/themes/`)

| Theme Directory | Visual Character | Best For |
|---|---|---|
| `editorial-monograph` *(default)* | Warm archival rag (`#F6F6F3`), engraved vellum (`#F4EFE4`), charcoal stage (`#111110`), ochre/Prussian/vermilion accents. | Humanities, natural sciences, physics, architecture, museum studies, conservatory craft. |
| `blueprint-technical` | Crisp drafting white (`#F7F9FB`), Prussian blueprint plate (`#172C3D`), slate engineering stage (`#121A22`), cyan/amber instrumentation. | Mechanical/electrical engineering, aerospace, civil structures, systems architecture. |
| `clean-studio` | Neutral gallery white (`#FAFAFA`), cool stone plate (`#F2F3F5`), deep graphite stage (`#141518`), indigo/teal accents. | Software engineering, economics, data science, contemporary design. |
| `TEMPLATE` | Annotated 60-line `DESIGN.md` + `theme.css` starter validated by `compile-design-md.mjs`. | Starting point for custom brand or institutional themes. |

---

## 5. Universal Typography & Craft Invariants

These laws apply across **every** theme and cannot be relaxed by `DESIGN.md`:

1. **Readable Floor (`R-SYS-05`):** No HTML text or rendered SVG label may drop below **`12px`** at `1600×900` (`≥10.5px` native inside an `820`-wide SVG viewBox rendered at `≥1.15×`).
2. **Fluid Container-Query Scaling (`R-SYS-21`):** Inside the 16:9 stage (`container-type: size`), typography and spacing scale via `clamp()` with `cqi`/`cqb` units (WCAG 1.4.4 `max ≤ 2.5× min`) across laptop (`1280×720`), standard (`1600×900`), large displays (`2560×1440`), and mobile (`390×844`). Never use `transform: scale()` to shrink slides.
3. **Exact Scientific & SI Casing (`R-SYS-15`, `R-FACT-01`):** Never apply `text-transform: uppercase` to labels containing Greek or SI symbols (`α`, `λ`, `Ω`, `Hz`, `mm`, `nm`, `m/s`, `dB`, `kPa`). Wrap SI units inside uppercase plate rebates in `.ls-unit` (`text-transform: none`).
4. **Strict Eyebrow Prohibition (`R-SYS-23`, `R-PL3-02`):** Default to **zero eyebrows or kickers** above headings (`<h1>`–`<h4>`), catalog cards, hub sections, or 16:9 slides. Only three narrow exceptions are allowed: (a) physical plate/media rebates imprinted *inside* a dark `--ls-surface-stage` mount, (b) plain structural sequence indices or lesson codes (`01`, `1.1`), and (c) live learner-state badges (`Completed`).
5. **One-Container-Level Rule (`R-SYS-06`):** A bordered container may hold content, never another bordered container. Separate sibling items with `1px` hairlines (`--ls-ink-rule` / subtle stage hairline).
6. **Non-Color-Only Encoding (`R-SYS-19`):** Interactive equations and multi-series charts always pair hue with shape, stroke-dash pattern, underline style, or badge labels (`[1]`, `[2]`, `[=]`; `●`, `■`, `◆`, `▲`), with `@media (forced-colors: active)` fallbacks.
7. **Zero Pure Black / Pure White Primaries (`R-SYS-16`):** Primary text and backgrounds avoid harsh `#000000` and `#FFFFFF` glare; use calibrated warm/cool ink tokens.
8. **Zero Janky or Schematic SVGs (`R-VIS-01`, `R-VIS-02`):** Never draw crude programmer SVGs where real archival media or a multi-part ASME-drafted interactive plate teaches better.
9. **Browser Surface Polish:** Style `::selection`, `caret-color`, `scrollbar-color`, `:focus-visible` (high-contrast 2px outline), `font-variant-numeric: tabular-nums` on every live number, and `text-wrap: balance` (headings) / `text-wrap: pretty` (prose).

---

## 6. Do's and Don'ts

### Do
- **Do** override visual identity through `DESIGN.md` + `compile-design-md.mjs` (`@layer ls.theme`) rather than editing core CSS files.
- **Do** keep one primary action button per view (`--ls-surface-stage` fill on paper; `--ls-accent-highlight` fill on stage) and render secondary controls as `1px` hairline ghost buttons.
- **Do** render framed technical diagrams and charts frameless inside 16:9 slides—the plate's own double-ruled border IS the frame (`R-SYS-21`).
- **Do** accept prefixed numeric inputs cleanly via `<input type="text" inputmode="decimal">` (`R-INT-04`).
- **Do** respect `prefers-reduced-motion: reduce` on every transition, stroke animation, and lab glide.

### Don't
- **Don't** nest bordered boxes inside bordered boxes (`R-SYS-06`) or wrap an engraved plate inside an extra outer border.
- **Don't** hardcode hex colors in HTML/SVG attributes (`R-SYS-07`) or use emoji icons in instructional UI.
- **Don't** use colored `border-left` callout bars (`>1px`), gradient text, glassmorphism blur, or hard offset shadows (`4px 4px 0`).
- **Don't** allow vertical scrolling inside a desktop 16:9 slide (`R-SYS-01`) or expose controls that the current slide does not actively use (`R-INT-01`).
- **Don't** color starting states, guidance headings, or merely visited slides with `--ls-semantic-ok-*` green (`R-SYS-10`).
