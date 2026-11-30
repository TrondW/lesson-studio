/**
 * Lesson Studio · Production Dashboard Core Router, API Client & Modals (app.js)
 */

import { escHtml } from './charts.js';
import { renderCurriculumView } from './view-curriculum.js';
import { renderLessonView } from './view-lesson.js';
import { renderReviewView } from './view-review.js';
import { renderAssetsView } from './view-assets.js';
import { renderRulesView } from './view-rules.js';

const ROUTE_META = {
  curriculum: {
    title: 'Curriculum & DAG Build Queue',
    sub: 'Track planned lessons, prerequisite dependencies, outline readiness, and Tier-1 evaluation status.',
  },
  lesson: {
    title: 'Lesson Deep Inspector',
    sub: 'Inspect slide contact strips, deterministic lint/eval findings, defect trends, and multi-critic rounds.',
  },
  review: {
    title: 'Human Review Packet & Sign-Off',
    sub: 'Approve individual slides, capture editorial notes, and record final release verdicts.',
  },
  assets: {
    title: 'Shared Kits, Player & Asset Provenance',
    sub: 'Audit Lesson Studio modules, active DESIGN.md theme, and companion media provenance JSON coverage.',
  },
  rules: {
    title: 'Canonical Rules Ledger',
    sub: 'Automated, critic-paired, and human-verified invariants parsed live from RULES.md.',
  },
};

const state = {
  data: null,
  planCache: {},
  ui: {
    route: 'curriculum',
    selectedLessonId: null,
    selectedCreatedSlug: null,
    lessonSubTab: 'contact',
    selectedCriticRound: null,
    curriculumFilter: { unit: 'ALL', status: 'ALL', readyOnly: false, query: '' },
    assetsFilter: { kind: 'ALL', imgQuery: '' },
    rulesFilter: { enforcement: 'ALL', category: 'ALL', query: '' },
    modalSlide: null,
    mappingSlug: null,
  },
};

function showToast(msg, kind = 'ok') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${kind === 'err' ? 'is-err' : 'is-ok'}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function fetchOverview() {
  const res = await fetch('/api/overview');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  state.data = await res.json();

  if (!state.ui.selectedLessonId && state.data.curriculum?.length) {
    state.ui.selectedLessonId = state.data.curriculum[0].id;
  }
  if (!state.ui.selectedCreatedSlug && state.data.createdLessons?.length) {
    state.ui.selectedCreatedSlug = state.data.createdLessons[0].slug;
  }

  if (state.ui.selectedLessonId) {
    await ensurePlanLoaded(state.ui.selectedLessonId);
  }
  render();
}

async function ensurePlanLoaded(id) {
  if (!id || state.planCache[id]) return;
  try {
    const res = await fetch(`/api/lesson-plan/${encodeURIComponent(id)}`);
    if (res.ok) state.planCache[id] = await res.json();
  } catch (err) {
    console.warn('[dashboard] Failed to load lesson plan:', err.message);
  }
}

function updateShellChrome() {
  const d = state.data;
  if (!d) return;
  const projName = d.project?.name || 'Lesson Studio';
  document.title = `${projName} · Production Studio`;
  document.getElementById('brandTitle').textContent = projName;
  document.getElementById('brandSub').textContent = d.project?.subtitle || 'Production Studio';
  document.getElementById('footerProjectName').textContent = `${projName} · Production Desk`;

  document.getElementById('navCountCurriculum').textContent = String(d.totals.curriculum);
  document.getElementById('navCountLessons').textContent = String(d.totals.createdLessons);
  const cur = d.createdLessons.find((c) => c.slug === state.ui.selectedCreatedSlug) || d.createdLessons[0];
  document.getElementById('navCountReview').textContent = cur?.critics?.latestRound ? `R${cur.critics.latestRound}` : 'QA';
  document.getElementById('navCountAssets').textContent = String((d.sharedAssets?.modules?.length || 0) + (d.sharedAssets?.images?.length || 0));
  document.getElementById('navCountRules').textContent = String(d.totals.rulesTotal);

  const badge = document.getElementById('siteServerStatus');
  badge.className = `server-badge ${d.siteServerUp ? 'is-up' : 'is-down'}`;
  badge.querySelector('span:last-child').textContent = d.siteServerUp ? 'Site online' : 'Site offline';
}

