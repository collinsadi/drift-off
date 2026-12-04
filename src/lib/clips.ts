import type { LineId } from '../domain/lines';
import type { DeliveryId, VoiceSource } from '../domain/types';
import { db } from './db';

// The voice lines, as recorded or generated. Each voice source keeps its own set, so switching between
// them loses nothing.

export interface StoredClip {
  buf: ArrayBuffer;
  type: string;
  /** The words the clip says. If the line's words change (a theme is renamed), the clip is stale. */
  text: string;
  /** For generated clips: what made it. */
  voiceId?: string;
  delivery?: DeliveryId;
  model?: string;
}

export type ClipState = 'ready' | 'stale' | 'missing';

type ClipSource = Exclude<VoiceSource, 'device'>;

const key = (source: ClipSource, line: LineId) => `clip:${source}:${line}`;
const listeners = new Set<() => void>();
let version = 0;

function changed() {
  version++;
  listeners.forEach((listener) => listener());
}

export const clips = {
  get: (source: ClipSource, line: LineId) => db.get<StoredClip>('audio', key(source, line)),

  async put(source: ClipSource, line: LineId, clip: StoredClip): Promise<void> {
    await db.set('audio', key(source, line), clip);
    changed();
  },

  async remove(source: ClipSource, line: LineId): Promise<void> {
    await db.remove('audio', key(source, line));
    changed();
  },

  /** For each line: is there a clip, and does it still say the right words? */
  async states(source: ClipSource, lines: { id: LineId; text: string }[]): Promise<Record<string, ClipState>> {
    const entries = await Promise.all(
      lines.map(async (line) => {
        const clip = await clips.get(source, line.id);
        return [line.id, !clip ? 'missing' : clip.text === line.text ? 'ready' : 'stale'] as const;
      })
    );
    return Object.fromEntries(entries);
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Changes whenever a clip is saved or removed, for anything that needs to look again. */
  version: () => version
};
