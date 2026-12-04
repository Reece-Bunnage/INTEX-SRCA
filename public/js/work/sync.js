/*
 * Sending records from the phone to the office, and what to tell the worker.
 *
 * Order: records first, then their photos one at a time (so a slow photo
 * never holds up the record), then fetch the office's latest statuses.
 * Records keep a `state` on the phone:
 *   draft     saved on this phone, not finished (never sent)
 *   queued    finished; waiting to be sent
 *   sent      the office confirmed it has the record
 *   conflict  the office changed it meanwhile; both copies kept
 *
 * Sending is tried when a page opens, when the connection comes back, when
 * the app comes back to the screen, after a record is saved, and on "Try
 * again now". Failures that may fix themselves (no signal, timeouts, server
 * errors, "too busy") are retried with growing, randomised gaps while the
 * app is open. Failures that won't (invalid record, not this worker's
 * record, a photo the office refuses) are not retried; the worker is told
 * what to do. A record keeps its id on every attempt, so retries never make
 * duplicates.
 *
 * The backend saves records in PostgreSQL. If the office's list doesn't have
 * a record this phone sent (for example, one sent before records moved to
 * the database), it is queued again with its photos and re-sent. Browsers
 * can't be relied on to send while the app is closed (Background Sync isn't
 * everywhere), so the app says "when you open the app with internet".
 */

import * as store from './store.js';

const API = '/work/api/records';
const RECORD_TIMEOUT_MS = 20000;
const PHOTO_TIMEOUT_MS = 90000;
const RETRY_BASE_MS = 15000;
const RETRY_MAX_MS = 5 * 60 * 1000;

export const isOnline = () => navigator.onLine;

let syncing = null;
let failures = 0;
let retryTimer = null;

/** Sends everything that's waiting. Safe to call often; runs one at a time. */
export function syncAll() {
  if (!syncing) syncing = doSync().finally(() => { syncing = null; });
  return syncing;
}

/** Growing, randomised gaps (15 s, 30 s, 1 min … up to 5 min) while the app is open. */
function scheduleRetry(failed) {
  clearTimeout(retryTimer);
  if (!failed) { failures = 0; return; }
  failures += 1;
  const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (failures - 1)) * (0.75 + Math.random() * 0.5);
  retryTimer = setTimeout(() => syncAll(), delay);
}

async function send(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, credentials: 'same-origin', signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const isTemporary = (status) => status === 408 || status === 429 || status >= 500;

/** Removes a record and its photos from this phone. */
export async function removeFromPhone(id) {
  for (const photo of await store.photosFor(id)) await store.deletePhoto(photo.id);
  await store.deleteRecord(id);
}

/** True while the office has never received this record, so deleting it loses nothing the office has. */
export const neverSent = (record) => record.source !== 'office' && ['draft', 'queued'].includes(record.state)
  && !record.version && !record.baseVersion && !(record.serverPhotoIds || []).length;

async function doSync() {
  if (!isOnline()) return { offline: true };
  const summary = { sent: 0, conflicts: 0, photoFailures: 0, signedOut: false, failed: false };
  // Recover copies previously acknowledged by the old in-memory server.
  await refreshFromOffice();
  const records = await store.listRecords();

  for (const record of records.filter((r) => r.state === 'queued' && r.lastError !== 'forbidden')) {
    const outcome = await sendRecord(record);
    if (outcome === 'signed-out') { summary.signedOut = true; break; }
    if (outcome === 'sent') summary.sent += 1;
    if (outcome === 'conflict') summary.conflicts += 1;
    if (outcome === 'failed') summary.failed = true;
  }
  if (!summary.signedOut) {
    await refreshFromOffice();
    for (const record of (await store.listRecords()).filter((r) => r.state === 'sent')) {
      const result = await sendPhotos(record);
      summary.photoFailures += result.failures;
      if (result.signedOut) { summary.signedOut = true; break; }
    }
    if (!summary.signedOut) await refreshFromOffice();
  }
  window.dispatchEvent(new CustomEvent('records-changed', { detail: summary }));
  scheduleRetry(!summary.signedOut && (summary.failed || summary.photoFailures > 0));
  return summary;
}

async function sendRecord(record) {
  const photoIds = [...new Set([...(record.serverPhotoIds || []), ...(record.photoIds || [])])];
  const payload = {
    id: record.id,
    kind: record.kind,
    details: record.details,
    occurredOn: record.occurredOn,
    community: record.community,
    location: record.location,
    baseVersion: record.baseVersion || 0,
    revision: record.revision,
    photoIds,
    photosExpected: photoIds.length,
  };
  const attempt = { attempts: (record.attempts || 0) + 1, lastAttemptAt: new Date().toISOString() };
  let response;
  try {
    response = await send(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    }, RECORD_TIMEOUT_MS);
  } catch {
    await store.putRecord({ ...record, ...attempt, lastError: 'network' });
    return 'failed';
  }
  if (response.status === 401) {
    await store.putRecord({ ...record, ...attempt, lastError: 'signed-out' });
    return 'signed-out';
  }
  const body = await response.json().catch(() => ({}));
  if (response.status === 422) {
    // The office couldn't accept it: back to a draft so the worker can fix it.
    await store.putRecord({ ...record, ...attempt, state: 'draft', lastError: 'invalid', problems: body.problems || [] });
    return 'invalid';
  }
  if (response.status === 403) {
    await store.putRecord({ ...record, ...attempt, lastError: 'forbidden' });
    return 'forbidden';
  }
  if (response.status === 410) {
    // The office deleted this record: don't keep sending it.
    await removeFromPhone(record.id);
    return 'deleted';
  }
  if (response.status === 409) {
    await store.putRecord({ ...record, ...attempt, state: 'conflict', lastError: null, serverStatus: body.record?.status, version: body.record?.version });
    return 'conflict';
  }
  if (!response.ok && !isTemporary(response.status)) {
    // Sending the same thing again won't help: back to the worker.
    await store.putRecord({ ...record, ...attempt, state: 'draft', lastError: 'invalid', problems: ['The office couldn’t read this record. Check it and save it again.'] });
    return 'invalid';
  }
  if (!response.ok || !body.record) {
    await store.putRecord({ ...record, ...attempt, lastError: 'server' });
    return 'failed';
  }
  await store.putRecord({
    ...record,
    state: 'sent',
    lastError: null,
    problems: [],
    attempts: 0,
    serverStatus: body.record.status,
    reviewNote: body.record.reviewNote,
    version: body.record.version,
    baseVersion: body.record.version,
    sentAt: new Date().toISOString(),
  });
  return 'sent';
}

