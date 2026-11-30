---
name: lesson-critic-panel
description: Coordinate the staged Lesson Studio conservatory critic panel (Pre-Build Passes 1–4 and Final Multimodal Pass 6) across Lesson Hub, Unified 16:9 Player, Standalone Homework, Watch, and Locked Quiz. Enforces deterministic-before-LLM execution, active DESIGN.md contract alignment, cold cross-model adversarial auditing (R-CRI-01), Prior-Round Residual Tracking, Regression Re-Check discipline, and pluggable domain specialist critics from domain.config.json.
---

# Lesson Studio · Staged Conservatory Critic Panel (`lesson-critic-panel`)

> **Path Resolution (Plugin or Standalone Symlink):** Paths starting with `packages/`, `docs/`, `skills/`, or `critics/` resolve against `${LESSON_STUDIO_ROOT}` (the `lesson-studio` repository or plugin root). Course manifests, `domain.config.json`, `DESIGN.md`, `domain-facts.md`, and optional specialist critics (`config.extensions.specialistCriticsDir`) resolve against `${COURSE_ROOT}`.

All universal critic definitions live in **`critics/`**; their shared verdict and JSON schema contract live in **`critics/README.md`**. Whenever a course supplies `config.extensions.domainFactsDoc` or `config.extensions.specialistCriticsDir` in `domain.config.json`, inject those domain contracts into the panel without modifying Lesson Studio core critic files.

---

## 1. The Universal & Specialist Critic Roster

| Group | Critic Files (`critics/`) | Gate Threshold |
|---|---|---|
| **Core 10-Critic Panel** | `design-critic.md`, `fact-critic.md`, `pedagogy-critic.md`, `learning-critic.md`, `curriculum-continuity-critic.md`, `visual-critic.md`, `interactivity-auditor.md`, `latency-critic.md`, `styleguide-critic.md`, `writing-critic.md` | `PASS` (`0` Blockers, `0` Majors) |
| **Assessment & Interactive Beauty Gates** | `quiz-critic.md`, `interactive-beauty-critic.md` | `≥ 95 / 100` + `0` Hard Vetoes |
| **Per-Asset & Slide Lab Critics** | `diagram-critic.md` (`≥94/100`), `diagram-fact-critic.md` (`6/6`), `tactile-reveal-critic.md`, `discovery-physics-critic.md`, `discovery-scaffolding-critic.md`, `ai-pedagogy-critic.md`, `studio-object-critic.md`, `object-360-critic.md` | Per-critic bar + `0` Hard Vetoes |
| **Generalized Specialist Templates** | `craft-timing-critic.md`, `domain-historian-critic.md` (`≥92/100`), `curatorial-pairing-critic.md` (`≥92/100`) | `≥ 92 / 100` + `0` Hard Vetoes |
| **Pluggable Course Specialists** | Loaded dynamically from `${COURSE_ROOT}/${config.extensions.specialistCriticsDir}/*.md` (optional) | Declared in specialist spec |

---

## 2. Stage-Targeted Execution Modes

