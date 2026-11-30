# Swarm Execution Plan — Generalizing Camera School into `lesson-studio`

**Target Repo:** `/Volumes/Loadstar/Code/lesson-studio`
**Read-Only Source Repo:** `/Volumes/Loadstar/Code/GlassWorks/School` (never modify files in `GlassWorks`!)
**Architecture Reference:** `docs/ARCHITECTURE.md` · **Full Inventory:** `AUDIT.md`
**Execution Mode:** `/swarm` (4 Waves, 13 Workers total, strict non-overlapping file ownership, `workspace: "share"` for all authors)

---

## 0. Coordinator Pre-Flight & Rules of Engagement

1. **Read-Only Source Law:** Workers read from `/Volumes/Loadstar/Code/GlassWorks/School` (and `GlassWorks/.agent/skills/`) strictly as reference material. **Zero edits** are permitted inside `/Volumes/Loadstar/Code/GlassWorks`.
2. **File Ownership Isolation:** Every worker owns an exclusive list of directories/files listed below. No two concurrent workers in the same wave touch the same file.
3. **Merge Discipline:** At the end of each Wave, the coordinator merges each completed worker's `share` workspace back into `main`, runs `node scripts/check-decontamination.mjs` (and Wave-specific smoke tests), and only then spawns the next Wave.
4. **Zero-Leakage Standard:** Every core package, skill, critic, and script must pass `node scripts/check-decontamination.mjs` with `exit 0` (0 photography brand/hardware/URL/`CS-*`/`.cs-*`/`gm.school` leaks).
5. **Active Quality-Upgrade Mandate:** Do NOT blindly copy legacy warts. Every worker should improve code quality during extraction:
   - CSS Cascade Layers (`@layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme`) so any consuming project's `DESIGN.md` customizes the entire system cleanly.
   - Explicit `destroy()` cleanup hooks on every mounted slide, diagram, and interactive lab (zero leaked listeners, RAF loops, or observers across slide changes).
   - Structured error reporting instead of silent empty `catch {}` blocks.
   - Pure Node unit tests (`tests/*.test.mjs`) for core logic, linters, and `DESIGN.md` compilation.
6. **`DESIGN.md` Full-System Customization:** Any target project can bring its own `DESIGN.md` with a structured `json design-tokens` block. `packages/themes/compile-design-md.mjs` compiles it into `theme.generated.css` + `design-contract.json`, automatically configuring the Player, Slide Kits, Diagrams, Labs, `design-audit.mjs`, and visual critics (`design-critic`, `styleguide-critic`, `diagram-critic`, `interactive-beauty-critic`).
7. **Proof by Non-Photography Domain:** Wave 3 builds a complete interactive lesson in a **non-photography domain** (*Acoustics & String Harmonics* — `examples/starter-lesson/`) AND demonstrates compiling a custom `examples/starter-lesson/DESIGN.md` override to prove end-to-end portability and design customization!

---

## 1. Dependency DAG & Wave Schedule

```text
WAVE 0 — Contracts, Specs & Schemas (1 worker, sequential)
  └── [architect]  LS-* taxonomy, spec.json v4 schema, CSS token contract, docs/*

WAVE 1 — Interactive Slide Player, Themes & Lab Kits (4 workers in parallel)
  ├── [player-eng]    packages/player/* + packages/themes/*
  ├── [core-kit-eng]  packages/slide-kit/{core kits, diagrams/, homework-kit.js}
  ├── [labs-eng-a]    packages/slide-kit/labs/{reveal-draw, curation-wall, triage-sheet, byok-gemini}
  └── [labs-eng-b]    packages/slide-kit/labs/{discovery-sandbox, visual-forensics, video-timing, spatial-bench}

WAVE 2 — Asset Pipelines, Linters, Dashboard, Skills & Critics (5 workers in parallel)
  ├── [assets-eng]        packages/scripts/assets/* (9-API archive, studio-object, 360, video, voice, notebook)
  ├── [pipeline-eng]      packages/scripts/{lint,eval}/* + curriculum-snap + packages/dashboard/*
  ├── [skills-core]       skills/ Tier 1 (3) + Tier 4 (2) + plugin.json verification
  ├── [skills-labs-assets] skills/ Tier 2 (6) + Tier 3 (3)
  └── [critics-author]    critics/ (README + 22 generalized critic prompts)

WAVE 3 — Non-Photography PoC, Decontamination & Cold Verification (3 workers)
  ├── [poc-builder]             examples/starter-lesson/ (Acoustics & String Harmonics full 16:9 lesson + quiz)
  ├── [decontamination-auditor] Run decontamination + linters + headless Chrome walk/interact/latency on PoC
  └── [cold-critic]             Independent cross-model visual (2x DPI), architectural & plugin install audit
```

