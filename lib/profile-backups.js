'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { hasSecureStorage, seal, unseal } = require('./protected-storage');

const MAGIC = Buffer.from('NXPROFILE1\0');
const BACKUP_NAME = /^data-\d{4}-\d{2}-\d{2}(?:-[a-z0-9-]+)?\.(?:nxb|json)$/;

function writeAtomic(file, data) {
  const temp = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(temp, data, { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function parseProfile(text) {
  const profile = JSON.parse(text, (key, value) =>
    ['__proto__', 'prototype', 'constructor'].includes(key) ? undefined : value);
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Error('Invalid profile');
  return profile;
}

function createProfileBackups(dir, safeStorage) {
  const available = () => hasSecureStorage(safeStorage);
  const validName = file => typeof file === 'string' && BACKUP_NAME.test(file);

  function list() {
    let files;
    try { files = fs.readdirSync(dir); } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    return files.filter(validName).flatMap(file => {
      try {
        const stat = fs.lstatSync(path.join(dir, file));
        return stat.isFile() ? [{ file, time: stat.mtimeMs, size: stat.size, encrypted: file.endsWith('.nxb') }] : [];
      } catch { return []; }
    }).sort((a, b) => b.time - a.time || Number(b.encrypted) - Number(a.encrypted));
  }

  function read(file) {
    if (!validName(file)) throw new Error('Invalid profile backup name');
    const target = path.join(dir, file);
    if (!fs.lstatSync(target).isFile()) throw new Error('Invalid profile backup file');
    const bytes = fs.readFileSync(target);
    const encrypted = file.endsWith('.nxb');
    if (encrypted && !available()) throw new Error('Secure profile backup storage is unavailable');
    const profile = parseProfile(encrypted ? unseal(bytes, safeStorage, MAGIC) : bytes.toString('utf8'));
    delete profile.googleAccount;
    return profile;
  }

  function write(file, profile) {
    if (!available()) throw new Error('Secure profile backup storage is unavailable');
    fs.mkdirSync(dir, { mode: 0o700, recursive: true });
    const text = JSON.stringify({ ...profile, googleAccount: undefined });
    writeAtomic(path.join(dir, file), seal(text, safeStorage, MAGIC));
  }

  function migrateLegacy(onError) {
    const canEncrypt = available();
    for (const entry of list()) {
      if (entry.encrypted) continue;
      try {
        if (!canEncrypt) {
          const file = path.join(dir, entry.file);
          const profile = parseProfile(fs.readFileSync(file, 'utf8'));
          if (Object.hasOwn(profile, 'googleAccount')) {
            delete profile.googleAccount;
            writeAtomic(file, JSON.stringify(profile));
            fs.utimesSync(file, new Date(entry.time), new Date(entry.time));
          }
          continue;
        }
        const profile = read(entry.file);
        const stem = entry.file.slice(0, -5);
        let target = stem + '.nxb';
        let suffix = 0;
        while (fs.existsSync(path.join(dir, target))) {
          let matches = false;
          try { matches = JSON.stringify(read(target)) === JSON.stringify(profile); } catch { }
          if (matches) break;
          target = stem + '-legacy-' + (++suffix) + '.nxb';
        }
        const destination = path.join(dir, target);
        if (!fs.existsSync(destination)) {
          write(target, profile);
          fs.utimesSync(destination, new Date(entry.time), new Date(entry.time));
        }
        fs.unlinkSync(path.join(dir, entry.file));
      } catch (error) {
        onError(error);
      }
    }
  }

  function snapshot(profile, tag, date = new Date()) {
    if (!available()) throw new Error('Secure profile backup storage is unavailable');
    const [year, month, day] = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
    const stamp = [year, month, day].map(n => String(n).padStart(2, '0')).join('-');
    const file = 'data-' + stamp + (tag ? '-' + tag : '') + '.nxb';
    let reuse = false;
    if (!tag && fs.existsSync(path.join(dir, file))) {
      try { reuse = !!read(file); } catch { /* Replace unreadable daily backups. */ }
    }
    if (!reuse) write(file, profile);
    for (const old of list().filter(entry => entry.encrypted).slice(10)) fs.unlinkSync(path.join(dir, old.file));
    return file;
  }

  function recover() {
    const backups = list();
    if (!backups.length) return null;
    for (const { file, encrypted } of backups) {
      if (encrypted && !available()) throw new Error('Unlock your operating-system keyring to recover the profile');
      try { return read(file); } catch { }
    }
    throw new Error('No readable profile backup was found');
  }

  function purge() {
    for (const { file } of list()) fs.unlinkSync(path.join(dir, file));
  }

  return { available, list, read, migrateLegacy, snapshot, recover, purge };
}

module.exports = { createProfileBackups, parseProfile, writeAtomic };
