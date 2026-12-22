import type { AppSettings } from '../domain/models';

class GameFeedbackService {
  private audioCtx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        try {
          this.audioCtx = new Ctx();
        } catch {
          return null;
        }
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => undefined);
    }
    return this.audioCtx;
  }

  private playTone(
    freq: number,
    durationMs: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.08,
    endFreq?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      const duration = durationMs / 1000;

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(gainLevel, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Silently ignore audio errors
    }
  }

  private vibrate(pattern: number | number[]) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported vibration API
    }
  }

  cardSelect(settings: AppSettings) {
    if (settings.hapticsEnabled) this.vibrate(10);
    if (settings.soundEnabled) this.playTone(540, 40, 'triangle', 0.06, 620);
  }

  cardPass(settings: AppSettings) {
    if (settings.hapticsEnabled) this.vibrate(18);
    if (settings.soundEnabled) {
      this.playTone(420, 75, 'sine', 0.075, 680);
      setTimeout(() => this.playTone(680, 65, 'sine', 0.055, 760), 45);
    }
  }

  cardReject(settings: AppSettings) {
    if (settings.hapticsEnabled) this.vibrate([35, 25, 35]);
    if (settings.soundEnabled) this.playTone(230, 140, 'sawtooth', 0.05, 160);
  }

  fourOfAKind(settings: AppSettings) {
    if (settings.hapticsEnabled) this.vibrate([25, 35, 55]);
    if (settings.soundEnabled) {
      this.playTone(523.25, 110, 'triangle', 0.085);
      setTimeout(() => this.playTone(659.25, 110, 'triangle', 0.085), 95);
      setTimeout(() => this.playTone(783.99, 210, 'triangle', 0.095), 190);
    }
  }
}

export const gameFeedback = new GameFeedbackService();