---

## 2. File Ownership Matrix (Zero-Conflict Guarantee)

| Wave | Worker Name | Workspace | Exclusive Owned Paths (under `/Volumes/Loadstar/Code/lesson-studio/`) |
|---|---|---|---|
| 0 | `architect` | `share` | `docs/*.md` (except `ARCHITECTURE.md`), `packages/domain-adapter/*`, `package.json` |
| 1 | `player-eng` | `share` | `packages/player/*`, `packages/themes/*` |
| 1 | `core-kit-eng` | `share` | `packages/slide-kit/*.js`, `packages/slide-kit/*.css`, `packages/slide-kit/diagrams/*` |
| 1 | `labs-eng-a` | `share` | `packages/slide-kit/labs/reveal-draw-kit.js`, `curation-wall-kit.js`, `triage-sheet-kit.js`, `byok-gemini-kit.js` |
| 1 | `labs-eng-b` | `share` | `packages/slide-kit/labs/discovery-sandbox-kit.js`, `visual-forensics-kit.js`, `video-timing-kit.js`, `spatial-bench-kit.js`, `packages/slide-kit/labs/index.js` |
| 2 | `assets-eng` | `share` | `packages/scripts/assets/*` |
| 2 | `pipeline-eng` | `share` | `packages/scripts/lint/*`, `packages/scripts/eval/*`, `packages/scripts/{curriculum-snap,assemble,serve,deploy,deploy_cdn}.*`, `packages/dashboard/*` |
| 2 | `skills-core` | `share` | `skills/{interactive-lesson-pipeline,editorial-course-design-system,interactive-technical-diagram,lesson-critic-panel,psychometric-assessment-craft}/*`, `plugin.json`, `rules/AGENTS.md` |
| 2 | `skills-labs-assets` | `share` | `skills/{slide-lab-tactile-reveal,slide-lab-discovery-sandbox,slide-lab-byok-ai-critique,slide-lab-curation-timing,slide-lab-selection-forensics,slide-lab-spatial-bench,open-archive-media-sourcing,studio-object-synthesis,object-360-turntable}/*` |
| 2 | `critics-author` | `share` | `critics/*` |
| 3 | `poc-builder` | `share` | `examples/starter-lesson/*` |
| 3 | `decontamination-auditor` | `inherit` | Read-only verification + report at `docs/VERIFICATION_REPORT.md` |
| 3 | `cold-critic` | `inherit` | Read-only cross-model audit + report at `docs/COLD_AUDIT.md` |

---

## 3. Detailed Worker Briefs (Ready to Dispatch via `/swarm`)

### Wave 0

