/**
 * Lesson Studio · Generalized ASME/ISO Engraved Plate SVG Drafting Kit (engraving-kit.js)
 *
 * Provides 4-tier ruling-pen line weights, 45°/−45°/brass/cross/glass/mineral section
 * hatching, chain-dot axes, ASME Y14.5 3:1 dart arrowheads, air-gapped witness dimensions,
 * sloped leaders, dissection medallions, true-scale bars, and direct-manipulation handles.
 *
 * Supports 3 harmonized plate substrates (`vellum`/`rag`, `blueprint`, `nocturne`) whose
 * colors automatically read `--ls-diag-*` and `--ls-diagram-*` CSS custom properties so
 * any project's `DESIGN.md` skins every technical drawing & scientific chart seamlessly.
 */

function escAttr(s) {
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

export const PLATE_PALETTES = Object.freeze({
  vellum: Object.freeze({
    name: 'Archival Vellum',
    bg: '#F4EFE4',
    bgInner: '#FAF6EC',
    bgEdge: '#E8E0CC',
    border: '#2A251E',
    borderInner: '#8E826E',
    ink: '#191816',
    ink2: '#524E46',
    ink3: '#645E55',
    grid: 'rgba(58, 48, 34, 0.065)',
    gridMajor: 'rgba(58, 48, 34, 0.13)',
    accent: '#8C4A06',
    accentText: '#8C4A06',
    accentWash: '#D88D2A',
    accentAlpha: 0.22,
    secondary: '#265675',
    secondaryWash: '#3A749A',
    secondaryAlpha: 0.19,
    tertiary: '#336355',
    tertiaryWash: '#4B8272',
    tertiaryAlpha: 0.18,
    alert: '#A12328',
    alertWash: '#C41E25',
    ok: '#1F5E32',
    hatch: 'rgba(25, 24, 22, 0.44)',
    hatchFine: 'rgba(25, 24, 22, 0.28)',
    stipple: 'rgba(25, 24, 22, 0.38)',
    stippleAccent: 'rgba(140, 74, 6, 0.46)',
    cartoucheBg: '#EFE8D8',
  }),
  blueprint: Object.freeze({
    name: 'Technical Blueprint',
    bg: '#172C3D',
    bgInner: '#1C3549',
    bgEdge: '#11212F',
    border: '#EDE6D6',
    borderInner: 'rgba(237, 230, 214, 0.42)',
    ink: '#F3EDE0',
    ink2: '#BFD1DF',
    ink3: '#8BA8BE',
    grid: 'rgba(237, 230, 214, 0.055)',
    gridMajor: 'rgba(237, 230, 214, 0.11)',
    accent: '#F2B857',
    accentText: '#F2B857',
    accentWash: '#E4A545',
    accentAlpha: 0.24,
    secondary: '#A2D4F5',
    secondaryWash: '#77BCEB',
    secondaryAlpha: 0.18,
    tertiary: '#8AD3BA',
    tertiaryWash: '#66B89C',
    tertiaryAlpha: 0.18,
    alert: '#F08578',
    alertWash: '#E0705C',
    ok: '#88E096',
    hatch: 'rgba(243, 237, 224, 0.34)',
    hatchFine: 'rgba(243, 237, 224, 0.22)',
    stipple: 'rgba(243, 237, 224, 0.32)',
    stippleAccent: 'rgba(242, 184, 87, 0.45)',
    cartoucheBg: '#132534',
  }),
  nocturne: Object.freeze({
    name: 'Nocturne Slate',
    bg: '#151412',
    bgInner: '#1A1815',
    bgEdge: '#0E0E0D',
    border: '#CFC6B6',
    borderInner: 'rgba(236, 230, 218, 0.28)',
    ink: '#ECE6DA',
    ink2: '#B0A99C',
    ink3: '#8A8376',
    grid: 'rgba(236, 230, 218, 0.045)',
    gridMajor: 'rgba(236, 230, 218, 0.09)',
    accent: '#E4A545',
    accentText: '#E4A545',
    accentWash: '#E4A545',
    accentAlpha: 0.24,
    secondary: '#8FCAFF',
    secondaryWash: '#6EB4F0',
    secondaryAlpha: 0.16,
    tertiary: '#82C7B2',
    tertiaryWash: '#5EB09A',
    tertiaryAlpha: 0.16,
    alert: '#E47966',
    alertWash: '#E0705C',
    ok: '#7BD389',
    hatch: 'rgba(236, 230, 218, 0.30)',
    hatchFine: 'rgba(236, 230, 218, 0.18)',
    stipple: 'rgba(236, 230, 218, 0.28)',
    stippleAccent: 'rgba(228, 165, 69, 0.44)',
    cartoucheBg: '#11100E',
  }),
});

const SERIF = "var(--ls-font-body, 'Literata', Charter, Georgia, serif)";
const SANS = "var(--ls-font-display, 'Archivo', 'Arial Narrow', system-ui, sans-serif)";
const MONO = "var(--ls-font-mono, ui-monospace, 'SF Mono', Menlo, Consolas, monospace)";

function readCssVar(style, names, fallback) {
  if (!style) return fallback;
  for (const name of names) {
    const val = style.getPropertyValue(name)?.trim();
    if (val) return val;
  }
  return fallback;
}

/**
 * Resolve a plate palette for `mode` (`'vellum'`/`'rag'` | `'blueprint'` | `'nocturne'`),
 * dynamically reading `--ls-diag-*` and `--ls-diagram-*` CSS variables when in a browser.
 */
export function resolvePlatePalette(mode = 'vellum', el = null) {
  const norm = mode === 'rag' ? 'vellum' : mode;
  const base = PLATE_PALETTES[norm] || PLATE_PALETTES.vellum;
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') {
    return { ...base };
  }
  const target = el || document.documentElement;
  if (!target) return { ...base };
  const cs = getComputedStyle(target);

  if (norm === 'blueprint') {
    return {
      ...base,
      bg: readCssVar(cs, ['--ls-diag-blueprint-bg', '--ls-diagram-blueprint-bg', '--ls-surface-plate-alt'], base.bg),
      ink: readCssVar(cs, ['--ls-diag-blueprint-ink', '--ls-diagram-blueprint-ink', '--ls-surface-plate-alt-ink'], base.ink),
      accent: readCssVar(cs, ['--ls-diag-blueprint-accent', '--ls-accent-highlight'], base.accent),
      accentText: readCssVar(cs, ['--ls-diag-blueprint-accent', '--ls-accent-highlight'], base.accentText),
      secondary: readCssVar(cs, ['--ls-diag-blueprint-secondary', '--ls-accent-compare-stage'], base.secondary),
      alert: readCssVar(cs, ['--ls-semantic-no-stage'], base.alert),
      ok: readCssVar(cs, ['--ls-semantic-ok-stage'], base.ok),
    };
  }
  if (norm === 'nocturne') {
    return {
      ...base,
      bg: readCssVar(cs, ['--ls-diag-nocturne-bg', '--ls-diagram-nocturne-bg', '--ls-surface-stage'], base.bg),
      ink: readCssVar(cs, ['--ls-diag-nocturne-ink', '--ls-diagram-nocturne-ink', '--ls-ink-stage'], base.ink),
      ink2: readCssVar(cs, ['--ls-ink-stage-muted'], base.ink2),
      accent: readCssVar(cs, ['--ls-diag-nocturne-accent', '--ls-accent-highlight'], base.accent),
      accentText: readCssVar(cs, ['--ls-diag-nocturne-accent', '--ls-accent-highlight'], base.accentText),
      secondary: readCssVar(cs, ['--ls-diag-nocturne-secondary', '--ls-accent-compare-stage'], base.secondary),
      alert: readCssVar(cs, ['--ls-semantic-no-stage'], base.alert),
      ok: readCssVar(cs, ['--ls-semantic-ok-stage'], base.ok),
    };
  }
  return {
    ...base,
    bg: readCssVar(cs, ['--ls-diag-vellum-bg', '--ls-diagram-vellum-bg', '--ls-surface-plate'], base.bg),
    bgEdge: readCssVar(cs, ['--ls-diag-vellum-edge', '--ls-surface-plate-edge'], base.bgEdge),
    ink: readCssVar(cs, ['--ls-diag-vellum-ink', '--ls-diagram-vellum-ink', '--ls-ink-paper'], base.ink),
    ink2: readCssVar(cs, ['--ls-diag-vellum-ink2', '--ls-ink-paper-2'], base.ink2),
    ink3: readCssVar(cs, ['--ls-diag-vellum-ink3', '--ls-ink-paper-3'], base.ink3),
    accent: readCssVar(cs, ['--ls-diag-vellum-accent', '--ls-diagram-vellum-accent'], base.accent),
    accentText: readCssVar(cs, ['--ls-diag-vellum-accent', '--ls-diagram-vellum-accent'], base.accentText),
    secondary: readCssVar(cs, ['--ls-diag-vellum-secondary', '--ls-diagram-vellum-secondary'], base.secondary),
    tertiary: readCssVar(cs, ['--ls-diag-vellum-tertiary', '--ls-diagram-vellum-tertiary'], base.tertiary),
    alert: readCssVar(cs, ['--ls-semantic-no-paper'], base.alert),
    ok: readCssVar(cs, ['--ls-semantic-ok-paper'], base.ok),
  };
}

