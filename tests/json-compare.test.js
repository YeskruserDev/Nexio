'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { jsonCompareSelect, jsonCompareCopyPaths, jsonCompareSideStatus } = require('../src/json-compare');

const change = (kind, path) => ({ id: 0, kind, path });
const model = (changes, extra = {}) => {
  const counts = { added: 0, removed: 0, changed: 0, moved: 0, literal: 0 };
  for (const item of changes) counts[item.kind]++;
  return { ok: true, identical: !changes.length, changes, counts, truncated: false, warnings: [], ...extra };
};

test('shows an idle panel until both sides compare, and an invalid one when a side fails', () => {
  assert.equal(jsonCompareSelect(null).state, 'idle');
  const invalid = jsonCompareSelect({ ok: false, errors: { left: { message: 'x', line: 1, column: 1 } } });
  assert.deepEqual([invalid.state, invalid.visible, invalid.hiddenCount], ['invalid', [], 0]);
});

test('reports identical documents', () => {
  assert.equal(jsonCompareSelect(model([])).state, 'identical');
});

test('filters by kind and falls back to everything for an empty or unknown kind', () => {
  const sample = model([change('added', '$.a'), change('changed', '$.b'), change('changed', '$.c')]);
  assert.deepEqual(jsonCompareSelect(sample, 'changed').filtered.map(item => item.path), ['$.b', '$.c']);
  assert.equal(jsonCompareSelect(sample, 'moved').filter, 'all');
  assert.equal(jsonCompareSelect(sample, 'constructor').filter, 'all');
  assert.equal(jsonCompareSelect(sample, 'moved').filtered.length, 3);
});

test('ignores a filter whose rows were cut off by the engine cap', () => {
  const capped = model([change('added', '$.a'), change('changed', '$.b')], { truncated: true });
  capped.counts.moved = 40; // counted past the cap but never listed
  assert.equal(jsonCompareSelect(capped, 'moved').filter, 'all');
  assert.equal(jsonCompareSelect(capped, 'moved').filtered.length, 2);
});

test('pages the visible rows and counts the hidden ones', () => {
  const many = model(Array.from({ length: 450 }, (_, index) => change('changed', `$[${index}]`)));
  const first = jsonCompareSelect(many, 'all', 200);
  assert.deepEqual([first.visible.length, first.hiddenCount], [200, 250]);
  const all = jsonCompareSelect(many, 'all', 600);
  assert.deepEqual([all.visible.length, all.hiddenCount], [450, 0]);
});

test('copies each filtered path once, in order, without any payload text', () => {
  const sample = model([
    { ...change('changed', '$.price'), left: { type: 'number', text: '9' }, right: { type: 'number', text: '12' } },
    change('moved', '$.items[1]'),
    change('removed', '$.price')
  ]);
  assert.deepEqual(jsonCompareCopyPaths(jsonCompareSelect(sample)), ['$.price', '$.items[1]']);
  assert.deepEqual(jsonCompareCopyPaths(jsonCompareSelect(sample, 'moved')), ['$.items[1]']);
});

test('describes each editor: empty, sized, near the limit, or failed', () => {
  assert.deepEqual(jsonCompareSideStatus('', undefined), { state: 'empty', text: 'Paste JSON' });
  assert.deepEqual(jsonCompareSideStatus('{}', undefined), { state: 'ok', text: '2 characters' });
  assert.equal(jsonCompareSideStatus('x'.repeat(500_000), undefined).state, 'warn');
  assert.deepEqual(jsonCompareSideStatus('{', { line: 2, column: 7, message: 'Unexpected end of input' }),
    { state: 'error', text: 'Line 2, column 7: Unexpected end of input' });
});
