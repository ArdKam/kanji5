import { test, expect } from "@playwright/test";

async function openReturningHome(page) {
  await page.addInitScript(() => {
    const seedKey = "__kanji5_today_flow_seeded__";
    if (sessionStorage.getItem(seedKey) === "1") return;
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("kanji5-onboarding-v2", "complete");
    localStorage.setItem("kanji5-ui-language", "en");
    sessionStorage.setItem(seedKey, "1");
  });
  await page.goto("/");
  await expect(page.locator("#root .app-shell")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".today-home")).toBeVisible({ timeout: 20000 });
}

test("returning learners see the Today orientation before entering a study session", async ({ page }) => {
  await openReturningHome(page);

  await expect(page.locator(".today-home-header")).toContainText("Your study plan");
  await expect(page.locator(".today-home-workload")).toBeVisible();
  await expect(page.locator(".today-home-goal")).toBeVisible();
  await expect(page.locator(".today-home-primary")).toHaveText("Start learning");
  await expect(page.locator("[data-testid=today-available-new-count]")).toHaveText("5");
  await expect(page.locator(".today-home")).not.toContainText("No session");
  await expect(page.locator(".experience-nav").getByRole("button", { name: "Learning", exact: true })).toHaveAttribute("aria-current", "page");

  await page.locator(".experience-nav").getByRole("button", { name: "Learning", exact: true }).click();
  await expect(page.locator(".today-home")).toBeHidden();
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
});

test("completed sessions show a defensible summary and an explicit stop option", async ({ page }) => {
  await openReturningHome(page);
  await page.locator(".experience-nav").getByRole("button", { name: "Learning", exact: true }).click();
  await expect(page.locator(".today-home")).toBeHidden();
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => page.evaluate(() => {
    const session = window.__KANJI5_V16_SESSION_API__?.getSession?.();
    return Boolean(session?.started && window.__KANJI5_V16_SESSION_API__?.finish);
  }), { timeout: 15000 }).toBe(true);

  const summary = await page.evaluate(async () => {
    const api = window.__KANJI5_V16_SESSION_API__;
    const finished = api?.finish?.();
    if (!finished?.sessionId) throw new Error("The active session could not be finished");
    await new Promise(resolve => window.setTimeout(resolve, 100));

    const state = window.__KANJI5_STATE__;
    const history = state?.readSessionHistory?.();
    if (!Array.isArray(history)) throw new Error("Session history is unavailable");
    const index = history.map(row => row?.sessionId).lastIndexOf(finished.sessionId);
    if (index < 0) throw new Error("The finished session was not persisted");

    history[index] = {
      ...history[index],
      modeResults: {
        meaning: { attempts: 3, correct: 2 },
        reading: { attempts: 0, correct: 0 },
        production: { attempts: 0, correct: 0 },
        vocabulary: { attempts: 0, correct: 0 },
        context: { attempts: 0, correct: 0 }
      }
    };
    if (!state.writeSessionHistory?.(history)) throw new Error("The completed session fixture could not be saved");

    const snapshot = await window.__KANJI5_V19_V2_BOUNDARY__?.snapshot?.();
    if (!snapshot?.sessionSummary) throw new Error("The v1.9/v2 summary was not produced");
    document.dispatchEvent(new CustomEvent("kanji5:v1.9-v2-view-models", { detail: snapshot }));
    return snapshot.sessionSummary;
  });

  expect(summary).toMatchObject({ attempts: 3, correct: 2, completionStatus: "complete" });
  await expect(page.locator(".session-completion")).toBeVisible({ timeout: 10000 });
  await expect(page.locator("[data-testid=session-completion-correct]")).toHaveText("2 / 3");
  await expect(page.locator(".session-completion")).toContainText("67%");

  await page.getByRole("button", { name: "Stop for now", exact: true }).click();
  await expect(page.locator(".session-completion")).toBeHidden();
  await expect(page.locator(".today-home")).toBeVisible();
});

