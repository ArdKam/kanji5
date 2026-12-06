import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [app, back, copy, styles, enhancements, dictionaryPage, dictionaryCard, engine, runtime, boundary, contract] = await Promise.all([
  read("../frontend/src/app/App.tsx"),
  read("../frontend/src/app/LearningCardBack.tsx"),
  read("../frontend/src/app/learning-copy.ts"),
  read("../frontend/src/app/learning-surface.css"),
  read("../frontend/src/app/learning-card-enhancements.css"),
  read("../frontend/src/app/DictionaryPage.tsx"),
  read("../frontend/src/app/DictionaryKanjiCard.tsx"),
  read("../frontend/src/app/engine.ts"),
  read("../review-runtime.js"),
  read("../v1.9-v2-boundary.js"),
  read("../v1.9-v2-contract-core.js"),
]);
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

assert(app.includes('<span className="kanji-audio-control"><Audio value={card.character}'), "The front-card pronunciation control must remain independently positioned");
assert(/\.learning-card-front \.kanji-audio-control\{[^}]*position:absolute;[^}]*inset-inline-end:[^}]*top:50%;[^}]*transform:translateY\(-50%\)/.test(styles), "The front audio wrapper must remain outside the glyph centering flow");
assert(app.includes("import { LearningCardBack, type LearningCardExample } from \"./LearningCardBack\";"), "The Learning back must use its dedicated presentation component");
assert(app.includes("<LearningCardBack"), "The Learning back component must be rendered");
assert(!/learning-back-page|learning-back-pager|PAGER_AXIS_LOCK|handleBackPointer|finishBackSwipe/.test(app), "The Learning back must not retain internal pager state or gesture handling");
assert(app.includes('className="learning-card-face learning-card-back"'), "The existing flip-back face must remain in place");

assert(back.includes('className="learning-answer-layout"'), "The back needs a single scrollable answer surface");
assert(back.includes('className="learning-answer-identity"'), "The kanji and meaning area is required");
assert(back.includes('className="learning-answer-meaning" lang={meaningLanguage} dir="auto"'), "Primary meaning must preserve its source language and direction");
assert(back.includes('className="learning-answer-secondary-meaning"'), "Verified secondary meanings may remain visually secondary");
assert(back.includes('t("dictionaryOn", language)'), "On’yomi label must remain localized");
assert(back.includes('t("dictionaryKun", language)'), "Kun’yomi label must remain localized");
assert(back.includes('lang="ja" dir="ltr"'), "Japanese vocabulary and readings must use Japanese language metadata and LTR direction");
assert(back.includes('renderAudio(spokenReading(example.reading), t("playWordPronunciation", language))'), "Vocabulary audio must remain an accessible action with Japanese speech normalization");
assert(back.includes('t("verifiedSourceExample", language)'), "Vocabulary source-review status must remain visible");
assert(back.includes("examplesLoading"), "Vocabulary loading state must be explicit");
assert(back.includes("examplesError"), "Vocabulary failure state must be explicit");
assert(back.includes("onRetryExamples"), "Vocabulary failure must offer retry");
assert(back.includes('className="learning-answer-dictionary-link"'), "The Dictionary transition must be visible");
assert(!/MnemonicSupportPanel|StrokeOrderViewer|KanjiStructurePreview|mnemonic-editor/.test(back), "Detailed study tools must not remain embedded in the Learning back");

