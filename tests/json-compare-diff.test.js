'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const jsonDiff = require('../src/json-compare-diff');

const ARROW = '→';
const DASH = '—';

function run(left, right, options) {
  const result = jsonDiff.compare(left, right, options);
  assert.equal(result.ok, true, result.ok ? '' : JSON.stringify(result.errors));
  return result;
}

function brief(result) {
  return result.changes.map(change => `${change.kind} ${change.path}`);
}

function counts(added = 0, removed = 0, changed = 0, moved = 0, literal = 0) {
  return { added, removed, changed, moved, literal };
}

test('exposes only compare', () => {
  assert.deepEqual(Object.keys(jsonDiff), ['compare']);
});

test('identical documents, whatever the whitespace and key order', () => {
  const result = run('{"a":1,"b":[1,2,{"c":null}],"d":"x"}', ' {\n "d" : "x",\n "b":[1, 2, {"c": null}],\n "a":1 }\n');
  assert.equal(result.identical, true);
  assert.deepEqual(result.changes, []);
  assert.deepEqual(result.counts, counts());
  assert.equal(result.truncated, false);
  assert.deepEqual(result.warnings, []);
  assert.equal(run('42', '42').identical, true);
  assert.equal(run('[]', '[ ]').identical, true);
  assert.equal(run('"same"', '"same"').identical, true);
});

test('changed, added and removed fields get exact paths and values', () => {
  const result = run('{"name":"Ada","age":36,"gone":true}', '{"name":"Grace","age":36,"extra":[1,2]}');
  assert.equal(result.identical, false);
  assert.deepEqual(result.changes, [
    { id: 0, kind: 'changed', path: '$.name', left: { type: 'string', text: '"Ada"' }, right: { type: 'string', text: '"Grace"' } },
    { id: 1, kind: 'added', path: '$.extra', right: { type: 'array', text: '[2 items]' } },
    { id: 2, kind: 'removed', path: '$.gone', left: { type: 'boolean', text: 'true' } }
  ]);
  assert.deepEqual(result.counts, counts(1, 1, 1));
});

test('paths: identifier keys, quoted keys and array indexes', () => {
  const result = run(
    '{"first name":1,"a.b":1,"0":1,"":1,"headers":{"content-type":"a"},"items":[{"price":1},{"price":2},{"price":3}],"$x":{"_y1":1},"1a":1,"q\\"":1,"é":1}',
    '{"first name":2,"a.b":2,"0":2,"":2,"headers":{"content-type":"b"},"items":[{"price":1},{"price":2},{"price":4}],"$x":{"_y1":2},"1a":2,"q\\"":2,"é":2}'
  );
  assert.deepEqual(brief(result), [
    'changed $["first name"]',
    'changed $["a.b"]',
    'changed $["0"]',
    'changed $[""]',
    'changed $.headers["content-type"]',
    'changed $.items[2].price',
    'changed $.$x._y1',
    'changed $["1a"]',
    'changed $["q\\""]',
    'changed $["é"]'
  ]);
});

test('escaped keys match by their decoded name', () => {
  const result = run('{"\\u0061":1}', '{"a":2}');
  assert.deepEqual(brief(result), ['changed $.a']);
});

test('object key order is irrelevant, including for big objects', () => {
  const keys = Array.from({ length: 30 }, (_, i) => `k${i}`);
  const forward = '{' + keys.map((key, i) => `"${key}":${i}`).join(',') + '}';
  const backward = '{' + keys.slice().reverse().map(key => `"${key}":${key.slice(1)}`).join(',') + '}';
  assert.equal(run(forward, backward).identical, true);
  const edited = backward.replace('"k7":7', '"k7":70').replace('"k20":20,', '').replace('}', ',"k99":1}');
  const result = run(forward, edited);
  assert.deepEqual(brief(result), ['changed $.k7', 'added $.k99', 'removed $.k20']);
  assert.deepEqual(result.counts, counts(1, 1, 1));
});

test('removed members come after right-side members, in left order', () => {
  const result = run('{"a":1,"b":2,"c":3,"z":0}', '{"c":4,"a":1,"d":5}');
  assert.deepEqual(brief(result), ['changed $.c', 'added $.d', 'removed $.b', 'removed $.z']);
});

test('containers present on one side are one entry, children are not listed', () => {
  const result = run('{"a":{"x":1,"y":[1,2,3]}}', '{"b":{"x":1,"y":[1,2,3]}}');
  assert.deepEqual(result.changes, [
    { id: 0, kind: 'added', path: '$.b', right: { type: 'object', text: '{2 keys}' } },
    { id: 1, kind: 'removed', path: '$.a', left: { type: 'object', text: '{2 keys}' } }
  ]);
});