export function pal(mode = 'vellum', el = null) {
  return resolvePlatePalette(mode, el);
}

/**
 * Generate complete engraved SVG `<defs>`: plate paper vignette, grain, ruling-pen warmth,
 * drafting grid, 45°/−45°/brass/cross/glass/mineral hatches, stippling, washes, and dart markers.
 */
export function engravingDefs(id, mode = 'vellum', el = null) {
  const P = pal(mode, el);
  const isLight = mode === 'vellum' || mode === 'rag';
  const dart = (suffix, color) =>
    `<marker id="${id}-d-${suffix}" viewBox="0 0 12 8" refX="10.5" refY="4" markerWidth="8.5" markerHeight="5.8" orient="auto-start-reverse"><path d="M0.5,1 L11,4 L0.5,7 L3,4 z" fill="${color}"/></marker>`;

  return `<defs>
    <radialGradient id="${id}-paper" cx="50%" cy="46%" r="70%">
      <stop offset="0%" stop-color="${P.bgInner}"/>
      <stop offset="76%" stop-color="${P.bg}"/>
      <stop offset="100%" stop-color="${P.bgEdge}"/>
    </radialGradient>
    <filter id="${id}-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" stitchTiles="stitch"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${isLight ? 0.04 : 0.032} 0"/>
    </filter>
    <filter id="${id}-pen" x="-3%" y="-3%" width="106%" height="106%">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="11" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="0.5" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <pattern id="${id}-grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="${P.grid}" stroke-width="0.55"/>
      <path d="M 12 0 L 12 24 M 0 12 L 24 12" fill="none" stroke="${P.grid}" stroke-width="0.35" stroke-dasharray="1 2"/>
    </pattern>
    <pattern id="${id}-frame-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="7" stroke="${P.border}" stroke-width="0.65" opacity="0.26"/>
    </pattern>
    <pattern id="${id}-hatch45" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="${P.hatch}" stroke-width="0.8"/>
    </pattern>
    <pattern id="${id}-hatch135" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <line x1="0" y1="0" x2="0" y2="5" stroke="${P.hatch}" stroke-width="0.75"/>
    </pattern>
    <pattern id="${id}-hatch-alloy" width="7.5" height="7.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="7.5" stroke="${P.hatch}" stroke-width="0.75"/>
      <line x1="3.75" y1="0" x2="3.75" y2="7.5" stroke="${P.hatch}" stroke-width="0.65" stroke-dasharray="2.4 1.5"/>
    </pattern>
    <pattern id="${id}-cross" width="5.5" height="5.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="5.5" stroke="${P.hatchFine}" stroke-width="0.65"/>
      <line x1="0" y1="0" x2="5.5" y2="0" stroke="${P.hatchFine}" stroke-width="0.65"/>
    </pattern>
    <pattern id="${id}-sec60" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(60)">
      <line x1="0" y1="0" x2="0" y2="7" stroke="${P.secondary}" stroke-opacity="0.32" stroke-width="0.75"/>
    </pattern>
    <pattern id="${id}-ter60" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-60)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="${P.tertiary}" stroke-opacity="0.35" stroke-width="0.75"/>
    </pattern>
    <pattern id="${id}-stipple" width="12" height="12" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2.5" r="0.75" fill="${P.stipple}"/>
      <circle cx="7.5" cy="1.5" r="0.55" fill="${P.stipple}"/>
      <circle cx="5" cy="6.2" r="0.8" fill="${P.stipple}"/>
      <circle cx="10.2" cy="5.5" r="0.6" fill="${P.stipple}"/>
      <circle cx="2.5" cy="9.8" r="0.65" fill="${P.stipple}"/>
      <circle cx="8.5" cy="10.2" r="0.8" fill="${P.stipple}"/>
    </pattern>
    <pattern id="${id}-stipple-accent" width="10" height="10" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="0.75" fill="${P.stippleAccent}"/>
      <circle cx="7" cy="3.5" r="0.6" fill="${P.stippleAccent}"/>
      <circle cx="4.5" cy="7.5" r="0.8" fill="${P.stippleAccent}"/>
      <circle cx="8.8" cy="8.2" r="0.55" fill="${P.stippleAccent}"/>
    </pattern>
    <linearGradient id="${id}-wash-accent" x1="0" x2="1">
      <stop offset="0%" stop-color="${P.accentWash}" stop-opacity="${(P.accentAlpha * 0.45).toFixed(2)}"/>
      <stop offset="100%" stop-color="${P.accentWash}" stop-opacity="${(P.accentAlpha * 1.25).toFixed(2)}"/>
    </linearGradient>
    <linearGradient id="${id}-wash-secondary" x1="0" x2="1">
      <stop offset="0%" stop-color="${P.secondaryWash}" stop-opacity="${(P.secondaryAlpha * 1.35).toFixed(2)}"/>
      <stop offset="48%" stop-color="${P.secondaryWash}" stop-opacity="${(P.secondaryAlpha * 0.38).toFixed(2)}"/>
      <stop offset="100%" stop-color="${P.secondaryWash}" stop-opacity="${(P.secondaryAlpha * 1.15).toFixed(2)}"/>
    </linearGradient>
    <linearGradient id="${id}-wash-tertiary" x1="0" x2="1">
      <stop offset="0%" stop-color="${P.tertiaryWash}" stop-opacity="${(P.tertiaryAlpha * 1.35).toFixed(2)}"/>
      <stop offset="48%" stop-color="${P.tertiaryWash}" stop-opacity="${(P.tertiaryAlpha * 0.42).toFixed(2)}"/>
      <stop offset="100%" stop-color="${P.tertiaryWash}" stop-opacity="${(P.tertiaryAlpha * 1.2).toFixed(2)}"/>
    </linearGradient>
    <radialGradient id="${id}-wash-disc">
      <stop offset="0%" stop-color="${P.accentWash}" stop-opacity="${(P.accentAlpha * 1.55).toFixed(2)}"/>
      <stop offset="72%" stop-color="${P.accentWash}" stop-opacity="${(P.accentAlpha * 0.72).toFixed(2)}"/>
      <stop offset="100%" stop-color="${P.accentWash}" stop-opacity="0.04"/>
    </radialGradient>
    ${dart('ink', P.ink2)}
    ${dart('accent', P.accent)}
    ${dart('alert', P.alert)}
    ${dart('secondary', P.secondary)}
    ${dart('ok', P.ok)}
  </defs>`;
}

