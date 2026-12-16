import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  resolveToneFromStepLabel,
  getToneAriaLabel,
  getToneGlyphForStep,
} from '../src/core/parser/toneDisplay.ts';
import { parseVietnamesePhonics } from '../src/core/parser/vietnamesePhonics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

describe('SGK Tone Mark Visual Glyph Helpers', () => {
  it('1. resolveToneFromStepLabel maps tone labels and ignores non-tone labels', () => {
    assert.equal(resolveToneFromStepLabel('sắc'), 'sac');
    assert.equal(resolveToneFromStepLabel('  HUYỀN '), 'huyen');
    assert.equal(resolveToneFromStepLabel('hỏi'), 'hoi');
    assert.equal(resolveToneFromStepLabel('ngã'), 'nga');
    assert.equal(resolveToneFromStepLabel('nặng'), 'nang');
    assert.equal(resolveToneFromStepLabel('sac'), 'sac');
    assert.equal(resolveToneFromStepLabel('huyen'), 'huyen');
    assert.equal(resolveToneFromStepLabel('hoi'), 'hoi');
    assert.equal(resolveToneFromStepLabel('nga'), 'nga');
    assert.equal(resolveToneFromStepLabel('nang'), 'nang');

    assert.equal(resolveToneFromStepLabel('tr'), null);
    assert.equal(resolveToneFromStepLabel('ương'), null);
    assert.equal(resolveToneFromStepLabel('trường'), null);
    assert.equal(resolveToneFromStepLabel('không dấu (ngang)'), null);
    assert.equal(resolveToneFromStepLabel(''), null);
  });

  it('2. getToneAriaLabel returns readable Vietnamese labels', () => {
    assert.equal(getToneAriaLabel('sac'), 'dấu sắc');
    assert.equal(getToneAriaLabel('huyen'), 'dấu huyền');
    assert.equal(getToneAriaLabel('hoi'), 'dấu hỏi');
    assert.equal(getToneAriaLabel('nga'), 'dấu ngã');
    assert.equal(getToneAriaLabel('nang'), 'dấu nặng');
  });

  it('3. getToneGlyphForStep distinguishes tone steps from homograph final words (hỏi, sắc, huyền, ngã, nặng)', () => {
    const school = parseVietnamesePhonics('trường');
    assert.equal(getToneGlyphForStep(school, 0, 'tr'), null);
    assert.equal(getToneGlyphForStep(school, 2, 'trương'), null);
    assert.equal(getToneGlyphForStep(school, 3, 'huyền'), 'huyen');
    assert.equal(getToneGlyphForStep(school, 4, 'trường'), null);

    const homographs = [
      ['hỏi', 'hoi'],
      ['sắc', 'sac'],
      ['huyền', 'huyen'],
      ['ngã', 'nga'],
      ['nặng', 'nang'],
    ];
    for (const [word, expectedTone] of homographs) {
      const phonics = parseVietnamesePhonics(word);
      const toneIdx = phonics.spellingFormula.length - 2;
      const finalIdx = phonics.spellingFormula.length - 1;
      assert.equal(
        getToneGlyphForStep(phonics, toneIdx, phonics.spellingFormula[toneIdx]),
        expectedTone,
        `${word} step ${toneIdx} should render ${expectedTone} glyph`
      );
      assert.equal(
        getToneGlyphForStep(phonics, finalIdx, phonics.spellingFormula[finalIdx]),
        null,
        `${word} final step ${finalIdx} should remain text`
      );
    }
  });

  it('4. ToneMarkGlyph component exists and renders SVG markers with data-tone-glyph', () => {
    const glyphPath = path.join(rootDir, 'src', 'components', 'kid', 'ToneMarkGlyph.tsx');
    assert.ok(fs.existsSync(glyphPath), 'Phải tồn tại ToneMarkGlyph.tsx');
    const content = fs.readFileSync(glyphPath, 'utf-8');
    assert.ok(content.includes('export const ToneMarkGlyph'), 'Phải export ToneMarkGlyph');
    assert.ok(content.includes('data-tone-glyph={tone}'), 'Phải gắn data-tone-glyph={tone}');
    assert.ok(content.includes('aria-hidden="true"'), 'SVG ký hiệu dấu phải có aria-hidden="true"');
  });
});
