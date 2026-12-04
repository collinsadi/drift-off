// The session's clock. Waits are measured against the wall clock and checked on every tick, so a late tick
// only delays a step and never skips one.

type Listener = () => void;

const listeners = new Set<Listener>();
let started = false;

function start() {
  if (started) return;
  started = true;
  const fire = () => listeners.forEach((listener) => listener());
  try {
    const worker = new Worker(new URL('./ticker.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = fire;
  } catch {
    // No worker: the page's own timer below still ticks.
  }
  setInterval(fire, 500);
}

/** Calls `listener` about four times a second. Returns a function that stops it. */
export function onTick(listener: Listener): () => void {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Resolves once `ms` have passed. Rejects with the signal's reason if it aborts first. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  const deadline = Date.now() + ms;
  return new Promise((resolve, reject) => {
    const check = () => {
      if (signal?.aborted) {
        stop();
        reject(signal.reason);
      } else if (Date.now() >= deadline) {
        stop();
        resolve();
      }
    };
    const stop = onTick(check);
    check();
  });
}
