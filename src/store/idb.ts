import type { StateStorage } from 'zustand/middleware';

/** Minimal IndexedDB key-value storage for zustand persist (materials can be several MB). */
const DB = 'tangent';
const STORE = 'kv';
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const r = fn(t.objectStore(STORE));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

const mem = new Map<string, string>();
let useMem = typeof indexedDB === 'undefined';
export let storageWarning = useMem;

export const idbStorage: StateStorage = {
  async getItem(name) {
    if (useMem) return mem.get(name) ?? null;
    try {
      return ((await tx('readonly', (s) => s.get(name))) as string | undefined) ?? null;
    } catch {
      useMem = true;
      storageWarning = true;
      return mem.get(name) ?? null;
    }
  },
  async setItem(name, value) {
    if (useMem) { mem.set(name, value); return; }
    try {
      await tx('readwrite', (s) => s.put(value, name));
    } catch {
      useMem = true;
      storageWarning = true;
      mem.set(name, value);
    }
  },
  async removeItem(name) {
    mem.delete(name);
    if (!useMem) await tx('readwrite', (s) => s.delete(name)).catch(() => undefined);
  },
};
