import type { AppState, Theme, Timing } from './types';

// Tree and fork are the themes the published studies used, so results can sit beside theirs. The other
// three are concrete, easy to picture, and unlikely to turn up in a day by chance.
const DEFAULT_THEMES: Theme[] = [
  { id: 't1', cue: 'a tree', words: 'tree, trees, branch, branches, leaf, leaves, root, roots, forest' },
  { id: 't2', cue: 'a fork', words: 'fork, forks, prong, prongs, tines' },
  { id: 't3', cue: 'an elephant', words: 'elephant, elephants, tusk, tusks, ivory' },
  { id: 't4', cue: 'snow', words: 'snow, snowing, snowy, snowflake, snowflakes, snowman, blizzard' },
  { id: 't5', cue: 'a lighthouse', words: 'lighthouse, lighthouses, beacon' }
];

// The published at-home protocol: four wake-ups, about three minutes of sleep before each, a sixty-second
// report and about seven minutes to settle back (Bellaiche et al., 2024).
const DEFAULT_TIMING: Timing = {
  detection: 'clock',
  pace: 'average',
  wakeUps: 4,
  backToSleepMin: 7,
  sleepMin: 3,
  reportSec: 60,
  softCue: true,
  extraMin: 0
};

export function defaultState(): AppState {
  return {
    version: 2,
    onboarded: false,
    plan: { mode: 'sealed', themes: DEFAULT_THEMES.map((theme) => ({ ...theme })), order: [], singleThemeId: 't1', nights: 5 },
    timing: { ...DEFAULT_TIMING },
    voice: { source: 'device', elevenlabs: null },
    sound: { level: 0 },
    nights: []
  };
}