test('type changes are a single entry with a note and never recurse', () => {
  let result = run('{"a":1}', '{"a":"1"}');
  assert.deepEqual(result.changes, [
    { id: 0, kind: 'changed', path: '$.a', left: { type: 'number', text: '1' }, right: { type: 'string', text: '"1"' }, note: `type changed: number ${ARROW} string` }
  ]);
  result = run('{"a":[1,2]}', '{"a":{"0":1,"1":2}}');
  assert.equal(result.changes.length, 1);
  assert.equal(result.changes[0].note, `type changed: array ${ARROW} object`);
  assert.equal(run('{"a":null}', '{"a":{"b":1}}').changes[0].note, `type changed: null ${ARROW} object`);
  assert.equal(run('{"a":true}', '{"a":1}').changes[0].note, `type changed: boolean ${ARROW} number`);
  assert.equal(run('1', '[1]').changes[0].path, '$');
  const twice = run('[1,"a"]', '["a",1]');
  assert.deepEqual(twice.counts, counts(0, 0, 0, 1));
});

test('literal-only differences are quiet "literal" entries', () => {
  let result = run('{"a":1}', '{"a":1.0}');
  assert.deepEqual(result.changes, [
    { id: 0, kind: 'literal', path: '$.a', left: { type: 'number', text: '1' }, right: { type: 'number', text: '1.0' } }
  ]);
  assert.equal(result.identical, false);
  assert.deepEqual(result.counts, counts(0, 0, 0, 0, 1));
  result = run('[1e2]', '[100]');
  assert.deepEqual(brief(result), ['literal $[0]']);
  assert.equal(result.changes[0].left.text, '1e2');
  result = run('[1E2]', '[1e2]');
  assert.equal(result.changes[0].left.text, '1E2');
  for (const same of ['1', '1.0', '1e0', '10E-1', '0.1e1', '100e-2']) {
    const r = run('[1]', `[${same}]`);
    assert.equal(r.counts.changed, 0, same);
    assert.equal(r.counts.literal, same === '1' ? 0 : 1, same);
  }
  result = run('["\\u0041"]', '["A"]');
  assert.deepEqual(result.changes, [
    { id: 0, kind: 'literal', path: '$[0]', left: { type: 'string', text: '"\\u0041"' }, right: { type: 'string', text: '"A"' } }
  ]);
  assert.equal(run('["\\u0041"]', '["B"]').counts.changed, 1);
  assert.equal(run('"a\\/b"', '"a/b"').counts.literal, 1);
  assert.equal(run('"\\ud83d\\ude00"', '"\u{1f600}"').counts.literal, 1);
});

test('numbers compare by exact value', () => {
  assert.equal(run('12345678901234567890', '12345678901234567890').identical, true);
  const result = run('[12345678901234567890]', '[12345678901234567891]');
  assert.deepEqual(result.counts, counts(0, 0, 1));
  assert.equal(result.changes[0].left.text, '12345678901234567890');
  assert.equal(result.changes[0].right.text, '12345678901234567891');
  assert.deepEqual(run('[0.1]', '[0.10]').counts, counts(0, 0, 0, 0, 1));
  assert.deepEqual(run('[0.1]', '[0.2]').counts, counts(0, 0, 1));
  assert.deepEqual(run('[100]', '[1e2]').counts, counts(0, 0, 0, 0, 1));
  assert.deepEqual(run('[1]', '[10]').counts, counts(0, 0, 1));
  assert.deepEqual(run('[-1]', '[1]').counts, counts(0, 0, 1));
  assert.deepEqual(run('[0.001]', '[1e-3]').counts, counts(0, 0, 0, 0, 1));
  assert.deepEqual(run('[123456789012345678901234567890e-10]', '[12345678901234567890.1234567890]').counts, counts(0, 0, 0, 0, 1));
});

test('-0 equals 0 in value', () => {
  const result = run('[-0,0,-0.0,0e5]', '[0,0,0,0]');
  assert.deepEqual(brief(result), ['literal $[0]', 'literal $[2]', 'literal $[3]']);
  assert.deepEqual(result.counts, counts(0, 0, 0, 0, 3));
});

test('huge exponents are cheap and exact', () => {
  const started = Date.now();
  assert.deepEqual(run('[1e999999999]', '[1e999999998]').counts, counts(0, 0, 1));
  assert.deepEqual(run('[1e999999999]', '[10e999999998]').counts, counts(0, 0, 0, 0, 1));
  assert.deepEqual(run('[1e999999999]', '[0.1e1000000000]').counts, counts(0, 0, 0, 0, 1));
  assert.deepEqual(run('[1e-999999999]', '[1e999999999]').counts, counts(0, 0, 1));
  assert.deepEqual(run('[1e99999999999999999999999999]', '[10e99999999999999999999999998]').counts, counts(0, 0, 0, 0, 1));
  assert.deepEqual(run('[1e99999999999999999999999999]', '[1e99999999999999999999999998]').counts, counts(0, 0, 1));
  assert.deepEqual(run('[0e99999999999999999999999999]', '[0]').counts, counts(0, 0, 0, 0, 1));
  const absurd = '9'.repeat(5000);
  assert.deepEqual(run(`[1e${absurd}]`, `[1e${absurd}]`).counts, counts());
  assert.deepEqual(run(`[1e${absurd}]`, `[1e${absurd.slice(1)}]`).counts, counts(0, 0, 1));
  assert.ok(Date.now() - started < 500);
});

