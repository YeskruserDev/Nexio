'use strict';

const { MAX_PACKAGE } = require('./store-crx');

function downloadStorePackage(net, session, id, chromeVersion) {
  const url = new URL('https://clients2.google.com/service/update2/crx');
  url.search = new URLSearchParams({ response: 'redirect', prodversion: chromeVersion, acceptformat: 'crx3', x: 'id=' + id + '&uc' });

  return new Promise((resolve, reject) => {
    const request = net.request({ url: url.href, session, redirect: 'manual', credentials: 'omit', useSessionCookies: false });
    let redirects = 0;
    let settled = false;
    const timer = setTimeout(() => fail('The Chrome Web Store download timed out'), 30000);
    function fail(message) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(message));
      request.abort();
    }
    request.on('error', () => fail('Could not download the Chrome Web Store package'));
    request.on('redirect', (_status, method, location) => {
      let target;
      try { target = new URL(location); } catch {}
      if (++redirects > 3 || method !== 'GET' || !target ||
          target.origin !== 'https://clients2.googleusercontent.com' || target.username || target.password ||
          !target.pathname.startsWith('/crx/blobs/')) return fail('Unexpected Chrome Web Store download redirect');
      request.followRedirect();
    });
    request.on('response', response => {
      if (response.statusCode !== 200) return fail('The Chrome Web Store did not return a package');
      if (Number(response.headers['content-length']) > MAX_PACKAGE) return fail('Extension package is too large');
      const chunks = [];
      let length = 0;
      response.on('data', chunk => {
        length += chunk.length;
        if (length > MAX_PACKAGE) fail('Extension package is too large');
        else chunks.push(chunk);
      });
      response.on('error', () => fail('The Chrome Web Store download was interrupted'));
      response.once('end', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(Buffer.concat(chunks, length));
      });
    });
    request.end();
  });
}

module.exports = { downloadStorePackage };
