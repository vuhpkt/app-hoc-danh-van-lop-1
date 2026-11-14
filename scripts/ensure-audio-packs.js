/**
 * scripts/ensure-audio-packs.js
 *
 * Ensures gitignored offline syllable audio packs (`public/audio/packs/v1/` and
 * `public/audio/syllables-index.<hash>.json`) are present and verified before
 * Vite builds (especially on clean Vercel / CI checkouts).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyPacksBundle } from './verify-vietsyllables-packs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');

function isZipArchive(url) {
  try {
    return new URL(url).pathname.toLowerCase().endsWith('.zip');
  } catch {
    return url.toLowerCase().split('?')[0].endsWith('.zip');
  }
}

function extractArchive(archivePath, destDir, isZip) {
  fs.mkdirSync(destDir, { recursive: true });
  if (!isZip) {
    execFileSync('tar', ['-xzf', archivePath, '-C', destDir], { stdio: 'pipe' });
    return;
  }

  try {
    execFileSync('tar', ['-xf', archivePath, '-C', destDir], { stdio: 'pipe' });
  } catch (tarErr) {
    if (process.platform === 'win32') {
      execFileSync(
        'powershell',
        ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`],
        { stdio: 'pipe' }
      );
      return;
    }
    try {
      execFileSync('unzip', ['-q', '-o', archivePath, '-d', destDir], { stdio: 'pipe' });
    } catch {
      throw tarErr;
    }
  }
}

export async function ensureAudioPacks(options = {}) {
  const publicDir = options.publicDir ?? path.join(ROOT_DIR, 'public');
  const manifestTsPath =
    options.manifestTsPath ??
    path.join(ROOT_DIR, 'src', 'core', 'audio', 'generatedPackManifest.ts');
  const archiveUrl = (options.archiveUrl ?? process.env.AUDIO_PACKS_ARCHIVE_URL ?? '').trim();
  const quiet = Boolean(options.quiet);
  const publicAudioDir = path.join(publicDir, 'audio');

  try {
    const existing = verifyPacksBundle({ publicDir, manifestTsPath, quiet: true });
    if (!quiet) {
      console.log(
        `✅ Offline audio packs verified locally (${existing.packCount} packs, ${existing.totalBytes.toLocaleString('en-US')} bytes, ${existing.syllableCount} syllables).`
      );
    }
    return { ...existing, downloaded: false };
  } catch (localErr) {
    if (!archiveUrl) {
      throw new Error(
        `Offline audio packs are missing or invalid (${localErr.message}). ` +
          'Note that public/audio/packs/ and public/audio/syllables-index.*.json are gitignored; ' +
          'configure AUDIO_PACKS_ARCHIVE_URL in Vercel/CI or run "node scripts/pack-vietsyllables-bundle.js" locally.'
      );
    }
  }

  if (!quiet) {
    console.log(`⬇️  Downloading offline audio packs archive from AUDIO_PACKS_ARCHIVE_URL...`);
  }

  const response = await (options.fetchArchive ?? fetch)(archiveUrl);
  if (!response.ok) {
    throw new Error(`Failed to download AUDIO_PACKS_ARCHIVE_URL (${response.status} ${response.statusText})`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0) {
    throw new Error('Downloaded AUDIO_PACKS_ARCHIVE_URL archive is empty (0 bytes).');
  }

  const zip = isZipArchive(archiveUrl);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ensure-audio-packs-'));
  const archivePath = path.join(tmpDir, zip ? 'packs.zip' : 'packs.tar.gz');

  try {
    fs.writeFileSync(archivePath, bytes);
    extractArchive(archivePath, publicAudioDir, zip);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const verified = verifyPacksBundle({ publicDir, manifestTsPath, quiet });
  return { ...verified, downloaded: true };
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isCliEntry) {
  ensureAudioPacks().catch((err) => {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  });
}
