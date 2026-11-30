'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { parseHere, parseLists } = require('../lib/adblock-parse');

const small = ['||ads.example.com^', '||tracker.example.net^$third-party', 'example.org##.banner'];

// ~120k filters: big enough that parsing takes a noticeable time
function bigList() {
  const out = [];
  for (let i = 0; i < 60000; i++) out.push(`||ad${i}.example${i % 97}.com^`, `example${i % 500}.org##.promo-${i}`);
  return [out.join('\n')];
}

const blocks = (bytes, url) => {
  const e = FiltersEngine.deserialize(bytes);
  return e.match(Request.fromRawDetails({ url, sourceUrl: 'https://site.test/', type: 'script' })).match;
};

test('the worker builds the same engine as parsing in place', async () => {
  const { bytes, where } = await parseLists(small, undefined);
  assert.equal(where, 'worker');
  assert.deepEqual(Buffer.from(bytes), Buffer.from(parseHere(small, undefined)));
  assert.equal(blocks(bytes, 'https://ads.example.com/a.js'), true);
  assert.equal(blocks(bytes, 'https://fine.example.com/a.js'), false);
});

test('parsing in the worker leaves the main thread free', async () => {
  const lists = bigList();
  let longest = 0, last = performance.now();
  const probe = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 5);
  const t = performance.now();
  const { bytes, where } = await parseLists(lists, undefined);
  const took = performance.now() - t;
  await new Promise(r => setTimeout(r, 30)); // let the probe tick once more, or a freeze right before this point goes unseen
  clearInterval(probe);
  assert.equal(where, 'worker');
  assert.ok(bytes.length > 100000);
  // the parse itself takes far longer than any pause the main thread saw
  assert.ok(longest < Math.max(150, took / 2), `main thread blocked ${longest.toFixed(0)} ms of ${took.toFixed(0)} ms`);
});

test('falls back to parsing in place when a worker cannot start', async () => {
  class Broken { constructor() { throw new Error('no workers here'); } }
  const { bytes, where } = await parseLists(small, undefined, { Worker: Broken });
  assert.equal(where, 'main');
  assert.equal(blocks(bytes, 'https://ads.example.com/a.js'), true);
});

test('falls back when the worker dies', async () => {
  const { EventEmitter } = require('node:events');
  class Dies extends EventEmitter { constructor() { super(); setImmediate(() => this.emit('error', new Error('cannot read app.asar'))); } terminate() { return Promise.resolve(); } }
  const { where } = await parseLists(small, undefined, { Worker: Dies });
  assert.equal(where, 'main');
});

test('can be told not to use a worker', async () => {
  assert.equal((await parseLists(small, undefined, { worker: false })).where, 'main');
});
