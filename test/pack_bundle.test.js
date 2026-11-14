import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  ASCII_PACK_ID_REGEX,
  buildPacksBundle,
  initialToAsciiId,
} from '../scripts/pack-vietsyllables-bundle.js';
import { verifyPacksBundle } from '../scripts/verify-vietsyllables-packs.js';
import { ensureAudioPacks } from '../scripts/ensure-audio-packs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

test('initialToAsciiId maps Vietnamese initials to strictly ASCII pack IDs', () => {
  assert.equal(initialToAsciiId('∅'), 'empty');
  assert.equal(initialToAsciiId('đ'), 'dd');
  assert.equal(initialToAsciiId('b'), 'b');
  assert.equal(initialToAsciiId('ngh'), 'ngh');
  assert.equal(initialToAsciiId('qu'), 'qu');

  for (const id of ['empty', 'dd', 'b', 'ch', 'ngh', 'x']) {
    assert.match(id, ASCII_PACK_ID_REGEX);
  }

  assert.throws(() => initialToAsciiId('ă'), /Unsupported non-ASCII initial/i);
  assert.throws(() => initialToAsciiId(''), /Invalid initial/i);
});

test('buildPacksBundle creates ASCII hashed packs with exact SHA-256 slice integrity', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-bundle-test-'));
  try {
    const sourceDir = path.join(tmpDir, 'source');
    const publicAudioDir = path.join(tmpDir, 'public', 'audio');
    const manifestTsPath = path.join(tmpDir, 'src', 'generatedPackManifest.ts');

    const fixtures = [
      { syllable: 'a', initial: '∅', file: '∅/a_none.mp3', data: Buffer.from('MP3_A_NONE_0001') },
      { syllable: 'á', initial: '∅', file: '∅/a_acute.mp3', data: Buffer.from('MP3_A_ACUTE_00002') },
      { syllable: 'đa', initial: 'đ', file: 'đ/dda_none.mp3', data: Buffer.from('MP3_DDA_003') },
      { syllable: 'ba', initial: 'b', file: 'b/ba_none.mp3', data: Buffer.from('MP3_BA_000004') },
    ];

    const indexEntries = [];
    for (const item of fixtures) {
      const fullPath = path.join(sourceDir, item.file);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, item.data);
      indexEntries.push({
        syllable: item.syllable,
        baseSyllable: item.syllable,
        initial: item.initial,
        final: item.syllable,
        tone: 'none',
        category: 'vowel',
        file: item.file,
        bytes: item.data.length,
      });
    }
    fs.writeFileSync(path.join(sourceDir, 'index.json'), JSON.stringify(indexEntries, null, 2));

    const result = buildPacksBundle({
      sourceDir,
      publicAudioDir,
      manifestTsPath,
      quiet: true,
    });

    const expectedTotalBytes = fixtures.reduce((sum, f) => sum + f.data.length, 0);
    assert.equal(result.totalBytes, expectedTotalBytes);
    assert.equal(result.syllableCount, fixtures.length);
    assert.equal(result.packs.length, 3);

    // Every pack filename and URL is strictly ASCII
    for (const pack of result.packs) {
      assert.match(pack.id, ASCII_PACK_ID_REGEX);
      assert.match(pack.url, /^audio\/packs\/v1\/pack_[a-z0-9_-]+\.[0-9a-f]{8}\.bin$/);
      assert.ok(/^[\x20-\x7e]+$/.test(pack.url), `Non-ASCII url: ${pack.url}`);
    }

    // Index file exists with hash8 name
    assert.match(result.indexPath, /^audio\/syllables-index\.[0-9a-f]{8}\.json$/);
    const indexFullPath = path.join(tmpDir, 'public', result.indexPath);
    assert.ok(fs.existsSync(indexFullPath));

    const indexData = JSON.parse(fs.readFileSync(indexFullPath, 'utf8'));
    assert.equal(indexData.version, 'v1');
    assert.equal(indexData.totalBytes, expectedTotalBytes);
    assert.equal(indexData.syllableCount, fixtures.length);

    // Verify every single extracted slice matches original SHA-256 byte-for-byte
    const packBuffers = indexData.packs.map((p) =>
      fs.readFileSync(path.join(tmpDir, 'public', p.url))
    );
    for (const item of fixtures) {
      const ref = indexData.syllables[item.syllable];
      assert.ok(ref, `Missing syllable ${item.syllable} in index`);
      const slice = packBuffers[ref.p].subarray(ref.o, ref.o + ref.l);
      assert.equal(slice.length, item.data.length);
      assert.equal(sha256(slice), sha256(item.data));
    }

    // Generated TS manifest contains expected exports
    const tsContent = fs.readFileSync(manifestTsPath, 'utf8');
    assert.match(tsContent, /export const PACK_VERSION = 'v1';/);
    assert.match(tsContent, new RegExp(`export const INDEX_PATH = '${result.indexPath}';`));
    assert.match(tsContent, new RegExp(`export const TOTAL_PACK_BYTES = ${expectedTotalBytes};`));
    assert.match(tsContent, /export const PACKS: readonly PackManifestEntry\[] =/);

    // Verify helper passes on valid bundle + sources
    const verifyOk = verifyPacksBundle({
      publicDir: path.join(tmpDir, 'public'),
      manifestTsPath,
      sourceDir,
      verifySources: true,
      quiet: true,
    });
    assert.equal(verifyOk.ok, true);
    assert.equal(verifyOk.verifiedSlices, fixtures.length);

    // Corrupting a pack byte triggers verification failure
    const firstPackDiskPath = path.join(tmpDir, 'public', result.packs[0].url);
    const origPack = fs.readFileSync(firstPackDiskPath);
    const corrupted = Buffer.from(origPack);
    corrupted[0] ^= 0xff;
    fs.writeFileSync(firstPackDiskPath, corrupted);

    assert.throws(
      () =>
        verifyPacksBundle({
          publicDir: path.join(tmpDir, 'public'),
          manifestTsPath,
          quiet: true,
        }),
      /SHA-256 mismatch/i
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('buildPacksBundle fails fast if a source MP3 is missing', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-bundle-missing-'));
  try {
    const sourceDir = path.join(tmpDir, 'source');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.writeFileSync(
      path.join(sourceDir, 'index.json'),
      JSON.stringify([
        {
          syllable: 'a',
          initial: '∅',
          file: '∅/missing.mp3',
          bytes: 123,
        },
      ])
    );

    assert.throws(
      () =>
        buildPacksBundle({
          sourceDir,
          publicAudioDir: path.join(tmpDir, 'public', 'audio'),
          manifestTsPath: path.join(tmpDir, 'generatedPackManifest.ts'),
          quiet: true,
        }),
      /Missing source MP3/i
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Repository generated packs & manifest pass full integrity verification', () => {
  const manifestTsPath = path.join(ROOT_DIR, 'src', 'core', 'audio', 'generatedPackManifest.ts');
  const publicDir = path.join(ROOT_DIR, 'public');
  const sourceDir = path.join(ROOT_DIR, 'vietsyllables-audio', 'vb_northern_hn_female_nh');

  assert.ok(fs.existsSync(manifestTsPath), 'src/core/audio/generatedPackManifest.ts must exist');

  const hasSources = fs.existsSync(path.join(sourceDir, 'index.json'));
  const report = verifyPacksBundle({
    publicDir,
    manifestTsPath,
    sourceDir: hasSources ? sourceDir : undefined,
    verifySources: hasSources,
    quiet: true,
  });

  assert.equal(report.ok, true);
  assert.equal(report.packCount, 28);
  assert.equal(report.totalBytes, 76593953);
  assert.equal(report.syllableCount, 12086);
  if (hasSources) {
    assert.equal(report.verifiedSlices, 12086);
  }
});

test('ensureAudioPacks verifies repository packs locally without downloading', async () => {
  const result = await ensureAudioPacks({ quiet: true, archiveUrl: '' });
  assert.equal(result.ok, true);
  assert.equal(result.downloaded, false);
  assert.equal(result.packCount, 28);
  assert.equal(result.syllableCount, 12086);
});

test('ensureAudioPacks fails fast when packs are missing and AUDIO_PACKS_ARCHIVE_URL is unset', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ensure-packs-missing-'));
  try {
    const emptyPublicDir = path.join(tmpDir, 'public');
    fs.mkdirSync(emptyPublicDir, { recursive: true });
    const manifestTsPath = path.join(ROOT_DIR, 'src', 'core', 'audio', 'generatedPackManifest.ts');

    await assert.rejects(
      () => ensureAudioPacks({ publicDir: emptyPublicDir, manifestTsPath, archiveUrl: '', quiet: true }),
      /gitignored.*AUDIO_PACKS_ARCHIVE_URL/i
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ensureAudioPacks downloads, extracts, and verifies .tar.gz archive when local packs are missing', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ensure-packs-download-'));
  try {
    const sourceDir = path.join(tmpDir, 'source');
    const publicDir = path.join(tmpDir, 'public');
    const publicAudioDir = path.join(publicDir, 'audio');
    const manifestTsPath = path.join(tmpDir, 'generatedPackManifest.ts');
    const archivePath = path.join(tmpDir, 'audio-packs.tar.gz');

    const fixtures = [
      { syllable: 'a', initial: '∅', file: 'empty/a.mp3', data: Buffer.from('mp3-a-data-01') },
      { syllable: 'ba', initial: 'b', file: 'b/ba.mp3', data: Buffer.from('mp3-ba-data-02') },
    ];
    for (const item of fixtures) {
      const fullPath = path.join(sourceDir, item.file);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, item.data);
    }
    fs.writeFileSync(
      path.join(sourceDir, 'index.json'),
      JSON.stringify(fixtures.map((f) => ({
        syllable: f.syllable,
        initial: f.initial,
        file: f.file,
        bytes: f.data.length,
      })))
    );

    const built = buildPacksBundle({
      sourceDir,
      publicAudioDir,
      manifestTsPath,
      quiet: true,
    });

    execFileSync('tar', ['-czf', archivePath, '-C', publicAudioDir, '.'], { stdio: 'pipe' });
    fs.rmSync(publicAudioDir, { recursive: true, force: true });

    const archiveBytes = fs.readFileSync(archivePath);
    const archiveUrl = 'https://example.test/audio-packs.tar.gz';
    const ensured = await ensureAudioPacks({
      publicDir,
      manifestTsPath,
      archiveUrl,
      fetchArchive: async url => {
        assert.equal(url, archiveUrl);
        return new Response(archiveBytes, { headers: { 'Content-Type': 'application/gzip' } });
      },
      quiet: true,
    });

    assert.equal(ensured.ok, true);
    assert.equal(ensured.downloaded, true);
    assert.equal(ensured.packCount, built.packs.length);
    assert.equal(ensured.totalBytes, built.totalBytes);
    assert.equal(ensured.syllableCount, fixtures.length);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
