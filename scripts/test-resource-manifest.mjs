import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { buildResourceManifest, writeResourceManifest } from "./build-resource-manifest.mjs";

const root = process.cwd();
const { manifest, path: manifestPath } = await writeResourceManifest(root);
const onDisk = JSON.parse(await fs.readFile(manifestPath, "utf8"));

assert.equal(onDisk.schemaVersion, 1, "Resource manifest schema must be versioned");
assert.equal(onDisk.manifestVersion, manifest.manifestVersion, "Generated manifest must be deterministic");
assert.equal(onDisk.dataset.id, "kanji-joyo");
assert.equal(onDisk.dataset.count, 2136);
assert.equal(onDisk.packs.length, 3);

const packIds = onDisk.packs.map(pack => pack.id);
assert.deepEqual(packIds, ["core-kanji", "visual-structure", "radical-reference"]);
assert.equal(new Set(packIds).size, packIds.length, "Pack IDs must be unique");

const resourceUrls = [];
for (const pack of onDisk.packs) {
  assert.match(pack.version, /^[a-f0-9]{64}$/, pack.id + " must have a content-derived version");
  assert.equal(pack.requiredForStartup, true, "Existing offline content packs must remain provisioned on install");
  assert.ok(Array.isArray(pack.resources) && pack.resources.length > 0, pack.id + " must contain resources");

  const expectedPackVersion = createHash("sha256").update(JSON.stringify(pack.resources.map(resource => ({
    url: resource.url,
    sizeBytes: resource.sizeBytes,
    sha256: resource.sha256,
    contentType: resource.contentType,
  })))).digest("hex");
  assert.equal(pack.version, expectedPackVersion, pack.id + " version must derive from its resources");

  for (const resource of pack.resources) {
    assert.match(resource.url, /^\.\/[a-z0-9-]+\.json$/i, "Resource URL must be a simple same-origin JSON path");
    assert.match(resource.sha256, /^[a-f0-9]{64}$/);
    assert.ok(Number.isSafeInteger(resource.sizeBytes) && resource.sizeBytes > 0);
    assert.equal(resource.contentType, "application/json");
    assert.equal(new URL(resource.url, "https://rinemi.invalid/").origin, "https://rinemi.invalid");

    const relative = resource.url.slice(2);
    const bytes = await fs.readFile(path.join(root, relative));
    const actualHash = createHash("sha256").update(bytes).digest("hex");
    assert.equal(bytes.byteLength, resource.sizeBytes, relative + " byte size must match manifest");
    assert.equal(actualHash, resource.sha256, relative + " SHA-256 must match manifest");
    resourceUrls.push(resource.url);
  }
}
assert.equal(new Set(resourceUrls).size, resourceUrls.length, "A resource may belong to only one pack");
assert.deepEqual([...resourceUrls].sort(), [
  "./kanji-components.json",
  "./kanji-data.json",
  "./kanji-radical-map.json",
  "./kanji-radicals.json",
  "./kanji-visual-structure.json",
].sort(), "The initial resource packs must cover the existing offline content set exactly");

const expectedManifestVersion = createHash("sha256").update(JSON.stringify({
  schemaVersion: onDisk.schemaVersion,
  appVersion: onDisk.appVersion,
  dataset: onDisk.dataset,
  packs: onDisk.packs,
})).digest("hex");
assert.equal(onDisk.manifestVersion, expectedManifestVersion, "Manifest version must be content-derived");

const independentlyBuilt = await buildResourceManifest(root);
assert.deepEqual(independentlyBuilt, onDisk, "Manifest output must be reproducible");
console.log("GitHub Pages resource manifest contract passed.");
