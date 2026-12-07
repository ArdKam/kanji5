import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kanji5-onboarding-v2", "complete");
    localStorage.setItem("kanji5-public-onboarding-v1", "seen");
    localStorage.setItem("kanji5-onboarding-complete", "complete");
    localStorage.removeItem("kanji5-onboarding-progress-v2");
  });
});

async function routeExamples(page, count = 2) {
  await page.route("https://kanjiapi.dev/v1/words/**", async route => {
    const url = new URL(route.request().url());
    const character = decodeURIComponent(url.pathname.split("/").pop() || "学");
    const pool = [
      [character + "生", "がくせい", "student"],
      [character + "校", "がっこう", "school"],
      [character + "語", "ご", "language"],
      [character + "習", "がくしゅう", "study"],
      [character + "室", "しつ", "room"],
    ];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(pool.slice(0, count).map(([written, pronounced, gloss]) => ({
        variants: [{ written, pronounced }],
        meanings: [{ glosses: [gloss] }],
      }))),
    });
  });
}

async function enterLearning(page) {
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  const todayHome = page.locator(".today-home");
  await expect(page.locator(".today-home, #root .learning-card").first()).toBeVisible({ timeout: 20000 });
  if (await todayHome.isVisible()) {
    await page.locator(".experience-nav .experience-tab").nth(0).click();
    await expect(todayHome).toBeHidden({ timeout: 15000 });
  }
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
}

async function revealLearningCard(page, language = "en", theme = "light") {
  await page.addInitScript(({ languageValue, themeValue }) => {
    localStorage.setItem("kanji5-ui-language", languageValue);
    localStorage.setItem("kanji5-theme", themeValue);
    localStorage.setItem("kanji5-onboarding-v2", "complete");
  }, { languageValue: language, themeValue: theme });
  await page.goto("/");
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  await expect(card).toBeVisible({ timeout: 15000 });
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
  await page.waitForTimeout(520);
  await expect(card.locator(".learning-answer-layout")).toBeVisible({ timeout: 10000 });
  // Wait for the 3D transform to settle before measuring rendered touch targets.
  await page.waitForTimeout(520);
  return card;
}

async function assertCardBounds(card, viewport) {
  const metrics = await card.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      height: rect.height,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    };
  });
  expect(metrics.left).toBeGreaterThanOrEqual(-1);
  expect(metrics.right).toBeLessThanOrEqual(viewport.width + 1);
  expect(metrics.top).toBeGreaterThanOrEqual(-1);
  expect(metrics.bottom).toBeLessThanOrEqual(viewport.height + 1);
  expect(metrics.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
}

test("Learning reveal preserves the front recall cue and focuses the simplified answer", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "en"));
  await page.goto("/");
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  await expect(card.locator(".learning-card-front .learning-recall-cue")).toBeVisible();
  await expect(card.locator(".learning-card-back")).toHaveAttribute("aria-hidden", "true");
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
  await expect(card.locator(".learning-answer-layout")).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const node = document.querySelector(".learning-card-back > .sr-only");
    return node === document.activeElement;
  })).toBe(true);
});

test("back is one focused answer surface with meaning, readings, one example and rating", async ({ page }) => {
  await routeExamples(page, 4);
  const card = await revealLearningCard(page, "en");
  await expect(card.locator(".learning-answer-identity")).toBeVisible();
  await expect(card.locator(".learning-answer-character")).toHaveAttribute("lang", "ja");
  await expect(card.locator(".learning-answer-character")).toHaveAttribute("dir", "ltr");
  await expect(card.locator(".learning-answer-meaning")).toBeVisible();
  await expect(card.locator(".learning-answer-readings")).toBeVisible();
  await expect(card.locator(".learning-answer-example")).toBeVisible();
  await expect(card.locator(".learning-answer-example-word")).toBeVisible({ timeout: 10000 });
  await expect(card.locator(".learning-answer-example-row .audio-button")).toBeVisible();
  await expect(card.locator(".learning-answer-readings .audio-button").first()).toBeVisible();
  const readingAudio = card.locator(".learning-answer-readings .audio-button").first();
  if (await readingAudio.isEnabled()) {
    await expect(readingAudio).toHaveAttribute("aria-label", /^Play /);
  } else {
    await expect(readingAudio).toHaveAttribute("aria-label", "Audio is not available in this browser");
  }
  await expect(card.locator(".learning-answer-dictionary-link")).toHaveText(/Explore full kanji entry/);
  await expect(card.locator(".learning-back-page, .learning-back-pager-shell, .learning-back-page-nav")).toHaveCount(0);
  await expect(card.locator(".mnemonic-tool, .stroke-page, .kanji-structure-preview")).toHaveCount(0);
  await expect(card.locator(".learning-back-footer .rating-grid .rating")).toHaveCount(4);
  await expect(card.locator(".learning-back-footer .rating-prompt")).toHaveText("How well did you recall it?");
});

