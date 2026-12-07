import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const KANJIVG_SOURCE = Object.freeze({
  repository: "KanjiVG/kanjivg",
  commit: "422b5538595676da918c288a4230cb5e22a1ee7e",
  archiveUrl: "https://github.com/KanjiVG/kanjivg/archive/422b5538595676da918c288a4230cb5e22a1ee7e.tar.gz",
  directoryUrl: "https://github.com/KanjiVG/kanjivg/tree/422b5538595676da918c288a4230cb5e22a1ee7e/kanji",
  license: "CC BY-SA 3.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
  attribution: "KanjiVG — Ulrich Apel and contributors",
});

const sha256 = value => createHash("sha256").update(value).digest("hex");
const trimTarString = value => value.toString("utf8").replace(/\0.*$/s, "").trim();

function readTarOctal(value) {
  const text = trimTarString(value).replace(/\s/g, "");
  if (!text) return 0;
  const parsed = Number.parseInt(text, 8);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error("KANJIVG_TAR_SIZE_INVALID");
  return parsed;
}

export function kanjiSvgFilename(character) {
  const codePoints = [...String(character ?? "").trim()];
  if (codePoints.length !== 1) throw new Error("KANJIVG_CHARACTER_INVALID");
  const codePoint = codePoints[0].codePointAt(0);
  if (codePoint === undefined) throw new Error("KANJIVG_CHARACTER_INVALID");
  return codePoint.toString(16).padStart(5, "0").toLowerCase() + ".svg";
}

export function parseKanjiVgTarGzip(archiveInput) {
  const archive = Buffer.isBuffer(archiveInput) ? archiveInput : Buffer.from(archiveInput ?? []);
  if (!archive.length) throw new Error("KANJIVG_ARCHIVE_EMPTY");

  let tar;
  try {
    tar = gunzipSync(archive);
  } catch (error) {
    throw new Error("KANJIVG_ARCHIVE_GZIP_INVALID", { cause: error });
  }

  const svgFiles = new Map();
  const duplicateFiles = [];
  let sourceSvgFileCount = 0;
  let offset = 0;

  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every(value => value === 0)) break;

    const name = trimTarString(header.subarray(0, 100));
    const prefix = trimTarString(header.subarray(345, 500));
    const archivePath = prefix ? prefix + "/" + name : name;
    const size = readTarOctal(header.subarray(124, 136));
    const typeFlag = String.fromCharCode(header[156] || 0);
    const dataStart = offset + 512;
    const dataEnd = dataStart + size;

    if (dataEnd > tar.length) throw new Error("KANJIVG_TAR_ENTRY_TRUNCATED:" + archivePath);

    if ((typeFlag === "0" || typeFlag === "\0" || typeFlag === "") &&
      /(?:^|\/)kanji\/[^/]+\.svg$/i.test(archivePath)) {
      sourceSvgFileCount += 1;
      const match = archivePath.match(/(?:^|\/)kanji\/([0-9a-f]{5,6}\.svg)$/i);
      if (match) {
        const filename = match[1].toLowerCase();
        if (svgFiles.has(filename)) {
          duplicateFiles.push(filename);
        } else {
          svgFiles.set(filename, Buffer.from(tar.subarray(dataStart, dataEnd)));
        }
      }
    }

    offset = dataStart + Math.ceil(size / 512) * 512;
  }

  if (!svgFiles.size) throw new Error("KANJIVG_ARCHIVE_CONTAINS_NO_BASE_SVGS");
  return { svgFiles, sourceSvgFileCount, duplicateFiles };
}

