import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";

const outputRoot = path.resolve("test-results/design-system-visual-coverage");

function safeName(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
}

async function createCapture(page, testInfo) {
  const folder = path.join(outputRoot, safeName(testInfo.title));
  await fs.mkdir(folder, { recursive: true });
  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    commit: process.env.AUDIT_COMMIT_SHA || null,
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:4173",
    screenshots: [],
    pageErrors: [],
  };

  page.on("pageerror", error => report.pageErrors.push(error?.stack || String(error)));

  const persist = async () => {
    await fs.writeFile(path.join(folder, "report.json"), JSON.stringify(report, null, 2) + "\n");
  };

  const capture = async (name) => {
    await page.evaluate(async () => { await document.fonts.ready; });
    const file = path.join(folder, safeName(name) + ".png");
    await page.screenshot({
      path: file,
      fullPage: false,
      animations: "disabled",
      caret: "hide",
    });
    const state = await page.evaluate(() => {
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return style.display !== "none" && style.visibility !== "hidden" &&
          Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
      };
      const dialog = [...document.querySelectorAll('[role="dialog"], dialog')]
        .filter(visible)
        .map(element => (element.getAttribute("aria-label") ||
          element.querySelector("h1,h2,h3")?.textContent ||
          element.className || element.tagName).toString().trim());
      const dictionary = document.querySelector(".dictionary-page");
      const dictionaryControls = dictionary?.querySelector(".dictionary-controls");
      const firstKanji = dictionary?.querySelector(".kanji-catalog-tile");
      const topicTrigger = dictionary?.querySelector(".dictionary-topic-filter-trigger");
      const topicDialog = dictionary?.querySelector(".dictionary-topic-dialog");
      const advancedFilters = dictionary?.querySelector("details.dictionary-advanced-filters");
      const dictionarySearch = dictionary?.querySelector(".dictionary-page-search input");
      const bounds = (element) => {
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height), bottom: Math.round(rect.bottom) };
      };
      const activeDictionaryFilters = [...(dictionary?.querySelectorAll(".dictionary-active-filters .badge") ?? [])]
        .map(element => element.textContent?.trim() ?? "");
      const activeView = dictionary?.querySelector(".dictionary-view-button[aria-pressed='true'] .dictionary-view-label")?.textContent?.trim() ?? null;
      const card = document.querySelector(".learning-card");
      const activeBackPage = card?.querySelector(".learning-answer-layout");
      const dictionaryContent = document.querySelector(".dictionary-card-content");
      return {
        title: document.title,
        language: document.documentElement.lang,
        direction: document.documentElement.dir,
        theme: document.documentElement.dataset.theme || null,
        viewport: { width: innerWidth, height: innerHeight },
        document: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight },
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        bodyBackground: getComputedStyle(document.body).backgroundColor,
        visibleDialogs: dialog,
        learningCardRevealed: Boolean(card?.classList.contains("is-revealed")),
        activeLearningPage: card?.classList.contains("is-revealed") && activeBackPage ? "single-surface" : null,
        activeDictionarySection: dictionaryContent?.getAttribute("data-active-section") || null,
        dictionaryControls: dictionary ? {
          bounds: bounds(dictionaryControls),
          firstKanjiTop: firstKanji ? Math.round(firstKanji.getBoundingClientRect().top) : null,
          gapToFirstKanji: dictionaryControls && firstKanji
            ? Math.round(firstKanji.getBoundingClientRect().top - dictionaryControls.getBoundingClientRect().bottom)
            : null,
          query: dictionarySearch?.value ?? "",
          activeJlpt: dictionary.querySelector(".dictionary-filter-button.active")?.textContent?.trim() ?? null,
          activeFilters: activeDictionaryFilters,
          advancedFiltersOpen: Boolean(advancedFilters?.open),
          topicPickerOpen: Boolean(topicDialog?.open),
          selectedTopic: topicTrigger?.textContent?.trim() ?? null,
          topicQuery: dictionary.querySelector(".dictionary-topic-search-input")?.value ?? "",
          sorting: dictionary.querySelector(".dictionary-sort select")?.value ?? null,
          viewMode: activeView,
        } : null,
      };
    });
    report.screenshots.push({
      name,
      // This maps directly to the directory layout in the uploaded CI artifact.
      file: path.join("design-system-visual-coverage", path.relative(outputRoot, file)),
      ...state,
    });
    await persist();
  };

  return { capture, report, persist };
}

