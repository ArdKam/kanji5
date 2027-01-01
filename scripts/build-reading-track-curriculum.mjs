import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeReadingCurriculum } from "../v1.9-reading-track-core.js";

const READING_TYPES = new Set(["on", "kun", "special"]);
const RELATIONS = new Set(["direct", "okurigana", "sound-change", "inflected", "special"]);
const KANA = /^[\u3040-\u30ffー・.\-]+$/u;
const clean = (value, limit = 500) => String(value ?? "").normalize("NFKC").replace(/[\t\r\n]+/g, " ").trim().slice(0, limit);
const object = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const validTimestamp = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
const validUrl = value => typeof value === "string" && /^https?:\/\//i.test(value.trim());

function assert(condition, code) {
  if (!condition) throw new Error(String(code));
}

function assertWorkbench(workbench) {
  assert(workbench?.kind === "reading-track-editorial-review-workbench", "READING_CURRICULUM_WORKBENCH_INVALID");
  assert(workbench?.status === "review-material-only" && workbench?.curriculumActivationAllowed === false, "READING_CURRICULUM_WORKBENCH_NOT_REVIEW_ONLY");
  assert(/^[a-f0-9]{64}$/.test(String(workbench?.frequencySource?.checksum || "")), "READING_CURRICULUM_FREQUENCY_CHECKSUM_INVALID");
  assert(clean(workbench?.frequencySource?.dataset, 120) && clean(workbench?.frequencySource?.version, 80) && clean(workbench?.frequencySource?.license, 80) && validUrl(workbench?.frequencySource?.pageUrl), "READING_CURRICULUM_FREQUENCY_SOURCE_INVALID");
  assert(Array.isArray(workbench?.characters), "READING_CURRICULUM_WORKBENCH_CHARACTERS_INVALID");
}

export function buildReadingTrackReviewTemplate(workbench) {
  assertWorkbench(workbench);
  return {
    schemaVersion: 1,
    kind: "reading-track-curriculum-review-approval",
    instructions: "Human editorial review only. Do not fill verified status by inference. A reviewer must attest to the complete pilot reading set for each included character and account for every candidate.",
    frequencySourceChecksum: workbench.frequencySource.checksum,
    reviewer: {
      name: "",
      qualification: "",
      independentReview: false,
    },
    characters: workbench.characters.map(group => ({
      character: group.character,
      candidateSetReview: {
        complete: false,
        rationale: "",
        reviewedAt: "",
      },
      candidates: group.examples.map(candidate => ({
        vocabularyContentId: candidate.vocabularyContentId,
        written: candidate.written,
        fullReading: candidate.fullReading,
        sourceGlosses: candidate.sourceGlosses,
        vocabularySource: candidate.vocabularySource,
        vocabularySourceVersion: candidate.vocabularySourceVersion,
        vocabularySourceId: candidate.vocabularySourceId,
        frequency: candidate.frequency,
      })),
      unrankedCandidates: group.unrankedExamples.map(candidate => ({
        vocabularyContentId: candidate.vocabularyContentId,
        written: candidate.written,
        fullReading: candidate.fullReading,
        sourceGlosses: candidate.sourceGlosses,
        reason: candidate.frequencyStatus,
      })),
      tracks: [],
      exclusions: [],
    })),
  };
}

function normalizeProvenance(raw, prefix) {
  const source = object(raw);
  const value = {
    source: clean(source.source, 120),
    version: clean(source.version, 80),
    url: clean(source.url, 500),
  };
  assert(value.source && value.version && validUrl(value.url), String(prefix) + "_PROVENANCE_INVALID");
  return value;
}

