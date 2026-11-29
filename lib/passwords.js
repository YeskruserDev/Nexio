'use strict';
/* =====================================================================
   Nexio password manager — the vault.
   - Encrypted at rest with the OS keychain (Electron safeStorage:
     DPAPI on Windows, libsecret/kwallet on Linux).
   - Passwords never leave the main process except when the user fills,
     reveals or copies one.
   - Optional PIN (scrypt-hashed) locks viewing/copying.
   ===================================================================== */
const fs = require('fs');
const crypto = require('crypto');

function createVault({ file, safeStorage, log = () => { }, onProtected = () => { } }) {
  let items = null, meta = {}, never = [], broken = false;
  let unlockedUntil = 0;

  const available = () => {
    try {
      if (!safeStorage.isEncryptionAvailable()) return false;
      if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend && safeStorage.getSelectedStorageBackend() === 'basic_text') return false;
      return true;
    } catch { return false; }
  };

  function load() {
    if (items) return;
    items = []; meta = {}; never = [];
    if (!fs.existsSync(file)) return;
    try {
      const d = JSON.parse(safeStorage.decryptString(fs.readFileSync(file)));
      items = d.items || []; meta = d.meta || {}; never = d.never || [];
    } catch (e) {
      // never overwrite a vault we could not read
      broken = true;
      log('vault unreadable: ' + e.message);
      try { const bak = fs.readFileSync(file + '.bak'); const d = JSON.parse(safeStorage.decryptString(bak)); items = d.items || []; meta = d.meta || {}; never = d.never || []; broken = false; } catch { }
    }
  }
  function save() {
    if (broken || !available()) return;
    const enc = safeStorage.encryptString(JSON.stringify({ items, meta, never }));
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, enc);
    if (fs.existsSync(file)) { try { fs.copyFileSync(file, file + '.bak'); } catch { } }
    fs.renameSync(tmp, file);
    try { onProtected(); } catch { }
  }

  const originOf = u => { try { return new URL(u).origin; } catch { return ''; } };
  const siteOf = o => { try { const h = new URL(o).hostname.replace(/^www\./, ''); return h; } catch { return o; } };
  const pub = it => ({ id: it.id, origin: it.origin, site: siteOf(it.origin), username: it.username, created: it.created, updated: it.updated, used: it.used || 0 });

  // PIN
  const hasPin = () => { load(); return !!(meta.pin && meta.pin.hash); };
  const locked = () => hasPin() && Date.now() > unlockedUntil;
  function setPin(pin) {
    load();
    if (!pin) { delete meta.pin; save(); return true; }
    if (!/^\d{4,12}$/.test(String(pin))) throw new Error('The PIN must be 4–12 digits');
    const salt = crypto.randomBytes(16);
    meta.pin = { salt: salt.toString('hex'), hash: crypto.scryptSync(String(pin), salt, 32).toString('hex') };
    unlockedUntil = Date.now() + 10 * 60000;
    save();
    return true;
  }
  let fails = 0, lockoutUntil = 0;
  function unlock(pin) {
    load();
    if (!hasPin()) return { ok: true };
    if (Date.now() < lockoutUntil) return { error: 'Too many wrong tries — wait a moment' };
    const h = crypto.scryptSync(String(pin || ''), Buffer.from(meta.pin.salt, 'hex'), 32);
    if (crypto.timingSafeEqual(h, Buffer.from(meta.pin.hash, 'hex'))) { fails = 0; unlockedUntil = Date.now() + 10 * 60000; return { ok: true }; }
    fails++;
    if (fails >= 5) { lockoutUntil = Date.now() + 30000; fails = 0; }
    return { error: 'Wrong PIN' };
  }
  const lock = () => { unlockedUntil = 0; };

  function list() { load(); return items.map(pub).sort((a, b) => a.site.localeCompare(b.site)); }
  function forOrigin(origin) { load(); return items.filter(i => i.origin === origin); }
  function get(id) { load(); return items.find(i => i.id === id); }

  function upsert(origin, username, password) {
    load();
    origin = originOf(origin) || origin;
    const ex = items.find(i => i.origin === origin && i.username === username);
    if (ex) { ex.password = password; ex.updated = Date.now(); save(); return { id: ex.id, updated: true }; }
    const it = { id: crypto.randomBytes(8).toString('hex'), origin, username: username || '', password, created: Date.now(), updated: Date.now(), used: 0 };
    items.push(it); save();
    return { id: it.id, updated: false };
  }
  function edit(id, fields) {
    load();
    const it = items.find(i => i.id === id);
    if (!it) return false;
    if (typeof fields.username === 'string') it.username = fields.username;
    if (typeof fields.password === 'string' && fields.password) it.password = fields.password;
    if (typeof fields.origin === 'string' && originOf(fields.origin)) it.origin = originOf(fields.origin);
    it.updated = Date.now(); save();
    return true;
  }
  function remove(id) { load(); items = items.filter(i => i.id !== id); save(); }
  function markUsed(id) { const it = get(id); if (it) { it.used = (it.used || 0) + 1; save(); } }
  function isNever(origin) { load(); return never.includes(origin); }
  function addNever(origin) { load(); if (!never.includes(origin)) { never.push(origin); save(); } }
  function removeNever(origin) { load(); never = never.filter(o => o !== origin); save(); }
  function neverList() { load(); return [...never]; }
  function same(origin, username, password) { load(); return items.some(i => i.origin === origin && i.username === username && i.password === password); }
  function exists(origin, username) { load(); return items.some(i => i.origin === origin && i.username === username); }

  // CSV in the format Chrome / Edge / Firefox export: name,url,username,password
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(Boolean));
  }
  function importCsv(text) {
    const rows = parseCsv(text);
    if (!rows.length) return 0;
    const head = rows[0].map(h => h.trim().toLowerCase());
    const ui = head.findIndex(h => /^(url|origin|website|login_uri)$/.test(h));
    const ni = head.findIndex(h => /^(username|login_username|user|email)$/.test(h));
    const pi = head.findIndex(h => /^(password|login_password)$/.test(h));
    if (ui < 0 || pi < 0) throw new Error('This file is not a password export (needs url and password columns)');
    let n = 0;
    for (const r of rows.slice(1)) {
      const o = originOf(r[ui]);
      if (!o || !r[pi]) continue;
      upsert(o, ni >= 0 ? r[ni] : '', r[pi]); n++;
    }
    return n;
  }
  function exportCsv() {
    load();
    const esc = v => `"${String(v || '').replace(/"/g, '""')}"`;
    return 'name,url,username,password\n' + items.map(i => [siteOf(i.origin), i.origin, i.username, i.password].map(esc).join(',')).join('\n');
  }

  function generate(len = 18, symbols = true) {
    const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789'];
    if (symbols) sets.push('!@#$%^&*-_=+?');
    const all = sets.join('');
    const pick = s => s[crypto.randomInt(s.length)];
    const out = sets.map(pick); // at least one of each kind
    while (out.length < len) out.push(pick(all));
    for (let i = out.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out.join('');
  }

  return { available, list, forOrigin, get, upsert, edit, remove, markUsed, isNever, addNever, removeNever, neverList, same, exists, importCsv, exportCsv, generate, hasPin, locked, setPin, unlock, lock, get broken() { return broken; } };
}

