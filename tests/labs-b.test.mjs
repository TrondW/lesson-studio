import test from 'node:test';
import assert from 'node:assert/strict';

import {
  solveStandingWaveString,
  registerSandboxPreset,
  getSandboxPreset,
  listSandboxPresets,
} from '../packages/slide-kit/labs/discovery-sandbox-kit.js';

import {
  scoreForensicsSubmission,
} from '../packages/slide-kit/labs/visual-forensics-kit.js';

import {
  scoreTimingCapture,
  computeScrubAndCrop,
} from '../packages/slide-kit/labs/video-timing-kit.js';

import {
  computeVectorError,
} from '../packages/slide-kit/labs/spatial-bench-kit.js';

// ============================================================================
// 1. LS-I3 · solveStandingWaveString physics identities & preset registry
// ============================================================================

test('solveStandingWaveString obeys exact wave-speed, wavelength, and frequency laws', () => {
  // v = sqrt(T / mu) = sqrt(64 / 0.001) = sqrt(64000) = 252.9822... m/s
  const base = solveStandingWaveString({
    lengthM: 0.5,
    tensionN: 64,
    linearDensityKgPerM: 0.001,
    harmonic: 1,
    amplitudeMm: 10,
  });

  const expectedV = Math.sqrt(64 / 0.001);
  assert.ok(Math.abs(base.waveSpeedMs - expectedV) < 1e-9);
  assert.ok(Math.abs(base.wavelengthM - 1.0) < 1e-9);
  assert.ok(Math.abs(base.frequencyHz - expectedV / 1.0) < 1e-9);
  assert.ok(Math.abs(base.frequencyHz * base.wavelengthM - base.waveSpeedMs) < 1e-9);
  assert.equal(base.nodeCount, 2);
  assert.equal(base.interiorNodeCount, 0);
  assert.equal(base.antinodeCount, 1);

  // Quadrupling tension (64 N -> 256 N) must exactly double wave speed and frequency
  const quadT = solveStandingWaveString({
    lengthM: 0.5,
    tensionN: 256,
    linearDensityKgPerM: 0.001,
    harmonic: 1,
  });
  assert.ok(Math.abs(quadT.waveSpeedMs - base.waveSpeedMs * 2) < 1e-9);
  assert.ok(Math.abs(quadT.frequencyHz - base.frequencyHz * 2) < 1e-9);

  // Doubling length (0.5 m -> 1.0 m) halves frequency and doubles wavelength at constant v
  const dblL = solveStandingWaveString({
    lengthM: 1.0,
    tensionN: 64,
    linearDensityKgPerM: 0.001,
    harmonic: 1,
  });
  assert.ok(Math.abs(dblL.waveSpeedMs - base.waveSpeedMs) < 1e-9);
  assert.ok(Math.abs(dblL.wavelengthM - base.wavelengthM * 2) < 1e-9);
  assert.ok(Math.abs(dblL.frequencyHz - base.frequencyHz / 2) < 1e-9);

  // Quadrupling linear mass density (0.001 -> 0.004 kg/m) halves wave speed and frequency
  const quadMu = solveStandingWaveString({
    lengthM: 0.5,
    tensionN: 64,
    mu: 0.004,
    harmonic: 1,
  });
  assert.ok(Math.abs(quadMu.waveSpeedMs - base.waveSpeedMs / 2) < 1e-9);
  assert.ok(Math.abs(quadMu.frequencyHz - base.frequencyHz / 2) < 1e-9);
});

