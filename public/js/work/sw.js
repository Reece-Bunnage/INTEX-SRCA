/*
 * Service worker for the field work app. Served at /work/sw.js with scope
 * /work, so it never controls the public site or the office.
 *
 *   Pages (/work, /work/new, /work/records, /work/records/:id, /work/help):
 *     network first, falling back to the last saved copy when there's no
 *     internet or the connection is too slow. Every record page shares one
 *     saved copy; the page reads the record id from its address.
 *   CSS, scripts, images: the saved copy first, refreshed in the background.
 *   Never handled: the sending API, sign-in and sign-out, other sites.
 *
 * Records and photos live in IndexedDB, which this file never touches, so an
 * app update can't delete anything that hasn't been sent.
 */

const VERSION = 'v6-required-metrics';
const ASSET_CACHE = `srca-work-assets-${VERSION}`;
const PAGE_CACHE = 'srca-work-pages'; // cleared at sign-out (public/js/work/app.js)
const PAGE_TIMEOUT_MS = 6000;

// Pages saved for offline use. Every record page uses the RECORD_SHELL copy.
const PAGES = ['/work', '/work/new', '/work/records', '/work/help'];
const RECORD_SHELL = '/work/records/offline';

// Modules imported by the page scripts (pages list their own CSS and scripts).
const MODULES = [
  '/js/work/app.js', '/js/work/store.js', '/js/work/sync.js', '/js/work/ui.js', '/js/work/home.js',
  '/js/work/records.js', '/js/work/record.js', '/js/work/record-form.js', '/js/staff/prototype-bar.js',
  '/img/favicon.svg', '/img/app-icon-192.png',
];

const isWorkPage = (path) => /^\/work(\/(new|help|records(\/[^/]+)?))?$/.test(path);
const isRecordPage = (path) => /^\/work\/records\/[^/]+$/.test(path);
const isAsset = (path) => /^\/(css|js|vendor\/bootstrap|img)\//.test(path);
const pageKey = (path) => (isRecordPage(path) ? RECORD_SHELL : path);

/** Saves every page and everything it loads. Pages need a signed-in session. */
async function prepareOffline() {
  const pages = await caches.open(PAGE_CACHE);
  const assets = await caches.open(ASSET_CACHE);
  const found = new Set(MODULES);
  await Promise.allSettled([...PAGES, RECORD_SHELL].map(async (path) => {
    const response = await fetch(path, { credentials: 'same-origin' });
    if (!response.ok || response.redirected) return; // signed out: try again later
    const html = await response.clone().text();
    for (const match of html.matchAll(/(?:href|src)="(\/(?:css|js|vendor|img)\/[^"]+)"/g)) found.add(match[1].replace(/&amp;/g, '&'));
    await pages.put(path, response);
  }));
  await Promise.allSettled([...found].map(async (url) => {
    const response = await fetch(url);
    if (response.ok) await assets.put(url, response);
  }));
}

async function offlineReady() {
  const pages = await caches.open(PAGE_CACHE);
  const saved = await Promise.all([...PAGES, RECORD_SHELL].map((path) => pages.match(path)));
  return saved.every(Boolean);
}

self.addEventListener('install', (event) => {
  event.waitUntil(prepareOffline().catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('srca-work-assets-') && name !== ASSET_CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const reply = (body) => event.ports[0]?.postMessage(body);
  if (event.data?.type === 'offline-ready') {
    event.waitUntil(offlineReady().then((ready) => reply({ ready })));
  } else if (event.data?.type === 'prepare-offline') {
    event.waitUntil(prepareOffline().catch(() => {}).then(offlineReady).then((ready) => reply({ ready })));
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (isWorkPage(url.pathname)) event.respondWith(page(event, url.pathname));
    return;
  }
  if (isAsset(url.pathname)) event.respondWith(asset(event, request));
});

/** Network first; the saved copy if offline or slow. Fresh copies are saved. */
async function page(event, path) {
  const pages = await caches.open(PAGE_CACHE);
  const key = pageKey(path);
  const network = fetch(event.request).then(async (response) => {
    if (response.ok && !response.redirected) await pages.put(key, response.clone());
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  const timeout = new Promise((resolve) => setTimeout(resolve, PAGE_TIMEOUT_MS, 'timeout'));
  try {
    const first = await Promise.race([network, timeout]);
    if (first !== 'timeout') return first;
    return (await pages.match(key)) || (await network);
  } catch {
    return (await pages.match(key)) || offlinePage();
  }
}

/** Saved copy first, refreshed in the background. */
async function asset(event, request) {
  const assets = await caches.open(ASSET_CACHE);
  const saved = await assets.match(request);
  const network = fetch(request).then(async (response) => {
    if (response.ok) await assets.put(request, response.clone());
    return response;
  });
  if (saved) {
    event.waitUntil(network.catch(() => {}));
    return saved;
  }
  return network;
}

function offlinePage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>No internet · SR&amp;C</title>
<style>body{font:18px/1.5 system-ui,sans-serif;margin:0;padding:24px;background:#f8eedb;color:#1f2b25}a{color:#28533d}</style>
</head><body><h1>No internet</h1>
<p>This page isn’t saved on your phone yet. Your saved records are safe.</p>
<p><a href="/work">Go to My work</a></p></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
