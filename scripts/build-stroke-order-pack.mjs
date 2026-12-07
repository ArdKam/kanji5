import { createHash } from "node:crypto";
import { brotliCompressSync, gzipSync } from "node:zlib";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildStrokeOrderInventory } from "./build-stroke-order-resource-inventory.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INPUT = path.join(ROOT, "kanji-data.json");
const OUTPUT = path.join(ROOT, "stroke-order-pack.json");

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function main() {
  const catalogBytes = await fs.readFile(INPUT);
  const catalogData = JSON.parse(catalogBytes.toString("utf8"));
  const catalog = Array.isArray(catalogData?.kanji) ? catalogData.kanji : [];
  if (Number(catalogData?.count) !== 2136 || catalog.length !== 2136) {
    throw new Error("STROKE_ORDER_PACK_JOYO_CATALOG_INVALID:" + catalog.length);
  }

  const catalogMetadata = {
    datasetId: "kanji-joyo",
    count: catalog.length,
    sha256: sha256(catalogBytes),
  };

  const inventory = await buildStrokeOrderInventory(catalog, {
    concurrency: 12,
    maxRetries: 3,
    includePack: true,
    catalog: catalogMetadata,
  });

  if (!inventory.complete || !inventory.pack || inventory.summary.available !== 2136) {
    throw new Error(
      "STROKE_ORDER_PACK_INCOMPLETE:" +
      inventory.summary.available + "/2136; missing=" +
      inventory.summary.missing + "; errors=" + inventory.summary.errors
    );
  }

  const serialized = JSON.stringify(inventory.pack);
  const bytes = Buffer.from(serialized + "\n", "utf8");
  await fs.writeFile(OUTPUT, bytes);
  const byteLength = bytes.byteLength;
  const packHash = sha256(bytes);
  console.log("Generated stroke-order-pack.json.");
  console.log("Verified SVGs: " + inventory.pack.count + "/2136.");
  console.log("Raw JSON bytes: " + byteLength + " (" + (byteLength / 1048576).toFixed(2) + " MiB).");
  console.log("Gzip bytes: " + gzipSync(bytes).byteLength + ".");
  console.log("Brotli bytes: " + brotliCompressSync(bytes).byteLength + ".");
  console.log("Pack SHA-256: " + packHash);
  console.log("Jōyō catalog SHA-256: " + catalogMetadata.sha256);
  console.log("Source: KanjiVG " + inventory.pack.source.commit + " · " + inventory.pack.source.license);
}

await main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
