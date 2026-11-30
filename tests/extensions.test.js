'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { createExtensions } = require('../lib/extensions');

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const AdmZip = require('adm-zip');
const { verifyCrx3 } = require('../lib/store-crx');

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

function storeFixture() {
  const keys = () => crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1', publicKeyEncoding: { format: 'der', type: 'spki' },
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' }
  });
  const developer = keys();
  const store = keys();
  const hash = key => crypto.createHash('sha256').update(key.publicKey).digest();
  const identity = hash(developer).subarray(0, 16);
  const id = identity.toString('hex').replace(/[0-9a-f]/g, digit => String.fromCharCode(97 + parseInt(digit, 16)));
  const publisher = hash(store).toString('hex');

  function varint(number) {
    const bytes = [];
    while (number >= 128) {
      bytes.push(number % 128 + 128);
      number = Math.floor(number / 128);
    }
    return Buffer.from([...bytes, number]);
  }
  const field = (tag, value) => Buffer.concat([varint(tag * 8 + 2), varint(value.length), value]);

  function make(version, signedByStore = true) {
    const manifest = { manifest_version: 3, name: 'Nexio test extension', version };
    const archive = new AdmZip();
    archive.addFile('manifest.json', Buffer.from(JSON.stringify(manifest)));
    const zip = archive.toBuffer();
    const signed = field(1, identity);
    const size = Buffer.alloc(4);
    size.writeUInt32LE(signed.length);
    const data = Buffer.concat([Buffer.from('CRX3 SignedData\0'), size, signed, zip]);
    const proofs = (signedByStore ? [developer, store] : [developer]).map(key =>
      field(3, Buffer.concat([field(1, key.publicKey), field(2, crypto.sign('sha256', data, key.privateKey))])));
    const header = Buffer.concat([...proofs, field(10000, signed)]);
    const preamble = Buffer.alloc(12);
    preamble.write('Cr24');
    preamble.writeUInt32LE(3, 4);
    preamble.writeUInt32LE(header.length, 8);
    return Buffer.concat([preamble, header, zip]);
  }
  return { id, make, verify: (bytes, expected) => verifyCrx3(bytes, expected, publisher) };
}

test('CRX3 requires publisher and developer proofs for the exact package bytes', () => {
  const fixture = storeFixture();
  const bytes = fixture.make('1.0');
  assert.ok(fixture.verify(bytes, fixture.id).zip.length);
  assert.throws(() => fixture.verify(bytes, 'a'.repeat(32)), /ID does not match/);
  assert.throws(() => fixture.verify(fixture.make('1.0', false), fixture.id), /Missing Chrome Web Store/);
  const modified = Buffer.from(bytes);
  modified[modified.length - 1] ^= 1;
  assert.throws(() => fixture.verify(modified, fixture.id), /Invalid CRX3 signature/);
});

test('failed Store update retains the previous archive and running extension', async t => {
  const fixture = storeFixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-store-test-'));
  const store = {};
  const loaded = new Map();
  const session = {
    async loadExtension(folder) {
      const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json')));
      if (manifest.version === '2.0') throw new Error('Test loader rejected update');
      const extension = { id: fixture.id, manifest };
      loaded.set(extension.id, extension);
      return extension;
    },
    getExtension: id => loaded.get(id),
    removeExtension: id => loaded.delete(id)
  };
  const options = { dir, getSession: () => session, getStore: () => store, save() {}, verify: fixture.verify };
  const extensions = createExtensions(options);
  t.after(() => { extensions.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const original = fixture.make('1.0');
  const update = fixture.make('2.0');
  const archive = path.join(dir, fixture.id + '.crx');

  assert.equal(await extensions.installFromStore(fixture.id, async () => original, async () => false), null);
  assert.equal(fs.existsSync(archive), false);

  const installed = await extensions.installFromStore(fixture.id, async () => original, async () => true);
  assert.equal(installed.version, '1.0');
  await assert.rejects(extensions.installFromStore(fixture.id, async () => update, async () => true), /Electron could not load/);
  assert.equal(loaded.get(fixture.id).manifest.version, '1.0');
  assert.deepEqual(fs.readFileSync(archive), original);

  const restarted = createExtensions(options);
  t.after(() => restarted.close());
  assert.equal((await restarted.loadAll())[0].version, '1.0');
  assert.equal(await restarted.remove(fixture.id), true);
  assert.equal(fs.existsSync(archive), false);
  assert.equal(loaded.size, 0);
});

test('the Store downloader rejects redirects outside the package service', async () => {
  const { EventEmitter } = require('node:events');
  const { downloadStorePackage } = require('../lib/store-download');
  const request = new EventEmitter();
  let followed = false;
  let aborted = false;
  request.end = () => queueMicrotask(() => request.emit('redirect', 302, 'GET', 'https://downloads.example.test/addon.crx'));
  request.followRedirect = () => { followed = true; };
  request.abort = () => { aborted = true; };

  await assert.rejects(downloadStorePackage({ request: () => request }, {}, 'a'.repeat(32), '145.0.0.0'),
    /Unexpected Chrome Web Store download redirect/);
  assert.equal(aborted, true);
  assert.equal(followed, false);
});
