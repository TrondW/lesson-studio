import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeCurveRmse,
  evaluateRevealCoverage,
} from '../packages/slide-kit/labs/reveal-draw-kit.js';
import {
  scoreCurationSequence,
} from '../packages/slide-kit/labs/curation-wall-kit.js';
import {
  scoreTriageMarks,
} from '../packages/slide-kit/labs/triage-sheet-kit.js';
import {
  buildStructuredCritiquePrompt,
  validateCritiqueResponse,
  getStoredGeminiKey,
  setStoredGeminiKey,
  clearStoredGeminiKey,
  hasGeminiKey,
  getSessionCallCount,
} from '../packages/slide-kit/labs/byok-gemini-kit.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    keys() { return [...map.keys()]; },
  };
}

test('computeCurveRmse returns 0 error on identical curve points', () => {
  const truth = [[0, 0], [0.5, 50], [1, 100]];
  const drawn = [[0, 0], [0.25, 25], [0.5, 50], [0.75, 75], [1, 100]];
  const res = computeCurveRmse(drawn, truth);
  assert.equal(res.valid, true);
  assert.equal(res.rmse, 0);
  assert.equal(res.mae, 0);
  assert.equal(res.normalizedRmse, 0);
  assert.equal(res.sampleCount, 5);
  assert.equal(res.ySpan, 100);
});

test('computeCurveRmse computes exact normalized RMSE on constant vertical offset and object points', () => {
  const truth = [{ x: 0, y: 10 }, { x: 1, y: 110 }];
  const drawn = [{ x: 0, y: 20 }, { x: 0.5, y: 70 }, { x: 1, y: 120 }];
  const res = computeCurveRmse(drawn, truth);
  assert.equal(res.valid, true);
  assert.equal(res.rmse, 10);
  assert.equal(res.mae, 10);
  assert.equal(res.normalizedRmse, 0.1);
});

test('computeCurveRmse supports explicit yRange and handles flat/empty inputs without NaN', () => {
  const flatTruth = [[0, 50], [1, 50]];
  const offsetDrawn = [[0, 60], [1, 60]];
  const withRange = computeCurveRmse(offsetDrawn, flatTruth, { yRange: [0, 100] });
  assert.equal(withRange.valid, true);
  assert.equal(withRange.rmse, 10);
  assert.equal(withRange.normalizedRmse, 0.1);

  const flatExact = computeCurveRmse([[0, 50], [1, 50]], flatTruth);
  assert.equal(flatExact.normalizedRmse, 0);

  const emptyRes = computeCurveRmse([], flatTruth);
  assert.equal(emptyRes.valid, false);
  assert.equal(emptyRes.rmse, null);
  assert.equal(emptyRes.normalizedRmse, null);
  assert.equal(emptyRes.sampleCount, 0);
});

test('evaluateRevealCoverage handles numbers, deduplicated arrays, Sets, clamping, and zero total', () => {
  const partial = evaluateRevealCoverage(['t1', 't1', 't2'], 4);
  assert.equal(partial.foundCount, 2);
  assert.equal(partial.totalCount, 4);
  assert.equal(partial.ratio, 0.5);
  assert.equal(partial.percent, 50);
  assert.equal(partial.complete, false);
  assert.equal(partial.remaining, 2);

  const setDone = evaluateRevealCoverage(new Set(['a', 'b', 'c']), 3);
  assert.equal(setDone.complete, true);
  assert.equal(setDone.percent, 100);
  assert.equal(setDone.remaining, 0);

  const clamped = evaluateRevealCoverage(9, 4);
  assert.equal(clamped.foundCount, 4);
  assert.equal(clamped.ratio, 1);

  const zeroTotal = evaluateRevealCoverage(0, 0);
  assert.equal(zeroTotal.complete, true);
  assert.equal(zeroTotal.ratio, 1);
  assert.equal(zeroTotal.percent, 100);
});

