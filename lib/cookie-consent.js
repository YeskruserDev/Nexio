'use strict';
/* =====================================================================
   What did you click on the cookie banner?

   Consent platforms store the answer in a cookie of their own. This reads the
   common ones and says whether you accepted everything, rejected everything
   but the essentials, or picked something in between. Anything we can't read
   is null, so Slop stays quiet rather than guess.
   ===================================================================== */

function decode(value) {
  let v = String(value ?? '');
  for (let i = 0; i < 2 && /%[0-9a-f]{2}/i.test(v); i++) {
    try { v = decodeURIComponent(v); } catch { break; }
  }
  return v;
}

function base64Json(value) {
  try {
    const s = String(value).replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
  } catch { return null; }
}

// all on -> accepted, all off -> rejected, a mix -> custom
function verdict(flags) {
  const list = flags.filter(f => typeof f === 'boolean');
  if (!list.length) return null;
  if (list.every(Boolean)) return 'accepted';
  if (!list.some(Boolean)) return 'rejected';
  return 'custom';
}

const yes = v => /^(1|true|yes|y|allow|allowed|accept|accepted|all|granted|on)$/i.test(String(v).trim());
const no = v => /^(0|false|no|n|deny|denied|reject|rejected|necessary|essential|declined|off)$/i.test(String(v).trim());
const flag = v => yes(v) ? true : no(v) ? false : undefined;

/** IAB TCF v2 "TC string": count the purpose consent bits (bits 152-175 of the core segment). */
function tcfPurposes(tc) {
  const core = String(tc).split('.')[0];
  let bytes;
  try { bytes = Buffer.from(core.replace(/-/g, '+').replace(/_/g, '/'), 'base64'); } catch { return null; }
  if (bytes.length < 22 || (bytes[0] >> 2) !== 2) return null; // version 2 lives in the first 6 bits
  const bit = i => (bytes[i >> 3] >> (7 - (i & 7))) & 1;
  const purposes = [];
  for (let i = 0; i < 10; i++) purposes.push(!!bit(152 + i)); // purposes 1-10 are the ones in use
  return purposes;
}

const READERS = [
  // OneTrust: groups=C0001:1,C0002:0,... (C0001 is "strictly necessary", always on)
  [/^OptanonConsent$/, v => {
    if (/interactionCount=0(&|$)/.test(v)) return null; // banner not answered yet
    const groups = /groups=([^&]*)/.exec(v);
    if (!groups) return null;
    return verdict(groups[1].split(',').map(g => g.split(':')).filter(([id]) => id && id !== 'C0001').map(([, on]) => on === '1'));
  }],
  // Cookiebot: {necessary:true,preferences:false,statistics:false,marketing:false,method:'explicit',...}
  [/^CookieConsent$/, v => {
    if (/method:'implied'/.test(v)) return null;
    if (v === '-1') return 'rejected'; // Cookiebot writes -1 when cookies are declined outright
    return verdict(['preferences', 'statistics', 'marketing'].map(k => {
      const m = new RegExp(k + ':(true|false)').exec(v);
      return m ? m[1] === 'true' : undefined;
    }));
  }],
  // IAB TCF v2, used by Quantcast, Sourcepoint, Didomi, Funding Choices and many others
  [/^euconsent-v2$/, v => {
    const p = tcfPurposes(v);
    if (!p) return null;
    const n = p.filter(Boolean).length;
    return n >= 8 ? 'accepted' : n <= 1 ? 'rejected' : 'custom';
  }],
  // CookieYes: consent:yes,action:yes,necessary:yes,functional:no,analytics:no,...
  [/^cookieyes-consent$/, v => {
    const kv = Object.fromEntries(v.split(',').map(p => p.split(':')));
    if (kv.action !== 'yes') return null;
    return verdict(['functional', 'analytics', 'performance', 'advertisement'].map(k => kv[k] === undefined ? undefined : kv[k] === 'yes'));
  }],
  // Didomi: base64 JSON with purposes.enabled / purposes.disabled
  [/^didomi_token$/, v => {
    const j = base64Json(v);
    const on = j?.purposes?.enabled?.length || 0, off = j?.purposes?.disabled?.length || 0;
    if (!on && !off) return null;
    return on && !off ? 'accepted' : off && !on ? 'rejected' : 'custom';
  }],
  // Complianz: one cookie per category, allow / deny
  [/^cmplz_marketing$/, v => yes(v) ? 'accepted' : no(v) ? 'rejected' : null],
  // TrustArc: notice_preferences "2:" = all, "0:" = required only
  [/^notice_preferences$/, v => (/^(\d)/.exec(v) || [])[1] === '2' ? 'accepted' : (/^(\d)/.exec(v) || [])[1] === '0' ? 'rejected' : null],
  // Osano: base64 JSON {ANALYTICS:'ACCEPT', MARKETING:'DENY', ...}
  [/^osano_consentmanager$/, v => {
    const j = base64Json(v);
    if (!j || typeof j !== 'object') return null;
    return verdict(Object.entries(j).filter(([k]) => k !== 'ESSENTIAL').map(([, s]) => s === 'ACCEPT' ? true : s === 'DENY' ? false : undefined));
  }],
  // orestbida/cookieconsent: {"categories":["necessary","analytics"],...}
  [/^cc_cookie$/, v => {
    let j; try { j = JSON.parse(v); } catch { return null; }
    const cats = Array.isArray(j?.categories) ? j.categories : Array.isArray(j?.level) ? j.level : null;
    if (!cats) return null;
    const extra = cats.filter(c => !/necessary|essential/i.test(c));
    return !extra.length ? 'rejected' : extra.some(c => /ads|ad_|marketing|targeting|advert/i.test(c)) ? 'accepted' : 'custom';
  }],
  // Google's old CONSENT cookie: YES+ once you clicked "Accept all"
  [/^CONSENT$/, v => /^YES\+/.test(v) ? 'accepted' : null],
  // the many hand-rolled banners: cookie_consent=true, cookies_accepted=1, gdpr-consent=necessary, ...
  [/^(cookie[_-]?(consent|accepted|agreed?|notice|law|policy|banner)[\w-]*|accept[_-]?cookies?|cookies?[_-]?(accepted|consent|ok)|gdpr[_-]?(consent|cookie)s?)$/i, v => {
    const f = flag(v);
    return f === true ? 'accepted' : f === false ? 'rejected' : null;
  }]
];

/** 'accepted' | 'rejected' | 'custom' | null for one cookie. */
function consentVerdict(name, value) {
  name = String(name || '');
  const reader = READERS.find(([re]) => re.test(name));
  if (!reader) return null;
  try { return reader[1](decode(value)); } catch { return null; }
}

module.exports = { consentVerdict, tcfPurposes };
