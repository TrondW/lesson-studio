#!/usr/bin/env node
/**
 * check-decontamination.mjs
 *
 * Automated Wave-3 / CI gate for `lesson-studio`.
 * Fails with exit code 1 if photography-specific terms, Camera School URLs,
 * or legacy `cs-` / `gm.school` identifiers leak into generalized skills,
 * critics, player, slide-kit, scripts, or themes.
 *
 * Usage:
 *   node scripts/check-decontamination.mjs [--strict]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SCAN_DIRS = [
  'skills',
  'critics',
  'rules',
  'packages/player',
  'packages/slide-kit',
  'packages/themes',
  'packages/scripts',
  'packages/dashboard',
  'packages/domain-adapter',
];

const IGNORE_FILES = new Set([
  'AUDIT.md',
  'SWARM_PLAN.md',
  'PROVENANCE.md',
  'check-decontamination.mjs',
]);

const TEXT_EXTS = new Set([
  '.md', '.js', '.mjs', '.cjs', '.ts', '.css', '.html', '.json', '.py', '.sh',
]);

const FORBIDDEN_PATTERNS = [
  { id: 'BRAND-URL', regex: /cameraschool\.org|glass-works\.ai/gi, note: 'Camera School / GlassWorks domain URL' },
  { id: 'BRAND-NAME', regex: /\bCamera School\b|\bcamera-school-[a-z0-9-]+\b/gi, note: 'Camera School brand or legacy skill name' },
  { id: 'COURSE-CODE', regex: /\bPHOT\s?(?:101|102|201|202|301|302|401|402)\b/g, note: 'Camera School course code' },
  { id: 'STORAGE-KEY', regex: /\bgm\.school\b|GM_SCHOOL_SITE|GM_WORLD/g, note: 'Legacy GlassMeter localStorage/window key' },
  { id: 'CAMERA-HW', regex: /\b(Hasselblad|503CX|Prontor CF|Pentax K1000|Leica M6|Rolleiflex|Intrepid 4×5|Nikon F3HP|Canon AE-1|Olympus OM-1)\b/gi, note: 'Photography hardware brand/model leak' },
  { id: 'DARKROOM-SPEC', regex: /\b(Multigrade|Kodak Tri-X|Ilford HP5|D-76|HC-110|Rodinal|Scheimpflug|RA-4|bromide drag|rubylith)\b/gi, note: 'Photography darkroom/optics hardcoding' },
  { id: 'LEGACY-PREFIX', regex: /\bCS-(?:F|N|C|M|D|V|A|Q|T|G|3D|P|CH|I)\d+\b/g, note: 'Legacy CS-* component ID (use LS-*)' },
  { id: 'LEGACY-CSS', regex: /\.cs-(?:pl|ix|dm|ip|folio|loupe|sparkle|vernier|handle)\b/g, note: 'Legacy .cs-* CSS selector (use .ls-*)' },
  { id: 'HARDCODED-VOICE', regex: /voice_gep76oqv7aj2/g, note: 'Hardcoded Camera School TTS voice ID' },
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '__pycache__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (!IGNORE_FILES.has(entry.name) && TEXT_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

let filesScanned = 0;
const findings = [];

for (const relDir of SCAN_DIRS) {
  const files = walk(path.join(ROOT, relDir));
  for (const file of files) {
    filesScanned++;
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    const relPath = path.relative(ROOT, file);
    lines.forEach((line, idx) => {
      // Allow explicit provenance comments marked with `decontamination:allow`
      if (line.includes('decontamination:allow')) return;
      for (const rule of FORBIDDEN_PATTERNS) {
        rule.regex.lastIndex = 0;
        const match = rule.regex.exec(line);
        if (match) {
          findings.push({
            file: relPath,
            line: idx + 1,
            rule: rule.id,
            match: match[0],
            note: rule.note,
          });
        }
      }
    });
  }
}

if (findings.length === 0) {
  console.log(`PASS: Decontamination check clean (${filesScanned} files scanned, 0 leaks).`);
  process.exit(0);
}

console.error(`FAIL: Found ${findings.length} photography/Camera-School leak(s) across ${filesScanned} files:\n`);
for (const f of findings.slice(0, 100)) {
  console.error(`  [${f.rule}] ${f.file}:${f.line} -> "${f.match}" (${f.note})`);
}
if (findings.length > 100) {
  console.error(`  ... and ${findings.length - 100} more.`);
}
process.exit(1);
