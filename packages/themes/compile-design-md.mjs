#!/usr/bin/env node
/**
 * Lesson Studio · DESIGN.md Compiler & WCAG AA Contrast Validator
 *
 * Parses a canonical or project-level DESIGN.md containing a fenced
 * ```json design-tokens``` block, merges partial overrides cleanly onto
 * Lesson Studio defaults, validates WCAG 2.1 AA contrast ratios and
 * typography/geometry invariants, and emits:
 *   1. theme.generated.css   — wrapped in `@layer ls.theme`
 *   2. design-contract.json  — machine-readable contract for linters, diagrams & player
 *
 * CLI Usage:
 *   node packages/themes/compile-design-md.mjs [--in DESIGN.md] [--out-css path] [--out-contract path] [--check]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_DESIGN_TOKENS = Object.freeze({
  themeName: 'editorial-monograph',
  version: '1.0.0',
  surfaces: Object.freeze({
    paper: '#F6F6F3',
    paper2: '#EAEAE5',
    plate: '#F4EFE4',
    plateEdge: '#E8E0CC',
    plateAlt: '#172C3D',
    plateAltInk: '#F3EDE0',
    stage: '#111110',
    stageHi: '#1D1B18',
    stageMat: '#232220',
  }),
  ink: Object.freeze({
    paper: '#191816',
    paper2: '#524E46',
    paper3: '#645E55',
    rule: '#D2D2CC',
    stage: '#ECE6DA',
    stageMuted: '#B0A99C',
  }),
  accents: Object.freeze({
    primary: '#C41E25',
    secondary: '#1E63B0',
    tertiary: '#2F6354',
    highlight: '#E4A545',
    comparePaper: '#1E63B0',
    compareStage: '#8FCAFF',
  }),
  semantic: Object.freeze({
    okPaper: '#1F5E32',
    okStage: '#7BD389',
    noPaper: '#A12328',
    noStage: '#E47966',
    varA: '#8C4804',
    varB: '#1B4F70',
    varOut: '#A31D22',
  }),
  diagram: Object.freeze({
    vellumBg: '#F4EFE4',
    vellumInk: '#191816',
    vellumAccent: '#8C4A06',
    vellumSecondary: '#265675',
    vellumTertiary: '#336355',
    blueprintBg: '#172C3D',
    blueprintInk: '#F3EDE0',
    nocturneBg: '#151412',
    nocturneInk: '#ECE6DA',
  }),
  typography: Object.freeze({
    display: '"Archivo", "Arial Narrow", system-ui, sans-serif',
    body: '"Literata", Charter, Georgia, serif',
    mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    hand: '"Permanent Marker", cursive',
    minFontPx: 12,
  }),
  geometry: Object.freeze({
    radiusSharpPx: 2,
    radiusControlPx: 2,
    allowPills: false,
    allowNestedBoxes: false,
    allowEyebrows: false,
    maxInlineStyles: 4,
  }),
  layout: Object.freeze({
    hubShellPx: 1120,
    hubMeasureCh: 66,
    stageAspect: '16 / 9',
  }),
});

const TOKEN_SECTIONS = [
  'surfaces',
  'ink',
  'accents',
  'semantic',
  'diagram',
  'typography',
  'geometry',
  'layout',
];

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Normalize a 3- or 6-digit hex color string into `[r, g, b]` in 0..255.
 * Returns `null` if invalid.
 */
export function hexToRgb(hex) {
  if (typeof hex !== 'string') return null;
  const trimmed = hex.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;
  const raw = trimmed.slice(1);
  if (raw.length === 3) {
    return [
      parseInt(raw[0] + raw[0], 16),
      parseInt(raw[1] + raw[1], 16),
      parseInt(raw[2] + raw[2], 16),
    ];
  }
  return [
    parseInt(raw.slice(0, 2), 16),
    parseInt(raw.slice(2, 4), 16),
    parseInt(raw.slice(4, 6), 16),
  ];
}

/**
 * Compute WCAG 2.1 relative luminance for a hex sRGB color (0.0 = black, 1.0 = white).
 */
export function relativeLuminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) {
    throw new Error(`Invalid hex color for luminance calculation: ${JSON.stringify(hex)}`);
  }
  const linear = rgb.map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045
      ? srgb / 12.92
      : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/**
 * Compute WCAG 2.1 contrast ratio between two hex colors (1.0 .. 21.0).
 */
