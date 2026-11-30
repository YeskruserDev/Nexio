'use strict';
// Worker thread for lib/adblock-parse.js: parse the filter lists off Electron's main thread.
const { parentPort, workerData } = require('node:worker_threads');
const { parseHere } = require('./adblock-parse');

const bytes = parseHere(workerData.lists, workerData.resources);
// hand the buffer over instead of copying it, when it isn't a view into a bigger one
const own = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength;
parentPort.postMessage({ bytes }, own ? [bytes.buffer] : []);
