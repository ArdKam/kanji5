import { useEffect, useMemo, useRef, useState } from "react";
import { formatNumber, t, type Language } from "./i18n";
import { getVocabulary, type KanjiCatalogItem, type VocabularyItem } from "./engine";
import { createReadingLibraryStore, type ReadingLibraryEntry, type ReadingLibraryStore } from "./reading-library-store.js";
import "./reading-lab-focus.css";
import "./reading-lab-playback.css";

const READING_LIBRARY_STYLES = String.raw`/* Saved readings stay within the Reading Lab workflow; no shared app-shell styles. */
.reading-library-tabs{
  display:flex;
  align-items:center;
  gap:4px;
  padding:4px;
  border:1px solid var(--line);
  border-radius:999px;
  background:var(--washi);
  width:max-content;
  max-width:100%;
  margin:0 0 14px;
}
.reading-library-tab{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:7px;
  min-height:40px;
  padding:7px 14px;
  border:0;
  border-radius:999px;
  background:transparent;
  color:var(--mute);
  font:inherit;
  font-size:var(--text-sm);
  font-weight:750;
  cursor:pointer;
}
.reading-library-tab.active{
  background:var(--paper);
  color:var(--ink);
  box-shadow:0 1px 3px rgba(20,18,16,.09);
}
.reading-library-count{
  display:inline-flex;
  min-width:22px;
  height:22px;
  align-items:center;
  justify-content:center;
  padding:0 6px;
  border-radius:999px;
  background:var(--line);
  color:var(--ink);
  font-size:11px;
  font-variant-numeric:tabular-nums;
}
.reading-library-metadata{
  display:grid;
  grid-template-columns:minmax(150px,1.1fr) minmax(150px,1fr) auto;
  align-items:end;
  gap:10px;
  margin:12px 0 8px;
}
.reading-library-field{display:grid;gap:5px;min-width:0;color:var(--mute);font-size:var(--text-xs);font-weight:750;}
.reading-library-field input{
  width:100%;
  min-width:0;
  min-height:44px;
  padding:9px 12px;
  border:1px solid var(--line);
  border-radius:11px;
  background:var(--paper);
  color:var(--ink);
  font:inherit;
  font-size:var(--text-sm);
}
.reading-library-save{min-height:44px;white-space:nowrap;}
.reading-library-feedback,.reading-library-storage-note,.reading-library-audio-note{
  margin:7px 2px;
  color:var(--mute);
  font-size:var(--text-xs);
  line-height:1.6;
}
.reading-library-feedback.success{color:var(--matcha);}
.reading-library-feedback.error{color:var(--shu);}
.reading-library-panel{display:grid;gap:12px;min-width:0;}
.reading-library-panel-heading{display:flex;align-items:end;justify-content:space-between;gap:12px;}
.reading-library-panel-heading p{margin:0;color:var(--mute);font-size:var(--text-xs);line-height:1.6;}
.reading-library-list{display:grid;gap:8px;}
.reading-library-item{
  display:grid;
  grid-template-columns:minmax(0,1fr) auto;
  align-items:center;
  gap:10px 16px;
  padding:14px 15px;
  border:1px solid var(--line);
  border-radius:14px;
  background:var(--paper);
  min-width:0;
}
.reading-library-item-copy{display:grid;gap:4px;min-width:0;}
.reading-library-item-copy h3{margin:0;color:var(--ink);font-size:var(--text-base);font-weight:800;overflow-wrap:anywhere;}
.reading-library-item-copy p{margin:0;color:var(--mute);font-size:var(--text-sm);overflow-wrap:anywhere;}
.reading-library-item-copy small{color:var(--mute);font-size:var(--text-xs);line-height:1.5;}
.reading-library-item-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap;}
.reading-library-item-actions .button,.reading-library-delete-confirm .button{min-height:40px;padding-inline:12px;}
.reading-library-delete-confirm{
  grid-column:1/-1;
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:8px;
  padding-top:10px;
  border-top:1px solid var(--line);
  color:var(--mute);
  font-size:var(--text-sm);
}
.reading-library-empty{
  display:grid;
  justify-items:center;
  gap:9px;
  padding:36px 16px;
  border:1px dashed var(--line);
  border-radius:16px;
  text-align:center;
}
.reading-library-empty-mark{
  display:grid;
  width:48px;
  height:48px;
  place-items:center;
  border-radius:14px;
  background:var(--washi);
  color:var(--ink);
  font-family:var(--jp-font);
  font-size:25px;
}
.reading-library-empty h3{margin:3px 0 0;color:var(--ink);font-size:var(--text-base);}
.reading-library-empty p{max-width:38ch;margin:0 0 8px;color:var(--mute);font-size:var(--text-sm);line-height:1.7;}
@media(max-width:680px){
  .reading-library-tabs{width:100%;display:grid;grid-template-columns:1fr 1fr;}
  .reading-library-tab{padding-inline:8px;}
  .reading-library-metadata{grid-template-columns:1fr;align-items:stretch;}
  .reading-library-save{width:100%;}
  .reading-library-item{grid-template-columns:minmax(0,1fr);align-items:stretch;}
  .reading-library-item-actions{display:grid;grid-template-columns:1fr 1fr;}
  .reading-library-delete-confirm{align-items:stretch;}
  .reading-library-delete-confirm span{flex-basis:100%;}
  .reading-library-delete-confirm .button{flex:1;}
}
`;

const isKanji = (value: string) => /\p{Script=Han}/u.test(value);
const READING_LAB_STORAGE_KEY = "kanji5-reading-lab-session-v1";
const MAX_READING_TEXT = 24000;
type MasteryBucket = "familiar" | "learning" | "attention" | "new";

function getMasteryBucket(item: KanjiCatalogItem): MasteryBucket {
  switch (item.state) {
    case "mastered":
    case "stable": return "familiar";
    case "weak":
    case "recovering": return "attention";
    case "introduced":
    case "learning": return "learning";
    default: return "new";
  }
}

export type ReadingSentence = { index: number; text: string };
export type SubtitleCue = ReadingSentence & { start: number; end: number };
export type ReadingWordSelection = { item: VocabularyItem; context: string; start: number; end: number; sentenceIndex: number };

type SavedReadingSession = {
  version: 1;
  text: string;
  activeSentenceIndex: number;
  speechRate: number;
  subtitleCues: SubtitleCue[];
  audioName: string;
  speechVoiceName?: string;
  sentenceAnnotations?: Record<string, string>;
  sentenceTranslations?: Record<string, string>;
  sentenceAttempts?: Record<string, boolean>;
  readingTitle?: string;
  readingSource?: string;
  activeLibraryId?: string;
  updatedAt: number;
};

function clampSpeechRate(value: unknown) {
  const rate = Number(value);
  return [0.7, 0.85, 1, 1.15].includes(rate) ? rate : 0.85;
}

