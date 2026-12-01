'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { timelinePages, compareTimelinePages, captureTabTimeline, timelineViewModel, timelineAgo } = require('../src/tab-time-machine');

test('records only distinct regular web pages', () => {
  const pages = timelinePages([
    { url: 'https://example.test', title: 'Example' },
    { url: 'https://example.test/' },
    { url: 'https://private.test/', incognito: true },
    { url: 'https://accounts.test/', google: true },
    { url: 'https://closing.test/', closing: true },
    { url: 'file:///local.pdf' },
    { url: 'https://user:password@credentials.test/' },
    { url: 'emi://settings', internal: 'settings' }
  ]);
  assert.deepEqual([...pages.values()], [{ url: 'https://example.test/', host: 'example.test', title: 'Example' }]);
});

test('keeps new and missing pages separate and updates titles without another checkpoint', () => {
  const frames = [];
  const firstUrl = 'https://first.test/';
  const secondUrl = 'https://second.test/';
  captureTabTimeline(frames, timelinePages([{ url: firstUrl }]), 1);
  captureTabTimeline(frames, timelinePages([{ url: firstUrl, title: 'First page' }]), 2);
  captureTabTimeline(frames, timelinePages([{ url: secondUrl }]), 3);
  assert.deepEqual(frames.map(frame => [frame.time, frame.added, frame.removed]), [[1, 1, 0], [3, 1, 1]]);
  assert.deepEqual(compareTimelinePages(frames[0].pages, frames[1].pages), {
    missing: [{ url: firstUrl, host: 'first.test', title: 'First page' }],
    added: [{ url: secondUrl, host: 'second.test', title: 'second.test' }]
  });
});

test('bounds the number of checkpoints', () => {
  const frames = [];
  for (let i = 0; i < 50; i++) captureTabTimeline(frames, timelinePages([{ url: `https://example.test/${i}` }]), i);
  assert.equal(frames.length, 48);
  assert.equal(frames[0].time, 2);
  assert.equal(frames.at(-1).time, 49);
});

test('shares unchanged page objects between checkpoints', () => {
  const frames = [];
  captureTabTimeline(frames, timelinePages([{ url: 'https://a.test/', title: 'A' }, { url: 'https://b.test/', title: 'B' }]), 1);
  captureTabTimeline(frames, timelinePages([{ url: 'https://a.test/', title: 'A' }, { url: 'https://c.test/', title: 'C' }]), 2);
  assert.equal(frames[1].pages.get('https://a.test/'), frames[0].pages.get('https://a.test/'));
});

test('formats how long ago a checkpoint happened', () => {
  assert.equal(timelineAgo(1000, 3000), 'just now');
  assert.equal(timelineAgo(0, 42_000), '42s ago');
  assert.equal(timelineAgo(0, 5 * 60_000), '5m ago');
  assert.equal(timelineAgo(0, 3 * 3_600_000), '3h ago');
  assert.equal(timelineAgo(5000, 0), 'just now');
});

test('describes the selected checkpoint against now, with reopenable pages first', () => {
  const frames = [];
  const open = (...names) => timelinePages(names.map(name => ({ url: `https://${name}.test/`, title: name.toUpperCase() })));
  captureTabTimeline(frames, open('a', 'b', 'c'), 1000);
  captureTabTimeline(frames, open('a', 'c', 'd'), 2000);
  const clock = time => `t${time}`;
  const model = timelineViewModel(frames, frames[0], 61_000, clock);
  assert.equal(model.isNow, false);
  assert.equal(model.clock, 't1000');
  assert.equal(model.ago, '1m ago');
  assert.equal(model.scrubbable, true);
  assert.deepEqual(model.missingUrls, ['https://b.test/']);
  assert.deepEqual(model.then.map(row => [row.host, row.state]), [['b.test', 'missing'], ['a.test', 'kept'], ['c.test', 'kept']]);
  assert.deepEqual(model.now.map(row => [row.host, row.state]), [['d.test', 'new'], ['a.test', 'kept'], ['c.test', 'kept']]);
  assert.deepEqual([model.pastCount, model.currentCount, model.missingCount, model.addedCount], [3, 3, 1, 1]);
  assert.deepEqual(model.checkpoints.map(point => [point.selected, point.clock, point.level]), [[true, 't1000', 1], [false, 'Now', 1]]);
  assert.equal(timelineViewModel(frames, frames[1], 61_000, clock).isNow, true);
});

test('handles an empty or single-checkpoint timeline', () => {
  const empty = timelineViewModel([], undefined, 0);
  assert.deepEqual([empty.scrubbable, empty.isNow, empty.then, empty.now, empty.checkpoints], [false, true, [], [], []]);
  const frames = [];
  captureTabTimeline(frames, timelinePages([{ url: 'https://a.test/' }]), 1);
  const single = timelineViewModel(frames, frames[0], 2);
  assert.deepEqual([single.scrubbable, single.missingUrls, single.last], [false, [], 0]);
});
