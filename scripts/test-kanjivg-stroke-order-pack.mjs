import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  buildKanjiVgStrokeOrderPack,
} from "./build-kanjivg-stroke-order-pack.mjs";

const catalogBytes = await readFile(new URL("../kanji-data.json", import.meta.url));
const catalogData = JSON.parse(catalogBytes.toString("utf8"));
const filenames = new Map(
  catalogData.kanji.map(item => [
    item.character.codePointAt(0).toString(16).padStart(5, "0").toLowerCase() + ".svg",
    item.character,
  ])
);
const fetchImpl = async url => {
  const filename = String(url).split("/").pop();
  const character = filenames.get(filename);
  if (!character) return { ok: false, status: 404 };
  const id = "kvg:" + filename.replace(".svg", "");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg">' +
    '<path id="' + id + '-s1" d="M0 0L10 10"/>' +
    '<path id="' + id + '-s2" d="M10 10L20 0"/>' +
    "</svg>";
  return { ok: true, status: 200, text: async () => svg };
};

const pack = await buildKanjiVgStrokeOrderPack(catalogData, catalogBytes, {
  fetchImpl,
  concurrency: 24,
  maxRetries: 0,
});
assert.equal(pack.schemaVersion, 1);
assert.equal(pack.datasetId, "kanji5-kanjivg-stroke-order");
assert.equal(pack.count, 2136);
assert.equal(Object.keys(pack.assets).length, 2136);
assert.equal(pack.catalog.datasetId, "kanji-joyo");
assert.equal(pack.catalog.count, 2136);
assert.equal(pack.catalog.sha256, createHash("sha256").update(catalogBytes).digest("hex"));
assert.equal(pack.source.license, "CC BY-SA 3.0");
assert.equal(typeof pack.assets["日"], "string");
assert.match(pack.assets["日"], /<svg/);
await assert.rejects(
  () => buildKanjiVgStrokeOrderPack({ count: 1, kanji: [{}] }, Buffer.from("{}"), { fetchImpl }),
  /STROKE_ORDER_PACK_CATALOG_COUNT_INVALID/
);
console.log("Optional KanjiVG stroke-order pack build contract passed.");
