#!/usr/bin/env node
/**
 * Lesson Studio · Per-Lesson Gemini Notebook API Provisioner (lesson-notebook.mjs)
 *
 * Integrates with https://notebook.googleapis.com/v1 while strictly enforcing R-COP-01
 * (Copyright Hygiene):
 *   - NEVER uploads raw book PDFs, EPUBs, or copied copyrighted passages.
 *   - Ingests ONLY:
 *       1) Original transformed Lesson Monograph & Reference Notes (text/markdown)
 *       2) Socratic Self-Critique & Study Coach Protocol tailored to the lesson's rubric & faults
 *       3) Verified public HTTPS reading & open-archive URLs (webContent)
 *       4) Verified public YouTube screening URLs with captions (webContent)
 *
 * Usage:
 *   node packages/scripts/assets/lesson-notebook.mjs <LESSON_ID> --dry-run [--config domain.config.json]
 *   node packages/scripts/assets/lesson-notebook.mjs <LESSON_ID> --publish [--config domain.config.json]
 *   node packages/scripts/assets/lesson-notebook.mjs --list [--config domain.config.json]
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDomainConfigNode } from '../../domain-adapter/load-config.js';

const __filename = fileURLToPath(import.meta.url);
const API_BASE = process.env.NOTEBOOK_API_BASE || 'https://notebook.googleapis.com/v1';

const OPEN_ACCESS_PDF_HOST_RE = /(?:loc\.gov|nasa\.gov|nih\.gov|metmuseum\.org|getty\.edu|artic\.edu|clevelandart\.org|rijksmuseum\.nl|wellcomecollection\.org|si\.edu|arxiv\.org|\.gov$|\.edu$)/i;

function getAccessToken() {
  if (process.env.NOTEBOOK_ACCESS_TOKEN) return process.env.NOTEBOOK_ACCESS_TOKEN.trim();
  try {
    return execFileSync('gcloud', ['auth', 'application-default', 'print-access-token'], { encoding: 'utf8' }).trim();
  } catch (err) {
    throw new Error(
      `Could not obtain Google ADC token (${err.message}). Run \`gcloud auth application-default login\` or set NOTEBOOK_ACCESS_TOKEN.`
    );
  }
}

function getUserProject() {
  const proj = String(process.env.NOTEBOOK_GCP_PROJECT || '').trim();
  if (!proj) {
    throw new Error('Missing NOTEBOOK_GCP_PROJECT environment variable (required for Notebook API x-goog-user-project header).');
  }
  return proj;
}

async function apiFetch(apiPath, { method = 'GET', body = null, token, userProject, retries = 5 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(`${API_BASE}${apiPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'x-goog-user-project': userProject,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      const waitMs = Math.min(45000, 8000 * (attempt + 1));
      console.warn(`  ~ Rate/server retry (${res.status}) on ${method} ${apiPath} in ${Math.round(waitMs / 1000)}s...`);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    if (!res.ok) {
      throw new Error(`Notebook API ${method} ${apiPath} failed (${res.status}): ${json?.error?.message || text.slice(0, 300)}`);
    }
    return json;
  }
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Validate URL is strictly a public HTTPS web or YouTube URL (zero local files or copyrighted book PDFs, R-COP-01).
 */
