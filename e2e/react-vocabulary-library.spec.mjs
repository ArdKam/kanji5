import { test, expect } from "@playwright/test";

async function clean(page, language = "en") {
  await page.addInitScript(value => localStorage.setItem("kanji5-ui-language", value), language);
  await page.goto("/");
  await page.evaluate(value => {
    for (const key of Object.keys(localStorage)) if (key.startsWith("kanji5-")) localStorage.removeItem(key);
    localStorage.setItem("kanji5-ui-language", value);
    localStorage.setItem("kanji5-onboarding-v2", "complete");
    sessionStorage.clear();
  }, language);
  await page.reload();
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
}

async function openVocabulary(page, label = "Vocabulary", moreLabel = "More") {
  await page.getByRole("button", { name: moreLabel, exact: true }).click();
  const menu = page.locator("#header-tools-menu");
  await expect(menu).toHaveClass(/open/);
  await menu.getByRole("button", { name: label, exact: true }).click();
  const library = page.locator(".vocabulary-library");
  await expect(library).toBeVisible({ timeout: 15000 });
  return library;
}

test("Vocabulary Library searches, retrieves readings, and persists evidence through the shared store", async ({ page }) => {
  await clean(page, "en");
  const library = await openVocabulary(page);
  await expect(library.locator(".vocabulary-row").first()).toBeVisible({ timeout: 20000 });
  await expect(library).toContainText("JMdict");
  const undersized = await library.locator("button:visible").evaluateAll(nodes => nodes.map(node => ({
    label: node.getAttribute("aria-label") || (node.textContent || "").trim(),
    height: node.getBoundingClientRect().height,
  })).filter(button => button.height < 44));
  expect(undersized, JSON.stringify(undersized)).toEqual([]);
  await page.screenshot({ path: "test-results/vocabulary-library-en-desktop.png", fullPage: true });

  const search = library.locator(".vocabulary-search input");
  await search.fill("school");
  const schoolRow = library.locator(".vocabulary-row").filter({ hasText: "学校" });
  await expect(schoolRow).toHaveCount(1);
  await expect(schoolRow).toContainText("school");
  await schoolRow.click();

  await expect(library.locator(".vocabulary-detail")).toContainText("school");
  await library.getByRole("button", { name: "Practice reading", exact: true }).click();
  const answer = library.locator(".vocabulary-practice input");
  await answer.fill("がっこう");
  await library.getByRole("button", { name: "Check answer", exact: true }).click();
  await expect(library.locator(".vocabulary-feedback.correct")).toBeVisible();
  await expect(schoolRow.locator(".vocabulary-state")).toHaveText("Retrievable");

  await page.reload();
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  const reopened = await openVocabulary(page);
  const persistedSchool = reopened.locator(".vocabulary-row").filter({ hasText: "学校" });
  await expect(persistedSchool.locator(".vocabulary-state")).toHaveText("Retrievable");
});

test("Vocabulary Library provides Persian RTL presentation and responsive layout", async ({ page }) => {
  await clean(page, "fa");
  const library = await openVocabulary(page, "واژگان", "بیشتر");
  await expect(library).toHaveAttribute("dir", "rtl");
  await expect(library.getByRole("heading", { name: "واژگان", exact: true })).toBeVisible();
  await expect(library.locator(".vocabulary-row").first()).toBeVisible({ timeout: 20000 });
  const search = library.locator(".vocabulary-search input");
  await search.fill("مدرسه");
  const schoolRow = library.locator(".vocabulary-row").filter({ hasText: "学校" });
  await expect(schoolRow).toHaveCount(1);
  await schoolRow.click();
  const schoolDetail = library.locator(".vocabulary-detail");
  await expect(schoolDetail).toContainText("مدرسه");
  await expect(schoolDetail).toContainText("ترجمهٔ تدوین‌شده برای Rinemi");

  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: "test-results/vocabulary-library-fa-mobile.png", fullPage: true });
  const layout = await library.locator(".vocabulary-workspace").evaluate(node => ({
    direction: getComputedStyle(node).direction,
    columns: getComputedStyle(node).gridTemplateColumns,
    width: node.getBoundingClientRect().width,
    scrollWidth: node.scrollWidth,
  }));
  expect(layout.direction).toBe("rtl");
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width + 1);
});
