/**
 * scripts/download-vietsyllables.js
 *
 * Tải toàn bộ bộ file âm thanh âm tiết tiếng Việt từ vietsyllables.com
 * (CDN công khai: https://assets.vietsyllables.com/<voice>/<initial>/<final>_<tone>.mp3)
 *
 * Cách dùng:
 *   node scripts/download-vietsyllables.js
 *   node scripts/download-vietsyllables.js --voice vb_northern_hn_female_nh --concurrency 8
 *   node scripts/download-vietsyllables.js --voice vb_southern_sg_female_tv --force
 *
 * Hỗ trợ resume tự động: file đã tồn tại (size > 0) sẽ được bỏ qua trừ khi truyền --force.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');

const SOURCE_URL = 'https://vietsyllables.com';
const DEFAULT_R2_URL = 'https://assets.vietsyllables.com';
const DEFAULT_VOICE = 'vb_northern_hn_female_nh';
const DEFAULT_OUT_DIR = path.join(ROOT_DIR, 'vietsyllables-audio');
const DEFAULT_CONCURRENCY = 4;
const DEFAULT_DELAY_MS = 50;
const MAX_RETRIES = 6;

const TONE_MARKS = ['none', 'grave', 'acute', 'hook', 'tilde', 'dot'];
const STOP_FINALS = ['p', 't', 'c', 'ch'];

const TONE_MAP = {
  a: { none: 'a', grave: 'à', acute: 'á', hook: 'ả', tilde: 'ã', dot: 'ạ' },
  ă: { none: 'ă', grave: 'ằ', acute: 'ắ', hook: 'ẳ', tilde: 'ẵ', dot: 'ặ' },
  â: { none: 'â', grave: 'ầ', acute: 'ấ', hook: 'ẩ', tilde: 'ẫ', dot: 'ậ' },
  e: { none: 'e', grave: 'è', acute: 'é', hook: 'ẻ', tilde: 'ẽ', dot: 'ẹ' },
  ê: { none: 'ê', grave: 'ề', acute: 'ế', hook: 'ể', tilde: 'ễ', dot: 'ệ' },
  i: { none: 'i', grave: 'ì', acute: 'í', hook: 'ỉ', tilde: 'ĩ', dot: 'ị' },
  o: { none: 'o', grave: 'ò', acute: 'ó', hook: 'ỏ', tilde: 'õ', dot: 'ọ' },
  ô: { none: 'ô', grave: 'ồ', acute: 'ố', hook: 'ổ', tilde: 'ỗ', dot: 'ộ' },
  ơ: { none: 'ơ', grave: 'ờ', acute: 'ớ', hook: 'ở', tilde: 'ỡ', dot: 'ợ' },
  u: { none: 'u', grave: 'ù', acute: 'ú', hook: 'ủ', tilde: 'ũ', dot: 'ụ' },
  ư: { none: 'ư', grave: 'ừ', acute: 'ứ', hook: 'ử', tilde: 'ữ', dot: 'ự' },
  y: { none: 'y', grave: 'ỳ', acute: 'ý', hook: 'ỷ', tilde: 'ỹ', dot: 'ỵ' },
};

const VOWELS = new Set('aăâeêioôơuưy'.split(''));
const FIRST_VOWEL_TONE_PAIRS = new Set([
  'ia', 'ya', 'ua', 'ưa',
  'ay', 'au', 'ai', 'ao', 'eo', 'oi', 'ây', 'âu', 'ơi', 'êu', 'ôi', 'iu', 'ưi', 'ưu', 'ui',
]);

function stripToneChar(ch) {
  for (const [base, forms] of Object.entries(TONE_MAP)) {
    if (Object.values(forms).includes(ch)) return base;
  }
  return ch;
}

/**
 * Đặt dấu thanh chuẩn kiểu mới lên âm tiết không dấu (khớp với logic trên vietsyllables.com).
 */
