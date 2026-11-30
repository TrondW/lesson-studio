/**
 * Lesson Studio · Generic Scientific Charts & Quantitative Plots Kit (charts-kit.js)
 *
 * Implements MATH_CHARTS_GUIDE.md (`LS-CH1`–`LS-CH6`) directly on top of `engraving-kit.js`:
 *   - 4-tier ruling-pen strokes & open L-frame axes (`chartAxes`)
 *   - 3-channel WCAG 1.4.1 series encoding: color + dash + geometric marker (`chartSeriesTokens`, `chartMarker`)
 *   - Driven dynamically by `--ls-*` tokens via `pal(mode)`
 *   - Pluggable renderer registry (`registerChartRenderer`, `getChartRenderer`)
 *   - Collapsible semantic `<details><table class="ls-table">` data fallback & Linear/Log₂ scale toggle
 *   - Explicit `{ el, setState, getState, destroy }` lifecycle handle
 */

import { pal, engravingSvg, engText, engLine } from './engraving-kit.js';

const SERIF = "var(--ls-font-body, 'Literata', Charter, Georgia, serif)";
let chartUid = 0;

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

const lerp = (v, min, max, a, b) => {
  if (max === min) return (a + b) / 2;
  return a + ((v - min) / (max - min)) * (b - a);
};

/** Format a signed number using true typographic Unicode minus (−, U+2212). */
export function fmtSigned(n, digits = 1, { showPlusOnZero = false } = {}) {
  const abs = Math.abs(Number(n) || 0);
  const txt = abs.toFixed(digits);
  if (Number(txt) === 0) return showPlusOnZero ? `+${txt}` : txt;
  return n < 0 ? `\u2212${txt}` : `+${txt}`;
}

/**
 * Canonical 4-slot accessible series grammar (WCAG 1.4.1):
 * Always encodes hue + stroke-dash pattern + geometric marker shape + ruling-pen stroke width.
 */
export function chartSeriesTokens(mode = 'vellum', el = null) {
  const P = pal(mode, el);
  return [
    { key: 's1', color: P.accent, textColor: P.accentText, dash: '', shape: 'circle', glyph: '●', width: 2.0 },
    { key: 's2', color: P.secondary, textColor: P.secondary, dash: '7 3.5', shape: 'square', glyph: '■', width: 1.45 },
    { key: 's3', color: P.tertiary, textColor: P.tertiary, dash: '2.5 2.5', shape: 'diamond', glyph: '◆', width: 1.45 },
    { key: 's4', color: P.alert, textColor: P.alert, dash: '9 3 1.5 3', shape: 'triangle', glyph: '▲', width: 1.45 },
  ];
}

/** Render a crisp geometric data marker (never relies on color alone). */
export function chartMarker(x, y, shape, color, mode = 'vellum', r = 4.2, hollow = false, el = null) {
  const P = pal(mode, el);
  const fill = hollow ? P.bgInner : color;
  const stroke = hollow ? color : P.bgInner;
  const sw = hollow ? 1.6 : 1.1;
  if (shape === 'square') {
    const s = r * 1.68;
    return `<rect x="${(x - s / 2).toFixed(1)}" y="${(y - s / 2).toFixed(1)}" width="${s.toFixed(1)}" height="${s.toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
  }
  if (shape === 'diamond') {
    const d = r * 1.25;
    return `<polygon points="${x.toFixed(1)},${(y - d).toFixed(1)} ${(x + d).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${(y + d).toFixed(1)} ${(x - d).toFixed(1)},${y.toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
  }
  if (shape === 'triangle') {
    const d = r * 1.3;
    return `<polygon points="${x.toFixed(1)},${(y - d).toFixed(1)} ${(x + d).toFixed(1)},${(y + d * 0.85).toFixed(1)} ${(x - d).toFixed(1)},${(y + d * 0.85).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
  }
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

/** Shared open L-frame engraved axes with 4-tier stroke discipline and italic serif axis titles. */
export function chartAxes(plot, {
  xTicks = [],
  yTicks = [],
  xLabel = '',
  yLabel = '',
  mode = 'vellum',
  showGridX = true,
  showGridY = true,
  yBreak = null,
  el = null,
} = {}) {
  const P = pal(mode, el);
  const { x0, y0, x1, y1 } = plot;
  let out = '';

  if (showGridY) {
    for (const tk of yTicks) {
      out += engLine(x0, tk.pos, x1, tk.pos, mode, { c: P.gridMajor, w: tk.major ? 0.8 : 0.55, d: tk.dashed ? '3 3' : '', el });
      out += engLine(x0 - 5, tk.pos, x0, tk.pos, mode, { c: P.ink2, w: 0.8, el });
      out += engText(x0 - 11, tk.pos + 3.5, tk.label, mode, { c: P.ink2, a: 'end', size: 11, sans: false, el });
    }
  }
  if (showGridX) {
    for (const tk of xTicks) {
      out += engLine(tk.pos, y0, tk.pos, y1, mode, { c: P.gridMajor, w: tk.major ? 0.8 : 0.55, d: tk.dashed ? '3 3' : '', el });
      out += engLine(tk.pos, y1, tk.pos, y1 + 5, mode, { c: P.ink2, w: 0.8, el });
      out += engText(tk.pos, y1 + 22, tk.label, mode, { c: P.ink2, a: 'middle', size: 11, sans: false, el });
    }
  }

  out += engLine(x0, y0, x0, y1, mode, { c: P.ink, w: 1.4, el });
  out += engLine(x0, y1, x1, y1, mode, { c: P.ink, w: 1.4, el });

  if (yBreak != null) {
    const by = Number(yBreak);
    out += `<rect x="${(x0 - 3).toFixed(1)}" y="${(by - 3.5).toFixed(1)}" width="6" height="7" fill="${P.bg}"/>`;
    out += `<path d="M${(x0 - 5).toFixed(1)},${(by + 5).toFixed(1)} L${(x0 + 5).toFixed(1)},${(by - 1).toFixed(1)} M${(x0 - 5).toFixed(1)},${(by + 1).toFixed(1)} L${(x0 + 5).toFixed(1)},${(by - 5).toFixed(1)}" fill="none" stroke="${P.ink}" stroke-width="1.2" stroke-linecap="round"/>`;
  }

  if (xLabel) {
    out += engText(x0, y1 + 42, xLabel, mode, { c: P.ink, a: 'start', size: 11.5, italic: true, sans: false, w: 500, el });
  }
  if (yLabel) {
    const my = (y0 + y1) / 2;
    const yOff = showGridY && yTicks.length ? 48 : 26;
    out += `<text x="${x0 - yOff}" y="${my}" fill="${P.ink}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="11.5" font-weight="500" transform="rotate(-90 ${x0 - yOff} ${my})">${esc(yLabel)}</text>`;
  }
  return out;
}

