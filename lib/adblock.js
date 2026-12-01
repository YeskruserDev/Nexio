'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   uBlock Origin's public filter lists, matched by the Ghostery engine.
   Falls back to a small built-in host list if the lists can't load.
   ===================================================================== */
const fs = require('fs');
const { parseLists } = require('./adblock-parse');

const UASSETS = 'https://ublockorigin.github.io/uAssets';
const FILTER_ENV = new Map([['env_chromium', true], ['cap_user_stylesheet', true]]);
const FILTER_LISTS = [
  ...['filters', 'badware', 'privacy', 'quick-fixes', 'unbreak']
    .map(name => `${UASSETS}/filters/${name}.txt`),
  `${UASSETS}/thirdparties/easylist.txt`,
  `${UASSETS}/thirdparties/easyprivacy.txt`,
  'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=0&mimetype=plaintext'
];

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
        const [st, bytes] = await Promise.all([fs.promises.stat(cacheFile), fs.promises.readFile(cacheFile)]);
        const cached = FiltersEngine.deserialize(new Uint8Array(bytes));
        cached.updateEnv(FILTER_ENV);
        if (!engine) { engine = cached; ready = true; }
        return st.mtimeMs;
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
    refreshing = (async () => {
      try {
        const get = async url => {
          const response = await fetchList(url);
          if (!response.ok) throw new Error(`Filter list HTTP ${response.status}`);
          return response;
        };
        const [lists, resources] = await Promise.all([ab.fetchLists(get, FILTER_LISTS), ab.fetchResources(get)]);
        const t = Date.now();
        const { bytes, where } = await parseLists(lists, resources); // worker thread, see adblock-parse.js
        const fresh = ab.FiltersEngine.deserialize(bytes);
        fresh.updateEnv(FILTER_ENV);
        engine = fresh; ready = true;
        const tmp = cacheFile + '.tmp';
        await fs.promises.writeFile(tmp, bytes);
        await fs.promises.rename(tmp, cacheFile);
        log(`adblock lists updated (parsed on the ${where} thread in ${Date.now() - t} ms)`);
      } catch (e) {
        log('adblock list download failed: ' + e.message);
        if (!ready) {
          try { engine = await ab.FiltersEngine.fromPrebuiltAdsAndTracking(fetchList); ready = true; } catch { }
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
