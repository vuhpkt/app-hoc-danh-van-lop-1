import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');

const ASCII_PRINTABLE_REGEX = /^[\x20-\x7e]+$/;
const PACK_URL_REGEX = /^audio\/packs\/v1\/pack_[a-z0-9_-]+\.[0-9a-f]{8}\.bin$/;
const INDEX_PATH_REGEX = /^audio\/syllables-index\.[0-9a-f]{8}\.json$/;

function sha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function parseGeneratedManifestTs(manifestTsPath) {
  if (!fs.existsSync(manifestTsPath)) {
    throw new Error(`Missing generated manifest: ${manifestTsPath}`);
  }
  const content = fs.readFileSync(manifestTsPath, 'utf8');

  const versionMatch = content.match(/export const PACK_VERSION = '([^']+)';/);
  const indexPathMatch = content.match(/export const INDEX_PATH = '([^']+)';/);
  const totalBytesMatch = content.match(/export const TOTAL_PACK_BYTES = (\d+);/);
  const totalSyllablesMatch = content.match(/export const TOTAL_SYLLABLES = (\d+);/);
  const packsMatch = content.match(
    /export const PACKS:\s*readonly PackManifestEntry\[\]\s*=\s*(\[[\s\S]*?\]);/
  );

  if (
    !versionMatch ||
    !indexPathMatch ||
    !totalBytesMatch ||
    !totalSyllablesMatch ||
    !packsMatch
  ) {
    throw new Error(`Failed to parse generatedPackManifest.ts at ${manifestTsPath}`);
  }

  return {
    packVersion: versionMatch[1],
    indexPath: indexPathMatch[1],
    totalBytes: Number(totalBytesMatch[1]),
    totalSyllables: Number(totalSyllablesMatch[1]),
    packs: JSON.parse(packsMatch[1]),
  };
}

/**
 * Verify generated packs, hashed syllables index, TypeScript manifest consistency,
 * and optionally byte-for-byte SHA-256 equality of all extracted MP3 slices against originals.
 */
