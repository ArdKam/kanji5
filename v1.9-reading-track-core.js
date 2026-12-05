export const READING_TRACK_SCHEMA_VERSION = 1;

export const READING_TRACK_POLICY = Object.freeze({
  minimumVerifiedExamples: 2,
  minimumIndependentAttempts: 4,
  minimumDistinctVocabularyItems: 2,
  minimumDistinctSessions: 2,
  masteryAccuracy: 0.92,
  recentWrongAttentionThreshold: 2,
});

const READING_TYPES = new Set(["on", "kun", "special"]);
const EXAMPLE_RELATIONS = new Set(["direct", "okurigana", "sound-change", "inflected", "special"]);
const VALID_OUTCOMES = new Set(["correct", "wrong", "unknown", "near_miss"]);
const text = (value, limit = 240) => String(value ?? "").normalize("NFKC").replace(/[\t\r\n]+/g, " ").trim().slice(0, limit);
const safeObject = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const kanaOnly = value => /^[\u3040-\u30ffー・.\-]+$/u.test(String(value ?? "").normalize("NFKC"));
const normalizeKana = value => String(value ?? "").normalize("NFKC").replace(/[.\-・\s\u3000]/g, "");
const validTimestamp = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
const validSourceUrl = value => typeof value === "string" && /^https?:\/\//i.test(value.trim());
const oneKanji = value => /^[\u3400-\u9fff]$/u.test(String(value ?? ""));
const stableUnique = values => [...new Set((Array.isArray(values) ? values : []).map(value => text(value, 120)).filter(Boolean))];

export function makeReadingTrackId(character, reading, readingType) {
  const kanji = text(character, 8);
  const target = text(reading, 80);
  const type = String(readingType ?? "").trim().toLowerCase();
  if (!oneKanji(kanji) || !kanaOnly(target) || !READING_TYPES.has(type)) {
    throw new Error("INVALID_READING_TRACK_ID_INPUT");
  }
  return `reading:${encodeURIComponent(kanji)}:${type}:${encodeURIComponent(target)}`;
}

export function makeReadingExampleEvidenceId(trackId, vocabularyContentId) {
  const track = text(trackId, 160);
  const word = text(vocabularyContentId, 120);
  if (!track || !word.startsWith("vocabulary:")) throw new Error("INVALID_READING_EXAMPLE_ID_INPUT");
  const contentId = `reading-word:${track}:${word}`;
  if (contentId.length > 240) throw new Error("READING_EXAMPLE_ID_TOO_LONG");
  return contentId;
}

export function makeReadingTrackUnlockEvidenceId(trackId) {
  const track = text(trackId, 160);
  if (!track) throw new Error("READING_TRACK_ID_REQUIRED");
  const contentId = `reading-track-unlock:${track}`;
  if (contentId.length > 240) throw new Error("READING_TRACK_ID_TOO_LONG");
  return contentId;
}

export function makeReadingTrackMasteryEvidenceId(trackId) {
  const track = text(trackId, 160);
  if (!track) throw new Error("READING_TRACK_ID_REQUIRED");
  const contentId = `reading-track-mastered:${track}`;
  if (contentId.length > 240) throw new Error("READING_TRACK_ID_TOO_LONG");
  return contentId;
}

