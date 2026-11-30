/**
 * Lesson Studio · Asset CLI & Sourcing Pipeline Test Suite (assets-cli.test.mjs)
 *
 * Verifies:
 *   1. Syntax checks (`node --check` on all 6 Node CLIs + `python3 -m py_compile` on `lesson-voice.py`).
 *   2. `--help` exits 0 with clean usage output on all 7 asset CLIs.
 *   3. Pure helper unit tests on `archive-sourcing.mjs`:
 *        - License quarantine (`isCommercialSafeLicense`, `isQuarantinedSource`, `validateSourceSelection`)
 *        - Reuse budget math (`evaluateReuseBudget`, `computeReuseSummary`)
 *        - Parameterized media types (`normalizeMediaTypes`)
 *   4. Pure helper unit tests on `studio-object.mjs`, `image-gen.mjs`, and `lesson-notebook.mjs`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  COMMERCIAL_SAFE_SOURCES,
  QUARANTINED_NONCOMMERCIAL_SOURCES,
  isCommercialSafeLicense,
  isQuarantinedSource,
  validateSourceSelection,
  evaluateReuseBudget,
  computeReuseSummary,
  normalizeMediaTypes,
} from '../packages/scripts/assets/archive-sourcing.mjs';
import { resolveBackgroundSurface } from '../packages/scripts/assets/studio-object.mjs';
import { buildPaletteGuidance } from '../packages/scripts/assets/image-gen.mjs';
import { isClearedPublicUrl } from '../packages/scripts/assets/lesson-notebook.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const ASSETS_DIR = join(ROOT, 'packages', 'scripts', 'assets');

const NODE_CLIS = [
  'archive-sourcing.mjs',
  'image-gen.mjs',
  'studio-object.mjs',
  'object-360.mjs',
  'action-video.mjs',
  'lesson-notebook.mjs',
];

const VOICE_PY = join(ASSETS_DIR, 'lesson-voice.py');

test('syntax checks: node --check passes for all 6 Node asset CLIs', () => {
  for (const file of NODE_CLIS) {
    const abs = join(ASSETS_DIR, file);
    assert.doesNotThrow(
      () => execFileSync(process.execPath, ['--check', abs], { encoding: 'utf8' }),
      `Expected node --check to pass for ${file}`
    );
  }
});

test('syntax check: python3 -m py_compile passes for lesson-voice.py', () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'ls-pycheck-'));
  try {
    assert.doesNotThrow(() => {
      execFileSync(
        'python3',
        ['-c', 'import py_compile, sys; py_compile.compile(sys.argv[1], cfile=sys.argv[2], doraise=True)', VOICE_PY, join(tmpDir, 'lesson-voice.pyc')],
        { encoding: 'utf8' }
      );
    });
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CLI --help exits 0 on all 6 Node CLIs and lesson-voice.py', () => {
  for (const file of NODE_CLIS) {
    const abs = join(ASSETS_DIR, file);
    const out = execFileSync(process.execPath, [abs, '--help'], { encoding: 'utf8' });
    assert.match(out, /Lesson Studio/i, `Expected Lesson Studio branding in ${file} --help`);
    assert.match(out, /--config/i, `Expected --config flag in ${file} --help`);
  }

  const pyOut = execFileSync('python3', [VOICE_PY, '--help'], { encoding: 'utf8' });
  assert.match(pyOut, /Lesson Studio/i);
  assert.match(pyOut, /--config/i);
  assert.match(pyOut, /dry-run/);
  assert.match(pyOut, /record/);
  assert.match(pyOut, /master/);
  assert.match(pyOut, /check/);
});

test('archive-sourcing: commercial-safe license validation & quarantine enforcement', () => {
  assert.equal(COMMERCIAL_SAFE_SOURCES.length, 9);
  assert.deepEqual([...QUARANTINED_NONCOMMERCIAL_SOURCES].sort(), ['bnf', 'vam']);

  // Accepted commercial-safe licenses
  assert.equal(isCommercialSafeLicense('CC0 Public Domain'), true);
  assert.equal(isCommercialSafeLicense('Public Domain Mark'), true);
  assert.equal(isCommercialSafeLicense('CC BY 4.0'), true);
  assert.equal(isCommercialSafeLicense('CC BY-SA 4.0'), true);
  assert.equal(isCommercialSafeLicense('Public Domain (NASA)'), true);
  assert.equal(isCommercialSafeLicense('No known restrictions'), true);

  // Rejected restricted / non-commercial / empty licenses
  assert.equal(isCommercialSafeLicense(''), false);
  assert.equal(isCommercialSafeLicense('CC BY-NC 4.0'), false);
  assert.equal(isCommercialSafeLicense('CC BY-ND 4.0'), false);
  assert.equal(isCommercialSafeLicense('In Copyright'), false);
  assert.equal(isCommercialSafeLicense('All Rights Reserved'), false);
  assert.equal(isCommercialSafeLicense('Fair Use'), false);
  assert.equal(isCommercialSafeLicense('Public Domain', 'V&A scan terms'), false);
  assert.equal(isCommercialSafeLicense('BnF non-commercial'), false);

  // Quarantine URL & provider detection
  assert.equal(isQuarantinedSource('vam'), true);
  assert.equal(isQuarantinedSource('bnf'), true);
  assert.equal(isQuarantinedSource('https://collections.vam.ac.uk/item/O12345/'), true);
  assert.equal(isQuarantinedSource('https://gallica.bnf.fr/ark:/12148/btv1b12345'), true);
  assert.equal(isQuarantinedSource('https://www.artic.edu/artworks/12345'), false);
  assert.equal(isQuarantinedSource('getty'), false);

  // Source selection gate blocks quarantined sources by default
  const blockedRes = validateSourceSelection(['artic', 'vam', 'bnf'], { allowNonCommercial: false });
  assert.equal(blockedRes.ok, false);
  assert.deepEqual(blockedRes.allowed, ['artic']);
  assert.deepEqual(blockedRes.blocked, ['vam', 'bnf']);

  // Opt-in via allowNonCommercial unlocks with explicit warning
  const optInRes = validateSourceSelection(['artic', 'vam', 'bnf'], { allowNonCommercial: true });
  assert.equal(optInRes.ok, true);
  assert.deepEqual(optInRes.allowed, ['artic', 'vam', 'bnf']);
  assert.equal(optInRes.warnings.length, 2);
  assert.match(optInRes.warnings[0], /--allow-noncommercial/);

  // Unknown provider is rejected
  const unknownRes = validateSourceSelection(['artic', 'mystery-api'], { allowNonCommercial: false });
  assert.equal(unknownRes.ok, false);
  assert.deepEqual(unknownRes.unknown, ['mystery-api']);
});

test('archive-sourcing: curriculum reuse budget math respects maxCurriculumReuse', () => {
  // Default maxCurriculumReuse = 2
  assert.deepEqual(evaluateReuseBudget(0, 2), {
    usageCount: 0,
    maxCurriculumReuse: 2,
    overBudget: false,
    remaining: 2,
    status: 'fresh',
  });
  assert.deepEqual(evaluateReuseBudget(2, 2), {
    usageCount: 2,
    maxCurriculumReuse: 2,
    overBudget: false,
    remaining: 0,
    status: 'within-budget',
  });
  assert.deepEqual(evaluateReuseBudget(3, 2), {
    usageCount: 3,
    maxCurriculumReuse: 2,
    overBudget: true,
    remaining: 0,
    status: 'over-budget',
  });

  // Custom maxCurriculumReuse = 3
  assert.equal(evaluateReuseBudget(3, 3).overBudget, false);
  assert.equal(evaluateReuseBudget(4, 3).overBudget, true);

  const summary = computeReuseSummary(
    {
      '/assets/lessons/img/a.webp': { lessons: [], kits: [] },
      '/assets/lessons/img/b.webp': { lessons: ['L01'], kits: [] },
      '/assets/lessons/img/c.webp': { lessons: ['L01', 'L02'], kits: [] },
      '/assets/lessons/img/d.webp': { lessons: ['L01', 'L02'], kits: ['sandbox'] },
      '/assets/lessons/img/e.webp': { lessons: ['L01', 'L02', 'L03', 'L04'], kits: [] },
    },
    2
  );

  assert.equal(summary.maxCurriculumReuse, 2);
  assert.equal(summary.totalUnreferencedAssets, 1);
  assert.equal(summary.totalReferencedAssets, 4);
  assert.equal(summary.withinBudget, 2);
  assert.equal(summary.overBudgetCount, 2);
  assert.equal(summary.overused[0].path, '/assets/lessons/img/e.webp');
  assert.equal(summary.overused[0].excessUses, 2);
  assert.equal(summary.overused[1].path, '/assets/lessons/img/d.webp');
  assert.equal(summary.overused[1].excessUses, 1);

  // Raising budget to 3 reduces overBudgetCount to 1
  const relaxed = computeReuseSummary(
    {
      '/assets/lessons/img/d.webp': { lessons: ['L01', 'L02'], kits: ['sandbox'] },
      '/assets/lessons/img/e.webp': { lessons: ['L01', 'L02', 'L03', 'L04'], kits: [] },
    },
    3
  );
  assert.equal(relaxed.overBudgetCount, 1);
  assert.equal(relaxed.overused[0].path, '/assets/lessons/img/e.webp');
});

test('archive-sourcing: normalizeMediaTypes parameterizes filters from CLI or config', () => {
  assert.deepEqual(normalizeMediaTypes('Drawing, Blueprint', ['Specimen']), ['Drawing', 'Blueprint']);
  assert.deepEqual(normalizeMediaTypes('any', ['Specimen']), []);
  assert.deepEqual(normalizeMediaTypes(undefined, ['Drawing', 'Diagram']), ['Drawing', 'Diagram']);
});

test('studio-object & image-gen: design-contract surface & palette resolution', () => {
  const tokens = {
    themeName: 'blueprint-technical',
    surfaces: { paper: '#F2F5F8', plate: '#EBF0F5', stage: '#0E1924' },
    ink: { paper: '#102030' },
    accents: { primary: '#1E63B0', highlight: '#E4A545' },
  };

  const dark = resolveBackgroundSurface('dark', { tokens });
  assert.equal(dark.mode, 'dark');
  assert.equal(dark.hex, '#0E1924');

  const light = resolveBackgroundSurface('light', { tokens });
  assert.equal(light.mode, 'light');
  assert.equal(light.hex, '#EBF0F5');

  const custom = resolveBackgroundSurface('custom', { bgHex: '#223344', tokens });
  assert.equal(custom.mode, 'custom');
  assert.equal(custom.hex, '#223344');

  assert.throws(() => resolveBackgroundSurface('custom', { bgHex: 'not-a-hex' }));

  const guidance = buildPaletteGuidance(tokens);
  assert.match(guidance, /blueprint-technical/);
  assert.match(guidance, /#EBF0F5/);
  assert.match(guidance, /#0E1924/);
});

test('lesson-notebook: R-COP-01 URL clearance blocks insecure and non-open-access PDFs', () => {
  assert.equal(isClearedPublicUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(isClearedPublicUrl('https://www.loc.gov/item/12345/doc.pdf'), true);
  assert.equal(isClearedPublicUrl('https://arxiv.org/pdf/2401.00001.pdf'), true);
  assert.equal(isClearedPublicUrl('http://example.org/insecure'), false);
  assert.equal(isClearedPublicUrl('https://publisher.example.com/textbook.pdf'), false);
  assert.equal(isClearedPublicUrl('https://books.example.com/book.epub'), false);
  assert.equal(isClearedPublicUrl('file:///Users/local/book.pdf'), false);
});
