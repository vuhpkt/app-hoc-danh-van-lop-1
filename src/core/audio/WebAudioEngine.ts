class WebAudioEngine {
  private ctx: AudioContext | null = null;
  private isUnlocked = false;

  constructor() {
    this.setupAutoplayUnlock();
  }

  public getAudioContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtxClass();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch((err) => console.warn('AudioContext resume warning:', err));
    }

    return this.ctx;
  }

  /**
   * Tự động unlock AudioContext ngay khi có tương tác đầu tiên của người dùng
   */
  private setupAutoplayUnlock(): void {
    if (typeof window === 'undefined') return;
    const unlockHandler = () => {
      if (this.isUnlocked) return;
      try {
        const ctx = this.getAudioContext();
        if (ctx.state === 'suspended') {
          ctx.resume();
        }
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);

        this.isUnlocked = true;
        ['click', 'touchstart', 'touchend', 'keydown'].forEach((evt) =>
          window.removeEventListener(evt, unlockHandler)
        );
      } catch (e) {
        console.warn('Unlock audio context error:', e);
      }
    };

    ['click', 'touchstart', 'touchend', 'keydown'].forEach((evt) =>
      window.addEventListener(evt, unlockHandler, { once: true, passive: true })
    );
  }

  public playCue(frequency: number, durationMs: number): void {
    const ctx = this.getAudioContext();
    const start = ctx.currentTime;
    const end = start + durationMs / 1000;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.18, start + 0.003);
    gain.gain.setValueAtTime(0.18, end - 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(end);
  }
}

export const webAudioEngine = new WebAudioEngine();
