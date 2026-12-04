test.use({ serviceWorkers: "allow" });

import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kanji5-onboarding-v2", "complete");
    localStorage.setItem("kanji5-public-onboarding-v1", "seen");
    localStorage.setItem("kanji5-onboarding-complete", "complete");
    localStorage.removeItem("kanji5-onboarding-progress-v2");
    localStorage.setItem("kanji5-ui-language", "en");
  });
});

test("Dictionary Mnemonic retains reading bridges, vocabulary associations and lookalike aids", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: "Kanji dictionary", exact: true }).click();
  await expect(page.locator(".dictionary-page")).toBeVisible({ timeout: 10000 });
  const tile = page.locator(".kanji-catalog-tile").first();
  await expect(tile).toBeVisible({ timeout: 10000 });
  await tile.click();
  const detail = page.locator(".dictionary-card-dialog:visible");
  await expect(detail).toBeVisible();
  await detail.getByRole("tab", { name: "Mnemonic", exact: true }).click();

  const support = detail.locator(".mnemonic-support");
  await expect(support).toBeVisible({ timeout: 10000 });
  await expect(support).toHaveAttribute("data-hint-stage", "new");
  await expect(support.locator(".mnemonic-support-reading")).toHaveText(/\S+/);
  await expect(support.locator(".mnemonic-support-item p").first()).toHaveText(/\S+/);
  await expect(detail.locator(".dictionary-personal-mnemonic-input")).toBeVisible();
  await expect(detail.locator(".prepared-mnemonic-panel")).toBeVisible();
});

test("canonical visual structure remains available from the offline service-worker cache", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await expect.poll(async () => page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true);
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  const result = await page.evaluate(async () => {
    const response = await fetch("./kanji-visual-structure.json");
    const data = await response.json();
    const lakeParts = data?.structures?.["湖"]?.components;
    return {
      ok: response.ok,
      status: response.status,
      complete: data?.coverage?.available === 2136 && Object.keys(data?.structures || {}).length === 2136,
      hasLake: Array.isArray(lakeParts) && lakeParts.map(part => part.character).join(",") === "氵,胡",
    };
  });
  expect(result).toEqual({ ok: true, status: 200, complete: true, hasLake: true });
});
