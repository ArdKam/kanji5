import { t, type Language } from "./i18n";
import { JapaneseAudioButton } from "./JapaneseAudioButton";

export function DictionaryAudio({ value, label, scopeKey = value }: { value: string; label: string; scopeKey?: string }) {
  return (
    <JapaneseAudioButton
      value={value}
      label={label}
      scopeKey={scopeKey}
      className="audio-button dictionary-audio-button"
    />
  );
}

export function DictionaryReading({ title, values, language, scopeKey }: {
  title: string;
  values: string[];
  language: Language;
  scopeKey: string;
}) {
  return (
    <div className="reading dictionary-reading">
      <span>{title}</span>
      <strong className="dictionary-reading-values">
        {values.length ? values.map((reading, index) => (
          <span className="dictionary-reading-item" key={reading + "-" + index}>
            <bdi lang="ja" dir="ltr">{reading}</bdi>
            <DictionaryAudio
              value={reading}
              label={t("playReading", language) + " " + reading}
              scopeKey={scopeKey}
            />
          </span>
        )) : "—"}
      </strong>
    </div>
  );
}
