import {test,expect} from '@playwright/test';

async function clean(page){
  page.on('pageerror',error=>console.error(`[E2E_PAGEERROR] ${error?.stack||error}`));
  page.on('console',message=>{if(message.type()==='error')console.error(`[E2E_CONSOLE_ERROR] ${message.text()}`)});
  await page.goto('/');
  await page.evaluate(()=>{for(const key of Object.keys(localStorage))if(key.startsWith('kanji5-'))localStorage.removeItem(key);sessionStorage.clear();localStorage.setItem('kanji5-onboarding-v2','complete')});
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
}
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
  await page.locator('#root .learning-card .button.wide').click();
  await expect(page.locator('#root .learning-card .rating-good')).toBeVisible({timeout:5000});
  await page.locator('#root .learning-card .rating-good').click();
  await expect(page.locator('#root .learning-card')).toBeVisible({timeout:10000});
}


test('first-open onboarding runs as a dedicated resumable entry flow',async({page})=>{
  await page.goto('/');
  const onboarding=page.locator('[data-testid="onboarding-flow"]');
  await expect(onboarding).toBeVisible({timeout:15000});
  await expect(page.locator('#root .app-shell')).toHaveCount(0);
  await expect(onboarding).toContainText('به Rinemi خوش آمدی');
  await expect(onboarding.getByRole('button',{name:'تنظیم جلسهٔ اول',exact:true})).toBeVisible();
  await onboarding.getByRole('button',{name:'تنظیم جلسهٔ اول',exact:true}).click();
  await expect(onboarding).toContainText('هر کانجی را چطور یاد می‌گیری؟');
  await expect(onboarding).toContainText('معنی و خوانش را یک‌جا می‌بینی.');
  await onboarding.getByRole('button',{name:'ادامه',exact:true}).click();
  await expect(onboarding.getByRole('heading',{name:'از کجا شروع کنیم؟'})).toBeVisible();
  await onboarding.getByRole('button',{name:/از ابتدا/}).click();
  await onboarding.getByRole('button',{name:'ادامه',exact:true}).click();
  await expect(onboarding.getByRole('heading',{name:'روزانه چند کانجی جدید؟'})).toBeVisible();
  await onboarding.getByRole('button',{name:'ادامه',exact:true}).click();
  await expect(onboarding.getByRole('heading',{name:'حساب اختیاری است'})).toBeVisible();
  await onboarding.getByRole('button',{name:'ادامه به‌عنوان مهمان',exact:true}).click();
  await expect(onboarding).toHaveCount(0);
  await expect(page.locator('#root .learning-card')).toBeVisible({timeout:15000});
  await expect.poll(async()=>page.evaluate(()=>localStorage.getItem('kanji5-onboarding-v2'))).toBe('complete');
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({timeout:15000});
  await expect(page.locator('.today-home')).toBeVisible({timeout:15000});
  await expect(page.locator('[data-testid="onboarding-flow"]')).toHaveCount(0);
});
test('React is the sole default presentation renderer',async({page})=>{
  await clean(page);
  await expect(page.locator('.today-home')).toBeVisible({timeout:10000});
  await enterLearning(page);
  await expect(page.locator('#root .daily-summary')).toBeVisible({timeout:10000});
  await expect(page.locator('#root .learning-card-front .badge').filter({hasText:'جدید'})).toBeVisible({timeout:10000});
  await expect(page.locator('#root .learning-card-front .hint')).toHaveCount(0);
  await expect(page.locator('#v2App')).toHaveCount(0);
  await expect(page.locator('.wrap, #app, #loading')).toHaveCount(0);
  await expect.poll(async()=>page.evaluate(()=>Boolean(window.__KANJI5_V19_V2_BOUNDARY__))).toBe(true);
  await expect(page.locator('#root .experience-nav')).toBeVisible();
});

test('React learning and review actions stay behind the authoritative boundary',async({page})=>{
  await clean(page);
  await enterLearning(page);
  const kanji=page.locator('#root .kanji-display');
  await expect(kanji).toHaveText(/\S/);
  await page.getByRole('button',{name:/نمایش (پاسخ|اطلاعات کانجی|معنی و خوانش‌ها)/}).dispatchEvent('click');
  await expect(page.locator('.rating-grid')).toBeVisible({timeout:10000});
  await page.getByRole('button',{name:'خوب'}).dispatchEvent('click');
  await expect(kanji).toHaveText(/\S/,{timeout:10000});
});

test('React exercise path can start and expose a boundary-backed exercise',async({page})=>{
  test.setTimeout(40000);
  await clean(page);
  await seedSeenCard(page);
  await page.getByRole('button',{name:'تمرین',exact:true}).click();
  await expect(page.locator('#root .practice-home')).toBeVisible({timeout:5000});
  await page.getByRole('button',{name:'شروع تمرین',exact:true}).click();
  await expect(page.locator('#root #exercise')).toBeVisible({timeout:20000});
  await expect.poll(async()=>page.evaluate(async()=>Boolean((await window.__KANJI5_V19_V2_BOUNDARY__?.snapshot?.())?.exercise))).toBe(true);
});

test('React presentation can switch language from More Menu and keep Settings focused',async({page})=>{
  await clean(page);
  await expect(page.locator('html')).toHaveAttribute('lang','fa');
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');

  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  const menu=page.locator('#header-tools-menu');
  await expect(menu).toHaveClass(/open/);
  await expect(menu.getByRole('button',{name:'English',exact:true})).toHaveAttribute('aria-pressed','false');
  await menu.getByRole('button',{name:'English',exact:true}).click();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('html')).toHaveAttribute('dir','ltr');
  await expect(menu.getByRole('button',{name:'English',exact:true})).toHaveAttribute('aria-pressed','true');

  await menu.getByRole('button',{name:'Settings',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.settings-language-switcher')).toHaveCount(0);
  await expect(dialog).not.toContainText('Theme');
  await expect(dialog).toContainText('Learning');
  await expect(dialog).toContainText('Review scheduling');
  await expect(dialog).toContainText('Data & backup');
  await dialog.locator('.dialog-close').click();

  await page.getByRole('button',{name:'More',exact:true}).click();
  await expect(page.locator('#header-tools-menu')).toHaveClass(/open/);
  await page.locator('#header-tools-menu').getByRole('button',{name:'فارسی',exact:true}).click();
  await expect(page.locator('html')).toHaveAttribute('lang','fa');
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang','fa');
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
});

test('English learning rating buttons use a stable hardest-to-easiest order',async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem('kanji5-ui-language','en');localStorage.setItem('kanji5-onboarding-v2','complete')});
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
  await enterLearning(page);
  await page.getByRole('button',{name:'Reveal meaning & readings',exact:true}).click();
  await expect(page.locator('.rating-grid')).toBeVisible({timeout:10000});
  const ratingOrder = await page.locator('.rating-grid .rating').evaluateAll(buttons =>
    buttons.map(button => ['again','hard','good','easy'].find(rating => button.classList.contains(`rating-${rating}`)) || null)
  );
  expect(ratingOrder).toEqual(['again','hard','good','easy']);
});

