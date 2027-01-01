# Reading-track editorial workbench

## Purpose

This tool prepares review material for the existing progressive-reading engine. It does not activate reading tracks, grade answers, write learner evidence, or alter FSRS.

The input vocabulary is the generated JMdict starter pack. The frequency file is the Shiberu Japanese Word Frequency List 2026 (80,000 lemmas, TSV columns: rank, lemma, per_million). The build uses Shiberu's published stable `ja-frequency-latest.tsv` URL; each export pins the exact bytes with SHA-256 because that URL intentionally follows the newest published revision. The tool records the source version, CC BY 4.0 credit and the SHA-256 of the exact downloaded TSV used for a review run.

## Run

1. Generate the current starter pack:

   node scripts/build-vocabulary-starter-pack.mjs

2. Generate the review workbench:

   npm run reading:editorial-workbench

The script caches the exact frequency file at `artifacts/source-data/ja-frequency-2026.tsv` and writes `artifacts/reading-track-review-workbench.json`. Both paths are local build artifacts and are not shipped to learners. They can be overridden with `--vocabulary=PATH`, `--frequency=PATH` and `--output=PATH`.

3. Generate the blank human-review template:

   npm run reading:review-template

This writes `artifacts/reading-track-review-template.json`. It includes the exact candidate IDs and source/frequency values, but deliberately leaves reading assignments, reviewer identity, decisions and exclusions blank. Do not fill these fields by guessing or copy the synthetic test examples into production content.

4. After a qualified reviewer completes and signs off the template, save the completed approval as `artifacts/reading-track-review-approval.json` and compile it:

   npm run reading:compile-curriculum

The compiler writes `artifacts/reading-track-curriculum-candidate.js`. It does not overwrite the shipped curriculum registry. Review the generated diff and move it into `v1.9-reading-track-curriculum.js` only in a separate content PR after the human review evidence is accepted.

The workbench and review/approval artifacts are local build files. Do not commit an unreviewed template or private reviewer details unless the reviewer has agreed to publish them with the curriculum provenance.

## Review requirements

The workbench groups starter-pack vocabulary by linked kanji and ranks words by the pinned dataset's per-million rate. Each row retains the complete written form, complete word reading, vocabulary content ID, source provenance and frequency evidence.

**It deliberately leaves targetReading, readingType and relation empty.** A reviewer must identify the pronunciation contribution of the target kanji in that complete word. Do not infer this from the character's position, kana length, or the compound's full pronunciation. Sound changes, rendaku, sokuon, long vowels, okurigana and irregular readings need explicit handling.

The generated rows stay reviewStatus: unreviewed. A review must identify a real reviewer and timestamp and meet the eligibility contract in `v1.9-reading-track-core.js`. The workbench does not provide an approval UI and must never manufacture review metadata.

The vocabulary starter pack is only a small allowlist, not a complete list of words or readings for a kanji. A missing frequency match remains in the unrankedExamples list and cannot be used to establish a frequency order. The workbench output is not itself a curriculum, and curriculumActivationAllowed remains false.

The compiler fails closed unless the approval file:
- matches the exact workbench frequency-file SHA-256;
- declares a reviewer, qualification and independent-review attestation;
- records a complete pilot reading-set review for every included kanji;
- includes at least two distinct tracks per included kanji and at least two unique vocabulary items per track;
- records track and example provenance, target reading contribution, relation, meaning and review timestamps;
- accounts for every candidate as either an assigned example or an explicitly justified exclusion; and
- uses only frequency-matched examples from the pinned dataset.

The compiler then runs the same `normalizeReadingCurriculum` eligibility checks used by the runtime. It validates the submitted attestations and data shape; it cannot authenticate a reviewer, establish their qualifications, or independently prove that a linguistic judgment is correct. Human sign-off remains mandatory.

## Validation

   node scripts/test-reading-track-review-workbench.mjs
   node scripts/test-reading-track-curriculum-builder.mjs
   npm test

Both focused tests use synthetic fixtures and make no network request. The production workbench invocation downloads the pinned 2026 TSV only when the local cached copy is absent; the output stores its SHA-256 so an editorial run can be tied to the exact source file.
