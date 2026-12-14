import { useEffect, useMemo, useState } from "react";
import {
  getVocabularyLearning,
  recordVocabularyExposure,
  recordVocabularyOutcome,
  selectVocabularyItem,
  type VocabularyEvidenceRecord,
} from "./engine";
import { formatNumber, type Language } from "./i18n";
import { loadVocabularyPack, type VocabularyLibraryEntry, type VocabularyPack } from "./vocabulary-data";
import vocabularyStyles from "./vocabulary-library.css?inline";

type Props = {
  language: Language;
  onClose: () => void;
  onOpenKanji: (character: string) => void;
};

type StateFilter = "all" | "unseen" | "introduced" | "retrievable" | "stable";
type LevelFilter = "all" | "N5" | "N4";
type CopyText = { [K in keyof typeof copy.en]: string };

const copy = {
  en: {
    eyebrow: "WORD STUDY",
    title: "Vocabulary",
    intro: "Build a working Japanese vocabulary, one useful word at a time.",
    close: "Close",
    search: "Search words, readings, or meanings",
    level: "Level",
    allLevels: "All levels",
    allParts: "All parts of speech",
    partOfSpeech: "Part of speech",
    allStates: "All learning states",
    new: "New",
    introduced: "Introduced",
    retrievable: "Retrievable",
    stable: "Stable",
    noun: "Noun",
    verb: "Verb",
    adjective: "Adjective",
    other: "Other",
    words: "Words",
    learningState: "Evidence state",
    practice: "Practice reading",
    next: "Next word",
    typeReading: "Type the reading in kana",
    answer: "Your reading",
    check: "Check answer",
    correct: "Correct. The reading was retrieved independently.",
    incorrect: "Not quite. Review the reading, then continue.",
    reveal: "Show reading",
    hide: "Hide reading",
    play: "Play synthetic reading",
    synthetic: "Browser-generated speech, not a native-speaker recording.",
    meanings: "English meanings",
    persian: "Persian meaning",
    persianPending: "A Persian gloss has not been added for this entry yet.",
    persianProvenance: "Rinemi editorial translation based on JMdict English senses; not a JMdict field.",
    examples: "Examples",
    examplesPending: "Reviewed example sentences have not been added to this starter pack yet.",
    linkedKanji: "Linked kanji",
    openKanji: "Open kanji",
    source: "Source and review status",
    sourceReview: "Dictionary spelling, reading, and English glosses are from JMdict. Persian glosses are maintained separately by Rinemi; example sentences still need review.",
    levelNote: "N5/N4 are Rinemi estimates for navigation, not official JLPT vocabulary classifications.",
    attribution: "JMdict © Electronic Dictionary Research and Development Group (EDRDG). Derived starter selection prepared by Rinemi.",
    license: "CC BY-SA 4.0 licence",
    loading: "Loading local vocabulary pack…",
    unavailableTitle: "Vocabulary pack unavailable",
    unavailableBody: "The optional word pack could not be loaded. Kanji learning remains available.",
    retry: "Try again",
    noResults: "No words match these filters.",
    noWords: "No word is available for this practice selection.",
    progress: "Evidence from practice",
    independent: "Typed reading retrieval",
    sourceDate: "Dictionary date",
  },
  fa: {
    eyebrow: "مطالعهٔ واژگان",
    title: "واژگان",
    intro: "واژگان کاربردی ژاپنی را واژه‌به‌واژه یاد بگیر.",
    close: "بستن",
    search: "جست‌وجوی واژه، خوانش یا معنی",
    level: "سطح",
    allLevels: "همهٔ سطح‌ها",
    allParts: "همهٔ نقش‌های دستوری",
    partOfSpeech: "نقش دستوری",
    allStates: "همهٔ وضعیت‌های یادگیری",
    new: "جدید",
    introduced: "معرفی‌شده",
    retrievable: "قابل‌بازیابی",
    stable: "پایدار",
    noun: "اسم",
    verb: "فعل",
    adjective: "صفت",
    other: "سایر",
    words: "واژه",
    learningState: "وضعیت شواهد",
    practice: "تمرین خوانش",
    next: "واژهٔ بعدی",
    typeReading: "خوانش را با کانا بنویس",
    answer: "خوانش شما",
    check: "بررسی پاسخ",
    correct: "درست است. خوانش را بدون دیدن پاسخ بازیابی کردی.",
    incorrect: "درست نبود. خوانش را مرور کن و ادامه بده.",
    reveal: "نمایش خوانش",
    hide: "پنهان‌کردن خوانش",
    play: "پخش تلفظ مصنوعی",
    synthetic: "صدای تولیدشده توسط مرورگر است، نه ضبط گویشور بومی.",
    meanings: "معنی انگلیسی",
    persian: "معنی فارسی",
    persianPending: "برای این واژه هنوز معادل فارسی ثبت نشده است.",
    persianProvenance: "ترجمهٔ تدوین‌شده برای Rinemi بر پایهٔ معنی انگلیسی JMdict؛ این فیلد بخشی از JMdict نیست.",
    examples: "مثال‌ها",
    examplesPending: "هنوز جملهٔ نمونهٔ بازبینی‌شده‌ای به این مجموعه اضافه نشده است.",
    linkedKanji: "کانجی‌های مرتبط",
    openKanji: "نمایش کانجی",
    source: "منبع و وضعیت بازبینی",
    sourceReview: "املاء، خوانش و معنی انگلیسی از JMdict هستند. معادل‌های فارسی لایه‌ای جداگانه و تدوین‌شده برای Rinemi هستند؛ جمله‌های نمونه هنوز به بازبینی نیاز دارند.",
    levelNote: "برچسب‌های N5/N4 برآورد آموزشی Rinemi هستند و فهرست رسمی واژگان JLPT نیستند.",
    attribution: "JMdict © گروه پژوهش و توسعهٔ فرهنگ لغت الکترونیکی (EDRDG). گزینش اولیه توسط Rinemi تهیه شده است.",
    license: "مجوز CC BY-SA 4.0",
    loading: "در حال بارگذاری بستهٔ واژگان محلی…",
    unavailableTitle: "بستهٔ واژگان در دسترس نیست",
    unavailableBody: "بستهٔ اختیاری واژگان بارگذاری نشد؛ یادگیری کانجی همچنان در دسترس است.",
    retry: "تلاش دوباره",
    noResults: "واژه‌ای با این فیلترها پیدا نشد.",
    noWords: "واژه‌ای برای این تمرین در دسترس نیست.",
    progress: "شواهد تمرین",
    independent: "بازیابی نوشتاری خوانش",
    sourceDate: "تاریخ فرهنگ لغت",
  },
} as const;