export function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Deep-merge a partial token override object onto DEFAULT_DESIGN_TOKENS.
 */
export function mergeDesignTokens(partial = {}) {
  if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
    throw new TypeError('Design tokens must be a JSON object.');
  }
  const merged = {
    themeName: typeof partial.themeName === 'string' && partial.themeName.trim()
      ? partial.themeName.trim()
      : DEFAULT_DESIGN_TOKENS.themeName,
    version: typeof partial.version === 'string' && partial.version.trim()
      ? partial.version.trim()
      : DEFAULT_DESIGN_TOKENS.version,
  };
  for (const section of TOKEN_SECTIONS) {
    const baseSection = DEFAULT_DESIGN_TOKENS[section];
    const overrideSection = partial[section];
    if (overrideSection !== undefined && (typeof overrideSection !== 'object' || overrideSection === null || Array.isArray(overrideSection))) {
      throw new TypeError(`Design token section "${section}" must be an object.`);
    }
    merged[section] = {
      ...baseSection,
      ...(overrideSection || {}),
    };
  }
  return merged;
}

/**
 * Extract and parse the fenced ```json design-tokens``` block from a DESIGN.md string,
 * merging partial overrides cleanly onto DEFAULT_DESIGN_TOKENS.
 */
export function parseDesignMd(markdown) {
  if (typeof markdown !== 'string') {
    throw new TypeError('parseDesignMd expects a markdown string.');
  }
  const fenceRe = /```[ \t]*json[ \t]+design-tokens[^\r\n]*\r?\n([\s\S]*?)\r?\n```/i;
  const match = fenceRe.exec(markdown);
  if (!match) {
    throw new Error('No fenced ```json design-tokens``` block found in DESIGN.md.');
  }
  const rawJson = match[1].trim();
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(`Invalid JSON inside \`\`\`json design-tokens\`\`\` block: ${err.message}`);
  }
  return mergeDesignTokens(parsed);
}

