# Lesson Studio Domain Adapter

The Domain Adapter lets any course repository adopt Lesson Studio's 16:9 narrated player, engraved diagram engine, 9 interactive lab archetypes (`LS-I1`–`LS-I9`), linters, and critic suite **without forking core packages**.

---

## 1. Quick Start

1. **Copy the configuration template** into your course repository root as `domain.config.json`:
   ```bash
   cp packages/domain-adapter/domain.config.example.json ./domain.config.json
   ```
   Edit `projectId`, `displayName`, `domain`, `storagePrefix`, `assetBasePath`, and `pedagogy` to match your subject.

2. **Customize your visual language via `DESIGN.md`** (optional — omit to use Lesson Studio's default `editorial-monograph` system):
   - Create a `DESIGN.md` containing a fenced ```` ```json design-tokens ```` block overriding only the tokens you want to change (surfaces, inks, accents, semantic colors, diagram substrates, typography, geometry, or layout).
   - Set `"theme": "design-md"` and `"designMdPath": "./DESIGN.md"` in `domain.config.json`.
   - Compile and verify WCAG 2.1 AA contrast:
     ```bash
     node packages/themes/compile-design-md.mjs \
       --in ./DESIGN.md \
       --out-css ./site/theme.generated.css \
       --out-contract ./site/design-contract.json
     ```

3. **Add optional domain extensions** under `extensions` in `domain.config.json`:
   - `slidePackModule`: Registers custom slide types via `registerSlideType(type, spec)`.
   - `equationLawsModule`: Registers domain equation machines via `registerEquationLaw(id, law)`.
   - `sandboxSolversModule`: Registers interactive `LS-I3` discovery sandbox presets via `registerSandboxPreset(id, spec)`.
   - `domainLintRulesModule`: Exports `{ specRules, quizRules, designRules }` (see [`domain-rules.example.mjs`](./domain-rules.example.mjs)).
   - `domainFactsDoc`: Canonical domain facts document consulted by the factual critic.
   - `specialistCriticsDir`: Optional directory of domain-specialist critic prompts.

---

## 2. Loading Configuration (Browser & Node)

`load-config.js` is **isomorphic ESM** with zero top-level Node built-in imports:

### In Browser Code (Player, Kits, Labs)
```js
import { mergeDomainConfig, resolveStorageKey } from './packages/domain-adapter/load-config.js';

const config = mergeDomainConfig(window.__LESSON_STUDIO_CONFIG__);
const progressKey = resolveStorageKey(config, 'progress.v1');
```

### In Node Scripts (CLIs, Linters, Dashboard)
```js
import { loadDomainConfigNode, resolveStorageKey } from './packages/domain-adapter/load-config.js';

const config = await loadDomainConfigNode('./domain.config.json', { allowMissing: true });
console.log(config.displayName, resolveStorageKey(config, 'quiz'));
```

---

## 3. Minimal Partial `DESIGN.md` Override Example

Consuming projects only need to override the tokens they want to change; omitted keys inherit from Lesson Studio's root `DESIGN.md`:

```markdown
# Design System: Acoustics Lab

```json design-tokens
{
  "themeName": "acoustics-slate",
  "version": "1.0.0",
  "accents": {
    "primary": "#0F5C7A",
    "highlight": "#F0B44C"
  },
  "typography": {
    "minFontPx": 13
  }
}
```
```

Running `compile-design-md.mjs` merges this onto the default palette, validates all 40 WCAG 2.1 AA contrast pairs (`>= 4.5:1` for text, `>= 3.0:1` for UI accents) and `minFontPx >= 12`, and emits `@layer ls.theme` CSS ready to link in your player shell.
