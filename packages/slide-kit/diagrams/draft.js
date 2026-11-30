/**
 * Lesson Studio · Archival Folio v2 SVG Drafting Substrate (diagrams/draft.js)
 *
 * Implements DESIGN_SYSTEM.md & ENGINEERING_DRAFTING_STANDARDS.md:
 * - Three harmonized substrates (`rag`, `blueprint`, `nocturne`) whose palette tokens
 *   dynamically read `--ls-diagram-*` / `--ls-diag-*` CSS custom properties via `resolveThemeFromCss`
 * - Complete ASME/ISO drafting primitives (`folio`, `arrowHead`, `dimH`, `dimV`, `leader`,
 *   `dragHandle`, `medallion`, `scaleBar`, `graduatedStrip`, `knurledKnob`, `machinedHousing`,
 *   `logAxisTicks`, `contactShadow`, `t`, `line`, `axis`)
 * - Seamless companion direct-manipulation handle output compatible with `direct-manip.js`
 */

export const THEMES = Object.freeze({
  rag: Object.freeze({
    key: 'rag',
    name: 'Archival Rag',
    bg: '#F4EFE4',
    bgEdge: '#E8E0CC',
    ink: '#191816',
    inkSoft: '#524E46',
    inkFaint: 'rgba(25,24,22,0.17)',
    grid: 'rgba(25,24,22,0.055)',
    accent: '#8C4A06',
    accentText: '#8C4A06',
    accentWash: 'rgba(196,132,42,0.20)',
    secondary: '#265675',
    secondaryWash: 'rgba(38,86,117,0.16)',
    alert: '#A12328',
    alertWash: 'rgba(161,35,40,0.15)',
    ok: '#1F5E32',
    okWash: 'rgba(31,94,50,0.18)',
    tertiary: '#336355',
    tertiaryWash: 'rgba(51,99,85,0.16)',
    paperNoise: 0.04,
    cartoucheBg: '#EFE7D6',
    metalFill: '#D9CFC0',
    woodFill: '#CAB69A',
  }),
  blueprint: Object.freeze({
    key: 'blueprint',
    name: 'Technical Blueprint',
    bg: '#172C3D',
    bgEdge: '#11212F',
    ink: '#F3EDE0',
    inkSoft: '#BFD1DF',
    inkFaint: 'rgba(243,237,224,0.20)',
    grid: 'rgba(243,237,224,0.065)',
    accent: '#F0BC5E',
    accentText: '#F0BC5E',
    accentWash: 'rgba(240,188,94,0.22)',
    secondary: '#9AD4FF',
    secondaryWash: 'rgba(154,212,255,0.18)',
    alert: '#F08578',
    alertWash: 'rgba(240,133,120,0.18)',
    ok: '#88E096',
    okWash: 'rgba(136,224,150,0.16)',
    tertiary: '#8AD3BA',
    tertiaryWash: 'rgba(138,211,186,0.18)',
    paperNoise: 0.036,
    cartoucheBg: '#132534',
    metalFill: '#1D3E66',
    woodFill: '#1A385C',
  }),
  nocturne: Object.freeze({
    key: 'nocturne',
    name: 'Nocturne Slate',
    bg: '#151412',
    bgEdge: '#0E0E0D',
    ink: '#ECE6DA',
    inkSoft: '#B0A99C',
    inkFaint: 'rgba(236,230,218,0.16)',
    grid: 'rgba(236,230,218,0.045)',
    accent: '#E4A545',
    accentText: '#E4A545',
    accentWash: 'rgba(228,165,69,0.19)',
    secondary: '#8FCAFF',
    secondaryWash: 'rgba(143,202,255,0.16)',
    alert: '#E47966',
    alertWash: 'rgba(228,121,102,0.18)',
    ok: '#7BD389',
    okWash: 'rgba(123,211,137,0.16)',
    tertiary: '#82C7B2',
    tertiaryWash: 'rgba(130,199,178,0.16)',
    paperNoise: 0.032,
    cartoucheBg: '#1C1A17',
    metalFill: '#2C2823',
    woodFill: '#3B3126',
  }),
});

