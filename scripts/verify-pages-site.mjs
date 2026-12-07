import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const site=path.resolve("_site");
assert.ok(fs.existsSync(site),"PAGES_SITE_MISSING");

const required=[
  "index.html",
  "sw.js",
  "app-bootstrap.js",
  "legacy-loader.js",
  "theme-bootstrap.js",
  "react-entry.js",
  "v2-vocabulary-learning-core.js",
  "react-dist/kanji5-react.js",
  "react-dist/kanji5-react.css",
  "react-dist/manifest.json",
  "manifest.webmanifest",
  "kanji-data.json",
  "kanji-components.json",
  "kanji-visual-structure.json",
  "resources/manifest.json",
  "vendor/ts-fsrs-5.4.1.mjs",
  "vendor/supabase-js-2.117.2.js"
];
for(const relative of required){
  assert.ok(fs.existsSync(path.join(site,relative)),"PAGES_SITE_REQUIRED_ASSET_MISSING: "+relative);
}

const resourceManifest=JSON.parse(fs.readFileSync(path.join(site,"resources/manifest.json"),"utf8"));
assert.equal(resourceManifest.schemaVersion,1,"PAGES_SITE_RESOURCE_MANIFEST_SCHEMA_INVALID");
assert.match(resourceManifest.manifestVersion,/^[a-f0-9]{64}$/,"PAGES_SITE_RESOURCE_MANIFEST_VERSION_INVALID");
assert.equal(resourceManifest.dataset?.count,2136,"PAGES_SITE_RESOURCE_DATASET_COVERAGE_INVALID");
const deployedKanjiBytes=fs.readFileSync(path.join(site,"kanji-data.json"));
assert.equal(resourceManifest.dataset?.sha256,createHash("sha256").update(deployedKanjiBytes).digest("hex"),
  "PAGES_SITE_RESOURCE_DATASET_HASH_INVALID");
