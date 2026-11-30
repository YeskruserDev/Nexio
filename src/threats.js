'use strict';
// made by ur local weird furry tech dude — coded by kaffein
/* =====================================================================
   Dangerous sites. main.js stops pages on the malware and phishing lists
   (lib/malware.js) and tells this window which tab it was; the tab then
   fails to load with ERR_BLOCKED_BY_CLIENT, and this replaces the usual
   error page with a warning.
   ===================================================================== */
const NX_THREAT_TEXT = {
  malware: ['Nexio stopped a dangerous site', 'is on a list of sites that are spreading malware right now. Opening it could install something on your PC.'],
  phishing: ['Nexio stopped a fake site', 'is on a list of phishing sites. They copy real login pages to steal passwords and card numbers.']
};
Object.assign(DEFAULT_SETTINGS, { malwareBlock: true });

api.on('threat', info => {
  if (!info || typeof info.url !== 'string') return;
  const t = tabs.find(x => x.view && !x.internal && (() => { try { return x.view.getWebContentsId() === info.wcId; } catch { return false; } })());
  if (t) t.threat = { url: info.url, host: String(info.host || ''), kind: info.kind === 'phishing' ? 'phishing' : 'malware' };
});

const nxRenderErrorThreat = renderError;
renderError = function (t) {
  const threat = t?.threat;
  const e = t?.error;
  if (!e || t.internal || !threat || hostOf(e.url) !== hostOf(threat.url)) return nxRenderErrorThreat(t);
  const [title, why] = NX_THREAT_TEXT[threat.kind];
  const el = $('#errpage');
  el.innerHTML = `<div class="err threat">
    <div class="big">${icon('shield')}</div>
    <h2>${title}</h2>
    <p><b>${esc(threat.host)}</b> ${why}</p>
    <p class="threat-src">From the ${threat.kind === 'phishing' ? 'Phishing' : 'Malicious'} URL Blocklist (malware-filter, URLhaus / PhishTank data).</p>
    <div class="btns"><button class="btn primary" id="err-back">${icon('back')}Go back</button><button class="btn" id="err-home">${icon('home')}Home</button></div>
    <details class="threat-more"><summary>Details</summary>
      <p>If you’re sure this site is safe, you can open it once. Nexio won’t block it again until it restarts.</p>
      <button class="btn danger" id="err-anyway">Open anyway</button></details>
  </div>`;
  el.classList.add('show');
  const leave = () => { t.error = null; t.threat = null; renderError(t); };
  $('#err-back').onclick = () => { leave(); try { if (t.view.canGoBack()) return t.view.goBack(); } catch { } navigate(t, 'emi://newtab'); };
  $('#err-home').onclick = () => { leave(); navigate(t, 'emi://newtab'); };
  $('#err-anyway').onclick = () => {
    api.allowThreat(threat.host);
    leave();
    try { t.view.loadURL(threat.url); } catch { t.view.src = threat.url; }
  };
};

// the switch lives next to HTTPS-only in Settings → Security
const nxRenderSettingsThreat = renderSettings;
renderSettings = function (el) {
  nxRenderSettingsThreat(el);
  const https = $('#sec-security [data-key="httpsOnly"]', el)?.closest('.opt');
  if (!https || $('#sec-security [data-key="malwareBlock"]', el)) return;
  https.insertAdjacentHTML('afterend', optToggle('malwareBlock', 'Block dangerous sites',
    'Stop pages and downloads from sites on the malware and phishing lists. The lists update twice a day.'));
  const box = $('#sec-security [data-key="malwareBlock"]', el);
  box.addEventListener('change', () => { S.settings.malwareBlock = box.checked; settingChanged('malwareBlock'); });
};