const stateLabel = (state: string, text: CopyText) => {
  if (state === "introduced") return text.introduced;
  if (state === "retrievable") return text.retrievable;
  if (state === "stable") return text.stable;
  return text.new;
};

function normalizeKana(value: string) {
  return [...value.normalize("NFKC").trim().replace(/\s+/g, "")]
    .map(character => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : character;
    })
    .join("");
}

function speakJapanese(value: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = "ja-JP";
  window.speechSynthesis.speak(utterance);
  return true;
}

function firstGloss(item: VocabularyLibraryEntry) {
  return item.glosses[0] || "";
}

function stateFromRecords(item: VocabularyLibraryEntry, records: Record<string, VocabularyEvidenceRecord>) {
  return records[item.contentId]?.state || "unseen";
}

function isVerb(item: VocabularyLibraryEntry) {
  return item.partOfSpeech.some(code => code.startsWith("v"));
}

function isNoun(item: VocabularyLibraryEntry) {
  return item.partOfSpeech.some(code => code === "n" || code.startsWith("n-"));
}

function isAdjective(item: VocabularyLibraryEntry) {
  return item.partOfSpeech.some(code => code.includes("adj"));
}

export function VocabularyLibrary({ language, onClose, onOpenKanji }: Props) {
  const text: CopyText = copy[language];
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const [pack, setPack] = useState<VocabularyPack | null>(null);
  const [records, setRecords] = useState<Record<string, VocabularyEvidenceRecord>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<LevelFilter>("all");
  const [part, setPart] = useState("all");
  const [status, setStatus] = useState<StateFilter>("all");
  const [selectedId, setSelectedId] = useState("");
  const [showReading, setShowReading] = useState(false);
  const [practiceItem, setPracticeItem] = useState<VocabularyLibraryEntry | null>(null);
  const [practiceAnswer, setPracticeAnswer] = useState("");
  const [practiceResult, setPracticeResult] = useState<"correct" | "wrong" | "">("");
  const [practiceFeedback, setPracticeFeedback] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void loadVocabularyPack(retry > 0).then(async nextPack => {
      if (!active) return;
      const nextRecords = await getVocabularyLearning(nextPack.entries);
      if (!active) return;
      setPack(nextPack);
      setRecords(nextRecords);
      setSelectedId(current => current || nextPack.entries[0]?.contentId || "");
      setLoading(false);
    }).catch(reason => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : "VOCABULARY_PACK_UNAVAILABLE");
      setPack(null);
      setLoading(false);
    });
    return () => { active = false; };
  }, [retry]);

  const entries = pack?.entries || [];
  const filtered = useMemo(() => {
    const term = query.normalize("NFKC").trim().toLocaleLowerCase();
    return entries.filter(item => {
      if (level !== "all" && item.level !== level) return false;
      const itemState = stateFromRecords(item, records);
      if (status !== "all" && itemState !== status) return false;
      if (part === "noun" && !isNoun(item)) return false;
      if (part === "verb" && !isVerb(item)) return false;
      if (part === "adjective" && !isAdjective(item)) return false;
      if (!term) return true;
      return [item.written, item.reading, ...item.glosses, ...item.persianMeanings].some(value =>
        value.normalize("NFKC").toLocaleLowerCase().includes(term)
      );
    });
  }, [entries, query, level, part, status, records]);

  const selected = filtered.find(item => item.contentId === selectedId) || filtered[0] || null;
  const counts = useMemo(() => ({
    total: entries.length,
    new: entries.filter(item => stateFromRecords(item, records) === "unseen").length,
    active: entries.filter(item => ["introduced", "retrievable"].includes(stateFromRecords(item, records))).length,
    stable: entries.filter(item => stateFromRecords(item, records) === "stable").length,
  }), [entries, records]);

  async function openEntry(item: VocabularyLibraryEntry) {
    setSelectedId(item.contentId);
    setShowReading(false);
    setPracticeItem(null);
    const next = await recordVocabularyExposure(item);
    setRecords(previous => ({ ...previous, [item.contentId]: next }));
  }

  async function startPractice() {
    const selectedItem = await selectVocabularyItem(filtered);
    const next = filtered.find(item => item.contentId === selectedItem?.contentId) || filtered[0] || null;
    setPracticeItem(next);
    setPracticeAnswer("");
    setPracticeResult("");
    setPracticeFeedback("");
    if (next) {
      const updated = await recordVocabularyExposure(next);
      setRecords(previous => ({ ...previous, [next.contentId]: updated }));
    }
  }

  async function submitReading() {
    if (!practiceItem || !practiceAnswer.trim() || practiceResult) return;
    const correct = normalizeKana(practiceAnswer) === normalizeKana(practiceItem.reading);
    const updated = await recordVocabularyOutcome(practiceItem, {
      outcome: correct ? "correct" : "wrong",
      selectedAnswer: practiceAnswer,
      independent: true,
      attemptType: "cued_recall",
    });
    setRecords(previous => ({ ...previous, [practiceItem.contentId]: updated }));
    setPracticeResult(correct ? "correct" : "wrong");
    setPracticeFeedback(correct ? text.correct : text.incorrect);
  }

  const dir = language === "fa" ? "rtl" : "ltr";

  return (
    <>
    <style data-vocabulary-library-styles>{vocabularyStyles}</style>
    <section className="vocabulary-library" dir={dir}>
      <header className="vocabulary-header">
        <div>
          <p className="vocabulary-eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          <p className="vocabulary-intro">{text.intro}</p>
        </div>
        <button className="vocabulary-close" type="button" onClick={onClose}>{text.close}</button>
      </header>

      {loading ? <div className="vocabulary-status" role="status">{text.loading}</div> : null}
      {!loading && error ? (
        <section className="vocabulary-status vocabulary-error" role="alert">
          <h2>{text.unavailableTitle}</h2>
          <p>{text.unavailableBody}</p>
          <button type="button" className="vocabulary-primary" onClick={() => setRetry(value => value + 1)}>{text.retry}</button>
        </section>
      ) : null}

      {!loading && pack ? (
        <>
          <section className="vocabulary-overview" aria-label={text.progress}>
            <div><strong>{formatNumber(counts.total, language)}</strong><span>{text.words}</span></div>
            <div><strong>{formatNumber(counts.new, language)}</strong><span>{text.new}</span></div>
            <div><strong>{formatNumber(counts.active, language)}</strong><span>{text.introduced} / {text.retrievable}</span></div>
            <div><strong>{formatNumber(counts.stable, language)}</strong><span>{text.stable}</span></div>
          </section>

          <section className="vocabulary-workspace">
            <aside className="vocabulary-browser" aria-label={text.title}>
              <label className="vocabulary-search">
                <span className="sr-only">{text.search}</span>
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder={text.search} />
              </label>
              <div className="vocabulary-filters">
                <label><span>{text.level}</span><select value={level} onChange={event => setLevel(event.target.value as LevelFilter)}>
                  <option value="all">{text.allLevels}</option><option value="N5">N5</option><option value="N4">N4</option>
                </select></label>
                <label><span>{text.partOfSpeech}</span><select value={part} onChange={event => setPart(event.target.value)}>
                  <option value="all">{text.allParts}</option><option value="noun">{text.noun}</option><option value="verb">{text.verb}</option><option value="adjective">{text.adjective}</option>
                </select></label>
                <label><span>{text.learningState}</span><select value={status} onChange={event => setStatus(event.target.value as StateFilter)}>
                  <option value="all">{text.allStates}</option><option value="unseen">{text.new}</option><option value="introduced">{text.introduced}</option><option value="retrievable">{text.retrievable}</option><option value="stable">{text.stable}</option>
                </select></label>
              </div>
              <div className="vocabulary-results" aria-live="polite">
                {filtered.map(item => (
                  <button
                    className={"vocabulary-row" + (item.contentId === selected?.contentId ? " selected" : "")}
                    key={item.contentId}
                    type="button"
                    onClick={() => void openEntry(item)}
                    aria-current={item.contentId === selected?.contentId ? "true" : undefined}
                  >
                    <span className="vocabulary-row-word" lang="ja">{item.written}</span>
                    <span className="vocabulary-row-reading" lang="ja">{item.reading}</span>
                    <span className="vocabulary-row-gloss">{firstGloss(item)}</span>
                    <span className={"vocabulary-state vocabulary-state-" + stateFromRecords(item, records)}>{stateLabel(stateFromRecords(item, records), text)}</span>
                  </button>
                ))}
                {!filtered.length ? <p className="vocabulary-empty">{text.noResults}</p> : null}
              </div>
            </aside>

            <section className="vocabulary-detail" aria-live="polite">
              {selected ? (
                <>
                  <div className="vocabulary-detail-top">
                    <span className="vocabulary-level">{selected.level}</span>
                    <span className={"vocabulary-state vocabulary-state-" + stateFromRecords(selected, records)}>{stateLabel(stateFromRecords(selected, records), text)}</span>
                  </div>
                  <h2 lang="ja" className="vocabulary-word">{selected.written}</h2>
                  <div className="vocabulary-reading-line">
                    <span lang="ja">{showReading ? selected.reading : "••••••"}</span>
                    <button type="button" className="vocabulary-quiet" onClick={() => setShowReading(value => !value)}>{showReading ? text.hide : text.reveal}</button>
                    <button type="button" className="vocabulary-quiet" onClick={() => speakJapanese(selected.reading)} disabled={!canSpeak}>{text.play}</button>
                  </div>
                  <p className="vocabulary-audio-note">{text.synthetic}</p>

                  <div className="vocabulary-section">
                    <h3>{text.meanings}</h3>
                    <ul>{selected.glosses.map((gloss, index) => <li key={index}>{gloss}</li>)}</ul>
                  </div>
                  <div className="vocabulary-section">
                    <h3>{text.persian}</h3>
                    {selected.persianMeanings.length ? (
                      <>
                        <ul>{selected.persianMeanings.map((meaning, index) => <li key={index} lang="fa">{meaning}</li>)}</ul>
                        {selected.persianMeaningProvenance ? <small>{text.persianProvenance}</small> : null}
                      </>
                    ) : <p>{text.persianPending}</p>}
                  </div>
                  <div className="vocabulary-section">
                    <h3>{text.examples}</h3>
                    <p>{selected.examples.length ? selected.examples.map(example => example.japanese).join("　") : text.examplesPending}</p>
                  </div>
                  {selected.linkedKanji.length ? (
                    <div className="vocabulary-section">
                      <h3>{text.linkedKanji}</h3>
                      <div className="vocabulary-kanji-links">
                        {selected.linkedKanji.map(id => {
                          const character = id.replace(/^kanji:/, "");
                          return <button key={id} type="button" onClick={() => onOpenKanji(character)} lang="ja">{character}</button>;
                        })}
                      </div>
                    </div>
                  ) : null}
                  <div className="vocabulary-section vocabulary-provenance">
                    <h3>{text.source}</h3>
                    <p>{text.sourceReview}</p>
                    <p>{text.levelNote}</p>
                    <p>{text.attribution}</p>
                    <a href={pack.source.licenseUrl} target="_blank" rel="noreferrer">{text.license}</a>
                    {pack.source.dictionaryDate ? <small>{text.sourceDate}: {pack.source.dictionaryDate}</small> : null}
                  </div>
                  <button type="button" className="vocabulary-primary" onClick={() => void startPractice()}>{text.practice}</button>
                </>
              ) : <p className="vocabulary-empty">{text.noResults}</p>}
            </section>
          </section>

          {practiceItem ? (
            <section className="vocabulary-practice" aria-labelledby="vocabulary-practice-title">
              <div className="vocabulary-practice-top">
                <div><p className="vocabulary-eyebrow">{text.independent}</p><h2 id="vocabulary-practice-title">{text.typeReading}</h2></div>
                <button className="vocabulary-quiet" type="button" onClick={() => setPracticeItem(null)}>{text.close}</button>
              </div>
              <strong className="vocabulary-practice-word" lang="ja">{practiceItem.written}</strong>
              <p>{practiceItem.glosses[0]}</p>
              <form onSubmit={event => { event.preventDefault(); void submitReading(); }}>
                <label><span>{text.answer}</span><input lang="ja" autoComplete="off" autoCapitalize="off" spellCheck={false} value={practiceAnswer} onChange={event => setPracticeAnswer(event.target.value)} disabled={Boolean(practiceResult)} /></label>
                <button className="vocabulary-primary" type="submit" disabled={!practiceAnswer.trim() || Boolean(practiceResult)}>{text.check}</button>
              </form>
              {practiceFeedback ? <div className={"vocabulary-feedback " + practiceResult} role="status">
                <strong>{practiceFeedback}</strong>
                {practiceResult === "wrong" ? <span lang="ja">{practiceItem.reading}</span> : null}
                <button type="button" className="vocabulary-primary" onClick={() => void startPractice()}>{text.next}</button>
              </div> : null}
            </section>
          ) : null}

          <p className="vocabulary-footer">{pack.source.attribution} · {pack.source.license}</p>
        </>
      ) : null}
    </section>
    </>
  );
}
