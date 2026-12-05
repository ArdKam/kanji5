import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [viewer, app, back, dictionaryPage, dictionaryCard, baseStyles, enhancementStyles, dictionaryStyles, accessibilityE2E, personalE2E] = await Promise.all([
  read("../frontend/src/app/StrokeOrderViewer.tsx"),
  read("../frontend/src/app/App.tsx"),
  read("../frontend/src/app/LearningCardBack.tsx"),
  read("../frontend/src/app/DictionaryPage.tsx"),
  read("../frontend/src/app/DictionaryKanjiCard.tsx"),
  read("../frontend/src/styles.css"),
  read("../frontend/src/app/learning-card-enhancements.css"),
  read("../frontend/src/app/dictionary-page.css"),
  read("../e2e/react-accessibility.spec.mjs"),
  read("../e2e/react-personal-mnemonic.spec.mjs"),
]);

assert.doesNotMatch(viewer, /stroke-order-tool-trigger/);
assert.doesNotMatch(viewer, /const \[expanded/);
assert.doesNotMatch(viewer, /scrollAfterExpandRef/);
assert.doesNotMatch(viewer, /openLearningTool/);
assert.doesNotMatch(viewer, /closeLearningTool/);
assert.match(viewer, /className="stroke-order-panel is-expanded"/);
assert.match(viewer, /className="stroke-order-progress" role="status" aria-live="polite"/);
assert.match(viewer, /data-stroke-order-open="true"/);
assert.match(viewer, /pathsState\.character===activeCharacter/);
assert.match(viewer, /requestCharacter===activeCharacter/);
assert.match(viewer, /normalizeStrokeOrderCharacter\(character\)/);

const writingStart = dictionaryCard.indexOf('if (activeSection === "writing")');
const vocabularyStart = dictionaryCard.indexOf('if (activeSection === "vocabulary")', writingStart);
const writingMarkup = dictionaryCard.slice(writingStart, vocabularyStart);
assert.ok(writingStart >= 0 && vocabularyStart > writingStart, "Dictionary Writing panel must remain a distinct tab");
assert.match(writingMarkup, /<StrokeOrderViewer character=\{item\.character\} language=\{language\} \/>/);
assert.doesNotMatch(writingMarkup, /mode="dictionary-loop"/, "Dictionary Writing must retain the full stroke viewer rather than the compact autoplay preview");
assert.match(writingMarkup, /<HandwritingPractice/);

assert.doesNotMatch(app, /mnemonicDialogRef|mnemonicEditing|mnemonicDraft|personal-mnemonic-textarea/);
assert.match(back, /learning-answer-layout/);
assert.doesNotMatch(back, /MnemonicSupportPanel|StrokeOrderViewer|mnemonic-editor/);
assert.match(dictionaryPage, /className="dictionary-personal-mnemonic-input"/);
assert.match(dictionaryPage, /getMnemonic\(item\.character\)/);
assert.match(dictionaryPage, /saveMnemonic\(item\.character, next\)/);
assert.match(dictionaryPage, /<MnemonicSupportPanel/);
assert.match(dictionaryPage, /buildPreparedMnemonic\(item/);
assert.match(dictionaryPage, /Copy curated story/);
assert.match(dictionaryPage, /data-mnemonic-source=\{prepared\.source\}/);

assert.match(enhancementStyles, /\.learning-card-back \.learning-answer-layout\s*\{/);
assert.match(enhancementStyles, /overflow-y:\s*auto/);
assert.match(enhancementStyles, /overscroll-behavior:\s*contain/);
assert.match(enhancementStyles, /\.learning-card-back \.learning-back-footer/);
assert.match(baseStyles, /\.stroke-order-controls\s*\{[\s\S]*?grid-template-columns/);
assert.ok(dictionaryStyles.includes(".dictionary-learning-reference-details"), "Dictionary detail styling must keep reviewed Learning references readable");

assert.match(accessibilityE2E, /Dictionary Writing tab retains interactive stroke-order playback/);
assert.match(accessibilityE2E, /const controls=panel\.locator\("\.stroke-order-controls"\)/);
assert.match(accessibilityE2E, /controls\.locator\("button"\)/);
assert.match(personalE2E, /personal mnemonic can be saved, edited, cleared, and survives a reload in Dictionary/);
assert.match(personalE2E, /unsaved dictionary mnemonic drafts survive tab switches/);

console.log("Dictionary stroke-order and mnemonic destination contracts passed.");