#### Worker 1: `architect` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/DESIGN.md`
  - `/Volumes/Loadstar/Code/GlassWorks/School/docs/school/{RULES,COMPONENT_GUIDE,LEARNING_PRINCIPLES,LAYOUTS,LESSON_TEMPLATE,DIAGRAM_AESTHETIC_GUIDE,IMAGE_PROMPTING_GUIDE,MATH_CHARTS_GUIDE,STYLE}.md`
  - `/Volumes/Loadstar/Code/GlassWorks/School/.agent/skills/camera-school-diagram/references/ENGINEERING_DRAFTING_STANDARDS.md`
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/player/spec-adapter.js`
- **Deliverables:**
  1. Root `package.json` (`"type": "module"`, zero runtime deps, scripts for `decontaminate`, `lint`, `serve`, `dashboard`, `eval`).
  2. `packages/domain-adapter/`:
     - `domain.config.example.json` (complete example for a non-photography domain)
     - `load-config.js` (runtime browser + Node loader resolving defaults from `domain.config.json`)
     - `domain-rules.example.mjs` (plug-in hook showing how a course adds custom `spec-lint` / `quiz-lint` / `design-audit` checks)
     - `README.md` (how a new domain plugs into `lesson-studio` without forking)
  3. Generalized canonical specs in `docs/`:
     - `DESIGN_SYSTEM.md` (Three-Surface Rule: `paper`/`plate`/`stage`, `--ls-*` token table, typography, `2px` flat geometry, `LS-*` taxonomy)
     - `LEARNING_PRINCIPLES.md` (`P1`–`P22` adult self-learner instructional science, zero photo examples)
     - `RULES.md` (generalized rule ledger with clear `[CORE]` vs `[DOMAIN-HOOK]` markers)
     - `COMPONENT_GUIDE.md` (`LS-F*`, `LS-N*`, `LS-C*`, `LS-M*`, `LS-D*`, `LS-V*`, `LS-A*`, `LS-Q*`, `LS-T*`, `LS-CH*`, `LS-I1..I9`)
     - `LAYOUTS.md` & `LESSON_TEMPLATE.md` (16:9 container-query layouts, `spec.json` v4 JSON Schema `docs/spec.schema.json`)
     - `STYLE.md`, `DIAGRAM_AESTHETIC_GUIDE.md`, `ENGINEERING_DRAFTING_STANDARDS.md`, `IMAGE_PROMPTING_GUIDE.md`, `MATH_CHARTS_GUIDE.md`
- **Done Criteria:** All specs cross-consistent on `--ls-*`, `.ls-*`, and `LS-*` identifiers; `node scripts/check-decontamination.mjs` passes `exit 0`.

---

### Wave 1 (Parallel after Wave 0 merges)

#### Worker 2: `player-eng` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/player.html`
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/player/{lesson-player.js,slide-renderers.js,spec-adapter.js,lesson-player.css}`
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/design-kit.css`
- **Deliverables:**
  1. `packages/player/`:
     - `player.html`, `lesson-player.js`, `slide-renderers.js`, `spec-adapter.js`, `lesson-player.css`
     - Migrate all `.cs-*` classes and `--cs-*` tokens to `.ls-*` / `--ls-*`.
     - Replace hardcoded `gm.school.*` storage keys with `config.storagePrefix`.
     - Replace hardcoded `slide.type` switch cases for domain-specific labs with a clean `registerSlideType(type, def)` registry, pre-registering the 19 core slide types + the 9 generalized labs (`LS-I1`–`LS-I9`).
     - Decouple the optional 3D shared scene slot (`#plSharedScene`) behind a pluggable `config.extensions.sceneProvider` hook (zero Three.js camera imports in core).
     - Preserve 100% of accessibility, keyboard/Esc unwind, `container-type: size` 16:9 stage, dual audio/virtual-script caption sync, cue ticks (`sparkle`, `diagramState`, `pauseForExperiment`), `≤1024px` drawer, `≤720px` stack, and `requestIdleCallback` prefetch.
  2. `packages/themes/`:
     - `editorial-monograph/theme.css` (warm archival rag / engraved vellum / charcoal stage)
     - `blueprint-technical/theme.css` (crisp drafting white / Prussian blueprint / slate stage)
     - `clean-studio/theme.css` (neutral gallery white / stone plate / graphite stage)
     - `TEMPLATE/theme.css` (annotated 60-line custom theme starter)
- **Done Criteria:** Player boots cleanly on a mock manifest in all 3 themes, supports `registerSlideType()`, passes `check-decontamination.mjs`.

