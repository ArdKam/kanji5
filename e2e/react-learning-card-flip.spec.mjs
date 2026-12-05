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

async function revealLearningCard(page, language = "en", theme = "light") {
  await page.addInitScript(({ value, themeValue }) => {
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

async function revealLearningCard(page, language = "fa", theme = null) {
  await page.addInitScript(({ value, theme: themeValue }) => {
    localStorage.setItem("kanji5-ui-language", value);
    localStorage.setItem("kanji5-theme", themeValue);
    localStorage.setItem("kanji5-onboarding-v2", "complete");
  }, { value: language, themeValue: theme });
  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  await expect(card).toBeVisible({ timeout: 10000 });
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
  await page.waitForTimeout(520);
  await expect(card.locator(".learning-answer-layout")).toBeVisible();
  return card;
}

async function assertCardBounds(card) {
  const metrics = await card.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return {
      bottom: rect.bottom,
      height: rect.height,
      viewport: window.innerHeight,
      overflow: getComputedStyle(el).overflow,
    };
  });
  expect(metrics.overflow).toBe("hidden");
  expect(metrics.bottom).toBeLessThanOrEqual(metrics.viewport + 1);
  expect(metrics.height).toBeLessThanOrEqual(metrics.viewport);
}

test("Learning reveal keeps the front recall cue and focuses the simplified answer", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "en"));
  await page.goto("/");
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

test("back is one focused answer surface with meaning, core readings, one example and rating", async ({ page }) => {
  await routeExamples(page, 4);
  const card = await revealLearningCard(page, "en");
  await expect(card.locator(".learning-answer-identity")).toBeVisible();
  await expect(card.locator(".learning-answer-character")).toHaveAttribute("lang", "ja");
  await expect(card.locator(".learning-answer-character")).toHaveAttribute("dir", "ltr");
  await expect(card.locator(".learning-answer-meaning")).toBeVisible();
  await expect(card.locator(".learning-answer-readings")).toBeVisible();
  const readingCount = await card.locator(".learning-answer-reading").count();
  expect(readingCount).toBeLessThan(3);
  await expect(card.locator(".learning-answer-example")).toBeVisible();
  await expect(card.locator(".learning-answer-example-word")).toBeVisible({ timeout: 10000 });
  await expect(card.locator(".learning-answer-example-row .audio-button")).toBeVisible();
  await expect(card.locator(".learning-answer-dictionary-link")).toHaveText(/Explore full kanji entry/);
  await expect(card.locator(".learning-back-page, .learning-back-pager-shell, .learning-back-page-nav")).toHaveCount(0);
  await expect(card.locator(".mnemonic-tool, .stroke-page, .kanji-structure-preview")).toHaveCount(0);
  await expect(card.locator(".learning-back-footer .rating-grid .rating")).toHaveCount(4);
  await expect(card.locator(".learning-back-footer .rating-prompt")).toHaveText("How well did you recall it?");
});

