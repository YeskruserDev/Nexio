'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const executable = path.resolve(process.argv[2]);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-release-'));
try {
  for (const existing of [false, true]) {
    const shots = path.join(temp, 'shots-' + Number(existing));
    const profile = path.join(temp, 'profile');
    fs.mkdirSync(shots);
    // Exercise the same profile twice, including user data saved before the second launch.
    const step = [
      'startup',
      `(async () => {
        const expected = ${existing};
        const data = await api.storeGet();
        const marker = (data.bookmarks || []).some(b => b.url === 'https://example.test/');
        if (marker !== expected) throw new Error('unexpected profile state');
        if (!expected) api.storeSet('bookmarks', [{ url: 'https://example.test/', title: 'Release smoke' }]);
        console.log('NEXIO-RELEASE-SMOKE');
      })()`,
      500
    ];
    const result = spawnSync(executable, process.argv.slice(3), {
      env: {
        ...process.env,
        EMI_PROFILE: profile, EMI_SHOTS: shots, EMI_DEBUG: '1',
        EMI_STEPS: JSON.stringify([step])
      },
      encoding: 'utf8',
      timeout: 45000
    });
    if (result.error) {
      process.stderr.write(result.stdout || '');
      process.stderr.write(result.stderr || '');
    }
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /NEXIO-RELEASE-SMOKE/);
    assert.doesNotMatch(result.stdout, /step error/);
    assert.ok(fs.statSync(path.join(shots, 'startup.png')).size > 0);
  }
  console.log('Nexio started with a clean and an existing profile');
} finally {
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
