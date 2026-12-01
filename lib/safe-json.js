'use strict';

// Parses untrusted JSON (imported settings files) with size and shape limits
// and without prototype-related keys, so an imported object cannot reach
// inherited state when it is later merged (NX-08).

const PROTO_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const DEFAULT_LIMITS = { maxBytes: 2 * 1024 * 1024, maxDepth: 32, maxNodes: 100000, maxArray: 20000 };

function checkShape(value, limits) {
  let nodes = 0;
  const walk = (v, depth) => {
    if (++nodes > limits.maxNodes) throw new Error('Too many entries');
    if (!v || typeof v !== 'object') return;
    if (depth > limits.maxDepth) throw new Error('Nested too deeply');
    if (Array.isArray(v)) {
      if (v.length > limits.maxArray) throw new Error('A list is too long');
      for (const x of v) walk(x, depth + 1);
    } else for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  walk(value, 0);
}

function parseUntrustedJson(text, options = {}) {
  const limits = { ...DEFAULT_LIMITS, ...options };
  const str = Buffer.isBuffer(text) ? text.toString('utf8') : String(text);
  if (Buffer.byteLength(str, 'utf8') > limits.maxBytes) throw new Error('File is too large');
  const value = JSON.parse(str, (key, v) => (PROTO_KEYS.has(key) ? undefined : v));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object');
  checkShape(value, limits);
  return value;
}

module.exports = { parseUntrustedJson, PROTO_KEYS, DEFAULT_LIMITS };
