'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readBounded, fetchBounded } = require('../lib/bounded-fetch');

function streamResponse(chunks, { headers = {}, endless = false } = {}) {
  let i = 0;
  let pulled = 0;
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) {
      pulled++;
      if (endless) return controller.enqueue(new Uint8Array(64 * 1024).fill(97));
      if (i < chunks.length) controller.enqueue(Buffer.from(chunks[i++]));
      else controller.close();
    },
    cancel() { cancelled = true; }
  });
  return {
    response: { status: 200, url: 'https://example.test/', body, headers: new Headers(headers) },
    stats: () => ({ pulled, cancelled })
  };
}

test('reads a small body completely', async () => {
  const { response } = streamResponse(['<html>', '</html>']);
  const r = await readBounded(response, 1024);
  assert.equal(r.bytes.toString(), '<html></html>');
  assert.equal(r.size, 13);
  assert.equal(r.truncated, false);
});

test('stops and cancels an endless body at the cap', async () => {
  const { response, stats } = streamResponse([], { endless: true });
  const r = await readBounded(response, 200 * 1024);
  assert.equal(r.bytes.length, 200 * 1024);
  assert.equal(r.truncated, true);
  assert.equal(stats().cancelled, true);
  assert.ok(stats().pulled < 10, 'should not keep reading past the cap');
});

test('a body exactly at the cap is not truncated', async () => {
  const { response } = streamResponse(['abcd', 'efgh']);
  const r = await readBounded(response, 8);
  assert.equal(r.truncated, false);
  assert.equal(r.bytes.toString(), 'abcdefgh');
});

test('reports the declared size when truncated', async () => {
  const { response } = streamResponse(['0123456789'], { headers: { 'content-length': '5000' } });
  const r = await readBounded(response, 4);
  assert.equal(r.bytes.toString(), '0123');
  assert.equal(r.truncated, true);
  assert.equal(r.size, 5000);
});

test('a response with no body stream still honours the cap', async () => {
  const response = { headers: new Headers(), body: null, arrayBuffer: async () => Buffer.from('abcdef') };
  const r = await readBounded(response, 3);
  assert.equal(r.bytes.toString(), 'abc');
  assert.equal(r.truncated, true);
});

test('passes init through and aborts a stalled response at the deadline', async () => {
  let seen;
  const fetchImpl = (url, init) => {
    seen = init;
    return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  };
  const started = Date.now();
  await assert.rejects(fetchBounded(fetchImpl, 'https://slow.test/', { max: 10, timeoutMs: 50, init: { cache: 'force-cache' } }),
    /took too long/);
  assert.equal(seen.cache, 'force-cache');
  assert.ok(Date.now() - started < 2000);
});

test('the deadline also covers a body that trickles forever', async () => {
  const body = new ReadableStream({ pull: () => new Promise(() => { }) });
  const fetchImpl = () => Promise.resolve({ headers: new Headers(), body });
  await assert.rejects(fetchBounded(fetchImpl, 'https://drip.test/', { max: 10, timeoutMs: 50 }));
});

test('an external abort signal cancels the request', async () => {
  const outer = new AbortController();
  const fetchImpl = (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
  const pending = fetchBounded(fetchImpl, 'https://x.test/', { max: 10, timeoutMs: 10000, signal: outer.signal });
  outer.abort();
  await assert.rejects(pending, /aborted/);
});
