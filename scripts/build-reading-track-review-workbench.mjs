import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const READING_FREQUENCY_SOURCE = Object.freeze({
  dataset: "Shiberu Japanese Word Frequency List 2026",
  version: "2026",
  license: "CC BY 4.0",
  pageUrl: "https://shiberu.app/japanese-frequency-list",
  downloadUrl: "https://shiberu.app/data/frequency/ja-frequency-latest.tsv",
  credit: "Shiberu Japanese Word Frequency List 2026 by Shiberu (https://shiberu.app/japanese-frequency-list), licensed under CC BY 4.0.",
});

const sha256 = value => createHash("sha256").update(value).digest("hex");
const normalizeLemma = value => String(value ?? "").normalize("NFKC").trim();
const safeObject = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const isKanji = value => /^\p{Script=Han}$/u.test(String(value ?? ""));

export function parseReadingFrequencyTsv(input) {
  const source = String(input ?? "").replace(/^\uFEFF/, "");
  const lines = source.split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length < 2) throw new Error("READING_FREQUENCY_TSV_EMPTY");

  const header = lines[0].split("\t").map(value => value.trim());
  const required = ["rank", "lemma", "per_million"];
  if (header.length !== required.length || required.some((name, index) => header[index] !== name)) {
    throw new Error("READING_FREQUENCY_TSV_HEADER_INVALID");
  }

  const byLemma = new Map();
  let duplicateNormalizedLemmaCount = 0;
  for (let index = 1; index < lines.length; index += 1) {
    const columns = lines[index].split("\t");
    if (columns.length !== 3) {
      throw new Error("READING_FREQUENCY_TSV_COLUMN_COUNT_INVALID:" + (index + 1));
    }
    const rank = Number(columns[0].trim());
    const lemma = columns[1].trim();
    const perMillion = Number(columns[2].trim().replaceAll(",", ""));
    const key = normalizeLemma(lemma);
    if (!Number.isInteger(rank) || rank < 1 || !key || !Number.isFinite(perMillion) || perMillion <= 0) {
      throw new Error("READING_FREQUENCY_TSV_ROW_INVALID:" + (index + 1));
    }
    const row = Object.freeze({ rank, lemma, perMillion });
    const previous = byLemma.get(key);
    if (!previous) {
      byLemma.set(key, row);
    } else {
      duplicateNormalizedLemmaCount += 1;
      if (perMillion > previous.perMillion || (perMillion === previous.perMillion && rank < previous.rank)) {
        byLemma.set(key, row);
      }
    }
  }

  if (!byLemma.size) throw new Error("READING_FREQUENCY_TSV_NO_VALID_ROWS");
  return Object.freeze({
    byLemma,
    rowCount: lines.length - 1,
    uniqueLemmaCount: byLemma.size,
    duplicateNormalizedLemmaCount,
  });
}

function linkedKanjiCharacters(entry) {
  const result = [];
  const seen = new Set();
  for (const raw of Array.isArray(entry?.linkedKanji) ? entry.linkedKanji : []) {
    const contentId = String(raw ?? "");
    if (!contentId.startsWith("kanji:")) continue;
    const character = contentId.slice("kanji:".length);
    if (!isKanji(character) || !String(entry?.written ?? "").includes(character) || seen.has(character)) continue;
    seen.add(character);
    result.push(character);
  }
  return result;
}

function candidateBase(entry, character) {
  const provenance = safeObject(entry?.provenance);
  return {
    character,
    vocabularyContentId: String(entry?.contentId ?? ""),
    written: String(entry?.written ?? ""),
    fullReading: String(entry?.reading ?? ""),
    sourceGlosses: Array.isArray(entry?.glosses) ? entry.glosses.map(value => String(value)) : [],
    vocabularySource: String(provenance.source ?? entry?.source ?? ""),
    vocabularySourceVersion: String(provenance.sourceVersion ?? ""),
    vocabularySourceId: String(provenance.sourceId ?? entry?.sourceId ?? ""),
    targetReading: null,
    readingType: null,
    relation: null,
    reviewStatus: "unreviewed",
    reviewedBy: null,
    reviewedAt: null,
    candidateStatus: "requires-human-kanji-reading-association-review",
  };
}

