import type { ReactNode } from "react";
import { t, type Language } from "./i18n";

export type LearningCardExample = {
  word?: string;
  reading?: string;
  meaning?: string;
  meaningLanguage?: "fa" | "en" | "ja" | "unknown";
  reviewStatus?: "verified" | "unreviewed" | "rejected" | "unavailable" | "unknown";
};

export function LearningCardBack({
  character,
  language,
  primaryMeanings,
  secondaryMeanings,
  meaningLanguage,
  meaningFallbackLabel,
  onReadings,
  kunReadings,
  example,
  examplesLoading,
  examplesError,
  onRetryExamples,
  onOpenDictionary,
  renderAudio,
}: {
  character: string;
  language: Language;
  primaryMeanings: string[];
  secondaryMeanings: string[];
  meaningLanguage: string;
  meaningFallbackLabel: string;
  onReadings: string[];
  kunReadings: string[];
  example?: LearningCardExample;
  examplesLoading: boolean;
  examplesError: boolean;
  onRetryExamples: () => void;
  onOpenDictionary: () => void;
  renderAudio: (value: string, label: string) => ReactNode;
}) {
  const exampleLanguage = example?.meaningLanguage && example.meaningLanguage !== "unknown"
    ? example.meaningLanguage
    : "en";
  const exampleDirection = exampleLanguage === "fa" || exampleLanguage === "ja" ? "auto" : "ltr";

  return (
    <div className="learning-answer-layout">
      <section className="learning-answer-identity" aria-label={t("meaning", language)}>
        <span className="learning-answer-character" lang="ja" dir="ltr">{character}</span>
        <div className="learning-answer-meaning-group">
          <span className="learning-answer-label">{t("meaning", language)}</span>
          {meaningFallbackLabel ? <p className="learning-answer-fallback" lang="fa">{meaningFallbackLabel}</p> : null}
          {primaryMeanings.length ? (
            <div className="learning-answer-meaning" lang={meaningLanguage} dir="auto">
              {primaryMeanings.join(" · ")}
            </div>
          ) : null}
          {secondaryMeanings.length ? (
            <div className="learning-answer-secondary-meaning" lang={meaningLanguage} dir="auto">
              {secondaryMeanings.join(" · ")}
            </div>
          ) : null}
        </div>
      </section>

      {(onReadings.length || kunReadings.length) ? (
        <section className="learning-answer-readings" aria-label={t("readings", language)}>
          {onReadings.length ? (
            <div className="learning-answer-reading">
              <span className="learning-answer-reading-label">{t("dictionaryOn", language)}</span>
              <bdi className="learning-answer-reading-value" lang="ja" dir="ltr">{onReadings[0]}</bdi>
            </div>
          ) : null}
          {kunReadings.length ? (
            <div className="learning-answer-reading">
              <span className="learning-answer-reading-label">{t("dictionaryKun", language)}</span>
              <bdi className="learning-answer-reading-value" lang="ja" dir="ltr">{kunReadings[0]}</bdi>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="learning-answer-example" aria-label={t("vocabularyExamples", language)} aria-busy={examplesLoading}>
        <span className="learning-answer-label">{t("vocabularyExamples", language)}</span>
        {examplesLoading ? (
          <p className="learning-answer-status" role="status">
            {language === "fa" ? "در حال بارگذاری یک مثال واژگانی…" : "Loading a vocabulary example…"}
          </p>
        ) : examplesError ? (
          <div className="learning-answer-error" role="alert">
            <span>{language === "fa" ? "بارگذاری مثال واژگانی ناموفق بود." : "The vocabulary example could not be loaded."}</span>
            <button className="button secondary" type="button" onClick={onRetryExamples}>{t("tryAgain", language)}</button>
          </div>
        ) : example?.word ? (
          <>
            <div className="learning-answer-example-row">
              <div className="learning-answer-example-copy">
                <span className="learning-answer-example-word" lang="ja" dir="ltr">{example.word}</span>
                {example.reading ? (
                  <span className="learning-answer-example-reading" lang="ja" dir="ltr">{example.reading}</span>
                ) : null}
              </div>
              {example.reading ? renderAudio(example.reading, t("playWordPronunciation", language)) : null}
            </div>
            {example.meaning ? (
              <div className="learning-answer-example-meaning" lang={exampleLanguage} dir={exampleDirection}>
                {example.meaning}
              </div>
            ) : null}
            {example.meaning ? (
              <span className="learning-answer-source" lang={language}>
                {example.reviewStatus === "verified"
                  ? t("verifiedSourceExample", language)
                  : example.reviewStatus === "unreviewed"
                    ? t("unreviewedSourceExample", language)
                    : t("sourceExampleReviewUnknown", language)}
              </span>
            ) : null}
          </>
        ) : (
          <p className="learning-answer-status">
            {language === "fa" ? "برای این کانجی مثال واژگانی در دسترس نیست." : "No vocabulary example is available for this kanji."}
          </p>
        )}
      </section>

      <button className="learning-answer-dictionary-link" type="button" onClick={onOpenDictionary}>
        <span>{language === "fa" ? "مشاهدهٔ مدخل کامل کانجی" : "Explore full kanji entry"}</span>
        <span aria-hidden="true">↗</span>
      </button>
    </div>
  );
}
