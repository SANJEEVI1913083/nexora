type VolumeScalar = number;

function clampVolume(value: number): VolumeScalar {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

// NEXORA-CONFIRMED: U5 — Web Audio API 4 independent volume controls exist
// NEXORA-FIX: U5 — master vol multiplication, break ambient, and channel-specific cues
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private ambientNoiseSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;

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
    soundOn: boolean;
    type?: OscillatorType;
  }): void {
    if (!options.soundOn) return;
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

  playBlockAlarm(masterVolume: number, channelVolume: number, soundOn: boolean = true): void {
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    this.playTone({ frequency: 880, durationMs: 220, volume: v, soundOn, type: "square" });
    window.setTimeout(() => {
      this.playTone({ frequency: 660, durationMs: 260, volume: v, soundOn, type: "square" });
    }, 180);
  }

  playPomodoroStudyEnd(masterVolume: number, channelVolume: number, soundOn: boolean = true): void {
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    this.playTone({ frequency: 523.25, durationMs: 160, volume: v, soundOn });
    window.setTimeout(() => {
      this.playTone({ frequency: 783.99, durationMs: 220, volume: v, soundOn });
    }, 140);
  }

  playPomodoroBreakEnd(masterVolume: number, channelVolume: number, soundOn: boolean = true): void {
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    this.playTone({ frequency: 392, durationMs: 180, volume: v, soundOn, type: "triangle" });
    window.setTimeout(() => {
      this.playTone({ frequency: 587.33, durationMs: 240, volume: v, soundOn, type: "triangle" });
    }, 160);
  }

  playBreakAnimationCue(masterVolume: number, channelVolume: number, soundOn: boolean = true): void {
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    this.playTone({ frequency: 440, durationMs: 120, volume: v, soundOn, type: "sine" });
  }

  playBreakAmbient(masterVolume: number, channelVolume: number, soundOn: boolean = true): void {
    this.stopBreakAmbient();
    if (!soundOn) return;
    
    const v = clampVolume(masterVolume) * clampVolume(channelVolume);
    if (v <= 0) return;

    const ctx = this.getContext();
    const bufferSize = 2 * ctx.sampleRate;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    
    // Generate Brown noise
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = output[i];
      output[i] *= 3.5; // compensate for low gain
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const gainNode = ctx.createGain();
    const now = ctx.currentTime;
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(v * 0.15, now + 1.5); // fade in gently

    noiseSource.connect(gainNode);
    gainNode.connect(ctx.destination);
    noiseSource.start(now);

    this.ambientNoiseSource = noiseSource;
    this.ambientGain = gainNode;
  }

  stopBreakAmbient(): void {
    if (this.ambientGain && this.ambientNoiseSource) {
      const ctx = this.getContext();
      const now = ctx.currentTime;
      this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, now);
      this.ambientGain.gain.linearRampToValueAtTime(0.0001, now + 1.0); // fade out gently
      this.ambientNoiseSource.stop(now + 1.0);
      this.ambientNoiseSource = null;
      this.ambientGain = null;
    }
  }
}

export const audioEngine = new AudioEngine();
