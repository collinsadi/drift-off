// Keeps the screen on for the length of a session. The browser drops the lock whenever the page is hidden,
// so it is asked for again each time the page comes back.

let lock: WakeLockSentinel | null = null;
let wanted = false;

async function acquire() {
  try {
    lock = (await navigator.wakeLock?.request('screen')) ?? null;
  } catch {
    lock = null; // Refused, or not supported: the person's own screen settings decide.
  }
}

document.addEventListener('visibilitychange', () => {
  if (wanted && document.visibilityState === 'visible') void acquire();
});

export const wakeLock = {
  async on(): Promise<void> {
    wanted = true;
    await acquire();
  },
  off(): void {
    wanted = false;
    void lock?.release().catch(() => undefined);
    lock = null;
  }
};
