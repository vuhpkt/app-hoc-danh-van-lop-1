import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import { audioDspProcessor, PLAYBACK_SPEED_LEVELS } from '../src/core/audio/AudioDspProcessor.ts';
import { INDEX_PATH } from '../src/core/audio/generatedPackManifest.ts';
import { LessonPlayer } from '../src/core/audio/LessonPlayer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

const SAMPLE_RATE = 24000;

function createMockAudioContext() {
  return {
    createBuffer(channels, length, sampleRate) {
      const chArrays = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData(ch) {
          return chArrays[ch];
        },
      };
    },
  };
}

test('Task 15.1: WSOLA 2.0 Pitch-Preserving & Anti-Buzz Time-Stretching (0.5x - 1.2x)', async (t) => {
  await t.test('1. Defines exact 8 YouTube-style playback speed levels from 0.5x to 1.2x', () => {
    assert.deepEqual(
      PLAYBACK_SPEED_LEVELS,
      [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2],
      'Phải hỗ trợ đúng 8 mức tốc độ từ 0.5x đến 1.2x'
    );
  });

  await t.test('2. Eliminates phase-cancellation buzz (rè tiếng) on low Vietnamese tones (115Hz) at 0.5x & 0.6x', () => {
    const durSec = 0.32;
    const len = Math.round(SAMPLE_RATE * durSec);
    const input = new Float32Array(len);
    const f0 = 115; // Tần số trầm của dấu huyền / dấu nặng (T0 ~ 8.7ms > maxDelta 5ms cũ)

    for (let i = 0; i < len; i++) {
      input[i] = 0.6 * Math.sin((2 * Math.PI * f0 * i) / SAMPLE_RATE);
    }

    for (const speed of [0.5, 0.6, 0.7, 0.8, 0.9, 1.1, 1.2]) {
      const stretchFactor = 1.0 / speed;
      const out = audioDspProcessor.wsolaTimeStretch(input, SAMPLE_RATE, stretchFactor);

      // Kiểm tra vùng ổn định ở giữa không bị sụt áp biên độ (comb-filtering / flutter)
      const margin = Math.round(SAMPLE_RATE * 0.04);
      const windowCheck = Math.round(SAMPLE_RATE / f0); // 1 chu kỳ
      let minLocalPeak = Infinity;
      let maxLocalPeak = 0;

      for (let start = margin; start + windowCheck < out.length - margin; start += windowCheck) {
        let localPeak = 0;
        for (let k = 0; k < windowCheck; k++) {
          const a = Math.abs(out[start + k]);
          if (a > localPeak) localPeak = a;
        }
        if (localPeak < minLocalPeak) minLocalPeak = localPeak;
        if (localPeak > maxLocalPeak) maxLocalPeak = localPeak;
      }

      // Biên độ đỉnh từng chu kỳ không được sụt giảm quá 12% so với0.6 (chống rè/rung biên độ)
      assert.ok(
        minLocalPeak >= 0.53 && maxLocalPeak <= 0.65,
        `Tốc độ ${speed}x: Sóng âm bị sụt biên độ gây rè (minPeak=${minLocalPeak.toFixed(3)}, maxPeak=${maxLocalPeak.toFixed(3)})`
      );
    }
  });

  await t.test('3. stretchAudioBufferForSpeed returns zero-copy at 1.0x and clean zero-clamped buffers for 0.5x..1.2x', () => {
    const ctx = createMockAudioContext();
    const len = Math.round(SAMPLE_RATE * 0.35);
    const buf = ctx.createBuffer(1, len, SAMPLE_RATE);
    const ch0 = buf.getChannelData(0);

    // Tín hiệu giọng nói mô phỏng có 30ms đầu/cuối êm và lõi sóng phức hợp (f0=210Hz + họa âm)
    for (let i = 0; i < len; i++) {
      const env = Math.sin((Math.PI * i) / (len - 1));
      ch0[i] =
        env *
        (0.45 * Math.sin((2 * Math.PI * 210 * i) / SAMPLE_RATE) +
          0.2 * Math.sin((2 * Math.PI * 420 * i) / SAMPLE_RATE) +
          0.1 * Math.sin((2 * Math.PI * 630 * i) / SAMPLE_RATE));
    }

    // 1.0x trả về chính xác tham chiếu buffer gốc (0ms CPU, 0 RAM mới)
    const sameBuf = audioDspProcessor.stretchAudioBufferForSpeed(buf, ctx, 1.0);
    assert.strictEqual(sameBuf, buf, 'Ở 1.0x phải trả về trực tiếp buffer gốc không sao chép');

    // Kiểm tra toàn bộ các mức còn lại
    for (const speed of PLAYBACK_SPEED_LEVELS) {
      if (speed === 1.0) continue;
      const stretched = audioDspProcessor.stretchAudioBufferForSpeed(buf, ctx, speed);
      const outData = stretched.getChannelData(0);

      const expectedLen = Math.round(len / speed);
      assert.ok(
        Math.abs(stretched.length - expectedLen) <= 2,
        `Tốc độ ${speed}x: độ dài (${stretched.length}) phải khớp tỷ lệ (${expectedLen})`
      );

      // 32 mẫu đầu và cuối phải bằng 0.0000 để tuyệt đối không nổ lụp bụp khi phát
      for (let i = 0; i < 32; i++) {
        assert.equal(outData[i], 0.0, `Tốc độ ${speed}x: mẫu đầu ${i} phải bằng 0`);
        assert.equal(
          outData[outData.length - 1 - i],
          0.0,
          `Tốc độ ${speed}x: mẫu cuối ${i} phải bằng 0`
        );
      }

      // Không có bước nhảy biên độ đột ngột (discontinuity / click) trên toàn bộ buffer
      let maxDeltaSample = 0;
      for (let i = 1; i < outData.length; i++) {
        const d = Math.abs(outData[i] - outData[i - 1]);
        if (d > maxDeltaSample) maxDeltaSample = d;
      }
      assert.ok(
        maxDeltaSample < 0.12,
        `Tốc độ ${speed}x: phát hiện bước nhảy biên độ gây nổ (${maxDeltaSample.toFixed(4)})`
      );
    }
  });
});