#### Worker 3: `core-kit-eng` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/kit/{index,asset-url,direct-manip,viewers-kit,media-kit,assess-kit,progress-store,math-kit}.js`
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/kit/interactive-kit.css`
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/{engraving-kit,charts-kit}.js`
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/diagrams/{cs-draft,cs-controls}.js`
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/homework.js` (if present; check path in `School/site/school/`)
- **Deliverables:**
  1. `packages/slide-kit/`:
     - `index.js`, `asset-url.js`, `direct-manip.js`, `viewers-kit.js`, `media-kit.js`, `assess-kit.js`, `progress-store.js`, `interactive-kit.css`, `homework-kit.js` (5-engine homework runner: `plate-hunt`, `loupe-check`, `sequence-order`, `table-challenge`, `field-check`).
     - `math-kit.js`: preserve `mountFormulaPlate` (`LS-M1`), generic `mountEquationMachine` (`LS-M3`) with `registerEquationLaw(id, spec)`, and generic `mountCoupledBalance` (`LS-M7`, abstracted from `mountReciprocityBalance` to support any constant-product/ratio/sum tradeoff). Include 2 domain-neutral example laws (`wave-speed` $v = f\lambda$ and `ohms-law` $V = IR$) instead of optical laws.
     - `charts-kit.js`: preserve axes, series markers, Linear/Log₂ toggle, accessible collapsible data table, and `registerChartRenderer(id, fn)` — strip photography datasets.
     - `engraving-kit.js`: preserve all ASME/ISO drafting primitives; remove optical lens/film-plane helpers (or expose as optional extension).
     - `diagrams/draft.js` & `diagrams/controls.js`: rename from `cs-draft`/`cs-controls`, theme via `--ls-*` palettes, preserve `mountDiagram` + `setState()` cue-sync API.
- **Done Criteria:** All ESM imports resolve cleanly with zero external deps; unit smoke script verifies `direct-manip`, `math-kit`, `assess-kit`, `progress-store`, `diagrams/controls`; passes `check-decontamination.mjs`.

#### Worker 4: `labs-eng-a` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/kit/{reveal-draw-kit,curation-wall-kit,contact-sheet-edit-kit,byok-gemini-kit}.js`
- **Deliverables:**
  1. `packages/slide-kit/labs/reveal-draw-kit.js` (`LS-I1` `mountTactileReveal` + `LS-I2` `mountDrawPredict`):
     - Neutralize skin names (`mask-wipe`, `scratch-plate`, `evidence-budget` — keep visual quality identical via CSS vars).
     - Preserve prediction-before-reveal lock, budgeted clue hunt, keyboard region fallback, NYT "You Draw It" RMSE curve & image-overlay truth comparison.
  2. `packages/slide-kit/labs/curation-wall-kit.js` (`LS-I4` `mountCurationWall`):
     - Fully configurable `items[]`, `slotCount`, `referenceOrder`, `statementPrompt`, loupe modal, deterministic scoring, optional `LS-I9` AI handoff.
  3. `packages/slide-kit/labs/triage-sheet-kit.js` (`LS-I5` `mountTriageSheet`):
     - Generalized from `contact-sheet-edit-kit.js`: neutral archival specimen/contact grid chrome (configurable frame label format instead of 35 mm Tri-X sprockets), 8× loupe, Keep/Reject markup, master-editor diff, deterministic scoring.
  4. `packages/slide-kit/labs/byok-gemini-kit.js` (`LS-I9` `mountVirtualCrit` + `mountSocraticMentor`):
     - Zero-server BYOK vault (parameterized storage prefix), `≤1024px` JPEG downscaler, structured JSON `(x, y)` coordinate pins, turn/round caps, customizable `critics[]` personas & `stages[]` Socratic rubrics, mandatory 100%-credit deterministic non-AI fallback.
- **Done Criteria:** Zero photography defaults or prompt leakage; all 4 modules wire cleanly to `progress-store.js` and `interactive-kit.css`; passes `check-decontamination.mjs`.