export function buildReadingTrackReviewWorkbench(vocabularyPack, frequencyTsv, options = {}) {
  const pack = safeObject(vocabularyPack);
  if (!Array.isArray(pack.entries) || pack.availability === "unavailable") {
    throw new Error("READING_WORKBENCH_VOCABULARY_PACK_UNAVAILABLE");
  }
  const invalidEntries = pack.entries.filter(entry =>
    !String(entry?.contentId ?? "").startsWith("vocabulary:") ||
    !String(entry?.written ?? "").trim() ||
    !String(entry?.reading ?? "").trim()
  ).length;
  if (invalidEntries) throw new Error("READING_WORKBENCH_VOCABULARY_ENTRY_INVALID:" + invalidEntries);

  const frequency = parseReadingFrequencyTsv(frequencyTsv);
  const groups = new Map();
  let linkedCandidates = 0;
  let frequencyMatchedCandidates = 0;
  let frequencyMissingCandidates = 0;
  let invalidKanjiLinks = 0;

  for (const entry of pack.entries) {
    const characters = linkedKanjiCharacters(entry);
    const rawLinks = Array.isArray(entry?.linkedKanji) ? entry.linkedKanji : [];
    invalidKanjiLinks += rawLinks.length - characters.length;
    for (const character of characters) {
      linkedCandidates += 1;
      const group = groups.get(character) || { character, examples: [], unrankedExamples: [] };
      const base = candidateBase(entry, character);
      const frequencyRow = frequency.byLemma.get(normalizeLemma(entry.written));
      if (!frequencyRow) {
        frequencyMissingCandidates += 1;
        group.unrankedExamples.push({
          ...base,
          frequencyStatus: "not-found-in-pinned-frequency-file",
        });
      } else {
        frequencyMatchedCandidates += 1;
        group.examples.push({
          ...base,
          frequency: {
            dataset: READING_FREQUENCY_SOURCE.dataset,
            version: READING_FREQUENCY_SOURCE.version,
            rank: frequencyRow.rank,
            perMillion: frequencyRow.perMillion,
            matchedLemma: frequencyRow.lemma,
          },
        });
      }
      groups.set(character, group);
    }
  }

  const characters = [...groups.values()]
    .map(group => ({
      character: group.character,
      candidateCount: group.examples.length,
      unrankedCount: group.unrankedExamples.length,
      examples: group.examples.sort((a, b) =>
        b.frequency.perMillion - a.frequency.perMillion ||
        a.frequency.rank - b.frequency.rank ||
        a.vocabularyContentId.localeCompare(b.vocabularyContentId)
      ),
      unrankedExamples: group.unrankedExamples.sort((a, b) =>
        a.written.localeCompare(b.written) ||
        a.vocabularyContentId.localeCompare(b.vocabularyContentId)
      ),
    }))
    .sort((a, b) => a.character.localeCompare(b.character));

  const tsvBytes = Buffer.from(String(frequencyTsv ?? ""), "utf8");
  return {
    schemaVersion: 1,
    kind: "reading-track-editorial-review-workbench",
    status: "review-material-only",
    curriculumActivationAllowed: false,
    scope: "Candidates are limited to the currently generated Vocabulary starter pack; this is not an exhaustive reading curriculum.",
    vocabulary: {
      datasetId: String(pack.datasetId ?? "unknown"),
      datasetVersion: String(pack.datasetVersion ?? "unknown"),
      entryCount: pack.entries.length,
    },
    frequencySource: {
      dataset: READING_FREQUENCY_SOURCE.dataset,
      version: READING_FREQUENCY_SOURCE.version,
      license: READING_FREQUENCY_SOURCE.license,
      pageUrl: READING_FREQUENCY_SOURCE.pageUrl,
      downloadUrl: options.frequencyDownloadUrl || READING_FREQUENCY_SOURCE.downloadUrl,
      credit: READING_FREQUENCY_SOURCE.credit,
      checksumAlgorithm: "SHA-256",
      checksum: sha256(tsvBytes),
      sourceRowCount: frequency.rowCount,
      uniqueLemmaCount: frequency.uniqueLemmaCount,
      duplicateNormalizedLemmaCount: frequency.duplicateNormalizedLemmaCount,
      measure: "per-million-rate",
    },
    reviewContract: {
      requiredPerExample: ["targetReading", "relation", "vocabularyContentId", "written", "fullReading", "source provenance", "frequency evidence"],
      requiredPerTrack: ["readingType", "priorityBasis", "priorityRationale", "provenance", "reviewedBy", "reviewedAt"],
      rule: "Do not infer the kanji's pronunciation contribution from character position, kana length, or the full word reading. A reviewer must establish and record it independently.",
      activationRule: "Only the existing reading-track core may determine eligibility; this workbench never marks content verified or activates a track.",
    },
    summary: {
      vocabularyEntries: pack.entries.length,
      characters: characters.length,
      linkedKanjiCandidates: linkedCandidates,
      frequencyMatchedCandidates,
      frequencyMissingCandidates,
      invalidKanjiLinks,
    },
    characters,
  };
}