test("a persisted Learning session resumes into Learning rather than Practice", async ({ page }) => {
  await openReturningHome(page);
  await page.locator(".experience-nav").getByRole("button", { name: "Learning", exact: true }).click();
  await expect(page.locator(".today-home")).toBeHidden();
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
  const sessionId = await page.evaluate(() => window.__KANJI5_V16_SESSION_API__?.getSession?.().sessionId);
  expect(sessionId).toBeTruthy();

  await page.reload();
  await expect(page.locator(".today-home")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".today-home-primary")).toHaveText("Resume session");
  await page.locator(".today-home-primary").click();
  await expect(page.locator(".today-home")).toBeHidden();
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => page.evaluate(() => {
    const session = window.__KANJI5_V16_SESSION_API__?.getSession?.();
    return { experience: session?.experience, sessionId: session?.sessionId };
  })).toEqual({ experience: "review", sessionId });
});

test("a persisted Practice session resumes into Practice rather than Learning", async ({ page }) => {
  await openReturningHome(page);
  await page.locator(".experience-nav").getByRole("button", { name: "Practice", exact: true }).click();
  await expect(page.locator(".practice-home")).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => page.evaluate(() => {
    const session = window.__KANJI5_V16_SESSION_API__?.getSession?.();
    return Boolean(session?.started && session?.experience === "practice");
  }), { timeout: 15000 }).toBe(true);

  await page.reload();
  await expect(page.locator(".today-home")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".today-home-primary")).toHaveText("Resume session");
  await page.locator(".today-home-primary").click();
  await expect(page.locator(".today-home")).toBeHidden();
  await expect(page.locator(".practice-home")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#root .learning-card")).toBeHidden();
});


test("completed Practice sessions show the same completion summary without covering an active exercise", async ({ page }) => {
  await openReturningHome(page);
  await page.locator(".experience-nav").getByRole("button", { name: "Practice", exact: true }).click();
  await expect(page.locator(".practice-home")).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => page.evaluate(() => {
    const session = window.__KANJI5_V16_SESSION_API__?.getSession?.();
    return Boolean(session?.started && session?.experience === "practice");
  }), { timeout: 15000 }).toBe(true);

  const summary = await page.evaluate(async () => {
    const api = window.__KANJI5_V16_SESSION_API__;
    const finished = api?.finish?.();
    if (!finished?.sessionId) throw new Error("The Practice session could not be finished");
    await new Promise(resolve => window.setTimeout(resolve, 100));

    const state = window.__KANJI5_STATE__;
    const history = state?.readSessionHistory?.();
    if (!Array.isArray(history)) throw new Error("Session history is unavailable");
    const index = history.map(row => row?.sessionId).lastIndexOf(finished.sessionId);
    if (index < 0) throw new Error("The finished Practice session was not persisted");

    history[index] = {
      ...history[index],
      modeResults: {
        meaning: { attempts: 2, correct: 1 },
        reading: { attempts: 0, correct: 0 },
        production: { attempts: 0, correct: 0 },
        vocabulary: { attempts: 0, correct: 0 },
        context: { attempts: 0, correct: 0 }
      }
    };
    if (!state.writeSessionHistory?.(history)) throw new Error("The Practice completion fixture could not be saved");

    const snapshot = await window.__KANJI5_V19_V2_BOUNDARY__?.snapshot?.();
    if (!snapshot?.sessionSummary) throw new Error("The Practice session summary was not produced");
    document.dispatchEvent(new CustomEvent("kanji5:v1.9-v2-view-models", { detail: snapshot }));
    return snapshot.sessionSummary;
  });

  expect(summary).toMatchObject({ attempts: 2, correct: 1, completionStatus: "complete" });
  await expect(page.locator(".practice-home")).toBeHidden();
  await expect(page.locator(".session-completion")).toBeVisible({ timeout: 10000 });
  await expect(page.locator("[data-testid=session-completion-correct]")).toHaveText("1 / 2");
});

