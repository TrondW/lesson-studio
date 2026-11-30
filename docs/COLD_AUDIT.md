# Lesson Studio — Cold Independent Adversarial Audit (`docs/COLD_AUDIT.md`)

**Round 2 Final Audit Date:** 2026-11-30  
**Auditor Role:** Cold, zero-context cross-model adversarial critic (`wave3-cold-critic-r2`)  
**Target Scope:** `/Volumes/Loadstar/Code/lesson-studio/` (`examples/starter-lesson/`, `scratch/audit-shots/*.png`, `plugin.json`, `rules/AGENTS.md`, `skills/open-archive-media-sourcing/SKILL.md`)  
**Rubrics Applied:** `critics/interactive-beauty-critic.md`, `critics/diagram-critic.md`, `critics/quiz-critic.md`, `examples/starter-lesson/DESIGN.md`, `docs/RULES.md`

---

## Round 2 Final Audit — Overall Verdict: `FAIL` *(3 Major Gates Upgraded to `PASS`; 1 Gate Remains Blocked)*

Between Round 1 and Round 2, engineering remediations resolved **all blockers and majors** in **ASME Diagram Quality (`95 / 100 · PASS`)**, **Psychometric Quiz Craft (`97 / 100 · PASS`)**, **`DESIGN.md` Theme Portability (`PASS`)**, and **Plugin / Standalone Shareability (`PASS`)**. Every requested multi-state, multi-viewport (`1440×900`, `768×1024`, `390×844`), and theme-switch capture was generated and directly inspected, eliminating the Round 1 capture-protocol Hard Vetoes (`HV-BEAUTY-05`, `HV-DIAG-04`).

However, cold visual inspection of the newly captured mid-interaction and mobile renders reveals an **active visual collision Hard Veto (`HV-BEAUTY-04`)** in `s07-mid-interaction.png` (where the Node-damping finger handle collides directly with and hides `N₁`, and the Probe meter readout card covers `N₂`), alongside **three remaining Majors** on Interactive Beauty (`390×844` mobile scaled SVG sub-12 px text & wrapped chip strip, `R-IMG-07` 100% synthetic plate set, and `s10.png` ~45% lower empty void). **Interactive Beauty therefore improves from `76 → 83 / 100` uncapped, yet remains Hard-Veto capped at `65 / 100 (3/5) · FAIL` until those residual UI/asset defects are resolved.**

### Round 2 Scoreboard (70-pt Anti-Inflation Baseline)

| Audit Gate | R1 Score | R2 Verdict | R2 Score | R2 Uncapped | Threshold | Primary Round 2 Verdict Drivers |
|---|---:|---|---:|---:|---|---|
| **Interactive Beauty** (`interactive-beauty-critic.md`) | 65 *(76)* | **FAIL** | **65 / 100** *(3/5)* | **83 / 100** | ≥ 95 / 100 + 0 HV | **Hard Veto `HV-BEAUTY-04` (`s07-mid-interaction.png`):** blue Finger damper handle sits directly over `N₁`; Probe tooltip covers `N₂`. Also **Majors:** `vp-390x844-s07.png` scaled SVG text ~4.5 px (`<12 px`) & awkward wrapped `Layers` strip; `R-IMG-07` (`12/12` synthetic assets); `s10.png` ~45% lower void. |
| **ASME Diagram Quality** (`diagram-critic.md`) | 65 *(86)* | **PASS** | **95 / 100** *(5/5)* | **95 / 100** | ≥ 94 / 100 + 0 HV | **0 Hard Vetoes.** `min`/`default`/`n=3`/`max` captured cleanly; `f₂`/`λ₂`/`f₁` Unicode subscripts; `N₀`–`N₄` open-pocket spacing & uniform crimson ink; `λ₂/2 = 0.325 m`; external drag hint; `s04.png` upgraded with graduated meter axis, velocity vector, period readout & `8.0 Hz` parity. |
| **Psychometric Quiz Craft** (`quiz-critic.md`) | 65 *(81)* | **PASS** | **97 / 100** *(5/5)* | **97 / 100** | ≥ 95 / 100 + 0 HV | **0 Hard Vetoes.** `Q03`, `Q04`, `Q05`, `Q06`, `Q07`, `Q09`, `Q10` rewrites eliminate all cloning, Beginner Elimination cues, ordering & plural leaks; Outcome 2 balanced (`[3, 2, 2, 3]`, pluck at `L/4` tested in `Q06`); `80%` Apply/Analyze/Evaluate (`40%` DOK 3); `quiz-lint` 0/0/0. |
| **`DESIGN.md` Theme Portability** | PASS | **PASS** | — | 40 / 40 AA | Clean compile + live UI | `compile-design-md.mjs --check` exits `0` (`min body 5.46:1`, `min accent 5.08:1`); `#lsThemeSelect` now syncs visually on `blueprint-technical` and `clean-studio`; `"allowEyebrows": false` enforced on `s05`–`s09`. |
| **Plugin & Standalone Shareability** | PASS | **PASS** | — | — | Clean plugin + skills | `check-decontamination.mjs` clean (`123 files, 0 leaks`); `open-archive-media-sourcing/SKILL.md` updated with `${LESSON_STUDIO_ROOT}` Path Resolution & prefixes. Minor CLI doc flag drift (`--media-types`/`--historical-note` vs `--type`/`--context`). |

---

### Round 1 → Round 2 Verification Ledger (`fixed | disputed | open`)

| R1 ID / Surface | Round 1 Defect | R2 Status | Verified Round 2 Evidence |
|---|---|---|---|
| `HV-BEAUTY-05` | Missing mid-interaction, revealed/evaluated, `1440×900`, `768×1024`, `390×844` PNGs | **fixed** *(minor log lag)* | All requested PNGs inspected (`s05-revealed`, `s06-evaluated`, `s07-mid-interaction`, `s08-evaluated`, `s09-evaluated`, `vp-1440x900-s07`, `vp-768x1024-s03`, `vp-390x844-s07`). *(Note: `s05` ~30% mid-wipe step and refreshed `walk/interact/latency` JSONs after 11:13 edits remain absent.)* |
| `HV-DIAG-04` | Missing `min`, `max`, `n=3/4` captures on `s03` | **fixed** | `s03-min-L.png` (`0.30 m, n=1, 36 N`), `s03.png` (`0.65 m, n=2, 64 N`), `s03-n3.png` (`0.65 m, n=3, 64 N`), `s03-max-L.png` (`1.00 m, n=4, 100 N`) inspected. |
| `HV-BEAUTY-03` (`s05`–`s09`) | Stacked uppercase eyebrows (`LS-I1`–`LS-I9`, `REFERENCE CRITIQUE`) breaching `allowEyebrows: false` | **fixed** | Removed from `s05`, `s06`, `s07`, `s08`, `s09` headers; `s09` status reads `Reference Critique · Rounds 0/2`. |
| `s01.png` (`ACOU 101`) | Uppercase `ACOU 101` tag flagged as eyebrow violation | **disputed** *(compliant)* | `R-TPL-01` explicitly requires lesson code on Slide 1 cover and `R-SYS-23` exempts plain lesson numbers; no fix needed. |
| `s01` / `s03` thumbnail rail | Slide `04` wraps `"Wave Speed Machine (v = f"` / `"λ)"`; Slide `09` clips at rail bottom | **open** *(minor)* | Unchanged in `s01.png` / `s03.png` at `1600×900`. |
| `s02.png` | Left column ~40% lower space; synthetic Chladni plate | **open** *(minor/major R-IMG-07)* | `s02.png` layout unchanged; asset remains `"synthetic": true`. |
| `s03` typography & pockets | `f2`/`λ2`/`f1` non-subscripts; `N0`/`N2` tight crowding; crimson `N1` mismatch; inside-border drag hint; `0.33 m` rounding | **fixed** | `f₂`, `λ₂`, `f₁`, `N₀`–`N₄` all use Unicode subscripts, uniform `--ls-var-out` crimson ink, calm open-pocket offsets across `min/default/n3/max`, exact `λ₂/2 = 0.325 m`, and drag hint moved below controls. |
| `s04` Equation Machine | Sparse SVG missing meter axis, empty track gap, `8.0 Hz` vs `8 Hz` mismatch | **fixed** | Graduated `0 m–5 m` meter axis, `v = 20.0 m/s →` vector, graduated `1–20 Hz` track, `Period T = 125 ms`, and consistent `8.0 Hz` formatting. |
| `s05` Reveal Lab | Disabled button low contrast; large resting cover/right expanse | **fixed** *(button)* / **open** *(rest expanse)* | Disabled `Reveal Remaining Plate` button now renders crisp light cream text on dark charcoal dashed frame (`s05.png`); resting rag expanse remains quiet pre-reveal. |
| `s06` Draw-Predict | `>40%` empty side margins; missing `y = 0` equilibrium axis; low-contrast legend | **fixed** | Full-width hatched plate eliminates empty flanks; dashed `y = 0 equilibrium` axis + `-12, -6, 0, 6, 12` ticks added; high-contrast `Exact 10·sin(3πx/L)` legend (`s06.png`, `s06-evaluated.png`). |
| `s07` Discovery Sandbox | Rectangular nut/bench/weight schematics; `f_2` underscore; `N` on crossing; missing `▲/▼` weight arrows; irrelevant `Protractor` | **fixed** *(resting)* / **regressed** *(mid-interaction)* | Bench rebuilt with flanged chamfered nut, grained rail, chamfered brass bridge, spoked pulley, turned-brass knurled weight with `▲/▼` arrows, `f₂` subscripts, and `Protractor` removed. **Regression:** in `s07-mid-interaction.png`, Finger handle collides directly with `N₁` and Probe card covers `N₂`. |
| `s08` Curation Wall | `(Repeats Stage 02)` / `(Off-Theme)` leaks on `AC-05`/`AC-06`; identical credits; tiny card PNG text; disabled button contrast | **fixed** *(leaks/credits/btn)* / **open** *(tiny thumbs)* | `AC-05`/`AC-06` titles & PNGs scrubbed (`Harmonic Envelope Close-Up (n = 2 & 3)` and `Hall Reverberation Decay (RT60)`); 6 distinct credits; readable dashed `Evaluate Sequence` button; resting ~5 px thumbnail text mitigated by `4×/8× Loupe`. |
| `s09` Virtual Crit | Duplicate `"Connect Gemini Key..."` CTA + `"AI Pass"` clutter; pre-baked image callouts | **fixed** *(CTA)* / **open** *(labels)* | Only one `"Connect Gemini Key for Live AI Panel →"` button remains (bottom-left); `plate-crit-soundboard.png` still bakes 4 callout labels into image. |
| `s10` Summary Field Card | `~45%` vertical blank void below bullet 5 | **open** *(major)* | Identical in `s10.png`; lower ~45% of dark stage card stays empty above footer. |
| Theme `<select>` sync | `#lsThemeSelect` stuck on `Acoustic Conservatory` during theme switches | **fixed** | Syncs cleanly to `Blueprint Technical` and `Clean Studio` across all 4 `*-theme-*.png` captures. |
| `HV-BEAUTY-07` / `R-IMG-07` | 100% synthetic assets (`12/12` `"synthetic": true`), zero live museum plates | **open** *(major)* | All 12 starter assets remain synthetic (`archive-sourcing.mjs validate` returns `count: 0`). |
| Quiz `Q09`, `Q05`, `Q06`, `Q03`, `Q04`, `Q07`, `Q10` & Outcome 2 | `Q09` Beginner Elimination & S8 clone; `Q05`/`Q06` S5/S6 clones; `Q03` order/prefix; `Q04`/`Q06` prefixes; `Q07` plural; `Q10` C/D; Outcome 2 at `1/10` | **fixed** | All 7 items upgraded: `Q05` (`0.90 m, n=5`), `Q06` (`L/4` pluck suppression), `Q09` (bridge-coupling fault diagnostic), `Q03` monotonic order + clean stems, `Q07` plural parity, `Q10` real Helmholtz/saddle distractors; Outcome spread `[3, 2, 2, 3]`. |
| `open-archive-media-sourcing/SKILL.md` | Omitted Path Resolution callout and `${LESSON_STUDIO_ROOT}/` CLI prefixes | **fixed** *(minor flag drift)* | Path Resolution callout (lines 19–22) & `${LESSON_STUDIO_ROOT}/` prefixes added. *(New minor: doc shows `--media-types`/`--historical-note` whereas CLI parses `--type`/`--context`.)* |
| `rules/AGENTS.md` | Bare `check-decontamination.mjs` missing `scripts/` prefix | **open** *(minor)* | Line 18 still reads `check-decontamination.mjs` without `scripts/`. |

