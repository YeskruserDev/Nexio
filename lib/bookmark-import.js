'use strict';

const isWebBookmark = url => typeof url === 'string' && /^https?:\/\//i.test(url);

function readChromiumBookmarks(data) {
  const entries = [];
  function walk(node, folderPath, depth) {
    if (!node || depth > 50) return;
    if (node.type === 'url' && isWebBookmark(node.url)) entries.push({ title: node.name || node.url, url: node.url, folderPath });
    if (node.type === 'folder' && Array.isArray(node.children)) {
      const next = node.name ? [...folderPath, node.name] : folderPath;
      for (const child of node.children) walk(child, next, depth + 1);
    }
  }
  for (const root of Object.values(data?.roots || {})) walk(root, [], 0);
  return entries;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decodeBookmarkText(value) {
  return value.replace(/<[^>]+>/g, '').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, code) => {
    code = code.toLowerCase();
    if (!code.startsWith('#')) return ENTITIES[code];
    const number = code.startsWith('#x') ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : entity;
  }).trim();
}

function readBookmarkHtml(html) {
  const tokens = /<h3\b[^>]*>([\s\S]*?)<\/h3\s*>|<(\/?)dl\b[^>]*>|<a\b[^>]*\shref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a\s*>/gi;
  const entries = [];
  const folderStack = [];
  let pending = '';
  for (const [, heading, closing, doubleQuoted, singleQuoted, title] of html.matchAll(tokens)) {
    if (heading !== undefined) { pending = decodeBookmarkText(heading); continue; }
    if (closing !== undefined) {
      if (closing) folderStack.pop(); else folderStack.push(pending);
    } else {
      const url = decodeBookmarkText(doubleQuoted ?? singleQuoted);
      if (isWebBookmark(url)) entries.push({ url, title: decodeBookmarkText(title) || url, folderPath: folderStack.filter(Boolean).slice(0, 50) });
    }
    pending = '';
  }
  return entries;
}

module.exports = { isWebBookmark, readChromiumBookmarks, readBookmarkHtml };