test('scoreCurationSequence evaluates rich metadata items across all four pillars', () => {
  const items = [
    { id: 'e1', code: 'A1', role: 'opener', weight: 'light', openerWeight: 1, closerWeight: 0.4 },
    { id: 'e2', code: 'A2', role: 'body', weight: 'dark', duplicateGroup: 'g1' },
    { id: 'e3', code: 'A3', role: 'duplicate', weight: 'dark', duplicateGroup: 'g1' },
    { id: 'e4', code: 'A4', role: 'dud', isDud: true, weight: 'mid', dudReason: 'Missing scale' },
    { id: 'e5', code: 'A5', role: 'pivot', weight: 'mid' },
    { id: 'e6', code: 'A6', role: 'closer', weight: 'dark', openerWeight: 0.5, closerWeight: 1 },
  ];
  const ref = ['e1', 'e2', 'e5', 'e6'];

  const ideal = scoreCurationSequence(ref, ref, { items, slotCount: 4 });
  assert.equal(ideal.score, 100);
  assert.equal(ideal.passed, true);
  assert.equal(ideal.exactMatch, true);
  assert.equal(ideal.duplicatePairs.length, 0);
  assert.equal(ideal.dudIds.length, 0);

  const withDupAndDud = scoreCurationSequence(['e1', 'e2', 'e3', 'e4'], ref, { items, slotCount: 4 });
  assert.equal(withDupAndDud.passed, false);
  assert.equal(withDupAndDud.duplicatePairs.length, 1);
  assert.deepEqual(withDupAndDud.dudIds, ['e4']);
  assert.ok(withDupAndDud.breakdown.duplicates.pts < 25);
  assert.ok(withDupAndDud.breakdown.editing.pts < 25);
});

test('scoreCurationSequence supports pure ID arrays without item metadata', () => {
  const ref = ['s1', 's2', 's3', 's4'];
  const exact = scoreCurationSequence(['s1', 's2', 's3', 's4'], ref);
  assert.equal(exact.score, 100);
  assert.equal(exact.passed, true);
  assert.equal(exact.exactMatch, true);

  const reversed = scoreCurationSequence(['s4', 's3', 's2', 's1'], ref);
  assert.ok(reversed.score < exact.score);
  assert.equal(reversed.overlapCount, 4);
  assert.equal(reversed.positionalMatches, 0);

  const empty = scoreCurationSequence([], ref);
  assert.equal(empty.score, 0);
  assert.equal(empty.passed, false);
});

test('scoreTriageMarks scores Map and plain-object marks deterministically with zero photography copy', () => {
  const items = [
    { id: 'i1', code: 'SPEC 01', role: 'reject', tag: 'Baseline', note: 'Before signal.' },
    { id: 'i2', code: 'SPEC 02', role: 'reject', tag: 'Clipped', note: 'Boundary cutoff.' },
    { id: 'i3', code: 'SPEC 03', role: 'reject', tag: 'Overlap', note: 'Feature obscured.' },
    { id: 'i4', code: 'SPEC 04', role: 'near', tag: 'Early', note: 'Slightly early.' },
    { id: 'i5', code: 'SPEC 05', role: 'keeper-alt', tag: 'Alternate', note: 'Clean alternate.' },
    { id: 'i6', code: 'SPEC 06', role: 'keeper', tag: 'Primary', note: 'Peak clarity.' },
  ];

  const perfectMap = new Map([
    ['i6', 'keeper'],
    ['i1', 'reject'],
    ['i2', 'reject'],
    ['i3', 'reject'],
  ]);
  const perfect = scoreTriageMarks(perfectMap, items, { maxKeepers: 2, minRejects: 3 });
  assert.equal(perfect.score, 100);
  assert.equal(perfect.passed, true);
  assert.equal(perfect.matchedPrimary, true);
  assert.equal(perfect.trueRejects.length, 3);
  assert.doesNotMatch(perfect.headline, /\b(Magnum|cyclist|lamppost|Tri-X|35\s*mm|darkroom)\b/i);

  const altObj = { i5: 'keeper', i1: 'reject', i2: 'reject', i6: 'reject' };
  const penalized = scoreTriageMarks(altObj, items, { maxKeepers: 2, minRejects: 3 });
  assert.equal(penalized.matchedPrimary, false);
  assert.equal(penalized.matchedAlternate, true);
  assert.deepEqual(penalized.falseKeeperRejects, ['SPEC 06']);
  assert.ok(penalized.score < perfect.score);

  const noKeepers = scoreTriageMarks({ i1: 'reject' }, items, { maxKeepers: 2, minRejects: 3 });
  assert.equal(noKeepers.score, 0);
  assert.equal(noKeepers.passed, false);
});

