# Local Resource Inventory — Kanji5 / Rinemi

**Inventory date:** 2026-12-06  
**Application baseline:** `main` at `1a1fe831c90337276fc9dc1ca7efd268fa174e8b`  
**Purpose:** LRM-01 source inventory and raw-size baseline for the Local Resource Manager & Instant Startup roadmap.  
**Scope:** source-level measurements and current delivery behavior. This is not a compressed-transfer or physical-device storage measurement.

## Executive summary

The current app already has three resource-delivery mechanisms: a service-worker shell cache, a separate cache for canonical Kanji JSON, and a bounded shared cache for external vocabulary, sentence, and stroke-order responses. Learner state is still adapted through `localStorage`.

The complete Jōyō stroke-order source catalogue is now recorded in [`resource-manifests/kanjivg-joyo-strokes.v1.json`](../resource-manifests/kanjivg-joyo-strokes.v1.json). All 2,136 characters in the current Kanji deck have a matching SVG at the exact upstream KanjiVG revision used by the application.

## 1. Measured local data

Git blob sizes at the application baseline:

| Resource | Current delivery layer | Raw bytes |
|---|---|---:|
| `kanji-data.json` | `kanji5-data` cache | 414,191 |
| `kanji-components.json` | `kanji5-data` cache | 109,486 |
| `kanji-visual-structure.json` | `kanji5-data` cache | 1,679,004 |
| **Data-cache subtotal** | **3 files** | **2,202,681** |
| `kanji-radicals.json` | Service-worker shell | 32,813 |
| `kanji-radical-map.json` | Service-worker shell | 33,363 |
| **Five precached Kanji reference datasets** | | **2,268,857** |

The current source deck contains 2,136 Jōyō Kanji. The visual-structure JSON is the largest local canonical data resource at approximately 1.60 MiB raw. These are repository blob sizes, not HTTP encoded transfer sizes.

## 2. Stroke-order catalogue

| Measurement | Result |
|---|---:|
| Jōyō characters in `kanji-data.json` | 2,136 |
| Matching SVG files at the pinned KanjiVG commit | 2,136 |
| Missing SVGs | 0 |
| Combined raw SVG bytes | 8,656,881 |
| Mean raw SVG size | 4,053 bytes |

The application currently requests one character's SVG on demand using the URL base in `frontend/src/app/stroke-order-core.ts`. The source revision is:

`KanjiVG/kanjivg@422b5538595676da918c288a4230cb5e22a1ee7e`

The catalogue records stable per-character IDs, source paths, raw sizes, and upstream Git blob object IDs. The source is licensed CC BY-SA 3.0; preserve attribution and the applicable share-alike obligations when distributing derived source content.

**Important integrity distinction:** `upstreamGitBlobSha1` identifies the exact upstream Git blob. It is useful for source traceability, but it is not a modern SHA-256 download-integrity digest. The eventual resource installer must include and verify SHA-256 digests before activating a downloaded pack. The catalogue is explicitly marked `catalogue-only`; it does not download, cache, or activate any resources.

## 3. Current delivery and caching behavior

### Application shell and React assets

- `sw.js` declares 71 shell entries with no duplicate paths.
- 68 entries resolve to source-tracked files, whose raw Git blob sizes sum to 618,434 bytes.
- The other three entries are the root URL alias (`./`) and the generated React JavaScript/CSS outputs. The generated outputs are built in CI and are not committed in the source tree.
- During installation, the worker validates `react-dist/manifest.json`, then visits every top-level manifest entry and recursively follows `imports` and `dynamicImports`. Therefore code-split chunks represented in the manifest are part of the precache graph; dynamic import syntax alone does not mean those chunks are excluded from installation.
- The exact generated Vite manifest and its encoded transfer size must be measured from a build of the exact candidate SHA. They cannot be derived from the tracked source tree alone.

### Canonical Kanji data

