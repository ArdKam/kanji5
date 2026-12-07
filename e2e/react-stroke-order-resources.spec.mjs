import { test, expect } from "@playwright/test";

test("Settings exposes the optional offline stroke-order library without blocking the app", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kanji5-ui-language", "en");
    localStorage.setItem("kanji5-onboarding-v2", "complete");
  });

  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });

  await page.getByRole("button", { name: "More", exact: true }).click();
  const menu = page.locator("#header-tools-menu");
  await menu.getByRole("button", { name: "Settings", exact: true }).click();

  const settings = page.getByRole("dialog");
  await expect(settings).toBeVisible({ timeout: 10000 });
  const resources = settings.getByTestId("stroke-order-resource-settings");
  await expect(resources).toBeVisible();
  await expect(resources.getByRole("heading", { name: "Stroke-order library", exact: true })).toBeVisible();
  await expect(resources).toContainText("optional download");
  await expect(resources).toContainText("KanjiVG");
  await expect(resources).toContainText("CC BY-SA 3.0");

  // This Playwright project blocks service workers. The status request must
  // fail closed after its bounded readiness timeout rather than hanging Settings.
  await expect(resources.getByText(
    "The offline resource manager is not available in this browser session.",
    { exact: true }
  )).toBeVisible({ timeout: 8000 });
  await expect(settings.locator("#settings-learning-heading")).toBeVisible();
  await expect(settings.locator("#settings-data-heading")).toBeVisible();
});
