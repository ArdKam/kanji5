import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const audio = await read("frontend/src/app/JapaneseAudioButton.tsx");
const app = await read("frontend/src/app/App.tsx");
const dictionaryPrimitives = await read("frontend/src/app/DictionaryPrimitives.tsx");
const dictionaryCard = await read("frontend/src/app/DictionaryKanjiCard.tsx");
const dictionaryCss = await read("frontend/src/app/dictionary.css");

assert.match(audio, /filter\(isJapaneseVoice\)/);
assert.match(audio, /\^ja\(\?:-\|\$\)/i);
assert.match(audio, /utterance\.lang = "ja-JP"/);
assert.match(audio, /utterance\.voice = voice/);
assert.match(audio, /utterance\.onend = finish/);
assert.match(audio, /utterance\.onerror = finish/);
assert.match(audio, /synthesis\.addEventListener\?\.\("voiceschanged"/);
assert.match(audio, /cancelOwnedJapaneseAudio\(ownerRef\.current\)/);
assert.match(audio, /disabled=\{disabled\}/);
assert.match(app, /scopeKey=\{card\.character\+":"\+\(revealed\?"back":"front"\)\}/);
assert.match(dictionaryPrimitives, /values\.map\(\(reading, index\)/);
assert.match(dictionaryPrimitives, /value=\{reading\}/);
assert.match(dictionaryPrimitives, /label=\{t\("playReading", language\) \+ " " \+ reading\}/);
assert.match(dictionaryCard, /cancelJapaneseAudio\(\)/);
assert.match(dictionaryCard, /scopeKey=\{item\.character\}/);
assert.match(dictionaryCss, /\.dictionary-reading-item \.dictionary-audio-button/);

console.log("Japanese pronunciation audio contract passed: Japanese voices only, per-reading Dictionary controls, teardown, and safe fallback.");
