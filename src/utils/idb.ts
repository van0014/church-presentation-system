/**
 * Tiny IndexedDB wrapper. Used for anything too big for localStorage
 * (images, videos, backgrounds) and for cached scripture lookups.
 * Output windows share the same origin, so they read these stores directly —
 * nothing large ever travels between windows.
 */

const DB_NAME = 'church-presenter';
const DB_VERSION = 1;
export type StoreName = 'media' | 'bible';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('media')) db.createObjectStore('media');
      if (!db.objectStoreNames.contains('bible')) db.createObjectStore('bible');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function run<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export const idbGet = <T>(store: StoreName, key: string) =>
  run<T | undefined>(store, 'readonly', (s) => s.get(key));

export const idbPut = (store: StoreName, key: string, value: unknown) =>
  run(store, 'readwrite', (s) => s.put(value, key));

export const idbDelete = (store: StoreName, key: string) =>
  run(store, 'readwrite', (s) => s.delete(key));

export const idbCount = (store: StoreName) =>
  run<number>(store, 'readonly', (s) => s.count());

export const idbHas = async (store: StoreName, key: string) =>
  (await run<IDBValidKey | undefined>(store, 'readonly', (s) => s.getKey(key))) !==
  undefined;

/** Walk every record (used for the media library). */
export function idbEach<T>(store: StoreName, fn: (key: string, value: T) => void): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const req = db.transaction(store, 'readonly').objectStore(store).openCursor();
        req.onsuccess = () => {
          const c = req.result;
          if (c) {
            fn(String(c.key), c.value as T);
            c.continue();
          } else resolve();
        };
        req.onerror = () => reject(req.error);
      })
  );
}
