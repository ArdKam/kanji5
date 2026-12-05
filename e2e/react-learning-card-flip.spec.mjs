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
  }, { languageValue: language, themeValue: theme });
  await page.goto("/");
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
  await expect(card.locator(".learning-answer-layout")).toBeVisible({ timeout: 10000 });
  return card;
}

test("Learning reveal keeps the recall prompt and moves focus to the simplified answer", async ({ page }) => {
  await routeExamples(page, 3);
  const card = await revealLearningCard(page, "en");
  await expect(card.locator(".learning-card-front")).toHaveAttribute("aria-hidden", "true");
  await expect(card.locator(".learning-card-back")).toHaveAttribute("aria-hidden", "false");
  await expect(card.locator(".learning-answer-layout")).toBeVisible();
  const focus = await page.evaluate(() => {
    const node = document.querySelector(".learning-card-back > .sr-only");
    return { focused: node === document.activeElement, text: node?.textContent?.trim() || "" };
  });
  expect(focus.focused).toBe(true);
  expect(focus.text).toMatch(/(معنی و ساختار|Meaning & structure)/);
});

test("Learning back is one focused answer surface with meanings, readings, one example and four ratings", async ({ page }) => {
  await routeExamples(page, 5);
  const card = await revealLearningCard(page, "en");
  await expect(card.locator(".learning-answer-identity")).toBeVisible();
  await expect(card.locator(".learning-answer-character")).toHaveAttribute("lang", "ja");
  await expect(card.locator(".learning-answer-character")).toHaveAttribute("dir", "ltr");
  await expect(card.locator(".learning-answer-meaning")).toBeVisible();
  await expect(card.locator(".learning-answer-readings")).toBeVisible();
  await expect(card.locator(".learning-answer-reading")).toHaveCount(2);
  await expect(card.locator(".learning-answer-reading-track")).toHaveCount(0);
  await expect(card.locator(".learning-answer-example")).toBeVisible();
  await expect(card.locator(".learning-answer-example-word")).toBeVisible({ timeout: 10000 });
  await expect(card.locator(".learning-answer-example-row .audio-button")).toBeVisible();
  await expect(card.locator(".learning-answer-dictionary-link")).toHaveText(/Explore full kanji entry/);
  await expect(card.locator(".learning-back-page, .learning-back-page-nav, .learning-back-pager-shell")).toHaveCount(0);
  await expect(card.locator(".mnemonic-tool, .stroke-page, .kanji-structure-preview")).toHaveCount(0);
  await expect(card.locator(".learning-back-footer .rating-grid .rating")).toHaveCount(4);
  await expect(card.locator(".learning-back-footer .rating-prompt")).toHaveText("How well did you recall it?");
});

