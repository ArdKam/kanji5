import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const inventoryPath = new URL("../docs/audits/kanjivg-stroke-order-inventory-2026-12-06.json", import.meta.url);
const inventory = JSON.parse(await readFile(inventoryPath, "utf8"));
assert.ok(process.argv[2], "Pass the extracted pinned KanjiVG repository root.");
const sourceRoot = path.resolve(process.argv[2]);
assert.equal(inventory.source.revision, "422b5538595676da918c288a4230cb5e22a1ee7e");
assert.equal(inventory.source.license, "CC BY-SA 3.0");
assert.equal(inventory.assets.length, 2136);

let rawBytes = 0;
let gzipBytes = 0;
let brotliBytes = 0;
const missing = [];
const mismatches = [];

for (const asset of inventory.assets) {
  const filePath = path.join(sourceRoot, "kanji", asset.filename);
  let bytes;
  try {
    bytes = await readFile(filePath);
  } catch {
    missing.push(asset.filename);
    continue;
  }

  rawBytes += bytes.byteLength;
  const gitBlobSha = createHash("sha1")
    .update("blob " + bytes.byteLength + "\0")
    .update(bytes)
    .digest("hex");
  const actual = { gitBlobSha, bytes: bytes.byteLength };
  if (actual.gitBlobSha !== asset.gitBlobSha || actual.bytes !== asset.upstreamBytes) {
    mismatches.push({
      filename: asset.filename,
      expectedSha: asset.gitBlobSha,
      actualSha: actual.gitBlobSha,
      expectedBytes: asset.upstreamBytes,
      actualBytes: actual.bytes,
    });
    continue;
  }

  // Model each SVG as an independent HTTP response. This is a reproducible
  // codec-size measurement, not a claim about GitHub Pages/CDN wire headers.
  gzipBytes += gzipSync(bytes, { level: 9, mtime: 0 }).byteLength;
  brotliBytes += brotliCompressSync(bytes, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).byteLength;
}

assert.equal(missing.length, 0, "Pinned KanjiVG archive is missing inventoried SVGs: " + missing.slice(0, 10).join(", "));
assert.equal(mismatches.length, 0, "Pinned KanjiVG SVG content differs from inventory: " + JSON.stringify(mismatches.slice(0, 5)));
assert.equal(rawBytes, inventory.sizeSummary.uncompressedBytes);
assert.equal(rawBytes, 8656881);

const result = {
  sourceRevision: inventory.source.revision,
  license: inventory.source.license,
  assetsVerified: inventory.assets.length,
  missingAssets: missing.length,
  mismatchedAssets: mismatches.length,
  rawBytes,
  gzipBytes,
  brotliBytes,
  gzipLevel: 9,
  brotliQuality: 11,
  method: "sum of gzip/Brotli-compressed individual SVG payloads; excludes HTTP headers and CDN-specific transfer behavior",
};
console.log("KANJIVG_STROKE_COMPRESSION_RESULT=" + JSON.stringify(result));
