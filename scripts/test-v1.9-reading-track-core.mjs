import assert from "node:assert/strict";
import { createContentEvidenceStore } from "../v1.9-content-evidence.js";
import {
  makeReadingTrackId,
  makeReadingExampleEvidenceId,
  makeReadingTrackUnlockEvidenceId,
  makeReadingTrackMasteryEvidenceId,
  normalizeReadingCurriculum,
  normalizeReadingTrack,
  projectReadingTrackMastery,
  projectReadingProgression,
  persistReadingProgressionTransitions,
  recordReadingTrackExposure,
  recordReadingTrackOutcome,
  selectReadingTrackExample,
} from "../v1.9-reading-track-core.js";

const reviewer = "curriculum-fixture-review";
const reviewedAt = "2026-11-01T10:00:00.000Z";
const provenance = {
  source: "fixture-dictionary",
  version: "fixture-v1",
  url: "https://dictionary.example.test/entry",
};
const example = (word, fullReading, targetReading, suffix, relation = "okurigana") => ({
  vocabularyContentId: `vocabulary:fixture:${suffix}`,
  written: word,
  fullReading,
  targetReading,
  meaning: "fixture meaning",
  relation,
  provenance,
  reviewStatus: "verified",
  reviewedBy: reviewer,
  reviewedAt,
});
const frequencyEvidence = (examples, counts) => ({
  dataset: "fixture-frequency-corpus",
  version: "fixture-2026-v1",
  license: "CC BY 4.0",
  url: "https://frequency.example.test/dataset",
  measure: "per-million-rate",
  words: examples.map((item,index)=>({vocabularyContentId:item.vocabularyContentId,perMillion:counts[index],rank:index+1})),
});
const firstExamples = [
  example("食べる", "たべる", "た", "taberu"),
  example("食べ物", "たべもの", "た", "tabemono"),
];
const secondExamples = [
  example("食事", "しょくじ", "しょく", "shokuji", "direct"),
  example("食欲", "しょくよく", "しょく", "shokuyoku", "direct"),
];
const firstTrack = {
  character: "食",
  reading: "た.べる",
  readingType: "kun",
  priorityRank: 2,
  priorityBasis: "corpus-frequency-score",
  priorityRationale: "Fixture only; production ranking requires a cited curriculum review.",
  provenance,
  frequencyEvidence: frequencyEvidence(firstExamples, [600,300]),
  reviewStatus: "verified",
  reviewedBy: reviewer,
  reviewedAt,
  examples: firstExamples,
};
const secondTrack = {
  character: "食",
  reading: "しょく",
  readingType: "on",
  priorityRank: 1,
  priorityBasis: "corpus-frequency-score",
  priorityRationale: "Fixture only; production ranking requires a cited curriculum review.",
  provenance,
  frequencyEvidence: frequencyEvidence(secondExamples, [500,200]),
  reviewStatus: "verified",
  reviewedBy: reviewer,
  reviewedAt,
  examples: secondExamples,
};

assert.equal(makeReadingTrackId("食", "た.べる", "kun"), "reading:%E9%A3%9F:kun:%E3%81%9F.%E3%81%B9%E3%82%8B");
assert.throws(() => makeReadingTrackId("学", "がく", "other"), /INVALID_READING_TRACK_ID_INPUT/);

const curriculum = normalizeReadingCurriculum([secondTrack, firstTrack]);
assert.equal(curriculum.tracks.length, 2);
assert.equal(curriculum.eligibleCount, 2);
assert.equal(curriculum.tracks[0].reading, "た.べる");
assert.equal(curriculum.tracks[1].reading, "しょく");

const unreviewed = normalizeReadingCurriculum([{
  ...firstTrack,
  reviewStatus: "unreviewed",
  reviewedBy: "",
  reviewedAt: "",
}]);
assert.equal(unreviewed.tracks[0].eligible, false);
assert.equal(unreviewed.tracks[0].eligibilityReason, "frequency-ranking-incomplete");

const insufficient = normalizeReadingCurriculum([{
  ...firstTrack,
  examples: firstTrack.examples.slice(0, 1),
}]);
assert.equal(insufficient.tracks[0].eligible, false);
assert.equal(insufficient.tracks[0].eligibilityReason, "frequency-ranking-incomplete");