---

### Round 2 Visual & Rubric Inspection (`s03`–`s10`, Multi-State, Responsive, Themes)

#### A. ASME Technical Diagram Gate (`diagram-critic.md` — `95 / 100 · PASS`)
- **Hard Veto Checklist (`HV-DIAG-01`–`04`):**
  - `HV-DIAG-01` (Zero Theme-Washed SVGs / Shortcuts): **PASS** — `s03.png` drafts multi-part chamfered nut and bridge castings with fasteners, graduated `0.0 m–1.0 m` metric scale, spoked pulley, `MONOCHORD SCALE` bar, 5-weight ruling-pen hierarchy, and mitered 45° hatched border; `s04.png` now integrates a graduated wavelength ruler (`0 m–5 m`), `v = 20.0 m/s →` vector, and graduated `1–20 Hz` frequency axis.
  - `HV-DIAG-02` (Zero Label-Over-Busy-Geometry / Dead Void): **PASS** — Every label (`N₀`–`N₄`, `Active length L`, `λₙ/2`, `0.0 m`–`1.0 m`, `MONOCHORD SCALE`) sits cleanly in an open pocket across all states with balanced plate fill.
  - `HV-DIAG-03` (Multi-State Collisions / Proportional Parity / `R-SYS-14` / `R-SYS-21`): **PASS** — Verified across `s03-min-L.png` (`L=0.30 m, n=1, 36 N → 316.2 Hz`), `s03.png` (`L=0.65 m, n=2, 64 N → 389.2 Hz, λ₂/2=0.325 m`), `s03-n3.png` (`L=0.65 m, n=3, 64 N → 583.8 Hz, λ₃/2=0.217 m`), and `s03-max-L.png` (`L=1.00 m, n=4, 100 N → 632.5 Hz, λ₄/2=0.25 m`). Zero `ABCD/1234` letters, zero title cartouche, `dedupeControls: true`.
  - `HV-DIAG-04` (Mandatory Cold 2× DPI Multi-State Audit): **PASS** — All `min`, `default`, `n=3`, `max`, `768×1024`, and 3 theme PNGs inspected directly.
- **5-Category Score Table (Baseline 70 → `95 / 100 · 5/5`):**
  1. Editorial Art Direction, Compositional Poise & Active `DESIGN.md` Beauty: **28 / 30** *(harmonized acoustic monograph craft across `DESIGN.md`, `blueprint-technical`, and `clean-studio`)*
  2. ASME/ISO Engraving Craft & Zero Schematic Shortcuts: **23 / 25** *(-2: `s03`'s tension block and pulley bracket remain simpler than `s07`'s turned-brass knurled weight and spoked pulley)*
  3. Typography, Calm-Pocket Placement & ASME Leader Discipline: **19 / 20** *(-1: `s03-min-L.png` repeats `f₁ = 316.2 Hz` twice side-by-side at `n=1`; `0` on `MONOCHORD SCALE` lacks `m` unit)*
  4. Mechanical, Physical & Proportional Scale Integrity: **15 / 15** *(exact coupled geometry and 3-decimal loop precision)*
  5. Companion Direct Manipulation (`R-INT-06`), Substrate Cohesion & 16:9 Fit: **10 / 10** *(`.ls-dm-handle` brass bridge bullseye, `dedupeControls: true`, zero clipping at `1600×900`)*
- **≥ 3 Monograph-Craft Proofs:**
  1. Multi-state node pocket spacing (`N₀` upper-left of nut, `N₁`–`N₃` beneath interior nodes, `Nₙ` upper-right of bridge) stays collision-free from `L = 0.30 m` (`s03-min-L.png`) through `L = 1.00 m` (`s03-max-L.png`) with consistent `--ls-var-out` crimson ink.
  2. Genuine multi-part drafting (mitered 45° corner hatch squares, chamfered nut/bridge castings with bevel highlights, graduated ruler, graphic scale bar) re-skins seamlessly across `acoustic-conservatory`, `blueprint-technical`, and `clean-studio`.
  3. Exact live physical parity across diagram geometry, `λₙ/2` dimension arrows (`0.325 m`, `0.217 m`, `0.25 m`), top readouts, and KaTeX `f_n` formula pane (`s03.png`, `s04.png`).
- **≥ 3 Adversarial Visual Critiques (Minor Polish):**
  1. `[minor]` `s03-min-L.png` (`n = 1`): Top telemetry bar prints `f₁ = 316.2 Hz` twice side-by-side in ink and crimson; suppress duplicate fundamental readout when `n = 1`.
  2. `[minor]` `s03.png` pulley/weight (`64 N` flat bevel rectangle) lacks the spoked wheel, stanchion, and knurled turned-brass weight detail achieved in `s07.png`.
  3. `[minor]` `s03.png` `MONOCHORD SCALE` origin reads `0` instead of `0 m`, and in `s03-max-L.png` `N₄` sits ~4 px above the dashed pulley wire.