/** Content script: detects logins to offer saving, and shows Nexio's autofill dropdown. Runs in an isolated world. */
function contentScript(token, accounts, canSave) {
  return `(() => {
  if (window.__nxPw) return; window.__nxPw = true;
  const T = ${JSON.stringify(token)}, ACCTS = ${JSON.stringify(accounts)}, CAN_SAVE = ${canSave ? 'true' : 'false'};
  const send = (type, data) => console.debug(T + JSON.stringify(Object.assign({ type }, data || {})));
  const vis = el => el && el.offsetParent !== null && !el.disabled && el.type !== 'hidden';
  const pwFields = root => [...(root || document).querySelectorAll('input[type=password]')].filter(vis);
  const userFieldFor = (pw) => {
    const scope = pw.form || document;
    const all = [...scope.querySelectorAll('input')].filter(vis);
    const idx = all.indexOf(pw);
    for (let i = idx - 1; i >= 0; i--) { const t = (all[i].type || 'text').toLowerCase(); if (['text', 'email', 'tel', ''].includes(t)) return all[i]; }
    return document.querySelector('input[autocomplete~=username], input[type=email], input[name*=user i], input[name*=email i], input[id*=user i], input[id*=email i]');
  };
  let lastSent = '', lastUser = '';
  const grab = root => {
    if (!CAN_SAVE) return;
    const pws = pwFields(root).filter(p => p.value);
    if (!pws.length) return;
    const pw = pws.length >= 2 && pws[pws.length - 1].value === pws[pws.length - 2].value ? pws[pws.length - 1] : pws[0];
    const u = userFieldFor(pw);
    const username = (u && u.value) || lastUser || '';
    const key = username + '\\u0000' + pw.value;
    if (key === lastSent) return;
    lastSent = key;
    send('save', { username, password: pw.value });
  };
  document.addEventListener('input', e => { const el = e.target; if (el && el.tagName === 'INPUT' && el.type !== 'password' && el.value && /user|mail|login|name|phone/i.test((el.name || '') + (el.id || '') + (el.autocomplete || '') + el.type)) lastUser = el.value; }, true);
  document.addEventListener('submit', e => grab(e.target), true);
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button, input[type=submit], [role=button]'); if (b) setTimeout(() => grab(b.closest('form') || document), 0); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') grab(e.target.form || document); }, true);
  addEventListener('pagehide', () => grab(document));

  const setVal = (el, v) => {
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    el.focus(); d.set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  let focusEl = null;
  window.__nxFill = (u, p) => {
    const pw = (focusEl && focusEl.type === 'password' ? focusEl : null) || pwFields()[0];
    if (!pw) return false;
    const uf = userFieldFor(pw);
    if (uf && u) setVal(uf, u);
    setVal(pw, p);
    hide();
    return true;
  };
  window.__nxFillNew = (p) => { const pws = pwFields(focusEl && focusEl.form); pws.forEach(f => setVal(f, p)); hide(); };

  // ---- dropdown (closed shadow DOM so the page can't read it)
  let host = null, box = null;
  const hide = () => { if (host) host.style.display = 'none'; };
  const isUserish = el => el && el.tagName === 'INPUT' && vis(el) && el.type !== 'password' && (/user|mail|login|account|phone/i.test((el.name || '') + (el.id || '') + (el.autocomplete || '')) || el.type === 'email') && pwFields(el.form || document).length;
  const isNewPw = el => el.type === 'password' && (/new-password/i.test(el.autocomplete || '') || pwFields(el.form || document).length >= 2);
  function show(el) {
    const items = [];
    if (ACCTS.length && !isNewPw(el)) ACCTS.forEach(a => items.push({ label: a.u || '(no username)', sub: '••••••••', act: () => send('fill', { id: a.id }) }));
    if (el.type === 'password' && isNewPw(el)) items.push({ label: 'Use a strong password', sub: 'Nexio makes one and saves it', act: () => send('gen', {}) });
    if (!items.length) return hide();
    if (!host) {
      host = document.createElement('nexio-autofill');
      host.style.cssText = 'position:fixed;z-index:2147483647;display:none;';
      const sr = host.attachShadow({ mode: 'closed' });
      sr.innerHTML = '<style>.b{font:13px system-ui,sans-serif;background:#141418;color:#eee;border:1px solid #2c2c33;border-radius:12px;padding:6px;min-width:240px;box-shadow:0 18px 40px -12px rgba(0,0,0,.6);animation:i .18s cubic-bezier(.2,.9,.25,1)}@keyframes i{from{opacity:0;transform:translateY(-6px) scale(.97)}}.h{display:flex;align-items:center;gap:6px;font-size:11px;color:#9a9aa6;padding:4px 8px 6px;letter-spacing:.04em}.h i{width:8px;height:8px;border-radius:50%;background:linear-gradient(135deg,#8b7bff,#22d3ee)}.r{display:flex;flex-direction:column;padding:8px 10px;border-radius:8px;cursor:pointer}.r:hover{background:#22222a}.r b{font-weight:600}.r s{text-decoration:none;color:#8a8a96;font-size:11.5px}</style><div class="b"></div>';
      box = sr.querySelector('.b');
      document.documentElement.appendChild(host);
    }
    box.innerHTML = '<div class="h"><i></i>NEXIO PASSWORDS</div>';
    items.forEach(it => { const r = document.createElement('div'); r.className = 'r'; r.innerHTML = '<b></b><s></s>'; r.firstChild.textContent = it.label; r.lastChild.textContent = it.sub; r.addEventListener('mousedown', e => { e.preventDefault(); it.act(); }); box.appendChild(r); });
    const rc = el.getBoundingClientRect();
    host.style.left = Math.max(4, Math.min(rc.left, innerWidth - 260)) + 'px';
    host.style.top = Math.min(rc.bottom + 6, innerHeight - 40) + 'px';
    host.style.display = 'block';
  }
  document.addEventListener('focusin', e => { const el = e.target; if (el && el.tagName === 'INPUT' && (el.type === 'password' || isUserish(el))) { focusEl = el; show(el); } else hide(); }, true);
  document.addEventListener('mousedown', e => { if (host && !host.contains(e.target) && e.target !== focusEl) hide(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); }, true);
  addEventListener('scroll', hide, true);
})()`;
}

module.exports = { createVault, contentScript };
