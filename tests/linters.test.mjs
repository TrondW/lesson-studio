/**
 * Lesson Studio · Linters, Custom DESIGN.md Contract & Critic Parser Test Suite
 *
 * Exercises:
 *   - outline-audit.mjs
 *   - spec-lint.mjs (including dynamic `config.extensions.domainLintRulesModule` + reuse audit)
 *   - quiz-lint.mjs (R-QZ-01..07 psychometric rules + exam anti-cloning)
 *   - hw-lint.mjs (all 5 standalone engines, 20-pt sum, distractor parity, zero quiz clones)
 *   - design-audit.mjs (default contract + custom `DESIGN.md` compiled via `compile-design-md.mjs`)
 *   - parse-critics.mjs (markdown + JSON multi-round critic aggregation)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { auditOutline } from '../packages/scripts/lint/outline-audit.mjs';
import { auditImageReuse, lintSpec } from '../packages/scripts/lint/spec-lint.mjs';
import { auditExamQuestions, auditLessonSpecQuiz, auditQuestionSet } from '../packages/scripts/lint/quiz-lint.mjs';
import { lintHomeworkSpec } from '../packages/scripts/lint/hw-lint.mjs';
import { auditDesignFiles } from '../packages/scripts/lint/design-audit.mjs';
import { parseCriticHistory } from '../packages/scripts/eval/parse-critics.mjs';
import { compileDesignMd } from '../packages/themes/compile-design-md.mjs';

function makeValidQuiz10() {
  // Balanced 10-question quiz: keys [0,1,2,3,0,1,2,3,0,1] -> dist [3,3,2,2], maxRun=1
  const topics = [
    { stem: 'How does doubling string tension affect the fundamental resonant frequency of a vibrating wire?', opts: ['Rises by square root of two', 'Increases by an exact factor of four', 'Decreases by half the baseline value', 'Remains completely fixed at one length'], ans: 0, slideRef: 2 },
    { stem: 'Which wave property stays constant when an acoustic pulse crosses from air into warm water?', opts: ['Spatial wavelength across boundary', 'Oscillation frequency of pulse', 'Propagation velocity inside medium', 'Acoustic impedance along interface'], ans: 1, slideRef: 3 },
    { stem: 'What phase shift occurs when a transverse wave reflects from a rigidly clamped boundary post?', opts: ['Zero degree phase retention pattern', 'Ninety degree quarter wave shift', '180 degree phase inversion', 'Forty five degree partial rotation'], ans: 2, slideRef: 4 },
    { stem: 'Which instrument measurement isolates the third harmonic node along an open cylindrical tube?', opts: ['Total ambient laboratory temperature', 'Static atmospheric barometric load', 'Outer wall thermal conductivity rate', 'Pressure minimum probe spacing'], ans: 3, slideRef: 5 },
    { stem: 'What happens to beat frequency when two tuning forks drift from 440 Hz and 443 Hz to 440 Hz and 446 Hz?', opts: ['Beat rate doubles to 6 Hz', 'Beat rate halves down to 1.5 Hz', 'Beat rate drops to quiet zero silence', 'Beat rate shifts to the 886 Hz sum'], ans: 0, slideRef: 2 },
    { stem: 'Which sorted harmonic mode sequence matches an open 100 Hz cylindrical pipe carrying 200 Hz, 300 Hz, and 400 Hz?', opts: ['100 Hz', '200 Hz', '300 Hz', '400 Hz'], ans: 1, slideRef: 3 },
    { stem: 'Why does a wider bell flare alter brass instrument impedance peaks above the cutoff frequency?', opts: ['Eliminates standing pressure waves here', 'Stops air from exiting the main bore', 'Radiates high harmonics well', 'Lowers the speed of sound in open air'], ans: 2, slideRef: 4 },
    { stem: 'Which damping change broadens the bandwidth of a driven mechanical harmonic oscillator peak?', opts: ['Lowering the driving sinusoidal force', 'Decreasing the surrounding fluid drag', 'Increasing the suspended oscillator mass', 'Increasing viscous drag friction'], ans: 3, slideRef: 5 },
    { stem: 'How does raising air temperature by 15 degrees Celsius change acoustic speed in a concert hall?', opts: ['Raises speed so pitch goes sharp', 'Lowers speed so pitch drifts flatly', 'Cancels even harmonic overtone bands', 'Prevents longitudinal wave compression'], ans: 0, slideRef: 2 },
    { stem: 'Which boundary setup produces only odd integer multiples of the fundamental resonant frequency?', opts: ['Cylindrical pipe open at both ends', 'Pipe closed at one end', 'Taut wire clamped tightly at ends', 'Circular membrane tensioned on a hoop'], ans: 1, slideRef: 3 },
  ];

  return topics.map((t, i) => ({
    q: t.stem,
    options: t.opts,
    answer: t.ans,
    slideRef: t.slideRef,
    why: `This follows directly from physical wave conservation laws established in Slide ${t.slideRef} of the acoustics lesson.`,
    optionWhy: t.opts.map((opt, oi) =>
      oi === t.ans
        ? `Correct: "${opt}" matches the physical boundary and wave relationship measured in the experiment.`
        : `Incorrect distractor #${oi + 1}: "${opt}" confuses an unrelated variable with the governing wave law.`
    ),
    outcomeId: `O${(i % 3) + 1}`,
  }));
}

function makeValidSpec() {
  return {
    id: 'AC-01',
    code: 'ACOUSTICS 01',
    format: 'studio',
    title: 'Standing Waves and Harmonic Resonance',
    summary: 'Measure how boundary conditions, tension, and air temperature set resonant modes in strings and pipes.',
    duration: '25 min',
    beforeYouStart: 'Verify you can compute wave speed from frequency and wavelength (v = f × λ).',
    outcomes: [
      'Calculate fundamental and overtone frequencies from string tension and linear density.',
      'Predict how open versus closed tube boundaries select integer or odd harmonics.',
      'Diagnose pitch drift caused by air temperature and viscous damping changes.',
    ],
    cover: {
      src: '/assets/lessons/ac-01/cover-wave.webp',
      alt: 'High-speed photograph of a vibrating brass string illuminated against matte dark background',
    },
    deck: {
      slides: [
        {
          id: 'ac01-s01-cover',
          type: 'cover',
          layout: 'full-bleed',
          heading: 'Standing Waves and Harmonic Resonance',
          body: ['Explore how fixed boundaries turn traveling waves into discrete musical notes.'],
          narration: 'Welcome to Standing Waves and Harmonic Resonance, where we trace how boundary constraints turn traveling waves into discrete musical pitches.',
        },
        {
          id: 'ac01-s02-opening',
          type: 'opening',
          heading: 'Why does doubling string tension raise pitch by less than an octave?',
          plate: {
            src: '/assets/lessons/ac-01/opening-string.webp',
            alt: 'Two parallel laboratory strings under calibrated brass tension weights',
          },
          body: ['Doubling string tension increases wave speed by the square root of two, raising resonant frequency and beat rate as air temperature shifts concert hall speed.'],
          narration: 'Look closely at these two vibrating wires under calibrated weights and notice how doubling tension raises resonant frequency and beat rate by the square root of two.',
        },
        {
          id: 'ac01-s03-concept-boundaries',
          type: 'concept',
          heading: 'Oscillation frequency stays constant across media while pipe closures filter even modes',
          plate: {
            src: '/assets/lessons/ac-01/pipe-modes.webp',
            alt: 'Acoustic impedance tube comparing open pipe and closed-end pipe pressure profiles',
          },
          body: ['When an acoustic pulse crosses from air into warm water, oscillation frequency stays fixed. A pipe closed tightly at one end supports only odd harmonics, whereas an open 100 Hz pipe supports 200 Hz, 300 Hz, and 400 Hz.'],
          narration: 'When an acoustic wave crosses from air into water, oscillation frequency stays constant, and closing one end of a cylindrical pipe leaves only odd harmonic multiples.',
        },
        {
          id: 'ac01-s04-concept-reflection',
          type: 'concept',
          heading: 'Rigid boundaries invert phase by 180 degrees and bell flares radiate high harmonics',
          plate: {
            src: '/assets/lessons/ac-01/bell-flare.webp',
            alt: 'Cross-section photograph of a brass horn bell flare and rigid reflection post',
          },
          body: ['A transverse wave reflecting from a rigidly clamped post undergoes a one hundred eighty degree inversion, while a flared brass bell radiates high harmonics efficiently above cutoff.'],
          narration: 'Every reflection from a rigidly clamped boundary flips the wave phase by one hundred eighty degrees, while a wide brass bell flare radiates high harmonics efficiently.',
        },
        {
          id: 'ac01-s05-concept-damping',
          type: 'concept',
          heading: 'Pressure minimum probes locate third harmonic nodes and viscous drag widens peaks',
          plate: {
            src: '/assets/lessons/ac-01/damping-rig.webp',
            alt: 'Driven harmonic oscillator rig with pressure minimum probe and viscous fluid damper',
          },
          body: ['A pressure minimum probe locates the third harmonic node along a cylindrical tube, and increasing viscous drag friction broadens the resonance bandwidth of a driven oscillator.'],
          narration: 'By scanning with a pressure minimum probe we map the third harmonic nodes, and adding viscous drag friction broadens the resonance peak of a driven oscillator.',
        },
        {
          id: 'ac01-s06-summary',
          type: 'summary',
          cardStyle: 'field-card',
          heading: 'Key Takeaways',
          bullets: [
            'Wave speed scales with the square root of tension divided by linear mass density.',
            'Oscillation frequency remains unchanged when a sound wave enters a denser medium.',
            'Rigid boundaries invert wave phase by 180 degrees upon reflection.',
            'Closed-one-end pipes resonate strictly at odd multiples of the fundamental frequency.',
          ],
          narration: 'Let us review the four core relationships governing standing waves, boundary reflections, open and closed pipe spectra, and oscillator damping before the mastery quiz.',
        },
      ],
    },
    quiz: {
      questions: makeValidQuiz10(),
    },
    hub: {
      readings: {
        publicLinks: [
          { title: 'OpenStax University Physics: Standing Waves', url: 'https://openstax.org/books/university-physics-volume-1/pages/16-6-standing-waves-and-resonance' },
        ],
      },
      assignment: {
        tasks: [
          {
            id: 'hw-plate-hunt',
            type: 'plate-hunt',
            points: 5,
            scoring: 'correctness',
            title: 'Locate Standing-Wave Nodes on the Chladni Plate',
            summary: 'Pin three nodal lines where fine sand collects on the driven brass plate.',
            src: '/assets/lessons/ac-01/chladni.webp',
            alt: 'Square brass Chladni plate sprinkled with white sand forming symmetrical nodal rings',
            targets: [
              { x: 25, y: 30, box: [15, 20, 35, 40], clueLabel: 'Outer nodal arc', hint: 'Check upper-left sand ridge', title: 'Primary nodal curve', reveal: 'Zero vertical displacement allows sand grains to rest cleanly here.' },
              { x: 50, y: 50, box: [40, 40, 60, 60], clueLabel: 'Center clamp', hint: 'Inspect the central bolt', title: 'Central drive node', reveal: 'The rigid center shaft fixes amplitude at the plate origin.' },
              { x: 75, y: 70, box: [65, 60, 85, 80], clueLabel: 'Symmetric ridge', hint: 'Check lower-right quadrant', title: 'Conjugate nodal curve', reveal: 'Symmetry mirrors the upper-left zero-displacement curve.' },
            ],
            questions: [
              {
                question: 'Why do sand grains migrate away from antinodes on a driven Chladni plate?',
                options: [
                  { label: 'Vertical acceleration bounces grains outward', right: true },
                  { label: 'Static electricity pulls sand to edges', right: false, miss: 'Electrostatic forces are negligible compared with mechanical plate acceleration.' },
                  { label: 'Air drafts blow sand toward warm zones', right: false, miss: 'Thermal convection does not produce crisp geometric nodal patterns.' },
                  { label: 'Gravity tilts the horizontal plate surface', right: false, miss: 'A level plate still forms sharp sand ridges along zero-amplitude curves.' },
                ],
                why: 'Antinodes oscillate violently and toss sand until grains settle at zero-motion nodal curves.',
              },
            ],
          },
          {
            id: 'hw-seq-order',
            type: 'sequence-order',
            points: 5,
            scoring: 'correctness',
            title: 'Order Resonant Modes from Longest to Shortest Wavelength',
            summary: 'Arrange five harmonic states of a fixed string by decreasing wavelength.',
            items: [
              { id: 'm1', label: 'Fundamental mode (1 antinode)', why: 'One half-wavelength spans the entire string length L, giving λ = 2L.' },
              { id: 'm2', label: 'Second harmonic (2 antinodes)', why: 'One full wavelength equals the string length L, halving the fundamental wavelength.' },
              { id: 'm3', label: 'Third harmonic (3 antinodes)', why: 'Three half-wavelengths fit in length L, giving λ = 2L / 3.' },
              { id: 'm4', label: 'Fourth harmonic (4 antinodes)', why: 'Two full wavelengths span length L, giving λ = L / 2.' },
              { id: 'm5', label: 'Fifth harmonic (5 antinodes)', why: 'Five half-wavelengths span length L, producing the shortest wavelength λ = 2L / 5.' },
            ],
            correctOrder: ['m1', 'm2', 'm3', 'm4', 'm5'],
            initialOrder: ['m4', 'm1', 'm5', 'm2', 'm3'],
          },
          {
            id: 'hw-table',
            type: 'table-challenge',
            points: 5,
            scoring: 'correctness',
            title: 'Calculate Acoustic Pipe Resonance Cases',
            summary: 'Solve four laboratory tuning scenarios using v = 344 m/s.',
            rows: [
              { scenario: 'An open organ pipe has length 0.86 m at 20 °C (v = 344 m/s). Compute its fundamental frequency in Hz.', inputType: 'number', answer: 200, why: 'For an open pipe, f1 = v / (2L) = 344 / 1.72 = 200 Hz.' },
              { scenario: 'A closed-one-end tube has length 0.43 m at 20 °C (v = 344 m/s). Compute its fundamental frequency in Hz.', inputType: 'number', answer: 200, why: 'For a closed-one-end pipe, f1 = v / (4L) = 344 / 1.72 = 200 Hz.' },
              { scenario: 'What is the second resonant frequency (third harmonic) of the 0.43 m closed-one-end tube in Hz?', inputType: 'number', answer: 600, why: 'Closed tubes skip even harmonics, so the next mode is 3 × 200 = 600 Hz.' },
              { scenario: 'A string resonates at 150 Hz with 3 antinodes. Compute its fundamental frequency in Hz.', inputType: 'number', answer: 50, why: 'Three antinodes correspond to the third harmonic, so f1 = 150 / 3 = 50 Hz.' },
            ],
          },
          {
            id: 'hw-field',
            type: 'field-check',
            points: 5,
            scoring: 'completion',
            title: 'Measure Bottle Helmholtz Resonance at Home',
            summary: 'Record pitch shift as you fill a glass bottle with water in four steps.',
            steps: [
              'Place an empty glass bottle upright on a quiet tabletop.',
              'Open a free smartphone frequency analyzer and blow gently across the neck.',
              'Add 50 mL of water and record the new fundamental peak in Hz.',
              'Repeat twice more and compare the pitch rise against remaining air volume.',
            ],
            logFields: [
              { id: 'emptyHz', label: 'Empty bottle peak (Hz)' },
              { id: 'halfHz', label: 'Half-full bottle peak (Hz)' },
            ],
            reflectionPrompt: 'Explain how shrinking the cavity air volume shifted the bottle resonance frequency.',
            questions: [
              {
                question: 'How does adding water to a glass bottle change its Helmholtz pitch when blown across?',
                options: [
                  { label: 'Shrinks air cavity and raises pitch', right: true },
                  { label: 'Expands air cavity and lowers pitch', right: false, miss: 'Water displaces air and reduces the compressible volume inside the bottle.' },
                  { label: 'Keeps neck volume fixed and pitch flat', right: false, miss: 'Even with fixed neck geometry, smaller cavity volume stiffens the air spring.' },
                  { label: 'Stops air oscillation inside the neck', right: false, miss: 'The bottle continues to resonate clearly until water reaches the neck.' },
                ],
                why: 'Smaller cavity volume increases air-spring stiffness, raising Helmholtz resonance frequency.',
              },
              {
                question: 'Which physical element acts as the oscillating mass in a bottle Helmholtz resonator?',
                options: [
                  { label: 'The glass base resting on the table', right: false, miss: 'The rigid glass wall stays essentially stationary during neck oscillation.' },
                  { label: 'The plug of air moving in the neck', right: true },
                  { label: 'The liquid water column at the bottom', right: false, miss: 'Liquid water is incompressible here and simply sets cavity volume.' },
                  { label: 'The surrounding room ceiling panels', right: false, miss: 'Room boundaries govern reverberation rather than the bottle mode.' },
                ],
                why: 'The air plug in the bottle neck oscillates as a lumped mass against the cavity air spring.',
              },
            ],
          },
        ],
      },
    },
  };
}

// ── 1. outline-audit.mjs ─────────────────────────────────────────────────────
test('outline-audit passes valid outline and catches weak verbs and DAG mismatches', () => {
  const valid = {
    id: 'AC-01',
    schemaVersion: 'outline-v2',
    title: 'Standing Waves and Resonance',
    whyItMatters: 'Explains how musical instruments and cavities filter frequencies.',
    learningOutcomes: [
      'Calculate harmonic frequencies for fixed strings and open pipes.',
      'Diagnose resonance shifts caused by boundary changes.',
    ],
    knowledgeTypes: ['quantitative', 'conceptual'],
    prerequisites: ['W-01'],
    leadsTo: ['AC-02'],
  };
  const passRes = auditOutline(valid, {
    id: 'AC-01',
    ledgerRecord: { id: 'AC-01', prerequisites: ['W-01'], leadsTo: ['AC-02'] },
  });
  assert.equal(passRes.pass, true, `Unexpected blockers: ${passRes.blockers.join('; ')}`);

  const bad = {
    ...valid,
    schemaVersion: 'outline-v1',
    learningOutcomes: ['Understand standing waves clearly', 'Calculate harmonics'],
    prerequisites: ['W-99'],
  };
  const failRes = auditOutline(bad, {
    id: 'AC-01',
    ledgerRecord: { id: 'AC-01', prerequisites: ['W-01'], leadsTo: ['AC-02'] },
  });
  assert.equal(failRes.pass, false);
  assert.ok(failRes.blockers.some((b) => /schemaVersion/i.test(b)));
  assert.ok(failRes.blockers.some((b) => /R-TPL-02/.test(b)));
  assert.ok(failRes.blockers.some((b) => /Prerequisites mismatch/i.test(b)));
});

// ── 2. spec-lint.mjs ─────────────────────────────────────────────────────────
test('spec-lint passes valid spec, catches prose/markup/spoiler violations, and runs pluggable domain rules', async () => {
  const validSpec = makeValidSpec();
  const passRes = await lintSpec(validSpec, { checkAssets: false });
  assert.equal(
    passRes.pass,
    true,
    `Expected clean spec-lint pass, got blockers=${JSON.stringify(passRes.blockers)} majors=${JSON.stringify(passRes.majors)}`
  );

  // Fail fixture: AI filler, ASCII minus, inline <svg>, Hint-2 spoiler
  const badSpec = structuredClone(validSpec);
  badSpec.summary = 'Delve into seamless resonance at -12 dB across every boundary.';
  badSpec.deck.slides[2].rightHtml = '<svg width="100" height="100"></svg>';
  badSpec.deck.slides[3].numeric = { answer: 440, tol: 1, unit: 'Hz', placeholder: 'e.g. 440' };
  badSpec.deck.slides[3].hintLadder = ['Recall the wave formula.', 'Compute 220 × 2 = 440 Hz directly.'];

  const failRes = await lintSpec(badSpec, { checkAssets: false });
  assert.equal(failRes.pass, false);
  assert.ok(failRes.blockers.some((b) => /R-VIS-01/.test(b)), 'Should block raw inline <svg>');
  assert.ok(failRes.blockers.some((b) => /R-INT-04/.test(b)), 'Should block numeric placeholder spoiler');
  assert.ok(failRes.majors.some((m) => /R-WRT-02/.test(m)), 'Should flag banned AI filler words');
  assert.ok(failRes.majors.some((m) => /R-FACT-01/.test(m)), 'Should flag ASCII minus (-12 dB)');
  assert.ok(failRes.majors.some((m) => /R-PED-09/.test(m)), 'Should flag Hint-2 numeric spoiler');

  // Pluggable domainLintRulesModule test via temp plugin module
  const tmp = mkdtempSync(join(tmpdir(), 'ls-domain-lint-'));
  try {
    const pluginPath = join(tmp, 'domain-rules.mjs');
    writeFileSync(
      pluginPath,
      `export function lintDomainSpec(spec) {
        const majors = [];
        if (!spec.domainMetadata?.siVerified) {
          majors.push('R-DOMAIN-01: Missing domainMetadata.siVerified flag');
        }
        return { blockers: [], majors, minors: [] };
      }\n`,
      'utf8'
    );
    const pluginRes = await lintSpec(validSpec, {
      checkAssets: false,
      config: {
        assetBasePath: '/assets/lessons/',
        extensions: { domainLintRulesModule: pluginPath },
        _meta: { configDir: tmp },
      },
    });
    assert.equal(pluginRes.pass, false);
    assert.ok(pluginRes.majors.some((m) => m.includes('R-DOMAIN-01')));

    // Audit cross-curriculum image reuse (--audit-reuse)
    const lessonsDir = join(tmp, 'lessons');
    for (const lid of ['L1', 'L2', 'L3']) {
      mkdirSync(join(lessonsDir, lid), { recursive: true });
      writeFileSync(
        join(lessonsDir, lid, 'spec.json'),
        JSON.stringify({ id: lid, cover: { src: '/assets/lessons/shared-plate.webp', alt: 'Shared plate' } }),
        'utf8'
      );
    }
    const reuseReport = auditImageReuse(lessonsDir, { minReuse: 3 });
    assert.equal(reuseReport.pass, false);
    assert.equal(reuseReport.overBudgetCount, 1);
    assert.equal(reuseReport.overused[0].count, 3);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ── 3. quiz-lint.mjs ─────────────────────────────────────────────────────────
test('quiz-lint passes valid balanced 10-Q quiz and catches psychometric & clone violations', () => {
  const validSpec = makeValidSpec();
  const passRes = auditLessonSpecQuiz(validSpec);
  assert.equal(
    passRes.pass,
    true,
    `Expected clean quiz pass, got blockers=${JSON.stringify(passRes.blockers)} majors=${JSON.stringify(passRes.majors)}`
  );
  assert.deepEqual(passRes.dist, [3, 3, 2, 2]);

  // Fail fixture: AOTA, unsorted numbers, >1.22x key length, missing optionWhy, cover slideRef, unbalanced keys
  const badQuestions = structuredClone(validSpec.quiz.questions);
  badQuestions.forEach((q) => { q.answer = 0; }); // severe imbalance [10,0,0,0]
  badQuestions[0].options[3] = 'All of the above';
  badQuestions[1].options = ['400 Hz', '100 Hz', '300 Hz', '200 Hz']; // unsorted numeric options
  badQuestions[2].options[0] = 'This extremely long key option is dramatically longer than every single brief distractor choice';
  badQuestions[2].options[1] = 'Short option alpha';
  badQuestions[2].options[2] = 'Short option bravo';
  badQuestions[2].options[3] = 'Short option delta';
  badQuestions[3].optionWhy = ['Too short'];
  badQuestions[4].slideRef = 1; // points to cover

  const failRes = auditQuestionSet({
    label: 'BAD-QUIZ',
    questions: badQuestions,
    slides: validSpec.deck.slides,
  });
  assert.equal(failRes.pass, false);
  assert.ok(failRes.majors.some((m) => /Unbalanced 10-Q/.test(m)));
  assert.ok(failRes.majors.some((m) => /AOTA\/NOTA/.test(m)));
  assert.ok(failRes.majors.some((m) => /not sorted/.test(m)));
  assert.ok(failRes.majors.some((m) => /longer than avg distractor/.test(m)));
  assert.ok(failRes.majors.some((m) => /Missing 4-element/.test(m)));
  assert.ok(failRes.majors.some((m) => /Cover slide/.test(m)));

  // Exam anti-cloning check
  const lessonMap = new Map([
    ['AC-01', { spec: validSpec, slides: validSpec.deck.slides, quiz: validSpec.quiz.questions }],
  ]);
  const clonedExam = {
    id: 'FINAL-1',
    questions: [
      { ...validSpec.quiz.questions[0], lessonRef: 'AC-01' }, // verbatim clone of AC-01 Quiz Q1
    ],
  };
  const examRes = auditExamQuestions(clonedExam, lessonMap, { label: 'FINAL-1' });
  assert.ok(examRes.majors.some((m) => /Near-verbatim clone of AC-01 Quiz Q1/.test(m)));
});

// ── 4. hw-lint.mjs ───────────────────────────────────────────────────────────
test('hw-lint passes valid 20-pt multi-engine homework and catches point/order/clone errors', () => {
  const validSpec = makeValidSpec();
  const passRes = lintHomeworkSpec(validSpec, { checkAssets: false });
  assert.equal(
    passRes.pass,
    true,
    `Expected clean hw-lint pass, got blockers=${JSON.stringify(passRes.blockers)} majors=${JSON.stringify(passRes.majors)}`
  );
  assert.equal(passRes.totalPts, 20);

  // Fail fixture: wrong total pts, unscrambled sequence-order, missing miss feedback, verbatim quiz clone
  const badSpec = structuredClone(validSpec);
  badSpec.hub.assignment.tasks[0].points = 2; // sums to 17 != 20
  badSpec.hub.assignment.tasks[1].initialOrder = [...badSpec.hub.assignment.tasks[1].correctOrder];
  badSpec.hub.assignment.tasks[0].questions[0].options[1].miss = '';
  badSpec.hub.assignment.tasks[3].questions[0].question = validSpec.quiz.questions[0].q; // clone quiz Q1

  const failRes = lintHomeworkSpec(badSpec, { checkAssets: false });
  assert.equal(failRes.pass, false);
  assert.ok(failRes.majors.some((m) => /sum to 17/.test(m)));
  assert.ok(failRes.majors.some((m) => /identical to correctOrder/.test(m)));
  assert.ok(failRes.majors.some((m) => /missing diagnostic "miss"/.test(m)));
  assert.ok(failRes.majors.some((m) => /Near-verbatim clone of Mastery Quiz Q1/.test(m)));
});

// ── 5. design-audit.mjs with custom DESIGN.md compiled contract ──────────────
test('design-audit dynamically enforces compiled DESIGN.md contract guardrails', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'ls-design-audit-'));
  try {
    const sampleCss = join(tmp, 'sample.css');
    writeFileSync(
      sampleCss,
      `.ls-pill-btn { border-radius: 999px; font-size: 13px; }\n`,
      'utf8'
    );
    const sampleHtml = join(tmp, 'sample.html');
    writeFileSync(
      sampleHtml,
      `<!DOCTYPE html><html><body>
        <span class="ls-eyebrow">Section</span>
        <div class="ls-card" style="margin:0"><div class="ls-card" style="padding:0">
          <p style="display:block"><span style="opacity:1"><b style="font-weight:700">Hello</b></span></p>
        </div></div>
      </body></html>`,
      'utf8'
    );

    // A. Default Lesson Studio contract (allowPills=false, allowEyebrows=false, allowNestedBoxes=false, minFontPx=12, maxInlineStyles=4)
    const defaultAudit = await auditDesignFiles([sampleCss, sampleHtml]);
    assert.ok(defaultAudit.findings.some((f) => f.ruleId === 'R-SYS-13' && /allowPills: false/.test(f.summary)));
    assert.ok(defaultAudit.findings.some((f) => f.ruleId === 'R-SYS-23' && /allowEyebrows: false/.test(f.summary)));
    assert.ok(defaultAudit.findings.some((f) => f.ruleId === 'R-SYS-06' && /allowNestedBoxes: false/.test(f.summary)));
    assert.ok(defaultAudit.findings.some((f) => f.ruleId === 'R-SYS-07' && /maxInlineStyles=4/.test(f.summary)));
    assert.ok(!defaultAudit.findings.some((f) => f.ruleId === 'R-SYS-05'), '13px passes default 12px floor');

    // B. Custom project DESIGN.md compiled via compile-design-md.mjs:
    //    Allows pills, eyebrows, nested boxes, up to 6 inline styles, BUT enforces stricter minFontPx: 14!
    const customDesignMd = join(tmp, 'DESIGN.md');
    const customContractPath = join(tmp, 'design-contract.json');
    const customCssOut = join(tmp, 'theme.generated.css');
    writeFileSync(
      customDesignMd,
      `# Custom Lab Design System

\`\`\`json design-tokens
{
  "themeName": "soft-atelier-14px",
  "version": "2.0.0",
  "typography": {
    "minFontPx": 14
  },
  "geometry": {
    "radiusSharpPx": 8,
    "radiusControlPx": 8,
    "allowPills": true,
    "allowNestedBoxes": true,
    "allowEyebrows": true,
    "maxInlineStyles": 6
  }
}
\`\`\`
`,
      'utf8'
    );

    const compiled = compileDesignMd({
      inputPath: customDesignMd,
      outCssPath: customCssOut,
      outContractPath: customContractPath,
    });
    assert.equal(compiled.valid, true);

    const customAudit = await auditDesignFiles([sampleCss, sampleHtml], { contractPath: customContractPath });
    assert.equal(customAudit.themeName, 'soft-atelier-14px');
    // Pills, eyebrows, nested boxes, and 5 inline styles now PASS under the custom contract!
    assert.ok(!customAudit.findings.some((f) => f.ruleId === 'R-SYS-13'));
    assert.ok(!customAudit.findings.some((f) => f.ruleId === 'R-SYS-23'));
    assert.ok(!customAudit.findings.some((f) => f.ruleId === 'R-SYS-06'));
    assert.ok(!customAudit.findings.some((f) => f.ruleId === 'R-SYS-07'));
    // But 13px font-size now FAILS against the custom contract's minFontPx: 14!
    assert.ok(customAudit.findings.some((f) => f.ruleId === 'R-SYS-05' && /minFontPx floor \(14px\)/.test(f.summary)));

    // Generated theme.generated.css itself passes design-audit cleanly!
    const themeSelfAudit = await auditDesignFiles([customCssOut], { contractPath: customContractPath });
    assert.equal(themeSelfAudit.findings.length, 0, `Unexpected findings on generated theme CSS: ${JSON.stringify(themeSelfAudit.findings)}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ── 6. parse-critics.mjs ─────────────────────────────────────────────────────
test('parse-critics aggregates multi-round markdown and JSON critic reports cleanly', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'ls-critics-'));
  try {
    writeFileSync(
      join(tmp, 'CRITIQUE-r1.md'),
      `# Lesson Critique · Round 1 · 2026-11-30
Overall: FAIL (1 major open)

| Critic | Verdict | Score | Blockers | Majors | Minors |
| --- | --- | --- | --- | --- | --- |
| design-critic | PASS | 5/5 | 0 | 0 | 0 |
| pedagogy-critic | FAIL | 3/5 | 0 | 1 | 1 |
`,
      'utf8'
    );
    writeFileSync(
      join(tmp, 'critic-pedagogy-r1.md'),
      `# pedagogy-critic · 2026-11-30
Verdict: FAIL · Score: 3/5

## Findings
1. [major] Slide 3 · P9: Ask for a prediction before showing the boundary table.
Evidence: Table renders immediately without commitment step.
Fix: Add prediction chip prompt before reveal.
2. [minor] Slide 5: Tighten wording on damping definition.

## What works
- Strong opening visual hook.
`,
      'utf8'
    );
    writeFileSync(
      join(tmp, 'critics-r2.json'),
      JSON.stringify({
        round: 2,
        date: '2026-12-01',
        overall: 'PASS',
        critics: {
          'design-critic': { critic: 'design-critic', verdict: 'PASS', score: 5, maxScore: 5, blockers: 0, majors: 0, minors: 0 },
          'pedagogy-critic': { critic: 'pedagogy-critic', verdict: 'PASS', score: 5, maxScore: 5, blockers: 0, majors: 0, minors: 0 },
        },
      }),
      'utf8'
    );

    const history = parseCriticHistory(tmp);
    assert.equal(history.latestRound, 2);
    assert.equal(history.rounds.length, 2);
    assert.equal(history.rounds[0].overall, 'FAIL');
    assert.equal(history.rounds[0].totals.majors, 1);
    assert.equal(history.rounds[0].allFindings.length, 2);
    assert.equal(history.rounds[0].allFindings[0].slide, 3);
    assert.equal(history.rounds[1].overall, 'PASS');
    assert.equal(history.rounds[1].totals.passCount, 2);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