async function downloadFrequencyTsv() {
  const response = await fetch(READING_FREQUENCY_SOURCE.downloadUrl, {
    redirect: "follow",
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error("READING_FREQUENCY_DOWNLOAD_FAILED:" + response.status);
  const contentType = response.headers.get("content-type") || "";
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.subarray(0, 100).toString("utf8").includes("<!DOCTYPE html")) {
    throw new Error("READING_FREQUENCY_DOWNLOAD_NOT_TSV:" + contentType);
  }
  return bytes.toString("utf8");
}

function optionPath(name, fallback) {
  const prefix = "--" + name + "=";
  const argument = process.argv.find(value => value.startsWith(prefix));
  return argument ? path.resolve(argument.slice(prefix.length)) : fallback;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const vocabularyPath = optionPath("vocabulary", path.join(root, "frontend", "public", "vocabulary-starter-pack.json"));
  const frequencyCachePath = optionPath("frequency", path.join(root, "artifacts", "source-data", "ja-frequency-2026.tsv"));
  const outputPath = optionPath("output", path.join(root, "artifacts", "reading-track-review-workbench.json"));

  let vocabularyPack;
  try {
    vocabularyPack = JSON.parse(await fs.readFile(vocabularyPath, "utf8"));
  } catch (error) {
    throw new Error("READING_WORKBENCH_VOCABULARY_PACK_MISSING: run node scripts/build-vocabulary-starter-pack.mjs first", { cause: error });
  }

  let frequencyTsv;
  try {
    frequencyTsv = await fs.readFile(frequencyCachePath, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    frequencyTsv = await downloadFrequencyTsv();
    await fs.mkdir(path.dirname(frequencyCachePath), { recursive: true });
    await fs.writeFile(frequencyCachePath, frequencyTsv, "utf8");
  }

  const workbench = buildReadingTrackReviewWorkbench(vocabularyPack, frequencyTsv);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(workbench, null, 2) + "\n", "utf8");
  console.log("Generated " + path.relative(root, outputPath) +
    ": " + workbench.summary.linkedKanjiCandidates + " word/kanji candidates across " +
    workbench.summary.characters + " kanji.");
  console.log("Unranked candidates: " + workbench.summary.frequencyMissingCandidates +
    ". These remain excluded from frequency ordering and curriculum activation.");
  console.log("Frequency file SHA-256: " + workbench.frequencySource.checksum);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
