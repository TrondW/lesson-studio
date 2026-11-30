# Learning Principles for Self-Guided Interactive Lessons

A self-guided Lesson Studio course is taken independently, without a live instructor in the room to notice hesitation or confusion. The lesson itself has to perform that instructional work. `LESSON_TEMPLATE.md` fixes the structural skeleton of a lesson; this document defines the research-backed practices that make every slide, interactive lab, homework exercise, and quiz item actually teach.

The `learning-critic` audits every lesson against these 22 numbered principles and cites them by ID (`P1`–`P22`). Where `LESSON_TEMPLATE.md`, `STYLE.md`, or the active project's `DESIGN.md` sets a stricter concrete rule, that specification governs.

---

## A. Start From the Outcome

- **P1. Observable outcomes.** Every learning outcome describes something the learner can do, calculate, diagnose, or decide—never vague mental states like "understand" or "appreciate."
  - *Example (Structural Engineering):* "Calculate the bending moment at midspan of a simply supported beam under a point load."
  - *Example (Economics):* "Predict the direction of equilibrium price and quantity after a simultaneous supply contraction and demand rise."
- **P2. Backward design.** Every declared outcome is assessed in the locked Mastery Check quiz (and/or standalone homework), and every slide serves at least one outcome. Any slide that serves no outcome is cut or moved into optional reading.
- **P3. One main idea per lesson**, sized for a single sitting a learner can finish without fatigue. `spec.duration` records an honest sitting estimate summing slides and assigned media.

---

## B. Manage Cognitive Load

- **P4. One new thing at a time (DAG vocabulary hygiene).** A slide introduces at most one new term or symbol beyond its main idea. Every domain term, unit, or symbol (`impedance`, `eigenfrequency`, `elastance`, `modulus of rupture`, `deadweight loss`, `covalent radius`, `log₂`) is defined at or before its first use unless an *existing, completed* upstream prerequisite explicitly introduced it (`R-PED-10`). Use one term and one symbol consistently across every later slide.
- **P5. Words next to what they describe (spatial contiguity).** Place labels directly on the figure, schematic, or specimen—never in a detached paragraph that forces the learner to hunt back and forth. Any on-screen instruction names the exact control label shown in the UI.
- **P6. No redundancy.** Never repeat the same sentence in two places on screen, and never write spoken narration that reads on-screen bullets verbatim word-for-word. Screen carries concise visual anchors and exact symbols; spoken narration carries the explanation; `Notes` carries deeper background and citations.
- **P7. Coherence.** Exclude anything merely interesting that does not advance the slide's single claim: no decorative facts, off-topic anecdotes, filler images, or unused controls.
- **P8. Learner pacing.** The learner always controls slide progression, can step backward freely, and can repeat any simulation or interaction. Nothing important disappears on an automatic timer; `Auto` narration pauses explicitly at `pauseForExperiment` interactive checkpoints.

---

## C. Make the Learner Do Something

- **P9. Predict before the explanation (zero stimulus leaks).** Whenever an outcome can be reasonably estimated, ask the learner to commit a prediction before revealing the physical result (via `LS-Q1` Prediction Gate, `LS-I1` Tactile Reveal, or `LS-I2` Draw-to-Predict). "Adjust the slider and watch" with no commitment question is a missed prediction opportunity. Never spoil the answer in any preceding heading, opening copy, cover outcome, caption, readout, or `<img>` alt text (`R-PED-09`), and never anchor initial sliders directly on the target answer.
- **P10. Worked example, then fade.** The first application of any quantitative law is fully worked: real numbers, every arithmetic step, the physical reason, and a complete visible `"where"` symbol glossary. Later slides fade scaffolding—first a partially worked case, then an unassisted transfer problem in a check or the final quiz.
- **P11. Interaction carries the concept.** The variable the learner manipulates is the exact causal variable the slide teaches, and what updates on screen is its physical consequence. Clicking Next, spinning a 3D model without linking the motion to a claim, or adding a decorative toggle is not meaningful interaction.
  - *Example (Acoustics):* Dragging a finger node along a vibrating string to its midpoint doubles the fundamental frequency and raises the pitch by one octave.
- **P12. Misconceptions are met directly.** Show the likely wrong mental model failing—through a prediction mismatch, a contrasting-case comparison, a drop-in obstacle in a discovery sandbox (`LS-I3`), or a diagnostic distractor with a specific explanation—rather than merely stating the correct rule. Never accidentally plant a new misconception through a sloppy metaphor or mismatched measurement tool.
  - *Example (Circuits):* Rather than only asserting that current is conserved in series, let the learner place a pocket ammeter before and after a resistor in an `LS-I3` sandbox to disprove the "current gets used up" belief.

---

## D. Retrieval and Feedback

