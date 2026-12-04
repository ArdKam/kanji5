import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    for (const key of ["kanji5-public-onboarding-v1", "kanji5-onboarding-v2", "kanji5-onboarding-complete", "kanji5-onboarding-seen"]) localStorage.removeItem(key);
  });
});


async function fresh(page) {
  await page.goto("/");
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("kanji5-")) localStorage.removeItem(key);
    }
    sessionStorage.clear();
    localStorage.setItem("kanji5-ui-language", "en");
  });
  await page.reload();
}

async function reachStartingPoint(page) {
  const onboarding = page.locator('[data-testid="onboarding-flow"]');
  await expect(onboarding).toBeVisible({ timeout: 20000 });
  await expect(page.locator("#root .app-shell")).toHaveCount(0);
  await onboarding.getByRole("button", { name: /Set up my first session/ }).click();
  await expect(onboarding.getByRole("heading", { name: "How you learn each kanji" })).toBeVisible();
  await expect(onboarding).toContainText("See the key meaning and reading.");
  await expect(onboarding).toContainText("Try to answer before seeing the answer.");
  await onboarding.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(onboarding.getByRole("heading", { name: "Where should we start?" })).toBeVisible();
  await expect(onboarding.getByRole("button", { name: "Back", exact: true })).toHaveCount(1);
  return onboarding;
}

test("welcome offers a one-tap guest learning path with a clear daily workload", async ({ page }) => {
  await fresh(page);
  const onboarding = page.locator('[data-testid="onboarding-flow"]');
  await expect(onboarding).toBeVisible({ timeout: 20000 });

  const quickStart = onboarding.getByRole("button", { name: "Start learning now", exact: true });
  await expect(quickStart).toBeVisible();
  await expect(quickStart).toHaveClass(/kanji5-onboarding-primary/);
  await expect(onboarding.getByRole("button", { name: "Set up my first session", exact: true })).toBeVisible();
  await expect(onboarding).toContainText("Starts with 5 new kanji a day");
  await expect(onboarding).toContainText("Reviews are scheduled separately");

  await quickStart.click();
  await expect(onboarding).toHaveCount(0);
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("kanji5-onboarding-v2"))).toBe("complete");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("kanji5-onboarding-progress-v2"))).toBeNull();
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
});

test("first-run onboarding is a dedicated full-page guest-first journey", async ({ page }) => {
  await fresh(page);
  const onboarding = await reachStartingPoint(page);
  await onboarding.getByRole("button", { name: /Start from the beginning/ }).click();
  await onboarding.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(onboarding.getByRole("heading", { name: "How many new kanji each day?" })).toBeVisible();
  await expect(onboarding.getByRole("button", { name: /^5 new kanji$/ })).toHaveAttribute("aria-pressed", "true");
  await onboarding.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(onboarding.getByRole("heading", { name: "An account is optional" })).toBeVisible();
  await expect(onboarding.getByRole("button", { name: "Continue as a guest", exact: true })).toBeVisible();
  await expect(onboarding.getByRole("button", { name: "Continue as a guest", exact: true })).toHaveClass(/kanji5-onboarding-primary/);
  await expect(onboarding.getByRole("button", { name: "Create account", exact: true })).toHaveClass(/kanji5-onboarding-secondary/);
  await onboarding.getByRole("button", { name: "Continue as a guest", exact: true }).click();
  await expect(onboarding).toHaveCount(0);
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("kanji5-onboarding-v2"))).toBe("complete");
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
});

