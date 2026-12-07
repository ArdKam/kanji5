import assert from "node:assert/strict";
import {
  createReadingLibraryStore,
  READING_LIBRARY_LIMIT,
  READING_LIBRARY_STORAGE_KEY,
  READING_LIBRARY_TEXT_LIMIT,
} from "../frontend/src/app/reading-library-store.js";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

let clock = 1000;
let sequence = 0;
const storage = new MemoryStorage();
const store = createReadingLibraryStore(storage, {
  now: () => clock,
  createId: () => "reading-" + (++sequence),
});

assert.equal(store.schemaVersion, 1);
assert.deepEqual(store.list(), []);
assert.throws(() => store.save({ title: " ", text: "本文" }), /READING_LIBRARY_TITLE_REQUIRED/);
assert.throws(() => store.save({ title: "A title", text: "   " }), /READING_LIBRARY_TEXT_REQUIRED/);

const first = store.save({
  title: "はじめての読書",
  source: "My notes",
  text: "私は学生です。今日は学校へ行きます。",
  subtitleCues: [
    { start: 0, end: 1.5, text: "私は学生です。" },
    { start: 2, end: 3, text: "今日は学校へ行きます。" },
    { start: 3, end: 2, text: "invalid timing" },
  ],
  activeSentenceIndex: 1,
  speechRate: 1.15,
  speechVoiceName: "Japanese voice",
  audioName: "lesson.mp3",
  sentenceAnnotations: { "0:abc": "Review this grammar point." },
  sentenceTranslations: { "0:abc": "I am a student." },
  sentenceAttempts: { "0:abc": true, "1:def": false },
});
assert.equal(first.id, "reading-1");
assert.equal(first.subtitleCues.length, 2);
assert.equal(first.activeSentenceIndex, 1);
assert.equal(first.speechRate, 1.15);
assert.deepEqual(first.sentenceAttempts, { "0:abc": true });
assert.equal(first.createdAt, 1000);
assert.equal(first.updatedAt, 1000);
assert.equal(first.lastOpenedAt, null);
assert.equal(store.list().length, 1);

clock = 2000;
const opened = store.markOpened(first.id);
assert.equal(opened.lastOpenedAt, 2000);
assert.equal(opened.updatedAt, first.updatedAt);
assert.equal(store.get(first.id).lastOpenedAt, 2000);

clock = 3000;
const updated = store.save({
  ...first,
  title: "はじめての読書 · edited",
  source: "Updated source",
  text: "私は学生です。",
});
assert.equal(updated.id, first.id);
assert.equal(updated.createdAt, first.createdAt);
assert.equal(updated.lastOpenedAt, 2000);
assert.equal(updated.updatedAt, 3000);
assert.equal(updated.title, "はじめての読書 · edited");

clock = 4000;
const second = store.save({ title: "Another reading", text: "本を読みます。" });
assert.equal(second.id, "reading-2");
assert.deepEqual(store.list().map(item => item.id), [second.id, first.id]);
assert.ok(store.get(second.id));

assert.equal(store.remove(first.id), true);
assert.equal(store.remove(first.id), false);
assert.deepEqual(store.list().map(item => item.id), [second.id]);

const reloaded = createReadingLibraryStore(storage, { now: () => clock, createId: () => "unused" });
assert.equal(reloaded.list()[0].title, "Another reading");
assert.equal(reloaded.get(first.id), null);

const fullStorage = new MemoryStorage();
let fullSequence = 0;
const fullStore = createReadingLibraryStore(fullStorage, {
  now: () => 10,
  createId: () => "full-" + (++fullSequence),
});
for (let index = 0; index < READING_LIBRARY_LIMIT; index++) {
  fullStore.save({ title: "Reading " + index, text: "本文 " + index });
}
assert.equal(fullStore.list().length, READING_LIBRARY_LIMIT);
assert.throws(() => fullStore.save({ title: "Must not evict", text: "本文" }), /READING_LIBRARY_LIMIT_REACHED/);
assert.equal(fullStore.list().length, READING_LIBRARY_LIMIT);
const retainedId = fullStore.list()[0].id;
fullStore.save({ ...fullStore.get(retainedId), title: "Updated without eviction" });
assert.equal(fullStore.list().length, READING_LIBRARY_LIMIT);
assert.equal(fullStore.get(retainedId).title, "Updated without eviction");

const bounded = createReadingLibraryStore(new MemoryStorage(), {
  now: () => 50,
  createId: () => "bounded",
}).save({ title: "Long text", text: "語".repeat(READING_LIBRARY_TEXT_LIMIT + 50) });
assert.equal(bounded.text.length, READING_LIBRARY_TEXT_LIMIT);

const corruptStorage = new MemoryStorage();
corruptStorage.setItem(READING_LIBRARY_STORAGE_KEY, "{not-json");
const corruptStore = createReadingLibraryStore(corruptStorage);
assert.throws(() => corruptStore.list(), /READING_LIBRARY_DATA_INVALID/);

const unsupportedStorage = new MemoryStorage();
unsupportedStorage.setItem(READING_LIBRARY_STORAGE_KEY, JSON.stringify({ version: 99, entries: [] }));
assert.throws(() => createReadingLibraryStore(unsupportedStorage).list(), /READING_LIBRARY_SCHEMA_UNSUPPORTED/);

const quotaStorage = {
  getItem() { return null; },
  setItem() { throw new Error("quota exceeded"); },
};
assert.throws(
  () => createReadingLibraryStore(quotaStorage, { createId: () => "quota" }).save({ title: "Cannot save", text: "本文" }),
  /quota exceeded/
);

console.log("Saved Reading Library store contracts passed.");
