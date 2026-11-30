/**
 * Lesson Studio · Unified 16:9 Lesson Player Runtime (`lesson-player.js`)
 *
 * Mounts any declarative lesson manifest inside a Three-Surface 16:9 stage shell:
 *   - Quiet 48px top bar, collapsible/resizable thumbnail rail (152-280px), 40px dock
 *   - Dual audio + virtual-script narration engine with clickable cue ticks & captions
 *   - Slide-up Notes & Sources drawer (`LS-M4`), Fullscreen (`F`, 2.5s idle fade)
 *   - Full `destroy()` lifecycle teardown on slide change AND player unmount
 *   - Runtime `DESIGN.md` theme switching (`setTheme(themeNameOrCssHref)`)
 *   - `storagePrefix`-namespaced progress & UI persistence (`domain-adapter/load-config.js`)
 */

import { mergeDomainConfig, resolveStorageKey } from '../domain-adapter/load-config.js';
import { resolveAssetUrl, specToPlayerManifest } from './spec-adapter.js';
import { escapeHtml, fitDisplayMath, renderSlide, typesetMath } from './slide-renderers.js';

const DEFAULT_RAIL_W = 176;
const MIN_RAIL_W = 152;
const MAX_RAIL_W = 280;
const SPEEDS = [1, 1.25, 1.5, 2];

const BUILTIN_THEMES = new Set([
  'editorial-monograph',
  'blueprint-technical',
  'clean-studio',
]);

const PLAY_ICON = '<path d="M6 4.5L15.5 10 6 15.5V4.5z"/>';
const PAUSE_ICON = '<rect x="5.5" y="4.5" width="3.2" height="11"/><rect x="11.3" y="4.5" width="3.2" height="11"/>';
const VOL_ON_ICON = '<path d="M3.5 8h2.8l3.9-3.2v10.4L6.3 12H3.5V8z"/><path d="M13 7.5a3.5 3.5 0 0 1 0 5"/><path d="M15.4 5.4a6.2 6.2 0 0 1 0 9.2"/>';
const VOL_MUTE_ICON = '<path d="M3.5 8h2.8l3.9-3.2v10.4L6.3 12H3.5V8z"/><line x1="13" y1="7.5" x2="17" y2="12.5"/><line x1="17" y1="7.5" x2="13" y2="12.5"/>';
const FS_ENTER_ICON = '<path d="M3.5 7.5v-4h4"/><path d="M12.5 3.5h4v4"/><path d="M16.5 12.5v4h-4"/><path d="M7.5 16.5h-4v-4"/>';
const FS_EXIT_ICON = '<path d="M7.5 3.5v4h-4"/><path d="M12.5 3.5v4h4"/><path d="M16.5 12.5h-4v4"/><path d="M3.5 12.5h4v4"/>';

function reportDiagnostic(code, component, detail, level = 'error') {
  const payload = { code, component, detail: String(detail || '') };
  if (level === 'warn') console.warn('[LessonStudio]', payload);
  else console.error('[LessonStudio]', payload);
  return payload;
}

function readStore(key, fallback) {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    reportDiagnostic('STORAGE_READ_ERROR', 'lesson-player', `${key}: ${err?.message || 'unavailable'}`, 'warn');
    return fallback;
  }
}

function writeStore(key, value) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    reportDiagnostic('STORAGE_WRITE_ERROR', 'lesson-player', `${key}: ${err?.message || 'quota/restricted'}`, 'warn');
  }
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function slideShortTitle(slide, index) {
  return slide?.title || slide?.heading || (slide?.type === 'check' ? 'Knowledge check' : `Slide ${index + 1}`);
}

function splitSentencesSafe(text) {
  const out = [];
  let buf = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    buf += ch;
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = text[i + 1] || '';
      const prev = text[i - 1] || '';
      const isDecimal = ch === '.' && /\d/.test(prev) && /\d/.test(next);
      const isAbbrev = ch === '.' && /\b(?:c|ca|vs|ed|Ch|Mr|Mrs|Ms|Dr|St|No|Fig|Eq|U\.S)$/i.test(buf.slice(0, -1));
      const endOfClause = !next || /\s/.test(next);
      if (!isDecimal && !isAbbrev && endOfClause) {
        const s = buf.trim();
        if (s) out.push(s);
        buf = '';
      }
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/**
 * Generate evenly timed caption segments from a plain-text narration script.
 */
export function buildAutoCaptions(script) {
  const clean = String(script || '').replace(/\s+/g, ' ').trim();
  if (!clean) return { captions: [], duration: 0 };
  const sentences = splitSentencesSafe(clean);
  const captions = [];
  let t = 0;
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    const words = s.split(/\s+/).length;
    const dur = Math.max(2.2, words / 2.65);
    captions.push({ start: Number(t.toFixed(2)), end: Number((t + dur).toFixed(2)), text: s });
    t += dur + 0.15;
  }
  return { captions, duration: Math.max(4, Number(t.toFixed(1))) };
}

function getNarrationText(slide) {
  if (!slide?.narration) return '';
  if (typeof slide.narration === 'string') return slide.narration.trim();
  if (Array.isArray(slide.narration.paragraphs)) return slide.narration.paragraphs.join('\n\n').trim();
  if (typeof slide.narration.script === 'string') return slide.narration.script.trim();
  return '';
}

function getSlideDrawerContent(slide) {
  const narrText = getNarrationText(slide);
  const hasExtraNotes = Boolean(slide?.notes && (typeof slide.notes === 'string' ? slide.notes.trim() : slide.notes.body?.length));
  const hasNotes = Boolean(narrText || hasExtraNotes);
  const sources = Array.isArray(slide?.sources) ? slide.sources : [];
  const hasSources = sources.length > 0;
  return { hasNotes, hasExtraNotes, narrText, hasSources, sources };
}

/**
 * Resolve a built-in theme name (`editorial-monograph`, `blueprint-technical`, `clean-studio`)
 * or custom CSS href and activate its `@layer ls.theme` stylesheet in `<head>`.
 */
export function setTheme(themeNameOrCssHref, rootEl = null, labelOverride = '') {
  const raw = String(themeNameOrCssHref || '').trim();
  if (!raw) return '';

  let href = raw;
  let themeLabel = labelOverride || raw;
  if (BUILTIN_THEMES.has(raw)) {
    href = new URL(`../themes/${raw}/theme.css`, import.meta.url).href;
    themeLabel = labelOverride || raw;
  }

  if (typeof document !== 'undefined') {
    let link = document.getElementById('lsThemeStylesheet');
    if (!link) {
      link = document.createElement('link');
      link.id = 'lsThemeStylesheet';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    const notifyThemeChange = () => {
      if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('ls:theme-change', {
          detail: { theme: themeLabel, href },
        }));
      }
    };
    const changed = link.href !== href;
    if (changed) {
      link.addEventListener('load', notifyThemeChange, { once: true });
      link.href = href;
    }
    if (rootEl) rootEl.dataset.lsTheme = themeLabel;
    document.documentElement.dataset.lsTheme = themeLabel;
    notifyThemeChange();
  }
  return href;
}

