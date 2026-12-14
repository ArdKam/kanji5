import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeVocabularyItem } from '../v2-vocabulary-core.js';

export const VOCABULARY_SOURCE = Object.freeze({
  release: '3.6.2+20261201004531',
  dictDate: '2026-11-30',
  archive: 'https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20261201004531/jmdict-eng-common-3.6.2%2B20261201004531.json.tgz',
  sha256: '9b913c84ab9e9cc4e6964c08a7b850e86cf8f90455f06c7a583f7e29cd627d87',
  license: 'CC BY-SA 4.0',
});

export const STARTER_SELECTION = Object.freeze([
  { written:'学校', reading:'がっこう', level:'N5' },
  { written:'学生', reading:'がくせい', level:'N5' },
  { written:'先生', reading:'せんせい', level:'N5' },
  { written:'日本語', reading:'にほんご', level:'N5' },
  { written:'時間', reading:'じかん', level:'N5' },
  { written:'今日', reading:'きょう', level:'N5' },
  { written:'明日', reading:'あした', level:'N5' },
  { written:'昨日', reading:'きのう', level:'N5' },
  { written:'人', reading:'ひと', level:'N5' },
  { written:'本', reading:'ほん', level:'N5' },
  { written:'水', reading:'みず', level:'N5' },
  { written:'食べる', reading:'たべる', level:'N5' },
  { written:'飲む', reading:'のむ', level:'N5' },
  { written:'行く', reading:'いく', level:'N5' },
  { written:'来る', reading:'くる', level:'N5' },
  { written:'見る', reading:'みる', level:'N5' },
  { written:'聞く', reading:'きく', level:'N5' },
  { written:'読む', reading:'よむ', level:'N5' },
  { written:'書く', reading:'かく', level:'N5' },
  { written:'買う', reading:'かう', level:'N5' },
  { written:'犬', reading:'いぬ', level:'N5' },
  { written:'猫', reading:'ねこ', level:'N5' },
  { written:'駅', reading:'えき', level:'N5' },
  { written:'電車', reading:'でんしゃ', level:'N5' },
  { written:'友達', reading:'ともだち', level:'N5' },
  { written:'好き', reading:'すき', level:'N5' },
  { written:'元気', reading:'げんき', level:'N5' },
  { written:'大きい', reading:'おおきい', level:'N5' },
  { written:'小さい', reading:'ちいさい', level:'N5' },
  { written:'新しい', reading:'あたらしい', level:'N5' },
  { written:'これ', reading:'これ', level:'N5' },
  { written:'それ', reading:'それ', level:'N5' },
  { written:'あれ', reading:'あれ', level:'N5' },
  { written:'どこ', reading:'どこ', level:'N5' },
  { written:'だれ', reading:'だれ', level:'N5' },
  { written:'いつ', reading:'いつ', level:'N5' },
  { written:'便利', reading:'べんり', level:'N4' },
  { written:'必要', reading:'ひつよう', level:'N4' },
  { written:'説明', reading:'せつめい', level:'N4' },
  { written:'予約', reading:'よやく', level:'N4' },
  { written:'予定', reading:'よてい', level:'N4' },
  { written:'準備', reading:'じゅんび', level:'N4' },
  { written:'経験', reading:'けいけん', level:'N4' },
  { written:'約束', reading:'やくそく', level:'N4' },
  { written:'心配', reading:'しんぱい', level:'N4' },
  { written:'旅行', reading:'りょこう', level:'N4' },
  { written:'続ける', reading:'つづける', level:'N4' },
  { written:'決める', reading:'きめる', level:'N4' },
]);

export const PERSIAN_GLOSSARY_VERSION = "1.0.0";