test('duplicate keys pair up by occurrence and warn', () => {
  const result = run('{"a":1,"a":2,"b":0}', '{"a":1,"a":3,"a":4,"b":0}');
  assert.deepEqual(result.changes, [
    { id: 0, kind: 'changed', path: '$.a#2', left: { type: 'number', text: '2' }, right: { type: 'number', text: '3' } },
    { id: 1, kind: 'added', path: '$.a#3', right: { type: 'number', text: '4' } }
  ]);
  assert.deepEqual(result.warnings, [
    { side: 'left', path: '$', message: 'Duplicate key "a" appears 2 times' },
    { side: 'right', path: '$', message: 'Duplicate key "a" appears 3 times' }
  ]);
  const removed = run('{"a":1,"a":2,"a":3}', '{"a":1}');
  assert.deepEqual(brief(removed), ['removed $.a#2', 'removed $.a#3']);
  assert.deepEqual(removed.warnings.map(w => w.side), ['left']);
  const swapped = run('{"a":1,"b":2,"a":3}', '{"a":3,"b":2,"a":1}');
  assert.deepEqual(brief(swapped), ['changed $.a', 'changed $.a#2']);
  assert.equal(run('{"a":1,"a":2}', '{"a":2,"a":1}').identical, false);
  assert.equal(run('{"a":1,"a":2}', '{"a":1,"a":2}').identical, true);
});

test('duplicate keys: paths of nested duplicates, big objects and array elements', () => {
  const text = '{"o":{"k":1,"k":2},"o":{"k":1,"k":2},"list":[{"x":1,"x":1}]}';
  const result = run(text, text.replace('"k":2},"list"', '"k":3},"list"'));
  assert.deepEqual(brief(result), ['changed $.o#2.k#2']);
  assert.deepEqual(result.warnings.map(w => `${w.side} ${w.path} ${w.message}`), [
    'left $ Duplicate key "o" appears 2 times',
    'left $.o Duplicate key "k" appears 2 times',
    'left $.o#2 Duplicate key "k" appears 2 times',
    'left $.list[0] Duplicate key "x" appears 2 times',
    'right $ Duplicate key "o" appears 2 times',
    'right $.o Duplicate key "k" appears 2 times',
    'right $.o#2 Duplicate key "k" appears 2 times',
    'right $.list[0] Duplicate key "x" appears 2 times'
  ]);
  const many = '{' + Array.from({ length: 12 }, (_, i) => `"k${i}":1`).join(',') + ',"k3":2,"k9":2}';
  const wide = run(many, many + ' ');
  assert.equal(wide.identical, true);
  assert.deepEqual(wide.warnings.filter(w => w.side === 'left').map(w => w.message), ['Duplicate key "k3" appears 2 times', 'Duplicate key "k9" appears 2 times']);
  const escaped = run('{"a\\nb":1,"a\\nb":2}', '{"a\\nb":1}');
  assert.equal(escaped.warnings[0].message, 'Duplicate key "a\\nb" appears 2 times');
  assert.deepEqual(brief(escaped), ['removed $["a\\nb"]#2']);
});

test('duplicate key warnings are capped per side', () => {
  const text = '{' + Array.from({ length: 60 }, (_, i) => `"k${i}":1,"k${i}":2`).join(',') + '}';
  const result = run(text, text + ' ');
  assert.equal(result.identical, true);
  for (const side of ['left', 'right']) {
    const warnings = result.warnings.filter(w => w.side === side);
    assert.equal(warnings.length, 51);
    assert.equal(warnings[0].message, 'Duplicate key "k0" appears 2 times');
    assert.deepEqual(warnings[50], { side, path: '$', message: 'More duplicate keys not listed' });
  }
  const exact = '{' + Array.from({ length: 50 }, (_, i) => `"k${i}":1,"k${i}":2`).join(',') + '}';
  assert.equal(run(exact, exact + ' ').warnings.filter(w => w.side === 'left').length, 50);
});