test("placement path shares the existing kanji diagnostic contract", async ({ page }) => {
  test.setTimeout(45000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fresh(page);
  const onboarding = await reachStartingPoint(page);
  await onboarding.getByRole("button", { name: /Check my kanji level/ }).click();
  await onboarding.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(onboarding.locator(".kanji5-onboarding-stimulus")).toBeVisible({ timeout: 20000 });
  await expect(onboarding.getByRole("button", { name: "Next question", exact: true })).toHaveCount(0);
  await expect(onboarding.locator(".kanji5-onboarding-question-meta")).toContainText("Question 1 / 20");
  const progress = onboarding.getByRole("progressbar", { name: "Question progress" });
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  await expect(progress).toHaveAttribute("aria-valuemax", "20");
  await expect(onboarding.locator(".kanji5-onboarding-review-toggle")).toHaveCount(0);
  await expect(onboarding.locator(".kanji5-onboarding-review-item")).toHaveCount(0);
  await expect(onboarding).not.toContainText("Correct answer");

  const surface = onboarding.locator(".kanji5-onboarding-main");
  const box = await surface.boundingBox();
  if (!box) throw new Error("Placement surface is not measurable");
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await expect(onboarding.locator(".kanji5-onboarding-question-meta")).toContainText("Question 1 / 20");

  for (let index = 0; index < 20; index += 1) {
    await onboarding.locator(".kanji5-onboarding-option").first().click();
    if (index === 0) await expect(progress).toHaveAttribute("aria-valuenow", "2");
    if (index < 19) {
      await expect(onboarding.locator(".kanji5-onboarding-question-meta")).toContainText(`Question ${index + 2} / 20`);
    }
  }

  await expect(onboarding.getByRole("heading", { name: "Here is a suggested starting point" })).toBeVisible();
  await expect(onboarding.locator(".kanji5-onboarding-result")).toContainText(/N[2-5]/);
  await expect(onboarding.locator(".kanji5-onboarding-placement-total")).toBeVisible();
  await expect(onboarding.locator(".kanji5-onboarding-placement-breakdown .kanji5-onboarding-placement-band")).toHaveCount(4);
  await expect(onboarding.locator(".kanji5-onboarding-placement-status")).toBeVisible();
  const scoreBeforeReview = await onboarding.locator(".kanji5-onboarding-placement-total").textContent();
  const reviewToggle = onboarding.locator(".kanji5-onboarding-review-toggle");
  await expect(reviewToggle).toHaveAttribute("aria-expanded", "false");
  await reviewToggle.click();
  const answerReview = onboarding.locator("#onboarding-placement-answer-review");
  await expect(answerReview).toBeVisible();
  await expect(answerReview.locator(".kanji5-onboarding-review-item")).toHaveCount(20);
  await expect(answerReview.locator(".kanji5-onboarding-review-answer")).toHaveCount(40);
  await expect(answerReview).toContainText("Your answer");
  await expect(answerReview).toContainText("Correct answer");
  await expect(answerReview.locator(".kanji5-onboarding-review-status")).toHaveCount(20);
  await onboarding.getByRole("button", { name: /Hide answer review/ }).click();
  await expect(reviewToggle).toHaveAttribute("aria-expanded", "false");
  await expect(answerReview).toBeHidden();
  await expect(onboarding.locator(".kanji5-onboarding-placement-total")).toHaveText(scoreBeforeReview ?? "");

  // The same post-assessment review is localized and remains optional in Persian RTL.
  await onboarding.getByRole("button", { name: "فارسی", exact: true }).click();
  await expect(onboarding).toHaveAttribute("dir", "rtl");
  const persianScore = await onboarding.locator(".kanji5-onboarding-placement-total").textContent();
  await expect(reviewToggle).toHaveAttribute("aria-expanded", "false");
  await reviewToggle.click();
  await expect(answerReview).toBeVisible();
  await expect(answerReview).toContainText("پاسخ تو");
  await expect(answerReview).toContainText("پاسخ درست");
  await expect(answerReview.locator(".kanji5-onboarding-review-status")).toHaveCount(20);
  await reviewToggle.click();
  await expect(answerReview).toBeHidden();
  await expect(onboarding.locator(".kanji5-onboarding-placement-total")).toHaveText(persianScore ?? "");

  const useLevelButton = onboarding.getByRole("button", { name: /استفاده از این نقطه/ });
  await expect(useLevelButton).toBeInViewport();
  await useLevelButton.click();
  await expect(onboarding.locator(".kanji5-onboarding-range")).toBeVisible();
});

test("placement reload resumes the same sampled paper and scored answers", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fresh(page);
  const onboarding = await reachStartingPoint(page);
  await onboarding.getByRole("button", { name: /Check my kanji level/ }).click();
  await onboarding.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(onboarding.locator(".kanji5-onboarding-stimulus")).toBeVisible({ timeout: 20000 });
  await expect(onboarding.locator(".kanji5-onboarding-question-meta")).toContainText("Question 1 / 20");

  await onboarding.locator(".kanji5-onboarding-option").first().click();
  await expect(onboarding.locator(".kanji5-onboarding-question-meta")).toContainText("Question 2 / 20");
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem("kanji5-onboarding-progress-v2");
    try { const value = raw ? JSON.parse(raw) : null; return [value?.placementIndex, value?.draft?.placementAnswers?.length]; }
    catch { return null; }
  })).toEqual([1, 1]);
  const before = await page.evaluate(() => {
    const raw = localStorage.getItem("kanji5-onboarding-progress-v2");
    if (!raw) return null;
    try {
      const value = JSON.parse(raw);
      return {
        seed: value.placementSeed,
        index: value.placementIndex,
        answers: value.draft?.placementAnswers?.length,
        stimulus: document.querySelector(".kanji5-onboarding-stimulus")?.textContent,
      };
    } catch { return null; }
  });
  expect(before?.seed).toEqual(expect.any(Number));
  expect(before?.index).toBe(1);
  expect(before?.answers).toBe(1);

  await page.reload();
  const resumed = page.locator('[data-testid="onboarding-flow"]');
  await expect(resumed).toBeVisible({ timeout: 20000 });
  await expect(resumed.locator(".kanji5-onboarding-stimulus")).toBeVisible({ timeout: 20000 });
  await expect(resumed.locator(".kanji5-onboarding-question-meta")).toContainText("Question 2 / 20");
  await expect.poll(() => resumed.locator(".kanji5-onboarding-stimulus").textContent()).toBe(before.stimulus);
  const after = await page.evaluate(() => {
    const raw = localStorage.getItem("kanji5-onboarding-progress-v2");
    if (!raw) return null;
    try {
      const value = JSON.parse(raw);
      return { seed: value.placementSeed, index: value.placementIndex, answers: value.draft?.placementAnswers?.length };
    } catch { return null; }
  });
  expect(after).toEqual({ seed: before.seed, index: 1, answers: 1 });
});

