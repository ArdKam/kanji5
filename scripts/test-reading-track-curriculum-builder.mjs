import assert from "node:assert/strict";
import {
  buildCurriculumModule,
  buildReadingTrackReviewTemplate,
  buildReviewedReadingCurriculum,
} from "./build-reading-track-curriculum.mjs";

const checksum = "a".repeat(64);
const candidate = (id, written, fullReading, perMillion, rank) => ({
  character: "学",
  vocabularyContentId: "vocabulary:fixture:" + id,
  written,
  fullReading,
  sourceGlosses: ["fixture gloss"],
  vocabularySource: "jmdict",
  vocabularySourceVersion: "fixture-v1",
  vocabularySourceId: id,
  targetReading: null,
  readingType: null,
  relation: null,
  reviewStatus: "unreviewed",
  reviewedBy: null,
  reviewedAt: null,
  candidateStatus: "requires-human-kanji-reading-association-review",
  frequency: { dataset: "Shiberu Japanese Word Frequency List 2026", version: "2026", perMillion, rank },
});
const workbench = {
  schemaVersion: 1,
  kind: "reading-track-editorial-review-workbench",
  status: "review-material-only",
  curriculumActivationAllowed: false,
  frequencySource: {
    dataset: "Shiberu Japanese Word Frequency List 2026",
    version: "2026",
    license: "CC BY 4.0",
    pageUrl: "https://shiberu.app/japanese-frequency-list",
    checksum,
  },
  characters: [{
    character: "学",
    candidateCount: 4,
    unrankedCount: 1,
    examples: [
      candidate("student", "学生", "がくせい", 100, 2),
      candidate("school", "学校", "がっこう", 90, 3),
      candidate("learn", "学ぶ", "まなぶ", 40, 8),
      candidate("learning", "学び", "まなび", 30, 10),
    ],
    unrankedExamples: [{
      character: "学",
      vocabularyContentId: "vocabulary:fixture:academy",
      written: "学園",
      fullReading: "がくえん",
      frequencyStatus: "not-found-in-pinned-frequency-file",
    }],
  }],
};
const reviewer = { name: "Reviewer Example", qualification: "Japanese-language educator", independentReview: true };
const source = (name, version, url) => ({ source: name, version, url });
const reviewedAt = "2026-12-20T10:00:00.000Z";
const approval = {
  schemaVersion: 1,
  kind: "reading-track-curriculum-review-approval",
  frequencySourceChecksum: checksum,
  reviewer,
  characters: [{
    character: "学",
    candidateSetReview: { complete: true, rationale: "All candidates in the pilot scope were reviewed; the unranked item is excluded.", reviewedAt },
    tracks: [
      {
        reading: "がく",
        readingType: "on",
        priorityRationale: "The reviewed examples have the higher combined per-million rate in the pinned corpus.",
        provenance: source("KANJIDIC2 and JMdict editorial review", "fixture-v1", "https://example.test/kanji/gaku"),
        reviewedAt,
        examples: [
          { vocabularyContentId: "vocabulary:fixture:student", targetReading: "がく", relation: "direct", meaning: "دانش‌آموز؛ دانشجو", provenance: source("JMdict", "fixture-v1", "https://example.test/word/student"), reviewedAt },
          { vocabularyContentId: "vocabulary:fixture:school", targetReading: "がっ", relation: "sound-change", meaning: "مدرسه", provenance: source("JMdict", "fixture-v1", "https://example.test/word/school"), reviewedAt },
        ],
      },
      {
        reading: "まな.ぶ",
        readingType: "kun",
        priorityRationale: "The reviewed examples demonstrate the native reading used with okurigana.",
        provenance: source("KANJIDIC2 and JMdict editorial review", "fixture-v1", "https://example.test/kanji/manabu"),
        reviewedAt,
        examples: [
          { vocabularyContentId: "vocabulary:fixture:learn", targetReading: "まなぶ", relation: "okurigana", meaning: "یاد گرفتن", provenance: source("JMdict", "fixture-v1", "https://example.test/word/manabu"), reviewedAt },
          { vocabularyContentId: "vocabulary:fixture:learning", targetReading: "まな", relation: "okurigana", meaning: "یادگیری", provenance: source("JMdict", "fixture-v1", "https://example.test/word/manabi"), reviewedAt },
        ],
      },
    ],
    exclusions: [{ vocabularyContentId: "vocabulary:fixture:academy", reason: "No match in the pinned frequency dataset; excluded from rank calculation." }],
  }],
};

