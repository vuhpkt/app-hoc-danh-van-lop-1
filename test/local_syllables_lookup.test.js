import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { INDEX_PATH } from '../src/core/audio/generatedPackManifest.ts';
import {
  normalizeToneNewStyle,
  normalizeToneOldStyle,
  getSyllableLookupCandidates,
  getCheckedSacBorrowCandidate,
  resolveSyllableEntry,
} from '../src/core/audio/vietnameseToneNormalize.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

test('3. Old-style <-> New-style Vietnamese tone placement normalization resolves all 12,086 index variants', () => {
  assert.equal(normalizeToneNewStyle('hòa'), 'hoà');
  assert.equal(normalizeToneNewStyle('chòe'), 'choè');
  assert.equal(normalizeToneNewStyle('thúy'), 'thuý');
  assert.equal(normalizeToneNewStyle('khỏe'), 'khoẻ');
  assert.equal(normalizeToneNewStyle('qúy'), 'quý');
  assert.equal(normalizeToneNewStyle('quý'), 'quý');
  assert.equal(normalizeToneNewStyle('hóa'), 'hoá');
  assert.equal(normalizeToneNewStyle('túy'), 'tuý');
  assert.equal(normalizeToneNewStyle('hủy'), 'huỷ');
  assert.equal(normalizeToneNewStyle('lũy'), 'luỹ');
  assert.equal(normalizeToneNewStyle('thụy'), 'thuỵ');
  assert.equal(normalizeToneNewStyle('họa'), 'hoạ');

  assert.equal(normalizeToneOldStyle('hoà'), 'hòa');
  assert.equal(normalizeToneOldStyle('choè'), 'chòe');
  assert.equal(normalizeToneOldStyle('thuý'), 'thúy');
  assert.equal(normalizeToneOldStyle('khoẻ'), 'khỏe');
  assert.equal(normalizeToneOldStyle('quý'), 'quý');

  const candidates = getSyllableLookupCandidates('Hòa');
  assert.ok(candidates.includes('hòa'));
  assert.ok(candidates.includes('hoà'));

  // Verify against the actual generated syllables-index file
  const indexFile = path.join(rootDir, 'public', INDEX_PATH);
  const indexData = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));

  const oldStyleInputs = ['hòa', 'chòe', 'thúy', 'khỏe', 'qúy', 'quý', 'hóa', 'túy', 'hủy', 'lũy', 'thụy', 'họa', 'xòe', 'tòa', 'qủa'];
  for (const word of oldStyleInputs) {
    const resolved = resolveSyllableEntry(word, indexData.syllables);
    assert.ok(resolved, `Old-style/variant word "${word}" must resolve in syllables-index`);
    assert.ok(resolved.entry && resolved.entry.l > 0);
  }

  // Full verification across all 12,086 keys in syllables-index
  const allKeys = Object.keys(indexData.syllables);
  assert.ok(allKeys.length >= 12000, `Expected full syllables index (>=12000), got ${allKeys.length}`);
  for (const key of allKeys) {
    const oldVariant = normalizeToneOldStyle(key);
    const newVariant = normalizeToneNewStyle(key);
    const resolvedOld = resolveSyllableEntry(oldVariant, indexData.syllables);
    const resolvedNew = resolveSyllableEntry(newVariant, indexData.syllables);
    assert.equal(resolvedOld?.key, key, `Old-style variant "${oldVariant}" must resolve back to "${key}"`);
    assert.equal(resolvedNew?.key, key, `New-style variant "${newVariant}" must resolve back to "${key}"`);
  }

  // Non-target words must remain untouched
  assert.equal(normalizeToneNewStyle('trường'), 'trường');
  assert.equal(normalizeToneNewStyle('khuỷu'), 'khuỷu');
  assert.equal(normalizeToneNewStyle('toán'), 'toán');
});