function normalizeFrequencyEvidence(raw, examples) {
  const source = safeObject(raw);
  const dataset = text(source.dataset, 120);
  const version = text(source.version, 80);
  const license = text(source.license, 80);
  const url = text(source.url, 500);
  const measure = String(source.measure || "").trim();
  const rawWords = Array.isArray(source.words) ? source.words : [];
  const words = rawWords.map(row => {
    const item = safeObject(row);
    const vocabularyContentId = text(item.vocabularyContentId, 120);
    const count = Number(item.count);
    const perMillion = Number(item.perMillion);
    const rank = Number(item.rank);
    const validMeasure = measure === "corpus-token-count"
      ? Number.isFinite(count) && count > 0
      : measure === "per-million-rate"
        ? Number.isFinite(perMillion) && perMillion > 0
        : measure === "inverse-frequency-rank"
          ? Number.isInteger(rank) && rank > 0
          : false;
    if (!vocabularyContentId.startsWith("vocabulary:") || !validMeasure) return null;
    return Object.freeze({
      vocabularyContentId,
      count: Number.isFinite(count) && count > 0 ? count : null,
      perMillion: Number.isFinite(perMillion) && perMillion > 0 ? perMillion : null,
      rank: Number.isInteger(rank) && rank > 0 ? rank : null
    });
  }).filter(Boolean);
  const byId = new Map(words.map(row => [row.vocabularyContentId, row]));
  const exampleIds = examples.map(example => example.vocabularyContentId);
  const complete = Boolean(
    dataset && version && license && validSourceUrl(url) &&
    ["corpus-token-count","per-million-rate","inverse-frequency-rank"].includes(measure) &&
    exampleIds.length >= READING_TRACK_POLICY.minimumVerifiedExamples &&
    exampleIds.every(id => byId.has(id)) &&
    new Set(exampleIds).size === exampleIds.length
  );
  const frequencyScore = complete
    ? exampleIds.reduce((sum, id) => {
        const row = byId.get(id);
        return sum + (measure === "corpus-token-count" ? Number(row?.count || 0) : measure === "per-million-rate" ? Number(row?.perMillion || 0) : 1 / Number(row?.rank || 1));
      }, 0)
    : 0;
  return Object.freeze({
    dataset,
    version,
    license,
    url,
    measure,
    words: Object.freeze(words),
    complete,
    frequencyScore,
  });
}

function normalizeExample(raw, character, trackReading) {
  const source = safeObject(raw);
  const written = text(source.written, 120);
  const fullReading = text(source.fullReading || source.reading, 120);
  const targetReading = text(source.targetReading, 80);
  const meaning = text(source.meaning, 240);
  const vocabularyContentId = text(source.vocabularyContentId, 120);
  const relation = EXAMPLE_RELATIONS.has(String(source.relation || "")) ? String(source.relation) : "";
  const provenance = safeObject(source.provenance);
  const sourceName = text(provenance.source || source.source, 120);
  const sourceVersion = text(provenance.version || source.sourceVersion, 80);
  const sourceUrl = text(provenance.url || source.sourceUrl, 500);
  const reviewStatus = source.reviewStatus === "verified" ? "verified" : "unreviewed";
  const reviewedBy = text(source.reviewedBy, 120);
  const reviewedAt = validTimestamp(source.reviewedAt) ? source.reviewedAt : "";
  const normalizedTrackReading = normalizeKana(trackReading);
  const normalizedTargetReading = normalizeKana(targetReading);
  const normalizedFullReading = normalizeKana(fullReading);
  const readingBoundary = String(trackReading ?? "").split(/[.\\-]/, 1)[0];
  const normalizedKanjiReadingPart = normalizeKana(readingBoundary);
  const usesOkuriganaBoundary = /[.\\-]/.test(String(trackReading ?? ""));
  const relationIsPlausible = relation === "sound-change" || relation === "special"
    ? true
    : (relation === "okurigana" || relation === "inflected") && usesOkuriganaBoundary
      ? normalizedTargetReading === normalizedKanjiReadingPart
      : normalizedTrackReading.startsWith(normalizedTargetReading);
  const structurallyValid = Boolean(
    written &&
    written.includes(character) &&
    kanaOnly(fullReading) &&
    kanaOnly(targetReading) &&
    normalizedTargetReading &&
    normalizedFullReading.includes(normalizedTargetReading) &&
    relationIsPlausible &&
    meaning &&
    vocabularyContentId.startsWith("vocabulary:") &&
    relation &&
    sourceName &&
    sourceVersion &&
    validSourceUrl(sourceUrl)
  );
  const independentlyReviewed = reviewStatus === "verified" && Boolean(reviewedBy && reviewedAt);
  if (!structurallyValid) return null;
  return Object.freeze({
    vocabularyContentId,
    written,
    fullReading,
    targetReading,
    meaning,
    relation,
    provenance: Object.freeze({ source: sourceName, version: sourceVersion, url: sourceUrl }),
    reviewStatus: independentlyReviewed ? "verified" : "unreviewed",
    reviewedBy: independentlyReviewed ? reviewedBy : null,
    reviewedAt: independentlyReviewed ? reviewedAt : null,
  });
}

