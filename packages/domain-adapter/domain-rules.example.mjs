/**
 * Lesson Studio · Example Domain Plug-in Lint Rules (domain-rules.example.mjs)
 *
 * Register this module in `domain.config.json`:
 *   "extensions": { "domainLintRulesModule": "./extensions/domain-rules.mjs" }
 *
 * Core linters (`spec-lint.mjs`, `quiz-lint.mjs`, `design-audit.mjs`) automatically invoke
 * any exported `specRules`, `quizRules`, and `designRules` hooks and merge returned findings
 * into their blocker / major / minor reports.
 *
 * Each rule returns an array of findings:
 *   { severity: 'blocker' | 'major' | 'minor', code: string, ref: string, message: string }
 */

/**
 * Custom spec.json lint rules run by `spec-lint.mjs`.
 */
export const specRules = [
  {
    id: 'ACOUSTICS-SI-UNIT-CASE',
    description: 'Ensure hertz (Hz) and decibels (dB) preserve exact SI unit casing in slide copy.',
    check(spec) {
      const findings = [];
      const slides = spec.deck?.slides || (spec.decks || []).flatMap((d) => d.slides || []);
      const badUnitRe = /\b\d+(?:\.\d+)?\s*(?:hz|HZ|db|DB)\b/g;

      slides.forEach((slide, idx) => {
        const ref = `slide[${idx + 1}] (${slide.id || 'unnamed'})`;
        const text = [
          slide.heading || '',
          ...(Array.isArray(slide.body)
            ? slide.body.map((p) => (typeof p === 'string' ? p : p?.html || ''))
            : []),
        ].join(' ');

        const matches = text.match(badUnitRe);
        if (matches) {
          findings.push({
            severity: 'major',
            code: 'ACOUSTICS-SI-UNIT-CASE',
            ref,
            message: `Non-canonical SI acoustic unit casing (${matches.join(', ')}); use "Hz" and "dB".`,
          });
        }
      });

      return findings;
    },
  },
  {
    id: 'ACOUSTICS-SPEED-OF-SOUND',
    description: 'Flag outdated or uncalibrated speed-of-sound claims lacking temperature context.',
    check(spec) {
      const findings = [];
      const slides = spec.deck?.slides || (spec.decks || []).flatMap((d) => d.slides || []);
      const speedRe = /\b33[01]\s*m\/s\b/i;

      slides.forEach((slide, idx) => {
        const text = [slide.heading || '', ...(slide.body || []).map((b) => String(b?.html ?? b))].join(' ');
        if (speedRe.test(text) && !/0\s*°C|freezing/i.test(text)) {
          findings.push({
            severity: 'minor',
            code: 'ACOUSTICS-SPEED-OF-SOUND',
            ref: `slide[${idx + 1}] (${slide.id || 'unnamed'})`,
            message: '331 m/s applies at 0 °C; use 343 m/s at 20 °C room temperature or state 0 °C explicitly.',
          });
        }
      });

      return findings;
    },
  },
];

/**
 * Custom psychometric & domain-accuracy quiz rules run by `quiz-lint.mjs`.
 */
export const quizRules = [
  {
    id: 'ACOUSTICS-QUIZ-DB-LOG',
    description: 'Verify decibel ratio questions distinguish intensity (+3 dB = 2×) from amplitude (+6 dB = 2×).',
    check(quiz) {
      const findings = [];
      const questions = Array.isArray(quiz?.questions) ? quiz.questions : [];

      questions.forEach((q, idx) => {
        const ref = `quiz.questions[${idx + 1}]`;
        const blob = `${q.question || ''} ${q.why || ''}`;
        if (/\b(?:double|twice)\b/i.test(blob) && /\bdB\b/.test(blob)) {
          const statesQuantity = /\b(?:power|intensity|pressure|amplitude|voltage|loudness)\b/i.test(blob);
          if (!statesQuantity) {
            findings.push({
              severity: 'major',
              code: 'ACOUSTICS-QUIZ-DB-LOG',
              ref,
              message: 'Decibel doubling question must specify whether it refers to intensity/power (+3 dB), amplitude/pressure (+6 dB), or perceived loudness (~+10 dB).',
            });
          }
        }
      });

      return findings;
    },
  },
];

/**
 * Custom design-contract audit rules run by `design-audit.mjs`.
 */
export const designRules = [
  {
    id: 'ACOUSTICS-HIGH-CONTRAST-WAVEFORMS',
    description: 'Ensure diagram accent and secondary series clear 4.5:1 on the active vellum substrate.',
    check(designContract) {
      const findings = [];
      const checks = designContract?.contrastReport?.checks || [];
      const targetIds = new Set([
        'diagram.vellumAccent/diagram.vellumBg',
        'diagram.vellumSecondary/diagram.vellumBg',
      ]);

      for (const item of checks) {
        if (targetIds.has(item.id) && item.ratio < 4.5) {
          findings.push({
            severity: 'blocker',
            code: 'ACOUSTICS-HIGH-CONTRAST-WAVEFORMS',
            ref: item.id,
            message: `Waveform series ${item.fgToken} (${item.fg}) on ${item.bgToken} (${item.bg}) is ${item.ratio}:1; acoustics overlays require >= 4.5:1.`,
          });
        }
      }

      return findings;
    },
  },
];

export default { specRules, quizRules, designRules };
