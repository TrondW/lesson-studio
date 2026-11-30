#!/usr/bin/env node
/**
 * Lesson Studio · Local Production & QA Control Room Server (server.mjs)
 *
 * Completely decoupled behind `studio-config.json` (zero hardcoded course or lesson data).
 * Serves the Dashboard UI, dynamically proxies the active `DESIGN.md` compiled theme CSS
 * at `/theme.css`, reads curriculum ledgers (`curriculum.json`), lesson specs (`content/lessons/`),
 * evaluation artifacts (`.eval/lesson-check/`), and `RULES.md`, and persists local review
 * state cleanly to `studio-state.json`.
 *
 * Usage:
 *   node packages/dashboard/server.mjs [--port 8766] [--config studio-config.json] [--root <projectDir>]
 */

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, isAbsolute, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDomainConfigNode } from '../domain-adapter/load-config.js';
import { extractLessonsFromLedger } from '../scripts/lesson-plan.mjs';
import { parseCriticHistory } from '../scripts/eval/parse-critics.mjs';

const DASH_DIR = dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = resolve(DASH_DIR, '../..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function resolveMaybe(base, p, fallback) {
  const target = p || fallback;
  if (!target) return null;
  return isAbsolute(target) ? target : resolve(base, target);
}

export async function loadStudioConfig({ configPath = null, rootDir = process.cwd() } = {}) {
  const baseRoot = resolve(rootDir);
  const candidate = configPath
    ? resolve(configPath)
    : (existsSync(join(baseRoot, 'studio-config.json')) ? join(baseRoot, 'studio-config.json') : null);

  let raw = {};
  let cfgDir = baseRoot;
  if (candidate && existsSync(candidate)) {
    raw = JSON.parse(readFileSync(candidate, 'utf8'));
    cfgDir = dirname(candidate);
  }

  const domainCfgPath = resolveMaybe(cfgDir, raw.domainConfigPath, './domain.config.json');
  const domainConfig = await loadDomainConfigNode(
    domainCfgPath && existsSync(domainCfgPath) ? domainCfgPath : null,
    { allowMissing: true }
  );

  // Resolve theme CSS so DESIGN.md themes automatically skin the Dashboard
  let themeCssPath = resolveMaybe(cfgDir, raw.themeCssPath, null);
  if (!themeCssPath || !existsSync(themeCssPath)) {
    const generated = resolveMaybe(cfgDir, './site/theme/theme.generated.css', null);
    if (domainConfig.theme === 'design-md' && generated && existsSync(generated)) {
      themeCssPath = generated;
    } else if (domainConfig.customThemeCss && existsSync(resolveMaybe(cfgDir, domainConfig.customThemeCss, ''))) {
      themeCssPath = resolveMaybe(cfgDir, domainConfig.customThemeCss, '');
    } else {
      const preset = ['editorial-monograph', 'blueprint-technical', 'clean-studio'].includes(domainConfig.theme)
        ? domainConfig.theme
        : 'editorial-monograph';
      themeCssPath = join(STUDIO_ROOT, 'packages/themes', preset, 'theme.css');
    }
  }

  const rulesCandidates = [
    resolveMaybe(cfgDir, raw.rulesPath, null),
    join(cfgDir, 'docs/RULES.md'),
    join(STUDIO_ROOT, 'docs/RULES.md'),
  ].filter(Boolean);
  const rulesPath = rulesCandidates.find((p) => existsSync(p)) || join(STUDIO_ROOT, 'docs/RULES.md');

  return {
    configDir: cfgDir,
    projectName: raw.projectName || domainConfig.displayName || 'Lesson Studio',
    subtitle: raw.subtitle || 'Production Studio & Curriculum Ledger',
    siteOrigin: String(raw.siteOrigin || 'http://127.0.0.1:8745').replace(/\/+$/, ''),
    domainConfig,
    curriculumLedgerPath: resolveMaybe(cfgDir, raw.curriculumLedgerPath, './curriculum.json'),
    contentLessonsDir: resolveMaybe(cfgDir, raw.contentLessonsDir, './content/lessons'),
    siteDir: resolveMaybe(cfgDir, raw.siteDir, './site'),
    assetsDir: resolveMaybe(cfgDir, raw.assetsDir, './site/assets/lessons'),
    evalDir: resolveMaybe(cfgDir, raw.evalDir, './.eval/lesson-check'),
    statePath: resolveMaybe(cfgDir, raw.statePath, './.eval/studio-state.json'),
    rulesPath,
    themeCssPath,
  };
}

function defaultStudioState() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    curriculum: {},
    created: {},
  };
}

