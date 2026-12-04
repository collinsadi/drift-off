import { encodeWav } from './wav';

// Sound out: voice clips, the two soft notes before a wake-up, and a silent loop that keeps the audio
// session open between prompts (without it, phones close the session and the next prompt may not play).

export interface Clip {
  buffer: AudioBuffer;
  /** Where the speech starts and how long it lasts, in seconds, with the silence at both ends left out. */
  from: number;
  duration: number;
  /** Brings every clip to the same peak, so lines play at one loudness. */
  gain: number;
}

export interface Meter {
  level(): number;
  close(): void;
}

let context: AudioContext | null = null;
let silence: HTMLAudioElement | null = null;
/** Everything sounding right now, so it can be cut short. */
const sounding = new Set<AudioScheduledSourceNode>();

function track(source: AudioScheduledSourceNode) {
  sounding.add(source);
  source.addEventListener('ended', () => sounding.delete(source));
}

function ensureContext(): AudioContext | null {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  context ??= Context ? new Context() : null;
  return context;
}

export const sound = {
  /** Opens the audio session. Browsers only allow this from a tap, so call it straight from one. */
  async unlock(): Promise<void> {
    const ctx = ensureContext();
    silence ??= Object.assign(new Audio(URL.createObjectURL(new Blob([encodeWav(new Float32Array(8000), 8000)], { type: 'audio/wav' }))), {
      loop: true
    });
    if (ctx && ctx.state !== 'running') await ctx.resume().catch(() => undefined);
  },

  /** Starts or stops the silent loop that holds the audio session open. Start it from a tap, like `unlock`. */
  keepAlive(on: boolean): void {
    if (on) void silence?.play().catch(() => undefined);
    else silence?.pause();
  },

  /** Reads a voice clip, finds where the speech starts and ends, and levels its loudness. */
  async decode(data: ArrayBuffer): Promise<Clip | null> {
    const ctx = ensureContext();
    if (!ctx) return null;
    try {
      const buffer = await ctx.decodeAudioData(data.slice(0));
      const samples = buffer.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < samples.length; i += 2) peak = Math.max(peak, Math.abs(samples[i]));
      const floor = Math.max(0.012, peak * 0.07);
      let first = 0;
      let last = samples.length - 1;
      while (first < last && Math.abs(samples[first]) < floor) first++;
      while (last > first && Math.abs(samples[last]) < floor) last--;
      const margin = buffer.sampleRate * 0.12;
      const from = Math.max(0, first - margin) / buffer.sampleRate;
      const to = Math.min(samples.length, last + margin * 2) / buffer.sampleRate;
      return { buffer, from, duration: Math.max(0.2, to - from), gain: peak > 0.02 ? Math.min(5, Math.max(0.5, 0.85 / peak)) : 1 };
    } catch {
      return null;
    }
  },

  /** Plays a clip at `gain` (1 is full level) and resolves when it ends. */
  async play(clip: Clip, gain: number): Promise<void> {
    const ctx = ensureContext();
    if (!ctx) return;
    if (ctx.state !== 'running') await ctx.resume().catch(() => undefined);
    await new Promise<void>((resolve) => {
      const source = ctx.createBufferSource();
      const volume = ctx.createGain();
      source.buffer = clip.buffer;
      volume.gain.value = gain * clip.gain;
      source.connect(volume).connect(ctx.destination);
      source.addEventListener('ended', () => resolve());
      track(source);
      source.start(0, clip.from, clip.duration);
      // A source that never reports its end must not stall the night.
      setTimeout(resolve, clip.duration * 1000 + 700);
    });
  },

  /** Two soft rising notes, so the wake-up voice never arrives out of silence. */
  async chime(): Promise<void> {
    tone(523.25, 0, 1.8, 0.11);
    tone(659.25, 0.55, 2, 0.11);
    await new Promise((resolve) => setTimeout(resolve, 2300));
  },

  /** A barely-there tick: the hand-release mode's way of saying "I have you". */
  tick(): void {
    tone(880, 0, 0.12, 0.035);
  },

  /** Cuts short whatever is sounding. */
  hush(): void {
    for (const source of sounding) source.stop();
    sounding.clear();
  },

  /** A tap on the microphone's signal that reads how loud the room is, from 0 to about 1. */
  meter(stream: MediaStream): Meter | null {
    const ctx = ensureContext();
    if (!ctx) return null;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    return {
      level() {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += sample * sample;
        return Math.sqrt(sum / samples.length);
      },
      close() {
        source.disconnect();
      }
    };
  }
};

function tone(frequency: number, delay: number, length: number, level: number) {
  const ctx = ensureContext();
  if (!ctx) return;
  const at = ctx.currentTime + delay;
  const oscillator = ctx.createOscillator();
  const volume = ctx.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  volume.gain.setValueAtTime(0.0001, at);
  volume.gain.exponentialRampToValueAtTime(level, at + 0.06);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(volume).connect(ctx.destination);
  track(oscillator);
  oscillator.start(at);
  oscillator.stop(at + length + 0.05);
}