function measureJsonPack(rows, source, shardCount) {
  const sorted = rows.slice().sort((a, b) => a.codePoint - b.codePoint);
  const shards = [];
  if (!sorted.length) {
    return {
      requestedShardCount: 0,
      actualShardCount: 0,
      entryCount: 0,
      rawBytes: 0,
      gzipBytes: 0,
      largestShardRawBytes: 0,
      largestShardGzipBytes: 0,
      shards,
    };
  }
  const count = Math.max(1, Math.min(Number(shardCount) || 1, sorted.length));

  for (let index = 0; index < count; index += 1) {
    const start = Math.floor(index * sorted.length / count);
    const end = Math.floor((index + 1) * sorted.length / count);
    if (start === end) continue;
    const chunk = sorted.slice(start, end);
    const entries = Object.fromEntries(chunk.map(row => [row.character, row.svgText]));
    const payload = Buffer.from(JSON.stringify({
      schemaVersion: 1,
      source: {
        repository: source.repository,
        commit: source.commit,
        license: source.license,
        licenseUrl: source.licenseUrl,
        attribution: source.attribution,
      },
      entries,
    }), "utf8");
    const compressedBytes = gzipSync(payload, { level: 9 }).byteLength;
    shards.push({
      index,
      entryCount: chunk.length,
      rawBytes: payload.byteLength,
      gzipBytes: compressedBytes,
    });
  }

  return {
    requestedShardCount: count,
    actualShardCount: shards.length,
    entryCount: sorted.length,
    rawBytes: shards.reduce((sum, item) => sum + item.rawBytes, 0),
    gzipBytes: shards.reduce((sum, item) => sum + item.gzipBytes, 0),
    largestShardRawBytes: Math.max(...shards.map(item => item.rawBytes)),
    largestShardGzipBytes: Math.max(...shards.map(item => item.gzipBytes)),
    shards,
  };
}

export function buildStrokeOrderInventory(kanjiData, archiveBytes, options = {}) {
  const catalog = Array.isArray(kanjiData?.kanji) ? kanjiData.kanji : [];
  if (!catalog.length || Number(kanjiData?.count) !== catalog.length) {
    throw new Error("KANJIVG_KANJI_CATALOG_INVALID");
  }

  const sourceCommit = String(options.sourceCommit || KANJIVG_SOURCE.commit);
  if (sourceCommit !== KANJIVG_SOURCE.commit) {
    throw new Error("KANJIVG_SOURCE_COMMIT_MISMATCH");
  }

  const parsedArchive = parseKanjiVgTarGzip(archiveBytes);
  const seenCharacters = new Set();
  const assets = [];
  const missing = [];
  let rawSvgBytes = 0;
  let independentGzipBytes = 0;

  for (const item of catalog) {
    const character = String(item?.character ?? "").trim();
    if ([...character].length !== 1 || seenCharacters.has(character)) {
      throw new Error("KANJIVG_KANJI_CHARACTER_INVALID_OR_DUPLICATE:" + character);
    }
    seenCharacters.add(character);

    const filename = kanjiSvgFilename(character);
    const svgBytes = parsedArchive.svgFiles.get(filename);
    if (!svgBytes) {
      missing.push({ character, filename });
      continue;
    }

    const gzipBytes = gzipSync(svgBytes, { level: 9 }).byteLength;
    const row = {
      character,
      codePoint: character.codePointAt(0),
      filename,
      rawBytes: svgBytes.byteLength,
      gzipBytes,
      sha256: sha256(svgBytes),
      svgText: svgBytes.toString("utf8"),
    };
    rawSvgBytes += row.rawBytes;
    independentGzipBytes += row.gzipBytes;
    assets.push(row);
  }

  const packRows = assets.map(({ svgText, ...row }) => ({ ...row, svgText }));
  const singleJsonPack = measureJsonPack(packRows, KANJIVG_SOURCE, 1);
  const shardedJsonPacks = [4, 8, 16, 32].map(count =>
    measureJsonPack(packRows, KANJIVG_SOURCE, count)
  );
  const assetManifest = assets.map(({ svgText, ...row }) => row);
  const archiveBuffer = Buffer.isBuffer(archiveBytes) ? archiveBytes : Buffer.from(archiveBytes);

  const complete = missing.length === 0 && parsedArchive.duplicateFiles.length === 0;
  return {
    schemaVersion: 1,
    kind: "kanjivg-stroke-order-resource-inventory",
    status: complete ? "complete" : "incomplete",
    complete,
    source: {
      repository: KANJIVG_SOURCE.repository,
      commit: sourceCommit,
      archiveUrl: options.archiveUrl || KANJIVG_SOURCE.archiveUrl,
      directoryUrl: KANJIVG_SOURCE.directoryUrl,
      license: KANJIVG_SOURCE.license,
      licenseUrl: KANJIVG_SOURCE.licenseUrl,
      attribution: KANJIVG_SOURCE.attribution,
      archiveSha256: sha256(archiveBuffer),
      archiveBytes: archiveBuffer.byteLength,
    },
    dataset: {
      id: "kanji-joyo",
      source: String(kanjiData?.source ?? "unknown"),
      expectedKanjiCount: catalog.length,
    },
    summary: {
      expectedKanjiCount: catalog.length,
      foundSvgCount: assets.length,
      missingSvgCount: missing.length,
      sourceSvgFileCount: parsedArchive.sourceSvgFileCount,
      uniqueBaseSvgFileCount: parsedArchive.svgFiles.size,
      duplicateBaseSvgFilenames: parsedArchive.duplicateFiles,
      storageBytes: rawSvgBytes,
      independentSvgGzipBytes: independentGzipBytes,
      singleJsonPackRawBytes: singleJsonPack.rawBytes,
      singleJsonPackGzipBytes: singleJsonPack.gzipBytes,
      layouts: shardedJsonPacks.map(layout => ({
        shardCount: layout.requestedShardCount,
        actualShardCount: layout.actualShardCount,
        rawBytes: layout.rawBytes,
        gzipBytes: layout.gzipBytes,
        largestShardRawBytes: layout.largestShardRawBytes,
        largestShardGzipBytes: layout.largestShardGzipBytes,
      })),
    },
    missing,
    assets: assetManifest,
  };
}

