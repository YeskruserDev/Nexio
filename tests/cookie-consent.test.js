'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { consentVerdict, tcfPurposes } = require('../lib/cookie-consent');

// build a TCF v2 core string with the given purpose consent bits (1-based purpose numbers)
function tcString(purposes) {
  const bits = new Array(230).fill(0);
  const put = (at, len, v) => { for (let i = 0; i < len; i++) bits[at + i] = (v >> (len - 1 - i)) & 1; };
  put(0, 6, 2);                                      // version 2
  for (const p of purposes) bits[152 + p - 1] = 1;   // PurposesConsent starts at bit 152
  const bytes = Buffer.alloc(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => { if (b) bytes[i >> 3] |= 0x80 >> (i & 7); });
  return bytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

test('TCF v2: counts purpose consents', () => {
  assert.equal(tcfPurposes(tcString([1, 2, 3])).filter(Boolean).length, 3);
  assert.equal(consentVerdict('euconsent-v2', tcString([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])), 'accepted');
  assert.equal(consentVerdict('euconsent-v2', tcString([1])), 'rejected');
  assert.equal(consentVerdict('euconsent-v2', tcString([1, 3, 5])), 'custom');
  assert.equal(consentVerdict('euconsent-v2', 'garbage'), null);
});

test('OneTrust groups, ignoring the unanswered banner', () => {
  const v = g => encodeURIComponent(`isGpcEnabled=0&datestamp=x&version=6&interactionCount=1&groups=${g}&AwaitingReconsent=false`);
  assert.equal(consentVerdict('OptanonConsent', v('C0001:1,C0002:1,C0003:1,C0004:1')), 'accepted');
  assert.equal(consentVerdict('OptanonConsent', v('C0001:1,C0002:0,C0003:0,C0004:0')), 'rejected');
  assert.equal(consentVerdict('OptanonConsent', v('C0001:1,C0002:1,C0003:0,C0004:0')), 'custom');
  assert.equal(consentVerdict('OptanonConsent', encodeURIComponent('interactionCount=0&groups=C0001:1,C0002:1')), null);
});

test('Cookiebot', () => {
  const v = (p, s, m, method = 'explicit') => encodeURIComponent(`{stamp:'x',necessary:true,preferences:${p},statistics:${s},marketing:${m},method:'${method}',ver:1}`);
  assert.equal(consentVerdict('CookieConsent', v(true, true, true)), 'accepted');
  assert.equal(consentVerdict('CookieConsent', v(false, false, false)), 'rejected');
  assert.equal(consentVerdict('CookieConsent', v(true, false, false)), 'custom');
  assert.equal(consentVerdict('CookieConsent', v(true, true, true, 'implied')), null);
  assert.equal(consentVerdict('CookieConsent', '-1'), 'rejected');
});

test('CookieYes, Complianz, TrustArc, Didomi, Osano, orestbida, Google', () => {
  assert.equal(consentVerdict('cookieyes-consent', 'consentid:abc,consent:yes,action:yes,necessary:yes,functional:yes,analytics:yes,performance:yes,advertisement:yes'), 'accepted');
  assert.equal(consentVerdict('cookieyes-consent', 'consentid:abc,consent:no,action:yes,necessary:yes,functional:no,analytics:no,performance:no,advertisement:no'), 'rejected');
  assert.equal(consentVerdict('cookieyes-consent', 'consentid:abc,consent:no,action:,necessary:yes'), null);
  assert.equal(consentVerdict('cmplz_marketing', 'allow'), 'accepted');
  assert.equal(consentVerdict('cmplz_marketing', 'deny'), 'rejected');
  assert.equal(consentVerdict('notice_preferences', '2:'), 'accepted');
  assert.equal(consentVerdict('notice_preferences', '0:'), 'rejected');
  const didomi = o => Buffer.from(JSON.stringify(o)).toString('base64');
  assert.equal(consentVerdict('didomi_token', didomi({ purposes: { enabled: ['a', 'b'], disabled: [] } })), 'accepted');
  assert.equal(consentVerdict('didomi_token', didomi({ purposes: { enabled: [], disabled: ['a'] } })), 'rejected');
  const osano = Buffer.from(JSON.stringify({ ESSENTIAL: 'ACCEPT', ANALYTICS: 'DENY', MARKETING: 'DENY' })).toString('base64');
  assert.equal(consentVerdict('osano_consentmanager', osano), 'rejected');
  assert.equal(consentVerdict('cc_cookie', JSON.stringify({ categories: ['necessary'] })), 'rejected');
  assert.equal(consentVerdict('cc_cookie', JSON.stringify({ categories: ['necessary', 'analytics', 'ads'] })), 'accepted');
  assert.equal(consentVerdict('CONSENT', 'YES+cb.20210328-17-p0.en+FX+123'), 'accepted');
  assert.equal(consentVerdict('CONSENT', 'PENDING+987'), null);
});

test('hand-rolled banners and unrelated cookies', () => {
  assert.equal(consentVerdict('cookie_consent', 'true'), 'accepted');
  assert.equal(consentVerdict('cookies_accepted', '1'), 'accepted');
  assert.equal(consentVerdict('gdpr-consent', 'necessary'), 'rejected');
  assert.equal(consentVerdict('cookieConsent', 'banana'), null);
  assert.equal(consentVerdict('_ga', 'GA1.2.3.4'), null);
  assert.equal(consentVerdict('session', 'abc'), null);
  assert.equal(consentVerdict(undefined, undefined), null);
});
