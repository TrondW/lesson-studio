# Lesson Studio · Open-Access Media Archive Directory (9 Live APIs + 5 Museum Catalogs)

Complete technical and curatorial reference for Lesson Studio's **9 live commercial-safe zero-auth museum & archival APIs** (default pool in `packages/scripts/assets/archive-sourcing.mjs`), **5 high-value bulk / Linked Art / optional-key commercial-safe museum catalogs**, and **2 quarantined non-commercial-scan archives** (`V&A`, `BnF Gallica`).

Every live endpoint, IIIF behavior, canonical verifier (`--verify-canonical`), and rights filter below supports multi-domain media sourcing configured via `domain.config.json → archives.mediaTypes` (paintings, drawings, blueprints, maps, specimens, manuscripts, diagrams, prints, instruments, and archival photographs).

---

## Part I · The 9 Live Commercial-Safe Zero-Auth Archives (`archive-sourcing.mjs` Default Pool)

### 1. Art Institute of Chicago (`artic`)
- **License:** **CC0 1.0 Public Domain** (strictly filtered via `query[bool][must][0][term][is_public_domain]=true`).
- **Search API & Canonical Diff Endpoint (`--verify-canonical`):**
  ```text
  https://api.artic.edu/api/v1/artworks/search?q=<QUERY>&query[bool][must][0][term][is_public_domain]=true&fields=id,title,artist_title,date_display,medium_display,image_id,artwork_type_title,artwork_type_id,credit_line,thumbnail&limit=20
  https://api.artic.edu/api/v1/artworks/<id>?fields=id,title,artist_title,date_display,medium_display,artwork_type_title,is_public_domain,credit_line
  ```
  *(Optional `artwork_type_id` filtering aligns with `archives.mediaTypes`; always read `medium_display` and `artwork_type_title` verbatim rather than assuming medium.)*
- **IIIF Image URL (Verified CDN Quirk):**
  ```text
  https://www.artic.edu/iiif/2/<image_id>/full/<native_width>,/0/default.jpg
  ```
  - **Critical CDN behavior:** ARTIC's WAF returns **HTTP 403** on `/full/1600,/` and `/full/full/`, and silently downscales `/full/1686,/` to `843 px`. Requesting the exact native width (`thumbnail.width` from API or `info.json`) returns the true `2000–4000 px` museum master JPEG, with `1200,` as a crisp fallback. `archive-sourcing.mjs` automates this resolution.
  - Thumbnails: `https://www.artic.edu/iiif/2/<image_id>/full/400,/0/default.jpg`.
- **Cross-Domain Strengths:** Calibrated high-resolution CC0 paintings, architectural drawings, textiles, ceramics, prints, decorative design objects, Asian/European/Americas art, and historical archival plates.
- **CLI Example:**
  ```bash
  node packages/scripts/assets/archive-sourcing.mjs search "architectural elevation" --sources artic --limit 4 --sheet scratch/artic.jpg
  ```

---

### 2. Cleveland Museum of Art (`cleveland`)
- **License:** **CC0 1.0 Public Domain** (strictly filtered via `cc0=1` and verified `share_license_status === "CC0"`).
- **Search API & Canonical Diff Endpoint (`--verify-canonical`):**
  ```text
  https://openaccess-api.clevelandart.org/api/artworks/?q=<QUERY>&cc0=1&has_image=1&limit=20
  https://openaccess-api.clevelandart.org/api/artworks/<accession_number>
  ```
  *(Optional `&type=<MediaType>` narrows to `Painting`, `Drawing`, `Print`, `Sculpture`, `Manuscript`, `Textile`, `Photograph`, etc., falling back cleanly if 0 hits.)*
- **Direct Image URLs:**
  - Print master: `images.print.url` (typically `~3400 px` long-edge direct CDN JPEG).
  - Web fallback: `images.web.url` (`~1000–1200 px` JPEG).