async function downloadArchive() {
  const response = await fetch(KANJIVG_SOURCE.archiveUrl, {
    redirect: "follow",
    signal: AbortSignal.timeout(120000),
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error("KANJIVG_ARCHIVE_DOWNLOAD_FAILED:" + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error("KANJIVG_ARCHIVE_DOWNLOAD_EMPTY");
  return bytes;
}

function renderSummary(report) {
  const rows = [
    "# KanjiVG stroke-order resource inventory",
    "",
    "- Status: **" + report.status + "**",
    "- Source commit: " + report.source.commit,
    "- Kanji coverage: " + report.summary.foundSvgCount + " / " + report.summary.expectedKanjiCount,
    "- Missing files: " + report.summary.missingSvgCount,
    "- SVG source storage: " + report.summary.storageBytes + " bytes",
    "- Individual SVG gzip total: " + report.summary.independentSvgGzipBytes + " bytes",
    "- One JSON pack: " + report.summary.singleJsonPackRawBytes + " raw / " + report.summary.singleJsonPackGzipBytes + " gzip bytes",
    "",
    "| JSON shard layout | Raw total | Gzip total | Largest shard (raw / gzip) |",
    "|---:|---:|---:|---:|",
  ];
  for (const layout of report.summary.layouts) {
    rows.push("| " + layout.actualShardCount + " | " + layout.rawBytes + " | " + layout.gzipBytes +
      " | " + layout.largestShardRawBytes + " / " + layout.largestShardGzipBytes + " |");
  }
  rows.push("", "Archive SHA-256: " + report.source.archiveSha256, "");
  if (report.missing.length) {
    rows.push("Missing assets:", ...report.missing.map(item => "- " + item.character + " (" + item.filename + ")"));
  }
  return rows.join("\n") + "\n";
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const catalogPath = path.join(root, "kanji-data.json");
  const outputPath = path.join(root, "artifacts", "stroke-order-resource-audit.json");
  const summaryPath = path.join(root, "artifacts", "stroke-order-resource-audit-summary.md");
  const kanjiData = JSON.parse(await fs.readFile(catalogPath, "utf8"));
  if (Number(kanjiData?.count) !== 2136 || !Array.isArray(kanjiData?.kanji) || kanjiData.kanji.length !== 2136) {
    throw new Error("KANJIVG_EXPECTED_2136_JOYO_KANJI");
  }

  const archive = await downloadArchive();
  const report = buildStrokeOrderInventory(kanjiData, archive);
  const summary = renderSummary(report);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  await fs.writeFile(summaryPath, summary, "utf8");
  if (process.env.GITHUB_STEP_SUMMARY) {
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, summary, "utf8");
  }

  console.log(summary);
  console.log("Inventory JSON: " + path.relative(root, outputPath));
  console.log("Archive SHA-256: " + report.source.archiveSha256);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