function renderTopBar() {
  const meta = ROUTE_META[state.ui.route] || ROUTE_META.curriculum;
  document.getElementById('pageHeading').textContent = meta.title;
  document.getElementById('pageSubmeta').textContent = meta.sub;
  const tallyEl = document.getElementById('studioTally');
  const noteEl = document.getElementById('studioTallyNote');
  const actionsEl = document.getElementById('topBarActions');
  const d = state.data;
  if (!d) return;

  const cur = d.createdLessons.find((c) => c.slug === state.ui.selectedCreatedSlug) || d.createdLessons[0];
  actionsEl.innerHTML = '';

  if (state.ui.route === 'curriculum') {
    tallyEl.textContent = `${d.totals.createdLessons} / ${d.totals.curriculum} built`;
    noteEl.textContent = `${d.totals.passingEval} Tier-1 PASS · ${d.totals.readyToBuildCount} unblocked`;
  } else if (state.ui.route === 'lesson') {
    tallyEl.textContent = cur?.eval ? `${cur.slug} · ${cur.eval.overallTier1}` : (cur?.slug || 'No lessons');
    noteEl.textContent = cur?.eval ? `${cur.eval.counts.blockers}B · ${cur.eval.counts.majors}M · ${cur.eval.counts.minors}m` : 'Run eval to generate report';
  } else if (state.ui.route === 'review') {
    const total = cur?.slides?.length || 0;
    const ok = (cur?.slides || []).filter((s) => cur?.review?.approvedSlides?.[String(s.slide)]).length;
    tallyEl.textContent = `${ok} / ${total} approved`;
    noteEl.textContent = `Verdict: ${cur?.review?.finalVerdict || 'pending'}`;
  } else if (state.ui.route === 'assets') {
    const imgs = d.sharedAssets?.images || [];
    const withJson = imgs.filter((i) => i.hasProvenance).length;
    tallyEl.textContent = `${d.sharedAssets?.modules?.length || 0} modules`;
    noteEl.textContent = `${withJson}/${imgs.length} images with provenance JSON`;
  } else if (state.ui.route === 'rules') {
    const pct = d.totals.rulesTotal ? Math.round((d.totals.rulesAutoCoverage / d.totals.rulesTotal) * 100) : 0;
    tallyEl.textContent = `${d.totals.rulesAutoCoverage} / ${d.totals.rulesTotal} auto`;
    noteEl.textContent = `${pct}% automated + paired rule coverage`;
  }
}

