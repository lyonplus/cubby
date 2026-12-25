/**
 * IndexedDB persistence for Cubby.
 * Database: cubby
 * Stores:
 *   items   — local inventory records (including soft-delete tombstones)
 *   meta    — sync cursor and session-related state (syncRev, historyRev, lastSyncAt)
 *   history — local item edit history, including offline edits
 */

export const DB_NAME = 'cubby';
export const DB_VERSION = 2;
export const ITEMS_STORE = 'items';
export const META_STORE = 'meta';
export const HISTORY_STORE = 'history';

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

export function openDb(indexedDBImpl = globalThis.indexedDB) {
  if (!indexedDBImpl) return Promise.reject(new Error('IndexedDB is not available.'));
  return new Promise((resolve, reject) => {
    const request = indexedDBImpl.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ITEMS_STORE)) {
        const items = db.createObjectStore(ITEMS_STORE, { keyPath: 'id' });
        items.createIndex('type', 'type', { unique: false });
        items.createIndex('location', 'location', { unique: false });
        items.createIndex('updatedAt', 'updatedAt', { unique: false });
        items.createIndex('deletedAt', 'deletedAt', { unique: false });
        items.createIndex('pendingSync', 'pendingSync', { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(HISTORY_STORE)) {
        const history = db.createObjectStore(HISTORY_STORE, { keyPath: 'id' });
        history.createIndex('itemId', 'itemId', { unique: false });
        history.createIndex('at', 'at', { unique: false });
        history.createIndex('pendingSync', 'pendingSync', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllItems(db) {
  const tx = db.transaction(ITEMS_STORE, 'readonly');
  const items = await requestToPromise(tx.objectStore(ITEMS_STORE).getAll());
  await txDone(tx);
  return items || [];
}

export async function getItem(db, id) {
  const tx = db.transaction(ITEMS_STORE, 'readonly');
  const item = await requestToPromise(tx.objectStore(ITEMS_STORE).get(id));
  await txDone(tx);
  return item || null;
}

export async function putItem(db, item) {
  const tx = db.transaction(ITEMS_STORE, 'readwrite');
  tx.objectStore(ITEMS_STORE).put(item);
  await txDone(tx);
  return item;
}

export async function putItems(db, items) {
  const tx = db.transaction(ITEMS_STORE, 'readwrite');
  const store = tx.objectStore(ITEMS_STORE);
  for (const item of items) store.put(item);
  await txDone(tx);
  return items;
}

export async function getAllHistory(db) {
  const tx = db.transaction(HISTORY_STORE, 'readonly');
  const rows = await requestToPromise(tx.objectStore(HISTORY_STORE).getAll());
  await txDone(tx);
  return rows || [];
}

export async function putHistory(db, entry) {
  const tx = db.transaction(HISTORY_STORE, 'readwrite');
  tx.objectStore(HISTORY_STORE).put(entry);
  await txDone(tx);
  return entry;
}

export async function putHistoryEntries(db, entries) {
  const tx = db.transaction(HISTORY_STORE, 'readwrite');
  const store = tx.objectStore(HISTORY_STORE);
  for (const entry of entries) store.put(entry);
  await txDone(tx);
  return entries;
}

export async function getMeta(db, key, fallback = null) {
  const tx = db.transaction(META_STORE, 'readonly');
  const row = await requestToPromise(tx.objectStore(META_STORE).get(key));
  await txDone(tx);
  return row ? row.value : fallback;
}

export async function setMeta(db, key, value) {
  const tx = db.transaction(META_STORE, 'readwrite');
  tx.objectStore(META_STORE).put({ key, value });
  await txDone(tx);
  return value;
}

/** Reserved for Step 2 last-write-wins sync. */
export async function getSyncRev(db) {
  return getMeta(db, 'syncRev', 0);
}

export async function setSyncRev(db, syncRev) {
  return setMeta(db, 'syncRev', syncRev);
}

export function createMemoryStore(seed = [], historySeed = []) {
  const items = new Map(seed.map((item) => [item.id, structuredClone(item)]));
  const history = new Map(historySeed.map((entry) => [entry.id, structuredClone(entry)]));
  const meta = new Map();
  return {
    async getAllItems() {
      return [...items.values()].map((item) => structuredClone(item));
    },
    async getItem(id) {
      const item = items.get(id);
      return item ? structuredClone(item) : null;
    },
    async putItem(item) {
      items.set(item.id, structuredClone(item));
      return item;
    },
    async putItems(list) {
      for (const item of list) items.set(item.id, structuredClone(item));
      return list;
    },
    async getAllHistory() {
      return [...history.values()].map((entry) => structuredClone(entry));
    },
    async putHistory(entry) {
      history.set(entry.id, structuredClone(entry));
      return entry;
    },
    async putHistoryEntries(list) {
      for (const entry of list) history.set(entry.id, structuredClone(entry));
      return list;
    },
    async getMeta(key, fallback = null) {
      return meta.has(key) ? meta.get(key) : fallback;
    },
    async setMeta(key, value) {
      meta.set(key, value);
      return value;
    },
    async getSyncRev() {
      return meta.has('syncRev') ? meta.get('syncRev') : 0;
    },
    async setSyncRev(syncRev) {
      meta.set('syncRev', syncRev);
      return syncRev;
    },
  };
}

export function wrapIndexedDb(db) {
  return {
    getAllItems: () => getAllItems(db),
    getItem: (id) => getItem(db, id),
    putItem: (item) => putItem(db, item),
    putItems: (items) => putItems(db, items),
    getAllHistory: () => getAllHistory(db),
    putHistory: (entry) => putHistory(db, entry),
    putHistoryEntries: (entries) => putHistoryEntries(db, entries),
    getMeta: (key, fallback) => getMeta(db, key, fallback),
    setMeta: (key, value) => setMeta(db, key, value),
    getSyncRev: () => getSyncRev(db),
    setSyncRev: (syncRev) => setSyncRev(db, syncRev),
  };
}
