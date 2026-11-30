#!/usr/bin/env node
/**
 * Lesson Studio · Multi-Reference Studio Object Synthesizer (studio-object.mjs)
 *
 * Feeds 1–5 real multi-angle reference images + a clean studio brief into Nano Banana
 * (`gemini-nano-banana-2.1`) to produce glare-free, faithful object plates with
 * `"kind": "studio-reconstruction"` companion provenance JSON.
 *
 * Resolves `--bg dark|light|custom` surface hex colors directly from `design-contract.json`
 * (or `DESIGN.md`) when provided!
 *
 * Usage:
 *   node packages/scripts/assets/studio-object.mjs <name> "<object description>" \
 *     --ref refs/view1.jpg [--ref refs/view2.jpg ...] \
 *     [--bg dark|light|custom] [--bg-hex "#172C3D"] \
 *     [--design-contract design-contract.json] [--config domain.config.json] \
 *     [--out-dir <dir>] [--aspect 4:3] [--size 1600] [--model gemini-nano-banana-2.1]
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDomainConfigNode } from '../../domain-adapter/load-config.js';
import { loadDesignTokens } from './image-gen.mjs';

const __filename = fileURLToPath(import.meta.url);
const CWEBP_BIN = existsSync('/opt/homebrew/bin/cwebp') ? '/opt/homebrew/bin/cwebp' : 'cwebp';
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Resolve studio sweep background mode & hex color from `design-contract.json` surfaces.
 */
export function resolveBackgroundSurface(bgMode = 'dark', { bgHex = '', tokens = null } = {}) {
  const mode = String(bgMode || 'dark').trim().toLowerCase();
  const surfaces = tokens?.surfaces || {};

  if (HEX_RE.test(mode)) {
    return {
      mode: 'custom',
      hex: mode.toUpperCase(),
      description: `a clean, uniform seamless matte studio sweep (${mode.toUpperCase()}) with a soft subtle contact shadow directly beneath the base`,
    };
  }
  if (mode === 'light') {
    const hex = (surfaces.plate || surfaces.paper || '#F4EFE4').toUpperCase();
    return {
      mode: 'light',
      hex,
      description: `a clean, uniform light matte archival plate sweep (${hex}) with a soft subtle contact shadow directly beneath the base`,
    };
  }
  if (mode === 'dark') {
    const hex = (surfaces.stage || '#111110').toUpperCase();
    return {
      mode: 'dark',
      hex,
      description: `a clean, uniform seamless matte dark neutral studio sweep (${hex}) with a soft subtle contact shadow directly beneath the base`,
    };
  }
  if (mode === 'custom') {
    const customHex = String(bgHex || '').trim();
    if (!HEX_RE.test(customHex)) {
      throw new Error(`--bg custom requires a valid hex color via --bg-hex <#RGB|#RRGGBB> (received "${customHex}").`);
    }
    return {
      mode: 'custom',
      hex: customHex.toUpperCase(),
      description: `a clean, uniform seamless matte studio sweep (${customHex.toUpperCase()}) with a soft subtle contact shadow directly beneath the base`,
    };
  }
  throw new Error(`Invalid --bg "${bgMode}". Expected dark | light | custom (or a #RRGGBB hex color).`);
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
  return { help, refs, positionals, opts };
}

function printHelp() {
  console.log(`Lesson Studio · Multi-Reference Studio Object Synthesizer (studio-object.mjs)

Usage:
  node packages/scripts/assets/studio-object.mjs <name> "<object description>" \\
    --ref <img1> [--ref <img2> ... up to 5] [options]

Options:
  --ref <path>              Reference view image (1 to 5 images required)
  --bg <mode>               Background sweep: dark | light | custom (default: dark)
  --bg-hex <#RRGGBB>        Hex color when --bg custom is used
  --design-contract <path>  Path to design-contract.json or DESIGN.md (resolves dark/light surface hex)
  --config <path>           Path to domain.config.json
  --out-dir <dir>           Output directory for .webp and companion .json
  --raw-dir <dir>           Directory for raw PNG output (default: ./scratch/studio-objects)
  --aspect <ratio>          Aspect ratio (default: 4:3)
  --size <px>               Max output width in px (default: 1600)
  --model <id>              Gemini image model (default: gemini-nano-banana-2.1)
  --help, -h                Show this help message
`);
}