test('validateCritiqueResponse parses fenced JSON, clamps out-of-bounds pins to [4, 96], and rejects blank/invalid payloads', () => {
  const fenced = '```json\n' + JSON.stringify({
    overallRead: 'Clear hierarchy with one unlabeled axis edge.',
    critics: [
      {
        id: 'structure',
        observation: 'Top-left boundary crowds the title.',
        tension: 'Tighter margins fit more rows but hurt scan speed.',
        nextMove: 'Add 12 px breathing room along the top rule.',
        pin: { x: -15, y: 120, label: 'Crowded top margin' },
      },
      {
        id: 'method',
        observation: 'Bottom-right scale tick omits units.',
        tension: 'Shorter tick labels stay compact at the cost of clarity.',
        nextMove: 'Append explicit unit labels to the axis title.',
        pin: { x: 99.4, y: 1.2, label: 'Missing unit label' },
      },
      {
        id: 'clarity',
        observation: 'Central series contrast holds well.',
        tension: 'Two similar mid-tones blur near the inflection point.',
        nextMove: 'Pair color with a dashed pattern.',
        pin: { x: Number.NaN, y: 52.34, label: 'Series inflection point' },
      },
    ],
  }) + '\n```';

  const res = validateCritiqueResponse(fenced, ['structure', 'method', 'clarity']);
  assert.equal(res.critics.length, 3);
  assert.equal(res.clampedPinCount, 3);

  assert.equal(res.critics[0].pin.x, 4);
  assert.equal(res.critics[0].pin.y, 96);
  assert.equal(res.critics[1].pin.x, 96);
  assert.equal(res.critics[1].pin.y, 4);
  assert.ok(res.critics[2].pin.x >= 4 && res.critics[2].pin.x <= 96);
  assert.equal(res.critics[2].pin.y, 52.3);

  assert.throws(() => validateCritiqueResponse('   '), (err) => err.code === 'EMPTY_RESPONSE');
  assert.throws(() => validateCritiqueResponse('{broken json'), (err) => err.code === 'INVALID_RESPONSE');
  assert.throws(() => validateCritiqueResponse({ overallRead: 'Empty', critics: [] }), (err) => err.code === 'INVALID_RESPONSE');
  assert.throws(() => validateCritiqueResponse(null), (err) => err.code === 'INVALID_RESPONSE');
});

test('buildStructuredCritiquePrompt enforces anti-sycophancy, honest failure, [4, 96] pins, and zero photography terms', () => {
  const built = buildStructuredCritiquePrompt({
    domain: 'structural engineering',
    artifactType: 'truss diagram',
    critics: [
      { id: 'statics', monogram: 'ST', name: 'Statics Reviewer', lens: 'Load paths and equilibrium' },
      { id: 'drafting', monogram: 'DR', name: 'Drafting Critic', lens: 'Line weights and callouts' },
    ],
    rubricContext: 'Verify force arrows close cleanly at every joint.',
  });

  assert.equal(built.critics.length, 2);
  assert.match(built.systemInstruction, /ZERO SYCOPHANCY/i);
  assert.match(built.systemInstruction, /HONEST FAILURE DETECTION/i);
  assert.match(built.systemInstruction, /\[4, 96\]/);
  assert.match(built.systemInstruction, /Statics Reviewer/);
  assert.match(built.systemInstruction, /Verify force arrows close cleanly/);

  // Zero photography leakage
  const forbidden = /\b(Camera School|darkroom|silver-gelatin|Zone\s+II|shutter|negative|35\s*mm|Hasselblad|Multigrade|Tri-X|rubylith|dodge\/burn|Family of Angles|print-room|enlarger)\b/i;
  assert.doesNotMatch(built.systemInstruction, forbidden);

  // Also test defaults with no arguments
  const defaults = buildStructuredCritiquePrompt();
  assert.equal(defaults.critics.length, 3);
  assert.doesNotMatch(defaults.systemInstruction, forbidden);
});

test('BYOK key vault parameterizes storage via config.storagePrefix and never uses gm.school', () => {
  const prevSession = globalThis.sessionStorage;
  const prevLocal = globalThis.localStorage;
  const mockSession = createMemoryStorage();
  const mockLocal = createMemoryStorage();
  globalThis.sessionStorage = mockSession;
  globalThis.localStorage = mockLocal;

  try {
    const cfg = { storagePrefix: 'acoustics.course' };
    assert.equal(hasGeminiKey(cfg), false);
    assert.equal(getSessionCallCount(cfg), 0);

    setStoredGeminiKey('AIzaTestKey123', 'session', cfg);
    assert.equal(hasGeminiKey(cfg), true);
    assert.equal(getStoredGeminiKey(cfg), 'AIzaTestKey123');
    assert.ok(mockSession.keys().includes('acoustics.course.geminiKey.v1'));
    assert.equal(mockSession.keys().some((k) => k.includes('gm.school')), false);

    // Other storagePrefix stays completely isolated
    assert.equal(hasGeminiKey({ storagePrefix: 'other.course' }), false);

    setStoredGeminiKey('AIzaLocalKey456', 'local', cfg);
    assert.equal(getStoredGeminiKey(cfg), 'AIzaLocalKey456');
    assert.ok(mockLocal.keys().includes('acoustics.course.geminiKey.v1'));

    clearStoredGeminiKey(cfg);
    assert.equal(hasGeminiKey(cfg), false);
    assert.equal(getStoredGeminiKey(cfg), '');
  } finally {
    globalThis.sessionStorage = prevSession;
    globalThis.localStorage = prevLocal;
  }
});