test("Dictionary link opens the exact current kanji and detailed tabs", async ({ page }) => {
  await routeExamples(page, 3);
  const card = await revealLearningCard(page, "en");
  const character = (await card.locator(".learning-answer-character").innerText()).trim();
  await card.locator(".learning-answer-dictionary-link").click();

  const detail = page.locator(".dictionary-card-dialog:visible");
  await expect(detail).toBeVisible({ timeout: 20000 });
  await expect(detail.locator("#dictionary-card-title")).toHaveText(character);
  await expect(detail.getByRole("tab", { name: "Overview", exact: true })).toHaveAttribute("aria-selected", "true");
  const extraReferences = detail.locator(".dictionary-learning-reference-details");
  if (await extraReferences.count()) {
    await extraReferences.locator("summary").click();
    await expect(extraReferences.locator(".dictionary-learning-reference-content")).toBeVisible();
  }

  await detail.getByRole("tab", { name: "Structure", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-structure")).toBeVisible();
  await detail.getByRole("tab", { name: "Writing", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-writing .dictionary-stroke-order-wrap")).toBeVisible();
  await detail.getByRole("tab", { name: "Words", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-vocabulary")).toBeVisible();
  await detail.getByRole("tab", { name: "Mnemonic", exact: true }).click();
  await expect(detail.locator("#dictionary-section-panel-mnemonic .dictionary-personal-mnemonic-input")).toBeVisible();
});

test("single-surface layout stays readable on compact, portrait, and landscape viewports", async ({ browser }) => {
  for (const scenario of [
    { language: "en", theme: "light", viewport: { width: 320, height: 740 } },
    { language: "fa", theme: "light", viewport: { width: 360, height: 640 } },
    { language: "fa", theme: "dark", viewport: { width: 390, height: 844 } },
    { language: "en", theme: "dark", viewport: { width: 844, height: 390 } },
  ]) {
    const context = await browser.newContext({ viewport: scenario.viewport });
    try {
      await context.addInitScript(({ language, theme }) => {
        localStorage.setItem("kanji5-ui-language", language);
        localStorage.setItem("kanji5-theme", theme);
        localStorage.setItem("kanji5-onboarding-v2", "complete");
      }, scenario);
      const page = await context.newPage();
      await routeExamples(page, 3);
      await page.goto("/");
      await enterLearning(page);
      const card = page.locator("#root .learning-card");
      await expect(card).toBeVisible({ timeout: 20000 });
      await card.locator(".learning-card-front .button.primary.wide").click();
      await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
      await expect(card.locator(".learning-answer-layout")).toBeVisible();

      const metrics = await card.evaluate(el => {
        const layout = el.querySelector(".learning-answer-layout");
        const grid = el.querySelector(".learning-back-footer .rating-grid");
        if (!(layout instanceof HTMLElement) || !(grid instanceof HTMLElement)) throw new Error("Simplified back layout missing");
        const cardRect = el.getBoundingClientRect();
        const layoutRect = layout.getBoundingClientRect();
        const gridRect = grid.getBoundingClientRect();
        const buttons = [...grid.querySelectorAll("button")].map(button => {
          const rect = button.getBoundingClientRect();
          return { width: rect.width, height: rect.height, left: rect.left, right: rect.right };
        });
        return {
          card: { left: cardRect.left, right: cardRect.right, bottom: cardRect.bottom, height: cardRect.height },
          layout: { left: layoutRect.left, right: layoutRect.right, clientWidth: layout.clientWidth, scrollWidth: layout.scrollWidth },
          grid: { left: gridRect.left, right: gridRect.right },
          buttons,
        };
      });
      expect(metrics.card.left).toBeGreaterThanOrEqual(-1);
      expect(metrics.card.right).toBeLessThanOrEqual(scenario.viewport.width + 1);
      expect(metrics.card.bottom).toBeLessThanOrEqual(scenario.viewport.height + 1);
      expect(metrics.layout.scrollWidth).toBeLessThanOrEqual(metrics.layout.clientWidth + 1);
      expect(metrics.grid.left).toBeGreaterThanOrEqual(metrics.card.left - 1);
      expect(metrics.grid.right).toBeLessThanOrEqual(metrics.card.right + 1);
      expect(metrics.buttons).toHaveLength(4);
      for (const button of metrics.buttons) {
        expect(button.width).toBeGreaterThanOrEqual(44);
        expect(button.height).toBeGreaterThanOrEqual(44);
        expect(button.left).toBeGreaterThanOrEqual(0);
        expect(button.right).toBeLessThanOrEqual(scenario.viewport.width);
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
      }, language);
      const page = await context.newPage();
      await routeExamples(page, 2);
      await page.goto("/");
      const card = page.locator("#root .learning-card");
      await expect(card).toBeVisible({ timeout: 20000 });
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
    await enterLearning(page);

    const card = page.locator("#root .learning-card");
    await expect(card).toBeVisible({ timeout: 20000 });
    await expect.poll(() => page.locator("style[data-rinemi-learning-card-styles]").count()).toBe(1);

    const before = await card.evaluate(el => {
      const flip = el.querySelector(".learning-card-flip");
      const front = el.querySelector(".learning-card-front");
      const back = el.querySelector(".learning-card-back");
      const preview = el.querySelector(".kanji-structure-preview");
      const reveal = el.querySelector(".learning-card-front .button.primary");
      if (!(flip instanceof HTMLElement) || !(front instanceof HTMLElement) ||
          !(back instanceof HTMLElement) || !(preview instanceof HTMLElement) ||
          !(reveal instanceof HTMLElement)) throw new Error("Learning card flip elements are incomplete");
      const rect = reveal.getBoundingClientRect();
      const revealInViewport = rect.bottom > 0 && rect.right > 0 &&
        rect.top < window.innerHeight && rect.left < window.innerWidth;
      const duration = getComputedStyle(flip).transitionDuration.split(",")[0].trim();
      const transitionSeconds = duration.endsWith("ms")
        ? Number.parseFloat(duration) / 1000
        : Number.parseFloat(duration);
      return {
        previewDisplay: getComputedStyle(preview).display,
        stylesReadyBeforeReveal: Boolean(document.querySelector("style[data-rinemi-learning-card-styles]")),
        transitionSeconds,
        frontBackface: getComputedStyle(front).backfaceVisibility,
        backBackface: getComputedStyle(back).backfaceVisibility,
        frontAriaHidden: front.getAttribute("aria-hidden"),
        frontInert: front.inert,
        backAriaHidden: back.getAttribute("aria-hidden"),
        backInert: back.inert,
        revealInViewport,
        revealBounds: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height },
      };
    });
  });
  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "en"));
  await page.goto("/");
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  await expect(card).toBeVisible({ timeout: 20000 });
  await card.locator(".learning-card-front .button.primary.wide").click();
  await expect(card).toHaveClass(/is-revealed/);
  await expect(card.locator(".learning-answer-error")).toBeVisible({ timeout: 10000 });
  allowEmptyResult = true;
  await card.locator(".learning-answer-error").getByRole("button", { name: "Try again" }).click();
  await expect(card.locator(".learning-answer-status")).toHaveText("No vocabulary example is available for this kanji.", { timeout: 10000 });
});

test("rating feedback remains compact and review buttons remain keyboard reachable", async ({ browser }) => {
  for (const scenario of [
    { language: "en", theme: "light", viewport: { width: 360, height: 640 }, reducedMotion: "no-preference" },
    { language: "fa", theme: "dark", viewport: { width: 844, height: 390 }, reducedMotion: "reduce" },
  ]) {
    await enterLearning(page);
    const card = page.locator("#root .learning-card");
    await expect(card).toBeVisible({ timeout: 20000 });
    const reveal = page.getByRole("button", {
      name: /(نمایش (پاسخ|اطلاعات کانجی|معنی و خوانش‌ها)|Reveal meaning & readings|Show (answer|kanji information))/,
    });
    await reveal.click();
    await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
    await page.waitForTimeout(520);

    const focus = await page.evaluate(() => {
      const node = document.querySelector(".learning-card-back > .sr-only");
      return { focused: node === document.activeElement, text: node?.textContent?.trim() || "" };
    });
    expect(focus.focused).toBe(true);
    expect(focus.text).toMatch(/(معنی و ساختار|Meaning & structure)/);
    const cardBoundsAfterReveal = await card.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, viewportHeight: window.innerHeight };
    });
    const navigationBounds = await page.locator(".experience-nav").boundingBox();
    expect(navigationBounds).not.toBeNull();
    expect(cardBoundsAfterReveal.top).toBeGreaterThanOrEqual(-1);
    expect(cardBoundsAfterReveal.bottom).toBeLessThanOrEqual(cardBoundsAfterReveal.viewportHeight + 1);
    expect(cardBoundsAfterReveal.bottom).toBeLessThanOrEqual((navigationBounds?.y ?? cardBoundsAfterReveal.viewportHeight) - 1);

    const scroll = card.locator(".learning-back-page.active .learning-back-scroll");
    const previewAction = card.locator(".learning-back-page.active .kanji-structure-preview-action");
    await expect(previewAction).toBeVisible();
    const metrics = await scroll.evaluate((el) => {
      const action = el.querySelector(".kanji-structure-preview-action");
      if (!(action instanceof HTMLElement)) throw new Error("Full-structure action is missing from the meaning page");
      const before = { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
      el.scrollTop = el.scrollHeight;
      const scroller = el.getBoundingClientRect();
      const target = action.getBoundingClientRect();
      return {
        overflowY: getComputedStyle(el).overflowY,
        ...before,
        scrollTop: el.scrollTop,
        actionTop: target.top,
        actionBottom: target.bottom,
        scrollTopEdge: scroller.top,
        scrollBottomEdge: scroller.bottom,
        viewportHeight: window.innerHeight,
      };
    });
    expect(metrics.overflowY).toBe("auto");
    expect(metrics.scrollHeight).toBeGreaterThanOrEqual(metrics.clientHeight);
    if (scenario.viewport.height <= 460) expect(metrics.scrollTop).toBeGreaterThan(0);
    expect(metrics.actionTop).toBeGreaterThanOrEqual(metrics.scrollTopEdge - 1);
    expect(metrics.actionBottom).toBeLessThanOrEqual(metrics.scrollBottomEdge + 1);
    await expect(card.locator(".learning-card-back .rating-grid")).toBeVisible();
    await assertCardBounds(card);
  }
});

