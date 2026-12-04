import { lineText, type LineId } from '../domain/lines';
import type { AppState } from '../domain/types';
import { sound, type Clip } from '../lib/audio';
import { clips } from '../lib/clips';
import { deviceVoice } from '../lib/speech';

export interface PreparedVoice {
  /** Speaks a line with the chosen voice, or the device's voice where that voice has no clip for it. */
  say(line: LineId, gain: number): Promise<void>;
  /** Lines nothing can speak: no clip, and this browser has no voice of its own. */
  silent: LineId[];
}

/** Says one line now, in the chosen voice, to hear how it sounds. Call it straight from a tap. */
export async function sayLine(state: AppState, line: LineId): Promise<void> {
  void sound.unlock();
  deviceVoice.prime();
  const voice = await prepareVoice(state, [line]);
  await voice.say(line, 1);
}

/** Loads the clips a session needs before it starts, so nothing has to be fetched or decoded in the night. */
export async function prepareVoice(state: AppState, lines: LineId[]): Promise<PreparedVoice> {
  const { voice, plan } = state;
  const ready = new Map<LineId, Clip>();
  const source = voice.source;
  if (source !== 'device') {
    await Promise.all(
      lines.map(async (line) => {
        const stored = await clips.get(source, line);
        // A clip that says an old name for a theme is worse than the device voice saying the right one.
        if (!stored || stored.text !== lineText(line, plan.themes)) return;
        const clip = await sound.decode(stored.buf);
        if (clip) ready.set(line, clip);
      })
    );
  }
  return {
    silent: deviceVoice.available ? [] : lines.filter((line) => !ready.has(line)),
    say(line, gain) {
      const clip = ready.get(line);
      return clip ? sound.play(clip, gain) : deviceVoice.say(lineText(line, plan.themes), gain);
    }
  };
}