test("Dictionary link opens the exact current kanji and keeps detailed content in its tabs", async ({ page }) => {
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
  await expect(detail.locator("#dictionary-section-panel-writing .stroke-order-panel")).toBeVisible();
  await expect(detail.locator("#stroke-order-title")).toHaveText("Stroke order");
  await detail.getByRole("tab", { name: "Words", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-vocabulary")).toBeVisible();
  await detail.getByRole("tab", { name: "Mnemonic", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-mnemonic .dictionary-personal-mnemonic-input")).toBeVisible();
});

test("single answer layout and four review targets fit compact, portrait, and landscape viewports", async ({ browser }) => {
  const scenarios = [
    { language: "en", theme: "light", viewport: { width: 320, height: 740 } },
    { language: "fa", theme: "light", viewport: { width: 360, height: 640 } },
    { language: "fa", theme: "dark", viewport: { width: 390, height: 844 } },
    { language: "en", theme: "dark", viewport: { width: 844, height: 390 } },
  ];

  for (const scenario of scenarios) {
    const context = await browser.newContext({ viewport: scenario.viewport });
    try {
      await context.addInitScript(({ language, theme }) => {
        localStorage.setItem("kanji5-ui-language", language);
        localStorage.setItem("kanji5-theme", theme);
        localStorage.setItem("kanji5-onboarding-v2", "complete");
        localStorage.setItem("kanji5-public-onboarding-v1", "seen");
        localStorage.setItem("kanji5-onboarding-complete", "complete");
        localStorage.removeItem("kanji5-onboarding-progress-v2");
      }, scenario);
      const page = await context.newPage();
      await routeExamples(page, 3);
      await page.goto("/");
      await enterLearning(page);
      const card = page.locator("#root .learning-card");
      await card.locator(".learning-card-front .button.primary.wide").click();
      await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
      await expect(card.locator(".learning-answer-layout")).toBeVisible();

      const metrics = await card.evaluate(el => {
        const layout = el.querySelector(".learning-answer-layout");
        const grid = el.querySelector(".learning-back-footer .rating-grid");
        if (!(layout instanceof HTMLElement) || !(grid instanceof HTMLElement)) throw new Error("Answer layout or rating grid is missing");
        const cardRect = el.getBoundingClientRect();
        const layoutRect = layout.getBoundingClientRect();
        const gridRect = grid.getBoundingClientRect();
        const nav = document.querySelector(".experience-nav");
        const navTop = nav instanceof HTMLElement ? nav.getBoundingClientRect().top : window.innerHeight;
        const buttons = [...grid.querySelectorAll("button")].map(button => {
          const rect = button.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, height: rect.height, bottom: rect.bottom };
        });
        return {
          card: { left: cardRect.left, right: cardRect.right, bottom: cardRect.bottom, height: cardRect.height },
          layout: { left: layoutRect.left, right: layoutRect.right, clientWidth: layout.clientWidth, scrollWidth: layout.scrollWidth },
          grid: { left: gridRect.left, right: gridRect.right },
          navTop,
          buttons,
        };
      });
      expect(metrics.card.left).toBeGreaterThanOrEqual(-1);
      expect(metrics.card.right).toBeLessThanOrEqual(scenario.viewport.width + 1);
      expect(metrics.card.bottom).toBeLessThanOrEqual(scenario.viewport.height + 1);
      expect(metrics.card.bottom).toBeLessThanOrEqual(metrics.navTop + 1);
      expect(metrics.layout.scrollWidth).toBeLessThanOrEqual(metrics.layout.clientWidth + 1);
      expect(metrics.grid.left).toBeGreaterThanOrEqual(metrics.card.left - 1);
      expect(metrics.grid.right).toBeLessThanOrEqual(metrics.card.right + 1);
      expect(metrics.buttons).toHaveLength(4);
      for (const button of metrics.buttons) {
        expect(button.width).toBeGreaterThanOrEqual(44);
        expect(button.height).toBeGreaterThanOrEqual(44);
        expect(button.left).toBeGreaterThanOrEqual(0);
        expect(button.right).toBeLessThanOrEqual(scenario.viewport.width);
        expect(button.bottom).toBeLessThanOrEqual(metrics.navTop + 1);
      }
    } finally {
      await context.close();
    }
  }
});

test("Again, Hard, Good, Easy keep their physical order and FSRS interval previews", async ({ browser }) => {
  for (const language of ["en", "fa"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      await context.addInitScript(value => {
        localStorage.setItem("kanji5-ui-language", value);
        localStorage.setItem("kanji5-onboarding-v2", "complete");
        localStorage.setItem("kanji5-public-onboarding-v1", "seen");
        localStorage.setItem("kanji5-onboarding-complete", "complete");
      }, language);
      const page = await context.newPage();
      await routeExamples(page, 2);
      await page.goto("/");
      await enterLearning(page);
      const card = page.locator("#root .learning-card");
      await card.locator(".learning-card-front .button.primary.wide").click();
      await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
      const buttons = card.locator(".learning-back-footer .rating-grid .rating");
      await expect(buttons).toHaveCount(4);
      const order = await buttons.evaluateAll(nodes => nodes.map(node =>
        [...node.classList].find(name => /^rating-(again|hard|good|easy)$/.test(name))?.slice(7)
      ));
      expect(order).toEqual(["again", "hard", "good", "easy"]);
      await expect(buttons.nth(0)).toHaveAttribute("dir", language === "fa" ? "rtl" : "ltr");
      await expect(buttons.nth(3)).toHaveAttribute("dir", language === "fa" ? "rtl" : "ltr");
      for (let index = 0; index < 4; index += 1) {
        await expect(buttons.nth(index).locator(".rating-interval")).not.toHaveText("—", { timeout: 10000 });
      }
    } finally {
      await context.close();
    }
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
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
  await expect(card.locator(".learning-answer-error")).toBeVisible({ timeout: 10000 });
  allowEmptyResult = true;
  await card.locator(".learning-answer-error").getByRole("button", { name: "Try again" }).click();
  await expect(card.locator(".learning-answer-status")).toHaveText("No vocabulary example is available for this kanji.", { timeout: 10000 });
});

test("rating Good keeps the existing session-feedback flow", async ({ page }) => {
  await routeExamples(page, 2);
  const card = await revealLearningCard(page, "en");
  await card.locator(".learning-back-footer .rating-good").click();
  await expect(page.locator(".session-feedback")).toBeVisible({ timeout: 10000 });
});

test("critical header title and drawer direction stay on the correct viewport edges", async ({ page }) => {
  for (const scenario of [
    { language: "en", menu: "More", expectedSide: "left" },
    { language: "fa", menu: "بیشتر", expectedSide: "right" },
  ]) {
    await page.addInitScript((value) => localStorage.setItem("kanji5-ui-language", value), scenario.language);
    for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });

      const titleBounds = await page.locator(".header-brand h1").boundingBox();
      if (!titleBounds) throw new Error("Header title bounds unavailable");
      expect(Math.abs((titleBounds.x + titleBounds.width / 2) - viewport.width / 2)).toBeLessThanOrEqual(1.5);

      await page.getByRole("button", { name: scenario.menu, exact: true }).click();
      const drawer = page.locator("#header-tools-menu");
      await expect(drawer).toBeVisible();
      await page.waitForTimeout(350);

      const drawerBounds = await drawer.boundingBox();
      const triggerBounds = await page.getByRole("button", { name: scenario.menu, exact: true }).boundingBox();
      if (!drawerBounds || !triggerBounds) throw new Error("Header menu geometry unavailable");
      if (viewport.width >= 761) {
        if (scenario.expectedSide === "left") {
          expect(Math.abs(drawerBounds.x - triggerBounds.x)).toBeLessThanOrEqual(1);
        } else {
          expect(Math.abs((drawerBounds.x + drawerBounds.width) - (triggerBounds.x + triggerBounds.width))).toBeLessThanOrEqual(1);
        }
      } else if (scenario.expectedSide === "left") {
        expect(drawerBounds.x).toBeLessThanOrEqual(1);
      } else {
        expect(drawerBounds.x + drawerBounds.width).toBeGreaterThanOrEqual(viewport.width - 1);
      }
    }
  }
});

test("structured header menu keeps account inactive until the menu closes and exposes inline preferences", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kanji5-ui-language", "en");
    localStorage.setItem("kanji5-theme", "light");
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });

  const account = page.locator(".account-button");
  await expect(account).toBeVisible();
  await page.getByRole("button", { name: "More", exact: true }).click();
  const menu = page.locator("#header-tools-menu");
  await expect(menu).toBeVisible();
  await expect(account).toBeVisible();
  await expect(account).toHaveCSS("visibility", "visible");
  await expect(account).toHaveCSS("pointer-events", "none");
  await expect(menu.locator(".header-tools-menu-section").nth(0)).toContainText("Learning tools");
  await expect(menu.getByRole("button", { name: "Grammar guide", exact: true })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Japanese text reader", exact: true })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Prepared mnemonics", exact: true })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Stats", exact: true })).toBeVisible();

  await menu.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await menu.getByRole("button", { name: "فارسی", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(account).toBeVisible();
  await expect(account).toHaveCSS("visibility", "visible");
  await expect(account).toHaveCSS("pointer-events", "none");

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "بیشتر", exact: true })).toBeFocused();
  await expect(account).toBeVisible();
});

