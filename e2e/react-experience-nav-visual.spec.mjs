import { test, expect } from '@playwright/test';

test('Learning, Practice and Dictionary use a persistent Lovable-style bottom switcher', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kanji5-onboarding-v2','complete'));
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.today-home')).toBeVisible({timeout:15000});

  const nav = page.locator('.experience-nav');
  const tabs = nav.locator('.experience-tab');
  await tabs.nth(0).click();
  await expect(page.locator('.today-home')).toBeHidden({timeout:15000});
  await expect(page.locator('#root .learning-card')).toBeVisible({timeout:15000});
  await expect(nav).toBeVisible();
  await expect(tabs).toHaveCount(3);

  const geometry = await nav.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return {
      position: style.position,
      bottom: parseFloat(style.bottom),
      top: rect.top,
      height: rect.height,
      left: rect.left,
      right: window.innerWidth - rect.right,
      width: rect.width,
      viewportHeight: window.innerHeight,
    };
  });
  expect(geometry.position).toBe('fixed');
  expect(geometry.bottom).toBeGreaterThanOrEqual(8);
  expect(geometry.top).toBeGreaterThan(geometry.viewportHeight / 2);
  expect(geometry.height).toBeLessThan(120);
  expect(geometry.left).toBeGreaterThanOrEqual(8);
  expect(geometry.right).toBeGreaterThanOrEqual(8);

  // Verify the same persistent switcher remains usable at both desktop and mobile breakpoints.
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    const mobileGeometry = await nav.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        position: style.position,
        bottom: parseFloat(style.bottom),
        top: rect.top,
        height: rect.height,
        left: rect.left,
        right: window.innerWidth - rect.right,
        width: rect.width,
        viewportHeight: window.innerHeight,
      };
    });
    expect(mobileGeometry.position).toBe('fixed');
    expect(mobileGeometry.bottom).toBeGreaterThanOrEqual(8);
    expect(mobileGeometry.top).toBeGreaterThan(mobileGeometry.viewportHeight / 2);
    expect(mobileGeometry.height).toBeLessThan(120);
    expect(mobileGeometry.left).toBeGreaterThanOrEqual(8);
    expect(mobileGeometry.right).toBeGreaterThanOrEqual(8);
    await expect(tabs.nth(0)).toBeVisible();
    await expect(tabs.nth(1)).toBeVisible();
    await expect(tabs.nth(2)).toBeVisible();
    if (viewport.width === 390) {
      const learningCard = page.locator("#root .learning-card").first();
      const summary = page.locator("#root .daily-summary");
      await expect(learningCard).toBeVisible({ timeout: 10000 });
      await expect(summary).toBeVisible({ timeout: 10000 });
      const cardTop = await learningCard.evaluate(node => node.getBoundingClientRect().top);
      const summaryTop = await summary.evaluate(node => node.getBoundingClientRect().top);
      expect(cardTop).toBeLessThan(summaryTop);
      const domOrderIsLearningFirst = await page.locator(".content").evaluate(node => {
        const card = node.querySelector(".learning-card");
        const stats = node.querySelector(".daily-summary");
        return Boolean(card && stats && (card.compareDocumentPosition(stats) & Node.DOCUMENT_POSITION_FOLLOWING));
      });
      expect(domOrderIsLearningFirst).toBe(true);
    }
  }

  await expect(tabs.nth(0)).toHaveAttribute('aria-current', 'page');
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#root .practice-home')).toBeVisible({ timeout: 10000 });

  await tabs.nth(0).click();
  await expect(tabs.nth(0)).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.card').first()).toBeVisible();

  await tabs.nth(2).click();
  await expect(tabs.nth(2)).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.dictionary-page')).toBeVisible({timeout:10000});
  await expect(page.locator('.dictionary-page-search input')).toBeVisible();
  await expect(page.locator('.kanji-catalog-tile')).toHaveCount(2136,{timeout:10000});
});


test('Dictionary Kanji card supports adjacent navigation without closing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kanji5-onboarding-v2','complete'));
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });

  const firstTile = page.locator('.kanji-catalog-tile').first();
  const firstCharacter = (await firstTile.locator('.kanji-catalog-character').textContent())?.trim();
  expect(firstCharacter).toBeTruthy();
  await firstTile.click();
  const dialog = page.locator('.dictionary-card-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.dictionary-card-header-character')).toHaveText(firstCharacter);

  const card = dialog.locator('.dictionary-card');
  await card.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 5101, isPrimary: true, button: 0, buttons: 1, clientX: 120, clientY: 300, bubbles: true });
  await card.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 5101, isPrimary: true, button: 0, buttons: 0, clientX: 190, clientY: 300, bubbles: true });
  await expect(dialog.locator('.dictionary-card-header-character')).not.toHaveText(firstCharacter);
  await expect(dialog).toBeVisible();

  await card.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 5102, isPrimary: true, button: 0, buttons: 1, clientX: 190, clientY: 300, bubbles: true });
  await card.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 5102, isPrimary: true, button: 0, buttons: 0, clientX: 120, clientY: 300, bubbles: true });
  await expect(dialog.locator('.dictionary-card-header-character')).toHaveText(firstCharacter);

  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('.dictionary-card-header-character')).not.toHaveText(firstCharacter);
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.locator('.dictionary-card-header-character')).toHaveText(firstCharacter);
});


