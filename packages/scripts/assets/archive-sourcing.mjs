#!/usr/bin/env node
/**
 * Lesson Studio · Multi-Archive Open-Access Museum & Media Sourcing CLI (archive-sourcing.mjs)
 *
 * Connects natively to 9 commercial-safe zero-auth open-access archives
 * (`artic`, `cleveland`, `getty`, `rijks`, `loc`, `commons`, `openverse`, `nasa`, `wellcome`)
 * while quarantining non-commercial providers (`vam`, `bnf`) unless explicitly opted in
 * via `--allow-noncommercial` (with warning).
 *
 * Parameterizes media classification filters (`--type` / `config.archives.mediaTypes`),
 * curriculum-wide anti-reuse budgets (`config.archives.maxCurriculumReuse`), and optional
 * domain-specific scholarly checks via `--domain-validator <path>` ESM hook.
 *
 * Subcommands:
 *   search "<query>" [--config domain.config.json] [--sources ...] [--type ...]
 *                    [--allow-noncommercial] [--maker "<name>"]
 *                    [--limit 4] [--orientation any|landscape|portrait|square]
 *                    [--sheet scratch/archive-sheet.jpg] [--json]
 *
 *   fetch --url "<image-url>" --slug "<name>" --title "..." --maker "..."
 *         --date "..." --medium "..." --archive "..." --archive-id "..."
 *         --license "..." --source-url "..." [--context "..."]
 *         [--pedagogy-note "..."] [--description "..."] [--credit "..."]
 *         [--object-type "..."] [--derivative none|digital-composite|archival-restoration|color-corrected]
 *         [--format "..."] [--dir lesson|archive] [--max-width 1600]
 *         [--allow-noncommercial] [--config domain.config.json] [--domain-validator <path>]
 *
 *   index [--config domain.config.json] [--img-root <dir>] [--lessons-dir <dir>] [--index-path <file>]
 *
 *   validate [--config domain.config.json] [--live-apis] [--archive] [--verify-canonical]
 *            [--lesson <ID>] [--all-lessons] [--domain-validator <path>] [--strict] [--json]
 */

import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadDomainConfigNode } from '../../domain-adapter/load-config.js';

const __filename = fileURLToPath(import.meta.url);
const CWEBP_BIN = existsSync('/opt/homebrew/bin/cwebp') ? '/opt/homebrew/bin/cwebp' : 'cwebp';

export const COMMERCIAL_SAFE_SOURCES = Object.freeze([
  'artic',
  'cleveland',
  'getty',
  'rijks',
  'loc',
  'commons',
  'openverse',
  'nasa',
  'wellcome',
]);

// Quarantined providers whose digitization terms restrict commercial reuse
export const QUARANTINED_NONCOMMERCIAL_SOURCES = Object.freeze(['vam', 'bnf']);
export const ALL_KNOWN_SOURCES = Object.freeze([
  ...COMMERCIAL_SAFE_SOURCES,
  ...QUARANTINED_NONCOMMERCIAL_SOURCES,
]);

const WATERMARK_REJECT_RE = /(watermark|shutterstock|gettyimages|istockphoto|alamy|dreamstime|123rf|depositphotos|vecteezy|adobe\s*stock|bigstock|pond5)/i;
const FORBIDDEN_LICENSE_RE = /(\bnc\b|non-?commercial|\bnd\b|no-?deriv|fair\s*use|non-?free|in\s*copyright|rightsstatements\.org\/vocab\/InC|all\s*rights\s*reserved|©\s*estate|v&a\s+educational\s+digitization|v&a\s+scan\s+terms|bnf\s+non-?commercial|gallica\s+non-?commercial)/i;
const ALLOWED_LICENSE_RE = /(public\s*domain|\bpdm\b|\bpd[- ]|cc0|cc\s*by(?:-sa)?(?:\s*\d|\b)|no\s*known\s*restrictions|u\.s\.\s*government|nasa)/i;
const QUARANTINED_HOST_RE = /(?:vam\.ac\.uk|framemark\.vam\.ac\.uk|gallica\.bnf\.fr|(?:^|\.)bnf\.fr|v&a\s+educational|v&a\s+scan\s+terms|bnf\s+non-?commercial)/i;

const VALID_DERIVATIVES = new Set([
  'none',
  'digital-composite',
  'archival-restoration',
  'color-corrected',
]);

const CROPPED_DERIVATIVE_RE = /\(cropped\)|[ _-]crop\b|\bcropped\s+version\b/i;
const RESTORATION_DERIVATIVE_RE = /[ _-](?:edit|edited|restored|retouched)\b|\((?:edited|restored)\)/i;
const SOLE_COMMONS_ARCHIVE_RE = /^wikimedia\s+commons(?:\s*\([^)]*\))?$/i;
const GENERIC_MEDIUM_RE = /^(archival\s*image|image|digital\s*image|media|archival\s*plate|plate|scan|file|unknown|unspecified)$/i;

const KNOWN_UPSTREAM_HOLDERS = [
  { re: /\blibrary\s+of\s+congress\b|loc\.gov|\blc-(?:dig|usz|usw|usf)/i, name: 'Library of Congress' },
  { re: /\bgetty\b|getty\.edu/i, name: 'J. Paul Getty Museum / Getty Research Institute' },
  { re: /\bmetropolitan\s+museum\s+of\s+art\b|metmuseum\.org|\bmet\s+dp\d/i, name: 'The Metropolitan Museum of Art' },
  { re: /\bnational\s+gallery\s+of\s+art\b|nga\.gov/i, name: 'National Gallery of Art, Washington' },
  { re: /\bstate\s+library\s+(?:of\s+)?victoria\b|slv\.vic\.gov\.au/i, name: 'State Library of Victoria' },
  { re: /\bbiblioth[èe]que\s+nationale\s+de\s+france\b|gallica\.bnf\.fr|\bbnf\b/i, name: 'Bibliothèque nationale de France (Gallica)' },
  { re: /\bnew\s+york\s+public\s+library\b|\bnypl\b/i, name: 'New York Public Library Digital Collections' },
  { re: /\brijksmuseum\b/i, name: 'Rijksmuseum Amsterdam' },
  { re: /\bsmithsonian\b/i, name: 'Smithsonian Institution' },
  { re: /\bnational\s+archives\b|\bnara\b/i, name: 'U.S. National Archives and Records Administration (NARA)' },
  { re: /\bart\s+institute\s+of\s+chicago\b|artic\.edu/i, name: 'Art Institute of Chicago' },
  { re: /\bcleveland\s+museum\s+of\s+art\b|clevelandart\.org/i, name: 'Cleveland Museum of Art' },
  { re: /\blse\s+library\b|london\s+school\s+of\s+economics/i, name: 'LSE Library, London' },
  { re: /\bwellcome\b/i, name: 'Wellcome Collection, London' },
  { re: /\bbritish\s+library\b/i, name: 'British Library, London' },
  { re: /\bvictoria\s+(?:and|&)\s+albert\b|vam\.ac\.uk/i, name: 'Victoria and Albert Museum, London' },
  { re: /\bmuseum\s+of\s+modern\s+art\b|\bmoma\b/i, name: 'Museum of Modern Art (MoMA)' },
  { re: /\bmus[ée]e\s+d['’]orsay\b/i, name: "Musée d'Orsay, Paris" },
  { re: /\bnasa\b/i, name: 'NASA' },
];

const DEALER_OR_AGGREGATOR_RE = /\b(raremaps\.com|flickr\.com|ebay\.com|christie'?s|sotheby'?s|pinterest|etsy\.com|liveauctioneers|invaluable\.com)\b/i;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'near', 'into', 'onto', 'over', 'under',
  'this', 'that', 'image', 'picture', 'print', 'view', 'study', 'untitled',
  'plate', 'series', 'collection', 'museum', 'file', 'figure', 'diagram',
  'new', 'york', 'street', 'paris', 'city', 'park', 'bridge', 'house',
  'church', 'road', 'avenue', 'main', 'town', 'square', 'building', 'river',
  'lake', 'mountain', 'hill', 'old', 'man', 'men', 'woman', 'women', 'portrait',
  'scene', 'county', 'state', 'north', 'south', 'east', 'west', 'london',
  'france', 'america', 'american', 'united', 'states', 'jpg', 'jpeg', 'png',
  'tif', 'tiff', 'webp', 'crop', 'cropped', 'edit', 'edited',
]);

// ---------------------------------------------------------------------------
// Exported Pure Helpers (License Quarantine, Reuse Budget, Media Types)
// ---------------------------------------------------------------------------

/**
 * Determine whether a license label / statement is commercial-safe under Lesson Studio R-COP-01.
 * Rejects NC, ND, Fair Use, In Copyright, V&A/BnF non-commercial scan terms.
 */
export function isCommercialSafeLicense(label, extra = '') {
  const combined = `${label || ''} ${extra || ''}`.trim();
  if (!combined) return false;
  if (FORBIDDEN_LICENSE_RE.test(combined)) return false;
  return ALLOWED_LICENSE_RE.test(combined);
}

/**
 * Detect whether a provider name, URL, or license string belongs to a quarantined
 * non-commercial source (V&A or BnF Gallica).
 */
export function isQuarantinedSource(sourceOrUrl) {
  const raw = String(sourceOrUrl || '').trim();
  if (!raw) return false;
  if (QUARANTINED_NONCOMMERCIAL_SOURCES.includes(raw.toLowerCase())) return true;
  return QUARANTINED_HOST_RE.test(raw);
}

/**
 * Validate a requested list of archive source keys against commercial-safe defaults
 * and quarantine policy.
 */
export function validateSourceSelection(sources, { allowNonCommercial = false } = {}) {
  const allowed = [];
  const blocked = [];
  const unknown = [];
  const warnings = [];

  for (const raw of sources || []) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) continue;
    if (!ALL_KNOWN_SOURCES.includes(s)) {
      unknown.push(s);
      continue;
    }
    if (QUARANTINED_NONCOMMERCIAL_SOURCES.includes(s)) {
      if (!allowNonCommercial) {
        blocked.push(s);
      } else {
        allowed.push(s);
        warnings.push(
          `WARNING: Non-commercial quarantined source "${s}" enabled via --allow-noncommercial. Verify non-commercial licensing before publishing.`
        );
      }
      continue;
    }
    allowed.push(s);
  }

  return {
    ok: unknown.length === 0 && blocked.length === 0,
    allowed,
    blocked,
    unknown,
    warnings,
  };
}

/**
 * Evaluate curriculum-wide reuse budget for a single asset count against `maxCurriculumReuse`.
 */
export function evaluateReuseBudget(usageCount, maxCurriculumReuse = 2) {
  const maxAllowed = Number.isFinite(Number(maxCurriculumReuse)) && Number(maxCurriculumReuse) >= 1
    ? Math.floor(Number(maxCurriculumReuse))
    : 2;
  const count = Math.max(0, Math.floor(Number(usageCount) || 0));
  const overBudget = count > maxAllowed;
  const remaining = Math.max(0, maxAllowed - count);
  const status = count === 0 ? 'fresh' : overBudget ? 'over-budget' : 'within-budget';
  return {
    usageCount: count,
    maxCurriculumReuse: maxAllowed,
    overBudget,
    remaining,
    status,
  };
}

/**
 * Compute curriculum-wide reuse histogram and over-budget assets from an asset map.
 */
export function computeReuseSummary(assetsMap, maxCurriculumReuse = 2) {
  const maxAllowed = Number.isFinite(Number(maxCurriculumReuse)) && Number(maxCurriculumReuse) >= 1
    ? Math.floor(Number(maxCurriculumReuse))
    : 2;

  let totalReferencedAssets = 0;
  let unused = 0;
  let withinBudget = 0;
  let overBudgetCount = 0;
  const byUseCount = {};
  const overused = [];

  for (const [assetPath, rec] of Object.entries(assetsMap || {})) {
    const lessons = Array.isArray(rec.lessons) ? rec.lessons : [];
    const kits = Array.isArray(rec.kits) ? rec.kits : [];
    const totalUses = typeof rec.totalUses === 'number' ? rec.totalUses : lessons.length + kits.length;
    const evalRes = evaluateReuseBudget(totalUses, maxAllowed);

    byUseCount[String(totalUses)] = (byUseCount[String(totalUses)] || 0) + 1;

    if (totalUses === 0) {
      unused++;
    } else {
      totalReferencedAssets++;
      if (evalRes.overBudget) {
        overBudgetCount++;
        overused.push({
          path: assetPath,
          totalUses,
          maxCurriculumReuse: maxAllowed,
          excessUses: totalUses - maxAllowed,
          lessonCount: lessons.length,
          kitCount: kits.length,
          lessons,
          kits,
          maker: rec.maker || null,
          title: rec.title || null,
        });
      } else {
        withinBudget++;
      }
    }
  }

  overused.sort((a, b) => b.totalUses - a.totalUses || a.path.localeCompare(b.path));

  return {
    maxCurriculumReuse: maxAllowed,
    totalReferencedAssets,
    totalUnreferencedAssets: unused,
    withinBudget,
    overBudgetCount,
    byUseCount,
    overused,
  };
}

/**
 * Normalize media type filters from `--type` CLI flag or `config.archives.mediaTypes`.
 * Returns `[]` when unfiltered (`any` / `*` / empty).
 */
export function normalizeMediaTypes(typeFlag, configMediaTypes = []) {
  if (typeof typeFlag === 'string' && typeFlag.trim()) {
    const cleaned = typeFlag.trim();
    if (/^(any|all|\*)$/i.test(cleaned)) return [];
    return cleaned.split(',').map((t) => t.trim()).filter(Boolean);
  }
  if (Array.isArray(configMediaTypes) && configMediaTypes.length > 0) {
    return configMediaTypes.map((t) => String(t).trim()).filter((t) => t && !/^(any|all|\*)$/i.test(t));
  }
  return [];
}

/**
 * Parse a 4-digit year range from a date display string (e.g. "1865–69", "ca. 1912").
 */
export function parseYearRange(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr);
  const primary = s.replace(/\([^)]*print[^)]*\)/gi, '').replace(/printed\s+.*$/i, '');
  const years = [...primary.matchAll(/\b(1[0-9]{3}|20[0-9]{2})\b/g)].map((m) => Number(m[1]));
  if (!years.length) return null;
  const rangeMatch = primary.match(/\b(1\d|20)(\d{2})\s*[–-]\s*(\d{2})\b/);
  if (rangeMatch) {
    const century = Number(rangeMatch[1]) * 100;
    years.push(century + Number(rangeMatch[3]));
  }
  return { min: Math.min(...years), max: Math.max(...years) };
}

/**
 * Load an optional `--domain-validator <path>` ESM module.
 * Supports exporting `validatePlate(ctx)`, `validateLessonAsset(ctx)`, or a default function.
 */
export async function loadDomainValidator(validatorPath) {
  if (!validatorPath) return null;
  const abs = resolve(validatorPath);
  if (!existsSync(abs)) {
    throw new Error(`Domain validator module not found: ${abs}`);
  }
  const mod = await import(pathToFileURL(abs).href);
  const validatePlate = typeof mod.validatePlate === 'function'
    ? mod.validatePlate
    : typeof mod.default === 'function'
      ? mod.default
      : null;
  const validateLessonAsset = typeof mod.validateLessonAsset === 'function'
    ? mod.validateLessonAsset
    : validatePlate;
  if (!validatePlate && !validateLessonAsset) {
    throw new Error(
      `Domain validator "${abs}" must export validatePlate(ctx), validateLessonAsset(ctx), or a default function.`
    );
  }
  return { path: abs, validatePlate, validateLessonAsset };
}

function normalizeValidatorFindings(raw) {
  const out = { blockers: [], majors: [], minors: [] };
  if (!raw) return out;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item) continue;
      if (typeof item === 'string') {
        out.majors.push(item);
      } else {
        const sev = String(item.severity || 'major').toLowerCase();
        const msg = item.code ? `${item.code}: ${item.message}` : String(item.message || item);
        if (sev === 'blocker' || sev === 'error') out.blockers.push(msg);
        else if (sev === 'minor' || sev === 'warn' || sev === 'warning') out.minors.push(msg);
        else out.majors.push(msg);
      }
    }
    return out;
  }
  if (typeof raw === 'object') {
    if (Array.isArray(raw.blockers)) out.blockers.push(...raw.blockers.map(String));
    if (Array.isArray(raw.majors)) out.majors.push(...raw.majors.map(String));
    if (Array.isArray(raw.minors)) out.minors.push(...raw.minors.map(String));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Generic Helpers
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq > 0) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next === undefined || next.startsWith('--')) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i++;
        }
      }
    } else {
      positionals.push(token);
    }
  }
  return { positionals, flags };
}

function stripHtml(input) {
  if (!input) return '';
  return String(input)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<div[^>]*display\s*:\s*none[^>]*>[\s\S]*?<\/div>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanText(input, maxLen = 0) {
  const s = stripHtml(input).replace(/\s+/g, ' ').trim();
  if (maxLen > 0 && s.length > maxLen) return `${s.slice(0, maxLen - 1).trim()}…`;
  return s;
}

function getOrientation(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!w || !h) return 'unknown';
  const ratio = w / h;
  if (ratio >= 1.12) return 'landscape';
  if (ratio <= 0.89) return 'portrait';
  return 'square';
}

function matchesOrientation(item, orientation) {
  if (!orientation || orientation === 'any') return true;
  if (item.orientation === 'unknown') return false;
  return item.orientation === orientation;
}

