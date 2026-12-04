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

export type PlanMode = 'sealed' | 'single';

export interface Plan {
  /** sealed: a different theme each night, drawn in a hidden order. single: one theme every night. */
  mode: PlanMode;
  themes: Theme[];
  /** The hidden order, drawn when the first night starts. */
  order: ThemeId[];
  singleThemeId: ThemeId;
  /** How many nights a single-theme plan runs. A sealed plan runs one night per theme. */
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
  rounds: Round[];
  morning: Morning;
  /** True once the morning's timing advice was answered. */
  adviceAnswered?: boolean;
}

export interface AppState {
  version: 2;
  onboarded: boolean;
  plan: Plan;
  timing: Timing;
  voice: VoiceSettings;
  nights: Night[];
}