test('empty session progress indicator is absent before a session starts',async({page})=>{
  await clean(page);
  await expect(page.locator('.session-progress')).toHaveCount(0);
});

test('custom study starts a filtered JLPT/new-card session',async({page})=>{
  await clean(page);
  await page.getByRole('button',{name:'تمرین',exact:true}).click();
  const practiceHome=page.locator('.practice-home');
  await expect(practiceHome).toBeVisible({timeout:10000});
  const advanced=practiceHome.locator('.practice-advanced');
  await expect(advanced).toBeVisible();
  await advanced.locator('summary').click();
  const panel=advanced.locator('.practice-custom-panel');
  await expect(panel).toBeVisible();
  await panel.locator('select').first().selectOption('N5');
  await panel.getByRole('button',{name:'فقط جدیدها',exact:true}).click();
  await panel.getByRole('button',{name:'شروع مطالعه',exact:true}).click();
  await expect(page.locator('#root .learning-card')).toBeVisible({timeout:10000});
  const selection=await page.evaluate(async()=>{
    const boundary=window.__KANJI5_V19_V2_BOUNDARY__;
    const snapshot=await boundary?.snapshot?.();
    const catalog=await boundary?.listKanji?.();
    const character=snapshot?.learning?.character||'';
    const item=(catalog?.results||[]).find(row=>row.character===character);
    return {character,jlpt:item?.jlpt||null};
  });
  if(!selection.character) throw new Error('Custom study did not produce a learning card');
  expect(selection.jlpt).toBe('N5');
  await expect(page.locator('.experience-nav .experience-tab').nth(0)).toHaveClass(/active/);
});

