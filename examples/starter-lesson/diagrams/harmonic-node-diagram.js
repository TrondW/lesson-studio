/**
 * Acoustic Conservatory (`ACOU-101`) · ASME Interactive Harmonic Node Diagram
 *
 * Built on Lesson Studio's Archival Folio drafting engine (`diagrams/draft.js`,
 * `diagrams/controls.js`) and companion direct-manipulation system (`direct-manip.js`).
 *
 * Features:
 *   - Draggable brass fret/bridge `.ls-dm-handle` controlling active speaking length L (0.30–1.00 m)
 *   - Selectable harmonic mode n = 1..4 and string tension T = 36 / 64 / 100 N
 *   - Exact standing-wave physics: v = sqrt(T / mu), lambda_n = 2L / n, f_n = n * v / (2L)
 *   - Live DESIGN.md CSS-variable theming, >= 12px rendered text floor, zero label collisions
 *   - Full `setState(patch)` cue synchronization & `destroy()` lifecycle cleanup
 */

import { clamp } from '../../../packages/slide-kit/diagrams/draft.js';
import { mountDiagram } from '../../../packages/slide-kit/diagrams/controls.js';
import { injectDirectManipStyles } from '../../../packages/slide-kit/direct-manip.js';

const LINEAR_DENSITY_KG_PER_M = 0.001; // 1.0 g/m reference steel concert string
const MIN_LENGTH_M = 0.30;
const MAX_LENGTH_M = 1.00;
const VIEW_W = 720;
const VIEW_H = 460;
const NUT_X = 76;
const MAX_SPAN_PX = 500; // 1.00 m = 500 px
const STRING_Y = 202;
const AMP_PX = 46;

/**
 * Pure acoustic solver for a taut string fixed at both ends.
 */
export function solveHarmonicString({
  lengthM = 0.65,
  harmonic = 2,
  tensionN = 64,
  mu = LINEAR_DENSITY_KG_PER_M,
} = {}) {
  const L = clamp(Number(lengthM) || 0.65, MIN_LENGTH_M, MAX_LENGTH_M);
  const n = clamp(Math.round(Number(harmonic) || 1), 1, 4);
  const T = clamp(Number(tensionN) || 64, 16, 200);
  const density = Math.max(0.0002, Number(mu) || LINEAR_DENSITY_KG_PER_M);

  const waveSpeedMs = Math.sqrt(T / density);
  const fundamentalHz = waveSpeedMs / (2 * L);
  const frequencyHz = n * fundamentalHz;
  const wavelengthM = (2 * L) / n;
  const loopSpanM = L / n;

  const nodesM = [];
  for (let k = 0; k <= n; k += 1) {
    nodesM.push((k / n) * L);
  }
  const antinodesM = [];
  for (let k = 0; k < n; k += 1) {
    antinodesM.push(((2 * k + 1) / (2 * n)) * L);
  }

  return {
    lengthM: L,
    harmonic: n,
    tensionN: T,
    mu: density,
    waveSpeedMs,
    fundamentalHz,
    frequencyHz,
    wavelengthM,
    loopSpanM,
    nodesM,
    antinodesM,
  };
}

const SUBSCRIPT_DIGITS = {
  0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄',
  5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉',
};

function sub(n) {
  return String(n ?? '').replace(/[0-9]/g, (ch) => SUBSCRIPT_DIGITS[ch] || ch);
}

function fmtLoopM(v) {
  const fixed3 = Number(v).toFixed(3);
  return fixed3.endsWith('0') ? Number(v).toFixed(2) : fixed3;
}