test('Task 15.2 & 15.3: Monotonic gaps', async (t) => {
  await t.test('2. Inter-word gap and intra-phoneme silence padding decrease strictly monotonically from 0.5x to 1.2x', () => {
    for (let i = 1; i < PLAYBACK_SPEED_LEVELS.length; i++) {
      const slower = PLAYBACK_SPEED_LEVELS[i - 1];
      const faster = PLAYBACK_SPEED_LEVELS[i];

      const wordGapSlower = LessonPlayer.calculateInterWordGap(slower);
      const wordGapFaster = LessonPlayer.calculateInterWordGap(faster);
      assert.ok(
        wordGapSlower > wordGapFaster,
        `Khoảng nghỉ giữa các từ ở ${slower}x (${wordGapSlower}ms) phải lớn hơn ở ${faster}x (${wordGapFaster}ms)`
      );

      const phonemeGapSlower = LessonPlayer.calculateStepGap(slower);
      const phonemeGapFaster = LessonPlayer.calculateStepGap(faster);
      assert.ok(
        phonemeGapSlower > phonemeGapFaster,
        `Khoảng nghỉ đánh vần ở ${slower}x (${phonemeGapSlower}ms) phải lớn hơn ở ${faster}x (${phonemeGapFaster}ms)`
      );
    }
  });

});