- **Cross-Domain Strengths:** Zero IIIF complexity; rich curatorial `tombstone`, `technique`, `creators[].biography`, and `did_you_know` metadata ideal for visible provenance notes across world art, engineering artifacts, manuscripts, drawings, and prints.
- **CLI Example:**
  ```bash
  node packages/scripts/assets/archive-sourcing.mjs search "illuminated manuscript geometry" --sources cleveland --limit 4
  ```

---

### 3. J. Paul Getty Museum · Open Content Program (`getty`)
- **License:** **CC0 1.0 Public Domain** (double-verified via `open_content=true`, manifest license check, and Linked Art `subject_to` validation rejecting any `rightsstatements.org/vocab/InC/1.0/` or `In Copyright` work).
- **Search API, Linked Art & Canonical Diff Endpoints (`--verify-canonical`):**
  ```text
  https://www.getty.edu/art/collection/api/search?q=<QUERY>&open_content=true&is_parent=false&images=true&size=20
  https://data.getty.edu/museum/collection/object/<uuid>
  https://www.getty.edu/art/collection/object/<slug>
  ```
  - `is_parent=false` skips bound album covers and reaches individual leaves/plates directly (falling back without `is_parent=false` on zero hits).
  - Linked Art enrichment (`Accept: application/ld+json`) verifies exact `Materials Description`, `Dimensions Statement`, accession number, and preserved `about` / `ca.` date qualifiers.
- **IIIF Image API v3 (Level 2):**
  - Dimensions check: `https://media.getty.edu/iiif/image/<thumbUuid>/info.json` (masters often `3,700–11,500 px`; enforce `≥ 1000 px` long edge).
  - Master image: `https://media.getty.edu/iiif/image/<thumbUuid>/full/!1600,1600/0/default.jpg` (or `/full/max/0/default.jpg` for `1000–1599 px` native masters).
- **Cross-Domain Strengths:** Illuminated manuscripts, architectural drawings, Greek/Roman antiquities, scientific decorative instruments, European paintings, sculptures, and global 19th-century archival plates.
- **CLI Example:**
  ```bash
  node packages/scripts/assets/archive-sourcing.mjs search "astronomical manuscript" --sources getty --limit 4 --sheet scratch/getty.jpg
  ```

---

### 4. Rijksmuseum Amsterdam · Linked Art (`rijks`)
- **License:** **Public Domain Mark / CC0** (verified inside Linked Art `subject_of[].digitally_carried_by[].referred_to_by[]` — accepts ONLY `creativecommons.org/publicdomain/` / `"Public Domain"`, strictly rejecting `InC/1.0/`).
- **Search API & Canonical Diff Endpoint (`--verify-canonical`):**
  ```text
  https://data.rijksmuseum.nl/search/collection?imageAvailable=true&description=<QUERY>
  https://data.rijksmuseum.nl/search/collection?objectNumber=<OBJECT_NUMBER>
  ```
  *(Supports optional `&type=<mediaType>` and parallel `title=` / `creator=` lookups. Never invent artist/workshop attributions when `produced_by.carried_out_by` reports `"anonymous"`.)*
- **Object & IIIF Resolution:** Resolve `https://id.rijksmuseum.nl/<id>` with `Accept: application/ld+json` and extract `iiif.micr.io/<hash>/full/1600,/0/default.jpg` (native masters routinely `3000–6000 px`).
- **Cross-Domain Strengths:** Maritime cartography, scientific/navigational instruments, architectural plans, Dutch & European paintings, botanical etchings, Asian ceramics and prints, and historical documentary holdings.
- **CLI Example:**
  ```bash
  node packages/scripts/assets/archive-sourcing.mjs search "celestial globe brass" --sources rijks --limit 4
  ```

---