export const PERSIAN_GLOSSARY = Object.freeze({
  "学校|がっこう": Object.freeze(["مدرسه"]),
  "学生|がくせい": Object.freeze(["دانشجو", "دانش‌آموز"]),
  "先生|せんせい": Object.freeze(["معلم", "آموزگار", "استاد"]),
  "日本語|にほんご": Object.freeze(["زبان ژاپنی"]),
  "時間|じかん": Object.freeze(["زمان", "وقت"]),
  "今日|きょう": Object.freeze(["امروز"]),
  "明日|あした": Object.freeze(["فردا"]),
  "昨日|きのう": Object.freeze(["دیروز"]),
  "人|ひと": Object.freeze(["انسان", "شخص"]),
  "本|ほん": Object.freeze(["کتاب"]),
  "水|みず": Object.freeze(["آب"]),
  "食べる|たべる": Object.freeze(["خوردن"]),
  "飲む|のむ": Object.freeze(["نوشیدن"]),
  "行く|いく": Object.freeze(["رفتن"]),
  "来る|くる": Object.freeze(["آمدن"]),
  "見る|みる": Object.freeze(["دیدن", "نگاه کردن"]),
  "聞く|きく": Object.freeze(["شنیدن", "گوش دادن", "پرسیدن"]),
  "読む|よむ": Object.freeze(["خواندن"]),
  "書く|かく": Object.freeze(["نوشتن"]),
  "買う|かう": Object.freeze(["خریدن"]),
  "犬|いぬ": Object.freeze(["سگ"]),
  "猫|ねこ": Object.freeze(["گربه"]),
  "駅|えき": Object.freeze(["ایستگاه"]),
  "電車|でんしゃ": Object.freeze(["قطار", "قطار برقی"]),
  "友達|ともだち": Object.freeze(["دوست"]),
  "好き|すき": Object.freeze(["دوست داشتن", "مورد علاقه"]),
  "元気|げんき": Object.freeze(["سرحال", "بانشاط", "سالم"]),
  "大きい|おおきい": Object.freeze(["بزرگ"]),
  "小さい|ちいさい": Object.freeze(["کوچک"]),
  "新しい|あたらしい": Object.freeze(["جدید", "تازه"]),
  "これ|これ": Object.freeze(["این"]),
  "それ|それ": Object.freeze(["آن"]),
  "あれ|あれ": Object.freeze(["آن (دورتر)"]),
  "どこ|どこ": Object.freeze(["کجا"]),
  "だれ|だれ": Object.freeze(["چه کسی"]),
  "いつ|いつ": Object.freeze(["چه وقت", "کی"]),
  "便利|べんり": Object.freeze(["کاربردی", "راحت"]),
  "必要|ひつよう": Object.freeze(["لازم", "ضروری"]),
  "説明|せつめい": Object.freeze(["توضیح", "شرح"]),
  "予約|よやく": Object.freeze(["رزرو"]),
  "予定|よてい": Object.freeze(["برنامه", "قرار"]),
  "準備|じゅんび": Object.freeze(["آماده‌سازی", "آمادگی"]),
  "経験|けいけん": Object.freeze(["تجربه"]),
  "約束|やくそく": Object.freeze(["قول", "وعده", "قرار"]),
  "心配|しんぱい": Object.freeze(["نگرانی", "دلواپسی"]),
  "旅行|りょこう": Object.freeze(["سفر"]),
  "続ける|つづける": Object.freeze(["ادامه دادن"]),
  "決める|きめる": Object.freeze(["تصمیم گرفتن", "تعیین کردن"]),
});

export const PERSIAN_GLOSS_PROVENANCE = Object.freeze({
  source: "Rinemi editorial Persian glossary",
  version: PERSIAN_GLOSSARY_VERSION,
  language: "fa",
  basis: "JMdict English senses",
});

const sha256 = value => createHash('sha256').update(value).digest('hex');
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const unique = values => [...new Set(values.filter(Boolean))];

export function extractJsonFromTarGzip(archiveBytes) {
  const tar = gunzipSync(archiveBytes);
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every(byte => byte === 0)) break;
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '');
    const sizeText = header.subarray(124, 136).toString('utf8').replace(/\0.*$/s, '').trim();
    const size = Number.parseInt(sizeText, 8);
    if (!Number.isSafeInteger(size) || size < 0) throw new Error('VOCABULARY_TAR_SIZE_INVALID');
    const start = offset + 512;
    const end = start + size;
    if (end > tar.length) throw new Error('VOCABULARY_TAR_TRUNCATED');
    if (name.endsWith('.json')) {
      const parsed = JSON.parse(tar.subarray(start, end).toString('utf8'));
      if (isObject(parsed) && Array.isArray(parsed.words)) return parsed;
    }
    offset = start + Math.ceil(size / 512) * 512;
  }
  throw new Error('VOCABULARY_JMDICT_JSON_NOT_FOUND');
}

