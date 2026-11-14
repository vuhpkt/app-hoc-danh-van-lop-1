import { INDEX_PATH } from '../src/core/audio/generatedPackManifest.ts';
import { resolveLearningSample } from '../src/core/audio/AudioLibrary.ts';
import { LessonPlayer } from '../src/core/audio/LessonPlayer.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync } from 'node:child_process';
import { parseVietnamesePhonics } from '../src/core/parser/vietnamesePhonics.ts';
import { resolveSyllableEntry } from '../src/core/audio/vietnameseToneNormalize.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

test('Phonics Parser - Checked Syllables (p, t, c, ch) & Pedagogical Rules', async (t) => {
  await t.test('1. Checked syllables with THANH NẶNG must decompose 5 steps with unaccented rime and base word', () => {
    // giặt -> gi - ăt - giăt - nặng - giặt
    const giat = parseVietnamesePhonics('giặt');
    assert.deepEqual(giat.spellingFormula, ['gi', 'ăt', 'giăt', 'nặng', 'giặt']);
    assert.equal(giat.spellingFormulaText, 'gi - ăt - giăt - nặng - giặt');

    // học -> h - oc - hoc - nặng - học
    const hoc = parseVietnamesePhonics('học');
    assert.deepEqual(hoc.spellingFormula, ['h', 'oc', 'hoc', 'nặng', 'học']);

    // vịt -> v - it - vit - nặng - vịt
    const vit = parseVietnamesePhonics('vịt');
    assert.deepEqual(vit.spellingFormula, ['v', 'it', 'vit', 'nặng', 'vịt']);

    // mặt -> m - ăt - măt - nặng - mặt
    const mat = parseVietnamesePhonics('mặt');
    assert.deepEqual(mat.spellingFormula, ['m', 'ăt', 'măt', 'nặng', 'mặt']);

    // quạt -> qu - at - quat - nặng - quạt
    const quat = parseVietnamesePhonics('quạt');
    assert.deepEqual(quat.spellingFormula, ['qu', 'at', 'quat', 'nặng', 'quạt']);

    // chuột -> ch - uôt - chuôt - nặng - chuột
    const chuot = parseVietnamesePhonics('chuột');
    assert.deepEqual(chuot.spellingFormula, ['ch', 'uôt', 'chuôt', 'nặng', 'chuột']);
  });

  await t.test('2. Checked syllables with THANH SẮC must decompose 5 steps with unaccented rime and base word', () => {
    // bắt -> b - ăt - băt - sắc - bắt
    const bat = parseVietnamesePhonics('bắt');
    assert.deepEqual(bat.spellingFormula, ['b', 'ăt', 'băt', 'sắc', 'bắt']);
    assert.equal(bat.spellingFormulaText, 'b - ăt - băt - sắc - bắt');

    // hát -> h - at - hat - sắc - hát
    const hat = parseVietnamesePhonics('hát');
    assert.deepEqual(hat.spellingFormula, ['h', 'at', 'hat', 'sắc', 'hát']);

    // sách -> s - ach - sach - sắc - sách
    const sach = parseVietnamesePhonics('sách');
    assert.deepEqual(sach.spellingFormula, ['s', 'ach', 'sach', 'sắc', 'sách']);

    // chích -> ch - ich - chich - sắc - chích
    const chich = parseVietnamesePhonics('chích');
    assert.deepEqual(chich.spellingFormula, ['ch', 'ich', 'chich', 'sắc', 'chích']);

    // quốc -> qu - ôc - quôc - sắc - quốc
    const quoc = parseVietnamesePhonics('quốc');
    assert.deepEqual(quoc.spellingFormula, ['qu', 'ôc', 'quôc', 'sắc', 'quốc']);
  });

  await t.test('3. Checked syllables without initial consonant with tone marks', () => {
    // ít (sắc) -> it - sắc - ít
    const it = parseVietnamesePhonics('ít');
    assert.deepEqual(it.spellingFormula, ['it', 'sắc', 'ít']);

    // ịt (nặng) -> it - nặng - ịt
    const itNang = parseVietnamesePhonics('ịt');
    assert.deepEqual(itNang.spellingFormula, ['it', 'nặng', 'ịt']);

    // áp (sắc) -> ap - sắc - áp
    const ap = parseVietnamesePhonics('áp');
    assert.deepEqual(ap.spellingFormula, ['ap', 'sắc', 'áp']);

    // ạc (nặng) -> ac - nặng - ạc
    const acNang = parseVietnamesePhonics('ạc');
    assert.deepEqual(acNang.spellingFormula, ['ac', 'nặng', 'ạc']);
  });

  await t.test('4. Open and nasal syllables must follow standard rules', () => {
    // trường -> tr - ương - trương - huyền - trường
    const truong = parseVietnamesePhonics('trường');
    assert.deepEqual(truong.spellingFormula, ['tr', 'ương', 'trương', 'huyền', 'trường']);

    // chim -> ch - im - chim
    const chim = parseVietnamesePhonics('chim');
    assert.deepEqual(chim.spellingFormula, ['ch', 'im', 'chim']);

    // khuỷu -> kh - uyu - khuyu - hỏi - khuỷu
    const khuyu = parseVietnamesePhonics('khuỷu');
    assert.deepEqual(khuyu.spellingFormula, ['kh', 'uyu', 'khuyu', 'hỏi', 'khuỷu']);
  });
});

