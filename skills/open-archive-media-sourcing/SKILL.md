---
name: open-archive-media-sourcing
description: Source fresh, commercial-safe, museum-grade archival media across 9 live zero-auth open-access APIs (artic, cleveland, getty, rijks, loc, commons, openverse, nasa, wellcome) plus 5 bulk/catalog museum collections via packages/scripts/assets/archive-sourcing.mjs. Parameterized by domain.config.json (archives.enabledProviders, archives.mediaTypes for paintings, blueprints, maps, specimens, manuscripts, photographs, diagrams), enforcing non-commercial rights quarantine, contact-sheet visual vetting, --verify-canonical live API diffing, Zero-Crop Law (R-IMG-05), anti-reuse budgets (R-IMG-07), and domain-historian-critic + curatorial-pairing-critic sign-off.
---

# Lesson Studio · Open-Archive Media Sourcing (`open-archive-media-sourcing`)

Every archival visual mounted on a slide, interactive lab (`LS-I1`–`LS-I9`), homework exercise, or technical diagram does **double duty**: it proves a disciplinary principle with real primary evidence *and* gives the learner cumulative historical literacy in the field. Reusing a small handful of familiar stock plates dulls both outcomes.

Before reusing an existing asset or generating a synthetic illustration, **always check the project's live reuse index and source a fresh, commercial-safe archival plate**.

## Binding References
- **CLI Engine:** `packages/scripts/assets/archive-sourcing.mjs` (`index`, `search`, `fetch`, `validate --verify-canonical`)
- **Domain Config:** Consuming project's `domain.config.json` (`archives.enabledProviders`, `archives.mediaTypes`, `archives.maxCurriculumReuse`)
- **Full Open-Access Archive Directory:** [`references/ARCHIVE_DIRECTORY.md`](./references/ARCHIVE_DIRECTORY.md)
- **Binding Rules:** `docs/RULES.md` (`R-IMG-01`, `R-IMG-02`, `R-IMG-05`, `R-IMG-07`, `R-HIST-01`, `R-PED-07`, `R-COP-01`, `R-FACT-06`)
- **Mandatory Dual Critics:** `critics/domain-historian-critic.md` (`≥ 92/100`, `0` Hard Vetoes) and `critics/curatorial-pairing-critic.md` (`≥ 92/100`, `0` Hard Vetoes)

> **Path Resolution (`${LESSON_STUDIO_ROOT}` vs `${COURSE_ROOT}`):**
> - `${LESSON_STUDIO_ROOT}` is the directory containing the installed `lesson-studio` platform/plugin (providing `packages/`, `critics/`, `docs/`, `skills/`).
> - `${COURSE_ROOT}` is your target course repository (holding `domain.config.json`, `DESIGN.md`, `lessons/`, `assets/`).
> - **Standalone / Symlink Portability:** This skill and its `references/ARCHIVE_DIRECTORY.md` work either inside the full `lesson-studio` plugin or symlinked standalone into any course repository. When `domain.config.json` is absent, `${LESSON_STUDIO_ROOT}/packages/scripts/assets/archive-sourcing.mjs` defaults cleanly to all 9 commercial-safe APIs and `maxCurriculumReuse: 2`.

---

## 1. Domain Parameterization (`domain.config.json`)

Configure media types and preferred providers once in your consuming course repo's `domain.config.json` so searches match your subject matter cleanly:

```json
{
  "archives": {
    "enabledProviders": ["artic", "cleveland", "getty", "rijks", "loc", "commons", "openverse", "nasa", "wellcome"],
    "mediaTypes": ["Drawing", "Blueprint", "Map", "Specimen", "Manuscript", "Painting", "Photograph", "Diagram"],
    "maxCurriculumReuse": 2
  }
}
```

- **`archives.enabledProviders`:** Subset (or full list) of the 9 zero-auth commercial-safe providers prioritized for your discipline (e.g., `["wellcome", "commons", "loc", "nasa"]` for natural sciences; `["artic", "cleveland", "getty", "rijks"]` for art/architectural history; `["loc", "commons", "openverse", "nasa"]` for engineering/earth sciences).
- **`archives.mediaTypes`:** Object/medium filters passed to provider APIs (e.g., paintings, drawings, architectural blueprints, historical maps, botanical/anatomical specimens, illuminated manuscripts, technical diagrams, archival photographs).
- **`archives.maxCurriculumReuse`:** Hard curriculum-wide reuse ceiling (default `2`).

---

## 2. Mandatory 5-Step Sourcing Workflow

