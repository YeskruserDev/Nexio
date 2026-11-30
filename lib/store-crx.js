'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Chromium pins this SHA-256 digest for the production Chrome Web Store signer.
const STORE_PUBLISHER = '61f7f2a6bfcf74cd0bc1fe2497cc9b04254c658f79f2145392867ea8366367cf';
const SIGNATURE_PREFIX = Buffer.from('CRX3 SignedData\0', 'ascii');
const MAX_PACKAGE = 48 * 1024 * 1024;
const MAX_EXPANDED = 96 * 1024 * 1024;
const MAX_ENTRIES = 16000;
const validId = value => typeof value === 'string' && /^[a-p]{32}$/.test(value);
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest();
const idOf = bytes => bytes.toString('hex').replace(/[0-9a-f]/g, hex => String.fromCharCode(97 + parseInt(hex, 16)));

function fields(bytes) {
  let offset = 0;
  const result = [];
  function number() {
    let value = 0;
    for (let i = 0; i < 5 && offset < bytes.length; i++) {
      const next = bytes[offset++];
      value += (next & 0x7f) * 2 ** (i * 7);
      if (!(next & 0x80) && value <= 0xffffffff) return value;
    }
    throw new Error('Invalid CRX3 field');
  }

  while (offset < bytes.length) {
    const tag = number();
    const field = Math.floor(tag / 8);
    if (!field || result.length >= 128) throw new Error('Invalid CRX3 header');
    const wire = tag % 8;
    if (wire === 0) {
      number();
      continue;
    }
    const length = wire === 2 ? number() : wire === 1 ? 8 : wire === 5 ? 4 : -1;
    if (length < 0 || length > bytes.length - offset) throw new Error('Invalid CRX3 field size');
    if (wire === 2) result.push([field, bytes.subarray(offset, offset + length)]);
    offset += length;
  }
  return result;
}

function single(message, field) {
  const values = message.filter(([key]) => key === field);
  if (values.length !== 1) throw new Error('Invalid CRX3 signed data');
  return values[0][1];
}

function verifyCrx3(pkg, id, publisher = STORE_PUBLISHER) {
  if (!Buffer.isBuffer(pkg) || !validId(id) || pkg.length <= 12 || pkg.length > MAX_PACKAGE ||
      pkg.toString('ascii', 0, 4) !== 'Cr24' || pkg.readUInt32LE(4) !== 3) {
    throw new Error('Use a signed Chrome Web Store CRX3 package');
  }
  const end = 12 + pkg.readUInt32LE(8);
  if (end <= 12 || end > 1024 * 1024 || end >= pkg.length) throw new Error('Invalid CRX3 header size');
  const header = fields(pkg.subarray(12, end));
  const signed = single(header, 10000);
  const declaredId = single(fields(signed), 1);
  if (declaredId.length !== 16 || idOf(declaredId) !== id) throw new Error('The package ID does not match the requested extension');

  const zip = pkg.subarray(end);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(signed.length);
  const proofs = header.filter(([key]) => key === 2 || key === 3);
  if (proofs.length > 8) throw new Error('Too many CRX3 signatures');
  let developerKey;
  let publisherProof = false;
  for (const [algorithm, value] of proofs) {
    const data = fields(value);
    const spki = single(data, 1);
    const signature = single(data, 2);
    const key = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
    if ((algorithm === 2 && key.asymmetricKeyType !== 'rsa') ||
        (algorithm === 3 && (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails.namedCurve !== 'prime256v1'))) {
      throw new Error('Unexpected CRX3 signature key');
    }

    const check = crypto.createVerify('sha256');
    for (const bytes of [SIGNATURE_PREFIX, length, signed, zip]) check.update(bytes);
    if (!check.verify(key, signature)) throw new Error('Invalid CRX3 signature');

    const digest = sha256(spki);
    if (digest.subarray(0, 16).equals(declaredId)) developerKey = spki;
    if (digest.toString('hex') === publisher) publisherProof = true;
  }
  if (!developerKey || !publisherProof) throw new Error('Missing Chrome Web Store or developer proof');
  return { zip, developerKey };
}

