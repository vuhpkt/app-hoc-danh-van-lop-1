import type { PhonicsBreakdown, Token } from '../../types/index.ts';
import { generateSpellingFormula } from '../parser/vietnamesePhonics.ts';
import type { PhonicsAnalysis } from '../parser/vietnamesePhonics.ts';
import { type AudioStepOptions, loadAudioIndex, readSample, resolveLearningSample } from './AudioLibrary.ts';
import { audioDspProcessor, AudioDspProcessor } from './AudioDspProcessor.ts';
import { webAudioEngine } from './WebAudioEngine.ts';

type Step = { label: string; options?: AudioStepOptions };
type Word = { text: string; breakdown?: PhonicsBreakdown; punctuationAfter?: string };

export class LessonPlayer {
  private static active: AbortController | undefined;
  private static speed = 1;
  private static buffers = new Map<string, AudioBuffer>();
  private static stretched = new Map<string, AudioBuffer>();

  public static calculateInterWordGap(speed = 0.8, punctuationAfter?: string): number {
    const clampedSpeed = Math.min(1.2, Math.max(0.5, Number.isFinite(speed) ? speed : 0.8));
    const baseGap =
      clampedSpeed <= 1.0
        ? Math.round(160 + (1 - clampedSpeed) * 750)
        : Math.max(60, Math.round(160 - (clampedSpeed - 1) * 400));
    if (!punctuationAfter) return baseGap;

    if (punctuationAfter === '\n' || /[.!?]/.test(punctuationAfter)) {
      return baseGap + 320;
    }
    if (/[,;:]/.test(punctuationAfter)) {
      return baseGap + 150;
    }
    return baseGap;
  }

  /**
   * Đóng gói tokens thành danh sách từ phát âm kèm thông tin dấu câu/ngắt dòng kế tiếp
   * Giữ nguyên vị trí index để highlight Karaoke chính xác 100%
   */
  public static packageTokensForPlayback(tokens: Token[]): Word[] {
    const words: Word[] = [];
    let currentSyllable: Word | undefined;
    for (const token of tokens) {
      if (token.type === 'syllable') {
        currentSyllable = { text: token.text, breakdown: token.phonics };
        words.push(currentSyllable);
      } else if (currentSyllable) {
        if (token.type === 'punctuation') {
          currentSyllable.punctuationAfter = token.text;
        } else if (token.type === 'newline') {
          currentSyllable.punctuationAfter = '\n';
        }
      }
    }

    return words;
  }

  public static calculateStepGap(speed: number): number {
    return speed <= 1 ? Math.round(80 + (1 - speed) * 850) : Math.max(25, Math.round(80 - (speed - 1) * 250));
  }

  public static setSpeed(speed: number): void {
    this.speed = AudioDspProcessor.normalizePlaybackSpeed(speed);
  }

  public static stop(): void {
    this.active?.abort();
    this.active = undefined;
  }

  private static start(run: (signal: AbortSignal) => Promise<void>): void {
    this.stop();
    const controller = new AbortController();
    this.active = controller;
    void run(controller.signal).finally(() => {
      if (this.active === controller) this.active = undefined;
    });
  }

