import {test,expect} from '@playwright/test';

async function installContentFixtures(page){
  await page.addInitScript(()=>{
    const originalFetch=window.fetch.bind(window);
    window.fetch=async(input,init)=>{
      const url=typeof input==='string'?input:input instanceof Request?input.url:'';
      if(url.includes('kanjiapi.dev/v1/words/')){
        const character=decodeURIComponent(url.split('/').pop()||'').trim()||'学';
        const word=character+'生';
        return new Response(JSON.stringify([{meanings:[{glosses:['student']}],variants:[{written:word,pronounced:'がくせい'}]}]),{status:200,headers:{'content-type':'application/json'}});
      }
      if(url.includes('api.tatoeba.org/v1/sentences')){
        const match=/[?&]q=([^&]+)/.exec(url);
        const character=match?decodeURIComponent(match[1]).trim():'学';
        const sentence='私は'+character+'を知っています。';
        return new Response(JSON.stringify({data:[{id:123456,text:sentence,owner:'fixture-author',license:'CC BY 2.0 FR',is_unapproved:false,translations:[[{id:123457,text:'I know this character.',lang:'eng',is_direct:true,is_unapproved:false,owner:'fixture-translator',license:'CC BY 2.0 FR'}]]}]}),{status:200,headers:{'content-type':'application/json'}});
      }
      return originalFetch(input,init);
    };
  });
}

async function clean(page){
  await installContentFixtures(page);
  await page.goto('/');
  await page.evaluate(()=>{
    for(const key of Object.keys(localStorage))if(key.startsWith('kanji5-'))localStorage.removeItem(key);
    sessionStorage.clear();
    localStorage.setItem("kanji5-onboarding-v2","complete");
  });
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kanji5-onboarding-v2", "complete");
    localStorage.setItem("kanji5-public-onboarding-v1", "seen");
    localStorage.setItem("kanji5-onboarding-complete", "complete");
    localStorage.removeItem("kanji5-onboarding-progress-v2");
  });
});

async function enterLearning(page){
  const todayHome=page.locator('.today-home');
  await expect(page.locator('.today-home, #root .learning-card').first()).toBeVisible({timeout:20000});
  if(await todayHome.isVisible()){
    await page.locator('.experience-nav .experience-tab').nth(0).click();
    await expect(todayHome).toBeHidden({timeout:15000});
  }
  await expect(page.locator('#root .learning-card')).toBeVisible({timeout:15000});
}

async function seedSeenCard(page){
  await enterLearning(page);
  const character=String(await page.locator('#root .learning-card .kanji-display').textContent()||'').trim();
  if(!character)throw new Error('Could not capture the character before advancing the reviewed card');
  await page.locator('#root .learning-card .button.wide').click();
  await expect(page.locator('#root .learning-card .rating-good')).toBeVisible({timeout:5000});
  await page.locator('#root .learning-card .rating-good').click();
  await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('kanji5-v1-reviews')||'[]').length),{timeout:10000}).toBeGreaterThan(0);
  await expect(page.locator('#root .learning-card')).toBeVisible({timeout:10000});
  return character;
}

