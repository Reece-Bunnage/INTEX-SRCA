const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

function rippleEnvironment(reducedMotion = false) {
  const context = vm.createContext({ window: { matchMedia: () => ({ matches: reducedMotion }) } });
  const code = readFileSync(require.resolve('../public/js/real-map.js'), 'utf8')
    .replaceAll('export function ', 'function ');
  vm.runInContext(code, context);
  return context.rippleMarker;
}

test('map ripple restarts on repeat selection without moving the marker', () => {
  const ripple = rippleEnvironment();
  let cancelled = 0;
  const calls = [];
  const marker = { animate: (frames, options) => {
    calls.push({ frames, options });
    return { cancel: () => { cancelled += 1; } };
  } };
  ripple(marker);
  ripple(marker);
  assert.equal(calls.length, 2);
  assert.equal(cancelled, 1);
  assert.ok(calls[0].options.duration < 1000);
  assert.ok(calls[0].frames.every((frame) => !('transform' in frame)));
  assert.match(calls[0].frames.at(-1).boxShadow, /rgba\(162, 71, 48, 0\)/);
});

test('map ripple respects reduced motion', () => {
  rippleEnvironment(true)({ animate: () => assert.fail('Reduced motion must skip animation') });
});

test('map ripple tolerates missing markers and animation support', () => {
  const ripple = rippleEnvironment();
  assert.doesNotThrow(() => { ripple(null); ripple({}); });
});