### 5. Library of Congress (`loc`)
- **License:** **Public Domain / No known restrictions on publication** (verified via `unrestricted !== false` and `item.rights_information`; rejects restricted items and preserves required credit statements where applicable).
- **Search & Item APIs (Official JSON API + Commons LoC Mirror Fallback on HTTP 429):**
  ```text
  https://www.loc.gov/pictures/search/?q=<QUERY>&fo=json&c=24
  https://www.loc.gov/pictures/item/<pk>/?fo=json
  https://www.loc.gov/maps/?q=<QUERY>&fo=json&c=24
  ```
  - When automated queries hit rate throttling (`HTTP 429`), `archive-sourcing.mjs` falls back cleanly to verified Wikimedia Commons LoC master scans (never bypassing challenges) and demotes `(cropped)` derivatives below uncropped masters.
- **Cross-Domain Strengths:** Historic American Buildings Survey (HABS) architectural blueprints and measured drawings, Historic American Engineering Record (HAER) bridges/machinery, Sanborn fire-insurance & topographic maps, patent drawings, posters, sheet music, manuscripts, and documentary collections.
- **CLI Example:**
  ```bash
  node packages/scripts/assets/archive-sourcing.mjs search "HABS measured drawing truss bridge" --sources loc --limit 4
  ```

---

### 6. Wikimedia Commons (`commons`) — *Aggregator Only (Upstream Holder Mandatory)*
- **License:** Strictly filtered to **`Public domain`**, **`PD-*`**, **`CC0`**, **`CC BY`**, and **`CC BY-SA`** (zero `NC`, `ND`, `Non-free`, or `Fair use`).
- **Mandatory Upstream-Holder Rule:** **Wikimedia Commons is NEVER a holding `archive`.** `archive-sourcing.mjs` parses `extmetadata` (`Credit`, `Source`, `Institution`, `ImageDescription`) to surface the true holding museum, library, or scientific collection — flagging dealer/auction/personal blog scans for manual vetting — and live-diffs `extmetadata` under `--verify-canonical`.
- **Search API:**
  ```text
  https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=<QUERY>+filetype:bitmap&gsrlimit=20&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600&format=json
  ```
- **Verified Filters:** Raster bitmaps only (`image/jpeg`, `image/png`, `image/webp`, `image/tiff` via JPEG master), `width >= 1000 px`, demotes `(cropped)` files, and flags digital restorations (`_edit`, `_restored`) for explicit `derivative` disclosure.
- **Cross-Domain Strengths:** Broadest cross-discipline aggregator — botanical plates, geological outcrops, historical schematics, scientific apparatus, paleontological fossils, musical instruments, cartography, and contemporary CC BY field documentation.

---

### 7. Openverse Aggregator (`openverse`)
- **License:** Strictly filtered via `license=cc0,pdm,by,by-sa` (commercial-safe CC/PD only; zero NC/ND).
- **Search API:**
  ```text
  https://api.openverse.org/v1/images/?q=<QUERY>&license=cc0,pdm,by,by-sa&page_size=24
  ```
- **Verified Filters:** Enforces `width >= 1000 px`, rejects vector clip art, and strips known watermarked stock domains/keywords.
- **Cross-Domain Strengths:** Contemporary real-world visual evidence — modern civil infrastructure, laboratory apparatus, ecosystems, materials science specimens, urban architecture, and field studies under clean CC0 / CC BY licenses.

---

### 8. NASA Image & Video Library (`nasa`)
- **License:** **Public Domain (U.S. Government / NASA)** — credit NASA transparently, never imply endorsement, and respect NASA insignia/likeness guidelines.
- **Search & Canonical Diff APIs:**
  ```text
  https://images-api.nasa.gov/search?q=<QUERY>&media_type=image&page_size=15
  https://images-api.nasa.gov/search?nasa_id=<NASA_ID>
  ```
  Resolves `collection.json` to `~large.jpg` or `~orig.jpg` (`https://`) and reads exact pixel dimensions from `metadata.json`.