assert.equal(curriculum.tracks[0].priorityRank, 1, "the track with the highest summed corpus frequency must rank first even if the supplied draft rank says otherwise");
assert.equal(curriculum.tracks[0].frequencyScore, 900);
assert.equal(curriculum.tracks[1].frequencyScore, 700);

assert.equal(firstTrack.examples[0].targetReading, "た", "kun’yomi contribution stops before okurigana");
const invalidOkuriganaAttribution = normalizeReadingTrack({
  ...firstTrack,
  examples: [firstTrack.examples[0], { ...firstTrack.examples[1], targetReading: "たべ" }],
});
assert.equal(invalidOkuriganaAttribution.examples.length, 1);
assert.equal(invalidOkuriganaAttribution.eligible, false);

const incompleteFrequency = normalizeReadingCurriculum([{
  ...firstTrack,
  frequencyEvidence: { ...firstTrack.frequencyEvidence, words: firstTrack.frequencyEvidence.words.slice(0,1) },
}]);
assert.equal(incompleteFrequency.tracks[0].eligible, false);
assert.equal(incompleteFrequency.tracks[0].eligibilityReason, "frequency-ranking-incomplete");

const mixedFrequencySources = normalizeReadingCurriculum([
  firstTrack,
  { ...secondTrack, frequencyEvidence: { ...secondTrack.frequencyEvidence, version: "fixture-2025-v0" } },
]);
assert.equal(mixedFrequencySources.tracks.every(track => !track.eligible), true);
assert.equal(mixedFrequencySources.eligibleCount, 0);

const invalidCandidateBlocksCharacter = normalizeReadingCurriculum([
  firstTrack,
  { ...secondTrack, reading: "not-kana" },
]);
assert.equal(invalidCandidateBlocksCharacter.tracks[0].eligible, false);
assert.equal(invalidCandidateBlocksCharacter.eligibleCount, 0);

const duplicateTrackBlocksCharacter = normalizeReadingCurriculum([
  firstTrack,
  { ...firstTrack },
  secondTrack,
]);
assert.equal(duplicateTrackBlocksCharacter.tracks.every(track => !track.eligible), true);
assert.equal(duplicateTrackBlocksCharacter.eligibleCount, 0);

const blockedProgression = projectReadingProgression([
  { ...firstTrack, reviewStatus: "unreviewed", reviewedBy: "", reviewedAt: "" },
  secondTrack,
], [], { character: "食" });
assert.equal(blockedProgression.currentTrack, null);
assert.equal(blockedProgression.tracks[1].unlocked, false);

const first = curriculum.tracks[0];
const second = curriculum.tracks[1];
let components = {};
let tick = 0;
const store = createContentEvidenceStore({
  readComponents: () => components,
  writeComponents: value => { components = value; return true; },
}, {
  now: () => new Date(Date.parse("2026-11-01T10:00:00.000Z") + tick++ * 1000).toISOString(),
  limit: 128,
});

const firstExample = first.examples[0];
const secondExample = first.examples[1];
const firstId = makeReadingExampleEvidenceId(first.id, firstExample.vocabularyContentId);
const secondId = makeReadingExampleEvidenceId(first.id, secondExample.vocabularyContentId);

const selectedExample = selectReadingTrackExample(store, first);
assert.ok(first.examples.some(example => example.vocabularyContentId === selectedExample?.vocabularyContentId));
assert.equal(recordReadingTrackExposure(store, first, firstExample).state, "introduced");

for (const [contentId, wordId, sessionId] of [
  [firstId, firstExample.vocabularyContentId, "session-1"],
  [secondId, secondExample.vocabularyContentId, "session-1"],
  [firstId, firstExample.vocabularyContentId, "session-2"],
  [secondId, secondExample.vocabularyContentId, "session-2"],
]) {
  store.recordOutcome({
    mode: "reading",
    contentId,
    character: "食",
    contentKind: "reading-track-word",
    readingTrackId: first.id,
    vocabularyContentId: wordId,
    provenance: "fixture",
    outcome: "correct",
    independent: true,
    recovery: false,
    attemptType: "free_recall",
    sessionId,
  });
}

const readingRecords = store.list("reading", { character: "食" });
assert.equal(readingRecords.length, 2);
const mastered = projectReadingTrackMastery(first, readingRecords);
assert.equal(mastered.state, "mastered");
assert.equal(mastered.mastered, true);
assert.equal(mastered.hasMastered, true);
assert.equal(mastered.attempts, 4);
assert.equal(mastered.accuracy, 1);
assert.equal(mastered.vocabularyItems, 2);
assert.equal(mastered.sessions, 2);

