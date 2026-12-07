import assert from "node:assert/strict";
import {
  buildReadingTrackReviewWorkbench,
  parseReadingFrequencyTsv,
  READING_FREQUENCY_SOURCE,
} from "./build-reading-track-review-workbench.mjs";

const frequencyTsv = [
  "rank\tlemma\tper_million",
  "3\t学校\t90.5",
  "2\t学生\t100",
  "1\t先生\t200",
  "7\t日本語\t50",
].join("\n");

const vocabularyPack = {
  schemaVersion: 1,
  datasetId: "test-vocabulary",
  datasetVersion: "fixture-1",
  entries: [
    {
      contentId: "vocabulary:jmdict:school",
      written: "学校",
      reading: "がっこう",
      glosses: ["school"],
      linkedKanji: ["kanji:学", "kanji:校"],
      provenance: { source: "jmdict", sourceVersion: "fixture", sourceId: "school" },
    },
    {
      contentId: "vocabulary:jmdict:student",
      written: "学生",
      reading: "がくせい",
      glosses: ["student"],
      linkedKanji: ["kanji:学", "kanji:生"],
      provenance: { source: "jmdict", sourceVersion: "fixture", sourceId: "student" },
    },
    {
      contentId: "vocabulary:jmdict:teacher",
      written: "先生",
      reading: "せんせい",
      glosses: ["teacher"],
      linkedKanji: ["kanji:先", "kanji:生"],
      provenance: { source: "jmdict", sourceVersion: "fixture", sourceId: "teacher" },
    },
    {
      contentId: "vocabulary:jmdict:japanese-language",
      written: "日本語",
      reading: "にほんご",
      glosses: ["Japanese language"],
      linkedKanji: ["kanji:日", "kanji:本", "kanji:語"],
      provenance: { source: "jmdict", sourceVersion: "fixture", sourceId: "japanese-language" },
    },
    {
      contentId: "vocabulary:jmdict:unranked",
      written: "学園",
      reading: "がくえん",
      glosses: ["academy"],
      linkedKanji: ["kanji:学", "kanji:園"],
      provenance: { source: "jmdict", sourceVersion: "fixture", sourceId: "unranked" },
    },
  ],
};

const parsed = parseReadingFrequencyTsv(frequencyTsv);
assert.equal(parsed.rowCount, 4);
assert.equal(parsed.uniqueLemmaCount, 4);
assert.equal(parsed.byLemma.get("学生").perMillion, 100);

const result = buildReadingTrackReviewWorkbench(vocabularyPack, frequencyTsv);
assert.equal(result.kind, "reading-track-editorial-review-workbench");
assert.equal(result.status, "review-material-only");
assert.equal(result.curriculumActivationAllowed, false);
assert.equal(result.frequencySource.dataset, READING_FREQUENCY_SOURCE.dataset);
assert.equal(READING_FREQUENCY_SOURCE.downloadUrl, "https://shiberu.app/data/frequency/ja-frequency-latest.tsv");
assert.match(result.frequencySource.checksum, /^[a-f0-9]{64}$/);
assert.equal(result.summary.vocabularyEntries, 5);
assert.equal(result.summary.characters, 8);
assert.equal(result.summary.linkedKanjiCandidates, 11);
assert.equal(result.summary.frequencyMatchedCandidates, 9);
assert.equal(result.summary.frequencyMissingCandidates, 2);

const 学 = result.characters.find(item => item.character === "学");
assert.ok(学);
assert.equal(学.candidateCount, 2);
assert.deepEqual(学.examples.map(item => item.written), ["学生", "学校"]);
assert.equal(学.unrankedCount, 1);
assert.equal(学.unrankedExamples[0].written, "学園");

const firstExample = 学.examples[0];
assert.equal(firstExample.targetReading, null);
assert.equal(firstExample.readingType, null);
assert.equal(firstExample.relation, null);
assert.equal(firstExample.reviewStatus, "unreviewed");
assert.equal(firstExample.reviewedBy, null);
assert.equal(firstExample.reviewedAt, null);
assert.equal(firstExample.candidateStatus, "requires-human-kanji-reading-association-review");
assert.equal(firstExample.fullReading, "がくせい");
assert.equal(firstExample.frequency.perMillion, 100);
assert.equal(firstExample.frequency.rank, 2);

const dayKanji = result.characters.find(item => item.character === "日");
assert.equal(dayKanji.examples[0].written, "日本語");
const languageKanji = result.characters.find(item => item.character === "語");
assert.equal(languageKanji.examples[0].vocabularyContentId, "vocabulary:jmdict:japanese-language");

assert.throws(
  () => parseReadingFrequencyTsv("rank\tword\tfrequency\n1\t学校\t90"),
  /READING_FREQUENCY_TSV_HEADER_INVALID/,
);
assert.throws(
  () => parseReadingFrequencyTsv("rank\tlemma\tper_million\nx\t学校\t90"),
  /READING_FREQUENCY_TSV_ROW_INVALID/,
);
assert.throws(
  () => buildReadingTrackReviewWorkbench({ availability: "unavailable", entries: [] }, frequencyTsv),
  /READING_WORKBENCH_VOCABULARY_PACK_UNAVAILABLE/,
);

console.log("Reading-track editorial workbench contracts passed.");