async function startForcedMode(page,mode,character){
  if(!character)throw new Error('A previously reviewed character is required for a forced-mode fixture');
  await page.evaluate(async({character,mode})=>{
    const boundary=window.__KANJI5_V19_V2_BOUNDARY__;
    const ready=await boundary?.ensureEducationRuntime?.();
    if(!ready)throw new Error('Education runtime could not be initialized');
    const state=window.__KANJI5_STATE__,core=window.__KANJI5_EDU_CORE__;
    if(!state?.writeKnowledge||!core?.recordKnowledge)throw new Error('Education knowledge APIs are unavailable after runtime initialization');
    const target=state.readDeck?.().find(item=>item?.character===character);
    const seenIds=new Set(Object.keys(state.readAppState?.()?.cards||{}));
    if(!target||!seenIds.has(target.id))throw new Error('Forced-mode fixture target is not a previously reviewed card: '+character);
    const modes=core.getAvailableModes({...state.readSettings()},true);
    if(!modes.includes(mode))throw new Error('Requested test mode is unavailable: '+mode);
    const bridge=window.__KANJI5_EDU_BRIDGE__;
    if(!bridge?.start)throw new Error('Education bridge is unavailable');
    const originalStart=bridge.start.bind(bridge);
    window.__KANJI5_EDU_BRIDGE__=Object.freeze({
      ...bridge,
      start:async(...args)=>{
        // Seed the same previously reviewed character selected by the education runtime.
        // This keeps the production fresh-item guard intact while making mode selection deterministic.
        await import('./v1.6-session-feedback.js');
        const knowledge=core.recordKnowledge(state.readKnowledge(),character,'meaning',true);
        if(!state.writeKnowledge(knowledge))throw new Error('Could not seed prior core-recall evidence');
        const seeded=Number(state.readKnowledge()?.[character]?.meaning?.attempts)||0;
        if(seeded<1)throw new Error('Prior core-recall evidence was not persisted');
        // Install the production planner before setting its one-shot test override.
        await import('./v1.9-adaptive-planner.js');
        window.__KANJI5_V19_RECOVERY_NEXT_MODE__=mode;
        window.__KANJI5_V19_RECOVERY_NEXT_MODE_USED__=false;
        return originalStart(...args);
      }
    });
  },{character,mode});
  await page.getByRole('button',{name:'تمرین',exact:true}).click();
  await expect(page.locator('#root .practice-home')).toBeVisible({timeout:5000});
  await page.getByRole('button',{name:'شروع تمرین',exact:true}).click();
  try{
    await expect(page.locator('#root #exercise')).toBeVisible({timeout:12000});
  }catch(error){
    const diagnostic=await page.locator('#root .app-error-banner, #root .practice-home').allTextContents();
    const runtime=await page.evaluate(async()=>({
      target:window.__KANJI5_V19_RECOVERY_TARGET__||null,
      bridge:Boolean(window.__KANJI5_EDU_BRIDGE__?.start),
      exercise:(await window.__KANJI5_V19_V2_BOUNDARY__?.snapshot?.())?.exercise||null,
      session:window.__KANJI5_V16_SESSION_API__?.getSession?.()||null
    }));
    throw new Error(`Active Recall did not start in forced ${mode} mode. UI diagnostic: ${diagnostic.join(' | ')}. Runtime: ${JSON.stringify(runtime)}. Original: ${String(error)}`);
  }
  return character;
}

test('fresh Active Recall starts with core recall rather than higher-order content',async({page})=>{
  await clean(page);
  await seedSeenCard(page);
  await page.getByRole('button',{name:'تمرین',exact:true}).click();
  await expect(page.getByRole('button',{name:'شروع تمرین',exact:true})).toBeVisible({timeout:5000});
  await page.getByRole('button',{name:'شروع تمرین',exact:true}).click();
  await expect(page.locator('#root #exercise')).toBeVisible({timeout:15000});
  const mode=await page.evaluate(async()=>String((await window.__KANJI5_V19_V2_BOUNDARY__.snapshot()).exercise?.mode||''));
  expect(['meaning','reading']).toContain(mode);
});

