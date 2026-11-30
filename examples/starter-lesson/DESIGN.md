# Design System: Acoustic Conservatory (`ACOU-101`)

**Theme Name:** `acoustic-conservatory` · **Version:** `1.0.0`

This project-level `DESIGN.md` overrides Lesson Studio's default palette with an **Acoustic Conservatory** visual language inspired by Sitka spruce soundboards, ebony fingerboards, burnished brass monochord bridges, and engraved nineteenth-century Helmholtz acoustic folios. Running `packages/themes/compile-design-md.mjs` compiles the tokens below into `theme.generated.css` (`@layer ls.theme`) and `design-contract.json`.

---

## Machine-Readable Design Tokens

```json design-tokens
{
  "themeName": "acoustic-conservatory",
  "version": "1.0.0",
  "surfaces": {
    "paper": "#F8F4EC",
    "paper2": "#ECE5D8",
    "plate": "#F5EFE0",
    "plateEdge": "#E5DAC2",
    "plateAlt": "#14263B",
    "plateAltInk": "#F3EDE2",
    "stage": "#101214",
    "stageHi": "#1B1E23",
    "stageMat": "#23272D"
  },
  "ink": {
    "paper": "#16191D",
    "paper2": "#464C54",
    "paper3": "#565B63",
    "rule": "#CFC8B8",
    "stage": "#EEE8DC",
    "stageMuted": "#B6B0A4"
  },
  "accents": {
    "primary": "#A83B12",
    "secondary": "#1B568A",
    "tertiary": "#1E6655",
    "highlight": "#E6AE4C",
    "comparePaper": "#1B568A",
    "compareStage": "#87C7FF"
  },
  "semantic": {
    "okPaper": "#1A5D36",
    "okStage": "#7CE095",
    "noPaper": "#A3222A",
    "noStage": "#F08472",
    "varA": "#8A4505",
    "varB": "#184F78",
    "varOut": "#9E2028"
  },
  "diagram": {
    "vellumBg": "#F5EFE0",
    "vellumInk": "#16191D",
    "vellumAccent": "#8A4505",
    "vellumSecondary": "#1B568A",
    "vellumTertiary": "#1E6655",
    "blueprintBg": "#14263B",
    "blueprintInk": "#F3EDE2",
    "nocturneBg": "#121417",
    "nocturneInk": "#EEE8DC"
  },
  "typography": {
    "display": "\"Archivo\", \"Arial Narrow\", system-ui, sans-serif",
    "body": "\"Literata\", Charter, Georgia, serif",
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

---

## Material Architecture

1. **Spruce-Ivory Reading Paper (`#F8F4EC` / `#ECE5D8`):** Warm unbleached rag paper for prose, derivations, checks, and quiz prompts paired with deep iron-gall slate ink (`#16191D`).
2. **Engraved Acoustic Plate (`#F5EFE0` with `#E5DAC2` border · Indigo Blueprint `#14263B` alternate):** Precision ASME/ISO acoustic drawings, wave schematics, and nodal benchmarks.
3. **Ebony Concert Stage (`#101214` / `#1B1E23` / `#23272D`):** Outer 16:9 lesson shell, archival specimen mounts, and luminous standing-wave plates accented with burnished brass (`#E6AE4C`).

## Single-Meaning Accent Rules

- **Rosin Amber (`#A83B12` on paper · `#E6AE4C` on stage):** Active focus, primary actions, and direct-manipulation bridge handles.
- **Luthier Indigo (`#1B568A` on paper · `#87C7FF` on stage):** Reference standing-wave envelopes, comparison overlays, and secondary measurements.
- **Bronze Verdigris (`#1E6655`):** Third harmonic/structural series and coupling zones.
- **Verified Green (`#1A5D36` / `#7CE095`) & Fault Crimson (`#A3222A` / `#F08472`):** Strictly reserved for verified answers, completed discovery missions, and diagnostic feedback.
