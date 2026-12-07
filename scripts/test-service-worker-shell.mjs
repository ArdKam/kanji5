import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const manifestBuild=spawnSync(process.execPath,['scripts/build-resource-manifest.mjs'],{stdio:'inherit'});
assert.equal(manifestBuild.status,0,'Resource manifest must be generated before checking the service-worker shell.');

const sw=fs.readFileSync('sw.js','utf8');
assert.match(sw,/react-dist\/manifest\.json/,'Service worker must know the public React manifest');
assert.match(sw,/dynamicImports/,'Service worker must traverse dynamically imported React chunks');
assert.match(sw,/async function precacheReactManifest/,'Service worker must precache the React asset graph from the manifest');

assert.doesNotMatch(sw,/self\.skipWaiting\s*\(/,'An update must not replace the active asset graph while older tabs are still open.');
const manifestBlock=sw.slice(sw.indexOf('async function precacheReactManifest'),sw.indexOf("self.addEventListener('install'"));
assert.match(manifestBlock,/if\(!response\.ok\)throw new Error/,'A missing React manifest must fail the candidate worker installation.');
assert.match(manifestBlock,/SW_REACT_ENTRY_MISSING_FROM_MANIFEST/,'The Vite manifest must include the shipped React entry.');
assert.match(manifestBlock,/urls\.add\('\.\/react-dist\/kanji5-react\.css'\)/,'The stable React stylesheet must be explicitly precached even if Vite omits it from the JS entry metadata.');
assert.match(manifestBlock,/await cache\.addAll\(\[\.\.\.urls\]\)/,'The worker must precache every resolved React asset dependency.');
assert.doesNotMatch(manifestBlock,/catch\s*\([^)]*\)\s*\{\s*\}/,'React asset precache failures must not be swallowed.');

// This test runs after Vite builds react-dist. The service worker cannot safely
// install offline support unless the generated manifest and every referenced
// static/dynamic dependency are present in the actual release artifact.
const reactManifestPath='react-dist/manifest.json';
assert.ok(fs.existsSync(reactManifestPath),'Built React manifest must exist before precache verification.');
const reactManifest=JSON.parse(fs.readFileSync(reactManifestPath,'utf8'));
assert.ok(reactManifest&&typeof reactManifest==='object'&&!Array.isArray(reactManifest)&&Object.keys(reactManifest).length,'Built React manifest must be a non-empty object.');
const manifestEntries=Object.values(reactManifest);
const reactEntry=manifestEntries.find(entry=>entry?.file==='kanji5-react.js');
assert.ok(reactEntry,'Built React manifest must describe kanji5-react.js.');
assert.ok(fs.existsSync('react-dist/kanji5-react.css'),'Stable React stylesheet must exist in the built artifact.');
const manifestAssets=new Set();
const manifestVisited=new Set();
const isOptionalLazyEntry=key=>String(key).endsWith('VocabularyLibrary.tsx');
const optionalVocabularyEntry=Object.entries(reactManifest).find(([key])=>isOptionalLazyEntry(key));
assert.ok(optionalVocabularyEntry,'Built React manifest must contain the independently loaded Vocabulary Library chunk.');
function visitManifest(key){
  if(isOptionalLazyEntry(key)||manifestVisited.has(key))return;
  manifestVisited.add(key);
  const entry=reactManifest[key];
  assert.ok(entry,'Built React manifest references a missing dependency entry: '+key);
  for(const value of [entry.file,...(entry.css||[]),...(entry.assets||[])]) {
    if(typeof value!=='string'||!value)continue;
    manifestAssets.add(value.startsWith('./')?value.slice(2):value);
  }
  for(const dependency of [...(entry.imports||[]),...(entry.dynamicImports||[])])visitManifest(dependency);
}
for(const key of Object.keys(reactManifest))if(!isOptionalLazyEntry(key))visitManifest(key);
const optionalVocabularyFile=optionalVocabularyEntry[1]?.file;
assert.ok(typeof optionalVocabularyFile==='string'&&!manifestAssets.has(optionalVocabularyFile),
  'Vocabulary Library code must not be added to the initial service-worker precache graph.');
assert.ok(manifestAssets.has('kanji5-react.js'),'Built React asset graph must include its entry JS.');
for(const asset of manifestAssets){
  assert.ok(fs.existsSync('react-dist/'+asset),'Every React-manifest asset must exist in the built artifact: '+asset);
}
console.log('React manifest asset graph passed ('+manifestAssets.size+' assets).');