const progression = projectReadingProgression([firstTrack, secondTrack], readingRecords, { character: "食" });
assert.equal(progression.currentTrackId, second.id);
assert.deepEqual(progression.newlyMasteredTrackIds, [first.id]);
assert.deepEqual(progression.newlyUnlockedTrackIds, [second.id]);
assert.equal(progression.tracks[0].mastered, true);
assert.equal(progression.tracks[1].unlocked, true);

const persistedTransitions = persistReadingProgressionTransitions(store, progression);
assert.deepEqual(persistedTransitions.mastered, [first.id]);
assert.deepEqual(persistedTransitions.unlocked, [second.id]);
const persistedRecords = store.list("reading", { character: "食" });
const afterPersistence = projectReadingProgression([firstTrack, secondTrack], persistedRecords, { character: "食" });
assert.deepEqual(afterPersistence.newlyUnlockedTrackIds, []);
assert.deepEqual(afterPersistence.newlyMasteredTrackIds, []);
assert.equal(afterPersistence.currentTrackId, second.id);

const secondTrackExample = second.examples[0];
const secondExampleId = makeReadingExampleEvidenceId(second.id, secondTrackExample.vocabularyContentId);
const beforeAssisted = store.get("reading", secondExampleId);
recordReadingTrackExposure(store, second, secondTrackExample);
const assisted = recordReadingTrackOutcome(store, second, secondTrackExample, {
  outcome: "correct",
  independent: false,
  recovery: true,
  attemptType: "guided_recovery",
  sessionId: "session-assisted",
});
assert.equal(assisted.independentPracticeCount, beforeAssisted?.independentPracticeCount || 0);
assert.deepEqual(assisted.sessionIds, beforeAssisted?.sessionIds || []);

const secondExampleDifferentTrack = second.examples[1];
recordReadingTrackOutcome(store, second, secondExampleDifferentTrack, {
  outcome: "correct",
  independent: true,
  recovery: false,
  attemptType: "free_recall",
  sessionId: "session-3",
});
const persistedSecondRecords = store.list("reading", { character: "食" });
const secondTrackProgress = projectReadingTrackMastery(second, persistedSecondRecords);
assert.equal(secondTrackProgress.attempts, 1);
assert.equal(secondTrackProgress.sessions, 1);
assert.equal(secondTrackProgress.mastered, false);

store.recordOutcome({
  mode: "reading",
  contentId: firstId,
  character: "食",
  contentKind: "reading-track-word",
  readingTrackId: first.id,
  vocabularyContentId: firstExample.vocabularyContentId,
  outcome: "wrong",
  independent: true,
  recovery: false,
  attemptType: "free_recall",
  sessionId: "session-3",
});
store.recordOutcome({
  mode: "reading",
  contentId: firstId,
  character: "食",
  contentKind: "reading-track-word",
  readingTrackId: first.id,
  vocabularyContentId: firstExample.vocabularyContentId,
  outcome: "wrong",
  independent: true,
  recovery: false,
  attemptType: "free_recall",
  sessionId: "session-4",
});
const afterMaintenance = projectReadingProgression([firstTrack, secondTrack], store.list("reading", { character: "食" }), { character: "食" });
assert.equal(afterMaintenance.tracks[0].mastered, true);
assert.equal(afterMaintenance.tracks[0].maintenanceAttention, true);
assert.equal(afterMaintenance.tracks[0].mastery.state, "weak");
assert.equal(afterMaintenance.tracks[1].unlocked, true);
assert.equal(afterMaintenance.currentTrackId, second.id);

const legacyComponents = {
  v19ContentEvidence: {
    "legacy": { mode: "vocabulary", contentId: "vocabulary:legacy", state: "stable", practiceCount: 2, correctCount: 2 },
  },
};
const legacyStore = createContentEvidenceStore({
  readComponents: () => legacyComponents,
  writeComponents: value => { Object.assign(legacyComponents, value); return true; },
});
const legacy = legacyStore.list("vocabulary")[0];
assert.equal(legacy.contentId, "vocabulary:legacy");
assert.deepEqual(legacy.sessionIds, []);
assert.equal(legacy.readingTrackId, "");

assert.equal(makeReadingTrackMasteryEvidenceId(first.id), `reading-track-mastered:${first.id}`);
console.log("v1.9 reading-track core: all assertions passed");