function render() {
  const root = document.getElementById('viewRoot');
  if (!state.data || !root) return;

  document.querySelectorAll('.nav-item[data-route]').forEach((btn) => {
    const active = btn.dataset.route === state.ui.route;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  updateShellChrome();
  renderTopBar();

  const ctx = { root, data: state.data, planCache: state.planCache, ui: state.ui, actions };
  if (state.ui.route === 'curriculum') renderCurriculumView(ctx);
  else if (state.ui.route === 'lesson') renderLessonView(ctx);
  else if (state.ui.route === 'review') renderReviewView(ctx);
  else if (state.ui.route === 'assets') renderAssetsView(ctx);
  else if (state.ui.route === 'rules') renderRulesView(ctx);
}

function renderSlideModal() {
  const modal = document.getElementById('slideDialog');
  const info = state.ui.modalSlide;
  if (!info || !state.data) return;
  const lesson = state.data.createdLessons.find((c) => c.slug === info.slug);
  const slide = lesson?.slides?.find((s) => s.slide === info.slideNum);
  if (!lesson || !slide) return;

  document.getElementById('slideDialogTitle').textContent = `${lesson.slug} · Slide ${slide.slide} (${slide.type})`;
  document.getElementById('slideDialogSub').textContent = `${slide.title} · layout=${slide.layout}`;
  document.getElementById('slideDialogBody').innerHTML = `
    ${slide.screenshotUrl
      ? `<img src="${escHtml(slide.screenshotUrl)}" alt="Slide ${slide.slide}" style="width:100%;height:auto;border:1px solid rgba(255,255,255,0.16);display:block;margin-bottom:14px;">`
      : '<div class="empty-state">No captured screenshot yet. Run Tier-1 Eval with the site dev server running.</div>'}
    <div style="font-size:13px;">
      <strong>Walk issues (${slide.issues.length}):</strong>
      ${slide.issues.length
        ? `<ul>${slide.issues.map((iss) => `<li><code>${escHtml(iss.kind)}</code>: ${escHtml(JSON.stringify(iss))}</li>`).join('')}</ul>`
        : ' None detected.'}
    </div>
  `;
  if (!modal.open) modal.showModal();
}

const actions = {
  rerender: () => render(),
  navigate(route) {
    state.ui.route = route;
    if (window.location.hash !== `#/${route}`) window.location.hash = `#/${route}`;
    render();
  },
  async selectCurriculumLesson(id) {
    state.ui.selectedLessonId = id;
    await ensurePlanLoaded(id);
    render();
  },
  openCreatedLesson(slug) {
    state.ui.selectedCreatedSlug = slug;
    state.ui.selectedCriticRound = null;
    this.navigate('lesson');
  },
  async updateCurriculumStatus(id, status) {
    try {
      const res = await fetch(`/api/curriculum/${encodeURIComponent(id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showToast(`Updated ${id} -> ${status}`);
      await fetchOverview();
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'err');
    }
  },
  async saveLessonReview(slug, reviewPayload) {
    try {
      const res = await fetch(`/api/lesson/${encodeURIComponent(slug)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reviewPayload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showToast(`Saved review sign-off for ${slug}`);
      await fetchOverview();
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'err');
    }
  },
  openSlideModal(slug, slideNum) {
    state.ui.modalSlide = { slug, slideNum };
    renderSlideModal();
  },
  openMappingModal(lesson) {
    state.ui.mappingSlug = lesson.slug;
    document.getElementById('mapIdsInput').value = (lesson.mappedCurriculumIds || []).join(', ');
    document.getElementById('mapStatusSelect').value = lesson.status || 'prototyping';
    document.getElementById('mapNotesInput').value = lesson.ownerNotes || '';
    document.getElementById('mapDialog').showModal();
  },
  async startEvalJob(slug, ingestOnly = false) {
    const dlg = document.getElementById('evalDialog');
    const pre = document.getElementById('evalLogPre');
    document.getElementById('evalDialogSub').textContent = `${slug} (${ingestOnly ? 'ingest-only' : 'full Tier-1 eval'})`;
    pre.textContent = 'Starting evaluation job…\n';
    dlg.showModal();
    try {
      const start = await fetch(`/api/eval/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ingestOnly }),
      });
      const { jobId } = await start.json();
      const poll = async () => {
        const r = await fetch(`/api/eval/job/${encodeURIComponent(jobId)}`);
        const job = await r.json();
        pre.textContent = job.log || 'Running…';
        if (job.status === 'running') setTimeout(poll, 700);
        else {
          showToast(job.status === 'done' ? `Eval finished for ${slug}` : `Eval exited ${job.exitCode}`, job.status === 'done' ? 'ok' : 'err');
          await fetchOverview();
        }
      };
      poll();
    } catch (err) {
      pre.textContent += `\nERROR: ${err.message}`;
      showToast(`Eval failed to launch: ${err.message}`, 'err');
    }
  },
};

// Wire navigation & modal controls
document.querySelectorAll('.nav-item[data-route]').forEach((btn) => {
  btn.addEventListener('click', () => actions.navigate(btn.dataset.route));
});
document.getElementById('btnRefreshAll')?.addEventListener('click', () => fetchOverview());
document.getElementById('slideCloseBtn')?.addEventListener('click', () => document.getElementById('slideDialog').close());
document.getElementById('evalCloseBtn')?.addEventListener('click', () => document.getElementById('evalDialog').close());
document.getElementById('mapCancelBtn')?.addEventListener('click', () => document.getElementById('mapDialog').close());
document.getElementById('mapCancelBtn2')?.addEventListener('click', () => document.getElementById('mapDialog').close());

document.getElementById('slidePrevBtn')?.addEventListener('click', () => {
  if (!state.ui.modalSlide) return;
  state.ui.modalSlide.slideNum = Math.max(1, state.ui.modalSlide.slideNum - 1);
  renderSlideModal();
});
document.getElementById('slideNextBtn')?.addEventListener('click', () => {
  if (!state.ui.modalSlide) return;
  const lesson = state.data?.createdLessons?.find((c) => c.slug === state.ui.modalSlide.slug);
  const maxN = lesson?.slides?.length || 1;
  state.ui.modalSlide.slideNum = Math.min(maxN, state.ui.modalSlide.slideNum + 1);
  renderSlideModal();
});

document.getElementById('mapDialogForm')?.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const slug = state.ui.mappingSlug;
  if (!slug) return;
  const mappedCurriculumIds = document.getElementById('mapIdsInput').value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const status = document.getElementById('mapStatusSelect').value;
  const ownerNotes = document.getElementById('mapNotesInput').value;
  try {
    const res = await fetch(`/api/lesson/${encodeURIComponent(slug)}/mapping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mappedCurriculumIds, status, ownerNotes }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    document.getElementById('mapDialog').close();
    showToast(`Saved mapping for ${slug}`);
    await fetchOverview();
  } catch (err) {
    showToast(`Save failed: ${err.message}`, 'err');
  }
});

window.addEventListener('hashchange', () => {
  const h = window.location.hash.replace(/^#\/?/, '');
  if (ROUTE_META[h]) {
    state.ui.route = h;
    render();
  }
});

const initialRoute = window.location.hash.replace(/^#\/?/, '');
if (ROUTE_META[initialRoute]) state.ui.route = initialRoute;

fetchOverview().catch((err) => {
  document.getElementById('viewRoot').innerHTML = `<div class="empty-state">Failed to connect to dashboard API: ${escHtml(err.message)}</div>`;
});
