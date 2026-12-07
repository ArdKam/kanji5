import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

async function enterLearning(page){
  const todayHome=page.locator('.today-home');
  await expect(page.locator('.today-home, #root .learning-card').first()).toBeVisible({timeout:20000});
  if(await todayHome.isVisible()){
    await page.locator('.experience-nav .experience-tab').nth(0).click();
    await expect(todayHome).toBeHidden({timeout:15000});
  }
  await expect(page.locator('#root .learning-card')).toBeVisible({timeout:15000});
}

async function clean(page){
  await page.goto('/');
  await page.evaluate(()=>{
    for(const key of Object.keys(localStorage)) if(key.startsWith('kanji5-')) localStorage.removeItem(key);
    sessionStorage.clear();localStorage.setItem('kanji5-onboarding-v2','complete');
  });
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
}

for(const viewport of [
  {name:'mobile-360',width:360,height:800},
  {name:'mobile-375',width:375,height:812},
  {name:'mobile-390',width:390,height:844},
]){
  test(`visible controls preserve touch-target bounds at ${viewport.name}`,async({page})=>{
    await clean(page);
    await page.setViewportSize({width:viewport.width,height:viewport.height});
    await page.reload();
    await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
    const undersized=await page.locator('button:visible').evaluateAll(nodes=>nodes.map(node=>({
      text:(node.textContent||'').trim(),
      aria:node.getAttribute('aria-label')||'',
      minHeight:parseFloat(getComputedStyle(node).minHeight),
      rectHeight:node.getBoundingClientRect().height,
    })).filter(button=>button.minHeight<44 || button.rectHeight<44));
    expect(undersized,JSON.stringify(undersized)).toEqual([]);
  });
}

test('React presentation meets core keyboard, focus, motion and touch-target accessibility checks with current rendered controls', async ({page})=>{
  await clean(page);
  await expect(page.locator('.today-home')).toBeVisible({timeout:15000});

  const semantics=await page.evaluate(()=>({
    skipHref:document.querySelector('.skip-link')?.getAttribute('href'),
    progressRole:document.querySelector('.today-home-goal-track, .progress')?.getAttribute('role'),
    progressLabel:document.querySelector('.today-home-goal-track, .progress')?.getAttribute('aria-label'),
    navLabel:document.querySelector('.experience-nav')?.getAttribute('aria-label'),
    feedbackLive:document.querySelector('.feedback')?.getAttribute('aria-live'),
    feedbackTabIndex:document.querySelector('.feedback')?.getAttribute('tabindex'),
  }));
  expect(semantics.skipHref).toBe('#primary-content');
  expect(semantics.progressRole).toBe('progressbar');
  expect(semantics.progressLabel).toBeTruthy();
  expect(semantics.navLabel).toBe('مسیر یادگیری');

  const buttons=await page.locator('button:visible').evaluateAll(nodes=>nodes.map(node=>({
    text:(node.textContent||'').trim(),
    aria:node.getAttribute('aria-label')||'',
    classes:node.className,
    minHeight:parseFloat(getComputedStyle(node).minHeight),
  })));
  const undersized=buttons.filter(button=>button.minHeight<44);
  expect(undersized, JSON.stringify(undersized)).toEqual([]);

  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();

  await page.emulateMedia({reducedMotion:'reduce'});
  const motion=await page.evaluate(()=>({
    matches:matchMedia('(prefers-reduced-motion: reduce)').matches,
    progressTransition:getComputedStyle(document.querySelector('.today-home-goal-track > span, .progress > span')).transitionDuration
  }));
  expect(motion.matches).toBe(true);
  expect(parseFloat(motion.progressTransition)).toBeLessThanOrEqual(0.01);

  // Enter the study surface explicitly; Today remains the first landing surface.
  await enterLearning(page);
  // Establish the documented education precondition: active recall requires at least one seen kanji.
  const reveal=page.locator('#root .learning-card-front .button.primary.wide');
  await expect(reveal).toBeVisible();
  await reveal.click();
  await page.locator('#root .learning-card-back .rating.rating-good').click();
  await page.getByRole('button',{name:'تمرین',exact:true}).click();
  await expect(page.locator('#root .practice-home')).toBeVisible({timeout:5000});
  await page.getByRole('button',{name:'شروع تمرین',exact:true}).click();
  await expect(page.locator('#exercise')).toBeVisible({timeout:10000});
  await expect(page.locator('#exercise')).toHaveAttribute('tabindex','-1');
});

