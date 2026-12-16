import { describe, expect, it } from 'vitest';
import {
  compress,
  deEss,
  expand,
  fadeEdges,
  levelForListening,
  limit,
  loudness,
  master,
  peakDb,
  peakMomentaryLoudness,
  REFERENCE_LUFS,
  softTick,
  speechBounds,
  WAKE_VOICE_AT_S,
  wakeChime
} from '../src/lib/mastering';

const RATE = 48_000;

/** A repeatable stream of numbers in [0, 1). */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sine(hz: number, seconds: number, amplitude: number, rate = RATE): Float32Array {
  return Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / rate));
}

/** Band-limited noise: many sines at random phases between two frequencies, normalised to a peak. */
function band(low: number, high: number, seconds: number, peak: number, seed = 1): Float32Array {
  const random = seeded(seed);
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let k = 0; k < 60; k++) {
    const hz = low + (high - low) * random();
    const phase = 2 * Math.PI * random();
    for (let i = 0; i < out.length; i++) out[i] += Math.sin((2 * Math.PI * hz * i) / RATE + phase);
  }
  const top = out.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
  return out.map((sample) => (sample / top) * peak);
}

const rms = (samples: Float32Array) => 10 * Math.log10(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);
const join = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};
const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE));

/** Something like a whispered line: three breathy syllables, one ending on an "s", inside half a second of silence. */
function whisper(peak: number): Float32Array {
  const syllable = (seed: number) => {
    const breath = band(500, 4500, 0.26, 1, seed);
    return breath.map((sample, i) => sample * Math.sin((Math.PI * i) / breath.length));
  };
  const hiss = band(5500, 9500, 0.14, 1.4, 9);
  const line = join(syllable(2), silence(0.08), syllable(3), silence(0.08), syllable(4), hiss);
  const top = line.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
  return join(
    silence(0.5),
    line.map((sample) => (sample / top) * peak),
    silence(0.5)
  );
}

describe('loudness, as ITU-R BS.1770 measures it', () => {
  it('reads a full-scale 997 Hz sine as -3.01 LUFS, the standard’s own check, at 48 and 44.1 kHz', () => {
    expect(loudness(sine(997, 5, 1), RATE)).toBeCloseTo(-3.01, 1);
    expect(loudness(sine(997, 5, 1, 44_100), 44_100)).toBeCloseTo(-3.01, 1);
  });
  it('moves decibel for decibel with the level', () => {
    expect(loudness(sine(997, 5, 0.1), RATE)).toBeCloseTo(-23.01, 1);
  });
  it('leaves silence out of the measure, through its gates', () => {
    // Ungated, five seconds of silence would pull this to about -28.4. The blocks that straddle the end of the
    // tone still count, as the standard says, and cost a third of a decibel.
    const measured = loudness(join(sine(997, 2, 0.1), silence(5)), RATE);
    expect(measured).toBeLessThan(-23.01);
    expect(measured).toBeGreaterThan(-23.5);
  });
  it('calls silence silence', () => {
    expect(loudness(silence(1), RATE)).toBe(-Infinity);
    expect(loudness(new Float32Array(0), RATE)).toBe(-Infinity);
  });
});

describe('the mastering chain', () => {
  it('brings a quiet line and a loud one to the same loudness, under the ceiling', () => {
    for (const peak of [0.01, 0.9]) {
      const line = master(whisper(peak), RATE);
      expect(line).not.toBeNull();
      expect(loudness(line!, RATE)).toBeCloseTo(REFERENCE_LUFS, 0);
      expect(peakDb(line!)).toBeLessThanOrEqual(-2.99);
    }
  });
  it('trims the silence, keeping a breath of room at each end', () => {
    const input = whisper(0.2);
    const line = master(input, RATE)!;
    const spoken = input.length - 2 * 0.5 * RATE;
    expect(line.length).toBeGreaterThan(spoken);
    expect(line.length).toBeLessThan(spoken + 0.6 * RATE);
  });
  it('starts and ends at zero, so nothing clicks', () => {
    const line = master(whisper(0.3), RATE)!;
    expect(line[0]).toBe(0);
    expect(Math.abs(line[line.length - 1])).toBeLessThan(1e-4);
  });
  it('finds nothing to master in silence', () => {
    expect(master(silence(2), RATE)).toBeNull();
    expect(speechBounds(silence(1), RATE)).toBeNull();
  });
});