Trigger this workflow whenever a lesson slide, interactive lab (`LS-I1`–`LS-I9`), homework page, or diagram needs real visual evidence:

### Step 1 · Audit Current Reuse Index First (`index`)
```bash
node ${LESSON_STUDIO_ROOT}/packages/scripts/assets/archive-sourcing.mjs index
```
Inspect the generated `image-library-index.json` (`overused[]` and `assets`) before picking any existing asset. Never reuse a plate whose `totalUses` (`lessons.length + kits.length`) is already `≥ maxCurriculumReuse` (`2`) or that already serves as another lab's default specimen (`R-IMG-07`).

### Step 2 · Multi-Archive Visual Search & Contact-Sheet Vetting (`search` + `--sheet`)
```bash
node ${LESSON_STUDIO_ROOT}/packages/scripts/assets/archive-sourcing.mjs search "Chladni acoustic plate" \
  --sources wellcome,loc,commons,rijks \
  --type Drawing,Diagram,Specimen \
  --limit 4 \
  --orientation landscape \
  --sheet scratch/archive-sheet.jpg
```
- Every hit is cross-referenced against the reuse index and tagged `[FRESH]`, `[POSSIBLE MATCH: ...]`, or `[ALREADY USED IN: ...]`.
- Cropped Commons derivatives (`(cropped)` / `crop`) are automatically demoted and flagged `[CROPPED DERIVATIVE]` — always choose the uncropped institutional master.
- **Non-Commercial Rights Quarantine (`R-COP-01`):** Repositories whose 2D scan terms prohibit commercial or broad educational derivative use (such as **V&A** and **BnF Gallica**) are quarantined out of the default commercial-safe pool. Never pass `--allow-noncommercial` for standard commercial-safe builds.
- **Mandatory Visual Inspection:** Open `scratch/archive-sheet.jpg` via `read_file` before selecting any candidate. Reject display-case glare, crooked spreads, heavy book margins, low contrast, or images that do not visibly prove the slide's concept.

### Step 3 · Fetch Uncropped Master & Emit Provenance JSON (`fetch`)
```bash
node ${LESSON_STUDIO_ROOT}/packages/scripts/assets/archive-sourcing.mjs fetch \
  --url "<candidate.imageUrl>" \
  --slug "<lesson-id>-<maker>-<subject>" \
  --title "<exact canonical museum/archive title>" \
  --maker "<verified creator or studio name>" \
  --date "<exact date preserving ca. / about / probably>" \
  --medium "<exact medium/technique from catalog record>" \
  --object-type "<painting|drawing|blueprint|map|specimen|manuscript|diagram|photograph|instrument>" \
  --derivative "<none|digital-composite|archival-restoration|color-corrected>" \
  --archive "<real holding institution — NEVER Wikimedia Commons alone>" \
  --archive-id "<canonical accession / control / work ID>" \
  --license "<CC0 1.0 Public Domain | Public Domain (LoC) | CC BY 4.0>" \
  --source-url "<canonical catalog record URL>" \
  --context "<1–2 sentence verified historical & curatorial context>" \
  --pedagogy-note "<1–2 sentence concrete disciplinary takeaway>"
```
- **Hard Refusals:** `fetch` refuses non-commercial licenses (`NC`/`ND`), quarantined non-commercial scan URLs, low-resolution sources (`long edge < 1000 px` or `short edge < 600 px`), and sole `"Wikimedia Commons"` archive strings (always trace and credit the real upstream museum, library, or collection).
- **Zero-Crop Conversion (`R-IMG-05`):** Converts uncropped via `cwebp -q 86 -resize 1600 0` (preserving EXIF orientation and full aspect ratio) alongside the sibling `<slug>.json` provenance record (`R-IMG-02`) containing a ready-to-render `plateBack` object for `LS-V6` / lab specimen bars.

### Step 4 · Inspect Shipped `.webp`, Run Live Canonical Diff (`--verify-canonical`), & Re-Index
1. Inspect the final `.webp` directly with `read_file` to verify sharpness, uncropped borders, and visual alignment with the slide caption.
2. Run live canonical record diffing against upstream museum APIs:
   ```bash
   node ${LESSON_STUDIO_ROOT}/packages/scripts/assets/archive-sourcing.mjs validate --lesson <ID> --strict --verify-canonical
   node ${LESSON_STUDIO_ROOT}/packages/scripts/assets/archive-sourcing.mjs validate --live-apis
   node ${LESSON_STUDIO_ROOT}/packages/scripts/lint/spec-lint.mjs --audit-reuse
   ```
