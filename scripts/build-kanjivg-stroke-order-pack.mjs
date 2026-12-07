import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildStrokeOrderInventory } from "./build-stroke-order-resource-inventory.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_OUTPUT = path.join(ROOT, "kanjivg-stroke-order-pack.json");
const sha256 = value => createHash("sha256").update(value).digest("hex");

function optionValue(argv, name, fallback) {
  const prefix = "--" + name + "=";
  const found = argv.find(value => value.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

export async function buildKanjiVgStrokeOrderPack(catalogData, catalogBytes, options = {}) {
  const entries = Array.isArray(catalogData?.kanji) ? catalogData.kanji : [];
  if (Number(catalogData?.count) !== 2136 || entries.length !== 2136) {
    throw new Error("STROKE_ORDER_PACK_CATALOG_COUNT_INVALID:" + entries.length);
  }

  const inventory = await buildStrokeOrderInventory(entries, {
    concurrency: options.concurrency ?? 12,
    maxRetries: options.maxRetries ?? 3,
    timeoutMs: options.timeoutMs ?? 20000,
    includePack: true,
    fetchImpl: options.fetchImpl,
  });
  if (!inventory.complete || !inventory.pack || inventory.summary.available !== 2136) {
    throw new Error(
      "STROKE_ORDER_PACK_SOURCE_INCOMPLETE:" +
      inventory.summary.available + "/" + inventory.catalogCount
    );
  }

  return {
    ...inventory.pack,
    catalog: {
      datasetId: "kanji-joyo",
      count: entries.length,
      source: String(catalogData.source || "unknown"),
      sha256: sha256(catalogBytes),
    },
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const catalogPath = path.resolve(optionValue(argv, "catalog", path.join(ROOT, "kanji-data.json")));
  const outputPath = path.resolve(optionValue(argv, "output", DEFAULT_OUTPUT));
  const concurrency = Number(optionValue(argv, "concurrency", "12"));
  const retries = Number(optionValue(argv, "retries", "3"));

  const catalogBytes = await readFile(catalogPath);
  let catalogData;
  try {
    catalogData = JSON.parse(catalogBytes.toString("utf8"));
  } catch (error) {
    throw new Error("STROKE_ORDER_PACK_CATALOG_JSON_INVALID", { cause: error });
  }

  const pack = await buildKanjiVgStrokeOrderPack(catalogData, catalogBytes, {
    concurrency,
    maxRetries: retries,
  });
  const output = JSON.stringify(pack);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, output, "utf8");

  const bytes = Buffer.byteLength(output, "utf8");
  console.log("Generated " + path.relative(ROOT, outputPath));
  console.log("Verified SVGs: " + pack.count + "; catalog SHA-256: " + pack.catalog.sha256);
  console.log("Pack bytes: " + bytes + "; pack SHA-256: " + sha256(output));
  console.log("Source: KanjiVG " + pack.source.commit + " · " + pack.source.license);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