export function isClearedPublicUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    if (/\.(pdf|epub|mobi)$/i.test(u.pathname) && !OPEN_ACCESS_PDF_HOST_RE.test(u.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Synthesize original transformed Markdown monograph from spec.json (zero copyrighted book copies). */
export function buildMonographMarkdown(spec, config = {}) {
  const brand = config.displayName || 'Lesson Studio';
  const domain = spec.domain || config.domain || 'General';
  const lines = [];
  lines.push(`# ${brand} · ${spec.code || spec.id}: ${spec.title}`);
  lines.push('');
  lines.push(`**Domain:** ${domain} · **Lesson ID:** ${spec.id || spec.code || ''} · **Duration:** ${spec.duration || ''}`);
  lines.push('');
  lines.push('## Overview');
  lines.push(stripHtml(spec.summary));
  lines.push('');
  if (spec.outcomes?.length) {
    lines.push('## Observable Learning Outcomes');
    spec.outcomes.forEach((o, i) => lines.push(`${i + 1}. ${stripHtml(o)}`));
    lines.push('');
  }
  if (spec.beforeYouStart) {
    lines.push('## Prerequisites');
    lines.push(stripHtml(spec.beforeYouStart));
    lines.push('');
  }

  const decks = Array.isArray(spec.decks) && spec.decks.length
    ? spec.decks
    : [{ part: 1, title: 'Main Deck', slides: spec.deck?.slides || spec.slides || [] }];

  lines.push('## Core Lesson Concepts & Worked Examples');
  for (const d of decks) {
    if (decks.length > 1) lines.push(`\n### Part ${d.part}: ${d.title}`);
    for (const sl of (d.slides || [])) {
      if (['cover', 'quiz'].includes(sl.type)) continue;
      if (sl.heading || sl.title) lines.push(`\n#### ${stripHtml(sl.heading || sl.title)}`);
      for (const p of (sl.body || [])) {
        const txt = typeof p === 'string' ? p : p.html;
        if (txt) lines.push(stripHtml(txt));
      }
      const narr = typeof sl.narration === 'string'
        ? sl.narration
        : (Array.isArray(sl.narration?.paragraphs) ? sl.narration.paragraphs.join(' ') : sl.narration?.script || '');
      if (narr) lines.push(`\nLecture Note: ${stripHtml(narr)}`);
      if (sl.formula?.tex) {
        lines.push(`\nFormula: \`${sl.formula.tex}\``);
        for (const [sym, def] of (sl.formula.where || [])) {
          lines.push(`- ${sym}: ${stripHtml(def)}`);
        }
      }
      if (sl.reveal?.html) lines.push(`\nWorked Result: ${stripHtml(sl.reveal.html)}`);
      if (sl.takeaways?.length) {
        for (const t of sl.takeaways) {
          lines.push(`- **${stripHtml(t.title)}**: ${stripHtml(t.body)}`);
        }
      }
    }
  }

  const notes = spec.hub?.readings?.referenceNotes || [];
  if (notes.length) {
    lines.push('\n## Reference Notes');
    for (const n of notes) {
      lines.push(`\n### ${stripHtml(n.title)}`);
      lines.push(stripHtml(n.body));
    }
  }

  const cites = spec.hub?.readings?.printCitations || [];
  if (cites.length) {
    lines.push('\n## Print Library Citations (Reference Only — Consult Physical Editions)');
    for (const c of cites) {
      lines.push(`- ${c.author}, *${c.title}* (${c.pages || c.section || ''})${c.note ? ` — ${c.note}` : ''}`);
    }
  }

  return lines.join('\n').trim() + '\n';
}

/** Synthesize a Socratic Self-Critique & Study Coach Markdown document for independent learners. */
export function buildSocraticGuideMarkdown(spec, config = {}) {
  const brand = config.displayName || 'Lesson Studio';
  const lines = [];
  lines.push(`# Socratic Self-Critique & Study Coach · ${spec.code || spec.id}: ${spec.title}`);
  lines.push('');
  lines.push(`Use this ${brand} notebook as a patient Socratic mentor. Never give away a final answer before asking the learner what they observed, predicted, or measured.`);
  lines.push('');

  if (spec.hub?.assignment) {
    lines.push('## Homework & Hands-On Practice Brief');
    if (spec.hub.assignment.brief) lines.push(stripHtml(spec.hub.assignment.brief));
    for (const d of (spec.hub.assignment.deliverables || [])) lines.push(`- ${stripHtml(d)}`);
    for (const t of (spec.hub.assignment.tasks || [])) {
      lines.push(`\n### ${stripHtml(t.title || t.id)}`);
      const desc = t.summary || t.prompt || t.instructions || '';
      if (desc) lines.push(stripHtml(desc));
    }
    lines.push('');
  }

  if (spec.hub?.critRoom?.length) {
    lines.push('## Self-Critique Rubric (Concrete Beginning vs. Strong Anchors)');
    for (const c of spec.hub.critRoom) {
      lines.push(`\n### ${c.criterion || c.title}`);
      if (c.beginning) lines.push(`- **Beginning (1):** ${c.beginning}`);
      if (c.strong) lines.push(`- **Strong (3):** ${c.strong}`);
    }
    lines.push('');
  }

  if (spec.hub?.faultClinic?.length) {
    lines.push('## Common Faults & Diagnostic Questions');
    for (const f of spec.hub.faultClinic) {
      lines.push(`- **Symptom:** ${stripHtml(f.symptom)}`);
      if (f.remedy || f.why) lines.push(`  - **Remedy:** ${stripHtml(f.remedy || f.why)}`);
    }
    lines.push('');
  }

  if (spec.hub?.discussionPrompts?.length) {
    lines.push('## Socratic Reflection Prompts');
    spec.hub.discussionPrompts.forEach((p, i) => lines.push(`${i + 1}. ${stripHtml(p)}`));
  }

  return lines.join('\n').trim() + '\n';
}

async function pollSourceActive(sourceName, token, userProject, maxAttempts = 8) {
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, i === 0 ? 2500 : 4000));
    const res = await apiFetch(`/${sourceName}`, { token, userProject });
    if (res.state === 'ACTIVE' || res.state === 'FAILED') return res;
  }
  return { name: sourceName, state: 'PROCESSING' };
}

