'use strict';

const crypto = require('node:crypto');

function hasSecureStorage(safeStorage, platform = process.platform) {
  try {
    return safeStorage.isEncryptionAvailable() && (platform !== 'linux' ||
      ['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'].includes(safeStorage.getSelectedStorageBackend()));
  } catch {
    return false;
  }
}

function seal(text, safeStorage, magic) {
  const key = crypto.randomBytes(32);
  try {
    const wrapped = safeStorage.encryptString(key.toString('base64'));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(wrapped.length);
    const nonce = crypto.randomBytes(12);
    const header = Buffer.concat([magic, length, wrapped, nonce]);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(header);
    const payload = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return Buffer.concat([header, cipher.getAuthTag(), payload]);
  } finally {
    key.fill(0);
  }
}

function unseal(data, safeStorage, magic) {
  const wrappedStart = magic.length + 4;
  if (!data.subarray(0, magic.length).equals(magic) || data.length < wrappedStart + 12 + 16) {
    throw new Error('Invalid encrypted file');
  }
  const wrappedEnd = wrappedStart + data.readUInt32BE(magic.length);
  const headerEnd = wrappedEnd + 12;
  const payloadStart = headerEnd + 16;
  if (wrappedEnd <= wrappedStart || payloadStart >= data.length) throw new Error('Invalid encrypted file');
  const key = Buffer.from(safeStorage.decryptString(data.subarray(wrappedStart, wrappedEnd)), 'base64');
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(wrappedEnd, headerEnd));
    decipher.setAAD(data.subarray(0, headerEnd));
    decipher.setAuthTag(data.subarray(headerEnd, payloadStart));
    return Buffer.concat([decipher.update(data.subarray(payloadStart)), decipher.final()]).toString('utf8');
  } finally {
    key.fill(0);
  }
}

module.exports = { hasSecureStorage, seal, unseal };
