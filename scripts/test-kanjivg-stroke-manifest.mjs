import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = file => readFile(path.join(root, file), "utf8");

const [deckText, coreText, manifestText] = await Promise.all([
  read("kanji-data.json"),
  read("frontend/src/app/stroke-order-core.ts"),
  read("resource-manifests/kanjivg-joyo-strokes.v1.json"),
]);

const deck = JSON.parse(deckText);
const manifest = JSON.parse(manifestText);
const rows = Array.isArray(manifest.resources) ? manifest.resources : [];
const sourceMatch = coreText.match(/export const KANJIVG_BASE_URL = "([^"]+)";/);
assert.ok(sourceMatch, "Stroke-order core must expose its pinned KanjiVG URL.");
assert.equal(manifest.schemaVersion, 1);
assert.equal(manifest.pack?.id, "kanjivg-joyo-stroke-order");
assert.equal(manifest.pack?.status, "catalogue-only", "The source catalogue must not be mistaken for an activated offline pack.");
assert.equal(manifest.pack?.resourceCount, 2136);
assert.equal(deck.count, 2136);
assert.equal(deck.kanji.length, 2136);
assert.equal(manifest.generatedFrom?.file, "kanji-data.json");
assert.equal(manifest.generatedFrom?.deckCount, deck.count);
assert.equal(manifest.source?.baseUrl, sourceMatch[1]);
assert.equal(manifest.source?.commit, sourceMatch[1].match(/\/kanjivg\/([0-9a-f]{40})\/kanji$/)?.[1]);
assert.equal(manifest.source?.license, "CC BY-SA 3.0");
assert.equal(manifest.upstreamIdentity?.algorithm, "git-sha1-blob");

const expectedCharacters = deck.kanji.map(row => row.character);
assert.equal(new Set(expectedCharacters).size, expectedCharacters.length, "Source deck characters must be unique.");
assert.equal(rows.length, expectedCharacters.length, "Catalogue must contain exactly one resource per Jōyō Kanji.");
assert.deepEqual(rows.map(row => row.character), expectedCharacters, "Catalogue order must match the frequency-ordered Kanji deck.");

const ids = new Set();
const paths = new Set();
let totalBytes = 0;
for (const row of rows) {
  const points = Array.from(String(row.character || ""));
  assert.equal(points.length, 1, "Each catalogue entry must represent one Unicode scalar.");
  const codePoint = points[0].codePointAt(0).toString(16).padStart(5, "0").toLowerCase();
  assert.equal(row.id, `kanjivg-stroke-order:U+${codePoint.toUpperCase()}`);
  assert.equal(row.path, `kanji/${codePoint}.svg`);
  assert.ok(Number.isSafeInteger(row.sizeBytes) && row.sizeBytes > 0, "Every SVG must have a positive raw size.");
  assert.match(row.upstreamGitBlobSha1, /^[0-9a-f]{40}$/, "Each upstream Git blob identity must be a full SHA-1 object ID.");
  assert.ok(!ids.has(row.id), "Resource IDs must be unique.");
  assert.ok(!paths.has(row.path), "Source paths must be unique.");
  ids.add(row.id);
  paths.add(row.path);
  totalBytes += row.sizeBytes;
}
assert.equal(totalBytes, manifest.pack.totalRawBytes, "Pack raw-byte total must equal the sum of its entries.");
assert.equal(totalBytes, 8656881, "Pinned KanjiVG Jōyō raw-size baseline changed; refresh the inventory intentionally.");
console.log(`KanjiVG Jōyō stroke catalogue passed (${rows.length} SVGs, ${totalBytes} raw bytes).`);