function buildTrack(characterReview, trackReview, reviewer, group, frequencySource) {
  const character = clean(characterReview.character, 8);
  const reading = clean(trackReview.reading, 80);
  const readingType = clean(trackReview.readingType, 20).toLowerCase();
  assert(/^\p{Script=Han}$/u.test(character), "READING_CURRICULUM_CHARACTER_INVALID");
  assert(KANA.test(reading) && READING_TYPES.has(readingType), "READING_CURRICULUM_TRACK_READING_INVALID");
  assert(clean(trackReview.priorityRationale, 360), "READING_CURRICULUM_PRIORITY_RATIONALE_REQUIRED");
  assert(validTimestamp(trackReview.reviewedAt), "READING_CURRICULUM_TRACK_REVIEW_TIMESTAMP_INVALID");

  const trackProvenance = normalizeProvenance(trackReview.provenance, "READING_CURRICULUM_TRACK");
  const examples = Array.isArray(trackReview.examples) ? trackReview.examples : [];
  assert(examples.length >= 2, "READING_CURRICULUM_TRACK_REQUIRES_TWO_EXAMPLES");
  const seen = new Set();
  const candidateMap = new Map(group.examples.map(row => [row.vocabularyContentId, row]));
  const normalizedExamples = examples.map(exampleReview => {
    const vocabularyContentId = clean(exampleReview.vocabularyContentId, 120);
    assert(candidateMap.has(vocabularyContentId), "READING_CURRICULUM_EXAMPLE_NOT_FREQUENCY_MATCHED");
    assert(!seen.has(vocabularyContentId), "READING_CURRICULUM_DUPLICATE_EXAMPLE");
    seen.add(vocabularyContentId);
    const candidate = candidateMap.get(vocabularyContentId);
    const targetReading = clean(exampleReview.targetReading, 80);
    const relation = clean(exampleReview.relation, 40);
    const meaning = clean(exampleReview.meaning, 240);
    assert(KANA.test(targetReading) && targetReading, "READING_CURRICULUM_TARGET_READING_INVALID");
    assert(RELATIONS.has(relation), "READING_CURRICULUM_RELATION_INVALID");
    assert(meaning, "READING_CURRICULUM_EXAMPLE_MEANING_REQUIRED");
    assert(validTimestamp(exampleReview.reviewedAt), "READING_CURRICULUM_EXAMPLE_REVIEW_TIMESTAMP_INVALID");
    return {
      vocabularyContentId,
      written: candidate.written,
      fullReading: candidate.fullReading,
      targetReading,
      meaning,
      relation,
      provenance: normalizeProvenance(exampleReview.provenance, "READING_CURRICULUM_EXAMPLE"),
      reviewStatus: "verified",
      reviewedBy: reviewer.name,
      reviewedAt: exampleReview.reviewedAt,
    };
  });

  const frequencyWords = normalizedExamples.map(example => {
    const frequency = candidateMap.get(example.vocabularyContentId).frequency;
    assert(Number.isFinite(Number(frequency?.perMillion)) && Number(frequency.perMillion) > 0, "READING_CURRICULUM_EXAMPLE_FREQUENCY_INVALID");
    assert(Number.isInteger(Number(frequency?.rank)) && Number(frequency.rank) > 0, "READING_CURRICULUM_EXAMPLE_RANK_INVALID");
    assert(frequency.dataset === frequencySource.dataset && frequency.version === frequencySource.version, "READING_CURRICULUM_FREQUENCY_SOURCE_MISMATCH");
    return {
      vocabularyContentId: example.vocabularyContentId,
      perMillion: Number(frequency.perMillion),
      rank: Number(frequency.rank),
    };
  });

  return {
    character,
    reading,
    readingType,
    priorityBasis: "corpus-frequency-score",
    priorityRationale: clean(trackReview.priorityRationale, 360),
    provenance: trackProvenance,
    reviewStatus: "verified",
    reviewedBy: reviewer.name,
    reviewedAt: trackReview.reviewedAt,
    frequencyEvidence: {
      dataset: frequencySource.dataset,
      version: frequencySource.version,
      license: frequencySource.license,
      url: frequencySource.pageUrl,
      measure: "per-million-rate",
      words: frequencyWords,
    },
    examples: normalizedExamples,
  };
}

