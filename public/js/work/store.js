/*
 * Storage on the phone (IndexedDB). Records and their photos are written
 * here first, so nothing is lost if the connection drops or the worker
 * leaves the page. Functions only resolve after the write has finished, so
 * the app can say "Saved on this phone" truthfully.
 *
 * Records carry the worker's id (see isMine). Sign-out keeps unsent records
 * on the phone, so nothing is lost; they are sent when that worker signs in.
 */

const DB_NAME = 'srca-work';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('This browser can’t save records on the phone.'));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('photos')) {
          const photos = db.createObjectStore('photos', { keyPath: 'id' });
          photos.createIndex('recordId', 'recordId');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

async function run(storeName, mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    const request = action(store);
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Save cancelled'));
  });
}

// Records belong to the worker who made them, so a shared phone never shows or
// sends one worker's records as another's. Records saved before this rule
// have no workerId and stay visible.
export const currentWorkerId = () => document.body?.dataset.workerId || null;
const isMine = (record) => record && (!record.workerId || String(record.workerId) === currentWorkerId());

export const getRecord = async (id) => {
  const record = await run('records', 'readonly', (store) => store.get(id));
  return isMine(record) ? record : undefined;
};
export const listRecords = async () => ((await run('records', 'readonly', (store) => store.getAll())) || []).filter(isMine);
export const putRecord = (record) => run('records', 'readwrite', (store) => store.put({ ...record, updatedAt: new Date().toISOString() }));
export const deleteRecord = (id) => run('records', 'readwrite', (store) => store.delete(id));

export const getPhoto = (id) => run('photos', 'readonly', (store) => store.get(id));
export const putPhoto = (photo) => run('photos', 'readwrite', (store) => store.put(photo));
export const deletePhoto = (id) => run('photos', 'readwrite', (store) => store.delete(id));
export const photosFor = async (recordId) =>
  (await run('photos', 'readonly', (store) => store.index('recordId').getAll(recordId))) || [];

export async function clearPhone() {
  await run('records', 'readwrite', (store) => store.clear());
  await run('photos', 'readwrite', (store) => store.clear());
  localStorage.removeItem('srca-server-records');
}

/** A random id made on the phone, so retries never create duplicates. */
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16)); // works without HTTPS too
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// ------------------------------------------- Prototype simulation settings

const SIM_KEY = 'srca-sim';
export function sim() {
  try {
    return { offline: false, failPhoto: false, ...JSON.parse(localStorage.getItem(SIM_KEY) || '{}') };
  } catch {
    return { offline: false, failPhoto: false };
  }
}
export function setSim(changes) {
  localStorage.setItem(SIM_KEY, JSON.stringify({ ...sim(), ...changes }));
  window.dispatchEvent(new CustomEvent('sim-change'));
}

/** Last list of records the office sent back, for showing while offline. */
export function cachedServerRecords() {
  try {
    return JSON.parse(localStorage.getItem('srca-server-records') || 'null');
  } catch {
    return null;
  }
}
export function cacheServerRecords(records, serverTime) {
  try {
    localStorage.setItem('srca-server-records', JSON.stringify({ records, serverTime }));
  } catch {
    /* the cache is only a convenience */
  }
}