test("mobile menu prevents account click-through until the drawer closes", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "fa"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });

  const account = page.locator(".account-button");
  const accountBounds = await account.boundingBox();
  if (!accountBounds) throw new Error("Account bounds unavailable before opening the menu");

  await page.getByRole("button", { name: "بیشتر", exact: true }).click();
  const menu = page.locator("#header-tools-menu");
  await expect(menu).toBeVisible();
  await expect(account).toBeVisible();
  await expect(account).toHaveCSS("visibility", "visible");
  await expect(account).toHaveCSS("pointer-events", "none");

  // Click the account button's screen position. It stays visible, but the open-menu
  // state must prevent click-through and must not open the account dialog.
  await page.mouse.click(
    accountBounds.x + accountBounds.width / 2,
    accountBounds.y + accountBounds.height / 2
  );
  await expect(page.locator(".account-dialog:visible")).toHaveCount(0);
  await expect(menu).toBeHidden();

  await expect(account).toBeVisible();
  await account.click();
  await expect(page.locator(".account-dialog:visible")).toBeVisible();
});

test("menu sections open as centered tool dialogs on desktop", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "en"));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await enterLearning(page);
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 10000 });

  for (const tool of ["Stats", "Grammar guide", "Japanese text reader", "Prepared mnemonics", "Settings"]) {
    await page.getByRole("button", { name: "More", exact: true }).click();
    const menu = page.locator("#header-tools-menu");
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: tool, exact: true }).click();

    const pageDialog = page.locator(".secondary-page-dialog");
    await expect(pageDialog).toBeVisible();
    await expect(pageDialog).toHaveAttribute("open", "");
    await expect(page.locator("#root .learning-card")).toHaveCount(0);

    const geometry = await page.evaluate(() => {
      const dialog = document.querySelector(".secondary-page-dialog");
      if (!(dialog instanceof HTMLElement)) throw new Error("Secondary dialog unavailable");
      const rect = dialog.getBoundingClientRect();
      return {
        position: getComputedStyle(dialog).position,
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      };
    });
    expect(geometry.position).toBe("fixed");
    expect(Math.abs((geometry.left + geometry.right) / 2 - geometry.viewportWidth / 2)).toBeLessThanOrEqual(2);
    expect(Math.abs((geometry.top + geometry.bottom) / 2 - geometry.viewportHeight / 2)).toBeLessThanOrEqual(2);
    expect(geometry.left).toBeGreaterThanOrEqual(0);
    expect(geometry.right).toBeLessThanOrEqual(geometry.viewportWidth);
    expect(geometry.top).toBeGreaterThanOrEqual(0);
    expect(geometry.bottom).toBeLessThanOrEqual(geometry.viewportHeight);

    await pageDialog.getByRole("button", { name: "Close", exact: true }).first().click();
    await expect(page.locator("dialog.secondary-page-dialog[open]")).toHaveCount(0);
    await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 10000 });
  }
});

test("tool dialogs remain usable within a narrow mobile viewport", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "en"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await enterLearning(page);
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 10000 });

  for (const tool of ["Stats", "Grammar guide", "Japanese text reader", "Prepared mnemonics", "Settings"]) {
    await page.getByRole("button", { name: "More", exact: true }).click();
    const menu = page.locator("#header-tools-menu");
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: tool, exact: true }).click();

    const dialog = page.locator(".secondary-page-dialog");
    await expect(dialog).toBeVisible({ timeout: 10000 });
    const metrics = await dialog.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        overflowX: el.scrollWidth > el.clientWidth + 1,
      };
    });
    expect(metrics.left).toBeGreaterThanOrEqual(0);
    expect(metrics.right).toBeLessThanOrEqual(metrics.viewportWidth + 1);
    expect(metrics.top).toBeGreaterThanOrEqual(0);
    expect(metrics.bottom).toBeLessThanOrEqual(metrics.viewportHeight + 1);
    expect(metrics.overflowX).toBe(false);

    await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
    await expect(page.locator("dialog.secondary-page-dialog[open]")).toHaveCount(0);
    await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 10000 });
  }
});
