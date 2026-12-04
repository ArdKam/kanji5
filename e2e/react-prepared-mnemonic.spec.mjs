import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kanji5-public-onboarding-v1", "seen");
    localStorage.setItem("kanji5-onboarding-v2", "complete");
  });
});

async function goToMnemonicPage(card) {
  const pages = card.locator(".learning-back-page");
  const count = await pages.count();
  for (let index = 0; index < count; index += 1) {
    const page = pages.nth(index);
    if (await page.locator(".mnemonic-page").count()) {
      const active = await page.evaluate((el) => el.classList.contains("active"));
      if (!active) {
        const current = await card.locator(".learning-back-page.active").evaluate((el) =>
          Array.from(el.parentElement?.children ?? []).indexOf(el),
        );
        const delta = index - current;
        const button = card.locator(".learning-back-page-nav .learning-back-page-shortcut").nth(index);
        await button.click();
      }
      await expect(page).toHaveClass(/active/);
      await page.locator(".learning-back-scroll").evaluate(async (el) => {
        const animations = el.getAnimations({ subtree: true });
        await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
      });
      return;
    }
  }
  throw new Error("Mnemonic page not found");
}

test("prepared mnemonics and memory bridges are available in the Dictionary", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem("kanji5-onboarding-v2", "complete");
    localStorage.setItem("kanji5-ui-language", "en");
  });
  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await page.locator(".experience-nav .experience-tab").nth(2).click();
  await expect(page.locator(".dictionary-page")).toBeVisible({ timeout: 10000 });
  await page.locator(".dictionary-page-search input").fill("湖");
  const tile=page.locator(".kanji-catalog-tile").filter({hasText:"湖"});
  await expect(tile).toHaveCount(1);
  await tile.click();
  const detail=page.locator(".dictionary-card-dialog:visible");
  await expect(detail).toBeVisible();
  await detail.getByRole("tab",{name:"Mnemonic",exact:true}).click();
  const panel=detail.locator(".prepared-mnemonic-panel");
  await expect(panel).toBeVisible({timeout:15000});
  await expect(detail.locator(".mnemonic-support")).toBeVisible({timeout:15000});
  const preparedText=panel.locator(".prepared-mnemonic-item p").first();
  const preparedEmpty=panel.locator(".prepared-mnemonic-empty");
  await expect.poll(async()=>await preparedText.count()+await preparedEmpty.count()).toBeGreaterThan(0);
  if(await preparedText.count()) await expect(preparedText).toHaveText(/\\S+/);
  const editor=panel.locator(".dictionary-personal-mnemonic-input");
  await expect(editor).toBeVisible();
  const copyCurated=panel.getByRole("button",{name:"Copy curated story",exact:true});
  if(await copyCurated.count()) await copyCurated.click();
  else await editor.fill("My own memory cue for this kanji.");
  const value=await editor.inputValue();
  expect(value.trim()).not.toBe("");
  await panel.getByRole("button",{name:"Save mnemonic",exact:true}).click();
  await expect(editor).toHaveValue(value.trim());
});

test("generated mnemonic scaffolds are non-persistent prompts rather than direct personal-mnemonic values", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("kanji5-")) localStorage.removeItem(key);
    }
    sessionStorage.clear();
    localStorage.setItem("kanji5-onboarding-v2", "complete");
    localStorage.setItem("kanji5-ui-language", "en");
  });
  await page.reload();
  await expect(page.locator(".experience-nav")).toBeVisible({ timeout: 15000 });
  const dictionaryTab = page.locator(".experience-nav .experience-tab").nth(2);
  await dictionaryTab.click();
  await expect(page.locator(".dictionary-page")).toBeVisible({ timeout: 10000 });

  const search = page.locator(".dictionary-page-search input");
  await search.fill("湖");
  const tile = page.locator(".kanji-catalog-tile").filter({ hasText: "湖" });
  await expect(tile).toHaveCount(1);
  await tile.click();

  const dialog = page.locator(".dictionary-card-dialog");
  await expect(dialog).toBeVisible();
  const mnemonicButton = dialog.getByRole("tab", { name: /Personal mnemonic|Mnemonic/, exact: true });
  await mnemonicButton.click();
  await expect(mnemonicButton).toHaveAttribute("aria-selected", "true");
  let nativeDialogCount = 0;
  page.on("dialog", async dialogEvent => {
    nativeDialogCount += 1;
    await dialogEvent.dismiss();
  });
  const panel = dialog.locator(".prepared-mnemonic-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".dictionary-personal-mnemonic-input")).toBeVisible();
  await expect(panel.getByRole("button",{name:"Save mnemonic",exact:true})).toBeVisible();
  await expect(panel.getByRole("button",{name:"Use",exact:true})).toHaveCount(0);
  const copyCurated = panel.getByRole("button",{name:"Copy curated story",exact:true});
  if (await copyCurated.count()) await copyCurated.click();
  expect(nativeDialogCount).toBe(0);
});