assert.ok(Array.isArray(resourceManifest.packs)&&resourceManifest.packs.length>=1,"PAGES_SITE_RESOURCE_PACKS_MISSING");
const resourcePackIds=new Set();
for(const pack of resourceManifest.packs){
  assert.ok(pack?.id&&!resourcePackIds.has(pack.id),"PAGES_SITE_RESOURCE_PACK_ID_DUPLICATE");
  resourcePackIds.add(pack.id);
  assert.match(pack.version,/^[a-f0-9]{64}$/,"PAGES_SITE_RESOURCE_PACK_VERSION_INVALID");
  assert.ok(Array.isArray(pack.resources)&&pack.resources.length,"PAGES_SITE_RESOURCE_PACK_EMPTY");
  for(const resource of pack.resources){
    const relative=String(resource?.url||"").replace(/^\.\//,"");
    assert.ok(relative&&!relative.includes(".."),"PAGES_SITE_RESOURCE_URL_INVALID");
    const bytes=fs.readFileSync(path.join(site,relative));
    const hash=createHash("sha256").update(bytes).digest("hex");
    assert.equal(bytes.byteLength,resource.sizeBytes,"PAGES_SITE_RESOURCE_SIZE_MISMATCH: "+relative);
    assert.equal(hash,resource.sha256,"PAGES_SITE_RESOURCE_HASH_MISMATCH: "+relative);
  }
}
assert.ok(resourcePackIds.has("core-kanji"),"PAGES_SITE_CORE_KANJI_PACK_MISSING");
const strokeOrderPack=resourceManifest.packs.find(pack=>pack.id==="stroke-order-library");
assert.ok(strokeOrderPack,"PAGES_SITE_OPTIONAL_STROKE_ORDER_PACK_MISSING");
assert.equal(strokeOrderPack.requiredForStartup,false,"PAGES_SITE_STROKE_ORDER_PACK_MUST_REMAIN_OPTIONAL");
assert.equal(strokeOrderPack.resources?.length,1,"PAGES_SITE_STROKE_ORDER_PACK_RESOURCE_COUNT_INVALID");
assert.equal(strokeOrderPack.resources[0]?.url,"./stroke-order-pack.json","PAGES_SITE_STROKE_ORDER_PACK_URL_INVALID");
const strokeOrderPackData=JSON.parse(fs.readFileSync(path.join(site,"stroke-order-pack.json"),"utf8"));
assert.equal(strokeOrderPackData.schemaVersion,1,"PAGES_SITE_STROKE_ORDER_PACK_SCHEMA_INVALID");
assert.equal(strokeOrderPackData.datasetId,"kanji5-kanjivg-stroke-order","PAGES_SITE_STROKE_ORDER_PACK_DATASET_INVALID");
assert.equal(strokeOrderPackData.count,2136,"PAGES_SITE_STROKE_ORDER_PACK_COUNT_INVALID");
assert.equal(Object.keys(strokeOrderPackData.assets||{}).length,2136,"PAGES_SITE_STROKE_ORDER_PACK_COVERAGE_INVALID");
assert.equal(strokeOrderPackData.source?.commit,"422b5538595676da918c288a4230cb5e22a1ee7e","PAGES_SITE_STROKE_ORDER_SOURCE_REVISION_INVALID");
assert.equal(strokeOrderPackData.source?.license,"CC BY-SA 3.0","PAGES_SITE_STROKE_ORDER_LICENSE_INVALID");
assert.equal(strokeOrderPackData.catalog?.datasetId,"kanji-joyo","PAGES_SITE_STROKE_ORDER_CATALOG_ID_INVALID");
assert.equal(strokeOrderPackData.catalog?.count,2136,"PAGES_SITE_STROKE_ORDER_CATALOG_COUNT_INVALID");
assert.equal(strokeOrderPackData.catalog?.sha256,resourceManifest.dataset.sha256,
  "PAGES_SITE_STROKE_ORDER_CATALOG_HASH_MISMATCH");

const visualStructure=JSON.parse(fs.readFileSync(path.join(site,"kanji-visual-structure.json"),"utf8"));
assert.equal(visualStructure.schema,"kanji-visual-structure/v1","PAGES_SITE_VISUAL_STRUCTURE_SCHEMA_INVALID");
assert.equal(visualStructure.coverage?.available,2136,"PAGES_SITE_VISUAL_STRUCTURE_COVERAGE_INCOMPLETE");
assert.equal(visualStructure.coverage?.total,2136,"PAGES_SITE_VISUAL_STRUCTURE_TOTAL_MISMATCH");
assert.equal(Object.keys(visualStructure.structures||{}).length,2136,"PAGES_SITE_VISUAL_STRUCTURE_RECORD_COUNT_MISMATCH");
assert.deepEqual(visualStructure.missing,[],"PAGES_SITE_VISUAL_STRUCTURE_HAS_UNREVIEWED_GAPS");


for(const forbidden of [
  "frontend",
  "node_modules",
  "scripts",
  "e2e",
  ".github",
  ".git",
  "playwright-report",
  "test-results"
]){
  assert.equal(fs.existsSync(path.join(site,forbidden)),false,"PAGES_SITE_CONTAINS_DEV_TREE: "+forbidden);
}

const index=fs.readFileSync(path.join(site,"index.html"),"utf8");

// Every local script/link resource explicitly referenced by index.html must exist in the staged Pages artifact.
// This catches assets that are accidentally omitted from the SW shell (which drives staging).
const localReferences=[...index.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/gi)]
  .map(match=>match[1])
  .filter(value=>! /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value));