function archiveEntries(zip) {
  const end = zip.lastIndexOf(Buffer.from('504b0506', 'hex'));
  if (end < 0 || end + 22 > zip.length || end + 22 + zip.readUInt16LE(end + 20) !== zip.length ||
      zip.readUInt32LE(end + 4) !== 0 || zip.readUInt16LE(end + 8) !== zip.readUInt16LE(end + 10) ||
      zip.readUInt16LE(end + 10) > MAX_ENTRIES) throw new Error('Invalid or oversized extension archive');
  const AdmZip = require('adm-zip');
  const entries = new AdmZip(zip).getEntries();
  if (entries.length !== zip.readUInt16LE(end + 10)) throw new Error('Invalid extension archive count');

  const seen = new Set();
  const paths = new Map();
  let expanded = 0;
  return entries.map(entry => {
    const filename = entry.entryName.replace(/\/$/, '');
    const parts = filename.split('/');
    const mode = (entry.attr >>> 16) & 0o170000;
    if (filename.length > 1024 || parts.length > 32 || parts.some(part => !part || part === '.' || part === '..' || part !== part.normalize('NFC') ||
        /[<>:"\\|?*\x00-\x1f]|[. ]$/.test(part) || /^(con|prn|aux|nul|com[1-9Â¹Â²Â³]|lpt[1-9Â¹Â²Â³])(?:\.|$)/i.test(part)) ||
        (mode && mode !== (entry.isDirectory ? 0o040000 : 0o100000)) || (entry.attr & 0x400) ||
        (entry.header.flags & 1)) throw new Error('Unsafe path or file type in extension archive');
    const key = filename.toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate extension archive entry');
    seen.add(key);
    for (let i = 0; i < parts.length; i++) {
      const name = parts.slice(0, i + 1).join('/');
      const key = name.toLowerCase();
      const directory = i < parts.length - 1 || entry.isDirectory;
      const previous = paths.get(key);
      if (previous && (previous.name !== name || previous.directory !== directory)) throw new Error('Conflicting extension archive paths');
      paths.set(key, { name, directory });
    }
    expanded += entry.header.size;
    if (entry.header.size > MAX_PACKAGE || expanded > MAX_EXPANDED) throw new Error('Extension archive expands beyond the limit');
    return { entry, filename, skip: parts[0].toLowerCase() === '_metadata' };
  });
}

function extractStoreExtension(verified, target) {
  for (const { entry, filename, skip } of archiveEntries(verified.zip)) {
    if (skip) continue;
    const output = path.join(target, filename);
    if (entry.isDirectory) fs.mkdirSync(output, { recursive: true, mode: 0o700 });
    else {
      fs.mkdirSync(path.dirname(output), { recursive: true, mode: 0o700 });
      const data = entry.getData();
      if (data.length !== entry.header.size) throw new Error('Invalid extension archive file size');
      fs.writeFileSync(output, data, { flag: 'wx', mode: 0o600 });
    }
  }

  const manifestFile = path.join(target, 'manifest.json');
  if (fs.statSync(manifestFile).size > 1024 * 1024) throw new Error('Extension manifest is too large');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  if (!manifest || Array.isArray(manifest) || typeof manifest.name !== 'string' || typeof manifest.version !== 'string') {
    throw new Error('Extension manifest is invalid');
  }
  if (manifest.key !== undefined && (typeof manifest.key !== 'string' || !Buffer.from(manifest.key, 'base64').equals(verified.developerKey))) {
    throw new Error('The extension manifest key does not match the verified package');
  }
  manifest.key = verified.developerKey.toString('base64');
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  return manifest;
}

module.exports = { MAX_PACKAGE, verifyCrx3, extractStoreExtension, validId };
