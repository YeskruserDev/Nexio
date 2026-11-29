'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { createExtensions } = require('../lib/extensions');

test('startup loads explicit unpacked entries and skips retired Store packages', async () => {
  const developer = path.resolve('developer-fixture');
  const store = { extensions: [
    { source: 'store', path: path.resolve('store-fixture') },
    { source: 'unpacked', path: 'relative-fixture' },
    { source: 'unpacked', path: developer }
  ] };
  const loaded = [];
  const extensions = createExtensions({
    getStore: () => store,
    getSession: () => ({ loadExtension: async (folder, options) => {
      loaded.push({ folder, options });
      return { id: 'developer-fixture', manifest: {} };
    } }),
    save() {}
  });
  assert.equal((await extensions.loadAll()).length, 1);
  assert.deepEqual(loaded, [{ folder: developer, options: { allowFileAccess: false } }]);
});