test('a pure reorder yields only moved entries', () => {
  const result = run('[1,2,3,4,5]', '[5,1,2,3,4]');
  assert.deepEqual(result.changes, [
    { id: 0, kind: 'moved', path: '$[0]', left: { type: 'number', text: '5' }, right: { type: 'number', text: '5' }, from: 4, to: 0 }
  ]);
  assert.deepEqual(result.counts, counts(0, 0, 0, 1));
  const rotated = run('{"t":["a","b","c"]}', '{"t":["c","a","b"]}');
  assert.deepEqual(rotated.changes.map(c => [c.kind, c.path, c.from, c.to]), [['moved', '$.t[0]', 2, 0]]);
  assert.deepEqual(rotated.counts, counts(0, 0, 0, 1));
  const swapped = run('[1,2]', '[2,1]');
  assert.deepEqual(swapped.changes.map(c => [c.kind, c.path, c.from, c.to]), [['moved', '$[1]', 0, 1]]);
  const duplicates = run('[1,1,2]', '[2,1,1]');
  assert.deepEqual(duplicates.changes.map(c => [c.kind, c.path, c.from, c.to]), [['moved', '$[0]', 2, 0]]);
});

test('an insertion or removal in the middle is a single entry', () => {
  let result = run('[1,2,3]', '[1,2,9,3]');
  assert.deepEqual(result.changes, [{ id: 0, kind: 'added', path: '$[2]', right: { type: 'number', text: '9' } }]);
  result = run('[1,2,3,4]', '[1,3,4]');
  assert.deepEqual(result.changes, [{ id: 0, kind: 'removed', path: '$[1]', left: { type: 'number', text: '2' } }]);
  result = run('["a","b"]', '["z","a","b"]');
  assert.deepEqual(brief(result), ['added $[0]']);
  result = run('[1]', '[1,2,3]');
  assert.deepEqual(brief(result), ['added $[1]', 'added $[2]']);
  result = run('[1,2,3]', '[]');
  assert.deepEqual(brief(result), ['removed $[0]', 'removed $[1]', 'removed $[2]']);
  assert.deepEqual(result.counts, counts(0, 3));
});

test('a changed element inside an array uses the right-side index', () => {
  let result = run('[1,2,3,4]', '[9,2,3]');
  assert.deepEqual(brief(result), ['changed $[0]', 'removed $[3]']);
  assert.equal(result.changes[0].left.text, '1');
  assert.equal(result.changes[0].right.text, '9');
  result = run('{"rows":[{"id":1,"n":"a"}]}', '{"rows":[{"id":1,"n":"b"},{"id":2}]}');
  assert.deepEqual(brief(result), ['changed $.rows[0].n', 'added $.rows[1]']);
  assert.equal(result.changes[1].right.text, '{1 key}');
  result = run('[1,[2,3]]', '[1,[2,4]]');
  assert.deepEqual(brief(result), ['changed $[1][1]']);
  result = run('[1,[2,3]]', '[0,1,[2,4]]');
  assert.deepEqual(brief(result), ['changed $[0]', 'added $[2]']);
  assert.equal(result.changes[0].note, `type changed: array ${ARROW} number`);
  result = run('[{"a":1},2]', '[[1],2]');
  assert.deepEqual(result.changes.map(c => c.note), [`type changed: object ${ARROW} array`]);
});

test('array of objects reordered with one field changed', () => {
  const left = '[{"id":1,"v":1},{"id":2,"v":2},{"id":3,"v":3}]';
  const right = '[{"id":3,"v":3},{"id":1,"v":1},{"id":2,"v":9}]';
  const result = run(left, right);
  assert.deepEqual(result.changes.map(c => [c.kind, c.path, c.from, c.to]), [
    ['moved', '$[1]', 0, 1],
    ['changed', '$[2].v', undefined, undefined]
  ]);
  assert.equal(result.changes[0].right.text, '{2 keys}');
  assert.deepEqual(result.counts, counts(0, 0, 1, 1));
  const unordered = run(left, right, { ignoreOrder: true });
  assert.deepEqual(brief(unordered), ['changed $[2].v']);
  assert.deepEqual(unordered.counts, counts(0, 0, 1));
});

test('moved elements are still checked for literal differences', () => {
  const result = run('[1,2,3]', '[2,3,1.0]');
  assert.deepEqual(brief(result), ['moved $[2]', 'literal $[2]']);
  assert.deepEqual(result.counts, counts(0, 0, 0, 1, 1));
  assert.deepEqual(brief(run('[{"n":1},{"m":2}]', '[{"m":2},{"n":1.0}]')), ['moved $[1]', 'literal $[1].n']);
  assert.deepEqual(brief(run('[1,2]', '[1.0,2]')), ['literal $[0]']);
});

