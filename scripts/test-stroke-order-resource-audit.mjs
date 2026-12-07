import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import fs from "node:fs/promises";
import {
  buildStrokeOrderInventory,
  kanjiSvgFilename,
  parseKanjiVgTarGzip,
  KANJIVG_SOURCE,
} from "./audit-stroke-order-assets.mjs";

function tarHeader(name, size) {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "utf8");
  header.write(size.toString(8).padStart(11, "0") + "\0", 124, 12, "ascii");
  header[156] = "0".charCodeAt(0);
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");
  return header;
}

function makeTarGzip(files) {
  const blocks = [];
  for (const [name, value] of files) {
    const bytes = Buffer.from(value, "utf8");
    blocks.push(tarHeader(name, bytes.byteLength), bytes);
    const padding = (512 - (bytes.byteLength % 512)) % 512;
    if (padding) blocks.push(Buffer.alloc(padding));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

const sourceFiles = [
  ["kanjivg-fixture/kanji/05b66.svg", "<svg><path id='g-s1' d='M1 1'/></svg>"],
  ["kanjivg-fixture/kanji/065e5.svg", "<svg><path id='g-s1' d='M2 2'/></svg>"],
  ["kanjivg-fixture/kanji/08a9e.svg", "<svg><path id='g-s1' d='M3 3'/></svg>"],
  ["kanjivg-fixture/kanji/05b66-01.svg", "<svg>variant</svg>"],
  ["kanjivg-fixture/README.md", "not a kanji SVG"],
];
const archive = makeTarGzip(sourceFiles);
const parsed = parseKanjiVgTarGzip(archive);
assert.equal(parsed.sourceSvgFileCount, 4);
assert.equal(parsed.svgFiles.size, 3);
assert.equal(parsed.duplicateFiles.length, 0);
assert.equal(kanjiSvgFilename("学"), "05b66.svg");
assert.equal(kanjiSvgFilename("日"), "065e5.svg");
assert.equal(kanjiSvgFilename("語"), "08a9e.svg");
assert.equal(kanjiSvgFilename("𠮷"), "20bb7.svg");
assert.throws(() => kanjiSvgFilename("学 extra"), /KANJIVG_CHARACTER_INVALID/);

const kanjiData = {
  count: 3,
  source: "fixture Jōyō dataset",
  kanji: [{ character: "学" }, { character: "日" }, { character: "語" }],
};
const report = buildStrokeOrderInventory(kanjiData, archive);
assert.equal(report.kind, "kanjivg-stroke-order-resource-inventory");
assert.equal(report.status, "complete");
assert.equal(report.complete, true);
assert.equal(report.summary.expectedKanjiCount, 3);
assert.equal(report.summary.foundSvgCount, 3);
assert.equal(report.summary.missingSvgCount, 0);
assert.equal(report.summary.storageBytes, sourceFiles.slice(0, 3).reduce((sum, row) => sum + Buffer.byteLength(row[1]), 0));
assert.equal(report.assets.length, 3);
assert.equal(report.assets[0].sha256, createHash("sha256").update(sourceFiles[0][1]).digest("hex"));
assert.equal(report.summary.layouts.length, 4);
assert.ok(report.summary.singleJsonPackRawBytes > report.summary.storageBytes);
assert.ok(report.source.archiveSha256.match(/^[a-f0-9]{64}$/));
assert.equal(report.source.commit, KANJIVG_SOURCE.commit);
assert.equal(report.source.license, "CC BY-SA 3.0");

const partialArchive = makeTarGzip(sourceFiles.slice(0, 2));
const partial = buildStrokeOrderInventory(kanjiData, partialArchive);
assert.equal(partial.status, "incomplete");
assert.equal(partial.complete, false);
assert.deepEqual(partial.missing, [{ character: "語", filename: "08a9e.svg" }]);

assert.throws(
  () => buildStrokeOrderInventory({ count: 4, kanji: kanjiData.kanji }, archive),
  /KANJIVG_KANJI_CATALOG_INVALID/,
);
assert.throws(
  () => buildStrokeOrderInventory(kanjiData, archive, { sourceCommit: "other-commit" }),
  /KANJIVG_SOURCE_COMMIT_MISMATCH/,
);
assert.throws(() => parseKanjiVgTarGzip(Buffer.from("not gzip")), /KANJIVG_ARCHIVE_GZIP_INVALID/);

const strokeCore = await fs.readFile("frontend/src/app/stroke-order-core.ts", "utf8");
assert.match(strokeCore, new RegExp(KANJIVG_SOURCE.commit));

const unrelatedArchive = makeTarGzip([
  ["kanjivg-fixture/kanji/04e00.svg", "<svg><path id='g-s1' d='M4 4'/></svg>"],
]);
const noMatches = buildStrokeOrderInventory({ count: 1, kanji: [{ character: "語" }] }, unrelatedArchive);
assert.equal(noMatches.complete, false);
assert.equal(noMatches.summary.foundSvgCount, 0);
assert.equal(noMatches.summary.singleJsonPackRawBytes, 0);
assert.ok(noMatches.summary.layouts.every(layout => layout.rawBytes === 0 && layout.gzipBytes === 0));

console.log("Stroke-order resource inventory contracts passed.");
