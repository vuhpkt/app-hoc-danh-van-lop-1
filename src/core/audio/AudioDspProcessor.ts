/**
 * 8 mức tốc độ phát chuẩn kiểu YouTube (từ 0.5x đến 1.2x, bước nhảy 0.1x, mặc định 1.0x)
 */
export const PLAYBACK_SPEED_LEVELS = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2] as const;
export type PlaybackSpeedLevel = (typeof PLAYBACK_SPEED_LEVELS)[number];

export interface BiquadFilterCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

export class AudioDspProcessor {
  private static instance: AudioDspProcessor;

  private constructor() {}

  public static getInstance(): AudioDspProcessor {
    if (!AudioDspProcessor.instance) {
      AudioDspProcessor.instance = new AudioDspProcessor();
    }
    return AudioDspProcessor.instance;
  }

  /**
   * Tính toán hệ số bộ lọc Biquad IIR theo công thức Audio EQ Cookbook của Robert Bristow-Johnson
   */
  public static calculateBiquad(
    type: 'highpass' | 'peaking' | 'highshelf',
    freq: number,
    sampleRate: number,
    q: number,
    gainDb: number
  ): BiquadFilterCoeffs {
    const clampedFreq = Math.max(10, Math.min(freq, sampleRate * 0.49));
    const w0 = (2 * Math.PI * clampedFreq) / sampleRate;
    const cosw0 = Math.cos(w0);
    const sinw0 = Math.sin(w0);
    const alpha = sinw0 / (2 * Math.max(0.01, q));
    const A = Math.pow(10, gainDb / 40);

    let b0 = 0, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;

    if (type === 'highpass') {
      b0 = (1 + cosw0) / 2;
      b1 = -(1 + cosw0);
      b2 = (1 + cosw0) / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosw0;
      a2 = 1 - alpha;
    } else if (type === 'peaking') {
      b0 = 1 + alpha * A;
      b1 = -2 * cosw0;
      b2 = 1 - alpha * A;
      a0 = 1 + alpha / A;
      a1 = -2 * cosw0;
      a2 = 1 - alpha / A;
    } else if (type === 'highshelf') {
      const sqrtA = Math.sqrt(A);
      b0 = A * ((A + 1) + (A - 1) * cosw0 + 2 * sqrtA * alpha);
      b1 = -2 * A * ((A - 1) + (A + 1) * cosw0);
      b2 = A * ((A + 1) + (A - 1) * cosw0 - 2 * sqrtA * alpha);
      a0 = (A + 1) - (A - 1) * cosw0 + 2 * sqrtA * alpha;
      a1 = 2 * ((A - 1) - (A + 1) * cosw0);
      a2 = (A + 1) - (A - 1) * cosw0 - 2 * sqrtA * alpha;
    }

    return {
      b0: b0 / a0,
      b1: b1 / a0,
      b2: b2 / a0,
      a1: a1 / a0,
      a2: a2 / a0,
    };
  }

  /**
   * Áp dụng bộ lọc Biquad IIR trên mảng Float32Array bằng cấu trúc Direct Form II Transposed
   * Cực kỳ ổn định và hiệu năng cao trong mọi môi trường (Node.js & Web)
   */
  public applyBiquadFilter(
    samples: Float32Array,
    coeffs: BiquadFilterCoeffs
  ): Float32Array {
    const len = samples.length;
    const out = new Float32Array(len);
    const { b0, b1, b2, a1, a2 } = coeffs;
    let d1 = 0;
    let d2 = 0;

    for (let i = 0; i < len; i++) {
      const x = samples[i];
      const y = b0 * x + d1;
      d1 = b1 * x - a1 * y + d2;
      d2 = b2 * x - a2 * y;
      out[i] = y;
    }

    return out;
  }

  /**
   * Soft-Knee Limiter chống clip méo biên độ khi cộng hưởng tần số
   */
  public applySoftLimiter(samples: Float32Array, targetPeak = 0.89): Float32Array {
    const len = samples.length;
    if (len === 0) return samples;
    const out = new Float32Array(len);

    let maxAmp = 0;
    for (let i = 0; i < len; i++) {
      const a = Math.abs(samples[i]);
      if (a > maxAmp) maxAmp = a;
    }

    if (maxAmp <= 0.001) return samples;

    const gain = targetPeak / Math.max(targetPeak, maxAmp);
    for (let i = 0; i < len; i++) {
      out[i] = samples[i] * gain;
    }
    return out;
  }

  /**
   * Chuẩn hóa tốc độ phát về một trong các mức hợp lệ trong dải [0.5, 1.2] (làm tròn 0.1x)
   */
  public static normalizePlaybackSpeed(speed: number): number {
    if (!Number.isFinite(speed)) return 1.0;
    const clamped = Math.min(1.2, Math.max(0.5, speed));
    return Math.round(clamped * 10) / 10;
  }