#### B. Interactive Beauty Gate (`interactive-beauty-critic.md` — `65 / 100 · FAIL` [Uncapped `83 / 100`])
- **Hard Veto Checklist (`HV-BEAUTY-01`–`08` + Major Gates):**
  - `HV-BEAUTY-01` (Zero Blocky/Clip-Art Graphics): **PASS** — `s07.png` hardware overhaul cleanly eliminates Round 1's rectangular schematic shortcuts.
  - `HV-BEAUTY-02` (Organic / Physical Material Rendering): **PASS** — Cotton-rag reveal fibers (`s05`), full-width hatched ASME chalk-prediction grid (`s06`), turned-brass weight + spoked pulley (`s07`), exhibition gallery rail + `4×/8×` loupe (`s08`), and monogrammed seminar critique room (`s09`).
  - `HV-BEAUTY-03` (Active `DESIGN.md` Purity & Typography): **FAIL (Major)** — Eyebrows (`allowEyebrows: false`), `#lsThemeSelect` sync, `s06` legend contrast, and `s05` disabled button contrast are fixed; however, at `390×844` mobile (`vp-390x844-s07.png`), linear scaling of the `960×430` SVG shrinks embedded labels (`v = √(T/μ)...`, `0.0 m..1.2 m`, `Fixed nut`, `N₁`, `T = 64 N`) down to **`~4.3–4.7 px` CSS height**, breaching the `≥ 12 px` viewport floor.
  - **`HV-BEAUTY-04` (Zero Collisions, Clipping, or Overflow Across ALL States & Viewports): FAIL (Hard Veto Blocker)** — In **`s07-mid-interaction.png`**, solving Mission 3 (`Enable damping finger on an interior node`) places the blue Finger bullseye handle (`y = 183`) **directly over the crimson `N₁` label (`y = 179`)**, hiding `N₁`; simultaneously, the Probe meter readout card (`x = 330..520, y = 149..207`) sits **directly on top of `N₂`** and overlaps the bridge crest. On `vp-390x844-s07.png`, the wrapped `.ls-ix-chips` `Layers` row leaves a blank bordered strip to the right of `Velocity vectors` while `Traveling waves`, `Tools`, `Pause`, and `Reset` drop below the `844 px` fold.
  - `HV-BEAUTY-05` (Cold Cross-Model Vision Inspection): **PASS (Conditional)** — Multi-state, responsive, and theme captures inspected directly *(minor note: `s05` intermediate ~30% mid-wipe capture omitted and `walk/interact/latency` JSONs predate 11:13 edits)*.
  - `HV-BEAUTY-06` (Anti-Theme-Wash & Anti-Schematic-Icon): **PASS on Labs / Major on `s10.png`** — `s06` flanks and `s07` schematic hardware fixed; `s10.png` summary `field-card` still leaves `~45%` vertical void below bullet 5.
  - `HV-BEAUTY-07` & `R-IMG-07` (Archival Freshness & Provenance — Major Check): **FAIL (Major — caps Dim 4 ≤ 8/14)** — All `12/12` assets in `examples/starter-lesson/assets/` carry `"synthetic": true` (`0` live commercial-safe archival plates sourced via `archive-sourcing.mjs`, and `archive-sourcing.mjs validate --config examples/starter-lesson/domain.config.json` records `count: 0`).
  - `HV-BEAUTY-08` (Full-Fold 16:9 Integrity): **PASS** — Zero bottom clipping across `s01`–`s10` at `1600×900` and `1440×900` (`vp-1440x900-s07.png`).
  - `R-INT-06` (Companion Direct Manipulation): **PASS** — `.ls-dm-handle` controls with explicit directional arrows (`◀/▶` bridge, `▲/▼` hanging weight, finger damper, probe, ruler, `λ` crest, `f` track) verified across `s03`, `s04`, `s07`.
- **6-Dimension Score Table (Baseline 70 → `83 / 100` Uncapped → `65 / 100` Hard-Veto Capped):**
  1. Editorial Art Direction, Material Beauty & Zero Flatness: **26 / 30** *(upgraded `s06` full-width grid, `s07` machined bench/pulley/weight, `s04` axis, `s09` calm crit room; `-4` for `s10` ~45% lower void & `s05` quiet resting rag expanse)*
  2. Typographic Poise & Calm-Pocket Clarity: **14 / 18** *(eyebrows/contrasts/subscripts fixed; `-4` for `s07-mid-interaction` `N₁`/`N₂` collisions, `s06-evaluated` curve crossing `equilibrium` `"m"`, and `390×844` ~4.5 px SVG text)*
  3. Tactile Affordance & Companion Direct Manipulation (`R-INT-06`): **17 / 18** *(`◀/▶` & `▲/▼` arrows, `λ`/`f` handles, `4×/8×` loupe, crit pins; `-1` for `s07-mid-interaction` ruler edge touching bridge & probe box placement)*
  4. Multi-State Geometric Integrity & Archival Freshness (`R-IMG-07`): **8 / 14** *(capped `≤ 8/14` under `R-IMG-07` synthetic-only plates + `HV-BEAUTY-04` `s07-mid-interaction` collisions)*
  5. Active `DESIGN.md` Cohesion & Full-Fold 16:9 Grace: **10 / 10** *(`#lsThemeSelect` sync & `s09` single CTA fixed; crisp 3-theme harmony & `1600×900` full-fold)*
  6. Responsive & Touch Grace: **8 / 10** *(`1440×900` and `768×1024` compose well; `-2` for `390×844` wrapped `Layers` chip border gap & tiny SVG text)*
- **Monograph-Craft Proofs (Round 2):**
  1. `s07.png` / `vp-1440x900-s07.png`: Flanged bolted nut pedestal, grained bench bed, dovetail chamfered brass bridge with `◀ ● ▶` arrows, spoked grooved pulley on cast bracket, and turned-brass cylindrical weight with hook eye, collar, bevel flute, knurl bands, and `▲ ● ▼` arrows — dynamically re-themed across `acoustic-conservatory`, `blueprint-technical`, and `clean-studio`.
  2. `s06.png` / `s06-evaluated.png`: Full-width mitered 45° hatched coordinate plate with dashed `y = 0 equilibrium` axis, tapered wax/chalk stroke, analytical sine curve overlay, translucent error-band fill, and RMSE/NRMSE diagnostic readout (`±0.6 mm, RMSE 0.8 mm, NRMSE 3.5%`).
  3. `s09.png` / `s09-evaluated.png`: Clean two-column seminar critique room with square engraved critic seals (`LU`, `AC`, `PF`), interactive coordinate pins (`1`, `2`, `3`), 3-part `Observation / Tension / Next Move` cards, deterministic `100% Full Credit` checklist, and single non-redundant `Connect Gemini Key for Live AI Panel →` footer action.
- **Adversarial Visual Findings (Round 2):**
  1. **`[blocker]` (`HV-BEAUTY-04`) `s07-mid-interaction.png` (`packages/slide-kit/labs/discovery-sandbox-kit.js:985,1012-1015,692-712`):** Enabling the Node-damping finger at interior node `N₁` places the blue finger handle (`y = 183`) squarely on top of `N₁` (`y = 179`), obscuring `N₁`; simultaneously, the Probe meter readout card (`boxX = 330..520, boxY = 149..207`) obscures `N₂` and overlaps the bridge top, while the Ruler (`y = 264`) touches the bridge left flank. *Fix:* Render interior `N₁..Nₙ₋₁` labels below the string/envelope (like `s03.png`) away from the top finger path, and flip/elevate the Probe readout box when `N₁..Nₙ₋₁` or bridge x-ranges lie beneath it.
  2. **`[major]` (`HV-BEAUTY-03` / `HV-BEAUTY-04`) `vp-390x844-s07.png`:** Scaling the `960 px` wide bench SVG into `~358 px` width drops SVG text to `~4.3–4.7 px` CSS pixels (`< 12 px` floor), and `.ls-ix-chips` (`Layers`) wraps `Traveling waves` below row 1 leaving a half-empty bordered strip on the right. *Fix:* Use unboxed `2×2` grid buttons on `≤680px` viewports and provide responsive compact viewBox typography or horizontal scroll pan on mobile SVGs.
  3. **`[major]` (`R-IMG-07` / `HV-BEAUTY-07`) `examples/starter-lesson/assets/*.json`:** All 12 plates are synthetic (`"synthetic": true`), with `0` real commercial-safe museum plates sourced via `archive-sourcing.mjs` (`validate --config examples/starter-lesson/domain.config.json` returns `count: 0`). *Fix:* Source ≥3 cleared open-archive plates (e.g., Wellcome/LoC/Commons Chladni plates, historical monochords, acoustic treatises) or document explicit standalone offline demo scope in `domain.config.json` / `archive-sourcing.mjs`.
  4. **`[major]` (`s10.png`):** Five bullets occupy only the upper half of the dark `field-card`, leaving `~45%` blank `#101214` void above the footer hairline. *Fix:* Add a structured compact 2-column or key-law visual summary / benchmark callout block or tighter vertical centering inside `.ls-sl-fieldcard`.
  5. **`[minor]` `s06-evaluated.png`:** At `x = L`, both curves cross directly over the `"m"` of `"y = 0 equilibrium"`. *Fix:* Move `"y = 0 equilibrium"` slightly inward/above the axis (`text-anchor="end"` offset left of `x = 0.96L` or inside a subtle plate halo pill).
  6. **`[minor]` `s08-evaluated.png`:** Placing exhibits adds `01..04` beneath `AC-01..AC-04`, wrapping `4×/8× Loupe` onto 2 lines on placed cards only; evaluation text touches `~2 px` from shell bottom edge; resting thumbnails shrink plate subtitles to `~5 px`.
  7. **`[minor]` `s05` & Telemetry Logs:** `s05` lacks an intermediate `~30%` brush-wipe capture between `0%` (`s05.png`) and `100%` (`s05-revealed.png`); `scratch/audit-shots/{walk,interact,latency,audit-telemetry}.json` still hold `10:40` pre-fix timestamps rather than refreshed Round 2 runs.

---

### Round 2 Psychometric Audit (`examples/starter-lesson/spec.json` — `97 / 100 · PASS`)

