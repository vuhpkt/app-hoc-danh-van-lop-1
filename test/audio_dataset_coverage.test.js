import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PENDING_COMPONENT_KEYS } from '../src/core/audio/pendingKeys.ts';
import { INDEX_PATH } from '../src/core/audio/generatedPackManifest.ts';
import { resolveLearningSample } from '../src/core/audio/AudioLibrary.ts';
import { resolveSyllableEntry } from '../src/core/audio/vietnameseToneNormalize.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

test('Audio Dataset Coverage & Integrity (VietSyllables)', async (t) => {
  const libraryPath = path.join(rootDir, 'src', 'core', 'audio', 'AudioLibrary.ts');
  const manifestPath = path.join(rootDir, 'raw-audio', 'manifest.json');
  const pendingPath = path.join(rootDir, 'raw-audio', 'pending-rimes.json');
  const indexPath = path.join(rootDir, 'public', INDEX_PATH);

  const librarySource = fs.readFileSync(libraryPath, 'utf-8');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  const pendingRimes = JSON.parse(fs.readFileSync(pendingPath, 'utf-8'));
  const syllablesIndex = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));

  const manifestKeys = manifest.map((item) => item.key);
  const pendingFileKeys = pendingRimes.map((item) => item.key);

  // Lấy danh sách các khóa mẫu cho thành phần đánh vần từ AudioLibrary.ts
  const sampleKeyMatches = [...librarySource.matchAll(/:\s*'([a-z0-9_]+)'/g)].map((m) => m[1]);
  const componentKeys = Array.from(
    new Set(
      sampleKeyMatches.filter(
        (k) => k.startsWith('am_dau__') || k.startsWith('van__') || k.startsWith('thanh__')
      )
    )
  );

  await t.test('raw-audio/manifest.json và pending-rimes.json đồng bộ 100%, không trùng lặp và không có tu__*', () => {
    assert.equal(manifest.length, 177, `Kỳ vọng 177 thành phần đánh vần trong manifest.json, thực tế có ${manifest.length}`);
    assert.equal(pendingRimes.length, 13, `Kỳ vọng 13 vần pending trong pending-rimes.json, thực tế có ${pendingRimes.length}`);

    const seen = new Set();
    const duplicates = [];
    for (const k of manifestKeys) {
      assert.ok(!k.startsWith('tu__'), `Cách 1: manifest.json không được chứa tu__* (${k})`);
      if (seen.has(k)) duplicates.push(k);
      seen.add(k);
    }
    assert.deepEqual(duplicates, [], `Phát hiện keys bị trùng trong manifest.json: ${duplicates.join(', ')}`);

    // PENDING_COMPONENT_KEYS phải khớp 1-1 với pending-rimes.json và tách biệt hoàn toàn với danh sách mẫu có sẵn
    assert.equal(PENDING_COMPONENT_KEYS.size, pendingFileKeys.length);
    for (const pk of pendingFileKeys) {
      assert.ok(PENDING_COMPONENT_KEYS.has(pk), `PENDING_COMPONENT_KEYS phải chứa ${pk}`);
      assert.ok(!seen.has(pk), `Key pending ${pk} không được trùng với manifest.json`);
      assert.equal(resolveLearningSample(syllablesIndex, pk), null, `Key pending ${pk} không được nằm trong kho âm thanh`);
    }
  });

  await t.test('Toàn bộ thành phần đánh vần (am_dau__*, van__*, thanh__*) trong AudioLibrary.ts đều phủ 100% (có mẫu hoặc pending)', () => {
    const manifestSet = new Set(manifestKeys);
    const missing = [];
    for (const key of componentKeys) {
      if (PENDING_COMPONENT_KEYS.has(key)) continue;
      if (!manifestSet.has(key) || !resolveLearningSample(syllablesIndex, key)) {
        missing.push(key);
      }
    }
    assert.deepEqual(missing, [], `Thành phần ngữ âm trong kho chung thiếu mẫu: ${missing.join(', ')}`);
  });

  await t.test('Từ vựng "cây" và "hỏi" có sẵn trong 44.1kHz Packs và đủ thành phần đánh vần trong kho chung', () => {
    assert.ok(resolveSyllableEntry('cây', syllablesIndex.syllables), 'Từ "cây" phải có trong syllables-index');
    assert.ok(resolveSyllableEntry('hỏi', syllablesIndex.syllables), 'Từ "hỏi" phải có trong syllables-index');
    assert.ok(resolveLearningSample(syllablesIndex, 'van__a_hat_y'), 'Phải có van__a_hat_y trong kho âm thanh');
    assert.ok(resolveLearningSample(syllablesIndex, 'van__oi'), 'Phải có van__oi trong kho âm thanh');
    assert.ok(resolveLearningSample(syllablesIndex, 'thanh__hoi'), 'Phải có thanh__hoi trong kho âm thanh');
  });
});