export function buildReviewedReadingCurriculum(workbench, approval) {
  assertWorkbench(workbench);
  assert(approval?.kind === "reading-track-curriculum-review-approval" && approval?.schemaVersion === 1, "READING_CURRICULUM_APPROVAL_FORMAT_INVALID");
  assert(approval.frequencySourceChecksum === workbench.frequencySource.checksum, "READING_CURRICULUM_FREQUENCY_CHECKSUM_MISMATCH");
  const reviewer = object(approval.reviewer);
  reviewer.name = clean(reviewer.name, 120);
  reviewer.qualification = clean(reviewer.qualification, 240);
  assert(reviewer.name && reviewer.qualification && reviewer.independentReview === true, "READING_CURRICULUM_INDEPENDENT_REVIEW_ATTESTATION_REQUIRED");
  assert(Array.isArray(approval.characters) && approval.characters.length > 0, "READING_CURRICULUM_NO_CHARACTER_REVIEWS");

  const groups = new Map(workbench.characters.map(group => [group.character, group]));
  const seenCharacters = new Set();
  const records = [];
  const characterEvidence = [];

  for (const characterReview of approval.characters) {
    const character = clean(characterReview?.character, 8);
    assert(groups.has(character) && !seenCharacters.has(character), "READING_CURRICULUM_CHARACTER_REVIEW_INVALID");
    seenCharacters.add(character);
    const group = groups.get(character);
    const candidateSetReview = object(characterReview.candidateSetReview);
    assert(candidateSetReview.complete === true, "READING_CURRICULUM_CANDIDATE_SET_NOT_COMPLETE");
    assert(clean(candidateSetReview.rationale, 700), "READING_CURRICULUM_CANDIDATE_SET_RATIONALE_REQUIRED");
    assert(validTimestamp(candidateSetReview.reviewedAt), "READING_CURRICULUM_CANDIDATE_SET_REVIEW_TIMESTAMP_INVALID");

    const tracks = Array.isArray(characterReview.tracks) ? characterReview.tracks : [];
    assert(tracks.length >= 2, "READING_CURRICULUM_PROGRESSIVE_SET_REQUIRES_TWO_TRACKS");
    const exclusions = Array.isArray(characterReview.exclusions) ? characterReview.exclusions : [];
    const excluded = new Map();
    for (const item of exclusions) {
      const id = clean(item?.vocabularyContentId, 120);
      const reason = clean(item?.reason, 500);
      assert(id && reason && !excluded.has(id), "READING_CURRICULUM_EXCLUSION_INVALID");
      const exists = group.examples.some(row => row.vocabularyContentId === id) || group.unrankedExamples.some(row => row.vocabularyContentId === id);
      assert(exists, "READING_CURRICULUM_EXCLUSION_NOT_IN_WORKBENCH");
      excluded.set(id, reason);
    }

    const assigned = new Set();
    const characterRecords = tracks.map(trackReview => {
      const record = buildTrack(characterReview, trackReview, reviewer, group, workbench.frequencySource);
      for (const example of record.examples) {
        assert(!assigned.has(example.vocabularyContentId), "READING_CURRICULUM_CANDIDATE_ASSIGNED_MULTIPLE_TIMES");
        assert(!excluded.has(example.vocabularyContentId), "READING_CURRICULUM_CANDIDATE_BOTH_USED_AND_EXCLUDED");
        assigned.add(example.vocabularyContentId);
      }
      return record;
    });
    const allCandidateIds = new Set([
      ...group.examples.map(row => row.vocabularyContentId),
      ...group.unrankedExamples.map(row => row.vocabularyContentId),
    ]);
    for (const id of allCandidateIds) {
      assert(assigned.has(id) || excluded.has(id), "READING_CURRICULUM_CANDIDATES_UNACCOUNTED_FOR");
    }
    for (const id of [...assigned, ...excluded.keys()]) {
      assert(allCandidateIds.has(id), "READING_CURRICULUM_CANDIDATE_OUTSIDE_WORKBENCH");
    }
    for (const row of group.unrankedExamples) {
      assert(!assigned.has(row.vocabularyContentId), "READING_CURRICULUM_UNRANKED_EXAMPLE_CANNOT_BE_USED");
      assert(excluded.has(row.vocabularyContentId), "READING_CURRICULUM_UNRANKED_EXAMPLE_REQUIRES_EXCLUSION");
    }
    const trackKeys = new Set();
    for (const record of characterRecords) {
      const key = record.readingType + "\u0000" + record.reading;
      assert(!trackKeys.has(key), "READING_CURRICULUM_DUPLICATE_TRACK_READING");
      trackKeys.add(key);
    }
    records.push(...characterRecords);
    characterEvidence.push({
      character,
      reviewedBy: reviewer.name,
      reviewerQualification: reviewer.qualification,
      reviewedAt: candidateSetReview.reviewedAt,
      completenessRationale: clean(candidateSetReview.rationale, 700),
      excludedCandidates: [...excluded.entries()].map(([vocabularyContentId, reason]) => ({ vocabularyContentId, reason })),
    });
  }

  const normalized = normalizeReadingCurriculum(records);
  assert(normalized.rejected.length === 0, "READING_CURRICULUM_CORE_REJECTED_TRACKS");
  assert(normalized.eligibleCount === records.length, "READING_CURRICULUM_CORE_MARKED_TRACKS_INELIGIBLE");
  assert(normalized.tracks.length === records.length, "READING_CURRICULUM_CORE_TRACK_COUNT_MISMATCH");

  return {
    records,
    normalized,
    characterEvidence,
    frequencySource: workbench.frequencySource,
  };
}