test('Dictionary advanced filters are progressive and can be reset without clearing search', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kanji5-onboarding-v2', 'complete');
    localStorage.setItem('kanji5-ui-language', 'en');
  });
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });

  const search = page.locator('.dictionary-page-search input');
  await search.fill('学');
  const advanced = page.locator('.dictionary-advanced-filters');
  await expect(advanced).toHaveJSProperty('open', false);
  await advanced.locator('summary').click();
  await expect(advanced).toHaveJSProperty('open', true);

  const mastery = advanced.getByLabel('Mastery');
  const grade = advanced.getByLabel('Grade');
  await mastery.selectOption('mastered');
  await grade.selectOption('1');
  await expect(advanced.locator('.dictionary-filter-count')).toHaveText('2');

  await advanced.getByRole('button', { name: 'Clear extra filters', exact: true }).click();
  await expect(mastery).toHaveValue('all');
  await expect(grade).toHaveValue('all');
  await expect(advanced.locator('.dictionary-filter-count')).toHaveCount(0);
  await expect(search).toHaveValue('学');
});


test('Dictionary curated topic filters combine with other filters and work in Persian RTL', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kanji5-onboarding-v2', 'complete');
    if (!localStorage.getItem('kanji5-ui-language')) {
      localStorage.setItem('kanji5-ui-language', 'en');
    }
  });
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });

  const advanced = page.locator('.dictionary-advanced-filters');
  await advanced.locator('summary').click();
  const topic = advanced.getByRole('button', { name: /^Topic:/ });
  const chooseTopic = async (id) => {
    await topic.click();
    const picker = page.locator('.dictionary-topic-dialog');
    await expect(picker).toBeVisible();
    await picker.locator('[data-topic-id="' + id + '"]').click();
    await expect(picker).toBeHidden();
  };
  await chooseTopic('nature');
  await expect(page.locator('.kanji-catalog-tile[aria-label^="山 —"]')).toHaveCount(1);
  await expect(page.locator('.kanji-catalog-tile[aria-label^="食 —"]')).toHaveCount(0);
  await expect(advanced.locator('.dictionary-filter-count')).toHaveText('1');

  await chooseTopic('government');
  await expect(page.locator('.kanji-catalog-tile[aria-label^="政 —"]')).toHaveCount(1);
  await expect(page.locator('.kanji-catalog-tile[aria-label^="食 —"]')).toHaveCount(0);
  await chooseTopic('qualities');
  await expect(page.locator('.kanji-catalog-tile[aria-label^="大 —"]')).toHaveCount(1);
  await expect(page.locator('.kanji-catalog-tile[aria-label^="政 —"]')).toHaveCount(0);

  await chooseTopic('numbers');
  await expect(page.locator('.kanji-catalog-tile[aria-label^="一 —"]')).toHaveCount(1);
  await expect(page.locator('.kanji-catalog-tile[aria-label^="山 —"]')).toHaveCount(0);
  await page.locator('.dictionary-page-search input').fill('山');
  await expect(page.locator('.kanji-catalog-tile')).toHaveCount(0);
  await chooseTopic('nature');
  await page.locator('.dictionary-level-filter').getByRole('button', { name: 'N5', exact: true }).click();
  await expect(page.locator('.kanji-catalog-tile[aria-label^="山 —"]')).toHaveCount(1);

  await advanced.getByRole('button', { name: 'Clear extra filters', exact: true }).click();
  await expect(topic).toContainText('All topics');
  await expect(advanced.locator('.dictionary-filter-count')).toHaveCount(0);
  await expect(page.locator('.dictionary-page-search input')).toHaveValue('山');
  await expect(page.locator('.dictionary-level-filter').getByRole('button', { name: 'N5', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.kanji-catalog-tile[aria-label^="山 —"]')).toHaveCount(1);

  await page.evaluate(() => localStorage.setItem('kanji5-ui-language', 'fa'));
  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });
  const persianAdvanced = page.locator('.dictionary-advanced-filters');
  await persianAdvanced.locator('summary').click();
  const persianTopic = persianAdvanced.getByRole('button', { name: /^موضوع:/ });
  await persianTopic.click();
  const persianPicker = page.locator('.dictionary-topic-dialog');
  await expect(persianPicker).toBeVisible();
  await persianPicker.locator('[data-topic-id="body"]').click();
  await expect(persianPicker).toBeHidden();
  await expect(page.locator('.kanji-catalog-tile[aria-label^="手 —"]')).toHaveCount(1);
  await expect(page.locator('.kanji-catalog-tile[aria-label^="山 —"]')).toHaveCount(0);
});