describe('the de-esser', () => {
  it('leaves a vowel alone', () => {
    const vowel = band(400, 2500, 1, 0.5);
    expect(Math.abs(rms(deEss(vowel, RATE)) - rms(vowel))).toBeLessThan(0.5);
  });
  it('turns a hiss down by at least 5 dB', () => {
    const hiss = band(6500, 9500, 1, 0.5);
    expect(rms(hiss) - rms(deEss(hiss, RATE))).toBeGreaterThan(5);
  });
});

describe('the dynamics', () => {
  it('lowers the hiss between words and leaves the words', () => {
    const word = band(300, 3000, 0.4, 0.3, 5);
    const gap = band(300, 8000, 0.4, 0.003, 6);
    const out = expand(join(word, gap, word), RATE, { thresholdDb: rms(word) - 24, ratio: 2, attackMs: 2, releaseMs: 120 });
    const part = (from: number, to: number) => out.subarray(Math.round(from * RATE), Math.round(to * RATE));
    expect(rms(gap) - rms(part(0.6, 0.8))).toBeGreaterThan(6);
    expect(Math.abs(rms(part(0.95, 1.15)) - rms(word))).toBeLessThan(1);
  });
  it('brings a loud syllable closer to a quiet one', () => {
    const quiet = band(300, 3000, 0.4, 0.05, 7);
    const loud = band(300, 3000, 0.4, 0.4, 8);
    const before = rms(loud) - rms(quiet);
    const out = compress(join(quiet, loud), RATE, { thresholdDb: rms(quiet) + 2, ratio: 2.5, attackMs: 6, releaseMs: 120 });
    const after = rms(out.subarray(Math.round(0.5 * RATE))) - rms(out.subarray(0, Math.round(0.4 * RATE)));
    expect(before - after).toBeGreaterThan(6);
  });
  it('holds every peak under the ceiling and leaves quiet sound untouched', () => {
    const loud = sine(440, 1, 1);
    expect(peakDb(limit(loud, RATE, -3))).toBeLessThanOrEqual(-2.99);
    const quiet = sine(440, 1, 0.2);
    expect(limit(quiet, RATE, -3)).toEqual(quiet);
  });
  it('fades the ends of a sound in and out', () => {
    const faded = fadeEdges(
      sine(440, 0.5, 0.5).map(() => 0.5),
      RATE,
      10,
      40
    );
    expect(faded[0]).toBe(0);
    expect(faded[Math.round(0.005 * RATE)]).toBeCloseTo(0.25, 2);
    expect(faded[faded.length - 1]).toBeLessThan(0.001);
    expect(faded[Math.round(0.25 * RATE)]).toBe(0.5);
  });
});

describe('listening back to a recording', () => {
  it('brings a loud one down to the level asked for', () => {
    expect(loudness(levelForListening(band(200, 4000, 3, 0.9), RATE, -30), RATE)).toBeCloseTo(-30, 0);
  });
  it('raises a mumbled one, but by no more than 12 dB', () => {
    const mumble = band(200, 4000, 3, 0.01);
    const before = loudness(mumble, RATE);
    expect(loudness(levelForListening(mumble, RATE, -30), RATE) - before).toBeCloseTo(12, 0);
  });
});

describe('the app’s own sounds', () => {
  const chime = wakeChime(RATE);
  const at = (from: number, to: number) => peakMomentaryLoudness(chime.subarray(Math.round(from * RATE), Math.round(to * RATE)), RATE);

  it('levels the wake-up chime so its loudest moment is the reference', () => {
    expect(peakMomentaryLoudness(chime, RATE)).toBeCloseTo(REFERENCE_LUFS, 1);
    expect(peakDb(chime)).toBeLessThan(-6);
  });
  it('starts the wake-up near silence and rises, phrase by phrase', () => {
    const first = at(0, 1.2);
    const second = at(1.5, 2.7);
    const third = at(3, 4.5);
    expect(third - first).toBeGreaterThan(15);
    expect(second).toBeGreaterThan(first + 5);
    expect(third).toBeGreaterThan(second + 5);
  });
  it('lets the voice in after the last note is struck', () => {
    expect(WAKE_VOICE_AT_S).toBeGreaterThan(3.84);
    expect(chime.length / RATE).toBeGreaterThan(WAKE_VOICE_AT_S);
  });
  it('makes the tick a single soft note at the same reference', () => {
    const tick = softTick(RATE);
    expect(peakMomentaryLoudness(tick, RATE)).toBeCloseTo(REFERENCE_LUFS, 1);
    expect(tick.length / RATE).toBeCloseTo(0.6, 2);
  });
});
