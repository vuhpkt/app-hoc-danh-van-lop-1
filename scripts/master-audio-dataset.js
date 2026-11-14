/**
 * scripts/master-audio-dataset.js
 *
 * HỆ THỐNG TỰ ĐỘNG HÓA LÀM CHỦ ÂM THANH (AUTOMATED PEDAGOGICAL AUDIO MASTERING)
 * NGUỒN BẤT BIẾN: raw-audio-backup/ (các mẩu âm chuẩn SGK Tiếng Việt 1 từ vietsyllables-audio)
 *
 * CÁC TIÊU CHUẨN SƯ PHẠM LỚP 1 ĐƯỢC THI CÔNG:
 * 1. Nhóm vần mở / vang (như "vui", "lo", "em", "chim", "cây", "cô"):
 *    Kéo giãn đạt dải vàng 300ms - 340ms (WSOLA atempo, sàn an toàn 0.58).
 * 2. Nhóm vần khép tắc p, t, c, ch (như "học", "bắt", "sạch", "vịt", "gập", "ích"):
 *    Kéo giãn đạt 220ms - 250ms (WSOLA atempo, sàn an toàn 0.50).
 * 3. Chuẩn hóa biên độ đỉnh (Peak Normalization):
 *    100% mẩu âm đạt chuẩn 0.86 ± 0.02 (-1.3dBFS, dải an toàn [0.84, 0.88]).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = path.join(__dirname, '..');
const BACKUP_DIR = path.join(ROOT_DIR, 'raw-audio-backup');
const RAW_AUDIO_DIR = path.join(ROOT_DIR, 'raw-audio');
const TEMP_DIR = path.join(ROOT_DIR, 'temp_master_audio');
const MANIFEST_FILE = path.join(RAW_AUDIO_DIR, 'manifest.json');

const SAMPLE_RATE = 24000;
const MP3_ATTENUATION_FACTOR = 0.9498; // Tỷ lệ bù nén MP3 của libmp3lame
const TARGET_PEAK = 0.86;
const TARGET_PEAK_MIN = 0.84;
const TARGET_PEAK_MAX = 0.88;
const WSOLA_FLOOR_OPEN = 0.58;
const WSOLA_FLOOR_STOP = 0.50;

function safeCopyFileSync(src, dest, retries = 5, delayMs = 100) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const data = fs.readFileSync(src);
      fs.writeFileSync(dest, data);
      return;
    } catch (err) {
      if (attempt === retries) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delayMs);
    }
  }
}

function createWavHeader(dataLength, sampleRate = SAMPLE_RATE) {
  const buffer = Buffer.alloc(44);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataLength, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataLength, 40);
  return buffer;
}

function extractPcmFromWav(wavBuffer) {
  let offset = 12;
  let dataOffset = -1;
  let dataSize = 0;
  while (offset < wavBuffer.length - 8) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = chunkSize;
      break;
    }
    offset += 8 + chunkSize;
  }
  if (dataOffset === -1) {
    throw new Error('Could not find data chunk in WAV file');
  }
  const sampleCount = Math.floor(dataSize / 2);
  const samples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = wavBuffer.readInt16LE(dataOffset + i * 2) / 32768.0;
  }
  return { samples, sampleCount, duration: sampleCount / SAMPLE_RATE };
}

function isClosedStopRhyme(text, key) {
  const clean = text.toLowerCase().trim();
  // Vần hoặc từ kết thúc bằng phụ âm tắc vô thanh p, t, c, ch
  return (
    clean.endsWith('p') ||
    clean.endsWith('t') ||
    clean.endsWith('c') ||
    clean.endsWith('ch')
  );
}

async function main() {
  console.log('='.repeat(80));
  console.log('🎛️  HỆ THỐNG LÀM CHỦ ÂM THANH SƯ PHẠM TỰ ĐỘNG (AUTOMATED AUDIO MASTERING)');
  console.log(`📂 Nguồn gốc bất biến: ${BACKUP_DIR}`);
  console.log(`📂 Thư mục đích:       ${RAW_AUDIO_DIR}`);
  console.log('='.repeat(80));

  if (!fs.existsSync(BACKUP_DIR)) {
    console.error(`❌ Không tìm thấy thư mục nguồn bất biến ${BACKUP_DIR}!`);
    process.exit(1);
  }
  if (!fs.existsSync(RAW_AUDIO_DIR)) {
    fs.mkdirSync(RAW_AUDIO_DIR, { recursive: true });
  }
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }

  if (!fs.existsSync(MANIFEST_FILE)) {
    console.error(`❌ Không tìm thấy manifest nguồn ${MANIFEST_FILE}!`);
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf-8'));
  console.log(`🔍 Nạp thành công manifest với ${manifest.length} mục âm thanh.`);

  // Fail-fast trước khi xử lý: kiểm tra 100% file trong manifest phải tồn tại ở raw-audio-backup/
  const missingBackups = [];
  for (const item of manifest) {
    const backupPath = path.join(BACKUP_DIR, item.filename);
    if (!fs.existsSync(backupPath) || fs.statSync(backupPath).size <= 0) {
      missingBackups.push(item.filename);
    }
  }
  if (missingBackups.length > 0) {
    console.error(`❌ FAIL-FAST: Thiếu hoặc rỗng ${missingBackups.length} file nguồn trong ${BACKUP_DIR}:`);
    for (const f of missingBackups.slice(0, 10)) console.error(`   - ${f}`);
    process.exit(1);
  }

  // Xóa mọi file .mp3 cũ còn sót trong raw-audio/ không nằm trong manifest để tránh tái sử dụng file stale
  const manifestFilenames = new Set(manifest.map((m) => m.filename));
  for (const entry of fs.readdirSync(RAW_AUDIO_DIR)) {
    if (entry.endsWith('.mp3') && !manifestFilenames.has(entry)) {
      fs.unlinkSync(path.join(RAW_AUDIO_DIR, entry));
    }
  }

  let stretchedOpenCount = 0;
  let stretchedStopCount = 0;
  let fineTunedPeakCount = 0;
  let wsolaFloorClampedCount = 0;
  let minObservedPeak = Infinity;
  let maxObservedPeak = 0;
  let minFinalDurMs = Infinity;
  let maxFinalDurMs = 0;

  console.log(`\n--- BƯỚC 1: MASTERING ${manifest.length} MẨU ÂM VỚI WSOLA & CHUẨN HÓA ĐỈNH (-1.3dBFS) ---`);

  for (let i = 0; i < manifest.length; i++) {
    const item = manifest[i];
    const backupPath = path.join(BACKUP_DIR, item.filename);
    const destPath = path.join(RAW_AUDIO_DIR, item.filename);

    if (!fs.existsSync(backupPath) || fs.statSync(backupPath).size <= 0) {
      console.error(`❌ FAIL-FAST: Không tìm thấy hoặc file rỗng: ${backupPath}`);
      process.exit(1);
    }

    const tempRawWav = path.join(TEMP_DIR, `step1_raw_${i}.wav`);
    const tempStretchedWav = path.join(TEMP_DIR, `step1_stretch_${i}.wav`);
    const tempNormWav = path.join(TEMP_DIR, `step1_norm_${i}.wav`);
    const tempMp3 = path.join(TEMP_DIR, `step1_out_${i}.mp3`);
    const tempVerifyWav = path.join(TEMP_DIR, `step1_verify_${i}.wav`);

    // 1. Giải mã file gốc từ backup sang PCM WAV 24000Hz
    execSync(`"${ffmpegPath}" -y -i "${backupPath}" -ar ${SAMPLE_RATE} -ac 1 -c:a pcm_s16le "${tempRawWav}"`, { stdio: 'pipe' });
    const rawBuf = fs.readFileSync(tempRawWav);
    const { samples: sRaw, sampleCount: nRaw } = extractPcmFromWav(rawBuf);

    // Xóa cứng 64 mẫu đầu chống MP3 decoder header pop
    for (let s = 0; s < Math.min(64, nRaw); s++) sRaw[s] = 0.0;

    // Đo thời lượng nói thực tế (Active Speech Duration) với ngưỡng 0.008 (-42dB)
    let s0 = 0;
    for (let s = 64; s < nRaw; s++) {
      if (Math.abs(sRaw[s]) >= 0.008) {
        s0 = s;
        break;
      }
    }
    let s1 = nRaw - 1;
    for (let s = nRaw - 1; s >= 64; s--) {
      if (Math.abs(sRaw[s]) >= 0.008) {
        s1 = s;
        break;
      }
    }
    const origActiveDurMs = Math.max(0, ((s1 - s0) / SAMPLE_RATE) * 1000);

    // Xác định phân loại sư phạm
    const isStop = isClosedStopRhyme(item.text, item.key);
    const isConsonant = item.key.startsWith('am_dau__');
    const isWordOrRime = item.key.startsWith('tu__') || item.key.startsWith('van__') || isConsonant;

    let stretchFactor = 1.0;
    let actionDesc = 'giữ nguyên thời lượng';

    if (isStop && isWordOrRime && !isConsonant) {
      // Nhóm vần khép tắc: dải vàng 220ms - 250ms
      if (origActiveDurMs > 0 && origActiveDurMs < 220) {
        const rawFactor = origActiveDurMs / 232;
        stretchFactor = Math.max(WSOLA_FLOOR_STOP, rawFactor); // Mục tiêu ~232ms, sàn atempo >= 0.50
        if (rawFactor < WSOLA_FLOOR_STOP) wsolaFloorClampedCount++;
        stretchedStopCount++;
        actionDesc = `kéo giãn khép tắc -> 220-250ms (factor ${stretchFactor.toFixed(3)})`;
      }
    } else if (isWordOrRime) {
      // Nhóm vần mở / vang / âm đầu (bờ, cờ, dờ, gờ, ngờ...): dải vàng 300ms - 340ms
      if (origActiveDurMs > 0 && origActiveDurMs < 300) {
        const rawFactor = origActiveDurMs / 312;
        stretchFactor = Math.max(WSOLA_FLOOR_OPEN, rawFactor); // Mục tiêu ~312ms, sàn an toàn 0.58
        if (rawFactor < WSOLA_FLOOR_OPEN) wsolaFloorClampedCount++;
        stretchedOpenCount++;
        actionDesc = `kéo giãn mở/vang/âm đầu -> 300-340ms (factor ${stretchFactor.toFixed(3)})`;
      }
    }

    // Áp dụng bộ lọc WSOLA (atempo) nếu cần kéo giãn
    if (Math.abs(stretchFactor - 1.0) > 0.015) {
      execSync(
        `"${ffmpegPath}" -y -i "${backupPath}" -filter:a "atempo=${stretchFactor.toFixed(4)}" -ar ${SAMPLE_RATE} -ac 1 -c:a pcm_s16le "${tempStretchedWav}"`,
        { stdio: 'pipe' }
      );
    } else {
      fs.copyFileSync(tempRawWav, tempStretchedWav);
    }

    // Đọc mẫu PCM sau khi kéo giãn
    const stretchedBuf = fs.readFileSync(tempStretchedWav);
    const { samples: sStretched, sampleCount: nStretched } = extractPcmFromWav(stretchedBuf);
    for (let s = 0; s < Math.min(64, nStretched); s++) sStretched[s] = 0.0;

    // Tìm biên độ đỉnh thực tế
    let peakBeforeNorm = 0.0;
    for (let s = 64; s < nStretched; s++) {
      const absV = Math.abs(sStretched[s]);
      if (absV > peakBeforeNorm) peakBeforeNorm = absV;
    }

    // Chuẩn hóa biên độ đỉnh về 0.86 (kèm bù suy giảm MP3)
    const targetPcmPeak = TARGET_PEAK / MP3_ATTENUATION_FACTOR;
    let normFactor = peakBeforeNorm > 0 ? targetPcmPeak / peakBeforeNorm : 1.0;

    // Ghi file WAV PCM chuẩn hóa
    const writeNormalizedWav = (factor) => {
      const pcmBytes = Buffer.alloc(nStretched * 2);
      for (let s = 0; s < nStretched; s++) {
        const val = Math.max(-1.0, Math.min(1.0, sStretched[s] * factor));
        pcmBytes.writeInt16LE(Math.round(val * 32767), s * 2);
      }
      const header = createWavHeader(pcmBytes.length, SAMPLE_RATE);
      fs.writeFileSync(tempNormWav, Buffer.concat([header, pcmBytes]));
    };

    writeNormalizedWav(normFactor);

    // Nén MP3 chuẩn 160k
    execSync(
      `"${ffmpegPath}" -y -i "${tempNormWav}" -ar ${SAMPLE_RATE} -c:a libmp3lame -b:a 160k "${tempMp3}"`,
      { stdio: 'pipe' }
    );

    // Giải mã kiểm tra biên độ đỉnh thực tế của file MP3
    execSync(
      `"${ffmpegPath}" -y -i "${tempMp3}" -ar ${SAMPLE_RATE} -ac 1 -c:a pcm_s16le "${tempVerifyWav}"`,
      { stdio: 'pipe' }
    );
    let verifyBuf = fs.readFileSync(tempVerifyWav);
    let { samples: sVer, sampleCount: nVer } = extractPcmFromWav(verifyBuf);
    let decodedMp3Peak = 0.0;
    for (let s = 64; s < nVer; s++) {
      const absV = Math.abs(sVer[s]);
      if (absV > decodedMp3Peak) decodedMp3Peak = absV;
    }

    // Nếu biên độ đỉnh bị lệch ngoài dung sai [0.84, 0.88], tinh chỉnh chính xác 100%
    if (decodedMp3Peak < TARGET_PEAK_MIN || decodedMp3Peak > TARGET_PEAK_MAX) {
      fineTunedPeakCount++;
      const correction = TARGET_PEAK / decodedMp3Peak;
      normFactor *= correction;
      writeNormalizedWav(normFactor);
      execSync(
        `"${ffmpegPath}" -y -i "${tempNormWav}" -ar ${SAMPLE_RATE} -c:a libmp3lame -b:a 160k "${tempMp3}"`,
        { stdio: 'pipe' }
      );
      execSync(
        `"${ffmpegPath}" -y -i "${tempMp3}" -ar ${SAMPLE_RATE} -ac 1 -c:a pcm_s16le "${tempVerifyWav}"`,
        { stdio: 'pipe' }
      );
      verifyBuf = fs.readFileSync(tempVerifyWav);
      const resVer = extractPcmFromWav(verifyBuf);
      sVer = resVer.samples;
      nVer = resVer.sampleCount;
      decodedMp3Peak = 0.0;
      for (let s = 64; s < nVer; s++) {
        const absV = Math.abs(sVer[s]);
        if (absV > decodedMp3Peak) decodedMp3Peak = absV;
      }
    }

    // Đo thời lượng nói thực tế cuối cùng
    let fs0 = 0;
    for (let s = 64; s < nVer; s++) {
      if (Math.abs(sVer[s]) >= 0.008) {
        fs0 = s;
        break;
      }
    }
    let fs1 = nVer - 1;
    for (let s = nVer - 1; s >= 64; s--) {
      if (Math.abs(sVer[s]) >= 0.008) {
        fs1 = s;
        break;
      }
    }
    const finalActiveDurMs = Math.max(0, ((fs1 - fs0) / SAMPLE_RATE) * 1000);

    if (
      !Number.isFinite(decodedMp3Peak) ||
      decodedMp3Peak < TARGET_PEAK_MIN ||
      decodedMp3Peak > TARGET_PEAK_MAX
    ) {
      console.error(
        `❌ FAIL-FAST: Peak của ${item.key} (${decodedMp3Peak.toFixed(4)}) ngoài ngưỡng [${TARGET_PEAK_MIN}, ${TARGET_PEAK_MAX}]!`
      );
      process.exit(1);
    }

    minObservedPeak = Math.min(minObservedPeak, decodedMp3Peak);
    maxObservedPeak = Math.max(maxObservedPeak, decodedMp3Peak);
    minFinalDurMs = Math.min(minFinalDurMs, finalActiveDurMs);
    maxFinalDurMs = Math.max(maxFinalDurMs, finalActiveDurMs);

    // Ghi đè file MP3 đã làm chủ vào raw-audio/
    safeCopyFileSync(tempMp3, destPath);

    process.stdout.write(
      `  [${String(i + 1).padStart(3, '0')}/${manifest.length}] ${item.key.padEnd(20)}: ${origActiveDurMs.toFixed(0)}ms ➔ ${finalActiveDurMs.toFixed(0)}ms | Peak: ${decodedMp3Peak.toFixed(3)} | ${actionDesc}\n`
    );

    // Dọn dẹp tệp tạm thời cho vòng lặp hiện tại
    for (const f of [tempRawWav, tempStretchedWav, tempNormWav, tempMp3, tempVerifyWav]) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {}
    }
  }

  console.log('='.repeat(80));
  console.log(`✅ Hoàn tất làm chủ ${manifest.length} mẩu âm:`);
  console.log(`   - Kéo giãn vần mở/vang (< 300ms ➔ 300-340ms):   ${stretchedOpenCount} mẩu âm`);
  console.log(`   - Kéo giãn vần khép tắc (< 220ms ➔ 220-250ms): ${stretchedStopCount} mẩu âm`);
  console.log(`   - Chạm sàn WSOLA (open ${WSOLA_FLOOR_OPEN} / stop ${WSOLA_FLOOR_STOP}): ${wsolaFloorClampedCount} mẩu âm`);
  console.log(`   - Tinh chỉnh biên độ đỉnh phản hồi:            ${fineTunedPeakCount} mẩu âm`);
  console.log(`   - Dải Peak thực tế:                            [${minObservedPeak.toFixed(4)}, ${maxObservedPeak.toFixed(4)}]`);
  console.log(`   - Dải Active Duration thực tế:                 [${minFinalDurMs.toFixed(0)}ms, ${maxFinalDurMs.toFixed(0)}ms]`);
  console.log('='.repeat(80));
}

main().catch((err) => {
  console.error('Fatal Mastering Error:', err);
  process.exit(1);
});