#### Worker 5: `labs-eng-b` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/site/school/kit/{phet-sandbox-kit,shoot-forensics-kit,viewfinder-challenge-kit,perspective-matcher-kit,lighting-floorplan-kit,metering-zone-kit,film-chem-lab-kit,color-enlarger-kit}.js`
- **Deliverables:**
  1. `packages/slide-kit/labs/discovery-sandbox-kit.js` (`LS-I3` `mountDiscoverySandbox` + `registerSandboxPreset`):
     - Extracts the PhET Implicit Scaffolding shell from `phet-sandbox-kit.js`: direct-manip SVG bench, toggleable representation layers, detachable draggable pocket measuring tools tray (`ruler`, `protractor`, `probe-meter`), drop-in misconception obstacle slot, quiet `check(state)` discovery mission strip, collision-free dynamic callouts.
     - Ships with 1 clean domain-neutral reference solver (`standing-wave-string` or `harmonic-oscillator`) to verify the plug-in API end-to-end.
  2. `packages/slide-kit/labs/visual-forensics-kit.js` (`LS-I6` `mountVisualForensics`):
     - Merges `shoot-forensics-kit.js` (N-channel parameter deduction over switchable plates + post-submit SVG proof overlays: vector arrows, horizon/grid lines, callout brackets, pins) and `viewfinder-challenge-kit.js`'s `forensics-board` (multi-exhibit diagnostic ticket). Completely config-driven via `cfg.channels[]`, `cfg.plates[]`, and `cfg.overlays[]`.
  3. `packages/slide-kit/labs/video-timing-kit.js` (`LS-I7` `mountVideoTiming` + `mountVideoScrubCompare`):
     - Extracts the two reusable video interaction engines: (a) timing/reaction capture over reference video with `0.5×` practice speed, Spacebar/button capture, calibrated `peakTimeSec` window post-mortem & contact strip; (b) all-intra (`-g 1`) spatial traversal video scrubbed by a 2D track handle paired with live canvas zoom/crop comparison.
  4. `packages/slide-kit/labs/spatial-bench-kit.js` (`LS-I8`):
     - Extracts 4 composable 2D spatial/calibration primitives: `mountSpatialFloorplan` (2D draggable elements + ray/cone geometry ↔ live visual result monitor), `mountSampleProbe` (draggable reticle reading live canvas/data values + false-color quantization toggle), `mountNomographBench` (2D draggable operating point on coupled curves driving live outcomes), `mountCalibrationRing` (clickable N-patch perturbation grid + error-distance meter).
  5. `packages/slide-kit/labs/index.js` barrel export for all `LS-I1`–`LS-I9`.
- **Done Criteria:** Every lab is config/solver-driven with zero optical/darkroom/camera hardcoding; passes `check-decontamination.mjs`.

---

### Wave 2 (Parallel after Wave 1 merges)

#### Worker 6: `assets-eng` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/scripts/{school_archive,school_image,school_studio_object,school_object_360,school_viewfinder_video}.mjs`
  - `/Volumes/Loadstar/Code/GlassWorks/School/scripts/lesson/{lesson-voice.py,lesson-notebook.mjs}`
- **Deliverables** (`packages/scripts/assets/`):
  1. `archive-sourcing.mjs`: Full 9-API commercial-safe museum sourcing engine (`artic`, `cleveland`, `getty`, `rijks`, `loc`, `commons`, `openverse`, `nasa`, `wellcome`), contact-sheet vetting, uncropped WebP + provenance JSON, `--verify-canonical` live museum diff, V&A/BnF non-commercial quarantine, anti-reuse budget enforcement. Parameterize media classification filters (`--type` / `domain.config.json`) and remove photography-process chronology & LoC negative-size rules into an optional `--domain-validator` hook.
  2. `image-gen.mjs`: Nano Banana editorial illustration generator + provenance `.json`.
  3. `studio-object.mjs`: Multi-reference (`1–5` `--ref`) clean studio object synthesizer (`--bg dark|light|custom`) + `"studio-reconstruction"` provenance `.json`.
  4. `object-360.mjs`: Gemini Omni 1.2 Flash `first == last` frame seamless 360° turntable → `ffmpeg -g 1` all-intra MP4 + 8-angle QA strip.
  5. `action-video.mjs`: Generalized from `school_viewfinder_video.mjs` — reference-guided Omni 1.2 Flash timing/motion/traversal clips → dense-keyframe MP4 + timestamped 24-frame QA strip.
  6. `lesson-voice.py`: Active v3 `gemini-3.8-flash-tts` dual-track (`narration`/`tts`) SHA256-cached recorder + 2-pass `-18 LUFS` `ffmpeg` master + `mlx-whisper` verification, reading voice ID and pronunciation lexicon from `domain.config.json`.
  7. `lesson-notebook.mjs`: Copyright-clean Gemini Notebook API provisioner (`R-COP-01`).