The worker adds `kanji-data.json`, `kanji-components.json`, and `kanji-visual-structure.json` to a separate data cache during installation. The radical reference files are in the shell list. Together, the five files above total 2,268,857 raw bytes.

### External content

The service worker routes these sources through one shared API cache:

| Source | Current use | Delivery |
|---|---|---|
| `kanjiapi.dev` | Kanji vocabulary examples | On demand |
| `api.tatoeba.org` | Example sentences | On demand |
| `raw.githubusercontent.com/KanjiVG/kanjivg` | Stroke-order SVGs | On demand |

The shared cache has a 7-day freshness threshold and a maximum of 250 entries across these sources combined, not 250 entries per source. Expired entries are refreshed when online; a cached entry can still be returned when a refresh fails. The 250-entry cap means the present cache cannot guarantee that all 2,136 stroke-order SVGs remain available offline.

### Fonts

- The tracked Noto Serif JP subset is 628,528 raw bytes and is included through the Vite asset graph.
- Vazirmatn is supplied by the pinned `vazirmatn@33.0.3` frontend dependency and is preloaded by `index.html`.
- Plus Jakarta Sans is supplied by `@fontsource-variable/plus-jakarta-sans@5.3.0`.
- Generated font output sizes must be taken from the exact Vite build manifest; they are not all tracked as repository files.

### Learner-state persistence

`v2-storage-core.js` adapts browser `localStorage` for the existing learner-state runtime. Resource assets are cached separately by the service worker using Cache Storage. The inspected runtime does not contain a dedicated versioned resource-pack installer or a separate IndexedDB resource catalogue. This inventory does not recommend replacing the learner-state store.

## 4. Implications for Local Resource Manager design

1. **Keep the core Kanji dataset small and explicit.** The current three-file data cache is already about 2.10 MiB raw. Decide which parts are truly required before the first useful study action; do not assume every reference dataset must block first study.
2. **Treat full stroke order as a separately provisioned pack.** Its measured raw source size is about 8.26 MiB for all 2,136 Kanji. Provisioning it in the background after the core-ready threshold is likely preferable to making every first install wait for it.
3. **Do not rely on the current API cache for full offline coverage.** Its 250-entry shared bound is materially smaller than the complete 2,136-file catalogue.
4. **Separate app-shell precaching from optional content packs.** The current manifest traversal precaches dynamic chunks too. Any change to that behavior must be accompanied by a measured dependency graph and tests proving that the first study flow still works offline.
5. **Keep resource delivery separate from learner state.** FSRS, review history, evidence, the v1.9 Learner Model, Adaptive Planner, grading, and recovery must remain in their current authoritative boundaries.
6. **Keep the 2,202 KB application startup budget unchanged.** First-install content provisioning should be measured separately from the existing application transfer gate.

## 5. Measurements still required

The following values are intentionally not guessed or inferred from raw Git blob sizes:

- Compressed HTTP transfer sizes for the three canonical JSON files, the font outputs, the React JS/CSS graph, and the full SVG pack.
- The exact current-build Vite manifest asset count and total bytes, including dynamic chunks.
- Actual Cache Storage footprint and browser quota behavior after a complete installation.
- Time to core-ready, time to provision all stroke orders, and returning cold-start time.
- Resume/retry behavior after interrupted downloads, failed integrity checks, quota denial, eviction, and app/resource-version mismatch.
- Real-browser offline availability after OS/browser storage pressure.

Capture these against a frozen SHA and deployed artifact. Keep raw source bytes, decoded bytes, encoded bytes, and on-disk browser storage as separate measurements.

## 6. Status

**LRM-01 — source inventory and raw-size baseline: completed for the inspected source tree.**  
**LRM-01 — compressed-transfer and real-device storage measurements: still open.**

The catalogue and this inventory make the current source set explicit. They do not claim that a full offline resource pack has been implemented or that all 2,136 strokes are currently cached.