- **Deterministic Lint:** `node packages/scripts/lint/quiz-lint.mjs examples/starter-lesson/spec.json` → `[PASS] quiz-lint ACOU-101 n=10 dist=[2,3,3,2] longest=2 abs=0 clang=0 (blockers: 0, majors: 0, minors: 0)`.
- **Hard Veto Gate Checklist (`R-QZ-01`–`07`):** **0 Hard Vetoes (`PASS`)**
  - `R-QZ-01` (Alignment, Factual Truth, Single Key, `slideRef`): **PASS** — Every formula derivation (`Q02` = $316.23/1.20 = 263.5\text{ Hz}$, `Q03` = $\sqrt{4} = 2$, `Q04` = $240/360 = 0.67\text{ m}$, `Q05` = $5+1=6$ nodes & $0.90/5=0.180\text{ m}$, `Q06` = $L/4 \implies 4, 8, 12$, `Q07` = even modes at $L/2$, `Q09` = bridge coupling fault, `Q10` = brace mass/stiffness trade-off) is 100% accurate with 1 defensible key, accurate `slideRef` (`2–9`), and balanced Outcome spread `[3, 2, 2, 3]`.
  - `R-QZ-02` (Cognitive Rigor): **PASS** — Independent rating yields **80% (`8/10`) Apply / Analyze / Evaluate (`40%` Apply `Q02–Q05`, `40%` Analyze/Evaluate `Q06, Q07, Q09, Q10`)** and `20%` (`2/10`) Understand (`Q01, Q08`), `0%` pure Remember (`DOK 1`). Clears `≥ 60%` DOK 2–3 cleanly.
  - `R-QZ-03` (Stem Discipline & Cover-the-Options): **PASS** — Self-contained stems, zero shared option prefixes (`Q03`, `Q04`, `Q06` fixed), positive phrasing throughout.
  - `R-QZ-04` (Anti-Test-Wiseness, Parity, Beginner Elimination): **PASS** — Keys `[2, 3, 3, 2]`, 0 consecutive runs ≥3, max length ratio `1.16×` (`Q01`), monotonic numerical ordering (`Q02, Q03, Q04`), plural parity fixed (`Q07`), `Q09` Beginner Elimination lexical giveaway eliminated.
  - `R-QZ-05` (Diagnostic Misconceptions & `optionWhy[]`): **PASS** — Complete 4-item `optionWhy[]` + synthesizing `why` targeting genuine acoustics errors on all 10 items.
  - `R-QZ-06` (Zero Cloning / Cross-Cueing): **PASS** — `Q05` (`0.90 m, n=5`) no longer clones Slide 5 (`0.80 m, n=4`); `Q06` (`L/4` pluck) no longer clones Slide 6 (`n=3`) or HW (`L/5` A3 spectrograph); `Q09` (bridge fault) no longer clones Slide 8's 4-stage list.
  - `R-QZ-07` (Closed-Book Integrity): **NOTE** — `spec.json` enforces closed-book `/quiz` schema; standalone `examples/starter-lesson/index.html` routes `quizUrl` to `./index.html?slide=10` since it omits a standalone `quiz.html`.
- **8-Dimension Score Table (`97 / 100 · 5/5 · PASS`):**
  1. Factual, Mathematical & Domain Accuracy: **20 / 20**
  2. Lesson Provenance, Relevance & Exact `slideRef`: **14 / 15** *(-1 minor: `Q06` `L/4` pluck suppression is taught in Slide 7 narration & Slide 10 summary rather than interactive UI on Slide 7)*
  3. Constructive Alignment & Blueprint Balance: **14 / 15** *(`[3, 2, 2, 3]`, zero cloning; -1 minor: `Q10` tests bracing trade-off under Outcome 3)*
  4. Cognitive Rigor (Bloom / DOK & Vignettes): **15 / 15**
  5. Stem Craft & Cover-the-Options Clarity: **10 / 10**
  6. Diagnostic Distractor Plausibility: **9 / 10** *(-1 minor: `Q06` option D & `Q07` option D share parallel `"High overtones above ... regardless of ..."` wording)*
  7. Psychometric Hygiene: **10 / 10**
  8. Corrective Feedback (`optionWhy[]` + `why`) & Craft: **5 / 5**
- **Outcome Blueprint Matrix:**
  - `0` (Wave speed & harmonic frequency math): `Q02, Q03, Q04` (**3** — Apply, DOK 2)
  - `1` (Stationary node & antinode prediction): `Q01, Q05` (**2** — Understand DOK 2, Apply DOK 2)
  - `2` (Pluck position & finger damping): `Q06, Q07` (**2** — Analyze, DOK 3)
  - `3` (Energy-transfer chain & coupling): `Q08, Q09, Q10` (**3** — Understand DOK 2, Analyze DOK 3, Evaluate DOK 3)

---

### Round 2 `DESIGN.md` Theme Portability & Plugin Verification — `PASS`

- **Deterministic Checks Executed After Round 2 Edits:**
  - `node scripts/check-decontamination.mjs` → `PASS: Decontamination check clean (123 files scanned, 0 leaks).`
  - `node packages/themes/compile-design-md.mjs --in examples/starter-lesson/DESIGN.md --check` → `PASS: Theme "acoustic-conservatory" (1.0.0) validated — 40 WCAG AA contrast checks passed (min body 5.46:1, min accent 5.08:1, minFontPx 12px).`
  - `node packages/scripts/lint/spec-lint.mjs examples/starter-lesson/spec.json` → `[PASS] spec-lint ACOU-101 (blockers: 0, majors: 0, minors: 0)`
  - `node packages/scripts/lint/quiz-lint.mjs examples/starter-lesson/spec.json` → `[PASS] quiz-lint ACOU-101 n=10 dist=[2,3,3,2] longest=2 abs=0 clang=0`
  - `node packages/scripts/lint/hw-lint.mjs examples/starter-lesson/spec.json` → `[PASS] hw-lint ACOU-101 pts=20 types=[plate-hunt, loupe-check, table-challenge, field-check]`
  - `node packages/scripts/lint/design-audit.mjs examples/starter-lesson/index.html` → `PASS (blockers: 0, majors: 0, minors: 0)`
- **`open-archive-media-sourcing/SKILL.md`:** Round 1 omission fixed (`${LESSON_STUDIO_ROOT}` vs `${COURSE_ROOT}` Path Resolution callout and `${LESSON_STUDIO_ROOT}/` CLI prefixes present on lines 19–22, 52, 58, 72, 95–97). Minor residual CLI doc mismatch: `SKILL.md` uses `--media-types` (line 60) and `--historical-note` (line 85), whereas `packages/scripts/assets/archive-sourcing.mjs` reads `--type` (line 2005) and `--context` (line 2287).

---

### Remaining Priority Fixes to Clear Interactive Beauty `≥ 95 / 100 PASS`

1. **Fix `s07-mid-interaction.png` Overlay Collisions (`HV-BEAUTY-04` Blocker):** Move interior `N₁..Nₙ₋₁` node labels in `discovery-sandbox-kit.js` below the node/envelope (`y ≈ STRING_Y + 26` or below the dashed envelope) away from the upper Finger handle (`y = STRING_Y - 22`), and flip/offset the Probe readout card leftward or above the wave when positioned near interior nodes or the bridge.
2. **Fix Mobile `390×844` Chip Row & SVG Text Floor (`HV-BEAUTY-03` / `HV-BEAUTY-04` Major):** Unwrap `.ls-ix-chips` into a `2×2` grid on `≤680px` phones (removing the broken partial border row) and prevent SVG text from scaling under readable legibility on `390×844` (e.g., compact mobile bench framing / larger SVG font-size / scrollable SVG container).
3. **Resolve `R-IMG-07` Archival Freshness & `s10.png` Void (`Majors`):** Replace synthetic-only plates on `s02`/`s08` with ≥3 real commercial-safe museum plates fetched via `archive-sourcing.mjs` (or declare explicit standalone demo scoping) and rebalance `s10.png` `.ls-sl-fieldcard` to eliminate the `~45%` bottom void.
4. **Refresh Automated Headless Logs + Polish Minors:** Re-run `lesson-walk.mjs`, `lesson-interact.mjs`, and `lesson-latency.mjs` after final fixes so telemetry timestamps match the final PNGs; add `s05` ~30% mid-wipe capture; offset `y = 0 equilibrium` label slightly left of `x = L` in `s06-evaluated.png`.

---
---

# Round 1 Historical Baseline (2026-11-30 · Retained for Provenance)

**Audit Date:** 2026-11-30  
**Auditor Role:** Cold, zero-context cross-model adversarial critic (`wave3-cold-critic`)  
**Target Scope:** `/Volumes/Loadstar/Code/lesson-studio/` (`examples/starter-lesson/`, `scratch/audit-shots/*.png`, `plugin.json`, `rules/AGENTS.md`, `skills/{interactive-lesson-pipeline,editorial-course-design-system,open-archive-media-sourcing}/SKILL.md`)  
**Rubrics Applied:** `critics/interactive-beauty-critic.md`, `critics/diagram-critic.md`, `critics/quiz-critic.md`, `examples/starter-lesson/DESIGN.md`

---

## Overall Verdict: `FAIL`

While `lesson-studio` demonstrates strong architectural fundamentals — genuine CSS cascade-layer `DESIGN.md` portability across player chrome and live SVG diagrams, crisp KaTeX math, a clean `16:9` container-query shell without bottom clipping at `1600×900`, and zero domain-leakage across 123 files — an uncompromising cold inspection against the canonical critic rubrics finds **Hard Vetoes and Major defects** in three audited gates (**Interactive Beauty**, **ASME Diagram Quality**, and **Psychometric Quiz Craft**). None of the three scored gates clears its `≥ 94` / `≥ 95` ship bar or `0` Hard Veto requirement today.

### Scoreboard