function applyTone(baseSyllable, tone) {
  if (tone === 'none') return baseSyllable;
  const lower = baseSyllable.toLowerCase().split('').map(stripToneChar).join('');
  let start = -1;
  let end = -1;
  const scanFrom = lower.startsWith('qu') || lower.startsWith('gi') ? 2 : 0;

  for (let i = scanFrom; i < lower.length; i++) {
    if (VOWELS.has(lower[i])) {
      if (start === -1) start = i;
      end = i;
    } else if (start !== -1) {
      break;
    }
  }

  const cluster = start !== -1 ? lower.substring(start, end + 1) : '';
  let targetIdx = start;
  if (start === -1 || cluster.length === 0) {
    if (lower.startsWith('gi')) targetIdx = 1;
    else return baseSyllable;
  } else if (cluster.length === 2) {
    targetIdx = FIRST_VOWEL_TONE_PAIRS.has(cluster) ? start : start + 1;
  } else if (cluster.length >= 3) {
    targetIdx = cluster === 'uyê' ? start + 2 : start + 1;
  }

  const chars = baseSyllable.split('');
  const baseChar = stripToneChar(chars[targetIdx]);
  chars[targetIdx] = TONE_MAP[baseChar]?.[tone] ?? chars[targetIdx];
  return chars.join('');
}

function parseArgs(argv) {
  const opts = {
    voices: [],
    outDir: DEFAULT_OUT_DIR,
    concurrency: DEFAULT_CONCURRENCY,
    delayMs: DEFAULT_DELAY_MS,
    force: false,
    limit: Infinity,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--voice' && argv[i + 1]) {
      opts.voices.push(...argv[++i].split(',').map((v) => v.trim()).filter(Boolean));
    } else if (arg === '--out' && argv[i + 1]) {
      opts.outDir = path.resolve(argv[++i]);
    } else if (arg === '--concurrency' && argv[i + 1]) {
      opts.concurrency = Math.max(1, parseInt(argv[++i], 10) || DEFAULT_CONCURRENCY);
    } else if (arg === '--delay' && argv[i + 1]) {
      opts.delayMs = Math.max(0, parseInt(argv[++i], 10) || 0);
    } else if (arg === '--limit' && argv[i + 1]) {
      opts.limit = Math.max(1, parseInt(argv[++i], 10) || Infinity);
    } else if (arg === '--force') {
      opts.force = true;
    }
  }

  if (opts.voices.length === 0) {
    opts.voices = [DEFAULT_VOICE];
  }
  return opts;
}