function upgradeHttps(url) {
  if (!url) return '';
  return String(url).replace(/^http:\/\//i, 'https://');
}

function sanitizeSlug(slug) {
  return String(slug || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function sleep(ms) {
  return new Promise((resolveFn) => setTimeout(resolveFn, ms));
}

function makeUserAgent(config) {
  const name = (config?.projectId || 'lesson-studio').replace(/[^a-zA-Z0-9._-]+/g, '-');
  return `LessonStudioArchivist/1.0 (${name}; open-access educational media sourcing)`;
}

async function fetchJson(url, { headers = {}, timeoutMs = 18000, retries = 1, userAgent = 'LessonStudioArchivist/1.0' } = {}) {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/json',
        ...headers,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if ((res.status === 429 || res.status === 503) && attempt < retries) {
      attempt++;
      const ra = Number(res.headers.get('retry-after'));
      const waitMs = Number.isFinite(ra) && ra > 0 && ra <= 10 ? ra * 1000 : 1200 * attempt;
      await sleep(waitMs);
      continue;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return res.json();
  }
}

async function mapConcurrent(items, limit, fn, spacingMs = 0) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      if (spacingMs > 0 && idx > 0) await sleep(spacingMs);
      try {
        results[idx] = await fn(items[idx], idx);
      } catch (err) {
        results[idx] = null;
        if (process.env.LS_DEBUG_ARCHIVE) {
          console.error(`[archive-sourcing] item[${idx}] failed: ${err.message}`);
        }
      }
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function significantTokens(s) {
  return normKey(s)
    .split(' ')
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d{4}$/.test(w));
}

function normalizeMakerName(raw) {
  return cleanText(raw)
    .replace(/,\s*(?:ca\.?\s*)?(?:1[0-9]{3}|20\d{2})(?:[–-]\d{2,4})?.*$/i, '')
    .replace(/\s*\((?:1[0-9]{3}|20\d{2})[–-](?:1[0-9]{3}|20\d{2})?\)\s*/g, ' ')
    .trim();
}

function makerSurname(s, displayName = '') {
  const cleaned = String(s || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/,\s*\d{4}.*$/g, '')
    .trim();
  if (!cleaned) return '';
  if (/^(?:unknown|anonymous|unidentified|lesson\s*studio)\b/i.test(cleaned)) return '';
  if (displayName && normKey(cleaned) === normKey(displayName)) return '';
  if (cleaned.includes(',')) {
    const first = normKey(cleaned.split(',')[0]);
    if (first.length >= 3) return first.split(' ').pop();
  }
  const parts = normKey(cleaned).split(' ').filter((w) => w.length >= 3);
  return parts.length ? parts[parts.length - 1] : '';
}

function buildMediaTypeRegex(mediaTypes) {
  if (!Array.isArray(mediaTypes) || mediaTypes.length === 0) return null;
  const escaped = mediaTypes
    .map((t) => String(t).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean);
  if (!escaped.length) return null;
  return new RegExp(`\\b(?:${escaped.join('|')})s?\\b`, 'i');
}

function extractUpstreamArchiveFromCommons(ext, pageTitle = '') {
  const institution = cleanText(ext?.Institution?.value);
  const credit = cleanText(ext?.Credit?.value);
  const source = cleanText(ext?.Source?.value);
  const desc = cleanText(ext?.ImageDescription?.value);
  const attribution = cleanText(ext?.Attribution?.value);
  const primary = `${institution} ${credit} ${source} ${attribution}`.trim();
  const combined = `${primary} ${desc} ${pageTitle}`.trim();

  const dealerMatch = primary.match(DEALER_OR_AGGREGATOR_RE);
  for (const h of KNOWN_UPSTREAM_HOLDERS) {
    if (h.re.test(primary)) {
      return {
        holder: h.name,
        dealerOrFlickr: dealerMatch ? dealerMatch[1] : null,
        rawCredit: cleanText(credit || source || institution, 140),
      };
    }
  }
  if (dealerMatch) {
    return {
      holder: null,
      dealerOrFlickr: dealerMatch[1],
      rawCredit: cleanText(credit || source || institution, 140),
    };
  }
  for (const h of KNOWN_UPSTREAM_HOLDERS) {
    if (h.re.test(combined)) {
      return {
        holder: h.name,
        dealerOrFlickr: null,
        rawCredit: cleanText(credit || source || institution, 140),
      };
    }
  }
  if (/^own\s+work$/i.test(credit) || /^own\s+work$/i.test(source)) {
    return {
      holder: 'Creator self-published (via Wikimedia Commons)',
      dealerOrFlickr: null,
      rawCredit: 'Own work',
    };
  }
  return {
    holder: null,
    dealerOrFlickr: null,
    rawCredit: cleanText(credit || source || institution, 140),
  };
}

function loadReuseLookup(indexPath, displayName = '') {
  if (!indexPath || !existsSync(indexPath)) return null;
  try {
    const idx = JSON.parse(readFileSync(indexPath, 'utf8'));
    const byUrl = new Map();
    const byTitleMaker = new Map();
    const byId = new Map();
    const byMakerEntries = new Map();

    for (const [assetPath, meta] of Object.entries(idx.assets || {})) {
      const consumers = [
        ...(meta.lessons || []),
        ...(meta.kits || []).map((k) => (k.startsWith('kit:') || k.startsWith('workbench:') ? k : `kit:${k}`)),
      ];
      if (!consumers.length) continue;

      const add = (map, key) => {
        if (!key || key.length < 4) return;
        const set = map.get(key) || new Set();
        for (const c of consumers) set.add(c);
        map.set(key, set);
      };

      if (meta.sourceUrl) add(byUrl, normKey(meta.sourceUrl));
      if (meta.archiveId) add(byId, normKey(meta.archiveId));
      if (meta.title && meta.maker) {
        add(byTitleMaker, `${normKey(meta.title)}::${normKey(meta.maker)}`);
      }
      if (meta.sourceUrl && meta.sourceUrl.includes('File:')) {
        const fname = decodeURIComponent(meta.sourceUrl.split('File:').pop() || '');
        add(byId, normKey(fname));
      }
      add(byId, normKey(basename(assetPath, extname(assetPath))));

      const surname = makerSurname(meta.maker, displayName);
      const tokens = new Set(
        significantTokens(`${meta.title || ''} ${basename(assetPath, extname(assetPath))}`).filter((t) => t !== surname)
      );
      if (surname && tokens.size >= 2) {
        const list = byMakerEntries.get(surname) || [];
        list.push({ tokens, consumers });
        byMakerEntries.set(surname, list);
      }
    }

    return {
      match(cand) {
        const exact = new Set();
        const possible = new Set();
        const mergeInto = (target, s) => {
          if (s) for (const v of s) target.add(v);
        };
        if (cand.sourceUrl) mergeInto(exact, byUrl.get(normKey(cand.sourceUrl)));
        if (cand.archiveId) mergeInto(exact, byId.get(normKey(cand.archiveId)));
        if (cand.title && cand.maker) {
          mergeInto(exact, byTitleMaker.get(`${normKey(cand.title)}::${normKey(cand.maker)}`));
        }
        const surname = makerSurname(cand.maker, displayName);
        if (surname && byMakerEntries.has(surname)) {
          const candSet = new Set(significantTokens(cand.title).filter((t) => t !== surname));
          if (candSet.size >= 2) {
            for (const entry of byMakerEntries.get(surname)) {
              let overlap = 0;
              for (const t of candSet) {
                if (entry.tokens.has(t)) overlap++;
              }
              const unionSize = candSet.size + entry.tokens.size - overlap;
              const jaccard = unionSize > 0 ? overlap / unionSize : 0;
              if (overlap >= 3 || (overlap >= 2 && jaccard >= 0.5)) {
                for (const c of entry.consumers) {
                  if (!exact.has(c)) possible.add(c);
                }
              }
            }
          }
        }
        return {
          exact: [...exact].sort(),
          possible: [...possible].sort(),
        };
      },
    };
  } catch (err) {
    console.warn(`Warning: Could not parse image library index (${indexPath}): ${err.message}`);
    return null;
  }
}

async function probeImageDimensions(url, userAgent) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': userAgent },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { width: 0, height: 0 };
    const buf = Buffer.from(await res.arrayBuffer());
    const out = execFileSync(
      'python3',
      ['-c', 'import sys, io; from PIL import Image; im = Image.open(io.BytesIO(sys.stdin.buffer.read())); print(f"{im.width} {im.height}")'],
      { input: buf, encoding: 'utf8', timeout: 5000 }
    ).trim();
    const [w, h] = out.split(/\s+/).map(Number);
    return { width: w || 0, height: h || 0 };
  } catch (err) {
    if (process.env.LS_DEBUG_ARCHIVE) {
      console.error(`[archive-sourcing] probeImageDimensions(${url}) failed: ${err.message}`);
    }
    return { width: 0, height: 0 };
  }
}

// ---------------------------------------------------------------------------
// 9 Commercial-Safe Archive Adapters + 2 Quarantined Non-Commercial Adapters
// ---------------------------------------------------------------------------

