import assert from "node:assert/strict";
import fs from "node:fs/promises";

const read = path => fs.readFile(path, "utf8");
const [worker, client, core, viewer, settings, settingsDialog, translations, shellTest] = await Promise.all([
  read("sw.js"),
  read("frontend/src/app/resource-manager-client.ts"),
  read("frontend/src/app/stroke-order-core.ts"),
  read("frontend/src/app/StrokeOrderViewer.tsx"),
  read("frontend/src/app/StrokeOrderResourceSettings.tsx"),
  read("frontend/src/app/SettingsDialog.tsx"),
  read("frontend/src/app/i18n.ts"),
  read("scripts/test-service-worker-shell.mjs"),
]);

const shellMatch = worker.match(/const SHELL=(\[[\s\S]*?\]);/);
assert.ok(shellMatch, "The service worker shell declaration must exist.");
const shell = JSON.parse(shellMatch[1]);
assert.equal(shell.includes("./stroke-order-pack.json"), false,
  "The optional stroke-order data must not delay initial app installation.");
assert.ok(worker.includes("const REQUIRED_RESOURCE_FILES=new Set(['kanji-data.json','kanji-components.json','kanji-visual-structure.json','kanji-radicals.json','kanji-radical-map.json'])"));
assert.ok(worker.includes("const OPTIONAL_RESOURCE_FILES=new Set(['stroke-order-pack.json'])"));
assert.ok(worker.includes("MANAGED_RESOURCE_FILES=new Set([...REQUIRED_RESOURCE_FILES,...OPTIONAL_RESOURCE_FILES])"));

const stageStart = worker.indexOf("async function stageResourcePacks()");
const stageEnd = worker.indexOf("async function readStagedResourceState()", stageStart);
assert.ok(stageStart >= 0 && stageEnd > stageStart);
const stage = worker.slice(stageStart, stageEnd);
assert.match(stage, /manifest\.packs\.filter\(item=>item\.requiredForStartup\)/,
  "Service-worker install must stage only required resources.");
assert.match(stage, /optionalPacks:manifest\.packs\.filter\(item=>!item\.requiredForStartup\)/,
  "Install must record optional pack metadata without downloading its payload.");
assert.doesNotMatch(stage, /fetch\([^)]*stroke-order-pack\.json/,
  "Service-worker install must not fetch the optional stroke-order payload.");

assert.match(worker, /async function inspectOptionalResourcePack\(/);
assert.match(worker, /async function downloadOptionalResourcePack\(/);
assert.match(worker, /data\.type==='KANJI5_RESOURCE_PACK_STATUS'/);
assert.match(worker, /data\.type==='KANJI5_RESOURCE_PACK_DOWNLOAD'/);
assert.match(worker, /data\.type==='KANJI5_RESOURCE_PACK_CANCEL'/);
assert.match(worker, /async function readOptionalPackResponse\(/);
assert.match(worker, /SW_OPTIONAL_PACK_INTEGRITY_FAILURE/);
assert.match(worker, /SW_OPTIONAL_PACK_CONTENT_INVALID/);
assert.match(worker, /expectedCatalogSha256/);
assert.match(worker, /payload\.catalog\.sha256!==expectedCatalogSha256/);
assert.match(worker, /SW_OPTIONAL_PACK_ASSET_INVALID/);
assert.match(worker, /await control\.put\(RESOURCE_OPTIONAL_ACTIVE_KEY/);
assert.match(worker, /if\(controller\.signal\.aborted\)throw new Error\('SW_OPTIONAL_PACK_DOWNLOAD_CANCELLED'\)/);
assert.match(worker, /readOptionalResourceState\(\)/);
assert.match(worker, /absoluteResourceUrl\(optionalState\.resource\)/);

assert.match(client, /KANJI5_RESOURCE_PACK_STATUS/);
assert.match(client, /KANJI5_RESOURCE_PACK_DOWNLOAD/);
assert.match(client, /KANJI5_RESOURCE_PACK_CANCEL/);
assert.match(client, /onProgress/);
assert.match(client, /RESOURCE_DOWNLOAD_TIMEOUT/);

assert.match(core, /getStrokeOrderPackStatus/);
assert.match(core, /resetStrokeOrderPackAvailabilityCache/);
assert.match(core, /loadStrokeOrderSvg/);
assert.match(core, /fetch\(url,\s*\{\s*cache:\s*"force-cache",\s*signal\s*\}\)/,
  "Individual KanjiVG requests must remain the abortable fallback.");
assert.match(viewer, /loadStrokeOrderSvg\(normalized,\s*controller\.signal\)/);
assert.match(viewer, /controller\.abort\(\)/,
  "Changing kanji must cancel stale on-demand requests.");

assert.match(settings, /getStrokeOrderPackStatus/);
assert.match(settings, /beginStrokeOrderPackDownload/);
assert.match(settings, /strokeOrderLibraryStorageWarning/);
assert.match(settings, /storage\.persist\(\)/);
assert.match(settings, /strokeOrderLibraryCancel/);
assert.match(settingsDialog, /StrokeOrderResourceSettings/);
assert.match(settingsDialog, /settings-offline-heading/);

for (const key of [
  "offlineResources",
  "strokeOrderLibraryTitle",
  "strokeOrderLibraryDescription",
  "strokeOrderLibraryTransfer",
  "strokeOrderLibraryInstalled",
  "strokeOrderLibraryNotInstalled",
  "strokeOrderLibraryDownload",
  "strokeOrderLibraryUpdate",
  "strokeOrderLibraryChecking",
  "strokeOrderLibraryDownloading",
  "strokeOrderLibraryCancel",
  "strokeOrderLibraryStorageWarning",
  "strokeOrderLibraryUnavailable",
  "strokeOrderLibraryDownloadError",
  "strokeOrderLibraryCancelled",
]) {
  assert.match(translations, new RegExp(key + ":"),
    "Both language dictionaries must define " + key + ".");
}

assert.match(shellTest, /OPTIONAL_RESOURCE_FILES/);
console.log("Optional stroke-order resource manager contracts passed.");