test("FSRS-only Learning sessions show review counts without invented recall accuracy", async ({ page }) => {
  await openReturningHome(page);
  await page.locator(".experience-nav").getByRole("button", { name: "Learning", exact: true }).click();
  await expect(page.locator(".today-home")).toBeHidden();
  await expect(page.locator("#root .learning-card")).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => page.evaluate(() => {
    const session = window.__KANJI5_V16_SESSION_API__?.getSession?.();
    return Boolean(session?.started && window.__KANJI5_V16_SESSION_API__?.finish);
  }), { timeout: 15000 }).toBe(true);

  const summary = await page.evaluate(async () => {
    const api = window.__KANJI5_V16_SESSION_API__;
    const finished = api?.finish?.();
    if (!finished?.sessionId) throw new Error("The Learning session could not be finished");
    await new Promise(resolve => window.setTimeout(resolve, 100));

    const state = window.__KANJI5_STATE__;
    const history = state?.readSessionHistory?.();
    if (!Array.isArray(history)) throw new Error("Session history is unavailable");
    const index = history.map(row => row?.sessionId).lastIndexOf(finished.sessionId);
    if (index < 0) throw new Error("The finished Learning session was not persisted");

    history[index] = { ...history[index], reviews: 5, recallAttempts: 0 };
    if (!state.writeSessionHistory?.(history)) throw new Error("The FSRS-only completion fixture could not be saved");

    const snapshot = await window.__KANJI5_V19_V2_BOUNDARY__?.snapshot?.();
    if (!snapshot?.sessionSummary) throw new Error("The FSRS-only summary was not produced");
    document.dispatchEvent(new CustomEvent("kanji5:v1.9-v2-view-models", { detail: snapshot }));
    return snapshot.sessionSummary;
  });

  expect(summary).toMatchObject({ reviews: 5, attempts: 0, correct: 0, accuracy: null, completionStatus: "complete" });
  await expect(page.locator(".session-completion")).toBeVisible({ timeout: 10000 });
  await expect(page.locator("[data-testid=session-completion-reviews]")).toHaveText("5");
  await expect(page.locator("[data-testid=session-completion-correct]")).toHaveCount(0);
  await expect(page.locator(".session-completion")).not.toContainText("0%");
});


test("an exhausted Learning queue shows an empty state and routes to Practice without launching an exercise", async ({ page }) => {
  await openReturningHome(page);
  await page.evaluate(() => {
    const state = window.__KANJI5_STATE__;
    const current = state.readAppState();
    const settings = { ...state.DEFAULTS, ...(current.settings || {}), dailyNew: 1 };
    const saved = state.saveState({
      ...current,
      settings,
      today: state.todayKey(),
      todayNew: 1
    });
    if (!saved) throw new Error("Could not prepare an exhausted Learning queue fixture");
  });

  await page.reload();
  await expect(page.locator(".today-home")).toBeVisible({ timeout: 20000 });
  await expect(page.locator("[data-testid=today-available-new-count]")).toHaveText("0");
  await expect(page.locator(".today-home-primary")).toHaveText("Start practice");

  await page.locator(".experience-nav").getByRole("button", { name: "Learning", exact: true }).click();
  await expect(page.locator("[data-testid=learning-queue-empty]")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#root .learning-card")).toHaveCount(0);
  await expect(page.locator("#exercise")).toHaveCount(0);
  await expect(page.locator("[data-testid=learning-queue-empty]").getByRole("button", { name: "Go to Active Recall" })).toBeVisible();

  await page.locator("[data-testid=learning-queue-empty]").getByRole("button", { name: "Go to Active Recall" }).click();
  await expect(page.locator(".practice-home")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("[data-testid=learning-queue-empty]")).toBeHidden();
  await expect(page.locator("#exercise")).toHaveCount(0);
});


test("an active FSRS review remains active in the v2 summary after a rating", async ({ page }) => {
  await openReturningHome(page);
  await page.locator(".experience-nav").getByRole("button", { name: "Learning", exact: true }).click();
  const card = page.locator("#root .learning-card");
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => window.__KANJI5_V16_SESSION_API__?.getSession?.()?.experience)).toBe("review");

  await card.getByRole("button", { name: /(Reveal meaning & readings|Show (answer|kanji information))/ }).click();
  await expect(card).toHaveClass(/is-revealed/);
  await card.locator(".rating-grid button").nth(2).click();

  await expect(page.locator(".session-feedback")).toBeVisible({ timeout: 10000 });
  const projected = await page.evaluate(async () => window.__KANJI5_V19_V2_BOUNDARY__?.snapshot?.());
  expect(projected.session.status).toBe("active");
  expect(projected.session.completed).toBe(false);
  expect(projected.sessionSummary.completionStatus).toBe("active");
  expect(projected.sessionSummary.reviews).toBe(1);
  expect(projected.sessionSummary.attempts).toBe(0);
  expect(projected.sessionSummary.accuracy).toBeNull();
  await expect(page.locator(".session-completion")).toHaveCount(0);
});