test('Dataset Audit - Zero Garbage Words in Manifest & Audio Catalog', async (t) => {
  await t.test('1. Manifest must NOT contain non-words or unaccented checked syllables', () => {
    const manifestPath = path.join(rootDir, 'raw-audio', 'manifest.json');
    assert.ok(fs.existsSync(manifestPath), 'manifest.json must exist');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

    // Check for garbage keys
    const giatNgang = manifest.find((item) => item.key === 'tu__giat_ngang');
    assert.equal(giatNgang, undefined, 'tu__giat_ngang (giăt) must be completely removed');

    // Forbidden unaccented checked rimes (non-words without tone marks)
    const FORBIDDEN_NON_WORDS = new Set(['giăt', 'ăt', 'ăc', 'âc', 'ăp', 'âp', 'oăt', 'oăc']);

    for (const item of manifest) {
      assert.ok(
        !FORBIDDEN_NON_WORDS.has(item.text),
        `Found forbidden non-word in manifest: key="${item.key}", text="${item.text}"`
      );
    }
  });

  await t.test('2. All checked rimes in manifest must carry acute (sắc) mark for proper TTS', () => {
    const manifestPath = path.join(rootDir, 'raw-audio', 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    const manifestMap = new Map(manifest.map((item) => [item.key, item.text]));

    assert.equal(manifestMap.get('van__a_breve_t'), 'ắt', 'van__a_breve_t must be ắt');
    assert.equal(manifestMap.get('van__a_hat_t'), 'ất', 'van__a_hat_t must be ất');
    assert.equal(manifestMap.get('van__a_breve_c'), 'ắc', 'van__a_breve_c must be ắc');
    assert.equal(manifestMap.get('van__a_hat_c'), 'ấc', 'van__a_hat_c must be ấc');
    assert.equal(manifestMap.get('van__a_breve_p'), 'ắp', 'van__a_breve_p must be ắp');
    assert.equal(manifestMap.get('van__a_hat_p'), 'ấp', 'van__a_hat_p must be ấp');
    assert.equal(manifestMap.get('van__oat_breve'), 'oắt', 'van__oat_breve must be oắt');
    assert.equal(manifestMap.get('van__oac_breve'), 'oắc', 'van__oac_breve must be oắc');
    assert.equal(manifestMap.get('van__ach'), 'ách', 'van__ach must be ách');
    assert.equal(manifestMap.get('van__ich'), 'ích', 'van__ich must be ích');
    assert.equal(manifestMap.get('van__uc'), 'úc', 'van__uc must be úc');
  });
});

test('VietSyllables covers the phonics sequences and four textbook lessons', async (t) => {
  const syllablesIndex = JSON.parse(fs.readFileSync(path.join(rootDir, 'public', INDEX_PATH), 'utf-8'));

  const TEST_WORDS = [
    'giặt', 'học', 'vịt', 'mặt', 'quạt', 'chuột',
    'bắt', 'hát', 'sách', 'chích', 'quốc',
    'trường', 'chim', 'hoa', 'mẹ', 'bé', 'bạn',
    'khuỷu', 'ít', 'ịt', 'áp', 'ạc',
  ];

  await t.test('1. Core formula steps resolve according to their role', () => {
    for (const word of TEST_WORDS) {
      const steps = LessonPlayer.stepsForWord(parseVietnamesePhonics(word));
      for (const step of steps) {
        const sample = resolveLearningSample(syllablesIndex, step.label, step.options);
        if (!step.options?.silent && !step.options?.borrowChecked) {
          assert.ok(sample, `Missing "${step.label}" in "${word}"`);
        }
      }
    }
  });

  await t.test('2. 100% of words in all 4 Grade 1 sample poems resolve in 44.1kHz syllables-index for Fluent Karaoke', () => {
    assert.ok(resolveSyllableEntry('em', syllablesIndex.syllables), "Từ 'em' phải có trong syllables-index");
    assert.ok(resolveSyllableEntry('lo', syllablesIndex.syllables), "Từ 'lo' phải có trong syllables-index");

    const SAMPLE_POEMS_TEXTS = [
      'Trường học của em khang trang. Tiếng chim hót líu lo trên cành cây. Bé học bài vui vẻ.',
      'Ve vẻ vè ve. Cái vè chim chích. Bắt sâu đầu cành. Giúp ích cho cây.',
      'Bé ngoan bé học chăm chỉ. Cô giáo khen bé hoa điểm mười.',
      'Bé giặt khăn sạch. Chú vịt bơi nhanh. Bé gập khuỷu tay. Bắt con cá nhỏ.',
    ];

    for (const poem of SAMPLE_POEMS_TEXTS) {
      const words = poem.split(/\s+/).map((w) => w.replace(/[,.!?:;]/g, '').trim()).filter(Boolean);
      for (const word of words) {
        const hit = resolveSyllableEntry(word, syllablesIndex.syllables);
        assert.ok(hit, `Poem word "${word}" must resolve in syllables-index`);
      }
    }
  });
});

test('Spelling samples decode directly from the active packs', async (t) => {
  const index = JSON.parse(fs.readFileSync(path.join(rootDir, 'public', INDEX_PATH), 'utf8'));
  const samples = [
    ['am_dau__tr', 'trờ'], ['van__uong_horn', 'ương'], ['thanh__huyen', 'huyền'],
    ['van__oc', 'óc'], ['van__ich', 'ích'], ['van__em', 'em'],
  ];
  for (const [key, syllable] of samples) {
    await t.test(syllable, () => {
      const { key: resolved, entry: { p, o, l } } = resolveLearningSample(index, key);
      assert.equal(resolved, syllable);
      const pack = fs.readFileSync(path.join(rootDir, 'public', index.packs[p].url));
      const decoded = execFileSync(ffmpegPath, ['-v', 'error', '-f', 'mp3', '-i', 'pipe:0', '-ar', '24000', '-ac', '1', '-f', 's16le', 'pipe:1'], {
        input: pack.subarray(o, o + l),
      });
      let first = -1;
      let last = -1;
      let peak = 0;
      for (let i = 0; i < decoded.length; i += 2) {
        const amplitude = Math.abs(decoded.readInt16LE(i)) / 32768;
        peak = Math.max(peak, amplitude);
        if (amplitude >= 0.008) {
          if (first < 0) first = i;
          last = i;
        }
      }
      assert.ok((last - first) / 48000 >= 0.08, 'Clip must contain audible speech');
      assert.ok(peak >= 0.15 && peak < 1, `Unexpected peak: ${peak.toFixed(3)}`);
    });
  }
});
