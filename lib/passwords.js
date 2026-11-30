'use strict';
// made by kaffein your local tech furry dude
// The PIN gates access. Electron safeStorage encrypts the vault with the OS keyring.
const fs = require('fs');
const crypto = require('crypto');

function createVault({ file, safeStorage, log = () => { }, onProtected = () => { } }) {
  let items = null, meta = {}, never = [], broken = false;
  let unlockedUntil = 0, recovered = false, lastCiphertext = null;

  const available = () => {
    try {
      if (!safeStorage.isEncryptionAvailable()) return false;
      if (process.platform === 'linux' &&
          !['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'].includes(safeStorage.getSelectedStorageBackend())) return false;
      return true;
    } catch { return false; }
  };

  function readVault(filename) {
    const ciphertext = fs.readFileSync(filename);
    const data = JSON.parse(safeStorage.decryptString(ciphertext));
    if (!data || (data.version !== undefined && data.version !== 1) ||
        !Array.isArray(data.items) || !data.items.every(item => item &&
          ['id', 'origin', 'username', 'password'].every(key => typeof item[key] === 'string')) ||
        (data.never !== undefined && (!Array.isArray(data.never) ||
          !data.never.every(origin => typeof origin === 'string'))) ||
        (data.meta !== undefined && (!data.meta || typeof data.meta !== 'object' || Array.isArray(data.meta))) ||
        (data.meta?.pin && (!/^[a-f0-9]{32}$/.test(data.meta.pin.salt) ||
          !/^[a-f0-9]{64}$/.test(data.meta.pin.hash)))) {
      throw new Error('Invalid vault data');
    }
    lastCiphertext = ciphertext;
    return data;
  }

  function load() {
    if (items || !available()) return;
    let data;
    try {
      if (fs.existsSync(file)) data = readVault(file);
      else if (fs.existsSync(file + '.bak')) {
        data = readVault(file + '.bak');
        recovered = true;
      }
    } catch {
      try {
        data = readVault(file + '.bak');
        recovered = true;
      } catch {
        broken = true;
        log('Password vault could not be opened');
        return;
      }
    }
    broken = false;
    items = data?.items || [];
    meta = data?.meta || {};
    never = data?.never || [];
  }

  function save(pinChanged) {
    if (!available()) throw new Error('Secure password storage is unavailable');
    const enc = safeStorage.encryptString(JSON.stringify({ version: 1, items, meta, never }));
    const suffix = '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
    const tmp = file + suffix;
    const bakTmp = file + '.bak' + suffix;
    const restoreTmp = recovered && pinChanged ? file + '.restore' + suffix : null;
    try {
      fs.writeFileSync(tmp, enc, { mode: 0o600, flag: 'wx' });
      if (pinChanged) {
        fs.writeFileSync(bakTmp, enc, { mode: 0o600, flag: 'wx' });
        if (restoreTmp) {
          fs.writeFileSync(restoreTmp, lastCiphertext, { mode: 0o600, flag: 'wx' });
          fs.renameSync(restoreTmp, file);
        }
        // Once the primary has the new PIN, recovery must never use the old one.
        fs.rmSync(file + '.bak', { force: true });
      } else if (!recovered && lastCiphertext) {
        // The file on disk may have changed since it was decrypted.
        fs.writeFileSync(bakTmp, lastCiphertext, { mode: 0o600, flag: 'wx' });
        fs.renameSync(bakTmp, file + '.bak');
      }
      fs.renameSync(tmp, file);
      lastCiphertext = enc;
      recovered = false;
      if (pinChanged) {
        try { fs.renameSync(bakTmp, file + '.bak'); }
        catch { log('Password vault recovery copy could not be refreshed'); }
      }
    } finally {
      for (const filename of [tmp, bakTmp]) {
        try { fs.rmSync(filename, { force: true }); } catch { }
      }
      if (restoreTmp) {
        try { fs.rmSync(restoreTmp, { force: true }); } catch { }
      }
    }
    try { onProtected(); } catch { }
  }

  function requireAccess() {
    load();
    if (!items || !available()) throw new Error('Secure password storage is unavailable');
    if (locked()) throw new Error('Unlock the password vault first');
  }

  function change(update, pinChanged = false) {
    requireAccess();
    const previous = { items, meta, never };
    ({ items, meta, never } = structuredClone(previous));
    try {
      const result = update();
      save(pinChanged);
      return result;
    } catch (error) {
      ({ items, meta, never } = previous);
      throw error;
    }
  }

  const originOf = u => { try { const url = new URL(u); return ['http:', 'https:'].includes(url.protocol) ? url.origin : ''; } catch { return ''; } };
  const siteOf = o => { try { const h = new URL(o).hostname.replace(/^www\./, ''); return h; } catch { return o; } };
  const pub = it => ({ id: it.id, origin: it.origin, site: siteOf(it.origin), username: it.username, created: it.created, updated: it.updated, used: it.used || 0 });

  // PIN
  const hasPin = () => { load(); return !!meta.pin; };
  const locked = () => hasPin() && Date.now() > unlockedUntil;
  function setPin(pin) {
    if (pin && !/^\d{4,12}$/.test(String(pin))) throw new Error('The PIN must be 4–12 digits');
    change(() => {
      if (!pin) delete meta.pin;
      else {
        const salt = crypto.randomBytes(16);
        meta.pin = { salt: salt.toString('hex'), hash: crypto.scryptSync(String(pin), salt, 32).toString('hex') };
      }
    }, true);
    unlockedUntil = pin ? Date.now() + 10 * 60000 : 0;
    return true;
  }
  let fails = 0, lockoutUntil = 0;
  function unlock(pin) {
    load();
    if (!items || !available()) return { error: 'Secure password storage is unavailable' };
    if (!hasPin()) return { ok: true };
    if (Date.now() < lockoutUntil) return { error: 'Too many wrong tries — wait a moment' };
    const h = crypto.scryptSync(typeof pin === 'string' && /^\d{4,12}$/.test(pin) ? pin : '', Buffer.from(meta.pin.salt, 'hex'), 32);
    if (crypto.timingSafeEqual(h, Buffer.from(meta.pin.hash, 'hex'))) { fails = 0; unlockedUntil = Date.now() + 10 * 60000; return { ok: true }; }
    fails++;
    if (fails >= 5) { lockoutUntil = Date.now() + 30000; fails = 0; }
    return { error: 'Wrong PIN' };
  }
  const lock = () => { unlockedUntil = 0; };

  function list() { requireAccess(); return items.map(pub).sort((a, b) => a.site.localeCompare(b.site)); }
  function forOrigin(origin) { requireAccess(); return items.filter(i => i.origin === origin); }
  function get(id) { requireAccess(); return items.find(i => i.id === id); }

  function put(origin, username, password) {
    const existing = items.find(i => i.origin === origin && i.username === username);
    const now = Date.now();
    if (existing) {
      Object.assign(existing, { password, updated: now });
      return { id: existing.id, updated: true };
    }
    const id = crypto.randomBytes(8).toString('hex');
    items.push({ id, origin, username, password, created: now, updated: now, used: 0 });
    return { id, updated: false };
  }

  function upsert(origin, username, password) {
    origin = originOf(origin);
    if (!origin || typeof username !== 'string' || typeof password !== 'string' || !password) {
      throw new Error('Enter a website and a password');
    }
    return change(() => put(origin, username, password));
  }

  function edit(id, fields) {
    if (!get(id)) return false;
    return change(() => {
      const item = items.find(i => i.id === id);
      if (typeof fields.username === 'string') item.username = fields.username;
      if (typeof fields.password === 'string' && fields.password) item.password = fields.password;
      if (typeof fields.origin === 'string' && originOf(fields.origin)) item.origin = originOf(fields.origin);
      item.updated = Date.now();
      return true;
    });
  }

  function remove(id) { change(() => { items = items.filter(i => i.id !== id); }); }
  function markUsed(id) {
    change(() => {
      const item = items.find(i => i.id === id);
      if (item) item.used = (item.used || 0) + 1;
    });
  }
  function isNever(origin) { requireAccess(); return never.includes(origin); }
  function addNever(origin) { if (!isNever(origin)) change(() => never.push(origin)); }
  function removeNever(origin) { change(() => { never = never.filter(o => o !== origin); }); }
  function neverList() { requireAccess(); return [...never]; }
  function same(origin, username, password) { return forOrigin(origin).some(i => i.username === username && i.password === password); }
  function exists(origin, username) { return forOrigin(origin).some(i => i.username === username); }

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
    requireAccess();
    const rows = parseCsv(text);
    if (!rows.length) return 0;
    const head = rows[0].map(h => h.trim().toLowerCase());
    const ui = head.findIndex(h => /^(url|origin|website|login_uri)$/.test(h));
    const ni = head.findIndex(h => /^(username|login_username|user|email)$/.test(h));
    const pi = head.findIndex(h => /^(password|login_password)$/.test(h));
    if (ui < 0 || pi < 0) throw new Error('This file is not a password export (needs url and password columns)');
    return change(() => {
      let count = 0;
      for (const row of rows.slice(1)) {
        const origin = originOf(row[ui]);
        if (!origin || !row[pi]) continue;
        put(origin, row[ni] || '', row[pi]);
        count++;
      }
      return count;
    });
  }
  function exportCsv() {
    requireAccess();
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

  return { available, list, forOrigin, get, upsert, edit, remove, markUsed, isNever, addNever, removeNever, neverList, same, exists, importCsv, exportCsv, generate, hasPin, locked, setPin, unlock, lock, get broken() { load(); return broken; } };
}

module.exports = { createVault };
