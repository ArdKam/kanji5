# Rinemi vocabulary data source

## Source and licence

The beginner vocabulary starter pack is derived from the English common-word distribution of **JMdict**, maintained by the Electronic Dictionary Research and Development Group (EDRDG), and packaged as JSON by `jmdict-simplified`.

- Upstream: https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project
- Licence and required acknowledgements: https://www.edrdg.org/edrdg/licence.html
- Data format and releases: https://github.com/scriptin/jmdict-simplified
- Current pinned release: `3.6.2+20261201004531` (dictionary date `2026-11-30`)
- Distribution licence: **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**.

Rinemi displays a source acknowledgement and links to the EDRDG licence from the Vocabulary Library. The selected dictionary-derived entries remain under the upstream licence. This file does not claim copyright ownership over JMdict data.

## Selection and editorial status

The starter pack is a small allowlist-based extraction from JMdict's English common-word data. Each selected entry keeps the original JMdict entry ID, spelling, reading, English glosses, and part-of-speech tags. The pack generator fails when a selected spelling/reading pair is absent or not marked common.

N5/N4 values are **Rinemi curriculum estimates**, not official JLPT vocabulary classifications. The JLPT does not publish an official current vocabulary list. Persian translations and example sentences are deliberately not generated in this pack: they remain empty until separately sourced and reviewed. Source-derived dictionary fields are distinguished from pending pedagogical review in each entry.

## Reproducible build

Run from the repository root:

```bash
node scripts/build-vocabulary-starter-pack.mjs
node scripts/test-vocabulary-starter-pack.mjs
```

The script downloads the pinned English common-only archive, verifies its SHA-256 digest, extracts the JSON from the tar-gzip archive, selects the curated allowlist, validates the selected pairs, and writes `frontend/public/vocabulary-starter-pack.json`. The application fetches that file only when Vocabulary is opened; the service worker caches the same-origin response for subsequent offline use.

If the upstream archive is temporarily unavailable, the build writes an explicit unavailable pack and continues. It does not silently substitute live third-party dictionary responses.

## Maintenance

Check the upstream JMdict release and EDRDG licence at least monthly. When a new release is available, update the pinned release, archive URL, dictionary date, and SHA-256 in `scripts/build-vocabulary-starter-pack.mjs`, then regenerate and review the pack. Confirm the attribution and licence terms remain unchanged before publishing an updated dataset.