/** Sends this record's unsent photos, one at a time, as JPEG files. */
async function sendPhotos(record) {
  let failures = 0;
  for (const photo of await store.photosFor(record.id)) {
    if (photo.uploaded || photo.uploadError === 'rejected' || !(record.photoIds || []).includes(photo.id)) continue;
    const info = {
      kind: photo.kind,
      showsPerson: photo.showsPerson,
      subjectIsChild: photo.subjectIsChild,
      consentGiven: photo.consentGiven,
      consentBy: photo.consentBy,
    };
    let response;
    try {
      response = await send(`${API}/${record.id}/photos/${photo.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg', 'X-Photo-Info': encodeURIComponent(JSON.stringify(info)) },
        body: photo.blob,
      }, PHOTO_TIMEOUT_MS);
    } catch {
      await store.putPhoto({ ...photo, uploadError: 'interrupted' });
      failures += 1;
      continue;
    }
    if (response.status === 401) return { failures, signedOut: true };
    if (response.ok) {
      await store.putPhoto({ ...photo, uploaded: true, uploadError: null });
    } else if (response.status === 413 || response.status === 422 || response.status === 403) {
      await store.putPhoto({ ...photo, uploadError: 'rejected' }); // won't succeed if sent again
    } else {
      await store.putPhoto({ ...photo, uploadError: 'interrupted' });
      failures += 1;
    }
  }
  return { failures, signedOut: false };
}

/** Fetches the office's statuses (accepted, change requested…) for this worker. */
export async function refreshFromOffice() {
  if (!isOnline()) return null;
  try {
    const response = await send(API, { headers: { Accept: 'application/json' } }, RECORD_TIMEOUT_MS);
    if (!response.ok) return null;
    const { records, serverTime, storage, deletedIds = [] } = await response.json();
    if (!Array.isArray(records)) return null;
    store.cacheServerRecords(records, serverTime);
    // Records the office deleted leave this phone too, instead of being sent again.
    const deleted = new Set(Array.isArray(deletedIds) ? deletedIds : []);
    for (const local of await store.listRecords()) {
      if (deleted.has(local.id)) await removeFromPhone(local.id);
    }
    if (storage === 'postgresql') {
      const ids = new Set(records.map((record) => record.id));
      for (const local of await store.listRecords()) {
        if (!ids.has(local.id) && ['sent', 'conflict'].includes(local.state)) {
          // Keep drafts and photo bytes. Previously sent copies need a durable acknowledgment.
          await store.putRecord({ ...local, state: 'queued', baseVersion: 0, serverPhotoIds: [], lastError: null });
          for (const photo of await store.photosFor(local.id)) {
            if ((local.photoIds || []).includes(photo.id)) await store.putPhoto({ ...photo, uploaded: false, uploadError: null });
          }
        }
      }
    }
    for (const server of records) {
      const local = await store.getRecord(server.id);
      if (!local) continue;
      if (local.state === 'sent' || (local.state === 'conflict' && !server.hasOpenConflict)) {
        await store.putRecord({ ...local, state: 'sent', details: server.details, occurredOn: server.occurredOn,
          community: server.community, location: server.location, serverPhotoIds: server.photoIds,
          photoIds: Array.isArray(server.expectedPhotoIds) ? (local.photoIds || []).filter((id) => server.expectedPhotoIds.includes(id)) : local.photoIds,
          serverStatus: server.status, reviewNote: server.reviewNote, version: server.version, baseVersion: server.version });
      }
    }
    return records;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------- What to say

/**
 * The status a worker sees. Saving on the phone, sending to the office and
 * the office's check are separate events, so each has its own words, icon
 * and color.
 */
export function describe(record, { photosPending = 0, photosRejected = 0 } = {}) {
  if (record.state === 'draft') {
    if (record.lastError === 'invalid') {
      return { tone: 'danger', icon: 'alert', title: 'Your record needs a small correction', message: (record.problems || []).join(' ') || 'Open the record to check it.' };
    }
    return { tone: 'local', icon: 'phoneSaved', title: 'Saved on this phone', message: 'Not finished yet. You can finish this record later.' };
  }
  if (record.state === 'queued') {
    if (record.lastError === 'signed-out') {
      return { tone: 'offline', icon: 'lock', title: 'Please sign in again to send your saved records', message: 'Your record is saved on this phone. Sign in and we will send it.' };
    }
    if (record.lastError === 'forbidden') {
      return { tone: 'danger', icon: 'alert', title: 'The office can’t take this record from your account', message: 'It is still saved on this phone. Ask the office for help.' };
    }
    if (!isOnline()) {
      return { tone: 'offline', icon: 'wifiOff', title: 'Waiting for internet', message: 'Your record is saved on this phone. We’ll send it when you have internet and the app is open.' };
    }
    if (record.lastError === 'network' || record.lastError === 'server') {
      return { tone: 'offline', icon: 'refresh', title: 'We couldn’t send your record yet', message: 'It’s still saved on this phone. We’ll keep trying while the app is open.' };
    }
    return { tone: 'offline', icon: 'refresh', title: 'Sending your record…', message: 'Your record is saved on this phone.' };
  }
  if (record.state === 'conflict') {
    return { tone: 'warning', icon: 'alert', title: 'Someone else changed this record', message: 'Both copies have been kept for the office to check. Ask the office if you need help.' };
  }
  const status = record.serverStatus || record.status;
  if (status === 'changes_requested') {
    return { tone: 'warning', icon: 'edit', title: 'Your record needs a small correction', message: record.reviewNote || 'The office asked for a change.', canEdit: true };
  }
  if (photosRejected) {
    return { tone: 'warning', icon: 'image', title: 'A photo couldn’t be sent', message: 'Open the record and take that photo again.', canEdit: true };
  }
  if (photosPending) {
    return { tone: 'offline', icon: 'image', title: 'Record sent. Photos are still waiting to send', message: 'Your photos are saved on this phone. We’ll send them when the app can connect.' };
  }
  if (status === 'accepted') {
    return { tone: 'success', icon: 'checkCircle', title: 'Record accepted', message: 'The office has checked your record.' };
  }
  return { tone: 'info', icon: 'send', title: 'Your record has been sent', message: 'It is waiting for the office to check it.' };
}

async function photosOf(record) {
  if (!record.photoIds?.length) return [];
  return (await store.photosFor(record.id)).filter((photo) => record.photoIds.includes(photo.id));
}
export const pendingPhotoCount = async (record) =>
  (await photosOf(record)).filter((photo) => !photo.uploaded && photo.uploadError !== 'rejected').length;
export const rejectedPhotoCount = async (record) =>
  (await photosOf(record)).filter((photo) => photo.uploadError === 'rejected').length;

// Send whenever the connection comes back or the app returns to the screen.
window.addEventListener('online', () => syncAll());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && isOnline()) syncAll();
});
window.addEventListener('offline', () => window.dispatchEvent(new CustomEvent('records-changed', { detail: { offline: true } })));