async function main() {
  const { help, refs, positionals, opts } = parseCli(process.argv.slice(2));
  if (help) {
    printHelp();
    process.exit(0);
  }

  const [name, desc] = positionals;
  if (!name || !desc) {
    printHelp();
    console.error('Error: <name> and "<object description>" are required.');
    process.exit(1);
  }
  if (refs.length < 1 || refs.length > 5) {
    console.error(`Error: Provide between 1 and 5 --ref reference images (received ${refs.length}).`);
    process.exit(1);
  }

  const config = await loadDomainConfigNode(opts.config, { allowMissing: !opts.config });
  const baseDir = config._meta?.configDir || process.cwd();
  const assetBasePath = `/${String(config.assetBasePath || '/assets/lessons/').replace(/^\/+|\/+$/g, '')}/`;

  const contractPath = opts['design-contract'] || (opts.config && config.designMdPath ? resolve(baseDir, config.designMdPath) : null);
  const designLoaded = contractPath && existsSync(resolve(contractPath)) ? loadDesignTokens(contractPath) : null;

  const bg = resolveBackgroundSurface(opts.bg || 'dark', {
    bgHex: opts['bg-hex'] || '',
    tokens: designLoaded?.tokens || null,
  });

  const aspect = String(opts.aspect || '4:3');
  const model = String(opts.model || 'gemini-nano-banana-2.1');
  const size = Math.max(400, Math.min(3200, Number(opts.size) || 1600));
  const key = resolveGeminiApiKey();

  const fullPrompt = [
    `Using the provided real reference images strictly for exact physical silhouette, proportions, materials, fittings, and structural detail, create a museum-grade studio product photograph of: ${desc}.`,
    `Place the object centered with generous breathing room on ${bg.description}.`,
    'Soft directional studio lighting from upper left with controlled natural specular highlights and authentic surface patina.',
    'Eliminate all museum display-case glass reflections, background clutter, floor tiles, exhibit placards, and modern logos or watermarks. Full-bleed edge-to-edge composition with zero borders, zero text, and zero UI.',
  ].join(' ');

  const parts = [];
  const resolvedRefs = [];
  for (const r of refs) {
    const abs = resolve(r);
    if (!existsSync(abs)) {
      throw new Error(`Reference image not found: ${abs}`);
    }
    const ext = extname(abs).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    parts.push({ inlineData: { mimeType, data: readFileSync(abs).toString('base64') } });
    resolvedRefs.push(abs);
  }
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
    throw new Error(`Gemini API HTTP ${res.status}: ${json?.error?.message || JSON.stringify(json).slice(0, 600)}`);
  }

  const imgPart = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (!imgPart) {
    throw new Error(`Image generation failed: ${JSON.stringify(json).slice(0, 700)}`);
  }

  const outDir = resolve(opts['out-dir'] || join(baseDir, 'site', assetBasePath.replace(/^\//, ''), 'img', 'lesson'));
  const rawDir = resolve(opts['raw-dir'] || join(baseDir, 'scratch', 'studio-objects'));
  mkdirSync(outDir, { recursive: true });
  mkdirSync(rawDir, { recursive: true });

  const pngPath = resolve(rawDir, `${name}.png`);
  const webpPath = resolve(outDir, `${name}.webp`);
  const jsonPath = resolve(outDir, `${name}.json`);

  writeFileSync(pngPath, Buffer.from(imgPart.inlineData.data, 'base64'));
  execFileSync(CWEBP_BIN, ['-quiet', '-q', '86', '-resize', String(size), '0', pngPath, '-o', webpPath]);

  const provenance = {
    name,
    kind: 'studio-reconstruction',
    synthetic: true,
    projectId: config.projectId,
    model,
    aspect,
    bg: bg.mode,
    bgHex: bg.hex,
    ...(designLoaded ? { designContract: designLoaded.source } : {}),
    references: resolvedRefs,
    prompt: fullPrompt,
    made: new Date().toISOString().slice(0, 10),
  };

  writeFileSync(jsonPath, `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${webpPath} (kind=studio-reconstruction, bg=${bg.mode} ${bg.hex}, raw PNG: ${pngPath})`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMain) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
