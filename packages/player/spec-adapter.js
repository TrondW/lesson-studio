/**
 * Lesson Studio · Canonical spec.json -> Unified 16:9 Player Manifest Adapter
 *
 * Normalizes declarative lesson specifications (single-deck or multi-part) into
 * the runtime manifest consumed by `packages/player/lesson-player.js`, honoring
 * `domain.config.json` (`storagePrefix`, `assetBasePath`, `cdnOrigin`, `theme`).
 */

import { mergeDomainConfig } from '../domain-adapter/load-config.js';

const ASSET_KEYS = new Set([
  'src',
  'poster',
  'beforeSrc',
  'afterSrc',
  'thumb',
  'thumbDir',
  'coverImage',
  'image',
  'videoSrc',
  'audioSrc',
  'mp4',
  'framesDir',
]);

const EXTERNAL_URL_RE = /^(?:https?:|data:|blob:|mailto:|tel:|\/\/|#)/i;

function trimTrailingSlash(str) {
  return String(str || '').replace(/\/+$/, '');
}

function ensureTrailingSlash(str) {
  const s = String(str || '').trim();
  if (!s) return '/';
  return s.endsWith('/') ? s : `${s}/`;
}

/**
 * Resolve an asset path against `config.assetBasePath` and `config.cdnOrigin`.
 */
export function resolveAssetUrl(rawPath, config = {}) {
  if (typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  if (EXTERNAL_URL_RE.test(trimmed)) return trimmed;

  const cfg = mergeDomainConfig(config);
  const cdn = trimTrailingSlash(cfg.cdnOrigin);

  if (trimmed.startsWith('/')) {
    return cdn ? `${cdn}${trimmed}` : trimmed;
  }

  const base = ensureTrailingSlash(cfg.assetBasePath);
  const cleanRel = trimmed.replace(/^\.\//, '');
  const combined = `${base}${cleanRel}`;

  if (EXTERNAL_URL_RE.test(combined)) {
    return combined;
  }
  return cdn ? `${cdn}${combined.startsWith('/') ? combined : `/${combined}`}` : combined;
}

/**
 * Recursively rewrite asset URL properties inside a spec object or slide tree.
 */
export function rewriteAssetUrls(value, config = {}) {
  if (Array.isArray(value)) {
    return value.map((item) => rewriteAssetUrls(item, config));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (ASSET_KEYS.has(key) && typeof val === 'string') {
      out[key] = resolveAssetUrl(val, config);
    } else if (Array.isArray(val) || (val && typeof val === 'object')) {
      out[key] = rewriteAssetUrls(val, config);
    } else {
      out[key] = val;
    }
  }
  return out;
}

function normalizeSlide(slide, diagramMap) {
  if (!slide || typeof slide !== 'object') {
    return { type: 'concept', heading: '', body: [] };
  }
  const out = { ...slide };

  // Normalize diagram specification lookup (supports both `diagram` and `folioDiagram`)
  if (out.diagram && typeof out.diagram === 'object' && typeof out.diagram.spec === 'string' && diagramMap[out.diagram.spec]) {
    out.diagram = { ...out.diagram, spec: diagramMap[out.diagram.spec] };
  }
  if (out.folioDiagram && typeof out.folioDiagram === 'object' && typeof out.folioDiagram.spec === 'string' && diagramMap[out.folioDiagram.spec]) {
    out.folioDiagram = { ...out.folioDiagram, spec: diagramMap[out.folioDiagram.spec] };
  }

  // Normalize quiz question schema (`options` / `opts`, `answer` / `ans`)
  if (out.type === 'quiz' && Array.isArray(out.questions)) {
    out.questions = out.questions.map((q) => ({
      ...q,
      options: Array.isArray(q.options) ? q.options : (Array.isArray(q.opts) ? q.opts : []),
      answer: q.answer ?? q.ans ?? 0,
    }));
  }

  // Normalize `media` / `photo` canonical reference
  if (out.type === 'media' && !out.media && out.photo) {
    out.media = out.photo;
  }

  return out;
}

/**
 * Convert a canonical Lesson Studio `spec.json` into a Unified 16:9 Player manifest.
 *
 * @param {Object} rawSpec
 * @param {Object} [options]
 * @param {Object} [options.config]       - Partial or merged domain.config.json
 * @param {Object|null} [options.sharedScene]
 * @param {Object} [options.diagramMap]   - Map of string diagram IDs -> plate specs
 * @param {Function|null} [options.setup]
 * @param {Function|null} [options.onEnter]
 * @param {Function|null} [options.onStep]
 */
export function specToPlayerManifest(rawSpec, {
  config = {},
  sharedScene = null,
  diagramMap = {},
  setup = null,
  onEnter = null,
  onStep = null,
} = {}) {
  if (!rawSpec || typeof rawSpec !== 'object' || Array.isArray(rawSpec)) {
    throw new TypeError('specToPlayerManifest expects a lesson spec object.');
  }

  const cfg = mergeDomainConfig(config);
  const spec = rewriteAssetUrls(rawSpec, cfg);

  const id = String(spec.id || '').trim();
  if (!id) {
    throw new TypeError('Lesson spec must include a non-empty string "id".');
  }

  const code = String(spec.code || id).trim();
  const title = String(spec.title || code).trim();

  const parts = Array.isArray(spec.decks) && spec.decks.length
    ? spec.decks.map((deck, idx) => ({
        part: Number(deck.part) || idx + 1,
        title: String(deck.title || `Part ${idx + 1}`),
        duration: String(deck.duration || ''),
        slides: (Array.isArray(deck.slides) ? deck.slides : []).map((s) => normalizeSlide(s, diagramMap)),
      }))
    : null;

  const rawSlides = parts
    ? parts[0].slides
    : (Array.isArray(spec.deck?.slides)
      ? spec.deck.slides
      : (Array.isArray(spec.slides) ? spec.slides : []));

  const slides = parts ? rawSlides : rawSlides.map((s) => normalizeSlide(s, diagramMap));

  const hasQuiz = Boolean(spec.quiz?.questions?.length || slides.some((s) => s.type === 'quiz'));
  const defaultThumbDir = `${ensureTrailingSlash(cfg.assetBasePath)}${encodeURIComponent(id.toLowerCase())}/thumbs`;
  const thumbDir = spec.thumbDir
    ? resolveAssetUrl(spec.thumbDir, cfg)
    : resolveAssetUrl(defaultThumbDir, cfg);

  return {
    id,
    code,
    title,
    summary: String(spec.summary || ''),
    cover: spec.cover || null,
    badgeLabel: String(spec.badgeLabel || spec.stockCode || `${code} · ${cfg.displayName}`),
    displayName: cfg.displayName,
    storagePrefix: cfg.storagePrefix,
    assetBasePath: cfg.assetBasePath,
    cdnOrigin: cfg.cdnOrigin,
    theme: spec.theme || cfg.theme,
    hasHub: spec.hasHub !== false,
    hasQuiz,
    hubUrl: spec.hubUrl || `/lesson-hub?id=${encodeURIComponent(id)}`,
    quizUrl: spec.quizUrl || (hasQuiz ? `/quiz?lesson=${encodeURIComponent(id)}` : ''),
    notebookUrl: spec.notebook?.shareUrl || spec.notebook?.url || '',
    thumbDir,
    thumbsReady: Boolean(spec.thumbsReady),
    parts,
    slides,
    sharedScene: sharedScene || spec.sharedScene || null,
    setup,
    onEnter,
    onStep,
  };
}
