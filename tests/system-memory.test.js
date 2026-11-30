'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parseMeminfo, systemMemory, isLow, memoryStatus } = require('../lib/system-memory');

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const meminfo = (lines) => lines.map(([k, v]) => `${k}:${' '.repeat(16 - k.length)}${v} kB`).join('\n') + '\n';

test('reads MemAvailable, not MemFree, on Linux', () => {
  const text = meminfo([['MemTotal', 16_000_000], ['MemFree', 300_000], ['MemAvailable', 9_000_000], ['Buffers', 100_000], ['Cached', 8_000_000]]);
  assert.deepEqual(parseMeminfo(text), { total: 16_000_000 * 1024, available: 9_000_000 * 1024 });
});

test('estimates available memory on kernels without MemAvailable', () => {
  const text = meminfo([['MemTotal', 4_000_000], ['MemFree', 500_000], ['Buffers', 100_000], ['Cached', 1_000_000]]);
  assert.equal(parseMeminfo(text).available, 1_600_000 * 1024);
});

test('rejects text that is not meminfo', () => {
  assert.equal(parseMeminfo('nothing here'), null);
});

test('falls back to os on Linux when /proc is unreadable', () => {
  const m = systemMemory({ platform: 'linux', readMeminfo: () => { throw new Error('EACCES'); } });
  assert.ok(m.total > 0 && m.available >= 0);
});

test('uses the OS numbers on Windows', () => {
  const m = systemMemory({ platform: 'win32', readMeminfo: () => { throw new Error('should not read /proc'); } });
  assert.ok(m.total > 0 && m.available >= 0);
});

test('low memory threshold scales with the machine', () => {
  // 16 GB machine: the floor caps at 1.5 GB
  assert.equal(isLow({ total: 16 * GB, available: 2 * GB }), false);
  assert.equal(isLow({ total: 16 * GB, available: 1 * GB }), true);
  // 8 GB machine: 10% = ~820 MB
  assert.equal(isLow({ total: 8 * GB, available: 900 * MB }), false);
  assert.equal(isLow({ total: 8 * GB, available: 700 * MB }), true);
  // 2 GB machine: at least 400 MB
  assert.equal(isLow({ total: 2 * GB, available: 380 * MB }), true);
  assert.equal(isLow({ total: 2 * GB, available: 450 * MB }), false);
});

test('reports whole megabytes', () => {
  const text = meminfo([['MemTotal', 8_388_608], ['MemAvailable', 512_000]]);
  assert.deepEqual(memoryStatus({ platform: 'linux', readMeminfo: () => text }), { totalMB: 8192, availableMB: 500, low: true });
});