test('ignoreOrder suppresses moves but still reports real changes', () => {
  assert.equal(run('{"t":["a","b","c"]}', '{"t":["c","a","b"]}', { ignoreOrder: true }).identical, true);
  assert.equal(run('[1,2,3,4,5]', '[5,4,3,2,1]', { ignoreOrder: true }).identical, true);
  let result = run('[1,2,3]', '[3,9,1]', { ignoreOrder: true });
  assert.deepEqual(brief(result), ['changed $[1]']);
  assert.equal(result.changes[0].left.text, '2');
  assert.equal(result.changes[0].right.text, '9');
  result = run('[1,1,2]', '[2,1]', { ignoreOrder: true });
  assert.deepEqual(brief(result), ['removed $[1]']);
  result = run('[1,2]', '[2,1,1]', { ignoreOrder: true });
  assert.deepEqual(brief(result), ['added $[2]']);
  result = run('[1,2,3]', '[3,2,1.0]', { ignoreOrder: true });
  assert.deepEqual(brief(result), ['literal $[2]']);
  assert.equal(jsonDiff.compare('[1,2]', '[2,1]', {}).counts.moved, 1);
  assert.equal(jsonDiff.compare('[1,2]', '[2,1]', { ignoreOrder: false }).counts.moved, 1);
});

test('ignoreOrder also ignores the order of nested arrays', () => {
  const left = '[{"id":1,"tags":["a","b"]},{"id":2,"tags":["c","d"]}]';
  const right = '[{"id":2,"tags":["d","c"]},{"id":1,"tags":["b","a"]}]';
  assert.equal(run(left, right, { ignoreOrder: true }).identical, true);
  const ordered = run(left, right);
  assert.equal(ordered.identical, false);
  assert.ok(ordered.counts.changed > 0);
  assert.deepEqual(brief(run('{"a":[[1,2],[3,4]]}', '{"a":[[4,3],[2,1.0]]}', { ignoreOrder: true })), ['literal $.a[1][1]']);
});

test('changes are capped at 2000 while counts stay exact', () => {
  const keys = n => Array.from({ length: n }, (_, i) => i);
  const left = '{' + keys(2500).map(i => `"k${i}":0`).join(',') + '}';
  const right = '{' + keys(2500).map(i => `"k${i}":1`).join(',') + '}';
  const result = run(left, right);
  assert.equal(result.changes.length, 2000);
  assert.equal(result.truncated, true);
  assert.deepEqual(result.counts, counts(0, 0, 2500));
  assert.deepEqual(result.changes.map(c => c.id), keys(2000));
  assert.equal(result.changes[1999].path, '$.k1999');
  assert.equal(result.identical, false);

  const exact = run('{' + keys(2000).map(i => `"k${i}":0`).join(',') + '}', '{' + keys(2000).map(i => `"k${i}":1`).join(',') + '}');
  assert.equal(exact.changes.length, 2000);
  assert.equal(exact.truncated, false);

  const mixed = run('{"gone":1}', '{' + keys(2100).map(i => `"k${i}":[${i}]`).join(',') + '}');
  assert.equal(mixed.changes.length, 2000);
  assert.equal(mixed.truncated, true);
  assert.deepEqual(mixed.counts, counts(2100, 1));

  const array = run('[' + keys(3000).map(() => '0').join(',') + ']', '[' + keys(3000).map(() => '1').join(',') + ']');
  assert.deepEqual(array.counts, counts(0, 0, 3000));
  assert.equal(array.changes.length, 2000);
  assert.equal(array.changes[1999].path, '$[1999]');
});

