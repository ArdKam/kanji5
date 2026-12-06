import { test, expect } from '@playwright/test';

test('browser-compat startup and core learning smoke', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  const startupTimeout = testInfo.project.name === 'webkit' ? 60000 : 20000;
  const diagnostics = [];
  page.on('pageerror', error => diagnostics.push('PAGE_ERROR: ' + String(error)));
  page.on('console', msg => { if (msg.type() === 'error') diagnostics.push('CONSOLE_ERROR: ' + msg.text()); });
  page.on('requestfailed', request => diagnostics.push('REQUEST_FAILED: ' + request.url() + ' :: ' + String(request.failure()?.errorText || 'unknown')));
  page.on('response', response => {
    try {
      if (response.status() >= 400 && new URL(response.url()).origin === new URL(page.url()).origin) {
        diagnostics.push('HTTP_ERROR: ' + response.status() + ' ' + response.url());
      }
    } catch {}
  });
  await page.addInitScript(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith('kanji5-')) localStorage.removeItem(key);
    sessionStorage.clear();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  const onboarding = page.locator('[data-testid="onboarding-flow"]');
  const appShell = page.locator('#root .app-shell');
  try {
    // A clean browser profile must complete first-run setup; marking onboarding
    // complete without creating a workload can leave the review planner empty.
    await Promise.race([
      onboarding.waitFor({ state: 'visible', timeout: startupTimeout }),
      appShell.waitFor({ state: 'visible', timeout: startupTimeout })
    ]);
  } catch (error) {
    const state = await page.evaluate(() => ({
      readyState: document.readyState,
      rootHtml: document.getElementById('root')?.innerHTML?.slice(0, 800) || '',
      startupShell: document.getElementById('kanji5-startup-shell')?.getAttribute('aria-hidden') || null,
      scripts: Array.from(document.scripts).map(script => script.src || 'inline').slice(-12),
      reactBundle: performance.getEntriesByType('resource').some(entry => String(entry.name).includes('react-dist/kanji5-react.js')),
      bootstrap: performance.getEntriesByType('resource').some(entry => String(entry.name).includes('app-bootstrap.js'))
    }));
    throw new Error(testInfo.project.name + ' startup did not mount React or onboarding. diagnostics=' + diagnostics.slice(-24).join(' | ') + ' state=' + JSON.stringify(state) + ' Original=' + String(error));
  }
  if (await onboarding.isVisible().catch(() => false)) {
    await onboarding.getByRole('button', { name: 'Set up my first session', exact: true }).click();
    await onboarding.getByRole('button', { name: 'Continue', exact: true }).click();
    await onboarding.getByRole('button', { name: /Start from the beginning/ }).click();
    await onboarding.getByRole('button', { name: 'Continue', exact: true }).click();
    await onboarding.getByRole('button', { name: 'Continue', exact: true }).click();
    await onboarding.getByRole('button', { name: 'Continue as a guest', exact: true }).click();
    await onboarding.waitFor({ state: 'hidden', timeout: 15000 });
  }
  await expect(appShell).toBeVisible({ timeout: startupTimeout });
  const todayHome = page.locator('.today-home');
  if (await todayHome.isVisible().catch(() => false)) {
    await page.locator('.experience-nav .experience-tab').nth(0).click();
  }
  await expect(todayHome).toBeHidden({ timeout: 15_000 });
  const revealButton = page.locator('#root .learning-card-front .button.wide');
  try {
    await expect(revealButton).toBeVisible({ timeout: 15000 });
  } catch (error) {
    const state = await page.evaluate(async () => {
      const storageKeys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(Boolean);
      let storedDeckLength = null;
      try { storedDeckLength = JSON.parse(localStorage.getItem('kanji5-deck') || 'null')?.length ?? null; } catch {}
      let reviewSnapshot = null;
      try { reviewSnapshot = window.__KANJI5_REVIEW_RUNTIME__?.snapshot?.() ?? null; } catch (cause) { reviewSnapshot = { error: String(cause) }; }
      let boundarySnapshot = null;
      try { boundarySnapshot = await Promise.race([window.__KANJI5_V19_V2_BOUNDARY__?.snapshot?.() ?? Promise.resolve(null), new Promise(resolve => window.setTimeout(() => resolve({ timeout: true }), 3000))]); } catch (cause) { boundarySnapshot = { error: String(cause) }; }
      let session = null;
      try { session = window.__KANJI5_V16_SESSION_API__?.getSession?.() ?? null; } catch (cause) { session = { error: String(cause) }; }
      const failureFlags = Object.fromEntries(Object.keys(window)
        .filter(key => key.startsWith('__KANJI5_') && /(FAILED|FAILURE|ERROR|DEGRADED|UNAVAILABLE)/.test(key))
        .map(key => [key, String(window[key])]));
      return {
        readyState: document.readyState,
        rootText: document.getElementById('root')?.innerText?.slice(0, 1000) || '',
        appShell: Boolean(document.querySelector('#root .app-shell')),
        learningCardCount: document.querySelectorAll('#root .learning-card').length,
        revealButtonCount: document.querySelectorAll('#root .learning-card-front .button.wide').length,
        reviewRuntimeReady: Boolean(window.__KANJI5_REVIEW_RUNTIME__),
        reviewBridgeReady: Boolean(window.__KANJI5_V19_REVIEW_BRIDGE__),
        boundaryReady: Boolean(window.__KANJI5_V19_V2_BOUNDARY__),
        reviewSnapshot,
        boundarySnapshot: boundarySnapshot ? {
          learning: boundarySnapshot.learning,
          session: boundarySnapshot.session,
          stats: boundarySnapshot.stats
        } : null,
        session,
        deckVersion: localStorage.getItem('kanji5-deck-version'),
        storedDeckLength,
        storageKeys,
        failureFlags,
        scripts: Array.from(document.scripts).map(script => script.src || 'inline').slice(-14),
        reactBundleLoaded: performance.getEntriesByType('resource').some(entry => String(entry.name).includes('react-dist/kanji5-react.js'))
      };
    });
    try { await page.screenshot({ path: testInfo.outputPath('learning-card-missing.png'), fullPage: true }); } catch {}
    throw new Error(testInfo.project.name + ' did not expose a Learning Card. diagnostics=' + diagnostics.slice(-30).join(' | ') + ' state=' + JSON.stringify(state) + ' Original=' + String(error));
  }
  await revealButton.click();
  await expect(page.locator('#root .rating-grid')).toBeVisible({ timeout: 10000 });
  await page.getByRole('button', { name: /خوب|Good/, exact: true }).click();
  await expect(page.locator('#root .learning-card')).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir }))).toMatchObject({ lang: expect.any(String), dir: expect.any(String) });
});