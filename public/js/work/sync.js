/*
 * Sending records from the phone to the office, and what to tell the worker.
 *
 * Order: records first, then their photos one at a time (so a slow photo
 * never holds up the record), then fetch the office's latest statuses.
 * Records keep a `state` on the phone:
 *   draft     saved on this phone, not finished
 *   queued    finished; waiting to be sent
 *   sent      the office confirmed it has the record
 *   conflict  the office changed it meanwhile; both copies kept
 *
 * TODO: Send records to the backend API instead of /work/demo-api. Add a
 * service worker with Background Sync so sending also happens when the app
 * is closed, and cache the app pages for opening with no connection.
 */

import * as store from './store.js';

const API = '/work/demo-api/records';

export const isOnline = () => navigator.onLine && !store.sim().offline;

let syncing = null;

/** Sends everything that's waiting. Safe to call often; runs one at a time. */
export function syncAll() {
  if (!syncing) syncing = doSync().finally(() => { syncing = null; });
  return syncing;
}

async function doSync() {
  if (!isOnline()) return { offline: true };
  const summary = { sent: 0, conflicts: 0, photoFailures: 0, signedOut: false, failed: false };
  const records = await store.listRecords();

  for (const record of records.filter((r) => r.state === 'queued')) {
    const outcome = await sendRecord(record);
    if (outcome === 'signed-out') { summary.signedOut = true; break; }
    if (outcome === 'sent') summary.sent += 1;
    if (outcome === 'conflict') summary.conflicts += 1;
    if (outcome === 'failed') summary.failed = true;
  }
  if (!summary.signedOut) {
    for (const record of (await store.listRecords()).filter((r) => r.state === 'sent' || r.state === 'conflict')) {
      summary.photoFailures += await sendPhotos(record);
    }
    await refreshFromOffice();
  }
  window.dispatchEvent(new CustomEvent('records-changed', { detail: summary }));
  if (summary.photoFailures) setTimeout(() => syncAll(), 15000); // try again
  return summary;
}

