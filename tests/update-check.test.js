'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { test } = require('node:test');
const { createMessage, generateKey, readKey, readPrivateKey, sign } = require('openpgp');
const { checkForUpdate, downloadUpdate } = require('../lib/update-check');

const version = '2.9.1';
const tag = 'v' + version;
const installer = Buffer.from('signed fixture');
const digest = createHash('sha256').update(installer).digest('hex');
const latest = Buffer.from(JSON.stringify({ tag_name: tag, prerelease: false, draft: false }));
const payload = Buffer.from(JSON.stringify({
  schema: 1, version,
  assets: Object.fromEntries([
    ['windows-nsis-x64', 'Nexio-Setup.exe'],
    ['linux-appimage-x64', `Nexio-${version}.AppImage`],
    ['linux-tar-x64', `Nexio-${version}.tar.gz`]
  ].map(([target, name]) => [target, { name, size: installer.length, sha256: digest }]))
}));

async function signingFixture() {
  const { publicKey, privateKey } = await generateKey({ userIDs: [{ name: 'Update Test' }], curve: 'curve25519' });
  const key = await readKey({ armoredKey: publicKey });
  const signature = await sign({
    message: await createMessage({ binary: payload }),
    signingKeys: await readPrivateKey({ armoredKey: privateKey }),
    detached: true
  });
  return { trust: { armoredKey: publicKey, fingerprint: key.getFingerprint() }, signature: Buffer.from(signature) };
}

function transport(responses) {
  const requested = [];
  const net = {
    request(options) {
      assert.equal(options.credentials, 'omit');
      assert.equal(options.useSessionCookies, false);
      requested.push(options.url);
      const result = responses.shift();
      assert.ok(result);
      const request = new EventEmitter();
      const respond = () => request.emit('response', Object.assign(Readable.from(result.chunks || [result.bytes || result]), {
        statusCode: 200, headers: {}
      }));
      request.end = () => queueMicrotask(() => {
        if (result.redirect) request.emit('redirect', 302, 'GET', result.redirect);
        else respond();
      });
      request.followRedirect = respond;
      request.abort = () => {};
      return request;
    }
  };
  return { net, requested };
}

test('offers a newer release only after verifying its signed metadata', async () => {
  const { trust, signature } = await signingFixture();
  const { net, requested } = transport([latest,
    { redirect: 'https://release-assets.githubusercontent.com/asset', bytes: payload }, signature]);
  assert.deepEqual(await checkForUpdate(net, {}, '2.8.0', trust), {
    version, assets: JSON.parse(payload).assets, releaseUrl: 'https://github.com/kaffeindecaf/Nexio/releases/tag/' + tag
  });
  assert.deepEqual(requested, [
    'https://api.github.com/repos/kaffeindecaf/Nexio/releases/latest',
    `https://github.com/kaffeindecaf/Nexio/releases/download/${tag}/update-manifest.json`,
    `https://github.com/kaffeindecaf/Nexio/releases/download/${tag}/update-manifest.json.asc`
  ]);
  const same = transport([latest]);
  assert.deepEqual(await checkForUpdate(same.net, {}, version, trust), { upToDate: true });
  assert.equal(same.requested.length, 1);
});

test('links to newer unsigned releases or releases without a trusted key', async () => {
  const { trust } = await signingFixture();
  const unsignedTag = tag + '-unsigned';
  const unsigned = Buffer.from(JSON.stringify({ tag_name: unsignedTag, prerelease: false, draft: false }));
  assert.deepEqual(await checkForUpdate(transport([unsigned]).net, {}, '2.8.0', trust), {
    version, releaseUrl: 'https://github.com/kaffeindecaf/Nexio/releases/tag/' + unsignedTag
  });
  assert.deepEqual(await checkForUpdate(transport([unsigned]).net, {}, '2.10.0', trust), { upToDate: true });
  assert.deepEqual(await checkForUpdate(transport([latest]).net, {}, '2.8.0', null), {
    version, releaseUrl: 'https://github.com/kaffeindecaf/Nexio/releases/tag/' + tag
  });
  const prerelease = Buffer.from(JSON.stringify({ tag_name: unsignedTag, prerelease: true, draft: false }));
  await assert.rejects(checkForUpdate(transport([prerelease]).net, {}, '2.8.0', null), /outside the stable update channel/);
});

test('publishes only matching packages and never replaces an existing file', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-update-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const { trust, signature } = await signingFixture();
  const update = await checkForUpdate(transport([latest, payload, signature]).net, {}, '2.8.0', trust);
  const target = 'windows-nsis-x64';
  const name = 'Nexio-Setup.exe';
  const destination = path.join(directory, name);
  const download = bytes => downloadUpdate(transport([bytes]).net, {}, update, target, destination);

  for (const corrupt of [Buffer.alloc(installer.length), installer.subarray(1), Buffer.concat([installer, Buffer.alloc(1)])]) {
    await assert.rejects(download(corrupt), /signed/);
    assert.deepEqual(await fs.readdir(directory), []);
  }
  async function* interrupted() {
    yield installer.subarray(0, 3);
    throw new Error('Connection lost');
  }
  await assert.rejects(download({ chunks: interrupted() }), /Connection lost/);
  assert.deepEqual(await fs.readdir(directory), []);

  await download(installer);
  assert.deepEqual(await fs.readdir(directory), [name]);
  assert.deepEqual(await fs.readFile(destination), installer);
  if (process.platform === 'win32') {
    assert.match(await fs.readFile(destination + ':Zone.Identifier', 'utf8'), /ZoneId=3/);
  }
  await fs.writeFile(destination, 'keep this file');
  await assert.rejects(download(installer), { code: 'EEXIST' });
  assert.deepEqual(await fs.readdir(directory), [name]);
  assert.equal(await fs.readFile(destination, 'utf8'), 'keep this file');
});

test('rejects altered metadata, untrusted keys, and redirects off the release CDN', async () => {
  const { trust, signature } = await signingFixture();
  const edited = Buffer.concat([payload, Buffer.from(' ')]);
  const bad = transport([latest, edited, signature]);
  await assert.rejects(checkForUpdate(bad.net, {}, '2.8.0', trust));
  const redirected = transport([latest, { redirect: 'https://not-github.example/asset', bytes: payload }]);
  await assert.rejects(checkForUpdate(redirected.net, {}, '2.8.0', trust), /Unexpected release download redirect/);
  const wrong = transport([]);
  await assert.rejects(checkForUpdate(wrong.net, {}, '2.8.0', { ...trust, fingerprint: '0'.repeat(40) }), /fingerprint/);
  assert.equal(wrong.requested.length, 0);
});
