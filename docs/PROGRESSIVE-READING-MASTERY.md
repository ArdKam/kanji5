# Progressive Reading Mastery

## Purpose

Teach one useful reading of a kanji at a time. The Reading skill remains one of Kanji5's five existing skills; reading tracks refine its target rather than adding a sixth skill or a competing scheduler.

The Learning Card shows the active reading and its matching vocabulary examples. Previously mastered readings remain visible in a muted treatment. Future readings remain hidden until the preceding track has been mastered.

## Runtime ownership

- **FSRS** continues to schedule kanji cards and owns review intervals/due dates.
- **The existing learner model** retains the kanji-level Reading attribute as an aggregate.
- **Reading-track core** projects target-specific evidence and determines which track is active.
- **The existing content-evidence store** persists reading-word attempts, unlock markers and mastery markers.
- **The v1.9/v2 boundary** supplies a sanitized progression view model to React.
- **React** renders the active reading, status and vocabulary examples. It does not grade, calculate mastery or unlock tracks.

No new localStorage key, sixth learning attribute, per-reading FSRS scheduler or learner-state migration is introduced.

## Content contract

A curriculum entry is a reading of one kanji plus a small, reviewed set of vocabulary items that demonstrate it. Each example must preserve:

- A stable vocabulary-domain content ID, written form, complete word reading and gloss.
- The pronunciation portion attributable to the target kanji.
- A relation label: direct, okurigana, sound-change, inflected or special.
- Dictionary/source provenance and an independently reviewed status.

A dictionary's On/Kun list is not sufficient evidence for a word-to-kanji association. Never infer the pronunciation substring from character position, kana length or a compound's total reading. Sound changes, rendaku, sokuon, long vowels, okurigana and irregular readings need explicit reviewed associations.

Each track also carries frequency evidence. All examples must map to the same pinned frequency dataset/version and have a frequency value. The runtime sums the values for the reviewed example words and orders tracks from highest to lowest score. Ties are resolved by stable track ID, so order is deterministic. A character's set is blocked when any candidate track or frequency association is incomplete; the runtime must not skip missing content and promote a potentially less-common reading.

### Frequency source

The current recommended source is the [Shiberu Japanese Word Frequency List 2026](https://shiberu.app/japanese-frequency-list). It publishes a TSV of 80,000 lemmas with rank and occurrences per million, and is licensed CC BY 4.0. Preserve its attribution and pin the exact downloaded version/hash used by a curriculum build. The runtime accepts either per-million rates, corpus token counts or inverse ranks, but a single character's entire track set must use one measure and one dataset version.

The frequency list ranks whole words. It does not say which reading a particular kanji contributes inside a word. That association is a separate editorial task and must be reviewed before a word may teach a track.

The [NINJAL BCCWJ1 word list](https://clrd.ninjal.ac.jp/bccwj/en/freq-list.html) is another valuable corpus source for research/educational work. Its use conditions are different; do not assume commercial redistribution rights. Record the selected source's exact licence and permitted use with the data.

## Eligibility

A track is eligible only when:

1. Track-level source, version, URL, ranking rationale and reviewer/date are present.
2. It contains at least two unique vocabulary items.
3. Every example has a valid Japanese written form, kana reading, gloss, relation and vocabulary-domain identity.
4. Every example has independent review metadata and a source record.
5. Every example has frequency evidence from the same pinned dataset and measure.

Incomplete candidate sets fail closed for that kanji. Until the full ranked set is reviewed, ordinary Kanji5 reading presentation and practice remain available.

## Mastery policy

Initial policy values are centralized in v1.9-reading-track-core.js:

- At least four independent word-reading attempts.
- At least two distinct vocabulary items.
- At least two distinct study sessions.
- At least 92% independent accuracy.

These are initial product thresholds, not empirically validated educational constants. Hints, answer reveals, multiple-choice/cued answers and guided recovery do not count as independent mastery evidence. They are still recorded where appropriate.

A reading track can be mastered once and later need attention. Later-track unlocks are monotonic: subsequent difficulty with a previous reading raises its maintenance signal but does not relock later readings. The learner model's overall Reading state remains separate from track-level evidence.

A successful track transition is persisted using the existing content-evidence store. Historical kanji-level Reading records are not backfilled into individual tracks because they do not identify which pronunciation was recalled.

## Adding reviewed content

1. Pin a word-frequency dataset, version, licence, source URL and checksum.
2. Enumerate the candidate readings for one kanji; do not sort by KANJIDIC2 array order.
3. Select common, stage-appropriate words and capture their stable Vocabulary-domain IDs.
4. Record the complete word reading and the explicitly reviewed kanji reading contribution; label any sound change/okurigana/special relation.
5. Attach the exact frequency value for every example using one measure and one version.
6. Review the track and every word association; record reviewer and timestamp. Never set review status to verified merely because an API returned a result.
7. Run the reading-track core test, v1.9/v2 contract test and complete npm test suite. Add fixtures for new reading patterns and grading aliases.
8. Add the tracks to v1.9-reading-track-curriculum.js. Keep the registry empty or the character inactive until all gates pass.

## Editorial review compiler

The editorial workbench now has a separate approval and compilation step:

- `npm run reading:review-template` exports candidate IDs, full written/reading forms, glosses and pinned frequency evidence into a blank review template.
- A qualified reviewer records each kanji-to-word pronunciation contribution, relation, meaning, source provenance and timestamp; they also attest that the pilot reading set is complete and explicitly account for excluded candidates.
- `npm run reading:compile-curriculum` checks the approval file against the workbench SHA-256, requires at least two tracks per included kanji and two examples per track, rejects unranked/duplicate/unaccounted candidates, and runs the authoritative reading-track core eligibility checks.
- The compiler writes an audit-preserving candidate module under `artifacts/`. It does not mutate the shipped curriculum registry. Moving content into the runtime remains a separate reviewed code change.

The `independentReview` field is a reviewer attestation, not identity or qualification verification. The tool cannot authenticate a reviewer or independently prove a linguistic judgment. It must never be used to manufacture sign-off. See [the editorial workbench procedure](READING-TRACK-EDITORIAL-WORKBENCH.md).

## Current rollout status

The progression engine, evidence persistence, sanitized Learning Card contract, practice integration, UI treatment and offline precache are implemented. The shipped curriculum registry is intentionally empty: no track is automatically unlocked until its word-to-kanji associations and frequency rankings are independently reviewed. Therefore the existing Reading UI and legacy reading practice remain the fallback for all kanji until reviewed entries are added.

This is not a claim that the 2,136-kanji curriculum is complete. It is the safe foundation and acceptance contract for a staged rollout.