/** Complete framed Engraved Plate SVG wrapper with double-rule border, optional 45° hatched mat, and cartouche. */
export function engravingSvg(id, w, h, inner, {
  mode = 'vellum',
  plateNo = 'PLATE I',
  figRef = 'Fig. 1.',
  dwgNo = '',
  scaleText = '',
  subject = '',
  basis = '',
  showGrid = true,
  zoned = false,
  statusText = '',
  statusColor = '',
  note = '',
  ariaLabel = 'Engraved technical diagram',
  extraAttrs = '',
  el = null,
} = {}) {
  const P = pal(mode, el);
  const m = zoned ? 9 : 7;
  const m2 = zoned ? 21 : 11;
  const reg = (cx, cy) => `<path d="M${cx - 4},${cy} h8 M${cx},${cy - 4} v8" stroke="${P.borderInner}" stroke-width="0.65" opacity="0.7"/>`;
  let hatchBorder = '';
  if (zoned) {
    const band = m2 - m;
    const corner = (x, y) => `<rect x="${x}" y="${y}" width="${band}" height="${band}" fill="${P.bgEdge}" stroke="${P.border}" stroke-width="0.75" opacity="0.88"/><rect x="${x + 3.5}" y="${y + 3.5}" width="${band - 7}" height="${band - 7}" fill="none" stroke="${P.border}" stroke-width="0.6" opacity="0.58"/>`;
    hatchBorder = `
      <path d="M ${m},${m} H ${w - m} V ${h - m} H ${m} Z M ${m2},${m2} V ${h - m2} H ${w - m2} V ${m2} Z" fill="url(#${id}-frame-hatch)" fill-rule="evenodd"/>
      ${corner(m, m)}
      ${corner(w - m2, m)}
      ${corner(m, h - m2)}
      ${corner(w - m2, h - m2)}
    `;
  }
  const hasBottomRow = Boolean(subject || basis);
  const cfMain = w <= 500 ? 11.2 : 10.5;
  const cfSub = w <= 500 ? 11.0 : 10.5;
  const cartouche = dwgNo
    ? hasBottomRow
      ? `<g class="ls-eng-cartouche">
          <rect x="${w - 258}" y="${h - 46}" width="244" height="34" fill="${P.cartoucheBg}" stroke="${P.border}" stroke-width="0.9"/>
          <line x1="${w - 258}" y1="${h - 29}" x2="${w - 14}" y2="${h - 29}" stroke="${P.borderInner}" stroke-width="0.55"/>
          <line x1="${w - 110}" y1="${h - 46}" x2="${w - 110}" y2="${h - 12}" stroke="${P.borderInner}" stroke-width="0.55"/>
          <text x="${w - 252}" y="${h - 33.5}" fill="${P.ink}" font-family="${SANS}" font-stretch="80%" font-size="${cfMain}" font-weight="700" letter-spacing="0.06em">${escAttr(dwgNo)}</text>
          <text x="${w - 104}" y="${h - 33.5}" fill="${P.ink2}" font-family="${SANS}" font-stretch="78%" font-size="${cfSub}" font-weight="600" letter-spacing="0.02em">${escAttr(scaleText || 'Scale 1:1')}</text>
          <text x="${w - 252}" y="${h - 16.5}" fill="${P.ink2}" font-family="${SERIF}" font-style="italic" font-size="${cfMain}">${escAttr(subject)}</text>
          <text x="${w - 104}" y="${h - 16.5}" fill="${P.ink2}" font-family="${SANS}" font-stretch="76%" font-size="${cfSub}" letter-spacing="0.015em">${escAttr(basis)}</text>
        </g>`
      : `<g class="ls-eng-cartouche">
          <rect x="${w - 258}" y="${h - 31}" width="244" height="19" fill="${P.cartoucheBg}" stroke="${P.border}" stroke-width="0.9"/>
          <line x1="${w - 110}" y1="${h - 31}" x2="${w - 110}" y2="${h - 12}" stroke="${P.borderInner}" stroke-width="0.55"/>
          <text x="${w - 252}" y="${h - 18}" fill="${P.ink}" font-family="${SANS}" font-stretch="80%" font-size="${cfMain}" font-weight="700" letter-spacing="0.06em">${escAttr(dwgNo)}</text>
          <text x="${w - 104}" y="${h - 18}" fill="${P.ink2}" font-family="${SANS}" font-stretch="78%" font-size="${cfSub}" font-weight="600" letter-spacing="0.02em">${escAttr(scaleText || 'Scale 1:1')}</text>
        </g>`
    : '';

  const headerY = zoned ? m2 + 19 : m2 + 16;
  const headerRuleY = zoned ? m2 + 27 : m2 + 23;
  const rightHeader = statusText
    ? `<text x="${w - m2 - 12}" y="${headerY}" fill="${statusColor || P.ink}" font-family="${MONO}" font-size="10.8" font-weight="700" letter-spacing="0.05em" text-anchor="end">${escAttr(statusText)}</text>`
    : `<text x="${w - m2 - 12}" y="${headerY}" fill="${P.ink}" font-family="${SERIF}" font-style="italic" font-size="11.5" text-anchor="end">${escAttr(figRef)}</text>`;

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${escAttr(ariaLabel)}" xmlns="http://www.w3.org/2000/svg" ${extraAttrs}>
    ${engravingDefs(id, mode, el)}
    <rect width="${w}" height="${h}" fill="url(#${id}-paper)"/>
    ${showGrid ? `<rect x="${m2}" y="${m2}" width="${w - m2 * 2}" height="${h - m2 * 2}" fill="url(#${id}-grid)"/>` : ''}
    ${zoned ? `<rect width="${w}" height="${h}" filter="url(#${id}-grain)" pointer-events="none"/>` : ''}
    ${zoned ? hatchBorder : `${reg(m2 + 6, m2 + 6)}${reg(w - m2 - 6, m2 + 6)}${reg(m2 + 6, h - m2 - 6)}${reg(w - m2 - 6, h - m2 - 6)}`}
    <rect x="${m}" y="${m}" width="${w - m * 2}" height="${h - m * 2}" fill="none" stroke="${P.border}" stroke-width="${zoned ? 1.8 : 1.35}"/>
    <rect x="${m2}" y="${m2}" width="${w - m2 * 2}" height="${h - m2 * 2}" fill="none" stroke="${zoned ? P.border : P.borderInner}" stroke-width="${zoned ? 0.72 : 0.6}" opacity="${zoned ? 0.8 : 1}"/>
    <text x="${m2 + 12}" y="${headerY}" fill="${zoned ? P.ink : P.ink2}" font-family="${SANS}" font-stretch="82%" font-size="${zoned ? 11.5 : 10.5}" font-weight="${zoned ? 800 : 700}" letter-spacing="0.11em">${escAttr(plateNo)}</text>
    ${rightHeader}
    <line x1="${m2 + (zoned ? 0 : 10)}" y1="${headerRuleY}" x2="${w - m2 - (zoned ? 0 : 10)}" y2="${headerRuleY}" stroke="${P.borderInner}" stroke-width="0.6" opacity="0.7"/>
    ${inner}
    ${note ? `<text x="${m2 + 12}" y="${h - m2 - 9}" fill="${P.ink2}" font-family="${MONO}" font-size="10.5" letter-spacing="0.02em">${escAttr(note)}</text>` : ''}
    ${cartouche}
  </svg>`;
}

/** Paper-haloed engraved text (serif default, condensed display sans for technical headers). */
export function engText(x, y, text, mode = 'vellum', {
  c = null, a = 'middle', size = 12, w = 500, italic = false, sans = false, ls = 0, el = null,
} = {}) {
  const P = pal(mode, el);
  const raw = c || P.ink;
  const col = raw === P.accent ? P.accentText : raw;
  const ff = sans ? SANS : SERIF;
  const safeSize = Math.max(10.5, Number(size) || 12);
  return `<text x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" fill="${col}" text-anchor="${a}" font-family="${ff}" ${sans ? 'font-stretch="82%"' : ''} font-size="${safeSize}" font-weight="${w}" ${italic ? 'font-style="italic"' : ''} ${ls ? `letter-spacing="${ls}"` : ''} stroke="${P.bg}" stroke-width="4.2" stroke-linejoin="round" paint-order="stroke">${text}</text>`;
}