- **P13. Retrieval, not rereading (zero answer leaks & check density).** Core ideas are retrieved from memory in checks and the locked `/quiz`. No check may be answerable by reading the preceding slide's heading, readout, caption, or `<img>` alt text (`R-PED-09`). On quantitative/derivation decks that use inline checks, place at least 1 graded check per 2 concept slides (never counting a warm-up, summary, or quiz slide as concept coverage).
- **P14. Explanatory feedback, at once (checks AND final quiz).** Every answer—right or wrong—explains *why*. Every wrong option in inline checks (`miss`), fault clinics (`miss`), and multiple-choice final-quiz items (`optionWhy[]`) corresponds to a genuine same-domain misconception and carries its own tailored explanation.
- **P15. Spacing and interleaving (spread across all outcomes).** Earlier principles return later in the lesson in mixed problems, and at least one integrative problem requires combining multiple rules at once. Spread retrieval evenly across *all* outcomes—never drill one fact three times while leaving another outcome untested. When a deck includes a Slide-2 prerequisite warm-up, retrieve an actual outcome from an *existing* upstream lesson using a fresh scenario and fresh numbers.
- **P16. Application, not recognition (zero recycling & anti-test-wiseness).** Checks, homework items, and quiz questions present fresh situations and fresh numbers—never duplicating an inline check inside `/quiz` or reusing a slide's worked example. Distractors must be plausible same-domain misconceptions passing the Beginner Elimination Test: zero cross-domain throwaways, zero absolute-word giveaways (`only`, `always`, `never`, `all`) appearing exclusively in wrong options, and zero sole-jargon-echo keys.

---

## E. Replace the Missing Teacher

- **P17. Orientation.** The learner always sees where they stand in the lesson (compact frame counter, thumbnail rail, Lesson Hub 100-point scorebar) and how much remains. Cover, Hub outcomes, and durations stay strictly synchronized (`R-TPL-01`, `R-TPL-03`).
- **P18. Prerequisites that can be checked.** Lesson Hub `"Before you start"` items state assumed skills in concrete, self-testable terms tied to *existing* upstream lessons (e.g., *"Solve a right-triangle force component using sin θ and cos θ"*), ordering safety-critical prerequisites ahead of lab lessons.
- **P19. An early win.** Within the first few slides, the learner produces a real, visible result by their own action (e.g., sketching a predicted curve, adjusting a bridge truss load to observe deflection, or identifying a key anatomical landmark).
- **P20. A way out of being stuck (non-spoiling 2-step hints).** When a learner misses a check or hesitates, provide a graduated 2-step hint ladder (`hintLadder[]`):
  - **Hint 1:** An orienting conceptual frame or guiding question (never copying the question stem, never pointing to `"Slide N"` or offline book pages).
  - **Hint 2:** Scaffolds the method or demonstrates ONE parallel first step while leaving at least one reasoning or calculation step to the learner—**Hint 2 never states the final numeric answer, exponent, or correct option text** (`R-PED-09`).
  - Never stack duplicate overlapping hint arrays with repeated prose.
- **P21. A next action.** Every deck closes cleanly on a plain-English Summary card (`field-card`) answering the opening question strictly from premises taught on-deck, transitioning to a single **`Finish Lesson →`** button into the locked Mastery Check, and pointing on the Hub to feasible real-world practice (keeping learner lab-sheet measurement cells blank) and the exact downstream `leadsTo` lessons.

---

## F. Evidence From Learners

- **P22. Tested on learners.** A lesson is not finished until two or three representative learners complete it unaided. Where they stall, which hints they trigger, and which quiz items they miss govern the next revision. Automated critics cannot replace learner trials; they verify that the lesson records the structured telemetry (`onSubmit` in `progress-store.js`) needed to evaluate those trials.

---

## G. Five Knowledge-Type Teaching Patterns

Not every lesson is a formula derivation. In Pass 2 (`blueprint.json`), every learning outcome is tagged with its **Knowledge Type**, which binds the actual instructional moves and component choices (`R-PED-08`):

