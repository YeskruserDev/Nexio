'use strict';

// The live-wallpaper loop in src/fx.js, run in Node against a fake clock and a stub DOM:
// it must draw at once, wait for startup to settle, and step down when frames are slow.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'src', 'fx.js'), 'utf8');

function world({ splash = true, idleCallback = true } = {}) {
  let now = 0, rafQueue = [], idleQueue = [];
  const canvas = {
    width: 0, height: 0, clientWidth: 800, clientHeight: 500, isConnected: true,
    parentElement: { addEventListener() { } },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    getContext() { return { setTransform() { }, canvas }; }
  };
  const doc = {
    hidden: false,
    splash,
    getElementById(id) { return id === 'splash' && this.splash ? {} : null; },
    body: { classList: { contains: () => false } }
  };
  const ctx = {
    document: doc, devicePixelRatio: 1, Math, Object, Array, Promise, console,
    performance: { now: () => now },
    requestAnimationFrame: f => { rafQueue.push(f); return rafQueue.length; },
    cancelAnimationFrame: () => { },
    ResizeObserver: class { observe() { } disconnect() { } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    setTimeout: (f, ms) => idleQueue.push({ f, at: now + ms })
  };
  if (idleCallback) ctx.requestIdleCallback = f => idleQueue.push({ f, at: now + 50 });
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SOURCE + '\nthis.FX = FX;', ctx);
  return {
    FX: ctx.FX, canvas, doc,
    advance(ms, step = 16) { // run animation frames for ms of wall time
      for (let end = now + ms; now < end;) {
        now += step;
        for (const q of idleQueue.filter(q => q.at <= now)) { idleQueue.splice(idleQueue.indexOf(q), 1); q.f(); }
        const fns = rafQueue; rafQueue = [];
        for (const f of fns) f(now);
      }
    },
    spend(ms) { now += ms; } // a scene "taking" ms of CPU
  };
}

test('draws one frame at once, then waits for the intro to go and things to calm down', () => {
  const w = world();
  const frames = [];
  w.FX.register('scene', (st, g, wd, ht, t) => frames.push(t));
  w.FX.startLive(w.canvas, 'scene');
  w.advance(2000);
  assert.equal(frames.length, 1, 'only the first frame while the intro is on screen');
  w.doc.splash = false;
  w.advance(800);
  assert.equal(frames.length, 1, 'still waiting for the quiet second after the intro');
  w.advance(2000);
  assert.ok(frames.length > 30, `animates afterwards (${frames.length} frames)`);
});

test('without requestIdleCallback it still starts', () => {
  const w = world({ splash: false, idleCallback: false });
  const frames = [];
  w.FX.register('scene', () => frames.push(1));
  w.FX.startLive(w.canvas, 'scene');
  w.advance(3000);
  assert.ok(frames.length > 30);
});

test('a fast scene stays at full resolution and 30 fps', () => {
  const w = world({ splash: false });
  const frames = [];
  w.FX.register('scene', (st, g, wd, ht, t) => frames.push([t, w.canvas.width]));
  w.FX.startLive(w.canvas, 'scene');
  w.advance(10000);
  const tail = frames.slice(-30);
  assert.ok(tail.every(([, width]) => width === 800));
  const gap = (tail[tail.length - 1][0] - tail[0][0]) / (tail.length - 1);
  assert.ok(gap < 40, `about 30 fps, got a frame every ${gap.toFixed(1)} ms`);
});

test('a slow scene drops to half resolution, then to 15 fps', () => {
  const w = world({ splash: false });
  const frames = [];
  w.FX.register('scene', (st, g, wd, ht, t) => { frames.push([t, w.canvas.width]); w.spend(12); });
  w.FX.startLive(w.canvas, 'scene');
  w.advance(20000);
  const widths = new Set(frames.map(f => f[1]));
  assert.ok(widths.has(800) && widths.has(400), `went through full and half resolution: ${[...widths]}`);
  const tail = frames.slice(-20);
  const gap = (tail[tail.length - 1][0] - tail[0][0]) / (tail.length - 1);
  assert.equal(tail[tail.length - 1][1], 400);
  assert.ok(gap >= 60, `about 15 fps at the end, got a frame every ${gap.toFixed(1)} ms`);
});