const CONTRAST_PAIRS = [
  // Primary reading paper ink pairs (body text >= 4.5:1)
  { id: 'ink.paper/surfaces.paper', fg: ['ink', 'paper'], bg: ['surfaces', 'paper'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.paper/surfaces.paper2', fg: ['ink', 'paper'], bg: ['surfaces', 'paper2'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.paper/surfaces.plate', fg: ['ink', 'paper'], bg: ['surfaces', 'plate'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.paper2/surfaces.paper', fg: ['ink', 'paper2'], bg: ['surfaces', 'paper'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.paper2/surfaces.paper2', fg: ['ink', 'paper2'], bg: ['surfaces', 'paper2'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.paper2/surfaces.plate', fg: ['ink', 'paper2'], bg: ['surfaces', 'plate'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.paper3/surfaces.paper', fg: ['ink', 'paper3'], bg: ['surfaces', 'paper'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.paper3/surfaces.paper2', fg: ['ink', 'paper3'], bg: ['surfaces', 'paper2'], minRatio: 4.5, kind: 'body-text' },

  // Stage ink pairs (body text >= 4.5:1)
  { id: 'ink.stage/surfaces.stage', fg: ['ink', 'stage'], bg: ['surfaces', 'stage'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.stage/surfaces.stageHi', fg: ['ink', 'stage'], bg: ['surfaces', 'stageHi'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.stage/surfaces.stageMat', fg: ['ink', 'stage'], bg: ['surfaces', 'stageMat'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.stageMuted/surfaces.stage', fg: ['ink', 'stageMuted'], bg: ['surfaces', 'stage'], minRatio: 4.5, kind: 'body-text' },
  { id: 'ink.stageMuted/surfaces.stageHi', fg: ['ink', 'stageMuted'], bg: ['surfaces', 'stageHi'], minRatio: 4.5, kind: 'body-text' },

  // Alternate plate pair (body text >= 4.5:1)
  { id: 'surfaces.plateAltInk/surfaces.plateAlt', fg: ['surfaces', 'plateAltInk'], bg: ['surfaces', 'plateAlt'], minRatio: 4.5, kind: 'body-text' },

  // Semantic feedback & equation variable pairs (text >= 4.5:1)
  { id: 'semantic.okPaper/surfaces.paper', fg: ['semantic', 'okPaper'], bg: ['surfaces', 'paper'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.okPaper/surfaces.paper2', fg: ['semantic', 'okPaper'], bg: ['surfaces', 'paper2'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.okStage/surfaces.stage', fg: ['semantic', 'okStage'], bg: ['surfaces', 'stage'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.okStage/surfaces.stageHi', fg: ['semantic', 'okStage'], bg: ['surfaces', 'stageHi'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.noPaper/surfaces.paper', fg: ['semantic', 'noPaper'], bg: ['surfaces', 'paper'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.noPaper/surfaces.paper2', fg: ['semantic', 'noPaper'], bg: ['surfaces', 'paper2'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.noStage/surfaces.stage', fg: ['semantic', 'noStage'], bg: ['surfaces', 'stage'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.noStage/surfaces.stageHi', fg: ['semantic', 'noStage'], bg: ['surfaces', 'stageHi'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.varA/surfaces.paper', fg: ['semantic', 'varA'], bg: ['surfaces', 'paper'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.varB/surfaces.paper', fg: ['semantic', 'varB'], bg: ['surfaces', 'paper'], minRatio: 4.5, kind: 'semantic-text' },
  { id: 'semantic.varOut/surfaces.paper', fg: ['semantic', 'varOut'], bg: ['surfaces', 'paper'], minRatio: 4.5, kind: 'semantic-text' },

  // Diagram substrate pairs (text/ink >= 4.5:1)
  { id: 'diagram.vellumInk/diagram.vellumBg', fg: ['diagram', 'vellumInk'], bg: ['diagram', 'vellumBg'], minRatio: 4.5, kind: 'diagram-text' },
  { id: 'diagram.vellumAccent/diagram.vellumBg', fg: ['diagram', 'vellumAccent'], bg: ['diagram', 'vellumBg'], minRatio: 4.5, kind: 'diagram-text' },
  { id: 'diagram.vellumSecondary/diagram.vellumBg', fg: ['diagram', 'vellumSecondary'], bg: ['diagram', 'vellumBg'], minRatio: 4.5, kind: 'diagram-text' },
  { id: 'diagram.vellumTertiary/diagram.vellumBg', fg: ['diagram', 'vellumTertiary'], bg: ['diagram', 'vellumBg'], minRatio: 4.5, kind: 'diagram-text' },
  { id: 'diagram.blueprintInk/diagram.blueprintBg', fg: ['diagram', 'blueprintInk'], bg: ['diagram', 'blueprintBg'], minRatio: 4.5, kind: 'diagram-text' },
  { id: 'diagram.nocturneInk/diagram.nocturneBg', fg: ['diagram', 'nocturneInk'], bg: ['diagram', 'nocturneBg'], minRatio: 4.5, kind: 'diagram-text' },

  // UI & large accents (>= 3.0:1 WCAG AA non-text / large UI)
  { id: 'accents.primary/surfaces.paper', fg: ['accents', 'primary'], bg: ['surfaces', 'paper'], minRatio: 3.0, kind: 'ui-accent' },
  { id: 'accents.primary/surfaces.paper2', fg: ['accents', 'primary'], bg: ['surfaces', 'paper2'], minRatio: 3.0, kind: 'ui-accent' },
  { id: 'accents.secondary/surfaces.paper', fg: ['accents', 'secondary'], bg: ['surfaces', 'paper'], minRatio: 3.0, kind: 'ui-accent' },
  { id: 'accents.tertiary/surfaces.paper', fg: ['accents', 'tertiary'], bg: ['surfaces', 'paper'], minRatio: 3.0, kind: 'ui-accent' },
  { id: 'accents.comparePaper/surfaces.paper', fg: ['accents', 'comparePaper'], bg: ['surfaces', 'paper'], minRatio: 3.0, kind: 'ui-accent' },
  { id: 'accents.highlight/surfaces.stage', fg: ['accents', 'highlight'], bg: ['surfaces', 'stage'], minRatio: 3.0, kind: 'ui-accent' },
  { id: 'accents.highlight/surfaces.stageHi', fg: ['accents', 'highlight'], bg: ['surfaces', 'stageHi'], minRatio: 3.0, kind: 'ui-accent' },
  { id: 'accents.compareStage/surfaces.stage', fg: ['accents', 'compareStage'], bg: ['surfaces', 'stage'], minRatio: 3.0, kind: 'ui-accent' },
  { id: 'accents.compareStage/surfaces.stageHi', fg: ['accents', 'compareStage'], bg: ['surfaces', 'stageHi'], minRatio: 3.0, kind: 'ui-accent' },
];

const COLOR_SECTIONS = ['surfaces', 'ink', 'accents', 'semantic', 'diagram'];

/**
 * Validate a merged Lesson Studio token specification for structural completeness,
 * valid hex colors, WCAG 2.1 AA contrast ratios, typography floor (minFontPx >= 12),
 * and geometry/layout invariants.
 */
export function validateDesignTokens(rawTokens) {
  const tokens = mergeDesignTokens(rawTokens);
  const errors = [];
  const warnings = [];
  const checks = [];

  // 1. Validate color hex syntax across all color sections
  for (const section of COLOR_SECTIONS) {
    for (const [key, value] of Object.entries(tokens[section])) {
      if (!hexToRgb(value)) {
        errors.push({
          code: 'INVALID_COLOR',
          token: `${section}.${key}`,
          value,
          message: `Token "${section}.${key}" must be a valid #RGB or #RRGGBB hex color (received ${JSON.stringify(value)}).`,
        });
      }
    }
  }

  // 2. Validate WCAG 2.1 contrast pairs
  for (const spec of CONTRAST_PAIRS) {
    const fg = tokens[spec.fg[0]]?.[spec.fg[1]];
    const bg = tokens[spec.bg[0]]?.[spec.bg[1]];
    if (!hexToRgb(fg) || !hexToRgb(bg)) continue;

    const ratio = Number(contrastRatio(fg, bg).toFixed(2));
    const pass = ratio >= spec.minRatio;
    const fgToken = `${spec.fg[0]}.${spec.fg[1]}`;
    const bgToken = `${spec.bg[0]}.${spec.bg[1]}`;

    checks.push({
      id: spec.id,
      fgToken,
      bgToken,
      fg,
      bg,
      ratio,
      minRatio: spec.minRatio,
      kind: spec.kind,
      pass,
    });

    if (!pass) {
      errors.push({
        code: 'CONTRAST_FAIL',
        pair: spec.id,
        fgToken,
        bgToken,
        fg,
        bg,
        ratio,
        minRatio: spec.minRatio,
        message: `WCAG AA contrast failure for ${fgToken} (${fg}) on ${bgToken} (${bg}): ${ratio.toFixed(2)}:1 < required ${spec.minRatio.toFixed(1)}:1 (${spec.kind}). Darken or lighten one token to reach >= ${spec.minRatio.toFixed(1)}:1.`,
      });
    }
  }

  // 3. Validate typography stacks and >= 12px floor
  const { typography } = tokens;
  for (const fontKey of ['display', 'body', 'mono', 'hand']) {
    if (typeof typography[fontKey] !== 'string' || !typography[fontKey].trim()) {
      errors.push({
        code: 'INVALID_FONT',
        token: `typography.${fontKey}`,
        message: `Token "typography.${fontKey}" must be a non-empty CSS font-family stack.`,
      });
    }
  }
  if (typeof typography.minFontPx !== 'number' || !Number.isFinite(typography.minFontPx) || typography.minFontPx < 12) {
    errors.push({
      code: 'MIN_FONT_FLOOR',
      token: 'typography.minFontPx',
      value: typography.minFontPx,
      message: `Token "typography.minFontPx" must be a number >= 12 (received ${JSON.stringify(typography.minFontPx)}).`,
    });
  }

  // 4. Validate geometry invariants
  const { geometry } = tokens;
  for (const numKey of ['radiusSharpPx', 'radiusControlPx', 'maxInlineStyles']) {
    if (typeof geometry[numKey] !== 'number' || !Number.isFinite(geometry[numKey]) || geometry[numKey] < 0) {
      errors.push({
        code: 'INVALID_GEOMETRY',
        token: `geometry.${numKey}`,
        value: geometry[numKey],
        message: `Token "geometry.${numKey}" must be a non-negative number.`,
      });
    }
  }
  for (const boolKey of ['allowPills', 'allowNestedBoxes', 'allowEyebrows']) {
    if (typeof geometry[boolKey] !== 'boolean') {
      errors.push({
        code: 'INVALID_GEOMETRY',
        token: `geometry.${boolKey}`,
        value: geometry[boolKey],
        message: `Token "geometry.${boolKey}" must be a boolean.`,
      });
    }
  }

  // 5. Validate layout tokens
  const { layout } = tokens;
  if (typeof layout.hubShellPx !== 'number' || !Number.isFinite(layout.hubShellPx) || layout.hubShellPx < 640) {
    errors.push({
      code: 'INVALID_LAYOUT',
      token: 'layout.hubShellPx',
      value: layout.hubShellPx,
      message: `Token "layout.hubShellPx" must be a number >= 640 (received ${JSON.stringify(layout.hubShellPx)}).`,
    });
  }
  if (typeof layout.hubMeasureCh !== 'number' || !Number.isFinite(layout.hubMeasureCh) || layout.hubMeasureCh < 40) {
    errors.push({
      code: 'INVALID_LAYOUT',
      token: 'layout.hubMeasureCh',
      value: layout.hubMeasureCh,
      message: `Token "layout.hubMeasureCh" must be a number >= 40 (received ${JSON.stringify(layout.hubMeasureCh)}).`,
    });
  }
  if (typeof layout.stageAspect !== 'string' || !/^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(layout.stageAspect.trim())) {
    errors.push({
      code: 'INVALID_LAYOUT',
      token: 'layout.stageAspect',
      value: layout.stageAspect,
      message: `Token "layout.stageAspect" must be an aspect ratio like "16 / 9" (received ${JSON.stringify(layout.stageAspect)}).`,
    });
  }

  // Soft warning if pure black or pure white is used on primary surfaces/inks
  const pureExtremes = [
    ['surfaces.paper', tokens.surfaces.paper],
    ['surfaces.stage', tokens.surfaces.stage],
    ['ink.paper', tokens.ink.paper],
    ['ink.stage', tokens.ink.stage],
  ];
  for (const [label, hex] of pureExtremes) {
    const upper = String(hex || '').toUpperCase();
    if (upper === '#000000' || upper === '#000' || upper === '#FFFFFF' || upper === '#FFF') {
      warnings.push({
        code: 'PURE_EXTREME',
        token: label,
        value: hex,
        message: `Token "${label}" uses pure ${upper}; consider a slightly tempered neutral for comfortable extended reading.`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    checks,
  };
}

/**
 * Emit `@layer ls.theme` CSS custom properties from validated Lesson Studio tokens.
 */
export function generateThemeCss(rawTokens) {
  const t = mergeDesignTokens(rawTokens);
  const lines = [
    `/* Generated by Lesson Studio compile-design-md.mjs — Theme: ${t.themeName} (${t.version}) */`,
    `@layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme;`,
    ``,
    `@layer ls.theme {`,
    `  :root {`,
    `    /* Surfaces — Three-Surface Rule */`,
    `    --ls-surface-paper: ${t.surfaces.paper};`,
    `    --ls-surface-paper-2: ${t.surfaces.paper2};`,
    `    --ls-surface-plate: ${t.surfaces.plate};`,
    `    --ls-surface-plate-edge: ${t.surfaces.plateEdge};`,
    `    --ls-surface-plate-alt: ${t.surfaces.plateAlt};`,
    `    --ls-surface-plate-alt-ink: ${t.surfaces.plateAltInk};`,
    `    --ls-surface-stage: ${t.surfaces.stage};`,
    `    --ls-surface-stage-hi: ${t.surfaces.stageHi};`,
    `    --ls-surface-stage-mat: ${t.surfaces.stageMat};`,
    ``,
    `    /* Inks & Rules */`,
    `    --ls-ink-paper: ${t.ink.paper};`,
    `    --ls-ink-paper-2: ${t.ink.paper2};`,
    `    --ls-ink-paper-3: ${t.ink.paper3};`,
    `    --ls-ink-rule: ${t.ink.rule};`,
    `    --ls-ink-stage: ${t.ink.stage};`,
    `    --ls-ink-stage-muted: ${t.ink.stageMuted};`,
    ``,
    `    /* Accents — Single-Meaning Discipline */`,
    `    --ls-accent-primary: ${t.accents.primary};`,
    `    --ls-accent-secondary: ${t.accents.secondary};`,
    `    --ls-accent-tertiary: ${t.accents.tertiary};`,
    `    --ls-accent-highlight: ${t.accents.highlight};`,
    `    --ls-accent-compare-paper: ${t.accents.comparePaper};`,
    `    --ls-accent-compare-stage: ${t.accents.compareStage};`,
    ``,
    `    /* Semantic Feedback & Equation Variable Roles */`,
    `    --ls-semantic-ok-paper: ${t.semantic.okPaper};`,
    `    --ls-semantic-ok-stage: ${t.semantic.okStage};`,
    `    --ls-semantic-no-paper: ${t.semantic.noPaper};`,
    `    --ls-semantic-no-stage: ${t.semantic.noStage};`,
    `    --ls-var-a: ${t.semantic.varA};`,
    `    --ls-var-b: ${t.semantic.varB};`,
    `    --ls-var-out: ${t.semantic.varOut};`,
    ``,
    `    /* Diagram Substrates */`,
    `    --ls-diagram-vellum-bg: ${t.diagram.vellumBg};`,
    `    --ls-diagram-vellum-ink: ${t.diagram.vellumInk};`,
    `    --ls-diagram-vellum-accent: ${t.diagram.vellumAccent};`,
    `    --ls-diagram-vellum-secondary: ${t.diagram.vellumSecondary};`,
    `    --ls-diagram-vellum-tertiary: ${t.diagram.vellumTertiary};`,
    `    --ls-diagram-blueprint-bg: ${t.diagram.blueprintBg};`,
    `    --ls-diagram-blueprint-ink: ${t.diagram.blueprintInk};`,
    `    --ls-diagram-nocturne-bg: ${t.diagram.nocturneBg};`,
    `    --ls-diagram-nocturne-ink: ${t.diagram.nocturneInk};`,
    ``,
    `    /* Typography */`,
    `    --ls-font-display: ${t.typography.display};`,
    `    --ls-font-body: ${t.typography.body};`,
    `    --ls-font-mono: ${t.typography.mono};`,
    `    --ls-font-hand: ${t.typography.hand};`,
    `    --ls-min-font-px: ${t.typography.minFontPx}px;`,
    ``,
    `    /* Geometry & Layout */`,
    `    --ls-radius-sharp: ${t.geometry.radiusSharpPx}px;`,
    `    --ls-radius-control: ${t.geometry.radiusControlPx}px;`,
    `    --ls-hub-shell-px: ${t.layout.hubShellPx}px;`,
    `    --ls-hub-measure-ch: ${t.layout.hubMeasureCh}ch;`,
    `    --ls-stage-aspect: ${t.layout.stageAspect};`,
    ``,
    `    /* Canonical Short Aliases */`,
    `    --ls-paper: var(--ls-surface-paper);`,
    `    --ls-paper-2: var(--ls-surface-paper-2);`,
    `    --ls-plate: var(--ls-surface-plate);`,
    `    --ls-plate-edge: var(--ls-surface-plate-edge);`,
    `    --ls-stage: var(--ls-surface-stage);`,
    `    --ls-stage-hi: var(--ls-surface-stage-hi);`,
    `    --ls-stage-mat: var(--ls-surface-stage-mat);`,
    `    --ls-ink: var(--ls-ink-paper);`,
    `    --ls-ink-2: var(--ls-ink-paper-2);`,
    `    --ls-ink-3: var(--ls-ink-paper-3);`,
    `    --ls-rule: var(--ls-ink-rule);`,
    `    --ls-accent: var(--ls-accent-primary);`,
    `    --ls-highlight: var(--ls-accent-highlight);`,
    `  }`,
    `}`,
    ``,
  ];
  return lines.join('\n');
}

/**
 * Build the machine-readable design-contract.json object consumed by linters,
 * diagram engines, and the 16:9 lesson player.
 */
export function generateDesignContract(rawTokens, validation = null) {
  const tokens = mergeDesignTokens(rawTokens);
  const report = validation || validateDesignTokens(tokens);
  return {
    schemaVersion: 1,
    themeName: tokens.themeName,
    version: tokens.version,
    tokens,
    guardrails: {
      minFontPx: tokens.typography.minFontPx,
      radiusSharpPx: tokens.geometry.radiusSharpPx,
      radiusControlPx: tokens.geometry.radiusControlPx,
      allowPills: tokens.geometry.allowPills,
      allowNestedBoxes: tokens.geometry.allowNestedBoxes,
      allowEyebrows: tokens.geometry.allowEyebrows,
      maxInlineStyles: tokens.geometry.maxInlineStyles,
      stageAspect: tokens.layout.stageAspect,
      hubShellPx: tokens.layout.hubShellPx,
      hubMeasureCh: tokens.layout.hubMeasureCh,
    },
    contrastReport: {
      valid: report.valid,
      pairCount: report.checks.length,
      minObservedBodyRatio: report.checks
        .filter((c) => c.minRatio >= 4.5)
        .reduce((min, c) => Math.min(min, c.ratio), Infinity),
      minObservedAccentRatio: report.checks
        .filter((c) => c.minRatio < 4.5)
        .reduce((min, c) => Math.min(min, c.ratio), Infinity),
      checks: report.checks,
    },
  };
}

/**
 * Compile a DESIGN.md file on disk into theme.generated.css and design-contract.json.
 * When `check: true`, validates without writing files.
 */
export function compileDesignMd({
  inputPath = 'DESIGN.md',
  outCssPath = null,
  outContractPath = null,
  check = false,
} = {}) {
  const resolvedInput = path.resolve(inputPath);
  if (!fs.existsSync(resolvedInput)) {
    throw new Error(`DESIGN.md not found at ${resolvedInput}`);
  }

  const markdown = fs.readFileSync(resolvedInput, 'utf8');
  const tokens = parseDesignMd(markdown);
  const validation = validateDesignTokens(tokens);
  const css = generateThemeCss(tokens);
  const contract = generateDesignContract(tokens, validation);

  const written = { cssPath: null, contractPath: null };

  if (validation.valid && !check) {
    if (outCssPath) {
      const targetCss = path.resolve(outCssPath);
      fs.mkdirSync(path.dirname(targetCss), { recursive: true });
      fs.writeFileSync(targetCss, css, 'utf8');
      written.cssPath = targetCss;
    }
    if (outContractPath) {
      const targetContract = path.resolve(outContractPath);
      fs.mkdirSync(path.dirname(targetContract), { recursive: true });
      fs.writeFileSync(targetContract, `${JSON.stringify(contract, null, 2)}\n`, 'utf8');
      written.contractPath = targetContract;
    }
  }

  return {
    valid: validation.valid,
    tokens,
    validation,
    css,
    contract,
    written,
  };
}

function parseCliArgs(argv) {
  const opts = {
    inputPath: 'DESIGN.md',
    outCssPath: null,
    outContractPath: null,
    check: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--in' && argv[i + 1]) {
      opts.inputPath = argv[++i];
    } else if (arg === '--out-css' && argv[i + 1]) {
      opts.outCssPath = argv[++i];
    } else if (arg === '--out-contract' && argv[i + 1]) {
      opts.outContractPath = argv[++i];
    } else if (arg === '--check') {
      opts.check = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(
        'Usage: node packages/themes/compile-design-md.mjs [--in DESIGN.md] [--out-css path] [--out-contract path] [--check]'
      );
      process.exit(0);
    }
    const result = compileDesignMd(opts);
    if (!result.valid) {
      console.error(`FAIL: DESIGN.md validation failed (${result.validation.errors.length} error(s)):\n`);
      for (const err of result.validation.errors) {
        console.error(`  [${err.code}] ${err.message}`);
      }
      process.exit(1);
    }
    const bodyMin = result.contract.contrastReport.minObservedBodyRatio;
    const accMin = result.contract.contrastReport.minObservedAccentRatio;
    console.log(
      `PASS: Theme "${result.tokens.themeName}" (${result.tokens.version}) validated — ` +
      `${result.validation.checks.length} WCAG AA contrast checks passed ` +
      `(min body ${bodyMin.toFixed(2)}:1, min accent ${accMin.toFixed(2)}:1, minFontPx ${result.tokens.typography.minFontPx}px).`
    );
    if (result.validation.warnings.length > 0) {
      for (const w of result.validation.warnings) {
        console.warn(`  [WARN:${w.code}] ${w.message}`);
      }
    }
    if (result.written.cssPath) {
      console.log(`  Wrote CSS:      ${result.written.cssPath}`);
    }
    if (result.written.contractPath) {
      console.log(`  Wrote Contract: ${result.written.contractPath}`);
    }
    process.exit(0);
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    process.exit(1);
  }
}
