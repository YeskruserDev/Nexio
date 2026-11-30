'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { readReleaseKey } = require('../lib/release-verification');

async function embedUpdateKey() {
  const armoredKey = process.env.RELEASE_GPG_PUBLIC_KEY;
  const fingerprint = process.env.RELEASE_GPG_FINGERPRINT;
  await readReleaseKey(armoredKey, fingerprint);
  await fs.writeFile(path.join(__dirname, '../lib/update-public-key.json'),
    JSON.stringify({ armoredKey, fingerprint }) + '\n', { flag: 'wx' });
}

embedUpdateKey().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
