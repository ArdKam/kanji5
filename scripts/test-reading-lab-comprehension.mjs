import assert from "node:assert/strict";
import fs from "node:fs";

const read = path => fs.readFileSync(path, "utf8");
const reading = read("frontend/src/app/ReadingLab.tsx");
const i18n = read("frontend/src/app/i18n.ts");
const e2e = read("e2e/react-secondary-experience-polish.spec.mjs");
const live = read("scripts/verify-live-pages-e2e.mjs");
const deploy = read(".github/workflows/pages-deploy.yml");

assert.match(reading, /sentenceAttempts\?: Record<string, boolean>/);
assert.match(reading, /sentenceAttempts: parsed\.sentenceAttempts/);
assert.match(reading, /if \(!sentenceAttempts\[key\]/);
assert.match(reading, /className="reading-lab-comprehension-hint"/);
assert.match(reading, /t\("readingLabMarkAttempted", language\)/);
assert.match(i18n, /readingLabComprehensionHint/);
assert.match(i18n, /readingLabMarkAttempted:"اول تلاش کردم بفهمم"/);
assert.match(i18n, /readingLabMarkAttempted:"I tried to understand"/);
assert.match(e2e, /requires a comprehension attempt before showing a sourced translation/);
assert.match(live, /learning-answer-layout/);
assert.match(live, /live-learning-card-back-desktop\.png/);
assert.match(live, /live-learning-card-back-mobile\.png/);
assert.match(deploy, /Upload live Learning Card screenshots/);
console.log("Reading Lab comprehension gate and live Learning Card evidence contracts passed.");
