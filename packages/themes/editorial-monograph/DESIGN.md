# Theme: Editorial Monograph (`editorial-monograph`)

**Version:** `1.0.0` · **Status:** Canonical Default Theme for Lesson Studio

Warm archival rag paper (`#F6F6F3`), engraved vellum monograph plates (`#F4EFE4`), Prussian blueprint alternate (`#172C3D`), and a matte exhibition stage (`#111110`) paired with vermilion, cobalt, sage, and ochre instrumentation accents. Mirrors the root [`DESIGN.md`](../../../DESIGN.md) token contract verbatim.

## Machine-Readable Design Tokens

```json design-tokens
{
  "themeName": "editorial-monograph",
  "version": "1.0.0",
  "surfaces": {
    "paper": "#F6F6F3",
    "paper2": "#EAEAE5",
    "plate": "#F4EFE4",
    "plateEdge": "#E8E0CC",
    "plateAlt": "#172C3D",
    "plateAltInk": "#F3EDE0",
    "stage": "#111110",
    "stageHi": "#1D1B18",
    "stageMat": "#232220"
  },
  "ink": {
    "paper": "#191816",
    "paper2": "#524E46",
    "paper3": "#645E55",
    "rule": "#D2D2CC",
    "stage": "#ECE6DA",
    "stageMuted": "#B0A99C"
  },
  "accents": {
    "primary": "#C41E25",
    "secondary": "#1E63B0",
    "tertiary": "#2F6354",
    "highlight": "#E4A545",
    "comparePaper": "#1E63B0",
    "compareStage": "#8FCAFF"
  },
  "semantic": {
    "okPaper": "#1F5E32",
    "okStage": "#7BD389",
    "noPaper": "#A12328",
    "noStage": "#E47966",
    "varA": "#8C4804",
    "varB": "#1B4F70",
    "varOut": "#A31D22"
  },
  "diagram": {
    "vellumBg": "#F4EFE4",
    "vellumInk": "#191816",
    "vellumAccent": "#8C4A06",
    "vellumSecondary": "#265675",
    "vellumTertiary": "#336355",
    "blueprintBg": "#172C3D",
    "blueprintInk": "#F3EDE0",
    "nocturneBg": "#151412",
    "nocturneInk": "#ECE6DA"
  },
  "typography": {
    "display": "\"Archivo\", \"Arial Narrow\", system-ui, sans-serif",
    "body": "\"Literata\", Charter, Georgia, serif",
    "mono": "ui-monospace, \"SF Mono\", Menlo, Consolas, monospace",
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

## Surface & Material Notes

- **Reading Paper (`#F6F6F3` / `#EAEAE5`):** Expository slides, headings, formula plates, tables, and locked assessments.
- **Engraved Monograph Plate (`#F4EFE4` / `#E8E0CC`):** Technical diagrams (`LS-D1`–`LS-D8`) and quantitative charts (`LS-CH1`–`LS-CH6`), with Prussian blueprint (`#172C3D`) and nocturne (`#151412`) alternates.
- **Exhibition Stage (`#111110` / `#1D1B18` / `#232220`):** Outer 16:9 player chrome, specimen mounts, video screening viewports, and interactive dark-ground labs.

## Recompile

```bash
node packages/themes/compile-design-md.mjs \
  --in packages/themes/editorial-monograph/DESIGN.md \
  --out-css packages/themes/editorial-monograph/theme.css \
  --out-contract packages/themes/editorial-monograph/design-contract.json
```