export function normalizeReadingTrack(raw) {
  const source = safeObject(raw);
  const character = text(source.character, 8);
  const reading = text(source.reading, 80);
  const readingType = String(source.readingType || "").trim().toLowerCase();
  const priorityRank = Math.max(0, Math.floor(Number(source.priorityRank) || 0));
  if (!oneKanji(character) || !kanaOnly(reading) || !READING_TYPES.has(readingType)) {
    return null;
  }
  const id = makeReadingTrackId(character, reading, readingType);
  if (source.id && String(source.id) !== id) return null;
  const provenance = safeObject(source.provenance);
  const sourceName = text(provenance.source || source.source, 120);
  const sourceVersion = text(provenance.version || source.sourceVersion, 80);
  const sourceUrl = text(provenance.url || source.sourceUrl, 500);
  const reviewedBy = text(source.reviewedBy, 120);
  const reviewedAt = validTimestamp(source.reviewedAt) ? source.reviewedAt : "";
  const metadataComplete = Boolean(
    text(source.priorityBasis, 120) &&
    text(source.priorityRationale, 360) &&
    sourceName &&
    sourceVersion &&
    validSourceUrl(sourceUrl)
  );
  const reviewStatus = source.reviewStatus === "verified" && metadataComplete && reviewedBy && reviewedAt
    ? "verified"
    : "unreviewed";
  const examples = (Array.isArray(source.examples) ? source.examples : [])
    .map(example => normalizeExample(example, character, reading))
    .filter(Boolean);
  const uniqueExamples = [];
  const seen = new Set();
  for (const example of examples) {
    if (seen.has(example.vocabularyContentId)) continue;
    seen.add(example.vocabularyContentId);
    uniqueExamples.push(example);
  }
  const allExamplesReviewed = uniqueExamples.length >= READING_TRACK_POLICY.minimumVerifiedExamples &&
    uniqueExamples.every(example => example.reviewStatus === "verified");
  const frequencyEvidence = normalizeFrequencyEvidence(source.frequencyEvidence, uniqueExamples);
  const eligible = reviewStatus === "verified" && allExamplesReviewed && frequencyEvidence.complete;
  const eligibilityReason = eligible
    ? "verified-content-ready"
    : reviewStatus !== "verified"
      ? "track-not-reviewed"
      : uniqueExamples.length < READING_TRACK_POLICY.minimumVerifiedExamples
        ? "insufficient-verified-examples"
        : !allExamplesReviewed
          ? "example-not-reviewed"
          : "frequency-evidence-incomplete";
  return Object.freeze({
    schemaVersion: READING_TRACK_SCHEMA_VERSION,
    id,
    character,
    reading,
    readingType,
    priorityRank,
    frequencyEvidence,
    frequencyScore: frequencyEvidence.frequencyScore,
    priorityBasis: text(source.priorityBasis, 120),
    priorityRationale: text(source.priorityRationale, 360),
    provenance: Object.freeze({ source: sourceName || "unknown", version: sourceVersion || null, url: sourceUrl || null }),
    reviewStatus,
    reviewedBy: reviewStatus === "verified" ? reviewedBy : null,
    reviewedAt: reviewStatus === "verified" ? reviewedAt : null,
    examples: Object.freeze(uniqueExamples),
    eligible,
    eligibilityReason,
  });
}