export function verifyPacksBundle(options = {}) {
  const publicDir = options.publicDir ?? path.join(ROOT_DIR, 'public');
  const manifestTsPath =
    options.manifestTsPath ??
    path.join(ROOT_DIR, 'src', 'core', 'audio', 'generatedPackManifest.ts');
  const sourceDir =
    options.sourceDir ??
    path.join(ROOT_DIR, 'vietsyllables-audio', 'vb_northern_hn_female_nh');
  const verifySources = Boolean(options.verifySources);
  const quiet = Boolean(options.quiet);

  const manifest = parseGeneratedManifestTs(manifestTsPath);
  if (!INDEX_PATH_REGEX.test(manifest.indexPath)) {
    throw new Error(`Invalid INDEX_PATH format: ${manifest.indexPath}`);
  }

  const indexDiskPath = path.join(publicDir, manifest.indexPath);
  if (!fs.existsSync(indexDiskPath)) {
    throw new Error(
      `Missing syllables index file: ${indexDiskPath}. Run "node scripts/pack-vietsyllables-bundle.js" or download release packs.`
    );
  }

  const indexData = JSON.parse(fs.readFileSync(indexDiskPath, 'utf8'));
  if (indexData.version !== manifest.packVersion) {
    throw new Error(
      `Version mismatch: manifest=${manifest.packVersion}, index=${indexData.version}`
    );
  }
  if (indexData.totalBytes !== manifest.totalBytes) {
    throw new Error(
      `Total bytes mismatch: manifest=${manifest.totalBytes}, index=${indexData.totalBytes}`
    );
  }
  if (indexData.syllableCount !== manifest.totalSyllables) {
    throw new Error(
      `Syllable count mismatch: manifest=${manifest.totalSyllables}, index=${indexData.syllableCount}`
    );
  }
  if (!Array.isArray(indexData.packs) || indexData.packs.length !== manifest.packs.length) {
    throw new Error(
      `Pack count mismatch: manifest=${manifest.packs.length}, index=${indexData.packs?.length}`
    );
  }

  const packBuffers = [];
  let sumPackBytes = 0;

  for (let i = 0; i < manifest.packs.length; i++) {
    const mPack = manifest.packs[i];
    const iPack = indexData.packs[i];
    if (
      mPack.id !== iPack.id ||
      mPack.url !== iPack.url ||
      mPack.size !== iPack.size ||
      mPack.sha256 !== iPack.sha256 ||
      mPack.count !== iPack.count
    ) {
      throw new Error(`Pack metadata mismatch at index ${i} (${mPack.id})`);
    }
    if (!ASCII_PRINTABLE_REGEX.test(mPack.url) || !PACK_URL_REGEX.test(mPack.url)) {
      throw new Error(`Non-ASCII or invalid pack URL: ${mPack.url}`);
    }

    const packDiskPath = path.join(publicDir, mPack.url);
    if (!fs.existsSync(packDiskPath)) {
      throw new Error(`Missing pack binary file: ${packDiskPath}`);
    }

    const buf = fs.readFileSync(packDiskPath);
    if (buf.length !== mPack.size) {
      throw new Error(
        `Size mismatch for ${mPack.url}: expected ${mPack.size}, got ${buf.length}`
      );
    }

    const actualSha = sha256Hex(buf);
    if (actualSha !== mPack.sha256) {
      throw new Error(
        `SHA-256 mismatch for ${mPack.url}: expected ${mPack.sha256}, got ${actualSha}`
      );
    }

    packBuffers.push(buf);
    sumPackBytes += buf.length;
  }

  if (sumPackBytes !== manifest.totalBytes) {
    throw new Error(
      `Sum of pack sizes (${sumPackBytes}) does not equal TOTAL_PACK_BYTES (${manifest.totalBytes})`
    );
  }

  const syllableEntries = Object.entries(indexData.syllables || {});
  if (syllableEntries.length !== manifest.totalSyllables) {
    throw new Error(
      `Syllable map length (${syllableEntries.length}) !== TOTAL_SYLLABLES (${manifest.totalSyllables})`
    );
  }

  const perPackSliceBytes = new Array(packBuffers.length).fill(0);
  for (const [syllable, ref] of syllableEntries) {
    if (
      !ref ||
      !Number.isInteger(ref.p) ||
      !Number.isInteger(ref.o) ||
      !Number.isInteger(ref.l) ||
      ref.p < 0 ||
      ref.p >= packBuffers.length ||
      ref.o < 0 ||
      ref.l <= 0 ||
      ref.o + ref.l > packBuffers[ref.p].length
    ) {
      throw new Error(`Invalid slice reference for "${syllable}": ${JSON.stringify(ref)}`);
    }
    perPackSliceBytes[ref.p] += ref.l;
  }

  for (let i = 0; i < packBuffers.length; i++) {
    if (perPackSliceBytes[i] !== packBuffers[i].length) {
      throw new Error(
        `Pack ${manifest.packs[i].id} slice byte sum (${perPackSliceBytes[i]}) !== pack size (${packBuffers[i].length})`
      );
    }
  }

  let verifiedSlices = 0;
  if (verifySources) {
    const sourceIndexPath = path.join(sourceDir, 'index.json');
    if (!fs.existsSync(sourceIndexPath)) {
      throw new Error(`Missing source index.json for --verify-sources: ${sourceIndexPath}`);
    }
    const sourceEntries = JSON.parse(fs.readFileSync(sourceIndexPath, 'utf8'));
    if (sourceEntries.length !== syllableEntries.length) {
      throw new Error(
        `Source count (${sourceEntries.length}) !== indexed count (${syllableEntries.length})`
      );
    }

    for (const entry of sourceEntries) {
      const key = entry.syllable.normalize('NFC');
      const ref = indexData.syllables[key];
      if (!ref) {
        throw new Error(`Source syllable "${key}" missing from syllables index`);
      }
      const origPath = path.join(sourceDir, entry.file);
      if (!fs.existsSync(origPath)) {
        throw new Error(`Missing original MP3: ${origPath}`);
      }
      const origBytes = fs.readFileSync(origPath);
      const slice = packBuffers[ref.p].subarray(ref.o, ref.o + ref.l);
      if (slice.length !== origBytes.length || sha256Hex(slice) !== sha256Hex(origBytes)) {
        throw new Error(`Byte-for-byte SHA-256 mismatch for syllable "${key}"`);
      }
      verifiedSlices++;
    }
  }

  if (!quiet) {
    console.log(
      `✅ Verified ${manifest.packs.length} packs (${sumPackBytes.toLocaleString('en-US')} bytes) and ${syllableEntries.length} syllable slices.`
    );
    if (verifySources) {
      console.log(`✅ Verified ${verifiedSlices} extracted MP3 slices match originals (SHA-256).`);
    }
  }

  return {
    ok: true,
    packCount: manifest.packs.length,
    totalBytes: sumPackBytes,
    syllableCount: syllableEntries.length,
    verifiedSlices,
  };
}

const isCliEntry =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isCliEntry) {
  const verifySources = process.argv.includes('--verify-sources');
  try {
    verifyPacksBundle({ verifySources });
  } catch (err) {
    console.error(`❌ Pack verification failed: ${err.message}`);
    process.exit(1);
  }
}
