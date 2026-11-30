/**
 * Lesson Studio · Student-Owned BYOK Gemini AI Kit (packages/slide-kit/labs/byok-gemini-kit.js)
 *
 * Implements LS-I9: Zero-server-cost student-BYOK Gemini AI critique & Socratic mentoring:
 *   - Direct browser fetch to Google Gemini REST API using the learner's own Google AI Studio key.
 *   - Key vault strictly parameterized by `config.storagePrefix` via `resolveStorageKey`.
 *   - Client-side JPEG compression (<= 1024 px) prior to any multimodal vision call.
 *   - Hard round/turn caps, anti-sycophancy & honest-failure prompt contract, `[4, 96]%` pin validation.
 *   - Mandatory 100%-credit deterministic non-AI fallback in both `mountVirtualCrit` and `mountSocraticMentor`.
 *
 * Pure zero-dependency browser ESM. Styled via `--ls-*` tokens inside `@layer ls.kit`.
 */

import { DEFAULT_DOMAIN_CONFIG, resolveStorageKey } from '../../domain-adapter/load-config.js';

const KEY_SUFFIX = 'geminiKey.v1';
const CALL_COUNT_SUFFIX = 'geminiCalls.v1';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const AI_STUDIO_KEY_URL = 'https://aistudio.google.com/apikey';
const GEMINI_STATE_EVENT = 'ls:gemini-state';
const MAX_CRIT_ROUNDS_HARD_CAP = 2;
const MAX_MENTOR_TURNS_HARD_CAP = 6;
const REQUEST_TIMEOUT_MS = 28000;
const PIN_MIN = 4;
const PIN_MAX = 96;
const STYLE_ID = 'ls-ix-byok-styles';

const memoryCallCounts = new Map();

function reportDiagnostic(code, component, detail, ctx = null) {
  const payload = {
    code: String(code),
    component: String(component),
    detail: detail instanceof Error ? detail.message : String(detail ?? ''),
  };
  if (typeof ctx?.onError === 'function') {
    ctx.onError(payload);
    return;
  }
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error('[lesson-studio]', payload);
  }
}

function resolveAssetUrl(raw, ctx = null) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (typeof ctx?.assetUrl === 'function') return ctx.assetUrl(s);
  if (/^(?:https?:|data:|blob:|\/\/)/i.test(s)) return s;
  const cdn = String(ctx?.config?.cdnOrigin || '').trim().replace(/\/+$/, '');
  if (cdn && s.startsWith('/')) return `${cdn}${s}`;
  return s;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function clampPinCoord(v, fallback = 50) {
  const n = Number(v);
  if (!Number.isFinite(n)) {
    return { value: Math.round(clamp(fallback, PIN_MIN, PIN_MAX) * 10) / 10, clamped: true };
  }
  const clampedVal = clamp(n, PIN_MIN, PIN_MAX);
  return {
    value: Math.round(clampedVal * 10) / 10,
    clamped: Math.abs(clampedVal - n) > 1e-9,
  };
}

function keySlot(configOrPrefix) {
  return resolveStorageKey(configOrPrefix || DEFAULT_DOMAIN_CONFIG, KEY_SUFFIX);
}

function callSlot(configOrPrefix) {
  return resolveStorageKey(configOrPrefix || DEFAULT_DOMAIN_CONFIG, CALL_COUNT_SUFFIX);
}

function safeStorageGet(storage, key) {
  if (!storage) return '';
  try {
    return String(storage.getItem(key) || '').trim();
  } catch (err) {
    reportDiagnostic('STORAGE_READ_ERR', 'byok-gemini-kit', err);
    return '';
  }
}

function safeStorageSet(storage, key, val) {
  if (!storage) return false;
  try {
    storage.setItem(key, String(val));
    return true;
  } catch (err) {
    reportDiagnostic('STORAGE_WRITE_ERR', 'byok-gemini-kit', err);
    return false;
  }
}

function safeStorageRemove(storage, key) {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch (err) {
    reportDiagnostic('STORAGE_REMOVE_ERR', 'byok-gemini-kit', err);
  }
}

function getStoredGeminiKeyScope(configOrPrefix) {
  const k = keySlot(configOrPrefix);
  if (typeof sessionStorage !== 'undefined' && safeStorageGet(sessionStorage, k)) return 'session';
  if (typeof localStorage !== 'undefined' && safeStorageGet(localStorage, k)) return 'local';
  return 'none';
}

function broadcastKeyState(configOrPrefix) {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  window.dispatchEvent(new CustomEvent(GEMINI_STATE_EVENT, {
    detail: {
      storageKey: keySlot(configOrPrefix),
      hasKey: hasGeminiKey(configOrPrefix),
      scope: getStoredGeminiKeyScope(configOrPrefix),
      callCount: getSessionCallCount(configOrPrefix),
    },
  }));
}

/**
 * Read the learner's stored Gemini API key (sessionStorage takes precedence over localStorage).
 * @param {Object|string} [configOrPrefix]
 * @returns {string}
 */
export function getStoredGeminiKey(configOrPrefix) {
  const k = keySlot(configOrPrefix);
  if (typeof sessionStorage !== 'undefined') {
    const s = safeStorageGet(sessionStorage, k);
    if (s) return s;
  }
  if (typeof localStorage !== 'undefined') {
    const l = safeStorageGet(localStorage, k);
    if (l) return l;
  }
  return '';
}

/**
 * Persist the learner's Gemini API key strictly in client-side storage under `config.storagePrefix`.
 * @param {string} key
 * @param {'session'|'local'} [scope='session']
 * @param {Object|string} [configOrPrefix]
 */
export function setStoredGeminiKey(key, scope = 'session', configOrPrefix) {
  const k = keySlot(configOrPrefix);
  const cleaned = String(key ?? '').trim();
  if (typeof sessionStorage !== 'undefined') safeStorageRemove(sessionStorage, k);
  if (typeof localStorage !== 'undefined') safeStorageRemove(localStorage, k);

  if (cleaned) {
    const wrote = scope === 'local' && typeof localStorage !== 'undefined'
      ? safeStorageSet(localStorage, k, cleaned)
      : (typeof sessionStorage !== 'undefined' ? safeStorageSet(sessionStorage, k, cleaned) : false);
    if (!wrote && typeof sessionStorage !== 'undefined') {
      safeStorageSet(sessionStorage, k, cleaned);
    }
  }
  broadcastKeyState(configOrPrefix);
}

/**
 * Clear any stored Gemini API key from both sessionStorage and localStorage for this storagePrefix.
 * @param {Object|string} [configOrPrefix]
 */
export function clearStoredGeminiKey(configOrPrefix) {
  const k = keySlot(configOrPrefix);
  if (typeof sessionStorage !== 'undefined') safeStorageRemove(sessionStorage, k);
  if (typeof localStorage !== 'undefined') safeStorageRemove(localStorage, k);
  broadcastKeyState(configOrPrefix);
}

/**
 * Check whether a Gemini API key is currently stored locally for this storagePrefix.
 * @param {Object|string} [configOrPrefix]
 * @returns {boolean}
 */
export function hasGeminiKey(configOrPrefix) {
  return getStoredGeminiKey(configOrPrefix).length > 0;
}

/**
 * Live count of Gemini API calls dispatched during this session for this storagePrefix.
 * @param {Object|string} [configOrPrefix]
 * @returns {number}
 */
export function getSessionCallCount(configOrPrefix) {
  const ck = callSlot(configOrPrefix);
  let count = memoryCallCounts.get(ck) || 0;
  if (typeof sessionStorage !== 'undefined') {
    const stored = Number.parseInt(safeStorageGet(sessionStorage, ck), 10);
    if (Number.isFinite(stored) && stored > count) {
      count = stored;
      memoryCallCounts.set(ck, count);
    }
  }
  return count;
}

function incrementSessionCallCount(configOrPrefix) {
  const ck = callSlot(configOrPrefix);
  const next = getSessionCallCount(configOrPrefix) + 1;
  memoryCallCounts.set(ck, next);
  if (typeof sessionStorage !== 'undefined') {
    safeStorageSet(sessionStorage, ck, String(next));
  }
  broadcastKeyState(configOrPrefix);
  return next;
}

/* ==========================================================================
 * Pure Testable Critique Prompt & Validation Helpers (R-AI-05)
 * ========================================================================== */

const DEFAULT_CRITICS = {
  structure: {
    id: 'structure',
    monogram: 'ST',
    name: 'Structural Analyst',
    lens: 'Hierarchy, organization, boundary clarity, and spatial balance',
    pinClass: 'is-secondary',
    tone: 'secondary',
  },
  method: {
    id: 'method',
    monogram: 'MT',
    name: 'Technical Reviewer',
    lens: 'Execution precision, evidence fidelity, and constraint compliance',
    pinClass: 'is-highlight',
    tone: 'highlight',
  },
  clarity: {
    id: 'clarity',
    monogram: 'CL',
    name: 'Editorial Critic',
    lens: 'Audience legibility, intent alignment, and explanatory economy',
    pinClass: 'is-primary',
    tone: 'primary',
  },
  systems: {
    id: 'systems',
    monogram: 'SY',
    name: 'Systems Reviewer',
    lens: 'Cause-effect coupling, trade-offs, and failure-mode resilience',
    pinClass: 'is-ink',
    tone: 'ink',
  },
};

const FALLBACK_CRITIC_THEMES = [
  { pinClass: 'is-secondary', tone: 'secondary' },
  { pinClass: 'is-highlight', tone: 'highlight' },
  { pinClass: 'is-primary', tone: 'primary' },
  { pinClass: 'is-ink', tone: 'ink' },
];

function resolveCriticSpec(entry, idx = 0) {
  const theme = FALLBACK_CRITIC_THEMES[idx % FALLBACK_CRITIC_THEMES.length];
  if (typeof entry === 'string') {
    const key = entry.trim().toLowerCase();
    if (DEFAULT_CRITICS[key]) return { ...DEFAULT_CRITICS[key] };
    return {
      id: key || `critic-${idx + 1}`,
      monogram: (key.slice(0, 2) || `R${idx + 1}`).toUpperCase(),
      name: entry.trim() || `Reviewer ${idx + 1}`,
      lens: 'Domain evaluation perspective',
      pinClass: theme.pinClass,
      tone: theme.tone,
    };
  }
  const key = String(entry?.id || '').trim().toLowerCase();
  const base = DEFAULT_CRITICS[key] || {
    id: key || `critic-${idx + 1}`,
    monogram: String(entry?.monogram || key.slice(0, 2) || `R${idx + 1}`).toUpperCase(),
    name: entry?.name || `Reviewer ${idx + 1}`,
    lens: entry?.lens || 'Evidence-based review perspective',
    pinClass: theme.pinClass,
    tone: theme.tone,
  };
  return {
    ...base,
    monogram: entry?.monogram ? String(entry.monogram).toUpperCase().slice(0, 3) : base.monogram,
    name: entry?.name || base.name,
    lens: entry?.lens || base.lens,
  };
}

const CRIT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['overallRead', 'critics'],
  properties: {
    overallRead: { type: 'STRING' },
    critics: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['id', 'observation', 'tension', 'nextMove', 'pin'],
        properties: {
          id: { type: 'STRING' },
          observation: { type: 'STRING' },
          tension: { type: 'STRING' },
          nextMove: { type: 'STRING' },
          pin: {
            type: 'OBJECT',
            required: ['x', 'y', 'label'],
            properties: {
              x: { type: 'NUMBER' },
              y: { type: 'NUMBER' },
              label: { type: 'STRING' },
            },
          },
        },
      },
    },
  },
};

/**
 * Pure testable helper: Build domain-neutral, anti-sycophancy, honest-failure structured critique prompt.
 *
 * @param {{ critics?: Array<string|Object>, rubricContext?: string, systemInstruction?: string, domain?: string, artifactType?: string, brief?: string }} [cfg={}]
 * @returns {{ systemInstruction: string, responseSchema: Object, critics: Array<Object> }}
 */
