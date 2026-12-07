const BUILD_ID='__KANJI5_BUILD_ID__';
const CACHE='kanji5-shell-v'+BUILD_ID;
const API_CACHE='kanji5-api-v15';
const SHELL=["./","./index.html","./frame-guard.js","./startup-shell.css","./app-bootstrap.js","./legacy-loader.js","./theme-bootstrap.js","./v2-storage-core.js","./v2-observability.js","./react-entry.js","./manifest.webmanifest","./icon.svg","./icon-192.svg","./icon-512.svg","./rinemi-logo.svg","./rinemi-logo-dark.svg","./rinemi-logo-mono.svg","./rinemi-mark.svg","./v1.3-p0.js","./v1.4-education-migration.js","./v1.4-education-core.js","./v1.5-state.js","./v1.5-recall-core.js","./v1.5-p0.js","./v1.5-network.js","./v1.5-education-ui.js","./v1.5-education-sync-core.js","./v1.5-fsrs-sync-core.js","./v1.5-sync-core.js","./v1.6-session.js","./v1.6-session-core.js","./v1.6-session-feedback.js","./v1.6-session-analytics.js","./v1.6-skill-profile.js","./v1.6-sync-core.js","./v1.6-session-ui.js","./v1.8-production-core.js","./v1.8-vocabulary-core.js","./v1.8-context-core.js","./v2-domain-core.js","./v2-evidence-core.js","./v2-relationship-core.js","./v2-scheduling-core.js","./v2-vocabulary-core.js","./v1.9-outcome-core.js","./v1.9-curriculum-policy.js","./v1.9-learner-model-core.js","./v1.9-learner-model.js","./v1.9-adaptive-planner-core.js","./v1.9-adaptive-planner.js","./v1.9-recovery-core.js","./v1.9-recovery.js","./v1.9-learning-evaluation-core.js","./v1.9-learning-evaluation.js","./v1.9-data-quality-core.js","./v1.9-data-integrity-core.js","./v1.9-content-evidence.js","./v1.9-reading-track-core.js","./v1.9-reading-track-curriculum.js","./v1.9-learner-content-core.js","./v1.9-v2-contract-core.js","./v1.9-v2-boundary.js","./v2-custom-study-core.js","./review-runtime.js","./react-dist/kanji5-react.js","./react-dist/kanji5-react.css","./vendor/ts-fsrs-5.4.1.mjs","./v1.2-enhancements.js","./v1.2-runtime-fixes.js","./supabase-config.js","./supabase-sync.js","./account-fallback.js","./resources/manifest.json"];
const API_ORIGIN='https://kanjiapi.dev';
const TATOEBA_ORIGIN='https://api.tatoeba.org';
const KANJIVG_ORIGIN='https://raw.githubusercontent.com';
const KANJIVG_PATH='/KanjiVG/kanjivg/422b5538595676da918c288a4230cb5e22a1ee7e/kanji/';
const API_TTL_MS=7*24*60*60*1000;
const API_MAX_ENTRIES=250;
const API_INFLIGHT=new Map();
const RESOURCE_MANIFEST_URL='./resources/manifest.json';
const RESOURCE_CONTROL_CACHE='kanji5-resource-control-v1';
const RESOURCE_STAGE_CACHE_PREFIX='kanji5-resource-stage-';
const RESOURCE_PACK_CACHE_PREFIX='kanji5-resource-pack-';
const RESOURCE_ACTIVE_KEY=new URL('./__kanji5_resource_active_state__',self.location.href).href;
const RESOURCE_STAGE_KEY=new URL('./__kanji5_resource_stage_state__',self.location.href).href;
const REQUIRED_MANAGED_RESOURCE_FILES=new Set(['kanji-data.json','kanji-components.json','kanji-visual-structure.json','kanji-radicals.json','kanji-radical-map.json']);
const OPTIONAL_MANAGED_RESOURCE_FILES=new Set(['kanjivg-stroke-order-pack.json']);
const MANAGED_RESOURCE_FILES=new Set([...REQUIRED_MANAGED_RESOURCE_FILES,...OPTIONAL_MANAGED_RESOURCE_FILES]);
const OPTIONAL_PACK_CONTROLLERS=new Map();
const VERIFIED_RESOURCE_KEYS=new Set();
function verifiedResourceKey(resource){return resource.cacheName+'|'+resource.url+'|'+resource.sha256}