/** 4-tier ruling-pen line. */
export function engLine(x1, y1, x2, y2, mode = 'vellum', { c = null, w = 1.4, d = '', o = 1, el = null } = {}) {
  const P = pal(mode, el);
  return `<line x1="${Number(x1).toFixed(1)}" y1="${Number(y1).toFixed(1)}" x2="${Number(x2).toFixed(1)}" y2="${Number(y2).toFixed(1)}" stroke="${c || P.ink}" stroke-width="${w}" stroke-opacity="${o}" ${d ? `stroke-dasharray="${d}"` : ''} stroke-linecap="round"/>`;
}

/** Chain-dot centerline axis (ASME/ISO 9 3 1.5 3 drafting standard at 0.7 px). */
export function engAxis(y, x1, x2, mode = 'vellum', el = null) {
  const P = pal(mode, el);
  return engLine(x1, y, x2, y, mode, { c: P.ink3, w: 0.7, d: '9 3 1.5 3', el });
}

/** ASME Y14.5 closed 3:1 slender dart arrowhead. */
export function engAsmeArrow(x, y, angleDeg, color, len = 7.8, halfW = 2.1) {
  const r = (angleDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const bx = x - len * c;
  const by = y - len * s;
  const p1x = bx - halfW * s;
  const p1y = by + halfW * c;
  const p2x = bx + halfW * s;
  const p2y = by - halfW * c;
  return `<polygon points="${Number(x).toFixed(1)},${Number(y).toFixed(1)} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${color}"/>`;
}

/** Strict ASME horizontal dimension with 3 px extension air gap & 4.5 px overshoot past 3:1 darts. */
export function engAsmeDimH(x1, x2, yDim, yObj1, yObj2, label, mode = 'vellum', {
  c = null, sub = '', fontSize = 10.8, el = null,
} = {}) {
  const P = pal(mode, el);
  const lineCol = c || P.ink2;
  const textCol = lineCol === P.ink2 ? P.ink : (lineCol === P.accent ? P.accentText : lineCol);
  const dir1 = yDim < yObj1 ? -1 : 1;
  const dir2 = yDim < yObj2 ? -1 : 1;
  const mx = (x1 + x2) / 2;
  const ext1 = Number.isFinite(yObj1)
    ? `<line x1="${x1.toFixed(1)}" y1="${(yObj1 + dir1 * 3).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${(yDim + dir1 * 4.5).toFixed(1)}" stroke="${lineCol}" stroke-width="0.65" opacity="0.82"/>`
    : '';
  const ext2 = Number.isFinite(yObj2)
    ? `<line x1="${x2.toFixed(1)}" y1="${(yObj2 + dir2 * 3).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${(yDim + dir2 * 4.5).toFixed(1)}" stroke="${lineCol}" stroke-width="0.65" opacity="0.82"/>`
    : '';
  return `<g>
    ${ext1}${ext2}
    <line x1="${(x1 + 5.5).toFixed(1)}" y1="${yDim.toFixed(1)}" x2="${(x2 - 5.5).toFixed(1)}" y2="${yDim.toFixed(1)}" stroke="${lineCol}" stroke-width="0.78"/>
    ${engAsmeArrow(x1, yDim, 180, lineCol, 7.6, 2.0)}
    ${engAsmeArrow(x2, yDim, 0, lineCol, 7.6, 2.0)}
    <text x="${mx.toFixed(1)}" y="${(yDim - 4.2).toFixed(1)}" text-anchor="middle" font-family="${MONO}" font-size="${Math.max(10.5, fontSize)}" font-weight="600" fill="${textCol}" stroke="${P.bg}" stroke-width="4.4" stroke-linejoin="round" paint-order="stroke">${label}</text>
    ${sub ? `<text x="${mx.toFixed(1)}" y="${(yDim + 12.2).toFixed(1)}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="10.5" fill="${P.ink2}" stroke="${P.bg}" stroke-width="4.2" stroke-linejoin="round" paint-order="stroke">${sub}</text>` : ''}
  </g>`;
}

/** Strict ASME vertical dimension with 3 px air gap, 4.5 px overshoot, and broken center for horizontal text. */
export function engAsmeDimV(y1, y2, xDim, xObj1, xObj2, label, mode = 'vellum', {
  c = null, sub = '', fontSize = 10.8, el = null,
} = {}) {
  const P = pal(mode, el);
  const lineCol = c || P.ink2;
  const textCol = lineCol === P.ink2 ? P.ink : (lineCol === P.accent ? P.accentText : lineCol);
  const dir1 = xDim < xObj1 ? -1 : 1;
  const dir2 = xDim < xObj2 ? -1 : 1;
  const my = (y1 + y2) / 2;
  const gap = sub ? 21 : 12;
  return `<g>
    <line x1="${(xObj1 + dir1 * 3).toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(xDim + dir1 * 4.5).toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${lineCol}" stroke-width="0.65" opacity="0.82"/>
    <line x1="${(xObj2 + dir2 * 3).toFixed(1)}" y1="${y2.toFixed(1)}" x2="${(xDim + dir2 * 4.5).toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${lineCol}" stroke-width="0.65" opacity="0.82"/>
    <line x1="${xDim.toFixed(1)}" y1="${(y1 + 5.5).toFixed(1)}" x2="${xDim.toFixed(1)}" y2="${(my - gap).toFixed(1)}" stroke="${lineCol}" stroke-width="0.78"/>
    <line x1="${xDim.toFixed(1)}" y1="${(my + gap).toFixed(1)}" x2="${xDim.toFixed(1)}" y2="${(y2 - 5.5).toFixed(1)}" stroke="${lineCol}" stroke-width="0.78"/>
    ${engAsmeArrow(xDim, y1, -90, lineCol, 7.6, 2.0)}
    ${engAsmeArrow(xDim, y2, 90, lineCol, 7.6, 2.0)}
    <text x="${xDim.toFixed(1)}" y="${(my + (sub ? -4.0 : 3.5)).toFixed(1)}" text-anchor="middle" font-family="${MONO}" font-size="${Math.max(10.5, fontSize)}" font-weight="600" fill="${textCol}" stroke="${P.bg}" stroke-width="4.4" stroke-linejoin="round" paint-order="stroke">${label}</text>
    ${sub ? `<text x="${xDim.toFixed(1)}" y="${(my + 13.0).toFixed(1)}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="10.8" fill="${P.ink2}" stroke="${P.bg}" stroke-width="4.2" stroke-linejoin="round" paint-order="stroke">${sub}</text>` : ''}
  </g>`;
}

/** Strict ASME/ISO sloped leader (30°–60° leg + horizontal shoulder + 3:1 dart or interior dot) + circled callout. */
export function engAsmeLeader(tx, ty, ex, ey, sx, label, letter, mode = 'vellum', {
  sub = '', active = false, dot = false, color = null, attrs = '', el = null,
} = {}) {
  const P = pal(mode, el);
  const col = active ? P.alert : (color || P.ink);
  const lineCol = active ? P.alert : (color || P.ink2);
  const goLeft = sx < ex;
  const cx = goLeft ? sx - 11.5 : sx + 11.5;
  const txLabel = goLeft ? cx - 13.5 : cx + 13.5;
  const anchor = goLeft ? 'end' : 'start';
  const ang = (Math.atan2(ty - ey, tx - ex) * 180) / Math.PI;
  const term = dot
    ? `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="2.6" fill="${lineCol}" stroke="${P.bg}" stroke-width="0.9"/>`
    : engAsmeArrow(tx, ty, ang, lineCol, 7.6, 2.05);
  return `<g class="ls-callout-leader ${active ? 'is-active' : ''}" ${attrs}>
    <polyline points="${tx.toFixed(1)},${ty.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)} ${sx.toFixed(1)},${ey.toFixed(1)}" fill="none" stroke="${lineCol}" stroke-width="${active ? 1.25 : 0.85}"/>
    ${term}
    <circle cx="${cx.toFixed(1)}" cy="${ey.toFixed(1)}" r="9.2" fill="${active ? P.alert : P.bgInner}" stroke="${active ? P.alert : P.ink}" stroke-width="${active ? 1.45 : 1.15}"/>
    <text x="${cx.toFixed(1)}" y="${(ey + 3.7).toFixed(1)}" fill="${active ? P.bgInner : P.ink}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-weight="700" font-size="11.2">${escAttr(letter)}</text>
    <text x="${txLabel.toFixed(1)}" y="${(ey + (sub ? -0.5 : 4.0)).toFixed(1)}" fill="${col}" text-anchor="${anchor}" font-family="${SERIF}" font-style="italic" font-weight="${active ? 700 : 500}" font-size="11.8" stroke="${P.bg}" stroke-width="4.6" stroke-linejoin="round" paint-order="stroke">${label}</text>
    ${sub ? `<text x="${txLabel.toFixed(1)}" y="${(ey + 14.5).toFixed(1)}" fill="${P.ink2}" text-anchor="${anchor}" font-family="${MONO}" font-size="10.5" stroke="${P.bg}" stroke-width="4.2" stroke-linejoin="round" paint-order="stroke">${sub}</text>` : ''}
  </g>`;
}

/** Section-hatched mechanical/structural cutaway housing or wall. */
export function engSectionBox(id, x, y, w, h, mode = 'vellum', { angle = 45, strokeW = 1.4, el = null } = {}) {
  const P = pal(mode, el);
  const pat = angle === 135
    ? `${id}-hatch135`
    : angle === 'cross'
      ? `${id}-cross`
      : angle === 'alloy'
        ? `${id}-hatch-alloy`
        : `${id}-hatch45`;
  return `<g filter="url(#${id}-pen)">
    <rect x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" width="${Number(w).toFixed(1)}" height="${Number(h).toFixed(1)}" fill="${P.cartoucheBg}"/>
    <rect x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" width="${Number(w).toFixed(1)}" height="${Number(h).toFixed(1)}" fill="url(#${pat})"/>
    <rect x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" width="${Number(w).toFixed(1)}" height="${Number(h).toFixed(1)}" fill="none" stroke="${P.ink}" stroke-width="${strokeW}"/>
  </g>`;
}

/** Circular dissection / detail medallion inset floating in a plate margin. */
export function engMedallion(id, cx, cy, r, caption, innerSvg, mode = 'vellum', el = null) {
  const P = pal(mode, el);
  const clipId = `${id}-med-${Math.round(cx)}-${Math.round(cy)}`;
  return `<g>
    <circle cx="${cx}" cy="${cy}" r="${r + 3.5}" fill="${P.bgInner}" stroke="${P.border}" stroke-width="1.15"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.bg}" stroke="${P.borderInner}" stroke-width="0.6"/>
    <clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${r - 0.5}"/></clipPath>
    <g clip-path="url(#${clipId})">${innerSvg}</g>
    ${caption ? engText(cx, cy + r + 15, caption, mode, { c: P.ink2, size: 11, italic: true, el }) : ''}
  </g>`;
}

/** Knurled-bezel circular detail medallion inset. */
export function engKnurledMedallion(id, cx, cy, r, title, caption, innerSvg, mode = 'vellum', el = null) {
  const P = pal(mode, el);
  let knurl = '';
  for (let a = 0; a < 360; a += 10) {
    const rad = (a * Math.PI) / 180;
    const r1 = r + 3.0;
    const r2 = r + 6.4;
    knurl += `<line x1="${(cx + r1 * Math.cos(rad)).toFixed(1)}" y1="${(cy + r1 * Math.sin(rad)).toFixed(1)}" x2="${(cx + r2 * Math.cos(rad)).toFixed(1)}" y2="${(cy + r2 * Math.sin(rad)).toFixed(1)}" stroke="${P.ink}" stroke-width="0.65" opacity="0.56"/>`;
  }
  const clipId = `${id}-kmed-${Math.round(cx)}-${Math.round(cy)}`;
  return `<g>
    ${title ? `<text x="${cx}" y="${cy - r - 14}" text-anchor="middle" font-family="${MONO}" font-size="10.5" font-weight="700" letter-spacing="0.06em" fill="${P.ink2}" stroke="${P.bg}" stroke-width="4.2" stroke-linejoin="round" paint-order="stroke">${escAttr(title)}</text>` : ''}
    <circle cx="${cx}" cy="${cy}" r="${r + 6.5}" fill="${P.cartoucheBg}" stroke="${P.border}" stroke-width="1.45"/>
    ${knurl}
    <circle cx="${cx}" cy="${cy}" r="${r + 2.8}" fill="none" stroke="${P.border}" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.bgInner}" stroke="${P.borderInner}" stroke-width="0.7"/>
    <clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${r - 0.6}"/></clipPath>
    <g clip-path="url(#${clipId})">${innerSvg}</g>
    ${caption ? `<text x="${cx}" y="${cy + r + 19}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="11" fill="${P.ink}" stroke="${P.bg}" stroke-width="4.4" stroke-linejoin="round" paint-order="stroke">${caption}</text>` : ''}
  </g>`;
}

/** Circled italic callout marker. */
export function engCallout(x, y, letter, mode = 'vellum', { active = false, attrs = '', el = null } = {}) {
  const P = pal(mode, el);
  return `<g ${attrs}>
    <circle cx="${x}" cy="${y}" r="9.5" fill="${active ? P.alert : P.bgInner}" stroke="${active ? P.alert : P.ink}" stroke-width="1.25"/>
    <text x="${x}" y="${y + 3.8}" fill="${active ? P.bgInner : P.ink}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-weight="700" font-size="11.5">${escAttr(letter)}</text>
  </g>`;
}

/** Helical coil spring schematic primitive between (x1, y1) and (x2, y2). */
export function engSpring(x1, y1, x2, y2, coils, amp, mode = 'vellum', { c = null, w = 1.05, el = null } = {}) {
  const P = pal(mode, el);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const lead = Math.min(5, len * 0.14);
  const span = Math.max(4, len - lead * 2);
  let d = `M${x1.toFixed(1)},${y1.toFixed(1)} L${(x1 + ux * lead).toFixed(1)},${(y1 + uy * lead).toFixed(1)}`;
  const steps = coils * 2;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const side = i % 2 === 0 ? 1 : -1;
    const px = x1 + ux * (lead + span * t) + nx * amp * side;
    const py = y1 + uy * (lead + span * t) + ny * amp * side;
    d += ` L${px.toFixed(1)},${py.toFixed(1)}`;
  }
  d += ` L${(x2 - ux * lead).toFixed(1)},${(y2 - uy * lead).toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}`;
  return `<path d="${d}" fill="none" stroke="${c || P.ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
}

