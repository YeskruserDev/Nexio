'use strict';
/* =====================================================================
   Ad & tracker blocking, powered by the Ghostery filter engine
   (EasyList / EasyPrivacy based lists, incl. cosmetic filtering).
   Falls back to a small built-in host list if the lists can't load.
   ===================================================================== */
const fs = require('fs');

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

  try {
    ({ Request } = require('@ghostery/adblocker'));
    try { ({ parse } = require('tldts-experimental')); } catch { }
  } catch (e) { log('adblock engine unavailable: ' + e.message); }

  async function init() {
    let FiltersEngine;
    try { ({ FiltersEngine } = require('@ghostery/adblocker')); } catch { return; }
    // fresh cache (< 4 days) loads instantly and works offline
    try {
      const st = fs.statSync(cacheFile);
      engine = FiltersEngine.deserialize(new Uint8Array(fs.readFileSync(cacheFile)));
      ready = true;
      if (Date.now() - st.mtimeMs < 4 * 864e5) return;
    } catch { }
    try {
      const fresh = await FiltersEngine.fromPrebuiltAdsAndTracking(fetch);
      engine = fresh; ready = true;
      const tmp = cacheFile + '.tmp';
      fs.writeFileSync(tmp, Buffer.from(engine.serialize()));
      fs.renameSync(tmp, cacheFile);
      log('adblock lists updated');
    } catch (e) { log('adblock list download failed: ' + e.message); }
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