test("learning first page keeps readings above the rating footer on desktop", async ({ page }) => {
  await routeExamples(page, 2);
  await page.setViewportSize({ width: 1280, height: 720 });
  const card = await revealLearningCard(page, "en");
  const activePage = card.locator(".learning-back-page").nth(0);
  const readings = activePage.locator(".learning-back-readings-block");
  const footer = card.locator(".learning-back-footer");
  await expect(readings).toBeVisible();
  await expect(footer).toBeVisible();
  const readingsBounds = await readings.boundingBox();
  const footerBounds = await footer.boundingBox();
  if (!readingsBounds || !footerBounds) throw new Error("Learning readings/footer geometry unavailable");
  expect(readingsBounds.y + readingsBounds.height).toBeLessThanOrEqual(footerBounds.y + 1);
});

test("compact hybrid keeps readings, one vocabulary example, and ratings visible across responsive themes", async ({ browser }) => {
  const scenarios = [
    { language: "fa", theme: "light", viewport: { width: 360, height: 640 } },
    { language: "en", theme: "dark", viewport: { width: 360, height: 640 } },
    { language: "en", theme: "light", viewport: { width: 390, height: 844 } },
    { language: "fa", theme: "dark", viewport: { width: 390, height: 844 } },
    { language: "fa", theme: "light", viewport: { width: 844, height: 390 } },
    { language: "en", theme: "dark", viewport: { width: 844, height: 390 } },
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
      await page.emulateMedia({ colorScheme: scenario.theme, reducedMotion: scenario.reducedMotion });
      await routeExamples(page, 2);
      await page.goto("/");
      const card = page.locator("#root .learning-card");
      await expect(card).toBeVisible({ timeout: 20000 });
      await card.locator(".learning-card-front .button.primary.wide").click();
      await expect(card).toHaveClass(/is-revealed/);
      const ratings = card.locator(".learning-back-footer .rating-grid .rating");
      await expect(ratings).toHaveCount(4);
      for (const rating of await ratings.all()) {
        const bounds = await rating.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        await expect(rating).toBeEnabled();
      }
      await ratings.nth(0).focus();
      await expect(ratings.nth(0)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(ratings.nth(1)).toBeFocused();
    } finally {
      await context.close();
    }
  }
});

    await enterLearning(page);
    const card = page.locator("#root .learning-card");
    await expect(card).toBeVisible({ timeout: 20000 });
    await card.getByRole("button", { name: "Reveal meaning & readings" }).click();
    await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
    await goToBackPage(page, card, 3);

    const panel = card.locator(".learning-back-page.active .stroke-order-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toHaveClass(/is-expanded/);
    await expect(panel).toHaveAttribute("data-stroke-order-open", "true");
    await expect(card.locator(".stroke-order-tool-trigger")).toHaveCount(0);
    await expect(panel.locator(".stroke-order-toggle")).toHaveCount(0);
    await expect(panel.locator(".stroke-order-count")).toHaveText("3 strokes");
    await expect(panel.locator(".stroke-order-progress")).toHaveText("0 / 3");
    const stage = await panel.locator(".stroke-order-stage svg").boundingBox();
    expect(stage?.width ?? 0).toBeGreaterThan(120);

    const controls = panel.locator(".stroke-order-controls .button");
    await expect(controls).toHaveCount(3);
    await controls.nth(1).click();
    await expect.poll(async () => panel.getAttribute("data-stroke-order-playing")).toBe("true");
    await controls.nth(1).click();
    await expect.poll(async () => panel.getAttribute("data-stroke-order-playing")).toBe("false");
  }
});

