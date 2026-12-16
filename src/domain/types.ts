// What the experiment is made of. Nothing here touches the browser.

export type ThemeId = string;

export interface Theme {
  id: ThemeId;
  /** As it is spoken after "Remember to think of": "a tree", "snow". */
  cue: string;
  /** The words that count as naming the theme in a report, separated by commas. */
  words: string;
  /** True once the word list was typed by hand, so renaming the theme leaves it alone. */
  wordsEdited?: boolean;
}

export type PlanMode = 'sealed' | 'single' | 'blind';

export interface Plan {
  /**
   * sealed: the plan's themes, a different one each night, in a hidden order. single: one theme every night.
   * blind: a word drawn each night from a list the sleeper never sees, said only once sleep has begun.
   */
  mode: PlanMode;
  themes: Theme[];
  /** The hidden order, drawn when the first night starts. */
  order: ThemeId[];
  singleThemeId: ThemeId;
  /** How many nights a single-theme or blind plan runs. A sealed plan runs one night per theme. */
  nights: number;
}

export type Detection = 'clock' | 'hand';
export type Pace = 'fast' | 'average' | 'slow';

export interface Timing {
  /** How sleep onset is caught: by the clock, or when the hand lets go. */
  detection: Detection;
  /** How quickly the sleeper usually falls asleep. Sets the window the first wait is drawn from. */
  pace: Pace;
  wakeUps: number;
  backToSleepMin: number;
  /** Minutes of sleep before each wake-up. */
  sleepMin: number;
  reportSec: number;
  /** Say the cue again, quietly, at the moment sleep should be starting. */
  softCue: boolean;
  /** Minutes added to every wait after mornings that found the sleeper still awake. */
  extraMin: number;
}

export type VoiceSource = 'own' | 'elevenlabs' | 'device';
export type DeliveryId = 'whisper' | 'soft' | 'warm';

export interface ElevenLabsVoice {
  voiceId: string;
  voiceName: string;
  /** How the lines are spoken. Each delivery is a pair of audio tags (see DELIVERIES). */
  delivery: DeliveryId;
}

export interface VoiceSettings {
  source: VoiceSource;
  elevenlabs: ElevenLabsVoice | null;
}

export interface SoundSettings {
  /**
   * Moves every sound together from the levels in `src/domain/levels.ts`, in steps of 3 dB, from -4 (12 dB
   * softer) to 4 (12 dB louder). The levels assume the device's volume is all the way up.
   */
  level: number;
}

export type SleepState = 'awake' | 'halfway' | 'asleep';
export type OnsetBy = 'clock' | 'hand' | 'limit';

/** One wake-up: the wait, the report, and what the sleeper said about it in the morning. */
export interface Round {
  index: number;
  onsetBy?: OnsetBy;
  /** How long the wait for sleep lasted, in real milliseconds. */
  driftMs?: number;
  wokenAt?: number;
  /** Where the recording is stored. */
  recording?: string;
  recordingMs?: number;
  finished?: boolean;
  /** How many times the wake-up line was said before an answer was heard: 1, or more when it had to rise. */
  wakeTries?: number;
  transcript?: string;
  /** The sleeper's own answer to "were you asleep?", given in the morning. */
  state?: SleepState;
}

/** Dreams remembered from the rest of the night, written down in the morning. */
export interface Morning {
  text?: string;
  loggedAt?: number;
}

export interface Night {
  id: string;
  number: number;
  themeId: ThemeId;
  startedAt: number;
  endedAt?: number;
  running: boolean;
  endedEarly: boolean;
  /** A night with no report does not count, and its theme is used again. */
  counted: boolean;
  /** False when the night ran without a microphone. */
  recorded: boolean;
  timing: Timing;
  /** The sound setting the night was played at. Missing for nights from before there was one. */
  sound?: SoundSettings;
  rounds: Round[];
  morning: Morning;
  /** True once the morning's timing advice was answered. */
  adviceAnswered?: boolean;
  /** A blind night's words: the one said (`themeId`) and the ones drawn with it and never said. */
  draw?: Theme[];
  /** On a blind night, the word the sleeper thought they caught, typed before the reveal. */
  caught?: string;
  /** When a blind night's word was shown. Its reports are fixed from then on. */
  revealedAt?: number;
}

export interface AppState {
  version: 2;
  onboarded: boolean;
  plan: Plan;
  timing: Timing;
  voice: VoiceSettings;
  sound: SoundSettings;
  nights: Night[];
}