assert(dictionaryPage.includes("buildMnemonicSupport"), "Dictionary Mnemonic must expose the existing reading/vocabulary bridge builder");
assert(dictionaryPage.includes("<MnemonicSupportPanel"), "Dictionary Mnemonic must render the retained memory support panel");
assert(dictionaryPage.includes("getMnemonicHintStage(activeHintContext)"), "Dictionary Mnemonic must preserve learner-state adaptive hint stages");
assert(dictionaryPage.includes("getMnemonicHintFocus(activeHintContext)"), "Dictionary Mnemonic must preserve adaptive meaning/reading focus");
assert(dictionaryPage.includes("mnemonicHintPlan.preparedMode"), "Prepared mnemonics must retain expanded/collapsed/hidden adaptive presentation");
assert(dictionaryPage.includes('t("makeMnemonicYourOwn", language)'), "Generated mnemonic action must copy into the editor rather than implying it was saved");
assert(dictionaryPage.includes('t("useMnemonic", language)'), "Curated prepared-story action must remain separately labeled Use");
assert(dictionaryPage.includes("getVocabulary(item.character)"), "Vocabulary bridges must be populated from the existing kanji vocabulary source");
assert(dictionaryPage.includes("getMnemonic(item.character)"), "Saved personal mnemonics must continue loading from existing persistence");
assert(dictionaryPage.includes("saveMnemonic(item.character, next)"), "Saved personal mnemonics must continue using the existing persistence API");
assert(dictionaryPage.includes("buildPreparedMnemonic(item"), "Prepared mnemonic content must remain available");
assert(app.includes("buildDictionaryLearningDetails(snapshot?.learning,snapshot,language)"), "The current Learning snapshot must carry reference meanings/readings into Dictionary");
assert(dictionaryPage.includes("learningReferenceDetails={learningReferenceDetails}"), "DictionaryPage must pass Learning reference details into the active entry");
assert(dictionaryCard.includes("dictionary-learning-reference-details"), "Dictionary Overview must expose additional Learning meanings and reference readings");
assert(dictionaryCard.includes("extraReferenceOn") && dictionaryCard.includes("extraReferenceKun"), "Dictionary Overview must preserve reference On/Kun readings");
const writingStart = dictionaryCard.indexOf('if (activeSection === "writing")');
const vocabularyStart = dictionaryCard.indexOf('if (activeSection === "vocabulary")', writingStart);
const writingMarkup = dictionaryCard.slice(writingStart, vocabularyStart);
assert(writingMarkup.includes("<StrokeOrderViewer character={item.character} language={language} />"), "Full stroke-order playback must live in Dictionary → Writing");
assert(writingMarkup.includes("<HandwritingPractice"), "Existing handwriting practice must remain in Dictionary → Writing");

assert(copy.includes('rateRecall: "چقدر خوب به یاد آوردی؟"'), "Persian rating prompt is missing");
assert(copy.includes('rateRecall: "How well did you recall it?"'), "English rating prompt is missing");
assert(app.includes('formatReviewInterval(card.ratingPreviews?.[r])'), "Rating previews must continue to be rendered from the existing snapshot");
assert(app.includes('className="rating-interval">{formatReviewInterval(card.ratingPreviews?.[r])}'), "Each rating must keep its own scheduler-supplied interval");
assert(app.includes('const ratingOptions=()=>[["Again",t("again")],["Hard",t("hard")],["Good",t("good")],["Easy",t("easy")]] as const;'), "The visible rating choices must preserve Again → Hard → Good → Easy");
assert(engine.includes("ratingPreviews?: Partial<Record<Rating, string | null>> | null;"), "The typed snapshot must carry optional due-time previews");
assert(runtime.includes("const preview=scheduler.repeat(card,new Date());"), "Preview values must come from FSRS repeat, not hand-authored intervals");
assert(runtime.includes("preview?.[Rating[ratingName]]?.card?.due"), "Previews must use the scheduler's existing rating enum mapping");
assert(runtime.includes("rating=Rating[which]"), "The live review flow must keep the canonical Rating mapping");
assert(runtime.includes("scheduleWithAuthority({scheduler,card:rec.card,now,rating})"), "The live review flow must continue through the scheduling authority");
assert(boundary.includes("bridge.previewLearningRatings()"), "The boundary must request read-only previews from the review runtime");
assert(contract.includes("const ratingPreviews=source.ratingPreviews&&typeof source.ratingPreviews==='object'"), "The view-model boundary must validate preview data");
assert(contract.includes("Again:previewDue(source.ratingPreviews.Again)"), "All rating preview timestamps must be sanitized before presentation");

console.log("Simplified Learning-card hierarchy and FSRS presentation contract passed.");
