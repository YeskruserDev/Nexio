'use strict';

// How much RAM the computer has left, the same way on Windows and Linux.
//
// Linux: MemAvailable from /proc/meminfo. It counts page cache the kernel can drop, so a
// machine with a full cache isn't mistaken for one that's out of memory (os.freemem() and
// Electron's getSystemMemoryInfo().free both report the much smaller MemFree on some setups).
// Windows and others: os.freemem(), which on Windows is available physical memory (standby
// pages included).

const fs = require('node:fs');
const os = require('node:os');

const MB = 1024 * 1024;

function parseMeminfo(text) {
  const kb = key => {
    const m = String(text).match(new RegExp('^' + key + ':\\s+(\\d+)\\s*kB', 'm'));
    return m ? +m[1] * 1024 : null;
  };
  const total = kb('MemTotal');
  // kernels older than 3.14 have no MemAvailable; estimate it the old way
  const available = kb('MemAvailable') ?? (kb('MemFree') ?? 0) + (kb('Cached') ?? 0) + (kb('Buffers') ?? 0);
  return total ? { total, available } : null;
}

function systemMemory({ platform = process.platform, readMeminfo = () => fs.readFileSync('/proc/meminfo', 'utf8') } = {}) {
  if (platform === 'linux') {
    try {
      const m = parseMeminfo(readMeminfo());
      if (m) return m;
    } catch { }
  }
  return { total: os.totalmem(), available: os.freemem() };
}

// Low = less than 10% of RAM left, never counting more than 1.5 GB as "enough" on big
// machines and never asking for more than 400 MB on small ones.
function isLow({ total, available }) {
  const floor = Math.min(1536 * MB, Math.max(400 * MB, total * 0.10));
  return available < floor;
}

function memoryStatus(opts) {
  const m = systemMemory(opts);
  return { totalMB: Math.round(m.total / MB), availableMB: Math.round(m.available / MB), low: isLow(m) };
}

module.exports = { parseMeminfo, systemMemory, isLow, memoryStatus };
