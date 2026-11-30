#!/usr/bin/env node
/**
 * Lesson Studio · Editorial Illustration & Plate Generator (image-gen.mjs)
 *
 * Generates original course illustrations and editorial plates via Gemini image models
 * (Nano Banana / gemini-3-pro-image), writes an uncropped `.webp` + companion provenance `.json`,
 * and optionally injects palette guidance from `design-contract.json` or `DESIGN.md`.
 *
 * Usage:
 *   node packages/scripts/assets/image-gen.mjs <name> "<prompt>" \
 *     [--config domain.config.json] [--design-contract design-contract.json] \
 *     [--out-dir <dir>] [--raw-dir <dir>] [--model gemini-3-pro-image] \
 *     [--aspect 4:3] [--size 1600] [--ref <path>] [--style-rules "<rules>"]
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDomainConfigNode } from '../../domain-adapter/load-config.js';
import { parseDesignMd } from '../../themes/compile-design-md.mjs';

const __filename = fileURLToPath(import.meta.url);
const CWEBP_BIN = existsSync('/opt/homebrew/bin/cwebp') ? '/opt/homebrew/bin/cwebp' : 'cwebp';

const DEFAULT_STYLE_RULES =
  'Crisp editorial plate quality. No logos, no brand names, no watermarks, and no incidental lettering except explicitly requested diagram labels or scale markings. Full-bleed edge-to-edge composition with zero artificial borders, zero frames, and zero UI overlays.';

export function loadDesignTokens(contractOrMdPath) {
  if (!contractOrMdPath) return null;
  const abs = resolve(contractOrMdPath);
  if (!existsSync(abs)) {
    throw new Error(`Design contract / DESIGN.md file not found: ${abs}`);
  }
  const raw = readFileSync(abs, 'utf8');
  if (abs.toLowerCase().endsWith('.md')) {
    return { source: abs, tokens: parseDesignMd(raw) };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in design contract (${abs}): ${err.message}`);
  }
  const tokens = parsed.tokens || parsed;
  return { source: abs, tokens };
}

export function buildPaletteGuidance(tokens) {
  if (!tokens || typeof tokens !== 'object') return '';
  const surfaces = tokens.surfaces || {};
  const ink = tokens.ink || {};
  const accents = tokens.accents || {};
  const parts = [];
  if (surfaces.paper || surfaces.plate) {
    parts.push(`light paper/plate surfaces (${surfaces.plate || surfaces.paper})`);
  }
  if (surfaces.stage) {
    parts.push(`deep neutral stage (${surfaces.stage})`);
  }
  if (ink.paper) {
    parts.push(`primary ink (${ink.paper})`);
  }
  const accentList = [accents.primary, accents.secondary, accents.tertiary, accents.highlight].filter(Boolean);
  if (accentList.length) {
    parts.push(`disciplined accents (${accentList.join(', ')})`);
  }
  if (!parts.length) return '';
  return ` Palette guidance from theme "${tokens.themeName || 'custom'}": harmonize with ${parts.join('; ')}.`;
}

function resolveGeminiApiKey() {
  const envKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (envKey) return envKey;
  if (process.platform === 'darwin') {
    try {
      const kc = execFileSync('security', ['find-generic-password', '-s', 'GEMINI_API_KEY', '-w'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (kc) return kc;
    } catch (err) {
      throw new Error(
        `Missing GEMINI_API_KEY in environment and macOS Keychain lookup failed (${err.message}). Set GEMINI_API_KEY and retry.`
      );
    }
  }
  throw new Error('Missing GEMINI_API_KEY environment variable.');
}

function parseCli(argv) {
  const refs = [];
  const positionals = [];
  const opts = {};
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      help = true;
    } else if (a === '--ref' && argv[i + 1]) {
      refs.push(argv[++i]);
    } else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) {
        opts[a.slice(2, eq)] = a.slice(eq + 1);
      } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        opts[a.slice(2)] = argv[++i];
      } else {
        opts[a.slice(2)] = true;
      }
    } else {
      positionals.push(a);
    }
  }
  return { help, positionals, refs, opts };
}

function printHelp() {
  console.log(`Lesson Studio · Editorial Illustration & Plate Generator (image-gen.mjs)

Usage:
  node packages/scripts/assets/image-gen.mjs <name> "<prompt>" [options]

Options:
  --config <path>           Path to domain.config.json (optional)
  --design-contract <path>  Path to design-contract.json or DESIGN.md for palette guidance
  --out-dir <dir>           Output directory for .webp and companion .json
  --raw-dir <dir>           Directory for raw archival PNG (default: ./scratch/generated-images)
  --model <id>              Gemini image model (default: gemini-3-pro-image)
  --aspect <ratio>          Aspect ratio e.g. 4:3, 16:9, 1:1 (default: 4:3)
  --size <px>               Max output width in px for cwebp (default: 1600)
  --ref <path>              Optional reference image (repeatable)
  --style-rules "<text>"    Override default editorial plate rules
  --help, -h                Show this help message
`);
}

async function main() {
  const { help, positionals, refs, opts } = parseCli(process.argv.slice(2));
  if (help) {
    printHelp();
    process.exit(0);
  }

  const [name, prompt] = positionals;
  if (!name || !prompt) {
    printHelp();
    console.error('Error: <name> and "<prompt>" are required.');
    process.exit(1);
  }

  const config = await loadDomainConfigNode(opts.config, { allowMissing: !opts.config });
  const baseDir = config._meta?.configDir || process.cwd();
  const assetBasePath = `/${String(config.assetBasePath || '/assets/lessons/').replace(/^\/+|\/+$/g, '')}/`;

  const contractPath = opts['design-contract'] || (opts.config && config.designMdPath ? resolve(baseDir, config.designMdPath) : null);
  const designLoaded = contractPath && existsSync(resolve(contractPath)) ? loadDesignTokens(contractPath) : null;
  const paletteGuidance = designLoaded ? buildPaletteGuidance(designLoaded.tokens) : '';

  const model = String(opts.model || 'gemini-3-pro-image');
  const aspect = String(opts.aspect || '4:3');
  const size = Math.max(400, Math.min(3200, Number(opts.size) || 1600));
  const styleRules = typeof opts['style-rules'] === 'string' ? opts['style-rules'] : DEFAULT_STYLE_RULES;

  const key = resolveGeminiApiKey();

  const parts = [];
  const resolvedRefs = [];
  for (const r of refs) {
    const absRef = resolve(r);
    if (!existsSync(absRef)) {
      throw new Error(`Reference image not found: ${absRef}`);
    }
    const ext = extname(absRef).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    parts.push({ inlineData: { mimeType, data: readFileSync(absRef).toString('base64') } });
    resolvedRefs.push(absRef);
  }

  const fullPrompt = `${prompt.trim()} ${styleRules.trim()}${paletteGuidance}`.trim();
  parts.push({ text: fullPrompt });

  const body = {
    contents: [{ parts }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: aspect } },
  };

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}: ${json?.error?.message || JSON.stringify(json).slice(0, 500)}`);
  }

  const imgPart = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (!imgPart) {
    throw new Error(`No image returned by ${model}: ${JSON.stringify(json).slice(0, 600)}`);
  }

  const outDir = resolve(opts['out-dir'] || join(baseDir, 'site', assetBasePath.replace(/^\//, ''), 'img', 'lesson'));
  const rawDir = resolve(opts['raw-dir'] || join(baseDir, 'scratch', 'generated-images'));
  mkdirSync(outDir, { recursive: true });
  mkdirSync(rawDir, { recursive: true });

  const pngPath = resolve(rawDir, `${name}.png`);
  const webpPath = resolve(outDir, `${name}.webp`);
  const jsonPath = resolve(outDir, `${name}.json`);

  writeFileSync(pngPath, Buffer.from(imgPart.inlineData.data, 'base64'));
  execFileSync(CWEBP_BIN, ['-quiet', '-q', '84', '-resize', String(size), '0', pngPath, '-o', webpPath]);

  const provenance = {
    name,
    kind: 'editorial-illustration',
    synthetic: true,
    projectId: config.projectId,
    model,
    aspect,
    prompt,
    rules: styleRules.trim(),
    ...(designLoaded ? { designContract: designLoaded.source, themeName: designLoaded.tokens?.themeName || null } : {}),
    ...(paletteGuidance ? { paletteGuidance: paletteGuidance.trim() } : {}),
    ...(resolvedRefs.length ? { references: resolvedRefs } : {}),
    made: new Date().toISOString().slice(0, 10),
  };

  writeFileSync(jsonPath, `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${webpPath} (provenance: ${jsonPath}, raw PNG: ${pngPath})`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMain) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
