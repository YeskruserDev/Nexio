'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const { urlsFromArgv } = require('../lib/open-arguments');

test('opens desktop URLs and PDFs relative to the invoking process', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-open-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const pdf = 'A report #2.pdf';
  const expected = pathToFileURL(path.join(cwd, pdf)).href;
  fs.writeFileSync(path.join(cwd, pdf), '%PDF-1.4');
  fs.mkdirSync(path.join(cwd, 'folder.pdf'));
  assert.deepEqual(urlsFromArgv([pdf, expected, 'https://example.test/docs'], cwd), [
    expected, expected, 'https://example.test/docs'
  ]);
  assert.deepEqual(urlsFromArgv([
    'folder.pdf', 'file://example.test/remote.pdf', 'missing.pdf',
    'https://user:password@example.test/', '--remote-debugging-port=9222',
    'javascript:alert(1)', 'emi://settings'
  ], cwd), []);
});