// ── LS-CH1: Continuous Function & Operating-Point Curve ──
export function renderFunctionChart({
  fn = (x) => 100 / (x * x),
  xMin = 0.5,
  xMax = 4.0,
  xValue = 2.0,
  xUnit = 'm',
  yUnit = '%',
  xLabel = 'Distance d (m)',
  yLabel = 'Relative intensity (%)',
  logYLabel = 'Log\u2082 relative level (doublings)',
  scale = 'linear', // 'linear' | 'log2'
  xTickValues = null,
  yMax = null,
  referenceBand = null, // { from, to, topLabel, subLabel }
  plateNo = 'CHART I · CONTINUOUS FUNCTION',
  figRef = 'Fig. C1. Function Curve & Operating Point',
  mode = 'vellum',
  el = null,
} = {}) {
  const id = `lsch1-${++chartUid}`;
  const P = pal(mode, el);
  const W = 820;
  const H = 346;
  const plot = { x0: 80, y0: 54, x1: 774, y1: 262 };
  const isLog = scale === 'log2' || scale === 'log';

  const samples = [];
  for (let i = 0; i <= 140; i++) {
    const x = xMin + (i / 140) * (xMax - xMin);
    const y = Number(fn(x));
    samples.push({ x, y: Number.isFinite(y) ? y : 0 });
  }
  const refVal = Math.max(1e-6, Number(fn(1)) || samples[0].y || 1);
  const log2Of = (val) => Math.log2(Math.max(1e-6, val) / refVal);

  const rawMaxY = yMax != null ? Number(yMax) : Math.max(...samples.map((s) => s.y)) * 1.05;
  const rawMinY = Math.min(0, ...samples.map((s) => s.y));
  const logVals = samples.map((s) => log2Of(s.y));
  const logMin = Math.floor(Math.min(...logVals)) - 0.3;
  const logMax = Math.ceil(Math.max(...logVals)) + 0.3;

  const xOf = (x) => lerp(x, xMin, xMax, plot.x0, plot.x1);
  const yOf = (y) => (isLog
    ? lerp(log2Of(y), logMin, logMax, plot.y1, plot.y0)
    : lerp(Math.min(rawMaxY, y), rawMinY, rawMaxY, plot.y1, plot.y0));

  const xs = Array.isArray(xTickValues) && xTickValues.length
    ? xTickValues
    : Array.from({ length: 6 }, (_, i) => Number((xMin + (i / 5) * (xMax - xMin)).toFixed(2)));
  const xTicks = xs.map((v, i) => ({
    pos: xOf(v),
    label: `${v}${xUnit ? ` ${xUnit}` : ''}`,
    major: i === 0 || i === xs.length - 1,
  }));

  const yTicks = isLog
    ? Array.from({ length: Math.min(9, Math.ceil(logMax) - Math.floor(logMin) + 1) }, (_, i) => {
      const lv = Math.floor(logMin) + i;
      return { pos: lerp(lv, logMin, logMax, plot.y1, plot.y0), label: `${fmtSigned(lv, 0)}`, major: lv === 0 };
    })
    : Array.from({ length: 5 }, (_, i) => {
      const val = rawMinY + (i / 4) * (rawMaxY - rawMinY);
      return {
        pos: lerp(val, rawMinY, rawMaxY, plot.y1, plot.y0),
        label: `${Math.round(val)}${yUnit ? ` ${yUnit}` : ''}`,
        major: i === 2 || i === 4,
      };
    });

  const pts = samples.map((s) => `${xOf(s.x).toFixed(1)},${yOf(s.y).toFixed(1)}`);
  const areaD = `M${xOf(xMin).toFixed(1)},${plot.y1} L${pts.join(' L')} L${xOf(xMax).toFixed(1)},${plot.y1} Z`;
  const curveD = `M${pts.join(' L')}`;

  let bandMarkup = '';
  if (referenceBand) {
    const b1 = xOf(referenceBand.from);
    const b2 = xOf(referenceBand.to);
    bandMarkup = `
      <rect x="${b1.toFixed(1)}" y="${plot.y0}" width="${Math.max(2, b2 - b1).toFixed(1)}" height="${plot.y1 - plot.y0}" fill="${P.secondaryWash}" fill-opacity="0.1"/>
      ${engLine(b1, plot.y0, b1, plot.y1, mode, { c: P.secondary, w: 0.8, d: '3 3', o: 0.7, el })}
      ${engLine(b2, plot.y0, b2, plot.y1, mode, { c: P.secondary, w: 0.8, d: '3 3', o: 0.7, el })}
      ${referenceBand.topLabel ? engText((b1 + b2) / 2, plot.y0 + 18, referenceBand.topLabel, mode, { c: P.secondary, size: 11, italic: true, el }) : ''}
      ${referenceBand.subLabel ? engText((b1 + b2) / 2, plot.y0 + 34, referenceBand.subLabel, mode, { c: P.secondary, size: 11, italic: true, el }) : ''}
    `;
  }

  const clampedX = Math.max(xMin, Math.min(xMax, Number(xValue)));
  const opYVal = Number(fn(clampedX));
  const ox = xOf(clampedX);
  const oy = yOf(opYVal);
  const calloutAnchor = ox > 560 ? 'end' : 'start';
  const calloutDx = ox > 560 ? -14 : 14;
  const calloutY = Math.max(plot.y0 + 30, Math.min(plot.y1 - 22, oy - 12));
  const opLabel = isLog
    ? `x = ${clampedX.toFixed(2)}${xUnit ? ` ${xUnit}` : ''} · log\u2082 = ${fmtSigned(log2Of(opYVal), 2)}`
    : `x = ${clampedX.toFixed(2)}${xUnit ? ` ${xUnit}` : ''} · y = ${opYVal >= 10 ? opYVal.toFixed(0) : opYVal.toFixed(2)}${yUnit ? ` ${yUnit}` : ''}`;

  const inner = `
    ${chartAxes(plot, { xTicks, yTicks, xLabel, yLabel: isLog ? logYLabel : yLabel, mode, el })}
    ${bandMarkup}
    <path d="${areaD}" fill="url(#${id}-wash-accent)" opacity="0.55"/>
    <path d="${curveD}" fill="none" stroke="${P.accent}" stroke-width="2.0" filter="url(#${id}-pen)"/>
    ${engLine(plot.x0, oy, ox, oy, mode, { c: P.alert, w: 0.8, d: '4 3', el })}
    ${engLine(ox, oy, ox, plot.y1, mode, { c: P.alert, w: 0.8, d: '4 3', el })}
    <circle cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="9" fill="none" stroke="${P.alert}" stroke-width="0.8" stroke-dasharray="2 2"/>
    ${chartMarker(ox, oy, 'circle', P.alert, mode, 4.8, false, el)}
    ${engText(ox + calloutDx, calloutY, opLabel, mode, { c: P.alert, a: calloutAnchor, size: 11.5, italic: true, w: 600, el })}
  `;

  return {
    svg: engravingSvg(id, W, H, inner, {
      mode,
      plateNo,
      figRef: `${figRef} · ${isLog ? 'Log\u2082' : 'Linear'}`,
      ariaLabel: `${plateNo}. ${opLabel}`,
      el,
    }),
    allowScaleToggle: true,
    summary: { x: clampedX, y: opYVal, log2: log2Of(opYVal) },
    headers: [xLabel || 'Input', yLabel || 'Value', 'Log\u2082 ratio'],
    rows: xs.map((xv) => {
      const yv = Number(fn(xv));
      return [`${xv}${xUnit ? ` ${xUnit}` : ''}`, `${yv >= 10 ? yv.toFixed(1) : yv.toFixed(2)}${yUnit ? ` ${yUnit}` : ''}`, fmtSigned(log2Of(yv), 2)];
    }),
  };
}