test("learning card replaces passive pager dots with direct page shortcuts", async ({ page }) => {
  await routeExamples(page, 5);
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    const card = await revealLearningCard(page, "en");
    await expect(card).toHaveAttribute("data-back-page-count", "4", { timeout: 10000 });

    const nav = card.locator(".learning-back-page-nav");
    await expect(nav).toBeVisible();
    const shortcuts = nav.locator(".learning-back-page-shortcut");
    await expect(shortcuts).toHaveCount(4);
    await expect(nav).toHaveCSS("direction", "ltr");
    await expect(shortcuts.nth(2)).toBeEnabled({ timeout: 10000 });
    await expect(shortcuts.nth(0)).toHaveAttribute("aria-label", "Meaning & structure");
    await expect(shortcuts.nth(1)).toHaveAttribute("aria-label", "Vocabulary examples");
    await expect(shortcuts.nth(2)).toHaveAttribute("aria-label", "Personal mnemonic");
    await expect(shortcuts.nth(3)).toHaveAttribute("aria-label", "Stroke order");
    await expect(shortcuts.nth(0)).toHaveClass(/active/);
    await expect(shortcuts.nth(0)).toHaveAttribute("aria-current", "page");
    await expect(nav.locator(".pager-dot")).toHaveCount(0);

    const metrics = await shortcuts.evaluateAll((buttons) => buttons.map((button) => {
      const style = getComputedStyle(button);
      const rect = button.getBoundingClientRect();
      return { width: rect.width, height: rect.height, opacity: style.opacity };
    }));
    for (const metric of metrics) {
      expect(metric.width).toBeGreaterThanOrEqual(44);
      expect(metric.height).toBeGreaterThanOrEqual(44);
    }
    expect(metrics[0].opacity).toBe("1");
    expect(Number(metrics[1].opacity)).toBeLessThan(1);

    for (const [index, label] of [
      [0, "Meaning & structure"],
      [1, "Vocabulary examples"],
      [2, "Personal mnemonic"],
      [3, "Stroke order"],
    ]) {
      await shortcuts.nth(index).click();
      await expect(shortcuts.nth(index)).toHaveClass(/active/);
      await expect(shortcuts.nth(index)).toHaveAttribute("aria-current", "page");
      await expect(card.locator(".learning-back-page.active")).toHaveAttribute("aria-label", label);
    }
    await expect(shortcuts.nth(3)).toHaveClass(/active/);
  }
});

