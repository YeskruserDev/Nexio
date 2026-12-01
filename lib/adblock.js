'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   uBlock Origin's public filter lists, matched by the Ghostery engine.
   Falls back to a small built-in host list if the lists can't load.
   ===================================================================== */
const fs = require('fs');
const { parseLists } = require('./adblock-parse');
const { fetchBounded } = require('./bounded-fetch');

const UASSETS = 'https://ublockorigin.github.io/uAssets';
const FILTER_ENV = new Map([['env_chromium', true], ['cap_user_stylesheet', true]]);
const FILTER_LISTS = [
  ...['filters', 'badware', 'privacy', 'quick-fixes', 'unbreak']
    .map(name => `${UASSETS}/filters/${name}.txt`),
  `${UASSETS}/thirdparties/easylist.txt`,
  `${UASSETS}/thirdparties/easyprivacy.txt`,
  'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=0&mimetype=plaintext'
];
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_REFRESH_BYTES = 24 * 1024 * 1024;
const MAX_CACHE_BYTES = 32 * 1024 * 1024;

const FALLBACK_HOSTS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'google-analytics.com', 'adservice.google.com',
  'googletagservices.com', 'adnxs.com', 'taboola.com', 'outbrain.com', 'criteo.com', 'criteo.net', 'amazon-adsystem.com',
  'scorecardresearch.com', 'popads.net', 'popcash.net', 'propellerads.com', 'adsrvr.org', 'moatads.com', 'pubmatic.com',
  'rubiconproject.com', 'openx.net', 'quantserve.com', 'hotjar.com', 'mgid.com', 'revcontent.com', 'exoclick.com', 'adform.net',
  'smartadserver.com', 'media.net', 'casalemedia.com', 'teads.tv', '3lift.com', 'sharethrough.com', 'adroll.com', 'onclickads.net',
  'adcash.com', 'hilltopads.net', 'juicyads.com', 'trafficjunky.net', 'adsafeprotected.com', 'serving-sys.com'
];

const TYPE = {
  mainFrame: 'main_frame', subFrame: 'sub_frame', stylesheet: 'stylesheet', script: 'script', image: 'image', font: 'font',
  object: 'object', xhr: 'xmlhttprequest', ping: 'ping', cspReport: 'csp_report', media: 'media', webSocket: 'websocket', other: 'other'
};

function createAdblock({ cacheFile, log = () => { } }) {
  let engine = null, Request = null, parse = null, ready = false;

  // The cache is read once, asynchronously, however many times init() runs.
  let cacheRead = null;
  function loadCache(FiltersEngine) {
    if (!cacheRead) cacheRead = (async () => {
      try {
        const file = await fs.promises.open(cacheFile, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
        try {
          const stat = await file.stat();
          if (!stat.isFile() || stat.size > MAX_CACHE_BYTES) return 0;
          const chunks = [];
          let size = 0;
          for await (const chunk of file.createReadStream({ end: MAX_CACHE_BYTES, autoClose: false })) {
            size += chunk.length;
            if (size > MAX_CACHE_BYTES) return 0;
            chunks.push(chunk);
          }
          const cached = FiltersEngine.deserialize(Buffer.concat(chunks, size));
          cached.updateEnv(FILTER_ENV);
          if (!engine) { engine = cached; ready = true; }
          return stat.mtimeMs;
        } finally { await file.close(); }
      } catch { return 0; }
    })();
    return cacheRead;
  }

  let refreshing = null;
  async function init(fetchList) {
    let ab;
    try {
      ab = require('@ghostery/adblocker');
    } catch (e) {
      log('adblock engine unavailable: ' + e.message);
      return;
    }
    if (!Request) {
      Request = ab.Request;
      try { ({ parse } = require('tldts-experimental')); } catch { }
    }
    // fresh cache (< 4 days) is enough and works offline
    const cachedAt = await loadCache(ab.FiltersEngine);
    if (!fetchList || Date.now() - cachedAt < 4 * 864e5) return;
    if (refreshing) return refreshing;

    async function refresh(urls) {
      const controller = new AbortController();
      let total = 0;
      const get = async url => {
        const { response, bytes, truncated } = await fetchBounded(fetchList, url, {
          max: MAX_SOURCE_BYTES, timeoutMs: 10000, signal: controller.signal, init: { redirect: 'error' }
        });
        if (!response.ok) throw new Error(`Filter source HTTP ${response.status}`);
        if (response.redirected) throw new Error('Filter source redirected');
        total += bytes.length;
        if (truncated || total > MAX_REFRESH_BYTES) throw new Error('Filter source size limit exceeded');
        return { text: () => bytes.toString('utf8') };
      };
      const tmp = cacheFile + '.tmp';
      try {
        const [lists, resources] = await Promise.all([ab.fetchLists(get, urls), ab.fetchResources(get)]);
        const start = Date.now();
        const { bytes, where } = await parseLists(lists, resources, { fallbackToMain: false });
        if (bytes.length > MAX_CACHE_BYTES) throw new Error('Compiled filter cache size limit exceeded');
        const fresh = ab.FiltersEngine.deserialize(bytes);
        fresh.updateEnv(FILTER_ENV);
        await fs.promises.writeFile(tmp, bytes);
        await fs.promises.rename(tmp, cacheFile);
        engine = fresh;
        ready = true;
        log(`adblock lists updated (parsed on the ${where} thread in ${Date.now() - start} ms)`);
      } finally {
        controller.abort();
        await fs.promises.unlink(tmp).catch(() => { });
      }
    }

    refreshing = (async () => {
      try {
        await refresh(FILTER_LISTS);
      } catch (e) {
        log('adblock list refresh failed: ' + e.message);
        if (!ready) {
          try { await refresh(ab.adsAndTrackingLists); } catch { }
        }
      } finally { refreshing = null; }
    })();
    return refreshing;
  }

  const hostOf = u => { try { return new URL(u).hostname; } catch { return ''; } };
  const fallbackMatch = h => FALLBACK_HOSTS.some(d => h === d || h.endsWith('.' + d));

  /** @returns {null | {cancel:true} | {redirectURL:string}} */
  function check(d) {
    if (d.resourceType === 'mainFrame') return null;
    const src = d.frame && d.frame.url ? d.frame.url : (d.referrer || '');
    if (ready && engine && Request) {
      try {
        const req = Request.fromRawDetails({ url: d.url, sourceUrl: src || d.url, type: TYPE[d.resourceType] || 'other' });
        const r = engine.match(req);
        if (r.redirect) return { redirectURL: r.redirect.dataUrl };
        if (r.match) return { cancel: true };
        return null;
      } catch { }
    }
    return fallbackMatch(hostOf(d.url)) ? { cancel: true } : null;
  }

  /** CSS + scriptlets to inject for a page (hides ad boxes the network filter can't catch). */
  function cosmetics(url) {
    if (!ready || !engine) return null;
    try {
      const p = parse ? parse(url) : { hostname: hostOf(url), domain: hostOf(url) };
      const r = engine.getCosmeticsFilters({ url, hostname: p.hostname || '', domain: p.domain || '', getBaseRules: true, getInjectionRules: true, getExtendedRules: false, getRulesFromHostname: true, getRulesFromDOM: false });
      return { styles: r.styles || '', scripts: r.scripts || [] };
    } catch { return null; }
  }

  return { init, check, cosmetics, get ready() { return ready; } };
}

module.exports = { createAdblock };
