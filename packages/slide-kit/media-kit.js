/**
 * Lesson Studio · Mountable Media Players Kit (media-kit.js)
 *
 * Implements DESIGN_SYSTEM.md & COMPONENT_GUIDE.md Family 07:
 *   LS-A1 mountVoiceBar              — Instructor voice narrator bar with speed, mute & captions
 *   LS-A2 mountYouTubeScreeningRoom  — Privacy-first click-to-load `youtube-nocookie.com` screening
 *                                      room with `watchFor[]` briefing, `segments[]` auto-skip
 *                                      Highlight Reel, and timed clickable sparkles (`R-SYS-20`)
 *   LS-A3 mountVideoPlayer           — First-party self-hosted `<video>` with `-1f`/`+1f` frame
 *                                      stepping, WebVTT captions, chapter cues & transcript
 *
 * Every mount function returns `{ el, destroy, ... }` and cleans up all listeners/timers/observers.
 */

import { resolveAssetUrl } from './asset-url.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function fmtSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function getAssetSrc(url, ctx) {
  if (!url) return '';
  if (typeof ctx?.assetUrl === 'function') return ctx.assetUrl(url);
  return resolveAssetUrl(url, ctx?.config || null);
}

/** Extract bare 11-char YouTube video ID from an ID or URL (watch, youtu.be, embed, shorts). */
export function extractYouTubeId(input) {
  const s = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

let ytApiPromise = null;
function loadYouTubeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window unavailable'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    const timer = setTimeout(() => {
      ytApiPromise = null;
      reject(new Error('YouTube IFrame API timeout'));
    }, 10000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      prev?.();
      resolve(window.YT);
    };
    const sc = document.createElement('script');
    sc.src = 'https://www.youtube.com/iframe_api';
    sc.async = true;
    sc.onerror = () => {
      clearTimeout(timer);
      ytApiPromise = null;
      reject(new Error('YouTube API blocked'));
    };
    document.head.appendChild(sc);
  });
  return ytApiPromise;
}

/**
 * LS-A2: Privacy-First Click-to-Load YouTube Screening Room (`youtube-nocookie.com`).
 * Zero third-party cookies before click (`R-SYS-20`), pre-watch `overview` + `watchFor[]`
 * briefing, curated `segments[]` auto-skipping Highlight Reel, and clickable timed sparkles.
 */
