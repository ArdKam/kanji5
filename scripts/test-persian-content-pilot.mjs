import assert from "node:assert/strict";
import fs from "node:fs";

const pilot = JSON.parse(fs.readFileSync("docs/audits/persian-meaning-pilot-v1.json", "utf8"));
const source = JSON.parse(fs.readFileSync("kanji-data.json", "utf8"));
const sourceByCharacter = new Map(source.kanji.map(entry => [entry.character, entry]));

assert.equal(pilot.schemaVersion, 1);
assert.equal(pilot.datasetId, "persian-learner-meaning-pilot-n5-v1");
assert.equal(pilot.status, "draft-unreviewed");
assert.equal(pilot.reviewPolicy.doNotImportIntoRuntime, true);
assert.equal(pilot.reviewPolicy.approvedRecordsInThisPilot, 0);
assert.equal(pilot.entries.filter(entry => entry.reviewStatus === "approved").length, 0, "No kanji entry may be marked approved.");
assert.equal(
  pilot.entries.flatMap(entry => entry.meaningCandidates).filter(candidate => candidate.reviewStatus === "approved").length,
  0,
  "No individual Persian meaning may be marked approved."
);
assert.equal(pilot.entries.length, 20);
assert.equal(new Set(pilot.entries.map(entry => entry.character)).size, 20);

const ranks = pilot.entries.map(entry => entry.frequencyRank);
assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), "Pilot entries must preserve source character ranking.");

let proposed = 0;
let untranslated = 0;
for (const entry of pilot.entries) {
  const canonical = sourceByCharacter.get(entry.character);
  assert.ok(canonical, "Pilot character must exist in the source dataset: " + entry.character);
  assert.equal(entry.jlpt, "N5");
  assert.equal(entry.frequencyRank, canonical.frequency);
  assert.deepEqual(entry.sourceMeanings, canonical.meaning, "Source glosses must be preserved verbatim: " + entry.character);
  assert.deepEqual(entry.sourceReadings.on, canonical.on);
  assert.deepEqual(entry.sourceReadings.kun, canonical.kun);
  assert.equal(entry.reviewStatus, "draft-unreviewed");
  assert.equal(entry.reviewedBy, null);
  assert.equal(entry.reviewedAt, null);

  const seen = new Set();
  for (const candidate of entry.meaningCandidates) {
    assert.ok(canonical.meaning.includes(candidate.sourceGloss), "Candidate must reference an exact source gloss.");
    assert.ok(!seen.has(candidate.sourceGloss), "Gloss candidates must be unique per character.");
    seen.add(candidate.sourceGloss);
    assert.ok(["primary", "secondary", "reference", "unassigned"].includes(candidate.projectedPriority));
    assert.equal(candidate.reviewedBy, null);
    assert.equal(candidate.reviewedAt, null);
    if (candidate.persianDraft !== null) {
      proposed += 1;
      assert.equal(candidate.reviewStatus, "draft-unreviewed");
      assert.equal(typeof candidate.persianDraft, "string");
      assert.ok(candidate.persianDraft.trim().length > 0);
      assert.equal(typeof candidate.draftNotes, "string");
    } else {
      untranslated += 1;
      assert.equal(candidate.reviewStatus, "not-drafted");
      assert.equal(candidate.draftNotes, null);
    }
  }
  assert.deepEqual([...seen].sort(), [...canonical.meaning].sort(), "Every source gloss must remain represented, including untranslatable/unmapped candidates.");
}
assert.equal(proposed, 40);
assert.equal(untranslated, 25);
assert.equal(pilot.reviewPolicy.approvedRecordsInThisPilot, 0);
assert.equal(pilot.entries.filter(entry => entry.reviewStatus === "approved").length, 0, "No kanji entry may be marked approved.");
assert.equal(
  pilot.entries.flatMap(entry => entry.meaningCandidates).filter(candidate => candidate.reviewStatus === "approved").length,
  0,
  "No individual Persian meaning may be marked approved."
);
console.log("Persian N5 content pilot contract passed: 20 kanji, 40 draft glosses, 25 unmapped glosses, 0 approved records.");
