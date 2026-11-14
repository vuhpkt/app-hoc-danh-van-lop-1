import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { INDEX_PATH, PACKS } from '../src/core/audio/generatedPackManifest.ts';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the lesson form accepts pasted text without loading an image recognition engine', () => {
  const form = read('../src/components/parent/ParentLessonModal.tsx');
  const { dependencies } = JSON.parse(read('../package.json'));

  assert.match(form, /<textarea/);
  assert.doesNotMatch(form, /OCRUploader|TextProofreader/);
  assert.equal(dependencies['tesseract.js'], undefined);
});

test('reopens a saved OCR lesson longer than the text input limits', async () => {
  const { readActiveLesson, saveActiveLesson } = await import('../src/core/data/lessonStorage.ts');
  const records = new Map();
  const storage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
  };
  const oldLesson = { id: 'lesson-ocr-123', title: 'Bài mẫu '.repeat(12), text: 'Trường học.\n'.repeat(160) };
  records.set('tv1_active_lesson', JSON.stringify(oldLesson));
  assert.deepEqual(readActiveLesson(storage), oldLesson);

  saveActiveLesson({ id: 'lesson-custom-456', title: 'Bé đọc', text: 'Bé đọc.' }, storage);
  assert.equal(readActiveLesson(storage).text, 'Bé đọc.');
});

test('all 177 spelling keys use the original 28 VietSyllables packs', async () => {
  const { resolveLearningSample } = await import('../src/core/audio/AudioLibrary.ts');
  const indexBytes = read(`../public/${INDEX_PATH}`);
  assert.equal(createHash('sha256').update(indexBytes).digest('hex').slice(0, 8), INDEX_PATH.split('.')[1]);
  const index = JSON.parse(indexBytes);
  assert.equal(Object.keys(index.syllables).length, 12086);
  assert.equal(index.packs.length, 28);
  assert.equal(PACKS.length, 28);
  for (const { key } of JSON.parse(read('../raw-audio/manifest.json'))) {
    const sample = resolveLearningSample(index, key);
    assert.ok(sample, key);
    assert.strictEqual(sample.entry, index.syllables[sample.key], key);
    assert.ok(PACKS[sample.entry.p], key);
  }
  assert.equal(resolveLearningSample(index, 'van__ie'), null);
});

test('a checked-rime intermediate can borrow a sample without changing a pasted syllable', async () => {
  const { resolveLearningSample } = await import('../src/core/audio/AudioLibrary.ts');
  const index = { syllables: { hóc: 1, gi: 2, giờ: 3 } };

  assert.equal(resolveLearningSample(index, 'hoc'), null);
  assert.deepEqual(resolveLearningSample(index, 'hoc', { borrowChecked: true }), { key: 'hóc', entry: 1 });
  assert.deepEqual(resolveLearningSample(index, 'gi'), { key: 'gi', entry: 2 });
  assert.deepEqual(resolveLearningSample(index, 'gi', { component: true }), { key: 'giờ', entry: 3 });
  assert.equal(resolveLearningSample(index, 'gi', { component: true, silent: true }), null);
});

test('a newer playback replaces a pending decode, skips missing speech and only finishes once', async (t) => {
  const { LessonPlayer } = await import('../src/core/audio/LessonPlayer.ts');
  const { audioCacheService } = await import('../src/core/audio/AudioCacheService.ts');
  const { webAudioEngine } = await import('../src/core/audio/WebAudioEngine.ts');
  const { INDEX_PATH, PACKS } = await import('../src/core/audio/generatedPackManifest.ts');
  const index = read(`../public/${INDEX_PATH}`);

  let releaseDecode;
  let signalFirstDecode;
  const firstDecode = new Promise(resolve => { signalFirstDecode = resolve; });
  const delayedBuffer = new Promise(resolve => { releaseDecode = resolve; });
  const played = [];
  const finished = [];
  const highlights = [];
  const envelope = { setValueAtTime() {}, linearRampToValueAtTime() {} };
  let decodes = 0;

  t.mock.method(audioCacheService, 'getPackRecord', async (_version, id) => {
    const pack = PACKS.find(item => item.id === id);
    const bytes = readFileSync(new URL(`../public/${pack.url}`, import.meta.url));
    return { data: new Uint8Array(bytes).buffer, sha256: pack.sha256 };
  });
  t.mock.method(webAudioEngine, 'getAudioContext', () => ({
    currentTime: 0,
    destination: {},
    decodeAudioData() {
      decodes += 1;
      if (decodes === 1) {
        signalFirstDecode();
        return delayedBuffer;
      }
      return Promise.resolve({ duration: 0.3, id: 'second' });
    },
    createGain: () => ({ gain: envelope, connect() {}, disconnect() {} }),
    createBufferSource: () => ({
      connect(node) { return node; },
      disconnect() {},
      start() {
        played.push(this.buffer.id);
        queueMicrotask(() => this.onended?.());
      },
    }),
  }));
  t.mock.method(globalThis, 'fetch', async () => new Response(index));
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { baseURI: 'https://example.test/app/' },
  });
  t.after(() => { LessonPlayer.stop(); delete globalThis.document; });

  LessonPlayer.playSample('trường', 1, undefined, () => finished.push('first'));
  await firstDecode;
  await new Promise(resolve => {
    LessonPlayer.playLesson([{ text: 'zzzz' }, { text: 'học' }], false, 1,
      (_word, _step, label) => highlights.push(label),
      () => { finished.push('second'); resolve(); },
    );
    releaseDecode({ duration: 0.3, id: 'first' });
  });

  assert.deepEqual(played, ['second']);
  assert.deepEqual(highlights, ['zzzz', 'học']);
  assert.deepEqual(finished, ['second']);
});