1. **Pass 1 · Pre-Build Fact Gate:** Run `critics/fact-critic.md` on `content/lessons/<ID>/{dossier.md,facts.json}` (injecting `domain-facts.md`). Verifies primary constants, equations, live simulator parity (`R-FACT-04`), verified printed page citations with zero relabeled PDF indices (`R-FACT-05`), artifact provenance (`R-FACT-06`), transcript-verified video `segments[]` (`R-PL3-03`), and copyright hygiene (`R-COP-01`).
2. **Pass 2 · Pre-Build Pedagogy & Continuity Gate:** Run `critics/pedagogy-critic.md`, `critics/learning-critic.md`, and `critics/curriculum-continuity-critic.md` in parallel on `blueprint.json` + `outline.json` + `domain.config.json`. Verifies `KT-1`–`KT-5` real teaching moves (`R-PED-08`), solo-learner Hub honesty (`R-HUB-01..03`), DAG vocabulary `introduces[]`/`assumes[]` against existing upstream lessons (`R-PED-10`), non-stub Misconception Attack Table (`P12`), BYOK AI placement budget (`R-AI-04`), Best-in-Class Tool Audit (`R-MATH-01`, `R-VIS-01`), and `R-INT-06` companion direct-manipulation plans.
3. **Pass 3 · Pre-Build Copy, Psychometric Quiz & Homework Gate:** Run `spec-lint.mjs`, `quiz-lint.mjs`, and `hw-lint.mjs` FIRST (all must exit `0`), then dispatch `critics/writing-critic.md`, `critics/quiz-critic.md` (`≥95/100`, `0` Hard Vetoes across `/quiz`, `/homework`, inline checks, and `/exam`), and `critics/fact-critic.md` delta on `spec.json`.
4. **Pass 4 · Per-Asset Diagram, Lab, Archival & Media Gates:**
   - **Technical Diagrams (`LS-D1`–`LS-D8`):** `critics/diagram-critic.md` (`≥94/100`, `0` Hard Vetoes across `min`/`default`/`max` + all discrete states + active `DESIGN.md` substrates) + `critics/diagram-fact-critic.md` (`6/6 + 0 omissions`).
   - **Interactive Slide Labs (`LS-I1`–`LS-I9`):** Domain critic(s) (`tactile-reveal-critic`, `discovery-physics-critic` + `discovery-scaffolding-critic`, `craft-timing-critic`, `ai-pedagogy-critic`) PLUS **cold cross-model `critics/interactive-beauty-critic.md` (`≥95/100`, `0` Hard Vetoes)** across `2×` DPI screenshots of initial, mid-interaction, revealed, tablet, and mobile states.
   - **Archival Media, Studio Objects & 360° Turntables:** `archive-sourcing.mjs validate --strict --verify-canonical` + `domain-historian-critic.md` (`≥92/100`) + `curatorial-pairing-critic.md` (`≥92/100`), plus `studio-object-critic.md` or `object-360-critic.md` where used.
5. **Pass 6 · Final Multimodal Full-Lesson Review:** Audits rendered Lesson Hub, 16:9 Player, Standalone Homework, Watch Screening Room, and Locked Quiz across all desktop/tablet/mobile viewports + mandatory cold cross-model adversary (`R-CRI-01`).

---

## 3. Running Pass 6 Full Multimodal Review (Deterministic-Before-LLM)

### Step 1 · Run All Tier-1 Deterministic Gates First (Zero Errors Required)
Never spend critic tokens auditing broken builds or stale screenshots. Ensure the local server is up (`node ${LESSON_STUDIO_ROOT}/packages/scripts/serve.mjs --port 8769`) and run:

```bash
node ${LESSON_STUDIO_ROOT}/packages/themes/compile-design-md.mjs --in ./DESIGN.md --check
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/spec-lint.mjs <ID> --config ./domain.config.json
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/quiz-lint.mjs <ID> --config ./domain.config.json
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/hw-lint.mjs <ID> --config ./domain.config.json
node ${LESSON_STUDIO_ROOT}/packages/scripts/eval/lesson-walk.mjs "http://localhost:8769/player?lesson=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/eval/lesson-interact.mjs "http://localhost:8769/player?lesson=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/eval/lesson-latency.mjs "http://localhost:8769/player?lesson=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/eval/verify-sparkles.mjs <ID> --port 8769
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs --contract ./design-contract.json --url "http://localhost:8769/lesson-hub?id=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs --contract ./design-contract.json --url "http://localhost:8769/player?lesson=<ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs --contract ./design-contract.json --url "http://localhost:8769/homework?lesson=<ID>&item=<HW_ID>"
node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/design-audit.mjs --contract ./design-contract.json --url "http://localhost:8769/quiz?lesson=<ID>"
```
Fix every deterministic Blocker or Major before dispatching LLM critics.

