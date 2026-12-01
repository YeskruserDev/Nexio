'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { parseUntrustedJson } = require('../lib/safe-json');

// the renderer's deepMerge is a browser global; load the real source into a sandbox
function loadDeepMerge() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer.js'), 'utf8').replace(/\r\n/g, '\n');
  const start = src.indexOf('const MERGE_SKIP');
  const end = src.indexOf('\n}\n', src.indexOf('function deepMerge', start)) + 3;
  assert.ok(start > 0 && end > start, 'deepMerge not found in renderer.js');
  return vm.runInThisContext('(() => {\n' + src.slice(start, end) + '\nreturn deepMerge;\n})()');
}

test('drops prototype keys at any depth', () => {
  const v = parseUntrustedJson('{"a":1,"__proto__":{"polluted":true},"b":{"constructor":{"prototype":{"x":1}},"c":2}}');
  assert.deepEqual(Object.keys(v), ['a', 'b']);
  assert.deepEqual(Object.keys(v.b), ['c']);
  assert.equal({}.polluted, undefined);
});

test('rejects non-objects, oversized, deep, and huge-list inputs', () => {
  assert.throws(() => parseUntrustedJson('[1,2]'), /object/);
  assert.throws(() => parseUntrustedJson('null'), /object/);
  assert.throws(() => parseUntrustedJson('{"a":"' + 'x'.repeat(100) + '"}', { maxBytes: 50 }), /too large/);
  assert.throws(() => parseUntrustedJson('{"a":' + '['.repeat(40) + ']'.repeat(40) + '}'), /deeply/);
  assert.throws(() => parseUntrustedJson(JSON.stringify({ a: new Array(30).fill(0) }), { maxArray: 20 }), /too long/);
  assert.throws(() => parseUntrustedJson(JSON.stringify({ a: new Array(30).fill(0) }), { maxNodes: 10 }), /entries/);
  assert.throws(() => parseUntrustedJson('{not json'));
});

test('accepts an ordinary settings file and Buffers', () => {
  const v = parseUntrustedJson(Buffer.from(JSON.stringify({ theme: 'iced-dark', vpn: { enabled: true, mode: 'tor' }, speedDial: [{ url: 'https://a.test' }] })));
  assert.equal(v.theme, 'iced-dark');
  assert.equal(v.vpn.mode, 'tor');
  assert.equal(v.speedDial.length, 1);
});

test('renderer deepMerge cannot reach inherited state', () => {
  const deepMerge = loadDeepMerge();
  const base = { theme: 'a', colors: { bg: '#000' } };
  // JSON.parse keeps "__proto__" as an own key, which the old merge followed into Object.prototype
  const hostile = JSON.parse('{"__proto__":{"polluted":1},"colors":{"__proto__":{"polluted":2},"bg":"#fff"},"constructor":{"prototype":{"polluted":3}}}');
  const out = deepMerge(base, hostile);
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
  assert.equal(out.colors.bg, '#fff');
  assert.equal(Object.hasOwn(out, 'constructor'), false);
});

test('renderer deepMerge merges own nested fields and replaces leaves and arrays', () => {
  const deepMerge = loadDeepMerge();
  const base = { a: 1, nested: { x: 1, y: 2 }, list: [1, 2], keep: true };
  const out = deepMerge(base, { a: 2, nested: { y: 3, z: 4 }, list: [9], extra: 'e' });
  assert.equal(out.a, 2);
  assert.equal(out.nested.x, 1);
  assert.equal(out.nested.y, 3);
  assert.equal(out.nested.z, 4);
  assert.deepEqual([...out.list], [9]);
  assert.equal(out.keep, true);
  assert.equal(out.extra, 'e');
  assert.equal(deepMerge(base, null), base);
  assert.equal(deepMerge(base, [1]), base);
});

test('renderer deepMerge does not recurse into inherited objects on the base', () => {
  const deepMerge = loadDeepMerge();
  const shared = { inheritedThing: 1 };
  const base = Object.create({ inherited: shared });
  deepMerge(base, { inherited: { inheritedThing: 2 } });
  assert.equal(shared.inheritedThing, 1);
  assert.equal(base.inherited.inheritedThing, 2);
});