test("personal mnemonic editor is a usable modal and cancel restores unsaved changes", async ({ page }) => {
  await routeExamples(page, 5);
  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "en"));
  await page.setViewportSize({ width: 390, height: 640 });
  const card = await revealLearningCard(page, "en");
  await goToBackPage(page, card, 2);

  const trigger = card.locator(".mnemonic-action");
  await expect(trigger).toBeVisible();
  await trigger.click();

  const dialog = page.locator(".mnemonic-edit-dialog");
  const textarea = dialog.locator("#personal-mnemonic-textarea");
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate(el => el.matches(":modal"))).toBe(true);
  await expect(textarea).toBeVisible();
  await expect(textarea).toHaveAttribute("maxlength", "600");
  const editorHeight = await textarea.evaluate(el => el.getBoundingClientRect().height);
  expect(editorHeight).toBeGreaterThanOrEqual(180);
  const originalValue = await textarea.inputValue();

  await textarea.fill("unsaved mnemonic draft that must be discarded");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(textarea).toHaveValue(originalValue);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("vocabulary example page shows an explicit empty state without losing its navigation slot", async ({ page }) => {
  await routeExamples(page, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  const card = await revealLearningCard(page, "en");
  await goToBackPage(page, card, 1);
  await expect(card.locator(".learning-back-page.active .learning-examples-empty")).toBeVisible();
  await expect(card.locator(".learning-back-page.active .example-row")).toHaveCount(0);
  await expect(card.locator(".learning-back-page-nav .learning-back-page-shortcut")).toHaveCount(4);
  await expect(card.locator(".learning-back-page-nav .learning-back-page-shortcut").nth(1)).toHaveClass(/active/);
});

test("short learning cards stay single-page and keep examples with core information", async ({ page }) => {
  await routeExamples(page, 1);
  await page.setViewportSize({ width: 390, height: 844 });
  const card = await revealLearningCard(page);
  await expect(card).toHaveAttribute("data-back-page-count", "4");
  await expect(card.locator(".learning-back-page-nav")).toBeVisible();
  await expect(card.locator(".learning-back-page.active .learning-back-overview")).toBeVisible();
  await goToBackPage(page, card, 1);
  await expect(card.locator(".learning-back-page.active .example-row")).toHaveCount(1);
  await assertCardBounds(card);
});


test("learning-card structure is a compact preview with full details in a modal", async ({ page }) => {
  await routeExamples(page, 5);
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    const card = await revealLearningCard(page, "en");
    const nav = card.locator(".learning-back-page-nav .learning-back-page-shortcut");
    await expect(nav).toHaveCount(4);
    const previewPage = card.locator(".learning-back-page.active");
    const preview = previewPage.locator(".kanji-structure-preview-action");
    await expect(preview).toBeVisible({ timeout: 10000 });
    const metrics = await previewPage.evaluate(pageEl => {
      const scroll = pageEl.querySelector(".learning-back-scroll");
      if (!(scroll instanceof HTMLElement)) throw new Error("Meaning/structure scroll container is missing");
      return {
        overflowY: getComputedStyle(scroll).overflowY,
        scrollHeight: scroll.scrollHeight,
        clientHeight: scroll.clientHeight,
      };
    });
    expect(metrics.overflowY).toBe("auto");
    expect(metrics.scrollHeight).toBeGreaterThanOrEqual(metrics.clientHeight);

    await preview.scrollIntoViewIfNeeded();
    const reachableBounds = await preview.evaluate(el => {
      const scroll = el.closest(".learning-back-scroll");
      if (!(scroll instanceof HTMLElement)) throw new Error("Full-structure action is outside its scroll container");
      const target = el.getBoundingClientRect();
      const viewport = scroll.getBoundingClientRect();
      return { top: target.top, bottom: target.bottom, viewportTop: viewport.top, viewportBottom: viewport.bottom };
    });
    expect(reachableBounds.top).toBeGreaterThanOrEqual(reachableBounds.viewportTop - 1);
    expect(reachableBounds.bottom).toBeLessThanOrEqual(reachableBounds.viewportBottom + 1);

    await preview.click();
    const dialog = page.locator(".kanji-structure-dialog");
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate(el => el.matches(":modal"))).toBe(true);
    await expect(dialog).toContainText("KanjiVG · CC BY-SA 3.0");
    await expect(dialog.locator(".kanji-structure-dialog-body")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(preview).toBeFocused();
  }
});