test('solveStandingWaveString harmonic sweeps, boundary conditions, and node-damping obstacle', () => {
  const L = 0.8;
  const f1 = solveStandingWaveString({ lengthM: L, tensionN: 100, mu: 0.001, harmonic: 1 }).frequencyHz;

  for (let n = 1; n <= 6; n += 1) {
    const sol = solveStandingWaveString({ lengthM: L, tensionN: 100, mu: 0.001, harmonic: n, amplitudeMm: 12 });
    assert.ok(Math.abs(sol.frequencyHz - n * f1) < 1e-9, `f_${n} should equal ${n}*f_1`);
    assert.ok(Math.abs(sol.wavelengthM - (2 * L) / n) < 1e-9);
    assert.equal(sol.nodeCount, n + 1);
    assert.equal(sol.interiorNodeCount, n - 1);
    assert.equal(sol.antinodeCount, n);
    assert.equal(sol.displacementMm(0, 0), 0);
    assert.equal(sol.displacementMm(L, 0), 0);
    // Exact zero at every node, exact peak at every antinode
    for (const nx of sol.nodePositionsM) {
      assert.ok(sol.envelopeMm(nx) < 1e-9);
    }
    for (const ax of sol.antinodePositionsM) {
      assert.ok(Math.abs(sol.envelopeMm(ax) - 12) < 1e-9);
    }
  }

  // Node-damping finger at exact interior node of n=2 (x = 0.5 L) preserves full amplitude
  const atNode = solveStandingWaveString({
    lengthM: L,
    tensionN: 100,
    mu: 0.001,
    harmonic: 2,
    amplitudeMm: 12,
    obstacleEnabled: true,
    obstaclePosFrac: 0.5,
  });
  assert.ok(Math.abs(atNode.dampingRetention - 1.0) < 1e-9);
  assert.ok(Math.abs(atNode.effectiveAmplitudeMm - 12) < 1e-9);

  // Node-damping finger at exact antinode of n=2 (x = 0.25 L) severely damps amplitude (e^-4 ≈ 0.0183)
  const atAnti = solveStandingWaveString({
    lengthM: L,
    tensionN: 100,
    mu: 0.001,
    harmonic: 2,
    amplitudeMm: 12,
    obstacleEnabled: true,
    obstaclePosFrac: 0.25,
  });
  assert.ok(Math.abs(atAnti.dampingRetention - Math.exp(-4)) < 1e-9);
  assert.ok(atAnti.effectiveAmplitudeMm < 0.25);
});

test('registerSandboxPreset registers custom solvers and preserves built-in standing-wave-string', () => {
  assert.ok(listSandboxPresets().includes('standing-wave-string'));
  assert.equal(getSandboxPreset('standing-wave-string')?.id, 'standing-wave-string');

  const custom = registerSandboxPreset('rc-lowpass-test', {
    title: 'RC Low-Pass Filter',
    defaultState: { rOhm: 1000, cF: 1e-6 },
    solve: ({ rOhm, cF }) => ({ cutoffHz: 1 / (2 * Math.PI * rOhm * cF) }),
  });
  assert.equal(custom.id, 'rc-lowpass-test');
  assert.ok(listSandboxPresets().includes('rc-lowpass-test'));
  const fetched = getSandboxPreset('rc-lowpass-test');
  assert.ok(Math.abs(fetched.solve({ rOhm: 1000, cF: 1e-6 }).cutoffHz - 159.154943) < 1e-4);

  assert.throws(() => registerSandboxPreset('', { solve: () => ({}) }), /non-empty/);
  assert.throws(() => registerSandboxPreset('bad-no-solve', {}), TypeError);
});

// ============================================================================
// 2. LS-I6 · scoreForensicsSubmission
// ============================================================================

test('scoreForensicsSubmission scores channels/exhibits deterministically', () => {
  const channels = [
    {
      id: 'c1',
      label: 'Load path',
      options: [
        { id: 'tension', label: 'Tension', right: true },
        { id: 'compression', label: 'Compression', right: false },
      ],
    },
    {
      id: 'c2',
      label: 'Support condition',
      correctId: 'pinned',
      options: [
        { id: 'pinned', label: 'Pinned joint' },
        { id: 'fixed', label: 'Fixed cantilever' },
      ],
    },
    {
      id: 'c3',
      label: 'Material',
      options: [
        { id: 'steel', label: 'Steel', right: true },
        { id: 'timber', label: 'Timber', right: false },
      ],
    },
    {
      id: 'c4',
      label: 'Failure mode',
      correctId: 'buckling',
      options: [
        { id: 'buckling', label: 'Buckling' },
        { id: 'shear', label: 'Shear' },
      ],
    },
  ];

  const perfect = scoreForensicsSubmission(
    { c1: 'tension', c2: 'pinned', c3: 'steel', c4: 'buckling' },
    channels
  );
  assert.equal(perfect.rightCount, 4);
  assert.equal(perfect.totalChannels, 4);
  assert.equal(perfect.answeredCount, 4);
  assert.equal(perfect.score, 100);
  assert.equal(perfect.passed, true);

  const partial = scoreForensicsSubmission(
    { c1: 'tension', c2: 'fixed', c3: 'steel' },
    channels
  );
  assert.equal(partial.rightCount, 2);
  assert.equal(partial.answeredCount, 3);
  assert.equal(partial.score, 50);
  assert.equal(partial.passed, false);
  assert.equal(partial.breakdown[1].isRight, false);
  assert.equal(partial.breakdown[1].correctId, 'pinned');
});

// ============================================================================
// 3. LS-I7 · scoreTimingCapture & computeScrubAndCrop
// ============================================================================