test("Dictionary handoff opens the exact current kanji and its detailed sections", async ({ page }) => {
  await routeExamples(page, 3);
  const card = await revealLearningCard(page, "en");
  const character = (await card.locator(".learning-answer-character").innerText()).trim();
  await card.locator(".learning-answer-dictionary-link").click();

  const detail = page.locator(".dictionary-card-dialog:visible");
  await expect(detail).toBeVisible({ timeout: 20000 });
  await expect(detail.locator("#dictionary-card-title")).toHaveText(character);
  await expect(detail.getByRole("tab", { name: "Overview", exact: true })).toHaveAttribute("aria-selected", "true");
  await detail.getByRole("tab", { name: "Structure", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-structure")).toBeVisible();
  await detail.getByRole("tab", { name: "Writing", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-writing .dictionary-stroke-order-wrap")).toBeVisible();
  await detail.getByRole("tab", { name: "Words", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-vocabulary")).toBeVisible();
  await detail.getByRole("tab", { name: "Mnemonic", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-mnemonic .dictionary-personal-mnemonic-input")).toBeVisible();
});

test("single-surface layout and rating targets stay usable across compact themes and viewports", async ({ browser }) => {
  const scenarios = [
    { language: "en", theme: "light", viewport: { width: 320, height: 640 } },
    { language: "fa", theme: "light", viewport: { width: 360, height: 640 } },
    { language: "fa", theme: "dark", viewport: { width: 390, height: 844 } },
    { language: "en", theme: "dark", viewport: { width: 844, height: 390 } },
    { language: "en", theme: "light", viewport: { width: 1366, height: 768 } },
    { language: "fa", theme: "light", viewport: { width: 1440, height: 900 } },
  ];

  for (const scenario of scenarios) {
    const context = await browser.newContext({ viewport: scenario.viewport });
    try {
      await context.addInitScript(({ language, theme }) => {
        localStorage.setItem("kanji5-ui-language", language);
        localStorage.setItem("kanji5-theme", theme);
        localStorage.setItem("kanji5-onboarding-v2", "complete");
      }, scenario);
      const page = await context.newPage();
      await routeExamples(page, 3);
      await page.emulateMedia({ colorScheme: scenario.theme, reducedMotion: "reduce" });
      await page.goto("/");
      await enterLearning(page);
      const card = page.locator("#root .learning-card");
      await card.locator(".learning-card-front .button.primary.wide").click();
      await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
      await page.waitForTimeout(520);
      await expect(card.locator(".learning-answer-layout")).toBeVisible();
      await assertCardBounds(card, scenario.viewport);

      const footerGeometry = await card.locator(".learning-card-back").evaluate(face => {
        const faceRect = face.getBoundingClientRect();
        const paddingBottom = Number.parseFloat(getComputedStyle(face).paddingBottom) || 0;
        const safeContentBottom = faceRect.bottom - paddingBottom;
        const buttons = Array.from(face.querySelectorAll(".learning-back-footer .rating-grid .rating")).map(button => {
          const rect = button.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom };
        });
        return { safeContentBottom, buttons };
      });
      expect(footerGeometry.buttons).toHaveLength(4);
      for (const button of footerGeometry.buttons) {
        expect(button.top).toBeGreaterThanOrEqual(0);
        expect(button.bottom).toBeLessThanOrEqual(footerGeometry.safeContentBottom + 1);
      }

      const ratings = card.locator(".learning-back-footer .rating-grid .rating");
      await expect(ratings).toHaveCount(4);
      const bounds = await ratings.evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        return { width: rect.width, height: rect.height, left: rect.left, right: rect.right };
      }));
      for (const target of bounds) {
        expect(target.width).toBeGreaterThanOrEqual(44);
        expect(target.height).toBeGreaterThanOrEqual(44);
        expect(target.left).toBeGreaterThanOrEqual(0);
        expect(target.right).toBeLessThanOrEqual(scenario.viewport.width);
      }
      const ratingGrid = card.locator(".learning-back-footer .rating-grid");
      await ratingGrid.evaluate(element => element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));
      const [ratingGridBounds, navigationBounds] = await Promise.all([
        ratingGrid.boundingBox(),
        page.locator(".experience-nav").boundingBox(),
      ]);
      expect(ratingGridBounds).not.toBeNull();
      expect(navigationBounds).not.toBeNull();
      expect(ratingGridBounds.y).toBeGreaterThanOrEqual(0);
      expect(ratingGridBounds.y + ratingGridBounds.height).toBeLessThan(navigationBounds.y - 4);

      await ratings.nth(0).focus();
      await expect(ratings.nth(0)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(ratings.nth(1)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.locator(".session-feedback")).toBeVisible({ timeout: 10000 });
    } finally {
      await context.close();
    }
  }
});

test("Again, Hard, Good, Easy keep their order and render scheduler preview or unavailable labels", async ({ page }) => {
  const card = await revealLearningCard(page, "en");
  const buttons = card.locator(".learning-back-footer .rating-grid .rating");
  await expect(buttons).toHaveCount(4);
  const order = await buttons.evaluateAll(nodes => nodes.map(node =>
    [...node.classList].find(name => /^rating-(again|hard|good|easy)$/.test(name))?.slice(7)
  ));
  expect(order).toEqual(["again", "hard", "good", "easy"]);
  for (let index = 0; index < 4; index += 1) {
    await expect(buttons.nth(index).locator(".rating-interval")).toHaveText(/^(?:—|[1-9]\d*(?:m|h|d))$/);
  }
});

test("vocabulary failure and empty results have distinct states and retry without a pager", async ({ page }) => {
  let allowEmptyResult = false;
  await page.route("https://kanjiapi.dev/v1/words/**", async route => {
    if (!allowEmptyResult) {
      await route.fulfill({
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "X-Kanji5-Offline-Fallback": "1",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Expose-Headers": "X-Kanji5-Offline-Fallback",
        },
        body: JSON.stringify({ error: "offline-content-unavailable" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      body: "[]",
    });
  });

  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "en"));
  await page.goto("/");
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  await expect(card).toBeVisible({ timeout: 20000 });
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
  await expect(card.locator(".learning-answer-error")).toBeVisible({ timeout: 10000 });
  allowEmptyResult = true;
  await card.locator(".learning-answer-error").getByRole("button", { name: "Try again" }).click();
  await expect(card.locator(".learning-answer-status")).toHaveText(
    "No vocabulary example is available for this kanji.",
    { timeout: 10000 }
  );
});


test("all four FSRS rating choices remain operable", async ({ browser }) => {
  for (const rating of ["again", "hard", "good", "easy"]) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    try {
      const page = await context.newPage();
      await routeExamples(page, 3);
      const card = await revealLearningCard(page, "en", "light");
      await card.locator(".learning-back-footer .rating-" + rating).click();
      await expect(page.locator(".session-feedback")).toBeVisible({ timeout: 15000 });
    } finally {
      await context.close();
    }
  }
});

test("long vocabulary words, readings and glosses wrap within the Learning Card", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kanji5-ui-language", "en");
    localStorage.setItem("kanji5-theme", "light");
    localStorage.setItem("kanji5-onboarding-v2", "complete");
  });
  await page.goto("/");
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  const character = (await card.locator(".learning-card-front .kanji-display").textContent())?.trim();
  expect(character).toBeTruthy();

  // Match the runtime vocabulary contract: each returned example must contain
  // the currently reviewed kanji. Register after app startup but before reveal.
  await page.route("https://kanjiapi.dev/v1/words/**", async route => {
    const requestedCharacter = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop() || "");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify([{
        variants: [{
          written: "非常に長い語彙の例を表示するためのテスト" + requestedCharacter,
          pronounced: "ひじょうにながいごいのれいをひょうじするためのてすと",
        }],
        meanings: [{
          glosses: ["A deliberately long example gloss used to verify that Japanese vocabulary, kana readings, and English meanings wrap without clipping or pushing the audio control outside the card."],
        }],
      }]),
    });
  });
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
  const row = card.locator(".learning-answer-example-row");
  const longGloss = "A deliberately long example gloss used to verify that Japanese vocabulary, kana readings, and English meanings wrap without clipping or pushing the audio control outside the card.";
  await expect(card.locator(".learning-answer-example-word")).toHaveText("非常に長い語彙の例を表示するためのテスト" + character, { timeout: 15000 });
  await expect(card.locator(".learning-answer-example-reading")).toHaveText("ひじょうにながいごいのれいをひょうじするためのてすと");
  const dimensions = await row.evaluate(element => ({
    width: element.clientWidth,
    scrollWidth: element.scrollWidth,
    bounds: element.getBoundingClientRect().toJSON(),
    audio: element.querySelector(".audio-button")?.getBoundingClientRect().toJSON() ?? null,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width + 1);
  expect(dimensions.audio).not.toBeNull();
  expect(dimensions.audio.x).toBeGreaterThanOrEqual(dimensions.bounds.x);
  expect(dimensions.audio.right).toBeLessThanOrEqual(dimensions.bounds.right + 1);

  const meaning = card.locator(".learning-answer-example-meaning");
  await expect(meaning).toHaveText(longGloss);
  const meaningDimensions = await meaning.evaluate(element => ({
    width: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(meaningDimensions.scrollWidth).toBeLessThanOrEqual(meaningDimensions.width + 1);
});
test("Good keeps the existing rating and session-feedback flow", async ({ page }) => {
  const card = await revealLearningCard(page, "en");
  await card.locator(".learning-back-footer .rating-good").click();
  const feedback = page.locator(".session-feedback");
  await expect(feedback).toBeVisible({ timeout: 10000 });
  await expect(feedback.locator("button, details, .insights")).toHaveCount(0);
  await expect(feedback).toBeHidden({ timeout: 6000 });
});
