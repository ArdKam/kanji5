import fs from "node:fs";

const dictionaryCard=fs.readFileSync("frontend/src/app/DictionaryKanjiCard.tsx","utf8");
const css=fs.readFileSync("frontend/src/styles.css","utf8");
for(const s of ["const toHiragana =","hiraganaReadings","displayedOn","displayedKun","aria-pressed={hiraganaReadings}","t(\"showHiragana\", language)","t(\"showKatakana\", language)"]) {
  if(!dictionaryCard.includes(s))throw new Error("missing "+s);
}
if(!css.includes(".readings-header{")||!css.includes(".reading-toggle{"))throw new Error("reading toggle styles missing");
console.log("Dictionary hiragana/katakana reading toggle contract: PASS");
