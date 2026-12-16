import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GRADE1_LESSONS } from '../src/core/data/grade1Lessons.ts';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readText = (relPath) => fs.readFileSync(path.join(rootDir, relPath), 'utf-8');

test('Minimalist UI & Pedagogical Design Standards', async (t) => {
  await t.test('1. Core Grade 1 Lessons adhere to textbook curriculum without non-standard text', () => {
    assert.ok(GRADE1_LESSONS.length >= 4, 'Should have at least 4 core Grade 1 lessons');
    GRADE1_LESSONS.forEach((lesson) => {
      assert.ok(lesson.id, 'Lesson must have an id');
      assert.ok(lesson.title, 'Lesson must have a title');
      assert.ok(lesson.text && lesson.text.length > 0, 'Lesson text cannot be empty');
      assert.ok(!lesson.text.includes('undefined'), 'No undefined artifacts');
    });
  });

  await t.test('2. Reading typography constraints for 6-year-old accessibility (WCAG AA)', () => {
    // Lesson 2: Poem "Vè chim chích" has exactly 4 stanzas / lines
    const lesson2 = GRADE1_LESSONS.find((l) => l.id === 'lesson-2');
    assert.ok(lesson2, 'Lesson 2 must exist');
    const lines = lesson2.text.split('\n');
    assert.strictEqual(lines.length, 4, 'Poem has 4 verses for optimal readability');
    lines.forEach((line) => {
      const words = line.trim().split(/\s+/);
      assert.strictEqual(words.length, 4, 'Poem line has exactly 4 words (thơ 4 chữ)');
    });
  });

  await t.test('3. Self-hosted Mali font offline configuration (no external font CDNs)', () => {
    const tailwindConfig = readText('tailwind.config.js');
    const indexCss = readText('src/index.css');
    const indexHtml = readText('index.html');
    const mainTsx = readText('src/main.tsx');

    assert.match(tailwindConfig, /sans:\s*\[\s*'Mali'/);
    assert.doesNotMatch(tailwindConfig, /'Inter'/);

    assert.match(indexCss, /font-family:\s*'Mali'/);
    assert.match(indexCss, /font-synthesis-weight:\s*none\s*;/);

    assert.doesNotMatch(indexHtml, /fonts\.googleapis\.com|fonts\.gstatic\.com/i);
    assert.doesNotMatch(indexCss, /fonts\.googleapis\.com|fonts\.gstatic\.com/i);

    for (const weight of ['400', '500', '600', '700']) {
      assert.match(mainTsx, new RegExp(`@fontsource/mali/vietnamese-${weight}\\.css`));
      assert.match(mainTsx, new RegExp(`@fontsource/mali/latin-${weight}\\.css`));
    }
  });

  await t.test('4. PWA Service Worker auto-activates new builds without getting stuck on stale cache', () => {
    const viteConfig = readText('vite.config.ts');
    const swTs = readText('src/sw.ts');
    const mainTsx = readText('src/main.tsx');

    assert.match(viteConfig, /registerType:\s*'autoUpdate'/);
    assert.match(swTs, /skipWaiting\s*\(/);
    assert.match(swTs, /clients\.claim\s*\(/);
    assert.match(swTs, /SKIP_WAITING/);
    assert.match(mainTsx, /controllerchange/);
    assert.match(mainTsx, /location\.reload/);
  });

  await t.test('5. AudioPreloadOverlay and SoundBlendingTray use plain parent-friendly Vietnamese without technical jargon', () => {
    const preloadTsx = readText('src/components/shared/AudioPreloadOverlay.tsx');
    const trayTsx = readText('src/components/alphabet/SoundBlendingTray.tsx');

    for (const jargon of ['Offline Shell', 'App Shell', 'Service Worker', 'nhị phân', 'trang HTML', 'errorInfo.detail']) {
      assert.ok(!preloadTsx.includes(jargon), `AudioPreloadOverlay should not show technical jargon "${jargon}"`);
    }
    assert.ok(!trayTsx.includes('Montessori Phonics Lab'), 'SoundBlendingTray heading should not include English technical subtitle');
  });
});
