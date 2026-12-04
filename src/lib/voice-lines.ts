import { directedText, lineText, type LineId } from '../domain/lines';
import type { ElevenLabsVoice, Theme } from '../domain/types';
import { clips } from './clips';
import { speak } from './elevenlabs';
import type { Recording } from './wav';

/** Has ElevenLabs speak one line in the chosen voice and delivery, and keeps the result. */
export async function generateLine(key: string, voice: ElevenLabsVoice, line: LineId, themes: Theme[]): Promise<void> {
  const speech = await speak(key, voice.voiceId, directedText(line, themes, voice.delivery));
  await clips.put('elevenlabs', line, {
    buf: speech.audio,
    type: speech.type,
    text: lineText(line, themes),
    voiceId: voice.voiceId,
    delivery: voice.delivery,
    model: speech.model
  });
}

/** Keeps a line the person recorded in their own voice. */
export function keepRecordedLine(line: LineId, recording: Recording, themes: Theme[]): Promise<void> {
  return clips.put('own', line, { buf: recording.buf, type: recording.type, text: lineText(line, themes) });
}