test("learning session feedback stays compact and auto-dismisses", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const card = await revealLearningCard(page, "en");
  await card.locator(".rating-grid button").nth(2).click();
  const feedback = page.locator(".session-feedback");
  await expect(feedback).toBeVisible({ timeout: 10000 });
  await expect(feedback.locator("strong")).toHaveCount(1);
  await expect(feedback.locator("span")).toHaveCount(1);
  await expect(feedback.locator("button,details,.insights")).toHaveCount(0);
  await expect(feedback).toBeHidden({ timeout: 6000 });
});

test("learning rating feedback controls stay fully inside the card on narrow mobile widths",async({page})=>{
  const card=await revealLearningCard(page,"en");
  const grid=card.locator(".rating-grid");
  for(const viewport of [{width:390,height:844},{width:360,height:844},{width:320,height:844}]){
    await page.setViewportSize(viewport);
    await expect(grid).toBeVisible();
    const metrics=await grid.evaluate(el=>{
      const gridRect=el.getBoundingClientRect();
      const cardRect=el.closest(".learning-card").getBoundingClientRect();
      const buttons=[...el.querySelectorAll("button")].map(button=>{
        const r=button.getBoundingClientRect();
        return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,visible:r.width>0&&r.height>0};
      });
      return {left:gridRect.left,right:gridRect.right,cardLeft:cardRect.left,cardRight:cardRect.right,buttons};
    });
    expect(metrics.buttons).toHaveLength(4);
    expect(metrics.left).toBeGreaterThanOrEqual(metrics.cardLeft-1);
    expect(metrics.right).toBeLessThanOrEqual(metrics.cardRight+1);
    expect(metrics.left).toBeGreaterThanOrEqual(0);
    expect(metrics.right).toBeLessThanOrEqual(viewport.width);
    for(const button of metrics.buttons){
      expect(button.visible).toBe(true);
      expect(button.left).toBeGreaterThanOrEqual(metrics.left-1);
      expect(button.right).toBeLessThanOrEqual(metrics.right+1);
      expect(button.width).toBeGreaterThanOrEqual(44);
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.left).toBeGreaterThanOrEqual(0);
      expect(button.right).toBeLessThanOrEqual(viewport.width);
    }
    const navTop = await page.locator(".experience-nav").evaluate(el => el.getBoundingClientRect().top);
    expect(Math.max(...metrics.buttons.map(button => button.bottom))).toBeLessThanOrEqual(navTop + 1);
  }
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


