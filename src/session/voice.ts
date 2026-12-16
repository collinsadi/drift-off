import { DEVICE_VOICE_TRIM, ENVELOPE, LEVEL_MAX, LEVEL_MIN, levelGain, nightLevel, type Level } from '../domain/levels';
import { directedText, lineText, type LineId } from '../domain/lines';
import { voicedThemes } from '../domain/plan';
import type { AppState, Theme } from '../domain/types';
import { apiKey } from '../lib/api-key';
import { sound, type Clip } from '../lib/audio';
import { clips } from '../lib/clips';
import { speak } from '../lib/elevenlabs';
import { deviceVoice } from '../lib/speech';

export interface PreparedVoice {
  /**
   * Speaks a line at a level, with the chosen voice, or the device's voice where that voice has no clip for
   * it. `raises` lifts an unanswered wake-up; `step` overrides the person's setting, for Find my level.
   */
  say(line: LineId, level: Level, raises?: number, step?: number): Promise<void>;
  /** Whether there is a clip for a line, rather than the device's voice. */
  has(line: LineId): boolean;
  /** Gives a line a clip made just now, such as a blind night's word. */
  use(line: LineId, clip: Clip): void;
  /** Lines nothing can speak: no clip, and this browser has no voice of its own. */
  readonly silent: LineId[];
}

/** Loads and masters the clips a session needs before it starts, so nothing is fetched or worked on in the night. */
export async function prepareVoice(state: AppState, lines: LineId[], themes: Theme[] = voicedThemes(state.plan)): Promise<PreparedVoice> {
  const { voice } = state;
  const ready = new Map<LineId, Clip>();
  const source = voice.source;
  if (source !== 'device') {
    await Promise.all(
      lines.map(async (line) => {
        const stored = await clips.get(source, line);
        // A clip that says an old name for a theme is worse than the device voice saying the right one.
        if (!stored || stored.text !== lineText(line, themes)) return;
        const clip = await sound.decode(stored.buf);
        if (clip) ready.set(line, clip);
      })
    );
  }
  return {
    get silent() {
      return deviceVoice.available ? [] : lines.filter((line) => !ready.has(line));
    },
    has: (line) => ready.has(line),
    use: (line, clip) => void ready.set(line, clip),
    say(line, level, raises = 0, step = state.sound.level) {
      const clip = ready.get(line);
      const gain = levelGain(level, step, raises);
      return clip ? sound.play(clip, gain, ENVELOPE[level]) : deviceVoice.say(lineText(line, themes), gain * DEVICE_VOICE_TRIM);
    }
  };
}

function timeLimit<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Timed out.')), ms))]);
}

/**
 * Has ElevenLabs say a blind night's word, made now and kept only for this night, so no one has heard it.
 * Null when ElevenLabs is not set up, the key is locked, or the request fails: the device's voice says it then.
 */
export async function hiddenClip(state: AppState, line: LineId, themes: Theme[]): Promise<Clip | null> {
  const voice = state.voice.elevenlabs;
  const key = apiKey.get();
  if (state.voice.source === 'device' || !voice || !key) return null;
  try {
    const speech = await timeLimit(speak(key, voice.voiceId, directedText(line, themes, voice.delivery)), 15_000);
    return await sound.decode(speech.audio);
  } catch {
    return null;
  }
}

/** Says one line now, at the level it has in a night, to hear how it will sound. Call it straight from a tap. */
export async function sayLine(state: AppState, line: LineId): Promise<void> {
  void sound.unlock();
  deviceVoice.prime();
  const voice = await prepareVoice(state, [line]);
  await voice.say(line, nightLevel(line));
}

/** The line used to hear the whisper. It names no theme, so it gives nothing away. */
const whisperLine = (voice: PreparedVoice, state: AppState): LineId =>
  // Recorded voices have no rehearsal line; "You can fall back asleep now" is whispered just the same.
  voice.has('rehearsal') || state.voice.source === 'device' ? 'rehearsal' : 'back';

/** The whisper as it will sound tonight. Call it from a tap. */
export async function hearWhisper(state: AppState): Promise<void> {
  void sound.unlock();
  deviceVoice.prime();
  const voice = await prepareVoice(state, ['rehearsal', 'back']);
  await voice.say(whisperLine(voice, state), 'cue');
}

/** The wake-up as it will sound tonight, the first time: the rising notes, then the first waking line. Call it from a tap. */
export async function hearWakeUp(state: AppState): Promise<void> {
  void sound.unlock();
  deviceVoice.prime();
  const voice = await prepareVoice(state, ['wake']);
  await sound.chime(levelGain('chime', state.sound.level));
  await voice.say('wake', 'wake');
}

/**
 * Find my level: the whisper, again and again, a step louder each time, from too soft to hear to the top of
 * the range. `onStep` is told each step as its line starts. Stops at the top, or when `signal` aborts.
 */
export async function rampWhisper(state: AppState, onStep: (step: number) => void, signal: AbortSignal): Promise<void> {
  void sound.unlock();
  deviceVoice.prime();
  const voice = await prepareVoice(state, ['rehearsal', 'back']);
  const line = whisperLine(voice, state);
  for (let step = LEVEL_MIN; step <= LEVEL_MAX && !signal.aborted; step++) {
    onStep(step);
    await voice.say(line, 'cue', 0, step);
    await new Promise<void>((resolve) => {
      const pause = setTimeout(resolve, 900);
      signal.addEventListener('abort', () => (clearTimeout(pause), resolve()), { once: true });
    });
  }
}

/** Cuts short anything the app is saying, with a short fade. */
export function hushVoice(): void {
  sound.hush();
  deviceVoice.stop();
}
