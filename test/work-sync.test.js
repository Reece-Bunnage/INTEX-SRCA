// Exercise the actual browser sync module with a phone store and HTTP doubles.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const asModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const storeModule = asModule(['listRecords', 'getRecord', 'putRecord', 'photosFor', 'putPhoto', 'cacheServerRecords']
  .map((name) => `export const ${name} = (...args) => globalThis.workSyncStore.${name}(...args);`).join('\n'));
const source = fs.readFileSync(path.join(__dirname, '../public/js/work/sync.js'), 'utf8')
  .replace("'./store.js'", JSON.stringify(storeModule));
let phone, photos, office, posts, uploads, version = 0;
beforeEach(() => {
  phone = new Map(); photos = new Map(); office = []; posts = []; uploads = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  globalThis.workSyncStore = {
    listRecords: async () => [...phone.values()], getRecord: async (id) => phone.get(id),
    putRecord: async (record) => phone.set(record.id, record),
    photosFor: async (id) => [...photos.values()].filter((photo) => photo.recordId === id),
    putPhoto: async (photo) => photos.set(photo.id, photo), cacheServerRecords: () => {},
  };
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method === 'POST') {
      const body = JSON.parse(options.body); posts.push(body);
      const saved = { ...body, expectedPhotoIds: body.photoIds, photoIds: [], version: 1, status: 'submitted', hasOpenConflict: false };
      office = [saved];
      return Response.json({ result: 'created', record: saved }, { status: 201 });
    }
    if (options.method === 'PUT') { uploads.push(options.body); return Response.json({ result: 'created' }, { status: 201 }); }
    return Response.json({ records: office, storage: 'postgresql', serverTime: new Date().toISOString() });
  };
});
const load = () => import(asModule(`${source}\n// instance ${version++}`));
const record = (changes = {}) => ({ id: 'record-1', workerId: 4, state: 'sent', kind: 'home_visit', details: { household: 'Phone copy' },
  occurredOn: '2026-12-01', community: 'Community', photoIds: ['photo-1'], serverPhotoIds: ['photo-1'], version: 1, ...changes });

test('an installed phone resends records and bytes acknowledged by the old memory server', async () => {
  phone.set('record-1', record());
  const blob = new Blob(['photo bytes'], { type: 'image/jpeg' });
  photos.set('photo-1', { id: 'photo-1', recordId: 'record-1', blob, uploaded: true });
  const sync = await load();
  const result = await sync.syncAll();
  assert.equal(result.sent, 1);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].baseVersion, 0);
  assert.deepEqual(posts[0].photoIds, ['photo-1']);
  assert.deepEqual(uploads, [blob]);
  assert.equal(phone.get('record-1').state, 'sent');
  assert.equal(photos.get('photo-1').uploaded, true);
});

test('photo manifests do not duplicate photos already saved on the phone and at the office', async () => {
  phone.set('record-1', record({ state: 'queued' }));
  const sync = await load();
  await sync.syncAll();
  assert.deepEqual(posts[0].photoIds, ['photo-1']);
  assert.equal(posts[0].photosExpected, 1);
});

test('office conflict resolution replaces the displayed copy and does not send discarded photos', async () => {
  phone.set('record-1', record({ state: 'conflict' }));
  photos.set('photo-1', { id: 'photo-1', recordId: 'record-1', blob: new Blob(['discarded']), uploaded: false });
  office = [{ ...record(), details: { household: 'Office copy' }, photoIds: [], expectedPhotoIds: [], version: 3, status: 'submitted', hasOpenConflict: false }];
  const sync = await load();
  await sync.syncAll();
  assert.equal(phone.get('record-1').details.household, 'Office copy');
  assert.equal(phone.get('record-1').state, 'sent');
  assert.deepEqual(phone.get('record-1').photoIds, []);
  assert.equal(uploads.length, 0);
  assert.equal(posts.length, 0);
});

test('offline drafts stay on the phone without HTTP requests', async () => {
  navigator.onLine = false;
  phone.set('record-1', record({ state: 'draft' }));
  const sync = await load();
  assert.deepEqual(await sync.syncAll(), { offline: true });
  assert.equal(phone.get('record-1').state, 'draft');
  assert.equal(posts.length, 0);
});
