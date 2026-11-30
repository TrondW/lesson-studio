---
name: slide-lab-byok-ai-critique
description: Build zero-server student-BYOK Gemini AI critique panels and Socratic mentors (LS-I9 mountVirtualCrit with clickable (x,y) coordinate pins and mountSocraticMentor capped at 4-5 turns) using packages/slide-kit/labs/byok-gemini-kit.js. Enforces strict course placement budgets, customizable domain personas, anti-sycophancy and honest-failure prompt contracts, client-side image compression, mandatory 100%-credit deterministic non-AI fallback, active DESIGN.md theming, and ai-pedagogy-critic + cold cross-model interactive-beauty-critic (>=95/100).
---

# Lesson Studio · Zero-Server BYOK AI Critique & Socratic Mentor (`LS-I9`)

Use this skill **sparingly** (`R-AI-04`: maximum **`3–5` AI-enabled labs per ~20-lesson course**, configured in `domain.config.json → pedagogy.aiPlacementBudget`, never on consecutive lessons) ONLY where open-ended visual judgment, multi-perspective critique, or guided Socratic reasoning genuinely outperforms deterministic widgets.

> **Zero-Server Architecture (`R-AI-01`–`R-AI-03`):** The course remains 100% static. All Gemini REST requests execute **directly from the learner's browser** using the learner's own Google AI Studio key stored strictly client-side under `${config.storagePrefix}.geminiKey.v1` (`resolveStorageKey`). Every `LS-I9` slide or homework MUST deliver a first-class **deterministic non-AI fallback awarding 100% of points with zero API key**.

## Binding References
- Active project `DESIGN.md` (`@layer ls.theme`, `--ls-*` tokens) and `docs/RULES.md` (`R-AI-01`–`R-AI-05`, `R-INT-01`, `R-VIS-02`)
- Runtime module: `packages/slide-kit/labs/byok-gemini-kit.js` (`mountVirtualCrit`, `mountSocraticMentor`, `openAiPassModal`, `buildStructuredCritiquePrompt`, `validateCritiqueResponse`, `downscaleImageToJpegBase64`, key vault helpers)
- Domain / prompt gate: `critics/ai-pedagogy-critic.md` (**Adversarial Prompt, Schema & Fallback Gate**)
- Cold cross-model beauty gate: `critics/interactive-beauty-critic.md` (**PASS `≥ 95/100` + `0` Hard Vetoes**)

---

## 1. Student BYOK Key Vault & Cost Guardrails (`R-AI-02`, `R-AI-03`)

Never block course browsing or landing pages behind an API key prompt. `byok-gemini-kit.js` provides a quiet **AI Pass** drawer (`openAiPassModal({ config })`):
- Links directly to `https://aistudio.google.com/apikey` with plain-English privacy disclosure (key stays in browser storage, sent only via `x-goog-api-key` header to `generativelanguage.googleapis.com`).
- Explicit storage choice: **This session only (`sessionStorage`, default)** vs. **Remember on this device (`localStorage`)**, plus one-click **Verify Key** and **Clear Key**.
- **Built-in Quota & Latency Protections:**
  - Default model: `gemini-2.5-flash` (fast multimodal vision + strict JSON schema, `thinkingBudget: 0` by default).
  - Automatic client-side JPEG downscaling (`downscaleImageToJpegBase64`, capped `≤ 1024 px` long edge, quality `0.82`) before any vision call.
  - Hard engine caps: `maxCritRounds ≤ 2` (`mountVirtualCrit`) and `maxTurns ≤ 6` (target `4–5` turns in `mountSocraticMentor`), with a live session call counter (`getSessionCallCount`).
  - Voice dictation (Web Speech API) is strictly opt-in with text always primary and graceful fallback when unsupported.

---

## 2. Archetype `LS-I9a` · Virtual Multi-Voice Critique Panel (`type: "virtual-crit"`)

