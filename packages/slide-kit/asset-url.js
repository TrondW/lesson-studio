/**
 * Lesson Studio · Configurable Asset URL Rewriter & Same-Origin Fallback (asset-url.js)
 *
 * Parameterized via domain.config.json (`cdnOrigin`, `assetBasePath`).
 * Supports same-origin hosting by default (`cdnOrigin: ""`), optional CDN prefixing
 * in production with `?cdn` / `?nocdn` query overrides, and automatic one-shot
 * fallback to same-origin when a CDN asset fails to load.
 */

import { DEFAULT_DOMAIN_CONFIG } from '../domain-adapter/load-config.js';

function normalizeOrigin(origin) {
  return String(origin ?? '').trim().replace(/\/+$/, '');
}

function normalizeBasePath(basePath) {
  const raw = String(basePath ?? DEFAULT_DOMAIN_CONFIG.assetBasePath).trim();
  if (!raw) return '/assets/';
  const withLead = raw.startsWith('/') ? raw : `/${raw}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectInitialCdnEnabled(cdnOrigin, envLocation) {
  if (!cdnOrigin) return false;
  const loc = envLocation ?? (typeof location !== 'undefined' ? location : null);
  if (!loc) return true;
  try {
    const params = new URLSearchParams(loc.search || '');
    if (params.has('nocdn')) return false;
    if (params.has('cdn')) return true;
  } catch (err) {
    console.error({
      code: 'LS_ASSET_URL_SEARCH_PARSE',
      component: 'asset-url',
      detail: err?.message || String(err),
    });
  }
  if (loc.protocol === 'file:') return false;
  if (loc.hostname && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(loc.hostname)) return false;
  return true;
}

/**
 * Create a scoped asset URL resolver & fallback manager bound to a domain config.
 *
 * @param {Object} [config]
 * @param {string} [config.cdnOrigin='']
 * @param {string} [config.assetBasePath='/assets/lessons/']
 * @param {boolean} [config.forceCdn] - Optional explicit override (useful in tests/SSR)
 * @param {Location} [config.location] - Optional location object override for testing
 */
export function createAssetResolver(config = {}) {
  const cdnOrigin = normalizeOrigin(config?.cdnOrigin ?? DEFAULT_DOMAIN_CONFIG.cdnOrigin);
  const assetBasePath = normalizeBasePath(config?.assetBasePath ?? DEFAULT_DOMAIN_CONFIG.assetBasePath);
  const markupRe = new RegExp(`(['"])(${escapeRegExp(assetBasePath)}[^'"]+)\\1`, 'g');

  let cdnEnabled = typeof config?.forceCdn === 'boolean'
    ? (Boolean(cdnOrigin) && config.forceCdn)
    : detectInitialCdnEnabled(cdnOrigin, config?.location);

  function isCdnEnabled() {
    return cdnEnabled;
  }

  function enableCdn() {
    if (cdnOrigin) cdnEnabled = true;
    return cdnEnabled;
  }

  function disableCdn() {
    cdnEnabled = false;
  }

  /** Rewrite a single asset URL matching `assetBasePath` to `cdnOrigin` when enabled. */
  function resolveAssetUrl(url) {
    if (!url || typeof url !== 'string') return url;
    if (!cdnEnabled || !cdnOrigin) return url;
    if (url.startsWith(assetBasePath)) {
      return `${cdnOrigin}${url}`;
    }
    return url;
  }

  /** Recursively rewrite asset URL strings inside plain JSON specs (cloning plain containers). */
  function rewriteAssets(value) {
    if (!cdnEnabled || !cdnOrigin || value == null) return value;
    if (typeof value === 'string') return resolveAssetUrl(value);
    if (Array.isArray(value)) return value.map(rewriteAssets);
    if (typeof value === 'object') {
      const proto = Object.getPrototypeOf(value);
      if (proto === Object.prototype || proto === null) {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
          out[k] = rewriteAssets(v);
        }
        return out;
      }
    }
    return value;
  }

  /** Rewrite asset URL attributes inside rendered SVG/HTML markup strings. */
  function rewriteAssetMarkup(html) {
    if (!cdnEnabled || !cdnOrigin || !html || typeof html !== 'string') return html;
    if (!html.includes(assetBasePath)) return html;
    markupRe.lastIndex = 0;
    return html.replace(markupRe, (_, quote, relPath) => `${quote}${cdnOrigin}${relPath}${quote}`);
  }

  /**
   * Transparently fall back a failed CDN media element (`<img>`, `<audio>`, `<video>`,
   * or SVG `<image>`) to same-origin once.
   */
  function fallbackToOrigin(el) {
    if (!el || !cdnOrigin) return false;
    if (el.dataset?.lsCdnFallback === '1') return false;
    const tag = String(el.tagName || '').toUpperCase();
    const expectedPrefix = `${cdnOrigin}${assetBasePath}`;

    const isSvgImage = tag === 'IMAGE'
      && (typeof SVGElement === 'undefined' || el instanceof SVGElement);

    if (isSvgImage) {
      const href = el.getAttribute?.('href') || el.getAttribute?.('xlink:href') || '';
      if (!href.startsWith(expectedPrefix)) return false;
      if (el.dataset) el.dataset.lsCdnFallback = '1';
      el.setAttribute('href', href.slice(cdnOrigin.length));
      return true;
    }

    const raw = el.getAttribute?.('src') || el.currentSrc || el.src || '';
    if (!raw.startsWith(expectedPrefix)) return false;
    if (el.dataset) el.dataset.lsCdnFallback = '1';
    const nextUrl = raw.slice(cdnOrigin.length);
    if (typeof el.setAttribute === 'function') {
      el.setAttribute('src', nextUrl);
    }
    if ('src' in el) {
      el.src = nextUrl;
    }
    if ((tag === 'AUDIO' || tag === 'VIDEO') && typeof el.load === 'function') {
      try {
        el.load();
      } catch (err) {
        console.error({
          code: 'LS_ASSET_FALLBACK_RELOAD',
          component: 'asset-url',
          detail: err?.message || String(err),
        });
      }
    }
    return true;
  }

  /**
   * Install a capture-phase error listener on `target` (default `document`) so any
   * CDN miss transparently recovers to same-origin. Returns `{ destroy }`.
   */
  function installAssetFallback(target = typeof document !== 'undefined' ? document : null) {
    if (!target || typeof target.addEventListener !== 'function') {
      return { destroy() {} };
    }
    const ac = new AbortController();
    target.addEventListener(
      'error',
      (ev) => {
        const el = ev?.target;
        if (!el) return;
        const tag = String(el.tagName || '').toUpperCase();
        if (tag === 'IMG' || tag === 'AUDIO' || tag === 'VIDEO' || tag === 'IMAGE') {
          if (fallbackToOrigin(el) && typeof ev.stopImmediatePropagation === 'function') {
            ev.stopImmediatePropagation();
          }
        }
      },
      { capture: true, signal: ac.signal }
    );
    return {
      destroy() {
        ac.abort();
      },
    };
  }

  return {
    cdnOrigin,
    assetBasePath,
    isCdnEnabled,
    enableCdn,
    disableCdn,
    resolveAssetUrl,
    rewriteAssets,
    rewriteAssetMarkup,
    fallbackToOrigin,
    installAssetFallback,
  };
}

let defaultResolver = createAssetResolver(DEFAULT_DOMAIN_CONFIG);
let globalFallbackHandle = null;

/** Reconfigure the default module-level asset resolver with a loaded domain.config. */
export function configureDefaultAssetResolver(config) {
  defaultResolver = createAssetResolver(config);
  return defaultResolver;
}

export function resolveAssetUrl(url, config = null) {
  if (config) return createAssetResolver(config).resolveAssetUrl(url);
  return defaultResolver.resolveAssetUrl(url);
}

export function rewriteAssets(value, config = null) {
  if (config) return createAssetResolver(config).rewriteAssets(value);
  return defaultResolver.rewriteAssets(value);
}

export function rewriteAssetMarkup(html, config = null) {
  if (config) return createAssetResolver(config).rewriteAssetMarkup(html);
  return defaultResolver.rewriteAssetMarkup(html);
}

export function fallbackToOrigin(el, config = null) {
  if (config) return createAssetResolver(config).fallbackToOrigin(el);
  return defaultResolver.fallbackToOrigin(el);
}

export function installAssetFallback(config = null) {
  if (config) return createAssetResolver(config).installAssetFallback();
  if (!globalFallbackHandle) {
    globalFallbackHandle = defaultResolver.installAssetFallback();
  }
  return {
    destroy() {
      if (globalFallbackHandle) {
        globalFallbackHandle.destroy();
        globalFallbackHandle = null;
      }
    },
  };
}
