'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { readBookmarkHtml, readChromiumBookmarks } = require('../lib/bookmark-import');

test('reads nested and sibling folders in a bookmarks HTML file', () => {
  const html = `<DL><p>
    <DT><H3>Research &amp; design</H3>
    <DL><p>
      <DT><H3>Rendering</H3>
      <DL><p><DT><A HREF="https://example.test/?x=1&amp;y=2">Caf&#233;</A></DL>
      <DT><A HREF='http://example.test/notes'>Notes</A>
    </DL>
    <DT><A HREF="https://example.test/root">Root</A>
  </DL>`;
  assert.deepEqual(readBookmarkHtml(html), [
    { url: 'https://example.test/?x=1&y=2', title: 'Café', folderPath: ['Research & design', 'Rendering'] },
    { url: 'http://example.test/notes', title: 'Notes', folderPath: ['Research & design'] },
    { url: 'https://example.test/root', title: 'Root', folderPath: [] }
  ]);
});

test('keeps Chromium folder paths and filters unsupported URLs', () => {
  const safe = { type: 'url', name: 'Design docs', url: 'https://example.test/docs' };
  const unsupported = { type: 'url', name: 'Internal page', url: 'chrome://bookmarks' };
  const folder = { type: 'folder', name: 'Design', children: [safe, unsupported] };
  const bar = { type: 'folder', name: 'Bookmarks Bar', children: [folder] };
  assert.deepEqual(readChromiumBookmarks({ roots: { bookmark_bar: bar } }), [
    { url: safe.url, title: safe.name, folderPath: ['Bookmarks Bar', 'Design'] }
  ]);
});
