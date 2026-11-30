# Lesson Studio · Writing, Voice & Notation Style Guide

> **Learning Science:** [`LEARNING_PRINCIPLES.md`](./LEARNING_PRINCIPLES.md) · **Lesson Template:** [`LESSON_TEMPLATE.md`](./LESSON_TEMPLATE.md) · **Rules Ledger:** [`RULES.md`](./RULES.md) (`R-WRT-01`–`R-WRT-10`, `R-FACT-01`, `R-SYS-15`, `R-SYS-23`)

The voice of a Lesson Studio lesson is an experienced practitioner teaching one attentive adult learner at a shared workbench. It is calm, concrete, exact, and direct: say what to do, what changes, and why, in plain English. Clarity always outranks theatrical style.

---

## 1. Sentences & Voice (`R-WRT-01`–`R-WRT-07`)

- **Register:** Write complete sentences in the second person (`you`), present tense, with natural contractions (*"Move the support closer to the load and you'll see the reaction force climb"*).
- **Sentence length (`R-WRT-07`):** Aim for **`≤24` words per prose sentence** (hard ceiling `≤38` words). Avoid stacking multiple clauses, parenthetical asides, and em-dash chains into a single sentence. One clause, one job.
- **No staccato fragment lists:** Replace telegraphic rhythm fragments (*"Tension, length, density: the whole system."*) with plain complete statements.
- **No closing aphorisms or slogans:** Cut rhetorical mic-drop lines (*"The model suggests; the engineer decides"*, *"and that's the point"*, *"guides, never laws"*).
- **Colons (`R-WRT-04`):** Use colons for genuine definitions or lists, never as dramatic drumrolls (*"The core insight: ..."*, *"Rule of thumb: ..."*). Use at most one colon per sentence or line.
- **Em dashes (`—`, `R-WRT-04`):** Use sparingly. Pick ONE spacing convention across the entire lesson—house default is **unspaced em dash (`—`)** in running prose. Never mix spaced ` — ` and unspaced `—`, and prefer a period or comma whenever clearer.
- **Spelling (`R-WRT-05`):** Maintain consistent spelling across all slides, captions, quizzes, and UI copy (default: American English—`color`, `gray`, `meter`, `center`, `modeling`, configurable via `domain.config.json`).

---

## 2. Anti-AI-Slop & Crutch-Word Discipline (`R-WRT-02`)

### Banned Filler Words & Stock Tropes
Never use: `delve`, `crucial`, `seamless`, `seamlessly`, `elevate`, `unlock` *(except for a physical lock)*, `journey`, `testament`, `tapestry`, `game-changer`, `effortless`, `razor-sharp`, `masterpiece`, `realm`, `landscape` *(used metaphorically)*, `"it's not just X, it's Y"`, `"whether you're X or Y"`, `"let's dive in"`.

### Zero LLM Antithesis Tics
Avoid repetitive negative-parallelism cadences (`"not X—Y"`, `"not X; Y"`, `"never X—it's Y"`, `"isn't X—it's Y"`, `"don't X; they Y"`). State directly what the mechanism *does* rather than defining it by negation.

### Crutch-Adverb Budget
Cut inflated intensifiers that add zero precision: `strictly`, `physically`, `exact`/`exactly` *(outside literal mathematical equality)*, `deliberate`/`deliberately`, `cleanly`, `unmistakable`, `precisely`, `crisp`, `directly`, `automatically`. Never write phrases like `"exact same"` or `"strictly zero"`. Keep any legitimately needed technical instance under `3–5` occurrences per lesson.

---

## 3. Literal Instructional Language (`R-WRT-03`, `R-WRT-08`)

- **Literal physical verbs only:** A beam *rests on* a pin support; a valve *opens* to `40%`; a sensor *mounts on* the housing. Never personify equipment or use figurative verbs (*"the truss wears a load"*, *"the wave wants to flatten"*, *"the circuit tries to push"*).
- **Say the whole thing:** Every sentence must stand on its own without guessing an unspoken antecedent. Write *"the numbered graduations along the vernier scale (`0` to `10 mm`)"*, not *"why the numbers run `0` to `10`"*.
- **Assertion takeaway headings (`R-TPL-07`):** Every concept slide heading is a complete takeaway sentence (`≥4` words):
  - *Good:* `Doubling string tension raises pitch by less than an octave`
  - *Bad (label):* `Tension and frequency`
  - *Bad (teaser):* `What happens when you double tension?`
  - *Bad (spoiler):* `Doubling tension multiplies frequency by 1.414` *(spoils an upcoming prediction/calculation, `R-TPL-08`)*
- **Ratios are multiplication:** Write *"each octave doubles the frequency"* or *"multiplies the flow rate by `1.4`"*, never *"grows by `1.4`"*.
- **Define symbols completely (`R-WRT-08`):** Every displayed formula includes a `"where"` glossary with `≥3`-word definitions and explicit units:
  - *Good:* `$v$ transverse wave speed along the string, in $\text{m/s}$`
  - *Bad:* `$v$ wave speed`
- **No decorative or jargon eyebrows (`R-SYS-23`):** Never place category kickers (`UNIT 2 · FUNDAMENTALS`, `CORE MENTAL MODEL`, `1.2 · TL;DR`) above slide headings, cards, or hub sections.

