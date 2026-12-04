import type { DeliveryId, Theme, ThemeId } from './types';

// Everything the voice says in a session. The wording follows the Dormio protocol (Haar Horowitz et al., 2020).

export type SharedLine = 'wake' | 'check' | 'back' | 'end' | 'rehearsal';
export type LineId = SharedLine | `cue:${string}`;

const SHARED_LINES: Record<SharedLine, string> = {
  wake: "You're falling asleep. Tell me what's going through your mind.",
  check: 'And were you asleep?',
  back: 'You can fall back asleep now.',
  end: 'That was the last one. Sleep well.',
  // The rehearsal never says a real theme, so it cannot give a sealed one away.
  rehearsal: "Remember to think of tonight's theme."
};

export const cueLine = (themeId: ThemeId): LineId => `cue:${themeId}`;
const isCue = (id: LineId): id is `cue:${string}` => id.startsWith('cue:');

export function lineText(id: LineId, themes: Theme[]): string {
  if (!isCue(id)) return SHARED_LINES[id];
  const theme = themes.find((candidate) => candidate.id === id.slice(4));
  return `Remember to think of ${theme?.cue.trim() ?? 'the theme'}.`;
}

/** The lines a person records themselves: the cues and the four shared lines. */
export function recordableLines(themes: Theme[]): LineId[] {
  return [...themes.map((theme) => cueLine(theme.id)), 'wake', 'check', 'back', 'end'];
}

/** Every line a synthetic voice makes, the rehearsal cue included. */
export function allLines(themes: Theme[]): LineId[] {
  return [...recordableLines(themes), 'rehearsal'];
}

/** The two lines that wake the sleeper are directed one way; the lines said on the way under, another. */
const isWakingLine = (id: LineId): boolean => id === 'wake' || id === 'check';

// Audio tags are square-bracketed directions that Eleven v4 and v3 act on instead of reading aloud.
export const DELIVERIES: Record<DeliveryId, { label: string; sleep: string; wake: string }> = {
  whisper: { label: 'Whisper', sleep: '[whispers]', wake: '[softly]' },
  soft: { label: 'Soft', sleep: '[softly, slowly]', wake: '[softly]' },
  warm: { label: 'Warm', sleep: '[warmly, unhurried]', wake: '[warmly]' }
};

/** The text sent to ElevenLabs for a line: its direction, then the words. */
export function directedText(id: LineId, themes: Theme[], delivery: DeliveryId): string {
  const { sleep, wake } = DELIVERIES[delivery];
  return `${isWakingLine(id) ? wake : sleep} ${lineText(id, themes)}`;
}