test('Kanji dictionary searches, filters, sorts and opens a non-rating Kanji card',async({page})=>{
  await clean(page);
  await page.locator('.experience-nav .experience-tab').nth(2).click();
  const pageRoot=page.locator('.dictionary-page');
  await expect(pageRoot).toBeVisible();
  await expect(pageRoot.locator('.mastery-map-summary')).toHaveCount(0);
  await expect(pageRoot.locator('.kanji-catalog-tile').first()).toHaveAttribute('data-mastery-state');
  await expect(pageRoot.locator('.kanji-catalog-tile')).toHaveCount(2136,{timeout:10000});
  const n5=pageRoot.getByRole('button',{name:'N5',exact:true});
  await n5.click();
  await expect(n5).toHaveAttribute('aria-pressed','true');
  await expect.poll(async()=>pageRoot.locator('.kanji-catalog-tile').evaluateAll(nodes=>nodes.length>0&&nodes.every(node=>node.getAttribute('data-jlpt')==='N5'))).toBe(true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route("https://raw.githubusercontent.com/KanjiVG/kanjivg/422b5538595676da918c288a4230cb5e22a1ee7e/kanji/**.svg", async route => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><g id="kvg:StrokePaths_05b66"><path id="kvg:05b66-s1" d="M10,10 L30,30"/><path id="kvg:05b66-s2" d="M30,30 L50,10"/><path id="kvg:05b66-s3" d="M50,10 L70,30"/></g></svg>`;
    await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
  });
  const sort=pageRoot.locator('.dictionary-sort select');
  await sort.selectOption('mastery-desc');
  await expect(sort).toHaveValue('mastery-desc');
  await pageRoot.getByRole('button',{name:'همه',exact:true}).click();
  const search=pageRoot.getByRole('textbox',{name:'کانجی، خوانش یا معنی را جست‌وجو کن'});
  await search.fill('学');
  const tile=pageRoot.locator('.kanji-catalog-tile').filter({hasText:'学'}).first();
  await expect(tile).toBeVisible({timeout:10000});
  await expect(tile).toHaveAttribute('data-jlpt','N5');
  await search.fill('');
  const tileAfterClear=pageRoot.locator('.kanji-catalog-tile').filter({hasText:'学'}).first();
  await expect(tileAfterClear).toBeVisible({timeout:10000});
  await expect.poll(async()=>pageRoot.locator('.kanji-catalog-tile').count(),{timeout:10000}).toBeGreaterThan(1);
  await tileAfterClear.click();
  const card=page.getByRole('dialog');
  await expect(card).toBeVisible();
  await expect(card.locator('.dictionary-card-character')).toHaveCount(0);
  await card.getByRole('tab',{name:'نوشتن',exact:true}).click();
  const stroke = card.locator('#dictionary-section-panel-writing .stroke-order-panel');
  await expect(stroke).toBeVisible({timeout:10000});
  await expect(stroke.locator('svg')).toBeVisible();
  await expect(stroke).toHaveAttribute('data-stroke-order-completed', '0');
  await expect(stroke.locator('.stroke-order-active')).toHaveCount(1);
  await expect.poll(async()=>stroke.locator('.stroke-order-active').getAttribute('d'), {timeout:2000}).toBe('M10,10 L30,30');
  const strokeControls = card.locator('#dictionary-section-panel-writing .stroke-order-controls');
  await expect(strokeControls).toBeVisible();
  await expect(strokeControls.locator('button')).toHaveCount(3);
  const strokePlayButton = strokeControls.locator('.button.primary');
  await expect(strokePlayButton).toHaveText('پخش');
  await expect(stroke).toHaveAttribute('data-stroke-order-playing','false');
  await strokePlayButton.click();
  await expect(stroke).toHaveAttribute('data-stroke-order-playing','true');
  await expect(strokePlayButton).toHaveAttribute('aria-pressed','true');
  await expect.poll(async()=>stroke.getAttribute('data-stroke-order-completed'), {timeout:2500}).toBe('1');
  await expect.poll(async()=>stroke.getAttribute('data-stroke-order-completed'), {timeout:3500}).toBe('3');
  await expect(stroke).toHaveAttribute('data-stroke-order-playing','false');
  await strokePlayButton.click();
  await expect(stroke).toHaveAttribute('data-stroke-order-playing','true');
  await strokePlayButton.click();
  await expect(stroke).toHaveAttribute('data-stroke-order-playing','false');
  await card.getByRole('tab',{name:'نمای کلی',exact:true}).click();
  await expect(card.locator('.dictionary-card-section').first()).toContainText('study');
  await expect(card).toContainText('N5');
  await expect(card).toContainText('تسلط');
  await expect(card).toHaveAttribute('aria-labelledby','dictionary-card-title');
  await expect(card.locator('#dictionary-card-title')).toHaveText(/\S/);
  await expect.poll(async()=>card.locator('.dictionary-audio-button').count()).toBeGreaterThanOrEqual(1);
  const currentCharacter=await card.locator('#dictionary-card-title').textContent();
  const cardShell=card.locator('.dictionary-card');
  await search.fill('');
  await expect.poll(async()=>pageRoot.locator('.kanji-catalog-tile').count(),{timeout:10000}).toBeGreaterThan(1);
  const navNext=card.locator('.dictionary-card-nav-next');
  await expect(navNext).toBeEnabled();
  const box=await cardShell.boundingBox();
  if(!box)throw new Error('Dictionary card bounds unavailable');
  const swipeY=box.y+box.height/2;
  const pointerId=4901;
  await cardShell.dispatchEvent('pointerdown',{pointerType:'touch',pointerId,isPrimary:true,button:0,buttons:1,clientX:box.x+box.width*0.25,clientY:swipeY});
  await cardShell.dispatchEvent('pointermove',{pointerType:'touch',pointerId,isPrimary:true,button:0,buttons:1,clientX:box.x+box.width*0.72,clientY:swipeY});
  await cardShell.dispatchEvent('pointerup',{pointerType:'touch',pointerId,isPrimary:true,button:0,buttons:0,clientX:box.x+box.width*0.88,clientY:swipeY});
  await expect(card.locator('#dictionary-card-title')).not.toHaveText(currentCharacter||'');
  await expect(card.locator('.dictionary-card')).toHaveClass(/is-navigation-next/);
  const nextBox=await card.locator('.dictionary-card').boundingBox();
  if(!nextBox)throw new Error('Dictionary card bounds unavailable after swipe');
  const swipeBackY=nextBox.y+nextBox.height/2;
  const pointerIdBack=4902;
  const shell=card.locator('.dictionary-card');
  await shell.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:pointerIdBack,isPrimary:true,button:0,buttons:1,clientX:nextBox.x+nextBox.width*0.72,clientY:swipeBackY});
  await shell.dispatchEvent('pointermove',{pointerType:'touch',pointerId:pointerIdBack,isPrimary:true,button:0,buttons:1,clientX:nextBox.x+nextBox.width*0.25,clientY:swipeBackY});
  await shell.dispatchEvent('pointerup',{pointerType:'touch',pointerId:pointerIdBack,isPrimary:true,button:0,buttons:0,clientX:nextBox.x+nextBox.width*0.12,clientY:swipeBackY});
  await expect(card.locator('#dictionary-card-title')).toHaveText(currentCharacter||'');
  await expect(card.locator('.dictionary-card')).toHaveClass(/is-navigation-previous/);
  await expect(cardShell).toHaveCSS('touch-action','pan-y');

  // Exercise the same gesture path with native browser mouse pointer events as well.
  const mouseStartBox=await cardShell.boundingBox();
  if(!mouseStartBox)throw new Error('Dictionary card bounds unavailable for desktop drag');
  const mouseY=mouseStartBox.y+mouseStartBox.height*0.55;
  await page.mouse.move(mouseStartBox.x+mouseStartBox.width*0.28,mouseY);
  await page.mouse.down();
  await page.mouse.move(mouseStartBox.x+mouseStartBox.width*0.78,mouseY,{steps:8});
  await page.mouse.up();
  await expect(card.locator('#dictionary-card-title')).not.toHaveText(currentCharacter||'');
  await expect(card.locator('.dictionary-card')).toHaveClass(/is-navigation-next/);
  const mouseNext=await card.locator('#dictionary-card-title').textContent();
  const mouseBackBox=await cardShell.boundingBox();
  if(!mouseBackBox)throw new Error('Dictionary card bounds unavailable for reverse desktop drag');
  const mouseBackY=mouseBackBox.y+mouseBackBox.height*0.55;
  await page.mouse.move(mouseBackBox.x+mouseBackBox.width*0.78,mouseBackY);
  await page.mouse.down();
  await page.mouse.move(mouseBackBox.x+mouseBackBox.width*0.28,mouseBackY,{steps:8});
  await page.mouse.up();
  await expect(card.locator('#dictionary-card-title')).toHaveText(currentCharacter||'');
  await expect(card.locator('.dictionary-card')).toHaveClass(/is-navigation-previous/);
  await expect(card.getByRole('tab',{name:'ساختار',exact:true})).toHaveAttribute('aria-selected','false');
  await expect(card.locator('.component-breakdown')).toHaveCount(0);
  await expect(card.locator('.component-learning-path')).toHaveCount(0);
  await card.getByRole('tab',{name:'ساختار',exact:true}).click();
  await expect(card.getByRole('tab',{name:'ساختار',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(card.locator('.component-breakdown')).toBeVisible({timeout:5000});
  await expect(card.locator('.component-learning-path')).toBeVisible({timeout:5000});
  await expect.poll(async()=>card.locator('.component-learning-path-node.depth-0').count(),{timeout:5000}).toBeGreaterThan(0);
  await expect.poll(async()=>card.locator('.component-learning-path-node.depth-1').count(),{timeout:5000}).toBeGreaterThan(0);
  await expect(card.locator('.component-learning-path-node.depth-0 .component-learning-path-kanji').first()).toBeVisible();
  await expect(card).not.toContainText('کارت کانجی');
  await expect(card.locator('.examples')).toHaveCount(0);
  await expect(card.locator('.rating-grid')).toHaveCount(0);
  await card.getByRole('button',{name:'بستن',exact:true}).click();
  await expect(card).toBeHidden();
});

test('Dictionary active-filter feedback and card controls remain clear and touch-safe',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('kanji5-ui-language','en'));
  await clean(page);
  await page.locator('.experience-nav .experience-tab').nth(2).click();
  const pageRoot=page.locator('.dictionary-page');
  await expect(pageRoot).toBeVisible();

  const search=pageRoot.locator('.dictionary-page-search input');
  await search.fill('学');
  await expect(pageRoot.locator('.dictionary-active-filters')).toContainText('Search: 学');
  await pageRoot.getByRole('button',{name:'Remove search'}).click();
  await expect(pageRoot.locator('.dictionary-active-filters')).toHaveCount(0);

  await pageRoot.locator('.dictionary-level-filter').getByRole('button',{name:'N5',exact:true}).click();
  await expect(pageRoot.locator('.dictionary-active-filters')).toContainText('Level: N5');
  await pageRoot.getByRole('button',{name:'Clear all',exact:true}).click();
  await expect(pageRoot.locator('.dictionary-active-filters')).toHaveCount(0);

  await page.setViewportSize({width:1440,height:960});
  const tile=pageRoot.locator('.kanji-catalog-tile').first();
  await expect(tile).toBeVisible();
  await tile.click();
  const dialog=page.locator('.dictionary-card-dialog:visible');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('tab')).toHaveCount(5);
  await dialog.getByRole('tab',{name:'Writing',exact:true}).click();
  await expect(dialog.locator('#stroke-order-title')).toHaveText('Stroke order');
  await dialog.getByRole('tab',{name:'Overview',exact:true}).click();
  const desktopDialogHeight=await dialog.evaluate(element=>element.getBoundingClientRect().height);
  expect(desktopDialogHeight).toBeLessThanOrEqual(700);
  await page.setViewportSize({width:390,height:844});

  const geometry=await dialog.evaluate(element=>{
    const header=element.querySelector('.dictionary-card-header');
    const navButtons=Array.from(header?.querySelectorAll('.dictionary-card-nav')??[]);
    const closeButton=header?.querySelector('.dialog-close');
    const hero=element.querySelector('.dictionary-overview-hero');
    const meaning=element.querySelector('.dictionary-overview-meaning');
    const bounds=node=>{
      if(!(node instanceof HTMLElement))return null;
      const rect=node.getBoundingClientRect();
      return {width:rect.width,height:rect.height};
    };
    return {
      navButtons:navButtons.map(bounds),
      closeButton:bounds(closeButton),
      heroBorder:hero?getComputedStyle(hero).borderTopWidth:null,
      meaningBorder:meaning?getComputedStyle(meaning).borderTopWidth:null,
      horizontalOverflow:element.scrollWidth>element.clientWidth+1,
    };
  });
  expect(geometry.navButtons.every(item=>item&&item.width>=44&&item.height>=44),JSON.stringify(geometry)).toBe(true);
  expect(geometry.closeButton?.width).toBeGreaterThanOrEqual(44);
  expect(geometry.closeButton?.height).toBeGreaterThanOrEqual(44);
  expect(geometry.heroBorder).toBe('0px');
  expect(geometry.meaningBorder).toBe('0px');
  expect(geometry.horizontalOverflow).toBe(false);

  const legend=await pageRoot.locator('.dictionary-mastery-legend').evaluate(element=>({
    width:element.clientWidth,
    scrollWidth:element.scrollWidth,
  }));
  expect(legend.scrollWidth).toBeLessThanOrEqual(legend.width+1);
});

test('Dictionary card tabs fit narrow mobile widths without horizontal overflow',async({page})=>{
  await clean(page);
  await page.locator('.experience-nav .experience-tab').nth(2).click();
  const pageRoot=page.locator('.dictionary-page');
  await expect(pageRoot).toBeVisible();
  const tile=pageRoot.locator('.kanji-catalog-tile').first();
  await expect(tile).toBeVisible();
  for(const width of [360,375,390]){
    await page.setViewportSize({width,height:844});
    await tile.click();
    const card=page.getByRole('dialog');
    await expect(card).toBeVisible();
    const nav=card.locator('.dictionary-section-nav');
    const tabs=nav.locator('.dictionary-section-tab');
    await expect(tabs).toHaveCount(5);
    const metrics=await nav.evaluate(el=>({scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth+1);
    for(const tab of await tabs.all()){
      const box=await tab.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await card.locator('.dialog-close').click();
    await expect(card).toBeHidden();
  }
});

test('Dictionary vocabulary distinguishes offline failure from a genuine empty result and can retry',async({page})=>{
  await clean(page);
  let offlineRequests=0;
  let emptyResultRequests=0;
  let allowEmptyResult=false;
  await page.route('https://kanjiapi.dev/v1/words/**',async route=>{
    if(!allowEmptyResult){
      offlineRequests++;
      await route.fulfill({
        status:503,
        headers:{
          'Content-Type':'application/json',
          'Cache-Control':'no-store',
          'X-Kanji5-Offline-Fallback':'1',
          'Access-Control-Allow-Origin':'*',
          'Access-Control-Expose-Headers':'X-Kanji5-Offline-Fallback'
        },
        body:JSON.stringify({error:'offline-content-unavailable'})
      });
      return;
    }
    emptyResultRequests++;
    await route.fulfill({
      status:200,
      headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'},
      body:'[]'
    });
  });
  await page.locator('.experience-nav .experience-tab').nth(2).click();
  const pageRoot=page.locator('.dictionary-page');
  await expect(pageRoot).toBeVisible();
  const tile=pageRoot.locator('.kanji-catalog-tile').first();
  await expect(tile).toBeVisible();
  await tile.click();
  const card=page.getByRole('dialog');
  await expect(card).toBeVisible();
  await card.getByRole('tab',{name:'واژه',exact:true}).click();
  const examples=card.locator('.dictionary-vocabulary');
  await expect(examples).toHaveAttribute('data-vocabulary-state','offline');
  await expect(examples.locator('.dictionary-vocabulary-unavailable')).toContainText('در حالت آفلاین');
  await expect(examples.locator(':scope > .dictionary-vocabulary-empty')).toHaveCount(0);
  const retry=examples.locator('.dictionary-vocabulary-retry');
  await expect(retry).toBeVisible();
  if(offlineRequests<1)throw new Error('Expected at least one simulated offline response before retry.');
  allowEmptyResult=true;
  await retry.click();
  await expect(examples).toHaveAttribute('data-vocabulary-state','available');
  await expect(examples.locator(':scope > .dictionary-vocabulary-empty')).toHaveText('برای این کانجی فعلاً واژه‌ای از منبع واژگان در دسترس نیست.');
  await expect(examples.locator('.dictionary-vocabulary-unavailable')).toHaveCount(0);
  await expect(examples.locator('.dictionary-vocabulary-retry')).toHaveCount(0);
  if(emptyResultRequests<1)throw new Error('Expected the explicit retry to receive a successful empty result.');
});

test('Reading Lab restores the last reading session after closing and reopening',async({page})=>{
  await clean(page);
  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'خواندن متن ژاپنی'});
  const lab=dialog.locator('.reading-lab');
  await expect(lab).toBeVisible({timeout:10000});
  const textValue='一番目の文です。二番目の文も続きます。';
  await lab.locator('textarea').fill(textValue);
  await lab.locator('.reading-lab-speech-rate select').selectOption('1.15');
  await lab.locator('.reading-lab-sentence-next').click();
  await expect(lab.locator('.reading-lab-sentence-position')).toContainText('۲ / ۲');
  await dialog.locator('.dialog-close').click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const reopened=page.getByRole('dialog',{name:'خواندن متن ژاپنی'});
  const restored=reopened.locator('.reading-lab');
  await expect(restored).toBeVisible();
  await expect(restored.locator('textarea')).toHaveValue(textValue);
  await expect(restored.locator('.reading-lab-sentence-position')).toContainText('۲ / ۲');
  await expect(restored.locator('.reading-lab-speech-rate select')).toHaveValue('1.15');
  await expect(restored.locator('.reading-lab-session-status')).toBeVisible();
});

test('Reading Lab focuses the next unfamiliar kanji without changing the reading session',async({page})=>{
  await clean(page);
  await page.locator('.header-menu-trigger').click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'خواندن متن ژاپنی'});
  const lab=dialog.locator('.reading-lab');
  await expect(lab).toBeVisible({timeout:10000});
  const textValue='今日は学生です。明日は先生です。';
  await lab.locator('textarea').fill(textValue);

  const targets=lab.locator('.reading-lab-reader-kanji:not(.familiar)');
  const targetCount=await targets.count();
  expect(targetCount).toBeGreaterThan(1);

  const focusNext=lab.locator('.reading-lab-focus-button').first();
  const nextUnknown=lab.locator('.reading-lab-focus-button').nth(1);
  await expect(focusNext).toBeEnabled();
  await expect(nextUnknown).toBeEnabled();

  const targetKeys=await targets.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-reading-lab-sentence-index')+':'+node.getAttribute('data-reading-lab-character-index')));
  await focusNext.click();
  await expect.poll(async()=>page.evaluate(()=>document.activeElement?.matches('.reading-lab-reader-kanji')?document.activeElement.getAttribute('data-reading-lab-sentence-index')+':'+document.activeElement.getAttribute('data-reading-lab-character-index'):null)).toBe(targetKeys[0]);

  await focusNext.click();
  await expect.poll(async()=>page.evaluate(()=>document.activeElement?.matches('.reading-lab-reader-kanji')?document.activeElement.getAttribute('data-reading-lab-sentence-index')+':'+document.activeElement.getAttribute('data-reading-lab-character-index'):null)).toBe(targetKeys[1]);

  await nextUnknown.click();
  await expect.poll(async()=>page.evaluate(()=>document.activeElement?.matches('.reading-lab-reader-kanji.new')?document.activeElement.getAttribute('data-reading-lab-sentence-index')+':'+document.activeElement.getAttribute('data-reading-lab-character-index'):null)).not.toBeNull();
  await expect(lab.locator('textarea')).toHaveValue(textValue);

});

test('Reading Lab exposes occurrence-weighted coverage and bounded hardest-sentence focus',async({page})=>{
  await clean(page);
  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'خواندن متن ژاپنی'});
  const lab=dialog.locator('.reading-lab');
  await lab.locator('textarea').fill('今日は学生です。明日は先生です。');
  const analysisStats=lab.locator('.reading-lab-analysis-stats > div');
  await expect(analysisStats.nth(2)).toContainText('پوشش بر اساس تعداد تکرار');
  const hardest=lab.locator('.reading-lab-focus-button').filter({hasText:'سخت‌ترین جمله'});
  await expect(hardest).toBeEnabled();
  const expectedIndex=await lab.locator('.reading-lab-reader-sentence').evaluateAll((sentences)=>{
    const weights={attention:3,new:2,learning:1,familiar:0};
    const scores=sentences.map(sentence=>[...sentence.querySelectorAll('.reading-lab-reader-kanji')].reduce((sum,node)=>{
      for(const bucket of Object.keys(weights)){
        if(node.classList.contains(bucket)) return sum+weights[bucket];
      }
      return sum;
    },0));
    const max=Math.max(...scores);
    return scores.findIndex(score=>score===max&&score>0);
  });
  expect(expectedIndex).toBeGreaterThanOrEqual(0);
  await hardest.click();
  await expect(lab.locator('.reading-lab-reader-sentence.active')).toHaveAttribute('data-reading-lab-sentence-index',String(expectedIndex));
  await expect(lab.locator('textarea')).toHaveValue('今日は学生です。明日は先生です。');
});

test('Reading Lab resolves a contextual vocabulary word before falling back to kanji',async({page})=>{
  await clean(page);
  await page.route('https://kanjiapi.dev/v1/words/%E6%97%A5',async route=>{
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{variants:[{written:'今日',pronounced:'きょう'}],meanings:[{glosses:['today']}]}])});
  });
  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'خواندن متن ژاپنی'});
  const lab=dialog.locator('.reading-lab');
  await lab.locator('textarea').fill('今日は学生です。');
  await lab.locator('.reading-lab-reader-kanji').filter({hasText:'日'}).first().click();
  const wordCard=page.locator('.reading-word-dialog:visible');
  await expect(wordCard).toBeVisible({timeout:10000});
  await expect(wordCard.locator('#reading-word-title')).toHaveText('今日');
  await expect(wordCard).toContainText('きょう');
  await expect(wordCard).toContainText('today');
  await expect(wordCard.locator('.reading-word-context .is-word')).toHaveText(['今','日']);
  await wordCard.getByRole('button',{name:'بستن',exact:true}).click();
  await expect(lab).toBeVisible();
  await expect(lab.locator('textarea')).toHaveValue('今日は学生です。');
});

test('Reading Lab preserves SRT cue timing and follows audio time',async({page})=>{
  await clean(page);
  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'خواندن متن ژاپنی'});
  const lab=dialog.locator('.reading-lab');
  await lab.locator('.reading-lab-action-primary input[type=file]').setInputFiles({
    name:'lesson.srt',mimeType:'text/plain',
    buffer:Buffer.from('1\n00:00:00,000 --> 00:00:02,000\n一番目の文。\n\n2\n00:00:02,000 --> 00:00:04,000\n二番目の文。\n')
  });
  await expect(lab.locator('textarea')).toHaveValue('一番目の文。\n二番目の文。');
  await expect(lab.locator('.reading-lab-sentence-list')).toHaveAttribute('data-reading-lab-sync-cue-count','2');
  await lab.locator('.reading-lab-action-audio input[type=file]').setInputFiles({name:'lesson.mp3',mimeType:'audio/mpeg',buffer:Buffer.from([0,1,2,3])});
  await expect(lab.locator('[data-reading-lab-sync-ready="true"]')).toBeVisible();
  await page.evaluate(()=>{
    const audio=document.querySelector('.reading-lab-audio');
    if(!audio) throw new Error('audio element missing');
    Object.defineProperty(audio,'currentTime',{configurable:true,value:2.5,writable:true});
    audio.dispatchEvent(new Event('timeupdate'));
  });
  await expect(lab.locator('.reading-lab-sentence-position')).toContainText('۲ / ۲');
  await expect(lab.locator('.reading-lab-reader-sentence').nth(1)).toHaveClass(/active/);
});

test('Reading Lab provides controllable Japanese text playback',async({page})=>{
  await clean(page);
  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'خواندن متن ژاپنی'});
  await expect(dialog).toBeVisible({timeout:10000});
  const lab=dialog.locator('.reading-lab');
  await expect(lab).toBeVisible();
  await lab.locator('textarea').fill('これは日本語の読み上げテストです。二番目の文もここで読みます。');
  await expect(lab.locator('.reading-lab-speech-row')).toBeVisible();
  await page.evaluate(()=>{
    const calls=[];
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      cancel:()=>calls.push({type:'cancel'}),
      speak:(utterance)=>{window.__KANJI5_LAST_UTTERANCE__=utterance;calls.push({type:'speak',text:utterance.text,lang:utterance.lang,rate:utterance.rate});utterance.onstart?.();},
    }});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,writable:true,value:class {
      constructor(text){this.text=text;this.lang='';this.rate=1;this.onstart=null;this.onend=null;this.onerror=null;}
    }});
    window.__KANJI5_SPEECH_CALLS__=calls;
  });
  // Keep the locators stable while the accessible label changes during playback.
  const speechButtons=lab.locator('.reading-lab-speech-row > button');
  const speak=speechButtons.nth(0);
  const stop=speechButtons.nth(1);
  await expect(speak).toBeEnabled();
  await expect(stop).toBeDisabled();
  await lab.locator('.reading-lab-speech-rate select').selectOption('1');
  await speak.click();
  await expect(speak).toHaveText('در حال خواندن…');
  const calls=await page.evaluate(()=>(window.__KANJI5_SPEECH_CALLS__||[]));
  expect(calls.some(call=>call.type==='speak'&&call.text.includes('日本語')&&call.lang==='ja-JP'&&call.rate===1)).toBe(true);
  await expect(stop).toBeEnabled();
  await stop.click();
  await expect(speak).toHaveText('خواندن متن');
  await expect(stop).toBeDisabled();

  const sentences=lab.locator('.reading-lab-reader-sentence');
  await expect(sentences).toHaveCount(2);
  await expect(lab.locator('.reading-lab-sentence-position')).toContainText('۱ / ۲');
  await expect(lab.locator('.reading-lab-sentence-prev')).toBeDisabled();
  await expect(lab.locator('.reading-lab-sentence-next')).toBeEnabled();
  await lab.locator('.reading-lab-sentence-next').click();
  await expect(lab.locator('.reading-lab-sentence-position')).toContainText('۲ / ۲');
  await expect(lab.locator('.reading-lab-sentence-prev')).toBeEnabled();
  const readSentence=lab.getByRole('button',{name:'خواندن جمله',exact:true});
  await readSentence.click();
  const sentenceCalls=await page.evaluate(()=>(window.__KANJI5_SPEECH_CALLS__||[]));
  expect(sentenceCalls.some(call=>call.type==='speak'&&call.text==='二番目の文もここで読みます。'&&call.lang==='ja-JP'&&call.rate===1)).toBe(true);
  await expect(stop).toBeEnabled();
  await stop.click();
  await expect(stop).toBeDisabled();

  const repeatSentence=lab.getByRole('button',{name:'تکرار جمله',exact:true});
  await expect(repeatSentence).toBeEnabled();
  await repeatSentence.click();
  const repeatCalls=await page.evaluate(()=>(window.__KANJI5_SPEECH_CALLS__||[]));
  expect(repeatCalls.some(call=>call.type==='speak'&&call.text==='二番目の文もここで読みます。'&&call.lang==='ja-JP'&&call.rate===1)).toBe(true);
  await stop.click();

  await lab.locator('.reading-lab-sentence-prev').click();
  await expect(lab.locator('.reading-lab-sentence-position')).toContainText('۱ / ۲');
  const autoplay=lab.getByRole('button',{name:'پخش خودکار',exact:true});
  await autoplay.click();
  await expect(autoplay).toHaveAttribute('aria-pressed','true');
  const autoplayFirst=await page.evaluate(()=>(window.__KANJI5_LAST_UTTERANCE__?.text)||'');
  expect(autoplayFirst).toBe('これは日本語の読み上げテストです。');
  await page.evaluate(()=>window.__KANJI5_LAST_UTTERANCE__?.onend?.());
  await expect.poll(async()=>page.evaluate(()=>(window.__KANJI5_LAST_UTTERANCE__?.text)||''),{timeout:1000}).toBe('二番目の文もここで読みます。');
  await expect(lab.locator('.reading-lab-sentence-position')).toContainText('۲ / ۲');
  await page.evaluate(()=>window.__KANJI5_LAST_UTTERANCE__?.onend?.());
  await expect(autoplay).toHaveAttribute('aria-pressed','false');

  const labText='これは日本語の読み上げテストです。二番目の文もここで読みます。';
  await expect(lab.locator('textarea')).toHaveValue(labText);
  await lab.locator('.reading-lab-reader-kanji').first().click();
  const dictionaryCard=page.locator('.dictionary-card-dialog:visible');
  await expect(dictionaryCard).toBeVisible({timeout:10000});
  await expect(lab).toBeVisible();
  await expect(lab.locator('textarea')).toHaveValue(labText);
  await expect(lab.locator('.reading-lab-sentence-position')).toContainText('۲ / ۲');
  await dictionaryCard.getByRole('button',{name:'بستن',exact:true}).click();
  await expect(dictionaryCard).toBeHidden();
  await expect(lab).toBeVisible();
  await expect(lab.locator('textarea')).toHaveValue(labText);
  await expect(lab.locator('.reading-lab-sentence-position')).toContainText('۲ / ۲');
});

test('Reading Lab persists sentence notes, reuses exact translation matches, and supports Japanese voice selection',async({page})=>{
  await clean(page);
  const sentence='今日は学生です。';
  await page.evaluate(()=>{
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      cancel:()=>{},
      speak:(utterance)=>{window.__KANJI5_LAST_UTTERANCE__=utterance;utterance.onstart?.();},
      getVoices:()=>[{name:'Test Japanese',lang:'ja-JP'}],
      addEventListener:()=>{},
      removeEventListener:()=>{},
    }});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,writable:true,value:class {
      constructor(text){this.text=text;this.lang='';this.rate=1;this.voice=null;this.onstart=null;this.onend=null;this.onerror=null;}
    }});
  });
  await page.route(/https:\/\/api\.tatoeba\.org\/v1\/sentences\?.*/,async route=>{
    const url=new URL(route.request().url());
    if(url.searchParams.get('q')!==sentence){ await route.continue(); return; }
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:[{text:sentence,translations:[[{text:'Today I am a student.'}]]}]})});
  });
  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'خواندن متن ژاپنی'});
  const lab=dialog.locator('.reading-lab');
  await lab.locator('textarea').fill(sentence);
  const sentenceRow=lab.locator('.reading-lab-reader-sentence').first();
  const comprehensionAttempt=sentenceRow.getByRole('button',{name:'اول تلاش کردم بفهمم',exact:true});
  const translationAction=sentenceRow.getByRole('button',{name:'ترجمهٔ جمله',exact:true});
  await expect(translationAction).toBeDisabled();
  await comprehensionAttempt.click();
  await expect(translationAction).toBeEnabled();
  await translationAction.click();
  await expect(sentenceRow.locator('.reading-lab-sentence-translation')).toContainText('Today I am a student.');
  await sentenceRow.getByRole('button',{name:'یادداشت',exact:true}).click();
  await sentenceRow.locator('.reading-lab-annotation-editor textarea').fill('یادداشت: 学生 در اینجا یعنی دانش‌آموز.');
  await sentenceRow.getByRole('button',{name:'ذخیرهٔ یادداشت',exact:true}).click();
  await expect(sentenceRow.locator('.reading-lab-sentence-annotation')).toContainText('یادداشت: 学生 در اینجا یعنی دانش‌آموز.');
  const voiceSelect=lab.locator('.reading-lab-speech-voice select');
  await voiceSelect.selectOption('Test Japanese');
  await expect(voiceSelect).toHaveValue('Test Japanese');
  await lab.getByRole('button',{name:'خواندن جمله',exact:true}).click();
  const voice=await page.evaluate(()=>({name:window.__KANJI5_LAST_UTTERANCE__?.voice?.name||'',lang:window.__KANJI5_LAST_UTTERANCE__?.voice?.lang||''}));
  expect(voice).toEqual({name:'Test Japanese',lang:'ja-JP'});

  await dialog.getByRole('button',{name:'بستن',exact:true}).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button',{name:'بیشتر',exact:true}).click();
  await page.locator('#header-tools-menu').getByRole('button',{name:'خواندن متن ژاپنی',exact:true}).click();
  const reopened=page.getByRole('dialog',{name:'خواندن متن ژاپنی'}).locator('.reading-lab').locator('.reading-lab-reader-sentence').first();
  await expect(reopened.locator('.reading-lab-sentence-translation')).toContainText('Today I am a student.');
  await expect(reopened.locator('.reading-lab-sentence-annotation')).toContainText('یادداشت: 学生 در اینجا یعنی دانش‌آموز.');
});

test('analytics remain in Stats and Learning keeps only compact session feedback',async({page})=>{
  await clean(page);
  await expect(page.locator('.insights')).toHaveCount(0);
  await page.getByRole('button',{name:'بیشتر'}).click();
  await page.getByRole('button',{name:'آمار'}).click();
  const stats=page.locator('.stats-dashboard');
  await expect(stats).toBeVisible({timeout:10000});
  await expect(stats.locator('.stats-activity')).toBeVisible({timeout:10000});
  await expect(stats.locator('.stats-mastery-bar')).toBeVisible({timeout:10000});
  await expect(stats.locator('.stats-skills-list').first()).toBeVisible({timeout:10000});
});



test('React surfaces an actionable state when the shipped presentation chunk fails',async({page})=>{
  await page.route('**/react-dist/kanji5-react.js*',async route=>{
    await route.fulfill({status:503,contentType:'text/plain',body:'simulated missing release asset'});
  });
  await page.goto('/');
  await expect(page.locator('#kanji5-startup-shell')).toHaveClass(/is-error/,{timeout:10000});
  await expect(page.locator('html')).toHaveAttribute('lang','fa');
  await expect(page.locator('.kanji5-startup-error-title')).toHaveText('Rinemi باز نشد');
  await expect(page.locator('.kanji5-startup-error-copy')).toContainText('یک فایل برنامه با نسخهٔ فعلی بارگذاری نشد.');
  await expect(page.locator('.kanji5-startup-error-action')).toHaveText('بارگذاری دوباره');
});


test('Reading Lab keeps a compact empty state and one continuous reader scroll surface',async({page})=>{
  await clean(page);
  await page.locator('.header-menu-trigger').click();
  const menu=page.locator('#header-tools-menu');
  await expect(menu).toHaveClass(/open/);
  await menu.getByRole('button',{name:/Japanese text reader|خواندن متن ژاپنی/}).click();
  const dialog=page.getByRole('dialog',{name:/Japanese text reader|خواندن متن ژاپنی/});
  await expect(dialog).toBeVisible({timeout:10000});
  expect(await dialog.evaluate(el=>el.getBoundingClientRect().height)).toBeLessThan(560);

  const lab=dialog.locator('.reading-lab');
  const input=lab.locator('.reading-lab-input');
  await expect(input).toBeVisible();
  expect(await input.evaluate(el=>el.getBoundingClientRect().height)).toBeLessThanOrEqual(155);
  await expect(lab.locator('.reading-lab-empty h3')).toBeVisible();
  await expect(lab.locator('.reading-lab-empty p').last()).not.toBeEmpty();
  await expect(lab.locator('.reading-lab-listen')).toHaveCount(0);

  await page.setViewportSize({width:390,height:844});
  expect(await dialog.evaluate(el=>el.getBoundingClientRect().height)).toBeLessThan(560);
  expect(await input.evaluate(el=>el.getBoundingClientRect().height)).toBeLessThanOrEqual(155);
  await input.fill('今日は学校に行きます。\n私は日本語を勉強します。');
  await expect(lab.locator('.reading-lab-reader')).toBeVisible();
  await expect(lab.locator('.reading-lab-listen')).toBeVisible();
  await expect(lab.locator('.reading-lab-action-audio')).toBeVisible();
  await expect(lab.locator('.reading-lab-speech-rate select')).toBeVisible();
  await expect(lab.locator('.reading-lab-reader-sentence')).toHaveCount(2);
  await expect.poll(()=>dialog.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThan(560);

  async function assertFlowOrder(){
    const selectors=['.reading-lab-source','.reading-lab-reader','.reading-lab-analysis'];
    if(await lab.locator('.reading-lab-attention').count())selectors.push('.reading-lab-attention');
    selectors.push('.reading-lab-listen');
    const positions=await Promise.all(selectors.map(selector=>lab.locator(selector).evaluate(el=>el.getBoundingClientRect().top)));
    for(let index=1;index<positions.length;index++)expect(positions[index]).toBeGreaterThan(positions[index-1]);
  }
  await assertFlowOrder();
  await expect(lab).toHaveCSS('overflow-y','auto');
  await expect(lab.locator('.reading-lab-sentence-list')).toHaveCSS('overflow-y','visible');
  expect(await lab.locator('.reading-lab-sentence-list').evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(2);

  await page.setViewportSize({width:1280,height:900});
  await assertFlowOrder();
  expect(await lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
  await expect(lab.locator('.reading-lab-sentence-list')).toHaveCSS('overflow-y','visible');
});


test('Learning Card and Dictionary audio use a Japanese voice and stop stale playback', async ({ page }) => {
  await page.addInitScript(() => {
    const calls = [];
    const listeners = new Set();
    let voices = [
      { name: "Test English", lang: "en-US", default: true },
      { name: "Test Japanese", lang: "ja-JP", default: false },
    ];
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => voices,
        addEventListener: (type, listener) => { if (type === "voiceschanged") listeners.add(listener); },
        removeEventListener: (type, listener) => { if (type === "voiceschanged") listeners.delete(listener); },
        cancel: () => calls.push({ type: "cancel" }),
        speak: utterance => {
          if (window.__KANJI5_THROW_ON_SPEAK__) throw new Error("mock speech failure");
          window.__KANJI5_LAST_UTTERANCE__ = utterance;
          calls.push({
            type: "speak",
            text: utterance.text,
            lang: utterance.lang,
            voiceName: utterance.voice?.name || "",
            voiceLang: utterance.voice?.lang || "",
          });
        },
      },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      writable: true,
      value: class {
        constructor(text) { this.text = text; this.lang = ""; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; }
      },
    });
    window.__KANJI5_SPEECH_CALLS__ = calls;
    window.__KANJI5_SET_VOICES__ = nextVoices => {
      voices = nextVoices;
      for (const listener of listeners) listener(new Event("voiceschanged"));
    };
  });

  await clean(page);
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  const character = (await card.locator(".learning-card-front .kanji-display").textContent())?.trim() || "";
  const frontAudio = card.locator(".learning-card-front .audio-button");
  await expect(frontAudio).toBeEnabled();
  await frontAudio.focus();
  await page.keyboard.press("Enter");
  await expect.poll(async () => page.evaluate(() => window.__KANJI5_LAST_UTTERANCE__?.text || "")).toBe(character);
  const frontVoice = await page.evaluate(() => ({
    lang: window.__KANJI5_LAST_UTTERANCE__?.lang || "",
    name: window.__KANJI5_LAST_UTTERANCE__?.voice?.name || "",
    voiceLang: window.__KANJI5_LAST_UTTERANCE__?.voice?.lang || "",
  }));
  expect(frontVoice).toEqual({ lang: "ja-JP", name: "Test Japanese", voiceLang: "ja-JP" });

  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/);
  const afterFlipCalls = await page.evaluate(() => window.__KANJI5_SPEECH_CALLS__ || []);
  expect(afterFlipCalls.some(call => call.type === "cancel")).toBe(true);

  const readings = card.locator(".learning-card-back .learning-answer-readings .audio-button");
  await expect(readings.first()).toBeEnabled();
  const readingValue = await readings.first().evaluate(element => {
    const row = element.closest(".learning-answer-reading");
    return row?.querySelector(".learning-answer-reading-value")?.textContent?.trim() || "";
  });
  const expectedReading = readingValue.normalize("NFKC")
    .replace(/[.・ -]/g, "")
    .replace(/[ァ-ヶ]/g, character => String.fromCharCode(character.charCodeAt(0) - 0x60));
  await readings.first().click();
  const readingVoice = await page.evaluate(() => ({
    text: window.__KANJI5_LAST_UTTERANCE__?.text || "",
    lang: window.__KANJI5_LAST_UTTERANCE__?.lang || "",
    voiceLang: window.__KANJI5_LAST_UTTERANCE__?.voice?.lang || "",
  }));
  expect(readingVoice).toEqual({ text: expectedReading, lang: "ja-JP", voiceLang: "ja-JP" });

  const exampleAudio = card.locator(".learning-answer-example-row .audio-button");
  await expect(exampleAudio).toBeEnabled();
  const exampleReading = await card.locator(".learning-answer-example-reading").textContent();
  const expectedExample = (exampleReading || "").normalize("NFKC")
    .replace(/[.・ -]/g, "")
    .replace(/[ァ-ヶ]/g, kana => String.fromCharCode(kana.charCodeAt(0) - 0x60));
  await exampleAudio.click();
  const exampleVoice = await page.evaluate(() => ({
    text: window.__KANJI5_LAST_UTTERANCE__?.text || "",
    lang: window.__KANJI5_LAST_UTTERANCE__?.lang || "",
    voiceLang: window.__KANJI5_LAST_UTTERANCE__?.voice?.lang || "",
  }));
  expect(exampleVoice).toEqual({ text: expectedExample, lang: "ja-JP", voiceLang: "ja-JP" });

  await card.locator(".learning-answer-dictionary-link").click();
  const dictionary = page.locator(".dictionary-card-dialog:visible");
  await expect(dictionary).toBeVisible({ timeout: 10000 });
  const dictionaryItems = dictionary.locator(".dictionary-reading-item");
  await expect(dictionaryItems.first()).toBeVisible();
  for (const item of await dictionaryItems.all()) {
    await expect(item.locator(".dictionary-audio-button")).toHaveCount(1);
    const displayed = (await item.locator("bdi").textContent())?.trim() || "";
    await item.locator(".dictionary-audio-button").click();
    const utterance = await page.evaluate(() => ({
      text: window.__KANJI5_LAST_UTTERANCE__?.text || "",
      lang: window.__KANJI5_LAST_UTTERANCE__?.lang || "",
      voiceLang: window.__KANJI5_LAST_UTTERANCE__?.voice?.lang || "",
    }));
    expect(utterance).toEqual({ text: displayed, lang: "ja-JP", voiceLang: "ja-JP" });
  }

  await page.evaluate(() => window.__KANJI5_SET_VOICES__([{ name: "Test English", lang: "en-US", default: true }]));
  await expect(dictionary.locator(".dictionary-audio-button").first()).toBeDisabled();
  await expect(dictionary.locator(".dictionary-audio-button").first()).toHaveAttribute("aria-label", "صدا در این مرورگر در دسترس نیست");

  await page.evaluate(() => window.__KANJI5_SET_VOICES__([{ name: "Test Japanese", lang: "ja-JP", default: true }]));
  await expect(dictionary.locator(".dictionary-audio-button").first()).toBeEnabled();
  // Start a fresh, still-pending Japanese utterance on the current kanji so
  // navigation must cancel active playback, not merely clear an idle queue.
  await dictionary.locator(".dictionary-audio-button").first().click();
  await expect.poll(async () => page.evaluate(() => window.__KANJI5_LAST_UTTERANCE__?.text || "")).not.toBe("");
  await page.evaluate(() => { window.__KANJI5_SPEECH_CALLS__.length = 0; });
  await page.locator(".dictionary-card-nav-next").click();
  await expect(dictionary.locator("#dictionary-card-title")).not.toHaveText(character);
  expect(await page.evaluate(() => window.__KANJI5_SPEECH_CALLS__)).toEqual(expect.arrayContaining([expect.objectContaining({ type: "cancel" })]));

  await page.evaluate(() => { window.__KANJI5_THROW_ON_SPEAK__ = true; });
  await dictionary.locator(".dictionary-audio-button").first().click();
  await expect(dictionary).toBeVisible();
  await expect(dictionary.locator(".dictionary-audio-button").first()).toBeEnabled();
});


test("Dictionary keeps on-demand stroke order available when the optional offline pack is not published",async({page})=>{
  await clean(page);
  await page.evaluate(()=>localStorage.setItem("kanji5-ui-language","en"));
  await page.reload();
  await expect(page.locator("#root .app-shell")).toBeVisible({timeout:15000});
  await enterLearning(page);
  const card=page.locator("#root .learning-card");
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/);
  await card.locator(".learning-answer-dictionary-link").click();

  const dictionary=page.locator(".dictionary-card-dialog:visible");
  await expect(dictionary).toBeVisible({timeout:15000});
  await dictionary.getByRole("tab",{name:"Writing",exact:true}).click();
  await expect(dictionary.locator("#dictionary-section-panel-writing .dictionary-stroke-order-wrap")).toBeVisible();
  await expect(dictionary.locator(".stroke-order-offline-pack")).toBeVisible();
  await expect(dictionary.locator(".stroke-order-offline-pack")).toContainText(
    "The offline pack is not available in this app version."
  );
  await expect(dictionary.locator(".stroke-order-offline-pack-actions button")).toHaveCount(0);
  // The missing optional pack must not remove the ordinary per-kanji viewer.
  await expect(dictionary.locator(".stroke-order-panel")).toBeVisible();
  await expect(dictionary.locator(".stroke-order-offline-pack-error")).toHaveCount(0);
});
