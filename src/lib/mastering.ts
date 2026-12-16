// The sound engineering: what is done to every voice line once, before a night, and the two sounds the app
// makes itself. These are pure functions on samples, with no browser in them, so they are tested in Node.
//
// A line goes through the chain a voice-over engineer would use, tuned for a whisper heard in the dark:
// rumble cut, silence trimmed, the hiss between words lowered, a warmer and less sibilant tone, the loudest
// syllables evened out, then every line brought to one loudness with its peaks held under a ceiling. How
// loud each sound then plays at night is set in `src/domain/levels.ts`, against that one loudness.

/** Every line is mastered to this loudness (LUFS, as ITU-R BS.1770 measures it): EBU R 128's reference. */
export const REFERENCE_LUFS = -23;

/** No mastered sample goes above this, in dB below full scale. */
const PEAK_CEILING_DB = -3;

/** Kept before the first word and after the last, so a line breathes in and out instead of starting on a consonant. */
const LEAD_IN_S = 0.15;
const TAIL_S = 0.35;

const dbToGain = (db: number) => 10 ** (db / 20);
const powerDb = (power: number) => 10 * Math.log10(power + 1e-12);

/** The pole of a one-pole smoother that settles in about `ms`. */
const smoothing = (ms: number, rate: number) => (ms <= 0 ? 0 : Math.exp(-1 / ((ms / 1000) * rate)));

// --- Filters -------------------------------------------------------------------------------------------

