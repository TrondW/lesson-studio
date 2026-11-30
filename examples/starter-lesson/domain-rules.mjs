/**
 * Acoustic Conservatory (`ACOU-101`) · Custom Domain Lint Rules (`domain-rules.mjs`)
 *
 * Loaded automatically by `packages/scripts/lint/spec-lint.mjs` via
 * `domain.config.json -> extensions.domainLintRulesModule`.
 *
 * Enforces SI acoustic unit hygiene (`Hz`, `kHz`, `m/s`, `N`) across learner prose
 * and verifies that quantitative acoustics lessons anchor frequency, wave speed,
 * and tension in explicit SI units.
 */

const BAD_UNIT_CASING_RULES = [
  {
    id: 'ACOU-SI-HZ',
    re: /\b\d+(?:\.\d+)?\s*(?:hz|HZ|hZ)\b/g,
    expected: 'Hz',
    note: 'Hertz must be capitalized as "Hz" (named after Heinrich Hertz).',
  },
  {
    id: 'ACOU-SI-KHZ',
    re: /\b\d+(?:\.\d+)?\s*(?:khz|KHZ|Khz|kHZ)\b/g,
    expected: 'kHz',
    note: 'Kilohertz must use lowercase prefix and capital H: "kHz".',
  },
  {
    id: 'ACOU-SI-SPEED',
    re: /\b\d+(?:\.\d+)?\s*(?:M\/S|m\/S|M\/s|m\/sec|mps)\b/g,
    expected: 'm/s',
    note: 'Wave speed must use standard SI notation "m/s".',
  },
  {
    id: 'ACOU-SI-NEWTON',
    re: /\b\d+(?:\.\d+)?\s*(?:newtons?\s+of\s+force\s+N|n\s+tension)\b/g,
    expected: 'N',
    note: 'String tension force in SI uses uppercase "N" (newtons).',
  },
];

const REQUIRED_SI_UNITS = [
  { unit: 'Hz', re: /\b\d+(?:\.\d+)?\s*Hz\b|\(Hz\)/ },
  { unit: 'm/s', re: /\b\d+(?:\.\d+)?\s*m\/s\b|\(m\/s\)/ },
  { unit: 'N', re: /\b\d+(?:\.\d+)?\s*N\b|\(N\)/ },
];

/**
 * Pluggable domain spec linter called by `spec-lint.mjs`.
 *
 * @param {Object} spec - Parsed lesson `spec.json`
 * @param {Object} context - `{ id, config, decks, slides, prose, expositoryProse }`
 * @returns {{ blockers: string[], majors: string[], minors: string[] }}
 */
export function lintDomainSpec(spec, context = {}) {
  const blockers = [];
  const majors = [];
  const minors = [];

  const proseList = Array.isArray(context.prose) ? context.prose : [];
  const joinedProse = proseList.join('\n');

  // 1. Enforce exact SI unit casing (`Hz`, `kHz`, `m/s`, `N`) across all learner prose
  for (const rule of BAD_UNIT_CASING_RULES) {
    const matches = [...joinedProse.matchAll(rule.re)].map((m) => m[0]);
    if (matches.length > 0) {
      const sample = [...new Set(matches)].slice(0, 3).join(', ');
      majors.push(`${rule.id}: Non-standard SI acoustic unit "${sample}" — expected "${rule.expected}". ${rule.note}`);
    }
  }

  // 2. Verify that an acoustics lesson grounds frequency (Hz), wave speed (m/s), and tension (N)
  const fullSpecText = `${joinedProse}\n${JSON.stringify(spec?.deck || spec?.decks || {})}`;
  for (const req of REQUIRED_SI_UNITS) {
    if (!req.re.test(fullSpecText)) {
      majors.push(`ACOU-SI-COVERAGE: Acoustics lesson "${context.id || spec?.id || 'LESSON'}" must include explicit SI unit "${req.unit}" in lesson explanations or formulas.`);
    }
  }

  return { blockers, majors, minors };
}

export default lintDomainSpec;