export function mountYouTubeScreeningRoom(host, spec = {}, ctx = {}) {
  const {
    videos = [],
    video = null,
    rebateLeft = 'SCREENING ROOM · YOUTUBE',
    rebateRight = 'PRIVACY FACADE',
    fullBleed = false,
    heading = '',
  } = spec;

  const list = videos.length ? videos : (video ? [video] : []);
  if (!list.length) return { el: null, selectVideo() {}, jumpTo() {}, destroy() {} };

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  let activeIdx = 0;
  let pollTimer = null;
  let toastTimer = null;
  let ytPlayer = null;
  let playMode = 'full'; // 'highlights' | 'full'
  let currentSegIdx = 0;
  let skipLockUntil = 0;
  let stageAc = null;
  let barAc = null;

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (ytPlayer?.destroy) {
      try {
        ytPlayer.destroy();
      } catch (err) {
        console.error({
          code: 'LS_YT_PLAYER_DESTROY',
          component: 'media-kit',
          detail: err?.message || String(err),
        });
      }
    }
    ytPlayer = null;
  };

  if (fullBleed) {
    host.innerHTML = `
      <div class="ls-yt-bleed" data-yt-bleed>
        <div class="ls-yt-bleed-stage" data-yt-stage></div>
        <div class="ls-yt-skip-toast" data-yt-toast hidden aria-live="polite"></div>
        <div class="ls-yt-sparkles" data-yt-sparkles aria-live="polite"></div>
        <div class="ls-yt-bleed-bar" data-yt-bar></div>
      </div>
    `;
  } else {
    host.innerHTML = `
      <div class="ls-mount ls-yt-mount">
        <div class="ls-rebate">
          <span>${esc(rebateLeft)}</span>
          <span class="ls-reb-right">${esc(rebateRight)}</span>
        </div>
        <div class="ls-yt-stage" data-yt-stage></div>
        <div class="ls-yt-skip-toast" data-yt-toast hidden aria-live="polite"></div>
        <div class="ls-yt-sparkles" data-yt-sparkles aria-live="polite"></div>
        <div class="ls-yt-study" data-yt-study></div>
        ${list.length > 1 ? `
          <div class="ls-yt-reel" role="group" aria-label="Select screening video">
            ${list.map((v, i) => `
              <button type="button" class="ls-yt-reel-btn" data-yt-idx="${i}" aria-pressed="${i === 0}">
                <span class="ls-yt-reel-ch">${String(i + 1).padStart(2, '0')}</span>
                <span class="ls-yt-reel-name">${esc(v.title)}</span>
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  const el = host.firstElementChild;
  const stage = host.querySelector('[data-yt-stage]');
  const study = host.querySelector('[data-yt-study]');
  const bar = host.querySelector('[data-yt-bar]');
  const spLayer = host.querySelector('[data-yt-sparkles]');
  const toastEl = host.querySelector('[data-yt-toast]');
  const reelBtns = [...host.querySelectorAll('[data-yt-idx]')];

  function showToast(msg, ms = 2800) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
  }

  function getSegments(v) {
    if (Array.isArray(v.segments) && v.segments.length) return v.segments;
    return (Array.isArray(v.cues) ? v.cues : []).map((c) => ({
      start: Number(c.at ?? c.start ?? 0),
      end: c.end != null ? Number(c.end) : null,
      label: c.label || '',
      note: c.note || '',
    }));
  }

  function totalHighlightDuration(segs) {
    return segs.reduce((sum, s) => sum + (s.end != null ? Math.max(0, s.end - s.start) : 0), 0);
  }

  function renderVideoSparkles(v, curSec) {
    if (!spLayer) return;
    const listSp = Array.isArray(v.sparkles) ? v.sparkles : [];
    const active = listSp.filter(
      (s) => curSec >= Number(s.at || 0) && curSec <= Number(s.end ?? (Number(s.at || 0) + 18))
    );
    if (!active.length) {
      if (spLayer.dataset.activeKey) {
        spLayer.innerHTML = '';
        spLayer.dataset.activeKey = '';
      }
      return;
    }
    const key = active.map((s) => s.id || s.at).join(',');
    if (spLayer.dataset.activeKey === key) return;
    spLayer.dataset.activeKey = key;
    spLayer.innerHTML = active.map((s) => `
      <div class="ls-yt-sp-pill" data-yt-sp="${esc(s.id || s.at)}">
        <button type="button" class="ls-yt-sp-btn" aria-expanded="false">
          <svg class="ls-yt-sp-star" viewBox="0 0 20 20" width="14" height="14" fill="currentColor" aria-hidden="true">
            <path d="M10 1.5L12.1 7.9L18.5 10L12.1 12.1L10 18.5L7.9 12.1L1.5 10L7.9 7.9Z"/>
          </svg>
          <span>${esc(s.title)}</span>
        </button>
        <p class="ls-yt-sp-detail" hidden>${s.detail || ''}</p>
      </div>
    `).join('');
    spLayer.querySelectorAll('.ls-yt-sp-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const detail = btn.nextElementSibling;
        const willOpen = detail.hidden;
        detail.hidden = !willOpen;
        btn.setAttribute('aria-expanded', String(willOpen));
        try {
          if (willOpen && ytPlayer?.pauseVideo) ytPlayer.pauseVideo();
          else if (!willOpen && ytPlayer?.playVideo) ytPlayer.playVideo();
        } catch (err) {
          console.error({
            code: 'LS_YT_SPARKLE_TOGGLE',
            component: 'media-kit',
            detail: err?.message || String(err),
          });
        }
      }, { signal: ac.signal });
    });
  }

  function syncActiveSegmentChip(curSec, segs) {
    const scope = bar || study;
    if (!scope) return;
    let activeK = -1;
    segs.forEach((s, k) => {
      const end = s.end ?? (segs[k + 1]?.start ?? 99999);
      if (curSec >= s.start - 0.5 && curSec < end) activeK = k;
    });
    scope.querySelectorAll('[data-yt-seg]').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.ytSeg) === activeK);
    });
  }

  function syncBarMode() {
    const scope = bar || study;
    if (!scope) return;
    const modeBtn = scope.querySelector('[data-yt-mode]');
    if (modeBtn) {
      modeBtn.classList.toggle('is-active', playMode === 'highlights');
      modeBtn.setAttribute('aria-pressed', String(playMode === 'highlights'));
    }
  }

  function startPlayback(v, { mode = 'full', startSec = 0, segIdx = 0 } = {}) {
    const id = extractYouTubeId(v.youtubeId || v.url);
    if (!id) return;
    const segs = getSegments(v);
    playMode = mode;
    currentSegIdx = segIdx;
    ctx?.pauseNarration?.();

    if (ytPlayer && typeof ytPlayer.seekTo === 'function') {
      skipLockUntil = performance.now() + 1200;
      try {
        ytPlayer.seekTo(Math.max(0, Math.floor(startSec)), true);
        ytPlayer.playVideo();
      } catch (err) {
        console.error({
          code: 'LS_YT_SEEK_FAIL',
          component: 'media-kit',
          detail: err?.message || String(err),
        });
      }
      syncBarMode();
      return;
    }

    stopPolling();
    const mountId = `ls-ytp-${Math.random().toString(36).slice(2, 9)}`;
    stage.innerHTML = `<div id="${mountId}" class="ls-yt-iframe"></div>`;
    syncBarMode();

    const fallbackIframe = () => {
      if (ac.signal.aborted) return;
      const params = new URLSearchParams({
        autoplay: '1',
        rel: '0',
        cc_load_policy: '1',
        modestbranding: '1',
      });
      if (startSec > 0) params.set('start', String(Math.floor(startSec)));
      const seg = segs[segIdx];
      if (mode === 'highlights' && seg?.end) params.set('end', String(Math.floor(seg.end)));
      stage.innerHTML = `
        <iframe class="ls-yt-iframe"
          src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params.toString()}"
          title="${esc(v.title || 'YouTube screening')}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"></iframe>
      `;
    };

    loadYouTubeApi().then((YT) => {
      if (ac.signal.aborted || !document.getElementById(mountId)) return;
      const pVars = {
        autoplay: 1,
        rel: '0',
        cc_load_policy: '1',
        modestbranding: '1',
        playsinline: 1,
        origin: window.location.origin,
      };
      if (startSec > 0) pVars.start = Math.floor(startSec);

      ytPlayer = new YT.Player(mountId, {
        host: 'https://www.youtube-nocookie.com',
        videoId: id,
        width: '100%',
        height: '100%',
        playerVars: pVars,
        events: {
          onReady: (ev) => {
            if (ac.signal.aborted) return;
            try {
              if (startSec > 0) ev.target.seekTo(Math.floor(startSec), true);
              ev.target.playVideo();
            } catch (err) {
              console.error({
                code: 'LS_YT_READY_PLAY',
                component: 'media-kit',
                detail: err?.message || String(err),
              });
            }
            if (mode === 'highlights' && segs[segIdx]) {
              showToast(`Key Moment ${segIdx + 1}/${segs.length}: ${segs[segIdx].label}`);
            }
            pollTimer = setInterval(() => {
              if (!ytPlayer || typeof ytPlayer.getCurrentTime !== 'function') return;
              let t = 0;
              try {
                t = Number(ytPlayer.getCurrentTime()) || 0;
              } catch (err) {
                console.error({
                  code: 'LS_YT_TIME_POLL',
                  component: 'media-kit',
                  detail: err?.message || String(err),
                });
                return;
              }

              syncActiveSegmentChip(t, segs);
              renderVideoSparkles(v, t);

              if (playMode === 'highlights' && segs.length && performance.now() > skipLockUntil) {
                const seg = segs[currentSegIdx];
                if (seg && seg.end != null && t >= seg.end - 0.35) {
                  if (currentSegIdx + 1 < segs.length) {
                    currentSegIdx++;
                    const next = segs[currentSegIdx];
                    skipLockUntil = performance.now() + 1400;
                    try {
                      ytPlayer.seekTo(next.start, true);
                    } catch (err) {
                      console.error({
                        code: 'LS_YT_AUTOSKIP_SEEK',
                        component: 'media-kit',
                        detail: err?.message || String(err),
                      });
                    }
                    showToast(`Skipping to Moment ${currentSegIdx + 1}/${segs.length}: ${next.label}`);
                  } else {
                    playMode = 'full';
                    try {
                      ytPlayer.pauseVideo();
                    } catch (err) {
                      console.error({
                        code: 'LS_YT_AUTOSKIP_PAUSE',
                        component: 'media-kit',
                        detail: err?.message || String(err),
                      });
                    }
                    showToast('All key moments finished — select any segment or Play Full Film.', 4500);
                    syncBarMode();
                  }
                }
              }
            }, 350);
          },
        },
      });
    }).catch((err) => {
      console.error({
        code: 'LS_YT_API_FALLBACK',
        component: 'media-kit',
        detail: err?.message || String(err),
      });
      fallbackIframe();
    });
  }

  function renderFacade(idx) {
    stopPolling();
    if (stageAc) stageAc.abort();
    if (barAc) barAc.abort();
    stageAc = new AbortController();
    barAc = new AbortController();

    activeIdx = Math.max(0, Math.min(list.length - 1, Number(idx) || 0));
    const v = list[activeIdx];
    const id = extractYouTubeId(v.youtubeId || v.url);
    const poster = v.poster
      ? getAssetSrc(v.poster, ctx)
      : (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '');
    const meta = [v.channel || v.creator, v.duration].filter(Boolean).join(' · ');
    const segs = getSegments(v);
    const hasHighlights = segs.some((s) => s.end != null);
    const hlSecs = totalHighlightDuration(segs);
    const watchBullets = Array.isArray(v.watchFor) ? v.watchFor : (v.watchFor ? [v.watchFor] : []);

    if (fullBleed) {
      stage.innerHTML = `
        <div class="ls-yt-brief">
          ${poster ? `<img class="ls-yt-poster" src="${esc(poster)}" alt="Poster frame for ${esc(v.title)}" width="960" height="540" loading="lazy">` : ''}
          <span class="ls-yt-brief-scrim" aria-hidden="true"></span>
          <div class="ls-yt-brief-content">
            <h2 class="ls-yt-brief-title">${esc(heading || v.title)}</h2>
            ${meta ? `<p class="ls-yt-brief-meta">${esc(meta)}</p>` : ''}
            ${v.overview ? `<p class="ls-yt-brief-lead">${v.overview}</p>` : ''}
            ${watchBullets.length ? `
              <div class="ls-yt-brief-list-wrap">
                <p class="ls-yt-brief-label">What to watch for</p>
                <ul class="ls-yt-brief-list">
                  ${watchBullets.map((w) => `<li>${w}</li>`).join('')}
                </ul>
              </div>
            ` : ''}
            <div class="ls-yt-brief-actions">
              ${hasHighlights ? `
                <button type="button" class="ls-yt-primary-btn" data-yt-play-hl>
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M3.5 2.2L14 8 3.5 13.8z"/></svg>
                  <span>Play Key Moments (${fmtSec(hlSecs)})</span>
                </button>
                <button type="button" class="ls-yt-secondary-btn" data-yt-play-full>Play Full Film${v.duration ? ` (${esc(v.duration)})` : ''}</button>
              ` : `
                <button type="button" class="ls-yt-primary-btn" data-yt-play-full>
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M3.5 2.2L14 8 3.5 13.8z"/></svg>
                  <span>Play Film</span>
                </button>
              `}
            </div>
          </div>
        </div>
      `;
      stage.querySelector('[data-yt-play-hl]')?.addEventListener('click', () => {
        startPlayback(v, { mode: 'highlights', startSec: segs[0]?.start || 0, segIdx: 0 });
      }, { signal: stageAc.signal });
      stage.querySelector('[data-yt-play-full]')?.addEventListener('click', () => {
        startPlayback(v, { mode: 'full', startSec: v.startSec || 0, segIdx: 0 });
      }, { signal: stageAc.signal });
    } else {
      stage.innerHTML = `
        <button type="button" class="ls-yt-facade" data-yt-play aria-label="Play YouTube screening: ${esc(v.title)}">
          ${poster ? `<img class="ls-yt-poster" src="${esc(poster)}" alt="Poster frame for ${esc(v.title)}" width="960" height="540" loading="lazy">` : ''}
          <span class="ls-yt-scrim" aria-hidden="true"></span>
          <span class="ls-yt-play" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M3.5 2.2L14 8 3.5 13.8z"/></svg>
            <span>Play Screening</span>
          </span>
          <span class="ls-yt-overlay" aria-hidden="true">
            <span class="ls-yt-overlay-title">${esc(v.title)}</span>
            ${meta ? `<span class="ls-yt-overlay-meta">${esc(meta)}</span>` : ''}
          </span>
        </button>
      `;
      stage.querySelector('[data-yt-play]')?.addEventListener('click', () => {
        startPlayback(v, { mode: hasHighlights ? 'highlights' : 'full', startSec: v.startSec || segs[0]?.start || 0 });
      }, { signal: stageAc.signal });
    }

    const watchUrl = v.url || (id ? `https://www.youtube.com/watch?v=${id}` : '');

    if (fullBleed && bar) {
      bar.innerHTML = `
        <div class="ls-yt-bleed-cues">
          ${hasHighlights ? `
            <button type="button" class="ls-yt-cue-chip is-hl-toggle" data-yt-mode aria-pressed="false"
              title="Automatically play only the key segments and skip filler">Key Moments Reel</button>
          ` : ''}
          ${segs.map((s, k) => `
            <button type="button" class="ls-yt-cue-chip" data-yt-seg="${k}">
              ${fmtSec(s.start)}${s.end != null ? `\u2013${fmtSec(s.end)}` : ''} · ${esc(s.label)}
            </button>
          `).join('')}
        </div>
        <div class="ls-yt-bleed-meta">
          ${watchUrl ? `<a class="ls-yt-ext-link is-dark" href="${esc(watchUrl)}" target="_blank" rel="noopener noreferrer">YouTube ↗</a>` : ''}
        </div>
      `;
      bar.querySelector('[data-yt-mode]')?.addEventListener('click', () => {
        if (playMode === 'highlights' && ytPlayer) {
          playMode = 'full';
          syncBarMode();
          showToast('Switched to full uninterrupted playback.');
        } else {
          startPlayback(v, { mode: 'highlights', startSec: segs[0]?.start || 0, segIdx: 0 });
        }
      }, { signal: barAc.signal });
      bar.querySelectorAll('[data-yt-seg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = Number(btn.dataset.ytSeg) || 0;
          const seg = segs[k];
          if (!seg) return;
          startPlayback(v, { mode: seg.end != null ? 'highlights' : 'full', startSec: seg.start, segIdx: k });
        }, { signal: barAc.signal });
      });
    } else if (study) {
      study.innerHTML = `
        ${v.overview ? `<p class="ls-yt-study-prompt">${v.overview}</p>` : ''}
        ${watchBullets.length ? `
          <div class="ls-yt-study-watch">
            <span class="ls-yt-study-label">Watch for:</span>
            <ul>${watchBullets.map((w) => `<li>${w}</li>`).join('')}</ul>
          </div>
        ` : ''}
        ${segs.length ? `
          <div class="ls-yt-cues-row">
            ${hasHighlights ? `<button type="button" class="ls-chip" data-yt-mode aria-pressed="false">Play Key Moments (${fmtSec(hlSecs)})</button>` : ''}
            ${segs.map((s, k) => `<button type="button" class="ls-chip" data-yt-seg="${k}">${fmtSec(s.start)}${s.end != null ? `\u2013${fmtSec(s.end)}` : ''} · ${esc(s.label)}</button>`).join('')}
          </div>
        ` : ''}
        ${watchUrl ? `<p class="ls-yt-ext-wrap"><a class="ls-yt-ext-link" href="${esc(watchUrl)}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a></p>` : ''}
      `;
      study.querySelector('[data-yt-mode]')?.addEventListener('click', () => {
        startPlayback(v, { mode: 'highlights', startSec: segs[0]?.start || 0, segIdx: 0 });
      }, { signal: barAc.signal });
      study.querySelectorAll('[data-yt-seg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = Number(btn.dataset.ytSeg) || 0;
          const seg = segs[k];
          if (seg) startPlayback(v, { mode: seg.end != null ? 'highlights' : 'full', startSec: seg.start, segIdx: k });
        }, { signal: barAc.signal });
      });
    }

    reelBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === activeIdx)));
  }

  reelBtns.forEach((btn) => {
    btn.addEventListener('click', () => renderFacade(Number(btn.dataset.ytIdx)), { signal: ac.signal });
  });

  renderFacade(0);

  function destroy() {
    stopPolling();
    if (toastTimer) clearTimeout(toastTimer);
    if (stageAc) stageAc.abort();
    if (barAc) barAc.abort();
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    selectVideo: renderFacade,
    jumpTo: (sec) => startPlayback(list[activeIdx], { mode: 'full', startSec: sec }),
    setState(patch = {}) {
      if (patch.videoIdx != null) renderFacade(patch.videoIdx);
      if (patch.seekSec != null) startPlayback(list[activeIdx], { mode: 'full', startSec: patch.seekSec });
    },
    getState: () => ({ activeIdx, playMode, currentSegIdx }),
    destroy,
  };
}

/** Alias matching `docs/COMPONENT_GUIDE.md` (`LS-A2`). */
export const mountVideoScreening = mountYouTubeScreeningRoom;

/**
 * LS-A3: First-Party Self-Hosted `<video>` Player with WebVTT captions, `-1f`/`+1f`
 * frame stepping, `0.25×`–`1.5×` playback rate, chapter cues, and verbatim transcript.
 */
export function mountVideoPlayer(host, spec = {}, ctx = {}) {
  const {
    src = '',
    poster = '',
    captionsSrc = '',
    title = 'Reference footage',
    fps = 30,
    cues = [],
    transcript = '',
  } = spec;

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const resolvedSrc = getAssetSrc(src, ctx);
  const resolvedPoster = getAssetSrc(poster, ctx);
  const resolvedCaptions = getAssetSrc(captionsSrc, ctx);
  const safeFps = Math.max(1, Number(fps) || 30);

  host.innerHTML = `
    <div class="ls-mount">
      <div class="ls-rebate">
        <span>${esc(title.toUpperCase())}</span>
        <span class="ls-reb-right">${safeFps} FPS · FRAME STEP</span>
      </div>
      <div class="ls-video-viewport">
        <video width="960" height="540" preload="none" playsinline ${resolvedPoster ? `poster="${esc(resolvedPoster)}"` : ''}>
          <source src="${esc(resolvedSrc)}" type="video/mp4">
          ${resolvedCaptions ? `<track kind="captions" srclang="en" label="English" src="${esc(resolvedCaptions)}" default>` : ''}
        </video>
      </div>
      <div class="ls-mount-foot">
        <button type="button" class="ls-btn is-small" data-v-play aria-pressed="false">Play</button>
        <button type="button" class="ls-btn is-ghost is-small" data-v-step="-1" title="Step back 1 frame">−1f</button>
        <button type="button" class="ls-btn is-ghost is-small" data-v-step="1" title="Step forward 1 frame">+1f</button>
        <button type="button" class="ls-btn is-ghost is-small" data-v-speed>1×</button>
        <span class="ls-mono-meta" data-v-time>0:00 / 0:00</span>
      </div>
      ${cues.length ? `
        <div class="ls-video-cues">
          ${cues.map((c) => `<button type="button" class="ls-chip" data-v-cue="${Number(c.at) || 0}">${fmtSec(c.at)} · ${esc(c.label)}</button>`).join('')}
        </div>
      ` : ''}
      ${transcript ? `<details class="ls-chart-table-wrap"><summary>Verbatim transcript</summary><p>${transcript}</p></details>` : ''}
    </div>
  `;

  const el = host.firstElementChild;
  const video = host.querySelector('video');
  const playBtn = host.querySelector('[data-v-play]');
  const speedBtn = host.querySelector('[data-v-speed]');
  const timeEl = host.querySelector('[data-v-time]');
  const speeds = [0.25, 0.5, 1, 1.5];
  let spdIdx = 2;

  const safePlay = () => {
    video.play().catch((err) => {
      console.error({
        code: 'LS_VIDEO_PLAY_REJECTED',
        component: 'media-kit',
        detail: err?.message || String(err),
      });
    });
  };

  playBtn.addEventListener('click', () => {
    if (video.paused) safePlay();
    else video.pause();
  }, { signal: ac.signal });

  video.addEventListener('play', () => {
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
  }, { signal: ac.signal });

  video.addEventListener('pause', () => {
    playBtn.textContent = 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
  }, { signal: ac.signal });

  video.addEventListener('timeupdate', () => {
    timeEl.textContent = `${fmtSec(video.currentTime)} / ${fmtSec(video.duration)}`;
  }, { signal: ac.signal });

  host.querySelectorAll('[data-v-step]').forEach((b) => {
    b.addEventListener('click', () => {
      video.pause();
      video.currentTime = Math.max(
        0,
        Math.min(video.duration || 9999, video.currentTime + Number(b.dataset.vStep) / safeFps)
      );
    }, { signal: ac.signal });
  });

  speedBtn.addEventListener('click', () => {
    spdIdx = (spdIdx + 1) % speeds.length;
    video.playbackRate = speeds[spdIdx];
    speedBtn.textContent = `${speeds[spdIdx]}×`;
  }, { signal: ac.signal });

  host.querySelectorAll('[data-v-cue]').forEach((b) => {
    b.addEventListener('click', () => {
      video.currentTime = Number(b.dataset.vCue) || 0;
      safePlay();
    }, { signal: ac.signal });
  });

  let io = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver((entries) => {
      if (!entries[entries.length - 1]?.isIntersecting && !video.paused) {
        video.pause();
      }
    });
    io.observe(video);
  }

  function destroy() {
    video.pause();
    if (io) io.disconnect();
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    video,
    setState(patch = {}) {
      if (patch.time != null) video.currentTime = Number(patch.time) || 0;
      if (patch.paused === true) video.pause();
    },
    getState: () => ({ currentTime: video.currentTime, paused: video.paused, playbackRate: video.playbackRate }),
    destroy,
  };
}

/** Alias matching `docs/COMPONENT_GUIDE.md` (`LS-A3`). */
export const mountLocalVideo = mountVideoPlayer;

/**
 * LS-A1: Instructor Voice Narrator Bar (progressive: mounts only when `src` exists).
 * Includes Play/Pause, scrubber, `1×`/`1.25×` speed, Mute, and optional captions disclosure.
 */
export function mountVoiceBar(host, spec = {}, ctx = {}) {
  const { src = '', title = 'Instructor voice note', transcript = '' } = spec;
  if (!src) return { el: null, audio: null, destroy() {} };

  const ac = new AbortController();
  if (ctx?.signal) ctx.signal.addEventListener('abort', () => destroy(), { once: true });

  const resolvedSrc = getAssetSrc(src, ctx);

  host.innerHTML = `
    <div class="ls-voice-wrap">
      <div class="ls-audio-bar">
        <button type="button" class="ls-play-btn" data-a-play aria-label="Play ${esc(title)}" aria-pressed="false">▸</button>
        <div class="ls-audio-meta">
          <span class="ls-mono-meta">${esc(title)}</span>
          <input type="range" class="ls-range" min="0" max="100" value="0" data-a-scrub aria-label="Voice narration position">
        </div>
        <span class="ls-mono-meta" data-a-time>0:00 / 0:00</span>
        <button type="button" class="ls-btn is-ghost is-small" data-a-speed>1×</button>
        <button type="button" class="ls-btn is-ghost is-small" data-a-mute aria-pressed="false" aria-label="Mute narration">Sound</button>
        <audio preload="none" src="${esc(resolvedSrc)}"></audio>
      </div>
      ${transcript ? `<details class="ls-chart-table-wrap"><summary>Spoken captions</summary><p>${transcript}</p></details>` : ''}
    </div>
  `;

  const el = host.firstElementChild;
  const audio = host.querySelector('audio');
  const playBtn = host.querySelector('[data-a-play]');
  const scrub = host.querySelector('[data-a-scrub]');
  const timeEl = host.querySelector('[data-a-time]');
  const speedBtn = host.querySelector('[data-a-speed]');
  const muteBtn = host.querySelector('[data-a-mute]');
  let fast = false;

  playBtn.addEventListener('click', () => {
    if (audio.paused) {
      audio.play().catch((err) => {
        console.error({
          code: 'LS_AUDIO_PLAY_REJECTED',
          component: 'media-kit',
          detail: err?.message || String(err),
        });
      });
    } else {
      audio.pause();
    }
  }, { signal: ac.signal });

  audio.addEventListener('play', () => {
    playBtn.textContent = '❚❚';
    playBtn.setAttribute('aria-pressed', 'true');
  }, { signal: ac.signal });

  audio.addEventListener('pause', () => {
    playBtn.textContent = '▸';
    playBtn.setAttribute('aria-pressed', 'false');
  }, { signal: ac.signal });

  audio.addEventListener('timeupdate', () => {
    const dur = audio.duration || 0;
    scrub.value = dur ? String(Math.round((audio.currentTime / dur) * 100)) : '0';
    timeEl.textContent = `${fmtSec(audio.currentTime)} / ${fmtSec(dur)}`;
  }, { signal: ac.signal });

  scrub.addEventListener('input', () => {
    if (audio.duration) audio.currentTime = (Number(scrub.value) / 100) * audio.duration;
  }, { signal: ac.signal });

  speedBtn.addEventListener('click', () => {
    fast = !fast;
    audio.playbackRate = fast ? 1.25 : 1.0;
    speedBtn.textContent = fast ? '1.25×' : '1×';
  }, { signal: ac.signal });

  muteBtn.addEventListener('click', () => {
    audio.muted = !audio.muted;
    muteBtn.setAttribute('aria-pressed', String(audio.muted));
    muteBtn.textContent = audio.muted ? 'Muted' : 'Sound';
  }, { signal: ac.signal });

  function destroy() {
    audio.pause();
    ac.abort();
    host.innerHTML = '';
  }

  return {
    el,
    audio,
    getState: () => ({ currentTime: audio.currentTime, paused: audio.paused, muted: audio.muted }),
    destroy,
  };
}