test('Dictionary Kanji matrix exposes row/column semantics and directional keyboard navigation', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kanji5-onboarding-v2', 'complete');
    localStorage.setItem('kanji5-ui-language', 'en');
  });
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });

  const grid = page.locator('.kanji-catalog-grid[role="grid"]');
  await expect(grid).toBeVisible();
  await expect(grid.locator('[role="row"]').first()).toBeVisible();
  await expect(grid.locator('[role="gridcell"]').first()).toBeVisible();

  const tiles = grid.locator('.kanji-catalog-tile');
  await expect(tiles.first()).toHaveAttribute('tabindex', '0');
  const first = await tiles.first().getAttribute('aria-label');
  await tiles.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tiles.nth(1)).toBeFocused();
  await expect(tiles.nth(1)).toHaveAttribute('tabindex', '0');
  await page.keyboard.press('ArrowLeft');
  await expect(tiles.first()).toBeFocused();
  await expect(tiles.first()).toHaveAttribute('tabindex', '0');

  const tileCount = await tiles.count();
  const columnCount = Number(await grid.getAttribute('aria-colcount'));
  await page.keyboard.press('End');
  await expect(tiles.nth(Math.min(columnCount, tileCount) - 1)).toBeFocused();
});


test('Dictionary topic selector stays within short mobile viewports and keeps its list scrollable', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kanji5-onboarding-v2', 'complete');
    localStorage.setItem('kanji5-ui-language', 'en');
  });
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });

  const advanced = page.locator('.dictionary-advanced-filters');
  await advanced.locator('summary').click();
  const trigger = advanced.getByRole('button', { name: /^Topic:/ });
  const picker = page.locator('.dictionary-topic-dialog');

  for (const viewport of [
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 390, height: 667 },
    // Landscape phone/tablet viewports can be short despite having a wide CSS width.
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await trigger.click();
    await expect(picker).toBeVisible();

    const geometry = await picker.evaluate((dialog) => {
      const rect = dialog.getBoundingClientRect();
      const navRect = document.querySelector('.experience-nav').getBoundingClientRect();
      const searchRect = dialog.querySelector('.dictionary-topic-search-input').getBoundingClientRect();
      const closeRect = dialog.querySelector('.dictionary-topic-dialog-close').getBoundingClientRect();
      const allRect = dialog.querySelector('.dictionary-topic-option-all').getBoundingClientRect();
      const list = dialog.querySelector('.dictionary-topic-browser-list');
      const listStyle = getComputedStyle(list);
      const inside = (item) => item.top >= -1 && item.left >= -1 &&
        item.bottom <= window.innerHeight + 1 && item.right <= window.innerWidth + 1;
      return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        navTop: navRect.top,
        searchInside: inside(searchRect),
        closeInside: inside(closeRect),
        allTopicsInside: inside(allRect),
        listHeight: list.clientHeight,
        listScrollable: ['auto', 'scroll'].includes(listStyle.overflowY) &&
          list.clientHeight > 0 && list.scrollHeight > list.clientHeight,
      };
    });

    expect(geometry.top, `dialog top at ${viewport.width}x${viewport.height}`).toBeGreaterThanOrEqual(0);
    expect(geometry.bottom, `dialog bottom at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(geometry.navTop - 4);
    expect(geometry.left, `dialog left at ${viewport.width}x${viewport.height}`).toBeGreaterThanOrEqual(0);
    expect(geometry.right, `dialog right at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(geometry.viewportWidth);
    expect(geometry.searchInside).toBe(true);
    expect(geometry.closeInside).toBe(true);
    expect(geometry.allTopicsInside).toBe(true);
    expect(geometry.listHeight).toBeGreaterThan(0);
    expect(geometry.listScrollable).toBe(true);

    const list = picker.locator('.dictionary-topic-browser-list');
    const lastTopic = picker.locator('.dictionary-topic-option[data-topic-id]:not([data-topic-id="all"])').last();
    await lastTopic.scrollIntoViewIfNeeded();
    const lastTopicInsideList = await lastTopic.evaluate((item) => {
      const itemRect = item.getBoundingClientRect();
      const listRect = item.closest('.dictionary-topic-browser-list').getBoundingClientRect();
      return itemRect.top >= listRect.top - 1 && itemRect.bottom <= listRect.bottom + 1;
    });
    expect(lastTopicInsideList, `last topic reachable inside scrolling list at ${viewport.width}x${viewport.height}`).toBe(true);
    await list.evaluate((node) => { node.scrollTop = 0; });
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
  }
});


