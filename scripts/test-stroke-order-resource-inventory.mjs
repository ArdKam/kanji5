import assert from "node:assert/strict";
import {
  buildStrokeOrderInventory,
  inspectKanjiVgSvg,
  kanjiVgAssetUrl,
  normalizeStrokeInventoryCharacters,
} from "./build-stroke-order-resource-inventory.mjs";

const svgFor = (prefix, count = 2) => {
  const paths = Array.from({ length: count }, (_, index) =>
    '<path id="' + prefix + '-s' + (index + 1) + '" d="M0 0L10 10"/>'
  ).join("");
  return '<svg xmlns="http://www.w3.org/2000/svg">' + paths + "</svg>";
};

assert.deepEqual(normalizeStrokeInventoryCharacters([{ character: "日" }, { id: "学" }]), ["学", "日"]);
assert.equal(
  kanjiVgAssetUrl("学"),
  "https://raw.githubusercontent.com/KanjiVG/kanjivg/422b5538595676da918c288a4230cb5e22a1ee7e/kanji/05b66.svg"
);
assert.throws(() => normalizeStrokeInventoryCharacters([{ character: "日" }, { character: "日" }]), /STROKE_INVENTORY_DUPLICATE_KANJI/);
assert.throws(() => normalizeStrokeInventoryCharacters([{ character: "A" }]), /STROKE_INVENTORY_INVALID_KANJI/);
assert.equal(inspectKanjiVgSvg(svgFor("kvg"),  "日").strokeCount, 2);
assert.throws(() => inspectKanjiVgSvg("<html>not an svg</html>", "日"), /STROKE_INVENTORY_SVG_INVALID/);
assert.throws(() => inspectKanjiVgSvg("<svg><path id='broken' d='M0'/></svg>", "日"), /STROKE_INVENTORY_STROKE_PATHS_MISSING/);

const assets = new Map([
  ["日", svgFor("kvg:日")],
  ["学", svgFor("kvg:学", 3)],
]);
let calls = 0;
const fetchImpl = async url => {
  calls += 1;
  const filename = url.split("/").pop();
  const character = filename === "05b66.svg" ? "学" : filename === "065e5.svg" ? "日" : "";
  if (!character) return { ok: false, status: 404 };
  return { ok: true, status: 200, text: async () => assets.get(character) };
};
const inventory = await buildStrokeOrderInventory(
  [{ character: "日" }, { character: "学" }],
  { fetchImpl, concurrency: 2, maxRetries: 0 }
);
assert.equal(calls, 2);
assert.equal(inventory.complete, true);
assert.equal(inventory.summary.requested, 2);
assert.equal(inventory.summary.available, 2);
assert.equal(inventory.summary.missing, 0);
assert.equal(inventory.summary.errors, 0);
assert.equal(inventory.summary.totalStrokes, 5);
assert.ok(inventory.summary.totalRawBytes > 0);
assert.ok(inventory.summary.totalPerFileGzipBytes > 0);
assert.ok(inventory.summary.combinedJsonPackBytes > inventory.summary.totalRawBytes);
assert.ok(inventory.summary.combinedJsonPackGzipBytes > 0);
assert.equal(inventory.assets.length, 2);
assert.ok(inventory.assets.every(asset => /^[a-f0-9]{64}$/.test(asset.sha256)));

const missing = await buildStrokeOrderInventory(
  [{ character: "日" }, { character: "学" }],
  {
    fetchImpl: async url => url.endsWith("/05b66.svg")
      ? { ok: false, status: 404 }
      : { ok: true, status: 200, text: async () => svgFor("kvg:日") },
    concurrency: 2,
    maxRetries: 0,
  }
);
assert.equal(missing.complete, false);
assert.equal(missing.summary.missing, 1);
assert.deepEqual(missing.failures.map(item => item.character), ["学"]);

let retryCalls = 0;
const retried = await buildStrokeOrderInventory(
  [{ character: "日" }],
  {
    fetchImpl: async () => {
      retryCalls += 1;
      return retryCalls === 1
        ? { ok: false, status: 503, headers: { get: () => null } }
        : { ok: true, status: 200, text: async () => svgFor("kvg:日") };
    },
    concurrency: 1,
    maxRetries: 1,
  }
);
assert.equal(retried.complete, true);
assert.equal(retryCalls, 2);


let permanentFailureCalls = 0;
const permanentFailure = await buildStrokeOrderInventory(
  [{ character: "日" }],
  {
    fetchImpl: async () => {
      permanentFailureCalls += 1;
      return { ok: false, status: 400 };
    },
    concurrency: 1,
    maxRetries: 3,
  }
);
assert.equal(permanentFailure.complete, false);
assert.equal(permanentFailureCalls, 1, "Non-retryable HTTP errors must not be retried");

let invalidSvgCalls = 0;
const invalidSvg = await buildStrokeOrderInventory(
  [{ character: "日" }],
  {
    fetchImpl: async () => {
      invalidSvgCalls += 1;
      return { ok: true, status: 200, text: async () => "<svg><path d='M0'/></svg>" };
    },
    concurrency: 1,
    maxRetries: 3,
  }
);
assert.equal(invalidSvg.complete, false);
assert.equal(invalidSvgCalls, 1, "Invalid pinned SVG content must fail immediately rather than be re-downloaded");

console.log("KanjiVG stroke-order resource inventory contracts passed.");