- **Cross-Domain Strengths:** Earth observation & climate hydrology, atmospheric fluid dynamics, wind-tunnel aerodynamics, orbital mechanics, planetary geology, spectroscopy, aerospace structures, and extreme-contrast lighting physics.

---

### 9. Wellcome Collection, London (`wellcome`)
- **License:** Strictly filtered via `locations.license=pdm,cc0,cc-by,cc-by-sa` (zero `InC` / `NC` / `ND`).
- **Search, Enrichment & Canonical Diff APIs:**
  ```text
  https://api.wellcomecollection.org/catalogue/v2/images?query=<QUERY>&locations.license=pdm,cc0,cc-by,cc-by-sa&pageSize=20
  https://api.wellcomecollection.org/catalogue/v2/works/<workId>?include=contributors,production,identifiers
  ```
  Deduplicates results by canonical `workId`, emits `workId` as `archiveId`, verifies IIIF `info.json` dimensions (`≥ 1000 px`), and retrieves `full/1600,/0/default.jpg`.
- **Cross-Domain Strengths:** Anatomy, botany, microbiology, historical chemistry & physics engravings, medical instruments, photomicrography, early radiographs, natural-history plates, and global scientific manuscripts.

---

## Part II · 5 Commercial-Safe Bulk / Linked-Art / Optional-Key Museum Catalogs

When a discipline needs primary artifacts held by these major Open Access institutions, locate verified records via their catalogs/bulk dumps and ingest directly with `archive-sourcing.mjs fetch`:

### 10. Yale Collections / LUX (`lux.collections.yale.edu`)
- **License:** Commercial Open Access (Public Domain / CC0 works across Yale University Art Gallery, Beinecke Rare Book & Manuscript Library, Yale Peabody Museum, and Yale Center for British Art).
- **Access Method:** Browser-curated Linked Art portal (`https://lux.collections.yale.edu/`) and object IIIF manifests *(automated CLI hits to `/api/search/item` may trigger WAF `HTTP 202` — never bypass challenges; curate via browser and pass canonical URLs to `fetch`)*.
- **Strengths:** Natural-history specimens (Peabody), rare scientific treatises and maps (Beinecke), British/American art, and historical prints.

### 11. New York Public Library (NYPL) Digital Collections
- **License:** Public Domain (commercial-safe — filter `rights=pd`, "no known U.S. copyright restrictions").
- **Access Method:** Web catalog (`https://digitalcollections.nypl.org/search/index?filters[rights]=pd`) or free-token REST API (`http://api.repo.nypl.org/api/v2/items/search?q=<QUERY>&publicDomainOnly=true` with `NYPL_API_TOKEN`).
- **Strengths:** Historical maps & atlases, natural-history engravings, urban architecture, sheet music, theatrical design, and rare manuscripts.

### 12. National Gallery of Art (NGA) Open Data
- **License:** **CC0 1.0 Public Domain** (Open Access images and metadata).
- **Access Method:** Zero-auth GitHub CSV + IIIF (`https://github.com/NationalGalleryOfArt/opendata`): join `data/objects.csv` with `data/published_images.csv` (`iiifurl`, `width`, `height`) and pull `<iiifurl>/full/!1600,1600/0/default.jpg` for verified CC0 rows.
- **Strengths:** Index of American Design watercolors, Renaissance–19th-century paintings, architectural drawings, prints, and botanical plates.

### 13. The Metropolitan Museum of Art Open Access
- **License:** **CC0 1.0 Public Domain** — **MUST verify `isPublicDomain === true`** on the live object JSON before ingesting!
- **Access Method:** Bulk CSV (`https://github.com/metmuseum/openaccess` `MetObjects.csv`, filter `Is Public Domain == True` by `Department`) + live REST detail endpoint `https://collectionapi.metmuseum.org/public/collection/v1/objects/<objectID>` (`primaryImage`, `objectURL`, `medium`, `accessionNumber`).
- **Strengths:** Musical instruments, armor & metallurgy, architectural fragments, drawings, ceramics, textiles, manuscripts, and world art across 17 curatorial departments.

