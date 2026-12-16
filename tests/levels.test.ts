import { describe, expect, it } from 'vitest';
import { defaultState } from '../src/domain/defaults';
import {
  clampStep,
  ENVELOPE,
  LEVEL_MAX,
  LEVEL_MIN,
  levelDb,
  levelGain,
  listeningLufs,
  nightLevel,
  stepLabel,
  WAKE_RAISE_DB,
  WAKE_RAISES,
  type Level
} from '../src/domain/levels';
import { REFERENCE_LUFS } from '../src/lib/mastering';

const LEVELS: Level[] = ['cue', 'soft', 'wake', 'last', 'chime', 'tick'];

describe('the levels of a night', () => {
  it('whispers the theme at about -54 LUFS with the device at full volume', () => {
    expect(REFERENCE_LUFS + levelDb('cue', 0)).toBe(-54);
  });
  it('keeps the soft cue at half the whisper, and the first wake-up 6 dB over it', () => {
    expect(levelDb('soft', 0)).toBe(levelDb('cue', 0) - 6);
    expect(levelDb('wake', 0)).toBe(levelDb('cue', 0) + 6);
  });
  it('raises an unanswered wake-up 6 dB a time, twice at most', () => {
    expect(levelDb('wake', 0, 1)).toBe(levelDb('wake', 0) + WAKE_RAISE_DB);
    expect(levelDb('wake', 0, 9)).toBe(levelDb('wake', 0) + WAKE_RAISES * WAKE_RAISE_DB);
    expect(REFERENCE_LUFS + levelDb('wake', 0, WAKE_RAISES)).toBe(-36);
  });
  it('tops the wake-up notes out at the whisper, and says goodnight under it', () => {
    expect(levelDb('chime', 0)).toBe(levelDb('cue', 0));
    expect(levelDb('last', 0)).toBeLessThan(levelDb('cue', 0));
    expect(levelDb('tick', 0)).toBeLessThan(levelDb('soft', 0));
  });
  it('makes the waking lines the loudest thing in the night', () => {
    for (const level of LEVELS) expect(levelDb(level, 0)).toBeLessThanOrEqual(levelDb('wake', 0));
  });
  it('only ever turns a mastered sound down, at any setting and any raise', () => {
    for (const level of LEVELS)
      for (let step = LEVEL_MIN; step <= LEVEL_MAX; step++)
        for (let raises = 0; raises <= WAKE_RAISES; raises++) expect(levelGain(level, step, raises)).toBeLessThanOrEqual(1);
  });
  it('swells the whisper in and lets the last line trail away', () => {
    expect(ENVELOPE.cue.inMs).toBeGreaterThanOrEqual(400);
    expect(ENVELOPE.soft.inMs).toBeGreaterThan(ENVELOPE.cue.inMs);
    expect(ENVELOPE.last.outMs).toBeGreaterThanOrEqual(1000);
  });
});

describe('the sound setting', () => {
  it('starts at the default', () => {
    expect(defaultState().sound.level).toBe(0);
  });
  it('moves every level together, 3 dB a step, from 24 dB softer to 18 dB louder', () => {
    expect(levelDb('cue', 2) - levelDb('cue', 0)).toBe(6);
    expect(levelDb('wake', -1) - levelDb('wake', 0)).toBe(-3);
    expect(levelDb('cue', 99) - levelDb('cue', 0)).toBe(18);
    expect(levelDb('cue', -99) - levelDb('cue', 0)).toBe(-24);
    expect(levelDb('cue', Number.NaN)).toBe(levelDb('cue', 0));
    expect(clampStep(2.4)).toBe(2);
    expect(listeningLufs(1)).toBe(listeningLufs(0) + 3);
  });
  it('says the setting in words', () => {
    expect(stepLabel(0)).toBe('Default');
    expect(stepLabel(1)).toBe('3 dB louder');
    expect(stepLabel(-2)).toBe('6 dB softer');
  });
  it('plays each line at the level it has at night', () => {
    expect(nightLevel('cue:t1')).toBe('cue');
    expect(nightLevel('rehearsal')).toBe('cue');
    expect(nightLevel('back')).toBe('cue');
    expect(nightLevel('wake')).toBe('wake');
    expect(nightLevel('check')).toBe('wake');
    expect(nightLevel('end')).toBe('last');
  });
});