test('unseen vocabulary is introduced before recall and wrong answers support recovery',async({page})=>{
  await clean(page);
  const character=await seedSeenCard(page);
  await startForcedMode(page,'vocabulary',character);
  const intro=await page.evaluate(async()=>await window.__KANJI5_V19_V2_BOUNDARY__.snapshot());
  expect(intro.exercise.mode).toBe('vocabulary');
  expect(intro.exercise.contentStage).toBe('introduction');
  expect(intro.exercise.stimulus.kind).toBe('vocabulary-intro');
  await expect(page.locator('#root .content-intro-stimulus')).toBeVisible();
  await expect(page.locator('#root .active-recall-intro-hint')).toBeVisible();
  await expect(page.getByRole('button',{name:'تمرین بعدی',exact:true})).toBeVisible();
  const introContentId=intro.exercise.contentId;
  const readiness=await page.evaluate(async(contentId)=>{
    const module=await import('./v1.9-content-evidence.js');
    const store=module.createContentEvidenceStore({
      readComponents:()=>window.__KANJI5_STATE__.readComponents(),
      writeComponents:value=>window.__KANJI5_STATE__.writeComponents(value),
    });
    return store.readiness('vocabulary',contentId);
  },introContentId);
  expect(readiness).toBe('introduced');
  await page.evaluate(async({character,contentId})=>{
    await window.__KANJI5_EDU_BRIDGE__.start({character,mode:'vocabulary',contentId});
  },{character,contentId:introContentId});
  await expect(page.locator('#root #exercise')).toBeVisible({timeout:10000});
  await expect.poll(async()=>page.evaluate(async()=>String((await window.__KANJI5_V19_V2_BOUNDARY__.snapshot()).exercise?.contentStage||'')),{timeout:10000}).toBe('guided');
  await expect(page.locator('#root .active-recall-choice-grid')).toBeVisible();
  const guided=await page.evaluate(async()=>await window.__KANJI5_V19_V2_BOUNDARY__.snapshot());
  expect(guided.exercise.contentStage).toBe('guided');
  expect(guided.exercise.modality).toBe('cued-kanji-completion');
  await expect(page.locator('#root .active-recall-task-modality')).toHaveText('کامل‌کردن واژه با سرنخ');
  expect(guided.exercise.contentId).toBe(introContentId);
  const choiceData=await page.evaluate(async()=>{
    const snapshot=await window.__KANJI5_V19_V2_BOUNDARY__.snapshot();
    return {target:String(snapshot.exercise?.character||''),choices:Array.from(document.querySelectorAll('#root #exercise .active-recall-choice')).map(node=>String(node.textContent||'').replace(/[1-4]/g,'').trim())};
  });
  const wrong=choiceData.choices.find(value=>value&&value!==choiceData.target);
  expect(wrong).toBeTruthy();
  await page.locator('#root #exercise .active-recall-choice').filter({hasText:wrong}).click();
  await expect(page.locator('#root #exercise')).toHaveClass(/exercise-result-wrong/);
  await expect(page.locator('#root .active-recall-answer').filter({hasText:wrong})).toBeVisible();
  await expect(page.locator('#root .exercise-correct-answer')).toBeVisible();
  await expect(page.locator('#root .active-recall-feedback-actions')).toBeVisible();
  const beforeRetry=await page.evaluate(async()=>String((await window.__KANJI5_V19_V2_BOUNDARY__.snapshot()).exercise?.contentId||''));
  await page.getByRole('button',{name:'تکرار همین مهارت',exact:true}).click();
  await expect.poll(async()=>page.evaluate(async()=>String((await window.__KANJI5_V19_V2_BOUNDARY__.snapshot()).exercise?.contentId||'')),{timeout:10000}).toBe(beforeRetry);
  await expect(page.locator('#root .active-recall-choice-grid')).toBeVisible({timeout:10000});
});

test('unseen context is introduced as content exposure, not a recall failure',async({page})=>{
  await clean(page);
  const character=await seedSeenCard(page);
  await startForcedMode(page,'context',character);
  const snapshot=await page.evaluate(async()=>await window.__KANJI5_V19_V2_BOUNDARY__.snapshot());
  expect(snapshot.exercise.mode).toBe('context');
  expect(snapshot.exercise.contentStage).toBe('introduction');
  expect(snapshot.exercise.modality).toBe('content-exposure');
  await expect(page.locator('#root .active-recall-task-modality')).toHaveText('مرور محتوای جدید');
  expect(snapshot.exercise.stimulus.kind).toBe('context-intro');
  await expect(page.locator('#root .content-intro-stimulus')).toBeVisible();
  await expect(page.locator('#root .active-recall-feedback')).toHaveCount(0);
});