/** Engraved graphic scale bar (bottom-left margin). */
export function engScaleBar(x, y, width, maxLabel, mode = 'vellum', el = null) {
  const P = pal(mode, el);
  const seg = width / 4;
  return `<g>
    <rect x="${x}" y="${y}" width="${width}" height="4.5" fill="none" stroke="${P.ink}" stroke-width="0.8"/>
    <rect x="${x}" y="${y}" width="${seg}" height="4.5" fill="${P.ink}"/>
    <rect x="${x + seg * 2}" y="${y}" width="${seg}" height="4.5" fill="${P.ink}"/>
    ${engText(x, y - 4.5, '0', mode, { c: P.ink2, a: 'start', size: 10.5, el })}
    ${engText(x + width / 2, y - 4.5, '\u00BD', mode, { c: P.ink2, a: 'middle', size: 10.5, el })}
    ${engText(x + width, y - 4.5, maxLabel, mode, { c: P.ink2, a: 'end', size: 10.5, el })}
  </g>`;
}

/** True-scale alternating graphic scale bar with custom stop labels. */
export function engScaleBarTrue(x, y, pxLen, title, stops = ['0', '5', '10 m'], mode = 'vellum', el = null) {
  const P = pal(mode, el);
  const q = pxLen / 4;
  return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})" font-family="${MONO}" font-size="10.5" fill="${P.ink2}">
    <text x="${pxLen.toFixed(1)}" y="-7" text-anchor="end" font-weight="700" letter-spacing="0.04em" fill="${P.ink2}" stroke="${P.bg}" stroke-width="3.6" stroke-linejoin="round" paint-order="stroke">${escAttr(title)}</text>
    <rect x="0" y="0" width="${q.toFixed(1)}" height="5" fill="${P.ink}"/>
    <rect x="${q.toFixed(1)}" y="0" width="${q.toFixed(1)}" height="5" fill="${P.bgInner}" stroke="${P.ink}" stroke-width="0.75"/>
    <rect x="${(2 * q).toFixed(1)}" y="0" width="${(2 * q).toFixed(1)}" height="5" fill="${P.ink}"/>
    <rect x="0" y="0" width="${pxLen.toFixed(1)}" height="5" fill="none" stroke="${P.ink}" stroke-width="0.8"/>
    <text x="0" y="16.5" text-anchor="middle" fill="${P.ink}">${escAttr(stops[0])}</text>
    <text x="${(2 * q).toFixed(1)}" y="16.5" text-anchor="middle" fill="${P.ink}">${escAttr(stops[1])}</text>
    <text x="${pxLen.toFixed(1)}" y="16.5" text-anchor="middle" fill="${P.ink}">${escAttr(stops[2])}</text>
  </g>`;
}

/** Standardized direct-manipulation plate handle (`.ls-dm-handle`, 44×44 touch target, slider ARIA). */
export function engHandle(dragKey, x, y, axis, tipLabel, mode = 'vellum', {
  color = null, activeDrag = null, valueNow = 0, valueText = '', min = 0, max = 10, el = null,
} = {}) {
  const P = pal(mode, el);
  const col = color || P.accent;
  const isDrag = activeDrag === dragKey;
  const arrows = axis === 'x'
    ? `<path d="M-12.5,0 L-9.4,-2.4 L-9.4,2.4 Z M12.5,0 L9.4,-2.4 L9.4,2.4 Z" fill="${col}"/>`
    : axis === 'y'
      ? `<path d="M0,-12.5 L-2.4,-9.4 L2.4,-9.4 Z M0,12.5 L-2.4,9.4 L2.4,9.4 Z" fill="${col}"/>`
      : `<path d="M-12,0 L-9.2,-2.2 L-9.2,2.2 Z M12,0 L9.2,-2.2 L9.2,2.2 Z M0,-12 L-2.2,-9.2 L2.2,-9.2 Z M0,12 L-2.2,9.2 L2.2,9.2 Z" fill="${col}"/>`;
  const tipW = Math.max(124, String(tipLabel).length * 7.2 + 20);
  const tipY = -28;
  return `<g class="ls-dm-handle ${isDrag ? 'is-dragging' : ''}" data-dm-handle="${escAttr(dragKey)}" data-dm-axis="${escAttr(axis)}" data-hx="${Number(x).toFixed(2)}" data-hy="${Number(y).toFixed(2)}" transform="translate(${Number(x).toFixed(1)},${Number(y).toFixed(1)})" role="slider" tabindex="0" aria-label="${escAttr(tipLabel)}" aria-valuemin="${escAttr(min)}" aria-valuemax="${escAttr(max)}" aria-valuenow="${escAttr(valueNow)}" aria-valuetext="${escAttr(valueText)}">
    <circle r="22" fill="transparent"/>
    <circle class="ls-dm-halo" r="${isDrag ? 16 : 11.5}" fill="${col}" fill-opacity="0.14" stroke="${col}" stroke-width="0.9" stroke-dasharray="2.5 2"/>
    <g class="ls-dm-arrows">${arrows}</g>
    <circle class="ls-dm-rim" r="${isDrag ? 7.8 : 6.4}" fill="${P.bgInner}" stroke="${col}" stroke-width="1.65"/>
    <circle r="2.3" fill="${col}"/>
    <g class="ls-dm-tip" transform="translate(0,${tipY})">
      <rect x="${(-tipW / 2).toFixed(1)}" y="-12" width="${tipW.toFixed(1)}" height="21" rx="2" fill="${P.ink}" stroke="${col}" stroke-width="0.85"/>
      <text x="0" y="2" text-anchor="middle" font-family="${MONO}" font-size="10.8" font-weight="700" letter-spacing="0.04em" fill="${P.bgInner}">${escAttr(tipLabel)}</text>
    </g>
  </g>`;
}