function buildPlayerShellHtml(displayName) {
  return `
    <header class="ls-pl-top" data-pl="topBar" aria-label="Lesson header">
      <div class="ls-pl-top-left">
        <a class="ls-pl-home" data-pl="homeLink" href="/">${escapeHtml(displayName)}</a>
        <span class="ls-pl-top-sep" aria-hidden="true">/</span>
        <span class="ls-pl-code" data-pl="code" hidden></span>
        <h1 class="ls-pl-title" data-pl="title">Loading lesson…</h1>
      </div>
      <div class="ls-pl-top-right">
        <span class="ls-pl-rebate-badge" data-pl="badge" aria-hidden="true">${escapeHtml(displayName)}</span>
      </div>
    </header>

    <div class="ls-pl-workspace" data-pl="workspace">
      <aside class="ls-pl-rail" data-pl="rail" aria-label="Slide index">
        <div class="ls-pl-rail-head">
          <span class="ls-pl-rail-label">Slides</span>
          <button type="button" class="ls-pl-icon-btn" data-pl="railClose" aria-label="Close slide index" title="Close slide index ([)">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
              <line x1="5" y1="5" x2="15" y2="15"/><line x1="15" y1="5" x2="5" y2="15"/>
            </svg>
          </button>
        </div>
        <div class="ls-pl-strip-scroll" data-pl="stripScroll">
          <ol class="ls-pl-thumbs" data-pl="thumbList" aria-label="Lesson slides"></ol>
        </div>
      </aside>

      <div class="ls-pl-seam" data-pl="seam" role="button" tabindex="0" aria-expanded="true" aria-label="Collapse or resize slide index" title="Click to toggle ([) · Drag to resize · Double-click to reset">
        <span class="ls-pl-seam-tab" aria-hidden="true">
          <svg class="ls-pl-seam-chev" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" aria-hidden="true">
            <path d="M12.5 5.5L8 10l4.5 4.5"/>
          </svg>
        </span>
      </div>

      <div class="ls-pl-backdrop" data-pl="backdrop" hidden aria-hidden="true"></div>

      <main class="ls-pl-main" data-pl="main" aria-label="Lesson stage">
        <div class="ls-pl-stage" id="plStage" data-pl="stage">
          <div class="ls-pl-boot" data-pl="boot" role="status" aria-live="polite" hidden>
            <div class="ls-pl-boot-card">
              <span class="ls-pl-boot-status">Preparing lesson stage</span>
              <p class="ls-pl-boot-title" data-pl="bootTitle">${escapeHtml(displayName)}</p>
              <div class="ls-pl-boot-meta">
                <span data-pl="bootPhase">Loading manifest…</span>
                <span data-pl="bootPct">15%</span>
              </div>
              <div class="ls-pl-boot-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="15" data-pl="bootBar">
                <div class="ls-pl-boot-fill" data-pl="bootFill"></div>
              </div>
            </div>
          </div>

          <div class="ls-pl-scene" id="plSharedScene" data-pl="sharedScene" hidden></div>
          <div class="ls-pl-slides" id="plSlides" data-pl="slides" aria-live="polite"></div>

          <aside class="ls-pl-captions" data-pl="captions" role="status" aria-live="polite" aria-label="Closed captions" hidden>
            <p class="ls-pl-captions-text" data-pl="captionsText"></p>
          </aside>

          <aside class="ls-pl-experiment-bar" data-pl="expBar" role="region" aria-label="Hands-on experiment pause" hidden>
            <span class="ls-pl-exp-dot" aria-hidden="true"></span>
            <p class="ls-pl-exp-text" data-pl="expText"></p>
            <button type="button" class="ls-pl-exp-btn" data-pl="expContinue">Continue →</button>
          </aside>
        </div>

        <aside class="ls-pl-drawer" data-pl="drawer" aria-label="Slide reading notes and sources" hidden>
          <header class="ls-pl-drawer-head">
            <div class="ls-pl-drawer-tabs" role="tablist" aria-label="Reading notes and citations">
              <button type="button" class="ls-pl-drawer-tab" data-pl="tabNotes" role="tab" aria-selected="true">Notes</button>
              <button type="button" class="ls-pl-drawer-tab" data-pl="tabSources" role="tab" aria-selected="false">Sources <span class="ls-pl-tab-count" data-pl="sourcesCount"></span></button>
            </div>
            <button type="button" class="ls-pl-icon-btn" data-pl="drawerClose" aria-label="Close notes and sources" title="Close (Esc)">
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
                <line x1="5" y1="5" x2="15" y2="15"/><line x1="15" y1="5" x2="5" y2="15"/>
              </svg>
            </button>
          </header>
          <div class="ls-pl-drawer-body" data-pl="drawerBody" role="tabpanel" tabindex="0"></div>
        </aside>
      </main>
    </div>

    <footer class="ls-pl-dock" data-pl="dock" aria-label="Lesson controls">
      <div class="ls-pl-dock-left">
        <div class="ls-pl-nav-group" role="group" aria-label="Slide navigation">
          <button type="button" class="ls-pl-icon-btn" data-pl="prevBtn" aria-label="Previous slide" title="Previous slide (←)">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true"><path d="M12.5 5.5L8 10l4.5 4.5"/></svg>
          </button>
          <button type="button" class="ls-pl-counter" data-pl="counterBtn" aria-label="Toggle slide index" aria-expanded="true" title="Toggle slide index ([)">
            <svg class="ls-pl-counter-ico" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">
              <rect x="3" y="3.5" width="14" height="13"/><line x1="7" y1="3.5" x2="7" y2="16.5"/><line x1="13" y1="3.5" x2="13" y2="16.5"/>
            </svg>
            <span data-pl="counterText">01 / 01</span>
          </button>
          <button type="button" class="ls-pl-icon-btn" data-pl="nextBtn" aria-label="Next slide or step" title="Next slide or step (→)">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true"><path d="M7.5 5.5L12 10l-4.5 4.5"/></svg>
          </button>
        </div>
        <span class="ls-pl-step-chip" data-pl="stepChip" hidden></span>
      </div>

      <div class="ls-pl-dock-center">
        <div class="ls-pl-audio" data-pl="audioCluster" role="group" aria-label="Lesson narration" hidden>
          <button type="button" class="ls-pl-icon-btn ls-pl-play-btn" data-pl="playBtn" aria-label="Play narration" aria-pressed="false" title="Play or pause narration (Space)">
            <svg data-pl="playIcon" viewBox="0 0 20 20" width="15" height="15" fill="currentColor" aria-hidden="true">${PLAY_ICON}</svg>
          </button>
          <div class="ls-pl-scrubber" data-pl="scrubber" role="slider" tabindex="0" aria-label="Narration timeline" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" title="Scrub narration">
            <div class="ls-pl-scrubber-rail">
              <div class="ls-pl-scrubber-fill" data-pl="scrubberFill"></div>
              <div class="ls-pl-scrubber-ticks" data-pl="scrubberTicks"></div>
            </div>
            <div class="ls-pl-scrubber-thumb" data-pl="scrubberThumb"></div>
          </div>
          <span class="ls-pl-time" data-pl="timeLabel">0:00 / 0:00</span>
          <button type="button" class="ls-pl-speed-btn" data-pl="speedBtn" aria-label="Playback speed 1x" title="Cycle playback speed">1×</button>
          <button type="button" class="ls-pl-icon-btn" data-pl="muteBtn" aria-label="Mute narration" aria-pressed="false" title="Mute narration (M)">
            <svg data-pl="muteIcon" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">${VOL_ON_ICON}</svg>
          </button>
          <button type="button" class="ls-pl-cc-btn" data-pl="ccBtn" aria-label="Closed captions" aria-pressed="false" title="Toggle closed captions (C)">CC</button>
          <button type="button" class="ls-pl-auto-btn" data-pl="autoBtn" aria-label="Auto-advance narration" aria-pressed="true" title="Auto-advance when narration finishes">Auto</button>
        </div>
        <button type="button" class="ls-pl-reveal-btn" data-pl="revealBtn" hidden>Show the answer</button>
      </div>

      <div class="ls-pl-dock-right">
        <button type="button" class="ls-pl-dock-btn" data-pl="drawerBtn" aria-label="Notes and sources" aria-pressed="false" title="Notes &amp; sources (N / S)" hidden>
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">
            <path d="M5 3.25h6.5L15 6.75v10H5v-13.5z"/><path d="M11.5 3.25V6.75H15"/><line x1="7.2" y1="10.2" x2="12.8" y2="10.2"/><line x1="7.2" y1="13.2" x2="11.2" y2="13.2"/>
          </svg>
          <span data-pl="drawerBtnLabel">Notes</span>
        </button>
        <button type="button" class="ls-pl-icon-btn" data-pl="shortcutsBtn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
          <span class="ls-pl-qmark" aria-hidden="true">?</span>
        </button>
        <button type="button" class="ls-pl-icon-btn" data-pl="fullscreenBtn" aria-label="Fullscreen" aria-pressed="false" title="Fullscreen (F)">
          <svg data-pl="fsIcon" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">${FS_ENTER_ICON}</svg>
        </button>
      </div>
    </footer>

    <dialog class="ls-pl-dialog" data-pl="shortcutsDialog" closedby="any" aria-label="Keyboard shortcuts">
      <div class="ls-pl-dialog-head">
        <h2>Keyboard shortcuts</h2>
        <button type="button" class="ls-pl-icon-btn" data-pl="shortcutsClose" aria-label="Close shortcuts" title="Close (Esc)">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
            <line x1="5" y1="5" x2="15" y2="15"/><line x1="15" y1="5" x2="5" y2="15"/>
          </svg>
        </button>
      </div>
      <dl class="ls-pl-shortcuts-grid">
        <div class="ls-pl-shortcut-row"><dt>Next / previous slide or step</dt><dd><kbd>→</kbd> <kbd>↓</kbd> / <kbd>←</kbd> <kbd>↑</kbd></dd></div>
        <div class="ls-pl-shortcut-row"><dt>Toggle slide index</dt><dd><kbd>[</kbd></dd></div>
        <div class="ls-pl-shortcut-row"><dt>Open notes / sources</dt><dd><kbd>N</kbd> <kbd>S</kbd></dd></div>
        <div class="ls-pl-shortcut-row"><dt>Fullscreen view</dt><dd><kbd>F</kbd></dd></div>
        <div class="ls-pl-shortcut-row"><dt>Play / pause narration</dt><dd><kbd>Space</kbd></dd></div>
        <div class="ls-pl-shortcut-row"><dt>Mute / captions</dt><dd><kbd>M</kbd> <kbd>C</kbd></dd></div>
        <div class="ls-pl-shortcut-row"><dt>Keyboard shortcuts</dt><dd><kbd>?</kbd></dd></div>
        <div class="ls-pl-shortcut-row"><dt>Close active overlay</dt><dd><kbd>Esc</kbd></dd></div>
      </dl>
    </dialog>

    <audio data-pl="audio" preload="none"></audio>
  `;
}

/**
 * Mount the Unified 16:9 Lesson Player inside `rootEl`.
 *
 * @param {HTMLElement} rootEl
 * @param {Object} rawManifest   - Output of `specToPlayerManifest()` or raw spec.json
 * @param {Object} [config]      - Optional domain.config.json overrides
 * @returns {{ goTo, next, prev, getState, setTheme, destroy }}
 */
