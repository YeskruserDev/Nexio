'use strict';

// Turning uBlock Origin's filter lists into an engine takes 0.7 s or more of solid CPU (about
// 5 MB of text). Done on Electron's main thread, that freezes window input, IPC and every
// network request for the whole time, so it runs on a worker thread and only the result
// (a serialized engine, ~6 MB) comes back. Loading that takes ~16 ms.

const path = require('node:path');

const PARSE_OPTIONS = { loadPreprocessors: true }; // same as FiltersEngine.fromLists() is called with

// The work itself: lists + resources in, serialized engine out. Same steps as FiltersEngine.fromLists().
function parseHere(lists, resources) {
  const { FiltersEngine } = require('@ghostery/adblocker');
  const engine = FiltersEngine.parse(lists.join('\n'), PARSE_OPTIONS);
  if (resources !== undefined) engine.updateResources(resources, '' + resources.length);
  return engine.serialize();
}

// Parse on a worker thread. If a worker can't start or dies (for example it can't read the
// app archive), parse here instead, which is what Nexio always did. Resolves { bytes, where }.
function parseLists(lists, resources, { worker = true, fallbackToMain = true, Worker = require('node:worker_threads').Worker } = {}) {
  const here = () => ({ bytes: parseHere(lists, resources), where: 'main' });
  if (!worker) return Promise.resolve().then(here);
  return new Promise((resolve, reject) => {
    let settled = false, w;
    const done = v => { if (!settled) { settled = true; resolve(v); } };
    const fallback = () => {
      if (settled) return;
      settled = true;
      if (!fallbackToMain) return reject(new Error('Filter parser worker failed'));
      try { resolve(here()); } catch (e) { reject(e); }
    };
    try {
      w = new Worker(path.join(__dirname, 'adblock-worker.js'), { workerData: { lists, resources } });
    } catch { return fallback(); }
    w.once('message', m => {
      if (m && m.bytes) done({ bytes: m.bytes, where: 'worker' });
      else fallback();
      w.terminate().catch(() => { });
    });
    w.once('error', fallback);
    w.once('exit', fallback); // no-op if a result already arrived
  });
}

module.exports = { parseHere, parseLists, PARSE_OPTIONS };
