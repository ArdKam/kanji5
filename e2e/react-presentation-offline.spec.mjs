import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('React presentation supports offline review writes, reload persistence, and reconnect', async ({ page, context }) => {
  const cacheHas = path => page.evaluate(async path => {
    const target = new URL(path, location.href).href;
    return Boolean(await caches.match(target));
  }, path);

  const reviewCount = () => page.evaluate(() => {
    const raw = localStorage.getItem('kanji5-v1-reviews');
    const reviews = raw ? JSON.parse(raw) : [];
    return Array.isArray(reviews) ? reviews.length : 0;
  });

  await page.addInitScript(() => {
    localStorage.setItem('kanji5-onboarding-v2', 'complete');
    localStorage.setItem('kanji5-ui-language', 'en');
  });
  await page.goto('/?react=1');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.today-home')).toBeVisible({ timeout: 15000 });
  await page.locator('.experience-nav .experience-tab').nth(0).click();
  await expect(page.locator('.today-home')).toBeHidden({ timeout: 15000 });
  await expect(page.locator('#root .learning-card')).toBeVisible({ timeout: 15000 });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(async () => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect.poll(() => cacheHas('./react-dist/kanji5-react.js')).toBe(true);
  await expect.poll(() => cacheHas('./react-dist/kanji5-react.css')).toBe(true);
  await expect.poll(() => cacheHas('./app-bootstrap.js')).toBe(true);
  await expect.poll(() => cacheHas('./resources/manifest.json')).toBe(true);

  const managedContentPaths = [
    './kanji-data.json',
    './kanji-components.json',
    './kanji-visual-structure.json',
    './kanji-radicals.json',
    './kanji-radical-map.json',
  ];
  for (const resourcePath of managedContentPaths) {
    await expect.poll(() => cacheHas(resourcePath)).toBe(true);
  }
  const activeResourceState = await page.evaluate(async () => {
    const control = await caches.open('kanji5-resource-control-v1');
    const activeUrl = new URL('./__kanji5_resource_active_state__', location.href).href;
    const response = await control.match(activeUrl);
    if (!response) return null;
    const state = await response.json();
    let integrityValid = true;
    for (const resource of state.resources || []) {
      const cache = await caches.open(resource.cacheName);
      const cached = await cache.match(new URL(resource.url, location.href).href);
      if (!cached) { integrityValid = false; break; }
      const bytes = await cached.arrayBuffer();
      if (bytes.byteLength !== resource.sizeBytes) { integrityValid = false; break; }
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
      if (hash !== resource.sha256) { integrityValid = false; break; }
    }
    return {
      manifestVersion: state.manifestVersion,
      packs: (state.packs || []).map(pack => pack.id).sort(),
      resources: (state.resources || []).map(resource => resource.url).sort(),
      integrityValid,
    };
  });
  expect(activeResourceState?.manifestVersion).toMatch(/^[a-f0-9]{64}$/);
  expect(activeResourceState?.packs).toEqual(['core-kanji', 'radical-reference', 'visual-structure']);
  expect(activeResourceState?.resources).toEqual([
    './kanji-components.json',
    './kanji-data.json',
    './kanji-radical-map.json',
    './kanji-radicals.json',
    './kanji-visual-structure.json',
  ]);
  expect(activeResourceState?.integrityValid).toBe(true);

  const beforeOfflineReview = await reviewCount();
  await context.setOffline(true);

  // Exercise a real authoritative review mutation with network access disabled,
  // rather than only proving that the already-rendered shell can reload offline.
  const reveal = page.locator('#root .learning-card-front .button.primary.wide');
  await expect(reveal).toBeVisible({ timeout: 10000 });
  await reveal.click();
  await page.locator('#root .learning-card-back .rating.rating-good').click();
  await expect.poll(reviewCount, {
    timeout: 10000,
    message: 'OFFLINE_REVIEW_NOT_PERSISTED',
  }).toBeGreaterThan(beforeOfflineReview);
  const afterOfflineReview = await reviewCount();

  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.today-home')).toBeVisible({ timeout: 15000 });
  await page.locator('.experience-nav .experience-tab').nth(0).click();
  await expect(page.locator('#root .daily-summary')).toBeVisible({ timeout: 10000 });
  await expect.poll(reviewCount, {
    timeout: 10000,
    message: 'OFFLINE_REVIEW_NOT_PRESERVED_AFTER_RELOAD',
  }).toBe(afterOfflineReview);

  await context.setOffline(false);
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.today-home')).toBeVisible({ timeout: 15000 });
  await expect.poll(reviewCount, {
    timeout: 10000,
    message: 'RECONNECT_CHANGED_LOCAL_REVIEW_COUNT',
  }).toBe(afterOfflineReview);
});