Simulates a disciplinary studio critique with **3–4 domain-configured expert voices** pinned directly onto a mounted study plate, learner upload, or `LS-I4` Curation Wall handoff (`specKey: "critique"`).

### Customizable Domain Personas (`cfg.critics[]`)
By default, `byok-gemini-kit.js` ships 4 domain-neutral defaults (`structure`, `method`, `clarity`, `systems`), and every course SHOULD customize `cfg.critics[]` to match its exact discipline:
- *Architecture:* `structural` (Load Path Engineer), `daylight` (Envelope & Daylight Critic), `circulation` (Spatial Flow Reviewer)
- *UX / Product Design:* `hierarchy` (Visual Hierarchy Critic), `accessibility` (WCAG Auditor), `taskflow` (Interaction Architect)
- *Clinical / Lab Medicine:* `morphology` (Diagnostic Morphologist), `artifact` (Imaging QA Physicist), `differential` (Clinical Reasoner)
- *Editorial / Scientific Illustration:* `accuracy` (Technical Fact Reviewer), `drafting` (Visual Economy Critic), `audience` (Reader Comprehension Editor)

### Anti-Sycophancy & Structured Pin Contract (`R-AI-05`)
`buildStructuredCritiquePrompt(cfg)` enforces:
1. **Zero Sycophancy:** Never open with *"Great job!"*, *"Nice work!"*, or generic praise — lead immediately with concrete observable evidence.
2. **Strict Observable Grounding:** Cite only geometry, labels, contrast, alignment, proportions, and artifacts visibly present in the plate.
3. **Honest Failure Detection:** Plainly and constructively call out blank, pure-noise, illegible, incomplete, or off-topic uploads.
4. **Constructive Disagreement:** Each critic speaks strictly from their own disciplinary lens, surfacing real craft trade-offs.
5. **Bounded Coordinate Pins (`[4, 96]%`):** Every critic object returns `{ id, observation, tension, nextMove, pin: { x, y, label } }`; `validateCritiqueResponse()` parses JSON strictly and clamps every `(x, y)` into `[4, 96]%` so pins never clip off the frame edge.

### Declarative `spec.json` Schema (`type: "virtual-crit"`, `specKey: "critique"`)

```json
{
  "type": "virtual-crit",
  "layout": "bleed-diagram",
  "title": "Defend your passive-solar section against a three-critic review panel",
  "critique": {
    "plateNo": "LS-I9 · CRITIQUE PANEL",
    "domain": "architectural environmental design",
    "artifactType": "building section drawing",
    "imageSrc": "/assets/lessons/arch-09/solar-section-study.webp",
    "imageCaption": "Reference passive-solar section study (42 deg N latitude)",
    "prompt": "Inspect the three pinned findings below or upload your own hand-drawn/CAD passive-solar section for live multi-voice critique.",
    "allowUpload": true,
    "maxCritRounds": 2,
    "critics": [
      { "id": "solar", "monogram": "SL", "name": "Solar Geometry Critic", "lens": "Overhang depth, summer solstice shading cutoff, winter solar penetration" },
      { "id": "thermal", "monogram": "TM", "name": "Thermal Mass Reviewer", "lens": "Direct-gain slab exposure, night-flush path, insulation continuity" },
      { "id": "drafting", "monogram": "DR", "name": "Section Clarity Editor", "lens": "Scale bar legibility, north/south orientation, unambiguous wall-assembly hatching" }
    ],
    "rubricContext": "Verify 68 deg summer altitude shading, 24 deg winter ray entry onto exposed floor mass, and unbroken exterior thermal envelope.",
    "fallbackCritique": {
      "overallRead": "Winter rays reach the interior floor mass cleanly, but the south eave depth under-shades high summer sun and the slab-edge thermal bridge remains uninsulated.",
      "critics": [
        {
          "id": "solar",
          "observation": "South overhang projects only 0.45 m above a 2.1 m glazing head height.",
          "tension": "High summer rays (68 deg) still strike the upper third of the south glass, driving afternoon overheating.",
          "nextMove": "Extend the south overhang to 0.85 m or add a calibrated exterior louver.",
          "pin": { "x": 72, "y": 31, "label": "Short south overhang" }
        },
        {
          "id": "thermal",
          "observation": "Concrete floor slab extends continuously into the exterior patio without a thermal break.",
          "tension": "Conductive edge loss drains stored winter solar heat straight to winter outdoor air.",
          "nextMove": "Insert 75 mm rigid perimeter insulation isolating the interior slab from exterior concrete.",
          "pin": { "x": 66, "y": 78, "label": "Unbroken slab edge" }
        },
        {
          "id": "drafting",
          "observation": "Section omits a graphic scale bar and cardinal orientation arrow.",
          "tension": "A reviewer cannot verify overhang-to-glazing ratios or confirm which facade faces equatorward.",
          "nextMove": "Add a 2 m graphic scale bar and explicit S/N arrow directly on the section baseline.",
          "pin": { "x": 18, "y": 86, "label": "Missing scale & compass" }
        }
      ],
      "selfAudit": [
        "Verified summer solstice sun angle is blocked across 100% of south glazing.",
        "Confirmed winter solstice rays strike interior thermal mass rather than carpet/furniture.",
        "Checked exterior insulation envelope for continuous perimeter closure."
      ]
    }
  }
}
```