async function startApp(page, { language = "en", theme = "light" } = {}) {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.emulateMedia({ colorScheme: theme === "system" ? "dark" : theme, reducedMotion: "reduce" });
  await page.addInitScript(({ language: initialLanguage, theme: initialTheme }) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("kanji5-ui-language", initialLanguage);
    localStorage.setItem("kanji5-theme", initialTheme);
    localStorage.setItem("kanji5-onboarding-v2", "complete");
  }, { language, theme });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  const todayHome = page.locator(".today-home");
  await page.locator(".experience-nav .experience-tab").nth(0).click();
  await expect(todayHome).toBeHidden({ timeout: 15000 });
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
}

test("visual coverage: onboarding steps, selected states, RTL-sized layouts and system theme", async ({ page }, testInfo) => {
  test.setTimeout(180000);
  const audit = await createCapture(page, testInfo);
  try {
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.addInitScript(() => {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem("kanji5-ui-language", "en");
      localStorage.setItem("kanji5-theme", "system");
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const onboarding = page.locator('[data-testid="onboarding-flow"]');
    await expect(onboarding).toBeVisible({ timeout: 30000 });

    await audit.capture("onboarding-welcome-system-dark-desktop");
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForTimeout(80);
    await audit.capture("onboarding-welcome-system-light-desktop");
    await onboarding.getByRole("button", { name: "فارسی", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await audit.capture("onboarding-welcome-persian-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("onboarding-welcome-persian-mobile");
    await onboarding.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await audit.capture("onboarding-welcome-mobile");
    await page.setViewportSize({ width: 320, height: 740 });
    await audit.capture("onboarding-welcome-320px");
    await page.setViewportSize({ width: 1440, height: 960 });

    await onboarding.getByRole("button", { name: /Set up my first session/ }).click();
    await expect(onboarding.getByRole("heading", { name: "How you learn each kanji" })).toBeVisible();
    await audit.capture("onboarding-learning-loop-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("onboarding-learning-loop-mobile");
    await page.setViewportSize({ width: 1440, height: 960 });
    await onboarding.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(onboarding.getByRole("heading", { name: "Where should we start?" })).toBeVisible();
    await audit.capture("onboarding-starting-point-unselected");

    await onboarding.locator(".kanji5-onboarding-choice").nth(0).click();
    await audit.capture("onboarding-starting-point-beginner-selected");
    await onboarding.locator(".kanji5-onboarding-choice").nth(2).click();
    await audit.capture("onboarding-starting-point-placement-selected");
    await page.setViewportSize({ width: 390, height: 844 });
    await onboarding.getByRole("button", { name: "فارسی", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await audit.capture("onboarding-starting-point-placement-selected-persian-mobile");
    await onboarding.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await page.setViewportSize({ width: 1440, height: 960 });
    await onboarding.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(onboarding.locator(".kanji5-onboarding-question-meta")).toContainText("Question 1 / 20", { timeout: 20000 });
    await expect(onboarding.locator(".kanji5-onboarding-option").first()).toBeVisible();
    await audit.capture("onboarding-placement-question-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("onboarding-placement-question-mobile");
    await onboarding.getByRole("button", { name: "فارسی", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await audit.capture("onboarding-placement-question-persian-mobile");
    await onboarding.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await page.setViewportSize({ width: 320, height: 740 });
    await audit.capture("onboarding-placement-question-320px");
    await page.setViewportSize({ width: 1440, height: 960 });

    for (let index = 0; index < 20; index += 1) {
      await onboarding.locator(".kanji5-onboarding-option").first().click();
      if (index < 19) {
        await expect(onboarding.locator(".kanji5-onboarding-question-meta")).toContainText(
          "Question " + (index + 2) + " / 20",
          { timeout: 10000 },
        );
      }
    }
    await expect(onboarding.getByRole("heading", { name: "Here is a suggested starting point" })).toBeVisible({ timeout: 15000 });
    await audit.capture("onboarding-placement-result-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("onboarding-placement-result-mobile");
    await onboarding.getByRole("button", { name: "فارسی", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await audit.capture("onboarding-placement-result-persian-mobile");
    await onboarding.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await page.setViewportSize({ width: 1440, height: 960 });
    await onboarding.getByRole("button", { name: /Use this starting point/ }).click();
    await expect(onboarding.getByRole("heading", { name: "How many new kanji each day?" })).toBeVisible();
    await audit.capture("onboarding-daily-rhythm");
    await onboarding.getByRole("button", { name: /^10 new kanji$/ }).click();
    await audit.capture("onboarding-daily-rhythm-selected");
    await page.setViewportSize({ width: 390, height: 844 });
    await onboarding.getByRole("button", { name: "فارسی", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await audit.capture("onboarding-daily-rhythm-selected-persian-mobile");
    await onboarding.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await page.setViewportSize({ width: 1440, height: 960 });
    await onboarding.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(onboarding.getByRole("heading", { name: "An account is optional" })).toBeVisible();
    await audit.capture("onboarding-guest-first-account-step-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("onboarding-guest-first-account-step-mobile");
    await page.setViewportSize({ width: 320, height: 740 });
    await audit.capture("onboarding-guest-first-account-step-320px");
    await onboarding.getByRole("button", { name: "فارسی", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await audit.capture("onboarding-guest-first-account-step-persian-320px");
  } finally {
    await audit.persist();
  }
  expect(audit.report.pageErrors, "Uncaught browser errors during onboarding visual coverage").toEqual([]);
});

test("visual coverage: single-surface Learning back and Dictionary detail destinations", async ({ page }, testInfo) => {
  test.setTimeout(180000);
  const audit = await createCapture(page, testInfo);
  try {
    await startApp(page, { language: "en", theme: "light" });
    const card = page.locator("#root .learning-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect.poll(() => page.locator("style[data-rinemi-learning-card-styles]").count()).toBe(1);
    await card.locator(".learning-card-front .button.primary.wide").click();
    await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
    await expect(card.locator(".learning-answer-layout")).toBeVisible();
    await audit.capture("learning-back-single-surface-desktop-light");

    for (const viewport of [
      { width: 320, height: 640, label: "320x640-light" },
      { width: 360, height: 640, label: "360x640-light" },
      { width: 390, height: 844, label: "390x844-light" },
      { width: 844, height: 390, label: "844x390-light" },
      { width: 1366, height: 768, label: "1366x768-light" },
      { width: 1440, height: 900, label: "1440x900-light" },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await expect(card.locator(".learning-answer-layout")).toBeVisible();
      await expect(card.locator(".learning-back-footer .rating-grid .rating")).toHaveCount(4);
      await audit.capture("learning-back-single-surface-" + viewport.label);

      if (viewport.width === 844 && viewport.height === 390) {
        const ratingGrid = card.locator(".learning-back-footer .rating-grid");
        await ratingGrid.evaluate(element => element.scrollIntoView({
          block: "center",
          inline: "nearest",
          behavior: "instant",
        }));
        const [ratingBounds, navigationBounds] = await Promise.all([
          ratingGrid.boundingBox(),
          page.locator(".experience-nav").boundingBox(),
        ]);
        expect(ratingBounds).not.toBeNull();
        expect(navigationBounds).not.toBeNull();
        expect(ratingBounds.y + ratingBounds.height).toBeLessThan(navigationBounds.y - 4);
        await audit.capture("learning-back-ratings-scrolled-above-navigation-844x390-light");
      }
    }

    await page.locator(".learning-answer-dictionary-link").click();
    const detail = page.locator(".dictionary-card-dialog:visible");
    await expect(detail).toBeVisible({ timeout: 20000 });
    await expect(detail.getByRole("tab", { name: "Overview", exact: true })).toHaveAttribute("aria-selected", "true");
    await audit.capture("dictionary-detail-overview-from-learning");
    for (const section of [
      { label: "Structure", panel: "#dictionary-section-panel-structure" },
      { label: "Writing", panel: "#dictionary-section-panel-writing" },
      { label: "Words", panel: "#dictionary-section-panel-vocabulary" },
      { label: "Mnemonic", panel: "#dictionary-section-panel-mnemonic" },
    ]) {
      await detail.getByRole("tab", { name: section.label, exact: true }).click();
      await expect(detail.locator(section.panel)).toBeVisible();
      await audit.capture("dictionary-detail-" + section.label.toLowerCase() + "-from-learning");
    }
  } finally {
    await audit.persist();
  }
  expect(audit.report.pageErrors, "Uncaught browser errors during simplified Learning/Dictionary visual coverage").toEqual([]);
});

test("visual coverage: simplified Learning back across themes, breakpoints and rating feedback", async ({ page }, testInfo) => {
  test.setTimeout(180000);
  const audit = await createCapture(page, testInfo);
  try {
    await startApp(page, { language: "fa", theme: "light" });
    const card = page.locator("#root .learning-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await audit.capture("learning-front-mobile-persian-light");
    await page.setViewportSize({ width: 1440, height: 960 });

    await page.locator(".header-menu-trigger").click();
    const menu = page.locator("#header-tools-menu");
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: "تیره", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await audit.capture("learning-front-desktop-persian-dark");

    await card.locator(".learning-card-front .button.primary.wide").click();
    await expect(card).toHaveClass(/is-revealed/, { timeout: 10000 });
    await expect(card.locator(".learning-answer-layout")).toBeVisible();
    await audit.capture("learning-back-single-surface-desktop-persian-dark");

    for (const viewport of [
      { width: 320, height: 640, label: "320x640" },
      { width: 360, height: 640, label: "360x640" },
      { width: 390, height: 844, label: "390x844" },
      { width: 844, height: 390, label: "844x390" },
      { width: 1366, height: 768, label: "1366x768" },
      { width: 1440, height: 900, label: "1440x900" },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await expect(card.locator(".learning-answer-layout")).toBeVisible();
      await expect(card.locator(".learning-back-footer .rating-grid .rating")).toHaveCount(4);
      await audit.capture("learning-back-single-surface-" + viewport.label + "-persian-dark");
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const feedback = page.locator(".session-feedback");
    await card.locator(".learning-back-footer .rating-good").click();
    try {
      await expect(feedback).toBeVisible({ timeout: 15000 });
      await audit.capture("learning-session-feedback-after-good-rating");
    } catch (error) {
      const diagnostics = await page.evaluate(() => ({
        visibleFeedback: Boolean(document.querySelector(".session-feedback")),
        experience: [...document.querySelectorAll(".experience-tab")].map(tab => ({ label: tab.textContent, current: tab.getAttribute("aria-current") })),
        todayVisible: Boolean(document.querySelector(".today-home")),
        learningVisible: Boolean(document.querySelector(".learning-card")),
        session: window.__KANJI5_V16_SESSION_API__?.getSession?.() ?? null,
        review: window.__KANJI5_REVIEW_RUNTIME__?.snapshot?.() ?? null,
        snapshot: window.__KANJI5_V19_V2_LAST_SNAPSHOT__ ? {
          session: window.__KANJI5_V19_V2_LAST_SNAPSHOT__.session,
          learning: window.__KANJI5_V19_V2_LAST_SNAPSHOT__.learning,
          sessionSummary: window.__KANJI5_V19_V2_LAST_SNAPSHOT__.sessionSummary,
        } : null,
      }));
      throw new Error("Session feedback did not appear after a Learning rating. Runtime diagnostics: " + JSON.stringify(diagnostics) + ". Original: " + String(error));
    }
  } finally {
    await audit.persist();
  }
  expect(audit.report.pageErrors, "Uncaught browser errors during simplified Learning visual coverage").toEqual([]);
});

test("visual coverage: dictionary filters, empty results, detail tabs, dark mode and narrow layouts", async ({ page }, testInfo) => {
  test.setTimeout(180000);
  const audit = await createCapture(page, testInfo);
  try {
    await startApp(page, { language: "en", theme: "light" });
    const nav = page.locator(".experience-nav .experience-tab");
    await expect(nav).toHaveCount(3);
    await nav.nth(2).click();
    await expect(page.locator(".dictionary-page")).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".kanji-catalog-tile").first()).toBeVisible({ timeout: 15000 });
    await audit.capture("dictionary-catalog-desktop-light");

    const advancedFilters = page.locator("details.dictionary-advanced-filters");
    if (await advancedFilters.count()) {
      await advancedFilters.locator("summary").click();
      await expect(advancedFilters).toHaveAttribute("open", "");
      await audit.capture("dictionary-advanced-filters-expanded-desktop-light");
      await advancedFilters.locator("summary").click();
      await expect(advancedFilters).not.toHaveAttribute("open", "");
    }

    const search = page.locator(".dictionary-page-search input");
    await search.fill("rinemi-no-matching-kanji-987654");
    await expect(page.locator(".kanji-catalog-tile")).toHaveCount(0, { timeout: 10000 });
    await audit.capture("dictionary-empty-search-results-desktop-light");
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("dictionary-empty-search-results-mobile-light");
    await page.setViewportSize({ width: 1440, height: 960 });
    await search.fill("学");
    await expect(page.locator(".kanji-catalog-tile").first()).toBeVisible({ timeout: 10000 });
    await page.locator(".kanji-catalog-tile").first().click();
    const dialog = page.locator(".dictionary-card-dialog:visible");
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await audit.capture("dictionary-detail-overview-desktop-light");

    const sections = ["structure", "writing", "vocabulary", "mnemonic"];
    for (const section of sections) {
      const tab = dialog.locator("#dictionary-section-tab-" + section);
      await expect(tab).toBeVisible();
      await tab.click();
      await expect(dialog.locator(".dictionary-card-content")).toHaveAttribute("data-active-section", section);
      await page.waitForTimeout(120);
      await audit.capture("dictionary-detail-" + section + "-desktop-light");
    }

    await page.setViewportSize({ width: 390, height: 844 });
    for (const section of ["overview", ...sections]) {
      const tab = dialog.locator("#dictionary-section-tab-" + section);
      await tab.click();
      await expect(dialog.locator(".dictionary-card-content")).toHaveAttribute("data-active-section", section);
      await page.waitForTimeout(100);
      await audit.capture("dictionary-detail-" + section + "-mobile-light");
    }
    await page.setViewportSize({ width: 320, height: 740 });
    await dialog.locator("#dictionary-section-tab-overview").click();
    await expect(dialog.locator(".dictionary-card-content")).toHaveAttribute("data-active-section", "overview");
    await audit.capture("dictionary-detail-overview-320px-light");

    await dialog.locator(".dialog-close").click();
    await expect(dialog).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.getByRole("button", { name: "More", exact: true }).click();
    const menu = page.locator("#header-tools-menu");
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: "Dark", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await audit.capture("dictionary-catalog-desktop-dark");

    await page.locator(".kanji-catalog-tile").first().click();
    const darkDialog = page.locator(".dictionary-card-dialog:visible");
    await expect(darkDialog).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("dictionary-detail-overview-mobile-dark");
    await darkDialog.locator("#dictionary-section-tab-structure").click();
    await expect(darkDialog.locator(".dictionary-card-content")).toHaveAttribute("data-active-section", "structure");
    await audit.capture("dictionary-detail-structure-mobile-dark");

    await darkDialog.locator(".dialog-close").click();
    await expect(darkDialog).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.getByRole("button", { name: "More", exact: true }).click();
    const rtlMenu = page.locator("#header-tools-menu");
    await expect(rtlMenu).toBeVisible();
    await rtlMenu.getByRole("button", { name: "فارسی", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await audit.capture("dictionary-header-menu-dark-persian");
    await page.keyboard.press("Escape");
    await expect(rtlMenu).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("dictionary-catalog-mobile-dark-persian");
    await page.locator(".kanji-catalog-tile").first().click();
    const rtlDialog = page.locator(".dictionary-card-dialog:visible");
    await expect(rtlDialog).toBeVisible();
    for (const section of ["overview", "structure", "writing", "vocabulary", "mnemonic"]) {
      await rtlDialog.locator("#dictionary-section-tab-" + section).click();
      await expect(rtlDialog.locator(".dictionary-card-content")).toHaveAttribute("data-active-section", section);
      await audit.capture("dictionary-detail-" + section + "-mobile-dark-persian");
    }
  } finally {
    await audit.persist();
  }
  expect(audit.report.pageErrors, "Uncaught browser errors during dictionary visual coverage").toEqual([]);
});

test("visual coverage: Dictionary control bar topic browsing across breakpoints, locales and themes", async ({ page }, testInfo) => {
  test.setTimeout(240000);
  const audit = await createCapture(page, testInfo);
  const topics = JSON.parse(await fs.readFile(path.resolve("frontend/src/app/kanji-topics.json"), "utf8"));
  const viewports = [
    { width: 320, height: 740 },
    { width: 360, height: 780 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 768, height: 1024 },
    { width: 1024, height: 900 },
    { width: 1280, height: 900 },
    { width: 1440, height: 960 },
  ];
  const variants = [
    { language: "en", theme: "light", prefix: "en-light", widths: viewports },
    { language: "en", theme: "dark", prefix: "en-dark", widths: viewports },
    { language: "fa", theme: "light", prefix: "fa-light", widths: viewports },
    { language: "fa", theme: "dark", prefix: "fa-dark", widths: viewports },
    { language: "en", theme: "system", prefix: "en-system", widths: [viewports[0], viewports[7]] },
  ];

  const openDictionary = async (language, theme) => {
    await startApp(page, { language, theme });
    const nav = page.locator(".experience-nav .experience-tab");
    await expect(nav).toHaveCount(3);
    await nav.nth(2).click();
    await expect(page.locator(".dictionary-page")).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".dictionary-controls")).toBeVisible();
  };

  try {
    for (const variant of variants) {
      await openDictionary(variant.language, variant.theme);
      for (const viewport of variant.widths) {
        await page.setViewportSize(viewport);
        await expect(page.locator(".dictionary-controls")).toBeVisible();
        const dimensions = await page.evaluate(() => ({
          viewport: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          controlWidth: Math.round(document.querySelector(".dictionary-controls")?.getBoundingClientRect().width ?? 0),
        }));
        expect(dimensions.documentWidth, variant.prefix + " horizontal overflow at " + viewport.width + "px").toBeLessThanOrEqual(viewport.width + 1);
        expect(dimensions.controlWidth, variant.prefix + " controls should fill their content area").toBeGreaterThan(0);
        await audit.capture("dictionary-controlbar-" + variant.prefix + "-" + viewport.width);
      }

      for (const width of (variant.theme === "system" ? [320, 1440] : [320, 390, 1440])) {
        await page.setViewportSize(width === 1440 ? { width, height: 960 } : { width, height: width === 320 ? 740 : 844 });
        const advanced = page.locator("details.dictionary-advanced-filters");
        if (!(await advanced.evaluate(element => element.open))) await advanced.locator("summary").click();
        await expect(advanced).toHaveAttribute("open", "");
        // The shared Dictionary visual scenario captures the advanced panel; keep its interaction assertion here without another expensive screenshot.
        const topicTrigger = page.locator(".dictionary-topic-filter-trigger");
        await topicTrigger.click();
        const dialog = page.locator(".dictionary-topic-dialog");
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('[data-topic-id="all"]')).toHaveAttribute("aria-pressed", "true");
        await expect(dialog.locator(".dictionary-topic-option[data-topic-id]:not([data-topic-id='all'])")).toHaveCount(24);
        const dialogLayout = await dialog.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const list = element.querySelector(".dictionary-topic-browser-list");
          const search = element.querySelector(".dictionary-topic-search-input");
          const allOption = element.querySelector('[data-topic-id="all"]');
          const bounds = (node) => {
            if (!(node instanceof HTMLElement)) return null;
            const r = node.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
          };
          return {
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            dialog: bounds(element),
            list: bounds(list),
            listOverflowY: list ? getComputedStyle(list).overflowY : "",
            search: bounds(search),
            allOption: bounds(allOption),
            documentWidth: document.documentElement.scrollWidth,
          };
        });
        expect(dialogLayout.dialog.width, "Topic picker must have a rendered width").toBeGreaterThan(0);
        expect(dialogLayout.dialog.height, "Topic picker must have a rendered height").toBeGreaterThan(0);
        expect(dialogLayout.dialog.left, "Topic picker must not clip past the left viewport edge").toBeGreaterThanOrEqual(-1);
        expect(dialogLayout.dialog.right, "Topic picker must not clip past the right viewport edge").toBeLessThanOrEqual(dialogLayout.viewportWidth + 1);
        expect(dialogLayout.dialog.top, "Topic picker must not clip past the top viewport edge").toBeGreaterThanOrEqual(-1);
        expect(dialogLayout.dialog.bottom, "Topic picker must not clip past the bottom viewport edge").toBeLessThanOrEqual(dialogLayout.viewportHeight + 1);
        expect(dialogLayout.search?.height ?? 0, "Topic search must stay visible").toBeGreaterThan(0);
        expect(dialogLayout.allOption?.height ?? 0, "All-topics option must stay visible").toBeGreaterThan(0);
        expect(dialogLayout.list?.height ?? 0, "Topic list must retain a scrollable content region").toBeGreaterThan(40);
        expect(dialogLayout.listOverflowY).toMatch(/auto|scroll/);
        expect(dialogLayout.documentWidth, "Topic picker must not create horizontal page overflow").toBeLessThanOrEqual(dialogLayout.viewportWidth + 1);
        await audit.capture("dictionary-topic-picker-" + variant.prefix + "-" + width);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(topicTrigger).toBeFocused();
        await advanced.locator("summary").click();
        await expect(advanced).not.toHaveAttribute("open", "");
      }
    }

    // English interaction: browse every topic without typing, verify filtering, and keep
    // the existing Dictionary query/JLPT/grade/mastery intersection authoritative.
    await openDictionary("en", "light");
    await page.setViewportSize({ width: 320, height: 740 });
    const advanced = page.locator("details.dictionary-advanced-filters");
    await advanced.locator("summary").click();
    await expect(advanced).toHaveAttribute("open", "");
    const topicTrigger = page.locator(".dictionary-topic-filter-trigger");
    await topicTrigger.click();
    const dialog = page.locator(".dictionary-topic-dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".dictionary-topic-option[data-topic-id]:not([data-topic-id='all'])")).toHaveCount(topics.topics.length);
    await expect(dialog.locator('[data-topic-id="all"]')).toBeVisible();
    const browseList = dialog.locator(".dictionary-topic-browser-list");
    const scrollMetrics = await browseList.evaluate(element => ({ scrollHeight: element.scrollHeight, clientHeight: element.clientHeight }));
    expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight);
    for (const topic of topics.topics) {
      const option = dialog.locator('[data-topic-id="' + topic.id + '"]');
      await option.scrollIntoViewIfNeeded();
      await expect(option, "Browseable topic " + topic.id).toBeVisible();
    }
    await dialog.locator(".dictionary-topic-browser-list").evaluate(element => { element.scrollTop = 0; });
    await audit.capture("dictionary-topic-picker-en-light-full-browse-320");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setViewportSize({ width: 1440, height: 960 });

    const topicSearch = dialog.locator(".dictionary-topic-search-input");
    await topicSearch.fill("plants");
    await expect(dialog.locator(".dictionary-topic-option[data-topic-id]:not([data-topic-id='all'])")).toHaveCount(1);
    await expect(dialog.locator('[data-topic-id="plants"]')).toHaveAttribute("aria-pressed", "false");
    await audit.capture("dictionary-topic-picker-en-light-query");
    await topicSearch.fill("not-a-real-topic-987654");
    await expect(dialog.getByRole("status")).toContainText("No topics match this search.");
    await audit.capture("dictionary-topic-picker-en-light-empty-query");
    await topicSearch.fill("");
    await expect(dialog.locator(".dictionary-topic-option[data-topic-id]:not([data-topic-id='all'])")).toHaveCount(24);
    await expect(dialog.locator('[data-topic-id="all"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(topicTrigger).toBeFocused();

    await topicTrigger.click();
    await dialog.locator('[data-topic-id="plants"]').click();
    await expect(dialog).toBeHidden();
    await expect(topicTrigger).toContainText("Plants & trees");
    await expect(topicTrigger).toBeFocused();
    await expect(page.locator(".dictionary-active-filters")).toContainText("Plants & trees");
    await audit.capture("dictionary-topic-selected-en-light-1440");
    await topicTrigger.click();
    await expect(dialog.locator('[data-topic-id="plants"]')).toHaveAttribute("aria-pressed", "true");
    await audit.capture("dictionary-topic-picker-en-light-selected-state");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(topicTrigger).toBeFocused();

    const search = page.locator(".dictionary-page-search input");
    await search.fill("学");
    const levelButtons = page.locator(".dictionary-level-filter .dictionary-filter-button");
    for (const level of ["All", "N5", "N4", "N3", "N2", "N1"]) {
      await levelButtons.filter({ hasText: new RegExp("^" + level + "$") }).click();
      await expect(page.locator(".dictionary-filter-button.active")).toHaveText(level);
    }
    await levelButtons.filter({ hasText: /^N5$/ }).click();
    const advancedSelects = advanced.locator(".dictionary-select-filter select");
    await advancedSelects.nth(0).selectOption("learning");
    await advancedSelects.nth(1).selectOption("1");
    await expect(advanced.locator(".dictionary-filter-count")).toHaveText("3");
    await expect(page.locator(".dictionary-count")).toContainText("/");
    await audit.capture("dictionary-intersection-en-light-1440");

    // All topics clears only topic state; query, JLPT, grade and mastery remain.
    await topicTrigger.click();
    await expect(dialog.locator('[data-topic-id="plants"]')).toHaveAttribute("aria-pressed", "true");
    await dialog.locator('[data-topic-id="all"]').click();
    await expect(dialog).toBeHidden();
    await expect(topicTrigger).toContainText("All topics");
    await expect(topicTrigger).toBeFocused();
    await expect(search).toHaveValue("学");
    await expect(page.locator(".dictionary-filter-button.active")).toHaveText("N5");
    await expect(advancedSelects.nth(0)).toHaveValue("learning");
    await expect(advancedSelects.nth(1)).toHaveValue("1");
    await expect(advanced.locator(".dictionary-filter-count")).toHaveText("2");
    await audit.capture("dictionary-all-topics-preserves-other-filters");

    // Re-select the topic, then test independent active-chip removal separately.
    await topicTrigger.click();
    await dialog.locator('[data-topic-id="plants"]').click();
    await expect(topicTrigger).toContainText("Plants & trees");
    await expect(advanced.locator(".dictionary-filter-count")).toHaveText("3");
    await audit.capture("dictionary-topic-reselected-with-other-filters");

    // Removing a single active topic chip preserves all the other filters.
    await page.locator(".dictionary-active-filters .badge").filter({ hasText: "Plants & trees" }).click();
    await expect(topicTrigger).toContainText("All topics");
    await expect(search).toHaveValue("学");
    await expect(page.locator(".dictionary-filter-button.active")).toHaveText("N5");
    await expect(advancedSelects.nth(0)).toHaveValue("learning");
    await expect(advancedSelects.nth(1)).toHaveValue("1");
    await audit.capture("dictionary-topic-chip-removed-preserves-other-filters");

    await advanced.locator("button").filter({ hasText: "Clear extra filters" }).click();
    await expect(advancedSelects.nth(0)).toHaveValue("all");
    await expect(advancedSelects.nth(1)).toHaveValue("all");
    await expect(topicTrigger).toContainText("All topics");
    await expect(search).toHaveValue("学");
    await expect(page.locator(".dictionary-filter-button.active")).toHaveText("N5");
    await expect(advanced.locator(".dictionary-filter-count")).toHaveCount(0);
    await audit.capture("dictionary-clear-advanced-preserves-query-jlpt");
    await page.locator(".dictionary-clear-all-filters").click();
    await expect(search).toHaveValue("");
    await expect(page.locator(".dictionary-filter-button.active")).toHaveText("All");
    await expect(page.locator(".dictionary-active-filters")).toHaveCount(0);
    await advanced.locator("summary").click();
    await expect(advanced).not.toHaveAttribute("open", "");

    const sort = page.locator(".dictionary-sort select");
    for (const value of ["level-asc", "level-desc", "mastery-desc", "mastery-asc", "order"]) {
      await sort.selectOption(value);
      await expect(sort).toHaveValue(value);
    }
    const viewButtons = page.locator(".dictionary-view-toggle .dictionary-view-button");
    await expect(viewButtons).toHaveCount(2);
    await viewButtons.filter({ hasText: "Detailed" }).click();
    await expect(viewButtons.filter({ hasText: "Detailed" })).toHaveAttribute("aria-pressed", "true");
    await audit.capture("dictionary-view-detailed-en-light-1440");
    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("dictionary-view-detailed-en-light-390");
    await viewButtons.filter({ hasText: "Matrix" }).click();
    await expect(viewButtons.filter({ hasText: "Matrix" })).toHaveAttribute("aria-pressed", "true");
    await page.setViewportSize({ width: 1440, height: 960 });
    await search.fill("rinemi-no-matching-kanji-987654");
    await expect(page.locator(".kanji-catalog-tile")).toHaveCount(0);
    await audit.capture("dictionary-empty-search-en-light");
    await page.locator(".dictionary-search-clear").click();
    await expect(page.locator(".kanji-catalog-tile").first()).toBeVisible();

    // Persian topic search matches only the currently active UI language.
    await openDictionary("fa", "light");
    await page.setViewportSize({ width: 390, height: 844 });
    const faAdvanced = page.locator("details.dictionary-advanced-filters");
    await faAdvanced.locator("summary").click();
    const faTrigger = page.locator(".dictionary-topic-filter-trigger");
    await faTrigger.click();
    const faDialog = page.locator(".dictionary-topic-dialog");
    const faSearch = faDialog.locator(".dictionary-topic-search-input");
    await faSearch.fill("گیاهان");
    await expect(faDialog.locator(".dictionary-topic-option[data-topic-id]:not([data-topic-id='all'])")).toHaveCount(1);
    await expect(faDialog.locator('[data-topic-id="plants"]')).toContainText("گیاهان و درختان");
    await audit.capture("dictionary-topic-picker-fa-light-query");
    await faSearch.fill("");
    await faDialog.locator('[data-topic-id="plants"]').click();
    await expect(faTrigger).toContainText("گیاهان و درختان");
    await expect(page.locator(".dictionary-active-filters")).toContainText("گیاهان و درختان");
    await audit.capture("dictionary-topic-selected-fa-light");

    // System theme is included separately from the explicit light/dark matrix above.
    await expect(audit.report.pageErrors, "Uncaught browser errors during Dictionary control-bar coverage").toEqual([]);
  } finally {
    await audit.persist();
  }
});

test("visual evidence: Learning Card front keeps session and card context distinct", async ({ page }, testInfo) => {
  test.setTimeout(90000);
  const audit = await createCapture(page, testInfo);
  try {
    await startApp(page, { language: "en", theme: "light" });
    const card = page.locator("#root .learning-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".learning-session-context strong")).toHaveText("Recommended learning");
    await expect(card.locator(".learning-context-label")).toHaveText("Active recall");
    await expect(card.locator(".learning-card-front .kanji-display")).toBeVisible();
    await expect(card.locator(".learning-card-front .button.primary.wide")).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await audit.capture("learning-front-mobile-390x844-light-after");
    await page.setViewportSize({ width: 1440, height: 960 });
    await audit.capture("learning-front-desktop-1440x960-light-after");
  } finally {
    await audit.persist();
  }
  expect(audit.report.pageErrors, "Uncaught browser errors during Learning Card hierarchy capture").toEqual([]);
});
