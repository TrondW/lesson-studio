#!/usr/bin/env node
/**
 * Lesson Studio · 360° Interactive Object Turntable Generator (object-360.mjs)
 *
 * Uses Gemini Omni 1.2 Flash (`gemini-api video -m gemini-omni-1.2-flash`) with identical
 * first & last hero frame (`first == last`) plus optional multi-angle references to produce
 * a seamless 360° turntable MP4 encoded with all-intra keyframes (`-g 1`) for instant
 * drag-to-rotate scrubbing in LS-V7.
 *
 * Also extracts an 8-angle QA contact strip (0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°)
 * and emits companion provenance JSON.
 *
 * Usage:
 *   node packages/scripts/assets/object-360.mjs <slug> --hero <hero.png> --desc "<object>" \
 *     [--ref <side.jpg>] [--bg dark|light|#111110] [--duration 8] [--resolution 720p] \
 *     [--design-contract design-contract.json] [--config domain.config.json]
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDomainConfigNode } from '../../domain-adapter/load-config.js';
import { loadDesignTokens } from './image-gen.mjs';
import { resolveBackgroundSurface } from './studio-object.mjs';

const __filename = fileURLToPath(import.meta.url);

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
  const opts = {};
  let slug = '';
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      help = true;
    } else if (a === '--ref' && argv[i + 1]) {
      refs.push(resolve(argv[++i]));
    } else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) {
        opts[a.slice(2, eq)] = a.slice(eq + 1);
      } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        opts[a.slice(2)] = argv[++i];
      } else {
        opts[a.slice(2)] = true;
      }
    } else if (!slug) {
      slug = a;
    }
  }
  return { help, slug, refs, opts };
}

function printHelp() {
  console.log(`Lesson Studio · 360° Interactive Object Turntable Generator (object-360.mjs)

Usage:
  node packages/scripts/assets/object-360.mjs <slug> --hero <hero.png> --desc "<object>" [options]

Options:
  --hero <path>             Hero studio image used as identical first & last frame (required)
  --desc "<text>"           Exact physical description of the rotating object (required)
  --ref <path>              Additional side/back reference image (repeatable, up to 4)
  --bg <mode|#RRGGBB>       Background sweep: dark | light | #RRGGBB (default: dark)
  --duration <sec>          Target clip duration in seconds, 4–10 (default: 8)
  --resolution <res>        Video resolution, e.g. 720p or 1080p (default: 720p)
  --config <path>           Path to domain.config.json
  --design-contract <path>  Path to design-contract.json or DESIGN.md for background surface hex
  --out-dir <dir>           Output directory for final MP4 & provenance JSON
  --scratch-dir <dir>       Scratch directory for raw MP4 & 8-angle QA contact strip
  --help, -h                Show this help message
`);
}

async function main() {
  const { help, slug, refs, opts } = parseCli(process.argv.slice(2));
  if (help) {
    printHelp();
    process.exit(0);
  }

  if (!slug || !opts.hero || !opts.desc) {
    printHelp();
    console.error('Error: <slug>, --hero <path>, and --desc "<object>" are required.');
    process.exit(1);
  }

  const heroPath = resolve(String(opts.hero));
  if (!existsSync(heroPath)) {
    throw new Error(`Hero image not found: ${heroPath}`);
  }
  for (const r of refs) {
    if (!existsSync(r)) {
      throw new Error(`Reference image not found: ${r}`);
    }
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

  const duration = Math.max(4, Math.min(10, Number(opts.duration || 8)));
  const resolution = String(opts.resolution || '720p');
  const key = resolveGeminiApiKey();

  const scratchDir = resolve(opts['scratch-dir'] || join(baseDir, 'scratch', 'object-360', slug));
  const outVideoDir = resolve(opts['out-dir'] || join(baseDir, 'site', assetBasePath.replace(/^\//, ''), 'video'));
  mkdirSync(scratchDir, { recursive: true });
  mkdirSync(outVideoDir, { recursive: true });

  const rawMp4 = resolve(scratchDir, `${slug}-raw.mp4`);
  const finalMp4 = resolve(outVideoDir, `${slug}-360.mp4`);
  const stripJpg = resolve(scratchDir, `${slug}-qa-strip.jpg`);
  const jsonPath = resolve(outVideoDir, `${slug}-360.json`);

  const prompt = [
    'Use the first image as both the exact starting frame and the exact final frame for a seamless loop.',
    refs.length ? 'Use the additional reference images strictly to keep the side and back geometry structurally accurate.' : '',
    `Single continuous unbroken studio turntable shot of ${opts.desc} centered on a completely flat, solid matte ${bg.hex} background.`,
    'The camera stays completely locked on a tripod with zero zoom, zero pan, and zero scene cuts.',
    'Only the object rotates smoothly at constant speed through one exact 360-degree clockwise revolution around its vertical center axis, returning to the identical starting angle on the final frame.',
    'Constant soft studio lighting, crisp solid materials with zero morphing, no hands, no text, no watermarks, silent with no audio.',
  ].filter(Boolean).join(' ');

  const cliArgs = [
    'video', prompt,
    '-m', 'gemini-omni-1.2-flash',
    '--aspect-ratio', '16:9',
    '--resolution', resolution,
    '-i', heroPath,
    '-i', heroPath,
  ];
  for (const r of refs.slice(0, 4)) cliArgs.push('-i', r);
  cliArgs.push('--out', rawMp4);

  console.log(`Generating ${duration}s 360° turntable with gemini-omni-1.2-flash (bg=${bg.hex})…`);
  execFileSync('gemini-api', cliArgs, {
    stdio: 'inherit',
    env: { ...process.env, GEMINI_API_KEY: key },
  });

  // Silent all-intra (-g 1) faststart MP4 for instant drag-to-rotate scrubbing in LS-V7
  execFileSync('ffmpeg', [
    '-y', '-i', rawMp4,
    '-an',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-g', '1',
    '-keyint_min', '1',
    '-crf', '21',
    '-movflags', '+faststart',
    finalMp4,
  ], { stdio: 'inherit' });

  const probe = execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', finalMp4,
  ], { encoding: 'utf8' }).trim();
  const durSec = Math.max(1, parseFloat(probe) || duration);

  // Extract 8-angle QA contact strip (0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°)
  execFileSync('ffmpeg', [
    '-y', '-i', finalMp4,
    '-vf', `fps=8/${durSec.toFixed(3)},scale=420:-1,tile=4x2`,
    '-frames:v', '1', '-q:v', '3',
    stripJpg,
  ], { stdio: 'inherit' });

  const provenance = {
    slug,
    kind: 'object-360-turntable',
    synthetic: true,
    projectId: config.projectId,
    model: 'gemini-omni-1.2-flash',
    hero: heroPath,
    references: refs,
    bg: bg.mode,
    bgHex: bg.hex,
    anglesDeg: [0, 45, 90, 135, 180, 225, 270, 315],
    durationSec: Number(durSec.toFixed(2)),
    videoPath: `${assetBasePath}video/${slug}-360.mp4`,
    qaStrip: stripJpg,
    made: new Date().toISOString().slice(0, 10),
  };

  writeFileSync(jsonPath, `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');
  console.log(`Ready: ${finalMp4}\n8-angle QA contact strip (0°..315°): ${stripJpg}\nProvenance: ${jsonPath}`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMain) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
