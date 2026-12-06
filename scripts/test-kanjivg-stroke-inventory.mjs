import assert from "node:assert/strict";
import fs from "node:fs";

const inventory = JSON.parse(fs.readFileSync("docs/audits/kanjivg-stroke-order-inventory-2026-12-06.json", "utf8"));
const kanjiData = JSON.parse(fs.readFileSync("kanji-data.json", "utf8"));
const strokeCore = fs.readFileSync("frontend/src/app/stroke-order-core.ts", "utf8");

assert.equal(inventory.schemaVersion, 1);
assert.equal(inventory.source.repository, "https://github.com/KanjiVG/kanjivg");
assert.equal(inventory.source.revision, "422b5538595676da918c288a4230cb5e22a1ee7e");
assert.equal(inventory.source.kanjiTreeSha, "6adfba328672c64d0581bf80454ec3f6115a11e0");
assert.equal(inventory.source.license, "CC BY-SA 3.0");
assert.match(strokeCore, /https:\/\/raw\.githubusercontent\.com\/KanjiVG\/kanjivg\/422b5538595676da918c288a4230cb5e22a1ee7e\/kanji/);
assert.equal(kanjiData.kanji.length, 2136);
assert.equal(inventory.crossReference.kanjiDatasetCount, 2136);
assert.equal(inventory.crossReference.matchingAssetCount, 2136);
assert.equal(inventory.crossReference.missingAssetCount, 0);
assert.equal(inventory.assets.length, 2136);
assert.equal(new Set(inventory.assets.map(asset => asset.character)).size, 2136);
assert.equal(new Set(inventory.assets.map(asset => asset.filename)).size, 2136);

const canonical = new Map(kanjiData.kanji.map(entry => [entry.character, entry]));
let totalBytes = 0;
for (const asset of inventory.assets) {
  const character = canonical.get(asset.character);
  assert.ok(character, "Inventory contains a character outside the canonical Jōyō deck: " + asset.character);
  const codePoint = asset.character.codePointAt(0);
  const hex = codePoint.toString(16).padStart(5, "0").toLowerCase();
  assert.equal(asset.filename, hex + ".svg", "Filename must match kanjiSvgUrl for " + asset.character);
  assert.equal(asset.codePoint, "U+" + codePoint.toString(16).toUpperCase().padStart(4, "0"));
  assert.ok(Number.isSafeInteger(asset.upstreamBytes) && asset.upstreamBytes > 0);
  assert.match(asset.gitBlobSha, /^[a-f0-9]{40}$/);
  totalBytes += asset.upstreamBytes;
}
assert.equal(totalBytes, inventory.sizeSummary.uncompressedBytes);
assert.equal(totalBytes, 8656881);
assert.equal(inventory.sizeSummary.gzipBytes, 3632549);
assert.equal(inventory.sizeSummary.brotliBytes, 2853152);
assert.equal(inventory.sizeSummary.compressedTransferMeasurement, "sum-of-individually-compressed-assets");
assert.deepEqual(inventory.compressionMethod, {
  scope: "Each SVG compressed independently; aggregate is the sum of resulting payload sizes.",
  gzip: { algorithm: "gzip", level: 9, mtime: 0 },
  brotli: { algorithm: "brotli", quality: 11 },
  excludes: [
    "HTTP response headers",
    "CDN-specific dynamic compression and transfer behavior",
    "Cache Storage overhead",
  ],
});
console.log("Pinned KanjiVG Jōyō inventory contract passed (2,136/2,136; 8,656,881 raw; gzip 3,632,549; Brotli 2,853,152 bytes).");
