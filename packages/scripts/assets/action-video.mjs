#!/usr/bin/env node
/**
 * Lesson Studio · Reference-Guided Timing, Motion & Traversal Video Generator (action-video.mjs)
 *
 * Uses Gemini Omni 1.2 Flash (`gemini-api video -m gemini-omni-1.2-flash`) with optional
 * multi-image references (`--ref`) or an existing `--raw <clip.mp4>` to produce a silent,
 * dense-keyframe (`-g 1` / `-g 4`) faststart MP4 for interactive timing, observation, or
 * spatial traversal labs (e.g. LS-I4), plus a poster image, a 24-frame timestamped QA
 * contact strip, and companion provenance JSON.
 *
 * Usage:
 *   node packages/scripts/assets/action-video.mjs <slug> \
 *     --prompt "<motion / timing beat sheet>" \
 *     [--ref <ref1.webp>] [--duration 6] [--resolution 720p] [--keyint 4] \
 *     [--monochrome] [--peak 3.25] [--raw <existing.mp4>] \
 *     [--config domain.config.json] [--design-contract design-contract.json]
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDomainConfigNode } from '../../domain-adapter/load-config.js';
import { loadDesignTokens } from './image-gen.mjs';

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

function hexToFfmpegColor(hex, fallback = '0xE4A545') {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `0x${clean.toUpperCase()}`;
  return fallback;
}

function parseCli(argv) {
  const refs = [];
  const opts = {};
  let slug = '';
  let monochrome = false;
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      help = true;
    } else if (a === '--ref' && argv[i + 1]) {
      refs.push(resolve(argv[++i]));
    } else if (a === '--monochrome') {
      monochrome = true;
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
  return { help, slug, refs, monochrome, opts };
}

function printHelp() {
  console.log(`Lesson Studio · Timing, Motion & Traversal Video Generator (action-video.mjs)

Usage:
  node packages/scripts/assets/action-video.mjs <slug> --prompt "<beat sheet>" [options]
  node packages/scripts/assets/action-video.mjs <slug> --raw <existing.mp4> [options]

Options:
  --prompt "<text>"         Locked-off or guided motion/timing beat sheet
  --raw <path>              Re-encode an existing raw MP4 without calling the API
  --ref <path>              Reference image for visual continuity (repeatable, up to 6)
  --duration <sec>          Target clip duration, 3–10s (default: 6)
  --resolution <res>        Video resolution (default: 720p)
  --keyint <n>              Keyframe interval (-g), e.g. 1 (all-intra) or 4 (default: 4)
  --monochrome              Convert output to grayscale
  --trim-start <sec>        Optional input start trim timestamp
  --trim-end <sec>          Optional input end trim timestamp
  --peak <sec>              Calibrated peak-moment timestamp for poster frame & metadata
  --purpose "<text>"        Provenance purpose note (default: "LS-I4 timing/motion interactive plate")
  --config <path>           Path to domain.config.json
  --design-contract <path>  Path to design-contract.json or DESIGN.md (styles QA timestamp overlay)
  --out-dir <dir>           Output directory for final MP4, poster JPG, and provenance JSON
  --scratch-dir <dir>       Scratch directory for raw MP4 and 24-frame QA contact strip
  --help, -h                Show this help message
`);
}

async function main() {
  const { help, slug, refs, monochrome, opts } = parseCli(process.argv.slice(2));
  if (help) {
    printHelp();
    process.exit(0);
  }

  if (!slug || (!opts.prompt && !opts.raw)) {
    printHelp();
    console.error('Error: <slug> and either --prompt "<beat sheet>" or --raw <clip.mp4> are required.');
    process.exit(1);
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
  const stampColor = hexToFfmpegColor(designLoaded?.tokens?.accents?.highlight, '0xE4A545');
  const stampBg = hexToFfmpegColor(designLoaded?.tokens?.surfaces?.stage, '0x111110');

  const duration = Math.max(3, Math.min(10, Math.round(Number(opts.duration || 6))));
  const resolution = String(opts.resolution || '720p');
  const keyint = Math.max(1, Math.min(24, Math.round(Number(opts.keyint || 4))));

  const scratchDir = resolve(opts['scratch-dir'] || join(baseDir, 'scratch', 'action-video', slug));
  const outVideoDir = resolve(opts['out-dir'] || join(baseDir, 'site', assetBasePath.replace(/^\//, ''), 'video'));
  mkdirSync(scratchDir, { recursive: true });
  mkdirSync(outVideoDir, { recursive: true });

  const rawMp4 = opts.raw ? resolve(String(opts.raw)) : resolve(scratchDir, `${slug}-raw.mp4`);
  const finalMp4 = resolve(outVideoDir, `${slug}.mp4`);
  const posterJpg = resolve(outVideoDir, `${slug}-poster.jpg`);
  const stripJpg = resolve(scratchDir, `${slug}-qa-strip.jpg`);
  const jsonPath = resolve(outVideoDir, `${slug}.json`);

  if (!opts.raw) {
    const key = resolveGeminiApiKey();
    const cliArgs = [
      'video', String(opts.prompt),
      '-m', 'gemini-omni-1.2-flash',
      '--aspect-ratio', '16:9',
      '--resolution', resolution,
      '--body', JSON.stringify({ response_format: { duration: `${duration}s` } }),
    ];
    for (const r of refs.slice(0, 6)) cliArgs.push('-i', r);
    cliArgs.push('--out', rawMp4);

    console.log(`Generating ${duration}s ${resolution} action/motion clip with gemini-omni-1.2-flash (${refs.length} ref image${refs.length === 1 ? '' : 's'})…`);
    execFileSync('gemini-api', cliArgs, {
      stdio: 'inherit',
      env: { ...process.env, GEMINI_API_KEY: key },
    });
  }

  if (!existsSync(rawMp4)) {
    throw new Error(`Raw video not found: ${rawMp4}`);
  }

  // Re-encode silent, dense-keyframe faststart MP4 (-g 1 / -g 4) for instant frame seeking & slow-motion playback
  const ffArgs = ['-y'];
  if (opts['trim-start']) ffArgs.push('-ss', String(opts['trim-start']));
  ffArgs.push('-i', rawMp4);
  if (opts['trim-end']) ffArgs.push('-to', String(opts['trim-end']));
  ffArgs.push('-an');
  if (monochrome) ffArgs.push('-vf', 'format=gray,format=yuv420p');
  ffArgs.push(
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-g', String(keyint),
    '-keyint_min', String(keyint),
    '-crf', '22',
    '-movflags', '+faststart',
    finalMp4,
  );
  execFileSync('ffmpeg', ffArgs, { stdio: 'inherit' });

  const probe = execFileSync('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'format=duration:stream=width,height,r_frame_rate',
    '-of', 'json',
    finalMp4,
  ], { encoding: 'utf8' });
  const meta = JSON.parse(probe);
  const durSec = Math.max(1, parseFloat(meta?.format?.duration) || duration);
  const stream = meta?.streams?.[0] || {};

  const peakVal = opts.peak !== undefined && Number.isFinite(Number(opts.peak)) ? Number(opts.peak) : null;
  const posterSec = peakVal !== null ? peakVal : durSec * 0.5;
  execFileSync('ffmpeg', [
    '-y', '-ss', posterSec.toFixed(2), '-i', finalMp4,
    '-frames:v', '1', '-q:v', '3',
    posterJpg,
  ], { stdio: 'inherit' });

  // 24-frame timestamped QA contact strip (4×6 grid)
  const stripFps = (24 / durSec).toFixed(4);
  try {
    execFileSync('ffmpeg', [
      '-y', '-i', finalMp4,
      '-vf', `fps=${stripFps},scale=360:-1,drawtext=text='%{pts\\:flt}s':x=8:y=8:fontsize=20:fontcolor=${stampColor}:box=1:boxcolor=${stampBg}@0.82:boxborderw=5,tile=4x6`,
      '-frames:v', '1', '-q:v', '3',
      stripJpg,
    ], { stdio: 'inherit' });
  } catch (drawtextErr) {
    console.warn(`drawtext unavailable in ffmpeg (${drawtextErr.message}); generating untimestamped 24-frame QA strip.`);
    execFileSync('ffmpeg', [
      '-y', '-i', finalMp4,
      '-vf', `fps=${stripFps},scale=360:-1,tile=4x6`,
      '-frames:v', '1', '-q:v', '3',
      stripJpg,
    ], { stdio: 'inherit' });
  }

  const provenance = {
    slug,
    kind: 'action-motion-clip',
    synthetic: !opts.raw,
    projectId: config.projectId,
    model: opts.raw ? 're-encoded-clip' : 'gemini-omni-1.2-flash',
    purpose: String(opts.purpose || 'LS-I4 timing/motion interactive video plate'),
    references: refs,
    prompt: opts.prompt ? String(opts.prompt) : '(encoded from raw clip)',
    monochrome,
    keyint,
    width: stream.width || 1280,
    height: stream.height || 720,
    frameRate: stream.r_frame_rate || '24/1',
    durationSec: Number(durSec.toFixed(3)),
    peakTimeSec: peakVal,
    videoPath: `${assetBasePath}video/${slug}.mp4`,
    posterPath: `${assetBasePath}video/${slug}-poster.jpg`,
    qaStrip: stripJpg,
    made: new Date().toISOString().slice(0, 10),
  };

  writeFileSync(jsonPath, `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');
  console.log(`Ready: ${finalMp4} (${durSec.toFixed(2)}s, ${stream.width}x${stream.height}, -g ${keyint})\nPoster: ${posterJpg}\n24-frame QA strip: ${stripJpg}\nProvenance: ${jsonPath}`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMain) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
