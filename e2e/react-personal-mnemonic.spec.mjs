import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kanji5-onboarding-v2", "complete");
    localStorage.setItem("kanji5-ui-language", "en");
    sessionStorage.clear();
  });
});

async function enterLearning(page){
  const todayHome=page.locator(".today-home");
  await expect(page.locator(".today-home, #root .learning-card").first()).toBeVisible({timeout:20000});
  if(await todayHome.isVisible()){
    await page.locator(".experience-nav .experience-tab").nth(0).click();
    await expect(todayHome).toBeHidden({timeout:15000});
  }
  await expect(page.locator("#root .learning-card")).toBeVisible({timeout:15000});
}

async function openFirstKanjiMnemonic(page) {
  await page.locator(".experience-nav .experience-tab").nth(2).click();
  await expect(page.locator(".dictionary-page")).toBeVisible({ timeout: 10000 });
  const tile = page.locator(".kanji-catalog-tile").first();
  await expect(tile).toBeVisible({ timeout: 10000 });
  await tile.click();
  const dialog = page.locator(".dictionary-card-dialog:visible");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Mnemonic", exact: true }).click();
  const editor = dialog.locator(".dictionary-personal-mnemonic-input");
  await expect(editor).toBeVisible({ timeout: 10000 });
  return { dialog, editor };
}

test("personal mnemonic can be saved, edited, cleared, and survives a reload in Dictionary", async ({ page }) => {
  let preparedMnemonicRequests = 0;
  let preparedMnemonicResponsesFulfilled = 0;
  let delayFirstPreparedMnemonic = true;
  await page.route(/prepared-mnemonic-core/, async route => {
    preparedMnemonicRequests += 1;
    const response = await route.fetch();
    if (delayFirstPreparedMnemonic) {
      delayFirstPreparedMnemonic = false;
      // Hold the lazy module until the learner has typed into the visible editor.
      await new Promise(resolve => setTimeout(resolve, 750));
    }
    await route.fulfill({ response });
    preparedMnemonicResponsesFulfilled += 1;
  });

  await page.goto("/");
  await enterLearning(page);
  const { dialog, editor } = await openFirstKanjiMnemonic(page);

  await editor.fill("A student learning under a roof.");
  await expect.poll(() => preparedMnemonicRequests).toBeGreaterThan(0);
  const saveButton = dialog.getByRole("button", { name: "Save mnemonic", exact: true });
  await expect(saveButton).toBeEnabled();
  // Wait until the deliberately delayed module has hydrated its saved-state read.
  await expect.poll(() => preparedMnemonicResponsesFulfilled).toBeGreaterThan(0);
  await page.waitForTimeout(100);
  await expect(editor).toHaveValue("A student learning under a roof.");
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(editor).toHaveValue("A student learning under a roof.");

  await page.reload();
  await enterLearning(page);
  const reloaded = await openFirstKanjiMnemonic(page);
  await expect(reloaded.editor).toHaveValue("A student learning under a roof.");

  await reloaded.editor.fill("A different memory hook.");
  await reloaded.dialog.getByRole("button", { name: "Save mnemonic", exact: true }).click();
  await expect(reloaded.editor).toHaveValue("A different memory hook.");

  await reloaded.editor.fill("");
  await reloaded.dialog.getByRole("button", { name: "Save mnemonic", exact: true }).click();
  await expect(reloaded.editor).toHaveValue("");

  await page.reload();
  await enterLearning(page);
  const clearedAfterReload = await openFirstKanjiMnemonic(page);
  await expect(clearedAfterReload.editor).toHaveValue("");
});

test("unsaved dictionary mnemonic drafts survive tab switches", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await page.locator(".experience-nav .experience-tab").nth(2).click();
  await expect(page.locator(".dictionary-page")).toBeVisible({ timeout: 10000 });
  const tile = page.locator(".kanji-catalog-tile").first();
  await expect(tile).toBeVisible({ timeout: 10000 });
  await tile.click();
  const card = page.locator(".dictionary-card-dialog:visible");
  await expect(card).toBeVisible();
  await card.getByRole("tab", { name: "Mnemonic", exact: true }).click();
  const editor = card.locator(".dictionary-personal-mnemonic-input");
  await expect(editor).toBeVisible({ timeout: 10000 });
  await editor.fill("Unsaved draft that must survive tab switches.");
  await card.getByRole("tab", { name: "Words", exact: true }).click();
  await expect(card.locator(".dictionary-personal-mnemonic-input")).toHaveCount(0);
  await card.getByRole("tab", { name: "Mnemonic", exact: true }).click();
  await expect(card.locator(".dictionary-personal-mnemonic-input")).toHaveValue("Unsaved draft that must survive tab switches.");
});
