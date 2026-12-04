import { db } from './db';
import { transcribe } from './elevenlabs';
import { fileExtension, toWav, type Recording } from './wav';

// Reports: what the sleeper said at each wake-up, kept as recordings in this browser.

export const reportKey = (nightId: string, round: number): string => `report:${nightId}:${round}`;

export const saveReport = (key: string, recording: Recording): Promise<void> => db.set('audio', key, recording);

export const loadReport = (key: string): Promise<Recording | undefined> => db.get<Recording>('audio', key);

/** Sends one report to ElevenLabs and returns what was said. This is the only time a recording leaves the browser. */
export async function transcribeReport(apiKey: string, key: string): Promise<string> {
  const original = await loadReport(key);
  if (!original) throw new Error('This recording is not in this browser.');
  const audio = await toWav(original).catch(() => original);
  return transcribe(apiKey, new Blob([audio.buf], { type: audio.type }), `report.${fileExtension(audio.type)}`);
}
