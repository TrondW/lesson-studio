# Theme: Clean Studio (`clean-studio`)

**Version:** `1.0.0` · **Best For:** Software engineering, data science, economics, quantitative methods, and contemporary design courses

Crisp gallery white reading paper (`#FAFAFA`), cool stone analytical plate (`#F2F3F6`), and a deep graphite exhibition stage (`#141518` / `#1F2127` / `#25272E`), balanced by neutral cobalt, emerald, and crimson semantic accents.

## Machine-Readable Design Tokens

```json design-tokens
{
  "themeName": "clean-studio",
  "version": "1.0.0",
  "surfaces": {
    "paper": "#FAFAFA",
    "paper2": "#EFEFF2",
    "plate": "#F2F3F6",
    "plateEdge": "#DDDDE3",
    "plateAlt": "#1A2538",
    "plateAltInk": "#EFF2F8",
    "stage": "#141518",
    "stageHi": "#1F2127",
    "stageMat": "#25272E"
  },
  "ink": {
    "paper": "#17181C",
    "paper2": "#4D515C",
    "paper3": "#5B606E",
    "rule": "#D4D6DD",
    "stage": "#EEF0F4",
    "stageMuted": "#A8AEBC"
  },
  "accents": {
    "primary": "#264CC4",
    "secondary": "#1A6B5B",
    "tertiary": "#684896",
    "highlight": "#74A9FF",
    "comparePaper": "#1A6B5B",
    "compareStage": "#63D6B4"
  },
  "semantic": {
    "okPaper": "#18613A",
    "okStage": "#6CD999",
    "noPaper": "#B01F2E",
    "noStage": "#F07C84",
    "varA": "#2649B5",
    "varB": "#176354",
    "varOut": "#AD1F2E"
  },
  "diagram": {
    "vellumBg": "#F2F3F6",
    "vellumInk": "#17181C",
    "vellumAccent": "#2649B5",
    "vellumSecondary": "#176354",
    "vellumTertiary": "#654494",
    "blueprintBg": "#1A2538",
    "blueprintInk": "#EFF2F8",
    "nocturneBg": "#141518",
    "nocturneInk": "#EEF0F4"
  },
  "typography": {
    "display": "\"Inter Tight\", \"Archivo\", system-ui, sans-serif",
    "body": "\"Inter\", system-ui, -apple-system, sans-serif",
    "mono": "\"JetBrains Mono\", ui-monospace, \"SF Mono\", Menlo, Consolas, monospace",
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

- **Crisp Gallery White (`#FAFAFA` / `#EFEFF2`):** Tempered off-white paper avoiding raw `#FFFFFF` glare while preserving clean contemporary neutrality.
- **Cool Stone Plate (`#F2F3F6` / `#DDDDE3`):** Neutral matte substrate for charts, data plots, and system diagrams.
- **Deep Graphite Stage (`#141518` / `#1F2127` / `#25272E`):** Low-glare exhibition frame accented by luminous cobalt (`#74A9FF`) and emerald (`#63D6B4`).

## Recompile

```bash
node packages/themes/compile-design-md.mjs \
  --in packages/themes/clean-studio/DESIGN.md \
  --out-css packages/themes/clean-studio/theme.css \
  --out-contract packages/themes/clean-studio/design-contract.json
```