async function sendRecord(record) {
  const payload = {
    id: record.id,
    kind: record.kind,
    details: record.details,
    occurredOn: record.occurredOn,
    community: record.community,
    location: record.location,
    baseVersion: record.baseVersion || 0,
    revision: record.revision,
    photoIds: [...(record.serverPhotoIds || []), ...(record.photoIds || [])],
    photosExpected: (record.serverPhotoIds || []).length + (record.photoIds || []).length,
  };
  let response;
  try {
    response = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'same-origin',
    });
  } catch {
    await store.putRecord({ ...record, lastError: 'network' });
    return 'failed';
  }
  if (response.status === 401) {
    await store.putRecord({ ...record, lastError: 'signed-out' });
    return 'signed-out';
  }
  const body = await response.json().catch(() => ({}));
  if (response.status === 422) {
    // The office couldn't accept it: back to a draft so the worker can fix it.
    await store.putRecord({ ...record, state: 'draft', lastError: 'invalid', problems: body.problems || [] });
    return 'invalid';
  }
  if (response.status === 409) {
    await store.putRecord({ ...record, state: 'conflict', lastError: null, serverStatus: body.record?.status, version: body.record?.version });
    return 'conflict';
  }
  if (!response.ok) {
    await store.putRecord({ ...record, lastError: 'server' });
    return 'failed';
  }
  await store.putRecord({
    ...record,
    state: 'sent',
    lastError: null,
    problems: [],
    serverStatus: body.record.status,
    reviewNote: body.record.reviewNote,
    version: body.record.version,
    baseVersion: body.record.version,
    sentAt: new Date().toISOString(),
  });
  return 'sent';
}

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Returns how many photos failed to send. */
async function sendPhotos(record) {
  let failures = 0;
  for (const photo of await store.photosFor(record.id)) {
    if (photo.uploaded || !(record.photoIds || []).includes(photo.id)) continue;
    if (store.sim().failPhoto) {
      // Prototype: "Next photo upload fails" simulates a dropped connection.
      store.setSim({ failPhoto: false });
      await store.putPhoto({ ...photo, uploadError: 'interrupted' });
      failures += 1;
      continue;
    }
    try {
      const response = await fetch(`${API}/${record.id}/photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          id: photo.id,
          kind: photo.kind,
          dataUrl: await blobToDataUrl(photo.blob),
          showsPerson: photo.showsPerson,
          subjectIsChild: photo.subjectIsChild,
          consentGiven: photo.consentGiven,
          consentBy: photo.consentBy,
        }),
      });
      if (!response.ok) throw new Error(`Upload failed (${response.status})`);
      await store.putPhoto({ ...photo, uploaded: true, uploadError: null });
    } catch {
      await store.putPhoto({ ...photo, uploadError: 'interrupted' });
      failures += 1;
    }
  }
  return failures;
}

/** Fetches the office's statuses (accepted, change requested…) for this worker. */
export async function refreshFromOffice() {
  if (!isOnline()) return null;
  try {
    const response = await fetch(API, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) return null;
    const { records, serverTime } = await response.json();
    store.cacheServerRecords(records, serverTime);
    for (const server of records) {
      const local = await store.getRecord(server.id);
      if (!local) continue;
      if (local.state === 'sent' || (local.state === 'conflict' && !server.hasOpenConflict)) {
        await store.putRecord({ ...local, state: 'sent', serverStatus: server.status, reviewNote: server.reviewNote, version: server.version, baseVersion: server.version });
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
export function describe(record, { photosPending = 0 } = {}) {
  if (record.state === 'draft') {
    if (record.lastError === 'invalid') {
      return { tone: 'danger', icon: 'alert', title: 'Needs a fix before sending', message: (record.problems || []).join(' ') || 'Open the record to check it.' };
    }
    return { tone: 'local', icon: 'phoneSaved', title: 'Saved on this phone', message: 'You can finish this record later.' };
  }
  if (record.state === 'queued') {
    if (record.lastError === 'signed-out') {
      return { tone: 'offline', icon: 'lock', title: 'Not sent yet: please sign in', message: 'Your record is saved on this phone. Sign in again and we will send it.' };
    }
    if (!isOnline() || record.lastError === 'network') {
      return { tone: 'offline', icon: 'wifiOff', title: 'Waiting for internet', message: 'Your record is saved on this phone. We will send it when there is a connection.' };
    }
    return { tone: 'offline', icon: 'refresh', title: 'Sending to office…', message: 'Your record is saved on this phone.' };
  }
  if (record.state === 'conflict') {
    return { tone: 'warning', icon: 'alert', title: 'Someone else changed this record', message: 'Both copies have been kept for the office to check. Ask the office if you need help.' };
  }
  const status = record.serverStatus || record.status;
  if (status === 'changes_requested') {
    return { tone: 'warning', icon: 'edit', title: 'Please make a change', message: record.reviewNote || 'The office asked for a change.', canEdit: true };
  }
  if (photosPending) {
    return { tone: 'offline', icon: 'image', title: 'Photo not sent yet', message: 'Your photo is saved. We will try again.' };
  }
  if (status === 'accepted') {
    return { tone: 'success', icon: 'checkCircle', title: 'Record accepted', message: 'The office has checked your record.' };
  }
  return { tone: 'info', icon: 'send', title: 'Sent to office', message: 'Your record is waiting for a check.' };
}

export async function pendingPhotoCount(record) {
  if (!record.photoIds?.length) return 0;
  const photos = await store.photosFor(record.id);
  return photos.filter((photo) => record.photoIds.includes(photo.id) && !photo.uploaded).length;
}

// Send whenever the connection comes back or the simulation changes.
window.addEventListener('online', () => syncAll());
window.addEventListener('sim-change', () => {
  if (isOnline()) syncAll();
  else window.dispatchEvent(new CustomEvent('records-changed', { detail: { offline: true } }));
});
window.addEventListener('offline', () => window.dispatchEvent(new CustomEvent('records-changed', { detail: { offline: true } })));