export function normalizeReadingCurriculum(records) {
  const normalized = [];
  const rejected = [];
  const seenIds = new Set();
  for (const raw of Array.isArray(records) ? records : []) {
    const track = normalizeReadingTrack(raw);
    if (!track) {
      rejected.push({ id: text(raw?.id, 160), reason: "invalid-reading-track" });
      continue;
    }
    if (seenIds.has(track.id)) {
      rejected.push({ id: track.id, reason: "duplicate-reading-track" });
      const duplicateCharacter = text(raw?.character, 8);
      if (oneKanji(duplicateCharacter)) {
        const rows = normalized.filter(item => item.character === duplicateCharacter);
        for (const row of rows) {
          const index = normalized.indexOf(row);
          normalized[index] = Object.freeze({ ...row, eligible: false, eligibilityReason: "duplicate-reading-track" });
        }
      }
      continue;
    }
    seenIds.add(track.id);
    normalized.push(track);
  }

  const tracks = [];
  const tracksByCharacter = new Map();
  const blockedCharacters = new Set();
  for (const raw of Array.isArray(records) ? records : []) {
    const character = text(raw?.character, 8);
    if (!oneKanji(character)) continue;
    if (!normalizeReadingTrack(raw)) blockedCharacters.add(character);
  }
  for (const track of normalized) {
    const rows = tracksByCharacter.get(track.character) || [];
    rows.push(track);
    tracksByCharacter.set(track.character, rows);
  }
  for (const [character, rows] of tracksByCharacter) {
    const sorted = rows.slice().sort((a, b) =>
      b.frequencyScore - a.frequencyScore ||
      a.id.localeCompare(b.id)
    );
    // Ranking is only comparable when all candidates use the same pinned
    // source, version and measure. Any invalid candidate blocks this kanji.
    const frequencyContracts = new Set(sorted.map(row => [
      row.frequencyEvidence.dataset,
      row.frequencyEvidence.version,
      row.frequencyEvidence.license,
      row.frequencyEvidence.url,
      row.frequencyEvidence.measure,
    ].join("|")));
    const rankingComplete = sorted.length > 0 &&
      !blockedCharacters.has(character) &&
      frequencyContracts.size === 1 &&
      sorted.every(row => row.eligible && row.frequencyEvidence.complete);
    sorted.forEach((row, index) => {
      tracks.push(Object.freeze({
        ...row,
        priorityRank: index + 1,
        eligible: rankingComplete,
        eligibilityReason: rankingComplete ? "verified-content-ready" : "frequency-ranking-incomplete",
      }));
    });
  }
  tracks.sort((a, b) => a.character.localeCompare(b.character) || a.priorityRank - b.priorityRank || a.id.localeCompare(b.id));
  return Object.freeze({
    schemaVersion: READING_TRACK_SCHEMA_VERSION,
    tracks: Object.freeze(tracks),
    rejected: Object.freeze(rejected),
    eligibleCount: tracks.filter(track => track.eligible).length,
  });
}

function trackRecords(track, records) {
  const exampleIds = new Set(track.examples.filter(example => example.reviewStatus === "verified").map(example => example.vocabularyContentId));
  return (Array.isArray(records) ? records : []).filter(record =>
    record?.mode === "reading" &&
    record?.readingTrackId === track.id &&
    record?.contentKind === "reading-track-word" &&
    exampleIds.has(String(record?.vocabularyContentId || ""))
  );
}