for(const reference of localReferences){
  const pathname=decodeURIComponent(reference.split(/[?#]/,1)[0]).replace(/^\.\//,"").replace(/^\//,"");
  if(!pathname)continue;
  assert.ok(fs.existsSync(path.join(site,pathname)),"PAGES_SITE_INDEX_RESOURCE_MISSING: "+reference);
}
const buildMatch=index.match(/<meta name="kanji5-build-id" content="([^"]+)">/);
assert.ok(buildMatch&&buildMatch[1],"PAGES_SITE_BUILD_ID_MISSING");
const buildId=buildMatch[1];

const sw=fs.readFileSync(path.join(site,"sw.js"),"utf8");
const match=sw.match(/const SHELL=(\[[\s\S]*?\]);/);
assert.ok(sw.includes("const BUILD_ID='"+buildId+"';"),"PAGES_SITE_SW_BUILD_ID_MISMATCH");
assert.ok(!sw.includes("__KANJI5_BUILD_ID__"),"PAGES_SITE_SW_BUILD_ID_PLACEHOLDER_REMAINED");
assert.ok(match,"PAGES_SITE_SW_SHELL_MISSING");
const shell=JSON.parse(match[1]);
for(const item of shell){
  if(item==="./")continue;
  const relative=String(item).replace(/^\.\//,"");
  assert.ok(fs.existsSync(path.join(site,relative)),"PAGES_SITE_SW_ASSET_MISSING: "+relative);
}
assert.ok(fs.existsSync(path.join(site,"react-dist/assets")),"PAGES_SITE_REACT_ASSETS_MISSING");
// Validate the staged release artifact itself—not just source files or the Vite build.
// This manifest is a required service-worker install dependency and enumerates lazy chunks.
const reactManifestPath=path.join(site,"react-dist/manifest.json");
assert.ok(fs.existsSync(reactManifestPath),"PAGES_SITE_REACT_MANIFEST_MISSING");
const reactManifest=JSON.parse(fs.readFileSync(reactManifestPath,"utf8"));
assert.ok(reactManifest&&typeof reactManifest==="object"&&!Array.isArray(reactManifest)&&Object.keys(reactManifest).length,"PAGES_SITE_REACT_MANIFEST_INVALID");
const manifestEntries=Object.values(reactManifest);
const reactEntry=manifestEntries.find(entry=>entry?.file==="kanji5-react.js");
assert.ok(reactEntry,"PAGES_SITE_REACT_ENTRY_NOT_IN_MANIFEST");
assert.ok(fs.existsSync(path.join(site,"react-dist/kanji5-react.css")),"PAGES_SITE_REACT_CSS_MISSING");
const manifestAssets=new Set();
const manifestVisited=new Set();
function visitManifest(key){
  if(manifestVisited.has(key))return;
  manifestVisited.add(key);
  const entry=reactManifest[key];
  assert.ok(entry,"PAGES_SITE_REACT_DEPENDENCY_ENTRY_MISSING: "+key);
  for(const value of [entry.file,...(entry.css||[]),...(entry.assets||[])]){
    if(typeof value!=="string"||!value)continue;
    manifestAssets.add(value.replace(/^\.\//,""));
  }
  for(const dependency of [...(entry.imports||[]),...(entry.dynamicImports||[])])visitManifest(dependency);
}
for(const key of Object.keys(reactManifest))visitManifest(key);
assert.ok(manifestAssets.has("kanji5-react.js"),"PAGES_SITE_REACT_GRAPH_MISSING_ENTRY_JS");
manifestAssets.add("kanji5-react.css");
for(const asset of manifestAssets){
  assert.ok(fs.existsSync(path.join(site,"react-dist",asset)),"PAGES_SITE_REACT_MANIFEST_ASSET_MISSING: "+asset);
}
const maps=[];
(function walk(dir){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const full=path.join(dir,entry.name);
    if(entry.isDirectory())walk(full);
    else if(entry.name.endsWith(".map"))maps.push(path.relative(site,full));
  }
})(site);
assert.deepEqual(maps,[],"PAGES_SITE_SOURCE_MAPS_EXPOSED: "+maps.join(","));


console.log(`GitHub Pages staging verification passed (${shell.length} SW shell entries).`);