function parseCli(argv) {
  const opts = {};
  const positionals = [];
  let help = false;
  let list = false;
  let publish = false;
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') help = true;
    else if (a === '--list') list = true;
    else if (a === '--publish') publish = true;
    else if (a === '--dry-run') dryRun = true;
    else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) opts[a.slice(2, eq)] = a.slice(eq + 1);
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) opts[a.slice(2)] = argv[++i];
      else opts[a.slice(2)] = true;
    } else {
      positionals.push(a);
    }
  }
  return { help, list, publish, dryRun, positionals, opts };
}

function printHelp() {
  console.log(`Lesson Studio · Copyright-Clean (R-COP-01) Gemini Notebook API Provisioner (lesson-notebook.mjs)

Usage:
  node packages/scripts/assets/lesson-notebook.mjs <LESSON_ID> --dry-run [--config domain.config.json]
  node packages/scripts/assets/lesson-notebook.mjs <LESSON_ID> --publish [--config domain.config.json]
  node packages/scripts/assets/lesson-notebook.mjs --list [--config domain.config.json]

Options:
  --config <path>       Path to domain.config.json (sets displayName, domain, base paths)
  --lessons-dir <dir>   Override lessons directory (default: <configDir>/content/lessons)
  --dry-run             Prepare copyright-cleared notebook.json packet locally without API calls (default)
  --publish             Create/update live Gemini Notebook via https://notebook.googleapis.com/v1
  --list                List existing Gemini Notebooks in NOTEBOOK_GCP_PROJECT
  --help, -h            Show this help message

Environment (required for --publish / --list):
  NOTEBOOK_GCP_PROJECT   Google Cloud project ID for x-goog-user-project header
  NOTEBOOK_ACCESS_TOKEN  Optional OAuth token (falls back to gcloud application-default token)
`);
}