| Audit Gate | Verdict | Score | Uncapped Rubric Subtotal | Gate Threshold | Primary Driving Factors |
|---|---|---:|---:|---|---|
| **Interactive Beauty** (`interactive-beauty-critic.md`) | **FAIL** | **65 / 100** *(3/5)* | 76 / 100 | ≥ 95 / 100 + 0 HV | `HV-BEAUTY-05` (missing mid-interaction, revealed, `1440×900`, `768×1024`, `390×844` captures), `HV-BEAUTY-06` (`>40%` empty void on `s06.png`; rectangular schematic apparatus on `s07.png`), `HV-BEAUTY-03` (`allowEyebrows: false` breached on 4 labs; low-contrast legend on `s06.png`), `s08.png` thumbnail leaks, `s09.png` duplicate CTA. |
| **ASME Diagram Quality** (`diagram-critic.md`) | **FAIL** | **65 / 100** *(3/5)* | 86 / 100 | ≥ 94 / 100 + 0 HV | `HV-DIAG-04` (only default state captured; `min`, `max`, and `n=1/3/4` discrete harmonic screenshots absent). Visual craft on `s03.png` (`86/100`) held back by `f2`/`λ2` non-subscript labels, `N0`/`N2` tight vertex crowding, inside-border UI prompt, and sparser axis/readouts on `s04.png`. |
| **Psychometric Quiz Craft** (`quiz-critic.md`) | **FAIL** | **65 / 100** *(3/5)* | 81 / 100 | ≥ 95 / 100 + 0 HV | `R-QZ-04` (Q09 fails Beginner Elimination via start/end lexical cues; Q03 out-of-order factors), `R-QZ-06` (Q05 clones Slide 5 `0.80 m, n = 4`; Q06 repeats Slide 6 `n = 3`), `R-QZ-02` (over-tagged DOK/Bloom), `R-QZ-01` (Outcome 2 at `1/10`, pluck position untested). |
| **`DESIGN.md` Theme Portability** | **PASS** | — | 40 / 40 WCAG AA | Clean token compile + live skinning | `compile-design-md.mjs --check` exits `0` (`min body 5.46:1`, `min accent 5.08:1`); `blueprint-technical` and `clean-studio` genuinely transform player chrome, paper/plates, and SVG geometry/colors. Minor UI sync bug on `#lsThemeSelect`. |
| **Plugin & Standalone Shareability** | **PASS** | — | — | Clean plugin + symlinkable skills | `plugin.json` & `rules/AGENTS.md` cleanly structured; `14/14` skill routing verified; `0` decontamination leaks across 123 files; self-contained `references/`. Minor CLI `${LESSON_STUDIO_ROOT}/` prefix omission in `open-archive-media-sourcing/SKILL.md`. |

---

## 1. Visual Inspection of Rendered `1600×900` Screenshots (Interactive Beauty & ASME Diagram Craft)

All 13 requested `1600×900` PNGs (plus `s02.png`) in `scratch/audit-shots/` were directly inspected by eye. Starting from the mandatory **70-point clean baseline**, points above `70` reflect actively observed editorial, typographic, and drafting craft.

### Hard Veto Checklists

#### `interactive-beauty-critic.md` (`HV-BEAUTY-01`–`08`)
- **`HV-BEAUTY-01` (Zero Blocky/Clip-Art Graphics):** **CONDITIONAL PASS (borderline on `s07`)** — `s01.png`, `s02.png`, `s03.png`, `s09.png` show museum/monograph quality plates and drafting; `s07.png` relies on flat rectangular shapes for the nut, bench beam, and `64 N` block.
- **`HV-BEAUTY-02` (Authentic Material Rendering):** **PASS** — `s05.png` uses textured rag paper (no lottery-ticket foil), `s04.png` uses crisp vellum with brass handles, `s09.png` renders a two-column seminar critique room (zero SaaS chat bubbles).
- **`HV-BEAUTY-03` (Active `DESIGN.md` Purity & Typography):** **FAIL** — `examples/starter-lesson/DESIGN.md` sets `"allowEyebrows": false`, yet `s05.png`, `s06.png`, `s08.png`, and `s09.png` display stacked uppercase eyebrows (`LS-I1 · ...`, `LS-I2 · ...`, `LS-I4 · ...`, `LS-I9 · ...`, `REFERENCE CRITIQUE`). Additionally, `s06.png`'s disabled legend `Exact 10·sin(3πx/L)` renders in low-contrast gray on ivory, visually below `4.5:1`.
- **`HV-BEAUTY-04` (Zero Collisions, Clipping, or Overflow):** **PARTIAL / UNVERIFIED BEYOND `1600×900`** — Inside the `1600×900` resting captures, zero buttons or panels clip below `#plStage`; however, in `s07.png` the `N` node label crowds the node circle and envelope intersection, and in the left thumbnail rail slide `04` wraps `λ)` onto an orphan line while slide `09` clips at the rail fold.
- **`HV-BEAUTY-05` (Cold Multi-State Capture Protocol):** **FAIL (Hard Veto)** — `scratch/audit-shots/` contains **only** `1600×900` resting screenshots. Required **mid-interaction** (`s05` wiped, `s06` sketched, `s07` pocket tool deployed/dragged, `s08` sequenced), **revealed/evaluated**, `1440×900`, `768×1024` tablet, and `390×844` mobile screenshots are absent.
- **`HV-BEAUTY-06` (Anti-Theme-Wash & Anti-Blank-Void):** **FAIL (Hard Veto)** — `s06.png` leaves `> 40%` uncomposed empty beige margin flanking a centered prediction box; `s07.png` exhibits programmer-SVG flatness in its plain rectangular nut, bench rail, and tension block; `s10.png` leaves `~45%` vertical void below bullet 5.
- **`HV-BEAUTY-07` / `R-IMG-07` (Archival Freshness vs Synthetic Plates):** **MAJOR** — All 12 assets under `examples/starter-lesson/assets/` are disclosed synthetic plates (`"synthetic": true`), meaning the open-archive sourcing workflow is not exercised in the starter lesson itself, and `s08.png` repeats identical `"Acoustic Conservatory Visual Lab (CC0)"` credits across all 6 candidate cards.
- **`HV-BEAUTY-08` (Full-Fold 16:9 Compositional Integrity):** **PASS** — Every slide `s01`–`s10` composes cleanly within the `1600×900` player frame without vertical scrolling or bottom transport-bar overlap.

#### `diagram-critic.md` (`HV-DIAG-01`–`04`)
- **`HV-DIAG-01` (Zero Theme-Washed Programmer SVGs / Schematic Icons):** **PASS on `s03.png` (`86/100` visual craft)** — `s03.png` exhibits genuine multi-part drafting (tapered nut/bridge castings, graduated metric scale, pulley wheel, graphic scale bar, bevel shading, mitered 45° hatch border). `s04.png` is noticeably sparser (missing horizontal scale ticks).
- **`HV-DIAG-02` (Zero Label-Over-Busy-Geometry & Zero `>30%` Dead Void):** **PASS on `s03.png`** — No labels overlap dense curves; composition is well balanced inside the split right plate.
- **`HV-DIAG-03` (Multi-State Collisions / Proportional Parity / `R-SYS-14` / `R-SYS-21`):** **PASS on default `s03.png`** — Zero `ABCD/1234` border letters, zero bottom-right title-block cartouche, `dedupeControls: true` suppresses duplicate length slider.
- **`HV-DIAG-04` (Mandatory Multi-State Inspection):** **FAIL (Hard Veto)** — Only default state (`n = 2, L = 0.65 m, T = 64 N`) was captured. `min` (`L ≈ 0.30 m, n = 1, T = 36 N`), `max` (`L = 1.00 m, n = 4, T = 100 N`), and discrete harmonic states (`n = 3, 4`) are absent, making multi-state collision verification impossible.

### Dimension Score Breakdowns

#### Interactive Beauty (`76/100` uncapped → `65/100` Hard-Veto Capped · `FAIL`)
| Dimension | Max | Score | Notes |
|---|---:|---:|---|
| 1. Editorial Art Direction, Material Beauty & Zero Flatness | 30 | 21 | Strong editorial craft on `s01`, `s02`, `s03`, `s04`, `s09`; offset by `s06` huge empty flanks, `s07` rectangular nut/beam/weight, `s05` blank cover expanse, `s10` 45% bottom void. |
| 2. Typographic Poise & Calm-Pocket Clarity | 18 | 13 | Clean `Archivo`/`Literata`/`IBM Plex Mono` & KaTeX; docked for `allowEyebrows: false` violations (`s05/s06/s08/s09`), faint legend (`s06`), `f2`/`f_2` non-subscripts (`s03`/`s07`), `N` crowding (`s07`), tiny card PNG text (`s08`). |
| 3. Tactile Affordance & Companion Direct Manip (`R-INT-06`) | 18 | 14 | Clean `.ls-dm-handle` bullseye handles on `s03`, `s04`, `s07`; docked for missing vertical directional cues on `s07` hanging weight & missing `y = 0` centerline on `s06`. |
| 4. Multi-State Geometric Integrity & Archival Freshness | 14 | 10 | `1600×900` resting geometry clean; penalized for missing mid-interaction/revealed states, synthetic-only plates, and `s08` card leak (`(Repeats Stage 02)`, `(Off-Theme)`). |
| 5. Active `DESIGN.md` Cohesion & Full-Fold 16:9 Grace | 10 | 9 | Crisp Three-Surface separation and zero bottom clipping at `1600×900`; `-1` for stale `<select>` label during theme switches and `s09` duplicate CTA. |
| 6. Responsive & Touch Grace | 10 | 9 *(unverified)* | Desktop hit targets look well-sized (`≥44 px` handles/chips), but `768×1024` & `390×844` captures were omitted (`HV-BEAUTY-05` cap applies). |

