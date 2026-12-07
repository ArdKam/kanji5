export const READING_LIBRARY_SCHEMA_VERSION = 1;
export const READING_LIBRARY_STORAGE_KEY = "kanji5-reading-library-v1";
export const READING_LIBRARY_LIMIT = 40;
export const READING_LIBRARY_TEXT_LIMIT = 24000;

const MAX_TITLE = 120;
const MAX_SOURCE = 500;
const MAX_AUDIO_NAME = 180;
const MAX_CUES = 500;
const MAX_SUPPORT_ITEMS = 200;
const SPEECH_RATES = new Set([0.7, 0.85, 1, 1.15]);

const safeObject = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const cleanText = (value, limit) => String(value ?? "").normalize("NFKC").replace(/[\\t\\r\\n]+/g, " ").trim().slice(0, limit);
const finiteTime = (value, fallback) => Number.isFinite(Number(value)) && Number(value) > 0 ? Math.floor(Number(value)) : fallback;

function normalizeStringMap(raw, valueLimit, onlyTrue = false) {
  const source = safeObject(raw);
  const output = {};
  for (const [key, value] of Object.entries(source).slice(-MAX_SUPPORT_ITEMS)) {
    const normalizedKey = cleanText(key, 100);
    if (!normalizedKey) continue;
    if (onlyTrue) {
      if (value === true) output[normalizedKey] = true;
      continue;
    }
    const normalizedValue = cleanText(value, valueLimit);
    if (normalizedValue) output[normalizedKey] = normalizedValue;
  }
  return output;
}

function normalizeCues(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_CUES).map((cue, index) => {
    const value = safeObject(cue);
    const start = Number(value.start);
    const end = Number(value.end);
    const text = cleanText(value.text, 1200);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !text) return null;
    return { index, start, end, text };
  }).filter(Boolean);
}

function normalizeEntry(raw, now) {
  const value = safeObject(raw);
  const id = cleanText(value.id, 100);
  const title = cleanText(value.title, MAX_TITLE);
  const text = String(value.text ?? "").normalize("NFKC").trim().slice(0, READING_LIBRARY_TEXT_LIMIT);
  if (!id || !title || !text) return null;
  const speechRate = Number(value.speechRate);
  return Object.freeze({
    id,
    title,
    source: cleanText(value.source, MAX_SOURCE),
    text,
    subtitleCues: normalizeCues(value.subtitleCues),
    activeSentenceIndex: Math.max(0, Math.min(500, Math.floor(Number(value.activeSentenceIndex) || 0))),
    speechRate: SPEECH_RATES.has(speechRate) ? speechRate : 0.85,
    speechVoiceName: cleanText(value.speechVoiceName, MAX_AUDIO_NAME),
    audioName: cleanText(value.audioName, MAX_AUDIO_NAME),
    sentenceAnnotations: Object.freeze(normalizeStringMap(value.sentenceAnnotations, 600)),
    sentenceTranslations: Object.freeze(normalizeStringMap(value.sentenceTranslations, 1200)),
    sentenceAttempts: Object.freeze(normalizeStringMap(value.sentenceAttempts, 0, true)),
    createdAt: finiteTime(value.createdAt, now),
    updatedAt: finiteTime(value.updatedAt, now),
    lastOpenedAt: Number.isFinite(Number(value.lastOpenedAt)) && Number(value.lastOpenedAt) > 0
      ? Math.floor(Number(value.lastOpenedAt))
      : null,
  });
}

function compareEntries(a, b) {
  const aTime = Number(a.lastOpenedAt || a.updatedAt || a.createdAt) || 0;
  const bTime = Number(b.lastOpenedAt || b.updatedAt || b.createdAt) || 0;
  return bTime - aTime || a.title.localeCompare(b.title);
}

function createDefaultId(now) {
  const random = Math.random().toString(36).slice(2, 10);
  return "reading-" + Number(now).toString(36) + "-" + random;
}