export function projectReadingTrackMastery(trackInput, records = [], options = {}) {
  const track = trackInput?.schemaVersion === READING_TRACK_SCHEMA_VERSION ? trackInput : normalizeReadingTrack(trackInput);
  if (!track || !track.eligible) {
    return Object.freeze({ trackId: track?.id || "", state: "unavailable", mastered: false, hasMastered: false, eligible: false, attempts: 0, correct: 0, accuracy: null, vocabularyItems: 0, sessions: 0, maintenanceAttention: false });
  }
  const rows = trackRecords(track, records);
  const attempts = rows.reduce((sum, row) => sum + Math.max(0, Number(row.independentPracticeCount) || 0), 0);
  const correct = rows.reduce((sum, row) => sum + Math.max(0, Number(row.correctCount) || 0), 0);
  const vocabularyItems = new Set(rows.filter(row => Number(row.independentPracticeCount) > 0).map(row => row.vocabularyContentId)).size;
  const sessions = new Set(rows.flatMap(row => Array.isArray(row.sessionIds) ? row.sessionIds : []).map(value => text(value, 120)).filter(Boolean)).size;
  const exposureCount = rows.reduce((sum, row) => sum + Math.max(0, Number(row.exposureCount) || 0), 0);
  const recentWrongCount = rows.reduce((sum, row) => sum + Math.max(0, Number(row.recentWrongCount) || 0), 0);
  const accuracy = attempts ? correct / attempts : null;
  const policy = { ...READING_TRACK_POLICY, ...safeObject(options.policy) };
  const masteryMarker = (Array.isArray(records) ? records : []).some(row =>
    row?.mode === "reading" && row?.contentKind === "reading-track-mastered" && row?.readingTrackId === track.id
  );
  const masteredByEvidence = attempts >= policy.minimumIndependentAttempts &&
    vocabularyItems >= policy.minimumDistinctVocabularyItems &&
    sessions >= policy.minimumDistinctSessions &&
    accuracy >= policy.masteryAccuracy;
  const hasMastered = masteryMarker || masteredByEvidence;
  const maintenanceAttention = hasMastered && recentWrongCount >= policy.recentWrongAttentionThreshold;
  let state = "unseen";
  if (maintenanceAttention) state = "weak";
  else if (hasMastered) state = "mastered";
  else if (attempts >= 2 && ((accuracy ?? 0) < 0.6 || recentWrongCount >= policy.recentWrongAttentionThreshold)) state = "weak";
  else if (attempts > 0) state = "learning";
  else if (exposureCount > 0) state = "introduced";
  return Object.freeze({
    trackId: track.id,
    state,
    mastered: hasMastered,
    hasMastered,
    eligible: true,
    attempts,
    correct,
    accuracy,
    vocabularyItems,
    sessions,
    exposureCount,
    recentWrongCount,
    maintenanceAttention,
    confidence: Math.max(0, Math.min(1, attempts / 8)),
    masterySource: masteryMarker ? "persisted-mastery-marker" : masteredByEvidence ? "independent-word-reading-evidence" : "insufficient-evidence",
  });
}

export function projectReadingProgression(trackInputs, records = [], options = {}) {
  const normalized = normalizeReadingCurriculum(trackInputs);
  const character = text(options.character, 8);
  const tracks = normalized.tracks.filter(track => !character || track.character === character);
  const rows = Array.isArray(records) ? records : [];
  const unlockedMarkers = new Set(rows
    .filter(row => row?.mode === "reading" && row?.contentKind === "reading-track-unlock")
    .map(row => String(row.readingTrackId || "")));
  const masteryMarkers = new Set(rows
    .filter(row => row?.mode === "reading" && row?.contentKind === "reading-track-mastered")
    .map(row => String(row.readingTrackId || "")));
  const views = [];
  const newlyUnlockedTrackIds = [];
  const newlyMasteredTrackIds = [];
  let previousEverMastered = false;
  for (let index = 0; index < tracks.length; index += 1) {
    const track = tracks[index];
    const mastery = projectReadingTrackMastery(track, rows, options);
    const unlocked = track.eligible && (index === 0 || unlockedMarkers.has(track.id) || previousEverMastered);
    const previouslyUnlocked = unlockedMarkers.has(track.id) || index === 0;
    const wasMastered = masteryMarkers.has(track.id);
    if (unlocked && !previouslyUnlocked) newlyUnlockedTrackIds.push(track.id);
    if (mastery.hasMastered && !wasMastered) newlyMasteredTrackIds.push(track.id);
    views.push(Object.freeze({
      ...track,
      unlocked,
      mastery,
      mastered: mastery.hasMastered,
      maintenanceAttention: mastery.maintenanceAttention,
    }));
    previousEverMastered = mastery.hasMastered;
  }
  const active = views.find(view => view.eligible && view.unlocked && !view.mastered) || null;
  return Object.freeze({
    schemaVersion: READING_TRACK_SCHEMA_VERSION,
    kind: "reading-progression",
    character: character || tracks[0]?.character || "",
    tracks: Object.freeze(views),
    currentTrack: active,
    currentTrackId: active?.id || null,
    unlockedTrackIds: Object.freeze(views.filter(view => view.unlocked).map(view => view.id)),
    newlyUnlockedTrackIds: Object.freeze(newlyUnlockedTrackIds),
    newlyMasteredTrackIds: Object.freeze(newlyMasteredTrackIds),
    completed: views.length > 0 && views.every(view => view.eligible && view.mastered),
    available: views.some(view => view.eligible && view.unlocked),
    unavailableCount: views.filter(track => !track.eligible).length,
  });
}

