import test from 'node:test';
import assert from 'node:assert/strict';
import { audioDspProcessor } from '../src/core/audio/AudioDspProcessor.ts';

test('WSOLA preserves pitch and avoids impulses', async (t) => {
  await t.test('1. wsolaTimeStretch preserves pitch frequency without distortion', () => {
    const sr = 24000;
    const durMs = 200; // 200ms = 4800 mẫu
    const inputLen = Math.round(sr * (durMs / 1000));
    const input = new Float32Array(inputLen);

    // Sóng sin âm gốc 220Hz (quang phổ giọng cô giáo)
    const fundamentalFreq = 220;
    for (let i = 0; i < inputLen; i++) {
      input[i] = 0.5 * Math.sin((2 * Math.PI * fundamentalFreq * i) / sr);
    }

    // Kéo giãn 1.5x (tương đương tốc độ chậm 0.67x)
    const stretchFactor = 1.5;
    const stretched = audioDspProcessor.wsolaTimeStretch(input, sr, stretchFactor);

    // Kiểm tra bảo toàn cao độ: đếm chu kỳ qua zero-crossing rate
    let zcIn = 0;
    for (let i = 1; i < input.length; i++) {
      if ((input[i] >= 0 && input[i - 1] < 0) || (input[i] < 0 && input[i - 1] >= 0)) zcIn++;
    }
    let zcOut = 0;
    for (let i = 1; i < stretched.length; i++) {
      if ((stretched[i] >= 0 && stretched[i - 1] < 0) || (stretched[i] < 0 && stretched[i - 1] >= 0)) zcOut++;
    }

    const freqIn = (zcIn / 2) / (input.length / sr);
    const freqOut = (zcOut / 2) / (stretched.length / sr);

    const pitchDiff = Math.abs(freqIn - freqOut);
    assert.ok(
      pitchDiff < 5.0,
      `Độ lệch tần số pitch (${pitchDiff.toFixed(2)}Hz) phải < 5Hz (Input: ${freqIn.toFixed(1)}Hz, Output: ${freqOut.toFixed(1)}Hz)`
    );
  });

  await t.test('5. wsolaTimeStretch handles edge cases without throwing (empty, zero/negative, NaN, very short)', () => {
    const sr = 24000;
    // Empty array
    const emptyRes = audioDspProcessor.wsolaTimeStretch(new Float32Array(0), sr, 1.5);
    assert.equal(emptyRes.length, 0, 'Empty array should return empty array');

    // Negative / zero factor
    const normalSamples = new Float32Array(1000);
    for (let i = 0; i < 1000; i++) normalSamples[i] = 0.2 * Math.sin(i);
    const negRes = audioDspProcessor.wsolaTimeStretch(normalSamples, sr, -1.0);
    assert.equal(negRes.length, 0, 'Negative stretch factor should return empty array');
    const zeroRes = audioDspProcessor.wsolaTimeStretch(normalSamples, sr, 0);
    assert.equal(zeroRes.length, 0, 'Zero stretch factor should return empty array');

    // NaN / Infinity factor
    const nanRes = audioDspProcessor.wsolaTimeStretch(normalSamples, sr, NaN);
    assert.equal(nanRes.length, 0, 'NaN stretch factor should return empty array');

    // Very short input (< winSize)
    const shortSamples = new Float32Array(50);
    const shortRes = audioDspProcessor.wsolaTimeStretch(shortSamples, sr, 1.5);
    assert.equal(shortRes.length, 50, 'Very short input should safely return copy of samples');
  });

  await t.test('12. wsolaTimeStretch eliminates boundary cliff drops and start impulses across stretch factors', () => {
    const sr = 24000;

    // 1. Kiểm tra với tín hiệu hằng số 1.0: không bị gián đoạn hay rơi rụng ở 2 đầu
    const dcInput = new Float32Array(4800).fill(1.0);
    const dcStretched = audioDspProcessor.wsolaTimeStretch(dcInput, sr, 1.25);
    assert.equal(dcStretched[0], 1.0, 'Mẫu đầu tiên của tín hiệu hằng số phải là 1.0');
    assert.equal(dcStretched[dcStretched.length - 1], 1.0, 'Mẫu cuối cùng của tín hiệu hằng số phải là 1.0');

    // 2. Kiểm tra với sóng sin 220Hz qua nhiều hệ số kéo giãn (1.1, 1.25, 1.5, 1.7)
    const sinInput = new Float32Array(4800);
    for (let i = 0; i < 4800; i++) sinInput[i] = 0.5 * Math.sin((2 * Math.PI * 220 * i) / sr);

    for (const factor of [1.1, 1.25, 1.5, 1.7]) {
      const out = audioDspProcessor.wsolaTimeStretch(sinInput, sr, factor);
      let maxStep = 0;
      for (let i = 1; i < out.length; i++) {
        const step = Math.abs(out[i] - out[i - 1]);
        if (step > maxStep) maxStep = step;
      }
      assert.ok(
        maxStep < 0.05,
        `Hệ số ${factor}: Bước nhảy lớn nhất (${maxStep.toFixed(4)}) phải < 0.05 (không có cliff nổ)`
      );

      // Đảm bảo 3 mẫu cuối cùng không bị rơi rụng đột ngột về 0
      const last3 = out[out.length - 3];
      const last2 = out[out.length - 2];
      const last1 = out[out.length - 1];
      const tailPlummet = Math.abs(last3) > 0.05 && Math.abs(last2) < 1e-4 && Math.abs(last1) === 0;
      assert.ok(!tailPlummet, `Hệ số ${factor}: Đuôi không được bị ngắt cụt đột ngột về 0`);
    }
  });

});