const match=sw.match(/const SHELL=(\[[\s\S]*?\]);/);
assert.ok(match,'Service worker SHELL manifest not found.');
const shell=JSON.parse(match[1]);
assert.ok(Array.isArray(shell)&&shell.length>0,'Service worker SHELL must be non-empty.');
for(const required of ['./v2-domain-core.js','./v2-evidence-core.js','./v2-relationship-core.js','./v2-scheduling-core.js','./v2-observability.js','./rinemi-logo.svg','./rinemi-logo-dark.svg','./rinemi-logo-mono.svg','./rinemi-mark.svg']){
  assert.ok(shell.includes(required),`Service worker SHELL must precache ${required}`);
}
assert.ok(shell.includes("./resources/manifest.json"),"The versioned resource manifest must be part of the installed shell.");
assert.ok(fs.existsSync("resources/manifest.json"),"The build-generated resource manifest must exist.");
for(const asset of ["./kanji-data.json","./kanji-components.json","./kanji-visual-structure.json","./kanji-radicals.json","./kanji-radical-map.json","./kanjivg-stroke-order-pack.json"]){
  assert.ok(!shell.includes(asset),"Managed content assets and optional packs must not be duplicated in the shell cache: "+asset);
}
const optionalPackPresent=fs.existsSync("kanjivg-stroke-order-pack.json");
const generatedManifest=JSON.parse(fs.readFileSync("resources/manifest.json","utf8"));
const strokeOrderPack=generatedManifest.packs.find(pack=>pack.id==="stroke-order");
if(optionalPackPresent){
  assert.ok(strokeOrderPack,"Generated optional stroke-order file must appear in the resource manifest.");
  assert.equal(strokeOrderPack.requiredForStartup,false,"Stroke order must never block first-use startup.");
  assert.deepEqual(strokeOrderPack.resources.map(resource=>resource.url),["./kanjivg-stroke-order-pack.json"]);
}else{
  assert.equal(strokeOrderPack,undefined,"An unavailable optional pack must not be advertised.");
}
assert.match(sw,/async function stageResourcePacks\(/,"Service-worker install must stage versioned content packs.");
assert.match(sw,/resourceResponseMatches\(/,"Every downloaded pack resource must be checked against its SHA-256 and byte size.");
assert.match(sw,/async function resourceSha256\(/,"The service worker must validate content-derived manifest and pack versions.");
assert.match(sw,/SW_RESOURCE_PACK_VERSION_MISMATCH/,"A resource manifest with a false pack version must fail closed.");
assert.match(sw,/SW_RESOURCE_MANIFEST_VERSION_MISMATCH/,"A resource manifest with a false manifest version must fail closed.");
assert.match(sw,/SW_RESOURCE_REQUIRED_FILE_MISSING/,"The initial offline resource set must be complete before activation.");
assert.match(sw,/async function activateStagedResourcePacks\(/,"Pack activation must be separate from download/staging.");
assert.match(sw,/await control\.put\(RESOURCE_ACTIVE_KEY/,"A new pack set must activate through one active-manifest pointer write.");
assert.match(sw,/async function resourcePackCacheFirst\(/,"Managed content requests must use their activated, versioned cache.");
assert.match(sw,/OPTIONAL_MANAGED_RESOURCE_FILES/,"The service worker must distinguish optional resources from required startup resources.");
assert.match(sw,/async function installOptionalResourcePack/,"The service worker must expose explicit user-initiated optional pack installation.");
assert.match(sw,/async function removeOptionalResourcePack/,"The service worker must support removing an optional pack.");
assert.match(sw,/readResourceBytesWithProgress/,"Optional pack downloads must expose byte progress.");
assert.match(sw,/KANJI5_RESOURCE_PACK_CANCEL/,"Optional pack downloads must be cancellable.");
assert.match(sw,/previousState.*packs/,"A matching installed optional pack must survive a service-worker app update.");
assert.match(sw,/OPTIONAL_PACK_CONTROLLERS/,"Optional download cancellation must be scoped to an active request.");
assert.match(sw,/pack.id!=='stroke-order'/,"Only the dedicated stroke-order pack may use the optional resource contract.");
assert.match(sw,/pack.requiredForStartup/,"Optional packs must be explicitly classified as non-startup resources.");
assert.match(sw,/OPTIONAL_MANAGED_RESOURCE_FILES.has\(fileName\)/,"Optional resource paths must be validated against a fixed allowlist.");
assert.match(sw,/stageResourcePacks\(\)/,"The candidate service worker must stage the manifest's required packs during install.");
assert.doesNotMatch(sw,/caches\.open\(DATA_CACHE\)\.then\(c=>c\.addAll/,"Do not mutate the prior active content cache while staging an update.");
const offlineFallbackLine=sw.split("\n").find(line=>line.includes("offline-content-unavailable"));
assert.ok(offlineFallbackLine,"Uncached API failure must have an explicit offline fallback response.");
assert.match(offlineFallbackLine,/status:503/,"Offline API failure must not masquerade as HTTP 200 success.");
assert.match(offlineFallbackLine,/X-Kanji5-Offline-Fallback/,"Offline API failure must retain its machine-readable marker.");
assert.doesNotMatch(offlineFallbackLine,/new Response\('\[\]'\s*,\s*\{status:200/,"Offline API failure must not return a successful empty list.");

const duplicates=shell.filter((item,index)=>shell.indexOf(item)!==index);
assert.deepEqual(duplicates,[],'Service worker SHELL contains duplicate entries.');

const missing=shell.filter(item=>{
  const relative=String(item).replace(/^\.\//,'');
  const target=relative?relative:'.';
  return !fs.existsSync(target);
});
assert.deepEqual(missing,[],'Every service worker SHELL entry must resolve to a repository file.');
console.log(`Kanji 5 service-worker shell manifest passed (${shell.length} assets).`);
