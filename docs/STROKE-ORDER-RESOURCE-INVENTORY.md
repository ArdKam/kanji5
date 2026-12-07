# Stroke-order resource inventory

## Purpose

This audit measures the exact 2,136 KanjiVG SVG assets currently referenced by the application. It runs against the same immutable KanjiVG commit as stroke-order-core.ts. It does not modify the app, download assets for learners, or change offline behavior.

The report includes each SVG's byte size and SHA-256, total raw storage, per-file gzip totals, and estimated payload sizes for one JSON resource or 4/8/16/32 JSON shards. It also reports missing source files. These measurements are needed before deciding whether a full offline stroke-order pack is appropriate.

## Run

   node scripts/audit-stroke-order-assets.mjs

The script downloads the pinned GitHub source archive once and writes:

- artifacts/stroke-order-resource-audit.json
- artifacts/stroke-order-resource-audit-summary.md

A dedicated GitHub Actions workflow runs this inventory on main when the audit script/source changes are merged and can also be started manually. It publishes the JSON report as an artifact and its summary in the workflow run.

## Source and licence

KanjiVG is licensed under Creative Commons Attribution-ShareAlike 3.0. Any redistributed KanjiVG-derived stroke-order pack must preserve the required attribution and ShareAlike obligations. The inventory records the exact source commit and archive checksum.

## Boundaries

Do not add all SVGs to the required-for-startup packs based on a guessed size. Keep the existing 2,202 KB application startup transfer budget unchanged. The inventory is the evidence gate for the later optional-pack design; it does not itself provision or activate resources.
