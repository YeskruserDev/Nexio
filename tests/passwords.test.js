'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createVault } = require('../lib/passwords');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-vault-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'vault.bin');
  const key = crypto.randomBytes(32);
  const safeStorage = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString(value) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const payload = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), payload]);
    },
    decryptString(data) {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
      decipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
    }
  };
  return { file, safeStorage, open: () => createVault({ file, safeStorage }) };
}

const origin = 'https://login.example';
const password = 'fixture-password-74';

test('reads the old format and keeps the vault and recovery copy encrypted', t => {
  const { file, safeStorage, open } = fixture(t);
  const entry = { id: '1111111111111111', origin, username: 'test', password };
  fs.writeFileSync(file, safeStorage.encryptString(JSON.stringify({ items: [entry] })));
  const vault = open();
  assert.equal(vault.get(entry.id).password, password);
  vault.upsert(origin, 'another', 'new password');
  assert.equal(fs.readFileSync(file).subarray(0, 9).toString(), 'NXVAULT2\0');
  assert.equal(open().get(entry.id).password, password);
  const backup = fs.readFileSync(file + '.bak');
  assert.equal(backup.includes(password), false);
  assert.equal(fs.readFileSync(file).includes(password), false);

  fs.writeFileSync(file, 'damaged');
  const recovered = open();
  assert.equal(recovered.get(entry.id).password, password);
  recovered.upsert(origin, 'another', 'recovered password');
  assert.deepEqual(fs.readFileSync(file + '.bak'), backup);
  assert.equal(open().forOrigin(origin).length, 2);
});

test('rejects a changed authenticated payload without overwriting it', t => {
  const { file, open } = fixture(t);
  const vault = open();
  const { id } = vault.upsert(origin, 'account', password);
  const damaged = fs.readFileSync(file);
  damaged[damaged.length - 1] ^= 1;
  fs.writeFileSync(file, damaged);
  const reopened = open();
  assert.throws(() => reopened.get(id), /storage is unavailable/);
  assert.equal(reopened.broken, true);
  assert.deepEqual(fs.readFileSync(file), damaged);
});

test('PIN guards reads and writes after restarting', t => {
  const { open } = fixture(t);
  const vault = open();
  const { id } = vault.upsert(origin, '', password);
  vault.setPin('1234');
  const locked = open();
  for (const operation of [
    () => locked.list(), () => locked.get(id), () => locked.remove(id),
    () => locked.forOrigin(origin), () => locked.isNever(origin), () => locked.exportCsv(),
    () => locked.importCsv('url,username,password\n'), () => locked.setPin('')
  ]) {
    assert.throws(operation, /Unlock the password vault/);
  }
  assert.equal(locked.unlock('0000').error, 'Wrong PIN');
  assert.equal(locked.unlock('1234').ok, true);
  assert.equal(locked.get(id).password, password);
  locked.lock();
  assert.throws(() => locked.get(id), /Unlock the password vault/);
});

test('a live vault backs up its last ciphertext if the file on disk changes', t => {
  const { file, open } = fixture(t);
  const vault = open();
  const { id } = vault.upsert(origin, '', password);
  const original = fs.readFileSync(file);

  fs.writeFileSync(file, JSON.stringify({ password }));
  vault.edit(id, { password: 'updated fixture password' });
  assert.deepEqual(fs.readFileSync(file + '.bak'), original);

  fs.writeFileSync(file, 'damaged');
  assert.equal(open().get(id).password, password);
});

test('recovery uses the current PIN after adding, changing or removing it', t => {
  const { file, open } = fixture(t);
  const vault = open();
  const { id } = vault.upsert(origin, '', password);
  vault.setPin('1234');
  fs.writeFileSync(file, 'damaged');

  const recovered = open();
  assert.throws(() => recovered.get(id), /Unlock the password vault/);
  assert.equal(recovered.unlock('1234').ok, true);
  recovered.setPin('5678');
  fs.writeFileSync(file, 'damaged');

  const changed = open();
  assert.equal(changed.unlock('1234').error, 'Wrong PIN');
  assert.equal(changed.unlock('5678').ok, true);
  changed.setPin('');
  fs.writeFileSync(file, 'damaged');
  assert.equal(open().get(id).password, password);
});

test('a failed backup refresh cannot restore the old PIN policy', t => {
  const { file, open } = fixture(t);
  const vault = open();
  const { id } = vault.upsert(origin, '', password);
  vault.upsert(origin, 'second', password);
  assert.equal(fs.existsSync(file + '.bak'), true);
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === file + '.bak') throw new Error('could not install backup');
    return rename(from, to);
  });

  vault.setPin('1234');
  assert.equal(fs.existsSync(file + '.bak'), false);
  const reopened = open();
  assert.throws(() => reopened.get(id), /Unlock the password vault/);
  assert.equal(reopened.unlock('1234').ok, true);
  assert.equal(reopened.get(id).password, password);
});

test('failed writes roll back and unavailable encryption disables access', t => {
  const { file, safeStorage, open } = fixture(t);
  const vault = open();
  const { id } = vault.upsert(origin, '', password);
  const original = fs.readFileSync(file);
  safeStorage.encryptString = () => { throw new Error('write failed'); };
  assert.throws(() => vault.edit(id, { password: 'lost change' }), /write failed/);
  assert.equal(vault.get(id).password, password);
  assert.deepEqual(fs.readFileSync(file), original);

  safeStorage.isEncryptionAvailable = () => false;
  assert.throws(() => vault.get(id), /storage is unavailable/);
  if (process.platform === 'linux') {
    safeStorage.isEncryptionAvailable = () => true;
    safeStorage.getSelectedStorageBackend = () => 'basic_text';
    assert.equal(vault.available(), false);
    assert.throws(() => vault.upsert(origin, '', password), /storage is unavailable/);
  }
});
