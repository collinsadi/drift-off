import { isSealedSecret, seal, unseal } from './vault';

// The ElevenLabs API key. While the page is open it is held in memory. It is written to this browser only
// if the person asks, and then only encrypted under their passphrase (see vault.ts). It is sent to
// api.elevenlabs.io and nowhere else.

export type KeyStatus = 'none' | 'locked' | 'ready';

const STORAGE_KEY = 'drift-off:elevenlabs-key';
const listeners = new Set<() => void>();
let key: string | null = null;

const emit = () => listeners.forEach((listener) => listener());

function stored() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return isSealedSecret(value) ? value : null;
  } catch {
    return null;
  }
}

export const apiKey = {
  get: (): string | null => key,

  status: (): KeyStatus => (key ? 'ready' : stored() ? 'locked' : 'none'),

  /** True when an encrypted copy is kept in this browser. */
  kept: (): boolean => stored() !== null,

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Uses a key for this visit. With a passphrase it is also kept, encrypted; without one, any kept copy is removed. */
  async use(value: string, passphrase?: string): Promise<void> {
    const trimmed = value.trim();
    if (passphrase) localStorage.setItem(STORAGE_KEY, JSON.stringify(await seal(trimmed, passphrase)));
    else localStorage.removeItem(STORAGE_KEY);
    key = trimmed;
    emit();
  },

  /** Opens the kept key. Throws WrongPassphrase. */
  async unlock(passphrase: string): Promise<void> {
    const sealed = stored();
    if (!sealed) return;
    key = await unseal(sealed, passphrase);
    emit();
  },

  /** Drops the key from memory and from this browser. */
  forget(): void {
    key = null;
    localStorage.removeItem(STORAGE_KEY);
    emit();
  }
};
