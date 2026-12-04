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
const text = (value, limit = 240) => String(value ?? "").normalize("NFKC").replace(/[\\t\\r\\n]+/g, " ").trim().slice(0, limit);
const safeObject = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const unique = values => [...new Set((Array.isArray(values) ? values : []).map(value => text(value, 240)).filter(Boolean))];
const kanaOnly = value => /^[\\u3040-\\u30ffー・.\\-]+$/u.test(String(value ?? "").normalize("NFKC"));
const normalizeKana = value => String(value ?? "").normalize("NFKC").replace(/[.\\-・\\s\\u3000]/g, "");
const validTimestamp = value => typeof value === "string" && /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?(?:Z|[+-]\\d{2}:\\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
const validSourceUrl = value => typeof value === "string" && /^https?:\\/\\//i.test(value.trim());

export function makeReadingTrackId(character, reading, readingType) {
  const kanji = text(character, 8);
  const target = text(reading, 80);
  const type = String(readingType ?? "").trim().toLowerCase();
  if (!/^[\\u3400-\\u9fff]$/u.test(kanji) || !kanaOnly(target) || !READING_TYPES.has(type)) {
    throw new Error("INVALID_READING_TRACK_ID_INPUT");
  }
  return `reading:${encodeURIComponent(kanji)}:${type}:${encodeURIComponent(target)}`;
}

export function makeReadingExampleEvidenceId(trackId, vocabularyContentId) {
  const track = text(trackId, 160);
  const word = text(vocabularyContentId, 240);
  if (!track || !word.startsWith("vocabulary:")) throw new Error("INVALID_READING_EXAMPLE_ID_INPUT");
  return `reading-word:${track}:${word}`.slice(0, 240);
}

export function makeReadingTrackUnlockEvidenceId(trackId) {
  const track = text(trackId, 160);
  if (!track) throw new Error("READING_TRACK_ID_REQUIRED");
  return `reading-track-unlock:${track}`.slice(0, 240);
}

export function makeReadingTrackMasteryEvidenceId(trackId) {
  const track = text(trackId, 160);
  if (!track) throw new Error("READING_TRACK_ID_REQUIRED");
  return `reading-track-mastered:${track}`.slice(0, 240);
}

function normalizeExample(raw, character, trackReading) {
  const source = safeObject(raw);
  const written = text(source.written, 120);
  const fullReading = text(source.fullReading || source.reading, 120);
  const targetReading = text(source.targetReading, 80);
  const meaning = text(source.meaning, 240);
  const vocabularyContentId = text(source.vocabularyContentId, 240);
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
  const structurallyValid = Boolean(
    written &&
    written.includes(character) &&
    kanaOnly(fullReading) &&
    kanaOnly(targetReading) &&
    normalizedTargetReading &&
    normalizedFullReading.includes(normalizedTargetReading) &&
    (normalizedTrackReading.startsWith(normalizedTargetReading) || relation === "sound-change" || relation === "special") &&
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
  const priorityRank = Math.floor(Number(source.priorityRank));
  if (!/^[\\u3400-\\u9fff]$/u.test(character) || !kanaOnly(reading) || !READING_TYPES.has(readingType) || !Number.isInteger(priorityRank) || priorityRank < 1) {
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
  const reviewStatus = source.reviewStatus === "verified" && sourceName && sourceVersion && validSourceUrl(sourceUrl) && reviewedBy && reviewedAt
    ? "verified"
    : "unreviewed";
  const examples = (Array.isArray(source.examples) ? source.examples : [])
    .map(example => normalizeExample(example, character, reading))
    .filter(Boolean);
  const uniqueExamples = [];
  const seen = new Set();
  for (const example of examples) {
    const key = example.vocabularyContentId;
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueExamples.push(example);
  }
  const eligible = reviewStatus === "verified" &&
    uniqueExamples.length >= READING_TRACK_POLICY.minimumVerifiedExamples &&
    uniqueExamples.every(example => example.reviewStatus === "verified");
  return Object.freeze({
    schemaVersion: READING_TRACK_SCHEMA_VERSION,
    id,
    character,
    reading,
    readingType,
    priorityRank,
    priorityBasis: text(source.priorityBasis, 120),
    priorityRationale: text(source.priorityRationale, 360),
    provenance: Object.freeze({ source: sourceName || "unknown", version: sourceVersion || null, url: sourceUrl || null }),
    reviewStatus,
    reviewedBy: reviewStatus === "verified" ? reviewedBy : null,
    reviewedAt: reviewStatus === "verified" ? reviewedAt : null,
    examples: Object.freeze(uniqueExamples),
    eligible,
    eligibilityReason: eligible ? "verified-content-ready" : reviewStatus !== "verified" ? "track-not-reviewed" : uniqueExamples.length < READING_TRACK_POLICY.minimumVerifiedExamples ? "insufficient-verified-examples" : "example-not-reviewed",
  });
}

export function normalizeReadingCurriculum(records) {
  const normalized = [];
  const rejected = [];
  const seen = new Set();
  for (const raw of Array.isArray(records) ? records : []) {
    const track = normalizeReadingTrack(raw);
    if (!track) {
      rejected.push({ id: text(raw?.id, 160), reason: "invalid-reading-track" });
      continue;
    }
    if (seen.has(track.id)) {
      rejected.push({ id: track.id, reason: "duplicate-reading-track" });
      continue;
    }
    seen.add(track.id);
    normalized.push(track);
  }
  normalized.sort((a, b) => a.character.localeCompare(b.character) || a.priorityRank - b.priorityRank || a.id.localeCompare(b.id));
  return Object.freeze({
    schemaVersion: READING_TRACK_SCHEMA_VERSION,
    tracks: Object.freeze(normalized),
    rejected: Object.freeze(rejected),
    eligibleCount: normalized.filter(track => track.eligible).length,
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
    return Object.freeze({ trackId: track?.id || "", state: "unavailable", mastered: false, eligible: false, attempts: 0, correct: 0, accuracy: null, vocabularyItems: 0, sessions: 0, maintenanceAttention: false });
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
  const mastered = masteryMarker || masteredByEvidence;
  const maintenanceAttention = mastered && recentWrongCount >= policy.recentWrongAttentionThreshold;
  let state = "unseen";
  if (mastered) state = "mastered";
  else if (attempts >= 2 && ((accuracy ?? 0) < 0.6 || recentWrongCount >= policy.recentWrongAttentionThreshold)) state = "weak";
  else if (attempts > 0) state = "learning";
  else if (exposureCount > 0) state = "introduced";
  return Object.freeze({
    trackId: track.id,
    state,
    mastered,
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
  const tracks = normalized.tracks.filter(track => track.eligible && (!character || track.character === character));
  const rows = Array.isArray(records) ? records : [];
  const unlockedMarkers = new Set(rows
    .filter(row => row?.mode === "reading" && row?.contentKind === "reading-track-unlock")
    .map(row => String(row.readingTrackId || "")));
  const masteredMarkers = new Set(rows
    .filter(row => row?.mode === "reading" && row?.contentKind === "reading-track-mastered")
    .map(row => String(row.readingTrackId || "")));
  const views = [];
  const newlyUnlockedTrackIds = [];
  const newlyMasteredTrackIds = [];
  let previousMastered = false;
  for (let index = 0; index < tracks.length; index += 1) {
    const track = tracks[index];
    const mastery = projectReadingTrackMastery(track, rows, options);
    const unlocked = index === 0 || unlockedMarkers.has(track.id) || previousMastered;
    const previouslyUnlocked = unlockedMarkers.has(track.id) || index === 0;
    const wasMastered = masteredMarkers.has(track.id);
    if (unlocked && !previouslyUnlocked) newlyUnlockedTrackIds.push(track.id);
    if (mastery.mastered && !wasMastered) newlyMasteredTrackIds.push(track.id);
    views.push(Object.freeze({
      ...track,
      unlocked,
      mastery,
      mastered: mastery.mastered,
      maintenanceAttention: mastery.maintenanceAttention,
    }));
    previousMastered = mastery.mastered;
  }
  const active = views.filter(view => view.unlocked && !view.mastered).at(-1) || null;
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
    completed: views.length > 0 && views.every(view => view.mastered),
    available: views.length > 0,
    unavailableCount: normalized.tracks.filter(track => !track.eligible && (!character || track.character === character)).length,
  });
}
