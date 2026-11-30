'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const { test } = require('node:test');
const { createMessage, generateKey, readKey, readPrivateKey, sign } = require('openpgp');
const { checkForUpdate } = require('../lib/update-check');

const version = '2.9.1';
const tag = 'v' + version;
const latest = Buffer.from(JSON.stringify({ tag_name: tag, prerelease: false, draft: false }));
const payload = Buffer.from(JSON.stringify({
  schema: 1, version,
  assets: Object.fromEntries([
    ['windows-nsis-x64', 'Nexio-Setup.exe'],
    ['linux-appimage-x64', `Nexio-${version}.AppImage`],
    ['linux-tar-x64', `Nexio-${version}.tar.gz`]
  ].map(([target, name]) => [target, { name, size: 8, sha256: 'a'.repeat(64) }]))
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
      const respond = () => request.emit('response', Object.assign(Readable.from([result.bytes || result]), {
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
    version, releaseUrl: 'https://github.com/YeskruserDev/Nexio/releases/tag/' + tag
  });
  assert.equal(requested.length, 3);
  const same = transport([latest]);
  assert.deepEqual(await checkForUpdate(same.net, {}, version, trust), { upToDate: true });
  assert.equal(same.requested.length, 1);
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
