type VolumeScalar = number;

function clampVolume(value: number): VolumeScalar {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export class AudioEngine {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext {
    if (typeof window === "undefined") {
      throw new Error("AudioEngine requires a browser environment.");
    }
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (
          window as typeof window & {
            webkitAudioContext?: typeof AudioContext;
          }
        ).webkitAudioContext;
      if (!Ctx) {
        throw new Error("Web Audio API is not supported in this browser.");
      }
      this.ctx = new Ctx();
    }
    return this.ctx;
  }

  private playTone(options: {
    frequency: number;
    durationMs: number;
    volume: VolumeScalar;
    type?: OscillatorType;
  }): void {
    const ctx = this.getContext();
    const master = clampVolume(options.volume);
    if (master <= 0) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = options.type ?? "sine";
    osc.frequency.value = options.frequency;

    const now = ctx.currentTime;
    const duration = options.durationMs / 1000;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(master * 0.35, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  resumeIfSuspended(): Promise<void> {
    const ctx = this.getContext();
    if (ctx.state === "suspended") {
      return ctx.resume();
    }
    return Promise.resolve();
  }

  playBlockAlarm(masterVolume: number, channelVolume: number): void {
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    this.playTone({ frequency: 880, durationMs: 220, volume: v, type: "square" });
    window.setTimeout(() => {
      this.playTone({ frequency: 660, durationMs: 260, volume: v, type: "square" });
    }, 180);
  }

  playPomodoroStudyEnd(masterVolume: number, channelVolume: number): void {
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    this.playTone({ frequency: 523.25, durationMs: 160, volume: v });
    window.setTimeout(() => {
      this.playTone({ frequency: 783.99, durationMs: 220, volume: v });
    }, 140);
  }

  playPomodoroBreakEnd(masterVolume: number, channelVolume: number): void {
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    this.playTone({ frequency: 392, durationMs: 180, volume: v, type: "triangle" });
    window.setTimeout(() => {
      this.playTone({ frequency: 587.33, durationMs: 240, volume: v, type: "triangle" });
    }, 160);
  }

  playBreakAnimationCue(masterVolume: number, channelVolume: number): void {
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    this.playTone({ frequency: 440, durationMs: 120, volume: v, type: "sine" });
  }
}

export const audioEngine = new AudioEngine();
