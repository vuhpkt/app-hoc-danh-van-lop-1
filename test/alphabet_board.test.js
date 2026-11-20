import { INDEX_PATH } from '../src/core/audio/generatedPackManifest.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ALPHABET_LETTERS,
  COMPOUND_CONSONANTS,
  RIME_CATEGORIES,
  blendSoundWithPhonics
} from '../src/core/data/vietnameseAlphabet.ts';
import { PENDING_COMPONENT_KEYS } from '../src/core/audio/pendingKeys.ts';
import { COMPONENT_SYLLABLES } from '../src/core/audio/componentSyllables.ts';
import { resolveSyllableEntry } from '../src/core/audio/vietnameseToneNormalize.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');
const mapPath = path.join(rootDir, 'public', INDEX_PATH);
const pendingPath = path.join(rootDir, 'raw-audio', 'pending-rimes.json');

test('Vietnamese Alphabet & Phonics Lab Data Integrity (TDD)', async (t) => {
  const syllablesIndex = JSON.parse(fs.readFileSync(mapPath, 'utf-8'));
  const audioMap = Object.fromEntries(Object.entries(COMPONENT_SYLLABLES).map(([key, syllable]) => [key, resolveSyllableEntry(syllable, syllablesIndex.syllables)?.entry]));
  const pendingKeys = new Set(JSON.parse(fs.readFileSync(pendingPath, 'utf-8')).map(p => p.key));

  await t.test('1. ALPHABET_LETTERS chứa đúng 29 chữ cái tiếng Việt chuẩn', () => {
    assert.equal(ALPHABET_LETTERS.length, 29, `Phải có đúng 29 chữ cái, thực tế có ${ALPHABET_LETTERS.length}`);
    
    // 29 chữ cái tiếng Việt chuẩn
    const expectedLetters = [
      'a', 'ă', 'â', 'b', 'c', 'd', 'đ', 'e', 'ê', 'g',
      'h', 'i', 'k', 'l', 'm', 'n', 'o', 'ô', 'ơ', 'p',
      'q', 'r', 's', 't', 'u', 'ư', 'v', 'x', 'y'
    ];
    for (const exp of expectedLetters) {
      assert.ok(
        ALPHABET_LETTERS.some(l => l.letter === exp),
        `Bảng chữ cái phải chứa chữ "${exp}"`
      );
    }
  });

  await t.test('2. 100% 29 chữ cái đều có sampleKey hợp lệ và phát âm theo Âm', () => {
    for (const letter of ALPHABET_LETTERS) {
      assert.ok(letter.uppercase, `Chữ cái ${letter.uppercase} phải có uppercase`);
      assert.ok(letter.lowercase, `Chữ cái ${letter.uppercase} phải có lowercase`);
      assert.ok(letter.soundLabel, `Chữ cái ${letter.uppercase} phải có soundLabel`);
      assert.ok(letter.sampleKey, `Chữ cái ${letter.uppercase} phải có sampleKey`);

      // Kiểm tra sampleKey tồn tại trong chỉ mục kho âm
      const seg = audioMap[letter.sampleKey];
      assert.ok(seg, `Sprite key ${letter.sampleKey} của chữ ${letter.uppercase} phải tồn tại trong chỉ mục kho âm`);

      // Quy chuẩn phát âm theo Âm:
      if (letter.type === 'consonant') {
        assert.ok(letter.sampleKey.startsWith('am_dau__'), `Phụ âm ${letter.uppercase} phải trỏ vào am_dau__* để phát âm bờ, cờ, dờ... (thực tế: ${letter.sampleKey})`);
        assert.ok(letter.soundLabel.endsWith('ờ') || letter.soundLabel === 'quờ' || letter.soundLabel === 'ca', `Nhãn âm của phụ âm ${letter.uppercase} phải là âm ("bờ", "cờ"...) hoặc tên chữ "ca", thực tế: ${letter.soundLabel}`);
      } else {
        assert.ok(letter.sampleKey.startsWith('van__'), `Nguyên âm ${letter.uppercase} phải trỏ vào van__* (thực tế: ${letter.sampleKey})`);
      }
    }
  });

  await t.test('3. COMPOUND_CONSONANTS chứa đúng 11 phụ âm ghép chuẩn SGK kèm âm học chuẩn', () => {
    assert.equal(COMPOUND_CONSONANTS.length, 11, `Phải có đúng 11 phụ âm ghép, thực tế có ${COMPOUND_CONSONANTS.length}`);
    const expectedCompounds = ['ch', 'gh', 'gi', 'kh', 'nh', 'ng', 'ngh', 'ph', 'qu', 'th', 'tr'];
    
    for (const comp of COMPOUND_CONSONANTS) {
      assert.ok(expectedCompounds.includes(comp.consonant), `Phụ âm ghép ${comp.consonant} không nằm trong danh sách SGK chuẩn`);
      assert.ok(comp.soundLabel, `Phụ âm ghép ${comp.consonant} phải có soundLabel`);
      assert.ok(comp.sampleKey, `Phụ âm ghép ${comp.consonant} phải có sampleKey`);
      assert.ok(comp.sampleKey.startsWith('am_dau__'), `Phụ âm ghép ${comp.consonant} phải dùng am_dau__*`);
      
      const seg = audioMap[comp.sampleKey];
      assert.ok(seg, `Sprite key ${comp.sampleKey} của phụ âm ghép ${comp.consonant} phải tồn tại trong chỉ mục kho âm`);
    }

    // Kiểm tra đặc biệt: "gh" và "g" cùng phát âm là "gờ", "ngh" và "ng" cùng phát âm là "ngờ"
    const ghComp = COMPOUND_CONSONANTS.find(c => c.consonant === 'gh');
    assert.ok(ghComp, 'Phải có âm ghép "gh"');
    assert.equal(ghComp.soundLabel, 'gờ', 'Âm ghép "gh" phải phát âm là "gờ"');

    const nghComp = COMPOUND_CONSONANTS.find(c => c.consonant === 'ngh');
    assert.ok(nghComp, 'Phải có âm ghép "ngh"');
    assert.equal(nghComp.soundLabel, 'ngờ', 'Âm ghép "ngh" phải phát âm là "ngờ"');
  });

  await t.test('4. RIME_CATEGORIES chia theo 4 họ vần và 100% vần trỏ vào chỉ mục kho âm hoặc pending-rimes.json', () => {
    assert.equal(RIME_CATEGORIES.length, 4, `Phải có đúng 4 nhóm vần, thực tế: ${RIME_CATEGORIES.length}`);

    let totalRimes = 0;
    for (const group of RIME_CATEGORIES) {
      assert.ok(group.id, 'Nhóm vần phải có id');
      assert.ok(group.name, 'Nhóm vần phải có name');
      assert.ok(Array.isArray(group.rimes), `Nhóm vần ${group.name} phải chứa mảng rimes`);
      assert.ok(group.rimes.length > 0, `Nhóm vần ${group.name} không được rỗng`);

      for (const rimeItem of group.rimes) {
        totalRimes++;
        assert.ok(rimeItem.rime, 'Mục vần phải có rime');
        assert.ok(rimeItem.sampleKey, `Vần ${rimeItem.rime} phải có sampleKey`);
        if (PENDING_COMPONENT_KEYS.has(rimeItem.sampleKey)) {
          assert.ok(pendingKeys.has(rimeItem.sampleKey), `Vần pending ${rimeItem.sampleKey} phải được ghi nhận trong pending-rimes.json`);
          assert.equal(audioMap[rimeItem.sampleKey], undefined, `Vần pending ${rimeItem.sampleKey} không được có trong chỉ mục kho âm`);
        } else {
          assert.ok(audioMap[rimeItem.sampleKey], `Sprite key ${rimeItem.sampleKey} của vần ${rimeItem.rime} phải tồn tại trong chỉ mục kho âm`);
        }

        // Kiểm tra công thức đánh vần bóc tách (spellingSteps)
        assert.ok(Array.isArray(rimeItem.spellingSteps), `Vần ${rimeItem.rime} phải có spellingSteps dạng mảng`);
        assert.ok(rimeItem.spellingSteps.length >= 1, `Vần ${rimeItem.rime} spellingSteps phải có ít nhất 1 bước`);

        for (const stepKey of rimeItem.spellingSteps) {
          if (PENDING_COMPONENT_KEYS.has(stepKey)) {
            assert.ok(pendingKeys.has(stepKey), `Bước ghép pending ${stepKey} phải được ghi nhận trong pending-rimes.json`);
          } else {
            assert.ok(audioMap[stepKey], `Bước ghép ${stepKey} trong công thức của vần ${rimeItem.rime} phải tồn tại trong chỉ mục kho âm`);
          }
        }
      }
    }
    assert.ok(totalRimes >= 100, `Tổng số vần hỗ trợ phải >= 100 vần (thực tế: ${totalRimes})`);
  });

  await t.test('5. Khay Ghép Vần (Sound Blending): blendSoundWithPhonics tra thành phần và tiếng ghép trong một chỉ mục', () => {
    // Thử ghép "b" + "an" -> "ban"
    const blend1 = blendSoundWithPhonics('b', 'an');
    assert.ok(blend1, 'Phải tạo được kết quả ghép vần');
    assert.equal(blend1.blendedWord, 'ban');
    assert.ok(audioMap[blend1.audioSteps[0]], 'Âm đầu am_dau__b phải có trong chỉ mục kho âm');
    assert.ok(audioMap[blend1.audioSteps[1]], 'Vần van__an phải có trong chỉ mục kho âm');
    assert.ok(resolveSyllableEntry(blend1.blendedWord, syllablesIndex.syllables), 'Tiếng ghép "ban" phải có trong 44.1kHz packs');

    // Thử ghép "c" + "a" -> "ca"
    const blend2 = blendSoundWithPhonics('c', 'a');
    assert.equal(blend2.blendedWord, 'ca');
    assert.ok(audioMap[blend2.audioSteps[0]], 'Âm đầu am_dau__c phải có trong chỉ mục kho âm');
    assert.ok(audioMap[blend2.audioSteps[1]], 'Vần van__a phải có trong chỉ mục kho âm');
    assert.ok(resolveSyllableEntry(blend2.blendedWord, syllablesIndex.syllables), 'Tiếng ghép "ca" phải có trong 44.1kHz packs');

    // Thử ghép trường hợp dùng tiếng ghép thô (cang)
    const blendUnknown = blendSoundWithPhonics('c', 'ang');
    assert.equal(blendUnknown.blendedWord, 'cang');
    assert.deepEqual(blendUnknown.audioSteps, ['am_dau__c', 'van__ang', 'cang']);
    assert.ok(resolveSyllableEntry('cang', syllablesIndex.syllables), 'Tiếng ghép "cang" phải có trong 44.1kHz packs');
  });

  await t.test('6. Kiểm tra các bộ ghép âm mẫu (Presets) giải quyết 100% thành phần và tiếng ghép', () => {
    const samples = [
      { c: 'b', r: 'an' },
      { c: 'c', r: 'a' },
      { c: 'v', r: 'ui' },
      { c: 'm', r: 'e' },
      { c: 'ch', r: 'im' },
      { c: 'tr', r: 'ang' },
      { c: 'kh', r: 'ang' },
      { c: 'l', r: 'o' }
    ];

    for (const sample of samples) {
      const res = blendSoundWithPhonics(sample.c, sample.r);
      assert.ok(res.blendedWord, `Phải tạo được từ ghép cho ${sample.c} + ${sample.r}`);
      assert.ok(audioMap[res.audioSteps[0]], `Âm đầu "${res.audioSteps[0]}" phải có trong chỉ mục kho âm`);
      assert.ok(audioMap[res.audioSteps[1]], `Vần "${res.audioSteps[1]}" phải có trong chỉ mục kho âm`);
      assert.ok(resolveSyllableEntry(res.blendedWord, syllablesIndex.syllables), `Tiếng ghép "${res.blendedWord}" phải có trong 44.1kHz packs`);
    }
  });

  await t.test('7. Tính độc lập giữa 17 phụ âm đơn và 11 phụ âm ghép', () => {
    const singleSet = new Set(ALPHABET_LETTERS.filter(l => l.type === 'consonant').map(l => l.letter));
    assert.equal(singleSet.size, 17, 'Phải có đúng 17 phụ âm đơn duy nhất');

    for (const comp of COMPOUND_CONSONANTS) {
      assert.ok(comp.consonant.length >= 2, `Phụ âm ghép ${comp.consonant} phải có độ dài >= 2`);
      assert.ok(!singleSet.has(comp.consonant), `Phụ âm ghép ${comp.consonant} không được trùng với phụ âm đơn`);
    }
  });

  await t.test('8. UI Contract: Không hiển thị badge "Nguyên âm/Phụ âm" và không có phiên âm gạch chéo /{soundLabel}/', () => {
    const letterCardCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'alphabet', 'LetterCard.tsx'), 'utf-8');
    assert.ok(!letterCardCode.includes("'Nguyên âm'"), 'LetterCard không được chứa chữ Nguyên âm');
    assert.ok(!letterCardCode.includes("'Phụ âm'"), 'LetterCard không được chứa chữ Phụ âm');
    assert.ok(!letterCardCode.includes('/{letter.soundLabel}/'), 'LetterCard không được chứa phiên âm gạch chéo /{letter.soundLabel}/');

    const pageCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'AlphabetLearningPage.tsx'), 'utf-8');
    assert.ok(!pageCode.includes("'vowel'"), 'AlphabetLearningPage không được chứa filter vowel');
    assert.ok(!pageCode.includes("'consonant'"), 'AlphabetLearningPage không được chứa filter consonant');
    assert.ok(!pageCode.includes('/{comp.soundLabel}/'), 'AlphabetLearningPage không được chứa phiên âm /{comp.soundLabel}/');

    const rimeCardCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'alphabet', 'RimeCard.tsx'), 'utf-8');
    assert.ok(rimeCardCode.includes('PENDING_COMPONENT_KEYS'), 'RimeCard phải kiểm tra PENDING_COMPONENT_KEYS');
    assert.ok(rimeCardCode.includes('Chờ bổ sung âm thanh'), 'RimeCard phải hiển thị nhãn "Chờ bổ sung âm thanh" cho vần pending');

    const trayCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'alphabet', 'SoundBlendingTray.tsx'), 'utf-8');
    assert.ok(trayCode.includes('PENDING_COMPONENT_KEYS'), 'SoundBlendingTray phải kiểm tra PENDING_COMPONENT_KEYS');
    assert.ok(trayCode.includes('Chờ bổ sung âm thanh'), 'SoundBlendingTray phải hiển thị cảnh báo "Chờ bổ sung âm thanh"');
  });

  await t.test('9. Chữ "k" phát âm chuẩn "ca" (tên chữ cái ca), không đọc là "câu" hay "cờ"', () => {
    const kLetter = ALPHABET_LETTERS.find(l => l.letter === 'k');
    assert.ok(kLetter, 'Phải có chữ "k" trong ALPHABET_LETTERS');
    assert.equal(kLetter.soundLabel, 'ca', 'Chữ "k" phải có soundLabel là "ca"');
    
    const kSeg = audioMap[kLetter.sampleKey];
    assert.ok(kSeg, 'Sprite key của "k" phải tồn tại trong chỉ mục');

    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'raw-audio', 'manifest.json'), 'utf-8'));
    const kManifest = manifest.find(m => m.key === 'am_dau__k');
    assert.ok(kManifest, 'am_dau__k phải có trong manifest.json');
    assert.equal(kManifest.text, 'ca', 'am_dau__k text trong manifest phải là "ca"');
  });

  await t.test('10. Nguyên âm "o" và "ô" phải hoàn toàn phân biệt, không bị trùng lặp âm thanh', () => {
    const oLetter = ALPHABET_LETTERS.find(l => l.letter === 'o');
    const oHatLetter = ALPHABET_LETTERS.find(l => l.letter === 'ô');
    assert.ok(oLetter && oHatLetter, 'Phải có cả chữ "o" và "ô"');

    const oSeg = audioMap[oLetter.sampleKey];
    const oHatSeg = audioMap[oHatLetter.sampleKey];
    assert.ok(oSeg && oHatSeg, 'Cả "o" và "ô" đều phải có toạ độ trong chỉ mục');

    const readSample = ({ p, o, l }) => {
      const bytes = fs.readFileSync(path.join(rootDir, 'public', syllablesIndex.packs[p].url));
      return bytes.subarray(o, o + l);
    };
    assert.notDeepEqual(readSample(oSeg), readSample(oHatSeg), 'Hai mẫu trong kho cần có dữ liệu khác nhau');
  });

  await t.test('11. blendSoundWithPhonics phải luôn có đủ 3 bước âm thanh [âm đầu, vần, tiếng ghép]', () => {
    const blendBa = blendSoundWithPhonics('b', 'a');
    assert.equal(blendBa.blendedWord, 'ba');
    assert.equal(blendBa.audioSteps.length, 3, 'Phải có đủ 3 bước: âm đầu, vần, và tiếng ghép');
    assert.deepEqual(blendBa.audioSteps, ['am_dau__b', 'van__a', 'ba']);

    const blendCa = blendSoundWithPhonics('c', 'a');
    assert.equal(blendCa.blendedWord, 'ca');
    assert.equal(blendCa.audioSteps.length, 3);
    assert.deepEqual(blendCa.audioSteps, ['am_dau__c', 'van__a', 'ca']);
  });

  await t.test('12. UI Integration: AlphabetLearningPage nối tab Bảng Vần (RimeCard) với RIME_CATEGORIES và dọn dừng khi đổi tab', () => {
    const pageCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'AlphabetLearningPage.tsx'), 'utf-8');
    assert.match(pageCode, /import\s*\{[^}]*RIME_CATEGORIES[^}]*\}\s*from/);
    assert.match(pageCode, /import\s*\{[^}]*RimeCard[^}]*\}\s*from/);
    assert.ok(pageCode.includes("'rimes'"), "AlphabetLearningPage phải hỗ trợ tab 'rimes'");
    assert.ok(pageCode.includes('<RimeCard'), 'AlphabetLearningPage phải render component RimeCard');
    assert.ok(pageCode.includes('LessonPlayer.stop()'), 'AlphabetLearningPage phải dừng phát khi đổi tab');

    const rimeCardCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'alphabet', 'RimeCard.tsx'), 'utf-8');
    assert.ok(rimeCardCode.includes('min-h-[48px]'), 'Nút Ghép trên RimeCard phải đạt tối thiểu 48px theo Fitts Law');
  });

  await t.test('13. LessonPlayer.playBlend hỗ trợ callback onError khi tải kho âm thất bại', async (t2) => {
    const { LessonPlayer } = await import('../src/core/audio/LessonPlayer.ts');
    const { webAudioEngine } = await import('../src/core/audio/WebAudioEngine.ts');
    let capturedError = null;

    t2.mock.method(webAudioEngine, 'getAudioContext', () => {
      throw new Error('AudioContext unavailable');
    });
    t2.after(() => LessonPlayer.stop());

    await new Promise((resolve) => {
      LessonPlayer.playBlend(
        ['am_dau__b'],
        1,
        () => {},
        resolve,
        (err) => {
          capturedError = err;
        },
      );
    });

    assert.ok(capturedError instanceof Error, 'playBlend phải chuyển lỗi qua callback onError');
    assert.match(capturedError.message, /AudioContext unavailable/);
  });

  await t.test('14. UI Integration: AlphabetLearningPage nối tab Khay Ghép Vần (SoundBlendingTray) và giữ top nav 2 màn hình', () => {
    const pageCode = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'AlphabetLearningPage.tsx'), 'utf-8');
    assert.match(pageCode, /import\s*\{[^}]*SoundBlendingTray[^}]*\}\s*from/);
    assert.ok(pageCode.includes("'blending'"), "AlphabetLearningPage phải hỗ trợ tab 'blending'");
    assert.ok(pageCode.includes('<SoundBlendingTray'), 'AlphabetLearningPage phải render component SoundBlendingTray');

    const trayCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'alphabet', 'SoundBlendingTray.tsx'), 'utf-8');
    assert.ok(trayCode.includes('Không mở được mẫu âm'), 'SoundBlendingTray phải hiển thị thông báo lỗi khi phát thất bại');
    assert.ok(trayCode.includes('min-h-[48px]'), 'Nút chính trên SoundBlendingTray phải đạt tối thiểu 48px');

    const appCode = fs.readFileSync(path.join(rootDir, 'src', 'App.tsx'), 'utf-8');
    assert.match(appCode, /useState<'reader'\s*\|\s*'alphabet'>/);
  });
});


