import assert from "node:assert/strict";
import fs from "node:fs";

const app=fs.readFileSync("frontend/src/app/App.tsx","utf8");
const back=fs.readFileSync("frontend/src/app/LearningCardBack.tsx","utf8");
const css=fs.readFileSync("frontend/src/app/learning-card-enhancements.css","utf8");

assert.match(app,/LearningCardBack/,"Learning should use the dedicated simplified back component");
assert.match(back,/learning-answer-layout/,"The back should be a single answer layout");
assert.doesNotMatch(app,/learning-back-pager-shell|learning-back-page-nav|learning-back-page-shortcut|PAGER_AXIS_LOCK_DISTANCE|PAGER_AXIS_RATIO/,"The old internal pager and gesture state must be absent");
assert.doesNotMatch(app,/handleBackPointerDown|handleBackPointerMove|handleBackPointerUp|finishBackSwipe/,"No card-back swipe handlers should remain");
assert.match(css,/\.learning-card-back \.learning-back-footer \.rating-grid \.rating\s*\{[^}]*min-height:\s*48px/,"Review actions retain large touch targets");
console.log("Single-surface Learning-card interaction contract passed.");