test('parse errors carry 1-based line and column', () => {
  const cases = [
    ['{\n  "a": 1,\n  "b": }\n', 3, 8, `Unexpected "}" ${DASH} expected a value`],
    ['{"a":1,}', 1, 7, 'Trailing comma is not allowed'],
    ['[1,\n2,\n]', 2, 2, 'Trailing comma is not allowed'],
    ['{"a": "abc', 1, 7, 'Unterminated string'],
    ['{"a": "abc\n"}', 1, 7, 'Unterminated string'],
    ['[1, 2', 1, 6, 'Unexpected end of input'],
    ['{"a":', 1, 6, 'Unexpected end of input'],
    ['', 1, 1, 'Unexpected end of input'],
    ['  \n ', 2, 2, 'Unexpected end of input'],
    ['{} x', 1, 4, 'Unexpected text after the JSON value'],
    ['[1]\n[2]', 2, 1, 'Unexpected text after the JSON value'],
    ['[01]', 1, 3, 'Leading zeros are not allowed'],
    ['[-01]', 1, 4, 'Leading zeros are not allowed'],
    ['[1 2]', 1, 4, `Unexpected "2" ${DASH} expected "," or "]"`],
    ['{"a" 1}', 1, 6, `Unexpected "1" ${DASH} expected ":"`],
    ['{"a":1 "b":2}', 1, 8, `Unexpected '"' ${DASH} expected "," or "}"`],
    ['{a:1}', 1, 2, `Unexpected "a" ${DASH} expected a string key`],
    ['{,}', 1, 2, `Unexpected "," ${DASH} expected a string key`],
    ['[,1]', 1, 2, `Unexpected "," ${DASH} expected a value`],
    ['NaN', 1, 1, `Unexpected "N" ${DASH} expected a value`],
    ['[Infinity]', 1, 2, `Unexpected "I" ${DASH} expected a value`],
    ['[-Infinity]', 1, 3, `Unexpected "I" ${DASH} expected a digit`],
    ['[.5]', 1, 2, `Unexpected "." ${DASH} expected a value`],
    ['[1.]', 1, 4, `Unexpected "]" ${DASH} expected a digit after "."`],
    ['[1e]', 1, 4, `Unexpected "]" ${DASH} expected a digit in the exponent`],
    ['[-]', 1, 3, `Unexpected "]" ${DASH} expected a digit`],
    ['[tru]', 1, 5, `Unexpected "]" ${DASH} expected "true"`],
    ['[nul', 1, 5, 'Unexpected end of input'],
    ["{'a':1}", 1, 2, 'Strings must use double quotes'],
    ['{"a":1} // hi', 1, 9, 'Unexpected text after the JSON value'],
    ['[1 /* x */]', 1, 4, 'Comments are not allowed'],
    ['// hi\n1', 1, 1, 'Comments are not allowed'],
    ['["a\\qb"]', 1, 4, `Invalid escape ${DASH} unexpected "q" after "\\"`],
    ['["\\u12G4"]', 1, 3, `Invalid \\u escape ${DASH} expected 4 hex digits`],
    ['["a\tb"]', 1, 4, 'Control character in string must be escaped'],
    ['[ 1]', 1, 2, `Unexpected U+00A0 ${DASH} expected a value`],
    ['[1] ', 1, 4, 'Unexpected text after the JSON value']
  ];
  for (const [text, line, column, message] of cases) {
    const result = jsonDiff.compare(text, '1');
    assert.equal(result.ok, false, text);
    assert.deepEqual(result.errors, { left: { message, line, column } }, JSON.stringify(text));
    assert.equal('changes' in result, false);
    const mirrored = jsonDiff.compare('1', text);
    assert.deepEqual(mirrored.errors, { right: { message, line, column } }, JSON.stringify(text));
  }
});

test('line breaks: LF, CRLF and a lone CR each start a line', () => {
  assert.deepEqual(jsonDiff.compare('[\r\n1,\r\n}', '1').errors.left, { message: `Unexpected "}" ${DASH} expected a value`, line: 3, column: 1 });
  assert.equal(jsonDiff.compare('[\r1,\r}', '1').errors.left.line, 3);
  assert.equal(jsonDiff.compare('[\n\n\n  x', '1').errors.left.line, 4);
  assert.equal(jsonDiff.compare('[\n\n\n  x', '1').errors.left.column, 3);
});

test('a leading byte order mark is tolerated and not counted', () => {
  assert.equal(run('﻿{"a":1}', '{"a":1}').identical, true);
  assert.equal(run('{"a":1}', '﻿{"a":2}').counts.changed, 1);
  assert.deepEqual(jsonDiff.compare('﻿{"a":}', '1').errors.left, { message: `Unexpected "}" ${DASH} expected a value`, line: 1, column: 6 });
  assert.equal(jsonDiff.compare('﻿', '1').errors.left.column, 1);
  assert.equal(jsonDiff.compare('[﻿]', '1').ok, false);
});

test('lone surrogates never crash', () => {
  assert.equal(run('["\\ud800"]', '["\\ud800"]').identical, true);
  assert.equal(run('["\\ud800"]', '["\\udc00"]').counts.changed, 1);
  assert.equal(run('{"\\udfff":1}', '{"\\udfff":2}').counts.changed, 1);
  assert.equal(run('["\ud800"]', '["\ud800"]').identical, true);
  assert.ok(jsonDiff.compare('["\ud800', '1').errors.left.message.length > 0);
  assert.ok(jsonDiff.compare('[\ud800]', '1').errors.left.message.startsWith('Unexpected U+D800'));
});

test('both invalid sides report both errors', () => {
  const result = jsonDiff.compare('{"a":1,}', '[1,\n2');
  assert.equal(result.ok, false);
  assert.deepEqual(result.errors, {
    left: { message: 'Trailing comma is not allowed', line: 1, column: 7 },
    right: { message: 'Unexpected end of input', line: 2, column: 2 }
  });
  assert.equal(jsonDiff.compare('x', 'x').errors.right.message.startsWith('Unexpected "x"'), true);
  const missing = jsonDiff.compare(undefined, null);
  assert.equal(missing.ok, false);
  assert.equal(missing.errors.left.message, 'Unexpected end of input');
  assert.equal(missing.errors.right.message, 'Unexpected end of input');
});