### Step 2 · Dispatch Panel in Parallel (Zero Leading Hypotheses)
Dispatch critics in one parallel batch passing the lesson ID, active `DESIGN.md` + `design-contract.json`, `domain.config.json` (+ `domain-facts.md`), `spec.json`, live route URLs, `2×` DPI screenshot folder (`1600×900`, `2560×1440`, `768×1024`, `390×844`), and round number `N`:
- **Full Audit:** All 10 universal panel critics + any configured `config.extensions.specialistCriticsDir` critics.
- **Staged Pass-6 Audit** (when Passes 1–3 already passed pre-build gates): `design-critic`, `visual-critic`, `interactivity-auditor`, `latency-critic`, `curriculum-continuity-critic`, plus any relevant specialist critic.
- **Pass-6 Underutilized Asset, Direct-Manipulation & Archival Audit:** Confirm (a) quantitative lessons deploy live visual equations (`LS-M3`/`LS-M7`/`LS-I3`, `R-MATH-01`) rather than static formula cards unless justified in `assetAuditNote`, (b) every spatially visible controlled variable exposes an `.ls-dm-handle` (`R-INT-06`) with keyboard isolation (`R-INT-03`), (c) archival imagery satisfies anti-reuse budgets and visible provenance (`R-IMG-07`, `R-HIST-01`), and (d) every mounted interactive component cleans up cleanly via `destroy()` (`R-INT-01`).

### Step 3 · Mandatory Cold Cross-Model Adversary (`R-CRI-01`)
**Never allow the authoring model family to sign off Pass 6 alone.**
- Dispatch an independent critic on a **different model family** running **strictly cold**: provide `DESIGN.md`, `domain-facts.md`, `spec.json`, `dossier.md`, `blueprint.json`, live `2×` DPI screenshots, and interactive lab/diagram JS **without** sharing prior-round `CRITIQUE.md` or critic logs.
- A unanimous `0/0/0` same-model verdict is NOT sufficient for PASS until the cold cross-model adversary verifies `0` Blockers and `0` Majors.

### Step 4 · Independently Verify, Merge & Parse
Independently verify every reported Blocker and Major against rendered screenshots, DOM state, or equations. Drop non-reproducing claims with explicit evidence. Parse and aggregate structured critic JSON via `packages/scripts/eval/parse-critics.mjs` and write the merged report to **`content/lessons/<ID>/critiques/CRITIQUE.md`** and **`critique-summary.json`**:

```markdown
# <ID> · critique · <date>
Overall: PASS | FAIL
Cross-Model Adversary: <model-family> · PASS | FAIL

| Critic | Model | Verdict | Score | Blockers | Majors | Minors |
|---|---|---|---|---:|---:|---:|

## Prior-Round Residual Tracking
| Prior ID | Severity | Status (`fixed` / `disputed` / `open`) | Verification Evidence |

## Fix List (Verified, Most Severe First)
- `<surface/slide>` · `<what>` · `<fix>` · `<critic>`

## Disputed or Unverified Claims (With Evidence)

## What to Keep
```

---

## 4. Bounded Repair Loop, Residual Tracking & Regression Re-Check (`R-CRI-01`)

Fix every verified Blocker and Major (maximum **2** autonomous repair rounds before surfacing `NEEDS_ATTENTION` in `packages/dashboard/`) while obeying three strict anti-drift laws:

1. **Prior-Round Residual Tracking:** Every follow-on round (`N > 1`) MUST explicitly re-list every Round `N−1` Blocker and Major with status **`fixed`** (citing concrete verification evidence), **`disputed`**, or **`open`** — issues may never silently vanish between rounds.
2. **Regression Re-Check Rule:** Whenever a layout, diagram, interactive lab, or copy edit touches a slide, re-run **every** critic whose jurisdiction covers that slide (`fact`, `pedagogy`, `learning`, `styleguide`, `visual`, `design`) — not only the critic that requested the edit.
3. **Promote Recurring Defects Upstream:** Any defect class caught twice across lessons gets promoted into `spec-lint.mjs`, `quiz-lint.mjs`, `hw-lint.mjs`, `design-audit.mjs`, or `domain-rules.mjs` so future lessons catch it deterministically in Pass 3/5.
