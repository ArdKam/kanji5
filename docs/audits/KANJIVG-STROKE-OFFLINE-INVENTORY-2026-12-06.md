# KanjiVG offline stroke-order inventory — 6 December 2026

## Result

The exact KanjiVG revision already used by the app contains a matching stroke-order SVG for every character in the current 2,136-character Jōyō catalog.

| Measure | Result |
|---|---:|
| Jōyō kanji checked | 2,136 |
| Matching codepoint SVGs | 2,136 |
| Missing SVGs | 0 |
| Total uncompressed SVG bytes | 8,656,881 bytes (about 8.66 MB / 8.26 MiB) |
| Mean uncompressed size | 4,053 bytes |
| Median uncompressed size | 4,033 bytes |
| Smallest / largest | 1,906 / 7,568 bytes |
| gzip / Brotli size | **Not measured** |

The per-character snapshot is in [`kanjivg-stroke-order-inventory-2026-12-06.json`](./kanjivg-stroke-order-inventory-2026-12-06.json). It records each character, Unicode code point, filename, upstream Git blob SHA, and uncompressed byte size. The source-tree revision and subtree SHA are pinned so this inventory is reproducible and is not a query against a moving branch.

## Source and licence

- Project: KanjiVG (Kanji Vector Graphics)
- Repository: https://github.com/KanjiVG/kanjivg
- Pinned revision: `422b5538595676da918c288a4230cb5e22a1ee7e`
- `kanji/` subtree SHA: `6adfba328672c64d0581bf80454ec3f6115a11e0`
- Licence: CC BY-SA 3.0
- Attribution: KanjiVG (Kanji Vector Graphics), pinned revision `422b5538595676da918c288a4230cb5e22a1ee7e`

Preserve this attribution and the applicable share-alike licence when mirroring or adapting the SVG set. The repository's [third-party notices](../../THIRD_PARTY_NOTICES.md) and [third-party licence inventory](../THIRD-PARTY-LICENSES.md) should remain aligned with any future distribution.

## What this does not prove

The 8.66 MB figure is the sum of upstream SVG blob sizes, not an HTTP transfer measurement. It does not include GitHub Pages compression, request headers, cache metadata, browser storage overhead, or the user's actual installation time. gzip and Brotli sizes remain null in the machine-readable inventory until measured from the exact pinned files.

The inventory also does not mean all assets are currently available offline. The present Stroke Order viewer requests a KanjiVG URL when a character is opened. The service worker applies its existing bounded API cache to KanjiVG requests; that is useful caching, not a guarantee that all 2,136 files are installed and usable offline.

## Current implementation boundary

The Resource Manager shipped in PR #664 manages five JSON reference files in three verified packs. Its manifest validator currently accepts JSON content types, and pack staging during service-worker installation selects the packs marked required for startup. That path is not a user-controlled optional binary-asset download system.

Do not simply mark the SVG set as a required startup pack or fetch all files on every first visit. The first useful Learning session must remain available without waiting for the optional stroke-order library.

## Recommended next implementation

Treat stroke order as an optional, user-visible resource pack:

1. Measure gzip and Brotli transfer size from the pinned SVG files in a reproducible CI job; also report uncompressed Cache Storage usage.
2. Keep the pack optional and provision it after the core library is ready, or let the learner explicitly download it.
3. Extend the resource schema for `image/svg+xml` with strict same-origin paths, content size limits, SHA-256 integrity and a content-derived pack version.
4. Add a dedicated, truthful progress/status surface: not installed, downloading, ready offline, interrupted, or needs repair. Do not equate browser cache presence with full-pack readiness.
5. Support bounded retries, cancellation/resume where feasible, storage-quota/eviction detection, and repair of only the missing/corrupt items.
6. Activate the completed pack atomically. Keep existing on-demand Stroke Order working until the optional pack has been fully verified.
7. Test a fresh install, returning install, download interruption, failed hash, offline use, eviction, low storage, app update during download, and 2,136-asset completion on laptop and phone browsers.

Do not implement this pack by introducing a second cache owner, a new learner-state store, or any dependency on account/cloud sync. The service worker should remain the authority for resource delivery; FSRS, learner evidence, review history and card identity remain untouched.

## Verification

`scripts/test-kanjivg-stroke-inventory.mjs` cross-checks the inventory against `kanji-data.json` and the currently pinned `KANJIVG_BASE_URL` in `stroke-order-core.ts`. It checks coverage, filename derivation, immutable blob-SHA shape and the aggregate raw-byte total. It does not download the SVGs or claim their compressed transfer size.
