'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');

const OPENABLE = /\.(html?|xhtml|pdf|svg|png|jpe?g|gif|webp|txt|json|xml|mp4|webm|mp3)$/i;

function urlsFromArgv(argv, cwd = process.cwd()) {
  const urls = [];
  for (const arg of argv) {
    if (!arg || arg.startsWith('-')) continue;
    try {
      if (/^https?:\/\//i.test(arg)) {
        const url = new URL(arg);
        if (!url.username && !url.password) urls.push(url.href);
        continue;
      }
      const fileUrl = /^file:/i.test(arg) ? new URL(arg) : null;
      if (fileUrl?.hostname) continue;
      const file = fileUrl ? fileURLToPath(fileUrl) : path.resolve(cwd, arg);
      if (OPENABLE.test(file) && fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        urls.push(pathToFileURL(file).href);
      }
    } catch {}
  }
  return urls;
}

module.exports = { urlsFromArgv };