  /**
   * Thuật toán co giãn thời lượng bảo toàn cao độ WSOLA 2.0 (Waveform Similarity Overlap-Add)
   * Thiết kế theo kiến trúc Chromium AudioRendererAlgorithm (YouTube Playback Speed):
   * - Cửa sổ phân tích 32ms (chẵn mẫu) + bước nhảy tổng hợp 16ms (50% Constant Overlap-Add)
   * - Bán kính tìm kiếm maxDelta = 12ms bao phủ trọn chu kỳ cơ bản f0 xuống tới 83Hz (chống rè ở dấu huyền/nặng)
   * - Tương quan chéo chuẩn hóa kép (Normalized Cross-Correlation) + ngưỡng tĩnh chống trượt pha vùng lặng
   */
  public wsolaTimeStretch(
    samples: Float32Array,
    sampleRate: number,
    stretchFactor: number
  ): Float32Array {
    if (!samples || samples.length === 0) return new Float32Array(0);
    if (stretchFactor <= 0 || !Number.isFinite(stretchFactor)) return new Float32Array(0);
    if (Math.abs(stretchFactor - 1.0) < 0.01) return new Float32Array(samples);

    // Kích thước cửa sổ 32ms (chẵn mẫu để synHop = winSize / 2 đạt chuẩn Constant Overlap-Add = 1.0)
    let winSize = Math.max(64, Math.round(sampleRate * 0.032));
    if (winSize % 2 !== 0) winSize += 1;
    const synHop = winSize / 2;
    // Bán kính tìm kiếm 12ms bao phủ trọn chu kỳ pitch trầm (f0 >= 83Hz) không bị lệch pha gây rè
    const maxDelta = Math.max(16, Math.round(sampleRate * 0.012));

    const inputLen = samples.length;
    if (inputLen <= winSize) return new Float32Array(samples);

    const targetOutputLen = Math.round(inputLen * stretchFactor);
    if (targetOutputLen <= 0) return new Float32Array(0);
    const anaHop = synHop / stretchFactor;
    const numFrames = Math.max(1, Math.ceil((targetOutputLen - winSize) / synHop) + 1);

    const output = new Float32Array(targetOutputLen + winSize * 2);
    const weight = new Float32Array(targetOutputLen + winSize * 2);

    // Cửa sổ Hann đối xứng chuẩn
    const window = new Float32Array(winSize);
    for (let i = 0; i < winSize; i++) {
      window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
    }

    // Khởi tạo frame đầu tiên
    let tau = 0;
    for (let k = 0; k < winSize; k++) {
      output[k] += samples[k] * window[k];
      weight[k] += window[k];
    }

    // Độ dài vùng chồng lấp dùng để so khớp tương đồng pha
    const corrLen = synHop;

    for (let m = 1; m <= numFrames; m++) {
      const outPos = m * synHop;
      const nominalPos = Math.min(inputLen - winSize, Math.round(m * anaHop));
      const refStart = Math.min(inputLen - winSize, tau + synHop);

      const minD = Math.max(-maxDelta, -nominalPos);
      const maxD = Math.min(maxDelta, inputLen - winSize - nominalPos);

      // Tính năng lượng mẫu tham chiếu (vùng chồng lấp synHop)
      let normRef = 0;
      for (let k = 0; k < corrLen; k += 2) {
        const sRef = samples[refStart + k];
        normRef += sRef * sRef;
      }

      let fineBestDelta = 0;

      // Chỉ tìm kiếm dịch pha khi vùng tham chiếu có năng lượng âm thanh thực sự (tránh nhảy pha hỗn loạn ở vùng lặng)
      if (normRef > 1e-7 && maxD > minD) {
        let bestDelta = 0;
        let maxScore = -Infinity;

        const evalCoarseCandidate = (d: number) => {
          const candStart = nominalPos + d;
          let corr = 0;
          let normCand = 0;
          for (let k = 0; k < corrLen; k += 2) {
            const sCand = samples[candStart + k];
            const sRef = samples[refStart + k];
            corr += sCand * sRef;
            normCand += sCand * sCand;
          }
          const denom = Math.sqrt(normCand * normRef);
          const ncc = denom > 1e-8 ? corr / denom : 0;
          // Ưu tiên nhẹ vị trí gần nominalPos (d = 0) khi hai chu kỳ có độ tương đồng ngang nhau
          const score = ncc - 0.002 * (Math.abs(d) / maxDelta);
          if (score > maxScore) {
            maxScore = score;
            bestDelta = d;
          }
        };

        const coarseStart = minD % 2 === 0 ? minD : minD + 1;
        for (let d = coarseStart; d <= maxD; d += 2) {
          evalCoarseCandidate(d);
        }
        if (coarseStart > minD) evalCoarseCandidate(minD);
        if (maxD > coarseStart && (maxD - coarseStart) % 2 !== 0) evalCoarseCandidate(maxD);

        // Chỉ khóa pha mạnh khi tín hiệu có tính tuần hoàn rõ rệt của nguyên âm (maxScore >= 0.45)
        // Nếu là phụ âm xát vô thanh (s, tr, ch, kh) có tương quan thấp, giữ gần d = 0 để không tạo tiếng "rè" lặp chu kỳ
        if (maxScore >= 0.45) {
          fineBestDelta = bestDelta;
          let fineMaxScore = -Infinity;
          let normRefFine = 0;
          for (let k = 0; k < corrLen; k++) {
            const sRef = samples[refStart + k];
            normRefFine += sRef * sRef;
          }
          for (let d = bestDelta - 2; d <= bestDelta + 2; d++) {
            if (d >= minD && d <= maxD) {
              const candStart = nominalPos + d;
              let corr = 0;
              let normCand = 0;
              for (let k = 0; k < corrLen; k++) {
                const sCand = samples[candStart + k];
                const sRef = samples[refStart + k];
                corr += sCand * sRef;
                normCand += sCand * sCand;
              }
              const denom = Math.sqrt(normCand * normRefFine);
              const ncc = denom > 1e-8 ? corr / denom : 0;
              const score = ncc - 0.002 * (Math.abs(d) / maxDelta);
              if (score > fineMaxScore) {
                fineMaxScore = score;
                fineBestDelta = d;
              }
            }
          }
        }
      }

      tau = Math.max(0, Math.min(inputLen - winSize, nominalPos + fineBestDelta));

      for (let k = 0; k < winSize; k++) {
        output[outPos + k] += samples[tau + k] * window[k];
        weight[outPos + k] += window[k];
      }
    }

    const finalOutput = new Float32Array(targetOutputLen);
    for (let i = 0; i < targetOutputLen; i++) {
      finalOutput[i] = weight[i] > 1e-8 ? output[i] / weight[i] : samples[0];
    }
    if (weight[0] <= 1e-8) {
      finalOutput[0] = samples[0];
    }
    return finalOutput;
  }

