import assert from 'node:assert/strict';
import { buildVocabularyPack, extractJsonFromTarGzip, PERSIAN_GLOSSARY, PERSIAN_GLOSS_PROVENANCE, STARTER_SELECTION } from './build-vocabulary-starter-pack.mjs';
import { gzipSync } from 'node:zlib';

const fixture = {
  version: '3.6.2',
  dictDate: '2026-11-30',
  tags: { n: 'noun (common)', v1: 'Ichidan verb' },
  words: [{
    id: '1000000',
    kanji: [{ common: true, text: '学校', tags: [] }],
    kana: [{ common: true, text: 'がっこう', tags: [], appliesToKanji: ['学校'] }],
    sense: [{
      partOfSpeech: ['n'],
      appliesToKanji: ['学校'],
      appliesToKana: ['がっこう'],
      gloss: [{ lang: 'eng', text: 'school', type: null }],
    }],
  }],
};

assert.equal(Object.keys(PERSIAN_GLOSSARY).length, STARTER_SELECTION.length);
for (const item of STARTER_SELECTION) {
  assert.ok(PERSIAN_GLOSSARY[item.written + '|' + item.reading]?.length, 'Persian glossary missing: ' + item.written);
}

const pack = buildVocabularyPack(fixture, [{ written: '学校', reading: 'がっこう', level: 'N5' }]);
assert.equal(pack.entries.length, 1);
assert.equal(pack.entries[0].written, '学校');
assert.equal(pack.entries[0].reading, 'がっこう');
assert.equal(pack.entries[0].sourceId, '1000000');
assert.equal(pack.entries[0].provenance.sourceId, '1000000');
assert.match(pack.entries[0].contentId, /1000000:学校:がっこう/);
assert.equal(pack.entries[0].glosses[0], 'school');
assert.equal(pack.entries[0].partOfSpeech[0], 'n');
assert.equal(pack.entries[0].partOfSpeechLabels[0].label, 'noun (common)');
assert.deepEqual(pack.entries[0].linkedKanji, ['kanji:学', 'kanji:校']);
assert.equal(pack.entries[0].level, 'N5');
assert.deepEqual(pack.entries[0].persianMeanings, ['مدرسه']);
assert.deepEqual(pack.entries[0].persianMeaningProvenance, PERSIAN_GLOSS_PROVENANCE);
assert.equal(pack.entries[0].examples.length, 0);
assert.match(pack.entriesChecksum, /^[a-f0-9]{64}$/);

assert.throws(
  () => buildVocabularyPack(fixture, [{ written: '学生', reading: 'がくせい', level: 'N5' }]),
  /VOCABULARY_SELECTION_MISSING/
);

const invalidKanaScope = {
  ...fixture,
  words: [{
    ...fixture.words[0],
    kana: [{ common: true, text: 'がっこう', tags: [], appliesToKanji: [] }],
  }],
};
assert.throws(
  () => buildVocabularyPack(invalidKanaScope, [{ written: '学校', reading: 'がっこう', level: 'N5' }]),
  /VOCABULARY_SELECTION_INVALID/
);

const nonCommonSpelling = {
  ...fixture,
  words: [{
    ...fixture.words[0],
    kanji: [{ common: false, text: '學校', tags: [] }],
    kana: [{ common: true, text: 'がっこう', tags: [], appliesToKanji: ['學校'] }],
    sense: [{
      partOfSpeech: ['n'],
      appliesToKanji: ['學校'],
      appliesToKana: ['がっこう'],
      gloss: [{ lang: 'eng', text: 'school', type: null }],
    }],
  }],
};
assert.throws(
  () => buildVocabularyPack(nonCommonSpelling, [{ written: '學校', reading: 'がっこう', level: 'N5' }]),
  /VOCABULARY_SELECTION_NOT_COMMON/
);

const sharedFormCandidates = {
  ...fixture,
  words: [
    { ...fixture.words[0], id: 'bad-first', kana: [{ common: true, text: 'がっこう', tags: [], appliesToKanji: [] }] },
    fixture.words[0],
  ],
};
assert.equal(
  buildVocabularyPack(sharedFormCandidates, [{ written: '学校', reading: 'がっこう', level: 'N5' }]).entries[0].sourceId,
  '1000000',
);

const kanaOnlyFixture = {
  ...fixture,
  words: [{
    id: '1000001',
    kanji: [{ common: false, text: '此れ', tags: [] }],
    kana: [{ common: true, text: 'これ', tags: [], appliesToKanji: ['此れ'] }],
    sense: [{
      partOfSpeech: ['pn'],
      appliesToKanji: ['此れ'],
      appliesToKana: ['これ'],
      gloss: [{ lang: 'eng', text: 'this', type: null }],
    }],
  }],
};
const kanaOnlyPack = buildVocabularyPack(kanaOnlyFixture, [{ written: 'これ', reading: 'これ', level: 'N5' }]);
assert.equal(kanaOnlyPack.entries[0].written, 'これ');
assert.equal(kanaOnlyPack.entries[0].reading, 'これ');
assert.equal(kanaOnlyPack.entries[0].glosses[0], 'this');
assert.deepEqual(kanaOnlyPack.entries[0].persianMeanings, ['این']);


function tarFile(name, value) {
  const body = Buffer.from(JSON.stringify(value));
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, 'utf8');
  header.write(body.length.toString(8).padStart(11, '0') + '\0', 124, 12, 'ascii');
  header.write('0000644\0', 100, 8, 'ascii');
  header.write('0000000\0', 108, 8, 'ascii');
  header.write('0000000\0', 116, 8, 'ascii');
  header.write('ustar\0', 257, 6, 'ascii');
  const padded = Buffer.alloc(Math.ceil(body.length / 512) * 512);
  body.copy(padded);
  return Buffer.concat([header, padded, Buffer.alloc(1024)]);
}
const archive = gzipSync(tarFile('JMdict.json', fixture));
assert.deepEqual(extractJsonFromTarGzip(archive).words.length, 1);

console.log('Vocabulary starter pack generation tests passed');
