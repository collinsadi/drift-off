import { defaultState } from '../domain/defaults';
import type { AppState } from '../domain/types';
import { db } from './db';

// The app's state: one object, changed through `update` and written to IndexedDB on every change.

type Listener = () => void;

const KEY = 'app';
const listeners = new Set<Listener>();
let state: AppState = defaultState();

const emit = () => listeners.forEach((listener) => listener());

function isState(value: unknown): value is AppState {
  const candidate = value as Partial<AppState> | null;
  return Boolean(
    candidate && candidate.version === 2 && candidate.plan && Array.isArray(candidate.plan.themes) && Array.isArray(candidate.nights)
  );
}

/** Fills anything a saved state lacks from the defaults, and closes a night the page was reloaded in the middle of. */
function restore(saved: AppState): AppState {
  const fresh = defaultState();
  const next: AppState = {
    ...fresh,
    ...saved,
    plan: { ...fresh.plan, ...saved.plan },
    timing: { ...fresh.timing, ...saved.timing },
    voice: { ...fresh.voice, ...saved.voice },
    sound: { ...fresh.sound, ...saved.sound }
  };
  for (const night of next.nights) {
    if (!night.running) continue;
    night.running = false;
    night.endedEarly = true;
    night.endedAt ??= Date.now();
    night.counted = night.rounds.some((round) => round.recording || round.finished);
  }
  return next;
}

export const store = {
  get: (): AppState => state,

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Changes the state. The recipe may edit its draft freely. */
  update(recipe: (draft: AppState) => void): void {
    const draft = structuredClone(state);
    recipe(draft);
    state = draft;
    emit();
    void store.save();
  },

  async load(): Promise<void> {
    await db.ready();
    const saved = await db.get<unknown>('state', KEY);
    if (isState(saved)) state = restore(saved);
    emit();
  },

  /** Resolves once the state is written. Awaited after anything that must not be lost, such as a finished wake-up. */
  save: (): Promise<void> => db.set('state', KEY, state),

  /** Erases everything this app keeps in the browser. */
  async reset(): Promise<void> {
    await db.clear();
    state = defaultState();
    emit();
  }
};