test('depth limit is 200 and a bracket bomb fails fast', () => {
  const ok = '['.repeat(200) + ']'.repeat(200);
  assert.equal(run(ok, ok).identical, true);
  assert.equal(run('{"a":'.repeat(200) + '1' + '}'.repeat(200), '{"a":'.repeat(200) + '2' + '}'.repeat(200)).counts.changed, 1);
  const tooDeep = jsonDiff.compare('['.repeat(201) + ']'.repeat(201), ok);
  assert.deepEqual(tooDeep.errors, { left: { message: 'Nested deeper than 200 levels', line: 1, column: 201 } });
  assert.equal(jsonDiff.compare('{"a":'.repeat(201), '1').errors.left.message, 'Nested deeper than 200 levels');
  const started = Date.now();
  const bomb = jsonDiff.compare('['.repeat(100000), '{"a":'.repeat(100000));
  assert.ok(Date.now() - started < 500, 'bomb took too long');
  assert.deepEqual(bomb.errors.left, { message: 'Nested deeper than 200 levels', line: 1, column: 201 });
  assert.equal(bomb.errors.right.message, 'Nested deeper than 200 levels');
});

test('inputs over 500,000 characters are rejected up front', () => {
  const message = `Too large ${DASH} the limit is 500,000 characters`;
  const huge = 'x'.repeat(500001);
  assert.deepEqual(jsonDiff.compare(huge, '1').errors, { left: { message, line: 1, column: 1 } });
  assert.deepEqual(jsonDiff.compare('1', huge).errors, { right: { message, line: 1, column: 1 } });
  assert.equal(jsonDiff.compare(huge, huge).errors.right.message, message);
  const limit = '"' + 'a'.repeat(499998) + '"';
  assert.equal(limit.length, 500000);
  assert.equal(run(limit, limit).identical, true);
  assert.equal(jsonDiff.compare(limit + ' ', limit).ok, false);
});

test('Value text formats', () => {
  const result = run(
    '{"o":{"a":1,"b":2,"c":3},"e":{},"o1":{"a":1},"a":[1,2,3,4,5],"ea":[],"a1":[1],"s":"hi\\n","n":-12.50E+3,"t":true,"f":false,"z":null}',
    '{}'
  );
  const text = Object.fromEntries(result.changes.map(c => [c.path.slice(2), [c.left.type, c.left.text]]));
  assert.deepEqual(text, {
    o: ['object', '{3 keys}'],
    e: ['object', '{}'],
    o1: ['object', '{1 key}'],
    a: ['array', '[5 items]'],
    ea: ['array', '[]'],
    a1: ['array', '[1 item]'],
    s: ['string', '"hi\\n"'],
    n: ['number', '-12.50E+3'],
    t: ['boolean', 'true'],
    f: ['boolean', 'false'],
    z: ['null', 'null']
  });
  assert.equal(result.changes.every(c => c.right === undefined), true);
});

test('long string literals are cut at 160 characters', () => {
  const fits = '"' + 'a'.repeat(158) + '"';
  const long = '"' + 'b'.repeat(500) + '"';
  const result = run(`{"x":${fits},"y":${long},"w":"${'\u{1f600}'.repeat(100)}"}`, '{"x":"q","y":"q","w":"q"}');
  assert.equal(result.changes[0].left.text, fits);
  assert.equal(result.changes[1].left.text.length, 161);
  assert.equal(result.changes[1].left.text, long.slice(0, 160) + '…');
  const emoji = result.changes[2].left.text;
  assert.equal(emoji.endsWith('…'), true);
  assert.equal(emoji.length <= 161, true);
  assert.equal(/[\ud800-\udbff]…$/.test(emoji), false);
  assert.equal(run(`["${'c'.repeat(300)}"]`, `["${'c'.repeat(300)}"]`).identical, true);
  const bigNumber = '1'.repeat(400);
  assert.equal(run(`[${bigNumber}]`, '[1]').changes[0].left.text, bigNumber);
});

test('big objects match keys through the lookup table', () => {
  const build = n => '{' + Array.from({ length: n }, (_, i) => `"key${i}":{"v":${i}}`).join(',') + '}';
  const left = build(200);
  const right = build(200).replace('"key120":{"v":120}', '"key120":{"v":121}').replace('"key5":{"v":5},', '');
  const result = run(left, right);
  assert.deepEqual(brief(result), ['changed $.key120.v', 'removed $.key5']);
});

