# Persian learner-meaning pilot — N5

**State: draft only. No entry in this pilot is approved or used by the app.**

## Scope

This pilot prepares an editorial review set for the 20 highest-ranked N5 characters selected from the current pinned `kanji-data.json` source ordering. It preserves the original English KANJIDIC2-derived glosses and readings, then adds a limited set of proposed Persian equivalents.

- 20 kanji entries
- 65 source glosses retained verbatim
- 40 proposed Persian glosses
- 25 source glosses intentionally left without a Persian proposal
- 0 approved Persian records

The omissions are deliberate. A sparse proposal with explicit gaps is safer than pretending every English dictionary gloss has one context-free Persian equivalent.

## Source and attribution

The Japanese source fields are copied from the repository's `kanji-data.json` snapshot:

- Dataset: KANJIDIC2 via `jkindrix/japanese-language-data`
- Pinned source revision: `f79c68c9e35c6f8269a6b66e86c63c3713db06a0`
- Upstream: https://github.com/jkindrix/japanese-language-data
- The repository's Japanese data audit records the EDRDG/KANJIDIC2 CC BY-SA 4.0 licence. Preserve its attribution and share-alike requirements for derivatives.

The character `frequencyRank` is the character ranking already present in `kanji-data.json`. It is **not** a word-frequency score and is not appropriate for ranking pronunciation tracks.

## How to review an entry

For each candidate gloss, a reviewer should:

1. Check that the English source gloss is correctly understood in Japanese usage; KANJIDIC2 glosses are concise references, not full definitions.
2. Choose natural Persian wording for the actual sense. Prefer a short equivalent only when it remains accurate.
3. Check whether a different Persian equivalent is needed in compounds, grammatical constructions, or common collocations.
4. Decide whether the sense is primary, secondary, reference-only, or should be omitted from the learner-facing card.
5. Attach at least one natural Japanese example and verify its reading and meaning independently.
6. Record reviewer identity, ISO review timestamp, notes, and the source/version used.

Characters flagged for polysemy need contextual examples; translating their gloss list as a set of isolated words is not sufficient.

## Priority and provenance

`projectedMeaningOrder` records the current app's meaning-priority projection (or the current default projection) as a reference for reviewers. It is not evidence that the order is linguistically correct, and it does not certify the Persian wording.

Each proposed translation is marked `draft-unreviewed`. Entries and candidate glosses contain no reviewer and no review timestamp. The 25 untranslated source glosses are marked `not-drafted`, not silently dropped.

This JSON file is located under `docs/audits/` and is not imported by the application. Do not copy any proposal into `kanji-data.json`, the learner-content projection, or production translation records until a qualified reviewer has completed and signed off the record. The current Persian UI fallback remains unchanged.

## Next acceptance step

Have a qualified Persian/Japanese reviewer review this small set, revise/remove proposals as needed, and record approval evidence. Only then should a narrowly scoped runtime integration be proposed, with schema tests confirming that only reviewer-signed `fa` records can be treated as verified.
