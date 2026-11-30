# Theme: Blueprint Technical (`blueprint-technical`)

**Version:** `1.0.0` · **Best For:** Mechanical, electrical, aerospace, civil, and systems engineering courses

Crisp drafting white reading paper (`#F7F9FB`), light technical drafting vellum (`#EDF3F8`), signature Prussian blueprint plate substrate (`#172C3D` with `#F2F6FA` drafting ivory ink), and a deep slate engineering stage (`#121A22` / `#1C2733` / `#222E3B`) accented by high-contrast cyan and amber instrumentation tokens.

## Machine-Readable Design Tokens

```json design-tokens
{
  "themeName": "blueprint-technical",
  "version": "1.0.0",
  "surfaces": {
    "paper": "#F7F9FB",
    "paper2": "#EBF0F5",
    "plate": "#EDF3F8",
    "plateEdge": "#CFE0EE",
    "plateAlt": "#172C3D",
    "plateAltInk": "#F2F6FA",
    "stage": "#121A22",
    "stageHi": "#1C2733",
    "stageMat": "#222E3B"
  },
  "ink": {
    "paper": "#13202C",
    "paper2": "#3D5062",
    "paper3": "#4B5F73",
    "rule": "#C7D5E2",
    "stage": "#EBF2F7",
    "stageMuted": "#9EB4C8"
  },
  "accents": {
    "primary": "#0B5D8A",
    "secondary": "#9A5508",
    "tertiary": "#1D6B5B",
    "highlight": "#F0B243",
    "comparePaper": "#0B5D8A",
    "compareStage": "#5CD3F5"
  },
  "semantic": {
    "okPaper": "#18603B",
    "okStage": "#6EE0A0",
    "noPaper": "#A8242B",
    "noStage": "#F28472",
    "varA": "#944E06",
    "varB": "#0B5682",
    "varOut": "#A61F2A"
  },
  "diagram": {
    "vellumBg": "#EDF3F8",
    "vellumInk": "#13202C",
    "vellumAccent": "#0B5682",
    "vellumSecondary": "#8F4D06",
    "vellumTertiary": "#1B6353",
    "blueprintBg": "#172C3D",
    "blueprintInk": "#F2F6FA",
    "nocturneBg": "#121A22",
    "nocturneInk": "#EBF2F7"
  },
  "typography": {
    "display": "\"IBM Plex Sans Condensed\", \"Archivo\", system-ui, sans-serif",
    "body": "\"IBM Plex Sans\", system-ui, -apple-system, sans-serif",
    "mono": "\"IBM Plex Mono\", ui-monospace, \"SF Mono\", Menlo, Consolas, monospace",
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

## Surface & Instrumentation Notes

- **Technical Drafting White (`#F7F9FB` / `#EBF0F5`):** Clean neutral-cool reading sheet with deep slate ink (`#13202C`) and engineering blue rules (`#C7D5E2`).
- **Prussian Blueprint Plate (`#172C3D`):** Signature `--ls-surface-plate-alt` and `--ls-diagram-blueprint-bg` substrate with warm drafting white linework (`#F2F6FA`) paired with light technical vellum (`#EDF3F8`) for high-density schematics.
- **Deep Slate Stage (`#121A22` / `#1C2733` / `#222E3B`):** Outer 16:9 player chrome and dark apparatus mounts accented with luminous amber (`#F0B243`) for active controls and crisp cyan (`#5CD3F5`) for secondary comparison overlays.

## Recompile

```bash
node packages/themes/compile-design-md.mjs \
  --in packages/themes/blueprint-technical/DESIGN.md \
  --out-css packages/themes/blueprint-technical/theme.css \
  --out-contract packages/themes/blueprint-technical/design-contract.json
```