test("clicking Good keeps the existing rating and session-feedback flow", async ({ page }) => {
      await enterLearning(page);
      const card = page.locator("#root .learning-card");
      await expect(card).toBeVisible({ timeout: 20000 });
      const front = card.locator(".learning-card-front");
      const geometry = await front.evaluate((face) => {
        const row = face.querySelector(".kanji-row");
        const glyph = face.querySelector(".kanji-display");
        const audio = face.querySelector(".kanji-audio-control");
        if (!(row instanceof HTMLElement) || !(glyph instanceof HTMLElement) || !(audio instanceof HTMLElement)) {
          throw new Error("Kanji centering geometry is incomplete");
        }
        const r = row.getBoundingClientRect();
        const g = glyph.getBoundingClientRect();
        const a = audio.getBoundingClientRect();
        return {
          rowCenter: r.left + r.width / 2,
          glyphCenter: g.left + g.width / 2,
          audioPosition: getComputedStyle(audio).position,
          overlap: g.left < a.right && g.right > a.left && g.top < a.bottom && g.bottom > a.top,
          hasHorizontalOverflow: face.scrollWidth > face.clientWidth + 1,
        };
      });
      expect(Math.abs(geometry.glyphCenter - geometry.rowCenter)).toBeLessThanOrEqual(1);
      expect(geometry.audioPosition).toBe("absolute");
      expect(geometry.overlap).toBe(false);
      expect(geometry.hasHorizontalOverflow).toBe(false);

      await front.locator(".button.primary.wide").click();
      await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
      await expect(card.locator(".learning-back-footer .rating-prompt")).toHaveText(
        language === "fa" ? "چقدر خوب به یاد آوردی؟" : "How well did you recall it?",
      );
      await expect(card.locator(".learning-card-back > .card-topline")).toHaveCount(0);
      const ratingButtons = card.locator(".rating-grid .rating");
      await expect(ratingButtons).toHaveCount(4);
      const ratingOrder = await ratingButtons.evaluateAll((buttons) =>
        buttons.map((button) => {
          const rating = [...button.classList].find((name) => /^rating-(again|hard|good|easy)$/.test(name));
          return rating?.slice("rating-".length);
        }),
      );
      expect(ratingOrder).toEqual(["again", "hard", "good", "easy"]);
      for (let index = 0; index < 4; index += 1) {
        const interval = card.locator(".rating-grid .rating-interval").nth(index);
        await expect(interval).not.toHaveText("—", { timeout: 10000 });
      }
    } finally {
      await context.close();
    }
  }
});