test('Task 15.4 & 15.5: YouTube-Style Speed Control UI & Real Voice Acoustic Smoothness', async (t) => {
  await t.test('1. KidControlBar implements 8-level YouTube speed popup (0.5x..1.2x) and [-]/[+] buttons', () => {
    const controlBarPath = path.join(rootDir, 'src', 'components', 'shared', 'KidControlBar.tsx');
    const content = fs.readFileSync(controlBarPath, 'utf-8');

    assert.ok(
      content.includes('PLAYBACK_SPEED_LEVELS'),
      'KidControlBar phải sử dụng PLAYBACK_SPEED_LEVELS (0.5x -> 1.2x)'
    );
    assert.ok(
      content.includes('data-testid="speed-menu-trigger"'),
      'KidControlBar phải có nút mở menu popup chọn tốc độ kiểu YouTube'
    );
    assert.ok(
      content.includes('aria-label="Giảm tốc độ đọc"') &&
        content.includes('aria-label="Tăng tốc độ đọc"'),
      'KidControlBar phải có cặp nút [-] và [+] chỉnh nhanh từng nấc 0.1x'
    );
  });

  await t.test('2. KidLearningPage & PhonicsBadgeModal default to 1.0x and apply live speed without stopping playback', () => {
    const pagePath = path.join(rootDir, 'src', 'pages', 'KidLearningPage.tsx');
    const pageContent = fs.readFileSync(pagePath, 'utf-8');

    assert.ok(
      pageContent.includes('useState<number>(1.0)') || pageContent.includes('useState<number>(1)'),
      'KidLearningPage phải đặt tốc độ mặc định là 1.0x'
    );
    assert.ok(
      pageContent.includes('LessonPlayer.setSpeed('),
      'KidLearningPage phải cập nhật trực tiếp spriteManager.setSpeed khi người dùng đổi tốc độ (live speed)'
    );

    const modalPath = path.join(rootDir, 'src', 'components', 'kid', 'PhonicsBadgeModal.tsx');
    const modalContent = fs.readFileSync(modalPath, 'utf-8');
    assert.ok(
      modalContent.includes('speed = 1.0') || modalContent.includes('speed = 1'),
      'PhonicsBadgeModal phải đặt tốc độ mặc định là 1.0x'
    );
    assert.ok(
      modalContent.includes('playSample(segment, speed'),
      'PhonicsBadgeModal phải truyền speed khi phát từng mẩu âm'
    );
    assert.ok(
      modalContent.includes('LessonPlayer.playSingleStep(phonics, step, speed'),
      'PhonicsBadgeModal phải truyền speed qua LessonPlayer.playSingleStep cho từng bước công thức'
    );
  });

  await t.test('3. Real Vietnamese voice clips ("ương", "óc", "ui") stretch smoothly at 0.5x, 0.6x, 0.8x, 1.2x without clipping or pops', () => {
    const ctx = createMockAudioContext();
    const index = JSON.parse(fs.readFileSync(path.join(rootDir, 'public', INDEX_PATH), 'utf8'));
    for (const file of ['ương', 'óc', 'ui']) {
      const { p, o, l } = index.syllables[file];
      const pack = fs.readFileSync(path.join(rootDir, 'public', index.packs[p].url));
      const pcm = execFileSync(ffmpegPath, ['-v', 'error', '-f', 'mp3', '-i', 'pipe:0', '-ar', String(SAMPLE_RATE), '-ac', '1', '-f', 's16le', 'pipe:1'], {
        input: pack.subarray(o, o + l),
      });
      const sampleCount = pcm.length / 2;
      const baseAudioBuf = ctx.createBuffer(1, sampleCount, SAMPLE_RATE);
      const baseCh = baseAudioBuf.getChannelData(0);
      let baseMaxStep = 0;
      for (let i = 0; i < sampleCount; i++) {
        baseCh[i] = i < 64 ? 0.0 : pcm.readInt16LE(i * 2) / 32768.0;
        if (i > 0) {
          const d = Math.abs(baseCh[i] - baseCh[i - 1]);
          if (d > baseMaxStep) baseMaxStep = d;
        }
      }

      for (const speed of [0.5, 0.6, 0.8, 1.1, 1.2]) {
        const stretchedBuf = audioDspProcessor.stretchAudioBufferForSpeed(baseAudioBuf, ctx, speed);
        const out = stretchedBuf.getChannelData(0);

        let peak = 0;
        let maxStep = 0;
        for (let i = 0; i < out.length; i++) {
          const absV = Math.abs(out[i]);
          assert.ok(Number.isFinite(out[i]), `Mẫu thứ ${i} của ${file} ở ${speed}x phải hữu hạn`);
          if (absV > peak) peak = absV;
          if (i > 0) {
            const step = Math.abs(out[i] - out[i - 1]);
            if (step > maxStep) maxStep = step;
          }
        }

        assert.ok(
          peak >= 0.3 && peak <= 0.95,
          `Clip ${file} ở ${speed}x: biên độ đỉnh (${peak.toFixed(3)}) phải nằm trong vùng an toàn [0.30, 0.95]`
        );
        assert.ok(
          maxStep <= Math.max(0.35, baseMaxStep * 1.15),
          `Clip ${file} ở ${speed}x: bước nhảy mẫu (${maxStep.toFixed(3)}) không được vượt quá biên độ dốc tự nhiên của file gốc (${baseMaxStep.toFixed(3)})`
        );
        assert.equal(out[0], 0.0, `Mẫu đầu ${file} ở ${speed}x phải bằng 0`);
        assert.equal(out[out.length - 1], 0.0, `Mẫu cuối ${file} ở ${speed}x phải bằng 0`);
      }
    }
  });
});


