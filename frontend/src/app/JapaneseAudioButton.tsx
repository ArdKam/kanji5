import { useEffect, useRef, useState } from "react";
import { t } from "./i18n";
import { UiIcon } from "./UiIcon";

type SpeechOwner = object;

let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeOwner: SpeechOwner | null = null;

function isJapaneseVoice(voice: SpeechSynthesisVoice) {
  return /^ja(?:-|$)/i.test(String(voice.lang ?? ""));
}

function getJapaneseVoices() {
  if (typeof window === "undefined" || typeof window.speechSynthesis?.getVoices !== "function") return [];
  try {
    return window.speechSynthesis.getVoices().filter(isJapaneseVoice);
  } catch {
    return [];
  }
}

function chooseJapaneseVoice(voices: SpeechSynthesisVoice[]) {
  return voices.find(voice => /^ja-JP$/i.test(voice.lang) && voice.default)
    ?? voices.find(voice => /^ja-JP$/i.test(voice.lang))
    ?? voices.find(voice => voice.default)
    ?? voices[0];
}

function cancelOwnedJapaneseAudio(owner?: SpeechOwner) {
  if (owner && activeOwner !== owner) return;
  try {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  } catch {
    // Voice teardown must never affect the Learning Card or Dictionary render.
  }
  activeUtterance = null;
  activeOwner = null;
}

export function cancelJapaneseAudio() {
  cancelOwnedJapaneseAudio();
}

export function JapaneseAudioButton({
  value,
  label,
  scopeKey,
  className = "audio-button",
}: {
  value: string;
  label: string;
  scopeKey: string;
  className?: string;
}) {
  const ownerRef = useRef<SpeechOwner>({});
  const [japaneseVoices, setJapaneseVoices] = useState<SpeechSynthesisVoice[]>(getJapaneseVoices);
  const supported = typeof window !== "undefined"
    && typeof window.speechSynthesis?.speak === "function"
    && typeof window.speechSynthesis?.cancel === "function"
    && typeof window.SpeechSynthesisUtterance === "function";
  const availableVoice = chooseJapaneseVoice(japaneseVoices);
  const disabled = !supported || !value.trim() || !availableVoice;

  useEffect(() => {
    if (typeof window === "undefined" || !supported) return;
    const synthesis = window.speechSynthesis;
    const refresh = () => setJapaneseVoices(getJapaneseVoices());
    refresh();
    synthesis.addEventListener?.("voiceschanged", refresh);
    return () => synthesis.removeEventListener?.("voiceschanged", refresh);
  }, [supported]);

  useEffect(() => () => {
    cancelOwnedJapaneseAudio(ownerRef.current);
  }, [value, scopeKey]);

  const play = () => {
    if (disabled || !supported) return;
    const voices = getJapaneseVoices();
    const voice = chooseJapaneseVoice(voices);
    setJapaneseVoices(voices);
    if (!voice) return;

    cancelOwnedJapaneseAudio();
    let utterance: SpeechSynthesisUtterance;
    try {
      utterance = new window.SpeechSynthesisUtterance(value.trim());
      utterance.lang = "ja-JP";
      utterance.voice = voice;
      utterance.rate = 0.85;
    } catch {
      return;
    }

    const owner = ownerRef.current;
    activeUtterance = utterance;
    activeOwner = owner;
    const finish = () => {
      if (activeOwner !== owner || activeUtterance !== utterance) return;
      activeUtterance = null;
      activeOwner = null;
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
  };

  return (
    <button
      className={className}
      type="button"
      disabled={disabled}
      aria-label={disabled ? t("audioUnavailable") : label}
      onClick={play}
    >
      <UiIcon name="audio" />
    </button>
  );
}