interface Biquad {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function biquad(b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): Biquad {
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

// The shapes below are from Robert Bristow-Johnson's Audio EQ Cookbook.
function lowpass(hz: number, q: number, rate: number): Biquad {
  const w = (2 * Math.PI * hz) / rate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  return biquad((1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + alpha, -2 * cos, 1 - alpha);
}

function highpass(hz: number, q: number, rate: number): Biquad {
  const w = (2 * Math.PI * hz) / rate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  return biquad((1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha);
}

function shelf(kind: 'low' | 'high', hz: number, db: number, rate: number): Biquad {
  const a = 10 ** (db / 40);
  const w = (2 * Math.PI * hz) / rate;
  const cos = Math.cos(w);
  const root = 2 * Math.sqrt(a) * (Math.sin(w) / Math.SQRT2);
  if (kind === 'low') {
    return biquad(
      a * (a + 1 - (a - 1) * cos + root),
      2 * a * (a - 1 - (a + 1) * cos),
      a * (a + 1 - (a - 1) * cos - root),
      a + 1 + (a - 1) * cos + root,
      -2 * (a - 1 + (a + 1) * cos),
      a + 1 + (a - 1) * cos - root
    );
  }
  return biquad(
    a * (a + 1 + (a - 1) * cos + root),
    -2 * a * (a - 1 + (a + 1) * cos),
    a * (a + 1 + (a - 1) * cos - root),
    a + 1 - (a - 1) * cos + root,
    2 * (a - 1 - (a + 1) * cos),
    a + 1 - (a - 1) * cos - root
  );
}

/** Runs samples through filters in turn (transposed direct form II), into a new array. */
function filter(input: Float32Array, ...stages: Biquad[]): Float32Array {
  let x = input;
  for (const f of stages) {
    const y = new Float32Array(x.length);
    let z1 = 0;
    let z2 = 0;
    for (let i = 0; i < x.length; i++) {
      const out = f.b0 * x[i] + z1;
      z1 = f.b1 * x[i] - f.a1 * out + z2;
      z2 = f.b2 * x[i] - f.a2 * out;
      y[i] = out;
    }
    x = y;
  }
  return x;
}

// --- Loudness (ITU-R BS.1770-4) ------------------------------------------------------------------------

// The K-weighting: a shelf for the head's effect on sound, then a high-pass. Built for any sample rate from
// the standard's analogue values, as libebur128 does.
function kWeighting(rate: number): Biquad[] {
  let k = Math.tan((Math.PI * 1681.974450955533) / rate);
  let q = 0.7071752369554196;
  const vh = 10 ** (3.999843853973347 / 20);
  const vb = vh ** 0.4996667741545416;
  let a0 = 1 + k / q + k * k;
  const shelfStage: Biquad = {
    b0: (vh + (vb * k) / q + k * k) / a0,
    b1: (2 * (k * k - vh)) / a0,
    b2: (vh - (vb * k) / q + k * k) / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / q + k * k) / a0
  };
  k = Math.tan((Math.PI * 38.13547087602444) / rate);
  q = 0.5003270373238773;
  a0 = 1 + k / q + k * k;
  const highpassStage: Biquad = { b0: 1, b1: -2, b2: 1, a1: (2 * (k * k - 1)) / a0, a2: (1 - k / q + k * k) / a0 };
  return [shelfStage, highpassStage];
}

/** The mean power of each 400 ms block, stepping 100 ms (75% overlap), after K-weighting. */
function blockPowers(samples: Float32Array, rate: number): number[] {
  const weighted = filter(samples, ...kWeighting(rate));
  const sums = new Float64Array(weighted.length + 1);
  for (let i = 0; i < weighted.length; i++) sums[i + 1] = sums[i] + weighted[i] * weighted[i];
  const block = Math.round(0.4 * rate);
  const hop = Math.round(0.1 * rate);
  if (weighted.length === 0) return [];
  if (weighted.length < block) return [sums[weighted.length] / weighted.length];
  const powers: number[] = [];
  for (let start = 0; start + block <= weighted.length; start += hop) powers.push((sums[start + block] - sums[start]) / block);
  return powers;
}

const blockLoudness = (power: number) => -0.691 + 10 * Math.log10(power);
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Integrated loudness in LUFS, gated as the standard says. -Infinity for silence. */
export function loudness(samples: Float32Array, rate: number): number {
  const absolute = blockPowers(samples, rate).filter((power) => blockLoudness(power) > -70);
  if (absolute.length === 0) return -Infinity;
  const relative = blockLoudness(mean(absolute)) - 10;
  const gated = absolute.filter((power) => blockLoudness(power) > relative);
  return blockLoudness(mean(gated));
}

/** The loudest 400 ms anywhere in the sound, in LUFS: how a short, shaped sound such as a chime is levelled. */
export function peakMomentaryLoudness(samples: Float32Array, rate: number): number {
  const powers = blockPowers(samples, rate);
  return powers.length ? blockLoudness(Math.max(...powers)) : -Infinity;
}

/** The highest sample, in dB below full scale. */
export function peakDb(samples: Float32Array): number {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return 20 * Math.log10(peak + 1e-12);
}

// --- The steps of the chain ----------------------------------------------------------------------------

const rmsDb = (samples: Float32Array) => powerDb(samples.reduce((sum, sample) => sum + sample * sample, 0) / Math.max(1, samples.length));

/** Where the speech starts and ends, as sample indexes, read from 10 ms frames. Null if it is all silence. */
export function speechBounds(samples: Float32Array, rate: number): [number, number] | null {
  const frame = Math.max(1, Math.round(0.01 * rate));
  const levels: number[] = [];
  for (let start = 0; start < samples.length; start += frame) levels.push(rmsDb(samples.subarray(start, start + frame)));
  const top = Math.max(-Infinity, ...levels);
  if (top < -60) return null;
  const threshold = Math.max(top - 35, -70);
  const first = levels.findIndex((level) => level >= threshold);
  const last = levels.findLastIndex((level) => level >= threshold);
  return [first * frame, Math.min(samples.length, (last + 1) * frame)];
}

interface Dynamics {
  /** The level the curve turns at, in dB of signal power. */
  thresholdDb: number;
  ratio: number;
  attackMs: number;
  releaseMs: number;
}

/**
 * Turns quiet passages down further: the hiss and breath between words, never the words. It opens fast,
 * looking 5 ms ahead so a soft consonant is not clipped, and closes slowly so the end of a word is not cut.
 */
export function expand(
  samples: Float32Array,
  rate: number,
  { thresholdDb, ratio, attackMs, releaseMs }: Dynamics,
  rangeDb = 12
): Float32Array {
  const out = new Float32Array(samples.length);
  const ahead = Math.round(0.005 * rate);
  const detector = smoothing(5, rate);
  const opening = smoothing(attackMs, rate);
  const closing = smoothing(releaseMs, rate);
  let power = 0;
  let gainDb = 0;
  for (let i = 0; i < samples.length; i++) {
    const next = samples[Math.min(samples.length - 1, i + ahead)];
    power = detector * power + (1 - detector) * next * next;
    const level = powerDb(power);
    const target = level >= thresholdDb ? 0 : -Math.min(rangeDb, (thresholdDb - level) * (ratio - 1));
    const pole = target > gainDb ? opening : closing;
    gainDb = pole * gainDb + (1 - pole) * target;
    out[i] = samples[i] * dbToGain(gainDb);
  }
  return out;
}

/** Brings the loudest syllables down towards the rest, with a soft knee, so no word jumps out of a whisper. */
export function compress(
  samples: Float32Array,
  rate: number,
  { thresholdDb, ratio, attackMs, releaseMs }: Dynamics,
  kneeDb = 6
): Float32Array {
  const out = new Float32Array(samples.length);
  const ahead = Math.round(0.003 * rate);
  const detector = smoothing(5, rate);
  const attack = smoothing(attackMs, rate);
  const release = smoothing(releaseMs, rate);
  const slope = 1 / ratio - 1;
  let power = 0;
  let gainDb = 0;
  for (let i = 0; i < samples.length; i++) {
    const next = samples[Math.min(samples.length - 1, i + ahead)];
    power = detector * power + (1 - detector) * next * next;
    const over = powerDb(power) - thresholdDb;
    let target = 0;
    if (2 * over >= kneeDb) target = slope * over;
    else if (2 * over > -kneeDb) target = (slope * (over + kneeDb / 2) ** 2) / (2 * kneeDb);
    const pole = target < gainDb ? attack : release;
    gainDb = pole * gainDb + (1 - pole) * target;
    out[i] = samples[i] * dbToGain(gainDb);
  }
  return out;
}

/**
 * A split-band de-esser. Above `splitHz` the signal is turned down only while that band holds most of the
 * energy, as it does on "s", "sh" and "f", which a whisper is full of; vowels pass untouched. The two bands
 * always add back to the original, so with no sibilant there is no change at all.
 */
export function deEss(samples: Float32Array, rate: number, splitHz = 5500, maxCutDb = 8): Float32Array {
  if (splitHz >= rate * 0.45) return samples.slice();
  const low = filter(samples, lowpass(splitHz, Math.SQRT1_2, rate));
  const out = new Float32Array(samples.length);
  const rise = smoothing(0.5, rate);
  const fall = smoothing(40, rate);
  const cut = smoothing(1, rate);
  const recover = smoothing(60, rate);
  const share = 0.55;
  const floor = dbToGain(-maxCutDb);
  let high = 0;
  let all = 0;
  let gain = 1;
  for (let i = 0; i < samples.length; i++) {
    const band = samples[i] - low[i];
    const bandLevel = Math.abs(band);
    const level = Math.abs(samples[i]);
    high = bandLevel > high ? rise * high + (1 - rise) * bandLevel : fall * high + (1 - fall) * bandLevel;
    all = level > all ? rise * all + (1 - rise) * level : fall * all + (1 - fall) * level;
    const ratio = high / (all + 1e-9);
    const target = ratio > share ? Math.max(floor, (share / ratio) ** 1.33) : 1;
    const pole = target < gain ? cut : recover;
    gain = pole * gain + (1 - pole) * target;
    out[i] = low[i] + gain * band;
  }
  return out;
}

/**
 * A look-ahead peak limiter: no sample leaves above `ceilingDb`. The gain starts to dip 5 ms before a peak and
 * eases back over `releaseMs`, so the limiting is not heard as a click.
 */
export function limit(samples: Float32Array, rate: number, ceilingDb = PEAK_CEILING_DB, releaseMs = 80): Float32Array {
  const n = samples.length;
  const ceiling = dbToGain(ceilingDb);
  const span = Math.max(1, Math.round(0.005 * rate));
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const level = Math.abs(samples[i]);
    need[i] = level > ceiling ? ceiling / level : 1;
  }
  // The smallest gain needed anywhere in the next `span` samples (a sliding minimum, kept in a queue).
  const ahead = new Float32Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let j = 0; j < n + span - 1; j++) {
    if (j < n) {
      while (tail > head && need[queue[tail - 1]] >= need[j]) tail--;
      queue[tail++] = j;
    }
    const start = j - span + 1;
    if (start < 0) continue;
    while (queue[head] < start) head++;
    ahead[start] = need[queue[head]];
  }
  // Averaged over the same span behind, the gain glides down and is at or under what each peak needs.
  const out = new Float32Array(n);
  const recover = smoothing(releaseMs, rate);
  let sum = 0;
  let gain = 1;
  for (let i = 0; i < n; i++) {
    sum += ahead[i];
    if (i >= span) sum -= ahead[i - span];
    const glide = sum / Math.min(i + 1, span);
    gain = Math.min(glide, gain + (1 - gain) * (1 - recover));
    out[i] = samples[i] * gain;
  }
  return out;
}

/** Raised-cosine fades at both ends, so a sound never starts or stops with a click. Changes `samples`. */
export function fadeEdges(samples: Float32Array, rate: number, inMs = 10, outMs = 40): Float32Array {
  const into = Math.min(samples.length, Math.round((inMs / 1000) * rate));
  const outOf = Math.min(samples.length, Math.round((outMs / 1000) * rate));
  for (let i = 0; i < into; i++) samples[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / into);
  for (let i = 0; i < outOf; i++) samples[samples.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / outOf);
  return samples;
}

function scaled(samples: Float32Array, db: number): Float32Array {
  const gain = dbToGain(db);
  return samples.map((sample) => sample * gain);
}

/**
 * The whole chain, for one voice line. Returns the mastered line, trimmed to the speech with a breath of
 * room at each end, at REFERENCE_LUFS. Returns null when there is no speech in it at all.
 */
export function master(input: Float32Array, rate: number): Float32Array | null {
  // A fourth-order high-pass at 80 Hz takes out rumble, handling noise and the thump of plosives.
  const cleaned = filter(input, highpass(80, 0.5412, rate), highpass(80, 1.3066, rate));
  const bounds = speechBounds(cleaned, rate);
  if (!bounds) return null;
  const from = Math.max(0, bounds[0] - Math.round(LEAD_IN_S * rate));
  const to = Math.min(cleaned.length, bounds[1] + Math.round(TAIL_S * rate));
  let line: Float32Array = cleaned.slice(from, to);
  const level = rmsDb(line);

  line = expand(line, rate, { thresholdDb: level - 24, ratio: 2, attackMs: 2, releaseMs: 120 });
  // At night, quietly: a little more body, a little less air and hiss.
  const tone = [shelf('low', 220, 2, rate)];
  if (rate > 16_000) tone.push(shelf('high', 7000, -4, rate));
  if (rate > 26_000) tone.push(lowpass(12_000, Math.SQRT1_2, rate));
  line = filter(line, ...tone);
  line = compress(line, rate, { thresholdDb: level + 2, ratio: 2.5, attackMs: 6, releaseMs: 120 });
  line = deEss(line, rate);

  const measured = loudness(line, rate);
  if (!Number.isFinite(measured)) return null;
  line = limit(scaled(line, REFERENCE_LUFS - measured), rate);
  return fadeEdges(line, rate);
}

/**
 * Brings a recording to `targetLufs` for listening back, raising a mumbled one by no more than `maxBoostDb`,
 * with its peaks held under -1 dB. Nothing else about it changes.
 */
export function levelForListening(samples: Float32Array, rate: number, targetLufs: number, maxBoostDb = 12): Float32Array {
  const measured = loudness(samples, rate);
  if (!Number.isFinite(measured)) return samples;
  return limit(scaled(samples, Math.min(maxBoostDb, targetLufs - measured)), rate, -1);
}

// --- The app's own sounds ------------------------------------------------------------------------------

interface Note {
  /** When it is struck, in seconds from the start. */
  at: number;
  hz: number;
  /** Against the loudest note. */
  db: number;
  /** How long it rings, in seconds. */
  ring: number;
}

// The wake-up: a rising C major figure, struck softly, in three phrases that climb in pitch and in level.
// It begins about 20 dB under its last note, close to silence, and ends on the octave, so it sounds resolved.
const WAKE_NOTES: Note[] = [
  { at: 0, hz: 392.0, db: -20, ring: 2.4 }, // G4
  { at: 0.42, hz: 523.25, db: -18, ring: 2.4 }, // C5
  { at: 1.5, hz: 523.25, db: -11, ring: 2.4 }, // C5
  { at: 1.92, hz: 659.26, db: -9, ring: 2.4 }, // E5
  { at: 3.0, hz: 659.26, db: -3, ring: 2.6 }, // E5
  { at: 3.42, hz: 783.99, db: -1.5, ring: 2.6 }, // G5
  { at: 3.84, hz: 1046.5, db: 0, ring: 3.2 } // C6
];

/** Seconds into the wake-up at which the voice comes in, over the ring of the last note. */
export const WAKE_VOICE_AT_S = 4.9;

/**
 * One soft, bell-like note: a felt-mallet attack of 25 ms (no click), a fundamental that rings for a second
 * or two, and a few overtones that die away quickly, as they do on a real bell, so it stays warm.
 */
function strike(out: Float32Array, rate: number, note: Note, attackMs = 25) {
  const start = Math.round(note.at * rate);
  const length = Math.min(out.length - start, Math.round(note.ring * rate));
  const attack = Math.round((attackMs / 1000) * rate);
  const release = Math.round(0.08 * rate);
  const amplitude = dbToGain(note.db);
  const w = 2 * Math.PI * note.hz;
  for (let k = 0; k < length; k++) {
    const t = k / rate;
    const rise = k < attack ? Math.sin((Math.PI / 2) * (k / attack)) ** 2 : 1;
    const end = k > length - release ? Math.sin((Math.PI / 2) * ((length - k) / release)) ** 2 : 1;
    const tone =
      Math.sin(w * t) * Math.exp(-t / 1.2) +
      0.3 * Math.sin(2 * w * t) * Math.exp(-t / 0.5) +
      0.1 * Math.sin(3.01 * w * t + 0.3) * Math.exp(-t / 0.25) +
      0.04 * Math.sin(4.07 * w * t) * Math.exp(-t / 0.12);
    out[start + k] += amplitude * rise * end * tone;
  }
}

function render(notes: Note[], rate: number, attackMs?: number): Float32Array {
  const seconds = Math.max(...notes.map((note) => note.at + note.ring));
  const out = new Float32Array(Math.ceil(seconds * rate));
  for (const note of notes) strike(out, rate, note, attackMs);
  return scaled(out, REFERENCE_LUFS - peakMomentaryLoudness(out, rate));
}

/** The wake-up chime, levelled so its loudest moment is at REFERENCE_LUFS. */
export const wakeChime = (rate: number): Float32Array => render(WAKE_NOTES, rate);

/** A single small note: the by-hand mode's way of saying it has felt the hold. Levelled like the chime. */
export const softTick = (rate: number): Float32Array => render([{ at: 0, hz: 659.26, db: 0, ring: 0.6 }], rate, 8);