  /**
   * Co giãn thời lượng một AudioBuffer theo tốc độ phát (0.5x -> 1.2x) mượt như YouTube:
   * - Ở 1.0x: trả về nguyên bản buffer gốc (zero-copy, 0ms CPU, 0 byte RAM mới)
   * - Ở các mức khác: chạy WSOLA 2.0 bảo toàn cao độ + làm mịn Cosine 10ms ở 2 đầu + Zero-Clamp 32 mẫu chống nổ bụp
   */
  public stretchAudioBufferForSpeed(
    buffer: AudioBuffer,
    ctx: Pick<AudioContext, 'createBuffer'>,
    speed: number
  ): AudioBuffer {
    if (!buffer || buffer.length === 0 || buffer.numberOfChannels === 0) {
      return buffer;
    }

    const normSpeed = AudioDspProcessor.normalizePlaybackSpeed(speed);
    if (Math.abs(normSpeed - 1.0) < 0.01) {
      return buffer;
    }

    const stretchFactor = 1.0 / normSpeed;
    const sampleRate = buffer.sampleRate;
    const channels = buffer.numberOfChannels;
    const targetLen = Math.max(1, Math.round(buffer.length * stretchFactor));
    const outBuffer = ctx.createBuffer(channels, targetLen, sampleRate);

    const fadeSamples = Math.min(
      Math.floor(sampleRate * 0.010), // 10ms Hann fade-in/out
      Math.floor(targetLen / 4)
    );
    const clampSamples = Math.min(32, Math.floor(targetLen / 8));

    for (let ch = 0; ch < channels; ch++) {
      const inData = buffer.getChannelData(ch);
      let stretched = this.wsolaTimeStretch(inData, sampleRate, stretchFactor);

      // Khi kéo giãn chậm (0.5x - 0.9x), lọc dịu dải tần cao (> 4.2kHz) để triệt tiêu cảm giác "rè" ở phụ âm xát
      if (normSpeed < 0.95) {
        const shelfGainDb = Math.max(-3.5, (normSpeed - 1.0) * 6.0);
        const deBuzzCoeffs = AudioDspProcessor.calculateBiquad(
          'highshelf',
          4200,
          sampleRate,
          0.707,
          shelfGainDb
        );
        stretched = this.applyBiquadFilter(stretched, deBuzzCoeffs);
      }

      // Bảo vệ chống vượt ngưỡng biên độ khi cộng hưởng pha
      stretched = this.applySoftLimiter(stretched, 0.92);

      const outData = outBuffer.getChannelData(ch);
      const copyLen = Math.min(targetLen, stretched.length);
      for (let i = 0; i < copyLen; i++) {
        outData[i] = stretched[i];
      }

      // Làm mịn 2 đầu bằng cửa sổ Cosine (Hann 10ms)
      for (let i = 0; i < fadeSamples; i++) {
        const factor = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
        outData[i] *= factor;
        outData[targetLen - 1 - i] *= factor;
      }

      // Kẹp cứng 32 mẫu đầu/cuối về 0.0000 triệt tiêu hoàn toàn tiếng nổ/click
      for (let i = 0; i < clampSamples; i++) {
        outData[i] = 0.0;
        outData[targetLen - 1 - i] = 0.0;
      }
    }

    return outBuffer;
  }

}

export const audioDspProcessor = AudioDspProcessor.getInstance();