test('dictionary card uses stable tabs with one active content viewport', async ({page})=>{
  await clean(page);

  await page.getByRole('button',{name:'فرهنگ کانجی'}).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({timeout:10000});
  const tile=page.locator('.kanji-catalog-tile').first();
  await expect(tile).toBeVisible({timeout:10000});
  await tile.dispatchEvent('click');

  const dialog=page.locator('.dictionary-card-dialog:visible');
  await expect(dialog).toBeVisible();
  const dialogBounds=await dialog.boundingBox();
  expect(dialogBounds?.height ?? 0).toBeGreaterThan(400);
  const tabs=dialog.getByRole('tab');
  await expect(tabs).toHaveCount(5);
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(100);
  const mobileNav=dialog.locator('.dictionary-section-nav');
  const mobileMetrics=await mobileNav.evaluate((nav)=>({
    clientWidth:nav.clientWidth,
    scrollWidth:nav.scrollWidth,
    tabs:Array.from(nav.querySelectorAll('.dictionary-section-tab')).map((tab)=>{
      const r=tab.getBoundingClientRect();
      return {left:r.left,right:r.right,width:r.width};
    }),
  }));
  expect(mobileMetrics.scrollWidth).toBeLessThanOrEqual(mobileMetrics.clientWidth+1);
  const navBounds=await mobileNav.boundingBox();
  expect(navBounds).not.toBeNull();
  const navLeft=navBounds?.x ?? 0;
  const navRight=navLeft+(navBounds?.width ?? 0);
  for(const tab of mobileMetrics.tabs){
    expect(tab.width).toBeGreaterThanOrEqual(40);
    expect(tab.left).toBeGreaterThanOrEqual(navLeft-1);
    expect(tab.right).toBeLessThanOrEqual(navRight+1);
  }
  const overview=dialog.getByRole('tab',{name:'نمای کلی',exact:true});
  const structure=dialog.getByRole('tab',{name:'ساختار',exact:true});
  await expect(overview).toHaveAttribute('aria-selected','true');
  await expect(structure).toHaveAttribute('aria-selected','false');
  await expect(dialog.locator('.dictionary-tabpanel')).toHaveCount(1);

  const initialScroll=await dialog.evaluate((node)=>node.scrollTop);
  expect(initialScroll).toBe(0);

  await structure.click();
  await expect(structure).toHaveAttribute('aria-selected','true');
  await expect(overview).toHaveAttribute('aria-selected','false');
  const controls=await structure.getAttribute('aria-controls');
  expect(controls).toBeTruthy();
  await expect(dialog.locator('#'+controls)).toBeVisible();
  await expect(dialog.locator('.dictionary-tabpanel')).toHaveCount(1);

  const content=dialog.locator('.dictionary-card-content');
  await expect(content).toHaveCount(1);
  const structureScroll=await content.evaluate((node)=>node.scrollTop);
  expect(structureScroll).toBe(0);
  await structure.press('ArrowRight');
  await expect(overview).toHaveAttribute('aria-selected','true');
  await overview.press('ArrowLeft');
  await expect(structure).toHaveAttribute('aria-selected','true');
});

test('learning card reveal moves focus out of the aria-hidden face and emits no aria-hidden focus warning', async ({page})=>{
  const ariaWarnings=[];
  const runtimeDiagnostics=[];
  page.on('pageerror',error=>runtimeDiagnostics.push('PAGE_ERROR: '+String(error)));
  page.on('console',message=>{
    if(message.type()==='warning'&&message.text().includes('Blocked aria-hidden')) ariaWarnings.push(message.text());
    if(message.type()==='error') runtimeDiagnostics.push('CONSOLE_ERROR: '+message.text());
  });

  await clean(page);
  await enterLearning(page);

  const reveal=page.locator('#root .learning-card-front .button.primary.wide');
  try {
    await expect(reveal).toBeVisible({timeout:10000});
  } catch(error) {
    const state=await page.evaluate(()=>({
      rootHtml:document.getElementById('root')?.innerHTML?.slice(0,2400)||'',
      shell:!!document.querySelector('#root .app-shell'),
      learningCard:!!document.querySelector('#root .learning-card'),
      activeView:document.querySelector('#root [data-active-view]')?.getAttribute('data-active-view')||null
    }));
    throw new Error('Learning-card reveal control missing. diagnostics='+runtimeDiagnostics.join(' | ')+' state='+JSON.stringify(state)+' original='+String(error));
  }
  await reveal.focus();
  await expect(reveal).toBeFocused();

  await reveal.click();

  await expect(page.locator('#root .learning-card-back')).toHaveAttribute('aria-hidden','false');
  await expect.poll(async()=>page.evaluate(()=>{
    const active=document.activeElement;
    const front=document.querySelector('.learning-card-front');
    const back=document.querySelector('.learning-card-back');
    return {
      inFront:active instanceof Node&&front?.contains(active)===true,
      inBack:active instanceof Node&&back?.contains(active)===true,
    };
  })).toEqual({inFront:false,inBack:true});

  expect(ariaWarnings).toEqual([]);
});