function loadState(statePath) {
  if (!existsSync(statePath)) return defaultStudioState();
  try {
    const parsed = JSON.parse(readFileSync(statePath, 'utf8'));
    return {
      ...defaultStudioState(),
      ...parsed,
      curriculum: { ...(parsed.curriculum || {}) },
      created: { ...(parsed.created || {}) },
    };
  } catch (err) {
    console.warn(`[dashboard] Failed to read state ${statePath}: ${err.message}`);
    return defaultStudioState();
  }
}

function saveState(statePath, state) {
  state.updatedAt = new Date().toISOString();
  mkdirSync(dirname(statePath), { recursive: true });
  const tmp = `${statePath}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  renameSync(tmp, statePath);
}

function readJsonSafe(filePath) {
  if (!filePath || !existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function splitMdTableRow(line) {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '\\' && inner[i + 1] === '|') { cur += '|'; i++; continue; }
    if (ch === '`') { inCode = !inCode; cur += ch; continue; }
    if (ch === '|' && !inCode) { cells.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function parseRulesLedger(rulesPath) {
  if (!rulesPath || !existsSync(rulesPath)) return [];
  const md = readFileSync(rulesPath, 'utf8');
  const rows = [];
  for (const line of md.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    const cells = splitMdTableRow(line);
    if (cells.length < 6 || cells[0] === 'ID' || /^[-:]+$/.test(cells[0])) continue;
    rows.push({
      id: cells[0].replace(/`/g, ''),
      scope: cells[1].replace(/`/g, ''),
      category: cells[2],
      rule: cells[3],
      enforcement: cells[4].replace(/`/g, '').toLowerCase().trim(),
      enforcedBy: cells[5],
    });
  }
  return rows;
}

function scanSharedAssets(cfg) {
  const modules = [];
  const pkgRoots = [
    { dir: join(STUDIO_ROOT, 'packages/player'), kind: 'player', prefix: 'packages/player' },
    { dir: join(STUDIO_ROOT, 'packages/slide-kit'), kind: 'slide-kit', prefix: 'packages/slide-kit' },
    { dir: join(STUDIO_ROOT, 'packages/themes'), kind: 'theme', prefix: 'packages/themes' },
  ];
  for (const pkg of pkgRoots) {
    if (!existsSync(pkg.dir)) continue;
    for (const entry of readdirSync(pkg.dir).sort()) {
      const full = join(pkg.dir, entry);
      const st = statSync(full);
      if (st.isFile() && /\.(?:m?js|css)$/.test(entry)) {
        const src = readFileSync(full, 'utf8');
        const m = src.match(/\/\*\*?\s*\n?\s*\*?\s*([^\n*]+)/) || src.match(/^\/\/\s*(.+)/m);
        modules.push({
          name: `${pkg.prefix}/${entry}`,
          file: entry,
          kind: pkg.kind,
          bytes: st.size,
          description: m ? m[1].trim() : '',
        });
      }
    }
  }

  const images = [];
  const walkImages = (dir, relBase = '') => {
    if (!dir || !existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (entry.name !== 'thumbs') walkImages(full, rel);
      } else if (/\.(?:webp|png|jpe?g|avif)$/i.test(entry.name)) {
        const provPath = full.replace(/\.(?:webp|png|jpe?g|avif)$/i, '.json');
        const prov = readJsonSafe(provPath);
        images.push({
          path: rel,
          bytes: statSync(full).size,
          hasProvenance: Boolean(prov),
          source: prov?.source || prov?.provider || prov?.model || '',
          license: prov?.license || prov?.clearance || '',
        });
      }
    }
  };
  walkImages(cfg.assetsDir);

  return { modules, images };
}

function scanCreatedLessons(cfg, state) {
  const slugs = new Set();
  if (cfg.contentLessonsDir && existsSync(cfg.contentLessonsDir)) {
    for (const d of readdirSync(cfg.contentLessonsDir)) {
      if (existsSync(join(cfg.contentLessonsDir, d, 'spec.json'))) slugs.add(d);
    }
  }
  if (cfg.evalDir && existsSync(cfg.evalDir)) {
    for (const d of readdirSync(cfg.evalDir)) {
      if (existsSync(join(cfg.evalDir, d, 'eval.json'))) slugs.add(d);
    }
  }

  const list = [];
  for (const slug of [...slugs].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    const spec = readJsonSafe(join(cfg.contentLessonsDir || '', slug, 'spec.json'));
    const evalDoc = readJsonSafe(join(cfg.evalDir || '', slug, 'eval.json'));
    const evalHistory = readJsonSafe(join(cfg.evalDir || '', slug, 'eval-history.json')) || [];
    const critics = evalDoc?.critics || parseCriticHistory(join(cfg.evalDir || '', slug));
    const saved = state.created[slug] || {};
    const slides = spec?.deck?.slides || spec?.decks?.flatMap((d) => d.slides || []) || spec?.slides || [];

    const slideSummaries = slides.map((sl, idx) => {
      const slideNum = idx + 1;
      const walkSlide = evalDoc?.walk?.slides?.find((w) => w.slide === slideNum);
      const shotName = `s${String(slideNum).padStart(2, '0')}.jpg`;
      const hasShot = cfg.evalDir && existsSync(join(cfg.evalDir, slug, shotName));
      return {
        slide: slideNum,
        id: sl.id || `s${String(slideNum).padStart(2, '0')}`,
        type: sl.type || 'concept',
        title: sl.title || sl.heading || `Slide ${slideNum}`,
        layout: walkSlide?.layout || sl.layout || 'standard',
        words: walkSlide?.words ?? null,
        minTextPx: walkSlide?.minTextPx ?? null,
        screenshotUrl: hasShot ? `/eval-media/${encodeURIComponent(slug)}/${shotName}` : null,
        issues: walkSlide?.issues || [],
      };
    });

    list.push({
      slug,
      id: spec?.id || slug,
      title: spec?.title || evalDoc?.title || slug,
      summary: spec?.summary || '',
      duration: spec?.duration || '',
      slideCount: slides.length,
      quizCount: spec?.quiz?.questions?.length || 0,
      homeworkCount: spec?.hub?.assignment?.tasks?.length || 0,
      status: saved.status || (evalDoc?.overallTier1 === 'PASS' ? 'in-review' : 'prototyping'),
      mappedCurriculumIds: saved.mappedCurriculumIds || [spec?.id || slug],
      ownerNotes: saved.ownerNotes || '',
      review: {
        approvedSlides: {},
        slideNotes: {},
        finalVerdict: 'pending',
        finalNotes: '',
        ...(saved.review || {}),
      },
      playerUrlPath: `/player.html?lesson=${encodeURIComponent(slug)}`,
      eval: evalDoc,
      evalHistory,
      critics,
      slides: slideSummaries,
    });
  }
  return list;
}

function loadCurriculum(cfg, state, createdLessons) {
  const createdById = new Map();
  for (const c of createdLessons) {
    createdById.set(c.slug, c);
    for (const mid of (c.mappedCurriculumIds || [])) createdById.set(mid, c);
  }

  let ledgerMap = new Map();
  if (cfg.curriculumLedgerPath && existsSync(cfg.curriculumLedgerPath)) {
    const raw = readJsonSafe(cfg.curriculumLedgerPath);
    if (raw) ledgerMap = extractLessonsFromLedger(raw);
  }

  // Fallback: synthesize ledger entries from content/lessons/ when no curriculum.json exists
  if (ledgerMap.size === 0 && cfg.contentLessonsDir && existsSync(cfg.contentLessonsDir)) {
    for (const d of readdirSync(cfg.contentLessonsDir).sort()) {
      const outline = readJsonSafe(join(cfg.contentLessonsDir, d, 'outline.json'));
      const spec = readJsonSafe(join(cfg.contentLessonsDir, d, 'spec.json'));
      if (outline || spec) {
        ledgerMap.set(d, {
          id: spec?.id || outline?.id || d,
          title: spec?.title || outline?.title || d,
          unitId: spec?.unit || outline?.unit || 'CORE',
          prerequisites: spec?.prerequisites || outline?.prerequisites || [],
          leadsTo: outline?.leadsTo || [],
          knowledgeTypes: outline?.knowledgeTypes || [],
        });
      }
    }
  }

  const rows = [];
  for (const [id, rec] of ledgerMap.entries()) {
    const saved = state.curriculum[id] || {};
    const built = createdById.get(id);
    const hasOutline = Boolean(cfg.contentLessonsDir && existsSync(join(cfg.contentLessonsDir, id, 'outline.json')));
    const status = saved.status || built?.status || (hasOutline ? 'outlined' : 'planned');
    rows.push({
      id,
      title: rec.title || id,
      unit: rec.unitId || rec.unit || rec.domain || 'General',
      prerequisites: Array.isArray(rec.prerequisites) ? rec.prerequisites : [],
      leadsTo: Array.isArray(rec.leadsTo || rec.leads_to) ? (rec.leadsTo || rec.leads_to) : [],
      knowledgeTypes: Array.isArray(rec.knowledgeTypes) ? rec.knowledgeTypes : [],
      hasOutline,
      hasSpec: Boolean(built),
      createdSlug: built?.slug || null,
      evalStatus: built?.eval?.overallTier1 || 'NONE',
      status,
      notes: saved.notes || '',
    });
  }

  const doneSet = new Set(rows.filter((r) => ['approved', 'shipped', 'in-review'].includes(r.status)).map((r) => r.id));
  for (const r of rows) {
    r.readyToBuild = !r.hasSpec && r.prerequisites.every((p) => doneSet.has(p));
  }
  return rows;
}

async function checkSiteOriginUp(origin) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 600);
    const r = await fetch(`${origin}/`, { method: 'HEAD', signal: ctrl.signal });
    clearTimeout(t);
    return r.status < 500;
  } catch {
    return false;
  }
}

function readRequestBody(req) {
  return new Promise((res, rej) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 2 * 1024 * 1024) rej(new Error('Request body too large'));
    });
    req.on('end', () => {
      try { res(data ? JSON.parse(data) : {}); } catch (err) { rej(err); }
    });
    req.on('error', rej);
  });
}

export async function createDashboardServer(opts = {}) {
  const cfg = await loadStudioConfig(opts);
  const jobs = new Map();

  async function buildOverview() {
    const state = loadState(cfg.statePath);
    const createdLessons = scanCreatedLessons(cfg, state);
    const curriculum = loadCurriculum(cfg, state, createdLessons);
    const sharedAssets = scanSharedAssets(cfg);
    const rules = parseRulesLedger(cfg.rulesPath);
    const siteServerUp = await checkSiteOriginUp(cfg.siteOrigin);

    const rulesAuto = rules.filter((r) => r.enforcement === 'automated').length;
    const rulesAutoCritic = rules.filter((r) => r.enforcement.includes('automated') && r.enforcement.includes('critic')).length;

    return {
      project: {
        name: cfg.projectName,
        subtitle: cfg.subtitle,
        theme: cfg.domainConfig.theme,
        domain: cfg.domainConfig.domain,
      },
      siteOrigin: cfg.siteOrigin,
      siteServerUp,
      curriculum,
      createdLessons,
      sharedAssets,
      rules,
      totals: {
        curriculum: curriculum.length,
        createdLessons: createdLessons.length,
        passingEval: createdLessons.filter((c) => c.eval?.overallTier1 === 'PASS').length,
        outlinedCount: curriculum.filter((r) => r.hasOutline).length,
        readyToBuildCount: curriculum.filter((r) => r.readyToBuild).length,
        rulesTotal: rules.length,
        rulesAutomated: rulesAuto,
        rulesAutomatedCritic: rulesAutoCritic,
        rulesAutoCoverage: rulesAuto + rulesAutoCritic,
      },
    };
  }

  return createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = normalize(decodeURIComponent(url.pathname));
    const json = (code, payload) => {
      const body = JSON.stringify(payload, null, 2);
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(body);
    };

    try {
      // Dynamic DESIGN.md theme CSS endpoint
      if (pathname === '/theme.css') {
        if (cfg.themeCssPath && existsSync(cfg.themeCssPath)) {
          res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-store' });
          createReadStream(cfg.themeCssPath).pipe(res);
        } else {
          res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
          res.end('/* Default Lesson Studio tokens */\n');
        }
        return;
      }

      if (pathname === '/api/overview' && req.method === 'GET') {
        return json(200, await buildOverview());
      }

      if (pathname === '/api/export' && req.method === 'GET') {
        const payload = { exportedAt: new Date().toISOString(), overview: await buildOverview(), state: loadState(cfg.statePath) };
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="lesson-studio-snapshot.json"',
        });
        res.end(`${JSON.stringify(payload, null, 2)}\n`);
        return;
      }

      if (pathname.startsWith('/api/lesson-plan/') && req.method === 'GET') {
        const id = decodeURIComponent(pathname.slice('/api/lesson-plan/'.length));
        const outline = readJsonSafe(join(cfg.contentLessonsDir || '', id, 'outline.json'));
        const spec = readJsonSafe(join(cfg.contentLessonsDir || '', id, 'spec.json'));
        return json(200, { id, outline, specSummary: spec ? { title: spec.title, summary: spec.summary, outcomes: spec.outcomes || [] } : null });
      }

      const currMatch = pathname.match(/^\/api\/curriculum\/([^/]+)\/status$/);
      if (currMatch && req.method === 'POST') {
        const id = decodeURIComponent(currMatch[1]);
        const body = await readRequestBody(req);
        const state = loadState(cfg.statePath);
        state.curriculum[id] = { ...(state.curriculum[id] || {}), status: body.status || 'planned', notes: body.notes ?? state.curriculum[id]?.notes ?? '' };
        saveState(cfg.statePath, state);
        return json(200, { ok: true, id, entry: state.curriculum[id] });
      }

      const revMatch = pathname.match(/^\/api\/lesson\/([^/]+)\/review$/);
      if (revMatch && req.method === 'POST') {
        const slug = decodeURIComponent(revMatch[1]);
        const body = await readRequestBody(req);
        const state = loadState(cfg.statePath);
        const prev = state.created[slug] || {};
        state.created[slug] = {
          ...prev,
          review: { ...(prev.review || {}), ...(body || {}), updatedAt: new Date().toISOString() },
        };
        saveState(cfg.statePath, state);
        return json(200, { ok: true, slug, review: state.created[slug].review });
      }

      const mapMatch = pathname.match(/^\/api\/lesson\/([^/]+)\/mapping$/);
      if (mapMatch && req.method === 'POST') {
        const slug = decodeURIComponent(mapMatch[1]);
        const body = await readRequestBody(req);
        const state = loadState(cfg.statePath);
        const prev = state.created[slug] || {};
        state.created[slug] = {
          ...prev,
          mappedCurriculumIds: Array.isArray(body.mappedCurriculumIds) ? body.mappedCurriculumIds : prev.mappedCurriculumIds || [],
          status: body.status || prev.status || 'prototyping',
          ownerNotes: body.ownerNotes ?? prev.ownerNotes ?? '',
        };
        saveState(cfg.statePath, state);
        return json(200, { ok: true, slug, entry: state.created[slug] });
      }

      const evalStart = pathname.match(/^\/api\/eval\/([^/]+)$/);
      if (evalStart && req.method === 'POST') {
        const slug = decodeURIComponent(evalStart[1]);
        const body = await readRequestBody(req);
        const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const job = { id: jobId, slug, status: 'running', log: '', exitCode: null, startedAt: new Date().toISOString() };
        jobs.set(jobId, job);

        const evalScript = join(STUDIO_ROOT, 'packages/scripts/eval/lesson-eval.mjs');
        const evalArgs = [
          evalScript,
          slug,
          '--lessons-dir', cfg.contentLessonsDir,
          '--site-dir', cfg.siteDir,
          '--out', join(cfg.evalDir, slug),
        ];
        if (body.ingestOnly) evalArgs.push('--ingest-only');
        const child = spawn(process.execPath, evalArgs, { cwd: cfg.configDir });
        child.stdout.on('data', (d) => { job.log += String(d); });
        child.stderr.on('data', (d) => { job.log += String(d); });
        child.on('close', (code) => {
          job.status = code === 0 ? 'done' : 'failed';
          job.exitCode = code;
          job.finishedAt = new Date().toISOString();
        });
        return json(202, { ok: true, jobId });
      }

      const jobMatch = pathname.match(/^\/api\/eval\/job\/([^/]+)$/);
      if (jobMatch && req.method === 'GET') {
        const job = jobs.get(decodeURIComponent(jobMatch[1]));
        if (!job) return json(404, { error: 'Job not found' });
        return json(200, job);
      }

      // Serve eval screenshots safely
      if (pathname.startsWith('/eval-media/') && req.method === 'GET') {
        const rel = pathname.slice('/eval-media/'.length);
        if (rel.includes('..')) { res.writeHead(403).end(); return; }
        const full = resolve(cfg.evalDir, rel);
        if (!full.startsWith(resolve(cfg.evalDir)) || !existsSync(full)) { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'Content-Type': MIME[extname(full).toLowerCase()] || 'application/octet-stream' });
        createReadStream(full).pipe(res);
        return;
      }

      // Static dashboard assets
      const cleanPath = pathname === '/' ? '/index.html' : pathname;
      if (cleanPath.includes('..')) { res.writeHead(403).end(); return; }
      const file = resolve(DASH_DIR, cleanPath.replace(/^\/+/, ''));
      if (!file.startsWith(DASH_DIR) || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      createReadStream(file).pipe(res);
    } catch (err) {
      json(500, { error: err.message });
    }
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    try {
      const argv = process.argv.slice(2);
      const opt = (k, d = null) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
      const port = Number(opt('port', argv.find((a) => /^\d+$/.test(a)) || process.env.PORT || 8766));
      const server = await createDashboardServer({
        configPath: opt('config', null),
        rootDir: opt('root', process.cwd()),
      });
      server.listen(port, '127.0.0.1', () => {
        console.log(`Lesson Studio Dashboard running at http://127.0.0.1:${port}`);
      });
    } catch (err) {
      console.error(`ERROR [dashboard]: ${err.message}`);
      process.exit(1);
    }
  })();
}
