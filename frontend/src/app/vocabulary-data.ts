export type VocabularyPartOfSpeech = { code: string; label: string };
export type VocabularyLibraryEntry = {
  schemaVersion: number;
  domain: "vocabulary";
  contentId: string;
  written: string;
  reading: string;
  lemma: string;
  glosses: string[];
  partOfSpeech: string[];
  partOfSpeechLabels: VocabularyPartOfSpeech[];
  linkedKanji: string[];
  provenance: { source: string; sourceVersion: string | null; sourceId: string | null };
  source: string;
  meaningLanguage: string;
  level: "N5" | "N4";
  levelBasis: string;
  common: boolean;
  readingRestrictions: string[];
  persianMeanings: string[];
  persianMeaningProvenance?: { source: string; version: string; language: "fa"; basis: string } | null;
  examples: Array<{ japanese: string; translation?: string; source?: string; reviewStatus?: string }>;
  sourceReview: string;
};
export type VocabularyPack = {
  schemaVersion: number;
  datasetId: string;
  datasetVersion: string;
  availability?: "unavailable";
  source: {
    name: string;
    maintainer?: string;
    processor?: string;
    release?: string;
    dictionaryDate?: string;
    license: string;
    attribution?: string;
    licenseUrl: string;
  };
  levelNote?: string;
  entriesChecksum: string;
  entries: VocabularyLibraryEntry[];
  errorCode?: string;
};

let packPromise: Promise<VocabularyPack> | null = null;

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

async function checksumEntries(entries: VocabularyLibraryEntry[]): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("VOCABULARY_INTEGRITY_UNAVAILABLE");
  const bytes = new TextEncoder().encode(JSON.stringify(entries));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
}

function validateEntry(value: unknown): value is VocabularyLibraryEntry {
  if (!isObject(value)) return false;
  return value.schemaVersion === 1 &&
    value.domain === "vocabulary" &&
    typeof value.contentId === "string" && value.contentId.startsWith("vocabulary:") &&
    typeof value.written === "string" && value.written.length > 0 &&
    typeof value.reading === "string" && /^[\u3040-\u30ffー・]+$/u.test(value.reading) &&
    Array.isArray(value.glosses) && value.glosses.length > 0 &&
    value.glosses.every(item => typeof item === "string" && item.trim().length > 0) &&
    Array.isArray(value.linkedKanji) &&
    Array.isArray(value.partOfSpeech) &&
    Array.isArray(value.persianMeanings) &&
    value.persianMeanings.every(item => typeof item === "string" && item.trim().length > 0) &&
    (value.persianMeanings.length === 0 || (isObject(value.persianMeaningProvenance) && typeof value.persianMeaningProvenance.source === "string" && typeof value.persianMeaningProvenance.version === "string" && value.persianMeaningProvenance.language === "fa" && typeof value.persianMeaningProvenance.basis === "string")) &&
    typeof value.level === "string" &&
    isObject(value.provenance) &&
    typeof value.provenance.source === "string";
}

async function fetchPack(): Promise<VocabularyPack> {
  const packPath = import.meta.env.DEV ? "vocabulary-starter-pack.json" : "react-dist/vocabulary-starter-pack.json";
  const url = new URL(packPath, document.baseURI);
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("VOCABULARY_PACK_HTTP_" + response.status);
  const value: unknown = await response.json();
  if (!isObject(value) || value.schemaVersion !== 1 || !Array.isArray(value.entries)) {
    throw new Error("VOCABULARY_PACK_SCHEMA_INVALID");
  }
  if (value.availability === "unavailable") {
    throw new Error(typeof value.errorCode === "string" ? value.errorCode : "VOCABULARY_PACK_UNAVAILABLE");
  }
  const entries = value.entries;
  if (!entries.length || !entries.every(validateEntry)) throw new Error("VOCABULARY_PACK_ENTRIES_INVALID");
  const ids = new Set(entries.map(entry => (entry as VocabularyLibraryEntry).contentId));
  if (ids.size !== entries.length) throw new Error("VOCABULARY_PACK_DUPLICATE_ID");
  const actual = await checksumEntries(entries as VocabularyLibraryEntry[]);
  if (actual !== value.entriesChecksum) throw new Error("VOCABULARY_PACK_INTEGRITY_FAILURE");
  if (!isObject(value.source) || value.source.name !== "JMdict" || typeof value.source.licenseUrl !== "string") {
    throw new Error("VOCABULARY_PACK_PROVENANCE_MISSING");
  }
  return value as unknown as VocabularyPack;
}

export function loadVocabularyPack(force = false): Promise<VocabularyPack> {
  if (force) packPromise = null;
  if (!packPromise) {
    packPromise = fetchPack().catch(error => {
      packPromise = null;
      throw error;
    });
  }
  return packPromise;
}
