# Customizing Lesson Studio via `DESIGN.md`

Every surface, ink tone, semantic accent, diagram substrate, font stack, corner radius, and layout measure across the Lesson Studio 16:9 Player, Slide Kit, Engraved Diagram Engine, Scientific Charts, Interactive Slide Labs, and QA Critics is driven by a single `DESIGN.md` file.

## Quick Start (3 Steps)

### 1. Copy the template into your course repository

```bash
cp packages/themes/TEMPLATE/DESIGN.md ./DESIGN.md
```

Edit the fenced ```` ```json design-tokens ```` block in your `DESIGN.md`. You may either customize every token or include **only the subset you want to override** — omitted keys inherit `editorial-monograph` defaults automatically:

````markdown
```json design-tokens
{
  "themeName": "my-course",
  "accents": {
    "primary": "#1D5E9E",
    "highlight": "#66C7F4"
  },
  "typography": {
    "display": "\"Space Grotesk\", system-ui, sans-serif",
    "body": "\"Source Serif 4\", Georgia, serif"
  }
}
```
````

### 2. Compile and validate WCAG 2.1 AA contrast

```bash
node packages/themes/compile-design-md.mjs \
  --in ./DESIGN.md \
  --out-css ./theme.generated.css \
  --out-contract ./design-contract.json
```

To run validation in CI without writing files:

```bash
node packages/themes/compile-design-md.mjs --in ./DESIGN.md --check
```

The compiler checks **40 foreground/background contrast pairs** (`>= 4.5:1` for body, semantic, and diagram text; `>= 3.0:1` for UI accents), enforces `typography.minFontPx >= 12`, and warns if raw `#000000` or `#FFFFFF` extremes are used on primary reading surfaces.

### 3. Activate your compiled theme

Point your course `domain.config.json` at your `DESIGN.md` and compiled stylesheet:

```json
{
  "theme": "design-md",
  "designMdPath": "./DESIGN.md",
  "customThemeCss": "./theme.generated.css"
}
```

Or preview it directly in the standalone 16:9 player via URL parameter or runtime API:

- URL: `packages/player/player.html?lesson=demo&theme=/path/to/theme.generated.css`
- Runtime JS: `player.setTheme('/path/to/theme.generated.css')` (or preset name `'editorial-monograph' | 'blueprint-technical' | 'clean-studio'`)

## How CSS Cascade Layers Keep Overrides Clean

All Lesson Studio stylesheets share one deterministic cascade order:

```css
@layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme;
```

Because `compile-design-md.mjs` wraps every generated theme in `@layer ls.theme { :root { ... } }`, your tokens always win cleanly over base defaults with zero `!important` rules and zero selector specificity conflicts.