function resourcePackCacheName(pack){return RESOURCE_PACK_CACHE_PREFIX+pack.id+'-'+pack.version}
function resourceStageCacheName(){return RESOURCE_STAGE_CACHE_PREFIX+BUILD_ID}
function absoluteResourceUrl(resource){
  const url=new URL(resource.url,self.location.href);
  const scopePath=new URL('./',self.location.href).pathname;
  if(url.origin!==self.location.origin||!url.pathname.startsWith(scopePath)||url.search||url.hash){
    throw new Error('SW_RESOURCE_URL_OUT_OF_SCOPE:'+String(resource.url));
  }
  return url;
}
async function resourceSha256(value){
  const bytes=new TextEncoder().encode(String(value));
  const digest=await self.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),item=>item.toString(16).padStart(2,'0')).join('');
}
async function validateResourceManifest(manifest){
  if(!manifest||typeof manifest!=='object'||manifest.schemaVersion!==1||!Array.isArray(manifest.packs)||!manifest.packs.length){
    throw new Error('SW_RESOURCE_MANIFEST_INVALID');
  }
  if(!/^[a-f0-9]{64}$/.test(String(manifest.manifestVersion||'')))throw new Error('SW_RESOURCE_MANIFEST_VERSION_INVALID');
  if(typeof manifest.appVersion!=='string'||!manifest.appVersion.trim())throw new Error('SW_RESOURCE_APP_VERSION_MISSING');
  if(manifest.dataset?.id!=='kanji-joyo'||Number(manifest.dataset?.count)!==2136)throw new Error('SW_RESOURCE_DATASET_INVALID');
  const ids=new Set(),urls=new Set(),requiredUrls=new Set();
  for(const pack of manifest.packs){
    if(!pack||typeof pack!=='object'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(String(pack.id||''))||ids.has(pack.id)){
      throw new Error('SW_RESOURCE_PACK_ID_INVALID');
    }
    ids.add(pack.id);
    if(!/^[a-f0-9]{64}$/.test(String(pack.version||''))||typeof pack.requiredForStartup!=='boolean'||!Array.isArray(pack.resources)||!pack.resources.length){
      throw new Error('SW_RESOURCE_PACK_METADATA_INVALID:'+pack.id);
    }
    for(const resource of pack.resources){
      const relative=String(resource?.url||'');
      if(!relative.startsWith('./')||relative.includes('..')||relative.includes('?')||relative.includes('#')||
        !MANAGED_RESOURCE_FILES.has(relative.slice(2))||
        !/^[a-f0-9]{64}$/.test(String(resource?.sha256||''))||
        !Number.isSafeInteger(resource?.sizeBytes)||resource.sizeBytes<=0||resource.sizeBytes>20*1024*1024||
        resource.contentType!=='application/json'){
        throw new Error('SW_RESOURCE_ENTRY_INVALID:'+pack.id);
      }
      const url=absoluteResourceUrl(resource).href;
      if(urls.has(url))throw new Error('SW_RESOURCE_DUPLICATE_URL:'+resource.url);
      const fileName=relative.slice(2);
      if(OPTIONAL_MANAGED_RESOURCE_FILES.has(fileName)&&
        (pack.id!=='stroke-order'||pack.requiredForStartup||pack.resources.length!==1)){
        throw new Error('SW_RESOURCE_OPTIONAL_PACK_CONTRACT_INVALID:'+pack.id);
      }
      urls.add(url);
      if(pack.requiredForStartup)requiredUrls.add(url);
    }
  }
  if(!manifest.packs.some(pack=>pack.id==='core-kanji'&&pack.requiredForStartup)){
    throw new Error('SW_RESOURCE_CORE_KANJI_PACK_MISSING');
  }
  for(const file of REQUIRED_MANAGED_RESOURCE_FILES){
    const expected=new URL('./'+file,self.location.href).href;
    if(!urls.has(expected))throw new Error('SW_RESOURCE_REQUIRED_FILE_MISSING:'+file);
    if(!requiredUrls.has(expected))throw new Error('SW_RESOURCE_FILE_NOT_REQUIRED_FOR_OFFLINE:'+file);
  }
  for(const file of OPTIONAL_MANAGED_RESOURCE_FILES){
    const expected=new URL('./'+file,self.location.href).href;
    if(requiredUrls.has(expected))throw new Error('SW_RESOURCE_OPTIONAL_FILE_MARKED_REQUIRED:'+file);
  }
  for(const pack of manifest.packs){
    const versionInput=pack.resources.map(resource=>({
      url:resource.url,
      sizeBytes:resource.sizeBytes,
      sha256:resource.sha256,
      contentType:resource.contentType,
    }));
    if(await resourceSha256(JSON.stringify(versionInput))!==pack.version){
      throw new Error('SW_RESOURCE_PACK_VERSION_MISMATCH:'+pack.id);
    }
  }
  const manifestCore={
    schemaVersion:manifest.schemaVersion,
    appVersion:manifest.appVersion,
    dataset:manifest.dataset,
    packs:manifest.packs,
  };
  if(await resourceSha256(JSON.stringify(manifestCore))!==manifest.manifestVersion){
    throw new Error('SW_RESOURCE_MANIFEST_VERSION_MISMATCH');
  }
  return manifest;
}
async function resourceResponseMatches(response,resource){
  if(!response||!response.ok)return false;
  const bytes=await response.clone().arrayBuffer();
  if(bytes.byteLength!==resource.sizeBytes)return false;
  if(!self.crypto?.subtle)throw new Error('SW_RESOURCE_CRYPTO_UNAVAILABLE');
  const digest=await self.crypto.subtle.digest('SHA-256',bytes);
  const hash=Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,'0')).join('');
  return hash===resource.sha256;
}
async function stageResourcePacks(){
  const response=await fetch(RESOURCE_MANIFEST_URL,{cache:'no-store'});
  if(!response.ok)throw new Error('SW_RESOURCE_MANIFEST_FETCH_FAILED:'+response.status);
  const manifest=await validateResourceManifest(await response.clone().json());
  const state={schemaVersion:1,manifestVersion:manifest.manifestVersion,appVersion:manifest.appVersion,dataset:manifest.dataset||null,packs:[],resources:[]};
  for(const pack of manifest.packs.filter(item=>item.requiredForStartup)){
    const cacheName=resourcePackCacheName(pack);
    const cache=await caches.open(cacheName);
    for(const resource of pack.resources){
      const url=absoluteResourceUrl(resource);
      const cached=await cache.match(url.href,{ignoreSearch:true});
      if(cached&&await resourceResponseMatches(cached,resource)){
        // Content-addressed packs are reused across app releases when unchanged.
      }else{
        if(cached)await cache.delete(url.href);
        const fresh=await fetch(url.href,{cache:'no-store'});
        if(!await resourceResponseMatches(fresh,resource)){
          throw new Error('SW_RESOURCE_INTEGRITY_FAILURE:'+resource.url);
        }
        await cache.put(url.href,fresh.clone());
      }
      state.resources.push({url:resource.url,sizeBytes:resource.sizeBytes,sha256:resource.sha256,contentType:resource.contentType,cacheName});
    }
    state.packs.push({id:pack.id,version:pack.version,cacheName,resourceCount:pack.resources.length});
  }
  // Preserve previously installed optional packs across app/service-worker
  // upgrades only when the new manifest still publishes the exact same pack version.
  const previousState=await readActiveResourceState();
  for(const previousPack of previousState?.packs||[]){
    if(state.packs.some(pack=>pack.id===previousPack.id))continue;
    const manifestPack=manifest.packs.find(pack=>
      pack.id===previousPack.id&&!pack.requiredForStartup&&pack.version===previousPack.version
    );
    if(!manifestPack)continue;
    const cacheName=resourcePackCacheName(manifestPack);
    const cache=await caches.open(cacheName);
    let valid=true;
    const preserved=[];
    for(const resource of manifestPack.resources){
      const cached=await cache.match(absoluteResourceUrl(resource).href,{ignoreSearch:true});
      if(!cached||!await resourceResponseMatches(cached,resource)){valid=false;break;}
      preserved.push({url:resource.url,sizeBytes:resource.sizeBytes,sha256:resource.sha256,contentType:resource.contentType,cacheName});
    }
    if(!valid)continue;
    state.resources.push(...preserved);
    state.packs.push({id:manifestPack.id,version:manifestPack.version,cacheName,resourceCount:manifestPack.resources.length});
  }
  if(!state.packs.length||!state.resources.some(resource=>resource.url.endsWith('/kanji-data.json'))){
    throw new Error('SW_RESOURCE_REQUIRED_PACKS_INCOMPLETE');
  }
  const stage=await caches.open(resourceStageCacheName());
  await stage.put(RESOURCE_STAGE_KEY,new Response(JSON.stringify(state),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}}));
}
async function readStagedResourceState(){
  const stage=await caches.open(resourceStageCacheName());
  const response=await stage.match(RESOURCE_STAGE_KEY);
  return response?response.json():null;
}
async function activateStagedResourcePacks(){
  const state=await readStagedResourceState();
  if(!state||state.schemaVersion!==1||!Array.isArray(state.resources)||!Array.isArray(state.packs)||!state.resources.length){
    throw new Error('SW_RESOURCE_STAGED_STATE_MISSING');
  }
  // Re-verify the complete staged set before the single active-pointer write.
  // Until that write succeeds, the previous release's resource pointer remains intact.
  for(const resource of state.resources){
    const cache=await caches.open(resource.cacheName);
    const response=await cache.match(absoluteResourceUrl(resource).href,{ignoreSearch:true});
    if(!response||!await resourceResponseMatches(response,resource)){
      throw new Error('SW_RESOURCE_STAGED_RESOURCE_INVALID:'+resource.url);
    }
    VERIFIED_RESOURCE_KEYS.add(verifiedResourceKey(resource));
  }
  const control=await caches.open(RESOURCE_CONTROL_CACHE);
  await control.put(RESOURCE_ACTIVE_KEY,new Response(JSON.stringify(state),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'} }));
  return state;
}
async function readActiveResourceState(){
  const control=await caches.open(RESOURCE_CONTROL_CACHE);
  const response=await control.match(RESOURCE_ACTIVE_KEY);
  if(!response)return null;
  try{return await response.json()}catch(_){return null}
}
async function resourcePackCacheFirst(request){
  const state=await readActiveResourceState();
  const requestUrl=new URL(request.url);
  const resource=state?.resources?.find(item=>absoluteResourceUrl(item).pathname===requestUrl.pathname);
  if(!resource)return new Response(JSON.stringify({error:'resource-not-in-active-manifest'}),{status:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Kanji5-Resource-Unavailable':'1'}});
  const cache=await caches.open(resource.cacheName);
  const key=absoluteResourceUrl(resource).href;
  const cached=await cache.match(key,{ignoreSearch:true});
  if(cached){
    const verificationKey=verifiedResourceKey(resource);
    if(VERIFIED_RESOURCE_KEYS.has(verificationKey)||await resourceResponseMatches(cached,resource)){
      VERIFIED_RESOURCE_KEYS.add(verificationKey);
      return cached;
    }
    await cache.delete(key);
  }
  try{
    const fresh=await fetch(request);
    if(!await resourceResponseMatches(fresh,resource)){
      return new Response(JSON.stringify({error:'resource-integrity-failure'}),{status:502,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Kanji5-Resource-Integrity-Failure':'1'}});
    }
    await cache.put(key,fresh.clone());
    VERIFIED_RESOURCE_KEYS.add(verifiedResourceKey(resource));
    return fresh;
  }catch(_){
    return new Response(JSON.stringify({error:'resource-unavailable-offline'}),{status:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Kanji5-Resource-Unavailable':'1'}});
  }
}

function postResourcePackEvent(port,payload){
  try{port?.postMessage({type:'KANJI5_RESOURCE_PACK_EVENT',...payload})}catch(_){}
}
async function getValidatedResourceManifest(signal){
  const response=await fetch(RESOURCE_MANIFEST_URL,{cache:'no-store',signal});
  if(!response.ok)throw new Error('SW_RESOURCE_MANIFEST_FETCH_FAILED:'+response.status);
  return validateResourceManifest(await response.clone().json());
}
function findOptionalResourcePack(manifest,packId){
  const pack=manifest.packs.find(item=>item.id===String(packId||''));
  if(!pack||pack.requiredForStartup)return null;
  if(pack.id!=='stroke-order'||pack.resources.length!==1||
    pack.resources[0].url!=='./kanjivg-stroke-order-pack.json'){
    throw new Error('SW_RESOURCE_OPTIONAL_PACK_UNSUPPORTED:'+String(packId));
  }
  return pack;
}
async function optionalResourcePackStatus(packId){
  const manifest=await getValidatedResourceManifest();
  const pack=findOptionalResourcePack(manifest,packId);
  if(!pack)return{available:false,installed:false,packId:String(packId||'')};
  const active=await readActiveResourceState();
  const activePack=active?.packs?.find(item=>item.id===pack.id&&item.version===pack.version);
  let installed=Boolean(activePack);
  if(installed){
    const cache=await caches.open(activePack.cacheName);
    for(const resource of pack.resources){
      const cached=await cache.match(absoluteResourceUrl(resource).href,{ignoreSearch:true});
      if(!cached||!await resourceResponseMatches(cached,resource)){installed=false;break;}
    }
  }
  return{
    available:true,
    installed,
    packId:pack.id,
    version:pack.version,
    sizeBytes:pack.resources.reduce((sum,resource)=>sum+resource.sizeBytes,0),
    resourceCount:pack.resources.length
  };
}
async function readResourceBytesWithProgress(response,resource,port,signal){
  if(!response.body?.getReader){
    const bytes=await response.arrayBuffer();
    postResourcePackEvent(port,{stage:'download',loadedBytes:bytes.byteLength,totalBytes:resource.sizeBytes,packId:'stroke-order'});
    return new Response(bytes,{status:response.status,statusText:response.statusText,headers:response.headers});
  }
  const reader=response.body.getReader();
  const chunks=[];
  let loadedBytes=0;
  while(true){
    if(signal?.aborted){
      try{await reader.cancel()}catch(_){}
      throw new DOMException('The operation was aborted.','AbortError');
    }
    const result=await reader.read();
    if(result.done)break;
    if(result.value){
      chunks.push(result.value);
      loadedBytes+=result.value.byteLength;
      postResourcePackEvent(port,{stage:'download',loadedBytes,totalBytes:resource.sizeBytes,packId:'stroke-order'});
    }
  }
  const bytes=new Uint8Array(loadedBytes);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  return new Response(bytes,{status:response.status,statusText:response.statusText,headers:response.headers});
}
async function installOptionalResourcePack(packId,requestId,port){
  const id=String(requestId||'');
  if(!id)throw new Error('SW_RESOURCE_PACK_REQUEST_ID_REQUIRED');
  if(OPTIONAL_PACK_CONTROLLERS.has(id))throw new Error('SW_RESOURCE_PACK_REQUEST_DUPLICATE');
  const controller=new AbortController();
  OPTIONAL_PACK_CONTROLLERS.set(id,controller);
  let cacheName='';
  let previousState=null;
  try{
    postResourcePackEvent(port,{stage:'starting',packId:String(packId||'')});
    const manifest=await getValidatedResourceManifest(controller.signal);
    const pack=findOptionalResourcePack(manifest,packId);
    if(!pack)throw new Error('SW_RESOURCE_OPTIONAL_PACK_NOT_AVAILABLE:'+String(packId));
    previousState=await readActiveResourceState();
    if(!previousState||!Array.isArray(previousState.resources)||!Array.isArray(previousState.packs)){
      throw new Error('SW_RESOURCE_ACTIVE_STATE_MISSING');
    }
    const existing=previousState.packs.find(item=>item.id===pack.id&&item.version===pack.version);
    if(existing){
      const status=await optionalResourcePackStatus(pack.id);
      if(status.installed){
        postResourcePackEvent(port,{stage:'ready',status:'installed',...status});
        return status;
      }
    }
    cacheName=resourcePackCacheName(pack);
    const cache=await caches.open(cacheName);
    const newResources=[];
    for(const resource of pack.resources){
      if(controller.signal.aborted)throw new DOMException('The operation was aborted.','AbortError');
      const url=absoluteResourceUrl(resource);
      const cached=await cache.match(url.href,{ignoreSearch:true});
      if(cached&&await resourceResponseMatches(cached,resource)){
        newResources.push({url:resource.url,sizeBytes:resource.sizeBytes,sha256:resource.sha256,contentType:resource.contentType,cacheName});
        postResourcePackEvent(port,{stage:'verify',loadedBytes:resource.sizeBytes,totalBytes:resource.sizeBytes,packId:pack.id});
        continue;
      }
      if(cached)await cache.delete(url.href);
      postResourcePackEvent(port,{stage:'download-started',loadedBytes:0,totalBytes:resource.sizeBytes,packId:pack.id});
      const fresh=await fetch(url.href,{cache:'no-store',signal:controller.signal});
      if(!fresh.ok)throw new Error('SW_RESOURCE_OPTIONAL_DOWNLOAD_FAILED:'+fresh.status);
      const complete=await readResourceBytesWithProgress(fresh,resource,port,controller.signal);
      postResourcePackEvent(port,{stage:'verifying',loadedBytes:resource.sizeBytes,totalBytes:resource.sizeBytes,packId:pack.id});
      if(!await resourceResponseMatches(complete,resource)){
        throw new Error('SW_RESOURCE_INTEGRITY_FAILURE:'+resource.url);
      }
      await cache.put(url.href,complete.clone());
      VERIFIED_RESOURCE_KEYS.add(verifiedResourceKey({...resource,cacheName}));
      newResources.push({url:resource.url,sizeBytes:resource.sizeBytes,sha256:resource.sha256,contentType:resource.contentType,cacheName});
    }
    if(controller.signal.aborted)throw new DOMException('The operation was aborted.','AbortError');
    const nextState={
      ...previousState,
      schemaVersion:1,
      manifestVersion:manifest.manifestVersion,
      appVersion:manifest.appVersion,
      dataset:manifest.dataset||previousState.dataset||null,
      packs:[
        ...previousState.packs.filter(item=>item.id!==pack.id),
        {id:pack.id,version:pack.version,cacheName,resourceCount:pack.resources.length}
      ],
      resources:[
        ...previousState.resources.filter(item=>!pack.resources.some(resource=>resource.url===item.url)),
        ...newResources
      ]
    };
    // A single active-pointer write is the commit point. Previous content remains
    // authoritative until the complete replacement has passed integrity checks.
    const control=await caches.open(RESOURCE_CONTROL_CACHE);
    await control.put(RESOURCE_ACTIVE_KEY,new Response(JSON.stringify(nextState),{
      headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}
    }));
    const keep=new Set(nextState.packs.map(item=>item.cacheName));
    for(const previousPack of previousState.packs){
      if(previousPack.cacheName&&!keep.has(previousPack.cacheName)){
        await caches.delete(previousPack.cacheName);
      }
    }
    const status=await optionalResourcePackStatus(pack.id);
    postResourcePackEvent(port,{stage:'ready',status:'installed',...status});
    return status;
  }catch(error){
    const cancelled=controller.signal.aborted||error?.name==='AbortError';
    const quotaExceeded=error?.name==='QuotaExceededError'||/quota|storage.{0,12}full/i.test(String(error?.message||''));
    postResourcePackEvent(port,{
      stage:cancelled?'cancelled':'error',
      status:cancelled?'cancelled':'error',
      packId:String(packId||''),
      error:cancelled?null:quotaExceeded?'STROKE_ORDER_INSUFFICIENT_STORAGE':String(error?.message||'SW_RESOURCE_PACK_INSTALL_FAILED')
    });
    throw error;
  }finally{
    OPTIONAL_PACK_CONTROLLERS.delete(id);
  }
}
async function removeOptionalResourcePack(packId,port){
  const manifest=await getValidatedResourceManifest();
  const pack=findOptionalResourcePack(manifest,packId);
  if(!pack)throw new Error('SW_RESOURCE_OPTIONAL_PACK_NOT_AVAILABLE:'+String(packId));
  const active=await readActiveResourceState();
  if(!active||!Array.isArray(active.packs)||!Array.isArray(active.resources)){
    throw new Error('SW_RESOURCE_ACTIVE_STATE_MISSING');
  }
  const activePack=active.packs.find(item=>item.id===pack.id);
  if(!activePack){
    postResourcePackEvent(port,{stage:'removed',status:'not-installed',packId:pack.id});
    return{removed:false,packId:pack.id};
  }
  const urls=new Set(pack.resources.map(resource=>resource.url));
  const nextState={
    ...active,
    packs:active.packs.filter(item=>item.id!==pack.id),
    resources:active.resources.filter(item=>!urls.has(item.url))
  };
  const control=await caches.open(RESOURCE_CONTROL_CACHE);
  await control.put(RESOURCE_ACTIVE_KEY,new Response(JSON.stringify(nextState),{
    headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}
  }));
  await caches.delete(activePack.cacheName);
  for(const resource of pack.resources)VERIFIED_RESOURCE_KEYS.delete(verifiedResourceKey({...resource,cacheName:activePack.cacheName}));
  postResourcePackEvent(port,{stage:'removed',status:'removed',packId:pack.id});
  return{removed:true,packId:pack.id};
}
self.addEventListener('message',event=>{
  const data=event.data||{};
  if(data.type==='KANJI5_RESOURCE_PACK_CANCEL'){
    const controller=OPTIONAL_PACK_CONTROLLERS.get(String(data.requestId||''));
    controller?.abort();
    return;
  }
  const port=event.ports?.[0];
  if(!port)return;
  if(data.type==='KANJI5_RESOURCE_PACK_STATUS'){
    event.waitUntil((async()=>{
      try{
        const status=await optionalResourcePackStatus(data.packId);
        postResourcePackEvent(port,{stage:'status',...status});
      }catch(error){
        postResourcePackEvent(port,{stage:'error',status:'error',packId:data.packId,error:String(error?.message||'SW_RESOURCE_PACK_STATUS_FAILED')});
      }
    })());
    return;
  }
  if(data.type==='KANJI5_RESOURCE_PACK_INSTALL'){
    event.waitUntil(installOptionalResourcePack(data.packId,data.requestId,port).catch(()=>{}));
    return;
  }
  if(data.type==='KANJI5_RESOURCE_PACK_REMOVE'){
    event.waitUntil(removeOptionalResourcePack(data.packId,port).catch(error=>{
      postResourcePackEvent(port,{stage:'error',status:'error',packId:data.packId,error:String(error?.message||'SW_RESOURCE_PACK_REMOVE_FAILED')});
    }));
  }
});
async function precacheReactManifest(cache){
  const manifestUrl='./react-dist/manifest.json';
  const response=await fetch(manifestUrl,{cache:'no-store'});
  if(!response.ok)throw new Error('SW_REACT_MANIFEST_UNAVAILABLE:'+response.status);
  const manifest=await response.clone().json();
  if(!manifest||typeof manifest!=='object'||Array.isArray(manifest)||!Object.keys(manifest).length){
    throw new Error('SW_REACT_MANIFEST_INVALID');
  }
  const entries=Object.values(manifest);
  const mainEntry=entries.find(entry=>entry?.file==='kanji5-react.js');
  if(!mainEntry)throw new Error('SW_REACT_ENTRY_MISSING_FROM_MANIFEST');
  // The root stylesheet is linked directly by index.html in this build, so
  // do not assume Vite attaches it to this JavaScript entry's `css` array.
  // Require the stable CSS URL explicitly below; cache.addAll then proves it is
  // present in the candidate release before the worker can install.

  // Cache the manifest itself and every referenced static/dynamic dependency.
  // Any failure rejects installation so an incomplete new release cannot replace
  // the currently active worker and its compatible asset graph.
  await cache.put(manifestUrl,response);
  const urls=new Set();
  const visited=new Set();
  const isOptionalLazyReactEntry=key=>String(key).endsWith('VocabularyLibrary.tsx');
  const visit=key=>{
    if(isOptionalLazyReactEntry(key)||visited.has(key))return;
    visited.add(key);
    const entry=manifest[key];
    if(!entry)throw new Error('SW_REACT_DEPENDENCY_MISSING_FROM_MANIFEST:'+key);
    for(const value of [entry.file,...(entry.css||[]),...(entry.assets||[])]){
      if(typeof value==='string'&&value)urls.add('./react-dist/'+value.replace(/^\.\//,''));
    }
    for(const dependency of [...(entry.imports||[]),...(entry.dynamicImports||[])])visit(dependency);
  };
  for(const key of Object.keys(manifest))if(!isOptionalLazyReactEntry(key))visit(key);
  if(!urls.has('./react-dist/kanji5-react.js')){
    throw new Error('SW_REACT_ENTRY_ASSET_MISSING_FROM_MANIFEST');
  }
  urls.add('./react-dist/kanji5-react.css');
  await cache.addAll([...urls]);
}
self.addEventListener('install',e=>e.waitUntil(Promise.all([
  caches.open(CACHE).then(async c=>{await c.addAll(SHELL);await precacheReactManifest(c)}),
  stageResourcePacks(),
  caches.open(API_CACHE)
])));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const state=await activateStagedResourcePacks();
  const keep=new Set([CACHE,API_CACHE,RESOURCE_CONTROL_CACHE,...state.packs.map(pack=>pack.cacheName)]);
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('kanji5-')&&!keep.has(key)).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
async function cacheFirst(req,name,fallback=req){const c=await caches.open(name),hit=await c.match(fallback,{ignoreSearch:true});if(hit)return hit;try{const r=await fetch(req);if(r.ok)await c.put(req,r.clone());return r}catch(_){return(await c.match(fallback,{ignoreSearch:false}))||Response.error()}}
async function staleWhileRevalidate(req,name,fallback=req){const c=await caches.open(name),hit=await c.match(fallback||req);const update=fetch(req).then(r=>{if(r.ok)c.put(req,r.clone()).catch(()=>{});return r}).catch(()=>null);if(hit){void update;return hit}const fresh=await update;return fresh||Response.error()}
async function cacheApiResponse(cache,req,response){if(!response||response.type==='opaque'||!response.ok)return;try{const body=await response.clone().blob();const headers=new Headers(response.headers);headers.set('X-Kanji5-Cache-Time',String(Date.now()));await cache.put(req,new Response(body,{status:response.status,statusText:response.statusText,headers}))}catch(_){}}
async function evictApiCache(cache){const keys=await cache.keys();if(keys.length<=API_MAX_ENTRIES)return;const ranked=[];for(const key of keys){const hit=await cache.match(key);ranked.push({key,stamp:Number(hit?.headers.get('X-Kanji5-Cache-Time')||0)})}ranked.sort((a,b)=>a.stamp-b.stamp);for(const item of ranked.slice(0,Math.max(0,ranked.length-API_MAX_ENTRIES)))await cache.delete(item.key)}
function isLowValueVocabularyExample(word){const value=String(word||'').trim();if(!value)return true;const chars=[...value];if(chars.length<2)return true;const numerals='一二三四五六七八九十百千万';const counters='人個本枚台冊匹杯歳回日月年時分円階';return chars.length>=2&&chars.slice(0,-1).every(ch=>numerals.includes(ch))&&counters.includes(chars[chars.length-1])}
async function filterVocabularyResponse(req,response){if(!req.url.startsWith(`${API_ORIGIN}/v1/words/`)||!response?.ok)return response;try{const payload=await response.clone().json();if(!Array.isArray(payload))return response;let changed=false;const filtered=payload.map(entry=>{const variants=Array.isArray(entry?.variants)?entry.variants.filter(variant=>!isLowValueVocabularyExample(variant?.written)):[];if(variants.length!==(entry?.variants||[]).length)changed=true;return {...entry,variants}}).filter(entry=>entry.variants.length);if(!changed)return response;return new Response(JSON.stringify(filtered),{status:response.status,statusText:response.statusText,headers:response.headers})}catch(_){return response}}
async function apiCacheFirst(req){
  const c=await caches.open(API_CACHE);
  // Keep expired entries until a successful replacement exists, so offline users
  // retain usable data after a transient network/server failure.
  const hit=await c.match(req);
  if(hit){
    const stamp=Number(hit.headers.get('X-Kanji5-Cache-Time')||0);
    if(stamp&&Date.now()-stamp<=API_TTL_MS){void evictApiCache(c);return hit}
  }
  const key=req.url,pending=API_INFLIGHT.get(key);
  if(pending)return(await pending).clone();
  const request=(async()=>{
    try{
      const raw=await fetch(req);
      if(!raw.ok){if(hit&&raw.status>=500)return hit;return raw;}
      const response=await filterVocabularyResponse(req,raw);
      await cacheApiResponse(c,req,response);
      void evictApiCache(c);
      return response;
    }catch(_){
      if(hit)return hit;
      return new Response(JSON.stringify({error:'offline-content-unavailable'}),{status:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Kanji5-Offline-Fallback':'1'}});
    }
  })();
  API_INFLIGHT.set(key,request);
  try{return(await request).clone()}finally{if(API_INFLIGHT.get(key)===request)API_INFLIGHT.delete(key)}
}
async function dynamicSameOrigin(req){try{return await fetch(req)}catch(_){return Response.error()}}
async function networkFirst(req,name,fallback,timeoutMs=3500){
  const c=await caches.open(name);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const r=await fetch(req,{signal:controller.signal});
    if(r.ok)await c.put(req,r.clone());
    return r;
  }catch(_){
    const cached=await c.match(req,{ignoreSearch:false});
    const fallbackUrl=fallback?new URL(fallback,self.location.href).href:null;
    return cached||(fallbackUrl?await c.match(fallbackUrl,{ignoreSearch:true}):null)||Response.error();
  }finally{clearTimeout(timer)}
}
self.addEventListener('fetch',e=>{
  const request=e.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(request.mode==='navigate'){
    e.respondWith(networkFirst(request,CACHE,'./index.html'));
    return;
  }
  if(url.origin===self.location.origin&&[...MANAGED_RESOURCE_FILES].some(name=>url.pathname.endsWith('/'+name))){
    e.respondWith(resourcePackCacheFirst(request));
    return;
  }
  if(url.origin===API_ORIGIN&&url.pathname.startsWith('/v1/words/')){
    e.respondWith(apiCacheFirst(request));
    return;
  }
  if(url.origin===TATOEBA_ORIGIN&&url.pathname.startsWith('/v1/sentences')){
    e.respondWith(apiCacheFirst(request));
    return;
  }
  if(url.origin===KANJIVG_ORIGIN&&url.pathname.startsWith(KANJIVG_PATH)&&url.pathname.toLowerCase().endsWith('.svg')){
    e.respondWith(apiCacheFirst(request));
    return;
  }
  if(url.origin===self.location.origin){
    e.respondWith(cacheFirst(request,CACHE));
    return;
  }
  e.respondWith(dynamicSameOrigin(request));
});
