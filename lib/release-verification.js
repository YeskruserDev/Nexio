'use strict';
// made by kaffein your local tech furry dude

const { createMessage, readKey, readSignature, verify } = require('openpgp');

const STABLE_VERSION = /^(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})$/;
const MAX_METADATA = 16 * 1024;

async function readReleaseKey(armoredKey, fingerprint) {
  if (typeof armoredKey !== 'string' || armoredKey.length > MAX_METADATA ||
      typeof fingerprint !== 'string' || !/^[0-9a-f]{40}$/i.test(fingerprint)) {
    throw new Error('Release signing key is missing or invalid');
  }
  const key = await readKey({ armoredKey });
  if (key.isPrivate() || key.getFingerprint() !== fingerprint.toLowerCase()) {
    throw new Error('Release signing key does not match the trusted fingerprint');
  }
  return key;
}

async function verifyReleaseManifest(bytes, armoredSignature, key, version) {
  if (!Buffer.isBuffer(bytes) || bytes.length > MAX_METADATA ||
      typeof armoredSignature !== 'string' || armoredSignature.length > MAX_METADATA) {
    throw new Error('Release metadata is too large or malformed');
  }
  const { signatures } = await verify({
    message: await createMessage({ binary: bytes }),
    signature: await readSignature({ armoredSignature }),
    verificationKeys: key,
    expectSigned: true,
    format: 'binary'
  });
  if (signatures.length !== 1 || await signatures[0].verified !== true) {
    throw new Error('Could not verify the update manifest');
  }

  const manifest = JSON.parse(bytes.toString('utf8'));
  if (!STABLE_VERSION.test(version) || manifest?.schema !== 1 || manifest.version !== version) {
    throw new Error('The update manifest does not match the release version');
  }
  const names = {
    'windows-nsis-x64': 'Nexio-Setup.exe',
    'linux-appimage-x64': `Nexio-${version}.AppImage`,
    'linux-tar-x64': `Nexio-${version}.tar.gz`
  };
  for (const [target, name] of Object.entries(names)) {
    const file = manifest.assets?.[target];
    if (file?.name !== name || !Number.isSafeInteger(file.size) || file.size < 1 ||
        typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256)) {
      throw new Error('Invalid package entry in the update manifest');
    }
  }
  return manifest;
}

module.exports = { STABLE_VERSION, MAX_METADATA, readReleaseKey, verifyReleaseManifest };
