// Encrypts a secret under a passphrase, for keeping an API key in the browser.
//
// The key is AES-256-GCM. Its bytes come from the passphrase through PBKDF2-SHA-256 with a random salt, so
// what is stored is useless without the passphrase, and a wrong passphrase is detected rather than
// producing garbage. Nothing here leaves the page.

export interface SealedSecret {
  version: 1;
  kdf: 'PBKDF2-SHA-256';
  iterations: number;
  /** Base64. */
  salt: string;
  iv: string;
  data: string;
}

export class WrongPassphrase extends Error {
  constructor() {
    super('That passphrase does not open the key.');
    this.name = 'WrongPassphrase';
  }
}

// OWASP's 2023 figure for PBKDF2-HMAC-SHA-256.
const ITERATIONS = 600_000;
export const MIN_PASSPHRASE = 8;

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt'
  ]);
}

export async function seal(secret: string, passphrase: string): Promise<SealedSecret> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(secret));
  return {
    version: 1,
    kdf: 'PBKDF2-SHA-256',
    iterations: ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(data))
  };
}

export async function unseal(sealed: SealedSecret, passphrase: string): Promise<string> {
  const key = await deriveKey(passphrase, fromBase64(sealed.salt), sealed.iterations);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(sealed.iv) }, key, fromBase64(sealed.data));
    return new TextDecoder().decode(plain);
  } catch {
    throw new WrongPassphrase();
  }
}

export function isSealedSecret(value: unknown): value is SealedSecret {
  const candidate = value as Partial<SealedSecret> | null;
  return Boolean(
    candidate &&
    candidate.version === 1 &&
    candidate.kdf === 'PBKDF2-SHA-256' &&
    candidate.salt &&
    candidate.iv &&
    candidate.data &&
    candidate.iterations
  );
}
