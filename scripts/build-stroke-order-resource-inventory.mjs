import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { brotliCompressSync, gzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const KANJIVG_SOURCE = Object.freeze({
  project: "KanjiVG",
  author: "Ulrich Apel and KanjiVG contributors",
  commit: "422b5538595676da918c288a4230cb5e22a1ee7e",
  baseUrl: "https://raw.githubusercontent.com/KanjiVG/kanjivg/422b5538595676da918c288a4230cb5e22a1ee7e/kanji",
  sourceUrl: "https://github.com/KanjiVG/kanjivg/tree/422b5538595676da918c288a4230cb5e22a1ee7e/kanji",
  license: "CC BY-SA 3.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
  attribution: "KanjiVG © Ulrich Apel and contributors, distributed under CC BY-SA 3.0.",
});

const HAN = /^\p{Script=Han}$/u;
const sha256 = value => createHash("sha256").update(value).digest("hex");
const byteLength = value => Buffer.byteLength(value, "utf8");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function normalizeStrokeInventoryCharacters(catalog) {
  if (!Array.isArray(catalog)) throw new Error("STROKE_INVENTORY_CATALOG_INVALID");
  const values = catalog.map(item => String(item?.character ?? item?.id ?? "").normalize("NFKC").trim());
  const invalid = values.filter(value => !HAN.test(value));
  if (invalid.length) throw new Error("STROKE_INVENTORY_INVALID_KANJI:" + invalid.slice(0, 8).join(","));
  const unique = [...new Set(values)];
  if (unique.length !== values.length) throw new Error("STROKE_INVENTORY_DUPLICATE_KANJI");
  return unique.sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
}

export function kanjiVgAssetUrl(character) {
  const value = String(character ?? "").normalize("NFKC").trim();
  if (!HAN.test(value)) throw new Error("STROKE_INVENTORY_INVALID_KANJI");
  const codePoint = value.codePointAt(0);
  if (codePoint === undefined) throw new Error("STROKE_INVENTORY_INVALID_KANJI");
  const filename = codePoint.toString(16).padStart(5, "0").toLowerCase() + ".svg";
  return KANJIVG_SOURCE.baseUrl + "/" + filename;
}

export function inspectKanjiVgSvg(svgText, character) {
  const svg = String(svgText ?? "");
  if (!svg.trim() || !/<svg\b/i.test(svg) || !/<path\b/i.test(svg)) {
    throw new Error("STROKE_INVENTORY_SVG_INVALID:" + character);
  }
  const numbers = new Set();
  for (const match of svg.matchAll(/\bid="[^"]+-s(\d+)"/g)) {
    const number = Number(match[1]);
    if (Number.isInteger(number) && number > 0) numbers.add(number);
  }
  if (!numbers.size) throw new Error("STROKE_INVENTORY_STROKE_PATHS_MISSING:" + character);
  return {
    strokeCount: numbers.size,
    byteLength: byteLength(svg),
    sha256: sha256(svg),
    gzipByteLength: gzipSync(Buffer.from(svg, "utf8")).byteLength,
    brotliByteLength: brotliCompressSync(Buffer.from(svg, "utf8")).byteLength,
  };
}

async function fetchKanjiVgSvg(character, fetchImpl, options) {
  const url = kanjiVgAssetUrl(character);
  const retryableStatuses = new Set([408, 425, 429, 500, 502, 503, 504]);
  let lastError = null;

  for (let attempt = 0; attempt <= options.maxRetries; attempt += 1) {
    let response;
    try {
      response = await fetchImpl(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(options.timeoutMs),
      });
    } catch (error) {
      lastError = error;
      if (attempt >= options.maxRetries) break;
      await sleep(Math.min(8000, 250 * (2 ** attempt)));
      continue;
    }

    if (response.status === 404) {
      return { character, url, status: "missing", error: "HTTP_404" };
    }

    if (!response.ok) {
      lastError = new Error("HTTP_" + response.status);
      if (!retryableStatuses.has(response.status) || attempt >= options.maxRetries) break;
      const retryAfterValue = response.headers?.get?.("retry-after");
      const retryAfterSeconds = Number(retryAfterValue);
      await sleep(Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? Math.min(30000, retryAfterSeconds * 1000)
        : Math.min(8000, 250 * (2 ** attempt)));
      continue;
    }

    try {
      const svg = await response.text();
      const metrics = inspectKanjiVgSvg(svg, character);
      return {
        character,
        url,
        status: "available",
        ...metrics,
        svg,
      };
    } catch (error) {
      return {
        character,
        url,
        status: "error",
        error: String(error?.message || "SVG_VALIDATION_FAILED"),
      };
    }
  }

  return {
    character,
    url,
    status: "error",
    error: String(lastError?.message || "UNKNOWN_FETCH_ERROR"),
  };
}

