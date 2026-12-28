import type { HistoryItem, PrivateVoice } from "../types";

/** IndexedDB in the visitor's own browser. Nothing here is ever sent anywhere. */
const NAME = "localvoice";
type Stores = { history: HistoryItem; voices: PrivateVoice };

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("history", { keyPath: "id" });
      request.result.createObjectStore("voices", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error);
    };
  });
  return opening;
}

async function run<T>(
  store: keyof Stores,
  mode: IDBTransactionMode,
  action: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? request.error);
  });
}

export const db = {
  all: <S extends keyof Stores>(store: S) => run<Stores[S][]>(store, "readonly", (s) => s.getAll()),
  put: <S extends keyof Stores>(store: S, item: Stores[S]) => run(store, "readwrite", (s) => s.put(item)),
  remove: (store: keyof Stores, id: string) => run(store, "readwrite", (s) => s.delete(id)),
  clear: (store: keyof Stores) => run(store, "readwrite", (s) => s.clear()),
};