test('scoreTimingCapture grades peak window, near window, misses, and direction', () => {
  const exact = scoreTimingCapture(3.0, 3.0, 0.35);
  assert.equal(exact.deltaMs, 0);
  assert.equal(exact.score, 100);
  assert.equal(exact.tier, 'peak');
  assert.equal(exact.withinWindow, true);
  assert.equal(exact.passed, true);
  assert.equal(exact.direction, 'on-target');

  const edgeEarly = scoreTimingCapture(2.65, 3.0, 0.35);
  assert.equal(edgeEarly.withinWindow, true);
  assert.equal(edgeEarly.passed, true);
  assert.equal(edgeEarly.tier, 'peak');
  assert.equal(edgeEarly.score, 75);
  assert.equal(edgeEarly.direction, 'early');

  const nearLate = scoreTimingCapture(3.525, 3.0, 0.35);
  assert.equal(nearLate.withinWindow, false);
  assert.equal(nearLate.passed, false);
  assert.equal(nearLate.tier, 'near');
  assert.equal(nearLate.direction, 'late');
  assert.ok(nearLate.score >= 40 && nearLate.score <= 74);

  const farMiss = scoreTimingCapture(5.0, 3.0, 0.35);
  assert.equal(farMiss.tier, 'miss');
  assert.equal(farMiss.passed, false);
  assert.ok(farMiss.score < 40);

  assert.throws(() => scoreTimingCapture(NaN, 3.0, 0.35), TypeError);
});

test('computeScrubAndCrop decouples track scrub timestamp from central viewport crop', () => {
  const wide = computeScrubAndCrop(0.5, 1.0, { timeMinSec: 0, timeMaxSec: 6.0, sourceWidth: 1280, sourceHeight: 720 });
  assert.equal(wide.posNorm, 0.5);
  assert.equal(wide.videoTimeSec, 3.0);
  assert.equal(wide.cropXNorm, 0);
  assert.equal(wide.cropYNorm, 0);
  assert.equal(wide.cropWidthNorm, 1);
  assert.equal(wide.visibleAreaFraction, 1);
  assert.deepEqual(wide.sourceRect, { sx: 0, sy: 0, sw: 1280, sh: 720 });

  // Increasing zoom at same posNorm leaves videoTimeSec unchanged and centers crop symmetrically
  const zoomed = computeScrubAndCrop(0.5, 2.0, { timeMinSec: 0, timeMaxSec: 6.0, sourceWidth: 1280, sourceHeight: 720 });
  assert.equal(zoomed.videoTimeSec, 3.0);
  assert.equal(zoomed.cropWidthNorm, 0.5);
  assert.equal(zoomed.cropHeightNorm, 0.5);
  assert.equal(zoomed.cropXNorm, 0.25);
  assert.equal(zoomed.cropYNorm, 0.25);
  assert.equal(zoomed.visibleAreaFraction, 0.25);
  assert.deepEqual(zoomed.sourceRect, { sx: 320, sy: 180, sw: 640, sh: 360 });

  // Out-of-bounds clamping
  const clamped = computeScrubAndCrop(1.5, 0.2, { timeMinSec: 0.1, timeMaxSec: 5.1 });
  assert.equal(clamped.posNorm, 1);
  assert.equal(clamped.zoomFactor, 1);
  assert.ok(Math.abs(clamped.videoTimeSec - 5.1) < 1e-9);
});

// ============================================================================
// 4. LS-I8 · computeVectorError
// ============================================================================

test('computeVectorError computes exact L2, L1, L-inf, RMSE, and tolerance checks for arrays and objects', () => {
  const pyth = computeVectorError([3, 4], [0, 0], { tolerance: 5 });
  assert.equal(pyth.dimensions, 2);
  assert.deepEqual(pyth.deltas, [3, 4]);
  assert.equal(pyth.euclidean, 5);
  assert.equal(pyth.manhattan, 7);
  assert.equal(pyth.chebyshev, 4);
  assert.ok(Math.abs(pyth.rmse - Math.sqrt(12.5)) < 1e-9);
  assert.equal(pyth.passed, true);

  const objErr = computeVectorError(
    { a: 12, b: 18, c: 26 },
    { a: 10, b: 20, c: 25 },
    { tolerance: 2.5 }
  );
  assert.equal(objErr.dimensions, 3);
  assert.deepEqual(objErr.deltas, { a: 2, b: -2, c: 1 });
  assert.equal(objErr.euclidean, 3); // sqrt(4 + 4 + 1) = 3
  assert.equal(objErr.manhattan, 5);
  assert.equal(objErr.chebyshev, 2);
  assert.equal(objErr.passed, false);

  const zero = computeVectorError({ x: 5, y: -2 }, { x: 5, y: -2 }, { tolerance: 0 });
  assert.equal(zero.euclidean, 0);
  assert.equal(zero.passed, true);

  assert.throws(() => computeVectorError(null, [0]), TypeError);
});