export async function buildStrokeOrderInventory(catalog, inputOptions = {}) {
  const characters = normalizeStrokeInventoryCharacters(catalog);
  const fetchImpl = inputOptions.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") throw new Error("STROKE_INVENTORY_FETCH_UNAVAILABLE");

  const options = {
    concurrency: Math.max(1, Math.min(32, Math.floor(Number(inputOptions.concurrency) || 12))),
    maxRetries: Math.max(0, Math.min(5, Math.floor(Number(inputOptions.maxRetries) || 0))),
    timeoutMs: Math.max(1000, Math.min(60000, Math.floor(Number(inputOptions.timeoutMs) || 20000))),
  };

  const rows = new Array(characters.length);
  let cursor = 0;
  async function worker() {
    while (true) {
      const index = cursor++;
      if (index >= characters.length) return;
      rows[index] = await fetchKanjiVgSvg(characters[index], fetchImpl, options);
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.concurrency, characters.length) }, () => worker()));

  const available = rows.filter(row => row.status === "available");
  const missing = rows.filter(row => row.status === "missing");
  const errors = rows.filter(row => row.status === "error");
  const totalRawBytes = available.reduce((sum, row) => sum + row.byteLength, 0);
  const totalPerFileGzipBytes = available.reduce((sum, row) => sum + row.gzipByteLength, 0);
  const totalPerFileBrotliBytes = available.reduce((sum, row) => sum + row.brotliByteLength, 0);

  const assets = Object.fromEntries(available.map(row => [row.character, row.svg]));
  const combinedPack = {
    schemaVersion: 1,
    datasetId: "kanji5-kanjivg-stroke-order",
    source: KANJIVG_SOURCE,
    count: available.length,
    assets,
  };
  const combinedPackBytes = Buffer.from(JSON.stringify(combinedPack), "utf8");

  const serializableAssets = rows.map(({ svg, ...row }) => row);
  const complete = rows.length > 0 && available.length === rows.length && missing.length === 0 && errors.length === 0;
  const result = {
    schemaVersion: 1,
    kind: "kanjivg-stroke-order-inventory",
    complete,
    source: KANJIVG_SOURCE,
    catalogCount: characters.length,
    summary: {
      requested: rows.length,
      available: available.length,
      missing: missing.length,
      errors: errors.length,
      totalRawBytes,
      totalPerFileGzipBytes,
      totalPerFileBrotliBytes,
      combinedJsonPackBytes: combinedPackBytes.byteLength,
      combinedJsonPackGzipBytes: gzipSync(combinedPackBytes).byteLength,
      combinedJsonPackBrotliBytes: brotliCompressSync(combinedPackBytes).byteLength,
      totalStrokes: available.reduce((sum, row) => sum + row.strokeCount, 0),
    },
    assets: serializableAssets,
    failures: [...missing, ...errors].map(row => ({
      character: row.character,
      url: row.url,
      status: row.status,
      error: row.error || null,
    })),
  };
  if (inputOptions.includePack === true) {
    result.pack = {
      schemaVersion: 1,
      datasetId: "kanji5-kanjivg-stroke-order",
      count: available.length,
      source: KANJIVG_SOURCE,
      catalog: inputOptions.catalog || null,
      assets,
    };
  }
  return result;
}

function parseArguments(argv, root) {
  const read = (name, fallback) => {
    const prefix = "--" + name + "=";
    const value = argv.find(argument => argument.startsWith(prefix));
    return value ? value.slice(prefix.length) : fallback;
  };
  return {
    catalogPath: path.resolve(read("catalog", path.join(root, "kanji-data.json"))),
    outputPath: path.resolve(read("output", path.join(root, "artifacts", "stroke-order-resource-inventory.json"))),
    concurrency: Number(read("concurrency", "12")),
    retries: Number(read("retries", "3")),
  };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const args = parseArguments(process.argv.slice(2), root);
  const catalogBytes = await readFile(args.catalogPath);
  const parsed = JSON.parse(catalogBytes.toString("utf8"));
  const catalog = Array.isArray(parsed?.kanji) ? parsed.kanji : [];
  if (Number(parsed?.count) !== 2136 || catalog.length !== 2136) {
    throw new Error("STROKE_INVENTORY_JOYO_CATALOG_COUNT_INVALID:" + catalog.length);
  }
  const report = await buildStrokeOrderInventory(catalog, {
    concurrency: args.concurrency,
    maxRetries: args.retries,
  });
  report.catalog = {
    datasetId: "kanji-joyo",
    count: catalog.length,
    source: String(parsed?.source || "unknown"),
    sha256: sha256(catalogBytes),
  };
  await mkdir(path.dirname(args.outputPath), { recursive: true });
  await writeFile(args.outputPath, JSON.stringify(report, null, 2) + "\n", "utf8");

  const size = value => (value / (1024 * 1024)).toFixed(2) + " MiB";
  console.log("KanjiVG inventory: " + report.summary.available + "/" + report.catalogCount + " assets available.");
  console.log("Raw SVG total: " + size(report.summary.totalRawBytes));
  console.log("Per-file gzip total: " + size(report.summary.totalPerFileGzipBytes));
  console.log("Per-file Brotli total: " + size(report.summary.totalPerFileBrotliBytes));
  console.log("Combined JSON pack: " + size(report.summary.combinedJsonPackBytes) +
    " raw / " + size(report.summary.combinedJsonPackGzipBytes) + " gzip / " +
    size(report.summary.combinedJsonPackBrotliBytes) + " Brotli.");
  console.log("Total stroke paths: " + report.summary.totalStrokes);
  console.log("Inventory report: " + path.relative(root, args.outputPath));
  if (!report.complete) {
    console.error("Inventory incomplete; see the report's failures array.");
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