// ── LS-CH2: Multi-Series Comparison Plot (3-Channel WCAG 1.4.1 Encoding) ──
export function renderMultiSeriesChart({
  series = null,
  xMin = 0,
  xMax = 10,
  yMin = 0,
  yMax = 1.0,
  xLabel = 'Input parameter x',
  yLabel = 'Normalized response',
  focusSeries = 'all',
  plateNo = 'CHART II · MULTI-SERIES COMPARISON',
  figRef = 'Fig. C2. Comparative Response Curves',
  mode = 'vellum',
  el = null,
} = {}) {
  const id = `lsch2-${++chartUid}`;
  const P = pal(mode, el);
  const S = chartSeriesTokens(mode, el);
  const W = 820;
  const H = 350;
  const plot = { x0: 78, y0: 54, x1: 642, y1: 266 };

  const defaultSeries = [
    { id: 'a', label: 'Baseline (k = 0.7)', fn: (x) => 1 / (1 + Math.exp(-0.7 * (x - 5))) },
    { id: 'b', label: 'High Gain (k = 1.1)', fn: (x) => 1 / (1 + Math.exp(-1.1 * (x - 4.6))) },
    { id: 'c', label: 'Damped (k = 0.45)', fn: (x) => 0.82 / (1 + Math.exp(-0.45 * (x - 5.4))) },
  ];
  const list = (Array.isArray(series) && series.length ? series : defaultSeries).slice(0, 4).map((s, i) => ({
    ...s,
    id: s.id || `s${i + 1}`,
    style: S[i % S.length],
  }));

  const xOf = (x) => lerp(x, xMin, xMax, plot.x0, plot.x1);
  const yOf = (y) => lerp(y, yMin, yMax, plot.y1, plot.y0);

  const xTicks = Array.from({ length: 6 }, (_, i) => {
    const xv = xMin + (i / 5) * (xMax - xMin);
    return { pos: xOf(xv), label: Number(xv.toFixed(1)), major: i === 0 || i === 5 };
  });
  const yTicks = Array.from({ length: 5 }, (_, i) => {
    const yv = yMin + (i / 4) * (yMax - yMin);
    return { pos: yOf(yv), label: yv.toFixed(2), major: i === 2 || i === 4 };
  });

  const endLabels = list.map((s) => ({ s, y: yOf(s.fn(xMax)) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < endLabels.length; i++) {
    if (endLabels[i].y - endLabels[i - 1].y < 24) endLabels[i].y = endLabels[i - 1].y + 24;
  }

  let curves = '';
  for (const item of endLabels) {
    const s = item.s;
    const active = focusSeries === 'all' || focusSeries === s.id;
    const opacity = active ? 1 : 0.22;
    const pts = [];
    for (let i = 0; i <= 100; i++) {
      const xv = xMin + (i / 100) * (xMax - xMin);
      pts.push(`${xOf(xv).toFixed(1)},${yOf(s.fn(xv)).toFixed(1)}`);
    }
    const markXs = [0.15, 0.35, 0.55, 0.75, 0.92].map((u) => xMin + u * (xMax - xMin));
    const marks = markXs.map((xv) => chartMarker(xOf(xv), yOf(s.fn(xv)), s.style.shape, s.style.color, mode, 4.0, false, el)).join('');
    const yEnd = yOf(s.fn(xMax));
    const sw = focusSeries === s.id ? 2.2 : s.style.width;

    curves += `<g opacity="${opacity}">
      <path d="M${pts.join(' L')}" fill="none" stroke="${s.style.color}" stroke-width="${sw}" ${s.style.dash ? `stroke-dasharray="${s.style.dash}"` : ''} stroke-linecap="round"/>
      ${marks}
      ${engLine(plot.x1 + 2, yEnd, plot.x1 + 14, item.y, mode, { c: s.style.color, w: 0.8, el })}
      ${chartMarker(plot.x1 + 20, item.y, s.style.shape, s.style.color, mode, 3.8, false, el)}
      ${engText(plot.x1 + 29, item.y + 4, esc(s.label), mode, { c: s.style.textColor, a: 'start', size: 11.2, italic: true, w: 600, el })}
    </g>`;
  }

  const inner = `
    ${chartAxes(plot, { xTicks, yTicks, xLabel, yLabel, mode, el })}
    ${curves}
  `;

  const sampleXs = [0.2, 0.4, 0.6, 0.8, 1.0].map((u) => Number((xMin + u * (xMax - xMin)).toFixed(1)));
  return {
    svg: engravingSvg(id, W, H, inner, {
      mode,
      plateNo,
      figRef,
      ariaLabel: `${plateNo} comparing ${list.map((s) => s.label).join(', ')}.`,
      el,
    }),
    seriesChoices: list.map((s) => ({ id: s.id, label: `${s.style.glyph} ${s.label}` })),
    headers: [xLabel, ...list.map((s) => s.label)],
    rows: sampleXs.map((xv) => [String(xv), ...list.map((s) => s.fn(xv).toFixed(3))]),
  };
}

// ── LS-CH3: Engraved Bar & Diverging Ladder Chart ──
export function renderBarLadderChart({
  items = null,
  xLabel = 'Signed range around datum (0)',
  leftBanner = '← LOWER BOUND',
  rightBanner = 'UPPER BOUND →',
  plateNo = 'CHART III · ENGRAVED BAR & DIVERGING LADDER',
  figRef = 'Fig. C3. Comparative Operating Spans',
  mode = 'vellum',
  el = null,
} = {}) {
  const id = `lsch3-${++chartUid}`;
  const P = pal(mode, el);
  const S = chartSeriesTokens(mode, el);
  const W = 820;
  const H = 340;
  const plot = { x0: 196, y0: 54, x1: 716, y1: 256 };

  const list = Array.isArray(items) && items.length
    ? items
    : [
      { label: 'System Alpha', low: -2.0, high: 3.0, note: '5.0 span' },
      { label: 'System Beta', low: -3.5, high: 4.5, note: '8.0 span' },
      { label: 'System Gamma', low: -5.0, high: 6.0, note: '11.0 span' },
      { label: 'System Delta', low: -8.0, high: 4.0, note: '12.0 span' },
    ];

  const minVal = Math.min(0, ...list.map((it) => Number(it.low ?? 0))) * 1.15 - 0.5;
  const maxVal = Math.max(1, ...list.map((it) => Number(it.high ?? it.value ?? 0))) * 1.15 + 0.5;
  const xOf = (v) => lerp(v, minVal, maxVal, plot.x0, plot.x1);
  const zeroX = xOf(0);
  const isDiverging = minVal < -0.1;

  const xTicks = Array.from({ length: 7 }, (_, i) => {
    const v = minVal + (i / 6) * (maxVal - minVal);
    return { pos: xOf(v), label: Math.abs(v) < 0.05 ? '0' : fmtSigned(v, 1), major: Math.abs(v) < 0.05 };
  });

  const rowH = (plot.y1 - plot.y0) / Math.max(1, list.length);
  const hatches = ['hatch45', 'hatch135', 'cross', 'hatch-alloy'];
  let bars = '';
  list.forEach((it, i) => {
    const cy = plot.y0 + rowH * (i + 0.5);
    const bh = Math.min(22, rowH * 0.56);
    const lo = Number(it.low ?? 0);
    const hi = Number(it.high ?? it.value ?? 0);
    const xL = xOf(Math.min(lo, hi));
    const xR = xOf(Math.max(lo, hi));
    const col = S[i % S.length].color;
    const hPat = hatches[i % hatches.length];

    bars += `
      ${engText(plot.x0 - 12, cy + 4, esc(it.label), mode, { c: P.ink, a: 'end', size: 11.5, sans: false, w: 500, el })}
      <rect x="${xL.toFixed(1)}" y="${(cy - bh / 2).toFixed(1)}" width="${Math.max(4, xR - xL).toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" fill-opacity="0.22"/>
      <rect x="${xL.toFixed(1)}" y="${(cy - bh / 2).toFixed(1)}" width="${Math.max(4, xR - xL).toFixed(1)}" height="${bh.toFixed(1)}" fill="url(#${id}-${hPat})"/>
      <rect x="${xL.toFixed(1)}" y="${(cy - bh / 2).toFixed(1)}" width="${Math.max(4, xR - xL).toFixed(1)}" height="${bh.toFixed(1)}" fill="none" stroke="${col}" stroke-width="1.45"/>
      ${isDiverging && lo < 0 ? engText(xL - 6, cy + 4, fmtSigned(lo, 1), mode, { c: P.ink2, a: 'end', size: 10.8, el }) : ''}
      ${engText(xR + 7, cy + 4, it.note ? `${fmtSigned(hi, 1)} (${esc(it.note)})` : fmtSigned(hi, 1), mode, { c: P.ink, a: 'start', size: 11, italic: true, w: 600, el })}
    `;
  });

  const inner = `
    ${chartAxes(plot, { xTicks, yTicks: [], xLabel, yLabel: '', mode, showGridY: false, el })}
    ${isDiverging ? `
      ${engLine(zeroX, plot.y0 - 4, zeroX, plot.y1 + 4, mode, { c: P.ink, w: 1.4, el })}
      ${engText(zeroX - 10, plot.y0 - 6, leftBanner, mode, { c: P.ink2, a: 'end', size: 10.5, sans: true, w: 700, ls: '0.06em', el })}
      ${engText(zeroX + 10, plot.y0 - 6, rightBanner, mode, { c: P.ink2, a: 'start', size: 10.5, sans: true, w: 700, ls: '0.06em', el })}
    ` : ''}
    ${bars}
  `;

  return {
    svg: engravingSvg(id, W, H, inner, {
      mode,
      plateNo,
      figRef,
      ariaLabel: `${plateNo} with ${list.length} items.`,
      el,
    }),
    headers: ['Category', 'Lower', 'Upper', 'Note'],
    rows: list.map((it) => [it.label, String(it.low ?? 0), String(it.high ?? it.value ?? 0), it.note || '']),
  };
}

// ── LS-CH4: Spectral / Banded Area Chart ──
export function renderBandedAreaChart({
  envelopeFn = (x) => 0.88 / (1 + Math.exp((x - 85) / 6)) * (1 / (1 + Math.exp(-(x - 15) / 5))),
  filterFn = (x) => 0.92 / (1 + Math.exp(-(x - 45) / 4)),
  xMin = 0,
  xMax = 100,
  xUnit = 'Hz',
  xLabel = 'Frequency band (Hz)',
  yLabel = 'Transmission (%)',
  envelopeLabel = 'Source envelope',
  filterLabel = 'Passband filter',
  bands = null,
  plateNo = 'CHART IV · BANDED TRANSMISSION AREA',
  figRef = 'Fig. C4. Passband & Attenuation Profile',
  mode = 'vellum',
  el = null,
} = {}) {
  const id = `lsch4-${++chartUid}`;
  const P = pal(mode, el);
  const W = 820;
  const H = 346;
  const plot = { x0: 78, y0: 54, x1: 774, y1: 262 };
  const yTopPlot = plot.y0 + 36;
  const xOf = (x) => lerp(x, xMin, xMax, plot.x0, plot.x1);
  const yOf = (y) => lerp(y, 0, 1.0, plot.y1, yTopPlot);

  const xTicks = Array.from({ length: 6 }, (_, i) => {
    const xv = xMin + (i / 5) * (xMax - xMin);
    return { pos: xOf(xv), label: `${Math.round(xv)}${xUnit ? ` ${xUnit}` : ''}`, major: i === 0 || i === 5 };
  });
  const yTicks = [0, 25, 50, 75, 100].map((p) => ({ pos: yOf(p / 100), label: `${p}%`, major: p === 50 || p === 100 }));

  const envPts = [];
  const fltPts = [];
  const netPts = [];
  for (let i = 0; i <= 140; i++) {
    const x = xMin + (i / 140) * (xMax - xMin);
    const ev = Math.max(0, Math.min(1, Number(envelopeFn(x))));
    const fv = Math.max(0, Math.min(1, Number(filterFn(x))));
    const nv = ev * fv;
    envPts.push(`${xOf(x).toFixed(1)},${yOf(ev).toFixed(1)}`);
    fltPts.push(`${xOf(x).toFixed(1)},${yOf(fv).toFixed(1)}`);
    netPts.push(`${xOf(x).toFixed(1)},${yOf(nv).toFixed(1)}`);
  }

  const blockedPoly = `M${envPts.join(' L')} L${[...netPts].reverse().join(' L')} Z`;
  const passedArea = `M${xOf(xMin).toFixed(1)},${plot.y1} L${netPts.join(' L')} L${xOf(xMax).toFixed(1)},${plot.y1} Z`;

  const bandBar = Array.isArray(bands)
    ? bands.map((b) => `
      <rect x="${xOf(b.from).toFixed(1)}" y="${plot.y0}" width="${Math.max(2, xOf(b.to) - xOf(b.from)).toFixed(1)}" height="16" fill="${b.color || P.secondary}" fill-opacity="0.22"/>
      ${engText((xOf(b.from) + xOf(b.to)) / 2, plot.y0 + 12, esc(b.label), mode, { c: P.ink, size: 10.5, sans: true, w: 700, ls: '0.05em', el })}
    `).join('')
    : '';

  const inner = `
    ${chartAxes(plot, { xTicks, yTicks, xLabel, yLabel, mode, el })}
    ${bandBar}
    <path d="${blockedPoly}" fill="url(#${id}-stipple)" opacity="0.7"/>
    <path d="${passedArea}" fill="url(#${id}-wash-accent)" opacity="0.86"/>
    <path d="M${envPts.join(' L')}" fill="none" stroke="${P.secondary}" stroke-width="1.4" stroke-dasharray="6 3"/>
    <path d="M${fltPts.join(' L')}" fill="none" stroke="${P.accent}" stroke-width="2.0" filter="url(#${id}-pen)"/>
    ${engText(plot.x0 + 8, plot.y0 + 28, esc(envelopeLabel), mode, { c: P.secondary, a: 'start', size: 11.2, italic: true, w: 600, el })}
    ${engText(plot.x1 - 8, plot.y0 + 28, esc(filterLabel), mode, { c: P.accentText, a: 'end', size: 11.2, italic: true, w: 600, el })}
  `;

  const sampleXs = Array.from({ length: 5 }, (_, i) => xMin + ((i + 0.5) / 5) * (xMax - xMin));
  return {
    svg: engravingSvg(id, W, H, inner, { mode, plateNo, figRef, ariaLabel: `${plateNo}: ${envelopeLabel} vs ${filterLabel}`, el }),
    headers: [xLabel, envelopeLabel, filterLabel, 'Net'],
    rows: sampleXs.map((x) => {
      const e = Math.round(envelopeFn(x) * 100);
      const f = Math.round(filterFn(x) * 100);
      return [`${Math.round(x)}${xUnit ? ` ${xUnit}` : ''}`, `${e}%`, `${f}%`, `${Math.round((e * f) / 100)}%`];
    }),
  };
}

// ── LS-CH5: Interactive Histogram & Threshold Distribution ──
export function renderHistogramChart({
  peaks = [{ mu: 0.36, s: 0.11, w: 0.75 }, { mu: 0.64, s: 0.13, w: 0.9 }],
  shift = 0, // -4..+4 in 10% axis steps
  targetBand = [0.2, 0.8],
  targetBandLabel = 'Nominal operating band',
  xTickLabels = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
  xLabel = 'Normalized scale bin',
  yLabel = 'Relative frequency',
  plateNo = 'CHART V · DISTRIBUTION & THRESHOLD HISTOGRAM',
  figRef = 'Fig. C5. Distribution with Clipping Guardrails',
  mode = 'vellum',
  el = null,
} = {}) {
  const id = `lsch5-${++chartUid}`;
  const P = pal(mode, el);
  const W = 820;
  const H = 346;
  const plot = { x0: 66, y0: 54, x1: 774, y1: 248 };
  const N = 128;
  const shiftNorm = Number(shift) * 0.1;

  const bins = new Float64Array(N);
  let totalMass = 0;
  let clipLow = 0;
  let clipHigh = 0;
  for (let i = -40; i < N + 40; i++) {
    const rawU = (i + 0.5) / N;
    let density = 0;
    for (const pk of peaks) {
      density += (pk.w ?? 1) * Math.exp(-((rawU - pk.mu) ** 2) / (2 * pk.s ** 2));
    }
    const shiftedIdx = Math.round((rawU + shiftNorm) * (N - 1));
    totalMass += density;
    if (shiftedIdx <= 1) {
      clipLow += density;
      bins[0] += density * 0.35;
    } else if (shiftedIdx >= N - 2) {
      clipHigh += density;
      bins[N - 1] += density * 0.35;
    } else {
      bins[shiftedIdx] += density;
    }
  }
  const maxBin = Math.max(1.0, ...bins);
  const clipLowPct = totalMass ? (clipLow / totalMass) * 100 : 0;
  const clipHighPct = totalMass ? (clipHigh / totalMass) * 100 : 0;

  const xOf = (u) => lerp(u, 0, 1, plot.x0, plot.x1);
  const xTicks = xTickLabels.map((lbl, i) => ({
    pos: xOf(i / Math.max(1, xTickLabels.length - 1)),
    label: lbl,
    major: i === Math.floor(xTickLabels.length / 2),
  }));

  const pts = [];
  for (let i = 0; i < N; i++) {
    const x = lerp(i, 0, N - 1, plot.x0, plot.x1);
    const y = lerp(Math.min(1, bins[i] / (maxBin * 1.06)), 0, 1, plot.y1, plot.y0 + 22);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const histArea = `M${plot.x0},${plot.y1} L${pts.join(' L')} L${plot.x1},${plot.y1} Z`;
  const histLine = `M${pts.join(' L')}`;

  const lowWarn = clipLowPct > 1.5
    ? `<rect x="${plot.x0}" y="${plot.y0}" width="12" height="${plot.y1 - plot.y0}" fill="${P.alert}" fill-opacity="0.32"/>
       ${engText(plot.x0 + 16, plot.y0 + 16, `\u25B2 Lower clip ${clipLowPct.toFixed(1)}%`, mode, { c: P.alert, a: 'start', size: 11, italic: true, w: 600, el })}`
    : '';
  const highWarn = clipHighPct > 1.5
    ? `<rect x="${plot.x1 - 12}" y="${plot.y0}" width="12" height="${plot.y1 - plot.y0}" fill="${P.alert}" fill-opacity="0.32"/>
       ${engText(plot.x1 - 16, plot.y0 + 16, `\u25B2 Upper clip ${clipHighPct.toFixed(1)}%`, mode, { c: P.alert, a: 'end', size: 11, italic: true, w: 600, el })}`
    : '';

  const inner = `
    ${chartAxes(plot, { xTicks, yTicks: [], xLabel, yLabel, mode, showGridY: false, el })}
    <rect x="${xOf(targetBand[0]).toFixed(1)}" y="${plot.y0}" width="${(xOf(targetBand[1]) - xOf(targetBand[0])).toFixed(1)}" height="${plot.y1 - plot.y0}" fill="${P.secondaryWash}" fill-opacity="0.08"/>
    ${engText(xOf((targetBand[0] + targetBand[1]) / 2), plot.y0 + 16, esc(targetBandLabel), mode, { c: P.ink2, size: 11.2, italic: true, el })}
    <path d="${histArea}" fill="url(#${id}-hatch45)" opacity="0.8"/>
    <path d="${histArea}" fill="url(#${id}-wash-accent)" opacity="0.5"/>
    <path d="${histLine}" fill="none" stroke="${P.ink}" stroke-width="2.0"/>
    ${lowWarn}${highWarn}
  `;

  return {
    svg: engravingSvg(id, W, H, inner, {
      mode,
      plateNo,
      figRef: `${figRef} (shift ${fmtSigned(shift, 1)})`,
      ariaLabel: `${plateNo}. Lower clip ${clipLowPct.toFixed(1)}%, upper clip ${clipHighPct.toFixed(1)}%.`,
      el,
    }),
    stats: { clipLowPct, clipHighPct },
    headers: ['Metric', 'Value'],
    rows: [
      ['Applied shift', fmtSigned(shift, 1)],
      ['Lower threshold clipping', `${clipLowPct.toFixed(1)}%`],
      ['Upper threshold clipping', `${clipHighPct.toFixed(1)}%`],
    ],
  };
}

// ── LS-CH6: Parametric Range & Envelope Band Chart ──
export function renderEnvelopeBandChart({
  lowerFn = (x) => (12 * x) / (12 + x),
  upperFn = (x) => (x >= 12 ? Infinity : (12 * x) / (12 - x)),
  centerFn = (x) => x,
  asymptoteX = 12,
  asymptoteLabel = 'Asymptote X\u2090 = 12.0',
  xMin = 1,
  xMax = 16,
  yMax = 24,
  activeX = 5,
  unit = 'm',
  xLabel = 'Control parameter x (m)',
  yLabel = 'Operating envelope y (m)',
  plateNo = 'CHART VI · PARAMETRIC ENVELOPE BAND',
  figRef = 'Fig. C6. Asymmetric Tolerance Envelope',
  mode = 'vellum',
  el = null,
} = {}) {
  const id = `lsch6-${++chartUid}`;
  const P = pal(mode, el);
  const W = 820;
  const H = 346;
  const plot = { x0: 78, y0: 54, x1: 774, y1: 262 };

  const xOf = (x) => lerp(x, xMin, xMax, plot.x0, plot.x1);
  const yOf = (y) => lerp(Math.min(yMax, y), 0, yMax, plot.y1, plot.y0);

  const xTicks = Array.from({ length: 5 }, (_, i) => {
    const xv = xMin + (i / 4) * (xMax - xMin);
    return { pos: xOf(xv), label: `${Number(xv.toFixed(1))}${unit ? ` ${unit}` : ''}`, major: false };
  });
  const stepY = yMax / 4;
  const yTicks = [0, stepY, stepY * 2, stepY * 3, yMax].map((yv, i) => ({
    pos: yOf(yv),
    label: i === 4 && asymptoteX != null ? '\u221E' : `${Math.round(yv)}${unit ? ` ${unit}` : ''}`,
    major: i === 4,
  }));
  const yBreakPos = asymptoteX != null ? (yTicks[3].pos + yTicks[4].pos) / 2 : null;

  const upper = [];
  const lower = [];
  const mid = [];
  for (let i = 0; i <= 120; i++) {
    const xv = xMin + (i / 120) * (xMax - xMin);
    const lo = Number(lowerFn(xv));
    const hi = Number(upperFn(xv));
    const ct = Number(centerFn(xv));
    upper.push(`${xOf(xv).toFixed(1)},${yOf(Number.isFinite(hi) ? hi : yMax).toFixed(1)}`);
    lower.push(`${xOf(xv).toFixed(1)},${yOf(lo).toFixed(1)}`);
    mid.push(`${xOf(xv).toFixed(1)},${yOf(ct).toFixed(1)}`);
  }
  const bandPoly = `M${upper.join(' L')} L${[...lower].reverse().join(' L')} Z`;

  const clampedX = Math.max(xMin, Math.min(xMax, Number(activeX)));
  const curLo = Number(lowerFn(clampedX));
  const curHi = Number(upperFn(clampedX));
  const curCt = Number(centerFn(clampedX));
  const fx = xOf(clampedX);
  const yLo = yOf(curLo);
  const yHi = yOf(Number.isFinite(curHi) ? curHi : yMax);
  const yCt = yOf(curCt);

  const inner = `
    ${chartAxes(plot, { xTicks, yTicks, xLabel, yLabel, mode, yBreak: yBreakPos, el })}
    <path d="${bandPoly}" fill="url(#${id}-wash-secondary)" opacity="0.86"/>
    <path d="M${upper.join(' L')}" fill="none" stroke="${P.secondary}" stroke-width="2.0"/>
    <path d="M${lower.join(' L')}" fill="none" stroke="${P.secondary}" stroke-width="2.0" stroke-dasharray="6 3"/>
    <path d="M${mid.join(' L')}" fill="none" stroke="${P.ink2}" stroke-width="0.8" stroke-dasharray="9 3 1.5 3"/>
    ${asymptoteX != null && asymptoteX <= xMax ? `
      ${engLine(xOf(asymptoteX), plot.y0, xOf(asymptoteX), plot.y1, mode, { c: P.accent, w: 0.8, d: '4 3', el })}
      ${engText(xOf(asymptoteX) + (xOf(asymptoteX) > 520 ? -8 : 8), plot.y0 + 16, esc(asymptoteLabel), mode, { c: P.accentText, a: xOf(asymptoteX) > 520 ? 'end' : 'start', size: 11.2, italic: true, w: 600, el })}
    ` : ''}
    ${engLine(fx, yHi, fx, yLo, mode, { c: P.alert, w: 2.0, el })}
    ${chartMarker(fx, yHi, 'triangle', P.alert, mode, 4.2, false, el)}
    ${chartMarker(fx, yCt, 'circle', P.ink, mode, 4.0, true, el)}
    ${chartMarker(fx, yLo, 'square', P.alert, mode, 4.0, false, el)}
    ${engText(fx > 430 ? fx - 12 : fx + 12, Math.max(plot.y0 + 36, Math.min(yHi - 12, plot.y0 + 54)), `x = ${clampedX.toFixed(1)}${unit ? ` ${unit}` : ''}: ${curLo.toFixed(2)} \u2192 ${Number.isFinite(curHi) ? `${curHi.toFixed(1)}${unit ? ` ${unit}` : ''}` : '\u221E'}`, mode, { c: P.alert, a: fx > 430 ? 'end' : 'start', size: 11.2, italic: true, w: 600, el })}
  `;

  const sampleXs = Array.from({ length: 5 }, (_, i) => xMin + (i / 4) * (xMax - xMin));
  return {
    svg: engravingSvg(id, W, H, inner, { mode, plateNo, figRef, ariaLabel: `${plateNo} centered at x=${clampedX.toFixed(1)}.`, el }),
    stats: { activeX: clampedX, lower: curLo, upper: curHi },
    headers: [xLabel, 'Lower limit', 'Upper limit', 'Span'],
    rows: sampleXs.map((xv) => {
      const lo = Number(lowerFn(xv));
      const hi = Number(upperFn(xv));
      return [
        `${xv.toFixed(1)}${unit ? ` ${unit}` : ''}`,
        `${lo.toFixed(2)}${unit ? ` ${unit}` : ''}`,
        Number.isFinite(hi) ? `${hi.toFixed(2)}${unit ? ` ${unit}` : ''}` : '\u221E',
        Number.isFinite(hi) ? `${(hi - lo).toFixed(2)}${unit ? ` ${unit}` : ''}` : '\u221E',
      ];
    }),
  };
}

// ── Pluggable Chart Registry ──
export const CHART_REGISTRY = new Map([
  ['LS-CH1', { fn: renderFunctionChart, headers: ['Input', 'Value', 'Log\u2082 ratio'] }],
  ['LS-CH2', { fn: renderMultiSeriesChart, headers: ['Input', 'Series 1', 'Series 2', 'Series 3'] }],
  ['LS-CH3', { fn: renderBarLadderChart, headers: ['Category', 'Lower', 'Upper', 'Note'] }],
  ['LS-CH4', { fn: renderBandedAreaChart, headers: ['Band', 'Envelope', 'Filter', 'Net'] }],
  ['LS-CH5', { fn: renderHistogramChart, headers: ['Metric', 'Value'] }],
  ['LS-CH6', { fn: renderEnvelopeBandChart, headers: ['Input', 'Lower', 'Upper', 'Span'] }],
]);

/** Register a custom chart renderer without modifying Lesson Studio core. */
export function registerChartRenderer(id, rendererSpec) {
  if (!id || typeof id !== 'string') {
    throw new TypeError('registerChartRenderer requires a non-empty string id.');
  }
  const entry = typeof rendererSpec === 'function'
    ? { fn: rendererSpec, headers: null }
    : rendererSpec;
  if (!entry || typeof entry.fn !== 'function') {
    throw new TypeError(`registerChartRenderer("${id}") requires a renderer function or { fn }.`);
  }
  CHART_REGISTRY.set(id, entry);
  return entry;
}

export function getChartRenderer(id) {
  return CHART_REGISTRY.get(id) || null;
}

/**
 * Mount any built-in (`LS-CH1`–`LS-CH6`) or registered scientific chart with Linear/Log₂
 * scale toggle, series focus chips, and collapsible semantic `<table>` data fallback.
 */
export function mountChart(host, spec = {}, ctx = {}) {
  const {
    id = 'LS-CH1',
    render = null,
    opts = {},
    mode = 'vellum',
    title = '',
    badge = 'Chart',
    headers = null,
    dataTable = null,
    useChartRows = true,
  } = spec;

  const entry = getChartRenderer(id);
  const renderer = typeof render === 'function' ? render : entry?.fn;
  if (typeof renderer !== 'function') {
    console.error({
      code: 'LS_CHART_UNKNOWN_RENDERER',
      component: 'charts-kit',
      detail: `No chart renderer registered for id "${id}".`,
    });
    return { el: null, setState() {}, getState: () => ({}), destroy() {} };
  }

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  let curOpts = { ...opts, mode, el: host };
  let res = renderer(curOpts);
  let svgMarkup = typeof res === 'string' ? res : (res?.svg || '');
  const canToggleScale = Boolean(res?.allowScaleToggle || spec.allowScaleToggle);
  const seriesChoices = Array.isArray(res?.seriesChoices) ? res.seriesChoices : [];

  const extractRows = (r) => {
    if (useChartRows && Array.isArray(r?.rows) && r.rows.length) {
      return r.rows.map((row) => (Array.isArray(row) ? row : Object.values(row).filter((v) => v !== undefined)));
    }
    return Array.isArray(dataTable) ? dataTable : [];
  };

  let rows = extractRows(res);
  const cols = headers || res?.headers || entry?.headers || (rows[0] ? rows[0].map((_, i) => `Col ${i + 1}`) : []);

  host.innerHTML = `
    <figure class="ls-chart-fig">
      ${title ? `<header class="ls-chart-head"><span class="ls-chart-badge">${esc(badge)}</span> ${esc(title)}</header>` : ''}
      ${canToggleScale ? `
        <div class="ls-chips ls-chart-scale-bar" role="group" aria-label="Chart vertical scale">
          <button type="button" class="ls-chip" data-ch-scale="linear" aria-pressed="${(curOpts.scale || 'linear') === 'linear'}">Linear</button>
          <button type="button" class="ls-chip" data-ch-scale="log2" aria-pressed="${curOpts.scale === 'log2' || curOpts.scale === 'log'}">Log\u2082</button>
        </div>
      ` : ''}
      ${seriesChoices.length > 1 ? `
        <div class="ls-chips ls-chart-scale-bar" role="group" aria-label="Focus chart series">
          <button type="button" class="ls-chip" data-ch-focus="all" aria-pressed="${(curOpts.focusSeries || 'all') === 'all'}">All Series</button>
          ${seriesChoices.map((s) => `<button type="button" class="ls-chip" data-ch-focus="${esc(s.id)}" aria-pressed="${curOpts.focusSeries === s.id}">${esc(s.label)}</button>`).join('')}
        </div>
      ` : ''}
      <div class="ls-chart-svg" data-ch-svg>${svgMarkup}</div>
      ${rows.length ? `
        <details class="ls-chart-table-wrap">
          <summary>Data table (${rows.length} rows)</summary>
          <div class="ls-table-region" tabindex="0" role="region" aria-label="Chart data table">
            <table class="ls-table">
              <thead><tr>${cols.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
              <tbody data-ch-tbody>${rows.map((r) => `<tr>${r.map((c, ci) => `<td data-label="${esc(cols[ci] || '')}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
            </table>
          </div>
        </details>
      ` : ''}
    </figure>
  `;

  const el = host.firstElementChild;
  const svgBox = host.querySelector('[data-ch-svg]');
  const tbody = host.querySelector('[data-ch-tbody]');
  const sumEl = host.querySelector('.ls-chart-table-wrap summary');

  function rerender(patch = {}) {
    curOpts = { ...curOpts, ...patch, el: host };
    res = renderer(curOpts);
    svgMarkup = typeof res === 'string' ? res : (res?.svg || '');
    if (svgBox) svgBox.innerHTML = svgMarkup;
    rows = extractRows(res);
    if (tbody) {
      tbody.innerHTML = rows.map((r) => `<tr>${r.map((c, ci) => `<td data-label="${esc(cols[ci] || '')}">${esc(c)}</td>`).join('')}</tr>`).join('');
    }
    if (sumEl) sumEl.textContent = `Data table (${rows.length} rows)`;
  }

  host.querySelectorAll('[data-ch-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextScale = btn.dataset.chScale;
      host.querySelectorAll('[data-ch-scale]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      rerender({ scale: nextScale });
    }, { signal: ac.signal });
  });

  host.querySelectorAll('[data-ch-focus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextFocus = btn.dataset.chFocus;
      host.querySelectorAll('[data-ch-focus]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      rerender({ focusSeries: nextFocus });
    }, { signal: ac.signal });
  });

  function destroy() {
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    result: res,
    rows,
    setState: rerender,
    getState: () => ({ ...curOpts, el: undefined }),
    destroy,
  };
}
