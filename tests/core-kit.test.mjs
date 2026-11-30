/**
 * Lesson Studio · Wave 1 Core Slide Kit Unit Tests (tests/core-kit.test.mjs)
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import * as SlideKit from '../packages/slide-kit/index.js';
import {
  createAssetResolver,
  parsePrefixTolerantNumber,
  createProgressStore,
  registerEquationLaw,
  getEquationLaw,
  listEquationLaws,
  extractYouTubeId,
  PLATE_PALETTES,
  engravingSvg,
  engAsmeDimH,
  engAsmeDimV,
  engAsmeLeader,
  engSectionBox,
  engMedallion,
  engScaleBar,
  engHandle,
  THEMES,
  resolveThemeFromCss,
  createDraft,
  handleSvg,
  DIRECT_MANIP_CSS,
  chartSeriesTokens,
  renderFunctionChart,
  renderMultiSeriesChart,
  renderBarLadderChart,
  renderBandedAreaChart,
  renderHistogramChart,
  renderEnvelopeBandChart,
  registerChartRenderer,
  getChartRenderer,
} from '../packages/slide-kit/index.js';

test('barrel exports all expected core kit symbols cleanly', () => {
  const required = [
    'createAssetResolver', 'resolveAssetUrl', 'fallbackToOrigin', 'installAssetFallback',
    'DIRECT_MANIP_CSS', 'injectDirectManipStyles', 'getSvgPointerPoint', 'handleSvg', 'bindSvgDrag',
    'mountPlate', 'mountLoupe', 'mountBeforeAfter', 'mountAnnotatedPlate', 'mountLightbox',
    'mountInteractivePlate', 'mountObject360',
    'extractYouTubeId', 'mountYouTubeScreeningRoom', 'mountVideoPlayer', 'mountVoiceBar',
    'parsePrefixTolerantNumber', 'mountPredictionGate', 'mountCheck', 'mountFaultClinic',
    'mountCritRoom', 'mountLabDataSheet',
    'createProgressStore', 'computeLessonScore', 'computeCourseGrade', 'letterGrade',
    'mountFormulaPlate', 'mountEquationMachine', 'registerEquationLaw', 'getEquationLaw', 'mountCoupledBalance',
    'chartAxes', 'chartMarker', 'chartSeriesTokens', 'registerChartRenderer', 'mountChart',
    'PLATE_PALETTES', 'engravingDefs', 'engravingSvg', 'engText', 'engLine', 'engAxis',
    'engAsmeArrow', 'engAsmeDimH', 'engAsmeDimV', 'engAsmeLeader', 'engSectionBox',
    'engMedallion', 'engScaleBar', 'engHandle',
    'createDraft', 'THEMES', 'resolveThemeFromCss', 'mountDiagram',
    'mountHomework',
  ];
  for (const name of required) {
    assert.ok(SlideKit[name] !== undefined, `Expected export "${name}" on packages/slide-kit/index.js`);
  }
});

test('parsePrefixTolerantNumber handles prefixes, units, fractions, Unicode minus, commas, and invalid values', () => {
  assert.equal(parsePrefixTolerantNumber('42'), 42);
  assert.equal(parsePrefixTolerantNumber('  $19.95 '), 19.95);
  assert.equal(parsePrefixTolerantNumber('±2.5 mm'), 2.5);
  assert.equal(parsePrefixTolerantNumber('440 Hz'), 440);
  assert.equal(parsePrefixTolerantNumber('12.5 kPa'), 12.5);
  assert.equal(parsePrefixTolerantNumber('v = 340 m/s'), 340);
  assert.equal(parsePrefixTolerantNumber('−3.5'), -3.5);
  assert.equal(parsePrefixTolerantNumber('3,25 Ω'), 3.25);
  assert.equal(parsePrefixTolerantNumber('3/4'), 0.75);
  assert.equal(parsePrefixTolerantNumber('−1 / 8'), -0.125);
  assert.equal(parsePrefixTolerantNumber('1.5e3'), 1500);
  assert.ok(Number.isNaN(parsePrefixTolerantNumber('')));
  assert.ok(Number.isNaN(parsePrefixTolerantNumber('abc')));
  assert.ok(Number.isNaN(parsePrefixTolerantNumber('12/0')));
});

test('createProgressStore computes 100-pt lesson gradebook and 75/25 course grade with custom prefix & weights', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };

  const store = createProgressStore(
    {
      storagePrefix: 'acoustics.academy',
      pedagogy: { gradeWeights: { quiz: 40, homework: 20, activities: 40 } },
    },
    { storage: mockStorage }
  );

  assert.equal(store.keys.gradebook, 'acoustics.academy.gradebook.v1');
  assert.equal(store.keys.player, 'acoustics.academy.player.v1');

  const spec = {
    id: 'MOD-01',
    deck: { slides: [{}, {}, {}, {}] },
    hub: {
      readings: { publicLinks: [{ id: 'r1', title: 'Wave Mechanics' }, { id: 'r2', title: 'Resonance' }] },
      videos: [{ id: 'v1', title: 'Standing Waves Demo' }],
      assignment: {
        tasks: [
          { id: 'hw1', title: 'Harmonic Table', scoring: 'correctness', points: 10 },
          { id: 'hw2', title: 'Bench Log', scoring: 'completion', points: 10 },
        ],
      },
    },
    quiz: { questions: new Array(10).fill({ stem: 'Q' }) },
  };

  // Start empty
  const s0 = store.computeLessonScore(spec);
  assert.equal(s0.earned, 0);
  assert.equal(s0.max, 100);
  assert.equal(s0.lecture.maxPts, 20);
  assert.equal(s0.readings.maxPts, 10);
  assert.equal(s0.videos.maxPts, 10);
  assert.equal(s0.homework.maxPts, 20);
  assert.equal(s0.quiz.maxPts, 40);
  assert.equal(s0.started, false);

  // Record progress across all activities
  store.recordLectureProgress('MOD-01', { lastSlide: 3, totalSlides: 4 });
  store.setReadingDone('MOD-01', 'r1', true, spec);
  store.setReadingDone('MOD-01', 'r2', true, spec);
  store.setVideoDone('MOD-01', 'v1', true, spec);
  store.saveHomeworkResult('MOD-01', 'hw1', { done: true, ratio: 0.8, scoring: 'correctness' }, spec);
  store.saveHomeworkResult('MOD-01', 'hw2', { done: true, ratio: 1.0, scoring: 'completion' }, spec);
  store.saveQuizScore('MOD-01', { score: 9, total: 10 }, spec);

  // Best-score retention: submitting a lower quiz score keeps 9/10
  store.saveQuizScore('MOD-01', { score: 6, total: 10 }, spec);

  const s1 = store.cacheLessonScore(spec);
  // 20 (lecture) + 10 (readings) + 10 (videos) + 8 (hw1) + 10 (hw2) + 36 (quiz) = 94
  assert.equal(s1.earned, 94);
  assert.equal(s1.letter, 'A');
  assert.equal(s1.completed, true);
  assert.equal(s1.quiz.score, 9);

  // Course grade: 75% * 94 + 25% * 80 = 70.5 + 20 = 90.5 -> 91 (A−)
  store.saveCourseExam('PHYS-101', { score: 40, total: 50 });
  const course = store.computeCourseGrade('PHYS-101', ['MOD-01', 'MOD-02']);
  assert.equal(course.gradePct, 91);
  assert.equal(course.letter, 'A\u2212');
  assert.equal(course.completedLessons, 1);
});

test('equation law registry includes domain-neutral wave-speed & ohms-law and supports custom laws', () => {
  const builtIn = listEquationLaws();
  assert.ok(builtIn.includes('wave-speed'));
  assert.ok(builtIn.includes('ohms-law'));

  const wave = getEquationLaw('wave-speed');
  const waveRes = wave.evaluate({ f: 10, lambda: 3.4 });
  assert.equal(waveRes.value, 34);
  assert.equal(waveRes.valueText, '34.0 m/s');
  const waveSvg = wave.renderFigure({ f: 10, lambda: 3.4 }, { mode: 'vellum' });
  assert.ok(waveSvg.includes('<svg') && waveSvg.includes('data-dm-handle="lambda"'));

  const ohm = getEquationLaw('ohms-law');
  const ohmRes = ohm.evaluate({ I: 2.5, R: 10 });
  assert.equal(ohmRes.value, 25);
  assert.equal(ohmRes.valueText, '25.0 V');
  const ohmSvg = ohm.renderFigure({ I: 2.5, R: 10 }, { mode: 'blueprint' });
  assert.ok(ohmSvg.includes('<svg') && ohmSvg.includes('data-dm-handle="R"'));

  // Register custom law
  registerEquationLaw('kinetic-energy', {
    label: 'Kinetic Energy',
    symbolicTex: 'E_k = \\tfrac{1}{2} m v^2',
    vars: [
      { key: 'm', label: 'Mass', unit: 'kg', min: 1, max: 50, step: 1, initial: 4 },
      { key: 'v', label: 'Speed', unit: 'm/s', min: 0, max: 30, step: 1, initial: 5 },
    ],
    evaluate({ m, v }) {
      const e = 0.5 * m * v * v;
      return { value: e, substitutedTex: `E_k = 0.5(${m})(${v})^2`, valueText: `${e.toFixed(1)} J`, meterPct: 50 };
    },
  });
  const ke = getEquationLaw('kinetic-energy');
  assert.equal(ke.evaluate({ m: 4, v: 5 }).value, 50);
});

test('asset-url resolver rewrites matching asset paths and falls back failed CDN elements to same-origin once', () => {
  const resolver = createAssetResolver({
    cdnOrigin: 'https://cdn.example.edu/',
    assetBasePath: '/assets/lessons/',
    forceCdn: true,
  });

  assert.equal(resolver.isCdnEnabled(), true);
  assert.equal(resolver.resolveAssetUrl('/assets/lessons/m1/plate.webp'), 'https://cdn.example.edu/assets/lessons/m1/plate.webp');
  assert.equal(resolver.resolveAssetUrl('/other/file.png'), '/other/file.png');

  const rewritten = resolver.rewriteAssets({
    img: '/assets/lessons/m1/a.webp',
    nested: ['/assets/lessons/m1/b.webp', 42],
  });
  assert.equal(rewritten.img, 'https://cdn.example.edu/assets/lessons/m1/a.webp');
  assert.equal(rewritten.nested[0], 'https://cdn.example.edu/assets/lessons/m1/b.webp');

  const markup = resolver.rewriteAssetMarkup('<image href="/assets/lessons/m1/fig.png"/>');
  assert.equal(markup, '<image href="https://cdn.example.edu/assets/lessons/m1/fig.png"/>');

  // Mock <img> fallback
  const attrs = new Map([['src', 'https://cdn.example.edu/assets/lessons/m1/a.webp']]);
  const mockImg = {
    tagName: 'IMG',
    dataset: {},
    src: attrs.get('src'),
    getAttribute: (k) => attrs.get(k),
    setAttribute: (k, v) => attrs.set(k, v),
  };
  assert.equal(resolver.fallbackToOrigin(mockImg), true);
  assert.equal(mockImg.src, '/assets/lessons/m1/a.webp');
  assert.equal(mockImg.dataset.lsCdnFallback, '1');
  // Second attempt must be a no-op to prevent infinite error loops
  assert.equal(resolver.fallbackToOrigin(mockImg), false);

  resolver.disableCdn();
  assert.equal(resolver.resolveAssetUrl('/assets/lessons/m1/plate.webp'), '/assets/lessons/m1/plate.webp');
});

test('extractYouTubeId extracts valid 11-char IDs from URLs and rejects invalid strings', () => {
  assert.equal(extractYouTubeId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ?si=abc'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('not-a-valid-url'), '');
});

test('engraving-kit, diagrams/draft, direct-manip, and charts-kit emit clean domain-agnostic SVG output', () => {
  assert.ok(PLATE_PALETTES.vellum && PLATE_PALETTES.blueprint && PLATE_PALETTES.nocturne);
  assert.ok(THEMES.rag && THEMES.blueprint && THEMES.nocturne);
  assert.equal(resolveThemeFromCss('rag').key, 'rag');
  assert.ok(DIRECT_MANIP_CSS.includes('.ls-dm-handle') && DIRECT_MANIP_CSS.includes('@layer ls.kit'));

  const inner = [
    engSectionBox('t1', 80, 100, 120, 60, 'vellum'),
    engAsmeDimH(80, 200, 82, 100, 100, '120 mm', 'vellum'),
    engAsmeDimV(100, 160, 224, 200, 200, '60 mm', 'vellum'),
    engAsmeLeader(140, 130, 260, 110, 290, 'Casing wall', 'a', 'vellum'),
    engMedallion('t1', 420, 140, 36, 'Detail A', '<circle cx="420" cy="140" r="10"/>', 'vellum'),
    engScaleBar(60, 250, 120, '100 mm', 'vellum'),
    engHandle('pos', 140, 180, 'x', 'Slide', 'vellum', { min: 0, max: 100, valueNow: 50 }),
    handleSvg({ id: 'h2', x: 300, y: 180, axis: 'xy', label: 'Probe' }),
  ].join('');

  const svg = engravingSvg('t1', 560, 300, inner, {
    plateNo: 'PLATE I · STRUCTURAL CASING',
    dwgNo: 'DWG-01',
    zoned: true,
  });
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
  assert.ok(svg.includes('data-dm-handle="pos"'));
  assert.ok(svg.includes('r="22"')); // 44x44 WCAG hit target

  const d = createDraft('d1', 800, 400, 'blueprint');
  const folioSvg = d.folio(
    d.machinedHousing(100, 100, 200, 120)
      + d.dragHandle('gain', 200, 160, 'x', 'Gain')
      + d.graduatedStrip(100, 280, 300, 18, { steps: ['0', '1', '2', '3', '4'], activeIndex: 2 }),
    { plateTitle: 'FOLIO PLATE · TRANSDUCER', statusText: 'NOMINAL' }
  );
  assert.ok(folioSvg.includes('role="group"'));
  assert.ok(folioSvg.includes('data-dm-handle="gain"'));

  // Charts CH1..CH6 + custom registration
  assert.equal(chartSeriesTokens('vellum').length, 4);
  for (const ch of [
    renderFunctionChart({ scale: 'log2', xValue: 2 }),
    renderMultiSeriesChart({ focusSeries: 'b' }),
    renderBarLadderChart(),
    renderBandedAreaChart(),
    renderHistogramChart({ shift: 1.5 }),
    renderEnvelopeBandChart({ activeX: 6 }),
  ]) {
    assert.ok(ch.svg.startsWith('<svg') && ch.svg.endsWith('</svg>'));
    assert.ok(Array.isArray(ch.rows) && ch.rows.length > 0);
  }

  registerChartRenderer('custom-scatter', () => ({ svg: '<svg viewBox="0 0 100 100"></svg>', rows: [['a', '1']] }));
  assert.equal(typeof getChartRenderer('custom-scatter')?.fn, 'function');
});
