/**
 * Lesson Studio · Dashboard View: Kits, Modules & Asset Provenance (view-assets.js)
 */

import { escHtml } from './charts.js';

function formatBytes(n) {
  const num = Number(n) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function renderAssetsView({ root, data, ui, actions }) {
  const sa = data.sharedAssets || { modules: [], images: [] };
  const f = ui.assetsFilter;
  const kinds = [...new Set(sa.modules.map((m) => m.kind))].sort();

  const filteredMods = sa.modules.filter((m) => f.kind === 'ALL' || m.kind === f.kind);
  const filteredImgs = sa.images.filter((im) => {
    if (!f.imgQuery) return true;
    const q = f.imgQuery.toLowerCase();
    return `${im.path} ${im.source} ${im.license}`.toLowerCase().includes(q);
  });

  const provCount = sa.images.filter((i) => i.hasProvenance).length;

  root.innerHTML = `
    <div class="kpi-strip">
      <div class="kpi-cell"><div class="kpi-val">${sa.modules.length}</div><div class="kpi-lbl">Platform modules</div></div>
      <div class="kpi-cell"><div class="kpi-val">${sa.images.length}</div><div class="kpi-lbl">Lesson media images</div></div>
      <div class="kpi-cell"><div class="kpi-val">${provCount}/${sa.images.length}</div><div class="kpi-lbl">Provenance JSON paired (R-IMG-02)</div></div>
      <div class="kpi-cell"><div class="kpi-val">${escHtml(data.project?.theme || 'default')}</div><div class="kpi-lbl">Active DESIGN.md theme</div></div>
    </div>

    <h2 style="font-size:18px;margin:0 0 10px;">Shared Kits, Player &amp; Themes</h2>
    <div class="toolbar">
      <select id="assetKind" class="select-input" aria-label="Filter module kind">
        <option value="ALL">All categories (${sa.modules.length})</option>
        ${kinds.map((k) => `<option value="${escHtml(k)}" ${f.kind === k ? 'selected' : ''}>${escHtml(k)}</option>`).join('')}
      </select>
    </div>

    <table class="data-table" style="margin-bottom:28px;">
      <thead><tr><th>Module</th><th>Kind</th><th>Size</th><th>Description</th></tr></thead>
      <tbody>
        ${filteredMods.map((m) => `
          <tr>
            <td class="mono">${escHtml(m.name)}</td>
            <td><span class="badge">${escHtml(m.kind)}</span></td>
            <td class="mono">${formatBytes(m.bytes)}</td>
            <td>${escHtml(m.description)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <h2 style="font-size:18px;margin:0 0 10px;">Media Assets &amp; Provenance Ledger (R-IMG-02)</h2>
    <div class="toolbar">
      <input type="search" id="assetImgQuery" class="text-input" placeholder="Filter image path, source, license…" value="${escHtml(f.imgQuery)}">
    </div>

    ${filteredImgs.length === 0 ? '<div class="empty-state">No media assets found under the configured assets directory.</div>' : `
      <table class="data-table">
        <thead><tr><th>Asset Path</th><th>Size</th><th>Provenance</th><th>Source / License</th></tr></thead>
        <tbody>
          ${filteredImgs.map((im) => `
            <tr>
              <td class="mono">${escHtml(im.path)}</td>
              <td class="mono">${formatBytes(im.bytes)}</td>
              <td><span class="badge ${im.hasProvenance ? 'badge-pass' : 'badge-fail'}">${im.hasProvenance ? 'JSON OK' : 'MISSING JSON'}</span></td>
              <td>${escHtml([im.source, im.license].filter(Boolean).join(' · ') || '—')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `}
  `;

  root.querySelector('#assetKind')?.addEventListener('change', (e) => {
    ui.assetsFilter.kind = e.target.value;
    actions.rerender();
  });
  root.querySelector('#assetImgQuery')?.addEventListener('input', (e) => {
    ui.assetsFilter.imgQuery = e.target.value;
    actions.rerender();
  });
}
