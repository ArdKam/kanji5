import assert from "node:assert/strict";
import {
  buildStrokeOrderInventory,
  KANJIVG_SOURCE,
} from "./build-stroke-order-resource-inventory.mjs";

const svgFor = (prefix, count) => {
  const paths = Array.from({ length: count }, (_, index) =>
    '<path id="' + prefix + '-s' + (index + 1) + '" d="M0 0L10 10"/>'
  ).join("");
  return '<svg xmlns="http://www.w3.org/2000/svg">' + paths + "</svg>";
};

const catalog = [{ character: "日" }, { character: "学" }];
const sourceByFilename = new Map([
  ["065e5.svg", svgFor("kvg:日", 4)],
  ["05b66.svg", svgFor("kvg:学", 3)],
]);
const fetchImpl = async url => {
  const filename = url.split("/").pop();
  const body = sourceByFilename.get(filename);
  if (!body) return { ok: false, status: 404 };
  return { ok: true, status: 200, text: async () => body };
};
const catalogMetadata = { datasetId: "kanji-joyo", count: 2, sha256: "a".repeat(64) };

const inventory = await buildStrokeOrderInventory(catalog, {
  fetchImpl,
  concurrency: 2,
  maxRetries: 0,
  includePack: true,
  catalog: catalogMetadata,
});
assert.equal(inventory.complete, true);
assert.equal(inventory.summary.available, 2);
assert.ok(inventory.pack);
assert.equal(inventory.pack.schemaVersion, 1);
assert.equal(inventory.pack.datasetId, "kanji5-kanjivg-stroke-order");
assert.equal(inventory.pack.count, 2);
assert.equal(inventory.pack.source.commit, KANJIVG_SOURCE.commit);
assert.equal(inventory.pack.source.license, "CC BY-SA 3.0");
assert.deepEqual(inventory.pack.catalog, catalogMetadata);
assert.deepEqual(Object.keys(inventory.pack.assets).sort(), ["学", "日"]);
assert.equal(inventory.pack.assets["日"], sourceByFilename.get("065e5.svg"));
assert.equal(inventory.pack.assets["学"], sourceByFilename.get("05b66.svg"));

const reportOnly = await buildStrokeOrderInventory(catalog, {
  fetchImpl,
  concurrency: 2,
  maxRetries: 0,
});
assert.equal(Object.hasOwn(reportOnly, "pack"), false,
  "The inventory report must not include the full 8.87 MiB pack unless explicitly requested");

console.log("Optional stroke-order pack build contract passed.");