- **Done Criteria:** Every script supports `--help`, reads `domain.config.json`, has zero hardcoded Camera School paths/voice IDs, passes `check-decontamination.mjs`.

#### Worker 7: `pipeline-eng` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/scripts/{assemble,serve,design-audit}.mjs`, `deploy.sh`, `deploy_cdn.sh`
  - `/Volumes/Loadstar/Code/GlassWorks/School/scripts/lesson/{curriculum-snap,lesson-plan,outline-audit,spec-lint,quiz-lint,hw-lint,lesson-lint,lesson-walk,lesson-interact,lesson-latency,verify-sparkles,parse-critics,lesson-eval}.mjs`
  - `/Volumes/Loadstar/Code/GlassWorks/School/tools/dashboard/*`
- **Deliverables:**
  1. `packages/scripts/`: `curriculum-snap.mjs` (swarm-safe `spec.json` compiler), `assemble.mjs`, `serve.mjs`, `deploy.sh` & `deploy_cdn.sh` (Cloudflare Workers templates parameterized by env/config).
  2. `packages/scripts/lint/`: `outline-audit.mjs`, `spec-lint.mjs` (with `domainLintRulesModule` plugin hook), `quiz-lint.mjs` (full `R-QZ-01..07` psychometric gate), `hw-lint.mjs` (5-engine homework gate), `design-audit.mjs` (theme-aware static + live Chrome design audit).
  3. `packages/scripts/eval/`: `lesson-walk.mjs`, `lesson-interact.mjs`, `lesson-latency.mjs`, `verify-sparkles.mjs`, `parse-critics.mjs`, `lesson-eval.mjs` (all updated to `.ls-*` selectors and `domain.config.json`).
  4. `packages/dashboard/`: All 11 files generalized behind `studio-config.json` (zero hardcoded photography curriculum imports or default entries).
- **Done Criteria:** `curriculum-snap`, `spec-lint`, `quiz-lint`, `design-audit`, `serve`, and `dashboard/server.mjs` run cleanly with `--help` or smoke fixtures; passes `check-decontamination.mjs`.

#### Worker 8: `skills-core` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/.agent/skills/{camera-school-lesson,camera-school-design,camera-school-diagram,camera-school-critique,camera-school-quiz-craft}/SKILL.md`
  - `.../camera-school-lesson/references/homework-craft.md`
  - `.../camera-school-diagram/references/ENGINEERING_DRAFTING_STANDARDS.md`
- **Deliverables:**
  1. `skills/interactive-lesson-pipeline/` (`SKILL.md` + `references/homework-craft.md`)
  2. `skills/editorial-course-design-system/SKILL.md`
  3. `skills/interactive-technical-diagram/` (`SKILL.md` + `references/ENGINEERING_DRAFTING_STANDARDS.md`)
  4. `skills/lesson-critic-panel/SKILL.md`
  5. `skills/psychometric-assessment-craft/SKILL.md`
  6. Update `plugin.json` & `rules/AGENTS.md` if needed so all skill names and paths align cleanly.
- **Done Criteria:** Every `SKILL.md` has valid YAML frontmatter (`name`, `description`), works both inside the `lesson-studio` plugin AND when symlinked standalone, references exact `packages/` scripts & `critics/` paths, passes `check-decontamination.mjs`.

#### Worker 9: `skills-labs-assets` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/.agent/skills/{camera-school-tactile-reveal,camera-school-phet-sandbox,camera-school-ai-studio,camera-school-craft-challenge,camera-school-editorial-forensics,camera-school-photo-sourcing,camera-school-studio-object,camera-school-object-360}/SKILL.md`
  - `.../camera-school-photo-sourcing/references/ARCHIVE_DIRECTORY.md`