test("onboarding resumes its transient setup after reload", async ({ page }) => {
  await fresh(page);
  const onboarding = await reachStartingPoint(page);
  await onboarding.locator(".kanji5-onboarding-choice").filter({ hasText: "I know some kanji" }).click();
  await expect(onboarding.locator(".kanji5-onboarding-choice").filter({ hasText: "I know some kanji" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem("kanji5-onboarding-progress-v2");
    if (!raw) return null;
    try { return JSON.parse(raw)?.draft?.startingPoint ?? null; } catch { return null; }
  })).toBe("some-knowledge");
  await page.reload();
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem("kanji5-onboarding-progress-v2");
    if (!raw) return null;
    try { return JSON.parse(raw)?.draft?.startingPoint ?? null; } catch { return null; }
  })).toBe("some-knowledge");
  const resumed = page.locator('[data-testid="onboarding-flow"]');
  await expect(resumed).toBeVisible({ timeout: 20000 });
  await expect(resumed.getByRole("heading", { name: "Where should we start?" })).toBeVisible();
  await expect(resumed.locator(".kanji5-onboarding-choice").filter({ hasText: "I know some kanji" })).toHaveAttribute("aria-pressed", "true");
});
test("first-run language selector changes the document direction before setup starts", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem("kanji5-ui-language", "en");
  });
  await page.goto("/");
  const onboarding = page.locator('[data-testid="onboarding-flow"]');
  await expect(onboarding).toBeVisible({ timeout: 20000 });
  await expect(onboarding.getByRole("button", { name: "فارسی", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await onboarding.getByRole("button", { name: "فارسی", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(onboarding).toContainText("به Rinemi خوش آمدی");
  await onboarding.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("first-run horizontal swipe advances, including when the gesture starts on a choice card", async ({ page }) => {
  await fresh(page);
  const onboarding = page.locator('[data-testid="onboarding-flow"]');
  await expect(onboarding).toBeVisible({ timeout: 20000 });
  const surface = onboarding.locator(".kanji5-onboarding-main");
  const box = await surface.boundingBox();
  if (!box) throw new Error("Onboarding surface is not measurable");
  await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.52);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.52, { steps: 8 });
  await page.mouse.up();
  await expect(onboarding.getByRole("heading", { name: "How you learn each kanji" })).toBeVisible();

  await onboarding.locator(".kanji5-onboarding-main").locator("button").filter({ hasText: "Continue" }).click();
  await expect(onboarding.getByRole("heading", { name: "Where should we start?" })).toBeVisible();
  const choice = onboarding.locator(".kanji5-onboarding-choice").filter({ hasText: "I know some kanji" });
  await choice.click();
  const choiceBox = await choice.boundingBox();
  if (!choiceBox) throw new Error("Starting point choice is not measurable");
  await page.mouse.move(choiceBox.x + choiceBox.width * 0.75, choiceBox.y + choiceBox.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(choiceBox.x + choiceBox.width * 0.2, choiceBox.y + choiceBox.height * 0.5, { steps: 8 });
  await page.mouse.up();
  await expect(onboarding.getByRole("heading", { name: "How many new kanji each day?" })).toBeVisible();
});


test("Skip setup clearly starts learning without completing the optional setup choices", async ({ page }) => {
  await fresh(page);
  const onboarding = page.locator('[data-testid="onboarding-flow"]');
  await expect(onboarding).toBeVisible({ timeout: 20000 });
  await onboarding.getByRole("button", { name: "Skip setup", exact: true }).click();
  await expect(onboarding).toHaveCount(0);
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("kanji5-onboarding-v2"))).toBe("complete");
});

test("Persian onboarding localizes the daily workload and avoids uppercase eyebrow styling", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem("kanji5-ui-language", "fa");
  });
  await page.goto("/");
  const onboarding = page.locator('[data-testid="onboarding-flow"]');
  await expect(onboarding).toBeVisible({ timeout: 20000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await onboarding.getByRole("button", { name: "تنظیم جلسهٔ اول", exact: true }).click();
  await expect(onboarding.getByRole("heading", { name: "هر کانجی را چطور یاد می‌گیری؟" })).toBeVisible();
  await onboarding.getByRole("button", { name: "ادامه", exact: true }).click();
  await expect(onboarding.getByRole("heading", { name: "از کجا شروع کنیم؟" })).toBeVisible();
  await onboarding.getByRole("button", { name: /از ابتدا/ }).click();
  await onboarding.getByRole("button", { name: "ادامه", exact: true }).click();
  await expect(onboarding.getByRole("heading", { name: "روزانه چند کانجی جدید؟" })).toBeVisible();

  await expect(onboarding.locator(".kanji5-onboarding-range-option strong")).toHaveText(["۵", "۱۰", "۱۵"]);
  const eyebrow = onboarding.locator(".kanji5-onboarding-eyebrow").first();
  await expect(eyebrow).toHaveCSS("font-size", "12px");
  await expect(eyebrow).toHaveCSS("font-weight", "650");
  await expect(eyebrow).toHaveCSS("text-transform", "none");
  await expect(eyebrow).toHaveCSS("letter-spacing", "normal");
});