/** 1. Art Institute of Chicago (CC0 Public Domain · IIIF) */
async function searchArtic(query, limit, orientation, { mediaTypes = [], userAgent }) {
  const fetchLimit = Math.min(40, Math.max(16, limit * 5));
  const fields = 'id,title,artist_title,date_display,medium_display,image_id,artwork_type_title,artwork_type_id,credit_line,thumbnail';
  const typeRe = buildMediaTypeRegex(mediaTypes);

  const searchUrl =
    `https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(query)}` +
    `&query[term][is_public_domain]=true&fields=${fields}&limit=${fetchLimit}`;

  const data = await fetchJson(searchUrl, { userAgent });
  const rows = (data.data || []).filter((d) => d.image_id);

  if (typeRe) {
    rows.sort((a, b) => {
      const am = typeRe.test(`${a.artwork_type_title || ''} ${a.medium_display || ''}`) ? 1 : 0;
      const bm = typeRe.test(`${b.artwork_type_title || ''} ${b.medium_display || ''}`) ? 1 : 0;
      return bm - am;
    });
  }

  const out = [];
  for (const d of rows) {
    const w = Number(d.thumbnail?.width) || 0;
    const h = Number(d.thumbnail?.height) || 0;
    if (w && h && Math.max(w, h) < 900) continue;
    const iiifWidth = w && w >= 900 ? `${w},` : '1200,';
    const item = {
      source: 'artic',
      archive: 'Art Institute of Chicago',
      archiveId: String(d.id),
      title: cleanText(d.title) || 'Untitled',
      maker: cleanText(d.artist_title) || 'Unknown maker',
      date: cleanText(d.date_display) || 'n.d.',
      medium: cleanText(d.medium_display) || cleanText(d.artwork_type_title) || 'Archival work',
      license: 'CC0 Public Domain',
      sourceUrl: `https://www.artic.edu/artworks/${d.id}`,
      imageUrl: `https://www.artic.edu/iiif/2/${d.image_id}/full/${iiifWidth}/0/default.jpg`,
      thumbUrl: `https://www.artic.edu/iiif/2/${d.image_id}/full/400,/0/default.jpg`,
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `Art Institute of Chicago${d.credit_line ? ` (${cleanText(d.credit_line, 90)})` : ''} · CC0 Public Domain`,
      description: cleanText(d.thumbnail?.alt_text, 240),
    };
    if (matchesOrientation(item, orientation)) out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

/** 2. Cleveland Museum of Art (CC0 Open Access) */
async function searchCleveland(query, limit, orientation, { mediaTypes = [], userAgent }) {
  const fetchLimit = Math.min(40, Math.max(16, limit * 5));
  const typeRe = buildMediaTypeRegex(mediaTypes);

  let rows = [];
  if (mediaTypes.length === 1) {
    const typedUrl = `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(query)}&cc0=1&has_image=1&type=${encodeURIComponent(mediaTypes[0])}&limit=${fetchLimit}`;
    const data = await fetchJson(typedUrl, { userAgent });
    rows = data.data || [];
  }
  if (rows.length === 0) {
    const url = `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(query)}&cc0=1&has_image=1&limit=${fetchLimit}`;
    const data = await fetchJson(url, { userAgent });
    rows = data.data || [];
  }

  if (typeRe) {
    rows.sort((a, b) => {
      const am = typeRe.test(`${a.type || ''} ${a.technique || ''}`) ? 1 : 0;
      const bm = typeRe.test(`${b.type || ''} ${b.technique || ''}`) ? 1 : 0;
      return bm - am;
    });
  }

  const out = [];
  for (const d of rows) {
    if (String(d.share_license_status || '').toUpperCase() !== 'CC0') continue;
    const printImg = d.images?.print;
    const webImg = d.images?.web;
    const chosen = printImg?.url ? printImg : webImg;
    if (!chosen?.url) continue;
    const w = Number(chosen.width) || 0;
    const h = Number(chosen.height) || 0;
    if (w && h && Math.max(w, h) < 900) continue;

    const maker = cleanText(d.creators?.[0]?.description) || cleanText(d.culture?.[0]) || 'Unknown maker';
    const item = {
      source: 'cleveland',
      archive: 'Cleveland Museum of Art',
      archiveId: d.accession_number || String(d.id),
      title: cleanText(d.title) || 'Untitled',
      maker,
      date: cleanText(d.creation_date) || 'n.d.',
      medium: cleanText(d.technique) || cleanText(d.type) || 'Archival work',
      license: 'CC0 Public Domain',
      sourceUrl: d.url || `https://www.clevelandart.org/art/${d.accession_number || d.id}`,
      imageUrl: upgradeHttps(chosen.url),
      thumbUrl: upgradeHttps(webImg?.url || chosen.url),
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `Cleveland Museum of Art${d.creditline ? ` (${cleanText(d.creditline, 80)})` : ''} · CC0 Public Domain`,
      description: cleanText(d.did_you_know || d.wall_description || d.tombstone, 240),
    };
    if (matchesOrientation(item, orientation)) out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

/** 3. J. Paul Getty Museum · Open Content Program (CC0 Public Domain · Linked Art + IIIF v3) */
function parseGettyLinkedArt(obj) {
  if (!obj || typeof obj !== 'object') return null;

  const rightsUrls = [];
  const rightsTexts = [];
  for (const s of obj.subject_to || []) {
    for (const c of s.classified_as || []) {
      if (c?.id && /creativecommons|rightsstatements/i.test(c.id)) rightsUrls.push(String(c.id));
      if (c?._label) rightsTexts.push(cleanText(c._label));
    }
    for (const idf of s.identified_by || []) {
      if (idf?.content) rightsTexts.push(cleanText(idf.content));
    }
    for (const ref of s.referred_to_by || []) {
      if (ref?.content) rightsTexts.push(cleanText(ref.content));
    }
    for (const so of s.subject_of || []) {
      if (so?.content) rightsTexts.push(cleanText(so.content));
    }
  }
  const hasInCopyright =
    rightsUrls.some((u) => /rightsstatements\.org\/vocab\/InC/i.test(u)) ||
    rightsTexts.some((t) => /\bin\s+copyright\b/i.test(t) || FORBIDDEN_LICENSE_RE.test(t));
  const hasCc0 =
    rightsUrls.some((u) => /creativecommons\.org\/publicdomain\/zero\/1\.0/i.test(u)) ||
    rightsTexts.some((t) => /creativecommons\.org\/publicdomain\/zero\/1\.0|\bcc0\b/i.test(t));
  const isCc0 = hasCc0 && !hasInCopyright;

  let materialsDesc = '';
  let dimensions = '';
  let dimsFormatted = '';
  let objectType = '';
  let creditLine = '';
  let description = '';
  let placeCreated = '';
  for (const r of obj.referred_to_by || []) {
    const lbl = cleanText(r?._label);
    const clsLabels = (r?.classified_as || []).map((c) => cleanText(c?._label));
    const clsIds = (r?.classified_as || []).map((c) => String(c?.id || ''));
    const content = cleanText(r?.content);
    if (!content) continue;
    if (!materialsDesc && (lbl === 'Materials Description' || clsLabels.includes('Materials Description') || clsIds.some((id) => id.includes('aat/300435429')))) {
      materialsDesc = content;
    } else if (!dimensions && (lbl === 'Dimensions Statement' || clsLabels.includes('Dimensions Description'))) {
      dimensions = content;
    } else if (!dimsFormatted && lbl === 'Dimensions Measurement (Formatted)') {
      dimsFormatted = content;
    } else if (!objectType && (lbl === 'Object Type' || clsLabels.some((c) => /object\/work\s+type/i.test(c)))) {
      objectType = content;
    } else if (!creditLine && (lbl === 'Source Credit Line' || clsLabels.includes('Credit Line'))) {
      creditLine = content;
    } else if (!description && (lbl === 'Object Description' || clsLabels.includes('Description'))) {
      description = content;
    } else if (!placeCreated && (lbl === 'Place Created' || clsLabels.includes('Creation Place Description'))) {
      placeCreated = content;
    }
  }
  const finalDimensions = dimensions || dimsFormatted;
  const classifiedLabels = (obj.classified_as || []).map((c) => cleanText(c?._label)).filter(Boolean);
  const mediumStr = materialsDesc || objectType || classifiedLabels[0] || 'Archival work';

  let accession = '';
  let slug = '';
  let titlePref = '';
  let titlePrimary = '';
  for (const idf of obj.identified_by || []) {
    const lbl = cleanText(idf?._label);
    const clsIds = (idf?.classified_as || []).map((c) => String(c?.id || ''));
    const clsLabels = (idf?.classified_as || []).map((c) => cleanText(c?._label));
    const content = cleanText(idf?.content);
    if (!content) continue;
    if (idf.type === 'Identifier') {
      if (!accession && (lbl === 'Accession Number' || clsIds.some((id) => id.includes('aat/300312355')))) {
        accession = content;
      } else if (!slug && (lbl === 'Slug Identifier' || content.includes('idm:object:slug/'))) {
        const sm = content.match(/slug\/([^/?#]+)/i);
        if (sm) slug = sm[1];
      }
    } else if (idf.type === 'Name') {
      if (!titlePref && (lbl === 'Preferred Title' || clsLabels.includes('Preferred Term'))) {
        titlePref = content;
      } else if (!titlePrimary && clsLabels.includes('Primary Title')) {
        titlePrimary = content;
      }
    }
  }

  let maker = '';
  let date = '';
  const prodParts = [obj.produced_by, ...(obj.produced_by?.part || [])].filter(Boolean);
  for (const p of prodParts) {
    if (!date && p.timespan) {
      const tsName = cleanText(p.timespan.identified_by?.find((x) => x?.content)?.content);
      const b = p.timespan.begin_of_the_begin?.slice(0, 4);
      const e = p.timespan.end_of_the_end?.slice(0, 4);
      date = tsName || (b && e && b !== e ? `${b}–${e}` : b || '');
    }
    if (!maker) {
      for (const ref of p.referred_to_by || []) {
        const rLbl = cleanText(ref?._label);
        const rCls = (ref?.classified_as || []).map((c) => cleanText(c?._label));
        if (/producer/i.test(rLbl) || rCls.some((c) => /producer/i.test(c))) {
          const raw = cleanText(ref?.content);
          if (raw) {
            maker = cleanText(raw.replace(/\s*\([^)]*\)\s*$/, ''));
            break;
          }
        }
      }
    }
    if (!maker && Array.isArray(p.carried_out_by)) {
      const actor = p.carried_out_by.find((a) => a?._label);
      if (actor?._label) maker = cleanText(actor._label);
    }
  }
  if (!maker && obj.produced_by?._label) {
    const m = cleanText(obj.produced_by._label).match(/Production\s+of\s+Artwork\s+by\s+(.+)$/i);
    if (m) maker = cleanText(m[1]);
  }

  let iiifBase = '';
  for (const rep of obj.representation || []) {
    const repId = String(rep?.id || '');
    if (repId.includes('media.getty.edu/iiif/image/')) {
      iiifBase = repId.replace(/\/full\/[^/]+\/0\/default\.\w+$/i, '');
      break;
    }
  }

  return {
    title: titlePref || titlePrimary || '',
    maker,
    date,
    materialsDesc,
    medium: mediumStr,
    dimensions: finalDimensions,
    objectType,
    classifiedLabels,
    accession,
    slug,
    creditLine,
    description: description || placeCreated,
    iiifBase,
    isCc0,
    hasInCopyright,
    rightsUrls,
  };
}

async function searchGetty(query, limit, orientation, { mediaTypes = [], userAgent }) {
  const fetchSize = Math.min(40, Math.max(18, limit * 5));
  const typeParam = mediaTypes.length === 1
    ? `&classification_and_object_type=${encodeURIComponent(mediaTypes[0])}`
    : '';
  const typeRe = buildMediaTypeRegex(mediaTypes);

  const baseUrl =
    `https://www.getty.edu/art/collection/api/search?q=${encodeURIComponent(query)}` +
    `&open_content=true${typeParam}&images=true&size=${fetchSize}`;

  let data = await fetchJson(`${baseUrl}&is_parent=false`, { timeoutMs: 14000, userAgent });
  let rows = (data.data || []).filter((d) => d?.id && d?.manifest?.thumbUuid);
  if (rows.length === 0 && typeParam) {
    const fallbackUrl =
      `https://www.getty.edu/art/collection/api/search?q=${encodeURIComponent(query)}` +
      `&open_content=true&images=true&size=${fetchSize}&is_parent=false`;
    data = await fetchJson(fallbackUrl, { timeoutMs: 14000, userAgent });
    rows = (data.data || []).filter((d) => d?.id && d?.manifest?.thumbUuid);
  }

  const cc0Rows = rows.filter((d) => {
    const lic = String(d.manifest?.license || '');
    if (!/creativecommons\.org\/publicdomain\/zero\/1\.0/i.test(lic)) return false;
    if (/rightsstatements\.org\/vocab\/InC/i.test(lic) || FORBIDDEN_LICENSE_RE.test(lic)) return false;
    return true;
  });
  const singleRows = cc0Rows.filter((d) => !(d.is_parent && Number(d.manifest?.numItems) > 4));
  const pool = singleRows.length > 0 ? singleRows : cc0Rows;
  const inspectPool = pool.slice(0, Math.min(pool.length, Math.max(limit * 4, 14)));

  const enriched = await mapConcurrent(inspectPool, 6, async (row, idx) => {
    const uuid = String(row.id).replace(/^object\//i, '');
    const thumbUuid = String(row.manifest?.thumbUuid || '');
    if (!uuid || !thumbUuid) return null;

    const iiifBase = `https://media.getty.edu/iiif/image/${thumbUuid}`;
    const [laRaw, info] = await Promise.all([
      fetchJson(`https://data.getty.edu/museum/collection/object/${uuid}`, {
        headers: { Accept: 'application/ld+json' },
        timeoutMs: 12000,
        userAgent,
      }).catch(() => null),
      fetchJson(`${iiifBase}/info.json`, { timeoutMs: 10000, userAgent }).catch(() => null),
    ]);

    const la = parseGettyLinkedArt(laRaw);
    if (!la || !la.isCc0) return null;

    const w = Number(info?.width) || 0;
    const h = Number(info?.height) || 0;
    if (!w || !h || Math.max(w, h) < 1000) return null;

    const producers = Array.isArray(row.producers) ? row.producers : [];
    const primaryProducer = producers.find((p) => p?.primary_name);
    const maker = cleanText(primaryProducer?.primary_name) || la.maker || 'Unknown maker';
    const title = cleanText(row.primary_name) || la.title || 'Untitled';
    const date = cleanText(row.date_created) || la.date || 'n.d.';
    const accession = cleanText(row.accession_number || row.object_number) || la.accession || uuid;
    const slug =
      cleanText(row.id_manager_slug) ||
      (String(row.slug_with_path || '').match(/^\/object\/([^/?#]+)/i)?.[1] || '') ||
      la.slug;
    const sourceUrl = slug
      ? `https://www.getty.edu/art/collection/object/${slug}`
      : `https://data.getty.edu/museum/collection/object/${uuid}`;

    const resolvedIiifBase = la.iiifBase || iiifBase;
    const iiifSize = Math.max(w, h) >= 1600 ? '!1600,1600' : 'max';
    const typeScore = typeRe
      ? (typeRe.test(`${la.medium} ${la.objectType} ${la.classifiedLabels.join(' ')}`) ? 1 : 0)
      : 0;

    const item = {
      source: 'getty',
      archive: 'J. Paul Getty Museum',
      archiveId: accession,
      title,
      maker,
      date,
      medium: la.medium || 'Archival work',
      ...(la.dimensions ? { dimensions: la.dimensions } : {}),
      license: 'CC0 Public Domain',
      sourceUrl,
      imageUrl: `${resolvedIiifBase}/full/${iiifSize}/0/default.jpg`,
      thumbUrl: `${resolvedIiifBase}/full/!400,400/0/default.jpg`,
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `J. Paul Getty Museum${accession ? ` (${accession})` : ''} · CC0 Public Domain`,
      description: cleanText(la.description, 240),
      _order: idx,
      _typeScore: typeScore,
    };
    return matchesOrientation(item, orientation) ? item : null;
  });

  const valid = enriched.filter(Boolean);
  valid.sort((a, b) => b._typeScore - a._typeScore || a._order - b._order);
  return valid.slice(0, limit).map(({ _order, _typeScore, ...rest }) => rest);
}

/** 4. Rijksmuseum Amsterdam (Linked Art · CC0 / Public Domain Mark) */
async function searchRijks(query, limit, orientation, { mediaTypes = [], userAgent }) {
  const typeParam = mediaTypes.length === 1 ? `&type=${encodeURIComponent(mediaTypes[0].toLowerCase())}` : '';
  const urls = [
    `https://data.rijksmuseum.nl/search/collection?imageAvailable=true${typeParam}&title=${encodeURIComponent(query)}`,
    `https://data.rijksmuseum.nl/search/collection?imageAvailable=true${typeParam}&description=${encodeURIComponent(query)}`,
    `https://data.rijksmuseum.nl/search/collection?imageAvailable=true${typeParam}&creator=${encodeURIComponent(query)}`,
  ];
  if (typeParam) {
    urls.push(`https://data.rijksmuseum.nl/search/collection?imageAvailable=true&description=${encodeURIComponent(query)}`);
  }

  const seenIds = new Set();
  const candidates = [];
  const searches = await Promise.all(
    urls.map((u) => fetchJson(u, { headers: { Accept: 'application/ld+json' }, timeoutMs: 12000, userAgent }).catch(() => null))
  );
  for (const res of searches) {
    for (const item of (res?.orderedItems || []).slice(0, 12)) {
      if (item?.id && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        candidates.push(item.id);
      }
    }
  }

  const inspectIds = candidates.slice(0, Math.min(candidates.length, Math.max(limit * 8, 24)));
  const resolved = await mapConcurrent(inspectIds, 6, async (objUri) => {
    const obj = await fetchJson(objUri, { headers: { Accept: 'application/ld+json' }, timeoutMs: 12000, userAgent });
    const subjects = Array.isArray(obj.subject_of) ? obj.subject_of : [];

    let iiifMaxUrl = '';
    let rightsUrl = '';
    let rightsLabel = '';
    let webPageUrl = '';
    let enCaption = '';
    let nlCaption = '';

    for (const s of subjects) {
      for (const dc of s.digitally_carried_by || []) {
        const ap = dc.access_point?.[0]?.id || '';
        if (ap.includes('iiif.micr.io') || ap.endsWith('/default.jpg')) {
          iiifMaxUrl = ap;
          for (const ref of dc.referred_to_by || []) {
            if (ref.content) rightsUrl = ref.content;
            if (ref._label) rightsLabel = ref._label;
          }
        } else if (dc.format === 'text/html' && ap.includes('rijksmuseum.nl')) {
          webPageUrl = ap;
        }
      }
      const langs = (s.language || []).map((l) => l.id || '');
      const textContent = (s.part || []).map((p) => p.content).filter(Boolean).join(' ');
      if (textContent) {
        if (langs.some((l) => l.includes('300388277')) && !enCaption) enCaption = textContent;
        else if (langs.some((l) => l.includes('300388256')) && !nlCaption) nlCaption = textContent;
      }
    }

    if (!iiifMaxUrl) return null;
    const isPd =
      /creativecommons\.org\/publicdomain\/(mark|zero)/i.test(rightsUrl) ||
      /public\s*domain/i.test(rightsLabel);
    if (!isPd || /rightsstatements\.org\/vocab\/InC/i.test(rightsUrl)) return null;

    const iiifBase = iiifMaxUrl.replace(/\/full\/[^/]+\/0\/default\.jpg$/, '');
    const info = await fetchJson(`${iiifBase}/info.json`, { timeoutMs: 10000, userAgent }).catch(() => null);
    const w = Number(info?.width) || 0;
    const h = Number(info?.height) || 0;
    if (w && h && Math.max(w, h) < 900) return null;

    let objectNumber = '';
    let titleEn = '';
    let titleAny = '';
    for (const idf of obj.identified_by || []) {
      const classes = (idf.classified_as || []).map((c) => c.id || '');
      if (idf.type === 'Identifier' && classes.some((c) => c.includes('300312355'))) {
        objectNumber = idf.content || objectNumber;
      }
      if (idf.type === 'Name' && idf.content) {
        const langs = (idf.language || []).map((l) => l.id || '');
        if (langs.some((l) => l.includes('300388277')) && !titleEn) titleEn = idf.content;
        if (!titleAny) titleAny = idf.content;
      }
    }

    let maker = '';
    let date = '';
    const prodParts = [obj.produced_by, ...(obj.produced_by?.part || [])].filter(Boolean);
    for (const p of prodParts) {
      if (!date && p.timespan) {
        const tsName = p.timespan.identified_by?.find((x) => x.content)?.content;
        const begin = p.timespan.begin_of_the_begin?.slice(0, 4);
        const end = p.timespan.end_of_the_end?.slice(0, 4);
        date = tsName || (begin && end && begin !== end ? `${begin}–${end}` : begin || '');
      }
      if (!maker && Array.isArray(p.carried_out_by)) {
        for (const actor of p.carried_out_by) {
          const note =
            actor.notation?.find((n) => n['@language'] === 'en')?.['@value'] ||
            actor.notation?.[0]?.['@value'] ||
            actor._label;
          if (note) {
            maker = note;
            break;
          }
        }
      }
    }

    const title = cleanText(titleEn || enCaption || titleAny || nlCaption || objectNumber || 'Untitled');
    const item = {
      source: 'rijks',
      archive: 'Rijksmuseum Amsterdam',
      archiveId: objectNumber || objUri.split('/').pop(),
      title,
      maker: cleanText(maker) || 'Unknown maker',
      date: cleanText(date) || 'n.d.',
      medium: 'Archival work (Rijksmuseum Collection)',
      license: 'Public Domain Mark / CC0',
      sourceUrl: objectNumber
        ? `https://www.rijksmuseum.nl/en/collection/${encodeURIComponent(objectNumber)}`
        : webPageUrl || objUri,
      imageUrl: `${iiifBase}/full/1600,/0/default.jpg`,
      thumbUrl: `${iiifBase}/full/400,/0/default.jpg`,
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `Rijksmuseum Amsterdam (${objectNumber || objUri.split('/').pop()}) · Public Domain`,
      description: cleanText(enCaption || nlCaption, 240),
    };
    return matchesOrientation(item, orientation) ? item : null;
  });

  return resolved.filter(Boolean).slice(0, limit);
}

/** 5. Library of Congress Digital Collections (PPOC JSON API + Commons LoC Mirror Fallback on 429) */
async function searchLocViaCommonsFallback(query, limit, orientation, { userAgent }) {
  const gsrlimit = Math.min(30, Math.max(15, limit * 5));
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
    `&gsrsearch=${encodeURIComponent(`${query} "Library of Congress" filetype:bitmap`)}&gsrlimit=${gsrlimit}` +
    `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600&format=json`;
  const data = await fetchJson(url, { userAgent });
  const pages = Object.values(data.query?.pages || {}).sort((a, b) => {
    const ac = CROPPED_DERIVATIVE_RE.test(a.title || '') ? 1 : 0;
    const bc = CROPPED_DERIVATIVE_RE.test(b.title || '') ? 1 : 0;
    return ac - bc || (a.index || 0) - (b.index || 0);
  });

  const out = [];
  for (const page of pages) {
    const ii = page.imageinfo?.[0];
    if (!ii) continue;
    const mime = String(ii.mime || '').toLowerCase();
    if (!/^image\/(jpeg|jpg|png|webp|tiff)$/.test(mime)) continue;
    const w = Number(ii.width) || 0;
    const h = Number(ii.height) || 0;
    if (Math.max(w, h) < 1000) continue;

    const ext = ii.extmetadata || {};
    const imgDescRaw = cleanText(ext.ImageDescription?.value);
    const combinedMeta = `${cleanText(ext.Credit?.value)} ${imgDescRaw} ${cleanText(ext.Attribution?.value)} ${page.title}`;
    if (!/library of congress|loc\.gov|lc-dig|lc-usz/i.test(combinedMeta)) continue;

    const licShort = cleanText(ext.LicenseShortName?.value);
    const usageTerms = cleanText(ext.UsageTerms?.value);
    const licUrl = cleanText(ext.LicenseUrl?.value);
    const combinedLic = `${licShort} ${usageTerms} ${licUrl}`;
    if (FORBIDDEN_LICENSE_RE.test(combinedLic) || !isCommercialSafeLicense(combinedLic)) continue;

    const cleanUrl = (u) => String(u || '').replace(/\?utm_source=.*$/, '');
    const rawImageUrl = mime === 'image/tiff' || w > 3800 ? cleanUrl(ii.thumburl || ii.url) : cleanUrl(ii.url || ii.thumburl);
    const title = cleanText(ext.ObjectName?.value) ||
      cleanText(page.title.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' '));
    const maker = cleanText(ext.Artist?.value, 120) || 'Unknown maker';
    const date = cleanText(ext.DateTimeOriginal?.value, 60) || 'n.d.';
    const locIdMatch = combinedMeta.match(/\b(LC-(?:DIG|USZ|USW|USF|B|D|F)[A-Z0-9-]+|ppmsc\.\d+)\b/i);
    const isCropped = CROPPED_DERIVATIVE_RE.test(`${page.title} ${ii.descriptionurl || ''} ${title}`);
    const isRestored = RESTORATION_DERIVATIVE_RE.test(`${page.title} ${maker} ${cleanText(ext.Credit?.value)}`);

    const item = {
      source: 'loc',
      archive: 'Library of Congress (via Wikimedia Commons)',
      archiveId: locIdMatch ? locIdMatch[1].toUpperCase() : page.title,
      title,
      maker,
      date,
      medium: cleanText(ext.Medium?.value) || (mime === 'image/tiff' ? 'Archival LoC TIFF scan' : 'Archival LoC plate'),
      ...(isCropped ? { cropWarning: true } : {}),
      ...(isRestored ? { derivative: 'archival-restoration' } : {}),
      license: 'Public Domain (Library of Congress · Commons mirror)',
      sourceUrl: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      imageUrl: rawImageUrl,
      thumbUrl: cleanUrl(ii.thumburl || ii.url),
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `Library of Congress (${locIdMatch ? locIdMatch[1].toUpperCase() : 'Commons mirror'}) · Public Domain`,
      description: cleanText(imgDescRaw, 240),
    };
    if (matchesOrientation(item, orientation)) out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

async function searchLoc(query, limit, orientation, { userAgent }) {
  const fetchCount = Math.min(40, Math.max(18, limit * 6));
  const searchUrl = `https://www.loc.gov/pictures/search/?q=${encodeURIComponent(query)}&fo=json&c=${fetchCount}`;
  let data;
  try {
    data = await fetchJson(searchUrl, { timeoutMs: 18000, retries: 1, userAgent });
  } catch (err) {
    if (/HTTP 429/i.test(err.message)) {
      return searchLocViaCommonsFallback(query, limit, orientation, { userAgent });
    }
    throw err;
  }
  const raw = (data.results || []).filter(
    (r) =>
      r.pk &&
      r.image?.full &&
      !/notdigitized|notdig|grouprecord|static\/images\/item|placeholder/i.test(r.image.full) &&
      /(?:cdn|tile)\.loc\.gov/i.test(r.image.full)
  );

  const inspectPool = raw.slice(0, Math.min(raw.length, Math.max(limit * 3, 10)));
  const enriched = await mapConcurrent(inspectPool, 2, async (row) => {
    const detail = await fetchJson(`https://www.loc.gov/pictures/item/${row.pk}/?fo=json`, {
      timeoutMs: 14000,
      retries: 2,
      userAgent,
    }).catch(() => null);
    if (!detail) return null;

    const it = detail.item || {};
    const rights = String(it.rights_information || it.rights_advisory || '');
    if (detail.unrestricted === false) return null;
    if (/protected\s*by\s*copyright|copyright\s*by\s+[^.]+\s+all\s*rights/i.test(rights) && !/no\s*known\s*restrictions/i.test(rights)) {
      return null;
    }

    const resources = Array.isArray(detail.resources) ? detail.resources : [];
    if (!resources.length) return null;

    let bestLarge = '';
    let bestTif = '';
    let bestThumb = upgradeHttps(row.image?.thumb || row.image?.full || '');

    for (const res of resources) {
      if (res.large && !/notdig|grouprecord/i.test(res.large) && /(?:cdn|tile)\.loc\.gov/i.test(res.large)) {
        bestLarge = upgradeHttps(res.large);
        if (res.larger && !/notdig/i.test(res.larger)) bestTif = upgradeHttps(res.larger);
        if (res.medium && !/notdig/i.test(res.medium)) bestThumb = upgradeHttps(res.medium);
        break;
      }
    }
    if (!bestLarge || /static\/images\/item|grouprecord|notdig/i.test(bestLarge)) return null;

    const maker =
      cleanText(it.creators?.[0]?.title || row.creator)
        .replace(/,\s*\d{4}-(\d{4})?,?\s*(artist|creator|author|engraver|architect)?\.?$/i, '')
        .trim() || 'Unknown maker';
    const makerClean = /^[^,]+,\s+[^,]+$/.test(maker)
      ? maker.split(',').map((s) => s.trim()).reverse().join(' ')
      : maker;
    const partOf = (it.collections || []).map((c) => c.title).filter(Boolean).slice(0, 2).join('; ');
    const reproNum = cleanText((it.reproduction_number || row.reproduction_number || '').split('\n')[0]);

    const dims = await probeImageDimensions(bestLarge, userAgent);
    const w = dims.width;
    const h = dims.height;
    if (!w || !h || Math.max(w, h) < 900) return null;

    const rawMedium = cleanText(it.mediums?.[0]?.medium || row.medium);
    const item = {
      source: 'loc',
      archive: `Library of Congress${partOf ? ` (${partOf})` : ''}`,
      archiveId: reproNum || it.call_number || String(row.pk),
      title: cleanText(it.title || row.title) || 'Untitled',
      maker: makerClean,
      date: cleanText(it.created_published_date || row.created_published_date).replace(/\.$/, '') || 'n.d.',
      medium: rawMedium || 'Archival work (Library of Congress)',
      license: /no\s*known\s*restrictions/i.test(rights)
        ? 'Public Domain (No known restrictions · LoC)'
        : 'Public Domain (Library of Congress)',
      sourceUrl: `https://www.loc.gov/pictures/item/${row.pk}/`,
      imageUrl: bestLarge,
      ...(bestTif ? { masterTifUrl: bestTif } : {}),
      thumbUrl: bestThumb,
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `Library of Congress (${reproNum || row.pk}) · Public Domain`,
      description: cleanText(it.summary || it.notes?.[0]?.note || partOf, 240),
    };
    if (orientation && orientation !== 'any' && !matchesOrientation(item, orientation)) return null;
    return item;
  }, 220);

  return enriched.filter(Boolean).slice(0, limit);
}

/** 6. Wikimedia Commons (Strict PD / CC0 / CC-BY / CC-BY-SA · >= 1000 px) */
async function searchCommons(query, limit, orientation, { userAgent }) {
  const gsrlimit = Math.min(30, Math.max(15, limit * 5));
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
    `&gsrsearch=${encodeURIComponent(`${query} filetype:bitmap`)}&gsrlimit=${gsrlimit}` +
    `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600&format=json`;
  const data = await fetchJson(url, { userAgent });
  const pages = Object.values(data.query?.pages || {}).sort((a, b) => {
    const ac = CROPPED_DERIVATIVE_RE.test(a.title || '') ? 1 : 0;
    const bc = CROPPED_DERIVATIVE_RE.test(b.title || '') ? 1 : 0;
    return ac - bc || (a.index || 0) - (b.index || 0);
  });

  const out = [];
  for (const page of pages) {
    const ii = page.imageinfo?.[0];
    if (!ii) continue;
    const mime = String(ii.mime || '').toLowerCase();
    if (!/^image\/(jpeg|jpg|png|webp|tiff)$/.test(mime)) continue;
    const w = Number(ii.width) || 0;
    const h = Number(ii.height) || 0;
    if (w < 1000) continue;

    const ext = ii.extmetadata || {};
    const licShort = cleanText(ext.LicenseShortName?.value);
    const usageTerms = cleanText(ext.UsageTerms?.value);
    const licUrl = cleanText(ext.LicenseUrl?.value);
    const combinedLic = `${licShort} ${usageTerms} ${licUrl}`;
    if (FORBIDDEN_LICENSE_RE.test(combinedLic)) continue;
    if (!/^(public\s*domain|pd[\s-]|cc0|cc\s*by(\s*-?\s*sa)?\s*[\d.]*)$/i.test(licShort) && !ALLOWED_LICENSE_RE.test(combinedLic)) {
      continue;
    }

    const cleanUrl = (u) => String(u || '').replace(/\?utm_source=.*$/, '');
    const rawImageUrl = mime === 'image/tiff' || w > 3800 ? cleanUrl(ii.thumburl || ii.url) : cleanUrl(ii.url || ii.thumburl);

    const title = cleanText(ext.ObjectName?.value) ||
      cleanText(page.title.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' '));
    const maker = cleanText(ext.Artist?.value, 120) || 'Unknown maker';
    const date = cleanText(ext.DateTimeOriginal?.value, 60) || 'n.d.';
    const descFull = cleanText(ext.ImageDescription?.value);
    const desc = cleanText(descFull, 240);
    const creditRaw = cleanText(ext.Credit?.value, 120);
    const upstream = extractUpstreamArchiveFromCommons(ext, page.title);
    const isCropped = CROPPED_DERIVATIVE_RE.test(`${page.title} ${ii.descriptionurl || ''} ${title}`);
    const isRestored = RESTORATION_DERIVATIVE_RE.test(`${page.title} ${maker} ${creditRaw}`);

    const archiveLabel = upstream.holder
      ? (upstream.holder.includes('Wikimedia Commons') ? upstream.holder : `${upstream.holder} (via Wikimedia Commons)`)
      : upstream.dealerOrFlickr
        ? `UNVERIFIED DEALER/AGGREGATOR (${upstream.dealerOrFlickr} via Wikimedia Commons)`
        : 'Wikimedia Commons (UNVERIFIED UPSTREAM HOLDER — verify Credit/Source before fetch)';

    const item = {
      source: 'commons',
      archive: archiveLabel,
      ...(upstream.holder ? { upstreamHolder: upstream.holder } : {}),
      ...(upstream.dealerOrFlickr ? { dealerOrFlickr: upstream.dealerOrFlickr } : {}),
      archiveId: page.title,
      title,
      maker,
      date,
      medium: cleanText(ext.Medium?.value) || (mime === 'image/tiff' ? 'Archival scan (Wikimedia Commons)' : 'Archival work (Wikimedia Commons)'),
      ...(isCropped ? { cropWarning: true } : {}),
      ...(isRestored ? { derivative: 'archival-restoration' } : {}),
      license: licShort || usageTerms || 'Public Domain',
      sourceUrl: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      imageUrl: rawImageUrl,
      thumbUrl: cleanUrl(ii.thumburl || ii.url),
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `${maker} · ${upstream.holder || 'Wikimedia Commons'}${creditRaw && !/^own work$/i.test(creditRaw) ? ` (${cleanText(creditRaw, 90)})` : ''} · ${licShort || 'PD'}`,
      description: desc,
    };
    if (matchesOrientation(item, orientation)) out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

/** 7. Openverse Aggregator (CC0 / PDM / CC-BY / CC-BY-SA · >= 1000 px · Zero Watermarks) */
async function searchOpenverse(query, limit, orientation, { userAgent }) {
  const pageSize = Math.min(40, Math.max(18, limit * 5));
  const arMap = { landscape: 'wide', portrait: 'tall', square: 'square' };
  const arParam = arMap[orientation] ? `&aspect_ratio=${arMap[orientation]}` : '';
  let url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&license=cc0,pdm,by,by-sa&size=large${arParam}&page_size=${pageSize}`;
  let data = await fetchJson(url, { userAgent });
  if (!(data.results || []).length) {
    url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&license=cc0,pdm,by,by-sa${arParam}&page_size=${pageSize}`;
    data = await fetchJson(url, { userAgent });
  }

  const allowedCodes = new Set(['cc0', 'pdm', 'by', 'by-sa']);
  const out = [];
  for (const r of data.results || []) {
    const licCode = String(r.license || '').toLowerCase();
    if (!allowedCodes.has(licCode)) continue;
    if (String(r.filetype || '').toLowerCase() === 'svg') continue;
    const w = Number(r.width) || 0;
    const h = Number(r.height) || 0;
    if (w < 1000) continue;

    const hay = `${r.url || ''} ${r.foreign_landing_url || ''} ${r.title || ''} ${r.source || ''} ${r.provider || ''}`;
    if (WATERMARK_REJECT_RE.test(hay)) continue;

    const licLabel =
      licCode === 'cc0'
        ? 'CC0 1.0 Public Domain'
        : licCode === 'pdm'
          ? 'Public Domain Mark'
          : `CC ${licCode.toUpperCase()} ${r.license_version || ''}`.trim();

    const item = {
      source: 'openverse',
      archive: `Openverse (${r.source || r.provider || 'aggregated'})`,
      archiveId: r.id,
      title: cleanText(r.title) || 'Untitled',
      maker: cleanText(r.creator) || 'Unknown maker',
      date: r.indexed_on ? r.indexed_on.slice(0, 4) : 'n.d.',
      medium: `Open-access image (${r.source || r.provider || 'Openverse'})`,
      license: licLabel,
      sourceUrl: r.foreign_landing_url || r.url,
      imageUrl: upgradeHttps(r.url),
      thumbUrl: upgradeHttps(r.thumbnail || r.url),
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `${cleanText(r.creator) || 'Creator'} via ${r.source || 'Openverse'} · ${licLabel}`,
      description: cleanText((r.tags || []).slice(0, 6).map((t) => t.name).join(', '), 160),
    };
    if (matchesOrientation(item, orientation)) out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

/** 8. NASA Image & Video Library (Public Domain) */
async function searchNasa(query, limit, orientation, { userAgent }) {
  const pageSize = Math.min(25, Math.max(10, limit * 3));
  const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page_size=${pageSize}`;
  const data = await fetchJson(url, { userAgent });
  const items = (data.collection?.items || []).slice(0, Math.max(limit * 3, 10));

  const enriched = await mapConcurrent(items, 6, async (entry) => {
    const meta = entry.data?.[0];
    if (!meta?.nasa_id) return null;
    const assets = entry.href ? await fetchJson(upgradeHttps(entry.href), { timeoutMs: 10000, userAgent }).catch(() => []) : [];
    const urls = Array.isArray(assets) ? assets.map(upgradeHttps) : [];

    const large = urls.find((u) => /~large\.(jpe?g|png)$/i.test(u));
    const orig = urls.find((u) => /~orig\.(jpe?g|png)$/i.test(u));
    const medium = urls.find((u) => /~medium\.(jpe?g|png)$/i.test(u));
    const metaJsonUrl = urls.find((u) => /metadata\.json$/i.test(u));
    const thumb = entry.links?.find((l) => l.rel === 'preview')?.href || urls.find((u) => /~thumb\.jpg$/i.test(u)) || medium || large;
    const imageUrl = large || orig || medium;
    if (!imageUrl) return null;

    let w = 0;
    let h = 0;
    if (metaJsonUrl) {
      const m = await fetchJson(metaJsonUrl, { timeoutMs: 6000, userAgent }).catch(() => null);
      if (m) {
        w = Number(m['File:ImageWidth'] || m['EXIF:ExifImageWidth'] || m['Composite:ImageSize']?.split?.('x')?.[0]) || 0;
        h = Number(m['File:ImageHeight'] || m['EXIF:ExifImageHeight'] || m['Composite:ImageSize']?.split?.('x')?.[1]) || 0;
      }
    }
    if (!w || !h) {
      const dims = await probeImageDimensions(large || medium || thumb || imageUrl, userAgent);
      w = dims.width;
      h = dims.height;
    }

    const item = {
      source: 'nasa',
      archive: `NASA Image Library (${meta.center || 'NASA'})`,
      archiveId: meta.nasa_id,
      title: cleanText(meta.title) || meta.nasa_id,
      maker: cleanText(meta.photographer || meta.secondary_creator) || `NASA (${meta.center || 'Public Affairs'})`,
      date: meta.date_created ? meta.date_created.slice(0, 10) : 'n.d.',
      medium: 'NASA archival image',
      license: 'Public Domain (NASA)',
      sourceUrl: `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}`,
      imageUrl,
      thumbUrl: upgradeHttps(thumb || imageUrl),
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `NASA / ${meta.center || 'HQ'} (${meta.nasa_id}) · Public Domain`,
      description: cleanText(meta.description, 240),
    };
    if (orientation && orientation !== 'any' && !matchesOrientation(item, orientation)) return null;
    return item;
  }, 220);

  return enriched.filter(Boolean).slice(0, limit);
}

/** 9. Wellcome Collection London (CC0 / PDM / CC-BY / CC-BY-SA · IIIF) */
async function searchWellcome(query, limit, orientation, { mediaTypes = [], userAgent }) {
  const pageSize = Math.min(30, Math.max(12, limit * 4));
  const allowedLic = new Set(['pdm', 'cc0', 'cc-by', 'cc-by-sa']);

  async function runWellcomeQuery(q) {
    const url =
      `https://api.wellcomecollection.org/catalogue/v2/images?query=${encodeURIComponent(q)}` +
      `&locations.license=pdm,cc0,cc-by,cc-by-sa&pageSize=${pageSize}`;
    const data = await fetchJson(url, { userAgent });
    const out = [];
    for (const r of data.results || []) {
      const loc = (r.locations || []).find(
        (l) => l.locationType?.id === 'iiif-image' && allowedLic.has(String(l.license?.id || '').toLowerCase())
      );
      if (!loc?.url) continue;
      const ar = Number(r.aspectRatio) || 0;
      const approxOrient = ar ? (ar >= 1.12 ? 'landscape' : ar <= 0.89 ? 'portrait' : 'square') : 'unknown';
      if (orientation && orientation !== 'any' && approxOrient !== 'unknown' && approxOrient !== orientation) continue;
      out.push({ r, loc });
    }
    return out;
  }

  let candidates = mediaTypes.length === 1
    ? await runWellcomeQuery(`${query} ${mediaTypes[0]}`)
    : await runWellcomeQuery(query);
  if (candidates.length < limit && mediaTypes.length === 1) {
    const fallback = await runWellcomeQuery(query);
    const seen = new Set(candidates.map((c) => c.r.source?.id || c.r.id));
    for (const c of fallback) {
      const key = c.r.source?.id || c.r.id;
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(c);
      }
    }
  }

  const seenWorkIds = new Set();
  candidates = candidates.filter((c) => {
    const key = c.r.source?.id || c.r.id;
    if (seenWorkIds.has(key)) return false;
    seenWorkIds.add(key);
    return true;
  });

  const inspectPool = candidates.slice(0, Math.min(candidates.length, Math.max(limit * 3, 10)));
  const enriched = await mapConcurrent(inspectPool, 6, async ({ r, loc }) => {
    const infoUrl = upgradeHttps(loc.url);
    const iiifBase = infoUrl.replace(/\/info\.json$/, '');
    const workId = r.source?.id || '';

    const [info, work] = await Promise.all([
      fetchJson(infoUrl, { timeoutMs: 10000, userAgent }).catch(() => null),
      workId
        ? fetchJson(`https://api.wellcomecollection.org/catalogue/v2/works/${workId}?include=contributors,production`, {
            timeoutMs: 10000,
            userAgent,
          }).catch(() => null)
        : null,
    ]);

    const w = Number(info?.width) || 0;
    const h = Number(info?.height) || 0;
    if (w && h && Math.max(w, h) < 1000) return null;

    const licId = String(loc.license?.id || '').toLowerCase();
    const licLabel = loc.license?.label || licId.toUpperCase();
    const rawTitle = cleanText(r.source?.title || work?.title) || 'Untitled';
    const maker = cleanText(work?.contributors?.[0]?.agent?.label) || 'Unknown maker';
    let date = cleanText(work?.production?.[0]?.dates?.[0]?.label);
    if (!date) {
      const mYr = rawTitle.match(/\b(1[5-9]\d{2}(?:[/-]\d{2,4})?|ca\.?\s*1[5-9]\d{2})\b/i);
      if (mYr) date = mYr[1];
    }
    const medium = cleanText(work?.physicalDescription) || 'Archival work (Wellcome Collection)';

    const targetWidth = w && w < 1600 ? 'max' : '1600,';
    const item = {
      source: 'wellcome',
      archive: 'Wellcome Collection, London',
      archiveId: workId || r.id,
      title: rawTitle,
      maker,
      date: date || 'n.d.',
      medium,
      license: licLabel,
      sourceUrl: workId ? `https://wellcomecollection.org/works/${workId}` : 'https://wellcomecollection.org/',
      imageUrl: `${iiifBase}/full/${targetWidth}/0/default.jpg`,
      thumbUrl: `${iiifBase}/full/400,/0/default.jpg`,
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `Wellcome Collection, London (${workId || r.id}) · ${licLabel}`,
      description: cleanText(work?.description || rawTitle, 240),
    };
    return matchesOrientation(item, orientation) ? item : null;
  });

  return enriched.filter(Boolean).slice(0, limit);
}

/** Quarantined Opt-In 1: Victoria & Albert Museum London (NON-COMMERCIAL ONLY) */
async function searchVam(query, limit, orientation, { userAgent }) {
  const pageSize = Math.min(80, Math.max(40, limit * 12));
  const url =
    `https://api.vam.ac.uk/v2/objects/search?q=${encodeURIComponent(query)}` +
    `&images_exist=1&year_made_to=1928&page_size=${pageSize}`;
  const data = await fetchJson(url, { userAgent });
  const records = (data.records || []).filter((r) => r._primaryImageId);
  const inspectPool = records.slice(0, Math.min(records.length, Math.max(limit * 4, 16)));

  const enriched = await mapConcurrent(inspectPool, 6, async (rec) => {
    const imgId = rec._primaryImageId;
    const [info, detail] = await Promise.all([
      fetchJson(`https://framemark.vam.ac.uk/collections/${imgId}/info.json`, { timeoutMs: 10000, userAgent }).catch(() => null),
      fetchJson(`https://api.vam.ac.uk/v2/museumobject/${rec.systemNumber}`, { timeoutMs: 10000, userAgent }).catch(() => null),
    ]);
    const w = Number(info?.width) || 0;
    const h = Number(info?.height) || 0;
    if (w && h && Math.max(w, h) < 1000) return null;

    const r = detail?.record || {};
    const makerRaw = rec._primaryMaker?.name || r.artistMakerPerson?.[0]?.name?.text || 'Unknown maker';
    const maker = /^[^,]+,\s+[^,]+$/.test(makerRaw)
      ? makerRaw.split(',').map((s) => s.trim()).reverse().join(' ')
      : makerRaw;

    const item = {
      source: 'vam',
      archive: 'Victoria and Albert Museum, London',
      archiveId: rec.accessionNumber || rec.systemNumber,
      title: cleanText(rec._primaryTitle || r.titles?.[0]?.title) || 'Untitled',
      maker: cleanText(maker),
      date: cleanText(rec._primaryDate || r.productionDates?.[0]?.date?.text) || 'Pre-1929',
      medium: cleanText(r.materialsAndTechniques || rec.objectType) || 'Archival work',
      license: 'Non-Commercial Educational Only (V&A scan terms)',
      licenseRisk: 'non-commercial',
      sourceUrl: `https://collections.vam.ac.uk/item/${rec.systemNumber}/`,
      imageUrl: `https://framemark.vam.ac.uk/collections/${imgId}/full/!1600,1600/0/default.jpg`,
      thumbUrl: `https://framemark.vam.ac.uk/collections/${imgId}/full/!400,400/0/default.jpg`,
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `Victoria and Albert Museum, London · Non-Commercial Educational Only (V&A scan terms)`,
      description: cleanText(r.briefDescription || r.summaryDescription, 240),
    };
    return matchesOrientation(item, orientation) ? item : null;
  });

  return enriched.filter(Boolean).slice(0, limit);
}

/** Quarantined Opt-In 2: Bibliothèque nationale de France · Gallica (NON-COMMERCIAL ONLY) */
async function searchBnf(query, limit, orientation, { userAgent }) {
  const sruUrl =
    `https://gallica.bnf.fr/SRU?version=1.2&operation=searchRetrieve` +
    `&query=${encodeURIComponent(`(gallica all "${query}") and (dc.type all "image")`)}` +
    `&maximumRecords=${Math.min(20, Math.max(8, limit * 3))}`;
  const res = await fetch(sruUrl, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from BnF Gallica SRU`);
  const xml = await res.text();
  const arkMatches = [...xml.matchAll(/https?:\/\/gallica\.bnf\.fr\/ark:\/12148\/([a-z0-9]+)/gi)];
  const seen = new Set();
  const arks = [];
  for (const m of arkMatches) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      arks.push(m[1]);
    }
  }

  const enriched = await mapConcurrent(arks.slice(0, limit * 2), 4, async (arkId) => {
    const iiifBase = `https://gallica.bnf.fr/iiif/ark:/12148/${arkId}/f1`;
    const info = await fetchJson(`${iiifBase}/info.json`, { timeoutMs: 10000, userAgent }).catch(() => null);
    const w = Number(info?.width) || 0;
    const h = Number(info?.height) || 0;
    if (w && h && Math.max(w, h) < 900) return null;
    const item = {
      source: 'bnf',
      archive: 'Bibliothèque nationale de France (Gallica)',
      archiveId: `ark:/12148/${arkId}`,
      title: `BnF Gallica item ${arkId}`,
      maker: 'See Gallica record',
      date: 'n.d.',
      medium: 'Archival plate (BnF Gallica)',
      license: 'Non-Commercial Only (BnF Gallica terms)',
      licenseRisk: 'non-commercial',
      sourceUrl: `https://gallica.bnf.fr/ark:/12148/${arkId}`,
      imageUrl: `${iiifBase}/full/1600,/0/native.jpg`,
      thumbUrl: `${iiifBase}/full/400,/0/native.jpg`,
      width: w,
      height: h,
      orientation: getOrientation(w, h),
      credit: `Bibliothèque nationale de France (ark:/12148/${arkId}) · Non-Commercial Only`,
      description: '',
    };
    return matchesOrientation(item, orientation) ? item : null;
  });

  return enriched.filter(Boolean).slice(0, limit);
}

const ADAPTERS = {
  artic: searchArtic,
  cleveland: searchCleveland,
  getty: searchGetty,
  rijks: searchRijks,
  loc: searchLoc,
  commons: searchCommons,
  openverse: searchOpenverse,
  nasa: searchNasa,
  wellcome: searchWellcome,
  vam: searchVam,
  bnf: searchBnf,
};

// ---------------------------------------------------------------------------
// Contact Sheet Generator (PIL)
// ---------------------------------------------------------------------------

async function buildContactSheet(results, outPath, { displayName = 'Lesson Studio', userAgent }) {
  if (!results.length) return null;
  const absOut = resolve(process.cwd(), outPath);
  mkdirSync(dirname(absOut), { recursive: true });

  const tmp = mkdtempSync(join(tmpdir(), 'ls-sheet-'));
  try {
    const manifest = [];
    await mapConcurrent(results, 6, async (item, i) => {
      const thumbPath = join(tmp, `thumb-${String(i + 1).padStart(3, '0')}.img`);
      const tryUrls = [item.thumbUrl, item.imageUrl].filter(Boolean);
      let ok = false;
      for (const u of tryUrls) {
        try {
          const res = await fetch(u, {
            headers: { 'User-Agent': userAgent },
            redirect: 'follow',
            signal: AbortSignal.timeout(14000),
          });
          if (!res.ok) continue;
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 512) continue;
          writeFileSync(thumbPath, buf);
          ok = true;
          break;
        } catch (err) {
          if (process.env.LS_DEBUG_ARCHIVE) {
            console.error(`[contact-sheet] thumb fetch failed (${u}): ${err.message}`);
          }
        }
      }
      manifest[i] = {
        index: item.index,
        source: item.source.toUpperCase(),
        title: item.title,
        maker: item.maker,
        date: item.date,
        dims: item.width && item.height ? `${item.width}x${item.height}` : 'res:auto',
        license: item.license,
        used: item.alreadyUsedIn || [],
        possible: item.possibleMatches || [],
        path: ok ? thumbPath : null,
      };
    });

    const manifestFile = join(tmp, 'manifest.json');
    writeFileSync(manifestFile, JSON.stringify(manifest));

    const headerTitle = `${displayName.toUpperCase()} ARCHIVE CONTACT SHEET`;
    const pyScript = `
import json, math, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps

manifest = json.load(open(sys.argv[1], "r", encoding="utf-8"))
out_path = sys.argv[2]
header_title = sys.argv[3]

cols = min(4, max(1, len(manifest)))
rows = math.ceil(len(manifest) / cols)
cell_w, cell_h = 390, 340
img_w, img_h = 366, 224
pad = 16
header_h = 46

sheet_w = pad + cols * (cell_w + pad)
sheet_h = header_h + pad + rows * (cell_h + pad)
canvas = Image.new("RGB", (sheet_w, sheet_h), (20, 19, 17))
draw = ImageDraw.Draw(canvas)

def load_font(size):
    for p in [
        "/System/Library/Fonts/Helvetica.ttc",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()

f_head = load_font(18)
f_badge = load_font(13)
f_title = load_font(13)
f_meta = load_font(12)

draw.text((pad, 13), f"{header_title}  |  {len(manifest)} CANDIDATES", fill=(216, 155, 62), font=f_head)

for i, item in enumerate(manifest):
    r, c = divmod(i, cols)
    x0 = pad + c * (cell_w + pad)
    y0 = header_h + pad + r * (cell_h + pad)
    draw.rectangle([x0, y0, x0 + cell_w, y0 + cell_h], fill=(28, 27, 25), outline=(66, 62, 56), width=1)

    ix = x0 + (cell_w - img_w) // 2
    iy = y0 + 10
    draw.rectangle([ix, iy, ix + img_w, iy + img_h], fill=(14, 13, 12))

    if item["path"]:
        try:
            im = Image.open(item["path"])
            im = ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((img_w - 4, img_h - 4), Image.Resampling.LANCZOS)
            px = ix + (img_w - im.width) // 2
            py = iy + (img_h - im.height) // 2
            canvas.paste(im, (px, py))
        except Exception:
            draw.text((ix + 16, iy + 96), "Thumbnail decode failed", fill=(180, 90, 80), font=f_meta)
    else:
        draw.text((ix + 16, iy + 96), "Thumbnail unavailable", fill=(150, 142, 132), font=f_meta)

    badge_txt = f" #{item['index']}  {item['source']} "
    draw.rectangle([ix + 4, iy + 4, ix + 14 + len(badge_txt) * 8, iy + 26], fill=(212, 150, 58))
    draw.text((ix + 8, iy + 8), badge_txt.strip(), fill=(18, 17, 15), font=f_badge)

    ty = iy + img_h + 8
    title = (item["title"] or "Untitled")[:46]
    maker = f"{(item['maker'] or 'Unknown')[:30]}  |  {(item['date'] or 'n.d.')[:14]}"
    dims_lic = f"{item['dims']}  |  {(item['license'] or '')[:30]}"
    draw.text((ix, ty), title, fill=(242, 238, 230), font=f_title)
    draw.text((ix, ty + 20), maker, fill=(195, 188, 176), font=f_meta)
    draw.text((ix, ty + 38), dims_lic, fill=(148, 142, 132), font=f_meta)
    if item["used"]:
        warn = "USED IN: " + ", ".join(item["used"][:4])
        draw.rectangle([ix, ty + 58, ix + img_w, ty + 80], fill=(138, 38, 30))
        draw.text((ix + 6, ty + 62), warn[:48], fill=(255, 240, 236), font=f_meta)
    elif item.get("possible"):
        warn = "POSSIBLE MATCH: " + ", ".join(item["possible"][:3])
        draw.rectangle([ix, ty + 58, ix + img_w, ty + 80], fill=(145, 96, 26))
        draw.text((ix + 6, ty + 62), warn[:48], fill=(255, 248, 232), font=f_meta)
    else:
        draw.text((ix, ty + 60), "FRESH PLATE (0 uses in catalog)", fill=(108, 178, 126), font=f_meta)

canvas.save(out_path, "JPEG", quality=88)
`;
    execFileSync('python3', ['-c', pyScript, manifestFile, absOut, headerTitle], { stdio: 'inherit' });
    return absOut;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// Workspace Path Resolution (Domain-Agnostic)
// ---------------------------------------------------------------------------

function resolvePaths(flags, config) {
  const baseDir = config._meta?.configDir || process.cwd();
  const assetBasePath = `/${String(config.assetBasePath || '/assets/lessons/').replace(/^\/+|\/+$/g, '')}/`;
  const imgRoot = resolve(flags['img-root'] || join(baseDir, 'site', assetBasePath.replace(/^\//, ''), 'img'));
  const lessonsDir = resolve(flags['lessons-dir'] || join(baseDir, 'content', 'lessons'));
  const kitsDir = resolve(flags['kits-dir'] || join(baseDir, 'packages', 'slide-kit'));
  const indexPath = resolve(flags['index-path'] || join(baseDir, 'content', 'catalog', 'image-library-index.json'));
  const siteRoot = resolve(flags['site-root'] || join(baseDir, 'site'));
  return { baseDir, assetBasePath, imgRoot, lessonsDir, kitsDir, indexPath, siteRoot };
}

function buildAssetRefRegex(assetBasePath) {
  const escapedBase = assetBasePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${escapedBase}img/([a-zA-Z0-9._/@%-]+\\.(?:webp|png|jpe?g))`, 'gi');
}

// ---------------------------------------------------------------------------
// Subcommand 1: search
// ---------------------------------------------------------------------------

async function cmdSearch(positionals, flags, config, paths) {
  const query = positionals.join(' ').trim();
  if (!query) {
    console.error(
      'Usage: archive-sourcing.mjs search "<query>" [--config domain.config.json] [--sources artic,cleveland,getty,rijks,loc,commons,openverse,nasa,wellcome] [--type Drawing,Diagram] [--allow-noncommercial] [--maker "<name>"] [--limit 4] [--orientation any|landscape|portrait|square] [--sheet scratch/archive-sheet.jpg] [--json]'
    );
    process.exit(1);
  }

  const allowNonCommercial = Boolean(flags['allow-noncommercial'] || flags['include-noncommercial']);
  const defaultSources = Array.isArray(config.archives?.enabledProviders) && config.archives.enabledProviders.length
    ? config.archives.enabledProviders
    : [...COMMERCIAL_SAFE_SOURCES];

  const requestedSources = flags.sources
    ? String(flags.sources).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : allowNonCommercial
      ? [...new Set([...defaultSources, ...QUARANTINED_NONCOMMERCIAL_SOURCES])]
      : [...defaultSources];

  const validation = validateSourceSelection(requestedSources, { allowNonCommercial });
  if (validation.unknown.length > 0) {
    console.error(
      `Unknown source(s): ${validation.unknown.join(', ')}. Valid commercial-safe sources: ${COMMERCIAL_SAFE_SOURCES.join(', ')} (quarantined non-commercial: ${QUARANTINED_NONCOMMERCIAL_SOURCES.join(', ')}).`
    );
    process.exit(1);
  }
  if (validation.blocked.length > 0) {
    console.error(
      `Refused: source(s) "${validation.blocked.join(', ')}" carry non-commercial-only digitization terms (V&A / BnF Gallica; R-COP-01). ` +
      `Re-run with --allow-noncommercial ONLY if non-commercial educational use is explicitly approved.`
    );
    process.exit(1);
  }
  for (const w of validation.warnings) {
    console.warn(w);
  }

  const sources = validation.allowed;
  const mediaTypes = normalizeMediaTypes(flags.type, config.archives?.mediaTypes);
  const limit = Math.max(1, Math.min(20, Number(flags.limit) || 4));
  const orientation = String(flags.orientation || 'any').toLowerCase();
  if (!['any', 'landscape', 'portrait', 'square'].includes(orientation)) {
    console.error(`Invalid --orientation "${orientation}". Use any|landscape|portrait|square.`);
    process.exit(1);
  }

  const userAgent = makeUserAgent(config);
  const makerFilterRaw = typeof flags.maker === 'string' ? cleanText(flags.maker) : '';
  const makerFilterKey = normKey(makerFilterRaw);
  const makerFilterSurname = makerFilterRaw ? makerSurname(makerFilterRaw, config.displayName) : '';

  const lookup = loadReuseLookup(paths.indexPath, config.displayName);
  const perSourceStatus = {};
  const allResults = [];

  await Promise.all(
    sources.map(async (src) => {
      const t0 = Date.now();
      try {
        const fetchLim = makerFilterRaw ? Math.min(20, Math.max(limit * 3, 10)) : limit;
        let items = await ADAPTERS[src](query, fetchLim, orientation, { mediaTypes, userAgent });
        if (makerFilterRaw) {
          items = items.filter((it) => {
            const mNorm = normKey(it.maker);
            const mSur = makerSurname(it.maker, config.displayName);
            return (
              (makerFilterKey && mNorm.includes(makerFilterKey)) ||
              (makerFilterSurname && mSur && mSur === makerFilterSurname)
            );
          }).slice(0, limit);
        }
        perSourceStatus[src] = { ok: true, count: items.length, ms: Date.now() - t0 };
        for (const it of items) {
          const matched = lookup ? lookup.match(it) : { exact: [], possible: [] };
          it.alreadyUsedIn = matched.exact;
          it.possibleMatches = matched.possible;
          it.reuseBudget = evaluateReuseBudget(matched.exact.length, config.archives?.maxCurriculumReuse);
          allResults.push(it);
        }
      } catch (err) {
        perSourceStatus[src] = { ok: false, count: 0, ms: Date.now() - t0, error: err.message };
      }
    })
  );

  const order = new Map(sources.map((s, idx) => [s, idx]));
  allResults.sort((a, b) => (order.get(a.source) ?? 99) - (order.get(b.source) ?? 99));
  allResults.forEach((r, idx) => {
    r.index = idx + 1;
  });

  let sheetPath = null;
  if (flags.sheet && typeof flags.sheet === 'string' && allResults.length > 0) {
    sheetPath = await buildContactSheet(allResults, flags.sheet, {
      displayName: config.displayName,
      userAgent,
    });
  }

  if (flags.json) {
    console.log(
      JSON.stringify(
        {
          project: config.projectId,
          query,
          mediaTypes,
          orientation,
          limitPerSource: limit,
          maxCurriculumReuse: config.archives?.maxCurriculumReuse ?? 2,
          ...(makerFilterRaw ? { makerFilter: makerFilterRaw } : {}),
          allowNonCommercial,
          totalResults: allResults.length,
          sources: perSourceStatus,
          ...(sheetPath ? { contactSheet: sheetPath } : {}),
          results: allResults,
        },
        null,
        2
      )
    );
    return;
  }

  console.log(`\n${config.displayName} Archive Search · "${query}"  (orientation=${orientation}, limit=${limit}/source${mediaTypes.length ? `, types=${mediaTypes.join(',')}` : ''}${makerFilterRaw ? `, maker=${makerFilterRaw}` : ''})`);
  console.log('─'.repeat(92));
  for (const s of sources) {
    const st = perSourceStatus[s];
    const badge = st.ok ? `${st.count} hits (${st.ms} ms)` : `ERROR: ${st.error}`;
    console.log(`  ${s.padEnd(11)} ${badge}`);
  }
  console.log('─'.repeat(92));

  if (!allResults.length) {
    console.log('No candidates matched the filters. Try broadening the query, --type any, or --orientation any.\n');
    return;
  }

  for (const r of allResults) {
    const dims = r.width && r.height ? `${r.width}×${r.height} (${r.orientation})` : r.orientation;
    const tags = [];
    if (r.alreadyUsedIn?.length) {
      tags.push(`[USED ${r.alreadyUsedIn.length}× IN: ${r.alreadyUsedIn.join(', ')}]`);
      if (r.reuseBudget?.overBudget) tags.push('[OVER REUSE BUDGET]');
    }
    if (r.possibleMatches?.length) tags.push(`[POSSIBLE MATCH: ${r.possibleMatches.join(', ')}]`);
    if (!r.alreadyUsedIn?.length && !r.possibleMatches?.length) tags.push('[FRESH]');
    if (r.licenseRisk === 'non-commercial') tags.push('[NON-COMMERCIAL ONLY]');
    if (r.cropWarning) tags.push('[CROPPED DERIVATIVE]');
    if (r.dealerOrFlickr) tags.push(`[DEALER/AGGREGATOR: ${r.dealerOrFlickr}]`);
    console.log(`#${String(r.index).padStart(2, ' ')} [${r.source.toUpperCase()}] ${r.title}  ${tags.join(' ')}`);
    console.log(`    Maker:   ${r.maker}  ·  Date: ${r.date}  ·  Size: ${dims}`);
    console.log(`    Archive: ${r.archive}`);
    console.log(`    Medium:  ${r.medium}`);
    console.log(`    License: ${r.license}  ·  ID: ${r.archiveId}`);
    console.log(`    Source:  ${r.sourceUrl}`);
    console.log(`    Image:   ${r.imageUrl}`);
    if (r.masterTifUrl) console.log(`    Master:  ${r.masterTifUrl}`);
  }

  if (sheetPath) {
    console.log(`\nContact sheet saved: ${sheetPath}`);
  }
  console.log('');
}

// ---------------------------------------------------------------------------
// Subcommand 2: fetch
// ---------------------------------------------------------------------------

async function cmdFetch(flags, config, paths, domainValidator) {
  const imageUrl = flags.url;
  const slug = sanitizeSlug(flags.slug);
  if (!imageUrl || !slug) {
    console.error(
      'Usage: archive-sourcing.mjs fetch --url "<image-url>" --slug "<name>" --title "..." --maker "..." --date "..." --medium "..." --archive "..." --archive-id "..." --license "..." --source-url "..." [--context "..."] [--pedagogy-note "..."] [--object-type "..."] [--derivative none|digital-composite|archival-restoration|color-corrected] [--dir lesson|archive] [--max-width 1600]'
    );
    process.exit(1);
  }

  const dirName = flags.dir === 'archive' ? 'archive' : 'lesson';
  const maxWidth = Math.max(900, Math.min(3200, Number(flags['max-width']) || 1600));
  const license = cleanText(flags.license || 'Public Domain');
  const allowNonCommercial = Boolean(flags['allow-noncommercial'] || flags['include-noncommercial']);
  const sourceUrlCheck = cleanText(flags['source-url'] || imageUrl);
  const archiveCheck = cleanText(flags.archive || '');
  const quarantined = isQuarantinedSource(`${imageUrl} ${sourceUrlCheck} ${license}`);

  if ((FORBIDDEN_LICENSE_RE.test(license) || quarantined) && !allowNonCommercial) {
    console.error(
      `Refused: "${license}" / "${sourceUrlCheck}" is not commercial-safe (rejects NC/ND/Fair-Use/In-Copyright and quarantined V&A/BnF non-commercial terms per R-COP-01). Pass --allow-noncommercial only with explicit approval.`
    );
    process.exit(1);
  }
  if ((FORBIDDEN_LICENSE_RE.test(license) || quarantined) && allowNonCommercial) {
    console.warn(`WARNING: Fetching quarantined/non-commercial asset "${slug}" under --allow-noncommercial.`);
  }

  if (SOLE_COMMONS_ARCHIVE_RE.test(archiveCheck)) {
    console.error(
      `Refused: --archive "${archiveCheck}" lists Wikimedia Commons as the sole holding archive. Record the upstream museum/library (e.g., "Library of Congress (via Wikimedia Commons)").`
    );
    process.exit(1);
  }

  const objectType = flags['object-type'] ? cleanText(flags['object-type']).toLowerCase() : '';
  const derivative = flags.derivative ? cleanText(flags.derivative).toLowerCase() : '';
  if (derivative && !VALID_DERIVATIVES.has(derivative)) {
    console.error(`Invalid --derivative "${derivative}". Valid values: ${[...VALID_DERIVATIVES].join(', ')}`);
    process.exit(1);
  }

  const outDir = resolve(flags['out-dir'] || join(paths.imgRoot, dirName));
  mkdirSync(outDir, { recursive: true });
  const webpPath = resolve(outDir, `${slug}.webp`);
  const jsonPath = resolve(outDir, `${slug}.json`);
  const userAgent = makeUserAgent(config);

  const tmp = mkdtempSync(join(tmpdir(), 'ls-fetch-'));
  try {
    let downloadUrl = upgradeHttps(imageUrl);
    if (downloadUrl.includes('artic.edu/iiif/2/') && /\/full\/(?:1600|1686),/.test(downloadUrl)) {
      const base = downloadUrl.split('/full/')[0];
      const info = await fetchJson(`${base}/info.json`, { timeoutMs: 10000, userAgent }).catch(() => null);
      const targetSz = info?.width && info.width >= 900 ? `${info.width},` : '1200,';
      downloadUrl = `${base}/full/${targetSz}/0/default.jpg`;
    }

    let res = await fetch(downloadUrl, {
      headers: { 'User-Agent': userAgent },
      redirect: 'follow',
      signal: AbortSignal.timeout(45000),
    });

    if (!res.ok && downloadUrl.includes('artic.edu/iiif/2/')) {
      const base = downloadUrl.split('/full/')[0];
      downloadUrl = `${base}/full/1200,/0/default.jpg`;
      res = await fetch(downloadUrl, {
        headers: { 'User-Agent': userAgent },
        redirect: 'follow',
        signal: AbortSignal.timeout(45000),
      });
    }

    if (!res.ok) {
      throw new Error(`Failed to download ${downloadUrl} (HTTP ${res.status})`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4096) {
      throw new Error(`Downloaded payload too small (${buf.length} bytes) — likely an error page rather than an image.`);
    }

    const rawPath = join(tmp, 'source.raw');
    const normalizedPng = join(tmp, 'normalized.png');
    writeFileSync(rawPath, buf);

    const pyInspect = `
import json, sys
from PIL import Image, ImageOps

raw_path, png_path = sys.argv[1], sys.argv[2]
im = Image.open(raw_path)
im.load()
fmt = im.format or "UNKNOWN"
mode = im.mode
im = ImageOps.exif_transpose(im)
w, h = im.size

needs_pil_png = (fmt not in ("JPEG", "PNG")) or (mode not in ("RGB", "L"))
if needs_pil_png:
    im.convert("RGB").save(png_path, "PNG")
print(json.dumps({"width": w, "height": h, "format": fmt, "mode": mode, "usedPilFallback": needs_pil_png}))
`;
    const metaOut = execFileSync('python3', ['-c', pyInspect, rawPath, normalizedPng], { encoding: 'utf8' }).trim();
    const imgInfo = JSON.parse(metaOut);

    const longEdge = Math.max(imgInfo.width, imgInfo.height);
    const shortEdge = Math.min(imgInfo.width, imgInfo.height);
    if (longEdge < 1000 || shortEdge < 600) {
      throw new Error(
        `Source image dimensions ${imgInfo.width}×${imgInfo.height} are below minimum (long edge >= 1000 px, short edge >= 600 px).`
      );
    }

    const inputForCwebp = imgInfo.usedPilFallback ? normalizedPng : rawPath;
    const cwebpArgs = ['-quiet', '-q', '86'];
    if (imgInfo.width > maxWidth) {
      cwebpArgs.push('-resize', String(maxWidth), '0');
    }
    cwebpArgs.push(inputForCwebp, '-o', webpPath);

    try {
      execFileSync(CWEBP_BIN, cwebpArgs);
    } catch (cwebpErr) {
      console.warn(`cwebp direct conversion failed (${cwebpErr.message}); retrying via PIL PNG normalization...`);
      execFileSync(
        'python3',
        ['-c', 'import sys; from PIL import Image, ImageOps; ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB").save(sys.argv[2], "PNG")', rawPath, normalizedPng]
      );
      const retryArgs = ['-quiet', '-q', '86'];
      if (imgInfo.width > maxWidth) retryArgs.push('-resize', String(maxWidth), '0');
      retryArgs.push(normalizedPng, '-o', webpPath);
      execFileSync(CWEBP_BIN, retryArgs);
    }

    const shippedOut = execFileSync(
      'python3',
      ['-c', 'import sys; from PIL import Image; im = Image.open(sys.argv[1]); print(f"{im.width} {im.height}")', webpPath],
      { encoding: 'utf8' }
    ).trim();
    const [shipW, shipH] = shippedOut.split(/\s+/).map(Number);
    const bytes = statSync(webpPath).size;

    const title = cleanText(flags.title) || slug;
    const maker = cleanText(flags.maker) || 'Unknown maker';
    const date = cleanText(flags.date) || 'n.d.';
    const mediumNote = cleanText(flags.medium || flags.process) || 'Archival plate';
    const archive = cleanText(flags.archive) || 'Open-Access Museum Archive';
    const archiveId = cleanText(flags['archive-id']) || '';
    const sourceUrl = cleanText(flags['source-url']) || downloadUrl;
    const contextNote = cleanText(flags.context || flags['art-history']) || '';
    const pedagogyNote = cleanText(flags['pedagogy-note'] || flags['lesson-note']) || '';
    const description =
      cleanText(flags.description) ||
      [contextNote, pedagogyNote].filter(Boolean).join(' ') ||
      `${title} by ${maker} (${date}).`;
    const credit = cleanText(flags.credit) || `${archive}${archiveId ? ` (${archiveId})` : ''} · ${license}`;
    const converted = `cwebp -q 86${imgInfo.width > maxWidth ? ` -resize ${maxWidth} 0` : ''} (uncropped, R-IMG-05)`;
    const today = new Date().toISOString().slice(0, 10);
    const physFormat = cleanText(flags.format) || '';

    const plateBack = {
      title,
      maker,
      date,
      medium: mediumNote,
      ...(objectType ? { objectType } : {}),
      ...(derivative ? { derivative } : {}),
      ...(physFormat ? { format: physFormat } : {}),
      archive,
      archiveId,
      license,
      sourceUrl,
      description,
      contextNote,
      pedagogyNote,
      credit,
      converted,
    };

    const provenance = {
      name: slug,
      kind: 'archival-plate',
      title,
      maker,
      date,
      medium: mediumNote,
      ...(objectType ? { objectType } : {}),
      ...(derivative ? { derivative } : {}),
      ...(physFormat ? { format: physFormat } : {}),
      archive,
      archiveId,
      license,
      ...(allowNonCommercial && quarantined ? { nonCommercialApproved: true } : {}),
      sourceUrl,
      imageUrl: downloadUrl,
      description,
      contextNote,
      pedagogyNote,
      credit,
      converted,
      acquired: today,
      originalDimensions: `${imgInfo.width}x${imgInfo.height}`,
      shippedDimensions: `${shipW}x${shipH}`,
      width: shipW,
      height: shipH,
      bytes,
      plateBack,
    };

    writeFileSync(jsonPath, `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');

    const warnings = [];
    if (!(flags.medium || flags.process) || GENERIC_MEDIUM_RE.test(mediumNote)) {
      warnings.push('Generic --medium value; specify the exact medium, technique, or object class.');
    }
    if (CROPPED_DERIVATIVE_RE.test(`${sourceUrl} ${title} ${imageUrl}`)) {
      warnings.push('URL/title looks like a "(cropped)" derivative — prefer the uncropped institutional master scan.');
    }
    if (RESTORATION_DERIVATIVE_RE.test(`${sourceUrl} ${title} ${maker} ${credit}`) && (!derivative || derivative === 'none')) {
      warnings.push('File/metadata suggests an edited or restored derivative; pass --derivative archival-restoration or fetch the unretouched master.');
    }
    if (!contextNote) warnings.push('Missing --context note; add 1–2 verified sentences of historical or scholarly context.');
    if (!pedagogyNote) warnings.push('Missing --pedagogy-note; add 1–2 sentences tying visible evidence to the lesson concept.');

    if (domainValidator?.validatePlate) {
      const hookResult = await domainValidator.validatePlate({
        path: `${paths.assetBasePath}img/${dirName}/${slug}.webp`,
        meta: provenance,
        raw: provenance,
        config,
      });
      const norm = normalizeValidatorFindings(hookResult);
      for (const b of norm.blockers) warnings.push(`[DOMAIN BLOCKER] ${b}`);
      for (const m of norm.majors) warnings.push(`[DOMAIN MAJOR] ${m}`);
      for (const n of norm.minors) warnings.push(`[DOMAIN MINOR] ${n}`);
    }

    console.log('Fetched & converted archival plate cleanly:');
    console.log(`  WebP:       ${webpPath} (${shipW}×${shipH}, ${(bytes / 1024).toFixed(1)} KB; source ${imgInfo.width}×${imgInfo.height})`);
    console.log(`  Provenance: ${jsonPath}`);
    console.log(`  Asset URL:  ${paths.assetBasePath}img/${dirName}/${slug}.webp`);
    if (warnings.length) {
      console.log('  Scholarly checks:');
      for (const w of warnings) console.log(`    ⚠ ${w}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// Subcommand 3: index
// ---------------------------------------------------------------------------

function walkFiles(dir, ignoreDirs = new Set()) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (ignoreDirs.has(entry.name)) continue;
      out.push(...walkFiles(full, ignoreDirs));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function countFiles(dir) {
  if (!existsSync(dir)) return 0;
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) n += countFiles(full);
    else if (entry.isFile()) n++;
  }
  return n;
}

function extractImageRefs(text, assetBasePath) {
  const refs = new Map();
  const re = buildAssetRefRegex(assetBasePath);
  for (const m of text.matchAll(re)) {
    const rel = m[1];
    if (rel.startsWith('thumbs/')) continue;
    const webPath = `${assetBasePath}img/${rel}`;
    refs.set(webPath, (refs.get(webPath) || 0) + 1);
  }
  return refs;
}

function readProvenanceForImage(absImgPath) {
  const absJson = absImgPath.replace(/\.(webp|png|jpe?g)$/i, '.json');
  if (!existsSync(absJson)) return null;
  try {
    const j = JSON.parse(readFileSync(absJson, 'utf8'));
    return {
      sourceUrl: j.sourceUrl || j.commonsPage || j.archiveUrl || j.museumUrl || j.recordUrl || j.pageUrl || j.itemUrl || j.url || null,
      maker: j.maker || j.artist || j.creator || j.author || null,
      title: j.title || j.plateBack?.title || j.name || null,
      date: j.date || j.created || j.made || null,
      license: j.license || j.rights || null,
      archive: j.archive || j.repository || j.collection || j.institution || null,
      archiveId: j.archiveId || j.controlNumber || j.callNumber || j.accessionNumber || j.digitalId || null,
      kind: j.kind || (j.model ? 'ai-generated' : null),
    };
  } catch (err) {
    console.warn(`Warning: Malformed provenance JSON (${absJson}): ${err.message}`);
    return null;
  }
}

function cmdIndex(config, paths) {
  const imgFiles = walkFiles(paths.imgRoot, new Set(['thumbs'])).filter((f) => /\.(webp|png|jpe?g)$/i.test(f));
  const thumbsExcluded = countFiles(join(paths.imgRoot, 'thumbs'));
  const maxReuse = config.archives?.maxCurriculumReuse ?? 2;

  const assets = {};
  for (const absPath of imgFiles) {
    const rel = relative(paths.imgRoot, absPath).split('\\').join('/');
    const webPath = `${paths.assetBasePath}img/${rel}`;
    const prov = readProvenanceForImage(absPath);
    assets[webPath] = {
      lessons: [],
      kits: [],
      withinLessonRepeats: [],
      onDisk: true,
      sourceUrl: prov?.sourceUrl || null,
      maker: prov?.maker || null,
      title: prov?.title || null,
      date: prov?.date || null,
      license: prov?.license || null,
      archive: prov?.archive || null,
      archiveId: prov?.archiveId || null,
      kind: prov?.kind || null,
    };
  }

  function ensureAsset(webPath) {
    if (!assets[webPath]) {
      assets[webPath] = {
        lessons: [],
        kits: [],
        withinLessonRepeats: [],
        onDisk: false,
        sourceUrl: null,
        maker: null,
        title: null,
        date: null,
        license: null,
        archive: null,
        archiveId: null,
        kind: null,
      };
    }
    return assets[webPath];
  }

  let lessonsScanned = 0;
  if (existsSync(paths.lessonsDir)) {
    for (const d of readdirSync(paths.lessonsDir).sort()) {
      const specPath = join(paths.lessonsDir, d, 'spec.json');
      if (!existsSync(specPath)) continue;
      lessonsScanned++;
      const text = readFileSync(specPath, 'utf8');
      const refs = extractImageRefs(text, paths.assetBasePath);
      for (const [webPath, count] of refs.entries()) {
        const rec = ensureAsset(webPath);
        if (!rec.lessons.includes(d)) rec.lessons.push(d);
        if (count > 1) rec.withinLessonRepeats.push({ lesson: d, occurrences: count });
      }
    }
  }

  let kitsScanned = 0;
  if (existsSync(paths.kitsDir)) {
    for (const absFile of walkFiles(paths.kitsDir).filter((f) => f.endsWith('.js') || f.endsWith('.mjs'))) {
      kitsScanned++;
      const kitId = basename(absFile).replace(/\.(m?js)$/, '');
      const text = readFileSync(absFile, 'utf8');
      const refs = extractImageRefs(text, paths.assetBasePath);
      for (const webPath of refs.keys()) {
        const rec = ensureAsset(webPath);
        if (!rec.kits.includes(kitId)) rec.kits.push(kitId);
      }
    }
  }

  const sortedAssets = {};
  const allRanked = [];
  for (const webPath of Object.keys(assets).sort()) {
    const rec = assets[webPath];
    rec.lessons.sort();
    rec.kits.sort();
    const totalUses = rec.lessons.length + rec.kits.length;
    const entry = {
      lessons: rec.lessons,
      kits: rec.kits,
      totalUses,
      onDisk: rec.onDisk,
      sourceUrl: rec.sourceUrl,
      maker: rec.maker,
      title: rec.title,
      date: rec.date,
      license: rec.license,
      ...(rec.archive ? { archive: rec.archive } : {}),
      ...(rec.archiveId ? { archiveId: rec.archiveId } : {}),
      ...(rec.kind ? { kind: rec.kind } : {}),
      ...(rec.withinLessonRepeats.length ? { withinLessonRepeats: rec.withinLessonRepeats } : {}),
    };
    sortedAssets[webPath] = entry;
    if (totalUses > 0) {
      allRanked.push({
        path: webPath,
        totalUses,
        lessons: rec.lessons,
        kits: rec.kits,
        maker: rec.maker,
        title: rec.title,
      });
    }
  }

  const reuseSummary = computeReuseSummary(sortedAssets, maxReuse);
  allRanked.sort((a, b) => b.totalUses - a.totalUses || a.path.localeCompare(b.path));

  const indexDoc = {
    generatedAt: new Date().toISOString(),
    projectId: config.projectId,
    maxCurriculumReuse: maxReuse,
    summary: {
      totalAssetsOnDisk: imgFiles.length,
      thumbsExcluded,
      totalReferencedAssets: reuseSummary.totalReferencedAssets,
      totalUnreferencedAssets: reuseSummary.totalUnreferencedAssets,
      lessonsScanned,
      kitsScanned,
      withinBudget: reuseSummary.withinBudget,
      overBudgetCount: reuseSummary.overBudgetCount,
      reuseHistogram: reuseSummary.byUseCount,
    },
    overused: reuseSummary.overused,
    assets: sortedAssets,
  };

  mkdirSync(dirname(paths.indexPath), { recursive: true });
  writeFileSync(paths.indexPath, `${JSON.stringify(indexDoc, null, 2)}\n`, 'utf8');

  console.log(`\n${config.displayName} Image Library Index → ${paths.indexPath}`);
  console.log('─'.repeat(92));
  console.log(`  Assets on disk (excl. ${thumbsExcluded} thumbs): ${imgFiles.length}`);
  console.log(`  Referenced assets: ${reuseSummary.totalReferencedAssets}  |  Unreferenced: ${reuseSummary.totalUnreferencedAssets}`);
  console.log(`  Scanned: ${lessonsScanned} lessons + ${kitsScanned} kit files`);
  console.log(`  Reuse budget (max ${maxReuse}×): within-budget = ${reuseSummary.withinBudget}  |  OVER BUDGET (>${maxReuse}×) = ${reuseSummary.overBudgetCount}`);
  console.log('─'.repeat(92));
  if (allRanked.length) {
    console.log('Top 15 Most-Reused Assets:');
    allRanked.slice(0, 15).forEach((item, idx) => {
      const where = [...item.lessons, ...item.kits.map((k) => `kit:${k}`)].join(', ');
      console.log(`  ${String(idx + 1).padStart(2, ' ')}. [${item.totalUses}×] ${item.path}`);
      console.log(`      Used in: ${where}`);
    });
  }
  console.log('');
}

// ---------------------------------------------------------------------------
// Subcommand 4: validate (Provenance, Live Canonical Diff, Reuse & Domain Hook)
// ---------------------------------------------------------------------------

async function validateProvenanceJson(absWebp, jsonPath, config, paths, domainValidator) {
  const blockers = [];
  const majors = [];
  const minors = [];
  const rel = relative(paths.imgRoot, absWebp).split('\\').join('/');
  const webPath = `${paths.assetBasePath}img/${rel}`;

  if (!existsSync(jsonPath)) {
    blockers.push(`Missing R-IMG-02 companion provenance JSON: ${basename(jsonPath)}`);
    return { path: webPath, blockers, majors, minors, meta: null, raw: null };
  }

  let j;
  try {
    j = JSON.parse(readFileSync(jsonPath, 'utf8'));
  } catch (e) {
    blockers.push(`Malformed JSON in ${basename(jsonPath)}: ${e.message}`);
    return { path: webPath, blockers, majors, minors, meta: null, raw: null };
  }

  if (!j || typeof j !== 'object' || Object.keys(j).length === 0) {
    blockers.push(`Empty {} companion provenance JSON: ${basename(jsonPath)}`);
    return { path: webPath, blockers, majors, minors, meta: null, raw: j };
  }

  const title = cleanText(j.title || j.plateBack?.title);
  const maker = cleanText(j.maker || j.artist || j.creator || j.plateBack?.maker);
  const date = cleanText(j.date || j.plateBack?.date);
  const mediumStr = cleanText(j.medium || j.process || j.plateBack?.medium || j.plateBack?.process);
  const archive = cleanText(j.archive || j.repository || j.collection || j.plateBack?.archive);
  const archiveId = cleanText(j.archiveId || j.accession || j.callNumber || j.plateBack?.archiveId);
  const license = cleanText(j.license || j.rights || j.plateBack?.license);
  const sourceUrl = cleanText(j.sourceUrl || j.commonsPage || j.plateBack?.sourceUrl);
  const contextNote = cleanText(j.contextNote || j.artHistoryNote || j.plateBack?.contextNote || j.plateBack?.description || j.description);
  const pedagogyNote = cleanText(j.pedagogyNote || j.plateBack?.pedagogyNote);
  const objectType = cleanText(j.objectType || j.plateBack?.objectType).toLowerCase();
  const derivative = cleanText(j.derivative || j.plateBack?.derivative).toLowerCase();

  if (!title) blockers.push('Missing title');
  if (!maker) blockers.push('Missing maker/creator');
  if (!date || date === 'n.d.') minors.push('Missing or undated ("n.d.") creation date');
  if (!archive) majors.push('Missing holding archive/institution');
  if (archive && SOLE_COMMONS_ARCHIVE_RE.test(archive)) {
    blockers.push(`"Wikimedia Commons" cannot be listed as the sole holding archive ("${archive}"); record the upstream institution.`);
  }
  if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) blockers.push('Missing or non-HTTP canonical sourceUrl');

  const quarantined = isQuarantinedSource(`${sourceUrl} ${j.imageUrl || ''} ${license}`);
  if (!license || FORBIDDEN_LICENSE_RE.test(license) || !isCommercialSafeLicense(license)) {
    if (!j.nonCommercialApproved) {
      blockers.push(`Non-commercial or unverified license "${license || 'MISSING'}" (R-COP-01)`);
    } else {
      minors.push(`Non-commercial license explicitly marked nonCommercialApproved ("${license}")`);
    }
  } else if (quarantined && !j.nonCommercialApproved) {
    blockers.push(`Quarantined non-commercial provider URL (${sourceUrl}). Replace with a commercial-safe CC0/PD source.`);
  }

  if (!mediumStr || GENERIC_MEDIUM_RE.test(mediumStr)) {
    majors.push(`Generic or missing medium "${mediumStr || 'MISSING'}"`);
  }

  if (derivative && !VALID_DERIVATIVES.has(derivative)) {
    majors.push(`Invalid derivative "${derivative}" (expected one of: ${[...VALID_DERIVATIVES].join(', ')})`);
  }
  if (RESTORATION_DERIVATIVE_RE.test(`${sourceUrl} ${archiveId} ${j.imageUrl || ''} ${maker}`) && (!derivative || derivative === 'none')) {
    majors.push(`Source URL/filename indicates an edited or restored derivative ("${basename(sourceUrl)}"), but JSON lacks "derivative": "archival-restoration".`);
  }

  if (CROPPED_DERIVATIVE_RE.test(`${sourceUrl} ${title} ${j.wikimediaFile || ''}`)) {
    majors.push(`Cropped derivative detected in sourceUrl/title ("${sourceUrl}"); prefer uncropped institutional master.`);
  }

  if (!contextNote || contextNote.length < 35) {
    majors.push('Missing or stub scholarly context (< 35 chars) in provenance / plateBack');
  }
  if (!pedagogyNote || pedagogyNote.length < 25) {
    minors.push('Missing explicit pedagogyNote linking visual evidence to the lesson concept');
  }

  const w = Number(j.width) || 0;
  const h = Number(j.height) || 0;
  if (w && h && Math.max(w, h) < 900) {
    majors.push(`Low resolution shipped plate ${w}×${h} (long edge < 900 px)`);
  }

  const meta = {
    title,
    maker,
    date,
    medium: mediumStr,
    archive,
    archiveId,
    license,
    sourceUrl,
    objectType: objectType || null,
    derivative: derivative || null,
    width: w,
    height: h,
  };

  if (domainValidator?.validatePlate) {
    const hookFindings = normalizeValidatorFindings(
      await domainValidator.validatePlate({ path: webPath, meta, raw: j, config })
    );
    blockers.push(...hookFindings.blockers);
    majors.push(...hookFindings.majors);
    minors.push(...hookFindings.minors);
  }

  return { path: webPath, blockers, majors, minors, meta, raw: j };
}

function diffDateWithQualifier(localDate, canonDate, label, majors, minors) {
  if (!localDate || !canonDate) return;
  const locRange = parseYearRange(localDate);
  const canRange = parseYearRange(canonDate);
  if (locRange && canRange) {
    const overlaps = locRange.min <= canRange.max + 1 && canRange.min <= locRange.max + 1;
    if (!overlaps) {
      majors.push(`Canonical date mismatch (${label}): local "${localDate}" vs canonical "${canonDate}".`);
    }
  }
  const canonApprox = /\b(?:ca\.?|c\.|circa|about|probably|between)\b/i.test(canonDate);
  const localApprox = /\b(?:ca\.?|c\.|circa|about|probably|between|\d{4}\s*[–-]\s*\d{2,4}|\d{3}0s)\b/i.test(localDate);
  if (canonApprox && !localApprox) {
    minors.push(`Date qualifier dropped (${label}): canonical says "${canonDate}", local says "${localDate}".`);
  }
}

function diffMakerCanonical(localMaker, canonMaker, label, blockers, majors, displayName = '') {
  const canClean = cleanText(canonMaker);
  const locClean = cleanText(localMaker);
  if (!canClean) return;

  const canAnon = /\b(?:anonymous|unknown|unidentified|anoniem)\b/i.test(canClean);
  const locAnon = /\b(?:anonymous|unknown|unidentified)\b/i.test(locClean);
  if (canAnon) {
    const paren = locClean.match(/\(([^)]+)\)/);
    if (!locAnon || (paren && /\b(?:circle|school|studio\s+of|manner|follower)\b/i.test(paren[1]))) {
      blockers.push(`Invented attribution (${label}): canonical maker is "${canClean}", but local maker claims "${locClean}".`);
    }
    return;
  }

  const locSur = makerSurname(locClean, displayName);
  const canSur = makerSurname(canClean, displayName);
  if (locSur && canSur && locSur !== canSur && !normKey(canClean).includes(locSur) && !normKey(locClean).includes(canSur)) {
    majors.push(`Maker mismatch (${label}): local "${locClean}" vs canonical "${canClean}".`);
  }
}

function archiveMatchesHolder(localArchive, expectedHolder) {
  const loc = normKey(localArchive);
  const exp = normKey(expectedHolder);
  if (!loc || !exp) return false;
  if (loc.includes(exp) || exp.includes(loc)) return true;
  const aliases = [
    ['library of congress', 'loc'],
    ['getty', 'j paul getty'],
    ['metropolitan museum', 'met'],
    ['national gallery of art', 'nga'],
    ['state library of victoria', 'slv'],
    ['bibliotheque nationale', 'bnf', 'gallica'],
    ['art institute of chicago', 'artic'],
    ['cleveland museum of art', 'cma'],
    ['rijksmuseum'],
    ['wellcome'],
    ['victoria and albert', 'vam'],
    ['nasa'],
    ['new york public library', 'nypl'],
  ];
  for (const group of aliases) {
    if (group.some((a) => loc.includes(a)) && group.some((a) => exp.includes(a))) return true;
  }
  return false;
}

async function verifyCanonicalRecord(item, { userAgent, displayName }) {
  const meta = item.meta;
  if (!meta?.sourceUrl) {
    item.canonicalCheck = { status: 'skipped', reason: 'no sourceUrl' };
    return item;
  }
  const url = meta.sourceUrl;
  const label = basename(item.path);

  try {
    const articM = url.match(/artic\.edu\/artworks\/(\d+)/i);
    if (articM) {
      const id = articM[1];
      const data = await fetchJson(
        `https://api.artic.edu/api/v1/artworks/${id}?fields=id,title,artist_title,date_display,medium_display,artwork_type_title,is_public_domain,credit_line`,
        { timeoutMs: 12000, userAgent }
      );
      const d = data?.data;
      if (!d) throw new Error(`AIC artwork ${id} missing in response`);
      if (d.is_public_domain !== true) {
        item.blockers.push(`Canonical AIC record ${id} has is_public_domain=${d.is_public_domain}.`);
      }
      if (!archiveMatchesHolder(meta.archive, 'Art Institute of Chicago')) {
        item.blockers.push(`Holder mismatch — URL is AIC (${id}), local archive says "${meta.archive}".`);
      }
      diffMakerCanonical(meta.maker, d.artist_title, `AIC ${id}`, item.blockers, item.majors, displayName);
      diffDateWithQualifier(meta.date, d.date_display, `AIC ${id}`, item.majors, item.minors);
      item.canonicalCheck = { status: 'checked', provider: 'artic', id, canonical: d };
      return item;
    }

    const cmaM = url.match(/clevelandart\.org\/art\/([^/?#]+)/i);
    if (cmaM) {
      const acc = decodeURIComponent(cmaM[1]);
      const data = await fetchJson(`https://openaccess-api.clevelandart.org/api/artworks/${encodeURIComponent(acc)}`, { timeoutMs: 12000, userAgent });
      const d = data?.data;
      if (!d) throw new Error(`Cleveland artwork ${acc} missing in response`);
      const isCc0 = String(d.share_license_status || '').toUpperCase() === 'CC0';
      if (!isCc0) item.blockers.push(`Canonical Cleveland record ${acc} is not CC0 ("${d.share_license_status}").`);
      if (!archiveMatchesHolder(meta.archive, 'Cleveland Museum of Art')) {
        item.blockers.push(`Holder mismatch — URL is Cleveland (${acc}), local archive says "${meta.archive}".`);
      }
      diffMakerCanonical(meta.maker, d.creators?.[0]?.description || '', `CMA ${acc}`, item.blockers, item.majors, displayName);
      diffDateWithQualifier(meta.date, d.creation_date, `CMA ${acc}`, item.majors, item.minors);
      item.canonicalCheck = { status: 'checked', provider: 'cleveland', id: acc, canonical: { isPublicDomain: isCc0, date: d.creation_date } };
      return item;
    }

    const gettyDataM = url.match(/data\.getty\.edu\/museum\/collection\/object\/([0-9a-f-]{36})/i);
    const gettyWebM = url.match(/getty\.edu\/art\/collection\/objects?\/([^/?#]+)/i);
    if (gettyDataM || gettyWebM) {
      let uuid = gettyDataM ? gettyDataM[1] : '';
      const rawId = gettyDataM ? uuid : decodeURIComponent(gettyWebM[1]);
      if (!uuid) {
        const pageRes = await fetch(url, {
          headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml' },
          redirect: 'follow',
          signal: AbortSignal.timeout(14000),
        });
        if (!pageRes.ok) throw new Error(`HTTP ${pageRes.status} for ${url}`);
        const html = await pageRes.text();
        const idMatch = html.match(/"indexedId"\s*:\s*"object\/([0-9a-f-]{36})"/i);
        if (idMatch) uuid = idMatch[1];
      }
      const obj = uuid
        ? await fetchJson(`https://data.getty.edu/museum/collection/object/${uuid}`, {
            headers: { Accept: 'application/ld+json' },
            timeoutMs: 12000,
            userAgent,
          }).catch(() => null)
        : null;
      const la = parseGettyLinkedArt(obj);
      if (!la) {
        item.majors.push(`Getty object "${rawId}" could not be resolved via live Linked Art API.`);
        item.canonicalCheck = { status: 'error', provider: 'getty', id: rawId };
        return item;
      }
      if (!la.isCc0) item.blockers.push(`Canonical Getty record ${la.accession || rawId} is NOT CC0 Open Content.`);
      if (!archiveMatchesHolder(meta.archive, 'J. Paul Getty Museum')) {
        item.blockers.push(`Holder mismatch — URL is Getty, local archive says "${meta.archive}".`);
      }
      if (la.maker) diffMakerCanonical(meta.maker, la.maker, `Getty ${la.accession || rawId}`, item.blockers, item.majors, displayName);
      if (la.date) diffDateWithQualifier(meta.date, la.date, `Getty ${la.accession || rawId}`, item.majors, item.minors);
      item.canonicalCheck = { status: 'checked', provider: 'getty', id: la.accession || rawId, canonical: { isPublicDomain: la.isCc0, date: la.date, maker: la.maker } };
      return item;
    }

    const rijksM = url.match(/rijksmuseum\.nl\/(?:[a-z]{2}\/)?collection\/([^/?#]+)/i);
    if (rijksM) {
      const objNum = decodeURIComponent(rijksM[1]);
      const srch = await fetchJson(
        `https://data.rijksmuseum.nl/search/collection?objectNumber=${encodeURIComponent(objNum)}`,
        { headers: { Accept: 'application/ld+json' }, timeoutMs: 12000, userAgent }
      );
      const firstId = srch?.orderedItems?.[0]?.id;
      if (!firstId) throw new Error(`Rijksmuseum objectNumber ${objNum} not found`);
      const obj = await fetchJson(firstId, { headers: { Accept: 'application/ld+json' }, timeoutMs: 12000, userAgent });
      let rightsUrl = '';
      for (const s of obj.subject_of || []) {
        for (const dc of s.digitally_carried_by || []) {
          for (const ref of dc.referred_to_by || []) {
            if (ref.content && /creativecommons|rightsstatements/i.test(ref.content)) rightsUrl = ref.content;
          }
        }
      }
      const isPd = !rightsUrl || /creativecommons\.org\/publicdomain\/(mark|zero)/i.test(rightsUrl);
      if (!isPd || /rightsstatements\.org\/vocab\/InC/i.test(rightsUrl)) {
        item.blockers.push(`Canonical Rijksmuseum record ${objNum} is not PD (${rightsUrl}).`);
      }
      if (!archiveMatchesHolder(meta.archive, 'Rijksmuseum Amsterdam')) {
        item.blockers.push(`Holder mismatch — URL is Rijksmuseum (${objNum}), local archive says "${meta.archive}".`);
      }
      item.canonicalCheck = { status: 'checked', provider: 'rijks', id: objNum, canonical: { rightsUrl, isPublicDomain: isPd } };
      return item;
    }

    const wellM = url.match(/wellcomecollection\.org\/works\/([a-z0-9]+)/i);
    if (wellM) {
      const workId = wellM[1];
      const work = await fetchJson(
        `https://api.wellcomecollection.org/catalogue/v2/works/${workId}?include=contributors,production,identifiers`,
        { timeoutMs: 12000, userAgent }
      );
      if (!archiveMatchesHolder(meta.archive, 'Wellcome Collection')) {
        item.blockers.push(`Holder mismatch — URL is Wellcome (${workId}), local archive says "${meta.archive}".`);
      }
      const canonMaker = cleanText(work?.contributors?.[0]?.agent?.label);
      const canonDate = cleanText(work?.production?.[0]?.dates?.[0]?.label);
      if (canonMaker) diffMakerCanonical(meta.maker, canonMaker, `Wellcome ${workId}`, item.blockers, item.majors, displayName);
      if (canonDate) diffDateWithQualifier(meta.date, canonDate, `Wellcome ${workId}`, item.majors, item.minors);
      item.canonicalCheck = { status: 'checked', provider: 'wellcome', id: workId, canonical: { maker: canonMaker, date: canonDate } };
      return item;
    }

    const nasaM = url.match(/images\.nasa\.gov\/details\/([^/?#]+)/i);
    if (nasaM) {
      const nasaId = decodeURIComponent(nasaM[1]);
      const data = await fetchJson(`https://images-api.nasa.gov/search?nasa_id=${encodeURIComponent(nasaId)}`, { timeoutMs: 12000, userAgent });
      const d = data?.collection?.items?.[0]?.data?.[0];
      if (!d) {
        item.majors.push(`NASA ID "${nasaId}" not found via live NASA Images API.`);
      } else {
        if (!archiveMatchesHolder(meta.archive, 'NASA')) {
          item.blockers.push(`Holder mismatch — URL is NASA (${nasaId}), local archive says "${meta.archive}".`);
        }
        diffDateWithQualifier(meta.date, d.date_created?.slice(0, 10) || '', `NASA ${nasaId}`, item.majors, item.minors);
      }
      item.canonicalCheck = { status: 'checked', provider: 'nasa', id: nasaId, canonical: d ? { title: d.title, date: d.date_created?.slice(0, 10) } : null };
      return item;
    }

    const commM = url.match(/commons\.wikimedia\.org\/wiki\/(File:[^?#]+)/i);
    if (commM) {
      const fileTitle = decodeURIComponent(commM[1]).replace(/_/g, ' ');
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(fileTitle)}&prop=imageinfo&iiprop=extmetadata|url|size&format=json`;
      const data = await fetchJson(apiUrl, { timeoutMs: 14000, userAgent });
      const page = Object.values(data?.query?.pages || {})[0];
      const ii = page?.imageinfo?.[0];
      if (!ii) {
        item.majors.push(`Commons file "${fileTitle}" could not be resolved via MediaWiki API.`);
        item.canonicalCheck = { status: 'error', provider: 'commons', id: fileTitle };
        return item;
      }
      const ext = ii.extmetadata || {};
      const licShort = cleanText(ext.LicenseShortName?.value);
      const usageTerms = cleanText(ext.UsageTerms?.value);
      const artist = cleanText(ext.Artist?.value, 160);
      const dateRaw = cleanText(ext.DateTimeOriginal?.value, 80);
      const upstream = extractUpstreamArchiveFromCommons(ext, fileTitle);

      if (FORBIDDEN_LICENSE_RE.test(`${licShort} ${usageTerms}`)) {
        item.blockers.push(`Commons license is restricted ("${licShort} / ${usageTerms}").`);
      }
      if (upstream.holder && !archiveMatchesHolder(meta.archive, upstream.holder)) {
        item.blockers.push(`Holder mismatch (Commons): upstream holder is "${upstream.holder}", local archive claims "${meta.archive}".`);
      }
      if (dateRaw) diffDateWithQualifier(meta.date, dateRaw, 'Commons', item.majors, item.minors);
      if (artist) diffMakerCanonical(meta.maker, artist, 'Commons', item.blockers, item.majors, displayName);

      item.canonicalCheck = {
        status: 'checked',
        provider: 'commons',
        id: fileTitle,
        canonical: { upstreamHolder: upstream.holder, artist, date: dateRaw, license: licShort },
      };
      return item;
    }

    item.canonicalCheck = { status: 'unsupported', reason: `No live API verifier for ${url}` };
    return item;
  } catch (err) {
    item.minors.push(`Canonical check could not reach live API for ${label}: ${err.message}`);
    item.canonicalCheck = { status: 'error', error: err.message };
    return item;
  }
}

async function runLiveApiValidation(config) {
  const userAgent = makeUserAgent(config);
  const smokeQueries = {
    artic: 'bridge',
    cleveland: 'architecture',
    getty: 'landscape',
    rijks: 'Amsterdam',
    loc: 'railroad',
    commons: 'botanical drawing',
    openverse: 'geometry',
    nasa: 'Apollo 11',
    wellcome: 'anatomy',
  };

  const results = [];
  for (const src of COMMERCIAL_SAFE_SOURCES) {
    const q = smokeQueries[src];
    const t0 = Date.now();
    try {
      const items = await ADAPTERS[src](q, 2, 'any', { mediaTypes: [], userAgent });
      const ms = Date.now() - t0;
      const badLic = items.filter((it) => !isCommercialSafeLicense(it.license));
      const ok = items.length > 0 && badLic.length === 0;
      results.push({
        source: src,
        query: q,
        ok,
        hits: items.length,
        ms,
        badLicenses: badLic.length,
        sample: items[0] ? `${items[0].maker} — ${items[0].title} (${items[0].date}, ${items[0].width}×${items[0].height}, ${items[0].license})` : null,
      });
    } catch (err) {
      results.push({ source: src, query: q, ok: false, hits: 0, ms: Date.now() - t0, badLicenses: 0, error: err.message });
    }
  }
  return results;
}

const CONTAINER_META_KEYS = ['back', 'note', 'credit', 'title', 'caption', 'alt', 'label', 'story', 'maker', 'role', 'subtitle', 'mission', 'medium', 'process'];

function walkNodeForImageRefs(node, jsonPath, ancestors, out, assetBasePath) {
  const refRe = buildAssetRefRegex(assetBasePath);
  if (typeof node === 'string') {
    for (const m of node.matchAll(refRe)) {
      const rel = m[1];
      if (rel.startsWith('thumbs/')) continue;
      const src = `${assetBasePath}img/${rel}`;
      let container = null;
      let back = null;
      for (let i = ancestors.length - 1; i >= 0; i--) {
        const anc = ancestors[i];
        if (!anc || typeof anc !== 'object' || Array.isArray(anc)) continue;
        if (!back && anc.back && typeof anc.back === 'object') back = anc.back;
        if (!container && CONTAINER_META_KEYS.some((k) => anc[k] !== undefined)) {
          container = anc;
        }
        if (container && back) break;
      }
      if (!container) {
        for (let i = ancestors.length - 1; i >= 0; i--) {
          if (ancestors[i] && typeof ancestors[i] === 'object' && !Array.isArray(ancestors[i])) {
            container = ancestors[i];
            break;
          }
        }
      }
      out.push({ src, jsonPath, container: container || {}, back: back || container?.back || null });
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      walkNodeForImageRefs(node[i], `${jsonPath}[${i}]`, [...ancestors, node], out, assetBasePath);
    }
    return;
  }
  if (node && typeof node === 'object') {
    const nextAnc = [...ancestors, node];
    for (const [k, v] of Object.entries(node)) {
      walkNodeForImageRefs(v, jsonPath ? `${jsonPath}.${k}` : k, nextAnc, out, assetBasePath);
    }
  }
}

async function validateLessonSpec(lessonId, indexDoc, config, paths, domainValidator) {
  const specPath = resolve(paths.lessonsDir, lessonId, 'spec.json');
  if (!existsSync(specPath)) {
    return { lessonId, error: `Missing ${specPath}` };
  }
  const raw = readFileSync(specPath, 'utf8');
  const spec = JSON.parse(raw);
  const refs = extractImageRefs(raw, paths.assetBasePath);
  const maxReuse = config.archives?.maxCurriculumReuse ?? 2;

  const withinRepeats = [];
  const overused = [];
  const missingProv = [];
  const domainIssues = [];
  const cropIssues = [];
  const aiProcessIssues = [];
  const makers = new Map();
  const archivalAssets = new Set();
  const aiImages = new Set();

  const scopedRefs = [];
  if (spec.cover) {
    const found = [];
    walkNodeForImageRefs(spec.cover, 'cover', [], found, paths.assetBasePath);
    for (const f of found) scopedRefs.push({ ...f, scope: 'cover', slide: 'cover' });
  }

  const decks = Array.isArray(spec.decks) && spec.decks.length
    ? spec.decks
    : [{ slides: spec.deck?.slides || spec.slides || [] }];
  let slideCounter = 0;
  for (const d of decks) {
    for (const sl of d.slides || []) {
      slideCounter++;
      const slideLabel = sl.id || sl.title || `slide-${slideCounter}`;
      const found = [];
      walkNodeForImageRefs(sl, `slides[${slideCounter - 1}]`, [], found, paths.assetBasePath);
      for (const f of found) scopedRefs.push({ ...f, scope: 'slide', slide: slideLabel });
    }
  }

  if (spec.hub) {
    const found = [];
    walkNodeForImageRefs(spec.hub, 'hub', [], found, paths.assetBasePath);
    for (const f of found) scopedRefs.push({ ...f, scope: 'hub', slide: `hub:${f.container?.id || 'hub'}` });
  }

  const slideAppearances = new Map();
  const seenProvChecked = new Set();

  for (const u of scopedRefs) {
    if (u.scope === 'slide') {
      const sSet = slideAppearances.get(u.src) || new Set();
      sSet.add(u.slide);
      slideAppearances.set(u.src, sSet);
    }

    const absImg = resolve(paths.siteRoot, u.src.replace(/^\//, ''));
    const absJson = absImg.replace(/\.(webp|png|jpe?g)$/i, '.json');
    let prov = null;
    let provMissingReason = null;

    if (!existsSync(absJson)) {
      provMissingReason = 'missing companion .json';
    } else {
      try {
        prov = JSON.parse(readFileSync(absJson, 'utf8'));
        if (!prov || typeof prov !== 'object' || Object.keys(prov).length === 0) {
          provMissingReason = 'empty {} provenance JSON';
          prov = null;
        }
      } catch (e) {
        provMissingReason = `malformed JSON (${e.message})`;
        prov = null;
      }
    }

    const backProc = cleanText(u.back?.medium || u.back?.process);
    const hasProvAi = Boolean(
      prov && (prov.model || prov.kind === 'ai-generated' || prov.kind === 'studio-reconstruction' || prov.synthetic === true)
    );
    const hasRealUrl = Boolean(prov && (prov.sourceUrl || prov.archiveUrl || prov.museumUrl || prov.url));
    const hasRealArchive = Boolean(prov && (prov.archive || prov.repository || prov.collection || prov.plateBack?.archive));
    const hasRealProv = hasRealUrl && hasRealArchive;

    if (!provMissingReason && prov && !hasProvAi && !hasRealProv) {
      provMissingReason = 'incomplete provenance JSON (missing model/synthetic OR archival sourceUrl+archive)';
    }
    if (provMissingReason && !seenProvChecked.has(`${u.slide}::${u.src}`)) {
      seenProvChecked.add(`${u.slide}::${u.src}`);
      missingProv.push({ src: u.src, slide: u.slide, reason: provMissingReason });
    }

    if (hasProvAi) {
      aiImages.add(u.src);
      if (
        backProc &&
        !/\b(?:ai[- ]generated|synthetic|illustration|diagram|schematic|render|3d|simulation|reconstruction|composite)\b/i.test(backProc)
      ) {
        aiProcessIssues.push({
          src: u.src,
          slide: u.slide,
          message: `AI/synthetic asset (model=${prov?.model || 'synthetic'}) claims archival medium "${backProc}".`,
        });
      }
      continue;
    }

    if (!hasRealProv) continue;
    archivalAssets.add(u.src);

    const rawMaker = u.back?.maker || u.container?.maker || prov?.maker || prov?.artist || '';
    const maker = normalizeMakerName(rawMaker);
    if (maker && !/^(?:unknown|anonymous)\b/i.test(maker)) {
      makers.set(maker, (makers.get(maker) || 0) + 1);
    }

    const sourceUrl = prov?.sourceUrl || '';
    if (CROPPED_DERIVATIVE_RE.test(`${sourceUrl} ${prov?.title || ''}`)) {
      cropIssues.push({ src: u.src, slide: u.slide, message: `Cropped derivative ("${sourceUrl}") — prefer uncropped master.` });
    }

    if (domainValidator?.validateLessonAsset) {
      const hookFindings = normalizeValidatorFindings(
        await domainValidator.validateLessonAsset({
          lessonId,
          slide: u.slide,
          src: u.src,
          container: u.container,
          back: u.back,
          prov,
          config,
        })
      );
      for (const b of hookFindings.blockers) domainIssues.push({ src: u.src, slide: u.slide, severity: 'blocker', message: b });
      for (const m of hookFindings.majors) domainIssues.push({ src: u.src, slide: u.slide, severity: 'major', message: m });
    }
  }

  for (const [src, slideSet] of slideAppearances.entries()) {
    const list = [...slideSet];
    if (list.length > 1) withinRepeats.push({ src, slides: list });
  }

  for (const webPath of refs.keys()) {
    const idxEntry = indexDoc?.assets?.[webPath];
    const lessonCount = idxEntry?.lessons?.length || 1;
    const kitCount = idxEntry?.kits?.length || 0;
    const totalUses = lessonCount + kitCount;
    const budget = evaluateReuseBudget(totalUses, maxReuse);
    if (budget.overBudget) {
      overused.push({
        src: webPath,
        totalUses,
        maxCurriculumReuse: maxReuse,
        lessonCount,
        kitCount,
        lessons: idxEntry?.lessons || [lessonId],
        kits: idxEntry?.kits || [],
      });
    }
  }

  const priorityScore =
    overused.length * 4 +
    withinRepeats.length * 5 +
    domainIssues.length * 6 +
    cropIssues.length * 3 +
    aiProcessIssues.length * 4 +
    missingProv.length * 4;

  return {
    lessonId,
    uniqueImages: refs.size,
    archivalCount: archivalAssets.size,
    aiCount: aiImages.size,
    distinctMakers: makers.size,
    maxCurriculumReuse: maxReuse,
    withinRepeats,
    overused,
    missingProv,
    domainIssues,
    cropIssues,
    aiProcessIssues,
    priorityScore,
  };
}

async function cmdValidate(flags, config, paths, domainValidator) {
  const runLive = Boolean(flags['live-apis']);
  const runArchive = Boolean(flags.archive);
  const verifyCanonical = Boolean(flags['verify-canonical']);
  const runAllLessons = Boolean(flags['all-lessons']);
  const lessonId = typeof flags.lesson === 'string' ? flags.lesson : null;
  const doDefault = !runLive && !runArchive && !runAllLessons && !lessonId;
  const userAgent = makeUserAgent(config);

  const report = {
    generatedAt: new Date().toISOString(),
    projectId: config.projectId,
    maxCurriculumReuse: config.archives?.maxCurriculumReuse ?? 2,
    ...(domainValidator ? { domainValidator: domainValidator.path } : {}),
  };
  let hardFails = 0;

  if (runLive) {
    const apiResults = await runLiveApiValidation(config);
    report.liveApis = apiResults;
    const passed = apiResults.filter((r) => r.ok).length;
    if (passed < apiResults.length) hardFails += apiResults.length - passed;

    if (!flags.json) {
      console.log(`\n${config.displayName} Archive Live API Smoke Test (${passed}/${apiResults.length} commercial-safe PASS · vam,bnf quarantined)`);
      console.log('─'.repeat(92));
      for (const r of apiResults) {
        const status = r.ok ? 'PASS' : 'FAIL';
        const info = r.ok
          ? `${r.hits} hits (${r.ms} ms) · ${r.sample?.slice(0, 62)}`
          : `ERROR: ${r.error || `hits=${r.hits}, badLic=${r.badLicenses}`}`;
        console.log(`  [${status}] ${r.source.padEnd(10)} ${info}`);
      }
      console.log('─'.repeat(92));
    }
  }

  if (runArchive || doDefault) {
    const archiveDir = resolve(paths.imgRoot, 'archive');
    const files = existsSync(archiveDir)
      ? readdirSync(archiveDir).filter((f) => /\.(webp|png|jpe?g)$/i.test(f)).sort()
      : [];
    const items = [];
    for (const f of files) {
      const absWebp = join(archiveDir, f);
      const absJson = absWebp.replace(/\.(webp|png|jpe?g)$/i, '.json');
      items.push(await validateProvenanceJson(absWebp, absJson, config, paths, domainValidator));
    }

    if (verifyCanonical) {
      await mapConcurrent(items, 4, async (it) => verifyCanonicalRecord(it, { userAgent, displayName: config.displayName }), 150);
    }

    const totalBlockers = items.reduce((n, x) => n + x.blockers.length, 0);
    const totalMajors = items.reduce((n, x) => n + x.majors.length, 0);
    const totalMinors = items.reduce((n, x) => n + x.minors.length, 0);
    const archives = new Set(items.map((x) => x.meta?.archive).filter(Boolean));
    const makers = new Set(items.map((x) => x.meta?.maker).filter(Boolean));
    if (totalBlockers > 0 || (flags.strict && totalMajors > 0)) {
      hardFails += totalBlockers + (flags.strict ? totalMajors : 0);
    }

    report.archivePlates = {
      count: items.length,
      verifyCanonical,
      distinctArchives: archives.size,
      distinctMakers: makers.size,
      blockers: totalBlockers,
      majors: totalMajors,
      minors: totalMinors,
      items: items.map(({ raw, ...rest }) => rest),
    };

    if (!flags.json) {
      console.log(`\nCurated Archive Plates Validation (${archiveDir}${verifyCanonical ? ' · LIVE CANONICAL DIFF' : ''})`);
      console.log('─'.repeat(92));
      console.log(`  Plates: ${items.length}  |  Distinct archives: ${archives.size}  |  Distinct makers: ${makers.size}`);
      console.log(`  Blockers: ${totalBlockers}  |  Majors: ${totalMajors}  |  Minors: ${totalMinors}`);
      for (const it of items) {
        if (it.blockers.length || it.majors.length || it.minors.length) {
          console.log(`  · ${basename(it.path)}`);
          for (const b of it.blockers) console.log(`      [BLOCKER] ${b}`);
          for (const m of it.majors) console.log(`      [MAJOR]   ${m}`);
          for (const n of it.minors) console.log(`      [MINOR]   ${n}`);
        }
      }
      if (!totalBlockers && !totalMajors) {
        console.log('  [PASS] All curated archive plates pass provenance & commercial-safe license checks.');
      }
      console.log('─'.repeat(92));
    }
  }

  if (lessonId || runAllLessons) {
    const indexDoc = existsSync(paths.indexPath) ? JSON.parse(readFileSync(paths.indexPath, 'utf8')) : null;
    if (lessonId) {
      const res = await validateLessonSpec(lessonId, indexDoc, config, paths, domainValidator);
      report.lesson = res;
      if (
        res.error ||
        res.overused?.length ||
        res.withinRepeats?.length ||
        res.domainIssues?.length ||
        res.missingProv?.length ||
        res.aiProcessIssues?.length
      ) {
        hardFails++;
      }
      if (!flags.json) {
        console.log(`\nLesson Media Provenance & Reuse Audit · ${lessonId}`);
        console.log('─'.repeat(92));
        if (res.error) {
          console.log(`  [ERROR] ${res.error}`);
        } else {
          console.log(`  Unique images: ${res.uniqueImages} (archival: ${res.archivalCount}, AI: ${res.aiCount})  |  Distinct makers: ${res.distinctMakers}`);
          console.log(
            `  Repeats: ${res.withinRepeats.length}  |  OverBudget (>${res.maxCurriculumReuse}×): ${res.overused.length}  |  BadJSON: ${res.missingProv.length}  |  Domain: ${res.domainIssues.length}  |  Crop: ${res.cropIssues.length}`
          );
          for (const o of res.overused) {
            console.log(`    [OVER BUDGET ${o.totalUses}× / max ${o.maxCurriculumReuse}] ${o.src}`);
          }
          for (const r of res.withinRepeats) {
            console.log(`    [REPEAT] ${r.src} on slides: ${r.slides.join(', ')}`);
          }
          for (const d of res.domainIssues) {
            console.log(`    [DOMAIN ${d.severity.toUpperCase()}] ${d.slide}: ${d.message}`);
          }
          for (const m of res.missingProv) {
            console.log(`    [NO/BAD JSON] ${m.slide}: ${m.src} (${m.reason})`);
          }
        }
        console.log('─'.repeat(92));
      }
    } else if (runAllLessons) {
      const ids = existsSync(paths.lessonsDir)
        ? readdirSync(paths.lessonsDir).filter((d) => existsSync(join(paths.lessonsDir, d, 'spec.json'))).sort()
        : [];
      const rows = [];
      for (const id of ids) {
        rows.push(await validateLessonSpec(id, indexDoc, config, paths, domainValidator));
      }
      rows.sort((a, b) => b.priorityScore - a.priorityScore || a.lessonId.localeCompare(b.lessonId));
      report.allLessons = rows;
      const anyHard = rows.filter(
        (r) => r.overused.length || r.withinRepeats.length || r.domainIssues.length || r.missingProv.length
      );
      if (anyHard.length) hardFails += anyHard.length;

      if (!flags.json) {
        console.log(`\nCurriculum Media Provenance & Reuse Audit (${rows.length} lessons · ${anyHard.length} with hard findings)`);
        console.log('─'.repeat(92));
        for (const r of rows.slice(0, 30)) {
          console.log(
            `  ${r.lessonId.padEnd(10)} imgs=${String(r.uniqueImages).padStart(3)}  overBudget=${r.overused.length}  repeats=${r.withinRepeats.length}  badJson=${r.missingProv.length}  domain=${r.domainIssues.length}  score=${r.priorityScore}`
          );
        }
        console.log('─'.repeat(92));
      }
    }
  }

  if (flags.json) {
    console.log(JSON.stringify(report, null, 2));
  }
  if (flags.strict && hardFails > 0) {
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Entry Point
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(`Lesson Studio · Open-Access Museum & Archival Media Sourcing CLI (archive-sourcing.mjs)

Commercial-safe providers (9):
  ${COMMERCIAL_SAFE_SOURCES.join(', ')}

Quarantined non-commercial providers (opt-in only via --allow-noncommercial):
  ${QUARANTINED_NONCOMMERCIAL_SOURCES.join(', ')}

Commands:
  search "<query>" [--config domain.config.json]
                   [--sources artic,cleveland,getty,rijks,loc,commons,openverse,nasa,wellcome]
                   [--type Drawing,Diagram|any] [--allow-noncommercial] [--maker "<name>"]
                   [--limit 4] [--orientation any|landscape|portrait|square]
                   [--sheet scratch/archive-sheet.jpg] [--json]

  fetch --url "<image-url>" --slug "<name>" --title "..." --maker "..."
        --date "..." --medium "..." --archive "..." --archive-id "..."
        --license "..." --source-url "..." [--context "..."] [--pedagogy-note "..."]
        [--description "..."] [--credit "..."] [--object-type "..."]
        [--derivative none|digital-composite|archival-restoration|color-corrected]
        [--format "..."] [--dir lesson|archive] [--out-dir <dir>] [--max-width 1600]
        [--allow-noncommercial] [--config domain.config.json] [--domain-validator <path>]

  index [--config domain.config.json] [--img-root <dir>] [--lessons-dir <dir>] [--index-path <file>]

  validate [--config domain.config.json] [--live-apis] [--archive] [--verify-canonical]
           [--lesson <ID>] [--all-lessons] [--domain-validator <path>] [--strict] [--json]
`);
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    printHelp();
    process.exit(0);
  }

  const [cmd, ...rest] = argv;
  const { positionals, flags } = parseArgs(rest);

  const config = await loadDomainConfigNode(flags.config, { allowMissing: !flags.config });
  const paths = resolvePaths(flags, config);
  const validatorPath = typeof flags['domain-validator'] === 'string'
    ? flags['domain-validator']
    : null;
  const domainValidator = validatorPath ? await loadDomainValidator(validatorPath) : null;

  if (cmd === 'search') {
    await cmdSearch(positionals, flags, config, paths);
  } else if (cmd === 'fetch') {
    await cmdFetch(flags, config, paths, domainValidator);
  } else if (cmd === 'index') {
    cmdIndex(config, paths);
  } else if (cmd === 'validate') {
    await cmdValidate(flags, config, paths, domainValidator);
  } else {
    console.error(`Unknown subcommand "${cmd}". Use: search | fetch | index | validate (or --help)`);
    process.exit(1);
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMain) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
