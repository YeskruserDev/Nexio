'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { privateSessionLifetime } = require('../lib/private-session');

test('leaves the partition available until the last private tab, popup and download end', async () => {
  let clears = 0;
  const lifetime = privateSessionLifetime(async () => { clears++; }, assert.fail);
  const popup = new EventEmitter();
  lifetime.reportTabs(1, true);
  lifetime.reportTabs(2, true);
  lifetime.trackPage(popup);
  lifetime.startDownload();
  lifetime.reportTabs(1, false);
  lifetime.reportTabs(2, false);
  popup.emit('destroyed');
  assert.equal(lifetime.inUse, false);
  assert.equal(lifetime.downloading, true);
  assert.equal(await lifetime.ready(), true);
  assert.equal(clears, 0);

  lifetime.finishDownload();
  assert.equal(lifetime.blocked, true);
  assert.equal(await lifetime.ready(), true);
  assert.equal(clears, 1);
  assert.equal(lifetime.blocked, false);
});

test('a new private tab waits for cleanup and starts a new lifetime', async () => {
  let finish;
  let clears = 0;
  const lifetime = privateSessionLifetime(() => {
    clears++;
    return new Promise(resolve => { finish = resolve; });
  }, assert.fail);
  lifetime.reportTabs(1, true);
  lifetime.reportTabs(1, false);
  lifetime.reportTabs(2, true);
  const ready = lifetime.ready();
  await Promise.resolve();
  assert.equal(lifetime.blocked, true);
  finish();
  assert.equal(await ready, true);

  lifetime.reportTabs(2, false);
  await Promise.resolve();
  finish();
  assert.equal(await lifetime.ready(), true);
  assert.equal(clears, 2);
});

test('a cleanup failure blocks access to stale private data', async () => {
  const failure = new Error('cleanup failed');
  let observed;
  const lifetime = privateSessionLifetime(async () => { throw failure; }, error => { observed = error; });
  lifetime.reportTabs(1, true);
  lifetime.reportTabs(1, false);
  assert.equal(await lifetime.ready(), false);
  assert.equal(lifetime.blocked, true);
  assert.equal(observed, failure);
});