/**
 * A bounded, device-local collection for user-owned Reading Lab texts.
 * The storage adapter is injected so the React presentation layer never
 * reaches into localStorage/sessionStorage directly.
 */
export function createReadingLibraryStore(storage, options = {}) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new Error("READING_LIBRARY_STORAGE_UNAVAILABLE");
  }
  const now = typeof options.now === "function" ? options.now : Date.now;
  const createId = typeof options.createId === "function" ? options.createId : () => createDefaultId(now());

  function readEntries() {
    const raw = storage.getItem(READING_LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("READING_LIBRARY_DATA_INVALID");
    }
    const envelope = safeObject(parsed);
    if (envelope.version !== READING_LIBRARY_SCHEMA_VERSION || !Array.isArray(envelope.entries)) {
      throw new Error("READING_LIBRARY_SCHEMA_UNSUPPORTED");
    }
    const seen = new Set();
    const entries = [];
    for (const item of envelope.entries) {
      const entry = normalizeEntry(item, now());
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      entries.push(entry);
      if (entries.length >= READING_LIBRARY_LIMIT) break;
    }
    return entries.sort(compareEntries);
  }

  function writeEntries(entries) {
    storage.setItem(READING_LIBRARY_STORAGE_KEY, JSON.stringify({
      version: READING_LIBRARY_SCHEMA_VERSION,
      entries,
    }));
  }

  function save(input = {}) {
    const value = safeObject(input);
    const title = cleanText(value.title, MAX_TITLE);
    const text = String(value.text ?? "").normalize("NFKC").trim().slice(0, READING_LIBRARY_TEXT_LIMIT);
    if (!title) throw new Error("READING_LIBRARY_TITLE_REQUIRED");
    if (!text) throw new Error("READING_LIBRARY_TEXT_REQUIRED");

    const entries = readEntries();
    const existingId = cleanText(value.id, 100);
    const existingIndex = existingId ? entries.findIndex(entry => entry.id === existingId) : -1;
    if (existingIndex < 0 && entries.length >= READING_LIBRARY_LIMIT) {
      throw new Error("READING_LIBRARY_LIMIT_REACHED");
    }

    const currentTime = now();
    const existing = existingIndex >= 0 ? entries[existingIndex] : null;
    const id = existing?.id || createId();
    const candidate = normalizeEntry({
      id,
      title,
      source: value.source,
      text,
      subtitleCues: value.subtitleCues,
      activeSentenceIndex: value.activeSentenceIndex,
      speechRate: value.speechRate,
      speechVoiceName: value.speechVoiceName,
      audioName: value.audioName,
      sentenceAnnotations: value.sentenceAnnotations,
      sentenceTranslations: value.sentenceTranslations,
      sentenceAttempts: value.sentenceAttempts,
      createdAt: existing?.createdAt || currentTime,
      updatedAt: currentTime,
      lastOpenedAt: existing?.lastOpenedAt ?? null,
    }, currentTime);
    if (!candidate) throw new Error("READING_LIBRARY_ENTRY_INVALID");

    if (existingIndex >= 0) entries.splice(existingIndex, 1);
    entries.unshift(candidate);
    writeEntries(entries);
    return candidate;
  }

  function markOpened(id) {
    const target = cleanText(id, 100);
    const entries = readEntries();
    const index = entries.findIndex(entry => entry.id === target);
    if (index < 0) return null;
    const opened = Object.freeze({ ...entries[index], lastOpenedAt: now() });
    entries.splice(index, 1);
    entries.unshift(opened);
    writeEntries(entries);
    return opened;
  }

  function remove(id) {
    const target = cleanText(id, 100);
    const entries = readEntries();
    const next = entries.filter(entry => entry.id !== target);
    if (next.length === entries.length) return false;
    writeEntries(next);
    return true;
  }

  return Object.freeze({
    schemaVersion: READING_LIBRARY_SCHEMA_VERSION,
    list: () => readEntries(),
    get: id => readEntries().find(entry => entry.id === cleanText(id, 100)) || null,
    save,
    markOpened,
    remove,
  });
}
