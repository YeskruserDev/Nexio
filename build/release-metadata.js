'use strict';
// made by kaffein your local tech furry dude

const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { writeFile } = require('node:fs/promises');
const path = require('node:path');

async function writeReleaseMetadata(directory, version, tag) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) || tag !== 'v' + version) {
    throw new Error('The release tag must match the stable version in package.json');
  }

  const packages = [
    ['windows-nsis-x64', 'Nexio-Setup.exe'],
    ['linux-appimage-x64', `Nexio-${version}.AppImage`],
    ['linux-tar-x64', `Nexio-${version}.tar.gz`]
  ];
  const assets = {};
  for (const [target, name] of packages) {
    const stream = createReadStream(path.join(directory, name));
    const hash = createHash('sha256');
    for await (const chunk of stream) hash.update(chunk);
    if (stream.bytesRead === 0) throw new Error('Empty release artifact: ' + name);
    assets[target] = { name, size: stream.bytesRead, sha256: hash.digest('hex') };
  }

  const manifest = { schema: 1, version, assets };
  const sums = Object.values(assets).map(({ name, sha256 }) => sha256 + '  ' + name).join('\n');
  await writeFile(path.join(directory, 'update-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  await writeFile(path.join(directory, 'SHA256SUMS'), sums + '\n');
}

if (require.main === module) {
  const { version } = require('../package.json');
  writeReleaseMetadata(process.cwd(), version, process.argv[2]).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { writeReleaseMetadata };
