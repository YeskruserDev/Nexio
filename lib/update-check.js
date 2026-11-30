'use strict';

const { STABLE_VERSION, MAX_METADATA, readReleaseKey, verifyReleaseManifest } = require('./release-verification');
const repository = 'YeskruserDev/Nexio';
const releases = `https://github.com/${repository}/releases`;

function downloadMetadata(net, session, url, limit) {
  return new Promise((resolve, reject) => {
    const request = net.request({ url, session, redirect: 'manual', credentials: 'omit', useSessionCookies: false });
    const timer = setTimeout(() => fail(new Error('Update check timed out')), 15000);
    let redirected = false;
    let settled = false;
    function fail(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
      request.abort();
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
        if (response.statusCode !== 200) throw new Error('Release information is unavailable');
        if (Number(response.headers['content-length']) > limit) throw new Error('Release metadata is too large');
        const chunks = [];
        let length = 0;
        for await (const chunk of response) {
          length += chunk.length;
          if (length > limit) throw new Error('Release metadata is too large');
          chunks.push(chunk);
        }
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(Buffer.concat(chunks, length));
      } catch (error) {
        fail(error);
      }
    });
    request.end();
  });
}

async function checkForUpdate(net, session, current, trust) {
  if (!STABLE_VERSION.test(current)) throw new Error('The installed version is outside the stable update channel');
  const key = await readReleaseKey(trust.armoredKey, trust.fingerprint);
  const metadata = await downloadMetadata(net, session, `https://api.github.com/repos/${repository}/releases/latest`, 512 * 1024);
  const release = JSON.parse(metadata.toString('utf8'));
  const tag = release?.tag_name;
  const version = typeof tag === 'string' && tag.startsWith('v') ? tag.slice(1) : '';
  if (!STABLE_VERSION.test(version) || release.draft !== false || release.prerelease !== false) {
    throw new Error('The upstream release is outside the stable update channel');
  }
  const currentParts = current.split('.').map(Number);
  const difference = version.split('.').map((part, index) => Number(part) - currentParts[index]).find(value => value !== 0);
  if (!(difference > 0)) return { upToDate: true };

  const manifestUrl = `${releases}/download/${tag}/update-manifest.json`;
  const bytes = await downloadMetadata(net, session, manifestUrl, MAX_METADATA);
  const signature = await downloadMetadata(net, session, manifestUrl + '.asc', MAX_METADATA);
  await verifyReleaseManifest(bytes, signature.toString('utf8'), key, version);
  return { version, releaseUrl: `${releases}/tag/${tag}` };
}

module.exports = { checkForUpdate };