export function buildCurriculumModule(result) {
  const payload = JSON.stringify(result.records, null, 2);
  const serializedPayload = JSON.stringify(payload);
  const status = {
    status: "verified-pilot-curriculum",
    frequencySource: result.frequencySource.dataset,
    frequencySourceVersion: result.frequencySource.version,
    frequencySourceLicense: result.frequencySource.license,
    frequencySourceUrl: result.frequencySource.pageUrl,
    frequencySourceChecksum: result.frequencySource.checksum,
    reviewedTrackCount: result.records.length,
    reviewedCharacterCount: result.characterEvidence.length,
    characterReviews: result.characterEvidence,
  };
  return [
    "// Generated by scripts/build-reading-track-curriculum.mjs from explicit human review attestations.",
    "// Do not edit by hand; regenerate from the pinned workbench and approval file.",
    "export const READING_TRACK_CURRICULUM_VERSION = 1;",
    "export const READING_TRACK_CURRICULUM = Object.freeze(JSON.parse(" + serializedPayload + "));",
    "export const READING_TRACK_CURRICULUM_STATUS = Object.freeze(" + JSON.stringify(status, null, 2) + ");",
    "",
  ].join("\n");
}

function optionPath(name, fallback) {
  const prefix = "--" + name + "=";
  const argument = process.argv.find(value => value.startsWith(prefix));
  return argument ? path.resolve(argument.slice(prefix.length)) : fallback;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const workbenchPath = optionPath("workbench", path.join(root, "artifacts", "reading-track-review-workbench.json"));
  const workbench = JSON.parse(await fs.readFile(workbenchPath, "utf8"));
  const templateMode = process.argv.includes("--template");
  const outputPath = optionPath("output", templateMode
    ? path.join(root, "artifacts", "reading-track-review-template.json")
    : path.join(root, "artifacts", "reading-track-curriculum-candidate.js"));

  let output;
  if (templateMode) {
    output = JSON.stringify(buildReadingTrackReviewTemplate(workbench), null, 2) + "\n";
  } else {
    const reviewPath = optionPath("review", path.join(root, "artifacts", "reading-track-review-approval.json"));
    const approval = JSON.parse(await fs.readFile(reviewPath, "utf8"));
    const result = buildReviewedReadingCurriculum(workbench, approval);
    output = buildCurriculumModule(result);
    console.log("Validated " + result.records.length + " reading tracks across " + result.characterEvidence.length + " kanji.");
  }
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, output, "utf8");
  console.log("Wrote " + path.relative(root, outputPath) + ".");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