#### ASME Diagram Quality on `s03.png` (`86/100` uncapped → `65/100` Hard-Veto Capped under `HV-DIAG-04` · `FAIL`)
| Category | Max | Score | Notes |
|---|---:|---:|---|
| 1. Editorial Art Direction, Compositional Poise & Substrate Beauty | 30 | 26 | Genuine acoustic monograph feel across `DESIGN.md`, `blueprint-technical`, and `clean-studio`; slightly undercut by inside-frame instructional line and `s04` sparsity. |
| 2. ASME/ISO Engraving Craft & Zero Schematic Shortcuts | 25 | 22 | Multi-weight lines, mitered 45° hatch frame, graduated ruler, machined pulley, chamfered nut/bridge castings, `MONOCHORD SCALE` bar. |
| 3. Typography, Calm-Pocket Placement & ASME Leader Discipline | 20 | 16 | Crisp arrowheads & extension air gaps; docked for `f2`/`λ2`/`f1` non-subscripts, `N0`/`N2` tight vertex crowding, and crimson `N1` mismatch vs dark `N0`/`N2`. |
| 4. Mechanical, Physical & Proportional Scale Integrity | 15 | 13 | Coupled nut/bridge/pulley vertices, accurate graphic scale bar; minor `λ/2 = 0.33 m` vs exact `0.325 m` rounding. |
| 5. Companion Direct Manipulation, Substrate Cohesion & 16:9 Fit | 10 | 9 | Smooth `.ls-dm-handle` on bridge, `dedupeControls: true`, zero clipping at `1600×900`. |

---

### Per-Screenshot Visual Observations (Craft Proofs + Findings by Severity)

#### `s01.png` — Cover (`acou101-s01`)
- **Craft Proofs:** Full-bleed high-resolution cello bridge & soundboard plate (`plate-cover-conservatory.jpg`) with natural warm standing-wave motion envelopes; high-contrast Literata/Archivo typography anchored in the dark lower-left shadow pocket; clean `ACOU 101` brass player chrome and dock.
- **Minors:**
  - `[minor]` Uppercase `ACOU 101` tag sits above the cover heading despite `"allowEyebrows": false` in `DESIGN.md`.
  - `[minor]` In the left thumbnail rail, Slide `04` wraps `"Wave Speed Machine (v = f"` onto an orphan `"λ)"` line, and Slide `09` clips slightly at the bottom scroll edge of the rail.

#### `s02.png` *(supplementary visual check)* — Opening Plate (`acou101-s02`)
- **Craft Proofs:** Sharp overhead Chladni sand-nodal studio plate mounted uncropped inside the dark `--ls-surface-stage` frame with `4×/8×` loupe, fullscreen, and `i`-flip icons; two brass click-only `+` sparkle markers placed cleanly on the nodal ridge and central antinode.
- **Minors:**
  - `[minor]` Left text column leaves ~40% open vertical ivory space beneath paragraph 2; asset provenance is synthetic (`"synthetic": true`) rather than an archival Chladni plate.

#### `s03.png` — ASME Harmonic Diagram + LaTeX (`acou101-s03`)
- **Craft Proofs:**
  1. Left pane renders KaTeX $f_n = \frac{n}{2L}\sqrt{\frac{T}{\mu}}$ cleanly inside a recessed Spruce-Ivory plate (`#F5EFE0` / `#E5DAC2` border) paired with a 4-symbol italic `where` glossary.
  2. Right ASME plate drafts a mitered 45° hatched double-rule border (zero `ABCD/1234` letters, zero bottom-right cartouche), graduated `0.0 m–1.0 m` scale bar, chamfered nut/bridge castings, pulley wheel, and `MONOCHORD SCALE` graphic bar.
  3. On-graphic `.ls-dm-handle` brass bullseye is anchored directly to the bridge foot while `dedupeControls: true` suppresses redundant length sliders in the chip dock below.
- **Blockers:**
  - `[blocker]` (`HV-DIAG-04`) Missing `min` (`L ≈ 0.30 m, n = 1, T = 36 N`), `max` (`L = 1.00 m, n = 4, T = 100 N`), and discrete harmonic (`n = 3, 4`) screenshots in `scratch/audit-shots/`.
- **Majors:**
  - `[major]` Top plate readouts and formula strip render `f2`, `λ2`, `f1` with inline numerals instead of proper subscripts (`f₂`, `λ₂`, `f₁`), clashing with `n = 2 (2f₁)` in the adjacent button bar.
- **Minors:**
  - `[minor]` `N0` touches/crowds the top tip of the left nut post, `N2` sits tightly over the bridge vertex dot, and `N1` uses crimson (`--ls-var-out`) while `N0`/`N2` use dark slate ink.
  - `[minor]` `Drag the brass bridge to test how speaking length L shifts pitch.` is a UI usage hint placed inside the formal hatched ASME frame; `λ/2 = 0.33 m` rounds `0.325 m` at `L = 0.65 m`.

#### `s04.png` — Equation Machine (`acou101-s04`)
- **Craft Proofs:** Clean 3-tier KaTeX substitution panel (`01 · Symbolic law`, `02 · Live substitution`, `03 · Evaluated result [=]` `20.0 m/s`) synchronized with two `.ls-dm-handle` drag rings (`λ` crest handle and `f` oscillation track) and bottom `[1]`/`[2]` precision vernier steppers.
- **Majors:**
  - `[major]` Compared with `s03.png`, the `EQUATION PLATE · WAVE PROPAGATION` SVG is sparse: it lacks a graduated meter axis beneath the wave, leaves a wide empty gap above the `Oscillation rate` track, and formats `8.0 Hz` in the equation/SVG vs `8 Hz` on the slider readout.

#### `s05.png` — Tactile Reveal (`acou101-s05`, `LS-I1`)
- **Craft Proofs:** Textured rag cotton-paper reveal sheet avoids tacky metallic foil (`HV-BEAUTY-02`); prediction-gated workflow (`Step 1 · Predict before revealing`) cleanly prevents blind wiping before commitment; full-fold fit at `1600×900`.
- **Blockers:**
  - `[blocker]` (`HV-BEAUTY-05`) Mid-wipe (`~30%` cleared) and revealed (`100%` + verification pins) screenshots are missing.
- **Majors:**
  - `[major]` (`HV-BEAUTY-03`) Stacked uppercase eyebrow `LS-I1 · NODAL ENERGY MAP` violates `DESIGN.md` `"allowEyebrows": false`.
  - `[major]` Disabled `Reveal Remaining Plate` button uses dark text over muted olive-brown (`~3.0:1` visual contrast), while the right column below `Evidence markers 0 / 3` and the resting rag canvas (~85% flat beige) leave large low-interest expanses.

#### `s06.png` — Draw-Predict (`acou101-s06`, `LS-I2`)
- **Craft Proofs:** Mitered 45° hatched border framing the prediction grid, clear axis titles (`Transverse displacement y (mm)` / `String position (x / L)`), tactile `Start` origin pin at `(0, 0)`, and bottom `Compare to Reference` / `Reset` controls.
- **Blockers:**
  - `[blocker]` (`HV-BEAUTY-06`) Centered chart plate occupies only ~55% width of the stage container, leaving **`> 40%` uncomposed empty beige margin** on left and right sides.
  - `[blocker]` (`HV-BEAUTY-05`) Drawn mid-sketch and post-compare overlay screenshots are missing.
- **Majors:**
  - `[major]` **Missing `y = 0` equilibrium gridline & tick:** `yRange: [-12, 12]` splits into 5 steps (`-12, -7.2, -2.4, 2.4, 7.2, 12`), leaving NO zero-axis reference line on a task specifically asking learners to sketch standing-wave zero-displacement nodes!
  - `[major]` (`HV-BEAUTY-03`) Top-right `Exact 10·sin(3πx/L)` legend renders in pale low-contrast gray on ivory, and stacked `LS-I2 · STANDING-WAVE PREDICTION` eyebrow breaches `"allowEyebrows": false`.

#### `s07.png` — Discovery Sandbox (`acou101-s07`, `LS-I3`)
- **Craft Proofs:** Rich interactive feature density inside `1600×900` with zero clipping: 3 quiet numbered discovery missions, 6-cell tabular-nums telemetry readout strip, two-row instrument rack (`Harmonic n`, `String gauge μ`, `Layers`, `Tools`, `Pause`, `Reset`), and dual on-canvas `.ls-dm-handle` controls (bridge + tension mass).
- **Blockers:**
  - `[blocker]` (`HV-BEAUTY-05` / `HV-BEAUTY-06`) Mid-interaction/tool-deployed screenshots are missing, AND the SVG bench apparatus falls back to plain geometric rectangles (single rectangle nut post, flat bar bench, plain square `64 N` block inside a bare double-line border) — markedly less refined than `s03.png`.
- **Majors:**
  - `[major]` Telemetry & formula print raw underscore `f_2` (`f_2 = (n/2L)v`, `Frequency f_2`) instead of proper subscript `f₂`.
  - `[major]` Node label `N` touches the node marker ring and sits inside the X-crossing of the dashed standing-wave envelope rather than in an open calm pocket; the hanging `64 N` tension handle omits vertical `▲/▼` drag affordance arrows (`R-INT-06`).
- **Minors:**
  - `[minor]` `Protractor` tool appears in the string sandbox rack despite the 1D transverse string lacking an angular measurement mission.