3. Re-run `index` after wiring the asset into `spec.json` or lab configs.

### Step 5 · When Synthesis Is Permitted Instead
- Use `studio-object-synthesis` (`studio-object.mjs`) when available museum photos of a physical instrument or artifact suffer from display-case glare or cluttered walls.
- Use `image-gen.mjs` ONLY when no commercial-safe archival plate exists for a controlled physical comparison — disclose `"generated-illustration"` visibly on `plate.back` (`R-IMG-04`), and NEVER fabricate fake archival artifacts or pastiches of in-copyright works (`R-COP-01`).

---

## 3. Anti-Reuse Budget (`R-IMG-07`)

| Scope | Hard Cap | Enforcement |
|---|---|---|
| **Within a single lesson (`spec.json`)** | **`0` cross-slide repeats** across slides, callouts, and embedded labs | `archive-sourcing.mjs validate --lesson <ID>`, `spec-lint.mjs` |
| **Across the course + labs** | **`totalUses ≤ archives.maxCurriculumReuse`** (default `2`; `3+` = OVERUSED) | `image-library-index.json`, `validate --strict` |
| **Across showcase labs (`LS-I1`–`LS-I9`)** | **`0` shared default specimens** — each lab owns distinct primary plate(s) | `curatorial-pairing-critic` |
| **Explicit callback exception** | Permitted only when a later unit intentionally recalls an anchor plate for cross-unit synthesis; document in `blueprint.json` (`assetAuditNote`). | `curatorial-pairing-critic` |

---

## 4. Open-Access Archive Pool (Quick Reference)

See [`references/ARCHIVE_DIRECTORY.md`](./references/ARCHIVE_DIRECTORY.md) for verified endpoints, IIIF quirks, canonical diff rules, and media coverage across all 14 archives + 2 quarantined institutions:

- **9 Live Commercial-Safe Zero-Auth APIs:** Art Institute of Chicago (`artic`, CC0), Cleveland Museum of Art (`cleveland`, CC0), J. Paul Getty Museum (`getty`, CC0), Rijksmuseum Amsterdam (`rijks`, CC0/PDM), Library of Congress (`loc`, PD), Wikimedia Commons (`commons`, aggregator — trace upstream holder!), Openverse (`openverse`, CC0/PDM/CC BY/BY-SA), NASA (`nasa`, US Gov PD), Wellcome Collection (`wellcome`, PDM/CC0/CC BY/BY-SA).
- **5 Bulk / Linked-Art / Optional-Key Commercial-Safe Museum Catalogs:** Yale Collections / LUX, New York Public Library Digital Collections (`NYPL_API_TOKEN`), National Gallery of Art Open Data (CC0 CSV + IIIF), Metropolitan Museum of Art Open Access (CC0 CSV + REST, verify `isPublicDomain === true`), Smithsonian Open Access (`DATA_GOV_API_KEY`, CC0).
- **2 Quarantined Non-Commercial Scan Archives:** Victoria & Albert Museum (`vam`) and BnF Gallica — excluded from default commercial-safe builds (`R-COP-01`).

---

## 5. Historical Breadth, Visible Provenance & Dual-Critic Gate (`R-HIST-01`)

- **Historical, Geographic & Creator Diversity:** Across multi-lesson units (and sets `≥ 12` plates), draw across eras, regions, and underrepresented makers rather than recycling a narrow repertoire; verify copyright expiration carefully in global jurisdictions before ingesting 20th-century works.
- **Visible Provenance On Screen:** Always render `plate.back` (or lab specimen footer) with `title`, verified `maker`, preserved `date` qualifiers (`ca.`, `about`, `probably`), exact `medium`, holding `archive`, `license`, and a crisp **2-sentence note** pairing 1 verified historical sentence + 1 concrete disciplinary insight.
- **Mandatory Dual-Critic Sign-Off:**
  1. **`domain-historian-critic`** (`critics/domain-historian-critic.md`, **PASS `≥ 92/100` + `0` Hard Vetoes**) — verifies live `--verify-canonical` record parity, accurate domain chronology (augmented by optional `--domain-validator` hook), medium/object-type/derivative honesty, upstream holding institution, commercial-safe rights, and global historical breadth.
  2. **`curatorial-pairing-critic`** (`critics/curatorial-pairing-critic.md`, **PASS `≥ 92/100` + `0` Hard Vetoes**) — verifies 2-second pixel-to-concept proof, `R-IMG-07` freshness, uncropped scan quality (`R-IMG-05`), visibly rendered provenance storytelling, and zero faux-archival AI substitutes.
