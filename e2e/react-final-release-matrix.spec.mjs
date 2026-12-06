import { test, expect } from '@playwright/test';

const viewports=[
  {name:'desktop',width:1280,height:800},
  {name:'mobile',width:390,height:844}
];

for(const viewport of viewports){
  test('final React release matrix — '+viewport.name,async({page})=>{
    await page.setViewportSize({width:viewport.width,height:viewport.height});
    await page.addInitScript(() => localStorage.setItem('kanji5-onboarding-v2','complete'));
  await page.goto('/');
    await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
    await expect(page.locator('.today-home')).toBeVisible({timeout:15000});

    const learning=page.getByRole('button',{name:'یادگیری',exact:true});
    const recall=page.getByRole('button',{name:'تمرین',exact:true});
    await expect(learning).toHaveAttribute('aria-current','page');
    await learning.click();
    await expect(page.locator('.today-home')).toBeHidden({timeout:15000});
    await expect(page.locator('#root .learning-card')).toBeVisible({timeout:15000});
    await expect(page.locator('.audio-button').first()).toBeVisible();

    // Establish the documented education precondition: active recall requires at least one seen kanji.
    const reveal=page.locator('#root .learning-card-front .button.primary.wide');
    await expect(reveal).toBeVisible();
    await reveal.click();
    await page.locator('#root .learning-card-back .rating.rating-good').click();
    // Wait until rating is reflected in the card state before switching experiences.
    await expect(page.locator('#root .learning-card')).not.toHaveClass(/is-revealed/,{timeout:10000});

    await recall.click();
    await expect(recall).toHaveAttribute('aria-current','page');
    await expect(page.locator('#root .practice-home')).toBeVisible({timeout:5000});
    await page.getByRole('button',{name:'شروع تمرین',exact:true}).click();
    await expect(page.locator('#exercise')).toBeVisible({timeout:10000});
    await expect(page.locator('#root .daily-summary')).toHaveCount(0);

    await learning.click();
    await expect(learning).toHaveAttribute('aria-current','page');
    await expect(page.locator('#exercise')).toHaveCount(0);
    await expect(page.locator('.card').first()).toBeVisible();
    if(viewport.width>760){
      const learningBox=await page.locator('.learning-card').boundingBox();
      const summaryBox=await page.locator('.daily-summary').boundingBox();
      expect(learningBox).toBeTruthy();
      expect(summaryBox).toBeTruthy();
      expect(summaryBox.y).toBeGreaterThan(learningBox.y+learningBox.height-1);
    }

    await page.getByRole('button',{name:'بیشتر'}).click();
    await expect(page.locator('.header-menu-trigger')).toBeVisible();
    await expect(page.locator('#header-tools-menu')).toHaveClass(/open/);
    await page.locator('#header-tools-menu').getByRole('button',{name:'تنظیمات'}).click();
    await expect(page.locator('#settings-title')).toBeVisible();
    await page.getByRole('button',{name:'پاک کردن پیشرفت'}).click();
    await expect(page.locator('#root .app-shell')).toBeVisible();
    await page.reload();
    await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});
  });
}


for(const viewport of [
  {name:'mobile-360',width:360,height:800},
  {name:'mobile-375',width:375,height:812},
  {name:'mobile-390',width:390,height:844},
  {name:'tablet',width:768,height:1024},
  {name:'mobile-landscape',width:844,height:390},
]){
  test('final React responsive shell — '+viewport.name,async({page})=>{
    await page.setViewportSize({width:viewport.width,height:viewport.height});
    await page.addInitScript(() => localStorage.setItem('kanji5-onboarding-v2','complete'));
    await page.goto('/');
    await expect(page.locator('#root .app-shell')).toBeVisible({timeout:20000});

    const metrics=await page.evaluate(()=>({
      overflow:document.documentElement.scrollWidth>window.innerWidth+1 || document.body.scrollWidth>window.innerWidth+1,
      navHeight:document.querySelector('.experience-nav')?.getBoundingClientRect().height||0,
      bottomSafePadding:getComputedStyle(document.querySelector('.mobile-study-flow')||document.body).paddingBottom
    }));
    expect(metrics.overflow, `horizontal overflow at ${viewport.width}px`).toBe(false);
    expect(metrics.navHeight).toBeGreaterThanOrEqual(44);
    if(viewport.width<=390){
      expect(metrics.bottomSafePadding).toMatch(/px$/);
    }
  });
}