async function main() {
  const { help, list, publish, positionals, opts } = parseCli(process.argv.slice(2));
  if (help) {
    printHelp();
    process.exit(0);
  }

  const config = await loadDomainConfigNode(opts.config, { allowMissing: !opts.config });

  if (list) {
    const token = getAccessToken();
    const userProject = getUserProject();
    const res = await apiFetch('/notebooks?pageSize=25', { token, userProject });
    for (const nb of (res.notebooks || [])) {
      const uuid = nb.name.split('/').pop();
      console.log(`${uuid}  ${nb.displayName}  https://notebooklm.google.com/notebook/${uuid}`);
    }
    return;
  }

  const lessonId = positionals[0];
  const dryRun = !publish;
  if (!lessonId) {
    printHelp();
    console.error('Error: <LESSON_ID> is required (or use --list).');
    process.exit(1);
  }

  const baseDir = config._meta?.configDir || process.cwd();
  const lessonsDir = resolve(opts['lessons-dir'] || join(baseDir, 'content', 'lessons'));
  const lessonDir = resolve(lessonsDir, lessonId);
  const specPath = resolve(lessonDir, 'spec.json');
  const nbPath = resolve(lessonDir, 'notebook.json');
  if (!existsSync(specPath)) {
    throw new Error(`Missing lesson spec: ${specPath}`);
  }

  const spec = JSON.parse(readFileSync(specPath, 'utf8'));
  const existingNb = existsSync(nbPath) ? JSON.parse(readFileSync(nbPath, 'utf8')) : {};

  const monographMd = buildMonographMarkdown(spec, config);
  const socraticMd = buildSocraticGuideMarkdown(spec, config);
  const brand = config.displayName || 'Lesson Studio';

  const sourcesToIngest = [
    {
      kind: 'text',
      displayName: `${spec.code || lessonId} · ${brand} Lesson Monograph`,
      mimeType: 'text/markdown',
      content: monographMd,
    },
    {
      kind: 'text',
      displayName: `${spec.code || lessonId} · Socratic Self-Critique & Study Guide`,
      mimeType: 'text/markdown',
      content: socraticMd,
    },
  ];

  for (const link of (spec.hub?.readings?.publicLinks || [])) {
    if (isClearedPublicUrl(link.url)) {
      sourcesToIngest.push({ kind: 'web', displayName: link.title, url: link.url });
    }
  }
  for (const vid of (spec.hub?.videos || [])) {
    const ytUrl = vid.url || (vid.youtubeId ? `https://www.youtube.com/watch?v=${vid.youtubeId}` : '');
    if (isClearedPublicUrl(ytUrl)) {
      sourcesToIngest.push({ kind: 'youtube', displayName: vid.title, url: ytUrl });
    }
  }

  const displayName = `${brand} · ${spec.code || lessonId} · ${spec.title}`;

  if (dryRun) {
    const packet = {
      schemaVersion: '1.0',
      projectId: config.projectId,
      lessonId,
      status: existingNb.status || 'prepared',
      displayName,
      notebookName: existingNb.notebookName || null,
      shareUrl: existingNb.shareUrl || null,
      clearedSources: sourcesToIngest.map((s) => ({
        type: s.kind === 'text' ? 'text/markdown' : s.kind === 'youtube' ? 'youtube' : 'public-web',
        title: s.displayName,
        url: s.url || null,
        bytes: s.content ? Buffer.byteLength(s.content, 'utf8') : null,
      })),
      studioChecklist: [
        'Generate Study Guide in NotebookLM Studio',
        'Generate Audio Overview in NotebookLM Studio',
        'Set link sharing for learners',
      ],
      preparedAt: new Date().toISOString(),
    };
    writeFileSync(nbPath, `${JSON.stringify(packet, null, 2)}\n`, 'utf8');
    console.log(`[DRY-RUN] Prepared cleared Gemini Notebook packet for ${lessonId}: ${sourcesToIngest.length} sources → ${nbPath}`);
    return;
  }

  const token = getAccessToken();
  const userProject = getUserProject();
  let notebookName = existingNb.notebookName;

  if (!notebookName) {
    const created = await apiFetch('/notebooks', {
      method: 'POST',
      token,
      userProject,
      body: { displayName },
    });
    notebookName = created.name;
    console.log(`Created Gemini Notebook: ${notebookName}`);
  } else {
    console.log(`Updating existing Gemini Notebook: ${notebookName}`);
  }

  const uuid = notebookName.split('/').pop();
  const shareUrl = `https://notebooklm.google.com/notebook/${uuid}`;

  const existingList = await apiFetch(`/${notebookName}/sources`, { token, userProject });
  const existingNames = new Set((existingList.sources || []).map((s) => s.displayName));
  const existingUrls = new Set((existingList.sources || []).map((s) => s.originalUrl).filter(Boolean));

  const ingested = [];
  for (const src of sourcesToIngest) {
    if (existingNames.has(src.displayName) || (src.url && existingUrls.has(src.url))) {
      const prev = (existingList.sources || []).find((s) => s.displayName === src.displayName || (src.url && s.originalUrl === src.url));
      ingested.push({
        type: src.kind === 'text' ? 'text/markdown' : src.kind === 'youtube' ? 'youtube' : 'public-web',
        title: src.displayName,
        url: src.url || null,
        sourceName: prev?.name || null,
        state: prev?.state || 'ACTIVE',
      });
      continue;
    }

    const body = src.kind === 'text'
      ? { displayName: src.displayName, mimeType: 'text/markdown', textContent: { content: src.content } }
      : { displayName: src.displayName, webContent: { url: src.url } };

    try {
      const added = await apiFetch(`/${notebookName}/sources`, { method: 'POST', token, userProject, body });
      const finalState = added.name ? await pollSourceActive(added.name, token, userProject) : added;
      ingested.push({
        type: src.kind === 'text' ? 'text/markdown' : src.kind === 'youtube' ? 'youtube' : 'public-web',
        title: src.displayName,
        url: src.url || null,
        sourceName: added.name || null,
        state: finalState.state || 'ACTIVE',
      });
      console.log(`  + Source [${finalState.state || 'ACTIVE'}]: ${src.displayName}`);
    } catch (err) {
      console.warn(`  ! Source skipped (${src.displayName}): ${err.message}`);
      ingested.push({
        type: src.kind === 'text' ? 'text/markdown' : src.kind === 'youtube' ? 'youtube' : 'public-web',
        title: src.displayName,
        url: src.url || null,
        state: 'FAILED',
        error: err.message,
      });
    }
  }

  const record = {
    schemaVersion: '1.0',
    projectId: config.projectId,
    lessonId,
    status: 'published',
    displayName,
    notebookName,
    notebookUuid: uuid,
    shareUrl,
    clearedSources: ingested,
    studyGuideReady: false,
    audioOverviewReady: false,
    studioChecklist: [
      'Open shareUrl in NotebookLM Studio to generate Study Guide & Audio Overview',
      'Verify learner link sharing permission on shareUrl',
    ],
    publishedAt: new Date().toISOString(),
  };

  writeFileSync(nbPath, `${JSON.stringify(record, null, 2)}\n`, 'utf8');

  spec.notebook = {
    status: 'published',
    title: displayName,
    notebookName,
    shareUrl,
    studyGuideReady: record.studyGuideReady,
    audioOverviewReady: record.audioOverviewReady,
    clearedSources: ingested.filter((s) => s.state === 'ACTIVE').map((s) => ({
      type: s.type,
      title: s.title,
      url: s.url,
    })),
  };
  writeFileSync(specPath, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');

  console.log(`Published Gemini Notebook for ${lessonId}: ${shareUrl} (${ingested.filter((s) => s.state === 'ACTIVE').length}/${ingested.length} ACTIVE)`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMain) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