| Knowledge Type | Cross-Domain Examples | Core Teaching & Assessment Move | Primary `LS-*` Components |
|---|---|---|---|
| **1. Physical / Quantitative Law (`KT-1`)** | Acoustics ($v = f\lambda$), Structural Beam Bending, Ohm's Law, Gas Laws, Economic Elasticity | Predict (`P9`) → manipulate causal variable → worked derivation reveal (`P10`, visible `"where"` list) → fade → fresh-number transfer (`P16`) | `LS-Q1`, `LS-M1`–`LS-M3`, `LS-M7`, `LS-D1`/`LS-D2`, `LS-CH1`–`LS-CH6`, `LS-I2`, `LS-I3`, `LS-Q3` |
| **2. Perceptual / Visual Discrimination (`KT-2`)** | Histology Tissue Staining, Geological Rock Strata, Architectural Proportion, ECG Waveform Reading, Typography Kerning | **Contrasting-case discrimination:** pair two real specimens differing along one dimension → learner classifies or predicts *before* reveal → image/waveform-based checks (`≥2` visual items when `KT-2` leads; never text-only checks alone) | `LS-V1`–`LS-V6` (Scrubber, 4×/8× Loupe, Sparkle Plate), `LS-I1`, `LS-I5`, `LS-I6`, `LS-Q2` |
| **3. Procedural / Embodied Craft (`KT-3`)** | Pipetting & Titration Protocol, Woodworking Joinery Sequence, Clinical Triage Workflow, Audio Mixing Gain Staging, PCB Soldering | Clear mental model → guided sequence with fading scaffolds → **Fault Diagnosis & Recovery** (*"why did the solder joint bridge / bridge truss buckle?"*) with genuine same-domain failure distractors | `LS-D4`/`LS-D8`, `LS-A3`/`LS-A4`, `LS-I7`, `LS-I8`, `LS-Q5` Fault Clinic, `sequence-order` Homework |
| **4. Critical, Historical & Analytical (`KT-4`)** | Architectural History, Urban Planning Critique, Historical Cartography, Legal/Policy Case Reading, Art & Design Criticism | Close examination of **real, cleared primary artifacts** (≥3 commercial-safe archival plates or primary exhibits before any disclosed generated illustration, `R-PED-07`) + curated video (`LS-A2`) → structured *Describe → Interpret → Evaluate* practice → applied analytical judgment checks (never fake formulas) | `LS-A2` Screening Room, `LS-V1`–`LS-V7`, `LS-I4` Curation Wall, `LS-I9` Virtual Crit (with non-AI fallback), anchored `LS-Q5` Rubric |
| **5. Integrative Studio / Field Practice (`KT-5`)** | Acoustic Room Design, Passive-Solar Building Siting, Watershed Field Survey, Structural Load Testing, Editorial Sequencing | **Pre-Action Hypothesis Loop:** commit predicted measurements *before* running the bench or field test → execute in an interactive bench (`LS-I3`/`LS-I8`) or real-world field protocol (blank Hub `LS-T2` lab-sheet cells) → post-mortem evaluation against rubric | `LS-I3`, `LS-I8`, `LS-T2` Lab Sheet, `field-check` Homework, `LS-Q5` 4-Criterion Crit Rubric |

---

## H. Deck vs. Lesson Hub Contract & Solo Calibration

1. **Zero `P6` Redundancy & Single Source of Truth:** The **16:9 Player Deck** (`/player?lesson=<ID>`) is 100% self-contained for mastery—every outcome assessed on the locked 10-question `/quiz` is taught and practiced on-deck (every premise of the Opening → Summary resolution appears on slides, never buried in `Notes`). Hub outcomes and Cover framing remain strictly consistent (`R-TPL-01`), session durations sum honestly (`R-TPL-03`), and Hub labs never contradict deck mechanics or pre-fill learner measurement rows.
2. **Division of Responsibilities:** The **Lesson Hub** (`/lesson-hub?id=<ID>`) owns orientation (`In this lesson` outcomes + Cover Launcher), self-testable prerequisites (`P18`), clickable free online readings, standalone assigned videos (`/watch`), interactive homework (`/homework`), and the locked Mastery Check (`/quiz`). Never include classroom `"Discuss with classmates"` prompts in solo courses (`R-HUB-01`).
3. **Rubric Precision:** Every 4-criterion Crit Room rubric (`LS-Q5`) defines concrete, observable **Beginning (1) vs. Developing (2) vs. Strong (3)** anchors so a solo learner can self-assess honestly without vague adjectives.

---

## Primary Research Sources

- Mayer, R. E., *Multimedia Learning*, 3rd ed. (2020): coherence, signaling, redundancy, spatial contiguity, segmenting, pre-training.
- Sweller, J., Ayres, P., & Kalyuga, S., *Cognitive Load Theory* (2011): worked-example effect and guidance fading.
- Wiggins, G., & McTighe, J., *Understanding by Design*, 2nd ed. (2005): backward design.
- Brown, P. C., Roediger, H. L., & McDaniel, M. A., *Make It Stick* (2014): retrieval practice, spacing, interleaving, generation.
- Roediger, H. L., & Karpicke, J. D., *Psychological Science* 17(3) (2006): the testing effect.
- Hattie, J., & Timperley, H., *Review of Educational Research* 77(1) (2007): formative explanatory feedback.
- Haladyna, T. M., Downing, S. M., & Rodriguez, M. C., *Applied Measurement in Education* 15(3) (2002): multiple-choice item-writing taxonomy.
- Perkins, K., Adams, W., Dubson, M., et al. (PhET Interactive Simulations): implicit scaffolding and open discovery.
