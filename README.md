# Lesson Studio

A domain-agnostic, reusable **interactive lesson authoring platform, 16:9 slide design system, asset-creation toolkit, and quality-critic panel** extracted and generalized from the Camera School conservatory stack in `/Volumes/Loadstar/Code/GlassWorks/School`.

## Why This Repo Exists

Camera School invented a deep, battle-tested stack for self-guided interactive lessons:
- A **Unified 16:9 Container-Query Slide Player** (`container-type: size`, zero `transform: scale()`, cue/voice/diagram sync, keyboard/ARIA/reduced-motion discipline, 35 slide types).
- **Composable Interactive Slide Labs** (tactile mask-reveal, NYT-style "You Draw It" prediction canvas, PhET-grade open-discovery sandboxes with draggable pocket tools, drag-and-drop curation walls, visual triage sheets, multi-channel visual forensics, all-intra video timing/scrub labs, 2D spatial floorplan/nomograph benches, and zero-server BYOK Gemini AI multi-voice pin critique + Socratic mentoring).
- **Museum-Grade Asset Creation Pipelines** (9 live zero-auth commercial-safe open museum APIs with canonical diffing & anti-reuse budgets, multi-reference Nano Banana studio-object synthesis, Gemini Omni 1.2 Flash all-intra 360° turntables, dual-track TTS narration, and copyright-clean Gemini Notebooks).
- **Deterministic + Adversarial Quality Gates** (psychometric `quiz-lint`, `spec-lint`, `design-audit`, headless Chrome slide walker/interactivity/latency harness, 20+ specialized critic prompts, and a 5-view local Studio Dashboard).

`lesson-studio` decouples every one of those capabilities from photography via a **Theme Pack** (`packages/themes/`) and **Domain Adapter** (`packages/domain-adapter/`) so any subject — engineering, architecture, medicine, economics, music, earth science, history, software design — can adopt the entire platform or cherry-pick individual skills.

## Three Ways to Reuse Across Projects

1. **As a Whole Antigravity Plugin (recommended for full courses)**
   Link or install this repo as a plugin (`plugin.json` at root) to activate all generalized skills (`skills/`), critics (`critics/`), and baseline rules (`rules/AGENTS.md`) as one toggleable unit.
2. **Cherry-Picked Individual Skills (for asset creation or standalone diagrams/quizzes)**
   Symlink any individual skill folder into another repo's `.agent/skills/`:
   ```bash
   ln -s /Volumes/Loadstar/Code/lesson-studio/skills/open-archive-media-sourcing .agent/skills/
   ln -s /Volumes/Loadstar/Code/lesson-studio/skills/studio-object-synthesis .agent/skills/
   ln -s /Volumes/Loadstar/Code/lesson-studio/skills/object-360-turntable .agent/skills/
   ln -s /Volumes/Loadstar/Code/lesson-studio/skills/interactive-technical-diagram .agent/skills/
   ln -s /Volumes/Loadstar/Code/lesson-studio/skills/psychometric-assessment-craft .agent/skills/
   ```
3. **As an Interactive Slide & Course Runtime (`packages/`)**
   Import `packages/player/`, `packages/slide-kit/`, `packages/themes/`, `packages/scripts/`, and `packages/dashboard/` into a target course repo, and supply a single `domain.config.json` + theme overrides.

## Repository Layout

```text
lesson-studio/
├── plugin.json                    # Antigravity plugin manifest
├── AUDIT.md                       # Complete audit of GlassWorks skills, player, kits, scripts & critics
├── SWARM_PLAN.md                  # 4-wave /swarm execution blueprint with worker briefs & hard gates
├── docs/
│   └── ARCHITECTURE.md            # CS-* -> LS-* generalization map, Theme Pack & Domain Adapter spec
├── skills/                        # Generalized skills (populated by Wave 2 swarm workers)
├── critics/                       # Generalized adversarial critic prompts (populated by Wave 2)
├── rules/                         # Plugin-level AGENTS.md baseline rules
├── packages/
│   ├── player/                    # Unified 16:9 Container-Query Lesson Player
│   ├── slide-kit/                 # LS-* core primitives, drafting diagrams, interactive labs & homework
│   ├── themes/                    # CSS custom-property theme packs (editorial-monograph, blueprint, clean-studio)
│   ├── scripts/                   # Asset creation, archive sourcing, lint, Chrome eval & voice pipelines
│   ├── dashboard/                 # 5-view local QA & Tier-4 Human Sign-Off Control Room
│   └── domain-adapter/            # domain.config.schema.json + pluggable domain rules/facts starter
├── scripts/
│   └── check-decontamination.mjs  # Automated gate verifying zero photography leakage in core packages
└── examples/
    └── starter-lesson/            # Non-photography proof-of-concept lesson validating true portability
```

## Status & Next Step

This repository is initialized with the complete **Skills & System Shareability Audit** ([AUDIT.md](./AUDIT.md)), **Generalization Architecture** ([docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)), **Domain Adapter Schema** ([packages/domain-adapter/domain.config.schema.json](./packages/domain-adapter/domain.config.schema.json)), **Decontamination Gate** ([scripts/check-decontamination.mjs](./scripts/check-decontamination.mjs)), and the executable **4-Wave Swarm Plan** ([SWARM_PLAN.md](./SWARM_PLAN.md)).

To execute the extraction and generalization build, open this repo and invoke `/swarm` pointing the coordinator at `SWARM_PLAN.md`.