#### `s08.png` — Curation Wall (`acou101-s08`, `LS-I4`)
- **Craft Proofs:** Clean 4-slot curation rail (`01 Opener`..`04 Closer`), `Your Sequence` / `Master Reference` toggle, 1-sentence rationale input with live word counter, 6-card dark-stage candidate tray with `object-fit: contain` uncropped thumbnails and per-card `4×/8× Loupe` buttons.
- **Blockers:**
  - `[blocker]` (`R-PED-09` Pre-Reveal Answer Leak) Candidate cards `AC-05` and `AC-06` openly disclose the curation cuts before the learner evaluates anything: `AC-05` is titled `"Standing-Wave Alternate Crop"` with embedded PNG header `"Zoomed Standing-Wave Modes (Repeats Stage 02)"`, and `AC-06` embeds `"Mechanical Supply Air-Handler Plan (Off-Theme)"` directly on the thumbnail!
  - `[blocker]` (`HV-BEAUTY-05`) Sequenced/evaluated state capture is missing.
- **Majors:**
  - `[major]` (`HV-BEAUTY-03`) Stacked `LS-I4 · ACOUSTIC SIGNAL CHAIN` eyebrow breaches `allowEyebrows: false`; embedded PNG subtitles inside the 6 tray thumbnails shrink to `~5–7 px` at resting card width.
- **Minors:**
  - `[minor]` All 6 items display identical `"Acoustic Conservatory Visual Lab (CC0)"` attribution; disabled `Evaluate Sequence` button text sits dark-on-muted-gray.

#### `s09.png` — Virtual Crit (`acou101-s09`, `LS-I9`)
- **Craft Proofs:** Grounded editorial seminar workspace (zero SaaS chat bubbles!), uncropped spruce soundboard elevation with crisp clickable coordinate pins (`1`, `2`, `3`), engraved square critic monogram seals (`LU`, `AC`, `PF`), structured `Observation / Tension / Next Move` critique cards, and 3-item `100% Full Credit` deterministic self-audit checklist.
- **Majors:**
  - `[major]` **Duplicate CTA clutter:** `"Connect Gemini Key for Live AI Panel →"` renders **twice** on the exact same screen (top-right of workspace strip AND bottom-left footer bar), alongside an `"AI Pass"` header button.
  - `[major]` (`HV-BEAUTY-03`) Stacked `LS-I9 · CONSERVATORY CRITIQUE PANEL` and `REFERENCE CRITIQUE` uppercase eyebrows breach `DESIGN.md` `"allowEyebrows": false`.
- **Minors:**
  - `[minor]` `plate-crit-soundboard.png` pre-bakes all four anatomical labels directly into the illustration (`SOUNDHOLE PORT`, `X-BRACE CROSSING JOINT`, `BRIDGE & BONE SADDLE`, `LOWER-BOUT MONOPOLE`), reducing pin discovery surprise; self-audit checkboxes sit tight against the bottom hairline.

#### `s10.png` — Summary Field Card (`acou101-s10`)
- **Craft Proofs:** Deep ebony stage card with clean display heading, brass rule, 5 concise plain-English takeaways using clean Unicode math (`λₙ`, `√(T / μ)`, `fₙ`), zero eyebrows (`R-PL3-05`), zero `"Up next"`, and a single crisp bottom-right `Finish Lesson →` button.
- **Majors:**
  - `[major]` (`HV-BEAUTY-06` blank-void check) Having 5 compact bullets leaves the lower `~45%` of the dark card frame completely empty above the footer line.

#### Theme-Switching Proof Screenshots (`s03-theme-*.png`, `s07-theme-*.png`)
- **Craft Proofs:** Switching to `blueprint-technical` (`#F7F9FB` drafting paper, `#121A22` slate navy stage, `#EDF3F8` cool vellum plate, amber/cyan vector accents) and `clean-studio` (`#FAFAFA` gallery white, `#141518` deep graphite stage, `#F2F3F6` stone plate, cobalt/forest-teal vector accents) transforms **both** the outer player shell **and** the inner SVG diagrams/sandboxes (`s03` monochord + `s07` sandbox bench, waves, castings, handles, and typography) seamlessly without CSS leakage.
- **Majors:**
  - `[major]` **Theme `<select>` UI Desync:** In all four screenshots (`s03-theme-blueprint-technical.png`, `s03-theme-clean-studio.png`, `s07-theme-blueprint-technical.png`, `s07-theme-clean-studio.png`), the top-right theme selector still visibly displays `Acoustic Conservatory (DESIGN.md)` instead of `Blueprint Technical` or `Clean Studio` because programmatic `LessonStudioApplyTheme()` / `setTheme()` does not sync `#lsThemeSelect.value`.

---

## 2. Psychometric Audit of the 10-Question Quiz (`examples/starter-lesson/spec.json`)

Deterministic lint (`node packages/scripts/lint/quiz-lint.mjs examples/starter-lesson/spec.json`) reports:
`[PASS] quiz-lint ACOU-101 n=10 dist=[2,3,3,2] longest=2 abs=0 clang=0 (blockers: 0, majors: 0, minors: 0)`.

However, manual first-principles psychometric review against `critics/quiz-critic.md` (`R-QZ-01`–`R-QZ-07`) reveals real substantive flaws masked by clean JSON metrics:

### Hard Veto Gate Checklist (`R-QZ-01`–`R-QZ-07`)
- **`R-QZ-01` (Factual Truth, Single Key, `slideRef`, Alignment):** **PASS on Factual Accuracy / MAJOR on Alignment Skew** — Every physics derivation (`Q02` = $316.23 / 1.20 = 263.5\text{ Hz}$, `Q03` = $\sqrt{4} = 2$, `Q04` = $240/360 = 0.67\text{ m}$, `Q05`–`Q10`) is 100% accurate with 1 defensible key and accurate `slideRef` (`2–9`). However, Outcome coverage is skewed (`[3, 3, 1, 3]`): Outcome 2 receives only `Q07` (pluck position is untested in the quiz), while `Q10` (X-brace trade-off) stretches Outcome 3 (`signal-chain sequencing`).
- **`R-QZ-02` (Cognitive Rigor `≥ 60%` DOK 2–3 Apply/Analyze/Evaluate):** **MAJOR / FAIL** — Re-rating items independently of self-assigned JSON `bloom`/`dok` tags shows `Q05`, `Q06`, and `Q09` are on-deck recalls rather than fresh transfer/analysis, yielding `50%` (`5/10`: `Q02, Q03, Q04, Q07, Q10`) genuine Apply/Analyze/Evaluate vs the `≥ 60%` requirement.
- **`R-QZ-03` (Stem Discipline & Cover-the-Options):** **PASS with Minors** — Focused, positively phrased stems passing Cover-the-Options; minor repeated option prefixes in `Q03`, `Q04`, `Q06`.
- **`R-QZ-04` (Anti-Test-Wiseness, Parity, Beginner Elimination):** **FAIL (Hard Veto)** — Statistical balance is excellent (`[2, 3, 3, 2]`, 0 consecutive repeats, `2/10` longest key, max ratio `1.19×` on `Q08`), **but `Q09` fails the Beginner Elimination Test**, `Q03` options are out of numerical order (`1.41`, `unchanged`, `2×`, `4×`), `Q07` has a plural/singular grammatical leak, and `Q10` C/D are weak.
- **`R-QZ-05` (Diagnostic Misconceptions & `optionWhy[]`):** **PASS** — Every question carries a distinct 4-item `optionWhy[]` + synthesizing `why` targeting genuine acoustics errors.
- **`R-QZ-06` (Zero Cross-Question Clueing & Zero Cloning):** **FAIL (Hard Veto)** — `Q05` clones Slide 5's exact `0.80 m, n = 4` prediction stem; `Q06` repeats Slide 6's `n = 3` node locations verbatim; `Q09` repeats Slide 8's 4-stage sequence. (Homework items use distinct numbers/cases and have zero cloning.)
- **`R-QZ-07` (Closed-Book Integrity):** **NOTE** — `spec.json` schemas support closed-book `/quiz`, though `examples/starter-lesson/index.html` points `quizUrl` to `./index.html?slide=10` in the standalone player demo.

### 8-Dimension Score Table (`81/100` uncapped → `65/100` Hard-Veto Capped · `FAIL`)
| # | Dimension | Max | Score | Audit Evidence |
|---|---|---:|---:|---|
| 1 | Factual, Mathematical & Domain Accuracy | 20 | 20 | Zero math/physics/unit errors across `q01`–`q10`. |
| 2 | Lesson Provenance, Relevance & Exact `slideRef` | 15 | 14 | 100% taught on-deck (`slideRef` 2–9 accurate); `-1` for Outcome 2 pluck-position gap. |
| 3 | Constructive Alignment & Blueprint Balance | 15 | 9 | Outcome skew `[3, 3, 1, 3]` + `Q05/Q06/Q09` cloning Slide 5/6/8 prompts. |
| 4 | Cognitive Rigor (Bloom / DOK & Vignettes) | 15 | 10 | Strong fresh numeric problems (`Q02–Q04`) & damping (`Q07`); `Q05/Q06/Q09` over-tagged. |
| 5 | Stem Craft & Cover-the-Options Clarity | 10 | 8 | Clean stems passing Cover-the-Options; `-2` for repeated option phrasing (`Q03, Q04, Q06`). |
| 6 | Diagnostic Distractor Plausibility | 10 | 7 | Strong calculation distractors; `Q09` fails Beginner Elimination, `Q10` C/D off-mechanism. |
| 7 | Psychometric Hygiene (Keys, Length, Clues) | 10 | 8 | `[2,3,3,2]` keys, `0` runs, `≤1.19×` length ratio; `-2` for `Q03` ordering & `Q09` lexical clue. |
| 8 | Corrective Feedback (`optionWhy[]` + `why`) & Craft | 5 | 5 | Crisp misconception-targeted `optionWhy[]` + Unicode `×`, `−`, `√`, SI spacing. |