- **Deliverables:**
  1. **Tier 2 Interactive Slide Lab Skills (6):**
     - `skills/slide-lab-tactile-reveal/SKILL.md` (`LS-I1`, `LS-I2`)
     - `skills/slide-lab-discovery-sandbox/SKILL.md` (`LS-I3`)
     - `skills/slide-lab-byok-ai-critique/SKILL.md` (`LS-I9`)
     - `skills/slide-lab-curation-timing/SKILL.md` (`LS-I4`, `LS-I7`)
     - `skills/slide-lab-selection-forensics/SKILL.md` (`LS-I5`, `LS-I6`)
     - `skills/slide-lab-spatial-bench/SKILL.md` (`LS-I8`)
  2. **Tier 3 Asset Creation & Sourcing Skills (3):**
     - `skills/open-archive-media-sourcing/` (`SKILL.md` + generalized `references/ARCHIVE_DIRECTORY.md`)
     - `skills/studio-object-synthesis/SKILL.md`
     - `skills/object-360-turntable/SKILL.md`
- **Done Criteria:** Every `SKILL.md` is self-contained for standalone symlinking, cites the exact `packages/slide-kit/labs/*` or `packages/scripts/assets/*` modules and `critics/*` gates, passes `check-decontamination.mjs`.

#### Worker 10: `critics-author` (`workspace: "share"`)
- **Source Files to Read:**
  - `/Volumes/Loadstar/Code/GlassWorks/School/.agent/critics/README.md` and all 20 Group A + Group B critics + `photo-historian-critic.md`, `curatorial-pairing-critic.md`, `craft-challenge-critic.md`
- **Deliverables** (`critics/`):
  - `README.md` (uniform report + JSON schema contract)
  - **12 Universal Critics:** `fact-critic.md`, `pedagogy-critic.md`, `learning-critic.md`, `curriculum-continuity-critic.md`, `visual-critic.md`, `interactivity-auditor.md`, `latency-critic.md`, `styleguide-critic.md`, `writing-critic.md`, `design-critic.md`, `quiz-critic.md`, `interactive-beauty-critic.md`
  - **8 Asset/Lab Critics:** `diagram-critic.md`, `diagram-fact-critic.md`, `tactile-reveal-critic.md`, `discovery-physics-critic.md`, `discovery-scaffolding-critic.md`, `ai-pedagogy-critic.md`, `studio-object-critic.md`, `object-360-critic.md`
  - **3 Generalized Specialist Templates:** `craft-timing-critic.md`, `domain-historian-critic.md`, `curatorial-pairing-critic.md`
- **Done Criteria:** Every critic preserves its exact numeric rubric, 70-pt clean baseline (where applicable), and Hard Veto structure, while moving domain checks to explicit `[Inject domain-facts.md / domain.config.json here]` hooks; passes `check-decontamination.mjs`.

---

### Wave 3 (Integration, Non-Photography Proof & Independent Verification)

#### Worker 11: `poc-builder` (`workspace: "share"`)
- **Goal:** Prove that the entire `lesson-studio` interactive slide system works cleanly outside photography by building `examples/starter-lesson/` — a complete 10-slide interactive lesson on **Acoustics & String Harmonics (`ACOU-101`)**.
- **Must Exercise:**
  - `domain.config.json` (custom storage prefix, domain rules, `editorial-monograph` theme + live theme-switch test with `blueprint-technical` and `clean-studio`)
  - 16:9 Player (`cover`, `opening`, `concept` with `LS-D1` interactive technical diagram + companion drag handle, `equation-machine` using $v = f\lambda$, `tactile-reveal` `LS-I1`, `draw-predict` `LS-I2` harmonic mode sketching, `discovery-sandbox` `LS-I3` standing-wave bench with pocket tools & discovery missions, `curation-wall` `LS-I4`, `virtual-crit` `LS-I9` with deterministic non-AI fallback, `summary` field card)
  - Locked 10-question psychometric `/quiz` passing `quiz-lint.mjs` with 0 errors
  - 5-engine standalone `/homework` sample passing `hw-lint.mjs` with 0 errors
