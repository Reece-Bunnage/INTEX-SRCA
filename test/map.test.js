const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { resetDatabase, closeDatabase } = require('./helpers/db');
const app = require('../app');
after(() => closeDatabase());

// Exercise network failure paths without depending on an external tile server.
// These DOM/Leaflet doubles verify fallback state, not browser layout.
function environment({ online = true, saveData = false, libraryAvailable = true } = {}) {
  class Element extends EventTarget {
    constructor() {
      super(); this.hidden = false; this.textContent = ''; this.clientWidth = 600; this.clientHeight = 400;
      const classes = new Set();
      this.classList = {
        add: (...names) => names.forEach((name) => classes.add(name)),
        remove: (...names) => names.forEach((name) => classes.delete(name)),
        contains: (name) => classes.has(name),
        toggle: (name, value) => value ? classes.add(name) : classes.delete(name),
      };
      this.attributes = new Map();
    }
    setAttribute(key, value) { this.attributes.set(key, value); }
    removeAttribute(key) { this.attributes.delete(key); }
    contains() { return false; }
    remove() {}
    append() {}
    focus() {}
  }
  const selectors = ['.map-stage', '[data-map-fallback]', '[data-real-map]', '[data-map-tools]', '[data-map-load-status]', '[data-map-retry]', '[data-map-toggle]', '[data-map-overview]', '[data-map-note]'];
  const nodes = Object.fromEntries(selectors.map((selector) => [selector, new Element()]));
  nodes['[data-real-map]'].hidden = true;
  nodes['[data-map-note]'].textContent = 'Illustrated map, not to scale.';
  const root = new Element(); root.querySelector = (selector) => nodes[selector];
  const window = new EventTarget();
  const timers = new Map(); let nextTimer = 1, tile, live;
  const emitter = () => ({
    callbacks: new Map(),
    on(name, callback) { this.callbacks.set(name, callback); return this; },
    off() { this.callbacks.clear(); },
    emit(name) { this.callbacks.get(name)?.(); },
  });
  if (libraryAvailable) window.L = {
    map: () => (live = { ...emitter(), fitBounds() {}, remove() { this.removed = true; } }),
    layerGroup: () => ({ addTo() { return this; }, clearLayers() {} }),
    tileLayer: () => (tile = { ...emitter(), addTo() { return this; } }),
  };
  const document = { createElement: () => new Element(), head: { append: (script) => script.onerror() }, activeElement: null };
  const code = readFileSync(require.resolve('../public/js/real-map.js'), 'utf8')
    .replace('export function enhanceMap', 'function enhanceMap');
  const context = vm.createContext({ window, document, navigator: { onLine: online, connection: { saveData } },
    setTimeout: (callback) => { const id = nextTimer++; timers.set(id, callback); return id; },
    clearTimeout: (id) => timers.delete(id),
  });
  vm.runInContext(code, context);
  context.enhanceMap(root, new Map(), () => {});
  return { nodes, window, timers, tile: () => tile, live: () => live };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

test('map stays illustrated when offline or data saving is enabled', () => {
  for (const options of [{ online: false }, { saveData: true }]) {
    const env = environment(options);
    assert.equal(env.nodes['[data-real-map]'].hidden, true);
    assert.equal(env.nodes['[data-map-fallback]'].inert, false);
    assert.equal(env.nodes['[data-map-retry]'].hidden, false);
    assert.equal(env.live(), undefined, 'no tiles requested');
  }
});

test('a failed library load leaves the illustration and retry available', async () => {
  const env = environment({ libraryAvailable: false });
  await flush();
  assert.equal(env.nodes['[data-real-map]'].hidden, true);
  assert.equal(env.nodes['[data-map-retry]'].disabled, false);
  assert.match(env.nodes['[data-map-load-status]'].textContent, /unavailable/);
  assert.equal(env.timers.size, 0);
});

test('tiles must load before showing the real map; offline restores the illustration', async () => {
  const env = environment(); await flush();
  assert.equal(env.nodes['.map-stage'].classList.contains('is-live'), false);
  env.tile().emit('tileload'); env.tile().emit('load');
  assert.equal(env.nodes['.map-stage'].classList.contains('is-live'), true);
  assert.equal(env.nodes['[data-map-fallback]'].inert, true);
  env.window.dispatchEvent(new Event('offline'));
  assert.equal(env.nodes['[data-real-map]'].hidden, true);
  assert.equal(env.nodes['[data-map-fallback]'].inert, false);
  assert.equal(env.live().removed, true);
});

test('a tile error or loading timeout restores the illustration and allows retry', async () => {
  for (const timeout of [false, true]) {
    const env = environment(); await flush();
    if (timeout) [...env.timers.values()][0]();
    else env.tile().emit('tileerror');
    assert.equal(env.nodes['[data-real-map]'].hidden, true);
    assert.equal(env.nodes['[data-map-fallback]'].inert, false);
    assert.equal(env.nodes['[data-map-retry]'].hidden, false);
    assert.equal(env.live().removed, true);
    assert.equal(env.timers.size, 0);
    env.nodes['[data-map-retry]'].dispatchEvent(new Event('click'));
    await flush();
    assert.equal(env.live().removed, undefined, 'retry creates a fresh map');
    env.tile().emit('tileload'); env.tile().emit('load');
    assert.equal(env.nodes['.map-stage'].classList.contains('is-live'), true);
  }
});

test('visitors can return to the illustrated map after a successful tile load', async () => {
  const env = environment(); await flush();
  env.tile().emit('tileload'); env.tile().emit('load');
  env.nodes['[data-map-toggle]'].dispatchEvent(new Event('click'));
  assert.equal(env.nodes['[data-real-map]'].hidden, true);
  assert.equal(env.nodes['[data-map-note]'].textContent, 'Illustrated map, not to scale.');
  assert.equal(env.nodes['[data-map-retry]'].textContent, 'Load interactive map');
});

test('map pages serve local Leaflet assets and only allow the required tile image host', async () => {
  await resetDatabase();
  const server = app.listen(0); await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const path of ['/']) {
      const res = await fetch(origin + path);
      assert.equal(res.status, 200);
      const csp = res.headers.get('content-security-policy');
      assert.match(csp, /img-src 'self' data: https:\/\/tile.openstreetmap.org/);
      assert.ok(!csp.includes('script-src https:'), 'scripts remain restricted to the site');
      assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      const html = await res.text();
      assert.match(html, /data-map-fallback/);
      assert.match(html, /data-real-map hidden/);
      assert.match(html, /\/vendor\/leaflet\/leaflet.css/);
      const data = JSON.parse(html.match(/data-map-places>(.*?)<\/script>/s)[1]);
      assert.ok(data.every((place) => Number.isFinite(place.coords.lat) && Number.isFinite(place.coords.lon)));
    }
    for (const path of ['/vendor/leaflet/leaflet.js', '/vendor/leaflet/leaflet.css', '/js/real-map.js']) {
      assert.equal((await fetch(origin + path)).status, 200, path);
    }
    assert.ok(!(await (await fetch(origin + '/about')).text()).includes('/vendor/leaflet/leaflet.css'));
  } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
});
