import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LessonPlayer } from '../src/core/audio/LessonPlayer.ts';
import { tokenizeVietnameseText } from '../src/core/parser/vietnamesePhonics.ts';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Kid Learning Screen & Audio Timing Sync', async (t) => {
  await t.test('1. Inter-word gap calculation respects 0.8x standard and punctuation pauses', () => {
    // Standard speed 0.8x
    const normalGap08 = LessonPlayer.calculateInterWordGap(0.8);
    assert.strictEqual(normalGap08, 310, 'Normal gap at 0.8x speed should be 310ms');

    // Slow speed 0.6x
    const normalGap06 = LessonPlayer.calculateInterWordGap(0.6);
    assert.strictEqual(normalGap06, 460, 'Normal gap at 0.6x speed should be 460ms');

    // Comma pause (+150ms)
    const commaGap = LessonPlayer.calculateInterWordGap(0.8, ',');
    assert.strictEqual(commaGap, 460, 'Comma pause should add 150ms gap (310 + 150 = 460ms)');

    // Period / exclamation / question pause (+320ms)
    const periodGap = LessonPlayer.calculateInterWordGap(0.8, '.');
    assert.strictEqual(periodGap, 630, 'Period pause should add 320ms gap (310 + 320 = 630ms)');

    // Newline pause in poems (+320ms)
    const newlineGap = LessonPlayer.calculateInterWordGap(0.8, '\n');
    assert.strictEqual(newlineGap, 630, 'Newline poem break should add 320ms gap (310 + 320 = 630ms)');
  });

  await t.test('2. Syllable tokens mapping maintains exact index alignment with poem newlines', () => {
    const poem = 'Ve vẻ vè ve\nCái vè chim chích\nBắt sâu đầu cành\nGiúp ích cho cây.';
    const tokens = tokenizeVietnameseText(poem);

    const syllablesOnly = tokens.filter((t) => t.type === 'syllable');
    assert.strictEqual(syllablesOnly.length, 16, 'Poem has 16 syllables');

    // Ensure first syllable of second line has index 4
    assert.strictEqual(syllablesOnly[4].text, 'Cái');

    // Check sentence words packaging preserves punctuation context
    const packagedWords = LessonPlayer.packageTokensForPlayback(tokens);
    assert.strictEqual(packagedWords.length, 16);
    assert.strictEqual(packagedWords[3].text, 've');
    assert.strictEqual(packagedWords[3].punctuationAfter, '\n');
    assert.strictEqual(packagedWords[7].text, 'chích');
    assert.strictEqual(packagedWords[7].punctuationAfter, '\n');
    assert.strictEqual(packagedWords[15].text, 'cây');
    assert.strictEqual(packagedWords[15].punctuationAfter, '.');
  });

  await t.test('3. Grade 1 textbook lessons extraction and sync readiness', () => {
    const lesson1Text = 'Trường học của em khang trang. Tiếng chim hót líu lo trên cành cây. Bé học bài vui vẻ.';
    const words = LessonPlayer.packageTokensForPlayback(tokenizeVietnameseText(lesson1Text));
    assert.ok(words.length >= 16);
    // Khang trang period after
    const trangWord = words.find((w) => w.text.toLowerCase() === 'trang');
    assert.ok(trangWord, 'trang should exist');
    assert.strictEqual(trangWord.punctuationAfter, '.');
  });

  await t.test('4. LessonPlayer.resolveNextResumeIndex advances to next word and wraps around at end of lesson', () => {
    assert.strictEqual(LessonPlayer.resolveNextResumeIndex(0, 5), 1);
    assert.strictEqual(LessonPlayer.resolveNextResumeIndex(2, 5), 3);
    assert.strictEqual(LessonPlayer.resolveNextResumeIndex(4, 5), 0);
    assert.strictEqual(LessonPlayer.resolveNextResumeIndex(-1, 5), 0);
    assert.strictEqual(LessonPlayer.resolveNextResumeIndex(0, 0), 0);
  });

  await t.test('5. LessonPlayer.playLesson supports startIndex to resume from a specific word while preserving original word indices in onStep', async (t2) => {
    const { audioCacheService } = await import('../src/core/audio/AudioCacheService.ts');
    const { webAudioEngine } = await import('../src/core/audio/WebAudioEngine.ts');
    const { INDEX_PATH, PACKS } = await import('../src/core/audio/generatedPackManifest.ts');
    const index = fs.readFileSync(path.join(rootDir, 'public', INDEX_PATH), 'utf-8');
    const envelope = { setValueAtTime() {}, linearRampToValueAtTime() {} };
    const stepWords = [];
    const stepLabels = [];

    t2.mock.method(audioCacheService, 'getPackRecord', async (_version, id) => {
      const pack = PACKS.find((item) => item.id === id);
      const bytes = fs.readFileSync(path.join(rootDir, 'public', pack.url));
      return { data: new Uint8Array(bytes).buffer, sha256: pack.sha256 };
    });
    t2.mock.method(webAudioEngine, 'getAudioContext', () => ({
      currentTime: 0,
      destination: {},
      decodeAudioData: async () => ({ duration: 0.05 }),
      createGain: () => ({ gain: envelope, connect() {}, disconnect() {} }),
      createBufferSource: () => ({
        connect(node) { return node; },
        disconnect() {},
        start() { queueMicrotask(() => this.onended?.()); },
      }),
    }));
    t2.mock.method(globalThis, 'fetch', async () => new Response(index));
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { baseURI: 'https://example.test/app/' },
    });
    t2.after(() => {
      LessonPlayer.stop();
      delete globalThis.document;
    });

    await new Promise((resolve) => {
      LessonPlayer.playLesson(
        [{ text: 'trường' }, { text: 'học' }, { text: 'của' }, { text: 'em' }],
        false,
        1,
        (wordIdx, _stepIdx, label) => {
          stepWords.push(wordIdx);
          stepLabels.push(label);
        },
        resolve,
        undefined,
        2,
      );
    });

    assert.deepEqual(stepWords, [2, 3]);
    assert.deepEqual(stepLabels, ['của', 'em']);
  });

  await t.test('6. KidLearningPage tracks resumeWordIdx across token clicks, pause, mode switch, and reset', () => {
    const pageCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'KidLearningPage.tsx'), 'utf-8');
    assert.match(pageCode, /resumeWordIdx/);
    assert.match(pageCode, /LessonPlayer\.resolveNextResumeIndex/);
    assert.match(pageCode, /startIdx/);
    assert.match(pageCode, /onReset=\{handleResetToStart\}/);
  });

  await t.test('7. Fluent mode plays sample and keeps position on single-click, opening PhonicsBadgeModal only on double-click', () => {
    const bubbleCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'kid', 'WordBubble.tsx'), 'utf-8');
    const boardCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'kid', 'KidReaderBoard.tsx'), 'utf-8');
    const pageCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'KidLearningPage.tsx'), 'utf-8');

    assert.match(bubbleCode, /onDoubleClick=\{\(\)\s*=>\s*onDoubleClick\?\.\(token\)\}/);
    assert.match(bubbleCode, /prev\.onDoubleClick\s*===\s*next\.onDoubleClick/);
    assert.match(boardCode, /onDoubleClick=\{onTokenDoubleClick\}/);
    assert.match(pageCode, /if\s*\(readingMode\s*===\s*'fluent'\)\s*\{[\s\S]*?setSelectedToken\(null\)[\s\S]*?LessonPlayer\.playSample/);
    assert.match(pageCode, /handleTokenDoubleClick[\s\S]*?readingMode\s*!==\s*'fluent'[\s\S]*?setSelectedToken\(token\)/);
  });
});