### Outcome Blueprint Matrix
| Outcome | Questions | Count | Independent Bloom / DOK Spread |
|---|---|---:|---|
| `0` — Wave speed & harmonic frequency math | `Q02, Q03, Q04` | 3 | 3× Apply (DOK 2) |
| `1` — Stationary node & antinode prediction | `Q01, Q05, Q06` | 3 | 1× Understand (DOK 2), 2× Remember/Understand *(tagged Analyze)* |
| `2` — Pluck position & finger-damping filtering | `Q07` | 1 | 1× Analyze (DOK 3) *(pluck position untested)* |
| `3` — Energy-transfer chain & radiation coupling | `Q08, Q09, Q10` | 3 | 1× Understand, 1× Remember/Understand *(tagged Apply)*, 1× Evaluate *(Slide 9 bracing)* |

### Surgical Quiz Findings
1. **[blocker] `Q09` (`R-QZ-04` Beginner Elimination):** Stem asks for energy flow *"from initial plectrum release to a listener's ear"*; option C is the ONLY option starting with `"Pluck displacement"` AND ending with `"air radiation"`, allowing a learner who skipped the lesson to eliminate A, B, and D via English word matching alone. *Fix:* Replace with a transfer diagnostic testing why a bridge fault or detached soundpost collapses low-frequency radiation despite normal string standing waves.
2. **[blocker] `Q05` (`R-QZ-06` On-Deck Cloning):** Re-uses Slide 5's exact `0.80 m` string and `n = 4` harmonic (`"A 0.80 m string vibrates purely in its fourth harmonic (n = 4)..."`). *Fix:* Switch to an unpracticed string length and harmonic (e.g., `0.65 m` violin/cello wire in `n = 5` → `6` nodes, `5` antinodes) or ask for exact node spacing in meters (`L / 5 = 0.13 m`).
3. **[major] `Q06` (`R-QZ-06` / `R-QZ-02` Low Transfer):** Re-asks `n = 3` interior crossings (`L/3, 2L/3`) directly printed on Slide 6 `peakNote`. *Fix:* Transfer to `n = 5` (`L/5, 2L/5, 3L/5, 4L/5`) or ask which interior nodes overlap between `n = 2` and `n = 6`.
4. **[major] Blueprint Outcome 2 Under-Coverage (`R-QZ-01`):** Outcome 2 (`pluck position and finger damping`) has only `1/10` items (`Q07`) and never tests pluck position. *Fix:* Reallocate one Outcome 1 or Outcome 3 slot to a fresh pluck-position spectral suppression scenario (e.g., plucking at `L/4` suppresses `n = 4, 8`, leaving `n = 1, 2, 3` intact).
5. **[minor] `Q03` Option Ordering & Prefix Repetition (`R-QZ-03` / `R-QZ-04`):** `"Frequency "` repeats in all 4 options and option B (`unchanged = 1×`) sits out of numerical order after A (`1.41×`). *Fix:* Move `"Frequency"` into the stem and order options monotonically (`stays unchanged` → `rises by 1.41×` → `doubles (2×)` → `quadruples (4×)`).
6. **[minor] `Q04` / `Q06` Prefix Repetition, `Q07` Plural Cue, `Q10` Weak Distractors:** Move `"At x = "` (`Q06`) and `"It ... from 2.00 m to "` (`Q04`) into stems; pluralize `Q07` option C (`"Odd-only fundamental..."` or `"Only the lowest harmonic (n = 1)..."` → better: `"Sub-octave undertones below f₁"` / `"All harmonics sharing an antinode..."`); replace `Q10` C/D string-length/tension impossibilities with plausible acoustic plate mechanisms (e.g., higher-mode stiffness vs Helmholtz air-port decoupling).

---

## 3. `DESIGN.md` Theme Portability Audit — `PASS`

- **Deterministic Token Validation:** `node packages/themes/compile-design-md.mjs --in examples/starter-lesson/DESIGN.md --check` passed `40 / 40` WCAG AA contrast checks (`min body 5.46:1`, `min accent 5.08:1`, `minFontPx 12px`) and emitted clean `@layer ls.theme` CSS (`examples/starter-lesson/theme.generated.css`) with zero `!important`.
- **Cross-Theme Visual Verification (`blueprint-technical`, `clean-studio`):** Verified directly in `s03-theme-blueprint-technical.png`, `s03-theme-clean-studio.png`, `s07-theme-blueprint-technical.png`, and `s07-theme-clean-studio.png`: player chrome, slide reading surfaces, active button fills, formula plates, AND inner SVG substrates/waves/castings/handles dynamically re-skin per theme.
- **Remaining Findings:**
  - `[major]` `examples/starter-lesson/index.html` leaves `#lsThemeSelect` visually stuck on `Acoustic Conservatory (DESIGN.md)` when `LessonStudioApplyTheme()` switches themes programmatically.
  - `[major]` `DESIGN.md` `"allowEyebrows": false` is not enforced on `s05`, `s06`, `s08`, `s09` lab titles (`LS-I1`..`LS-I9` eyebrows still render).

---

## 4. Plugin & Standalone Shareability Audit — `PASS`

- **`plugin.json` & `rules/AGENTS.md`:** Clean metadata (`lesson-studio` v0.1.0, 14 skills, domain-agnostic prompts/keywords). `rules/AGENTS.md` cleanly mandates zero-fork domain config (`domain.config.json`), `DESIGN.md` cascade layers, canonical `LS-*` reuse, `direct-manip.js`, `destroy()` cleanup, 14-skill routing (all 14 directories in `skills/` match 1-to-1), deterministic linters, and cold cross-model verification.
- **Skill Spot-Checks (`interactive-lesson-pipeline`, `editorial-course-design-system`, `open-archive-media-sourcing`):**
  - All referenced platform paths across `packages/`, `docs/`, `skills/`, and `critics/` were verified to exist (`skills/open-archive-media-sourcing/references/ARCHIVE_DIRECTORY.md` and `skills/interactive-lesson-pipeline/references/homework-craft.md` are bundled locally inside their skill folders for clean standalone symlinking).
  - `interactive-lesson-pipeline/SKILL.md` and `editorial-course-design-system/SKILL.md` include explicit `${LESSON_STUDIO_ROOT}` vs `${COURSE_ROOT}` Path Resolution callouts and prefix CLI invocations with `${LESSON_STUDIO_ROOT}/`.
- **Zero Legacy Domain Leakage:** `node scripts/check-decontamination.mjs` passed cleanly (`PASS: Decontamination check clean (123 files scanned, 0 leaks)`), confirmed by manual review across `plugin.json`, `rules/AGENTS.md`, `DESIGN.md`, `spec.json`, and all 3 skills.
- **Minor Polish Findings:**
  - `[minor]` `skills/open-archive-media-sourcing/SKILL.md` omits the `${LESSON_STUDIO_ROOT}` vs `${COURSE_ROOT}` Path Resolution header and uses bare relative `node packages/scripts/...` CLI examples (lines 49, 55, 69, 92–94), which will fail if a user copies commands verbatim from a standalone symlinked skill inside a target course repo.
  - `[minor]` `rules/AGENTS.md` references `check-decontamination.mjs` without its `scripts/` directory prefix (`scripts/check-decontamination.mjs`).

---

## Priority Remediation Checklist to Clear `≥ 95/100 PASS`

1. **Capture Full Multi-State & Responsive Proof Set (`HV-BEAUTY-05`, `HV-DIAG-04`):** Add `min`/`default`/`max` + `n=1/3/4` captures for `s03`, mid-interaction & evaluated captures for `s05`–`s09`, plus `1440×900`, `768×1024`, and `390×844` renders.
2. **Fix Visual Blockers/Majors on Labs & Diagrams:**
   - Widen `s06.png` (`LS-I2`) chart grid to eliminate `>40%` empty flanks, add a `y = 0` equilibrium axis line & tick, and raise `Exact 10·sin(3πx/L)` legend contrast to `≥ 4.5:1`.
   - Upgrade `s07.png` (`LS-I3`) nut/bench/weight drafting detail closer to `s03.png`, add vertical arrows to the `64 N` handle, move `N` off the curve crossing, and replace `f_2` with `f₂`.
   - Scrub `(Repeats Stage 02)` / `(Off-Theme)` leak subtitles & card titles on `s08.png` (`AC-05`, `AC-06`).
   - Remove duplicate `Connect Gemini Key` CTA on `s09.png`; honor `"allowEyebrows": false` across lab headers; sync `#lsThemeSelect.value` in `index.html`; convert `f2`/`λ2`/`f1` to subscripts and `N0`/`N2` pocket spacing on `s03.png`.
3. **Revise 4 Quiz Items (`Q03`, `Q05`, `Q06`, `Q09`) + Balance Outcome 2:** Replace `Q05`/`Q06`/`Q09` clones with non-cloning transfer/diagnostic stems passing Beginner Elimination, allocate a pluck-position item to Outcome 2, and clean up `Q03`/`Q04`/`Q06` prefix/ordering hygiene.
4. **Update `skills/open-archive-media-sourcing/SKILL.md`:** Add `${LESSON_STUDIO_ROOT}/` to CLI snippets and include the `${LESSON_STUDIO_ROOT}` vs `${COURSE_ROOT}` path resolution note.
