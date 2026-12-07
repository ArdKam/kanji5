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

## Measured inventory (2026-12-07)

The complete inventory was run against the exact Jōyō catalog and pinned KanjiVG revision above. The full report contains a SHA-256 for each SVG and is identified by its own checksum.

| Measurement | Result |
|---|---:|
| Jōyō catalog | 2,136 unique kanji |
| SVG files available | 2,136 / 2,136 |
| Missing / invalid / fetch errors | 0 / 0 / 0 |
| Total stroke paths | 22,366 |
| Raw SVG bytes | 8,656,881 (8.26 MiB) |
| Per-file gzip total | 3,634,178 bytes (3.47 MiB) |
| Per-file Brotli total | 2,853,152 bytes (2.72 MiB) |
| Combined JSON pack, raw | 9,304,037 bytes (8.87 MiB) |
| Combined JSON pack, gzip | 1,371,536 bytes (1.31 MiB) |
| Combined JSON pack, Brotli | 987,525 bytes (0.94 MiB) |

The per-file totals describe the cost of compressing every SVG independently. The combined-pack totals compress the complete JSON map as one resource and therefore benefit from shared JSON/SVG markup. These are deterministic local compression measurements, not a claim about the exact content-encoding selected by GitHub Pages or a user's CDN/network.

**Evidence identifiers**

- Jōyō catalog SHA-256: bb1361a3010d0bde4b487c34966d5fde52eb362a3d34ba342cc76ed50057e15f
- Inventory report SHA-256: dace04eb6c42ef08e0c0c96c9437a434798edf80121d208710c167e5407104f2
- GitHub Actions artifact: kanjivg-stroke-order-inventory (run 47810188199)

## Packaging decision

A **single optional pack** is the preferred next implementation. Its combined compressed representation is under 1 MiB with Brotli and under 1.4 MB with gzip; sharding is not justified by the measured transfer size. The full decoded JSON map is 8.87 MiB, which should still be checked for parse time and storage behavior on a representative low-memory device before release.

This measurement does **not** make the pack required for startup. Keep stroke order on-demand until the optional pack can be explicitly provisioned, verified, activated atomically, repaired after eviction, and removed by the learner. The existing per-kanji network/cache fallback must remain available when the optional pack is absent or invalid.

## Next implementation gate

Prototype a single optional resource pack with explicit user-initiated download, visible progress, cancellation/retry, SHA-256 verification, atomic activation, storage-quota checks, and removal. Do not add it to the startup shell or required-for-startup packs. The existing 2,202 KB startup asset budget remains unchanged. Do not remove the existing on-demand KanjiVG fallback until the optional pack is installed and verified.

## Validation

   node scripts/test-stroke-order-resource-inventory.mjs
   npm test