test("Learning-card vocabulary distinguishes offline failure from a valid empty result and can retry", async ({ page }) => {
  let offlineRequests = 0;
  let emptyResultRequests = 0;
  let allowEmptyResult = false;
  await page.route("https://kanjiapi.dev/v1/words/**", async route => {
    if (!allowEmptyResult) {
      offlineRequests++;
      await route.fulfill({
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "X-Kanji5-Offline-Fallback": "1",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Expose-Headers": "X-Kanji5-Offline-Fallback"
        },
        body: JSON.stringify({ error: "offline-content-unavailable" })
      });
      return;
    }
    emptyResultRequests++;
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      body: "[]"
    });
  });
  await page.addInitScript(() => localStorage.setItem("kanji5-ui-language", "en"));
  await page.goto("/");
  await enterLearning(page);
  const card = page.locator("#root .learning-card");
  await expect(card).toBeVisible({ timeout: 20000 });
  await card.getByRole("button", { name: /Reveal meaning & readings|Show answer|Show kanji information/ }).click();
  await expect(card).toHaveClass(/is-revealed/);
  await goToBackPage(page, card, 1);
  const examples = card.locator(".learning-back-page.active .examples");
  await expect(examples.locator(".learning-examples-error")).toBeVisible({ timeout: 10000 });
  await expect(examples.locator(".learning-examples-empty")).toHaveCount(0);
  const retry = examples.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  expect(offlineRequests).toBeGreaterThan(0);
  allowEmptyResult = true;
  await retry.click();
  await expect(examples.locator(".learning-examples-empty")).toHaveText("No vocabulary examples are available for this kanji.");
  await expect(examples.locator(".learning-examples-error")).toHaveCount(0);
  expect(emptyResultRequests).toBeGreaterThan(0);
});


test("prepared mnemonic payload is deferred until the mnemonic page is opened", async ({ page }) => {
  const requests = [];
  page.on("request", request => {
    if (/prepared-mnemonic-core/.test(request.url())) requests.push(request.url());
  });
  await routeExamples(page, 2);
  const card = await revealLearningCard(page, "en");
  await card.locator(".learning-back-footer .rating-good").click();
  const feedback = page.locator(".session-feedback");
  await expect(feedback).toBeVisible({ timeout: 10000 });
  await expect(feedback.locator("button, details, .insights")).toHaveCount(0);
  await expect(feedback).toBeHidden({ timeout: 6000 });
});

      await enterLearning(page);

      const card = page.locator("#root .learning-card");
      await expect(card).toBeVisible({ timeout: 10000 });
      await card.locator(".learning-card-front .button.primary.wide").click();
      await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
      // Measure touch targets after the 3D flip has settled, not while perspective rotation
      // temporarily narrows their rendered bounding boxes.
      await page.waitForFunction(() => {
        const flip = document.querySelector(".learning-card-flip");
        if (!flip) return false;
        const transform = new DOMMatrixReadOnly(getComputedStyle(flip).transform);
        return Math.abs(transform.m11 + 1) < 0.001;
      });

      const ratings = card.locator(".learning-back-footer .rating-grid .rating");
      await expect(ratings).toHaveCount(4);
      for (const rating of await ratings.all()) {
        const bounds = await rating.boundingBox();
        expect(bounds, "Each review button must have measurable rendered bounds").not.toBeNull();
        expect(bounds.width, `Review button ${await rating.innerText()} at ${scenario.viewport.width}x${scenario.viewport.height} (${scenario.language}, ${scenario.theme}) must be at least 44px wide; got ${bounds.width.toFixed(2)}px`).toBeGreaterThanOrEqual(44);
        expect(bounds.height, "Review buttons should be at least 44px tall where practical").toBeGreaterThanOrEqual(44);
        await expect(rating).toBeEnabled();
      }

      await ratings.nth(0).focus();
      await expect(ratings.nth(0)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(ratings.nth(1)).toBeFocused();
      const focus = await ratings.nth(1).evaluate(element => {
        const style = getComputedStyle(element);
        return {
          outlineStyle: style.outlineStyle,
          outlineWidth: Number.parseFloat(style.outlineWidth),
        };
      });
      expect(focus.outlineStyle).not.toBe("none");
      expect(focus.outlineWidth).toBeGreaterThanOrEqual(2);
    } finally {
      await context.close();
    }
  }
});