test('learning-card back is a single answer surface without internal page navigation', async ({page})=>{
  await clean(page);
  await enterLearning(page);
  const card=page.locator('#root .learning-card');
  await card.locator('.learning-card-front .button.primary.wide').click();
  await expect(card.locator('.learning-answer-layout')).toBeVisible();
  await expect(card.locator('.learning-back-page, .learning-back-page-nav, .learning-back-pager-shell')).toHaveCount(0);
  await expect(card.locator('.learning-answer-dictionary-link')).toBeVisible();
  await expect(card.locator('.learning-back-footer .rating-grid .rating')).toHaveCount(4);
});

test('rating a revealed learning card clears focus before the back face is hidden', async ({page})=>{
  const ariaWarnings=[];
  page.on('console',message=>{
    if(message.type()==='warning'&&message.text().includes('Blocked aria-hidden')) ariaWarnings.push(message.text());
  });

  await clean(page);
  await enterLearning(page);
  const card=page.locator('#root .learning-card');
  await card.getByRole('button',{name:'نمایش معنی و خوانش‌ها'}).click();
  await expect(card).toHaveClass(/is-revealed/,{timeout:10000});
  await page.waitForTimeout(520);
  const rating=card.locator('.rating-grid button').nth(2);
  await expect(rating).toBeEnabled();
  await rating.focus();
  await expect(rating).toBeFocused();
  await rating.click();

  await expect.poll(async()=>page.evaluate(()=>{
    const active=document.activeElement;
    const back=document.querySelector('.learning-card-back');
    return active instanceof Node&&back?.contains(active)===true;
  })).toBe(false);
  expect(ariaWarnings).toEqual([]);
});

test('dictionary card restores stable tab semantics after opening', async ({page})=>{
  await clean(page);

  await page.getByRole('button',{name:'فرهنگ کانجی'}).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({timeout:10000});
  const tile=page.locator('.kanji-catalog-tile').first();
  await expect(tile).toBeVisible({timeout:10000});
  await tile.dispatchEvent('click');

  const dialog=page.locator('.dictionary-card-dialog:visible');
  await expect(dialog).toBeVisible();
  const dialogBounds=await dialog.boundingBox();
  expect(dialogBounds?.height ?? 0).toBeGreaterThan(400);
  const tabs=dialog.getByRole('tab');
  await expect(tabs).toHaveCount(5);
  const overview=dialog.getByRole('tab',{name:'نمای کلی',exact:true});
  const structure=dialog.getByRole('tab',{name:'ساختار',exact:true});
  await expect(overview).toHaveAttribute('aria-selected','true');
  await expect(structure).toHaveAttribute('aria-selected','false');
  await expect(dialog.locator('.dictionary-tabpanel')).toHaveCount(1);

  const initialScroll=await dialog.evaluate((node)=>node.scrollTop);
  expect(initialScroll).toBe(0);

  await structure.click();
  await expect(structure).toHaveAttribute('aria-selected','true');
  await expect(overview).toHaveAttribute('aria-selected','false');
  const controls=await structure.getAttribute('aria-controls');
  expect(controls).toBeTruthy();
  await expect(dialog.locator('#'+controls)).toBeVisible();
  await expect(dialog.locator('.dictionary-tabpanel')).toHaveCount(1);

  const content=dialog.locator('.dictionary-card-content');
  await expect(content).toHaveCount(1);
  const structureScroll=await content.evaluate((node)=>node.scrollTop);
  expect(structureScroll).toBe(0);
  await structure.press('ArrowRight');
  await expect(overview).toHaveAttribute('aria-selected','true');
  await overview.press('ArrowLeft');
  await expect(structure).toHaveAttribute('aria-selected','true');
});