function selectedSense(word, written, reading, kanaOnly = false) {
  return (Array.isArray(word.sense) ? word.sense : []).filter(sense => {
    const kanji = Array.isArray(sense.appliesToKanji) ? sense.appliesToKanji : [];
    const kana = Array.isArray(sense.appliesToKana) ? sense.appliesToKana : [];
    const kanjiMatches = kanaOnly || !word.kanji?.length || kanji.includes('*') || kanji.includes(written);
    const kanaMatches = kana.includes('*') || kana.includes(reading);
    return kanjiMatches && kanaMatches;
  });
}

function toVocabularyEntry(word, selection, dictionary) {
  const kanjiRows = Array.isArray(word.kanji) ? word.kanji : [];
  const kanaRows = Array.isArray(word.kana) ? word.kana : [];
  const selectedKanji = kanjiRows.find(row => row.text === selection.written) || null;
  const kanaOnly = selection.written === selection.reading && kanaRows.some(row => row.text === selection.reading);
  const selectedKana = kanaRows.find(row =>
    row.text === selection.reading &&
    (kanaOnly || row.appliesToKanji?.includes('*') || row.appliesToKanji?.includes(selection.written))
  ) || null;
  if ((!selectedKanji && !kanaOnly) || !selectedKana) throw new Error('VOCABULARY_SELECTION_READING_MISMATCH');
  if (kanaOnly ? !selectedKana.common : (!selectedKanji?.common || !selectedKana.common)) {
    throw new Error('VOCABULARY_SELECTION_NOT_COMMON');
  }

  const senses = selectedSense(word, selection.written, selection.reading, kanaOnly);
  const glosses = unique(senses.flatMap(sense =>
    (Array.isArray(sense.gloss) ? sense.gloss : [])
      .filter(gloss => gloss?.lang === 'eng' && typeof gloss.text === 'string' && gloss.text.trim())
      .map(gloss => gloss.text.trim())
  )).slice(0, 8);
  if (!glosses.length) throw new Error('VOCABULARY_SELECTION_HAS_NO_ENGLISH_GLOSS');

  const posCodes = unique(senses.flatMap(sense => Array.isArray(sense.partOfSpeech) ? sense.partOfSpeech : []));
  const tagDescriptions = isObject(dictionary.tags) ? dictionary.tags : {};
  const partOfSpeechLabels = posCodes.map(code => ({
    code,
    label: typeof tagDescriptions[code] === 'string' ? tagDescriptions[code] : code,
  }));

  const raw = {
    written: selection.written,
    reading: selection.reading,
    lemma: selection.written,
    glosses,
    partOfSpeech: posCodes,
    source: 'jmdict',
    sourceVersion: VOCABULARY_SOURCE.release,
    sourceId: String(word.id) + ':' + selection.written + ':' + selection.reading,
  };
  const normalized = normalizeVocabularyItem(raw, {
    source: 'jmdict',
    sourceVersion: VOCABULARY_SOURCE.release,
  });

  return {
    ...normalized,
    partOfSpeech: posCodes,
    partOfSpeechLabels,
    sourceId: String(word.id),
    provenance: { ...normalized.provenance, sourceId: String(word.id) },
    level: selection.level,
    levelBasis: 'Rinemi curriculum estimate; not an official JLPT vocabulary list',
    common: Boolean(selectedKanji?.common || selectedKana.common),
    readingRestrictions: [...(selectedKana.appliesToKanji || [])],
    persianMeanings: [...(PERSIAN_GLOSSARY[selection.written + '|' + selection.reading] || [])],
    persianMeaningProvenance: PERSIAN_GLOSSARY[selection.written + '|' + selection.reading]?.length ? PERSIAN_GLOSS_PROVENANCE : null,
    examples: [],
    sourceReview: 'Dictionary forms and English glosses are from JMdict. Persian glosses are a separate Rinemi editorial layer based on the JMdict English senses; example sentences still need review.',
  };
}

