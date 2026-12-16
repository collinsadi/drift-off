import type { LineId } from './lines';

// How loud each sound of a night is. Every voice line is mastered to one loudness (-23 LUFS, see
// `src/lib/mastering.ts`), and the numbers here are decibels against it.
//
// They assume the device's volume is all the way up. No browser lets a page read the device's volume, so
// full volume is the one fixed point the app can count on: from there, the app sets every level itself.
// Speakers differ by 10 dB or more, so the person moves all the levels together with one setting, by hand
// or with Find my level, which plays the whisper from too soft to hear until they can make out the words.

export type Level = 'cue' | 'soft' | 'wake' | 'last' | 'chime' | 'tick';

const LEVEL_DB: Record<Level, number> = {
  /** The theme, whispered: about -54 LUFS, a whisper you have to be quiet to hear. */
  cue: -31,
  /** The same line at the moment sleep should begin: half as loud again, there to be heard and slept through. */
  soft: -37,
  /** "You're falling asleep…": 6 dB over the whisper, the first time. Unanswered, it rises (see WAKE_RAISE_DB). */
  wake: -25,
  /** "That was the last one. Sleep well.": under the whisper, trailing off. */
  last: -34,
  /** The top of the wake-up notes, at the whisper's level. The first note is 20 dB lower still. */
  chime: -31,
  /** The by-hand mode's small note: barely there. */
  tick: -41
};

/** How each line swells in and fades out, in milliseconds. The whisper breathes in; the last line trails away. */
export const ENVELOPE: Record<Level, { inMs: number; outMs: number }> = {
  cue: { inMs: 450, outMs: 350 },
  soft: { inMs: 600, outMs: 450 },
  wake: { inMs: 150, outMs: 250 },
  last: { inMs: 350, outMs: 1200 },
  chime: { inMs: 0, outMs: 0 },
  tick: { inMs: 0, outMs: 0 }
};

/** A wake-up nobody answers is said again this much louder, at most this many more times. */
export const WAKE_RAISE_DB = 6;
export const WAKE_RAISES = 2;

/** The person's setting moves every level together, in steps of 3 dB: down to 24 dB softer, up to 18 dB louder. */
export const LEVEL_STEP_DB = 3;
export const LEVEL_MIN = -8;
export const LEVEL_MAX = 6;

export const clampStep = (step: number): number => Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, Math.round(step) || 0));

/** The level of a sound, in dB against the reference, with the person's setting and any raises applied. */
export const levelDb = (level: Level, step: number, raises = 0): number =>
  LEVEL_DB[level] + clampStep(step) * LEVEL_STEP_DB + Math.max(0, Math.min(WAKE_RAISES, raises)) * WAKE_RAISE_DB;

/** The same, as the factor to multiply a mastered sound by. Never more than 1, whatever the setting. */
export const levelGain = (level: Level, step: number, raises = 0): number => Math.min(1, 10 ** (levelDb(level, step, raises) / 20));

/** Recordings played back, as loudness in LUFS: clear when you listen to what you said, never loud. */
export const listeningLufs = (step: number): number => -36 + clampStep(step) * LEVEL_STEP_DB;

/**
 * The device's own voice cannot be mastered, so it is turned down by a fixed amount instead. Built-in voices
 * come out at about -17 LUFS, 6 dB over the reference.
 */
export const DEVICE_VOICE_TRIM = 10 ** (-6 / 20);

/** The level a line is said at in a night, for hearing it ahead of time. */
export function nightLevel(line: LineId): Level {
  if (line === 'wake' || line === 'check') return 'wake';
  if (line === 'end') return 'last';
  return 'cue';
}

/** The setting, in words. */
export function stepLabel(step: number): string {
  const db = clampStep(step) * LEVEL_STEP_DB;
  if (db === 0) return 'Default';
  return `${Math.abs(db)} dB ${db > 0 ? 'louder' : 'softer'}`;
}