export function mountLessonPlayer(rootEl, rawManifest, config = {}) {
  if (!rootEl) {
    throw new TypeError('mountLessonPlayer requires a valid root DOM element.');
  }

  const cfg = mergeDomainConfig(config);
  const manifest = rawManifest && Array.isArray(rawManifest.slides)
    ? rawManifest
    : specToPlayerManifest(rawManifest, { config: cfg });

  const STORAGE_PLAYER = resolveStorageKey(cfg, 'player.v1');
  const STORAGE_UI = resolveStorageKey(cfg, 'player.ui.v1');
  const STORAGE_CHECKS = resolveStorageKey(cfg, 'checks');
  const STORAGE_DONE = resolveStorageKey(cfg, 'completed');

  // Activate theme from data attribute, config customThemeCss, or preset name
  const requestedTheme = rootEl.dataset.lsTheme || cfg.customThemeCss || manifest.theme || cfg.theme;
  if (requestedTheme && requestedTheme !== 'design-md' && requestedTheme !== 'custom') {
    setTheme(requestedTheme, rootEl);
  }

  // Scaffold player shell if not already present in rootEl
  rootEl.classList.add('ls-player');
  rootEl.dataset.scene = 'none';
  if (!rootEl.querySelector('[data-pl="stage"]')) {
    rootEl.innerHTML = buildPlayerShellHtml(cfg.displayName);
  }

  const q = (name) => rootEl.querySelector(`[data-pl="${name}"]`);
  const dom = {
    root: rootEl,
    topBar: q('topBar'),
    homeLink: q('homeLink'),
    code: q('code'),
    title: q('title'),
    badge: q('badge'),
    rail: q('rail'),
    railClose: q('railClose'),
    stripScroll: q('stripScroll'),
    thumbList: q('thumbList'),
    seam: q('seam'),
    backdrop: q('backdrop'),
    main: q('main'),
    stage: q('stage'),
    boot: q('boot'),
    bootTitle: q('bootTitle'),
    bootPhase: q('bootPhase'),
    bootPct: q('bootPct'),
    bootBar: q('bootBar'),
    bootFill: q('bootFill'),
    sharedScene: q('sharedScene'),
    slides: q('slides'),
    captions: q('captions'),
    captionsText: q('captionsText'),
    expBar: q('expBar'),
    expText: q('expText'),
    expContinue: q('expContinue'),
    drawer: q('drawer'),
    tabNotes: q('tabNotes'),
    tabSources: q('tabSources'),
    sourcesCount: q('sourcesCount'),
    drawerClose: q('drawerClose'),
    drawerBody: q('drawerBody'),
    dock: q('dock'),
    prevBtn: q('prevBtn'),
    counterBtn: q('counterBtn'),
    counterText: q('counterText'),
    nextBtn: q('nextBtn'),
    stepChip: q('stepChip'),
    audioCluster: q('audioCluster'),
    playBtn: q('playBtn'),
    playIcon: q('playIcon'),
    scrubber: q('scrubber'),
    scrubberFill: q('scrubberFill'),
    scrubberTicks: q('scrubberTicks'),
    scrubberThumb: q('scrubberThumb'),
    timeLabel: q('timeLabel'),
    speedBtn: q('speedBtn'),
    muteBtn: q('muteBtn'),
    muteIcon: q('muteIcon'),
    ccBtn: q('ccBtn'),
    autoBtn: q('autoBtn'),
    revealBtn: q('revealBtn'),
    drawerBtn: q('drawerBtn'),
    drawerBtnLabel: q('drawerBtnLabel'),
    shortcutsBtn: q('shortcutsBtn'),
    fullscreenBtn: q('fullscreenBtn'),
    fsIcon: q('fsIcon'),
    shortcutsDialog: q('shortcutsDialog'),
    shortcutsClose: q('shortcutsClose'),
    audio: q('audio'),
  };

  const ac = new AbortController();
  const { signal } = ac;
  const activeTimers = new Set();

  const scheduleTimer = (fn, ms) => {
    const id = setTimeout(() => {
      activeTimers.delete(id);
      if (!state.destroyed) fn();
    }, ms);
    activeTimers.add(id);
    return id;
  };

  const slides = Array.isArray(manifest.slides) ? manifest.slides : [];
  const savedProgress = readStore(STORAGE_PLAYER, {})[manifest.id] || { lastSlide: 0, verifiedChecks: [], quiz: null };

  const state = {
    destroyed: false,
    lesson: manifest,
    config: cfg,
    slides,
    at: -1,
    step: 0,
    activeSlideHandle: null,
    activeSlideEl: null,
    sharedSceneHandle: null,
    seen: new Set(),
    verified: new Set((savedProgress.verifiedChecks || []).map(Number)),
    railOpen: true,
    railWidth: DEFAULT_RAIL_W,
    drawerOpen: false,
    drawerTab: 'notes',
    fullscreen: false,
    fsIdleTimer: null,
    railWasOpenBeforeFs: true,
    speedIdx: 0,
    captionsOn: true,
    autoPlay: true,
    muted: false,
    audioDuration: 0,
    activeAudioSlide: null,
    audioRaf: 0,
    simPlaying: false,
    simTime: 0,
    simRaf: 0,
    simLastTs: 0,
    firedCues: new Set(),
    experimentPaused: false,
    isNarrow: typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1024px)').matches
      : false,
  };

  /* ── Header Metadata ── */
  if (dom.title) dom.title.textContent = manifest.title || manifest.id;
  if (dom.code && manifest.code) {
    dom.code.textContent = manifest.code;
    dom.code.hidden = false;
  }
  if (dom.badge) dom.badge.textContent = manifest.badgeLabel || cfg.displayName;
  if (dom.homeLink && manifest.hubUrl) {
    dom.homeLink.href = manifest.hubUrl;
    dom.homeLink.textContent = `← ${manifest.code || cfg.displayName}`;
  }
  if (typeof document !== 'undefined') {
    document.title = `${manifest.title || manifest.id} · ${cfg.displayName}`;
  }

  /* ── Persistence ── */
  function saveLessonProgress(patch) {
    const all = readStore(STORAGE_PLAYER, {});
    const cur = all[manifest.id] || { lastSlide: 0, verifiedChecks: [], quiz: null };
    all[manifest.id] = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    writeStore(STORAGE_PLAYER, all);
  }

  function syncUrl(slideIdx) {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('slide', String(slideIdx + 1));
      window.history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (err) {
      reportDiagnostic('HISTORY_REPLACE_ERROR', 'lesson-player', err?.message, 'warn');
    }
  }

  /* ── Rail & Seam Resize ── */
  function clampRailWidth(px) {
    return Math.max(MIN_RAIL_W, Math.min(MAX_RAIL_W, Math.round(Number(px) || DEFAULT_RAIL_W)));
  }

  function applyRailWidth(px, persist = true) {
    const w = clampRailWidth(px);
    state.railWidth = w;
    rootEl.style.setProperty('--ls-pl-rail-w', `${w}px`);
    if (persist) {
      const ui = readStore(STORAGE_UI, {});
      writeStore(STORAGE_UI, { ...ui, railWidth: w });
    }
  }

  function syncBackdrop() {
    if (dom.backdrop) {
      dom.backdrop.hidden = !(state.isNarrow && (state.railOpen || state.drawerOpen));
    }
  }

  function syncRailAria() {
    if (!dom.rail) return;
    if (state.isNarrow && state.railOpen) {
      dom.rail.setAttribute('role', 'dialog');
      dom.rail.setAttribute('aria-modal', 'true');
    } else {
      dom.rail.removeAttribute('role');
      dom.rail.removeAttribute('aria-modal');
    }
  }

  function setRailOpen(open, { persist = true } = {}) {
    state.railOpen = Boolean(open);
    dom.rail?.classList.toggle('is-collapsed', !state.railOpen);
    dom.seam?.classList.toggle('is-collapsed', !state.railOpen);
    dom.seam?.setAttribute('aria-expanded', String(state.railOpen));
    dom.counterBtn?.setAttribute('aria-expanded', String(state.railOpen));
    if (state.isNarrow && state.railOpen && state.drawerOpen) setDrawerOpen(false);
    syncRailAria();
    syncBackdrop();
    if (persist && !state.isNarrow) {
      const ui = readStore(STORAGE_UI, {});
      writeStore(STORAGE_UI, { ...ui, railOpen: state.railOpen });
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (!state.destroyed) fitDisplayMath(state.activeSlideEl);
      });
    }
  }

  function renderThumbRail() {
    if (!dom.thumbList) return;
    dom.thumbList.innerHTML = '';
    slides.forEach((slide, i) => {
      const li = document.createElement('li');
      li.className = 'ls-pl-thumb-item';
      const num = String(i + 1).padStart(2, '0');
      const title = slideShortTitle(slide, i);
      const thumbSrc = resolveAssetUrl(
        slide.thumb
        || (manifest.thumbsReady && manifest.thumbDir ? `${manifest.thumbDir}/s${num}.webp` : '')
        || slide.media?.src
        || slide.photo?.src
        || '',
        cfg
      );
      const isDark = Boolean(
        (slide.scene && slide.scene !== 'none')
        || slide.type === 'photo'
        || slide.type === 'media'
        || slide.type === 'opening'
        || slide.layout === 'field-card'
      );

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ls-pl-frame';
      btn.dataset.k = String(i);
      btn.title = `${num} · ${title}`;
      btn.setAttribute('aria-label', `Slide ${i + 1}: ${title}`);
      btn.innerHTML = `
        <span class="ls-pl-frame-win">
          <span class="ls-pl-frame-card${isDark ? ' is-dark' : ''}">
            <span class="ls-pl-frame-card-title">${escapeHtml(title)}</span>
          </span>
          ${thumbSrc ? `<img class="ls-pl-frame-img" src="${escapeHtml(thumbSrc)}" alt="Slide ${num} preview" loading="lazy">` : ''}
          <span class="ls-pl-frame-num">${num}</span>
          <span class="ls-pl-frame-ok" data-ok-mark hidden aria-label="Verified">✓</span>
        </span>
      `;
      const img = btn.querySelector('.ls-pl-frame-img');
      if (img) img.addEventListener('error', () => img.remove(), { signal });
      li.appendChild(btn);
      dom.thumbList.appendChild(li);
    });
    syncThumbStates();
  }

  function syncThumbStates() {
    if (!dom.thumbList) return;
    const buttons = dom.thumbList.querySelectorAll('.ls-pl-frame');
    buttons.forEach((btn, i) => {
      const isNow = i === state.at;
      btn.classList.toggle('is-active', isNow);
      btn.classList.toggle('is-seen', state.seen.has(i));
      if (isNow) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
      const okMark = btn.querySelector('[data-ok-mark]');
      if (okMark) okMark.hidden = !state.verified.has(i);
    });
    const activeBtn = buttons[state.at];
    if (activeBtn && state.railOpen && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }
  }

  /* ── Notes & Sources Drawer (LS-M4) ── */
  function syncDrawerAvailability() {
    const slide = slides[state.at];
    const { hasNotes, hasSources, sources } = getSlideDrawerContent(slide);
    const available = hasNotes || hasSources;
    if (dom.drawerBtn) dom.drawerBtn.hidden = !available;
    if (!available) {
      if (state.drawerOpen) setDrawerOpen(false);
      return;
    }
    if (dom.tabNotes) dom.tabNotes.hidden = !hasNotes;
    if (dom.tabSources) dom.tabSources.hidden = !hasSources;
    if (dom.sourcesCount) dom.sourcesCount.textContent = hasSources ? `(${sources.length})` : '';
    if (dom.drawerBtnLabel) dom.drawerBtnLabel.textContent = hasNotes ? 'Notes' : `Sources (${sources.length})`;
    if (state.drawerTab === 'notes' && !hasNotes) state.drawerTab = 'sources';
    if (state.drawerTab === 'sources' && !hasSources) state.drawerTab = 'notes';
    if (state.drawerOpen) renderDrawerBody();
  }

  function renderDrawerBody() {
    const slide = slides[state.at];
    if (!slide || !dom.drawerBody) return;
    const { hasNotes, hasExtraNotes, narrText, hasSources, sources } = getSlideDrawerContent(slide);
    const num = String(state.at + 1).padStart(2, '0');
    const title = slideShortTitle(slide, state.at);

    dom.tabNotes?.setAttribute('aria-selected', String(state.drawerTab === 'notes'));
    dom.tabSources?.setAttribute('aria-selected', String(state.drawerTab === 'sources'));

    const refHeader = `<p class="ls-pl-drawer-slide-ref">Slide ${num} · ${escapeHtml(title)}</p>`;

    if (state.drawerTab === 'notes') {
      if (!hasNotes) {
        dom.drawerBody.innerHTML = `${refHeader}<p class="ls-pl-drawer-empty">No reading notes for this slide.</p>`;
        return;
      }
      const narrParas = narrText
        ? narrText.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p.trim())}</p>`).join('')
        : '';
      const extraHtml = hasExtraNotes
        ? (typeof slide.notes === 'string'
          ? slide.notes
          : `${slide.notes.title ? `<h3>${escapeHtml(slide.notes.title)}</h3>` : ''}${(slide.notes.body || []).map((p) => `<p>${p}</p>`).join('')}`)
        : '';
      dom.drawerBody.innerHTML = `
        ${refHeader}
        <div class="ls-pl-notes-block">
          ${narrParas}
          ${extraHtml ? `<div class="ls-pl-notes-extra">${extraHtml}</div>` : ''}
        </div>
      `;
      typesetMath(dom.drawerBody);
      return;
    }

    if (!hasSources) {
      dom.drawerBody.innerHTML = `${refHeader}<p class="ls-pl-drawer-empty">No citations recorded for this slide.</p>`;
      return;
    }

    dom.drawerBody.innerHTML = `
      ${refHeader}
      <ol class="ls-pl-sources-list">
        ${sources.map((src, idx) => `
          <li class="ls-pl-source-item">
            <span class="ls-pl-source-num">${String(idx + 1).padStart(2, '0')}</span>
            <div>
              <span class="ls-pl-source-title">${escapeHtml(src.title)}</span>
              ${src.detail ? `<p class="ls-pl-source-detail">${src.detail}</p>` : ''}
              <div class="ls-pl-source-meta">
                ${src.url ? `<a class="ls-pl-source-link" href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.urlLabel || src.url.replace(/^https?:\/\//, ''))}</a>` : ''}
                ${src.date ? `<span>Verified ${escapeHtml(src.date)}</span>` : ''}
              </div>
            </div>
          </li>
        `).join('')}
      </ol>
    `;
    typesetMath(dom.drawerBody);
  }

  function setDrawerOpen(open, tab) {
    const slide = slides[state.at];
    const { hasNotes, hasSources } = getSlideDrawerContent(slide);
    if (open && !hasNotes && !hasSources) return;
    if (tab === 'notes' && hasNotes) state.drawerTab = 'notes';
    else if (tab === 'sources' && hasSources) state.drawerTab = 'sources';

    state.drawerOpen = Boolean(open);
    if (dom.drawer) dom.drawer.hidden = !state.drawerOpen;
    dom.drawerBtn?.setAttribute('aria-pressed', String(state.drawerOpen));
    if (state.drawerOpen) {
      if (state.isNarrow && state.railOpen) setRailOpen(false, { persist: false });
      renderDrawerBody();
    }
    syncBackdrop();
  }

  /* ── Stepped Slides & Earned-Reveal Gate ── */
  function stepsOf(slideEl) {
    return Number(slideEl?.dataset.steps || 0);
  }

  function owedReveal(slideEl) {
    if (!slideEl || state.step < stepsOf(slideEl)) return null;
    return slideEl.querySelector('[id$="-found"][hidden]');
  }

  function setStep(k) {
    const slideEl = state.activeSlideEl;
    if (!slideEl) return;
    const totalSteps = stepsOf(slideEl);
    state.step = Math.max(0, Math.min(totalSteps, k));
    slideEl.dataset.at = String(state.step);
    slideEl.querySelectorAll('[data-step]').forEach((node) => {
      node.classList.toggle('step-on', Number(node.dataset.step) <= state.step);
    });
    slideEl.querySelectorAll('[data-only]').forEach((node) => {
      node.classList.toggle('step-on', Number(node.dataset.only) === state.step);
    });
    const slide = slides[state.at];
    slide?.onStep?.(state.step, slideEl, publicApi);
    manifest.onStep?.(slide, state.step, slideEl, publicApi);
    syncProgressionChrome();
    fitDisplayMath(slideEl);
  }

  function syncProgressionChrome() {
    const slideEl = state.activeSlideEl;
    const total = slides.length;
    const num = String(Math.max(1, state.at + 1)).padStart(2, '0');
    const tot = String(Math.max(1, total)).padStart(2, '0');
    if (dom.counterText) dom.counterText.textContent = `${num} / ${tot}`;

    const totalSteps = stepsOf(slideEl);
    const owed = owedReveal(slideEl);
    if (dom.prevBtn) dom.prevBtn.disabled = state.at <= 0 && state.step <= 0;
    if (dom.nextBtn) dom.nextBtn.disabled = state.at >= total - 1 && state.step >= totalSteps && !owed;
    if (dom.stepChip) {
      dom.stepChip.hidden = totalSteps <= 0;
      if (totalSteps > 0) dom.stepChip.textContent = `Step ${state.step + 1} / ${totalSteps + 1}`;
    }
    if (dom.revealBtn) dom.revealBtn.hidden = !owed;
  }

  /* ── Dual Audio + Virtual-Script Narration Engine ── */
  function buildSlideAudioConfig(slide) {
    if (slide?.audio?.src) {
      const narr = getNarrationText(slide);
      const auto = (!slide.audio.captions?.length && narr) ? buildAutoCaptions(narr) : { captions: [], duration: 0 };
      return {
        mode: 'audio',
        src: resolveAssetUrl(slide.audio.src, cfg),
        duration: Number(slide.audio.duration || auto.duration || 0),
        captions: slide.audio.captions?.length ? slide.audio.captions : auto.captions,
        cues: slide.audio.cues || slide.cues || [],
      };
    }
    const narr = getNarrationText(slide);
    if (narr) {
      const auto = buildAutoCaptions(narr);
      return {
        mode: 'script',
        src: '',
        duration: Number(slide.narration?.duration || auto.duration),
        captions: slide.narration?.captions?.length ? slide.narration.captions : auto.captions,
        cues: slide.narration?.cues || slide.cues || [],
      };
    }
    return null;
  }

  function clearExperimentPause() {
    state.experimentPaused = false;
    if (dom.expBar) dom.expBar.hidden = true;
  }

  function stopAudio() {
    dom.audio?.pause();
    state.simPlaying = false;
    if (state.audioRaf) { cancelAnimationFrame(state.audioRaf); state.audioRaf = 0; }
    if (state.simRaf) { cancelAnimationFrame(state.simRaf); state.simRaf = 0; }
    dom.playBtn?.setAttribute('aria-pressed', 'false');
    if (dom.playIcon) dom.playIcon.innerHTML = PLAY_ICON;
    if (dom.captions) dom.captions.hidden = true;
    clearExperimentPause();
  }

  function currentNarrationTime() {
    if (!state.activeAudioSlide) return 0;
    return state.activeAudioSlide.mode === 'audio' ? (dom.audio?.currentTime || 0) : state.simTime;
  }

  function isNarrationPlaying() {
    if (!state.activeAudioSlide) return false;
    return state.activeAudioSlide.mode === 'audio' ? Boolean(dom.audio && !dom.audio.paused) : state.simPlaying;
  }

  function pauseNarrationOnly() {
    if (!state.activeAudioSlide) return;
    if (state.activeAudioSlide.mode === 'audio') {
      dom.audio?.pause();
      if (state.audioRaf) { cancelAnimationFrame(state.audioRaf); state.audioRaf = 0; }
    } else {
      state.simPlaying = false;
      if (state.simRaf) { cancelAnimationFrame(state.simRaf); state.simRaf = 0; }
    }
    dom.playBtn?.setAttribute('aria-pressed', 'false');
    if (dom.playIcon) dom.playIcon.innerHTML = PLAY_ICON;
  }

  function fireSlideCues(curSec) {
    const audioCfg = state.activeAudioSlide;
    const slideEl = state.activeSlideEl;
    if (!audioCfg?.cues?.length || !slideEl) return;

    audioCfg.cues.forEach((cue, idx) => {
      const at = Number(cue.at || 0);
      if (curSec >= at && !state.firedCues.has(idx)) {
        state.firedCues.add(idx);
        if (cue.sparkle) {
          slideEl.querySelectorAll('.ls-sparkle').forEach((sp) => {
            sp.classList.toggle('is-lit', sp.dataset.sparkle === cue.sparkle);
          });
        }
        if (cue.diagramState) {
          state.activeSlideHandle?.setState?.(cue.diagramState);
        }
        if (cue.pauseForExperiment && isNarrationPlaying()) {
          pauseNarrationOnly();
          state.experimentPaused = true;
          if (dom.expText && dom.expBar) {
            dom.expText.textContent = cue.pauseForExperiment;
            dom.expBar.hidden = false;
          }
        }
      }
    });
  }

  function syncCaptionText(curSec) {
    const audioCfg = state.activeAudioSlide;
    if (!dom.captions || !state.captionsOn || !audioCfg?.captions?.length || state.experimentPaused) {
      if (dom.captions) dom.captions.hidden = true;
      return;
    }
    const active = audioCfg.captions.find((c) => curSec >= c.start && curSec <= c.end)
      || (curSec > 0 ? audioCfg.captions.filter((c) => curSec >= c.start).slice(-1)[0] : null);
    if (active && (isNarrationPlaying() || curSec > 0)) {
      if (dom.captionsText) dom.captionsText.textContent = active.text;
      dom.captions.hidden = false;
    } else {
      dom.captions.hidden = true;
    }
  }

  function renderAudioTicks(audioCfg) {
    if (!dom.scrubberTicks) return;
    dom.scrubberTicks.innerHTML = '';
    const dur = (audioCfg?.mode === 'audio' ? dom.audio?.duration : 0) || state.audioDuration || 0;
    if (!audioCfg?.cues?.length || !dur) return;
    audioCfg.cues.forEach((cue, idx) => {
      const pct = Math.max(0, Math.min(100, (Number(cue.at) / dur) * 100));
      const tick = document.createElement('button');
      tick.type = 'button';
      tick.className = `ls-pl-tick${cue.pauseForExperiment ? ' is-exp' : ''}`;
      tick.dataset.cueIdx = String(idx);
      tick.dataset.cueAt = String(cue.at);
      tick.style.left = `${pct.toFixed(1)}%`;
      tick.title = `${fmtTime(cue.at)} · ${cue.label || 'Cue'}`;
      tick.setAttribute('aria-label', `Jump to ${fmtTime(cue.at)}: ${cue.label || 'Cue'}`);
      tick.addEventListener('click', (e) => {
        e.stopPropagation();
        seekAudio(Number(cue.at));
      }, { signal });
      dom.scrubberTicks.appendChild(tick);
    });
  }

  function syncAudioUi() {
    const audioCfg = state.activeAudioSlide;
    const dur = (audioCfg?.mode === 'audio' ? dom.audio?.duration : 0) || state.audioDuration || 0;
    const cur = currentNarrationTime();
    const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    if (dom.scrubberFill) dom.scrubberFill.style.width = `${pct.toFixed(2)}%`;
    if (dom.scrubberThumb) dom.scrubberThumb.style.left = `${pct.toFixed(2)}%`;
    dom.scrubber?.setAttribute('aria-valuenow', String(Math.round(pct)));
    if (dom.timeLabel) dom.timeLabel.textContent = `${fmtTime(cur)} / ${fmtTime(dur)}`;
    dom.scrubberTicks?.querySelectorAll('.ls-pl-tick').forEach((tick) => {
      tick.classList.toggle('is-fired', cur >= Number(tick.dataset.cueAt));
    });
    fireSlideCues(cur);
    syncCaptionText(cur);
  }

  function seekAudio(sec) {
    const audioCfg = state.activeAudioSlide;
    const dur = (audioCfg?.mode === 'audio' ? dom.audio?.duration : 0) || state.audioDuration || 0;
    if (!dur) return;
    const clamped = Math.max(0, Math.min(dur, sec));
    clearExperimentPause();
    state.firedCues = new Set();
    (audioCfg.cues || []).forEach((c, idx) => {
      if (Number(c.at || 0) < clamped) state.firedCues.add(idx);
    });
    if (audioCfg.mode === 'audio' && dom.audio) dom.audio.currentTime = clamped;
    else state.simTime = clamped;
    syncAudioUi();
  }

  function onNarrationEnded() {
    const audioCfg = state.activeAudioSlide;
    if (audioCfg?.cues?.length && !state.experimentPaused) {
      const pendingExpIdx = audioCfg.cues.findIndex((c, idx) => c.pauseForExperiment && !state.firedCues.has(idx));
      if (pendingExpIdx >= 0) {
        const cue = audioCfg.cues[pendingExpIdx];
        state.firedCues.add(pendingExpIdx);
        pauseNarrationOnly();
        state.experimentPaused = true;
        if (dom.expText && dom.expBar) {
          dom.expText.textContent = cue.pauseForExperiment;
          dom.expBar.hidden = false;
        }
        syncAudioUi();
        return;
      }
    }
    pauseNarrationOnly();
    syncAudioUi();
    if (state.autoPlay && !state.experimentPaused && state.at < slides.length - 1) {
      const nextSlide = slides[state.at + 1];
      const autoNext = nextSlide?.type !== 'video-screening';
      scheduleTimer(() => {
        if (state.autoPlay && !isNarrationPlaying() && !state.experimentPaused) {
          goTo(state.at + 1, { autoStartAudio: autoNext });
        }
      }, 900);
    }
  }

  function tickAudioClock() {
    if (state.destroyed || !state.activeAudioSlide || state.activeAudioSlide.mode !== 'audio' || !dom.audio || dom.audio.paused || dom.audio.ended) {
      state.audioRaf = 0;
      return;
    }
    syncAudioUi();
    state.audioRaf = requestAnimationFrame(tickAudioClock);
  }

  function tickSimClock(now) {
    if (state.destroyed || !state.simPlaying || !state.activeAudioSlide || state.activeAudioSlide.mode !== 'script') {
      state.simRaf = 0;
      return;
    }
    const dt = Math.min(0.25, (now - state.simLastTs) / 1000) * SPEEDS[state.speedIdx];
    state.simLastTs = now;
    state.simTime = Math.min(state.audioDuration, state.simTime + dt);
    syncAudioUi();
    if (state.simTime >= state.audioDuration) {
      onNarrationEnded();
      return;
    }
    state.simRaf = requestAnimationFrame(tickSimClock);
  }

  async function startNarration() {
    const audioCfg = state.activeAudioSlide;
    if (!audioCfg || state.destroyed) return;
    clearExperimentPause();
    if (audioCfg.mode === 'audio' && dom.audio) {
      try {
        if (dom.audio.ended) {
          dom.audio.currentTime = 0;
          state.firedCues = new Set();
        }
        dom.audio.playbackRate = SPEEDS[state.speedIdx];
        dom.audio.muted = state.muted;
        await dom.audio.play();
        if (state.destroyed || state.activeAudioSlide !== audioCfg) return;
        dom.playBtn?.setAttribute('aria-pressed', 'true');
        if (dom.playIcon) dom.playIcon.innerHTML = PAUSE_ICON;
        syncAudioUi();
        if (!state.audioRaf) state.audioRaf = requestAnimationFrame(tickAudioClock);
      } catch (err) {
        reportDiagnostic('AUDIO_PLAY_FAILED', 'lesson-player', err?.message || 'Playback blocked or failed', 'warn');
        dom.playBtn?.setAttribute('aria-pressed', 'false');
        if (dom.playIcon) dom.playIcon.innerHTML = PLAY_ICON;
      }
    } else {
      if (state.simTime >= state.audioDuration) {
        state.simTime = 0;
        state.firedCues = new Set();
      }
      state.simPlaying = true;
      state.simLastTs = performance.now();
      dom.playBtn?.setAttribute('aria-pressed', 'true');
      if (dom.playIcon) dom.playIcon.innerHTML = PAUSE_ICON;
      syncAudioUi();
      state.simRaf = requestAnimationFrame(tickSimClock);
    }
  }

  async function toggleAudioPlay() {
    if (!state.activeAudioSlide) return;
    if (!isNarrationPlaying()) await startNarration();
    else pauseNarrationOnly();
  }

  function setupSlideAudio(slide, { autoStart = false } = {}) {
    stopAudio();
    const audioCfg = buildSlideAudioConfig(slide);
    state.activeAudioSlide = audioCfg;
    state.simTime = 0;
    state.firedCues = new Set();
    if (dom.scrubberTicks) dom.scrubberTicks.innerHTML = '';
    if (dom.scrubberFill) dom.scrubberFill.style.width = '0%';
    if (dom.scrubberThumb) dom.scrubberThumb.style.left = '0%';
    dom.scrubber?.setAttribute('aria-valuenow', '0');

    if (!audioCfg) {
      if (dom.audioCluster) dom.audioCluster.hidden = true;
      dom.audio?.removeAttribute('src');
      return;
    }

    if (dom.audioCluster) dom.audioCluster.hidden = false;
    if (audioCfg.mode === 'audio' && dom.audio) {
      dom.audio.src = audioCfg.src;
      dom.audio.playbackRate = SPEEDS[state.speedIdx];
      dom.audio.muted = state.muted;
    } else {
      dom.audio?.removeAttribute('src');
      state.captionsOn = true;
    }
    dom.ccBtn?.setAttribute('aria-pressed', String(state.captionsOn));
    dom.autoBtn?.setAttribute('aria-pressed', String(state.autoPlay));
    state.audioDuration = Number(audioCfg.duration || 0);
    if (dom.timeLabel) dom.timeLabel.textContent = `0:00 / ${fmtTime(state.audioDuration)}`;
    renderAudioTicks(audioCfg);
    syncCaptionText(0);
    if (autoStart) startNarration();
  }

  /* ── Fullscreen Presentation Mode (2.5s idle fade) ── */
  function resetFsIdle() {
    rootEl.classList.remove('is-fs-idle');
    if (state.fsIdleTimer) {
      clearTimeout(state.fsIdleTimer);
      state.fsIdleTimer = null;
    }
    if (state.fullscreen) {
      state.fsIdleTimer = scheduleTimer(() => {
        if (state.fullscreen) rootEl.classList.add('is-fs-idle');
      }, 2500);
    }
  }

  function applyFullscreenUi(active) {
    const was = state.fullscreen;
    state.fullscreen = Boolean(active);
    if (state.fullscreen && !was) state.railWasOpenBeforeFs = state.railOpen;
    rootEl.classList.toggle('is-fullscreen', state.fullscreen);
    if (!state.fullscreen) {
      rootEl.classList.remove('is-fs-idle');
      if (was && !state.isNarrow) setRailOpen(state.railWasOpenBeforeFs, { persist: false });
    }
    dom.fullscreenBtn?.setAttribute('aria-pressed', String(state.fullscreen));
    if (dom.fsIcon) dom.fsIcon.innerHTML = state.fullscreen ? FS_EXIT_ICON : FS_ENTER_ICON;
    resetFsIdle();
    scheduleTimer(() => fitDisplayMath(state.activeSlideEl), 120);
  }

  function toggleFullscreen(force) {
    const target = typeof force === 'boolean' ? force : !state.fullscreen;
    if (target) {
      applyFullscreenUi(true);
      if (typeof document !== 'undefined' && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch((err) => {
          reportDiagnostic('FULLSCREEN_REQUEST_DENIED', 'lesson-player', err?.message, 'warn');
        });
      }
    } else {
      if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch((err) => {
          reportDiagnostic('FULLSCREEN_EXIT_ERROR', 'lesson-player', err?.message, 'warn');
        });
      }
      applyFullscreenUi(false);
    }
  }

  /* ── Next-Slide Idle Prefetch ── */
  function prefetchUpcomingSlide(idx) {
    if (idx + 1 >= slides.length || typeof window === 'undefined') return;
    const nextSlide = slides[idx + 1];
    const scheduleIdle = window.requestIdleCallback || ((fn) => scheduleTimer(fn, 160));
    scheduleIdle(() => {
      if (state.destroyed) return;
      const urls = [
        nextSlide?.plate?.src,
        nextSlide?.media?.src,
        nextSlide?.photo?.src,
        nextSlide?.beforeAfter?.beforeSrc,
        nextSlide?.beforeAfter?.afterSrc,
      ].filter(Boolean);
      urls.forEach((raw) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = resolveAssetUrl(raw, cfg);
      });
    });
  }

  /* ── Optional Pluggable Shared 3D Scene Provider (`config.extensions.sceneProvider`) ── */
  async function mountOptionalSceneProvider() {
    const deckUsesScene = slides.some((s) => (s.scene && s.scene !== 'none') || s.sharedScenePreset);
    if (!deckUsesScene || !dom.sharedScene) return;

    const provider = cfg.extensions?.sceneProvider || manifest.sharedScene || null;
    if (!provider) return;

    dom.sharedScene.hidden = false;
    try {
      let mountFn = null;
      if (typeof provider === 'string') {
        const mod = await import(provider);
        mountFn = mod.mountScene || mod.default;
      } else if (typeof provider === 'function') {
        mountFn = provider;
      } else if (typeof provider.mount === 'function') {
        mountFn = provider.mount.bind(provider);
      } else if (typeof provider.mountScene === 'function') {
        mountFn = provider.mountScene.bind(provider);
      }
      if (typeof mountFn === 'function' && !state.destroyed) {
        state.sharedSceneHandle = await mountFn(dom.sharedScene, manifest.sharedScene || {}, {
          config: cfg,
          player: publicApi,
          signal,
        });
        rootEl.classList.add('is-scene-ready');
        state.sharedSceneHandle?.onEnter?.(slides[state.at], state.at, state.activeSlideEl, publicApi);
      }
    } catch (err) {
      reportDiagnostic('SCENE_PROVIDER_MOUNT_ERROR', 'lesson-player', err?.message || String(err));
    }
  }

  /* ── Navigation Core (Explicit `activeSlideHandle.destroy()` on Slide Exit) ── */
  function goTo(targetIdx, { fromEnd = false, updateUrl = true, autoStartAudio = false } = {}) {
    if (state.destroyed || !slides.length) return;
    const i = Math.max(0, Math.min(slides.length - 1, Number(targetIdx) || 0));
    if (i === state.at && state.activeSlideHandle) return;

    // Cleanly tear down previous slide listeners, timers, observers & child kits
    if (state.at >= 0 && slides[state.at]) {
      slides[state.at].onLeave?.(state.activeSlideEl, publicApi);
    }
    if (state.activeSlideHandle) {
      state.activeSlideHandle.destroy();
      state.activeSlideHandle = null;
      state.activeSlideEl = null;
    }

    state.at = i;
    state.seen.add(i);
    const slide = slides[i];

    const slideCtx = {
      index: i,
      totalSlides: slides.length,
      lesson: manifest,
      config: cfg,
      assetUrl: (u) => resolveAssetUrl(u, cfg),
      pauseNarration: () => { if (isNarrationPlaying()) pauseNarrationOnly(); },
      onNextSlide: () => next(),
      onCheckVerified: (slideIdx, checkId) => {
        state.verified.add(slideIdx);
        saveLessonProgress({ verifiedChecks: [...state.verified] });
        const checks = readStore(STORAGE_CHECKS, {});
        checks[`${manifest.id}:${checkId}`] = true;
        writeStore(STORAGE_CHECKS, checks);
        syncThumbStates();
      },
      onQuizSubmit: (slideIdx, result) => {
        state.verified.add(slideIdx);
        saveLessonProgress({ verifiedChecks: [...state.verified], quiz: result });
        const done = new Set(readStore(STORAGE_DONE, []));
        if (result && result.score / Math.max(1, result.total) >= 0.7) {
          done.add(manifest.id);
          writeStore(STORAGE_DONE, [...done]);
        }
        syncThumbStates();
      },
    };

    const handle = renderSlide(slide, slideCtx);
    state.activeSlideHandle = handle;
    state.activeSlideEl = handle.el;

    if (handle.el) {
      handle.el.classList.add('is-on');
    }

    if (dom.slides) {
      dom.slides.innerHTML = '';
      if (handle.el) dom.slides.appendChild(handle.el);
    }

    rootEl.dataset.scene = slide.scene || (slide.sharedScenePreset ? 'right' : 'none');
    rootEl.classList.toggle('at-cover', i === 0);

    if (state.isNarrow && state.railOpen) setRailOpen(false, { persist: false });
    if (state.isNarrow && dom.main) dom.main.scrollTop = 0;

    state.step = 0;
    if (stepsOf(handle.el) > 0 || handle.el?.querySelector?.('[data-step], [data-only]')) {
      setStep(fromEnd ? stepsOf(handle.el) : 0);
    }

    state.sharedSceneHandle?.onEnter?.(slide, i, handle.el, publicApi);
    slide.onEnter?.(handle.el, publicApi);
    manifest.onEnter?.(slide, i, handle.el, publicApi);

    setupSlideAudio(slide, { autoStart: autoStartAudio });
    syncDrawerAvailability();
    syncProgressionChrome();
    syncThumbStates();
    typesetMath(handle.el);
    fitDisplayMath(handle.el);
    saveLessonProgress({ lastSlide: i });
    if (updateUrl) syncUrl(i);
    prefetchUpcomingSlide(i);
  }

  function next() {
    if (state.destroyed) return;
    const slideEl = state.activeSlideEl;
    const totalSteps = stepsOf(slideEl);
    if (state.step < totalSteps) {
      setStep(state.step + 1);
      return;
    }
    const owed = owedReveal(slideEl);
    if (owed) {
      owed.hidden = false;
      syncProgressionChrome();
      return;
    }
    if (state.at < slides.length - 1) goTo(state.at + 1);
  }

  function prev() {
    if (state.destroyed) return;
    const slideEl = state.activeSlideEl;
    if (state.step > 0 && stepsOf(slideEl) > 0) {
      setStep(state.step - 1);
      return;
    }
    if (state.at > 0) goTo(state.at - 1, { fromEnd: true });
  }

  function getState() {
    return {
      lessonId: manifest.id,
      slideIndex: state.at,
      totalSlides: slides.length,
      count: slides.length,
      step: state.step,
      railOpen: state.railOpen,
      drawerOpen: state.drawerOpen,
      fullscreen: state.fullscreen,
      captionsOn: state.captionsOn,
      autoPlay: state.autoPlay,
      muted: state.muted,
      theme: rootEl.dataset.lsTheme || cfg.theme,
      seenCount: state.seen.size,
      verifiedCount: state.verified.size,
    };
  }

  /* ── MutationObserver for Earned-Reveal Elements ── */
  let revealObserver = null;
  if (typeof MutationObserver === 'function' && dom.slides) {
    revealObserver = new MutationObserver(() => {
      if (!state.destroyed) syncProgressionChrome();
    });
    revealObserver.observe(dom.slides, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }

  /* ── Event Bindings (All Scoped to `signal` for Deterministic Teardown) ── */
  dom.prevBtn?.addEventListener('click', prev, { signal });
  dom.nextBtn?.addEventListener('click', next, { signal });
  dom.revealBtn?.addEventListener('click', () => {
    const owed = owedReveal(state.activeSlideEl);
    if (owed) owed.hidden = false;
    syncProgressionChrome();
  }, { signal });

  dom.counterBtn?.addEventListener('click', () => setRailOpen(!state.railOpen), { signal });
  dom.railClose?.addEventListener('click', () => setRailOpen(false), { signal });
  dom.backdrop?.addEventListener('click', () => {
    if (state.drawerOpen) setDrawerOpen(false);
    if (state.isNarrow && state.railOpen) setRailOpen(false, { persist: false });
  }, { signal });

  dom.thumbList?.addEventListener('click', (e) => {
    const btn = e.target.closest('button.ls-pl-frame[data-k]');
    if (btn) goTo(Number(btn.dataset.k));
  }, { signal });

  // Resizable thumbnail rail seam
  if (dom.seam) {
    let dragStart = null;
    let moved = false;
    dom.seam.addEventListener('pointerdown', (e) => {
      if (state.isNarrow) return;
      dragStart = { x: e.clientX, w: state.railOpen ? state.railWidth : 0 };
      moved = false;
      dom.seam.setPointerCapture(e.pointerId);
      rootEl.classList.add('is-resizing');
    }, { signal });
    dom.seam.addEventListener('pointermove', (e) => {
      if (!dragStart) return;
      const dx = e.clientX - dragStart.x;
      if (Math.abs(dx) > 4) moved = true;
      if (!moved) return;
      const nextW = dragStart.w + dx;
      if (nextW < 92) {
        if (state.railOpen) setRailOpen(false, { persist: false });
      } else {
        if (!state.railOpen) setRailOpen(true, { persist: false });
        applyRailWidth(nextW, false);
      }
    }, { signal });
    const endDrag = () => {
      if (!dragStart) return;
      rootEl.classList.remove('is-resizing');
      if (moved) {
        if (state.railOpen) applyRailWidth(state.railWidth, true);
        else setRailOpen(false, { persist: true });
      } else {
        setRailOpen(!state.railOpen);
      }
      dragStart = null;
      moved = false;
    };
    dom.seam.addEventListener('pointerup', endDrag, { signal });
    dom.seam.addEventListener('pointercancel', endDrag, { signal });
    dom.seam.addEventListener('dblclick', () => {
      applyRailWidth(DEFAULT_RAIL_W, true);
      setRailOpen(true, { persist: true });
    }, { signal });
    dom.seam.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setRailOpen(!state.railOpen);
      }
    }, { signal });
  }

  // Drawer tabs & toggle
  dom.drawerBtn?.addEventListener('click', () => setDrawerOpen(!state.drawerOpen), { signal });
  dom.drawerClose?.addEventListener('click', () => {
    setDrawerOpen(false);
    dom.drawerBtn?.focus({ preventScroll: true });
  }, { signal });
  dom.tabNotes?.addEventListener('click', () => { state.drawerTab = 'notes'; renderDrawerBody(); }, { signal });
  dom.tabSources?.addEventListener('click', () => { state.drawerTab = 'sources'; renderDrawerBody(); }, { signal });

  // Narration controls
  dom.playBtn?.addEventListener('click', toggleAudioPlay, { signal });
  dom.speedBtn?.addEventListener('click', () => {
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    const rate = SPEEDS[state.speedIdx];
    if (dom.audio) dom.audio.playbackRate = rate;
    dom.speedBtn.textContent = `${rate}×`;
    dom.speedBtn.classList.toggle('is-fast', rate !== 1);
    dom.speedBtn.setAttribute('aria-label', `Playback speed ${rate}x`);
  }, { signal });
  dom.muteBtn?.addEventListener('click', () => {
    state.muted = !state.muted;
    if (dom.audio) dom.audio.muted = state.muted;
    dom.muteBtn.setAttribute('aria-pressed', String(state.muted));
    if (dom.muteIcon) dom.muteIcon.innerHTML = state.muted ? VOL_MUTE_ICON : VOL_ON_ICON;
  }, { signal });
  dom.ccBtn?.addEventListener('click', () => {
    state.captionsOn = !state.captionsOn;
    dom.ccBtn.setAttribute('aria-pressed', String(state.captionsOn));
    syncCaptionText(currentNarrationTime());
  }, { signal });
  dom.autoBtn?.addEventListener('click', () => {
    state.autoPlay = !state.autoPlay;
    dom.autoBtn.setAttribute('aria-pressed', String(state.autoPlay));
  }, { signal });
  dom.expContinue?.addEventListener('click', () => {
    clearExperimentPause();
    startNarration();
  }, { signal });
  dom.slides?.addEventListener('ls:pause-narration', () => {
    if (isNarrationPlaying()) pauseNarrationOnly();
  }, { signal });

  dom.audio?.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(dom.audio.duration)) state.audioDuration = dom.audio.duration;
    renderAudioTicks(state.activeAudioSlide);
    syncAudioUi();
  }, { signal });
  dom.audio?.addEventListener('timeupdate', syncAudioUi, { signal });
  dom.audio?.addEventListener('ended', onNarrationEnded, { signal });

  if (dom.scrubber) {
    let scrubbing = false;
    const scrubToClientX = (clientX) => {
      const rect = dom.scrubber.getBoundingClientRect();
      const dur = (state.activeAudioSlide?.mode === 'audio' ? dom.audio?.duration : 0) || state.audioDuration || 0;
      if (!rect.width || !dur) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      seekAudio(ratio * dur);
    };
    dom.scrubber.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.ls-pl-tick')) return;
      scrubbing = true;
      dom.scrubber.setPointerCapture(e.pointerId);
      scrubToClientX(e.clientX);
    }, { signal });
    dom.scrubber.addEventListener('pointermove', (e) => { if (scrubbing) scrubToClientX(e.clientX); }, { signal });
    dom.scrubber.addEventListener('pointerup', () => { scrubbing = false; }, { signal });
    dom.scrubber.addEventListener('pointercancel', () => { scrubbing = false; }, { signal });
    dom.scrubber.addEventListener('keydown', (e) => {
      const dur = (state.activeAudioSlide?.mode === 'audio' ? dom.audio?.duration : 0) || state.audioDuration || 0;
      if (!dur) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); seekAudio(currentNarrationTime() + 5); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); seekAudio(currentNarrationTime() - 5); }
    }, { signal });
  }

  // Native <dialog closedby="any"> Shortcuts Modal + Safari backdrop fallback
  dom.shortcutsBtn?.addEventListener('click', () => {
    if (dom.shortcutsDialog && !dom.shortcutsDialog.open) dom.shortcutsDialog.showModal();
  }, { signal });
  dom.shortcutsClose?.addEventListener('click', () => dom.shortcutsDialog?.close(), { signal });
  if (dom.shortcutsDialog && typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    dom.shortcutsDialog.addEventListener('click', (event) => {
      if (event.target !== dom.shortcutsDialog) return;
      const rect = dom.shortcutsDialog.getBoundingClientRect();
      const inside = rect.top <= event.clientY && event.clientY <= rect.top + rect.height
        && rect.left <= event.clientX && event.clientX <= rect.left + rect.width;
      if (!inside) dom.shortcutsDialog.close();
    }, { signal });
  }

  // Fullscreen & Idle Fade
  dom.fullscreenBtn?.addEventListener('click', () => toggleFullscreen(), { signal });
  if (typeof document !== 'undefined') {
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && state.fullscreen) applyFullscreenUi(false);
    }, { signal });
  }

  if (typeof window !== 'undefined') {
    for (const ev of ['pointermove', 'pointerdown', 'keydown']) {
      window.addEventListener(ev, () => {
        if (state.fullscreen) resetFsIdle();
      }, { capture: true, passive: true, signal });
    }

    if (typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(max-width: 1024px)');
      mq.addEventListener('change', (e) => {
        state.isNarrow = e.matches;
        if (state.isNarrow) setRailOpen(false, { persist: false });
        else {
          const ui = readStore(STORAGE_UI, {});
          setRailOpen(ui.railOpen !== false, { persist: false });
        }
      }, { signal });
    }

    window.addEventListener('resize', () => fitDisplayMath(state.activeSlideEl), { signal });

    // Global Keyboard Navigation & Strict Escape Unwind Order
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        if (dom.shortcutsDialog?.open) return;
        if (state.drawerOpen) {
          e.preventDefault();
          setDrawerOpen(false);
          dom.drawerBtn?.focus({ preventScroll: true });
          return;
        }
        if (state.isNarrow && state.railOpen) {
          e.preventDefault();
          setRailOpen(false, { persist: false });
          return;
        }
        if (state.fullscreen) {
          e.preventDefault();
          toggleFullscreen(false);
        }
        return;
      }

      if (e.defaultPrevented || dom.shortcutsDialog?.open) return;
      const targetEl = e.target instanceof Element ? e.target : null;
      if (targetEl?.closest('input, textarea, select, [contenteditable="true"], [role="slider"]')) return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        prev();
      } else if (e.key === '[') {
        e.preventDefault();
        setRailOpen(!state.railOpen);
      } else if (e.key === '?') {
        e.preventDefault();
        if (dom.shortcutsDialog && !dom.shortcutsDialog.open) dom.shortcutsDialog.showModal();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'n' || e.key === 'N') {
        const { hasNotes } = getSlideDrawerContent(slides[state.at]);
        if (hasNotes) {
          e.preventDefault();
          setDrawerOpen(!(state.drawerOpen && state.drawerTab === 'notes'), 'notes');
        }
      } else if (e.key === 's' || e.key === 'S') {
        const { hasSources } = getSlideDrawerContent(slides[state.at]);
        if (hasSources) {
          e.preventDefault();
          setDrawerOpen(!(state.drawerOpen && state.drawerTab === 'sources'), 'sources');
        }
      } else if (e.key === ' ' && state.activeAudioSlide && !targetEl?.closest('button, a')) {
        e.preventDefault();
        toggleAudioPlay();
      } else if ((e.key === 'm' || e.key === 'M') && state.activeAudioSlide) {
        e.preventDefault();
        dom.muteBtn?.click();
      } else if ((e.key === 'c' || e.key === 'C') && state.activeAudioSlide) {
        e.preventDefault();
        dom.ccBtn?.click();
      }
    }, { signal });
  }

  /* ── Complete Lifecycle Teardown ── */
  function destroy() {
    if (state.destroyed) return;
    state.destroyed = true;
    stopAudio();
    for (const id of activeTimers) clearTimeout(id);
    activeTimers.clear();
    if (state.fsIdleTimer) {
      clearTimeout(state.fsIdleTimer);
      state.fsIdleTimer = null;
    }
    revealObserver?.disconnect();
    revealObserver = null;
    ac.abort();

    if (state.activeSlideHandle) {
      state.activeSlideHandle.destroy();
      state.activeSlideHandle = null;
      state.activeSlideEl = null;
    }
    if (state.sharedSceneHandle) {
      state.sharedSceneHandle.destroy?.();
      state.sharedSceneHandle.dispose?.();
      state.sharedSceneHandle = null;
    }
    if (dom.slides) dom.slides.innerHTML = '';
    if (dom.thumbList) dom.thumbList.innerHTML = '';
    if (typeof window !== 'undefined' && window.LessonStudioPlayer === publicApi) {
      delete window.LessonStudioPlayer;
    }
  }

  const publicApi = {
    goTo,
    go: goTo,
    next,
    prev,
    getState,
    getSlideCount: () => slides.length,
    get count() {
      return slides.length;
    },
    setTheme: (themeNameOrCssHref, labelOverride = '') => setTheme(themeNameOrCssHref, rootEl, labelOverride),
    destroy,
  };

  if (typeof window !== 'undefined') {
    window.LessonStudioPlayer = publicApi;
  }

  /* ── Initial Render & Boot ── */
  const ui = readStore(STORAGE_UI, {});
  if (ui.railWidth) applyRailWidth(ui.railWidth, false);
  setRailOpen(state.isNarrow ? false : (ui.railOpen !== false), { persist: false });
  renderThumbRail();
  manifest.setup?.(publicApi);

  const initialSlideParam = typeof window !== 'undefined'
    ? Number(new URLSearchParams(window.location.search).get('slide') || 0)
    : 0;
  const startIdx = initialSlideParam >= 1
    ? Math.min(Math.max(0, slides.length - 1), initialSlideParam - 1)
    : Math.max(0, Math.min(Math.max(0, slides.length - 1), Number(savedProgress.lastSlide || 0)));

  if (slides.length) {
    goTo(startIdx, { updateUrl: initialSlideParam >= 1 });
    mountOptionalSceneProvider();
  }

  return publicApi;
}