export function buildVocabularyPack(dictionary, selection = STARTER_SELECTION) {
  if (!isObject(dictionary) || !Array.isArray(dictionary.words)) throw new Error('VOCABULARY_JMDICT_FORMAT_INVALID');
  const byKey = new Map();
  for (const word of dictionary.words) {
    for (const row of Array.isArray(word.kanji) ? word.kanji : []) {
      for (const kana of Array.isArray(word.kana) ? word.kana : []) {
        const key = row.text + '\u0000' + kana.text;
        const candidates = byKey.get(key) || [];
        candidates.push(word);
        byKey.set(key, candidates);
      }
    }
    for (const kana of Array.isArray(word.kana) ? word.kana : []) {
      const key = kana.text + '\u0000' + kana.text;
      const candidates = byKey.get(key) || [];
      candidates.push(word);
      byKey.set(key, candidates);
    }
  }

  const entries = selection.map(item => {
    const key = item.written + '\u0000' + item.reading;
    const candidates = byKey.get(key) || [];
    if (!candidates.length) throw new Error('VOCABULARY_SELECTION_MISSING:' + item.written + ':' + item.reading);
    let lastError = null;
    for (const candidate of candidates) {
      try {
        return toVocabularyEntry(candidate, item, dictionary);
      } catch (error) {
        lastError = error;
      }
    }
    throw new Error('VOCABULARY_SELECTION_INVALID:' + item.written + ':' + item.reading + ':' + String(lastError?.message || 'NO_VALID_ENTRY'));
  });
  const ids = new Set(entries.map(entry => entry.contentId));
  if (ids.size !== entries.length) throw new Error('VOCABULARY_DUPLICATE_CONTENT_ID');
  return {
    schemaVersion: 1,
    datasetId: 'rinemi-vocabulary-starter',
    datasetVersion: VOCABULARY_SOURCE.release + ':' + sha256(JSON.stringify(entries)),
    source: {
      name: 'JMdict',
      maintainer: 'Electronic Dictionary Research and Development Group (EDRDG)',
      processor: 'jmdict-simplified',
      release: VOCABULARY_SOURCE.release,
      dictionaryDate: dictionary.dictDate || VOCABULARY_SOURCE.dictDate,
      license: VOCABULARY_SOURCE.license,
      attribution: 'JMdict © Electronic Dictionary Research and Development Group (EDRDG). Derived starter selection prepared by Rinemi from JMdict.',
      licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
    },
    levelNote: 'N5/N4 labels are Rinemi estimates for study navigation, not official JLPT vocabulary classifications.',
    entriesChecksum: sha256(JSON.stringify(entries)),
    entries,
  };
}

async function downloadDictionary() {
  const response = await fetch(VOCABULARY_SOURCE.archive, {
    redirect: 'follow',
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error('VOCABULARY_SOURCE_DOWNLOAD_FAILED:' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  const checksum = sha256(bytes);
  if (checksum !== VOCABULARY_SOURCE.sha256) throw new Error('VOCABULARY_SOURCE_CHECKSUM_MISMATCH');
  const dictionary = extractJsonFromTarGzip(bytes);
  if (dictionary.version !== '3.6.2' || dictionary.dictDate !== VOCABULARY_SOURCE.dictDate) {
    throw new Error('VOCABULARY_SOURCE_VERSION_MISMATCH');
  }
  return dictionary;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const output = path.join(root, 'frontend', 'public', 'vocabulary-starter-pack.json');
  await mkdir(path.dirname(output), { recursive: true });
  try {
    const dictionary = await downloadDictionary();
    const pack = buildVocabularyPack(dictionary);
    await writeFile(output, JSON.stringify(pack));
    console.log('Vocabulary starter pack generated:', pack.entries.length, 'entries; JMdict', pack.source.dictionaryDate);
  } catch (error) {
    const fallback = {
      schemaVersion: 1,
      datasetId: 'rinemi-vocabulary-starter',
      datasetVersion: 'unavailable',
      availability: 'unavailable',
      source: { name: 'JMdict', license: VOCABULARY_SOURCE.license, licenseUrl: 'https://www.edrdg.org/edrdg/licence.html' },
      entries: [],
      entriesChecksum: sha256('[]'),
      errorCode: String(error?.message || 'VOCABULARY_SOURCE_UNAVAILABLE'),
    };
    await writeFile(output, JSON.stringify(fallback));
    console.warn('Vocabulary data unavailable for this build; the rest of Rinemi remains buildable.', fallback.errorCode);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
