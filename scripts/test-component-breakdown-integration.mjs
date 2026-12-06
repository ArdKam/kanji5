import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../frontend/src/app/App.tsx", import.meta.url), "utf8");
const back = await readFile(new URL("../frontend/src/app/LearningCardBack.tsx", import.meta.url), "utf8");
const dictionary = await readFile(new URL("../frontend/src/app/DictionaryKanjiCard.tsx", import.meta.url), "utf8");
const dictionaryPage = await readFile(new URL("../frontend/src/app/DictionaryPage.tsx", import.meta.url), "utf8");
const engine = await readFile(new URL("../frontend/src/app/engine.ts", import.meta.url), "utf8");
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

assert(app.includes('import { ensureLearningCardStyles } from "./KanjiStructurePreview";'), "Learning card must use the shared stylesheet readiness gate");
assert(app.includes("await ensureLearningCardStyles()"), "The first flip must wait until the Learning-card CSS is attached");
assert(!app.includes("<KanjiStructurePreview"), "The Learning answer must not embed visual structure");
assert(!app.includes("getVisualStructureInfo(card.character)"), "The Learning answer must not fetch structure content that now belongs in Dictionary");
assert(!back.includes("KanjiStructurePreview") && !back.includes("ComponentBreakdown"), "The single-answer surface must stay focused on meaning, readings, and one vocabulary example");

const styleLoader = await readFile(new URL("../frontend/src/app/KanjiStructurePreview.tsx", import.meta.url), "utf8");
assert(styleLoader.includes('import("./learning-card-enhancements.css?inline")'), "Learning-card CSS must be preloaded from its isolated style chunk");
assert(styleLoader.includes("export function ensureLearningCardStyles()"), "Learning-card styles must expose an awaitable readiness gate");
assert(styleLoader.includes("void ensureLearningCardStyles()"), "Learning-card style preloading must start before reveal");
assert(!/useEffect|enabled: boolean/.test(styleLoader), "Style loading must not depend on a post-reveal effect");

const structureStart = dictionary.indexOf('if (activeSection === "structure")');
const writingStart = dictionary.indexOf('if (activeSection === "writing")', structureStart);
const structurePanel = dictionary.slice(structureStart, writingStart);
assert(structureStart >= 0 && writingStart > structureStart, "Dictionary Structure must remain a distinct tab");
assert(dictionary.includes("getVisualStructureInfo(item.character)"), "Dictionary must request the canonical visual structure");
assert(structurePanel.includes("<ComponentBreakdown"), "Dictionary Structure must render the full visual component breakdown");
assert(structurePanel.includes("<TraditionalRadical"), "Traditional radical classification must remain distinct from visual components");
assert(structurePanel.includes("<ComponentLearningPath"), "Component-based learning links must remain available in Dictionary Structure");
assert(dictionary.includes("setVisualStructureInfo(null)"), "Dictionary structure must clear stale details when the selected kanji changes");
assert(dictionary.includes("components={componentInfo.components}"), "Component learning must continue to use the canonical component model");
assert(engine.includes("getVisualStructureInfo: (character: string) => Promise<VisualStructureInfo>"), "Typed engine boundary must expose visual structure access");

assert(/No finer components recorded/.test(styleLoader), "Structure preview must retain a concise English atomic empty state");
assert(/جزء دیداری ریزتری ثبت نشده/.test(styleLoader), "Structure preview must retain a concise Persian atomic empty state");
assert(/className="kanji-structure-preview-empty"/.test(styleLoader), "Structure preview must retain its compact empty-state style");
assert(!/kanji-structure-preview-atomic.*character/.test(styleLoader), "Preview must not repeat the target kanji as a fake component");

const structureDialog = await readFile(new URL("../frontend/src/app/KanjiStructureDialog.tsx", import.meta.url), "utf8");
assert(structureDialog.includes("<ComponentBreakdown"), "Full visual structure must remain available in the detailed structure dialog");
assert(structureDialog.includes("<TraditionalRadical"), "Detailed structure must retain traditional radical classification");

const mnemonicPanelStart = dictionaryPage.indexOf("function PreparedMnemonicPanel");
const mnemonicPanel = dictionaryPage.slice(mnemonicPanelStart);
assert(mnemonicPanelStart >= 0 && mnemonicPanel.includes('await import("./prepared-mnemonic-core")'), "Prepared mnemonic content must load in the Dictionary mnemonic panel");
assert(mnemonicPanel.includes("data-mnemonic-source={prepared.source}"), "Curated/generated mnemonic provenance must remain explicit in Dictionary");
console.log("Dictionary visual-structure and prepared-mnemonic integration contract passed.");
