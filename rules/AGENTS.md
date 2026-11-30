# Lesson Studio — Baseline Rules (`rules/AGENTS.md`)

These rules apply when working inside `lesson-studio` or when the `lesson-studio` plugin is enabled in a target course repo:

1. **Zero-Fork Domain Separation:** Never hardcode domain-specific hardware, terminology, course codes, brand URLs, or datasets into `packages/player/`, `packages/slide-kit/`, `packages/scripts/`, `packages/dashboard/`, `skills/`, or `critics/`. Route domain specifics through `domain.config.json` and `packages/domain-adapter/`.
2. **Reuse First:** Before writing bespoke UI, diagrams, charts, viewers, or slide labs, consult `skills/editorial-course-design-system/SKILL.md` and `docs/COMPONENT_GUIDE.md` to mount the canonical `LS-*` kit primitive.
3. **Interactive Slide Invariants:**
   - Desktop 16:9 stage uses CSS Container Queries (`container-type: size`, `cqi`/`cqb`) — never `transform: scale()`.
   - Every interactive diagram or simulation with sliders/controls must expose companion on-diagram direct-manipulation drag handles (`direct-manip.js`, `≥44×44px` hit target, 60 fps two-way sync).
   - Zero-Crop Law (`object-fit: contain`) on archival plates; zero pre-reveal answer leaks in titles, alt text, or initial slider defaults; typography floor `≥12px`; WCAG AA contrast.
4. **Deterministic-Before-LLM Gates:** Run `check-decontamination.mjs` (in `lesson-studio`), `spec-lint`, `quiz-lint`, `design-audit`, and headless Chrome `lesson-walk` / `lesson-interact` / `lesson-latency` before invoking adversarial critics.
5. **Cold Cross-Model Visual Verification:** Interactive slide labs (`LS-I1`–`LS-I9`) and technical diagrams require 2× DPI visual inspection by an independent critic (`interactive-beauty-critic` ≥95/100 or `diagram-critic` ≥94/100).
