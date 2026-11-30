'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { clearSession } = require('../lib/session-clear');

function page(session, close) {
  return Object.assign(new EventEmitter(), {
    session,
    closed: false,
    isDestroyed() { return this.closed; },
    close
  });
}

test('waits for the selected partition’s guests and popups before clearing it', async () => {
  const calls = [];
  const google = {
    async closeAllConnections() { calls.push('connections'); },
    async clearData() { calls.push('data'); },
    async clearAuthCache() { calls.push('auth'); }
  };
  function close(options) {
    assert.deepEqual(options, { waitForBeforeUnload: false });
    queueMicrotask(() => {
      this.closed = true;
      this.emit('destroyed');
      calls.push('closed');
    });
  }
  const regular = page({}, () => assert.fail('regular page closed'));
  const privatePage = page({}, () => assert.fail('private page closed'));
  const contents = [regular, privatePage, page(google, close), page(google, close)];
  await clearSession(google, () => contents);
  assert.deepEqual(calls, ['closed', 'closed', 'connections', 'data', 'auth']);
  assert.equal(regular.closed, false);
  assert.equal(privatePage.closed, false);
});

test('reports an open page before beginning data removal', async () => {
  const google = {
    async closeAllConnections() {},
    async clearData() { assert.fail('cleared with a live page'); }
  };
  const popup = page(google, () => {});
  let reads = 0;
  await assert.rejects(clearSession(google, () => reads++ ? [popup] : []), /still open/);
  await assert.rejects(clearSession(google, () => [
    page(google, () => { throw new Error('Could not close'); })
  ]), /Could not close all/);
});
