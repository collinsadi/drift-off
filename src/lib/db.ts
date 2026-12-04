// A small key-value layer over IndexedDB. Everything the app keeps (the state, voice clips, recordings)
// lives here, in this browser only. If IndexedDB is unavailable the values are held in memory, and
// `persistent` says so.

export type Store = 'state' | 'audio';

const NAME = 'drift-off';
const memory = new Map<string, unknown>();
let opening: Promise<IDBDatabase | null> | null = null;
let persistent = true;

function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      for (const store of ['state', 'audio'] satisfies Store[]) {
        if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(() => {
    persistent = false;
    return null;
  });
  return opening;
}

async function run<T>(
  store: Store,
  mode: IDBTransactionMode,
  work: (objects: IDBObjectStore) => IDBRequest<T> | void
): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise<T | undefined>((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = work(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

const slot = (store: Store, key: string) => `${store}:${key}`;

export const db = {
  async get<T>(store: Store, key: string): Promise<T | undefined> {
    const stored = await run<T>(store, 'readonly', (objects) => objects.get(key)).catch(() => undefined);
    return stored ?? (memory.get(slot(store, key)) as T | undefined);
  },
  async set(store: Store, key: string, value: unknown): Promise<void> {
    if (!(await open())) memory.set(slot(store, key), value);
    else await run(store, 'readwrite', (objects) => objects.put(value, key)).catch(() => void memory.set(slot(store, key), value));
  },
  async remove(store: Store, key: string): Promise<void> {
    memory.delete(slot(store, key));
    await run(store, 'readwrite', (objects) => objects.delete(key)).catch(() => undefined);
  },
  async keys(store: Store): Promise<string[]> {
    const stored = await run<IDBValidKey[]>(store, 'readonly', (objects) => objects.getAllKeys()).catch(() => undefined);
    const held = [...memory.keys()].filter((key) => key.startsWith(`${store}:`)).map((key) => key.slice(store.length + 1));
    return [...new Set([...(stored ?? []).map(String), ...held])];
  },
  async clear(): Promise<void> {
    memory.clear();
    await Promise.all(
      (['state', 'audio'] satisfies Store[]).map((store) => run(store, 'readwrite', (objects) => objects.clear()).catch(() => undefined))
    );
  },
  ready: () => open().then(() => undefined),
  /** False in private windows and wherever storage is blocked: nothing will survive the tab closing. */
  get persistent() {
    return persistent;
  }
};