- **Done Criteria:** Compiles via `curriculum-snap.mjs`, serves via `serve.mjs`, zero console errors, passes all deterministic linters.

#### Worker 12: `decontamination-auditor` (`workspace: "inherit"`)
- **Goal:** Run the complete deterministic verification suite across the entire repo and `examples/starter-lesson/`:
  1. `node scripts/check-decontamination.mjs` (must exit `0`)
  2. `spec-lint.mjs`, `quiz-lint.mjs`, `hw-lint.mjs`, `design-audit.mjs` on `examples/starter-lesson/` (all `exit 0`)
  3. Headless Chrome `lesson-walk.mjs` (`1600×900`, `2560×1440`, `768×1024`, `390×844`), `lesson-interact.mjs`, and `lesson-latency.mjs` on `examples/starter-lesson/`
  4. Verify standalone symlinking of 3 individual skills into a scratch temp directory works cleanly without broken paths.
  5. Write `docs/VERIFICATION_REPORT.md` with raw pass/fail tables and screenshot paths.

#### Worker 13: `cold-critic` (`workspace: "inherit"`, different model recommended)
- **Goal:** Cold, independent adversarial audit of:
  1. Rendered 2× DPI screenshots of `examples/starter-lesson/` across all 3 themes using `critics/interactive-beauty-critic.md` (`≥95/100`) and `critics/diagram-critic.md` (`≥94/100`).
  2. `examples/starter-lesson/` quiz against `critics/quiz-critic.md` (`≥95/100`).
  3. Plugin structure (`plugin.json`, `skills/*/SKILL.md`, `critics/*.md`, `rules/AGENTS.md`) for Antigravity plugin compliance and standalone skill portability.
  4. Write `docs/COLD_AUDIT.md` with verdict (`PASS` / `FAIL`) and any blockers/majors for bounded auto-repair.

---

## 4. Acceptance Criteria & Definition of Done

The swarm completes **only** when all 6 gates are green:

1. **Decontamination Gate:** `node scripts/check-decontamination.mjs` exits `0` across all `skills/`, `critics/`, `rules/`, and `packages/`.
2. **Skills Completeness:** All 14 generalized skills (`3` Tier 1 + `6` Tier 2 + `3` Tier 3 + `2` Tier 4; `impeccable` referenced as upstream peer) have valid `SKILL.md` frontmatter, zero broken file references, and work standalone via symlink OR as one Antigravity plugin via `plugin.json`.
3. **Interactive Slide System Parity:** `packages/player/` + `packages/slide-kit/` support all 19 core slide types, all 9 generalized interactive labs (`LS-I1`–`LS-I9`), ASME interactive diagrams with `direct-manip.js`, 5-engine homework, 3 themes, and `registerSlideType()` extensibility.
4. **Non-Photography Proof:** `examples/starter-lesson/` (`ACOU-101`) compiles, renders with 0 console/runtime errors across desktop/tablet/mobile viewports, and passes `spec-lint`, `quiz-lint`, `hw-lint`, `design-audit`, `lesson-walk`, `lesson-interact`, and `lesson-latency`.
5. **Cold Cross-Model Sign-Off:** `docs/COLD_AUDIT.md` records `PASS` with `0` blockers, `0` majors, `≥95/100` interactive beauty, `≥94/100` diagram quality, and `≥95/100` quiz craft.
6. **Zero Source Side-Effects:** `git -C /Volumes/Loadstar/Code/GlassWorks/School status` is completely untouched by the swarm.

---

## 5. Quick-Start Coordinator Prompt for `/swarm`

Open `/Volumes/Loadstar/Code/lesson-studio` in Antigravity and run `/swarm` with:

> Execute `SWARM_PLAN.md` Wave by Wave (Wave 0 → Wave 1 → Wave 2 → Wave 3). Keep `/Volumes/Loadstar/Code/GlassWorks` strictly read-only. Merge each wave into `main` and run `node scripts/check-decontamination.mjs` before launching the next wave. Use `workspace: "share"` for all authoring workers and run `cold-critic` on a distinct model in Wave 3. Stop only when all 6 Acceptance Criteria in `SWARM_PLAN.md` §4 pass.
