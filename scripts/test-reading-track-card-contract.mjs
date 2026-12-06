import assert from "node:assert/strict";
import fs from "node:fs";

const read = path => fs.readFileSync(path, "utf8");
const app = read("frontend/src/app/App.tsx");
const back = read("frontend/src/app/LearningCardBack.tsx");
const styles = read("frontend/src/app/learning-card-enhancements.css");
const runtime = read("v1.5-education-ui.js");
const contract = read("v1.9-v2-contract-core.js");
const curriculum = read("v1.9-reading-track-curriculum.js");

assert.match(app, /card\.readingProgression/);
assert.match(app, /filter\(track\s*=>\s*track\.unlocked\)/);
assert.match(app, /progressiveReadings=\{unlockedReadingTracks\}/);
assert.match(app, /currentReadingTrackId=\{readingProgression\?\.currentTrackId/);
assert.match(app, /word:example\.written[\s\S]*reading:example\.fullReading[\s\S]*meaning:example\.meaning/);
assert.match(app, /reading-track-word/);

assert.match(back, /ReadingTrackView/);
assert.match(back, /progressiveReadings\.filter\(track=>track\.unlocked\)/);
assert.match(back, /track\.maintenanceAttention/);
assert.match(back, /track\.mastered/);
assert.match(back, /data-reading-track-id=\{track\.id\}/);
assert.match(back, /onOpenDictionary/);
assert.match(back, /renderAudio\(spokenReading\(reading/);

assert.match(styles, /learning-answer-reading-track\.is-current[\s\S]*var\(--sakura\)/);
assert.match(styles, /learning-answer-reading-track\.is-mastered/);
assert.match(styles, /min-width:44px|min-width:\s*44px/);
assert.match(styles, /min-height:44px|min-height:\s*44px/);

assert.match(runtime, /recordReadingTrackOutcome/);
assert.match(runtime, /independent,[\s\S]*recovery:isRecoveryAttempt/);
assert.match(runtime, /kanji5:v1\.9-reading-progression-changed/);
assert.match(contract, /readingProgression:buildReadingProgressionViewModel/);

assert.match(curriculum, /READING_TRACK_CURRICULUM = Object\.freeze\(\[\]\)/);
assert.match(curriculum, /editorial-review-pending/);
console.log("Progressive reading card integration contract passed.");

assert.ok(back.includes("function spokenReading"));
assert.ok(back.includes("renderAudio(spokenReading(onReadings[0])"));
assert.ok(back.includes("renderAudio(spokenReading(kunReadings[0])"));
assert.ok(styles.includes(".learning-answer-reading > .audio-button"));
assert.ok(styles.includes('"identity identity"'));
assert.ok(styles.includes('"readings example"'));
assert.ok(styles.includes("align-self: start;"));
assert.ok(styles.includes('"dictionary dictionary"'));
