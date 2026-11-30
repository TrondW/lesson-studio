# Theme Template (`custom-course-theme`)

**Version:** `1.0.0` · Copy this file to your course repository's root `DESIGN.md` and edit any tokens you wish to override.

Any omitted keys inherit Lesson Studio's `editorial-monograph` defaults automatically when compiled with `packages/themes/compile-design-md.mjs`. Every foreground/background pair is validated against WCAG 2.1 AA (`>= 4.5:1` text, `>= 3.0:1` UI accents).

## Machine-Readable Design Tokens

```json design-tokens
{
  "themeName": "custom-course-theme",
  "version": "1.0.0",
  "surfaces": {
    "paper": "#F7F6F2",
    "paper2": "#ECEAE3",
    "plate": "#F3EFE5",
    "plateEdge": "#E4DCCB",
    "plateAlt": "#1A2B3C",
    "plateAltInk": "#F3EFE6",
    "stage": "#131416",
    "stageHi": "#1E2024",
    "stageMat": "#24262B"
  },
  "ink": {
    "paper": "#18191C",
    "paper2": "#4D4F56",
    "paper3": "#5E6068",
    "rule": "#D2D1CC",
    "stage": "#ECEEF2",
    "stageMuted": "#AEB2BC"
  },
  "accents": {
    "primary": "#B8292F",
    "secondary": "#1D5E9E",
    "tertiary": "#2B6656",
    "highlight": "#E6A946",
    "comparePaper": "#1D5E9E",
    "compareStage": "#88C5FA"
  },
  "semantic": {
    "okPaper": "#1D6035",
    "okStage": "#78D690",
    "noPaper": "#A42228",
    "noStage": "#EB7B6A",
    "varA": "#8C4804",
    "varB": "#1B4F70",
    "varOut": "#A31D22"
  },
  "diagram": {
    "vellumBg": "#F3EFE5",
    "vellumInk": "#18191C",
    "vellumAccent": "#8C4A06",
    "vellumSecondary": "#22577A",
    "vellumTertiary": "#2E6254",
    "blueprintBg": "#1A2B3C",
    "blueprintInk": "#F3EFE6",
    "nocturneBg": "#141517",
    "nocturneInk": "#ECEEF2"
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