function parseTimestamp(value: string) {
  const match = String(value).trim().match(/^(?:(\d+):)?(\d{1,2}):([\d]+(?:[\.,]\d{1,3})?)$/);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(String(match[3]).replace(",", "."));
  if (![hours, minutes, seconds].every(Number.isFinite) || minutes > 59 || seconds >= 60) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

export function parseSubtitleCues(raw: string): SubtitleCue[] {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n\s*\n/);
  const cues: SubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    const timingIndex = lines.findIndex(line => line.includes("-->"));
    if (timingIndex < 0) continue;
    const timing = lines[timingIndex].match(/^\s*(\S+)\s+-->\s+(\S+)/);
    if (!timing) continue;
    const start = parseTimestamp(timing[1]);
    const end = parseTimestamp(timing[2]);
    if (start === null || end === null || end <= start) continue;
    const text = lines.slice(timingIndex + 1).join(" ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) cues.push({ index: cues.length, start, end, text });
  }
  return cues;
}

export function splitReadingSentences(value: string): ReadingSentence[] {
  const sentences: ReadingSentence[] = [];
  for (const line of value.split(/\r?\n/)) {
    let current = "";
    for (const character of Array.from(line)) {
      current += character;
      if (/[。！？!?]/u.test(character)) {
        const text = current.trim();
        if (text) sentences.push({ index: sentences.length, text });
        current = "";
      }
    }
    const remainder = current.trim();
    if (remainder) sentences.push({ index: sentences.length, text: remainder });
  }
  return sentences;
}

