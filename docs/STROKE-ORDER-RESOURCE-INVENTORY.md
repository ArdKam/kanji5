# KanjiVG stroke-order resource inventory

## Purpose

This is the LRM-01 measurement step for the optional, complete stroke-order library. It does not change the app's fetch path, service worker, startup budget, or Learning Card. The existing pinned KanjiVG source and on-demand behavior remain the fallback.

## Source and licence

- KanjiVG commit: 422b5538595676da918c288a4230cb5e22a1ee7e (the same revision already used by stroke-order-core.ts).
- Source: https://github.com/KanjiVG/kanjivg
- Licence: CC BY-SA 3.0.
- Attribution: KanjiVG © Ulrich Apel and contributors, distributed under CC BY-SA 3.0.

Keep the upstream attribution and share-alike licence when redistributing any bundled or transformed stroke-order resource.

## Run

From the repository root:

   node scripts/build-stroke-order-resource-inventory.mjs

Options:

- --concurrency=12 (bounded to 1–32)
- --retries=3 (bounded to 0–5)
- --catalog=PATH
- --output=PATH

The default report path is artifacts/stroke-order-resource-inventory.json. The script downloads the exact pinned SVG for each Jōyō kanji, checks the SVG structure and stroke paths, records SHA-256, measures raw and per-file gzip/Brotli sizes, and measures a compact combined JSON representation under gzip/Brotli. It does not publish or activate a pack.

A 404 or invalid SVG is reported explicitly and causes the command to fail after writing the partial report. Retryable network/5xx failures receive bounded retries. The inventory never declares the complete library ready when even one catalog asset is missing.

## Pinned source-tree baseline (2026-12-07)

The exact KanjiVG Git tree at commit `422b5538595676da918c288a4230cb5e22a1ee7e` was compared with the current Jōyō catalog:

- Catalog: 2,136 unique Jōyō characters.
- Matching SVG files: 2,136 / 2,136 (no missing filenames in the pinned Git tree).
- Sum of Git blob sizes for those 2,136 SVGs: 8,656,881 bytes (8.26 MiB raw).

This is a raw Git-object size baseline, not a compressed network-transfer result or an application-pack size. The inventory command still needs to download and validate the files and measure per-file and combined gzip/Brotli sizes before choosing the final packaging strategy.

## Full downloaded and verified inventory (2026-12-07)

GitHub Actions run [47810264787](https://github.com/ArdKam/kanji5/actions/runs/47810264787) downloaded and validated every asset from the pinned revision:

- Requested: 2,136; verified: 2,136; missing: 0; errors: 0.
- Total stroke paths: 22,366.
- Raw SVGs: 8.26 MiB.
- Sum of individually compressed files: 3.47 MiB gzip; 2.72 MiB Brotli. These totals include per-file compression overhead and are not the transfer size of one combined response.
- Combined JSON pack: 8.87 MiB raw; 1.31 MiB gzip; 0.94 MiB Brotli.

The small combined compressed size supports a **single optional pack** rather than sharding. It must remain outside the required-for-startup shell and must not be added to the 2,202 KB initial application asset budget. This is a measurement decision only; no learner-facing downloader or pack activation is shipped by the inventory tool.

The machine-readable report is preserved as the kanjivg-stroke-order-inventory artifact in the workflow run above (14-day retention).

## Decision gate after measurement

Use the report to choose between:
1. a single compressed optional library pack with explicit download and verification; or
2. a sharded optional pack if one large asset is too costly to parse or store.

Do not add all SVGs to the startup shell or the required-for-startup resource packs. The existing 2,202 KB startup asset budget remains unchanged. Do not remove the existing on-demand KanjiVG fallback until the full offline pack is installed and verified.

## Validation

   node scripts/test-stroke-order-resource-inventory.mjs
   npm test