- **Editorial Presentation (`DESIGN.md`):** Renders as an archival critique sheet (plate on `--ls-surface-stage` with numbered clickable pins synced to clean editorial columns and monogram badges — **never** rounded chat bubbles).

---

## 3. Archetype `LS-I9b` · Socratic Text / Oral Mentor (`type: "socratic-mentor"`)

Focused **`4–5` turn** Socratic coaching (`specKey: "mentor"`) driven by customizable `cfg.stages[]` (e.g., *Observe → Analyze → Evaluate*, *Symptom → Hypothesis → Test → Fix*, or *Claim → Evidence → Counterexample → Revision*):
- Supports domain-specific `stages: [{ id, label, opening, checkWords[], trapWords[] }]` and `interpretiveTrapWords[]` so the mentor flags premature leaps (e.g., jumping to interpretation or diagnosis before stating observable physical evidence) in **both live AI mode and deterministic Guided Practice fallback**.
- Caps conversation strictly at `maxTurns` (default `5`, hard cap `6`) and closes with a concrete synthesis takeaway.
- Returns `{ el, setImage, refreshKeyState, getState, reset, destroy }` ensuring clean `AbortController` + Web Speech teardown on slide exit (`R-INT-01`).

---

## 4. Mandatory Non-AI Fallback & Dual-Critic Gate

- **100%-Credit No-Key Fallback (`R-AI-01`):** Whenever no Gemini key is connected (or on HTTP 401/403/429/network failure), both `mountVirtualCrit` and `mountSocraticMentor` seamlessly operate in full-credit deterministic fallback mode (annotated reference pins + self-audit checklist for `virtual-crit`; stage-gated Guided Practice with leap-word detection for `socratic-mentor`).
- **Domain Critic:** **`ai-pedagogy-critic`** (`critics/ai-pedagogy-critic.md`) tests `systemInstruction` against 3 adversarial mock inputs (strong submission, flawed submission, blank/off-topic input), verifying zero sycophancy, domain grounding, valid JSON schema + `[4, 96]%` pin bounds, placement budget compliance (`R-AI-04`), and 100% no-key fallback parity.
- **Beauty Critic:** **`interactive-beauty-critic`** (`critics/interactive-beauty-critic.md`) audits 2× DPI screenshots of **Connected State**, **No-Key Fallback State**, and **AI Pass Drawer** across desktop, tablet, and mobile (**`≥ 95/100` + `0` Hard Vetoes**).