test('Saved Kanji bookmarks persist, filter correctly, and remain separate from review state', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kanji5-onboarding-v2', 'complete');
    localStorage.setItem('kanji5-ui-language', 'en');
  });
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });
  const savedFilter = page.locator('.dictionary-saved-toggle');
  await expect(savedFilter).toBeVisible();
  await expect(savedFilter).toContainText('0');

  await savedFilter.click();
  await expect(page.locator('.dictionary-empty')).toContainText("You haven’t saved any Kanji yet.");
  await savedFilter.click();

  await page.getByRole('button', { name: 'Detailed view' }).click();
  const firstTile = page.locator('.kanji-catalog-tile').first();
  const character = (await firstTile.locator('.kanji-catalog-character').textContent())?.trim();
  expect(character).toBeTruthy();
  const saveButton = page.locator('.dictionary-bookmark-toggle').first();
  await expect(saveButton).toHaveAttribute('aria-pressed', 'false');
  const reviewStateBefore = await page.evaluate(() => {
    const backup = window.__KANJI5_V19_V2_BOUNDARY__?.createBackup?.();
    return {
      cards: backup?.data?.core?.cards,
      reviews: backup?.data?.core?.reviews,
      knowledge: backup?.data?.core?.knowledge,
    };
  });
  await saveButton.click();
  await expect(saveButton).toHaveAttribute('aria-pressed', 'true');
  await expect(savedFilter).toContainText('1');

  const backup = await page.evaluate(target => {
    const record = window.__KANJI5_V19_V2_BOUNDARY__?.createBackup?.();
    return { bookmark: record?.data?.components?.kanjiBookmarks?.[target] };
  }, character);
  expect(backup.bookmark).toMatchObject({ saved: true });
  const reviewStateAfter = await page.evaluate(() => {
    const next = window.__KANJI5_V19_V2_BOUNDARY__?.createBackup?.();
    return {
      cards: next?.data?.core?.cards,
      reviews: next?.data?.core?.reviews,
      knowledge: next?.data?.core?.knowledge,
    };
  });
  expect(reviewStateAfter).toEqual(reviewStateBefore);

  await page.reload();
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.dictionary-saved-count')).toHaveText('1');
  await page.locator('.dictionary-saved-toggle').click();
  await expect(page.locator('.kanji-catalog-tile')).toHaveCount(1, { timeout: 10000 });
  await expect(page.locator('.kanji-catalog-character')).toHaveText(character);

  await page.locator('.kanji-catalog-tile').click();
  const detail = page.locator('.dictionary-card-dialog');
  await expect(detail).toBeVisible();
  const detailBookmark = detail.locator('.dictionary-bookmark-action');
  await expect(detailBookmark).toHaveAttribute('aria-pressed', 'true');
  await detailBookmark.click();
  await expect(detailBookmark).toHaveAttribute('aria-pressed', 'false');
  await detail.locator('.dialog-close').click();
  await expect(page.locator('.dictionary-empty')).toContainText("You haven’t saved any Kanji yet.");
  await expect(page.locator('.dictionary-saved-count')).toHaveText('0');
});


test('Dictionary details expose a public, pre-targeted content-correction form', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kanji5-onboarding-v2', 'complete');
    localStorage.setItem('kanji5-ui-language', 'en');
  });
  await page.goto('/');
  await expect(page.locator('#root .app-shell')).toBeVisible({ timeout: 20000 });
  await page.locator('.experience-tab').nth(2).click();
  await expect(page.locator('.dictionary-page')).toBeVisible({ timeout: 10000 });
  const tile = page.locator('.kanji-catalog-tile').first();
  const character = (await tile.locator('.kanji-catalog-character').textContent())?.trim();
  expect(character).toBeTruthy();
  await tile.click();

  const detail = page.locator('.dictionary-card-dialog');
  await expect(detail).toBeVisible();
  const link = detail.locator('.dictionary-content-correction-link');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(link).toContainText('Report a content issue (public)');
  await expect(detail).toContainText('This opens a public GitHub issue. Do not include personal information or private learner notes.');

  const url = new URL((await link.getAttribute('href')) || 'https://invalid.example');
  expect(url.origin).toBe('https://github.com');
  expect(url.pathname).toBe('/ArdKam/kanji5/issues/new');
  expect(url.searchParams.get('template')).toBe('content_correction.yml');
  expect(url.searchParams.get('title')).toBe('[Content] ' + character);
});