---

## 4. Plain-English Summary Bullet Law (`R-PL3-05`)

The final slide of every deck (`type: "summary"`, `cardStyle: "field-card"`) carries **up to 10 direct, memorable, plain-English bullets** summarizing what actually matters to retain:

- Each bullet is a complete, concrete takeaway sentence (no clever two-word titles, no bold-prefix slogan gimmicks like `"Rule 1 — Tension talks, length answers."`).
- Every bullet traces directly to a premise taught on-deck (`R-PED-03`).
- Zero eyebrows, zero multi-column tricks, zero `"Up next"` prose—just the takeaways and one bottom-right **`Finish Lesson →`** button routing to the locked `/quiz`.

---

## 5. Checks, Hints & Quiz Prose (`R-WRT-09`, `R-WRT-10`, `R-PED-04`, `R-PED-09`)

- **Every wrong answer explains why:** Every check distractor (`miss`), numeric trap (`hints`), and quiz option (`optionWhy[]`) diagnoses the specific misconception behind that error. `"Try again."` is never acceptable feedback. Empty numeric submissions always reply `"Type a number first."`
- **Quoted quiz feedback (`R-WRT-10`):** Graded quiz reviews quote the learner's response verbatim:
  > `You answered "400 Hz". 400 Hz sets the wavelength equal to L (the second harmonic) instead of 2L. The right answer is "200 Hz". Fixed endpoints force half a wavelength across the string, so f₁ = v / (2L).`
- **Non-spoiling 2-step hint ladders (`P20`, `R-PED-09`):**
  - *Hint 1:* Orienting frame or conceptual question (never copying the stem or citing `"Slide 6"`).
  - *Hint 2:* Scaffolds the rule or works one parallel first step while leaving `≥1` reasoning or calculation step to the learner—never stating the final answer or option text.
- **Anti-test-wiseness (`R-WRT-09`, `R-QZ-04`):** Keep all options parallel in grammar and length; never isolate absolute words (`only`, `always`, `never`, `all`, `zero`) inside distractors; never write compound `"X or Y"` escape-clause keys.

---

## 6. SI, Mathematical & Greek Typography (`R-FACT-01`, `R-SYS-15`)

| Convention | Correct | Avoid |
|---|---|---|
| **Unicode minus (`−`, U+2212)** | `−12 dB`, `−4.5 °C`, `−2.0 kPa` | `-12 dB`, `-4.5 °C` (ASCII hyphen) |
| **Multiplication sign (`×`, U+00D7)** | `4×`, `8×`, `120 × 60 mm`, `2.5 × 10⁴` | `4x`, `8x`, `120 x 60 mm` |
| **Number–unit spacing** | `440 Hz`, `20 °C`, `12.5 kN`, `≥ 1.2 m` | `440Hz`, `20°C`, `≥1.2 m` |
| **Exact SI & Greek casing** | `mm`, `nm`, `kHz`, `m/s`, `Ω`, `α`, `λ`, `μm` | `MM`, `NM`, `KHZ`, `text-transform: uppercase` on units |
| **Generic vs. proper nouns** | `cantilever beam`, `cell membrane`, `price floor` | `Cantilever Beam`, `Cell Membrane` |
| **Citations (`R-FACT-05`)** | `Halliday & Resnick, 10th ed. (2014), pp. 428–431` | `pdf p. 455` leaked into learner prose |

---

## 7. Dual-Track `narration` & `tts` Guidelines (`R-PL3-01`, `R-OPS-01`)

Every slide carries spoken instruction targeting **20–45 seconds (~50–110 spoken words)** at a natural `145–155 WPM` pace.

- **Screen vs. Voice Division (`P6`):** Screen displays concise takeaway headings, symbols, equations, and visuals; spoken `narration` delivers the warm, connected explanation without reading on-screen sentences word-for-word and without narrating UI chrome (*never* say `"press the right arrow"`, `"click the dock below"`, or `"as shown in slide 4"`).
- **Two Synchronized Fields in `spec.json`:**
  1. **`narration`** — Clean human-readable transcript displayed in live `CC` captions and accessibility transcripts, using standard scientific notation (`440 Hz`, `−6 dB`, `λ = 2L`, `1839`).
  2. **`tts`** *(optional override when speech synthesis needs disambiguation)* — Phoneticized strictly for `lesson-voice.py` TTS generation while preserving exact meaning:
     - Years & decimals: `"eighteen thirty-nine"`, `"two point four meters"`, `"minus six decibels"`.
     - Formulas & Greek letters: `"lambda equals two L"`, `"f one equals v divided by two L"`.
     - Initialisms vs. acronyms: letter-spaced when read letter-by-letter (`"E C G"`, `"P H"`, `"D C"`), solid word when pronounced as a word (`"NASA"`, `"laser"`).
- **Pronunciation Lexicon (`domain.config.json`):** Place recurring domain terms, scientist surnames, and unit expansions in `domain.config.json` → `voice.pronunciationLexicon` so `lesson-voice.py` applies them consistently across every lesson in the course.
- **No Boilerplate Repetition:** No two lessons share canned opening or closing lines; shorten recurring operational reminders as the course advances.
