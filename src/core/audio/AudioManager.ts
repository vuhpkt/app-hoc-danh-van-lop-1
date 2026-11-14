/**
 * Quản lý Web Audio API Context & Audio Engine bridge
 */
import { webAudioEngine } from './WebAudioEngine';

export class AudioManager {
  private static instance: AudioManager;

  private constructor() {}

  public static getInstance(): AudioManager {
    if (!AudioManager.instance) {
      AudioManager.instance = new AudioManager();
    }
    return AudioManager.instance;
  }

  public init(): AudioContext {
    return webAudioEngine.getAudioContext();
  }

  public playClickSound(): void {
    webAudioEngine.playCue(780, 70);
  }

  public playSuccessChime(): void {
    webAudioEngine.playCue(523.25, 120);
    setTimeout(() => webAudioEngine.playCue(659.25, 120), 100);
    setTimeout(() => webAudioEngine.playCue(783.99, 250), 220);
  }


}

export const audioManager = AudioManager.getInstance();