### 14. Smithsonian Open Access (`api.si.edu`)
- **License:** **CC0 1.0 Public Domain** (4.9M+ objects across 19 museums and archives).
- **Access Method:** Free key from `https://api.data.gov/signup/` (`DATA_GOV_API_KEY`):
  ```text
  https://api.si.edu/openaccess/api/v1.0/search?q=<QUERY>+AND+online_media_type:Images&rows=20&api_key=$DATA_GOV_API_KEY
  ```
  Filter by `unit_code` (`NMNH` Natural History specimens/fossils/minerals, `NMAH` American History engineering/instruments/medicine, `NASM` Air & Space, `CHNDM` Cooper Hewitt Design, `SAAM` American Art, `NPG` Portrait Gallery).

---

## Part III · Quarantined Archives ("PD Work, Restricted Non-Commercial Scan Terms")

Do **NOT** use these archives in commercial-safe Lesson Studio builds unless the project owner explicitly documents a non-commercial licensing policy:

### Q1. Victoria & Albert Museum, London (`vam` — Quarantined)
- **License Status:** Although many underlying works are public domain, V&A Terms & Conditions restrict free reuse of V&A 2D digitizations to non-commercial use. `archive-sourcing.mjs` excludes `vam` from default searches, refuses V&A URLs in commercial-safe `fetch`, and flags any V&A asset as a Blocker during `validate --strict`.
- **Commercial-Safe Alternatives:** Source CC0 holdings of overlapping works and genres from **ArtIC**, **Cleveland**, **Getty**, **Wellcome**, **Met**, **NGA**, or **Smithsonian**.

### Q2. Bibliothèque nationale de France (`BnF Gallica` — Quarantined)
- **License Status:** Free reuse of Gallica digitizations is restricted to non-commercial use; commercial publication requires a paid BnF license. Prefer CC0 equivalents from **ArtIC**, **Cleveland**, **Getty**, **Rijksmuseum**, **Met**, or **NGA**.

---

## Quick Troubleshooting Cheatsheet

| Symptom | Cause | Fix |
|---|---|---|
| `artic` returns HTTP 403 or `843 px` image | Manual `/full/1600,/` or `/full/1686,/` IIIF path | Let `archive-sourcing.mjs` request ARTIC's exact native `thumbnail.width` (`full/<w>,/0/default.jpg`) or `1200,`. |
| `search` or `fetch` refuses `vam` / `gallica` | Non-commercial scan-terms quarantine (`R-COP-01`) | Use commercial-safe `artic,cleveland,getty,rijks,loc,commons,openverse,nasa,wellcome` or Part II CC0 catalogs. |
| `fetch` refuses `"Wikimedia Commons"` | Commons is an aggregator, not a holding archive | Inspect `Credit`/`Source`/`Institution` in `extmetadata` and pass the real holding museum/library (reject dealer/blog scans). |
| `validate --verify-canonical` fails | Local provenance JSON diverges from live catalog record | Reconcile `medium`, `objectType`, `derivative`, `maker`, `date` (preserving `ca.`), or `archive` with the canonical API record, or replace with a verified CC0 master. |
| Candidate tagged `[CROPPED DERIVATIVE]` | Commons `"(cropped)"` or `"crop"` derivative | Pick the uncropped institutional master listed above it (`R-IMG-05`). |
| Candidate tagged `[ALREADY USED IN: ...]` | Exceeds `archives.maxCurriculumReuse` (`R-IMG-07`) | Source a fresh plate from a different provider or maker. |
| `fetch` rejects dimensions | Long edge `< 1000 px` or short edge `< 600 px` | Pass the full master `imageUrl` rather than a preview thumbnail. |