export const rad = (d) => (d * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const rotPt = (cx, cy, dx, dy, angleDeg) => {
  const r = rad(angleDeg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
};

function readCssVar(cs, names, fallback) {
  if (!cs) return fallback;
  for (const name of names) {
    const val = cs.getPropertyValue(name)?.trim();
    if (val) return val;
  }
  return fallback;
}

/**
 * Resolve a diagram theme object dynamically using live CSS custom properties (`DESIGN.md` tokens)
 * in the browser so SVG plates re-theme immediately on stylesheet switch, falling back cleanly
 * to `THEMES[themeKey]` in Node/SSR environments.
 */
export function resolveThemeFromCss(themeKey = 'rag', rootEl = null) {
  const norm = themeKey === 'vellum' ? 'rag' : themeKey;
  const base = THEMES[norm] || THEMES.rag;
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') {
    return { ...base };
  }
  const el = rootEl || document.documentElement;
  const cs = el ? getComputedStyle(el) : null;

  if (norm === 'blueprint') {
    const bgFb = readCssVar(cs, ['--ls-diagram-blueprint-bg', '--ls-diag-blueprint-bg', '--ls-surface-plate-alt'], base.bg);
    const inkFb = readCssVar(cs, ['--ls-diagram-blueprint-ink', '--ls-diag-blueprint-ink', '--ls-surface-plate-alt-ink'], base.ink);
    const accFb = readCssVar(cs, ['--ls-accent-highlight'], base.accent);
    const secFb = readCssVar(cs, ['--ls-accent-compare-stage'], base.secondary);
    const altFb = readCssVar(cs, ['--ls-semantic-no-stage'], base.alert);
    const okFb = readCssVar(cs, ['--ls-semantic-ok-stage'], base.ok);
    const bgVar = `var(--ls-diagram-blueprint-bg, var(--ls-surface-plate-alt, ${bgFb}))`;
    const inkVar = `var(--ls-diagram-blueprint-ink, var(--ls-surface-plate-alt-ink, ${inkFb}))`;
    const accVar = `var(--ls-accent-highlight, ${accFb})`;
    const secVar = `var(--ls-accent-compare-stage, ${secFb})`;
    const altVar = `var(--ls-semantic-no-stage, ${altFb})`;
    const okVar = `var(--ls-semantic-ok-stage, ${okFb})`;
    return {
      ...base,
      bg: bgVar,
      bgEdge: `color-mix(in srgb, ${bgVar} 84%, #000000)`,
      ink: inkVar,
      inkSoft: `color-mix(in srgb, ${inkVar} 76%, ${bgVar})`,
      inkFaint: `color-mix(in srgb, ${inkVar} 20%, transparent)`,
      grid: `color-mix(in srgb, ${inkVar} 7%, transparent)`,
      accent: accVar,
      accentText: accVar,
      accentWash: `color-mix(in srgb, ${accVar} 22%, transparent)`,
      secondary: secVar,
      secondaryWash: `color-mix(in srgb, ${secVar} 18%, transparent)`,
      alert: altVar,
      alertWash: `color-mix(in srgb, ${altVar} 18%, transparent)`,
      ok: okVar,
      okWash: `color-mix(in srgb, ${okVar} 16%, transparent)`,
      cartoucheBg: `color-mix(in srgb, ${bgVar} 88%, #000000)`,
      metalFill: `color-mix(in srgb, ${bgVar} 78%, ${secVar})`,
      woodFill: `color-mix(in srgb, ${bgVar} 84%, ${accVar})`,
    };
  }
  if (norm === 'nocturne') {
    const bgFb = readCssVar(cs, ['--ls-diagram-nocturne-bg', '--ls-diag-nocturne-bg', '--ls-surface-stage'], base.bg);
    const inkFb = readCssVar(cs, ['--ls-diagram-nocturne-ink', '--ls-diag-nocturne-ink', '--ls-ink-stage'], base.ink);
    const softFb = readCssVar(cs, ['--ls-ink-stage-muted'], base.inkSoft);
    const accFb = readCssVar(cs, ['--ls-accent-highlight'], base.accent);
    const secFb = readCssVar(cs, ['--ls-accent-compare-stage'], base.secondary);
    const altFb = readCssVar(cs, ['--ls-semantic-no-stage'], base.alert);
    const okFb = readCssVar(cs, ['--ls-semantic-ok-stage'], base.ok);
    const bgVar = `var(--ls-diagram-nocturne-bg, var(--ls-surface-stage, ${bgFb}))`;
    const inkVar = `var(--ls-diagram-nocturne-ink, var(--ls-ink-stage, ${inkFb}))`;
    const softVar = `var(--ls-ink-stage-muted, ${softFb})`;
    const accVar = `var(--ls-accent-highlight, ${accFb})`;
    const secVar = `var(--ls-accent-compare-stage, ${secFb})`;
    const altVar = `var(--ls-semantic-no-stage, ${altFb})`;
    const okVar = `var(--ls-semantic-ok-stage, ${okFb})`;
    return {
      ...base,
      bg: bgVar,
      bgEdge: `color-mix(in srgb, ${bgVar} 82%, #000000)`,
      ink: inkVar,
      inkSoft: softVar,
      inkFaint: `color-mix(in srgb, ${inkVar} 16%, transparent)`,
      grid: `color-mix(in srgb, ${inkVar} 5%, transparent)`,
      accent: accVar,
      accentText: accVar,
      accentWash: `color-mix(in srgb, ${accVar} 19%, transparent)`,
      secondary: secVar,
      secondaryWash: `color-mix(in srgb, ${secVar} 16%, transparent)`,
      alert: altVar,
      alertWash: `color-mix(in srgb, ${altVar} 18%, transparent)`,
      ok: okVar,
      okWash: `color-mix(in srgb, ${okVar} 16%, transparent)`,
      cartoucheBg: `var(--ls-surface-stage-hi, ${base.cartoucheBg})`,
      metalFill: `color-mix(in srgb, ${bgVar} 76%, ${inkVar})`,
      woodFill: `color-mix(in srgb, ${bgVar} 80%, ${accVar})`,
    };
  }
  const bgFb = readCssVar(cs, ['--ls-diagram-vellum-bg', '--ls-diag-vellum-bg', '--ls-surface-plate'], base.bg);
  const edgeFb = readCssVar(cs, ['--ls-surface-plate-edge'], base.bgEdge);
  const inkFb = readCssVar(cs, ['--ls-diagram-vellum-ink', '--ls-diag-vellum-ink', '--ls-ink-paper'], base.ink);
  const softFb = readCssVar(cs, ['--ls-ink-paper-2'], base.inkSoft);
  const accFb = readCssVar(cs, ['--ls-diagram-vellum-accent', '--ls-diag-vellum-accent', '--ls-accent-primary'], base.accent);
  const secFb = readCssVar(cs, ['--ls-diagram-vellum-secondary', '--ls-diag-vellum-secondary', '--ls-accent-secondary'], base.secondary);
  const terFb = readCssVar(cs, ['--ls-diagram-vellum-tertiary', '--ls-diag-vellum-tertiary', '--ls-accent-tertiary'], base.tertiary);
  const altFb = readCssVar(cs, ['--ls-semantic-no-paper'], base.alert);
  const okFb = readCssVar(cs, ['--ls-semantic-ok-paper'], base.ok);
  const bgVar = `var(--ls-diagram-vellum-bg, var(--ls-surface-plate, ${bgFb}))`;
  const edgeVar = `var(--ls-surface-plate-edge, ${edgeFb})`;
  const inkVar = `var(--ls-diagram-vellum-ink, var(--ls-ink-paper, ${inkFb}))`;
  const softVar = `var(--ls-ink-paper-2, ${softFb})`;
  const accVar = `var(--ls-diagram-vellum-accent, var(--ls-accent-primary, ${accFb}))`;
  const secVar = `var(--ls-diagram-vellum-secondary, var(--ls-accent-secondary, ${secFb}))`;
  const terVar = `var(--ls-diagram-vellum-tertiary, var(--ls-accent-tertiary, ${terFb}))`;
  const altVar = `var(--ls-semantic-no-paper, ${altFb})`;
  const okVar = `var(--ls-semantic-ok-paper, ${okFb})`;
  return {
    ...base,
    bg: bgVar,
    bgEdge: edgeVar,
    ink: inkVar,
    inkSoft: softVar,
    inkFaint: `color-mix(in srgb, ${inkVar} 17%, transparent)`,
    grid: `color-mix(in srgb, ${inkVar} 6%, transparent)`,
    accent: accVar,
    accentText: accVar,
    accentWash: `color-mix(in srgb, ${accVar} 20%, transparent)`,
    secondary: secVar,
    secondaryWash: `color-mix(in srgb, ${secVar} 16%, transparent)`,
    tertiary: terVar,
    tertiaryWash: `color-mix(in srgb, ${terVar} 16%, transparent)`,
    alert: altVar,
    alertWash: `color-mix(in srgb, ${altVar} 15%, transparent)`,
    ok: okVar,
    okWash: `color-mix(in srgb, ${okVar} 18%, transparent)`,
    cartoucheBg: `var(--ls-surface-paper-2, ${base.cartoucheBg})`,
    metalFill: `color-mix(in srgb, ${edgeVar} 74%, ${softVar} 26%)`,
    woodFill: `color-mix(in srgb, ${edgeVar} 78%, ${accVar} 22%)`,
  };
}

function colorLuminance(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  let r;
  let g;
  let b;
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
    } else if (hex.length === 6) {
      r = parseInt(hex.slice(0, 2), 16);
      g = parseInt(hex.slice(2, 4), 16);
      b = parseInt(hex.slice(4, 6), 16);
    } else {
      return null;
    }
  } else {
    const m = s.match(/^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/);
    if (!m) return null;
    r = Number(m[1]);
    g = Number(m[2]);
    b = Number(m[3]);
  }
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function escAttr(v) {
  return String(v ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

/**
 * Create an Archival Folio v2 SVG drafting context for a plate of size `W × H`.
 */
export function createDraft(id, W = 1080, H = 540, themeKey = 'rag', opts = {}) {
  const T = opts.theme || resolveThemeFromCss(themeKey, opts.rootEl || null);
  const halo = `stroke="${T.bg}" stroke-width="4.6" stroke-linejoin="round" paint-order="stroke"`;
  const mono = 'var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace)';
  const sans = 'var(--ls-font-display, "Archivo", "Arial Narrow", system-ui, sans-serif)';
  const serif = 'var(--ls-font-body, "Literata", Charter, Georgia, serif)';

  const defs = () => `<defs>
    <filter id="${id}-paper" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" stitchTiles="stitch"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${T.paperNoise} 0"/>
    </filter>
    <filter id="${id}-tooth" x="-4%" y="-4%" width="108%" height="108%">
      <feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="2" seed="7" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.48" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <radialGradient id="${id}-vig" cx="48%" cy="45%" r="68%">
      <stop offset="0%" stop-color="${T.bg}"/>
      <stop offset="100%" stop-color="${T.bgEdge}"/>
    </radialGradient>
    <pattern id="${id}-grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="${T.grid}" stroke-width="0.55"/>
    </pattern>
    <pattern id="${id}-hatch-cast" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="5" stroke="${T.ink}" stroke-width="0.6" opacity="0.46"/>
    </pattern>
    <pattern id="${id}-hatch-cast-alt" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <line x1="0" y1="0" x2="0" y2="5" stroke="${T.ink}" stroke-width="0.6" opacity="0.46"/>
    </pattern>
    <pattern id="${id}-hatch-alloy" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="8" stroke="${T.ink}" stroke-width="0.65" opacity="0.54"/>
      <line x1="4" y1="0" x2="4" y2="8" stroke="${T.ink}" stroke-width="0.6" stroke-dasharray="2.5 1.5" opacity="0.54"/>
    </pattern>
    <pattern id="${id}-hatch-wood" width="6" height="24" patternUnits="userSpaceOnUse">
      <path d="M1.5,0 Q2.3,12 1.5,24 M4.5,0 Q3.8,12 4.5,24" fill="none" stroke="${T.ink}" stroke-width="0.5" opacity="0.42"/>
    </pattern>
    <pattern id="${id}-hatch-sheen" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="2" y1="0" x2="2" y2="14" stroke="${T.secondary}" stroke-width="0.6" opacity="0.45"/>
      <line x1="4.5" y1="0" x2="4.5" y2="14" stroke="${T.secondary}" stroke-width="0.45" opacity="0.32"/>
    </pattern>
    <pattern id="${id}-hatch-earth" width="24" height="14" patternUnits="userSpaceOnUse">
      <path d="M2,2 L8,11 M5,2 L11,11 M8,2 L14,11" stroke="${T.ink}" stroke-width="0.6" opacity="0.42"/>
      <path d="M16,11 L21,3 M19,11 L24,3" stroke="${T.ink}" stroke-width="0.6" opacity="0.38"/>
      <circle cx="14.5" cy="5" r="0.65" fill="${T.ink}" opacity="0.4"/>
      <circle cx="3" cy="11.5" r="0.6" fill="${T.ink}" opacity="0.35"/>
    </pattern>
    <pattern id="${id}-frame-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="7" stroke="${T.ink}" stroke-width="0.65" opacity="0.24"/>
    </pattern>
    <linearGradient id="${id}-wedge-wash" x1="0" x2="1">
      <stop offset="0%" stop-color="${T.accent}" stop-opacity="0.26"/>
      <stop offset="60%" stop-color="${T.accent}" stop-opacity="0.13"/>
      <stop offset="100%" stop-color="${T.accent}" stop-opacity="0.04"/>
    </linearGradient>
    <radialGradient id="${id}-focus-disc" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${T.alert}" stop-opacity="0.85"/>
      <stop offset="35%" stop-color="${T.accent}" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="${T.accent}" stop-opacity="0.08"/>
    </radialGradient>
  </defs>`;

  const frameBorder = () => {
    const outer = 10;
    const inner = 24;
    const band = inner - outer;
    const corner = (x, y) => `<rect x="${x}" y="${y}" width="${band}" height="${band}" fill="${T.bgEdge}" stroke="${T.ink}" stroke-width="0.75" opacity="0.88"/><rect x="${x + 4}" y="${y + 4}" width="${band - 8}" height="${band - 8}" fill="none" stroke="${T.ink}" stroke-width="0.6" opacity="0.55"/>`;
    return `
      <path d="M ${outer},${outer} H ${W - outer} V ${H - outer} H ${outer} Z M ${inner},${inner} V ${H - inner} H ${W - inner} V ${inner} Z"
        fill="url(#${id}-frame-hatch)" fill-rule="evenodd"/>
      ${corner(outer, outer)}
      ${corner(W - inner, outer)}
      ${corner(outer, H - inner)}
      ${corner(W - inner, H - inner)}
      <rect x="${outer}" y="${outer}" width="${W - outer * 2}" height="${H - outer * 2}" fill="none" stroke="${T.ink}" stroke-width="1.85"/>
      <rect x="${inner}" y="${inner}" width="${W - inner * 2}" height="${H - inner * 2}" fill="none" stroke="${T.ink}" stroke-width="0.8" opacity="0.82"/>
    `;
  };

  const folio = (inner, {
    plateTitle = '', statusText = '', statusWarn = false, note = '', extraDefs = '', interactive, ariaLabel = '',
  } = {}) => {
    const isInteractive = interactive ?? (/data-dm-handle=|data-click=|data-dm-track=/.test(inner));
    const svgRole = isInteractive ? 'group' : 'img';
    const labelAttr = (ariaLabel || plateTitle) ? ` aria-label="${escAttr(ariaLabel || plateTitle)}"` : '';
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="${svgRole}"${labelAttr} xmlns="http://www.w3.org/2000/svg">
      ${defs()}
      ${extraDefs ? `<defs>${extraDefs}</defs>` : ''}
      <rect width="${W}" height="${H}" fill="url(#${id}-vig)"/>
      <rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="url(#${id}-grid)"/>
      <rect width="${W}" height="${H}" filter="url(#${id}-paper)" pointer-events="none"/>
      ${frameBorder()}
      ${plateTitle ? `
        <text x="36" y="48" fill="${T.ink}" font-family="${sans}" font-size="14.5" font-weight="800" letter-spacing="0.05em">${escAttr(plateTitle)}</text>
        ${statusText ? `<text x="${W - 36}" y="48" fill="${statusWarn ? T.alert : T.inkSoft}" text-anchor="end" font-family="${mono}" font-size="13.5" font-weight="700" letter-spacing="0.01em">${escAttr(statusText)}</text>` : ''}
        <line x1="24" y1="58" x2="${W - 24}" y2="58" stroke="${T.ink}" stroke-width="0.7" opacity="0.48"/>
      ` : ''}
      ${inner}
      ${note ? `<text x="36" y="${H - 32}" font-family="${mono}" font-size="13" letter-spacing="0.01em" fill="${T.inkSoft}" opacity="0.92">${escAttr(note)}</text>` : ''}
    </svg>`;
  };

  const arrowHead = (x, y, angleDeg, color = T.ink, len = 8.0, halfW = 2.15) => {
    const r = rad(angleDeg);
    const c = Math.cos(r);
    const s = Math.sin(r);
    const bx = x - len * c;
    const by = y - len * s;
    const p1x = bx - halfW * s;
    const p1y = by + halfW * c;
    const p2x = bx + halfW * s;
    const p2y = by - halfW * c;
    return `<polygon points="${Number(x).toFixed(1)},${Number(y).toFixed(1)} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${color}"/>`;
  };

  const dimH = (x1, x2, yDim, yObj1, yObj2, label, color = T.inkSoft, fontSize = 13) => {
    const dir1 = yDim < yObj1 ? -1 : 1;
    const dir2 = yDim < yObj2 ? -1 : 1;
    const mx = (x1 + x2) / 2;
    return `<g>
      <line x1="${x1}" y1="${yObj1 + dir1 * 3}" x2="${x1}" y2="${yDim + dir1 * 4}" stroke="${color}" stroke-width="0.65"/>
      <line x1="${x2}" y1="${yObj2 + dir2 * 3}" x2="${x2}" y2="${yDim + dir2 * 4}" stroke="${color}" stroke-width="0.65"/>
      <line x1="${x1 + 5}" y1="${yDim}" x2="${x2 - 5}" y2="${yDim}" stroke="${color}" stroke-width="0.75"/>
      ${arrowHead(x1, yDim, 180, color, 7.5, 2.0)}
      ${arrowHead(x2, yDim, 0, color, 7.5, 2.0)}
      <text x="${mx}" y="${yDim - 5}" text-anchor="middle" font-family="${mono}" font-size="${fontSize}" font-weight="600" fill="${T.ink}" ${halo}>${label}</text>
    </g>`;
  };

  const dimV = (y1, y2, xDim, xObj1, xObj2, label, color = T.inkSoft, fontSize = 13) => {
    const dir1 = xDim < xObj1 ? -1 : 1;
    const dir2 = xDim < xObj2 ? -1 : 1;
    const my = (y1 + y2) / 2;
    return `<g>
      <line x1="${xObj1 + dir1 * 3.5}" y1="${y1}" x2="${xDim + dir1 * 4.5}" y2="${y1}" stroke="${color}" stroke-width="0.65"/>
      <line x1="${xObj2 + dir2 * 3.5}" y1="${y2}" x2="${xDim + dir2 * 4.5}" y2="${y2}" stroke="${color}" stroke-width="0.65"/>
      <line x1="${xDim}" y1="${y1 + 5}" x2="${xDim}" y2="${my - 11}" stroke="${color}" stroke-width="0.75"/>
      <line x1="${xDim}" y1="${my + 11}" x2="${xDim}" y2="${y2 - 5}" stroke="${color}" stroke-width="0.75"/>
      ${arrowHead(xDim, y1, -90, color, 7.5, 2.0)}
      ${arrowHead(xDim, y2, 90, color, 7.5, 2.0)}
      <text x="${xDim}" y="${my + 3.5}" text-anchor="middle" font-family="${mono}" font-size="${fontSize}" font-weight="700" fill="${T.ink}" ${halo}>${label}</text>
    </g>`;
  };

  const leader = (tx, ty, ex, ey, sx, label, { color = T.ink, bold = false, dot = false, size = 13 } = {}) => {
    const anchor = sx < ex ? 'end' : 'start';
    const lx = sx < ex ? sx - 7 : sx + 7;
    const ang = deg(Math.atan2(ty - ey, tx - ex));
    const term = dot
      ? `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="2.6" fill="${color}"/>`
      : arrowHead(tx, ty, ang, color, 7.8, 2.1);
    return `<g>
      <polyline points="${tx.toFixed(1)},${ty.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)} ${sx.toFixed(1)},${ey.toFixed(1)}" fill="none" stroke="${color}" stroke-width="0.82"/>
      ${term}
      <text x="${lx.toFixed(1)}" y="${(ey + 4).toFixed(1)}" text-anchor="${anchor}" font-family="${serif}" font-style="italic" font-size="${Math.max(10.5, size)}" font-weight="${bold ? 600 : 400}" fill="${color}" ${halo}>${label}</text>
    </g>`;
  };

  /** Direct-manipulation handle compatible with `direct-manip.js` (`bindSvgDrag`). */
  const dragHandle = (mode, x, y, axis, tipLabel, color = T.accent, activeDrag = null, opts = {}) => {
    const isDrag = activeDrag === mode;
    const arrows = axis === 'x'
      ? `<path d="M-13.5,0 L-10,-2.6 L-10,2.6 Z M13.5,0 L10,-2.6 L10,2.6 Z" fill="${color}"/>`
      : axis === 'y'
        ? `<path d="M0,-13.5 L-2.6,-10 L2.6,-10 Z M0,13.5 L-2.6,10 L2.6,10 Z" fill="${color}"/>`
        : `<path d="M-12,0 L-9.2,-2.2 L-9.2,2.2 Z M12,0 L9.2,-2.2 L9.2,2.2 Z M0,-12 L-2.2,-9.2 L2.2,-9.2 Z M0,12 L-2.2,9.2 L2.2,9.2 Z" fill="${color}"/>`;
    const tipW = Math.max(132, String(tipLabel).length * 8.4 + 22);
    const tipY = opts.tipY ?? (y < 92 ? 28 : -31);
    const ariaName = escAttr(opts.label || tipLabel);
    const ariaRange = [
      opts.min != null ? `aria-valuemin="${escAttr(opts.min)}"` : '',
      opts.max != null ? `aria-valuemax="${escAttr(opts.max)}"` : '',
      opts.now != null ? `aria-valuenow="${escAttr(opts.now)}"` : '',
      opts.valueText ? `aria-valuetext="${escAttr(opts.valueText)}"` : '',
    ].filter(Boolean).join(' ');
    const tipCls = opts.alwaysShowTip ? 'ls-dm-tip is-pinned' : 'ls-dm-tip';
    return `<g class="ls-dm-handle ${isDrag ? 'is-dragging' : ''}" data-dm-handle="${escAttr(mode)}" data-dm-axis="${escAttr(axis)}" data-hx="${Number(x).toFixed(2)}" data-hy="${Number(y).toFixed(2)}" transform="translate(${Number(x).toFixed(1)},${Number(y).toFixed(1)})" role="slider" tabindex="0" aria-label="${ariaName}" ${ariaRange}>
      <circle r="22" fill="transparent"/>
      <circle class="ls-dm-halo" r="${isDrag ? 16.5 : 12.5}" fill="${color}" fill-opacity="0.14" stroke="${color}" stroke-width="0.95" stroke-dasharray="2.5 2"/>
      <g class="ls-dm-arrows">${arrows}</g>
      <circle class="ls-dm-rim" r="${isDrag ? 8.2 : 6.8}" fill="${T.bg}" stroke="${color}" stroke-width="1.75"/>
      <circle r="2.4" fill="${color}"/>
      <g class="${tipCls}" transform="translate(0,${tipY})">
        <rect x="${(-tipW / 2).toFixed(1)}" y="-13" width="${tipW.toFixed(1)}" height="23" rx="2" fill="${T.ink}" stroke="${color}" stroke-width="0.9"/>
        <text x="0" y="2.5" text-anchor="middle" font-family="${mono}" font-size="13" font-weight="700" letter-spacing="0.02em" fill="${T.bg}">${escAttr(tipLabel)}</text>
      </g>
    </g>`;
  };

  /** Transparent click-to-scrub hit track paired with `dragHandle`. */
  const dragTrack = (mode, x, y, w, h, axis = 'x') =>
    `<rect x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" width="${Math.max(8, Number(w)).toFixed(1)}" height="${Math.max(8, Number(h)).toFixed(1)}" fill="transparent" data-dm-track="${escAttr(mode)}" data-dm-axis="${escAttr(axis)}"/>`;

  const medallion = (cx, cy, r, { title = 'DETAIL A', caption = '', inner = '' } = {}) => {
    let ticks = '';
    for (let d = -Math.floor(r * 0.68); d <= Math.floor(r * 0.68); d += 8) {
      if (d === 0) continue;
      const tl = Math.abs(d) % 16 === 0 ? 4.5 : 2.5;
      ticks += `<line x1="${cx + d}" y1="${cy - tl}" x2="${cx + d}" y2="${cy + tl}" stroke="${T.inkSoft}" stroke-width="0.55" opacity="0.65"/>`;
      ticks += `<line x1="${cx - tl}" y1="${cy + d}" x2="${cx + tl}" y2="${cy + d}" stroke="${T.inkSoft}" stroke-width="0.55" opacity="0.65"/>`;
    }
    let knurl = '';
    for (let a = 0; a < 360; a += 10) {
      const r1 = r + 3.2;
      const r2 = r + 6.5;
      const c = Math.cos(rad(a));
      const s = Math.sin(rad(a));
      knurl += `<line x1="${(cx + r1 * c).toFixed(1)}" y1="${(cy + r1 * s).toFixed(1)}" x2="${(cx + r2 * c).toFixed(1)}" y2="${(cy + r2 * s).toFixed(1)}" stroke="${T.ink}" stroke-width="0.65" opacity="0.55"/>`;
    }
    return `<g>
      <text x="${cx}" y="${cy - r - 14}" text-anchor="middle" font-family="${mono}" font-size="10.5" font-weight="700" letter-spacing="0.1em" fill="${T.inkSoft}" ${halo}>${escAttr(title)}</text>
      <circle cx="${cx}" cy="${cy}" r="${r + 6.5}" fill="${T.cartoucheBg}" stroke="${T.ink}" stroke-width="1.5"/>
      ${knurl}
      <circle cx="${cx}" cy="${cy}" r="${r + 2.8}" fill="none" stroke="${T.ink}" stroke-width="0.85"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${T.bg}" stroke="${T.ink}" stroke-width="0.7"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-hatch-sheen)" opacity="0.22"/>
      <line x1="${cx - r + 6}" y1="${cy}" x2="${cx + r - 6}" y2="${cy}" stroke="${T.inkFaint}" stroke-width="0.75"/>
      <line x1="${cx}" y1="${cy - r + 6}" x2="${cx}" y2="${cy + r - 6}" stroke="${T.inkFaint}" stroke-width="0.75"/>
      ${ticks}
      ${inner}
      ${caption ? `<text x="${cx}" y="${cy + r + 18}" text-anchor="middle" font-family="${serif}" font-style="italic" font-size="11.5" fill="${T.inkSoft}" ${halo}>${caption}</text>` : ''}
    </g>`;
  };

  const scaleBar = (x, y, pxLen, label, stops = ['0', '0.5 m', '1.0 m']) => {
    const q = pxLen / 4;
    return `<g transform="translate(${x},${y})" font-family="${mono}" font-size="12.5" fill="${T.inkSoft}">
      <text x="${pxLen}" y="-7" text-anchor="end" letter-spacing="0.05em" font-weight="600">${escAttr(label)}</text>
      <rect x="0" y="0" width="${q}" height="5" fill="${T.ink}"/>
      <rect x="${q}" y="0" width="${q}" height="5" fill="none" stroke="${T.ink}" stroke-width="0.75"/>
      <rect x="${2 * q}" y="0" width="${2 * q}" height="5" fill="${T.ink}"/>
      <text x="0" y="19" text-anchor="middle">${escAttr(stops[0])}</text>
      <text x="${2 * q}" y="19" text-anchor="middle">${escAttr(stops[1])}</text>
      <text x="${pxLen}" y="19" text-anchor="middle">${escAttr(stops[2])}</text>
    </g>`;
  };

  /** Generalized graduated discrete step strip (`LS-D5`: pH, dB, geologic eras, intensity steps). */
  const graduatedStrip = (x, y, w, h, {
    steps = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
    colors = null,
    activeIndex = -1,
    clickable = false,
    actionPrefix = 'step',
  } = {}) => {
    const sw = w / Math.max(1, steps.length);
    return steps.map((lbl, i) => {
      const lum = Math.round(Math.pow(i / Math.max(1, steps.length - 1), 1.35) * 235);
      const fill = Array.isArray(colors) && colors[i] ? colors[i] : `rgb(${lum},${lum},${lum})`;
      const isA = i === activeIndex;
      return `<g ${clickable ? `class="ls-clickable" tabindex="0" role="button" data-click="${escAttr(actionPrefix)}:${i}"` : ''}>
        <rect x="${(x + i * sw).toFixed(1)}" y="${y}" width="${sw.toFixed(1)}" height="${h}" fill="${fill}" stroke="${isA ? T.accent : T.ink}" stroke-width="${isA ? 2.2 : 0.65}"/>
        <text x="${(x + (i + 0.5) * sw).toFixed(1)}" y="${y + h + 15}" fill="${isA ? T.accentText : T.inkSoft}" text-anchor="middle" font-family="${mono}" font-size="10.5" font-weight="${isA ? 700 : 500}">${escAttr(lbl)}</text>
      </g>`;
    }).join('');
  };

  const knurledKnob = (cx, cy, r = 6.8) => {
    let ticks = '';
    for (let a = 0; a < 360; a += 24) {
      const c = Math.cos(rad(a));
      const s = Math.sin(rad(a));
      ticks += `<line x1="${(cx + (r - 2.2) * c).toFixed(1)}" y1="${(cy + (r - 2.2) * s).toFixed(1)}" x2="${(cx + r * c).toFixed(1)}" y2="${(cy + r * s).toFixed(1)}" stroke="${T.ink}" stroke-width="0.6" opacity="0.7"/>`;
    }
    return `<g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${T.accent}" fill-opacity="0.46" stroke="${T.ink}" stroke-width="1.2"/>
      ${ticks}
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.56).toFixed(1)}" fill="none" stroke="${T.ink}" stroke-width="0.55" opacity="0.65"/>
      <circle cx="${cx}" cy="${cy}" r="1.7" fill="${T.ink}"/>
    </g>`;
  };

  const machinedHousing = (x, y, w, h, { hatchName = 'cast', wall = 4.5, rivets = true, fill = T.metalFill, op = 0.42 } = {}) => {
    const rPts = rivets ? [[x + 7, y + 7], [x + w - 7, y + 7], [x + 7, y + h - 7], [x + w - 7, y + h - 7]] : [];
    const rivetSvg = rPts.map(([rx, ry]) => `
      <circle cx="${rx}" cy="${ry}" r="2.2" fill="${T.accent}" fill-opacity="0.65" stroke="${T.ink}" stroke-width="0.75"/>
      <line x1="${rx - 1.5}" y1="${ry - 1.5}" x2="${rx + 1.5}" y2="${ry + 1.5}" stroke="${T.ink}" stroke-width="0.55"/>
    `).join('');
    return `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${fill}" fill-opacity="${op}" stroke="${T.ink}" stroke-width="1.65"/>
      ${hatchName ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${hatch(hatchName)}" opacity="0.28"/>` : ''}
      <rect x="${x + wall}" y="${y + wall}" width="${w - wall * 2}" height="${h - wall * 2}" fill="${T.bg}" fill-opacity="0.78" stroke="${T.ink}" stroke-width="0.75" opacity="0.85"/>
      ${rivetSvg}
    </g>`;
  };

  const logAxisTicks = (x1, x2, y, minExp, maxExp) => {
    const span = maxExp - minExp;
    let out = '';
    for (let e = minExp; e < maxExp; e++) {
      for (let m = 2; m <= 9; m++) {
        const lt = e + Math.log10(m);
        const tx = x1 + ((lt - minExp) / span) * (x2 - x1);
        const h = m === 5 ? 5.5 : 3.2;
        out += `<line x1="${tx.toFixed(1)}" y1="${y}" x2="${tx.toFixed(1)}" y2="${y + h}" stroke="${T.inkSoft}" stroke-width="0.55" opacity="0.72"/>`;
      }
    }
    return out;
  };

  const contactShadow = (cx, y, w) => `
    <g stroke="${T.ink}" stroke-width="0.65" opacity="0.42">
      <line x1="${cx - w * 0.5}" y1="${y + 1.5}" x2="${cx + w * 0.5}" y2="${y + 1.5}"/>
      <line x1="${cx - w * 0.38}" y1="${y + 3.5}" x2="${cx + w * 0.38}" y2="${y + 3.5}"/>
      <line x1="${cx - w * 0.22}" y1="${y + 5.5}" x2="${cx + w * 0.22}" y2="${y + 5.5}"/>
    </g>`;

  const bgLum = colorLuminance(T.bg);
  const t = (x, y, s, { c = T.ink, fill, a = 'middle', size = 12, w = 500, ls = 0, ff = mono, italic = false, halo: haloOpt = true } = {}) => {
    const fillColor = fill ?? c;
    const fgLum = colorLuminance(fillColor);
    const skipHalo = haloOpt === false
      || (bgLum != null && fgLum != null && ((bgLum > 0.65 && fgLum > 0.65) || Math.abs(bgLum - fgLum) < 0.25));
    const haloAttr = skipHalo ? '' : (typeof haloOpt === 'string' ? haloOpt : halo);
    return `<text x="${x}" y="${y}" fill="${fillColor}" text-anchor="${a}" font-family="${ff}" ${italic ? 'font-style="italic"' : ''} font-size="${Math.max(10.5, Number(size) || 10.5)}" font-weight="${w}" ${ls ? `letter-spacing="${ls}"` : ''} ${haloAttr}>${s}</text>`;
  };

  const line = (x1, y1, x2, y2, { c = T.ink, w = 1.1, d = '', o = 1 } = {}) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" ${d ? `stroke-dasharray="${d}"` : ''}/>`;

  const axis = (y, x1 = 44, x2 = W - 44) => line(x1, y, x2, y, { c: T.inkSoft, w: 0.7, d: '14 4 2.5 4', o: 0.62 });
  const hatch = (name) => `url(#${id}-hatch-${name})`;
  const tooth = `filter="url(#${id}-tooth)"`;

  return {
    id, W, H, T, halo, mono, sans, serif, tooth, hatch,
    folio, arrowHead, dimH, dimV, leader, dragHandle, dragTrack,
    medallion, scaleBar, graduatedStrip, knurledKnob, machinedHousing,
    logAxisTicks, contactShadow, t, line, axis,
  };
}
