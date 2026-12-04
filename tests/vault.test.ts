import { describe, expect, it } from 'vitest';
import { isSealedSecret, seal, unseal, WrongPassphrase } from '../src/lib/vault';

describe('the vault', () => {
  it('opens with the passphrase it was sealed with', async () => {
    const sealed = await seal('sk_test_1234567890', 'correct horse battery');
    expect(await unseal(sealed, 'correct horse battery')).toBe('sk_test_1234567890');
  });
  it('refuses a wrong passphrase', async () => {
    const sealed = await seal('sk_test_1234567890', 'correct horse battery');
    await expect(unseal(sealed, 'correct horse batterz')).rejects.toBeInstanceOf(WrongPassphrase);
  });
  it('never stores the secret or the passphrase in the clear', async () => {
    const sealed = await seal('sk_test_1234567890', 'correct horse battery');
    const stored = JSON.stringify(sealed);
    expect(stored).not.toContain('sk_test');
    expect(stored).not.toContain('correct horse');
    expect(isSealedSecret(JSON.parse(stored))).toBe(true);
    expect(sealed.iterations).toBeGreaterThanOrEqual(600_000);
  });
  it('uses a fresh salt and nonce every time', async () => {
    const [a, b] = await Promise.all([seal('same', 'same passphrase'), seal('same', 'same passphrase')]);
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    expect(a.data).not.toBe(b.data);
  });
  it('detects a sealed secret that was tampered with', async () => {
    const sealed = await seal('sk_test_1234567890', 'correct horse battery');
    const flipped = { ...sealed, data: (sealed.data[0] === 'A' ? 'B' : 'A') + sealed.data.slice(1) };
    await expect(unseal(flipped, 'correct horse battery')).rejects.toBeInstanceOf(WrongPassphrase);
  });
});
