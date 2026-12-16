import { master, softTick, WAKE_VOICE_AT_S, wakeChime } from './mastering';
import { encodeWav } from './wav';

// Sound out: the voice lines, the wake-up chime, the by-hand tick, and a silent loop that keeps the audio
// session open between them (without it, phones close the session and the next line may not play).
//
// Every line is mastered when it is loaded (`src/lib/mastering.ts`), so each one arrives here at the same
// loudness. Playing it, the app only turns it down to the level its moment calls for, and shapes it with a
// fade in and a fade out, so nothing ever starts or stops abruptly.

export interface Clip {
  /** The mastered line: trimmed, cleaned and levelled. */
  buffer: AudioBuffer;
}

export interface Envelope {
  inMs: number;
  outMs: number;
}

export interface Meter {
  level(): number;
  close(): void;
}

let context: AudioContext | null = null;
let silence: HTMLAudioElement | null = null;
/** Where every sound goes. Swapped for a fresh one when sound is cut short, so the old one can fade out. */
let bus: GainNode | null = null;
/** Everything sounding right now, so it can be cut short. */
const sounding = new Set<AudioBufferSourceNode>();
const made = new WeakMap<AudioContext, { chime: AudioBuffer; tick: AudioBuffer }>();

function ensureContext(): AudioContext | null {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  // "playback" asks for larger buffers: no interest in low latency here, and far less risk of a crackle at night.
  context ??= Context ? new Context({ latencyHint: 'playback' }) : null;
  return context;
}

async function running(): Promise<AudioContext | null> {
  const ctx = ensureContext();
  if (ctx && ctx.state !== 'running') await ctx.resume().catch(() => undefined);
  return ctx;
}

function output(ctx: AudioContext): GainNode {
  if (!bus) {
    bus = ctx.createGain();
    bus.connect(ctx.destination);
  }
  return bus;
}

function bufferOf(ctx: AudioContext, samples: Float32Array): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.max(1, samples.length), ctx.sampleRate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

function ownSounds(ctx: AudioContext) {
  let sounds = made.get(ctx);
  if (!sounds) {
    sounds = { chime: bufferOf(ctx, wakeChime(ctx.sampleRate)), tick: bufferOf(ctx, softTick(ctx.sampleRate)) };
    made.set(ctx, sounds);
  }
  return sounds;
}

/** An S-shaped (raised-cosine) curve from `from` to `to`: slow to leave, quick through the middle, slow to arrive. */
function curve(from: number, to: number): Float32Array {
  return Float32Array.from({ length: 64 }, (_, i) => from + (to - from) * (0.5 - 0.5 * Math.cos((Math.PI * i) / 63)));
}

/** Plays a buffer at `gain` with its fades, and resolves when it ends. */
function start(ctx: AudioContext, buffer: AudioBuffer, gain: number, envelope: Envelope = { inMs: 0, outMs: 0 }): Promise<void> {
  return new Promise<void>((resolve) => {
    const source = ctx.createBufferSource();
    const shape = ctx.createGain();
    source.buffer = buffer;
    source.connect(shape).connect(output(ctx));
    const at = ctx.currentTime + 0.03;
    const length = buffer.duration;
    // A line shorter than its two fades gets shorter fades, in the same proportion, with a sliver between
    // them: two curves may not overlap, and rounding must not make them.
    const squeeze = Math.min(1, (0.98 * length) / Math.max(0.001, (envelope.inMs + envelope.outMs) / 1000));
    const fadeIn = (envelope.inMs / 1000) * squeeze;
    const fadeOut = (envelope.outMs / 1000) * squeeze;
    try {
      shape.gain.value = fadeIn > 0 ? 0 : gain;
      if (fadeIn > 0) shape.gain.setValueCurveAtTime(curve(0, gain), at, fadeIn);
      if (fadeOut > 0) shape.gain.setValueCurveAtTime(curve(gain, 0), at + length - fadeOut, fadeOut);
    } catch {
      // A browser that refuses the curves plays the line plainly, at its level.
      shape.gain.cancelScheduledValues(0);
      shape.gain.value = gain;
    }
    source.addEventListener('ended', () => {
      sounding.delete(source);
      resolve();
    });
    sounding.add(source);
    source.start(at);
    // A source that never reports its end must not stall the night.
    setTimeout(resolve, (length + 0.03) * 1000 + 700);
  });
}

export const sound = {
  /** Opens the audio session. Browsers only allow this from a tap, so call it straight from one. */
  async unlock(): Promise<void> {
    silence ??= Object.assign(new Audio(URL.createObjectURL(new Blob([encodeWav(new Float32Array(8000), 8000)], { type: 'audio/wav' }))), {
      loop: true
    });
    await running();
  },

  /** Starts or stops the silent loop that holds the audio session open. Start it from a tap, like `unlock`. */
  keepAlive(on: boolean): void {
    if (on) void silence?.play().catch(() => undefined);
    else silence?.pause();
  },

  /** Reads a voice clip and masters it. Null if it cannot be read, or holds no speech. */
  async decode(data: ArrayBuffer): Promise<Clip | null> {
    const ctx = ensureContext();
    if (!ctx) return null;
    try {
      const decoded = await ctx.decodeAudioData(data.slice(0));
      const mono = new Float32Array(decoded.length);
      for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
        const samples = decoded.getChannelData(channel);
        for (let i = 0; i < samples.length; i++) mono[i] += samples[i] / decoded.numberOfChannels;
      }
      const mastered = master(mono, decoded.sampleRate);
      return mastered ? { buffer: bufferOf(ctx, mastered) } : null;
    } catch {
      return null;
    }
  },

  /** Plays a mastered clip at `gain` (1 is the reference loudness), with its fades, and resolves when it ends. */
  async play(clip: Clip, gain: number, envelope: Envelope): Promise<void> {
    const ctx = await running();
    if (ctx) await start(ctx, clip.buffer, gain, envelope);
  },

  /**
   * The wake-up: soft notes that rise from near silence, in pitch and in level. Resolves when the voice
   * should come in; the last note rings on under it.
   */
  async chime(gain: number): Promise<void> {
    const ctx = await running();
    if (!ctx) return;
    void start(ctx, ownSounds(ctx).chime, gain);
    await new Promise((resolve) => setTimeout(resolve, WAKE_VOICE_AT_S * 1000));
  },

  /** A barely-there note: the by-hand mode's way of saying "I have you". */
  tick(gain: number): void {
    const ctx = ensureContext();
    if (ctx?.state === 'running') void start(ctx, ownSounds(ctx).tick, gain);
  },

  /** Cuts short whatever is sounding, with a fade of a tenth of a second rather than a click. */
  hush(): void {
    const ctx = context;
    const fading = bus;
    const stopping = [...sounding];
    sounding.clear();
    bus = null;
    if (!ctx || !fading) return;
    const now = ctx.currentTime;
    fading.gain.setTargetAtTime(0, now, 0.025);
    for (const source of stopping) {
      try {
        source.stop(now + 0.15);
      } catch {
        // Already stopped.
      }
    }
    setTimeout(() => fading.disconnect(), 400);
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