/**
 * Standalone URL bootstrap helper used by `player.html`:
 * Reads `?theme=`, `?spec=<url>`, or `?lesson=<id>` and mounts the player cleanly.
 */
export async function bootstrapPlayerFromUrl(rootEl, {
  config = {},
  lessonSpecTemplate = (lessonId) => `/content/lessons/${encodeURIComponent(lessonId)}/spec.json`,
} = {}) {
  const params = new URLSearchParams(window.location.search);
  const themeParam = (params.get('theme') || '').trim();
  const specParam = (params.get('spec') || '').trim();
  const lessonParam = (params.get('lesson') || '').trim();

  if (themeParam) {
    setTheme(themeParam, rootEl);
  }

  const specUrl = specParam || (lessonParam ? lessonSpecTemplate(lessonParam) : '');
  if (!specUrl) {
    const demoSpec = {
      id: 'demo-intro',
      code: 'LS 101',
      title: 'Lesson Studio · 16:9 Interactive Player',
      slides: [
        {
          id: 's01',
          type: 'cover',
          heading: 'Lesson Studio Interactive 16:9 Stage',
          body: [
            'Pass <code>?spec=/path/to/spec.json</code> or <code>?lesson=&lt;id&gt;</code> in the URL to load any course deck.',
            'Switch visual themes live with <code>?theme=editorial-monograph</code>, <code>?theme=blueprint-technical</code>, <code>?theme=clean-studio</code>, or any compiled <code>DESIGN.md</code> stylesheet URL.',
          ],
        },
        {
          id: 's02',
          type: 'check',
          heading: 'Quick Check',
          question: 'Which CSS cascade layer ensures project DESIGN.md tokens override Lesson Studio core styles cleanly?',
          options: [
            { label: '<code>@layer ls.theme</code> declared last in the canonical layer order', right: true },
            { label: 'Inline <code>!important</code> declarations on every slide element', miss: 'Lesson Studio avoids !important rules by ordering @layer ls.theme last.' },
            { label: 'Forking and editing core stylesheets directly', miss: 'Core stylesheets stay untouched; themes compile from DESIGN.md into @layer ls.theme.' },
          ],
          why: 'Declaring @layer ls.tokens, ls.base, ls.player, ls.kit, ls.theme guarantees deterministic overrides.',
        },
        {
          id: 's03',
          type: 'summary',
          layout: 'field-card',
          heading: 'Ready to Author',
          bullets: [
            'Edit DESIGN.md and run compile-design-md.mjs to validate 40 WCAG 2.1 AA pairs.',
            'Author declarative spec.json lessons across 19 core slide types and 9 interactive labs.',
            'Use keyboard navigation (← / →, [, N, S, F, ?) or press Space to preview narrated captions.',
          ],
          finishLabel: 'Reload Demo →',
          finishHref: '?slide=1',
        },
      ],
    };
    return mountLessonPlayer(rootEl, demoSpec, { ...config, theme: themeParam || config.theme || 'editorial-monograph' });
  }

  const response = await fetch(specUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch lesson spec from ${specUrl} (HTTP ${response.status}).`);
  }
  const rawSpec = await response.json();
  const mergedCfg = mergeDomainConfig({ ...config, ...(themeParam && BUILTIN_THEMES.has(themeParam) ? { theme: themeParam } : {}) });
  const manifest = specToPlayerManifest(rawSpec, { config: mergedCfg });
  return mountLessonPlayer(rootEl, manifest, mergedCfg);
}