function readSavedReadingSession(): SavedReadingSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(READING_LAB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedReadingSession>;
    if (parsed.version !== 1 || typeof parsed.text !== "string" || !parsed.text.trim()) return null;
    const subtitleCues = Array.isArray(parsed.subtitleCues)
      ? parsed.subtitleCues.filter(cue => cue && Number.isFinite(Number(cue.start)) && Number.isFinite(Number(cue.end))
        && Number(cue.end) > Number(cue.start) && typeof cue.text === "string" && cue.text.trim())
        .slice(0, 500).map((cue, index) => ({ index, start: Number(cue.start), end: Number(cue.end), text: String(cue.text).trim() }))
      : [];
    return {
      version: 1,
      text: parsed.text.slice(0, MAX_READING_TEXT),
      activeSentenceIndex: Math.max(0, Math.floor(Number(parsed.activeSentenceIndex) || 0)),
      speechRate: clampSpeechRate(parsed.speechRate),
      subtitleCues,
      audioName: typeof parsed.audioName === "string" ? parsed.audioName.slice(0, 180) : "",
      speechVoiceName: typeof parsed.speechVoiceName === "string" ? parsed.speechVoiceName.slice(0, 180) : "",
      sentenceAnnotations: parsed.sentenceAnnotations && typeof parsed.sentenceAnnotations === "object"
        ? Object.fromEntries(Object.entries(parsed.sentenceAnnotations as Record<string, unknown>).slice(-200).map(([key, note]) => [key, String(note).trim().slice(0, 600)]).filter(([, note]) => Boolean(note)))
        : {},
      sentenceTranslations: parsed.sentenceTranslations && typeof parsed.sentenceTranslations === "object"
        ? Object.fromEntries(Object.entries(parsed.sentenceTranslations as Record<string, unknown>).slice(-200).map(([key, translation]) => [key, String(translation).trim().slice(0, 1200)]).filter(([, translation]) => Boolean(translation)))
        : {},
      sentenceAttempts: parsed.sentenceAttempts && typeof parsed.sentenceAttempts === "object"
        ? Object.fromEntries(Object.entries(parsed.sentenceAttempts as Record<string, unknown>).slice(-200).filter(([, attempted]) => attempted === true).map(([key]) => [key, true]))
        : {},
      readingTitle: typeof parsed.readingTitle === "string" ? parsed.readingTitle.slice(0, 120) : "",
      readingSource: typeof parsed.readingSource === "string" ? parsed.readingSource.slice(0, 500) : "",
      activeLibraryId: typeof parsed.activeLibraryId === "string" ? parsed.activeLibraryId.slice(0, 100) : "",
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

function readingSentenceKey(sentence: ReadingSentence) {
  let hash = 2166136261;
  for (const character of Array.from(sentence.text)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return sentence.index + ":" + (hash >>> 0).toString(16);
}

function normalizeSentenceForMatch(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

async function fetchSentenceTranslation(sentence: ReadingSentence): Promise<string | null> {
  const text = sentence.text.trim();
  if (!text) return null;
  const url = new URL("https://api.tatoeba.org/v1/sentences");
  url.searchParams.set("lang", "jpn");
  url.searchParams.set("q", text);
  url.searchParams.set("trans:lang", "eng");
  url.searchParams.set("trans:is_direct", "yes");
  url.searchParams.set("is_orphan", "no");
  url.searchParams.set("is_unapproved", "no");
  url.searchParams.set("sort", "relevance");
  url.searchParams.set("limit", "12");
  try {
    const response = await fetch(url.toString(), { cache: "force-cache" });
    if (!response.ok) return null;
    const payload = await response.json() as { data?: Array<{ text?: string; translations?: Array<Array<{ text?: string }> | { text?: string }> }> };
    const expected = normalizeSentenceForMatch(text);
    for (const row of Array.isArray(payload?.data) ? payload.data : []) {
      if (normalizeSentenceForMatch(String(row?.text ?? "")) !== expected) continue;
      const translations = Array.isArray(row?.translations) ? row.translations : [];
      const english = translations.flatMap(group => Array.isArray(group) ? group : [group]).map(item => String(item?.text ?? "").trim()).find(Boolean);
      if (english) return english.slice(0, 1200);
    }
  } catch {
    return null;
  }
  return null;
}

function findLongestVocabularyMatch(text: string, characterIndex: number, items: VocabularyItem[]) {
  const chars = Array.from(text);
  const clickedCharacter = chars[characterIndex] ?? "";
  let best: { item: VocabularyItem; start: number; end: number } | null = null;
  for (const item of items) {
    const word = String(item.word || "").trim();
    if (!word || !word.includes(clickedCharacter)) continue;
    let from = 0;
    while (from < text.length) {
      const unitStart = text.indexOf(word, from);
      if (unitStart < 0) break;
      const unitEnd = unitStart + word.length;
      const start = Array.from(text.slice(0, unitStart)).length;
      const end = Array.from(text.slice(0, unitEnd)).length;
      if (start <= characterIndex && characterIndex < end) {
        if (!best || end - start > best.end - best.start) best = { item, start, end };
      }
      from = unitEnd;
    }
  }
  return best;
}

export function ReadingLab({ catalog, language, onSelectKanji, onSelectWord }: {
  catalog: KanjiCatalogItem[];
  language: Language;
  onSelectKanji: (item: KanjiCatalogItem) => void;
  onSelectWord: (selection: ReadingWordSelection) => void;
}) {
  const initialSession = useMemo(() => readSavedReadingSession(), []);
  const readingLibrary = useMemo<ReadingLibraryStore | null>(() => {
    if (typeof window === "undefined" || !window.__KANJI5_STORAGE__) return null;
    try {
      return createReadingLibraryStore(window.__KANJI5_STORAGE__);
    } catch {
      return null;
    }
  }, []);
  const initialLibrary = useMemo(() => {
    try {
      return { entries: readingLibrary?.list() ?? [], error: false };
    } catch {
      return { entries: [] as ReadingLibraryEntry[], error: true };
    }
  }, [readingLibrary]);
  const [libraryEntries, setLibraryEntries] = useState<ReadingLibraryEntry[]>(initialLibrary.entries);
  const [libraryView, setLibraryView] = useState<"reader" | "library">("reader");
  const [readingTitle, setReadingTitle] = useState(initialSession?.readingTitle ?? "");
  const [readingSource, setReadingSource] = useState(initialSession?.readingSource ?? "");
  const [activeLibraryId, setActiveLibraryId] = useState<string | null>(initialSession?.activeLibraryId || null);
  const [libraryFeedback, setLibraryFeedback] = useState<"saved" | "title" | "limit" | "error" | null>(null);
  const [libraryLoadError, setLibraryLoadError] = useState(initialLibrary.error);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [value, setValue] = useState(initialSession?.text ?? "");
  const [audioUrl, setAudioUrl] = useState("");
  const [audioName, setAudioName] = useState(initialSession?.audioName ?? "");
  const [speechRate, setSpeechRate] = useState(initialSession?.speechRate ?? 0.85);
  const [speechVoiceName, setSpeechVoiceName] = useState(initialSession?.speechVoiceName ?? "");
  const speechVoiceNameRef = useRef(initialSession?.speechVoiceName ?? "");
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(initialSession?.activeSentenceIndex ?? 0);
  const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>(initialSession?.subtitleCues ?? []);
  const [wordLookupKey, setWordLookupKey] = useState<string | null>(null);
  const [showRestoreNotice, setShowRestoreNotice] = useState(Boolean(initialSession?.text));
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [sentenceAutoplay, setSentenceAutoplay] = useState(false);
  const [sentenceAnnotations, setSentenceAnnotations] = useState<Record<string, string>>(initialSession?.sentenceAnnotations ?? {});
  const [sentenceTranslations, setSentenceTranslations] = useState<Record<string, string>>(initialSession?.sentenceTranslations ?? {});
  const [sentenceAttempts, setSentenceAttempts] = useState<Record<string, boolean>>(initialSession?.sentenceAttempts ?? {});
  const [translationBusyKey, setTranslationBusyKey] = useState<string | null>(null);
  const [translationUnavailableKey, setTranslationUnavailableKey] = useState<string | null>(null);
  const [annotationEditingKey, setAnnotationEditingKey] = useState<string | null>(null);
  const [annotationDraft, setAnnotationDraft] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sentenceRefs = useRef<Array<HTMLDivElement | null>>([]);
  const vocabularyCacheRef = useRef(new Map<string, VocabularyItem[]>());
  const readerKanjiRefs = useRef(new Map<string, HTMLButtonElement>());
  const focusCursorRef = useRef<{ sentenceIndex:number; characterIndex:number } | null>(null);
  const sentenceAutoplayRef = useRef(false);
  const skipSentenceResetRef = useRef(Boolean(initialSession?.text));

  const catalogByCharacter = useMemo(() => new Map(catalog.map(item => [item.character, item])), [catalog]);
  const extracted = useMemo(() => {
    const seen = new Set<string>(), result: KanjiCatalogItem[] = [];
    for (const character of Array.from(value)) {
      if (!isKanji(character) || seen.has(character)) continue;
      seen.add(character);
      const item = catalogByCharacter.get(character);
      if (item) result.push(item);
    }
    return result;
  }, [catalogByCharacter, value]);

  const counts = useMemo(() => {
    const result = { familiar: 0, learning: 0, attention: 0, new: 0 };
    for (const item of extracted) result[getMasteryBucket(item)]++;
    return result;
  }, [extracted]);

  const coverage = extracted.length ? Math.round((counts.familiar / extracted.length) * 100) : 0;
  const occurrenceCoverage = useMemo(() => {
    let knownOccurrences = 0;
    let familiarOccurrences = 0;
    for (const character of Array.from(value)) {
      if (!isKanji(character)) continue;
      const item = catalogByCharacter.get(character);
      if (!item) continue;
      knownOccurrences++;
      if (getMasteryBucket(item) === "familiar") familiarOccurrences++;
    }
    return knownOccurrences ? Math.round((familiarOccurrences / knownOccurrences) * 100) : 0;
  }, [catalogByCharacter, value]);
  const attentionItems = useMemo(
    () => extracted.filter(item => getMasteryBucket(item) === "attention"),
    [extracted],
  );

  const sentences = useMemo(() => subtitleCues.length ? subtitleCues.map(cue => ({ index: cue.index, text: cue.text })) : splitReadingSentences(value), [subtitleCues, value]);
  const hardestSentenceIndex = useMemo(() => {
    let bestIndex = -1;
    let bestScore = 0;
    sentences.forEach((sentence, index) => {
      let score = 0;
      for (const character of Array.from(sentence.text)) {
        const item = catalogByCharacter.get(character);
        if (!item) continue;
        const bucket = getMasteryBucket(item);
        score += bucket === "attention" ? 3 : bucket === "new" ? 2 : bucket === "learning" ? 1 : 0;
      }
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    });
    return bestIndex;
  }, [catalogByCharacter, sentences]);
  const activeSentence = sentences[activeSentenceIndex] ?? sentences[0];
  const resolveSpeechVoice = () => {
    const selectedName = speechVoiceNameRef.current;
    if (!selectedName || typeof window === "undefined" || !speechSupported) return undefined;
    const voices = window.speechSynthesis.getVoices?.() ?? speechVoices;
    return voices.find(voice => voice.name === selectedName);
  };
  const japaneseSpeechVoices = useMemo(
    () => speechVoices.filter(voice => /^ja(?:-|$)/i.test(String(voice.lang ?? ""))).sort((a, b) => `${a.name} ${a.lang}`.localeCompare(`${b.name} ${b.lang}`)),
    [speechVoices],
  );
  const syncReady = Boolean(audioUrl && subtitleCues.length);
  const activeCue = syncReady ? subtitleCues[activeSentenceIndex] : undefined;

  useEffect(() => {
    if (skipSentenceResetRef.current) {
      skipSentenceResetRef.current = false;
      return;
    }
    setActiveSentenceIndex(0);
    sentenceRefs.current = [];
  }, [value]);

  useEffect(() => {
    if (!sentences.length) return;
    sentenceRefs.current[activeSentenceIndex]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeSentenceIndex, sentences.length]);

  const importTextFile = async (file: File) => {
    const raw = await file.text();
    const cues = parseSubtitleCues(raw);
    setShowRestoreNotice(false);
    if (cues.length) {
      setSubtitleCues(cues);
      setValue(cues.map(cue => cue.text).join("\n"));
    } else {
      setSubtitleCues([]);
      const cleaned = raw
        .replace(/^\uFEFF/, "")
        .replace(/^WEBVTT(?:\s+.*)?$/gim, "")
        .replace(/^\s*\d+\s*$/gm, "")
        .replace(/^\s*\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}\s+-->.*$/gm, "")
        .replace(/<[^>]+>/g, "")
        .split(/\r?\n/).map(line => line.trim()).filter(Boolean).join("\n");
      setValue(cleaned);
    }
    skipSentenceResetRef.current = false;
  };

  const importAudioFile = (file: File) => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(URL.createObjectURL(file));
    setAudioName(file.name);
    setShowRestoreNotice(false);
  };

  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, [audioUrl]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
    sentenceAutoplayRef.current = false;
    setSentenceAutoplay(false);
  }, [value]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!value.trim()) {
      window.localStorage.removeItem(READING_LAB_STORAGE_KEY);
      return;
    }
    try {
      window.localStorage.setItem(READING_LAB_STORAGE_KEY, JSON.stringify({
        version: 1,
        text: value.slice(0, MAX_READING_TEXT),
        activeSentenceIndex,
        speechRate,
        subtitleCues: subtitleCues.slice(0, 500),
        audioName: audioName.slice(0, 180),
        speechVoiceName: speechVoiceName.slice(0, 180),
        sentenceAnnotations: Object.fromEntries(Object.entries(sentenceAnnotations).slice(-200).map(([key, note]) => [key, String(note).slice(0, 600)])),
        sentenceTranslations: Object.fromEntries(Object.entries(sentenceTranslations).slice(-200).map(([key, translation]) => [key, String(translation).slice(0, 1200)])),
        sentenceAttempts: Object.fromEntries(Object.entries(sentenceAttempts).slice(-200).filter(([, attempted]) => attempted === true)),
        readingTitle: readingTitle.slice(0, 120),
        readingSource: readingSource.slice(0, 500),
        activeLibraryId: activeLibraryId ?? "",
        updatedAt: Date.now(),
      } satisfies SavedReadingSession));
    } catch {
      // Reading Lab remains usable when storage is unavailable or full.
    }
  }, [activeLibraryId, activeSentenceIndex, audioName, readingSource, readingTitle, sentenceAnnotations, sentenceAttempts, sentenceTranslations, speechRate, speechVoiceName, subtitleCues, value]);

  useEffect(() => {
    sentenceAutoplayRef.current = sentenceAutoplay;
  }, [sentenceAutoplay]);

  useEffect(() => {
    if (!showRestoreNotice) return;
    const timer = window.setTimeout(() => setShowRestoreNotice(false), 4500);
    return () => window.clearTimeout(timer);
  }, [showRestoreNotice]);

  const speechSupported = typeof window !== "undefined"
    && typeof window.speechSynthesis?.speak === "function"
    && typeof window.SpeechSynthesisUtterance === "function";

  useEffect(() => {
    if (!speechSupported) return;
    const loadVoices = () => setSpeechVoices(window.speechSynthesis.getVoices?.() ?? []);
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
  }, [speechSupported]);

  const speakUtterance = (text: string) => {
    if (!speechSupported || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = "ja-JP";
    const selectedVoice = resolveSpeechVoice();
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.rate = speechRate;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const speakText = () => speakUtterance(value);

  function speakSentenceAtIndex(index: number) {
    const sentence = sentences[index];
    if (!speechSupported || !sentence?.text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(sentence.text.trim());
    utterance.lang = "ja-JP";
    const selectedVoice = resolveSpeechVoice();
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.rate = speechRate;
    utterance.onstart = () => {
      setActiveSentenceIndex(index);
      setIsSpeaking(true);
    };
    utterance.onend = () => {
      setIsSpeaking(false);
      if (!sentenceAutoplayRef.current) return;
      const nextIndex = index + 1;
      if (nextIndex >= sentences.length) {
        sentenceAutoplayRef.current = false;
        setSentenceAutoplay(false);
        return;
      }
      setActiveSentenceIndex(nextIndex);
      window.setTimeout(() => {
        if (sentenceAutoplayRef.current) speakSentenceAtIndex(nextIndex);
      }, 90);
    };
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  const speakCurrentSentence = () => {
    if (activeSentence) speakSentenceAtIndex(activeSentenceIndex);
  };

  const repeatCurrentSentence = () => {
    if (!activeSentence) return;
    if (syncReady) {
      playCurrentSyncedSentence();
      return;
    }
    speakSentenceAtIndex(activeSentenceIndex);
  };

  const stopSpeech = () => {
    if (!speechSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    sentenceAutoplayRef.current = false;
    setSentenceAutoplay(false);
  };

  const seekAudioToSentence = (nextIndex: number, play = false) => {
    const cue = subtitleCues[nextIndex];
    const element = audioRef.current;
    if (!cue || !element || !audioUrl) return;
    const apply = () => {
      element.currentTime = cue.start;
      if (play) void element.play().catch(() => undefined);
    };
    if (element.readyState >= 1) apply();
    else element.addEventListener("loadedmetadata", apply, { once: true });
  };

  const selectSentence = (nextIndex: number, seekAudio = true) => {
    if (!sentences.length) return;
    const clamped = Math.max(0, Math.min(sentences.length - 1, nextIndex));
    setActiveSentenceIndex(clamped);
    if (seekAudio && syncReady) seekAudioToSentence(clamped, sentenceAutoplayRef.current);
    else if (sentenceAutoplayRef.current) speakSentenceAtIndex(clamped);
  };

  const playCurrentSyncedSentence = () => {
    if (!syncReady || !activeCue || !audioRef.current) return;
    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
    seekAudioToSentence(activeSentenceIndex, true);
  };

  const stopSyncedAudio = () => {
    audioRef.current?.pause();
    setIsAudioPlaying(false);
    sentenceAutoplayRef.current = false;
    setSentenceAutoplay(false);
  };

  const handleAudioTimeUpdate = () => {
    if (!syncReady || !audioRef.current) return;
    const time = audioRef.current.currentTime;
    const nextIndex = subtitleCues.findIndex(cue => time >= cue.start && time < cue.end);
    if (nextIndex >= 0 && nextIndex !== activeSentenceIndex) setActiveSentenceIndex(nextIndex);
  };

  const handleReaderKanjiClick = async (sentenceIndex: number, characterIndex: number, item: KanjiCatalogItem) => {
    const sentence = sentences[sentenceIndex];
    if (!sentence) {
      onSelectKanji(item);
      return;
    }
    const character = Array.from(sentence.text)[characterIndex];
    if (!character || !isKanji(character)) {
      onSelectKanji(item);
      return;
    }
    const lookupKey = sentenceIndex + ":" + characterIndex;
    setWordLookupKey(lookupKey);
    try {
      let items = vocabularyCacheRef.current.get(character);
      if (!items) {
        const result = await getVocabulary(character);
        items = result.items ?? [];
        vocabularyCacheRef.current.set(character, items);
      }
      const matched = findLongestVocabularyMatch(sentence.text, characterIndex, items);
      if (matched) {
        onSelectWord({ item: matched.item, context: sentence.text, start: matched.start, end: matched.end, sentenceIndex });
        return;
      }
    } catch {
      // Fall through to the canonical Kanji dictionary.
    } finally {
      setWordLookupKey(null);
    }
    onSelectKanji(item);
  };

  const toggleSentenceAnnotation = (sentence: ReadingSentence) => {
    const key = readingSentenceKey(sentence);
    if (annotationEditingKey === key) {
      setAnnotationEditingKey(null);
      return;
    }
    setAnnotationEditingKey(key);
    setAnnotationDraft(sentenceAnnotations[key] ?? "");
    setTranslationUnavailableKey(null);
  };

  const saveSentenceAnnotation = (sentence: ReadingSentence) => {
    const key = readingSentenceKey(sentence);
    const next = annotationDraft.trim().slice(0, 600);
    setSentenceAnnotations(current => {
      const copy = { ...current };
      if (next) copy[key] = next;
      else delete copy[key];
      return copy;
    });
    setAnnotationEditingKey(null);
    setAnnotationDraft("");
  };

  const markSentenceAttempted = (sentence: ReadingSentence) => {
    const key = readingSentenceKey(sentence);
    setSentenceAttempts(current => current[key] ? current : { ...current, [key]: true });
    setTranslationUnavailableKey(current => current === key ? null : current);
  };

  const translateSentence = async (sentence: ReadingSentence) => {
    const key = readingSentenceKey(sentence);
    if (!sentenceAttempts[key] || sentenceTranslations[key] || translationBusyKey === key) return;
    setTranslationUnavailableKey(null);
    setTranslationBusyKey(key);
    const translation = await fetchSentenceTranslation(sentence);
    if (translation) setSentenceTranslations(current => ({ ...current, [key]: translation }));
    else setTranslationUnavailableKey(key);
    setTranslationBusyKey(null);
  };

  const refreshReadingLibrary = () => {
    if (!readingLibrary) return;
    try {
      setLibraryEntries(readingLibrary.list());
      setLibraryLoadError(false);
    } catch {
      setLibraryLoadError(true);
    }
  };

  const saveCurrentReading = () => {
    if (!readingLibrary) {
      setLibraryFeedback("error");
      return;
    }
    if (!readingTitle.trim()) {
      setLibraryFeedback("title");
      return;
    }
    try {
      const saved = readingLibrary.save({
        id: activeLibraryId ?? undefined,
        title: readingTitle,
        source: readingSource,
        text: value,
        subtitleCues,
        activeSentenceIndex,
        speechRate,
        speechVoiceName,
        audioName,
        sentenceAnnotations,
        sentenceTranslations,
        sentenceAttempts,
      });
      setActiveLibraryId(saved.id);
      readingLibrary.markOpened(saved.id);
      setLibraryEntries(readingLibrary.list());
      setLibraryLoadError(false);
      setLibraryFeedback("saved");
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setLibraryFeedback(code === "READING_LIBRARY_LIMIT_REACHED" ? "limit" : "error");
    }
  };

  const openSavedReading = (entry: ReadingLibraryEntry) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    window.speechSynthesis?.cancel();
    sentenceAutoplayRef.current = false;
    setSentenceAutoplay(false);
    setIsSpeaking(false);
    setIsAudioPlaying(false);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl("");
    skipSentenceResetRef.current = entry.text !== value;
    setValue(entry.text);
    setSubtitleCues(entry.subtitleCues as SubtitleCue[]);
    const sentenceCount = entry.subtitleCues.length || splitReadingSentences(entry.text).length;
    setActiveSentenceIndex(Math.min(entry.activeSentenceIndex, Math.max(0, sentenceCount - 1)));
    setSpeechRate(entry.speechRate);
    speechVoiceNameRef.current = entry.speechVoiceName;
    setSpeechVoiceName(entry.speechVoiceName);
    setAudioName(entry.audioName);
    setSentenceAnnotations({ ...entry.sentenceAnnotations });
    setSentenceTranslations({ ...entry.sentenceTranslations });
    setSentenceAttempts({ ...entry.sentenceAttempts });
    setAnnotationEditingKey(null);
    setAnnotationDraft("");
    setTranslationUnavailableKey(null);
    setTranslationBusyKey(null);
    setActiveLibraryId(entry.id);
    setReadingTitle(entry.title);
    setReadingSource(entry.source);
    setLibraryFeedback(null);
    setPendingDeleteId(null);
    setShowRestoreNotice(false);
    setLibraryView("reader");
    try {
      readingLibrary?.markOpened(entry.id);
    } catch {
      setLibraryLoadError(true);
    }
    refreshReadingLibrary();
  };

  const requestDeleteReading = (id: string) => {
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id);
      return;
    }
    try {
      readingLibrary?.remove(id);
      if (activeLibraryId === id) setActiveLibraryId(null);
      setPendingDeleteId(null);
      refreshReadingLibrary();
    } catch {
      setLibraryLoadError(true);
    }
  };

  const clearText = () => {
    setSentenceAutoplay(false);
    sentenceAutoplayRef.current = false;
    setValue("");
    setSubtitleCues([]);
    setAudioName("");
    setIsAudioPlaying(false);
    setSentenceAnnotations({});
    setSentenceTranslations({});
    setSentenceAttempts({});
    setAnnotationEditingKey(null);
    setAnnotationDraft("");
    setTranslationUnavailableKey(null);
    setReadingTitle("");
    setReadingSource("");
    setActiveLibraryId(null);
    setLibraryFeedback(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl("");
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (audioInputRef.current) audioInputRef.current.value = "";
  };

  const inputCharacters = Array.from(value).length;

  const focusHardestSentence = () => {
    if (hardestSentenceIndex < 0) return;
    selectSentence(hardestSentenceIndex, false);
    window.requestAnimationFrame(() => {
      sentenceRefs.current[hardestSentenceIndex]?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const focusableTargets = useMemo(() => {
    const targets: Array<{ sentenceIndex: number; characterIndex: number; item: KanjiCatalogItem }> = [];
    sentences.forEach((sentence, sentenceIndex) => {
      Array.from(sentence.text).forEach((character, characterIndex) => {
        const item = catalogByCharacter.get(character);
        if (item && getMasteryBucket(item) !== "familiar") targets.push({ sentenceIndex, characterIndex, item });
      });
    });
    return targets;
  }, [catalogByCharacter, sentences]);

  const unknownTargets = useMemo(
    () => focusableTargets.filter(target => getMasteryBucket(target.item) === "new"),
    [focusableTargets],
  );

  const focusNextTarget = (unknownOnly = false) => {
    const candidates = unknownOnly ? unknownTargets : focusableTargets;
    if (!candidates.length) return;
    const active = document.activeElement as HTMLElement | null;
    const activeButton = active?.matches?.(".reading-lab-reader-kanji") ? active : null;
    const currentSentenceIndex = activeButton?.dataset.readingLabSentenceIndex
      ? Number(activeButton.dataset.readingLabSentenceIndex)
      : focusCursorRef.current?.sentenceIndex ?? activeSentenceIndex;
    const currentCharacterIndex = activeButton?.dataset.readingLabCharacterIndex
      ? Number(activeButton.dataset.readingLabCharacterIndex)
      : focusCursorRef.current?.characterIndex ?? -1;
    const next = candidates.find(target =>
      target.sentenceIndex > currentSentenceIndex
      || (target.sentenceIndex === currentSentenceIndex && target.characterIndex > currentCharacterIndex)
    ) ?? candidates[0];
    const key = next.sentenceIndex + ":" + next.characterIndex;
    focusCursorRef.current = { sentenceIndex: next.sentenceIndex, characterIndex: next.characterIndex };
    selectSentence(next.sentenceIndex, false);
    window.requestAnimationFrame(() => {
      const button = readerKanjiRefs.current.get(key);
      if (!button) return;
      button.focus({ preventScroll: true });
    });
  };

  return (
    <section className="reading-lab">
      <style>{READING_LIBRARY_STYLES}</style>
      <nav className="reading-library-tabs" role="tablist" aria-label={t("readingLibraryTab", language)}>
        <button className={"reading-library-tab" + (libraryView === "reader" ? " active" : "")} role="tab" aria-selected={libraryView === "reader"} type="button" onClick={() => { setLibraryView("reader"); setPendingDeleteId(null); }}>{t("readingLabReaderTab", language)}</button>
        <button className={"reading-library-tab" + (libraryView === "library" ? " active" : "")} role="tab" aria-selected={libraryView === "library"} type="button" onClick={() => { refreshReadingLibrary(); setLibraryView("library"); setPendingDeleteId(null); }}>{t("readingLibraryTab", language)} <span className="reading-library-count">{formatNumber(libraryEntries.length, language)}</span></button>
      </nav>
      {libraryView === "reader" ? (
      <>
      <section className="reading-lab-section reading-lab-source" aria-labelledby="reading-lab-source-title">
        <div className="reading-lab-section-heading">
          <div>
            <div className="reading-lab-heading-line">
              <div>
                <p className="eyebrow">{t("readingLabSource", language)}</p>
                <h3 id="reading-lab-source-title">{t("readingLabSourceTitle", language)}</h3>
              </div>
              {showRestoreNotice ? <span className="reading-lab-session-status" role="status">{t("readingLabSessionRestored", language)}</span> : null}
            </div>
          </div>
        </div>
        <div className="reading-lab-input-wrap">
          <textarea
            className="reading-lab-input"
            value={value}
            onChange={event => { setValue(event.target.value.slice(0, MAX_READING_TEXT)); if (subtitleCues.length) setSubtitleCues([]); setShowRestoreNotice(false); }}
            placeholder={t("readingTextPlaceholder", language)}
            aria-label={t("readingTextPlaceholder", language)}
            rows={4}
          />
          {value ? <button className="reading-lab-inline-clear" type="button" onClick={clearText}>{t("clearReadingText", language)}</button> : null}
        </div>
        <div className="reading-library-metadata">
          <label className="reading-library-field">
            <span>{t("readingLibraryTitleLabel", language)}</span>
            <input value={readingTitle} maxLength={120} onChange={event => { setReadingTitle(event.target.value); setLibraryFeedback(null); }} />
          </label>
          <label className="reading-library-field">
            <span>{t("readingLibrarySourceLabel", language)}</span>
            <input value={readingSource} maxLength={500} onChange={event => { setReadingSource(event.target.value); setLibraryFeedback(null); }} />
          </label>
          <button className="button primary reading-library-save" type="button" disabled={!value.trim() || !readingLibrary} onClick={saveCurrentReading}>
            {activeLibraryId ? t("readingLibrarySaveChanges", language) : t("readingLibrarySave", language)}
          </button>
        </div>
        {libraryFeedback ? <p className={"reading-library-feedback " + (libraryFeedback === "saved" ? "success" : "error")} role="status">{t(libraryFeedback === "saved" ? "readingLibrarySaved" : libraryFeedback === "title" ? "readingLibraryTitleRequired" : libraryFeedback === "limit" ? "readingLibraryLimit" : "readingLibrarySaveError", language)}</p> : null}
        <p className="reading-library-storage-note">{t("readingLibraryStorageNote", language)}</p>
        <div className="reading-lab-source-actions">
          <label className="reading-lab-action reading-lab-action-primary">
            <span>{t("importSubtitle", language)}</span>
            <input ref={fileInputRef} type="file" accept=".txt,.srt,.vtt,text/plain,text/vtt" onChange={event => {
              const file = event.currentTarget.files?.[0];
              if (file) void importTextFile(file);
            }} />
          </label>
          <span className="reading-lab-format-note">{t("readingLabImportHint", language)}</span>
        </div>
      </section>

      {value.trim() ? (
        <>
          <section className="reading-lab-reader" aria-labelledby="reading-lab-reader-title">
            <div className="reading-lab-section-heading">
              <div>
                <p className="eyebrow">{t("readingLabReaderEyebrow", language)}</p>
                <h3 id="reading-lab-reader-title">{t("readingReader", language)}</h3>
                <p>{t("readingReaderHint", language)}</p>
              </div>
            </div>
            <div className="reading-lab-reader-legend" aria-label={t("readingLabLegend", language)}>
              <span className="familiar"><i aria-hidden="true" />{t("readingLabLegendFamiliar", language)}</span>
              <span className="learning"><i aria-hidden="true" />{t("readingLabLegendLearning", language)}</span>
              <span className="attention"><i aria-hidden="true" />{t("readingLabLegendAttention", language)}</span>
              <span className="new"><i aria-hidden="true" />{t("readingLabLegendNew", language)}</span>
            </div>
            {wordLookupKey ? <p className="reading-lab-word-status" role="status">{t("readingLabWordLoading", language)}</p> : null}
            <div className="reading-lab-reader-toolbar" aria-label={t("readingLabSentenceMode", language)}>
              <div className="reading-lab-focus-controls" aria-label={t("readingLabFocusControls", language)}>
                <button className="button secondary reading-lab-focus-button" type="button" disabled={!focusableTargets.length} onClick={() => focusNextTarget(false)}>{t("readingLabFocusNext", language)}</button>
                <button className="button secondary reading-lab-focus-button" type="button" disabled={!unknownTargets.length} onClick={() => focusNextTarget(true)}>{t("readingLabNextUnknown", language)}</button>
                <button className="button secondary reading-lab-focus-button" type="button" disabled={hardestSentenceIndex < 0} onClick={focusHardestSentence}>{t("readingLabHardestSentence", language)}</button>
              </div>
              <div className="reading-lab-sentence-position">
                <span>{t("readingLabSentence", language)}</span>
                <strong>{formatNumber(sentences.length ? activeSentenceIndex + 1 : 0, language)} / {formatNumber(sentences.length, language)}</strong>
              </div>
              <div className="reading-lab-sentence-controls">
                <button className="button secondary reading-lab-sentence-prev" type="button" disabled={activeSentenceIndex <= 0} onClick={() => selectSentence(activeSentenceIndex - 1)} aria-label={t("readingLabPreviousSentence", language)}>‹</button>
                {syncReady ? (
                  <button className="button secondary reading-lab-sentence-read" type="button" disabled={!activeCue} onClick={isAudioPlaying ? stopSyncedAudio : playCurrentSyncedSentence}>
                    {isAudioPlaying ? t("readingLabStopSynced", language) : t("readingLabPlaySynced", language)}
                  </button>
                ) : (
                  <button className="button secondary reading-lab-sentence-read" type="button" disabled={!speechSupported || !activeSentence} onClick={() => activeSentence && speakCurrentSentence()}>
                    {isSpeaking ? t("readingLabSentenceReading", language) : t("readingLabReadSentence", language)}
                  </button>
                )}
                <button className="button secondary reading-lab-sentence-repeat" type="button" disabled={!activeSentence || (syncReady ? !activeCue : !speechSupported)} onClick={repeatCurrentSentence} aria-label={t("readingLabRepeatSentence", language)}>
                  {t("readingLabRepeatSentence", language)}
                </button>
                <button className={"button secondary reading-lab-sentence-autoplay" + (sentenceAutoplay ? " is-active" : "")} type="button" disabled={!activeSentence || (syncReady ? !activeCue : !speechSupported)} aria-pressed={sentenceAutoplay} onClick={() => {
                  const next = !sentenceAutoplayRef.current;
                  sentenceAutoplayRef.current = next;
                  setSentenceAutoplay(next);
                  if (next) {
                    if (syncReady) playCurrentSyncedSentence();
                    else speakSentenceAtIndex(activeSentenceIndex);
                  } else {
                    if (syncReady) audioRef.current?.pause();
                    else window.speechSynthesis?.cancel();
                    setIsAudioPlaying(false);
                    setIsSpeaking(false);
                  }
                }}>
                  {t("readingLabAutoplay", language)}
                </button>
                <button className="button secondary reading-lab-sentence-next" type="button" disabled={activeSentenceIndex >= sentences.length - 1} onClick={() => selectSentence(activeSentenceIndex + 1)} aria-label={t("readingLabNextSentence", language)}>›</button>
              </div>
            </div>
            <div className="reading-lab-sentence-list" data-reading-lab-sync-cue-count={subtitleCues.length}>
              {sentences.map((sentence, sentenceIndex) => (
                <div
                  key={sentence.index}
                  ref={node => { sentenceRefs.current[sentenceIndex] = node; }}
                  className={"reading-lab-reader-sentence" + (sentenceIndex === activeSentenceIndex ? " active" : "")}
                  data-reading-lab-sentence-index={sentenceIndex}
                >
                  <span className="reading-lab-reader-sentence-index" aria-hidden="true">{formatNumber(sentenceIndex + 1, language)}</span>
                  <div className="reading-lab-reader-text" lang="ja">
                    {Array.from(sentence.text).map((character, index) => {
                      const item = isKanji(character) ? catalogByCharacter.get(character) : undefined;
                      return item ? (
                        <button key={character + "-" + index} ref={node => { const key = sentenceIndex + ":" + index; if (node) readerKanjiRefs.current.set(key, node); else readerKanjiRefs.current.delete(key); }} data-reading-lab-sentence-index={sentenceIndex} data-reading-lab-character-index={index} onFocus={() => { focusCursorRef.current = { sentenceIndex, characterIndex: index }; }} type="button" className={"reading-lab-reader-kanji " + getMasteryBucket(item)} onClick={() => void handleReaderKanjiClick(sentenceIndex, index, item)} title={t("readingLabWordLookupHint", language)} aria-label={character + " — " + t("readingLabWordLookupHint", language)} aria-busy={wordLookupKey === sentenceIndex + ":" + index}>
                          {character}
                        </button>
                      ) : <span key={character + "-" + index}>{character}</span>;
                    })}
                  </div>
                  <div className="reading-lab-sentence-support">
                    {!sentenceTranslations[readingSentenceKey(sentence)] ? (
                      <>
                        <p className="reading-lab-comprehension-hint">{t("readingLabComprehensionHint", language)}</p>
                        <div className="reading-lab-sentence-support-actions">
                          <button
                            className={"button secondary reading-lab-support-action" + (sentenceAttempts[readingSentenceKey(sentence)] ? " is-active" : "")}
                            type="button"
                            disabled={sentenceAttempts[readingSentenceKey(sentence)] === true}
                            aria-pressed={sentenceAttempts[readingSentenceKey(sentence)] === true}
                            onClick={() => markSentenceAttempted(sentence)}
                          >
                            {t("readingLabMarkAttempted", language)}
                          </button>
                          <button
                            className="button secondary reading-lab-support-action"
                            type="button"
                            disabled={sentenceAttempts[readingSentenceKey(sentence)] !== true || translationBusyKey === readingSentenceKey(sentence)}
                            onClick={() => void translateSentence(sentence)}
                          >
                            {translationBusyKey === readingSentenceKey(sentence) ? t("readingLabTranslationLoading", language) : t("readingLabTranslateSentence", language)}
                          </button>
                        </div>
                      </>
                    ) : null}
                    {sentenceTranslations[readingSentenceKey(sentence)] ? <p className="reading-lab-sentence-translation"><strong>{t("readingLabTranslation", language)}</strong>{sentenceTranslations[readingSentenceKey(sentence)]}</p> : null}
                    {translationUnavailableKey === readingSentenceKey(sentence) ? <p className="reading-lab-sentence-support-status" role="status">{t("readingLabTranslationUnavailable", language)}</p> : null}
                    <div className="reading-lab-sentence-support-actions">
                      <button className={"button secondary reading-lab-support-action" + (annotationEditingKey === readingSentenceKey(sentence) ? " is-active" : "")} type="button" onClick={() => toggleSentenceAnnotation(sentence)}>
                        {sentenceAnnotations[readingSentenceKey(sentence)] ? t("readingLabEditAnnotation", language) : t("readingLabAddAnnotation", language)}
                      </button>
                    </div>
                    {sentenceAnnotations[readingSentenceKey(sentence)] && annotationEditingKey !== readingSentenceKey(sentence) ? <p className="reading-lab-sentence-annotation"><strong>{t("readingLabAnnotation", language)}</strong>{sentenceAnnotations[readingSentenceKey(sentence)]}</p> : null}
                    {annotationEditingKey === readingSentenceKey(sentence) ? (
                      <div className="reading-lab-annotation-editor">
                        <textarea value={annotationDraft} maxLength={600} onChange={event => setAnnotationDraft(event.target.value)} rows={3} aria-label={t("readingLabAnnotation", language)} placeholder={t("readingLabAnnotationPlaceholder", language)} />
                        <div className="reading-lab-annotation-actions">
                          <button className="button primary" type="button" onClick={() => saveSentenceAnnotation(sentence)}>{t("readingLabSaveAnnotation", language)}</button>
                          <button className="button secondary" type="button" onClick={() => { setAnnotationEditingKey(null); setAnnotationDraft(""); }}>{t("cancel", language)}</button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="reading-lab-analysis" aria-live="polite" aria-labelledby="reading-lab-analysis-title">
            <div className="reading-lab-analysis-primary">
              <p className="eyebrow">{t("readingLabAnalysis", language)}</p>
              <div className="reading-lab-coverage-row">
                <strong id="reading-lab-analysis-title">{formatNumber(coverage, language)}%</strong>
                <span>{t("readingLabCoverage", language)}</span>
              </div>
              <p>{formatNumber(counts.familiar, language)} / {formatNumber(extracted.length, language)} {t("readingLabFamiliar", language)}</p>
            </div>
            <div className="reading-lab-analysis-stats">
              <div><strong>{formatNumber(inputCharacters, language)}</strong><span>{t("readingLabCharacters", language)}</span></div>
              <div><strong>{formatNumber(extracted.length, language)}</strong><span>{t("readingLabKanji", language)}</span></div>
              <div><strong>{formatNumber(occurrenceCoverage, language)}%</strong><span>{t("readingLabOccurrenceCoverage", language)}</span></div>
              <div><strong>{formatNumber(counts.learning, language)}</strong><span>{t("readingLabLearning", language)}</span></div>
              <div><strong>{formatNumber(counts.attention, language)}</strong><span>{t("readingLabAttention", language)}</span></div>
              <div><strong>{formatNumber(counts.new, language)}</strong><span>{t("readingLabNew", language)}</span></div>
            </div>
          </section>

          {attentionItems.length ? (
            <section className="reading-lab-attention" aria-labelledby="reading-lab-attention-title">
              <div className="reading-lab-support-heading">
                <div>
                  <p className="eyebrow">{t("readingLabAttentionEyebrow", language)}</p>
                  <h3 id="reading-lab-attention-title">{t("readingLabNeedsAttention", language)}</h3>
                </div>
                <span>{formatNumber(attentionItems.length, language)}</span>
              </div>
              <div className="reading-lab-attention-list" role="list">
                {attentionItems.slice(0, 8).map(item => (
                  <button key={item.character} className="reading-lab-attention-item" type="button" onClick={() => onSelectKanji(item)} title={t("lookupKanji", language)} aria-label={item.character + " — " + t("lookupKanji", language)}>
                    <span lang="ja">{item.character}</span><small>{item.jlpt ?? "—"}</small>
                  </button>
                ))}
              </div>
            </section>
          ) : null}


          <section className="reading-lab-section reading-lab-listen" aria-labelledby="reading-lab-listen-title">
            <div className="reading-lab-section-heading reading-lab-section-heading-compact">
              <div>
                <p className="eyebrow">{t("readingLabListen", language)}</p>
                <h3 id="reading-lab-listen-title">{t("readingLabListenTitle", language)}</h3>
              </div>
            </div>
            <div className="reading-lab-listen-controls" aria-label={t("readingSpeechControls", language)}>
              <div className="reading-lab-listen-primary reading-lab-speech-row">
                <button className="button secondary" type="button" disabled={!speechSupported || !value.trim()} onClick={speakText}>
                  {isSpeaking ? t("readingSpeaking", language) : t("readingSpeakText", language)}
                </button>
                <button className="button secondary" type="button" disabled={!speechSupported || !isSpeaking} onClick={stopSpeech}>
                  {t("readingStopSpeech", language)}
                </button>
              </div>
              <label className="reading-lab-speech-voice">
                <span>{t("readingSpeechVoice", language)}</span>
                <select value={speechVoiceName} onChange={event => {
                  const next = event.target.value;
                  speechVoiceNameRef.current = next;
                  setSpeechVoiceName(next);
                }}>
                  <option value="">{t("readingSpeechVoiceDefault", language)}</option>
                  {japaneseSpeechVoices.map(voice => <option key={voice.name + voice.lang} value={voice.name}>{voice.name} · {voice.lang}</option>)}
                </select>
              </label>
              <label className="reading-lab-speech-rate">
                <span>{t("readingSpeechRate", language)}</span>
                <select value={speechRate} onChange={event => setSpeechRate(Number(event.target.value))}>
                  <option value={0.7}>0.7×</option>
                  <option value={0.85}>0.85×</option>
                  <option value={1}>1×</option>
                  <option value={1.15}>1.15×</option>
                </select>
              </label>
              <label className="reading-lab-action reading-lab-action-audio">
                <span>{t("importAudio", language)}</span>
                <input ref={audioInputRef} type="file" accept="audio/*" onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  if (file) importAudioFile(file);
                }} />
              </label>
            </div>
            {!speechSupported ? <p className="reading-lab-speech-status">{t("readingSpeechUnsupported", language)}</p> : null}
            {audioName && !audioUrl && subtitleCues.length ? <p className="reading-lab-speech-status">{t("readingLabSyncNeedsAudio", language)}</p> : null}
            {audioName ? <p className="reading-lab-audio-name" title={audioName}>{audioName}</p> : null}
            {audioUrl ? (
              <>
                <audio ref={audioRef} className="reading-lab-audio" controls preload="metadata" src={audioUrl} aria-label={t("readingAudio", language)}
                  onTimeUpdate={handleAudioTimeUpdate}
                  onPlay={() => setIsAudioPlaying(true)}
                  onPause={() => setIsAudioPlaying(false)}
                  onEnded={() => { setIsAudioPlaying(false); sentenceAutoplayRef.current = false; setSentenceAutoplay(false); }}
                />
                {syncReady ? <p className="reading-lab-sync-status" data-reading-lab-sync-ready="true">{t("readingLabSyncReady", language)} · {t("readingLabSyncHint", language)}</p> : null}
              </>
            ) : null}
          </section>
        </>
      ) : (
        <section className="reading-lab-empty" aria-labelledby="reading-lab-empty-title">
          <div className="reading-lab-empty-icon" aria-hidden="true">読</div>
          <div>
            <p className="eyebrow">{t("readingLabEmptyEyebrow", language)}</p>
            <h3 id="reading-lab-empty-title">{t("readingLabEmptyTitle", language)}</h3>
            <p>{t("readingLabEmptyHint", language)}</p>
          </div>
        </section>
      )}
      </>
      ) : (
        <section className="reading-library-panel" aria-label={t("readingLibraryTab", language)}>
          <div className="reading-library-panel-heading">
            <div>
              <p className="eyebrow">{t("readingLibraryTab", language)}</p>
              <p className="reading-library-storage-note">{t("readingLibraryStorageNote", language)}</p>
            </div>
          </div>
          {!readingLibrary ? <p className="reading-library-feedback error" role="alert">{t("readingLibraryUnavailable", language)}</p> : null}
          {libraryLoadError ? <p className="reading-library-feedback error" role="alert">{t("readingLibrarySaveError", language)}</p> : null}
          {libraryEntries.length ? (
            <div className="reading-library-list">
              {libraryEntries.map(entry => {
                const sentenceCount = entry.subtitleCues.length || splitReadingSentences(entry.text).length;
                return (
                  <article className="reading-library-item" data-reading-library-id={entry.id} key={entry.id}>
                    <div className="reading-library-item-copy">
                      <h3>{entry.title}</h3>
                      <p>{entry.source || t("readingLibraryNoSource", language)}</p>
                      <small>{formatNumber(Array.from(entry.text).length, language)} {t("readingLibraryCharacters", language)} · {formatNumber(sentenceCount, language)} {t("readingLibrarySentences", language)}</small>
                      <small>{entry.lastOpenedAt ? t("readingLibraryResumeAt", language) + " " + formatNumber(Math.min(entry.activeSentenceIndex + 1, Math.max(1, sentenceCount)), language) : t("readingLibraryNotOpened", language)}</small>
                    </div>
                    <div className="reading-library-item-actions">
                      <button className="button primary" type="button" onClick={() => openSavedReading(entry)}>{t("readingLibraryOpen", language)}</button>
                      <button className="button secondary" type="button" onClick={() => requestDeleteReading(entry.id)}>{t("readingLibraryDelete", language)}</button>
                    </div>
                    {pendingDeleteId === entry.id ? (
                      <div className="reading-library-delete-confirm" role="group" aria-label={t("readingLibraryConfirmDelete", language)}>
                        <span>{t("readingLibraryConfirmDelete", language)}</span>
                        <button className="button danger" type="button" onClick={() => requestDeleteReading(entry.id)}>{t("readingLibraryDelete", language)}</button>
                        <button className="button secondary" type="button" onClick={() => setPendingDeleteId(null)}>{t("cancel", language)}</button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="reading-library-empty">
              <span className="reading-library-empty-mark" aria-hidden="true">読</span>
              <h3>{t("readingLibraryEmptyTitle", language)}</h3>
              <p>{t("readingLibraryEmptyHint", language)}</p>
              <button className="button primary" type="button" onClick={() => setLibraryView("reader")}>{t("readingLabReaderTab", language)}</button>
            </div>
          )}
          <p className="reading-library-audio-note">{t("readingLibraryAudioNote", language)}</p>
        </section>
      )}

    </section>
  );
}