function buildWavePath(nutX, spanPx, midY, ampPx, harmonic, sign = 1, samples = 140) {
  const pts = [];
  for (let i = 0; i <= samples; i += 1) {
    const frac = i / samples;
    const x = nutX + frac * spanPx;
    const y = midY - sign * ampPx * Math.sin(harmonic * Math.PI * frac);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `M${pts.join(' L')}`;
}

function buildEnvelopeFill(nutX, spanPx, midY, ampPx, harmonic, samples = 120) {
  const top = [];
  const bot = [];
  for (let i = 0; i <= samples; i += 1) {
    const frac = i / samples;
    const x = nutX + frac * spanPx;
    const env = Math.abs(Math.sin(harmonic * Math.PI * frac)) * ampPx;
    top.push(`${x.toFixed(1)},${(midY - env).toFixed(1)}`);
    bot.push(`${x.toFixed(1)},${(midY + env).toFixed(1)}`);
  }
  return `M${top.join(' L')} L${bot.reverse().join(' L')} Z`;
}

export const HARMONIC_NODE_DIAGRAM = {
  id: 'harmonic-node',
  family: 'LS-D1',
  familyName: 'Standing-Wave Monochord Bench',
  width: VIEW_W,
  height: VIEW_H,
  dragHint: 'Drag brass bridge left or right to change active string length L',
  onPlateKeys: ['lengthM'],
  defaults: {
    lengthM: 0.65,
    harmonic: 2,
    tensionN: 64,
  },
  controls: [
    {
      key: 'lengthM',
      type: 'slider',
      label: 'Active length L',
      min: MIN_LENGTH_M,
      max: MAX_LENGTH_M,
      step: 0.01,
      unit: 'm',
      format: (v) => `${Number(v).toFixed(2)} m`,
    },
    {
      key: 'harmonic',
      type: 'chips',
      label: 'Harmonic mode n',
      options: [
        { value: 1, label: 'n = 1 (f₁)' },
        { value: 2, label: 'n = 2 (2f₁)' },
        { value: 3, label: 'n = 3 (3f₁)' },
        { value: 4, label: 'n = 4 (4f₁)' },
      ],
    },
    {
      key: 'tensionN',
      type: 'chips',
      label: 'String tension T',
      options: [
        { value: 36, label: '36 N' },
        { value: 64, label: '64 N' },
        { value: 100, label: '100 N' },
      ],
    },
  ],
  tex: (st) => {
    const s = solveHarmonicString(st);
    return `f_${s.harmonic} = \\frac{${s.harmonic}}{2(${s.lengthM.toFixed(2)}\\text{ m})}\\sqrt{\\frac{${s.tensionN}\\text{ N}}{0.001\\text{ kg/m}}} = ${s.frequencyHz.toFixed(1)}\\text{ Hz}`;
  },
  where: [
    ['f_n', 'frequency of the n-th harmonic standing wave, in hertz (Hz)'],
    ['L', 'active speaking length between nut and movable bridge, in meters (m)'],
    ['T', 'axial tension load pulling the string taut, in newtons (N)'],
    ['\\mu', 'linear mass density of the string, 0.001 kg/m'],
  ],
  onDrag(id, pt, state) {
    if (id !== 'length') return false;
    const rawL = (pt.x - NUT_X) / MAX_SPAN_PX;
    const nextL = Math.round(clamp(rawL, MIN_LENGTH_M, MAX_LENGTH_M) * 100) / 100;
    if (Math.abs(nextL - Number(state.lengthM)) < 0.004) return false;
    state.lengthM = nextL;
    return true;
  },
  onKey(id, key, state) {
    if (id !== 'length') return false;
    const cur = Number(state.lengthM) || 0.65;
    let next = cur;
    if (key === 'ArrowRight' || key === 'ArrowUp') next = cur + 0.02;
    else if (key === 'ArrowLeft' || key === 'ArrowDown') next = cur - 0.02;
    else if (key === 'PageUp') next = cur + 0.10;
    else if (key === 'PageDown') next = cur - 0.10;
    else if (key === 'Home') next = MIN_LENGTH_M;
    else if (key === 'End') next = MAX_LENGTH_M;
    else return false;
    next = Math.round(clamp(next, MIN_LENGTH_M, MAX_LENGTH_M) * 100) / 100;
    if (next === cur) return false;
    state.lengthM = next;
    return true;
  },
  render(d, state, { activeDrag }) {
    const T = d.T;
    const solved = solveHarmonicString(state);
    const spanPx = solved.lengthM * MAX_SPAN_PX;
    const bridgeX = NUT_X + spanPx;
    const benchTopY = 282;
    const benchH = 36;
    const mono = 'var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace)';
    const sans = 'var(--ls-font-display, "Archivo", system-ui, sans-serif)';
    const halo = `stroke="${T.bg}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"`;

    // Ruler ticks along the soundboard rail (0.00 m to 1.00 m every 0.05 m)
    let railTicks = '';
    for (let cm = 0; cm <= 100; cm += 5) {
      const tx = NUT_X + (cm / 100) * MAX_SPAN_PX;
      const major = cm % 10 === 0;
      railTicks += `<line x1="${tx.toFixed(1)}" y1="${benchTopY}" x2="${tx.toFixed(1)}" y2="${benchTopY + (major ? 10 : 6)}" stroke="${T.ink}" stroke-width="${major ? 1.1 : 0.7}" opacity="0.72"/>`;
      if (cm % 20 === 0) {
        railTicks += `<text x="${tx.toFixed(1)}" y="${benchTopY + 27}" text-anchor="middle" font-family="${mono}" font-size="13" font-weight="600" fill="${T.ink}">${(cm / 100).toFixed(1)} m</text>`;
      }
    }

    // Stationary node markers along the active span (generous >= 12 px clearance at nut & bridge)
    const nodeMarkers = solved.nodesM.map((nm, idx) => {
      const nx = NUT_X + nm * MAX_SPAN_PX;
      const isStart = idx === 0;
      const isEnd = idx === solved.harmonic;
      const isEndpoint = isStart || isEnd;
      const lblX = isStart ? nx - 16 : isEnd ? nx + 16 : nx;
      const lblY = isEndpoint ? STRING_Y - 22 : STRING_Y + AMP_PX + 24;
      const anchor = isStart ? 'end' : isEnd ? 'start' : 'middle';
      return `
        <line x1="${nx.toFixed(1)}" y1="${STRING_Y - AMP_PX - 8}" x2="${nx.toFixed(1)}" y2="${STRING_Y + AMP_PX + 8}" stroke="${T.inkSoft}" stroke-width="0.9" stroke-dasharray="4 3" opacity="0.58"/>
        <circle cx="${nx.toFixed(1)}" cy="${STRING_Y}" r="${isEndpoint ? 5.0 : 5.6}" fill="${isEndpoint ? T.bg : T.bg}" stroke="${T.alert}" stroke-width="2.2"/>
        ${isEndpoint ? `<circle cx="${nx.toFixed(1)}" cy="${STRING_Y}" r="2.0" fill="${T.alert}"/>` : ''}
        <text x="${lblX.toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="${anchor}" font-family="${mono}" font-size="13" font-weight="700" fill="${T.alert}" ${halo}>N${sub(idx)}</text>
      `;
    }).join('');

    // Antinode peak amplitude ticks
    const antinodeMarkers = solved.antinodesM.map((am, idx) => {
      const ax = NUT_X + am * MAX_SPAN_PX;
      const sign = idx % 2 === 0 ? -1 : 1;
      const peakY = STRING_Y + sign * AMP_PX;
      return `
        <line x1="${ax.toFixed(1)}" y1="${STRING_Y}" x2="${ax.toFixed(1)}" y2="${peakY}" stroke="${T.secondary}" stroke-width="1.2" stroke-dasharray="2.5 2.5" opacity="0.78"/>
        <circle cx="${ax.toFixed(1)}" cy="${peakY}" r="3.8" fill="${T.secondary}"/>
      `;
    }).join('');

    const envPath = buildEnvelopeFill(NUT_X, spanPx, STRING_Y, AMP_PX, solved.harmonic);
    const wavePos = buildWavePath(NUT_X, spanPx, STRING_Y, AMP_PX, solved.harmonic, 1);
    const waveNeg = buildWavePath(NUT_X, spanPx, STRING_Y, AMP_PX, solved.harmonic, -1);

    const firstNodeX = NUT_X + (spanPx / solved.harmonic);
    const hSub = sub(solved.harmonic);

    // Pulley & tension weight on right end
    const pulleyX = 636;
    const pulleyY = STRING_Y + 12;
    const weightTopY = pulleyY + 34 + ((solved.tensionN - 36) / 64) * 26;

    // Telemetry strip inside the folio below the top rule
    const telemetry = `
      <g font-family="${mono}" font-size="13" font-weight="700">
        <text x="36" y="77" fill="${T.accentText}">L = ${solved.lengthM.toFixed(2)} m</text>
        <text x="166" y="77" fill="${T.secondary}">λ${hSub} = ${solved.wavelengthM.toFixed(2)} m</text>
        <text x="306" y="77" fill="${T.ink}">v = ${solved.waveSpeedMs.toFixed(1)} m/s</text>
        <text x="454" y="77" fill="${T.inkSoft}">f₁ = ${solved.fundamentalHz.toFixed(1)} Hz</text>
        <text x="${VIEW_W - 36}" y="77" text-anchor="end" fill="${T.alert}">f${hSub} = ${solved.frequencyHz.toFixed(1)} Hz</text>
      </g>
      <line x1="24" y1="88" x2="${VIEW_W - 24}" y2="88" stroke="${T.ink}" stroke-width="0.65" opacity="0.34"/>
    `;

    const inner = `
      ${telemetry}

      <!-- Soundboard hardwood bench -->
      <rect x="${NUT_X - 24}" y="${benchTopY}" width="${MAX_SPAN_PX + 72}" height="${benchH}" fill="${T.woodFill}" stroke="${T.ink}" stroke-width="1.35"/>
      <rect x="${NUT_X - 24}" y="${benchTopY}" width="${MAX_SPAN_PX + 72}" height="${benchH}" fill="url(#${d.id}-hatch-wood)" opacity="0.52"/>
      ${railTicks}

      <!-- Fixed nut support on left -->
      <polygon points="${NUT_X - 12},${benchTopY} ${NUT_X + 12},${benchTopY} ${NUT_X},${STRING_Y + 4}" fill="${T.metalFill}" stroke="${T.ink}" stroke-width="1.35"/>
      <rect x="${NUT_X - 15}" y="${benchTopY - 7}" width="30" height="7" fill="${T.ink}" opacity="0.88"/>

      <!-- Inactive tail string passing over movable bridge to tension pulley -->
      <line x1="${bridgeX.toFixed(1)}" y1="${STRING_Y}" x2="${pulleyX}" y2="${STRING_Y}" stroke="${T.inkSoft}" stroke-width="1.5" stroke-dasharray="5 3" opacity="0.72"/>
      <circle cx="${pulleyX}" cy="${pulleyY}" r="12" fill="${T.metalFill}" stroke="${T.ink}" stroke-width="1.35"/>
      <circle cx="${pulleyX}" cy="${pulleyY}" r="3.2" fill="${T.ink}"/>
      <line x1="${pulleyX + 12}" y1="${pulleyY}" x2="${pulleyX + 12}" y2="${weightTopY}" stroke="${T.ink}" stroke-width="1.35"/>
      <rect x="${pulleyX - 10}" y="${weightTopY}" width="46" height="32" rx="2" fill="${T.metalFill}" stroke="${T.ink}" stroke-width="1.35"/>
      <text x="${pulleyX + 13}" y="${weightTopY + 21}" text-anchor="middle" font-family="${mono}" font-size="13" font-weight="700" fill="${T.ink}">${solved.tensionN} N</text>

      <!-- Equilibrium axis & standing-wave displacement envelope -->
      <line x1="${NUT_X}" y1="${STRING_Y}" x2="${bridgeX.toFixed(1)}" y2="${STRING_Y}" stroke="${T.inkSoft}" stroke-width="1.0" stroke-dasharray="8 3 1.5 3" opacity="0.75"/>
      <path d="${envPath}" fill="${T.secondaryWash}"/>
      <path d="${waveNeg}" fill="none" stroke="${T.secondary}" stroke-width="1.8" stroke-dasharray="6 4" opacity="0.78"/>
      <path d="${wavePos}" fill="none" stroke="${T.secondary}" stroke-width="2.6" stroke-linecap="round"/>

      ${antinodeMarkers}
      ${nodeMarkers}

      <!-- Movable machined brass bridge -->
      <polygon points="${(bridgeX - 11).toFixed(1)},${benchTopY} ${(bridgeX + 11).toFixed(1)},${benchTopY} ${bridgeX.toFixed(1)},${STRING_Y + 4}" fill="${T.accentWash}" stroke="${T.accent}" stroke-width="1.7"/>
      <line x1="${bridgeX.toFixed(1)}" y1="${STRING_Y + 4}" x2="${bridgeX.toFixed(1)}" y2="${benchTopY}" stroke="${T.accent}" stroke-width="1.3"/>

      <!-- ASME horizontal dimension lines for active span L and single loop lambda/2 -->
      ${d.dimH(NUT_X, bridgeX, 114, STRING_Y - AMP_PX, STRING_Y - AMP_PX, `Active length L = ${solved.lengthM.toFixed(2)} m`, T.accentText, 13)}
      ${solved.harmonic > 1
        ? d.dimH(NUT_X, firstNodeX, 140, STRING_Y - AMP_PX, STRING_Y - AMP_PX, `λ${hSub}/2 = ${fmtLoopM(solved.loopSpanM)} m`, T.secondary, 13)
        : ''}

      <!-- Click-to-scrub bridge track + companion direct-manipulation handle (tooltip placed cleanly below ruler rail) -->
      ${d.dragTrack('length', NUT_X + MIN_LENGTH_M * MAX_SPAN_PX, benchTopY - 22, (MAX_LENGTH_M - MIN_LENGTH_M) * MAX_SPAN_PX, 58, 'x')}
      ${d.dragHandle(
        'length',
        bridgeX,
        benchTopY - 1,
        'x',
        `Bridge L = ${solved.lengthM.toFixed(2)} m`,
        T.accent,
        activeDrag,
        {
          label: 'Movable acoustic bridge (active string length L)',
          min: MIN_LENGTH_M,
          max: MAX_LENGTH_M,
          now: solved.lengthM,
          valueText: `${solved.lengthM.toFixed(2)} meters, fundamental ${solved.fundamentalHz.toFixed(1)} hertz`,
          tipY: 58,
          alwaysShowTip: activeDrag === 'length',
        }
      )}

      <!-- Precision scale bar & mode summary -->
      ${d.scaleBar(36, 384, 180, 'MONOCHORD SCALE', ['0', '0.18 m', '0.36 m'])}
      <text x="${VIEW_W - 36}" y="394" text-anchor="end" font-family="${sans}" font-size="13.5" font-weight="600" fill="${T.inkSoft}">
        Mode n = ${solved.harmonic} · ${solved.harmonic + 1} nodes · ${solved.harmonic} antinode${solved.harmonic === 1 ? '' : 's'}
      </text>
    `;

    return {
      svg: d.folio(inner, {
        plateTitle: `MONOCHORD · MODE n = ${solved.harmonic}`,
        statusText: `f${hSub} = ${solved.frequencyHz.toFixed(1)} Hz · λ${hSub} = ${solved.wavelengthM.toFixed(2)} m`,
        ariaLabel: `Interactive monochord diagram showing harmonic ${solved.harmonic} on a ${solved.lengthM.toFixed(2)} meter string at ${solved.tensionN} newtons tension, vibrating at ${solved.frequencyHz.toFixed(1)} hertz.`,
        interactive: true,
      }),
      geom: { nutX: NUT_X, maxSpanPx: MAX_SPAN_PX, bridgeX },
    };
  },
};

/**
 * Mount the interactive Harmonic Node Diagram inside `container`.
 * Returns `{ el, getState, setState, setTheme, redraw, destroy }`.
 */
export function mountHarmonicNodeDiagram(container, opts = {}) {
  injectDirectManipStyles();
  return mountDiagram(container, HARMONIC_NODE_DIAGRAM, {
    theme: 'rag',
    showRebate: false,
    showControls: true,
    dedupeControls: true,
    showFormula: false,
    ...opts,
  });
}

export default HARMONIC_NODE_DIAGRAM;