export function buildStructuredCritiquePrompt(cfg = {}) {
  const rawCritics = Array.isArray(cfg.critics) && cfg.critics.length
    ? cfg.critics
    : ['structure', 'method', 'clarity'];
  const critics = rawCritics.map(resolveCriticSpec);
  const domainLabel = String(cfg.domain || 'instructional studio').trim();
  const artifactType = String(cfg.artifactType || 'submitted work plate').trim();

  const rosterLines = critics
    .map((c) => `- id "${c.id}" (${c.name} [${c.monogram}]): ${c.lens}`)
    .join('\n');

  const systemInstruction = [
    `You are a structured multi-voice ${domainLabel} critique panel evaluating a single learner ${artifactType}.`,
    'STRICT EVALUATION RULES (R-AI-05):',
    '1. ZERO SYCOPHANCY: Never open with flattery or empty praise ("Great job!", "Nice work!", "Beautiful!", "Stunning!", "Love this!"). Lead immediately with concrete observable evidence.',
    '2. STRICT OBSERVABLE GROUNDING: Cite ONLY structure, geometry, labels, proportions, contrast, alignment, and artifacts visibly present in the submitted material. Never invent unseen details.',
    '3. HONEST FAILURE DETECTION: If the submission is blank, solid black or white, pure noise, illegible, incomplete, or unrelated to the prompt, state that plainly and constructively without pretending it succeeds.',
    '4. CONSTRUCTIVE DISAGREEMENT: Each reviewer must speak strictly from their own disciplinary lens and surface genuine analytical or craft trade-offs rather than repeating identical advice.',
    '5. ACTIONABLE NEXT MOVE: Every reviewer must pair one observable finding with one underlying tension and one concrete, testable revision step.',
    `6. COORDINATE PINS: For each reviewer, set pin.x (0=left edge to 100=right edge) and pin.y (0=top edge to 100=bottom edge) strictly within [${PIN_MIN}, ${PIN_MAX}] pointing directly at the visible feature cited in that reviewer's observation. Keep pin.label under 55 characters.`,
    `PANEL ROSTER (return exactly ${critics.length} critic objects matching these IDs in order):`,
    rosterLines,
    cfg.brief ? `ASSIGNMENT BRIEF:\n${String(cfg.brief).trim()}` : '',
    cfg.rubricContext ? `RUBRIC CONTEXT:\n${String(cfg.rubricContext).trim()}` : '',
    cfg.systemInstruction ? `ADDITIONAL INSTRUCTION:\n${String(cfg.systemInstruction).trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    systemInstruction,
    responseSchema: CRIT_RESPONSE_SCHEMA,
    critics,
  };
}

/**
 * Pure testable helper: Parse and validate a structured JSON critique response, clamping every `(x, y)` pin into `[4, 96]`.
 *
 * @param {string|Object} rawOrParsed - JSON string (optionally markdown-fenced) or parsed object
 * @param {Array<string|Object>} [criticSpecs=[]] - Expected critic roster
 * @returns {{ overallRead: string, critics: Array<Object>, clampedPinCount: number }}
 */
export function validateCritiqueResponse(rawOrParsed, criticSpecs = []) {
  let parsed = null;
  if (typeof rawOrParsed === 'string') {
    let cleaned = rawOrParsed.trim();
    if (!cleaned) {
      const err = new Error('Critique response was empty.');
      err.code = 'EMPTY_RESPONSE';
      throw err;
    }
    const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) cleaned = fenced[1].trim();
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      const err = new Error(`Critique response was not valid JSON: ${parseErr.message}`);
      err.code = 'INVALID_RESPONSE';
      throw err;
    }
  } else if (rawOrParsed && typeof rawOrParsed === 'object' && !Array.isArray(rawOrParsed)) {
    parsed = rawOrParsed;
  } else {
    const err = new Error('Critique response must be a JSON string or plain object.');
    err.code = 'INVALID_RESPONSE';
    throw err;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error('Critique JSON payload was not an object.');
    err.code = 'INVALID_RESPONSE';
    throw err;
  }

  const rawList = Array.isArray(parsed.critics) ? parsed.critics : [];
  if (!rawList.length) {
    const err = new Error('Critique JSON contained no critic entries.');
    err.code = 'INVALID_RESPONSE';
    throw err;
  }

  const roster = Array.isArray(criticSpecs) && criticSpecs.length
    ? criticSpecs.map(resolveCriticSpec)
    : rawList.map((item, idx) => resolveCriticSpec(item?.id || `critic-${idx + 1}`, idx));

  let clampedPinCount = 0;

  const normalizedCritics = roster.map((spec, idx) => {
    const match = rawList.find((item) => String(item?.id || '').trim().toLowerCase() === spec.id)
      || rawList[idx]
      || {};
    const defaultX = clamp(24 + idx * 24, PIN_MIN, PIN_MAX);
    const defaultY = clamp(32 + (idx % 2) * 28, PIN_MIN, PIN_MAX);
    const rawPin = match.pin && typeof match.pin === 'object' ? match.pin : {};

    const px = clampPinCoord(rawPin.x, defaultX);
    const py = clampPinCoord(rawPin.y, defaultY);
    if (px.clamped || py.clamped) clampedPinCount += 1;

    return {
      id: spec.id,
      observation: String(match.observation || 'No specific observation returned for this discipline.').trim(),
      tension: String(match.tension || 'Evaluate how this detail trades off against overall clarity and rigor.').trim(),
      nextMove: String(match.nextMove || 'Make one deliberate structural or technical adjustment and compare iterations.').trim(),
      pin: {
        x: px.value,
        y: py.value,
        label: String(rawPin.label || `${spec.name} inspection point`).trim().slice(0, 80),
      },
    };
  });

  return {
    overallRead: String(
      parsed.overallRead || 'Inspect each numbered pin on the mounted plate alongside the panel notes below.'
    ).trim(),
    critics: normalizedCritics,
    clampedPinCount,
  };
}

/* ==========================================================================
 * Direct Gemini REST Transport & Client-Side Image Compression
 * ========================================================================== */

async function callGeminiDirect({
  apiKey,
  model = DEFAULT_MODEL,
  systemInstruction = '',
  contents = [],
  generationConfig = {},
  storageConfig = DEFAULT_DOMAIN_CONFIG,
  signal: externalSignal,
}) {
  const key = String(apiKey || '').trim();
  if (!key) {
    const err = new Error('No Gemini API key is connected.');
    err.code = 'NO_KEY';
    throw err;
  }

  const targetModel = String(model || DEFAULT_MODEL).trim();
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(targetModel)}:generateContent`;

  const genCfg = { ...generationConfig };
  if (/gemini-2\.5/i.test(targetModel) && genCfg.thinkingConfig === undefined) {
    genCfg.thinkingConfig = { thinkingBudget: 0 };
  }

  const body = { contents, generationConfig: genCfg };
  if (systemInstruction && String(systemInstruction).trim()) {
    body.systemInstruction = { parts: [{ text: String(systemInstruction).trim() }] };
  }

  incrementSessionCallCount(storageConfig);

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const onExternalAbort = () => controller?.abort();
  if (externalSignal && controller) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify(body),
      signal: controller ? controller.signal : undefined,
    });
  } catch (networkErr) {
    const err = new Error(
      networkErr?.name === 'AbortError'
        ? 'Request timed out while contacting Google Gemini. You can retry or switch to the full-credit Reference Fallback below.'
        : 'Could not reach Google Gemini from this browser. Check your connection or continue with the full-credit Reference Fallback below.'
    );
    err.code = 'NETWORK';
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }

  let data = null;
  try {
    data = await res.json();
  } catch (err) {
    reportDiagnostic('GEMINI_JSON_PARSE_ERR', 'byok-gemini-kit', err);
    data = null;
  }

  if (!res.ok) {
    const apiMsg = String(data?.error?.message || res.statusText || 'Request failed');
    const isAuth = res.status === 401 || res.status === 403
      || (res.status === 400 && /api[\s_-]?key|invalid.*key|permission/i.test(apiMsg));

    if (isAuth) {
      const err = new Error(
        `Your Gemini API key was rejected (HTTP ${res.status}). Open AI Pass to verify or replace it, or switch to the full-credit Reference Fallback.`
      );
      err.code = 'AUTH';
      err.status = res.status;
      throw err;
    }
    if (res.status === 429) {
      const err = new Error(
        'Google AI Studio rate limit or quota reached (HTTP 429). Wait a moment before retrying, or switch to the full-credit Reference Fallback.'
      );
      err.code = 'RATE_LIMIT';
      err.status = 429;
      throw err;
    }
    const err = new Error(
      `Gemini returned HTTP ${res.status}: ${apiMsg}. You can retry or switch to the full-credit Reference Fallback.`
    );
    err.code = 'HTTP';
    err.status = res.status;
    throw err;
  }

  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
  if (!text) {
    const blockReason = data?.promptFeedback?.blockReason || candidate?.finishReason || 'EMPTY';
    const err = new Error(`Gemini returned an empty response (${blockReason}). Try rephrasing or use the full-credit Reference Fallback.`);
    err.code = 'EMPTY';
    throw err;
  }
  return { text, raw: data };
}

/**
 * Downscale any image URL, data URL, Blob, or Image/Canvas element client-side to JPEG base64 (<= 1024 px).
 *
 * @param {string|Blob|HTMLImageElement|HTMLCanvasElement} imageSrcOrDataUrl
 * @param {number} [maxEdge=1024]
 * @param {number} [quality=0.82]
 * @param {Object} [ctx={}]
 * @returns {Promise<string>} Pure JPEG base64 payload
 */
export async function downscaleImageToJpegBase64(imageSrcOrDataUrl, maxEdge = 1024, quality = 0.82, ctx = {}) {
  if (!imageSrcOrDataUrl) throw new Error('No image provided for downscaling.');
  if (typeof document === 'undefined') throw new Error('Client-side canvas downscaling requires a browser environment.');

  const safeMaxEdge = clamp(Math.round(Number(maxEdge) || 1024), 128, 1024);
  const safeQuality = clamp(Number(quality) || 0.82, 0.3, 0.95);

  let sourceEl = null;
  let revokeUrl = null;

  try {
    if (typeof HTMLCanvasElement !== 'undefined' && imageSrcOrDataUrl instanceof HTMLCanvasElement) {
      sourceEl = imageSrcOrDataUrl;
    } else if (typeof HTMLImageElement !== 'undefined' && imageSrcOrDataUrl instanceof HTMLImageElement && imageSrcOrDataUrl.complete && imageSrcOrDataUrl.naturalWidth > 0) {
      sourceEl = imageSrcOrDataUrl;
    } else {
      let srcUrl = '';
      if (typeof Blob !== 'undefined' && imageSrcOrDataUrl instanceof Blob) {
        srcUrl = URL.createObjectURL(imageSrcOrDataUrl);
        revokeUrl = srcUrl;
      } else {
        srcUrl = resolveAssetUrl(imageSrcOrDataUrl, ctx);
      }
      sourceEl = await new Promise((resolve, reject) => {
        const img = new Image();
        if (!srcUrl.startsWith('data:') && !srcUrl.startsWith('blob:')) {
          img.crossOrigin = 'anonymous';
        }
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not load image for client-side resizing.'));
        img.src = srcUrl;
      });
    }

    const natW = sourceEl.naturalWidth || sourceEl.width || 0;
    const natH = sourceEl.naturalHeight || sourceEl.height || 0;
    if (!natW || !natH) throw new Error('Loaded image has zero dimensions.');

    const scale = Math.min(1, safeMaxEdge / Math.max(natW, natH));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const c2d = canvas.getContext('2d');
    if (!c2d) throw new Error('Canvas 2D context unavailable for image compression.');

    c2d.fillStyle = '#111110';
    c2d.fillRect(0, 0, targetW, targetH);
    c2d.imageSmoothingEnabled = true;
    c2d.imageSmoothingQuality = 'high';
    c2d.drawImage(sourceEl, 0, 0, targetW, targetH);

    let dataUrl;
    try {
      dataUrl = canvas.toDataURL('image/jpeg', safeQuality);
    } catch (taintErr) {
      reportDiagnostic('CANVAS_CORS_TAINT', 'downscaleImageToJpegBase64', taintErr, ctx);
      throw new Error('Cross-origin security prevented compressing this remote image. Upload a local file or use a same-origin plate.');
    }

    const commaIdx = dataUrl.indexOf(',');
    return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  } finally {
    if (revokeUrl) {
      URL.revokeObjectURL(revokeUrl);
    }
  }
}

/* ==========================================================================
 * Scoped `@layer ls.kit` Styles
 * ========================================================================== */

function ensureByokStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
@layer ls.kit {
  .ls-ix-ai-shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    max-height: 100%;
    min-height: 0;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    overflow: hidden;
  }
  .ls-ix-ai-head {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 14px;
    padding: 8px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-ai-plate-no {
    display: block;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-ai-title {
    margin: 1px 0 0;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 16px;
    font-weight: 720;
    line-height: 1.22;
  }
  .ls-ix-ai-status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-ai-prompt {
    flex: 0 0 auto;
    padding: 8px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    font-size: 13.5px;
    line-height: 1.42;
    color: var(--ls-ink-paper-2, #524E46);
  }
  .ls-ix-ai-banner {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    padding: 7px 16px;
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-plate, #F4EFE4);
    font-size: 12.5px;
  }
  .ls-ix-ai-grid {
    flex: 1 1 0;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.04fr) minmax(0, 1.2fr);
    grid-template-rows: minmax(0, 1fr);
    align-items: stretch;
    overflow: hidden;
  }
  @media (max-width: 860px) {
    .ls-ix-ai-grid {
      grid-template-columns: 1fr;
      grid-template-rows: auto minmax(0, 1fr);
    }
  }
  .ls-ix-ai-plate {
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 12px 14px;
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-ai-print-wrap {
    position: relative;
    flex: 0 1 auto;
    min-height: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    max-width: 100%;
    max-height: 100%;
    line-height: 0;
    border: 1px solid rgba(236, 230, 218, 0.24);
    background: var(--ls-surface-stage, #111110);
  }
  .ls-ix-ai-print-img {
    display: block;
    max-width: 100%;
    max-height: min(360px, 46vh);
    width: auto;
    height: auto;
    object-fit: contain;
  }
  .ls-ix-ai-pin-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .ls-ix-ai-pin {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2px solid var(--ls-surface-stage, #111110);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    pointer-events: auto;
    padding: 0;
    transition: transform 0.14s ease;
  }
  .ls-ix-ai-pin.is-secondary { background: var(--ls-accent-secondary, #1E63B0); color: var(--ls-surface-paper, #F6F6F3); }
  .ls-ix-ai-pin.is-highlight { background: var(--ls-accent-highlight, #E4A545); color: var(--ls-surface-stage, #111110); }
  .ls-ix-ai-pin.is-primary { background: var(--ls-accent-primary, #C41E25); color: var(--ls-surface-paper, #F6F6F3); }
  .ls-ix-ai-pin.is-ink { background: var(--ls-ink-paper, #191816); color: var(--ls-accent-highlight, #E4A545); }
  .ls-ix-ai-pin:hover,
  .ls-ix-ai-pin:focus-visible {
    transform: translate(-50%, -50%) scale(1.12);
    outline: 2px solid var(--ls-accent-highlight, #E4A545);
    outline-offset: 2px;
  }
  .ls-ix-ai-pin.is-selected {
    transform: translate(-50%, -50%) scale(1.18);
    box-shadow: 0 0 0 2px var(--ls-surface-plate, #F4EFE4), 0 0 0 4px var(--ls-surface-stage, #111110);
    z-index: 4;
  }
  .ls-ix-ai-caption {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding-top: 8px;
    border-top: 1px solid rgba(236, 230, 218, 0.16);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-stage-muted, #B0A99C);
  }
  .ls-ix-ai-pin-callout {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-ai-empty {
    width: 100%;
    min-height: 240px;
    padding: 24px 18px;
    border: 1px dashed rgba(236, 230, 218, 0.32);
    border-radius: var(--ls-radius-sharp, 2px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 10px;
  }
  .ls-ix-ai-plate-controls {
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ls-ix-ai-plate-btn {
    appearance: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 36px;
    padding: 6px 12px;
    border: 1px solid rgba(236, 230, 218, 0.3);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-stage-hi, #1D1B18);
    color: var(--ls-ink-stage, #ECE6DA);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 660;
    cursor: pointer;
  }
  .ls-ix-ai-plate-btn:hover { border-color: var(--ls-accent-highlight, #E4A545); }
  .ls-ix-ai-columns {
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 14px;
    background: var(--ls-surface-paper, #F6F6F3);
  }
  .ls-ix-ai-mode-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ls-ix-ai-chips {
    display: inline-flex;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    overflow: hidden;
  }
  .ls-ix-ai-chip {
    appearance: none;
    min-height: 32px;
    padding: 4px 11px;
    border: 0;
    border-right: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 660;
    cursor: pointer;
  }
  .ls-ix-ai-chip:last-child { border-right: 0; }
  .ls-ix-ai-chip[aria-pressed="true"] {
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-ai-mode-note {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-ai-overall {
    padding: 6px 0 8px;
    border-top: 2px solid var(--ls-ink-paper, #191816);
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-ai-overall-label {
    display: inline;
    margin-right: 6px;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 740;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-ai-overall p { margin: 0; font-size: 13px; line-height: 1.42; }
  .ls-ix-ai-feed { display: flex; flex-direction: column; gap: 6px; }
  .ls-ix-ai-card {
    padding: 7px 10px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    cursor: pointer;
  }
  .ls-ix-ai-card.is-selected {
    border-color: var(--ls-ink-paper, #191816);
    background: var(--ls-surface-plate, #F4EFE4);
  }
  .ls-ix-ai-card p { margin: 4px 0 0; font-size: 12.5px; line-height: 1.4; }
  .ls-ix-ai-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ls-ix-ai-badge {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13.5px;
    font-weight: 720;
  }
  .ls-ix-ai-monogram {
    width: 26px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--ls-radius-sharp, 2px);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-ai-card[data-critic-tone="secondary"] .ls-ix-ai-monogram { background: var(--ls-accent-secondary, #1E63B0); color: var(--ls-surface-paper, #F6F6F3); }
  .ls-ix-ai-card[data-critic-tone="highlight"] .ls-ix-ai-monogram { background: var(--ls-accent-highlight, #E4A545); color: var(--ls-surface-stage, #111110); }
  .ls-ix-ai-card[data-critic-tone="primary"] .ls-ix-ai-monogram { background: var(--ls-accent-primary, #C41E25); color: var(--ls-surface-paper, #F6F6F3); }
  .ls-ix-ai-lens {
    display: block;
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 12px;
    font-weight: 400;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-ai-pin-jump {
    appearance: none;
    flex: none;
    white-space: nowrap;
    min-height: 32px;
    padding: 4px 10px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-plate, #F4EFE4);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }
  .ls-ix-ai-pin-jump[aria-pressed="true"] {
    border-color: var(--ls-surface-stage, #111110);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-ai-field-key {
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12px;
    font-weight: 740;
    margin-right: 4px;
  }
  .ls-ix-ai-audit {
    padding: 8px 0 6px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    display: flex;
    flex-direction: column;
  }
  .ls-ix-ai-audit-title {
    margin: 0 0 4px;
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    font-weight: 760;
  }
  .ls-ix-ai-audit-item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 5px 4px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    cursor: pointer;
    font-size: 12.5px;
    line-height: 1.38;
  }
  .ls-ix-ai-audit-item:has(input:checked) {
    background: rgba(31, 94, 50, 0.08);
  }
  .ls-ix-ai-audit-item input {
    margin-top: 3px;
    width: 16px;
    height: 16px;
    flex: none;
    accent-color: var(--ls-semantic-ok-paper, #1F5E32);
  }
  .ls-ix-ai-stages {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
    border-top: 1px solid rgba(236, 230, 218, 0.18);
    border-bottom: 1px solid rgba(236, 230, 218, 0.18);
  }
  .ls-ix-ai-stage-cell {
    padding: 8px 10px;
    border-right: 1px solid rgba(236, 230, 218, 0.14);
    color: var(--ls-ink-stage-muted, #B0A99C);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12px;
  }
  .ls-ix-ai-stage-cell:last-child { border-right: 0; }
  .ls-ix-ai-stage-cell.is-current {
    color: var(--ls-accent-highlight, #E4A545);
    box-shadow: inset 0 -2px 0 var(--ls-accent-highlight, #E4A545);
  }
  .ls-ix-ai-stage-cell.is-done {
    color: var(--ls-semantic-ok-stage, #7BD389);
    box-shadow: inset 0 -2px 0 var(--ls-semantic-ok-stage, #7BD389);
  }
  .ls-ix-ai-stage-no {
    display: block;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-weight: 700;
  }
  .ls-ix-ai-transcript {
    max-height: 320px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 6px 0;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-bottom: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-ai-turn {
    padding: 8px 10px;
    border-left: 1px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-ai-turn.is-student {
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-ai-turn-speaker {
    display: block;
    margin-bottom: 4px;
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    font-weight: 700;
    color: var(--ls-diagram-vellum-accent, #8C4A06);
  }
  .ls-ix-ai-turn-body {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .ls-ix-ai-leap-note {
    display: inline-block;
    margin-left: 8px;
    color: var(--ls-semantic-no-paper, #A12328);
  }
  .ls-ix-ai-textarea,
  .ls-ix-ai-input {
    width: 100%;
    box-sizing: border-box;
    padding: 8px 10px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 14px;
  }
  .ls-ix-ai-feedback {
    flex: 0 0 auto;
    padding: 8px 16px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
    font-size: 13px;
    line-height: 1.42;
  }
  .ls-ix-ai-feedback.is-warn {
    border-top-color: var(--ls-semantic-no-paper, #A12328);
  }
  .ls-ix-ai-rack {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 8px 16px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    background: var(--ls-surface-paper-2, #EAEAE5);
  }
  .ls-ix-ai-rack-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .ls-ix-ai-btn {
    appearance: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 36px;
    padding: 6px 14px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-control, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    color: var(--ls-ink-paper, #191816);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 13px;
    font-weight: 660;
    cursor: pointer;
  }
  .ls-ix-ai-btn.is-primary {
    border-color: var(--ls-surface-stage, #111110);
    background: var(--ls-surface-stage, #111110);
    color: var(--ls-ink-stage, #ECE6DA);
  }
  .ls-ix-ai-btn:disabled { opacity: 0.42; cursor: not-allowed; }
  .ls-ix-ai-btn:focus-visible { outline: 2px solid var(--ls-accent-highlight, #E4A545); outline-offset: 2px; }
  .ls-ix-ai-foot-stat {
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-2, #524E46);
    font-variant-numeric: tabular-nums;
  }
  /* BYOK AI Pass Modal */
  .ls-ix-ai-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 9999;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(17, 17, 16, 0.72);
  }
  .ls-ix-ai-modal {
    width: 100%;
    max-width: 560px;
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-plate, #F4EFE4);
    color: var(--ls-ink-paper, #191816);
    box-shadow: 0 28px 68px rgba(17, 17, 16, 0.52);
  }
  .ls-ix-ai-modal-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 10px;
    border-bottom: 2px solid var(--ls-ink-rule, #D2D2CC);
  }
  .ls-ix-ai-radios {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .ls-ix-ai-radio {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--ls-ink-rule, #D2D2CC);
    border-radius: var(--ls-radius-sharp, 2px);
    background: var(--ls-surface-paper, #F6F6F3);
    font-family: var(--ls-font-display, "Archivo", system-ui, sans-serif);
    font-size: 12.5px;
    cursor: pointer;
  }
  .ls-ix-ai-radio small {
    display: block;
    font-family: var(--ls-font-body, "Literata", Georgia, serif);
    font-size: 12px;
    color: var(--ls-ink-paper-3, #645E55);
  }
  .ls-ix-ai-input-row { display: flex; gap: 8px; }
  .ls-ix-ai-meta-strip {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 6px 14px;
    padding-top: 10px;
    border-top: 1px solid var(--ls-ink-rule, #D2D2CC);
    font-family: var(--ls-font-mono, ui-monospace, "SF Mono", Menlo, monospace);
    font-size: 12px;
    color: var(--ls-ink-paper-2, #524E46);
  }
  @media (max-width: 600px) {
    .ls-ix-ai-radios { grid-template-columns: 1fr; }
    .ls-ix-ai-btn,
    .ls-ix-ai-plate-btn,
    .ls-ix-ai-pin-jump { min-height: 44px; }
  }
}
`;
  document.head.appendChild(style);
}

/* ==========================================================================
 * BYOK AI Pass Modal
 * ========================================================================== */

/**
 * Open the BYOK AI Pass modal for connecting, verifying, or clearing a learner's Gemini API key.
 *
 * @param {{ config?: Object, storagePrefix?: string, displayName?: string, onChange?: Function, signal?: AbortSignal }} [options={}]
 * @returns {{ el: HTMLElement|null, close: () => void }}
 */
export function openAiPassModal(options = {}) {
  if (typeof document === 'undefined') return { el: null, close: () => {} };
  ensureByokStyles();

  const storageCfg = options.config || options.storagePrefix || DEFAULT_DOMAIN_CONFIG;
  const displayName = String(options.displayName || options.config?.displayName || DEFAULT_DOMAIN_CONFIG.displayName);
  const onChange = typeof options.onChange === 'function' ? options.onChange : null;

  document.querySelectorAll('.ls-ix-ai-modal-backdrop[data-ls-ai-pass-modal]').forEach((n) => n.remove());

  const modalAc = new AbortController();
  const { signal } = modalAc;
  if (options.signal) {
    if (options.signal.aborted) return { el: null, close: () => {} };
    options.signal.addEventListener('abort', () => close(), { once: true, signal });
  }

  const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const existingKey = getStoredGeminiKey(storageCfg);
  const existingScope = getStoredGeminiKeyScope(storageCfg);
  const initialScope = existingScope === 'local' ? 'local' : 'session';
  const titleId = `ls-ai-pass-title-${Math.random().toString(36).slice(2, 8)}`;

  const backdrop = document.createElement('div');
  backdrop.className = 'ls-ix-ai-modal-backdrop';
  backdrop.dataset.lsAiPassModal = '1';

  backdrop.innerHTML = `
    <div class="ls-ix-ai-modal" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <div class="ls-ix-ai-modal-head">
        <div>
          <h2 class="ls-ix-ai-title" id="${titleId}">BYOK AI Pass</h2>
        </div>
        <button type="button" class="ls-ix-ai-btn" data-pass-close aria-label="Close AI Pass">&times;</button>
      </div>

      <p style="margin:0;font-size:14px;line-height:1.5;">
        Runs directly from your browser using your own free Google AI Studio key — ${esc(displayName)} never sends or stores your key on any server.
      </p>
      <p style="margin:0;font-size:13px;line-height:1.45;">
        Optional enrichment only: every activity awards 100% full credit without a key.
        <a href="${AI_STUDIO_KEY_URL}" target="_blank" rel="noopener noreferrer">Get a free key at Google AI Studio &#8599;</a>
      </p>

      <div>
        <label style="display:block;margin-bottom:5px;font-weight:700;font-size:12.5px;" for="ls-ai-pass-key-input">Google AI Studio API Key</label>
        <div class="ls-ix-ai-input-row">
          <input id="ls-ai-pass-key-input" type="password" class="ls-ix-ai-input" data-pass-input autocomplete="off" spellcheck="false" placeholder="AIza..." value="${esc(existingKey)}">
          <button type="button" class="ls-ix-ai-btn" data-pass-toggle aria-pressed="false">Show</button>
        </div>
      </div>

      <div>
        <span style="display:block;margin-bottom:5px;font-weight:700;font-size:12.5px;">Key Storage Scope</span>
        <div class="ls-ix-ai-radios" role="radiogroup" aria-label="Key storage preference">
          <label class="ls-ix-ai-radio">
            <input type="radio" name="ls-ai-pass-scope" value="local"${initialScope === 'local' ? ' checked' : ''}>
            <span><strong>Remember on this device</strong><small>Stored in localStorage until cleared</small></span>
          </label>
          <label class="ls-ix-ai-radio">
            <input type="radio" name="ls-ai-pass-scope" value="session"${initialScope === 'session' ? ' checked' : ''}>
            <span><strong>This session only</strong><small>Cleared when tab closes</small></span>
          </label>
        </div>
      </div>

      <div class="ls-ix-ai-rack-group">
        <button type="button" class="ls-ix-ai-btn is-primary" data-pass-save>Save Key</button>
        <button type="button" class="ls-ix-ai-btn" data-pass-verify>Verify Key</button>
        <button type="button" class="ls-ix-ai-btn" data-pass-clear${existingKey ? '' : ' disabled'}>Clear Key</button>
      </div>

      <div class="ls-ix-ai-feedback" data-pass-msg hidden aria-live="polite"></div>

      <div class="ls-ix-ai-meta-strip">
        <span>Session calls: <b data-pass-calls>${getSessionCallCount(storageCfg)}</b></span>
        <span>Model: <b>${DEFAULT_MODEL}</b></span>
        <span>Status: <b data-pass-status>${existingKey ? (existingScope === 'local' ? 'Saved on device' : 'Session active') : 'No key'}</b></span>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const inputEl = backdrop.querySelector('[data-pass-input]');
  const toggleBtn = backdrop.querySelector('[data-pass-toggle]');
  const saveBtn = backdrop.querySelector('[data-pass-save]');
  const verifyBtn = backdrop.querySelector('[data-pass-verify]');
  const clearBtn = backdrop.querySelector('[data-pass-clear]');
  const closeBtn = backdrop.querySelector('[data-pass-close]');
  const msgEl = backdrop.querySelector('[data-pass-msg]');
  const callsEl = backdrop.querySelector('[data-pass-calls]');
  const statusEl = backdrop.querySelector('[data-pass-status]');

  function getSelectedScope() {
    const checked = backdrop.querySelector('input[name="ls-ai-pass-scope"]:checked');
    return checked?.value === 'local' ? 'local' : 'session';
  }

  function setMsg(text, isWarn = false) {
    msgEl.hidden = !text;
    msgEl.className = `ls-ix-ai-feedback${isWarn ? ' is-warn' : ''}`;
    msgEl.textContent = text;
  }

  function refreshMeta() {
    const scope = getStoredGeminiKeyScope(storageCfg);
    const active = hasGeminiKey(storageCfg);
    callsEl.textContent = String(getSessionCallCount(storageCfg));
    statusEl.textContent = active ? (scope === 'local' ? 'Saved on device' : 'Session active') : 'No key';
    clearBtn.disabled = !active && !inputEl.value.trim();
  }

  function notifyChange() {
    refreshMeta();
    if (onChange) {
      try {
        onChange({
          hasKey: hasGeminiKey(storageCfg),
          scope: getStoredGeminiKeyScope(storageCfg),
          callCount: getSessionCallCount(storageCfg),
        });
      } catch (err) {
        reportDiagnostic('CALLBACK_ERR', 'openAiPassModal', err);
      }
    }
  }

  function close() {
    modalAc.abort();
    backdrop.remove();
    if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
  }

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); close(); }
  }, { signal });
  backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop) close(); }, { signal });
  closeBtn.addEventListener('click', close, { signal });

  toggleBtn.addEventListener('click', () => {
    const showing = inputEl.type === 'text';
    inputEl.type = showing ? 'password' : 'text';
    toggleBtn.textContent = showing ? 'Show' : 'Hide';
    toggleBtn.setAttribute('aria-pressed', String(!showing));
  }, { signal });

  inputEl.addEventListener('input', () => {
    clearBtn.disabled = !hasGeminiKey(storageCfg) && !inputEl.value.trim();
  }, { signal });

  saveBtn.addEventListener('click', () => {
    const val = inputEl.value.trim();
    if (!val) {
      setMsg('Paste your Google AI Studio key first, or click Clear Key to remove an existing key.', true);
      inputEl.focus();
      return;
    }
    const scope = getSelectedScope();
    setStoredGeminiKey(val, scope, storageCfg);
    setMsg(
      scope === 'local'
        ? 'Key saved locally on this device. Activities will call Google Gemini directly from your browser.'
        : 'Key saved for this browser session only. It will clear automatically when you close the tab.',
      false
    );
    notifyChange();
  }, { signal });

  verifyBtn.addEventListener('click', async () => {
    const candidateKey = inputEl.value.trim() || getStoredGeminiKey(storageCfg);
    if (!candidateKey) {
      setMsg('Enter a Google AI Studio key before verifying.', true);
      inputEl.focus();
      return;
    }
    verifyBtn.disabled = true;
    verifyBtn.textContent = 'Verifying…';
    setMsg(`Running a lightweight verification ping against ${DEFAULT_MODEL}…`, false);

    try {
      await callGeminiDirect({
        apiKey: candidateKey,
        model: DEFAULT_MODEL,
        contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }],
        generationConfig: { maxOutputTokens: 5, temperature: 0 },
        storageConfig: storageCfg,
        signal,
      });
      setMsg(`Verified: Google AI Studio accepted this key on ${DEFAULT_MODEL}. Click Save Key if you have not saved it yet.`, false);
    } catch (err) {
      setMsg(err?.message || 'Verification failed.', true);
    } finally {
      verifyBtn.disabled = false;
      verifyBtn.textContent = 'Verify Key';
      refreshMeta();
    }
  }, { signal });

  clearBtn.addEventListener('click', () => {
    clearStoredGeminiKey(storageCfg);
    inputEl.value = '';
    setMsg('Stored Gemini key cleared. All lessons remain 100% completable in Reference Fallback mode.', false);
    notifyChange();
  }, { signal });

  if (typeof inputEl.focus === 'function') inputEl.focus();

  return { el: backdrop, close };
}

/* ==========================================================================
 * LS-I9a · Virtual Multi-Voice Critique Panel
 * ========================================================================== */

function buildDefaultFallbackCritique(criticSpecs) {
  const presets = {
    structure: {
      observation: 'Primary elements establish a clear focal hierarchy near the center, while secondary perimeter details compete for attention along the outer edge.',
      tension: 'Adding supporting detail near the border improves completeness but weakens figure-ground clarity.',
      nextMove: 'Simplify or crop one competing edge element and compare the resulting visual hierarchy side by side.',
      pin: { x: 74, y: 26, label: 'Perimeter hierarchy & boundary check' },
    },
    method: {
      observation: 'Core structural cues remain legible across the central band, while lower-contrast details drop near the threshold of readability.',
      tension: 'Pushing overall contrast higher risks losing subtle intermediate gradations.',
      nextMove: 'Check critical alignment and calibration markers locally before making global adjustments.',
      pin: { x: 30, y: 66, label: 'Local precision & threshold check' },
    },
    clarity: {
      observation: 'The central argument registers immediately, yet secondary annotations or background cues partially divide the viewer’s eye.',
      tension: 'Stripping too much context reduces technical rigor, while leaving clutter blurs the main takeaway.',
      nextMove: 'Identify the single most informative feature and remove one non-essential distraction competing with it.',
      pin: { x: 48, y: 44, label: 'Primary focus & signal clarity' },
    },
  };

  return {
    overallRead: 'Inspect this deterministic Reference Critique alongside each numbered coordinate pin on the plate, then complete the three self-audit checks below for 100% full credit.',
    critics: criticSpecs.map((c, idx) => {
      const p = presets[c.id] || {
        observation: 'Inspect this region carefully for structural hierarchy, technical accuracy, and boundary discipline.',
        tension: 'Every iteration balances completeness of evidence against clarity of communication.',
        nextMove: 'Test one deliberate adjustment and compare both versions side by side.',
        pin: { x: clampPinCoord(26 + idx * 24).value, y: clampPinCoord(32 + (idx % 2) * 28).value, label: `${c.name} check` },
      };
      return { id: c.id, ...p };
    }),
    selfAudit: [
      { id: 'boundaries', label: 'Boundary & Layout Discipline: Checked all margins and transitions for unintended cutoffs or clutter.' },
      { id: 'evidence', label: 'Evidence & Precision: Verified key features and intermediate values remain legible without distortion.' },
      { id: 'revision', label: 'Next Iteration Move: Identified one concrete, testable adjustment to compare against this baseline.' },
    ],
  };
}

function formatSubmissionMeta(meta) {
  if (!meta || typeof meta !== 'object') return '';
  const parts = [];
  for (const [k, v] of Object.entries(meta)) {
    if (v != null && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) {
      parts.push(`${k}: ${v}`);
    }
    if (parts.length >= 5) break;
  }
  return parts.join(' · ');
}

/**
 * LS-I9: Mount a Virtual Multi-Voice Critique Panel with `[4, 96]%` pins and mandatory 100%-credit deterministic fallback.
 *
 * @param {HTMLElement} container
 * @param {Object} [cfg]
 * @param {Object} [ctx]
 * @returns {{ el: HTMLElement, setSubmission: Function, refreshKeyState: Function, getState: () => Object, destroy: () => void } | null}
 */
export function mountVirtualCrit(container, cfg = {}, ctx = {}) {
  if (!container) return null;
  ensureByokStyles();
  if (typeof container._lsIxCleanup === 'function') {
    container._lsIxCleanup();
  }

  const ac = new AbortController();
  const { signal } = ac;
  if (ctx?.signal) {
    if (ctx.signal.aborted) return null;
    ctx.signal.addEventListener('abort', () => destroy(), { once: true, signal });
  }

  const storageCfg = ctx?.config || cfg.config || cfg.storagePrefix || DEFAULT_DOMAIN_CONFIG;
  const plateNo = cfg.plateNo || 'LS-I9 · CRITIQUE PANEL';
  const title = cfg.title || 'Virtual Multi-Voice Critique Panel';
  const prompt = cfg.prompt
    || 'Inspect grounded multi-voice feedback with clickable coordinate pins, or upload your own study plate for live BYOK review.';
  const allowUpload = cfg.allowUpload !== false;
  const maxCritRounds = clamp(Number(cfg.maxCritRounds) || MAX_CRIT_ROUNDS_HARD_CAP, 1, MAX_CRIT_ROUNDS_HARD_CAP);
  const model = cfg.model || DEFAULT_MODEL;

  const promptSpec = buildStructuredCritiquePrompt({
    critics: Array.isArray(cfg.critics) && cfg.critics.length
      ? cfg.critics
      : (Array.isArray(cfg.fallbackCritique?.critics) && cfg.fallbackCritique.critics.length
        ? cfg.fallbackCritique.critics
        : ['structure', 'method', 'clarity']),
    rubricContext: cfg.rubricContext,
    systemInstruction: cfg.systemInstruction,
    domain: cfg.domain || ctx?.config?.domain,
    artifactType: cfg.artifactType,
    brief: prompt,
  });
  const criticSpecs = promptSpec.critics;

  const fallbackBase = buildDefaultFallbackCritique(criticSpecs);
  const fallbackCritique = {
    overallRead: cfg.fallbackCritique?.overallRead || fallbackBase.overallRead,
    critics: (
      Array.isArray(cfg.fallbackCritique?.critics) && cfg.fallbackCritique.critics.length
        ? cfg.fallbackCritique.critics
        : fallbackBase.critics
    ).map((c, idx) => {
      const spec = criticSpecs[idx] || resolveCriticSpec(c.id || idx, idx);
      return {
        id: spec.id,
        observation: String(c.observation || ''),
        tension: String(c.tension || ''),
        nextMove: String(c.nextMove || ''),
        pin: {
          x: clampPinCoord(c.pin?.x, 26 + idx * 24).value,
          y: clampPinCoord(c.pin?.y, 32 + (idx % 2) * 28).value,
          label: String(c.pin?.label || `${spec.name} pin`),
        },
      };
    }),
    selfAudit: (
      Array.isArray(cfg.fallbackCritique?.selfAudit) && cfg.fallbackCritique.selfAudit.length
        ? cfg.fallbackCritique.selfAudit
        : fallbackBase.selfAudit
    ).map((item, idx) => (
      typeof item === 'string'
        ? { id: `audit-${idx + 1}`, label: item }
        : { id: String(item.id || `audit-${idx + 1}`), label: String(item.label || '') }
    )),
  };

  const initialImageSrc = cfg.imageSrc ? resolveAssetUrl(cfg.imageSrc, ctx) : '';
  const state = {
    viewMode: hasGeminiKey(storageCfg) ? 'live' : 'fallback',
    submissionSrc: initialImageSrc,
    submissionCaption: cfg.imageCaption || (initialImageSrc ? 'Reference Study Plate' : ''),
    submissionMeta: cfg.meta || null,
    isCustomSubmission: false,
    liveCritique: null,
    roundsUsed: 0,
    loading: false,
    errorMsg: '',
    selectedPinIdx: 0,
    auditChecked: new Set(),
    completed: false,
  };

  const fileInputId = `ls-i9-crit-upload-${Math.random().toString(36).slice(2, 8)}`;
  let renderAc = null;
  let rootEl = null;

  function getActiveCritique() {
    if (state.viewMode === 'live' && state.liveCritique) return state.liveCritique;
    if (state.viewMode === 'fallback') return fallbackCritique;
    return null;
  }

  function markComplete(mode) {
    if (state.completed) return;
    state.completed = true;
    if (typeof cfg.onComplete === 'function') {
      const detail = mode === 'live'
        ? `Live Critique Panel completed (Round ${state.roundsUsed}/${maxCritRounds})`
        : `Reference Critique & Self-Audit completed (${state.auditChecked.size}/${fallbackCritique.selfAudit.length})`;
      try {
        cfg.onComplete({
          mode,
          completed: true,
          ratio: 1,
          detail,
          roundsUsed: state.roundsUsed,
          auditChecks: [...state.auditChecked],
          critique: getActiveCritique(),
        });
      } catch (err) {
        reportDiagnostic('CALLBACK_ERR', 'mountVirtualCrit', err, ctx);
      }
    }
  }

  async function runLiveCritique() {
    if (state.loading) return;
    if (!hasGeminiKey(storageCfg)) {
      openAiPassModal({ config: storageCfg, onChange: () => refreshKeyState(), signal });
      return;
    }
    if (!state.submissionSrc) {
      state.errorMsg = 'Mount or upload a study plate before requesting a live panel critique.';
      render();
      return;
    }
    if (state.roundsUsed >= maxCritRounds) {
      state.errorMsg = `Per-activity cap reached (${maxCritRounds} / ${maxCritRounds} live rounds) to protect your API quota.`;
      render();
      return;
    }

    state.loading = true;
    state.errorMsg = '';
    state.viewMode = 'live';
    render();

    try {
      const jpegBase64 = await downscaleImageToJpegBase64(state.submissionSrc, 1024, 0.82, ctx);
      const metaSummary = formatSubmissionMeta(state.submissionMeta);
      const roundLabel = state.roundsUsed === 0 ? 'Round 1 initial critique' : 'Round 2 revision follow-up';
      const userPromptParts = [
        `Assignment brief: ${prompt}`,
        `Critique round: ${roundLabel} (${state.roundsUsed + 1} of ${maxCritRounds}).`,
        metaSummary ? `Submission metadata: ${metaSummary}` : '',
        'Inspect the attached plate carefully and return your structured JSON critique with grounded [4..96]% coordinate pins.',
      ].filter(Boolean);

      const res = await callGeminiDirect({
        apiKey: getStoredGeminiKey(storageCfg),
        model,
        systemInstruction: promptSpec.systemInstruction,
        contents: [
          {
            role: 'user',
            parts: [
              { text: userPromptParts.join('\n') },
              { inlineData: { mimeType: 'image/jpeg', data: jpegBase64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 1200,
          responseMimeType: 'application/json',
          responseSchema: promptSpec.responseSchema,
        },
        storageConfig: storageCfg,
        signal,
      });

      state.liveCritique = validateCritiqueResponse(res.text, criticSpecs);
      state.roundsUsed += 1;
      state.selectedPinIdx = 0;
      state.errorMsg = '';
      markComplete('live');
    } catch (err) {
      state.errorMsg = err?.message || 'Unable to complete live critique. Switch to the full-credit Reference Critique below.';
    } finally {
      state.loading = false;
      render();
    }
  }

  function handleFileSelected(file) {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      state.errorMsg = 'Please choose a JPEG, PNG, or WebP image file.';
      render();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.submissionSrc = String(reader.result || '');
      state.submissionCaption = `Uploaded Plate · ${file.name}`;
      state.submissionMeta = { file: file.name, sizeKB: Math.round(file.size / 1024) };
      state.isCustomSubmission = true;
      state.liveCritique = null;
      state.errorMsg = '';
      render();
    };
    reader.onerror = () => {
      state.errorMsg = 'Could not read the selected image file.';
      render();
    };
    reader.readAsDataURL(file);
  }

  function render() {
    if (renderAc) renderAc.abort();
    renderAc = new AbortController();
    const rSig = renderAc.signal;

    const keyReady = hasGeminiKey(storageCfg);
    const activeCrit = getActiveCritique();
    const pins = activeCrit?.critics || [];
    const safePinIdx = pins.length ? clamp(state.selectedPinIdx, 0, pins.length - 1) : -1;
    const selectedEntry = safePinIdx >= 0 ? pins[safePinIdx] : null;
    const selectedSpec = safePinIdx >= 0 ? (criticSpecs[safePinIdx] || resolveCriticSpec(selectedEntry?.id, safePinIdx)) : null;
    const metaText = formatSubmissionMeta(state.submissionMeta);

    container.innerHTML = `
      <section class="ls-ix-ai-shell" data-ls-ix="virtual-crit">
        <header class="ls-ix-ai-head">
          <div>
            <h3 class="ls-ix-ai-title">${esc(title || plateNo)}</h3>
          </div>
          <div class="ls-ix-ai-status">
            <span>${keyReady && state.viewMode === 'live' ? 'Live Gemini Panel' : 'Reference Critique'}</span>
            <span>&middot;</span>
            <span>Rounds ${state.roundsUsed}/${maxCritRounds}</span>
            ${keyReady ? `<button type="button" class="ls-ix-ai-btn" data-open-pass>AI Pass (Connected)</button>` : ''}
          </div>
        </header>

        <div class="ls-ix-ai-prompt">${esc(prompt)}</div>

        ${!keyReady ? `
          <div class="ls-ix-ai-banner">
            <span><strong>Deterministic Reference Critique</strong> active &mdash; 100% full credit without an API key.</span>
          </div>
        ` : ''}

        <div class="ls-ix-ai-grid">
          <div class="ls-ix-ai-plate">
            ${state.submissionSrc ? `
              <div class="ls-ix-ai-print-wrap">
                <img class="ls-ix-ai-print-img" src="${esc(state.submissionSrc)}" alt="${esc(cfg.imageAlt || state.submissionCaption || 'Mounted plate for critique')}">
                <div class="ls-ix-ai-pin-layer">
                  ${pins.map((c, idx) => {
                    const spec = criticSpecs[idx] || resolveCriticSpec(c.id, idx);
                    const isSel = idx === safePinIdx;
                    return `
                      <button type="button" class="ls-ix-ai-pin ${spec.pinClass}${isSel ? ' is-selected' : ''}"
                        style="left:${c.pin.x}%;top:${c.pin.y}%;" data-pin-idx="${idx}"
                        aria-pressed="${String(isSel)}"
                        aria-label="Pin ${idx + 1}: ${esc(spec.name)} — ${esc(c.pin.label)}"
                        title="Pin ${idx + 1}: ${esc(spec.name)} — ${esc(c.pin.label)}">${idx + 1}</button>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : `
              <div class="ls-ix-ai-empty">
                <span class="ls-ix-ai-plate-no">PLATE MOUNT EMPTY</span>
                <p style="margin:0;font-size:14px;max-width:34ch;">Upload a study plate or hand one in from a companion lab.</p>
                ${allowUpload ? `<label class="ls-ix-ai-plate-btn" for="${fileInputId}">Choose Image Plate</label>` : ''}
              </div>
            `}

            <div class="ls-ix-ai-caption">
              <span>${esc(state.submissionCaption || 'Mounted Plate')}${metaText ? ` · ${esc(metaText)}` : ''}</span>
              ${selectedEntry && selectedSpec
                ? `<span class="ls-ix-ai-pin-callout">Pin ${safePinIdx + 1} [${esc(selectedSpec.monogram)}] ${esc(selectedSpec.name)}: ${esc(selectedEntry.pin.label)}</span>`
                : `<span>${state.loading ? 'Compressing image (≤ 1024 px JPEG) and convening panel…' : 'Select any numbered pin on the plate to inspect its note.'}</span>`}
            </div>

            ${allowUpload ? `
              <div class="ls-ix-ai-plate-controls">
                <input id="${fileInputId}" type="file" accept="image/*" data-crit-file hidden>
                <label class="ls-ix-ai-plate-btn" for="${fileInputId}">Upload Plate</label>
                ${state.isCustomSubmission && initialImageSrc
                  ? `<button type="button" class="ls-ix-ai-plate-btn" data-restore-plate>Restore Reference Plate</button>`
                  : ''}
              </div>
            ` : ''}
          </div>

          <div class="ls-ix-ai-columns" data-ls-scroll-pane="1">
            ${keyReady ? `
              <div class="ls-ix-ai-mode-row">
                <div class="ls-ix-ai-chips" role="group" aria-label="Critique mode">
                  <button type="button" class="ls-ix-ai-chip" data-crit-mode="live" aria-pressed="${String(state.viewMode === 'live')}">Live AI Panel</button>
                  <button type="button" class="ls-ix-ai-chip" data-crit-mode="fallback" aria-pressed="${String(state.viewMode === 'fallback')}">Reference Critique</button>
                </div>
                <span class="ls-ix-ai-mode-note">${state.viewMode === 'live' ? `Direct browser call · ${model}` : 'Deterministic reference panel'}</span>
              </div>
            ` : ''}

            ${state.viewMode === 'live' && !state.liveCritique ? `
              <div class="ls-ix-ai-overall">
                <p><span class="ls-ix-ai-overall-label">Live Critique Panel Ready:</span>${state.loading
                  ? 'Reviewers are analyzing structure, execution, and clarity on your compressed plate…'
                  : `Your Gemini key is connected. Convene the panel below (up to ${maxCritRounds} rounds), or switch to the Reference Critique anytime.`}</p>
              </div>
            ` : ''}

            ${activeCrit ? `
              <div class="ls-ix-ai-overall">
                <p><span class="ls-ix-ai-overall-label">${state.viewMode === 'live' ? 'Live Panel Synthesis:' : 'Reference Critique:'}</span>${esc(activeCrit.overallRead)}</p>
              </div>
              <div class="ls-ix-ai-feed">
                ${activeCrit.critics.map((c, idx) => {
                  const spec = criticSpecs[idx] || resolveCriticSpec(c.id, idx);
                  const isSel = idx === safePinIdx;
                  return `
                    <article class="ls-ix-ai-card${isSel ? ' is-selected' : ''}" data-critic-id="${esc(spec.id)}" data-critic-tone="${esc(spec.tone)}" data-card-idx="${idx}" aria-expanded="${String(isSel)}">
                      <div class="ls-ix-ai-card-head">
                        <span class="ls-ix-ai-badge">
                          <span class="ls-ix-ai-monogram">${esc(spec.monogram)}</span>
                          <span>${esc(spec.name)}<span class="ls-ix-ai-lens">${esc(spec.lens)}</span></span>
                        </span>
                        <button type="button" class="ls-ix-ai-pin-jump" data-pin-idx="${idx}" aria-pressed="${String(isSel)}">Pin ${idx + 1}</button>
                      </div>
                      ${isSel ? `
                        <p><span class="ls-ix-ai-field-key">Observation:</span>${esc(c.observation)}</p>
                        <p><span class="ls-ix-ai-field-key">Tension:</span>${esc(c.tension)}</p>
                        <p><span class="ls-ix-ai-field-key">Next Move:</span>${esc(c.nextMove)}</p>
                      ` : ''}
                    </article>
                  `;
                }).join('')}
              </div>
            ` : ''}

            ${state.viewMode === 'fallback' ? `
              <div class="ls-ix-ai-audit" role="group" aria-label="Self-audit checklist">
                <h4 class="ls-ix-ai-audit-title">Self-Audit Checklist (${state.auditChecked.size}/${fallbackCritique.selfAudit.length} · 100% Full Credit)</h4>
                ${fallbackCritique.selfAudit.map((item) => `
                  <label class="ls-ix-ai-audit-item">
                    <input type="checkbox" data-audit-id="${esc(item.id)}"${state.auditChecked.has(item.id) ? ' checked' : ''}>
                    <span>${esc(item.label)}</span>
                  </label>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </div>

        ${state.errorMsg ? `
          <div class="ls-ix-ai-feedback is-warn" role="alert">
            <div>${esc(state.errorMsg)}</div>
            <div class="ls-ix-ai-rack-group" style="margin-top:8px;">
              <button type="button" class="ls-ix-ai-btn" data-open-pass>Open AI Pass</button>
              ${state.viewMode !== 'fallback' ? `<button type="button" class="ls-ix-ai-btn" data-crit-mode="fallback">Use Full-Credit Reference Critique</button>` : ''}
            </div>
          </div>
        ` : ''}

        ${state.completed && !state.errorMsg ? `
          <div class="ls-ix-ai-feedback" aria-live="polite">
            Full credit recorded (${state.viewMode === 'fallback' ? 'Deterministic Reference Critique & Self-Audit' : 'Live AI Critique Panel'}).
          </div>
        ` : ''}

        <footer class="ls-ix-ai-rack">
          <div class="ls-ix-ai-rack-group">
            ${keyReady ? `
              <button type="button" class="ls-ix-ai-btn is-primary" data-run-crit
                ${state.loading || state.roundsUsed >= maxCritRounds || !state.submissionSrc ? 'disabled' : ''}>
                ${state.loading
                  ? 'Convening Panel…'
                  : state.roundsUsed >= maxCritRounds
                    ? `Critique Cap Reached (${maxCritRounds}/${maxCritRounds})`
                    : state.roundsUsed === 0
                      ? 'Convene Live AI Critique Panel'
                      : `Run Follow-Up Critique (${state.roundsUsed + 1}/${maxCritRounds})`}
              </button>
            ` : `<button type="button" class="ls-ix-ai-btn" data-open-pass>Connect Gemini Key for Live AI Panel &#8594;</button>`}
          </div>
          <span class="ls-ix-ai-foot-stat">Session calls: <b>${getSessionCallCount(storageCfg)}</b></span>
        </footer>
      </section>
    `;

    rootEl = container.querySelector('[data-ls-ix="virtual-crit"]');

    rootEl.querySelectorAll('[data-open-pass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openAiPassModal({
          config: storageCfg,
          onChange: (ev) => {
            if (ev?.hasKey) state.viewMode = 'live';
            refreshKeyState();
          },
          signal,
        });
      }, { signal: rSig });
    });

    rootEl.querySelectorAll('[data-crit-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.dataset.critMode === 'live' && hasGeminiKey(storageCfg) ? 'live' : 'fallback';
        state.errorMsg = '';
        state.selectedPinIdx = 0;
        render();
      }, { signal: rSig });
    });

    rootEl.querySelectorAll('[data-pin-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number.parseInt(btn.dataset.pinIdx || '0', 10);
        if (Number.isFinite(idx)) {
          state.selectedPinIdx = idx;
          render();
        }
      }, { signal: rSig });
    });

    rootEl.querySelectorAll('[data-card-idx]').forEach((card) => {
      card.addEventListener('click', (ev) => {
        if (ev.target instanceof Element && ev.target.closest('button, input, label, a')) return;
        const idx = Number.parseInt(card.dataset.cardIdx || '0', 10);
        if (Number.isFinite(idx) && idx !== state.selectedPinIdx) {
          state.selectedPinIdx = idx;
          render();
        }
      }, { signal: rSig });
    });

    rootEl.querySelector('[data-crit-file]')?.addEventListener('change', (ev) => {
      const file = ev.target.files?.[0];
      if (file) handleFileSelected(file);
    }, { signal: rSig });

    rootEl.querySelector('[data-restore-plate]')?.addEventListener('click', () => {
      state.submissionSrc = initialImageSrc;
      state.submissionCaption = cfg.imageCaption || 'Reference Study Plate';
      state.submissionMeta = cfg.meta || null;
      state.isCustomSubmission = false;
      state.liveCritique = null;
      state.errorMsg = '';
      render();
    }, { signal: rSig });

    rootEl.querySelector('[data-run-crit]')?.addEventListener('click', runLiveCritique, { signal: rSig });

    rootEl.querySelectorAll('[data-audit-id]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.auditId;
        if (box.checked) state.auditChecked.add(id);
        else state.auditChecked.delete(id);
        if (fallbackCritique.selfAudit.every((item) => state.auditChecked.has(item.id))) {
          markComplete('fallback');
        }
        render();
      }, { signal: rSig });
    });
  }

  function setSubmission({ dataUrl, imageSrc, meta, settings, caption } = {}) {
    const nextSrc = dataUrl || (imageSrc ? resolveAssetUrl(imageSrc, ctx) : '');
    if (!nextSrc) return;
    state.submissionSrc = nextSrc;
    state.submissionMeta = meta || settings || null;
    state.submissionCaption = caption || 'Submitted Study Plate';
    state.isCustomSubmission = true;
    state.liveCritique = null;
    state.errorMsg = '';
    if (hasGeminiKey(storageCfg)) state.viewMode = 'live';
    render();
  }

  function refreshKeyState() {
    const keyReady = hasGeminiKey(storageCfg);
    if (!keyReady && state.viewMode === 'live') state.viewMode = 'fallback';
    else if (keyReady && state.viewMode === 'fallback' && state.auditChecked.size === 0 && !state.completed) state.viewMode = 'live';
    render();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener(GEMINI_STATE_EVENT, () => refreshKeyState(), { signal });
  }

  render();

  function destroy() {
    if (renderAc) renderAc.abort();
    ac.abort();
    if (container._lsIxCleanup === destroy) delete container._lsIxCleanup;
  }
  container._lsIxCleanup = destroy;

  return {
    el: rootEl,
    setSubmission,
    refreshKeyState,
    getState: () => ({
      viewMode: state.viewMode,
      roundsUsed: state.roundsUsed,
      completed: state.completed,
      selectedPinIdx: state.selectedPinIdx,
      auditChecked: [...state.auditChecked],
    }),
    destroy,
  };
}

/* ==========================================================================
 * LS-I9b · Socratic Mentor & Diagnostic Coach
 * ========================================================================== */

const DEFAULT_LEAP_TERMS = [
  'good', 'bad', 'great', 'nice', 'ugly', 'beautiful', 'amazing', 'boring', 'perfect', 'messy',
  'obviously', 'clearly', 'sad', 'happy', 'angry', 'dramatic', 'powerful', 'cool',
];

const DEFAULT_EVIDENCE_CUES = [
  'left', 'right', 'top', 'bottom', 'center', 'edge', 'boundary', 'slope', 'curve', 'ratio',
  'contrast', 'alignment', 'scale', 'gap', 'cluster', 'gradient', 'pattern', 'axis', 'label',
  'increase', 'decrease', 'shift', 'peak', 'baseline', 'step', 'layer', 'angle', 'distance',
];

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectLeapWords(text, trapWords = []) {
  const lower = String(text || '').toLowerCase();
  const terms = [...new Set([...DEFAULT_LEAP_TERMS, ...trapWords.map((w) => String(w || '').trim().toLowerCase()).filter(Boolean)])];
  const hits = [];
  for (const term of terms) {
    const re = term.includes(' ')
      ? new RegExp(escapeRegex(term), 'i')
      : new RegExp(`\\b${escapeRegex(term)}\\b`, 'i');
    if (re.test(lower)) hits.push(term);
  }
  return hits;
}

function countEvidenceCues(text, extraCues = []) {
  const lower = String(text || '').toLowerCase();
  const cues = [...new Set([...DEFAULT_EVIDENCE_CUES, ...extraCues.map((w) => String(w || '').trim().toLowerCase()).filter(Boolean)])];
  let n = 0;
  for (const cue of cues) {
    if (new RegExp(`\\b${escapeRegex(cue)}s?\\b`, 'i').test(lower)) n += 1;
  }
  return n;
}

function getDefaultMentorStages(mode) {
  if (mode === 'diagnostic-triage') {
    return [
      {
        id: 'symptoms',
        label: 'Symptoms',
        opening: 'Before proposing a root cause, name two directly observable symptoms or boundary anomalies in the evidence.',
      },
      {
        id: 'isolate',
        label: 'Isolate Cause',
        opening: 'Which specific subsystem or mechanism explains those symptoms, and what rules out the main competing hypothesis?',
      },
      {
        id: 'verify',
        label: 'Verify Test',
        opening: 'Prescribe one concrete, repeatable verification test that confirms your diagnosis before committing to a fix.',
      },
    ];
  }
  if (mode === 'work-debrief') {
    return [
      {
        id: 'intent',
        label: 'Intent & Setup',
        opening: 'State your primary goal and the key constraint or setup decision you chose before producing this artifact.',
      },
      {
        id: 'audit',
        label: 'Evidence Audit',
        opening: 'Point to one observable weakness or ambiguity in the finished artifact that works against your goal.',
      },
      {
        id: 'next-step',
        label: 'Next Iteration',
        opening: 'Commit to one concrete, measurable change for your next iteration and state what outcome will prove it worked.',
      },
    ];
  }
  return [
    {
      id: 'observe',
      label: 'Observe',
      opening: 'Stage 1 (Observe): List only what is directly observable in the study plate — structure, proportions, boundaries, and concrete features. Hold off on judgments.',
    },
    {
      id: 'analyze',
      label: 'Analyze',
      opening: 'Stage 2 (Analyze): Connecting strictly to the observable facts you just named, what relationship or tension do they establish?',
    },
    {
      id: 'evaluate',
      label: 'Evaluate',
      opening: 'Stage 3 (Evaluate): Make a disciplined critical judgment. What is the single strongest decision here, and what trade-off does it accept?',
    },
  ];
}

function buildSocraticSystemInstruction(stages, maxTurns, customInstruction = '', domain = 'instructional studio') {
  const stageList = stages.map((s, i) => `${i + 1}. ${s.label}: ${s.opening}`).join('\n');
  return [
    `You are a disciplined ${domain} Socratic mentor guiding a learner through structured analytical dialogue.`,
    `DIALOGUE STAGES:\n${stageList}`,
    'STRICT MENTORING RULES (R-AI-05):',
    '1. ZERO SYCOPHANCY: Never open with generic praise ("Great job!", "Excellent!", "Love that!", "Spot on!"). Engage directly with the substance of the learner’s reasoning.',
    '2. TRUE SOCRATIC RESTRAINT: Write 2–3 tight sentences maximum. Never lecture or hand over the full answer; ask ONE sharp follow-up question that advances reasoning.',
    '3. HONEST OFF-TOPIC / BLANK CHECK: If the learner’s message is blank, vague, or ignores the evidence, say so calmly and direct their attention to one concrete feature.',
    `4. TURN DISCIPLINE: The session is capped at ${maxTurns} learner turns. On the final turn, deliver a concise 2-sentence synthesis and one concrete next move with no open question.`,
    customInstruction ? `ADDITIONAL INSTRUCTION:\n${String(customInstruction).trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function evaluateDeterministicMentorTurn({ stageIdx, stages, input, leapWarnedInStage, extraTrapWords = [] }) {
  const text = String(input || '').trim();
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const stage = stages[Math.min(stageIdx, stages.length - 1)] || {};

  if (wordCount < 4) {
    return {
      advance: false,
      flaggedLeaps: [],
      reply: 'Provide concrete evidence to work with — at least one complete sentence naming specific observable details.',
    };
  }

  if (stageIdx === 0) {
    const leaps = detectLeapWords(text, [...extraTrapWords, ...(stage.trapWords || [])]);
    if (leaps.length > 0 && !leapWarnedInStage) {
      const quoted = leaps.slice(0, 3).map((w) => `"${w}"`).join(', ');
      return {
        advance: false,
        flaggedLeaps: leaps.slice(0, 4),
        reply: `Hold on — ${quoted} ${leaps.length === 1 ? 'is an evaluative leap' : 'are evaluative leaps'}, not direct evidence. Strip out the judgment word and name what is literally observable.`,
      };
    }
    const cues = countEvidenceCues(text, stage.checkWords || []);
    if (cues < 1 && wordCount < 8 && !leapWarnedInStage) {
      return {
        advance: false,
        flaggedLeaps: [],
        reply: 'Look closer at the concrete evidence before moving on: cite at least two specific observable features, boundaries, or measurements.',
      };
    }
  }

  if (stageIdx < stages.length - 1) {
    const nextStage = stages[stageIdx + 1];
    return {
      advance: true,
      flaggedLeaps: [],
      reply: `Grounded response logged. ${nextStage?.opening || 'Advance to the next stage.'}`,
    };
  }

  return {
    advance: true,
    flaggedLeaps: [],
    reply: 'Synthesis recorded. You progressed cleanly from observable evidence to analysis and a trade-off-aware judgment — 100% full credit earned.',
  };
}

/**
 * LS-I9: Mount a Socratic Text/Oral Mentor with customizable `cfg.stages[]` and mandatory 100%-credit Guided Practice fallback.
 *
 * @param {HTMLElement} container
 * @param {Object} [cfg]
 * @param {Object} [ctx]
 * @returns {{ el: HTMLElement, setImage: Function, refreshKeyState: Function, getState: () => Object, reset: () => void, destroy: () => void } | null}
 */
export function mountSocraticMentor(container, cfg = {}, ctx = {}) {
  if (!container) return null;
  ensureByokStyles();
  if (typeof container._lsIxCleanup === 'function') {
    container._lsIxCleanup();
  }

  const ac = new AbortController();
  const { signal } = ac;
  if (ctx?.signal) {
    if (ctx.signal.aborted) return null;
    ctx.signal.addEventListener('abort', () => destroy(), { once: true, signal });
  }

  const storageCfg = ctx?.config || cfg.config || cfg.storagePrefix || DEFAULT_DOMAIN_CONFIG;
  const plateNo = cfg.plateNo || 'LS-I9 · SOCRATIC MENTOR';
  const title = cfg.title || 'Socratic Critique & Diagnostic Mentor';
  const drillMode = cfg.mode || 'observe-analyze-evaluate';
  const maxTurns = clamp(Number(cfg.maxTurns) || 5, 1, MAX_MENTOR_TURNS_HARD_CAP);
  const model = cfg.model || DEFAULT_MODEL;
  const allowUpload = cfg.allowUpload === true || (cfg.allowUpload !== false && drillMode === 'work-debrief');
  const stages = (Array.isArray(cfg.stages) && cfg.stages.length ? cfg.stages : getDefaultMentorStages(drillMode)).map((s, i) => ({
    id: String(s.id || `stage-${i + 1}`),
    label: String(s.label || `Stage ${i + 1}`),
    opening: String(s.opening || ''),
    checkWords: Array.isArray(s.checkWords) ? s.checkWords : [],
    trapWords: Array.isArray(s.trapWords) ? s.trapWords : [],
  }));

  const prompt = cfg.prompt || 'Work through each stage concisely: separate direct observation from interpretation and justify every claim with evidence.';
  const openingLine = cfg.openingPrompt || stages[0]?.opening || 'Describe what is directly observable in this study plate.';
  const extraTrapWords = Array.isArray(cfg.interpretiveTrapWords) ? cfg.interpretiveTrapWords : [];

  const SpeechRec = typeof window !== 'undefined'
    ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
    : null;

  const initialImageSrc = cfg.imageSrc ? resolveAssetUrl(cfg.imageSrc, ctx) : '';
  const state = {
    sessionMode: hasGeminiKey(storageCfg) ? 'live' : 'fallback',
    imageSrc: initialImageSrc,
    imageCaption: cfg.imageCaption || (initialImageSrc ? 'Study Plate' : ''),
    cachedBase64: null,
    cachedBase64Src: '',
    turnsUsed: 0,
    stageIdx: 0,
    leapWarnedInStage: false,
    loading: false,
    errorMsg: '',
    draft: '',
    completed: false,
    listening: false,
    speechNote: SpeechRec ? '' : 'Voice dictation unavailable in this browser — type your response below.',
    transcript: [{ role: 'mentor', speaker: 'MENTOR · OPENING', text: openingLine, flaggedLeaps: [] }],
  };

  let recognition = null;
  let renderAc = null;
  let rootEl = null;
  const fileInputId = `ls-i9-mentor-upload-${Math.random().toString(36).slice(2, 8)}`;
  const textareaId = `ls-i9-mentor-input-${Math.random().toString(36).slice(2, 8)}`;

  function stopSpeech() {
    if (recognition) {
      try {
        recognition.stop();
      } catch (err) {
        reportDiagnostic('SPEECH_STOP_ERR', 'mountSocraticMentor', err, ctx);
      }
      recognition = null;
    }
    state.listening = false;
  }

  function toggleSpeech() {
    if (!SpeechRec) return;
    if (state.listening) {
      stopSpeech();
      state.speechNote = 'Dictation paused. Review your text before submitting your turn.';
      render();
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';
      const baseDraft = state.draft ? `${state.draft.trim()} ` : '';
      rec.onstart = () => { state.listening = true; state.speechNote = 'Listening… speak naturally, then click Record Turn.'; render(); };
      rec.onresult = (ev) => {
        let spoken = '';
        for (let i = 0; i < ev.results.length; i += 1) spoken += ev.results[i][0]?.transcript || '';
        state.draft = `${baseDraft}${spoken}`.trim();
        const ta = container.querySelector(`#${textareaId}`);
        if (ta) ta.value = state.draft;
      };
      rec.onerror = (ev) => {
        state.listening = false;
        recognition = null;
        state.speechNote = `Voice dictation interrupted (${ev?.error || 'error'}) — continue by typing below.`;
        render();
      };
      rec.onend = () => {
        state.listening = false;
        recognition = null;
        if (state.speechNote.startsWith('Listening')) state.speechNote = 'Dictation captured. Edit if needed and click Record Turn.';
        render();
      };
      recognition = rec;
      rec.start();
    } catch (err) {
      reportDiagnostic('SPEECH_START_ERR', 'mountSocraticMentor', err, ctx);
      state.listening = false;
      state.speechNote = 'Could not start voice dictation — continue by typing below.';
      render();
    }
  }

  function markComplete(mode) {
    if (state.completed) return;
    state.completed = true;
    if (typeof cfg.onComplete === 'function') {
      try {
        cfg.onComplete({
          mode,
          completed: true,
          ratio: 1,
          detail: `${mode === 'live' ? 'Live Socratic Mentor' : 'Guided Socratic Practice'} completed (${state.turnsUsed} turns)`,
          turnsUsed: state.turnsUsed,
          transcript: state.transcript.map((t) => ({ role: t.role, speaker: t.speaker, text: t.text })),
        });
      } catch (err) {
        reportDiagnostic('CALLBACK_ERR', 'mountSocraticMentor', err, ctx);
      }
    }
  }

  async function submitTurn() {
    if (state.loading || state.turnsUsed >= maxTurns) return;
    stopSpeech();

    const ta = container.querySelector(`#${textareaId}`);
    const text = String((ta ? ta.value : state.draft) || '').trim();
    if (!text) {
      state.errorMsg = 'Enter a brief, evidence-grounded observation before recording your turn.';
      render();
      return;
    }

    const currentStage = stages[Math.min(state.stageIdx, stages.length - 1)];
    const nextTurnNumber = state.turnsUsed + 1;
    state.errorMsg = '';
    state.draft = '';

    const previewLeaps = state.stageIdx === 0 && (state.sessionMode === 'fallback' || !hasGeminiKey(storageCfg))
      ? detectLeapWords(text, [...extraTrapWords, ...(currentStage.trapWords || [])])
      : [];

    state.transcript.push({
      role: 'student',
      speaker: `LEARNER · TURN ${String(nextTurnNumber).padStart(2, '0')} (${currentStage.label.toUpperCase()})`,
      text,
      flaggedLeaps: previewLeaps.slice(0, 3),
    });
    state.turnsUsed = nextTurnNumber;

    if (state.sessionMode === 'fallback' || !hasGeminiKey(storageCfg)) {
      const evalRes = evaluateDeterministicMentorTurn({
        stageIdx: state.stageIdx,
        stages,
        input: text,
        leapWarnedInStage: state.leapWarnedInStage,
        extraTrapWords,
      });
      if (evalRes.advance) {
        state.stageIdx = Math.min(stages.length, state.stageIdx + 1);
        state.leapWarnedInStage = false;
      } else {
        state.leapWarnedInStage = true;
      }

      const doneByStages = state.stageIdx >= stages.length;
      const doneByTurnCap = state.turnsUsed >= maxTurns;
      const finalReply = !doneByStages && doneByTurnCap
        ? `${evalRes.reply} (Turn cap ${maxTurns}/${maxTurns} reached — 100% full credit recorded for this guided session.)`
        : evalRes.reply;

      state.transcript.push({
        role: 'mentor',
        speaker: doneByStages || doneByTurnCap ? 'MENTOR · CLOSING' : `MENTOR · ${stages[Math.min(state.stageIdx, stages.length - 1)].label.toUpperCase()}`,
        text: finalReply,
        flaggedLeaps: [],
      });

      if (doneByStages || doneByTurnCap) markComplete('fallback');
      render(true);
      return;
    }

    state.loading = true;
    render(true);

    try {
      let base64Image = null;
      if (state.imageSrc) {
        if (state.cachedBase64 && state.cachedBase64Src === state.imageSrc) {
          base64Image = state.cachedBase64;
        } else {
          base64Image = await downscaleImageToJpegBase64(state.imageSrc, 1024, 0.82, ctx);
          state.cachedBase64 = base64Image;
          state.cachedBase64Src = state.imageSrc;
        }
      }

      const contents = [];
      let imageAttached = false;
      const historyTurns = state.transcript.slice(1);
      historyTurns.forEach((turn, idx) => {
        const isLast = idx === historyTurns.length - 1;
        if (turn.role === 'student') {
          const parts = [];
          const prefix = idx === 0
            ? `Assignment brief: ${prompt}\nMentor opening prompt: ${openingLine}\n\nLearner response (Turn 1 of ${maxTurns}): `
            : `Learner response (Turn ${Math.ceil((idx + 1) / 2)} of ${maxTurns}${isLast && state.turnsUsed >= maxTurns ? ' — FINAL TURN, deliver closing synthesis with no open question' : ''}): `;
          parts.push({ text: `${prefix}${turn.text}` });
          if (base64Image && !imageAttached) {
            parts.push({ inlineData: { mimeType: 'image/jpeg', data: base64Image } });
            imageAttached = true;
          }
          contents.push({ role: 'user', parts });
        } else {
          contents.push({ role: 'model', parts: [{ text: turn.text }] });
        }
      });

      const res = await callGeminiDirect({
        apiKey: getStoredGeminiKey(storageCfg),
        model,
        systemInstruction: buildSocraticSystemInstruction(stages, maxTurns, cfg.systemInstruction, cfg.domain || ctx?.config?.domain),
        contents,
        generationConfig: { temperature: 0.55, maxOutputTokens: 320 },
        storageConfig: storageCfg,
        signal,
      });

      if (state.stageIdx < stages.length - 1 && state.turnsUsed >= Math.min(state.stageIdx + 1, stages.length - 1)) {
        state.stageIdx += 1;
      }
      if (state.turnsUsed >= maxTurns) state.stageIdx = stages.length;

      state.transcript.push({
        role: 'mentor',
        speaker: state.turnsUsed >= maxTurns ? 'MENTOR · CLOSING' : `MENTOR · TURN ${String(state.turnsUsed).padStart(2, '0')}`,
        text: res.text,
        flaggedLeaps: [],
      });

      if (state.turnsUsed >= Math.min(stages.length, maxTurns)) markComplete('live');
    } catch (err) {
      const popped = state.transcript.pop();
      state.turnsUsed = Math.max(0, state.turnsUsed - 1);
      if (popped?.role === 'student') state.draft = popped.text;
      state.errorMsg = err?.message || 'Unable to reach Gemini. Continue in Full-Credit Guided Practice without losing your transcript.';
    } finally {
      state.loading = false;
      render(true);
    }
  }

  function resetSession() {
    stopSpeech();
    state.turnsUsed = 0;
    state.stageIdx = 0;
    state.leapWarnedInStage = false;
    state.loading = false;
    state.errorMsg = '';
    state.draft = '';
    state.transcript = [{ role: 'mentor', speaker: 'MENTOR · OPENING', text: openingLine, flaggedLeaps: [] }];
    render();
  }

  function render(scrollBottom = false) {
    if (renderAc) renderAc.abort();
    renderAc = new AbortController();
    const rSig = renderAc.signal;

    const keyReady = hasGeminiKey(storageCfg);
    const isLive = keyReady && state.sessionMode === 'live';
    const sessionFinished = state.turnsUsed >= maxTurns || (!isLive && state.stageIdx >= stages.length);
    const currentStage = stages[Math.min(state.stageIdx, stages.length - 1)];

    container.innerHTML = `
      <section class="ls-ix-ai-shell" data-ls-ix="socratic-mentor">
        <header class="ls-ix-ai-head">
          <div>
            <h3 class="ls-ix-ai-title">${esc(title || plateNo)}</h3>
          </div>
          <div class="ls-ix-ai-status">
            <span>${isLive ? 'Live Socratic Mentor' : 'Guided Practice'}</span>
            <span>&middot;</span>
            <span>Turn ${state.turnsUsed}/${maxTurns}</span>
            ${keyReady ? `<button type="button" class="ls-ix-ai-btn" data-open-pass>AI Pass (Connected)</button>` : ''}
          </div>
        </header>

        <div class="ls-ix-ai-prompt">${esc(prompt)}</div>

        ${!keyReady ? `
          <div class="ls-ix-ai-banner">
            <span><strong>Guided Socratic Practice</strong> active &mdash; 100% full credit without an API key.</span>
            <button type="button" class="ls-ix-ai-btn" data-open-pass>Connect Gemini Key for Live Mentor &#8594;</button>
          </div>
        ` : ''}

        <div class="ls-ix-ai-grid">
          <div class="ls-ix-ai-plate">
            ${state.imageSrc ? `
              <div class="ls-ix-ai-print-wrap">
                <img class="ls-ix-ai-print-img" src="${esc(state.imageSrc)}" alt="${esc(cfg.imageAlt || state.imageCaption || 'Study plate')}">
              </div>
            ` : `
              <div class="ls-ix-ai-empty">
                <span class="ls-ix-ai-plate-no">STUDY PLATE</span>
                <p style="margin:0;font-size:14px;max-width:34ch;">${allowUpload ? 'Upload a study plate to debrief in writing or aloud.' : 'Conduct the structured diagnostic dialogue in the transcript.'}</p>
                ${allowUpload ? `<label class="ls-ix-ai-plate-btn" for="${fileInputId}">Upload Study Plate</label>` : ''}
              </div>
            `}

            ${state.imageCaption ? `<div class="ls-ix-ai-caption">${esc(state.imageCaption)}</div>` : ''}

            <div class="ls-ix-ai-stages" aria-label="Dialogue stages">
              ${stages.map((s, idx) => `
                <div class="ls-ix-ai-stage-cell ${idx < state.stageIdx ? 'is-done' : idx === state.stageIdx ? 'is-current' : ''}">
                  <span class="ls-ix-ai-stage-no">${String(idx + 1).padStart(2, '0')}</span>
                  <span>${esc(s.label)}</span>
                </div>
              `).join('')}
            </div>

            ${allowUpload ? `
              <div class="ls-ix-ai-plate-controls">
                <input id="${fileInputId}" type="file" accept="image/*" data-mentor-file hidden>
                <label class="ls-ix-ai-plate-btn" for="${fileInputId}">Upload Plate</label>
              </div>
            ` : ''}
          </div>

          <div class="ls-ix-ai-columns">
            ${keyReady ? `
              <div class="ls-ix-ai-mode-row">
                <div class="ls-ix-ai-chips" role="group" aria-label="Mentor mode">
                  <button type="button" class="ls-ix-ai-chip" data-mentor-mode="live" aria-pressed="${String(state.sessionMode === 'live')}">Live Socratic Mentor</button>
                  <button type="button" class="ls-ix-ai-chip" data-mentor-mode="fallback" aria-pressed="${String(state.sessionMode === 'fallback')}">Guided Practice</button>
                </div>
                <span class="ls-ix-ai-mode-note">${isLive ? `Direct browser call · ${model}` : 'Deterministic diagnostic coach'}</span>
              </div>
            ` : ''}

            <div class="ls-ix-ai-transcript" data-transcript role="log" aria-live="polite" aria-label="Socratic transcript">
              ${state.transcript.map((turn) => `
                <article class="ls-ix-ai-turn${turn.role === 'student' ? ' is-student' : ''}">
                  <span class="ls-ix-ai-turn-speaker">
                    ${esc(turn.speaker)}
                    ${turn.flaggedLeaps?.length ? `<span class="ls-ix-ai-leap-note">LEAP CHECK: ${esc(turn.flaggedLeaps.join(', '))}</span>` : ''}
                  </span>
                  <p class="ls-ix-ai-turn-body">${esc(turn.text)}</p>
                </article>
              `).join('')}
              ${state.loading ? `
                <article class="ls-ix-ai-turn">
                  <span class="ls-ix-ai-turn-speaker">MENTOR &middot; REVIEWING</span>
                  <p class="ls-ix-ai-turn-body">Reviewing your observation…</p>
                </article>
              ` : ''}
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;">
              <label style="font-size:12.5px;font-weight:700;" for="${textareaId}">
                ${sessionFinished ? 'Session Complete' : `Your Response · Stage ${Math.min(state.stageIdx + 1, stages.length)} (${esc(currentStage.label)})`}
              </label>
              <textarea id="${textareaId}" class="ls-ix-ai-textarea" rows="3" data-mentor-input
                placeholder="${sessionFinished ? 'Session complete. Click Start Fresh Session to practice again.' : 'Write or dictate a concise, evidence-grounded response…'}"
                ${sessionFinished || state.loading ? 'disabled' : ''}>${esc(state.draft)}</textarea>

              <div class="ls-ix-ai-rack-group" style="justify-content:space-between;">
                <div class="ls-ix-ai-rack-group">
                  <button type="button" class="ls-ix-ai-btn is-primary" data-mentor-send ${sessionFinished || state.loading ? 'disabled' : ''}>
                    ${state.loading ? 'Reviewing…' : 'Record Turn'}
                  </button>
                  <button type="button" class="ls-ix-ai-btn" data-mentor-speak aria-pressed="${String(state.listening)}"
                    ${!SpeechRec || sessionFinished || state.loading ? 'disabled' : ''}>
                    ${state.listening ? 'Stop' : 'Speak'}
                  </button>
                </div>
                <button type="button" class="ls-ix-ai-btn" data-mentor-reset ${state.turnsUsed === 0 ? 'disabled' : ''}>Start Fresh Session</button>
              </div>
              ${state.speechNote ? `<span class="ls-ix-ai-mode-note">${esc(state.speechNote)}</span>` : ''}
            </div>
          </div>
        </div>

        ${state.errorMsg ? `
          <div class="ls-ix-ai-feedback is-warn" role="alert">
            <div>${esc(state.errorMsg)}</div>
            <div class="ls-ix-ai-rack-group" style="margin-top:8px;">
              <button type="button" class="ls-ix-ai-btn" data-open-pass>Open AI Pass</button>
              ${state.sessionMode !== 'fallback' ? `<button type="button" class="ls-ix-ai-btn" data-mentor-mode="fallback">Continue in Full-Credit Guided Practice</button>` : ''}
            </div>
          </div>
        ` : ''}

        ${state.completed && !state.errorMsg ? `
          <div class="ls-ix-ai-feedback" aria-live="polite">
            Full credit recorded: Socratic session completed (${state.turnsUsed} ${state.turnsUsed === 1 ? 'turn' : 'turns'}).
          </div>
        ` : ''}

        <footer class="ls-ix-ai-rack">
          <span class="ls-ix-ai-foot-stat">Direct browser BYOK or Guided Practice (100% credit)</span>
          <span class="ls-ix-ai-foot-stat">Session calls: <b>${getSessionCallCount(storageCfg)}</b></span>
        </footer>
      </section>
    `;

    rootEl = container.querySelector('[data-ls-ix="socratic-mentor"]');

    rootEl.querySelectorAll('[data-open-pass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openAiPassModal({
          config: storageCfg,
          onChange: (ev) => {
            if (ev?.hasKey) state.sessionMode = 'live';
            refreshKeyState();
          },
          signal,
        });
      }, { signal: rSig });
    });

    rootEl.querySelectorAll('[data-mentor-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.sessionMode = btn.dataset.mentorMode === 'live' && hasGeminiKey(storageCfg) ? 'live' : 'fallback';
        state.errorMsg = '';
        render();
      }, { signal: rSig });
    });

    const ta = rootEl.querySelector('[data-mentor-input]');
    if (ta) {
      ta.addEventListener('input', () => { state.draft = ta.value; }, { signal: rSig });
      ta.addEventListener('keydown', (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') { ev.preventDefault(); submitTurn(); }
      }, { signal: rSig });
    }

    rootEl.querySelector('[data-mentor-send]')?.addEventListener('click', submitTurn, { signal: rSig });
    rootEl.querySelector('[data-mentor-speak]')?.addEventListener('click', toggleSpeech, { signal: rSig });
    rootEl.querySelector('[data-mentor-reset]')?.addEventListener('click', resetSession, { signal: rSig });
    rootEl.querySelector('[data-mentor-file]')?.addEventListener('change', (ev) => {
      const file = ev.target.files?.[0];
      if (!file || !file.type?.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.imageSrc = String(reader.result || '');
        state.imageCaption = `Uploaded Plate · ${file.name}`;
        state.cachedBase64 = null;
        state.cachedBase64Src = '';
        render();
      };
      reader.readAsDataURL(file);
    }, { signal: rSig });

    if (scrollBottom) {
      const logEl = rootEl.querySelector('[data-transcript]');
      if (logEl) logEl.scrollTop = logEl.scrollHeight;
    }
  }

  function setImage({ dataUrl, imageSrc, caption } = {}) {
    const nextSrc = dataUrl || (imageSrc ? resolveAssetUrl(imageSrc, ctx) : '');
    if (!nextSrc) return;
    state.imageSrc = nextSrc;
    state.imageCaption = caption || state.imageCaption || 'Study Plate';
    state.cachedBase64 = null;
    state.cachedBase64Src = '';
    render();
  }

  function refreshKeyState() {
    const keyReady = hasGeminiKey(storageCfg);
    if (!keyReady && state.sessionMode === 'live') state.sessionMode = 'fallback';
    else if (keyReady && state.sessionMode === 'fallback' && state.turnsUsed === 0) state.sessionMode = 'live';
    render();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener(GEMINI_STATE_EVENT, () => refreshKeyState(), { signal });
  }

  render();

  function destroy() {
    stopSpeech();
    if (renderAc) renderAc.abort();
    ac.abort();
    if (container._lsIxCleanup === destroy) delete container._lsIxCleanup;
  }
  container._lsIxCleanup = destroy;

  return {
    el: rootEl,
    setImage,
    refreshKeyState,
    reset: resetSession,
    getState: () => ({
      sessionMode: state.sessionMode,
      turnsUsed: state.turnsUsed,
      stageIdx: state.stageIdx,
      completed: state.completed,
      transcript: state.transcript.map((t) => ({ ...t })),
    }),
    destroy,
  };
}
