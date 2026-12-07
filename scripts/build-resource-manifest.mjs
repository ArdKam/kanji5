import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), "..");
const MANIFEST_PATH = path.join("resources", "manifest.json");

const PACK_DEFINITIONS = Object.freeze([
  {
    id: "core-kanji",
    requiredForStartup: true,
    files: ["kanji-data.json"],
  },
  {
    id: "visual-structure",
    requiredForStartup: true,
    files: ["kanji-components.json", "kanji-visual-structure.json"],
  },
  {
    id: "radical-reference",
    requiredForStartup: true,
    files: ["kanji-radicals.json", "kanji-radical-map.json"],
  },
  {
    id: "stroke-order",
    requiredForStartup: false,
    files: ["kanjivg-stroke-order-pack.json"],
  },
]);

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function stableJson(value) {
  return JSON.stringify(value);
}

async function readJson(root, relativePath) {
  const raw = await fs.readFile(path.join(root, relativePath), "utf8");
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error("RESOURCE_SOURCE_JSON_INVALID:" + relativePath, { cause: error });
  }
}

export async function buildResourceManifest(root = DEFAULT_ROOT) {
  const packageJson = await readJson(root, "package.json");
  const kanjiData = await readJson(root, "kanji-data.json");
  const kanjiCount = Array.isArray(kanjiData?.kanji) ? kanjiData.kanji.length : 0;

  if (kanjiCount !== 2136 || Number(kanjiData?.count) !== 2136) {
    throw new Error("RESOURCE_CORE_KANJI_COUNT_INVALID:" + kanjiCount);
  }

  const packs = [];
  for (const definition of PACK_DEFINITIONS) {
    const resources = [];
    if (!definition.requiredForStartup) {
      const filePresence = await Promise.all(definition.files.map(async relativePath => {
        try {
          await fs.access(path.join(root, relativePath));
          return true;
        } catch (error) {
          if (error?.code === "ENOENT") return false;
          throw error;
        }
      }));
      if (filePresence.every(present => !present)) continue;
      if (filePresence.some(present => !present)) {
        throw new Error("RESOURCE_OPTIONAL_PACK_INCOMPLETE:" + definition.id);
      }
    }
    for (const relativePath of definition.files) {
      const absolutePath = path.join(root, relativePath);
      const bytes = await fs.readFile(absolutePath);
      resources.push({
        url: "./" + relativePath.replaceAll(path.sep, "/"),
        sizeBytes: bytes.byteLength,
        sha256: sha256(bytes),
        contentType: "application/json",
      });
    }

    const versionInput = resources.map(resource => ({
      url: resource.url,
      sizeBytes: resource.sizeBytes,
      sha256: resource.sha256,
      contentType: resource.contentType,
    }));
    packs.push({
      id: definition.id,
      version: sha256(stableJson(versionInput)),
      requiredForStartup: definition.requiredForStartup,
      resources,
    });
  }

  const manifestCore = {
    schemaVersion: 1,
    appVersion: String(packageJson?.version || "0.0.0"),
    dataset: {
      id: "kanji-joyo",
      count: kanjiCount,
      source: String(kanjiData?.source || "Pinned Jōyō dataset"),
    },
    packs,
  };

  return {
    ...manifestCore,
    manifestVersion: sha256(stableJson(manifestCore)),
  };
}

export async function writeResourceManifest(root = DEFAULT_ROOT) {
  const manifest = await buildResourceManifest(root);
  const target = path.join(root, MANIFEST_PATH);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  return { manifest, path: target };
}

async function main() {
  const { manifest, path: target } = await writeResourceManifest();
  console.log(
    "Generated " + path.relative(DEFAULT_ROOT, target) +
    " (" + manifest.packs.length + " packs, " +
    manifest.packs.reduce((sum, pack) => sum + pack.resources.length, 0) +
    " resources, manifest " + manifest.manifestVersion.slice(0, 16) + ")."
  );
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await main();
}