function parseAttr(tag, name) {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`));
  return match ? match[1] : '';
}

function isStopFinal(finalStr) {
  return STOP_FINALS.some((suffix) => finalStr.endsWith(suffix));
}

/**
 * Tải HTML trang chủ vietsyllables.com và trích xuất toàn bộ các ô âm tiết (initial, final).
 */
async function fetchSyllableItems(voiceId) {
  const res = await fetch(SOURCE_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) {
    throw new Error(`Không thể tải trang ${SOURCE_URL}: HTTP ${res.status}`);
  }
  const html = await res.text();
  const tdMatches = html.match(/<td[^>]*class="[^"]*js-audio-trigger[^"]*"[^>]*>/g) ?? [];

  const seen = new Set();
  const items = [];

  for (const tag of tdMatches) {
    const initial = parseAttr(tag, 'data-initial') || '∅';
    const finalStr = parseAttr(tag, 'data-final');
    const baseSyllable = parseAttr(tag, 'data-syllable');
    const category = parseAttr(tag, 'data-category');
    const r2Url = (parseAttr(tag, 'data-r2-url') || DEFAULT_R2_URL).replace(/\/+$/, '');

    if (!finalStr || !baseSyllable) continue;
    const cellKey = `${initial}::${finalStr}`;
    if (seen.has(cellKey)) continue;
    seen.add(cellKey);

    const toneIndices = isStopFinal(finalStr) ? [2, 5] : [0, 1, 2, 3, 4, 5];
    for (const toneIdx of toneIndices) {
      const tone = TONE_MARKS[toneIdx];
      const syllable = applyTone(baseSyllable, tone);
      const relPath = path.posix.join(initial, `${finalStr}_${tone}.mp3`);
      const url = [r2Url, voiceId, initial, `${finalStr}_${tone}.mp3`]
        .map((seg, idx) => (idx === 0 ? seg : encodeURIComponent(seg)))
        .join('/');

      items.push({
        syllable,
        baseSyllable,
        initial,
        final: finalStr,
        tone,
        category,
        file: relPath,
        url,
      });
    }
  }

  return items;
}

async function fetchBufferWithRetry(url) {
  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        if (res.status === 404) throw err;
        if (res.status === 429) {
          const retryAfter = parseInt(res.headers.get('retry-after') || '', 10);
          err.retryDelayMs = Number.isFinite(retryAfter) ? retryAfter * 1000 : 1500 * attempt;
        }
        throw err;
      }
      const arrayBuf = await res.arrayBuffer();
      return Buffer.from(arrayBuf);
    } catch (err) {
      lastErr = err;
      if (err.status === 404 || attempt === MAX_RETRIES) break;
      const waitMs = err.retryDelayMs ?? 500 * attempt;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw lastErr;
}

async function downloadVoice(voiceId, opts) {
  console.log(`\n==> Đang lấy danh sách âm tiết cho giọng: ${voiceId}`);
  let items = await fetchSyllableItems(voiceId);
  if (Number.isFinite(opts.limit)) {
    items = items.slice(0, opts.limit);
  }
  console.log(`Tổng số file cần xử lý: ${items.length}`);

  const voiceDir = path.join(opts.outDir, voiceId);
  fs.mkdirSync(voiceDir, { recursive: true });

  // Tạo sẵn toàn bộ thư mục con để worker không bị xung đột
  const dirs = new Set(items.map((item) => path.join(voiceDir, item.initial)));
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let cursor = 0;
  let downloaded = 0;
  let skipped = 0;
  const failed = [];
  const manifestEntries = new Array(items.length);

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;

      const item = items[idx];
      const destPath = path.join(voiceDir, item.initial, `${item.final}_${item.tone}.mp3`);

      if (!opts.force && fs.existsSync(destPath)) {
        const stat = fs.statSync(destPath);
        if (stat.size > 0) {
          skipped++;
          manifestEntries[idx] = { ...item, bytes: stat.size };
          continue;
        }
      }

      try {
        const buf = await fetchBufferWithRetry(item.url);
        fs.writeFileSync(destPath, buf);
        downloaded++;
        manifestEntries[idx] = { ...item, bytes: buf.length };
      } catch (err) {
        failed.push({ ...item, error: err.message });
      }

      if (opts.delayMs > 0) {
        await new Promise((r) => setTimeout(r, opts.delayMs));
      }

      const done = downloaded + skipped + failed.length;
      if (done % 500 === 0 || done === items.length) {
        console.log(
          `[${voiceId}] Tiến độ: ${done}/${items.length} (tải mới: ${downloaded}, bỏ qua: ${skipped}, lỗi: ${failed.length})`
        );
      }
    }
  }

  const workers = Array.from({ length: opts.concurrency }, () => worker());
  await Promise.all(workers);

  const validEntries = manifestEntries.filter(Boolean);
  const indexPath = path.join(voiceDir, 'index.json');
  fs.writeFileSync(indexPath, JSON.stringify(validEntries, null, 2), 'utf-8');

  const failedPath = path.join(voiceDir, 'failed.json');
  if (failed.length > 0) {
    fs.writeFileSync(failedPath, JSON.stringify(failed, null, 2), 'utf-8');
    console.warn(`Cảnh báo: có ${failed.length} file lỗi, đã ghi vào ${failedPath}`);
  } else if (fs.existsSync(failedPath)) {
    fs.unlinkSync(failedPath);
  }

  console.log(
    `Hoàn tất [${voiceId}]: ${validEntries.length} file hợp lệ (tải mới: ${downloaded}, có sẵn: ${skipped}, lỗi: ${failed.length}).`
  );
  console.log(`Index đã lưu tại: ${indexPath}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(`Thư mục đích: ${opts.outDir}`);
  console.log(`Giọng tải: ${opts.voices.join(', ')} | Concurrency: ${opts.concurrency}`);

  for (const voiceId of opts.voices) {
    await downloadVoice(voiceId, opts);
  }
}

main().catch((err) => {
  console.error('Lỗi:', err);
  process.exit(1);
});