  private static pause(ms: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted) return Promise.resolve();
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      signal.addEventListener('abort', done, { once: true });
    });
  }

  public static stepsForWord(phonics: PhonicsBreakdown): Step[] {
    const analysis = phonics as Partial<PhonicsAnalysis>;
    const metadata = analysis.stepMetadata ?? generateSpellingFormula(
      phonics.initialConsonant, phonics.rime, phonics.baseWord, phonics.tone, phonics.toneName, phonics.clean
    ).stepMetadata;
    return phonics.spellingFormula.map((label, i) => ({
      label,
      options: {
        component: metadata[i]?.role === 'initial' || metadata[i]?.role === 'rime' || metadata[i]?.role === 'tone',
        borrowChecked: metadata[i]?.isCheckedIntermediate,
        silent: Boolean(analysis.silentSteps?.[i] || metadata[i]?.silent),
      },
    }));
  }

  private static remember(cache: Map<string, AudioBuffer>, key: string, buffer: AudioBuffer, limit: number): AudioBuffer {
    cache.delete(key);
    cache.set(key, buffer);
    if (cache.size > limit) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    return buffer;
  }

  private static async playStep(step: Step, signal: AbortSignal, onError?: (error: unknown) => void): Promise<void> {
    if (signal.aborted || step.options?.silent) return;
    try {
      const ctx = webAudioEngine.getAudioContext();
      const index = await loadAudioIndex();
      const sample = resolveLearningSample(index, step.label, step.options);
      if (signal.aborted || !sample) return;

      const key = sample.key;
      let base = this.buffers.get(key);
      if (!base) {
        const bytes = await readSample(index, sample.entry);
        if (signal.aborted) return;
        base = await ctx.decodeAudioData(bytes);
      }
      if (signal.aborted) return;
      this.remember(this.buffers, key, base, 100);

      const speed = this.speed;
      const stretchKey = `${key}@${speed}`;
      const buffer = speed === 1 ? base : this.remember(this.stretched, stretchKey,
        this.stretched.get(stretchKey) ?? audioDspProcessor.stretchAudioBufferForSpeed(base, ctx, speed), 80);
      await this.playBuffer(ctx, buffer, signal);
    } catch (error) {
      if (!signal.aborted) {
        console.warn('Lỗi phát âm thanh:', error);
        onError?.(error);
      }
    }
  }

  private static playBuffer(ctx: AudioContext, buffer: AudioBuffer, signal: AbortSignal): Promise<void> {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    const start = ctx.currentTime + 0.025;
    const end = start + buffer.duration;
    const fade = Math.min(0.008, buffer.duration / 2);
    source.buffer = buffer;
    source.connect(gain).connect(ctx.destination);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(1, start + fade);
    gain.gain.setValueAtTime(1, end - fade);
    gain.gain.linearRampToValueAtTime(0, end);

    return new Promise((resolve, reject) => {
      const finish = () => {
        signal.removeEventListener('abort', cancel);
        source.onended = null;
        source.disconnect();
        gain.disconnect();
        resolve();
      };
      const cancel = () => {
        try { source.stop(); } catch { /* Source has already ended. */ }
        finish();
      };
      source.onended = finish;
      signal.addEventListener('abort', cancel, { once: true });
      try {
        source.start(start);
      } catch (error) {
        reject(error);
        finish();
      }
    });
  }

  public static playSample(label: string, speed: number, options?: AudioStepOptions, onDone?: () => void, onError?: (error: unknown) => void): void {
    this.setSpeed(speed);
    this.start(async signal => {
      await this.playStep({ label, options }, signal, onError);
      if (!signal.aborted) onDone?.();
    });
  }

  public static playSingleStep(phonics: PhonicsBreakdown, index: number, speed: number, onDone?: () => void, onError?: (error: unknown) => void): void {
    const step = this.stepsForWord(phonics)[index];
    if (step) this.playSample(step.label, speed, step.options, onDone, onError);
  }

  public static resolveNextResumeIndex(clickedWordIndex: number, totalWords: number): number {
    if (totalWords <= 0 || clickedWordIndex < 0) return 0;
    return clickedWordIndex + 1 < totalWords ? clickedWordIndex + 1 : 0;
  }

  public static playLesson(
    words: Word[],
    spelling: boolean,
    speed: number,
    onStep?: (word: number, step: number, label: string) => void,
    onDone?: () => void,
    onError?: (error: unknown) => void,
    startIndex = 0,
  ): void {
    this.playWords(words, word => spelling && word.breakdown ? this.stepsForWord(word.breakdown) : [{ label: word.text }],
      speed, onStep, onDone, onError, startIndex);
  }

  public static playBlend(
    labels: string[],
    speed: number,
    onStep: (index: number) => void,
    onDone: () => void,
    onError?: (error: unknown) => void,
  ): void {
    this.playWords([{ text: '' }], () => labels.map(label => ({ label })),
      speed, (_word, step) => onStep(step), onDone, onError);
  }

  private static playWords(
    words: Word[], getSteps: (word: Word) => Step[], speed: number,
    onStep?: (word: number, step: number, label: string) => void,
    onDone?: () => void, onError?: (error: unknown) => void, startIndex = 0,
  ): void {
    this.setSpeed(speed);
    const start = startIndex > 0 && startIndex < words.length ? Math.floor(startIndex) : 0;
    this.start(async signal => {
      for (let wordIndex = start; wordIndex < words.length; wordIndex++) {
        const word = words[wordIndex];
        const steps = getSteps(word);
        for (const [stepIndex, step] of steps.entries()) {
          if (signal.aborted) return;
          onStep?.(wordIndex, stepIndex, step.label);
          await this.playStep(step, signal, onError);
          if (stepIndex < steps.length - 1) {
            await this.pause(this.calculateStepGap(this.speed), signal);
          }
        }
        if (wordIndex < words.length - 1) {
          await this.pause(this.calculateInterWordGap(this.speed, word.punctuationAfter), signal);
        }
      }
      if (!signal.aborted) onDone?.();
    });
  }
}
