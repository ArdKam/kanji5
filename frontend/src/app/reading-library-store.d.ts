export type ReadingSubtitleCue = { index: number; start: number; end: number; text: string };

export type ReadingLibraryEntry = {
  id: string;
  title: string;
  source: string;
  text: string;
  subtitleCues: ReadingSubtitleCue[];
  activeSentenceIndex: number;
  speechRate: number;
  speechVoiceName: string;
  audioName: string;
  sentenceAnnotations: Record<string, string>;
  sentenceTranslations: Record<string, string>;
  sentenceAttempts: Record<string, true>;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number | null;
};

export type ReadingLibraryDraft = {
  id?: string;
  title: string;
  source?: string;
  text: string;
  subtitleCues?: ReadingSubtitleCue[];
  activeSentenceIndex?: number;
  speechRate?: number;
  speechVoiceName?: string;
  audioName?: string;
  sentenceAnnotations?: Record<string, string>;
  sentenceTranslations?: Record<string, string>;
  sentenceAttempts?: Record<string, boolean>;
};

export type ReadingLibraryStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
};

export type ReadingLibraryStore = {
  readonly schemaVersion: number;
  list(): ReadingLibraryEntry[];
  get(id: string): ReadingLibraryEntry | null;
  save(input: ReadingLibraryDraft): ReadingLibraryEntry;
  markOpened(id: string): ReadingLibraryEntry | null;
  remove(id: string): boolean;
};

export function createReadingLibraryStore(
  storage: ReadingLibraryStorage,
  options?: { now?: () => number; createId?: () => string }
): ReadingLibraryStore;

declare global {
  interface Window {
    __KANJI5_STORAGE__?: ReadingLibraryStorage;
  }
}