const template = buildReadingTrackReviewTemplate(workbench);
assert.equal(template.frequencySourceChecksum, checksum);
assert.equal(template.reviewer.independentReview, false);
assert.equal(template.characters[0].tracks.length, 0);
assert.equal(template.characters[0].candidates.length, 4);
assert.equal(template.characters[0].unrankedCandidates.length, 1);

const result = buildReviewedReadingCurriculum(workbench, approval);
assert.equal(result.records.length, 2);
assert.equal(result.normalized.eligibleCount, 2);
assert.equal(result.normalized.tracks[0].reading, "がく");
assert.equal(result.normalized.tracks[0].priorityRank, 1);
assert.equal(result.normalized.tracks[1].reading, "まな.ぶ");
assert.equal(result.records[0].examples[1].targetReading, "がっ");
assert.equal(result.records[0].examples[1].reviewStatus, "verified");
assert.equal(result.characterEvidence[0].excludedCandidates.length, 1);
const moduleSource = buildCurriculumModule(result);
assert.match(moduleSource, /verified-pilot-curriculum/);
assert.match(moduleSource, /frequencySourceChecksum/);

assert.throws(() => buildReviewedReadingCurriculum(workbench, {
  ...approval,
  frequencySourceChecksum: "b".repeat(64),
}), /READING_CURRICULUM_FREQUENCY_CHECKSUM_MISMATCH/);
assert.throws(() => buildReviewedReadingCurriculum(workbench, {
  ...approval,
  reviewer: { ...reviewer, independentReview: false },
}), /READING_CURRICULUM_INDEPENDENT_REVIEW_ATTESTATION_REQUIRED/);
assert.throws(() => buildReviewedReadingCurriculum(workbench, {
  ...approval,
  characters: [{ ...approval.characters[0], candidateSetReview: { ...approval.characters[0].candidateSetReview, complete: false } }],
}), /READING_CURRICULUM_CANDIDATE_SET_NOT_COMPLETE/);
assert.throws(() => buildReviewedReadingCurriculum(workbench, {
  ...approval,
  characters: [{ ...approval.characters[0], tracks: approval.characters[0].tracks.slice(0, 1) }],
}), /READING_CURRICULUM_PROGRESSIVE_SET_REQUIRES_TWO_TRACKS/);
assert.throws(() => buildReviewedReadingCurriculum(workbench, {
  ...approval,
  characters: [{ ...approval.characters[0], exclusions: [] }],
}), /READING_CURRICULUM_CANDIDATES_UNACCOUNTED_FOR/);
assert.throws(() => buildReviewedReadingCurriculum(workbench, {
  ...approval,
  characters: [{
    ...approval.characters[0],
    tracks: approval.characters[0].tracks.map((track, index) => index ? track : {
      ...track,
      examples: track.examples.map((example, exampleIndex) => exampleIndex ? example : { ...example, targetReading: "え" }),
    }),
  }],
}), /READING_CURRICULUM_CORE_MARKED_TRACKS_INELIGIBLE/);
assert.throws(() => buildReviewedReadingCurriculum(workbench, {
  ...approval,
  characters: [{
    ...approval.characters[0],
    tracks: approval.characters[0].tracks.map((track, index) => index ? track : {
      ...track,
      examples: [...track.examples, { ...track.examples[0] }],
    }),
  }],
}), /READING_CURRICULUM_DUPLICATE_EXAMPLE/);

console.log("Reading-track curriculum review compiler contracts passed.");