export function persistReadingProgressionTransitions(store, progression) {
  if (!store || typeof store.get !== "function" || typeof store.recordExposure !== "function") {
    return Object.freeze({ persisted: false, unlocked: [], mastered: [] });
  }
  const trackById = new Map((Array.isArray(progression?.tracks) ? progression.tracks : []).map(track => [track.id, track]));
  const persistMarker = (trackId, contentKind, contentId) => {
    const track = trackById.get(trackId);
    if (!track || store.get("reading", contentId)) return false;
    return Boolean(store.recordExposure({
      mode: "reading",
      contentId,
      character: track.character,
      contentKind,
      readingTrackId: track.id,
      provenance: "reading-track-policy:v1",
    }));
  };
  const mastered = [];
  const unlocked = [];
  for (const trackId of Array.isArray(progression?.newlyMasteredTrackIds) ? progression.newlyMasteredTrackIds : []) {
    if (persistMarker(trackId, "reading-track-mastered", makeReadingTrackMasteryEvidenceId(trackId))) mastered.push(trackId);
  }
  for (const trackId of Array.isArray(progression?.newlyUnlockedTrackIds) ? progression.newlyUnlockedTrackIds : []) {
    if (persistMarker(trackId, "reading-track-unlock", makeReadingTrackUnlockEvidenceId(trackId))) unlocked.push(trackId);
  }
  return Object.freeze({ persisted: mastered.length + unlocked.length > 0, unlocked: Object.freeze(unlocked), mastered: Object.freeze(mastered) });
}

export function recordReadingTrackExposure(store, track, example) {
  if (!track?.eligible || !example?.reviewStatus || example.reviewStatus !== "verified") return null;
  const exampleExists = track.examples.some(item => item.vocabularyContentId === example.vocabularyContentId);
  if (!exampleExists) return null;
  const contentId = makeReadingExampleEvidenceId(track.id, example.vocabularyContentId);
  if (store?.get?.("reading", contentId)) return store.get("reading", contentId);
  return store?.recordExposure?.({
    mode: "reading",
    contentId,
    character: track.character,
    contentKind: "reading-track-word",
    readingTrackId: track.id,
    vocabularyContentId: example.vocabularyContentId,
    provenance: example.provenance?.source || "reading-curriculum",
  }) || null;
}

export function selectReadingTrackExample(store, track) {
  if (!track?.eligible || !Array.isArray(track.examples) || !track.examples.length) return null;
  const idOf = example => makeReadingExampleEvidenceId(track.id, example.vocabularyContentId);
  return store?.selectContent?.(track.examples, "reading", { idOf }) ||
    track.examples.slice().sort((a, b) => a.vocabularyContentId.localeCompare(b.vocabularyContentId))[0] ||
    null;
}

export function recordReadingTrackOutcome(store, track, example, input = {}) {
  if (!track?.eligible || !VALID_OUTCOMES.has(String(input.outcome))) return null;
  const registered = track.examples.find(item =>
    item.vocabularyContentId === example?.vocabularyContentId &&
    item.reviewStatus === "verified"
  );
  if (!registered) return null;
  const recovery = input.recovery === true || input.attemptType === "guided_recovery";
  const independent = input.independent === true &&
    !recovery &&
    input.hintUsed !== true &&
    input.revealed !== true &&
    ["free_recall", "independent_typed_reading"].includes(String(input.attemptType || ""));
  const contentId = makeReadingExampleEvidenceId(track.id, registered.vocabularyContentId);
  return store?.recordOutcome?.({
    mode: "reading",
    contentId,
    character: track.character,
    contentKind: "reading-track-word",
    readingTrackId: track.id,
    vocabularyContentId: registered.vocabularyContentId,
    provenance: registered.provenance?.source || "reading-curriculum",
    outcome: String(input.outcome),
    selectedAnswer: text(input.selectedAnswer, 80),
    independent,
    recovery,
    attemptType: recovery ? "guided_recovery" : text(input.attemptType, 40),
    sessionId: text(input.sessionId, 120),
  }) || null;
}
