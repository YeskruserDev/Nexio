'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createProfileBackups } = require('../lib/profile-backups');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-backups-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const safeStorage = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString: text => Buffer.from(text),
    decryptString: bytes => bytes.toString()
  };
  return { dir, safeStorage, backups: createProfileBackups(dir, safeStorage) };
}

const first = new Date(2026, 10, 27);
const second = new Date(2026, 10, 28);

test('protects snapshot contents and recovers the latest readable backup', t => {
  const { dir, backups } = fixture(t);
  const stored = { history: [{ url: 'https://private-fixture.invalid/' }] };
  const older = backups.snapshot(stored, '', first);
  const newer = backups.snapshot({ history: [] }, '', second);
  const oldPath = path.join(dir, older);
  fs.utimesSync(oldPath, first, first);
  assert.equal(fs.readFileSync(oldPath).includes(Buffer.from(stored.history[0].url)), false);
  assert.deepEqual(backups.recover(), { history: [] });
  const newest = path.join(dir, newer);
  const damaged = fs.readFileSync(newest);
  damaged[damaged.length - 1] ^= 1;
  fs.writeFileSync(newest, damaged);
  assert.throws(() => backups.read(newer));
  assert.deepEqual(backups.recover(), stored);
  assert.deepEqual(fs.readFileSync(newest), damaged);
});

test('migrates legacy JSON after encryption and excludes legacy Google account metadata', t => {
  const { dir, backups } = fixture(t);
  const legacy = 'data-2026-11-27.json';
  fs.writeFileSync(path.join(dir, legacy), '{"googleAccount":{"token":"fixture"},"settings":{"theme":"xeno"}}');
  backups.migrateLegacy(error => { throw error; });
  assert.equal(fs.existsSync(path.join(dir, legacy)), false);
  assert.equal(backups.list()[0].encrypted, true);
  assert.deepEqual(backups.recover(), { settings: { theme: 'xeno' } });
});

test('keeps recovery data and refuses a cleartext snapshot when keys are unavailable', t => {
  const { dir, safeStorage, backups } = fixture(t);
  const legacy = path.join(dir, 'data-2026-11-26.json');
  fs.writeFileSync(legacy, '{"settings":{},"googleAccount":{"token":"old"}}');
  fs.utimesSync(legacy, first, first);
  const encrypted = backups.snapshot({ settings: { vpn: { enabled: true } } }, '', second);
  const protectedFile = path.join(dir, encrypted);
  const before = fs.readFileSync(protectedFile);
  safeStorage.isEncryptionAvailable = () => false;
  assert.throws(() => backups.snapshot({ settings: {} }, 'manual', first), /unavailable/);
  backups.migrateLegacy(error => { throw error; });
  assert.equal(JSON.parse(fs.readFileSync(legacy)).googleAccount, undefined);
  assert.throws(() => backups.recover(), /Unlock/);
  assert.deepEqual(fs.readFileSync(protectedFile), before);
  assert.equal(backups.list().length, 2);
});

test('failed migration retains the only copy and purge leaves unrelated files in place', t => {
  const { dir, safeStorage, backups } = fixture(t);
  const legacy = path.join(dir, 'data-2026-11-26.json');
  fs.writeFileSync(legacy, '{"settings":{}}');
  fs.writeFileSync(path.join(dir, 'keep.txt'), 'unrelated');
  safeStorage.encryptString = () => { throw new Error('fail'); };
  const errors = [];
  backups.migrateLegacy(error => errors.push(error));
  assert.equal(errors.length, 1);
  assert.equal(fs.existsSync(legacy), true);
  assert.throws(() => backups.read('../keep.txt'), /Invalid/);
  backups.purge();
  assert.deepEqual(fs.readdirSync(dir), ['keep.txt']);
});