test('Dictionary Writing tab retains interactive stroke-order playback',async({page})=>{
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg">
<g id="kvg:StrokePaths_05b66">
  <path id="kvg:05b66-s1" d="M10,10 L30,30"/>
  <path id="kvg:05b66-s2" d="M30,30 L50,10"/>
  <path id="kvg:05b66-s3" d="M50,10 L70,30"/>
</g>
</svg>`;
  await page.route("https://raw.githubusercontent.com/KanjiVG/kanjivg/422b5538595676da918c288a4230cb5e22a1ee7e/kanji/**.svg", async route => route.fulfill({status:200,contentType:"image/svg+xml",body:svg}));
  await page.addInitScript(()=>localStorage.setItem("kanji5-ui-language","en"));
  await clean(page);
  await page.locator(".experience-nav .experience-tab").nth(2).click();
  await expect(page.locator(".dictionary-page")).toBeVisible({timeout:10000});
  await page.locator(".dictionary-page-search input").fill("学");
  const tile=page.locator(".kanji-catalog-tile").filter({hasText:"学"});
  await expect(tile).toHaveCount(1);
  await tile.click();
  const dialog=page.locator(".dictionary-card-dialog:visible");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab",{name:"Writing",exact:true}).click();
  const panel=dialog.locator("#dictionary-section-panel-writing .stroke-order-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator("svg")).toBeVisible({timeout:15000});
  await expect(panel).toHaveAttribute("data-stroke-order-completed","0");
  await expect(panel.locator(".stroke-order-active")).toHaveCount(1);
  await expect(panel).toHaveAttribute("aria-labelledby","stroke-order-title");
  const controls=panel.locator(".stroke-order-controls");
  await expect(controls).toBeVisible();
  await expect(controls.locator("button")).toHaveCount(3);
  const playButton=controls.locator(".button.primary");
  await expect(playButton).toHaveText("Play");
  await expect(playButton).toHaveAttribute("aria-pressed","false");
  await playButton.click();
  await expect(panel).toHaveAttribute("data-stroke-order-playing","true");
  await expect(playButton).toHaveText("Pause");
  await expect.poll(async()=>panel.getAttribute("data-stroke-order-completed"),{timeout:2500}).toBe("1");
  await playButton.click();
  await expect(panel).toHaveAttribute("data-stroke-order-playing","false");
  await expect(panel).toHaveAttribute("data-stroke-order-completed","1");
  await playButton.click();
  await expect(panel).toHaveAttribute("data-stroke-order-playing","true");
  await expect.poll(async()=>panel.getAttribute("data-stroke-order-completed"),{timeout:3500}).toBe("3");
  await expect(panel).toHaveAttribute("data-stroke-order-playing","false");
});

test('dictionary search exposes a stable no-results state and selection dialog restores focus',async({page})=>{
  await clean(page);
  await page.getByRole('button',{name:'فرهنگ کانجی'}).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({timeout:10000});
  const search=page.locator('.dictionary-page-search input');
  await search.fill('zzzzzz-no-kanji');
  await expect(page.locator('.dictionary-empty[role="status"]')).toBeVisible();
  await expect(page.locator('.kanji-catalog-tile')).toHaveCount(0);
  await search.fill('学');
  const tile=page.locator('.kanji-catalog-tile').filter({hasText:'学'}).first();
  await expect(tile).toBeVisible({timeout:10000});
  await tile.focus();
  await tile.click();
  const dialog=page.locator('.dictionary-card-dialog:visible');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button',{name:'بستن',exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(tile).toBeFocused();
});


test('React presentation stays usable at the narrow 320px boundary without horizontal overflow',async({page})=>{
  await clean(page);
  await page.setViewportSize({width:320,height:800});
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
  const metrics=await page.evaluate(()=>({
    viewport:document.documentElement.clientWidth,
    contentWidth:document.querySelector('.app-shell')?.getBoundingClientRect().width??0,
    visibleBounds:Array.from(document.querySelectorAll("body *")).map(el=>{
      const r=el.getBoundingClientRect();
      const style=getComputedStyle(el);
      return {left:r.left,right:r.right,visibility:style.visibility};
    }).filter(item=>item.visibility!=="hidden" && (item.right>document.documentElement.clientWidth+1||item.left< -1)).slice(0,8),
  }));
  const maxVisibleRight=Math.max(...metrics.visibleBounds.map(item=>item.right),metrics.viewport);
  const minVisibleLeft=Math.min(...metrics.visibleBounds.map(item=>item.left),0);
  expect(maxVisibleRight).toBeLessThanOrEqual(metrics.viewport+1);
  expect(minVisibleLeft).toBeGreaterThanOrEqual(-1);
  expect(metrics.contentWidth).toBeLessThanOrEqual(metrics.viewport+1);
  await expect(page.locator('.experience-nav')).toBeVisible();
  await expect(page.getByRole('button',{name:'تمرین',exact:true})).toBeVisible();
});


test('dictionary search clear, detailed bounds, and persistent dismiss affordance remain stable',async({page})=>{
  await clean(page);
  await page.getByRole('button',{name:'فرهنگ کانجی'}).click();
  const pageRoot=page.locator('.dictionary-page');
  await expect(pageRoot).toBeVisible({timeout:10000});

  const search=pageRoot.locator('.dictionary-page-search input');
  await search.fill('学');
  const clear=pageRoot.getByRole('button',{name:'پاک کردن جست‌وجو',exact:true});
  await expect(clear).toBeVisible();
  await clear.click();
  await expect(search).toHaveValue('');
  await expect(pageRoot.locator('.kanji-catalog-tile')).toHaveCount(2136);

  const matrix=pageRoot.getByRole('button',{name:'نمای شبکه',exact:true});
  const detailed=pageRoot.getByRole('button',{name:'نمای جزئیات',exact:true});
  await expect(matrix).toHaveAttribute('aria-pressed','true');
  await expect(matrix).toBeVisible();
  await expect(detailed).toBeVisible();
  await expect(matrix.locator('.dictionary-view-icon svg')).toHaveCount(1);
  await expect(detailed.locator('.dictionary-view-icon svg')).toHaveCount(1);
  await expect(detailed).toHaveAttribute('aria-pressed','false');
  await detailed.click();
  await expect(matrix).toHaveAttribute('aria-pressed','false');
  await expect(detailed).toHaveAttribute('aria-pressed','true');
  await expect(pageRoot.locator('.kanji-catalog-grid')).toHaveClass(/is-detailed/);
  await expect(pageRoot.locator('.kanji-catalog-tile.is-detailed')).toHaveCount(160);
  await expect(pageRoot.getByRole('button',{name:'نمایش بیشتر',exact:true})).toBeVisible();
  await expect(pageRoot.getByText('۱۶۰ از ۲۱۳۶ نتیجه نمایش داده شده',{exact:true})).toBeVisible();
  await pageRoot.getByRole('button',{name:'نمایش بیشتر',exact:true}).click();
  await expect(pageRoot.locator('.kanji-catalog-tile.is-detailed')).toHaveCount(320);
  await expect(pageRoot.getByText('۳۲۰ از ۲۱۳۶ نتیجه نمایش داده شده',{exact:true})).toBeVisible();

  const tile=pageRoot.locator('.kanji-catalog-tile.is-detailed').first();
  await tile.click();
  const dialog=page.locator('.dictionary-card-dialog:visible');
  const close=dialog.getByRole('button',{name:'بستن',exact:true});
  await expect(close).toBeVisible();
  await page.waitForTimeout(4500);
  await expect(close).toBeVisible();
});

test('English dictionary presentation localizes card controls and uses the shared audio icon',async({page})=>{
  await clean(page);
  await page.addInitScript(()=>localStorage.setItem('kanji5-ui-language','en'));
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
  await page.locator('.experience-nav .experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({timeout:10000});
  const tile=page.locator('.kanji-catalog-tile').first();
  await expect(tile).toBeVisible({timeout:10000});
  await tile.click();
  const dialog=page.locator('.dictionary-card-dialog:visible');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.dictionary-section-nav')).toHaveAttribute('aria-label','Card options');
  await expect(dialog.getByRole('tab',{name:'Overview'})).toBeVisible();
  await expect(dialog.getByRole('tab',{name:'Structure'})).toBeVisible();
  await expect(dialog.getByRole('tab',{name:'Writing'})).toBeVisible();
  await expect(dialog.getByRole('tab',{name:'Words'})).toBeVisible();
  await expect(dialog.getByRole('tab',{name:'Mnemonic'})).toHaveCount(1);
  const dictionaryAudio = dialog.locator('.dictionary-audio-button');
  expect(await dictionaryAudio.count()).toBeGreaterThan(0);
  const firstDictionaryAudio = dictionaryAudio.first();
  if (await firstDictionaryAudio.isEnabled()) {
    await expect(firstDictionaryAudio).toHaveAttribute('aria-label',/Play kanji pronunciation/);
  } else {
    await expect(firstDictionaryAudio).toBeDisabled();
    await expect(firstDictionaryAudio).toHaveAttribute('aria-label','Audio is not available in this browser');
  }
  await expect(firstDictionaryAudio.locator('svg')).toHaveCount(1);
});


test('English shell does not retain Persian presentation labels',async({page})=>{
  await clean(page);
  await page.addInitScript(()=>localStorage.setItem('kanji5-ui-language','en'));
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
  await expect(page.locator('.header .eyebrow')).toHaveText('Smart learning');
  await expect(page.locator('.header h1')).toHaveText('Rinemi');
  await enterLearning(page);
  await expect(page.locator('.daily-summary')).toHaveAttribute('aria-label',"Today’s summary");
  await expect(page.locator('.header-menu-trigger')).toHaveAttribute('aria-label','More');
  await page.locator('.header-menu-trigger').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button',{name:'Close menu'})).toBeVisible();
});

test("Reading Lab keeps a deterministic catalog failure state and retry affordance",async()=>{
  const source=await fs.readFile("frontend/src/app/ReadingLabDialog.tsx","utf8");
  expect(source).toContain('const [catalogError, setCatalogError] = useState(false);');
  expect(source).toContain('setCatalogError(true);');
  expect(source).toContain('className="empty-state reading-lab-catalog-error"');
  expect(source).toContain('role={catalogError ? "alert" : "status"}');
  expect(source).toContain('onClick={() => { setAttempted(false); setCatalogError(false); }}');
});
test("Settings destructive confirmations move focus into the confirmation and keep Tab inside it",async({page})=>{
  await clean(page);
  await page.getByRole("button",{name:"بیشتر"}).click();
  await page.getByRole("button",{name:"تنظیمات"}).click();
  const settings=page.locator(".settings-dialog");
  await expect(settings).toBeVisible({timeout:10000});

  const numberInput=settings.locator('input[type="number"]').first();
  await numberInput.fill("6");
  const closeButton=settings.locator(".settings-save-actions .button.secondary");
  await closeButton.click();

  const discard=settings.locator(".settings-discard-dialog");
  await expect(discard).toBeVisible();
  const buttons=discard.getByRole("button");
  await expect(buttons).toHaveCount(2);
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(buttons.last()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(discard).toBeHidden();
  await expect(closeButton).toBeFocused();

  const reset=settings.locator(".settings-reset-trigger");
  await reset.click();
  const resetDialog=settings.locator(".settings-reset-confirmation");
  await expect(resetDialog).toBeVisible();
  const resetButtons=resetDialog.getByRole("button");
  await expect(resetButtons.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(resetDialog).toBeHidden();
  await expect(reset).toBeFocused();
});


test('More menu blocks background controls while modal is open and restores focus', async ({page})=>{
  await clean(page);
  await page.setViewportSize({width:390,height:844});
  const trigger=page.locator('.header-menu-trigger');
  await expect(trigger).toBeVisible();
  await trigger.click();

  const menu=page.locator('#header-tools-menu');
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute('aria-modal','true');
  await expect(page.locator('.experience-nav')).toHaveAttribute('inert','');
  await expect(page.locator('.experience-nav')).toBeHidden();
  await expect(page.locator('#primary-content')).toHaveAttribute('inert','');
  await expect(page.locator('.account-button')).toBeDisabled();
  await expect(menu.locator('button:not([disabled])').first()).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('extra-small UI type uses a 12px minimum', async ({page})=>{
  await clean(page);
  const token=await page.locator(':root').evaluate(element=>getComputedStyle(element).getPropertyValue('--text-xs').trim());
  expect(Number.parseFloat(token)).toBeGreaterThanOrEqual(12);
});


test('Practice startup failure provides a direct return to Learning', async ({page})=>{
  await clean(page);
  // A fresh profile has no seen cards. Let the real lazy-loaded education runtime
  // return started:false rather than mocking the frozen bridge object.
  await page.getByRole('button',{name:'تمرین',exact:true}).click();
  await expect(page.locator('#root .practice-home')).toBeVisible({timeout:5000});
  await page.locator('#root .practice-start-button').click();

  const error=page.locator('#root .app-error-banner');
  await expect(error).toBeVisible({timeout:10000});
  const returnToLearning=error.getByRole('button',{name:'یادگیری',exact:true});
  await expect(returnToLearning).toBeVisible();
  await returnToLearning.click();
  await expect(page.getByRole('button',{name:'یادگیری',exact:true})).toHaveAttribute('aria-current','page');
  await expect(page.locator('#root .app-error-banner')).toHaveCount(0);
});
