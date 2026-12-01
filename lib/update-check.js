'use strict';

const { createHash } = require('node:crypto');
const { createWriteStream } = require('node:fs');
const { link, mkdtemp, rmdir, unlink, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { STABLE_VERSION, MAX_METADATA, readReleaseKey, verifyReleaseManifest } = require('./release-verification');
const repository = 'YeskruserDev/Nexio';
const releases = `https://github.com/${repository}/releases`;

function requestReleaseFile(net, session, url, limit, consume, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const request = net.request({ url, session, redirect: 'manual', credentials: 'omit', useSessionCookies: false });
    const controller = new AbortController();
    const timer = setTimeout(() => fail(new Error('Update request timed out')), timeout);
    let redirected = false;
    let settled = false;
    let consumption;
    function fail(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      controller.abort(error);
      request.abort();
      // Wait for an open output stream to close before the caller removes its staging file.
      if (consumption) void consumption.then(() => reject(error), () => reject(error));
      else reject(error);
    }
    request.once('error', fail);
    request.on('redirect', (_status, method, location) => {
      const target = URL.parse(location);
      if (redirected || method !== 'GET' || !url.startsWith(releases + '/download/') ||
          target?.origin !== 'https://release-assets.githubusercontent.com' || target.username || target.password) {
        return fail(new Error('Unexpected release download redirect'));
      }
      redirected = true;
      request.followRedirect();
    });
    request.once('response', async response => {
      try {
        if (response.statusCode !== 200) throw new Error('Release file is unavailable');
        if (Number(response.headers['content-length']) > limit) throw new Error('Release file is too large');
        consumption = consume(response, controller.signal);
        const result = await consumption;
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      } catch (error) {
        fail(error);
      }
    });
    request.end();
  });
}

function downloadMetadata(net, session, url, limit) {
  return requestReleaseFile(net, session, url, limit, async response => {
    const chunks = [];
    let length = 0;
    for await (const chunk of response) {
      length += chunk.length;
      if (length > limit) throw new Error('Release metadata is too large');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, length);
  });
}

async function checkForUpdate(net, session, current, trust) {
  if (!STABLE_VERSION.test(current)) throw new Error('The installed version is outside the stable update channel');
  const key = trust ? await readReleaseKey(trust.armoredKey, trust.fingerprint) : null;
  const metadata = await downloadMetadata(net, session, `https://api.github.com/repos/${repository}/releases/latest`, 512 * 1024);
  const release = JSON.parse(metadata.toString('utf8'));
  const tag = release?.tag_name;
  const unsigned = typeof tag === 'string' && tag.endsWith('-unsigned');
  const version = typeof tag === 'string' && tag.startsWith('v') ? tag.slice(1).replace(/-unsigned$/, '') : '';
  if (!STABLE_VERSION.test(version) || release.draft !== false || release.prerelease !== false) {
    throw new Error('The upstream release is outside the stable update channel');
  }
  const currentParts = current.split('.').map(Number);
  const difference = version.split('.').map((part, index) => Number(part) - currentParts[index]).find(value => value !== 0);
  if (!(difference > 0)) return { upToDate: true };

  const releaseUrl = `${releases}/tag/${tag}`;
  if (unsigned || !key) return { version, releaseUrl };

  const manifestUrl = `${releases}/download/${tag}/update-manifest.json`;
  const bytes = await downloadMetadata(net, session, manifestUrl, MAX_METADATA);
  const signature = await downloadMetadata(net, session, manifestUrl + '.asc', MAX_METADATA);
  const { assets } = await verifyReleaseManifest(bytes, signature.toString('utf8'), key, version);
  return { version, assets, releaseUrl };
}

async function downloadUpdate(net, session, update, target, destination) {
  const asset = update.assets[target];
  const directory = await mkdtemp(path.join(path.dirname(destination), '.nexio-update-'));
  const staging = path.join(directory, 'package');
  try {
    const hash = createHash('sha256');
    let size = 0;
    const verifyBytes = new Transform({
      transform(chunk, _encoding, cb) {
        size += chunk.length;
        if (size > asset.size) return cb(new Error('Update exceeds the signed package size'));
        hash.update(chunk);
        cb(null, chunk);
      }
    });
    const url = `${releases}/download/v${update.version}/${asset.name}`;
    await requestReleaseFile(net, session, url, asset.size, (response, signal) => pipeline(
      response, verifyBytes, createWriteStream(staging, { flags: 'wx', mode: target === 'linux-appimage-x64' ? 0o700 : 0o600 }),
      { signal }
    ), 15 * 60 * 1000);
    if (size !== asset.size || hash.digest('hex') !== asset.sha256) {
      throw new Error('Package does not match the signed update manifest');
    }
    if (process.platform === 'win32' && target === 'windows-nsis-x64') {
      await writeFile(staging + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n', { flag: 'wx' });
    }
    // Publish the verified file in one step without overwriting an existing package.
    await link(staging, destination);
  } finally {
    await unlink(staging).catch(() => {});
    await rmdir(directory).catch(() => {});
  }
}

module.exports = { checkForUpdate, downloadUpdate };