test('large arrays: exact LCS when affordable', () => {
  const ascending = Array.from({ length: 1000 }, (_, i) => i);
  const reversed = ascending.slice().reverse();
  const result = run(JSON.stringify(ascending), JSON.stringify(reversed));
  assert.deepEqual(result.counts, counts(0, 0, 0, 999));
  assert.equal(run(JSON.stringify(ascending), JSON.stringify(reversed), { ignoreOrder: true }).identical, true);
});

test('large arrays with few edits are still diffed exactly', () => {
  const left = Array.from({ length: 3000 }, (_, i) => i);
  const right = left.slice();
  right[0] = -1;
  right[2999] = -2;
  right.splice(1500, 1);
  right.splice(700, 0, 9999);
  const result = run(JSON.stringify(left), JSON.stringify(right));
  assert.deepEqual(result.counts, counts(0, 0, 3));
  assert.deepEqual(result.changes.map(c => [c.path, c.left.text, c.right.text]), [
    ['$[0]', '0', '-1'],
    ['$[700]', '1500', '9999'],
    ['$[2999]', '2999', '-2']
  ]);
  const shifted = left.slice(1);
  shifted.unshift(-1);
  shifted.push(-2);
  assert.deepEqual(run(JSON.stringify(left), JSON.stringify(shifted)).counts, counts(1, 0, 1));
});

test('arrays beyond every cap fall back to a linear matching', () => {
  const left = Array.from({ length: 2001 }, (_, i) => i);
  const reversed = left.slice().reverse();
  const result = run(JSON.stringify(left), JSON.stringify(reversed));
  assert.deepEqual(result.counts, counts(0, 0, 0, 2000));
  assert.equal(result.truncated, false);
  assert.equal(result.changes.length, 2000);
  const many = Array.from({ length: 5000 }, (_, i) => i);
  const shuffled = many.slice().sort((a, b) => ((a * 7919) % 5003) - ((b * 7919) % 5003));
  const big = run(JSON.stringify(many), JSON.stringify(shuffled));
  assert.equal(big.counts.added + big.counts.removed + big.counts.changed, 0);
  assert.equal(big.truncated, true);
  assert.equal(run(JSON.stringify(many), JSON.stringify(shuffled), { ignoreOrder: true }).identical, true);
});

test('randomised arrays keep the multiset invariants', () => {
  let seed = 20240607;
  const random = bound => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * bound);
  };
  const shuffle = values => {
    const copy = values.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  for (let round = 0; round < 400; round++) {
    const alphabet = 1 + random(6);
    const left = Array.from({ length: random(14) }, () => random(alphabet));
    const permuted = shuffle(left);
    const other = Array.from({ length: random(14) }, () => random(alphabet));
    const a = JSON.stringify(left);
    for (const ignoreOrder of [false, true]) {
      const same = run(a, JSON.stringify(permuted), { ignoreOrder });
      assert.equal(same.counts.added + same.counts.removed + same.counts.changed, 0, a);
      if (ignoreOrder) assert.equal(same.identical, true, a);
      const result = run(a, JSON.stringify(other), { ignoreOrder });
      assert.equal(result.counts.added - result.counts.removed, other.length - left.length);
      if (ignoreOrder) assert.equal(result.counts.moved, 0);
      const stays = left.length - result.counts.moved - result.counts.changed - result.counts.removed;
      assert.equal(stays, other.length - result.counts.moved - result.counts.changed - result.counts.added);
      assert.ok(stays >= 0);
      for (const change of result.changes) {
        if (change.kind !== 'moved') continue;
        assert.equal(left[change.from], other[change.to]);
        assert.equal(change.path, `$[${change.to}]`);
      }
    }
  }
});

test('compare keeps no state between calls and ignores bad options', () => {
  const first = run('[3,1,2]', '[1,2,3]');
  const second = run('[3,1,2]', '[1,2,3]', null);
  assert.deepEqual(first, second);
  assert.deepEqual(run('[1]', '[1]', { ignoreOrder: 'yes' }), run('[1]', '[1]', { ignoreOrder: true }));
  const text = '{"a":[1,2,3],"a":[3,2,1]}';
  assert.deepEqual(run(text, text).warnings.map(w => w.side), ['left', 'right']);
});

test('a realistic payload with many objects compares quickly', () => {
  const build = tweak => JSON.stringify({
    items: Array.from({ length: 3000 }, (_, i) => ({ id: i, name: `Item ${i}`, price: tweak && i % 100 === 0 ? i + 0.5 : i, tags: ['a', 'b'], dims: [[1, 2], [3, 4]] }))
  });
  const left = build(false);
  const right = build(true);
  const started = Date.now();
  const result = run(left, right);
  assert.ok(Date.now() - started < 1000);
  assert.equal(result.counts.changed, 30);
  assert.equal(result.changes[0].path, '$.items[0].price');
});
