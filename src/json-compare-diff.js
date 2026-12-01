'use strict';

/*
 * Compare JSON engine. Pure logic: no DOM, no I/O, nothing retained after compare() returns.
 *
 *   const result = jsonDiff.compare(leftText, rightText, { ignoreOrder: false });
 *
 * Both texts are parsed by a small strict RFC 8259 parser (NOT JSON.parse) so numeric literals
 * and duplicate keys survive. Each side becomes one compact tree in a single pass; the trees are
 * walked once to produce the change list.
 *
 * Result
 *   { ok: false, errors: { left?, right? } }   each error is { message, line, column } (1-based);
 *                                              both sides are always parsed so both can be shown.
 *   { ok: true, identical, changes, counts, truncated, warnings }
 *     counts    { added, removed, changed, moved, literal } are complete totals even when truncated.
 *     changes   at most 2000 entries; `truncated` is true when more were found.
 *     warnings  duplicate-key notices, left side first, then right side.
 *   Change  { id, kind, path, left?, right?, from?, to?, note? }
 *   Value   { type, text } where text is the display form (see "Value text").
 *
 * Paths
 *   Root is $. An identifier-like key (/^[A-Za-z_$][A-Za-z0-9_$]*$/) renders as .key, any other
 *   key as ["key"] with the key JSON-escaped: $.items[2].price, $["first name"], $[""].
 *   Array elements render as [3]. A change's path is the path on the RIGHT document; for 'removed'
 *   it is the path on the LEFT document. Array elements use the right index except removed ones.
 *
 * Objects
 *   Key order is irrelevant: members are matched by key name.
 *
 * Duplicate keys
 *   JSON allows `{"a":1,"a":2}` and some APIs emit it. Members are matched by (name, occurrence):
 *   the first "a" on the left pairs with the first "a" on the right, the second with the second.
 *   The first occurrence uses the normal path ($.a), later ones get #N appended ($.a#2, $.a#3).
 *   An occurrence present on one side only is added/removed. Every object that contains duplicate
 *   keys yields one warning per duplicated key and side (max 50 per side, then a final
 *   "More duplicate keys not listed"). Duplicates never throw and never silently vanish.
 *
 * Numbers
 *   Compared by exact decimal value (sign, significant digits, exponent), never through JS Number,
 *   so 12345678901234567890 differs from ...891 while 1, 1.0, 1e0 and 10E-1 are equal, and -0
 *   equals 0. Exponents are normalised arithmetically (BigInt, digits are never expanded), so
 *   1e999999999 is as cheap as 1. Exponents longer than 4096 digits fall back to a textual
 *   comparison. Same value written differently is kind 'literal', a different value is 'changed'.
 *
 * Strings
 *   Equal when the decoded values are equal. "A" vs "A" is 'literal'. Lone surrogate escapes
 *   are accepted as-is (like JSON.parse).
 *
 * Type changes
 *   One 'changed' entry at that path with note 'type changed: number -> string' (an arrow
 *   character); never recurses into mismatched types. A container present on one side only is ONE
 *   'added'/'removed' entry at the container's path (its children are not enumerated).
 *
 * Arrays (ignoreOrder: false, the default)
 *   1. Equal leading and trailing elements (identical text) are skipped without any hashing.
 *   2. The remaining middle is classified: every element gets a class id from a structural hash
 *      (FNV-1a over type and normalised value, object key order ignored, numbers by normalised
 *      value) confirmed by a real deep-equality check, so hash collisions never match elements.
 *      Elements are "identical" when deep-equal by VALUE; a literal-only difference does not stop
 *      them matching and is reported afterwards as a 'literal' entry.
 *   3. The longest common subsequence of identical elements stays in place and yields no entry.
 *      Cap: when middleLeft * middleRight > 2,000,000 (or the 8,000,000 cell budget shared by the
 *      whole compare is used up) the LCS is skipped and a linear strategy is used instead: greedy
 *      same-index matches stay in place, then the multiset matching of step 4.
 *   4. Identical elements present on both sides but not in the LCS are matched one-to-one
 *      (duplicates handled by counts, earliest first) and reported as 'moved' with from (left
 *      index) and to (right index); path is the right-side path of the element.
 *   5. Leftover elements are paired in order (i-th leftover left with i-th leftover right): two
 *      containers of the same type are recursed into (paths use the right index), anything else is
 *      'changed' (with the type-change note when types differ). Extra leftovers on the right are
 *      'added' (right index), extra on the left are 'removed' (left index).
 *   Every matched pair (in place or moved) is also walked for literal-only differences, so a moved
 *   element can yield its 'moved' entry followed by 'literal' entries inside it.
 *   A pure reorder therefore yields only 'moved'; one inserted element yields a single 'added'.
 *
 * ignoreOrder: true
 *   Order is ignored, so reordering is not reported. Arrays are multisets of values, also nested
 *   ones (hashing and equality of elements are order-insensitive for arrays): identical elements
 *   are matched one-to-one wherever they sit and produce nothing, never a 'moved' entry. Leftovers
 *   pair in order and recurse / 'changed' / 'added' / 'removed' exactly as above.
 *
 * Order of `changes`
 *   Deterministic. The right document is walked in document order. In an object: members in the
 *   order they appear on the right, then members only on the left (removed) in left order. In an
 *   array: right elements by right index (moved, recursed, changed, added), then removed elements.
 *
 * Limits
 *   Input 500,000 characters per side, 300,000 values per side, nesting depth 200. A UTF-8 BOM at
 *   the start is skipped (and not counted in columns). Lines end at \n, \r\n or a lone \r;
 *   columns count UTF-16 code units. 2000 changes are kept (counts stay exact past that, and no
 *   Value objects or paths are built once the cap is reached).
 *
 * Value text
 *   Numbers, booleans and null: the exact literal. Strings: the original literal including quotes
 *   and escapes, cut to 160 characters plus an ellipsis. Objects: {} or {3 keys}; arrays: [] or
 *   [5 items] (members and elements are counted, so duplicate keys count each time).
 */
const jsonDiff = (() => {
  const MAX_TEXT = 500000;
  const MAX_DEPTH = 200;
  const MAX_NODES = 300000;
  const MAX_CHANGES = 2000;
  const MAX_WARNINGS = 50;
  const LCS_CELL_LIMIT = 2000000;
  const LCS_TOTAL_LIMIT = 8000000;
  const MYERS_MAX_EDITS = 1000;
  const MYERS_WORK_LIMIT = 3000000;
  const TEXT_LIMIT = 160;
  const SMALL_OBJECT = 8;
  const BIGINT_EXPONENT_DIGITS = 4096;

  const T_OBJECT = 0;
  const T_ARRAY = 1;
  const T_STRING = 2;
  const T_NUMBER = 3;
  const T_BOOLEAN = 4;
  const T_NULL = 5;
  const F_ESCAPED = 8;
  const F_DUP = 16;
  const F_DUP_BELOW = 32;
  const F_ANY_DUP = F_DUP | F_DUP_BELOW;
  const TYPE_NAMES = ['object', 'array', 'string', 'number', 'boolean', 'null'];

  const DASH = ' — ';
  const ARROW = ' → ';
  const ELLIPSIS = '…';
  const MSG_TOO_LARGE = 'Too large — the limit is 500,000 characters';
  const MSG_TOO_DEEP = 'Nested deeper than 200 levels';
  const MSG_TOO_MANY = 'Too many values to compare (limit 300,000)';
  const MSG_UNTERMINATED = 'Unterminated string';
  const MSG_TRAILING_COMMA = 'Trailing comma is not allowed';

  const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

  // One parsed JSON value. Leaf is a scalar, Container an object or array (members in c, object
  // keys in k). v caches the decoded string, the normalised number or the key lookup of a big
  // object; h is the lazily computed structural hash. Nothing else is stored per value.
  class Leaf {
    constructor(t, s) {
      this.t = t;
      this.s = s;
      this.e = s;
      this.v = null;
      this.h = 0;
    }
  }

  class Container {
    constructor(t, s) {
      this.t = t;
      this.s = s;
      this.e = s;
      this.v = null;
      this.h = 0;
      this.k = null;
      this.c = null;
    }
  }

  class ParseFail {
    constructor(pos, message) {
      this.pos = pos;
      this.message = message;
    }
  }

  class Parser {
    constructor(src) {
      this.src = src;
      this.pos = 0;
      this.count = 0;
      this.esc = false;
    }
  }

  class Ctx {
    constructor(ls, rs, ignoreOrder) {
      this.ls = ls;
      this.rs = rs;
      this.ignoreOrder = ignoreOrder;
      this.changes = [];
      this.counts = { added: 0, removed: 0, changed: 0, moved: 0, literal: 0 };
      this.truncated = false;
      this.lcsBudget = LCS_TOTAL_LIMIT;
    }
  }

  class ClassEntry {
    constructor(node, src, id) {
      this.node = node;
      this.src = src;
      this.id = id;
      this.next = null;
    }
  }

  class Classes {
    constructor() {
      this.map = new Map();
      this.count = 0;
    }
  }

  // ---------------------------------------------------------------- parser

  function fail(pos, message) {
    throw new ParseFail(pos, message);
  }

  function describeAt(src, pos) {
    const cp = src.codePointAt(pos);
    if (cp === 34) return '\'"\'';
    if (cp < 32 || (cp >= 127 && cp <= 160) || cp === 0xad || cp === 0xfeff || (cp >= 0x2000 && cp <= 0x200f) || cp === 0x2028 || cp === 0x2029 || (cp >= 0xd800 && cp <= 0xdfff)) {
      return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
    }
    return '"' + String.fromCodePoint(cp) + '"';
  }

  // Throws the "unexpected character" error for the character at p.pos.
  function unexpected(p, expected, quoteHint) {
    const src = p.src;
    const pos = p.pos;
    if (pos >= src.length) fail(pos, 'Unexpected end of input');
    const c = src.charCodeAt(pos);
    if (c === 47) {
      const next = src.charCodeAt(pos + 1);
      if (next === 47 || next === 42) fail(pos, 'Comments are not allowed');
    } else if (c === 39 && quoteHint) {
      fail(pos, 'Strings must use double quotes');
    }
    fail(pos, 'Unexpected ' + describeAt(src, pos) + DASH + 'expected ' + expected);
  }

  function skipWs(p) {
    const src = p.src;
    let pos = p.pos;
    for (;;) {
      const c = src.charCodeAt(pos);
      if (c === 32 || c === 10 || c === 13 || c === 9) pos++;
      else break;
    }
    p.pos = pos;
  }

  function countNode(p, start) {
    if (++p.count > MAX_NODES) fail(start, MSG_TOO_MANY);
  }

  // p.pos is on the opening quote. Validates the literal, moves p.pos past the closing quote and
  // sets p.esc when the literal contains an escape.
  function scanString(p) {
    const src = p.src;
    const len = src.length;
    const open = p.pos;
    let pos = open + 1;
    let esc = false;
    for (;;) {
      const c = src.charCodeAt(pos);
      if (c === 34) break;
      if (c === 92) {
        esc = true;
        const n = src.charCodeAt(pos + 1);
        if (n === 117) {
          for (let k = 2; k < 6; k++) {
            const h = src.charCodeAt(pos + k);
            if (!((h >= 48 && h <= 57) || (h >= 65 && h <= 70) || (h >= 97 && h <= 102))) {
              if (pos + k >= len) fail(open, MSG_UNTERMINATED);
              fail(pos, 'Invalid \\u escape' + DASH + 'expected 4 hex digits');
            }
          }
          pos += 6;
        } else if (n === 34 || n === 92 || n === 47 || n === 98 || n === 102 || n === 110 || n === 114 || n === 116) {
          pos += 2;
        } else {
          if (pos + 1 >= len) fail(open, MSG_UNTERMINATED);
          fail(pos, 'Invalid escape' + DASH + 'unexpected ' + describeAt(src, pos + 1) + ' after "\\"');
        }
      } else if (c < 32) {
        if (c === 10 || c === 13) fail(open, MSG_UNTERMINATED);
        fail(pos, 'Control character in string must be escaped');
      } else {
        if (pos >= len) fail(open, MSG_UNTERMINATED);
        pos++;
      }
    }
    p.esc = esc;
    p.pos = pos + 1;
  }

  function decodeRaw(src, s, e) {
    let out = '';
    let from = s;
    let i = s;
    while (i < e) {
      if (src.charCodeAt(i) !== 92) {
        i++;
        continue;
      }
      out += src.slice(from, i);
      const c = src.charCodeAt(i + 1);
      if (c === 117) {
        out += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16));
        i += 6;
      } else {
        switch (c) {
          case 98: out += '\b'; break;
          case 102: out += '\f'; break;
          case 110: out += '\n'; break;
          case 114: out += '\r'; break;
          case 116: out += '\t'; break;
          default: out += String.fromCharCode(c);
        }
        i += 2;
      }
      from = i;
    }
    return out + src.slice(from, e);
  }

  function parseString(p) {
    const start = p.pos;
    countNode(p, start);
    const node = new Leaf(T_STRING, start);
    scanString(p);
    node.e = p.pos;
    if (p.esc) node.t |= F_ESCAPED;
    return node;
  }

  function parseWord(p, word, type) {
    const src = p.src;
    const start = p.pos;
    for (let k = 1; k < word.length; k++) {
      if (src.charCodeAt(start + k) !== word.charCodeAt(k)) {
        p.pos = start + k;
        unexpected(p, '"' + word + '"', false);
      }
    }
    countNode(p, start);
    const node = new Leaf(type, start);
    p.pos = start + word.length;
    node.e = p.pos;
    return node;
  }

  function parseNumber(p) {
    const src = p.src;
    const start = p.pos;
    let pos = start;
    let c = src.charCodeAt(pos);
    if (c === 45) c = src.charCodeAt(++pos);
    if (c === 48) {
      c = src.charCodeAt(++pos);
      if (c >= 48 && c <= 57) fail(pos, 'Leading zeros are not allowed');
    } else if (c >= 49 && c <= 57) {
      do c = src.charCodeAt(++pos); while (c >= 48 && c <= 57);
    } else {
      p.pos = pos;
      unexpected(p, 'a digit', false);
    }
    if (c === 46) {
      c = src.charCodeAt(++pos);
      if (!(c >= 48 && c <= 57)) {
        p.pos = pos;
        unexpected(p, 'a digit after "."', false);
      }
      do c = src.charCodeAt(++pos); while (c >= 48 && c <= 57);
    }
    if (c === 101 || c === 69) {
      c = src.charCodeAt(++pos);
      if (c === 43 || c === 45) c = src.charCodeAt(++pos);
      if (!(c >= 48 && c <= 57)) {
        p.pos = pos;
        unexpected(p, 'a digit in the exponent', false);
      }
      do c = src.charCodeAt(++pos); while (c >= 48 && c <= 57);
    }
    countNode(p, start);
    const node = new Leaf(T_NUMBER, start);
    node.e = pos;
    p.pos = pos;
    return node;
  }

  function parseArray(p, depth) {
    if (depth > MAX_DEPTH) fail(p.pos, MSG_TOO_DEEP);
    const src = p.src;
    countNode(p, p.pos);
    const node = new Container(T_ARRAY, p.pos);
    const kids = [];
    let sub = 0;
    p.pos++;
    skipWs(p);
    if (src.charCodeAt(p.pos) === 93) {
      p.pos++;
    } else {
      for (;;) {
        const child = parseValue(p, depth);
        kids.push(child);
        sub |= child.t;
        skipWs(p);
        const c = src.charCodeAt(p.pos);
        if (c === 44) {
          const comma = p.pos;
          p.pos++;
          skipWs(p);
          if (src.charCodeAt(p.pos) === 93) fail(comma, MSG_TRAILING_COMMA);
        } else if (c === 93) {
          p.pos++;
          break;
        } else {
          unexpected(p, '"," or "]"', false);
        }
      }
    }
    node.c = kids;
    node.e = p.pos;
    if (sub & F_ANY_DUP) node.t |= F_DUP_BELOW;
    return node;
  }

  function parseObject(p, depth) {
    if (depth > MAX_DEPTH) fail(p.pos, MSG_TOO_DEEP);
    const src = p.src;
    countNode(p, p.pos);
    const node = new Container(T_OBJECT, p.pos);
    const keys = [];
    const kids = [];
    let sub = 0;
    let seen = null;
    let dup = false;
    p.pos++;
    skipWs(p);
    if (src.charCodeAt(p.pos) === 125) {
      p.pos++;
    } else {
      for (;;) {
        if (src.charCodeAt(p.pos) !== 34) unexpected(p, 'a string key', true);
        const keyStart = p.pos;
        scanString(p);
        const key = p.esc ? decodeRaw(src, keyStart + 1, p.pos - 1) : src.slice(keyStart + 1, p.pos - 1);
        skipWs(p);
        if (src.charCodeAt(p.pos) !== 58) unexpected(p, '":"', false);
        p.pos++;
        skipWs(p);
        const child = parseValue(p, depth);
        const n = keys.length;
        if (seen === null && n === SMALL_OBJECT) {
          seen = new Map();
          for (let q = 0; q < n; q++) {
            if (!seen.has(keys[q])) seen.set(keys[q], q);
          }
        }
        if (seen !== null) {
          if (seen.has(key)) dup = true;
          else seen.set(key, n);
        } else {
          for (let q = 0; q < n; q++) {
            if (keys[q] === key) {
              dup = true;
              break;
            }
          }
        }
        keys.push(key);
        kids.push(child);
        sub |= child.t;
        skipWs(p);
        const c = src.charCodeAt(p.pos);
        if (c === 44) {
          const comma = p.pos;
          p.pos++;
          skipWs(p);
          if (src.charCodeAt(p.pos) === 125) fail(comma, MSG_TRAILING_COMMA);
        } else if (c === 125) {
          p.pos++;
          break;
        } else {
          unexpected(p, '"," or "}"', false);
        }
      }
    }
    node.k = keys;
    node.c = kids;
    node.v = seen;
    node.e = p.pos;
    if (dup) node.t |= F_DUP;
    if (sub & F_ANY_DUP) node.t |= F_DUP_BELOW;
    return node;
  }

  function parseValue(p, depth) {
    switch (p.src.charCodeAt(p.pos)) {
      case 123: return parseObject(p, depth + 1);
      case 91: return parseArray(p, depth + 1);
      case 34: return parseString(p);
      case 116: return parseWord(p, 'true', T_BOOLEAN);
      case 102: return parseWord(p, 'false', T_BOOLEAN);
      case 110: return parseWord(p, 'null', T_NULL);
      case 45: case 48: case 49: case 50: case 51: case 52: case 53: case 54: case 55: case 56: case 57:
        return parseNumber(p);
      default:
        return unexpected(p, 'a value', true);
    }
  }

  function locate(text, pos) {
    let line = 1;
    let lineStart = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    const end = pos < text.length ? pos : text.length;
    for (let i = 0; i < end; i++) {
      const c = text.charCodeAt(i);
      if (c === 10 || (c === 13 && text.charCodeAt(i + 1) !== 10)) {
        line++;
        lineStart = i + 1;
      }
    }
    return { line, column: pos - lineStart + 1 };
  }

  // Returns { root, src, error }. Never throws for bad input.
  function parseText(input) {
    const text = typeof input === 'string' ? input : '';
    if (text.length > MAX_TEXT) return { root: null, src: text, error: { message: MSG_TOO_LARGE, line: 1, column: 1 } };
    const p = new Parser(text);
    try {
      if (text.charCodeAt(0) === 0xfeff) p.pos = 1;
      skipWs(p);
      const root = parseValue(p, 0);
      skipWs(p);
      if (p.pos < text.length) fail(p.pos, 'Unexpected text after the JSON value');
      return { root, src: text, error: null };
    } catch (error) {
      if (!(error instanceof ParseFail)) throw error;
      const where = locate(text, error.pos);
      return { root: null, src: text, error: { message: error.message, line: where.line, column: where.column } };
    }
  }

  // ---------------------------------------------------------------- values

  // Canonical decimal form of the number literal at [s, e): sign, significant digits (no leading
  // or trailing zeros) and a power of ten, so equal values give equal strings.
  function normalizeNumber(src, s, e) {
    let i = s;
    let negative = false;
    if (src.charCodeAt(i) === 45) {
      negative = true;
      i++;
    }
    const intStart = i;
    while (i < e && src.charCodeAt(i) >= 48 && src.charCodeAt(i) <= 57) i++;
    const intEnd = i;
    let fracStart = i;
    let fracEnd = i;
    if (src.charCodeAt(i) === 46) {
      fracStart = ++i;
      while (i < e && src.charCodeAt(i) >= 48 && src.charCodeAt(i) <= 57) i++;
      fracEnd = i;
    }
    let expStart = e;
    let expNegative = false;
    if (i < e) {
      i++;
      const sign = src.charCodeAt(i);
      if (sign === 43 || sign === 45) {
        expNegative = sign === 45;
        i++;
      }
      expStart = i;
    }
    let digits = fracEnd > fracStart ? src.slice(intStart, intEnd) + src.slice(fracStart, fracEnd) : src.slice(intStart, intEnd);
    let lead = 0;
    while (lead < digits.length && digits.charCodeAt(lead) === 48) lead++;
    let tail = digits.length;
    while (tail > lead && digits.charCodeAt(tail - 1) === 48) tail--;
    if (tail === lead) return '0';
    const adjust = digits.length - tail - (fracEnd - fracStart);
    digits = digits.slice(lead, tail);
    while (expStart < e - 1 && src.charCodeAt(expStart) === 48) expStart++;
    const expDigits = e - expStart;
    let exponent;
    if (expDigits === 0 || (expDigits === 1 && src.charCodeAt(expStart) === 48)) {
      exponent = String(adjust);
    } else if (expDigits <= 15) {
      const value = Number(src.slice(expStart, e));
      exponent = String((expNegative ? -value : value) + adjust);
    } else if (expDigits <= BIGINT_EXPONENT_DIGITS) {
      const value = BigInt(src.slice(expStart, e));
      exponent = String((expNegative ? -value : value) + BigInt(adjust));
    } else {
      exponent = (expNegative ? '-' : '') + src.slice(expStart, e) + '~' + adjust;
    }
    return (negative ? '-' : '') + digits + 'e' + exponent;
  }

  function numValue(src, n) {
    let v = n.v;
    if (v === null) {
      v = normalizeNumber(src, n.s, n.e);
      n.v = v;
    }
    return v;
  }

  function strValue(src, n) {
    let v = n.v;
    if (v === null) {
      v = (n.t & F_ESCAPED) !== 0 ? decodeRaw(src, n.s + 1, n.e - 1) : src.slice(n.s + 1, n.e - 1);
      n.v = v;
    }
    return v;
  }

  function rawEqual(as, a, bs, b) {
    const len = a.e - a.s;
    if (len !== b.e - b.s) return false;
    if (len <= 16) {
      for (let i = 0; i < len; i++) {
        if (as.charCodeAt(a.s + i) !== bs.charCodeAt(b.s + i)) return false;
      }
      return true;
    }
    return as.slice(a.s, a.e) === bs.slice(b.s, b.e);
  }

  function keySegment(key) {
    return IDENTIFIER.test(key) ? '.' + key : '[' + JSON.stringify(key) + ']';
  }

  function findKey(node, key) {
    const map = node.v;
    if (map !== null) {
      const at = map.get(key);
      return at === undefined ? -1 : at;
    }
    const keys = node.k;
    for (let i = 0; i < keys.length; i++) {
      if (keys[i] === key) return i;
    }
    return -1;
  }

  function hashRange(h, src, from, to) {
    for (let i = from; i < to; i++) h = Math.imul(h ^ src.charCodeAt(i), 16777619);
    return h;
  }

  function hashString(h, str) {
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h;
  }

  // Structural hash cached on the node. Equal values always hash equally: numbers by normalised
  // value, strings by decoded value, objects independent of key order and (when `unordered`)
  // arrays independent of element order.
  function hashNode(src, n, unordered) {
    let h = n.h;
    if (h !== 0) return h;
    switch (n.t & 7) {
      case T_STRING:
        h = (n.t & F_ESCAPED) !== 0 ? hashString(0x811c9dc5, strValue(src, n)) : hashRange(0x811c9dc5, src, n.s + 1, n.e - 1);
        h = Math.imul(h ^ 2, 16777619);
        break;
      case T_NUMBER:
        h = Math.imul(hashString(0x811c9dc5, numValue(src, n)) ^ 3, 16777619);
        break;
      case T_BOOLEAN:
        h = src.charCodeAt(n.s) === 116 ? 0x2c9277b5 : 0x1b873593;
        break;
      case T_NULL:
        h = 0x3243f6a8;
        break;
      case T_ARRAY: {
        const kids = n.c;
        h = Math.imul(0x9e3779b1 ^ kids.length, 16777619);
        if (unordered) {
          let acc = 0;
          for (let i = 0; i < kids.length; i++) {
            let m = Math.imul(hashNode(src, kids[i], true), 0x85ebca6b);
            m ^= m >>> 13;
            acc = (acc + m) | 0;
          }
          h ^= acc;
        } else {
          for (let i = 0; i < kids.length; i++) h = Math.imul(h ^ hashNode(src, kids[i], false), 16777619);
          h ^= h >>> 15;
        }
        break;
      }
      default: {
        const keys = n.k;
        const kids = n.c;
        let acc = 0;
        for (let i = 0; i < kids.length; i++) {
          const kh = hashString(0x811c9dc5, keys[i]);
          let m = Math.imul(kh ^ Math.imul(hashNode(src, kids[i], unordered), 0x9e3779b1), 0x85ebca6b);
          m ^= m >>> 13;
          acc = (acc + m) | 0;
        }
        h = Math.imul(0x6a09e667 ^ kids.length, 16777619) ^ acc;
      }
    }
    h |= 0;
    if (h === 0) h = 1;
    n.h = h;
    return h;
  }

  function occurrenceLists(keys) {
    const lists = new Map();
    for (let i = 0; i < keys.length; i++) {
      const list = lists.get(keys[i]);
      if (list === undefined) lists.set(keys[i], [i]);
      else list.push(i);
    }
    return lists;
  }

  // Deep equality by value. Objects match members by (name, occurrence); arrays compare in order,
  // or as multisets when `unordered`.
  function valueEq(as, a, bs, b, unordered) {
    const t = a.t & 7;
    if (t !== (b.t & 7)) return false;
    if (rawEqual(as, a, bs, b)) return true;
    if (a.h !== 0 && b.h !== 0 && a.h !== b.h) return false;
    switch (t) {
      case T_STRING:
        if (((a.t | b.t) & F_ESCAPED) === 0) return false;
        return strValue(as, a) === strValue(bs, b);
      case T_NUMBER:
        return numValue(as, a) === numValue(bs, b);
      case T_BOOLEAN:
        return false;
      case T_NULL:
        return true;
      case T_ARRAY: {
        const ac = a.c;
        const bc = b.c;
        if (ac.length !== bc.length) return false;
        if (unordered) return multisetEq(as, ac, bs, bc);
        for (let i = 0; i < ac.length; i++) {
          if (!valueEq(as, ac[i], bs, bc[i], false)) return false;
        }
        return true;
      }
      default: {
        const ac = a.c;
        const bc = b.c;
        if (ac.length !== bc.length) return false;
        if (((a.t | b.t) & F_DUP) !== 0) return dupObjectsEq(as, a, bs, b, unordered);
        const bk = b.k;
        for (let j = 0; j < bc.length; j++) {
          const i = findKey(a, bk[j]);
          if (i < 0 || !valueEq(as, ac[i], bs, bc[j], unordered)) return false;
        }
        return true;
      }
    }
  }

  function dupObjectsEq(as, a, bs, b, unordered) {
    const lists = occurrenceLists(a.k);
    const seen = new Map();
    const bk = b.k;
    for (let j = 0; j < bk.length; j++) {
      const occurrence = seen.get(bk[j]) || 0;
      seen.set(bk[j], occurrence + 1);
      const list = lists.get(bk[j]);
      if (list === undefined || occurrence >= list.length) return false;
      if (!valueEq(as, a.c[list[occurrence]], bs, b.c[j], unordered)) return false;
    }
    return true;
  }

  // Order-insensitive equality of two equally long element lists (hash buckets, one-to-one).
  function multisetEq(as, ac, bs, bc) {
    const buckets = new Map();
    for (let j = 0; j < bc.length; j++) {
      const h = hashNode(bs, bc[j], true);
      const list = buckets.get(h);
      if (list === undefined) buckets.set(h, [j]);
      else list.push(j);
    }
    for (let i = 0; i < ac.length; i++) {
      const list = buckets.get(hashNode(as, ac[i], true));
      if (list === undefined) return false;
      let found = -1;
      for (let k = 0; k < list.length; k++) {
        if (valueEq(as, ac[i], bs, bc[list[k]], true)) {
          found = k;
          break;
        }
      }
      if (found < 0) return false;
      list[found] = list[list.length - 1];
      list.pop();
    }
    return true;
  }

  function valueOf(src, n) {
    switch (n.t & 7) {
      case T_OBJECT: {
        const count = n.c.length;
        return { type: 'object', text: count === 0 ? '{}' : '{' + count + (count === 1 ? ' key}' : ' keys}') };
      }
      case T_ARRAY: {
        const count = n.c.length;
        return { type: 'array', text: count === 0 ? '[]' : '[' + count + (count === 1 ? ' item]' : ' items]') };
      }
      case T_STRING: {
        let to = n.e;
        let suffix = '';
        if (to - n.s > TEXT_LIMIT) {
          to = n.s + TEXT_LIMIT;
          const last = src.charCodeAt(to - 1);
          if (last >= 0xd800 && last <= 0xdbff) to--;
          suffix = ELLIPSIS;
        }
        return { type: 'string', text: src.slice(n.s, to) + suffix };
      }
      case T_NUMBER:
        return { type: 'number', text: src.slice(n.s, n.e) };
      case T_BOOLEAN:
        return { type: 'boolean', text: src.slice(n.s, n.e) };
      default:
        return { type: 'null', text: 'null' };
    }
  }

  // ---------------------------------------------------------------- diff

  function emit(ctx, kind, path, ln, rn, from, to, note) {
    ctx.counts[kind]++;
    const changes = ctx.changes;
    if (changes.length >= MAX_CHANGES) {
      ctx.truncated = true;
      return;
    }
    const change = { id: changes.length, kind, path };
    if (ln !== null) change.left = valueOf(ctx.ls, ln);
    if (rn !== null) change.right = valueOf(ctx.rs, rn);
    if (from >= 0) {
      change.from = from;
      change.to = to;
    }
    if (note !== null) change.note = note;
    changes.push(change);
  }

  function keyPath(ctx, path, key) {
    return ctx.changes.length >= MAX_CHANGES ? '' : path + keySegment(key);
  }

  function indexPath(ctx, path, index) {
    return ctx.changes.length >= MAX_CHANGES ? '' : path + '[' + index + ']';
  }

  function diffValues(ctx, l, r, path) {
    const lt = l.t & 7;
    const rt = r.t & 7;
    if (lt !== rt) {
      emit(ctx, 'changed', path, l, r, -1, -1, 'type changed: ' + TYPE_NAMES[lt] + ARROW + TYPE_NAMES[rt]);
    } else if (lt === T_OBJECT) {
      diffObjects(ctx, l, r, path);
    } else if (lt === T_ARRAY) {
      diffArrays(ctx, l, r, path);
    } else if (lt === T_STRING) {
      const same = ((l.t | r.t) & F_ESCAPED) !== 0 && strValue(ctx.ls, l) === strValue(ctx.rs, r);
      emit(ctx, same ? 'literal' : 'changed', path, l, r, -1, -1, null);
    } else if (lt === T_NUMBER) {
      emit(ctx, numValue(ctx.ls, l) === numValue(ctx.rs, r) ? 'literal' : 'changed', path, l, r, -1, -1, null);
    } else {
      emit(ctx, 'changed', path, l, r, -1, -1, null);
    }
  }

  function diffObjects(ctx, l, r, path) {
    if (((l.t | r.t) & F_DUP) !== 0) {
      diffDuplicateObjects(ctx, l, r, path);
      return;
    }
    const ls = ctx.ls;
    const rs = ctx.rs;
    const lk = l.k;
    const rk = r.k;
    const lc = l.c;
    const rc = r.c;
    let matched = 0;
    for (let j = 0; j < rk.length; j++) {
      const i = findKey(l, rk[j]);
      if (i < 0) {
        emit(ctx, 'added', keyPath(ctx, path, rk[j]), null, rc[j], -1, -1, null);
      } else {
        matched++;
        if (!rawEqual(ls, lc[i], rs, rc[j])) diffValues(ctx, lc[i], rc[j], keyPath(ctx, path, rk[j]));
      }
    }
    if (matched < lk.length) {
      for (let i = 0; i < lk.length; i++) {
        if (findKey(r, lk[i]) < 0) emit(ctx, 'removed', keyPath(ctx, path, lk[i]), lc[i], null, -1, -1, null);
      }
    }
  }

  function occurrencePath(ctx, path, key, occurrence) {
    if (ctx.changes.length >= MAX_CHANGES) return '';
    return path + keySegment(key) + (occurrence > 0 ? '#' + (occurrence + 1) : '');
  }

  // Objects with duplicate keys on either side: members pair up by (name, occurrence).
  function diffDuplicateObjects(ctx, l, r, path) {
    const ls = ctx.ls;
    const rs = ctx.rs;
    const lk = l.k;
    const rk = r.k;
    const lc = l.c;
    const rc = r.c;
    const lists = occurrenceLists(lk);
    const used = new Uint8Array(lk.length);
    const seen = new Map();
    for (let j = 0; j < rk.length; j++) {
      const occurrence = seen.get(rk[j]) || 0;
      seen.set(rk[j], occurrence + 1);
      const list = lists.get(rk[j]);
      const i = list !== undefined && occurrence < list.length ? list[occurrence] : -1;
      if (i < 0) {
        emit(ctx, 'added', occurrencePath(ctx, path, rk[j], occurrence), null, rc[j], -1, -1, null);
      } else {
        used[i] = 1;
        if (!rawEqual(ls, lc[i], rs, rc[j])) diffValues(ctx, lc[i], rc[j], occurrencePath(ctx, path, rk[j], occurrence));
      }
    }
    seen.clear();
    for (let i = 0; i < lk.length; i++) {
      const occurrence = seen.get(lk[i]) || 0;
      seen.set(lk[i], occurrence + 1);
      if (used[i] === 0) emit(ctx, 'removed', occurrencePath(ctx, path, lk[i], occurrence), lc[i], null, -1, -1, null);
    }
  }

  // Class id of an element: equal (by value) elements share an id. Hash buckets chain the rare
  // collisions, and each candidate is confirmed with a real deep-equality check.
  function classify(cls, src, node, unordered) {
    const h = hashNode(src, node, unordered);
    const first = cls.map.get(h);
    if (first === undefined) {
      cls.map.set(h, new ClassEntry(node, src, cls.count));
      return cls.count++;
    }
    let entry = first;
    for (;;) {
      if (valueEq(entry.src, entry.node, src, node, unordered)) return entry.id;
      if (entry.next === null) {
        entry.next = new ClassEntry(node, src, cls.count);
        return cls.count++;
      }
      entry = entry.next;
    }
  }

  // The element matching below works on the middle region of two arrays (what is left after the
  // equal prefix and suffix are cut). Marks live in two Int32Arrays indexed relative to the region:
  //   lm[i] = j       left element i is matched with right element j, -1 when unmatched
  //   rm[j] = i       right element j stays in place against left element i
  //   rm[j] = -2 - i  right element j is a moved copy of left element i
  //   rm[j] = -1      unmatched

  // Exact longest common subsequence of the class ids. Cells never exceed min(n, m) <= 1414, so
  // Uint16 is enough.
  function lcsMatch(a, b, n, m, lm, rm) {
    const w = m + 1;
    const table = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      const ai = a[i];
      const row = i * w;
      const below = row + w;
      for (let j = m - 1; j >= 0; j--) {
        if (ai === b[j]) {
          table[row + j] = table[below + j + 1] + 1;
        } else {
          const down = table[below + j];
          const right = table[row + j + 1];
          table[row + j] = down >= right ? down : right;
        }
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) {
        lm[i] = j;
        rm[j] = i;
        i++;
        j++;
      } else if (table[(i + 1) * w + j] >= table[i * w + j + 1]) {
        i++;
      } else {
        j++;
      }
    }
  }

  // Myers' O(ND) shortest edit script (= a longest common subsequence) for big arrays. It gives up
  // (returns -1, nothing marked) after MYERS_MAX_EDITS insertions plus deletions or once `limit`
  // steps are spent; otherwise it marks the matches and returns the steps used.
  function myersMatch(a, b, n, m, lm, rm, limit) {
    const maxD = n + m < MYERS_MAX_EDITS ? n + m : MYERS_MAX_EDITS;
    const offset = maxD + 1;
    const v = new Int32Array(2 * maxD + 3);
    const trace = [];
    let work = 0;
    for (let d = 0; d <= maxD; d++) {
      trace.push(v.slice(offset - d - 1, offset + d + 2));
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[x] === b[y]) {
          x++;
          y++;
          work++;
        }
        v[offset + k] = x;
        if (x >= n && y >= m) {
          let px = n;
          let py = m;
          for (let step = d; step > 0; step--) {
            const snapshot = trace[step];
            const diagonal = px - py;
            const down = diagonal === -step || (diagonal !== step && snapshot[diagonal + step] < snapshot[diagonal + step + 2]);
            const previous = down ? diagonal + 1 : diagonal - 1;
            const fromX = snapshot[previous + step + 1];
            const fromY = fromX - previous;
            while (px > fromX && py > fromY) {
              px--;
              py--;
              lm[px] = py;
              rm[py] = px;
            }
            px = fromX;
            py = fromY;
          }
          while (px > 0 && py > 0) {
            px--;
            py--;
            lm[px] = py;
            rm[py] = px;
          }
          return work + d * d;
        }
      }
      work += d + 1;
      if (work > limit) return -1;
    }
    return -1;
  }

  // Matches still-unmatched identical elements one-to-one, earliest first. With `moved` the right
  // element is recorded as a move (rm <= -2) instead of staying in place.
  function matchByClass(a, b, n, m, classCount, lm, rm, moved) {
    const head = new Int32Array(classCount).fill(-1);
    const next = new Int32Array(n);
    for (let i = n - 1; i >= 0; i--) {
      if (lm[i] !== -1) continue;
      next[i] = head[a[i]];
      head[a[i]] = i;
    }
    for (let j = 0; j < m; j++) {
      if (rm[j] !== -1) continue;
      const i = head[b[j]];
      if (i < 0) continue;
      head[b[j]] = next[i];
      lm[i] = j;
      rm[j] = moved ? -2 - i : i;
    }
  }

  // Marks the matching elements of the middle region lc[lo, lo + ml) x rc[lo, lo + mr).
  function matchElements(ctx, lc, rc, lo, ml, mr, lm, rm) {
    const unordered = ctx.ignoreOrder;
    const a = new Int32Array(ml);
    const b = new Int32Array(mr);
    const cls = new Classes();
    for (let i = 0; i < ml; i++) a[i] = classify(cls, ctx.ls, lc[lo + i], unordered);
    for (let j = 0; j < mr; j++) b[j] = classify(cls, ctx.rs, rc[lo + j], unordered);
    const count = cls.count;
    const present = new Uint8Array(count);
    for (let i = 0; i < ml; i++) present[a[i]] = 1;
    let shared = false;
    for (let j = 0; j < mr && !shared; j++) shared = present[b[j]] === 1;
    if (!shared) return;
    if (!unordered) {
      const cells = ml * mr;
      if (cells <= LCS_CELL_LIMIT && cells <= ctx.lcsBudget) {
        ctx.lcsBudget -= cells;
        lcsMatch(a, b, ml, mr, lm, rm);
      } else {
        const limit = ctx.lcsBudget < MYERS_WORK_LIMIT ? ctx.lcsBudget : MYERS_WORK_LIMIT;
        const used = myersMatch(a, b, ml, mr, lm, rm, limit);
        if (used >= 0) {
          ctx.lcsBudget -= used;
        } else {
          ctx.lcsBudget -= limit;
          const same = ml < mr ? ml : mr;
          for (let q = 0; q < same; q++) {
            if (a[q] === b[q]) {
              lm[q] = q;
              rm[q] = q;
            }
          }
        }
      }
    }
    matchByClass(a, b, ml, mr, count, lm, rm, !unordered);
  }

  function diffArrays(ctx, l, r, path) {
    const ls = ctx.ls;
    const rs = ctx.rs;
    const lc = l.c;
    const rc = r.c;
    const minLength = lc.length < rc.length ? lc.length : rc.length;
    let lo = 0;
    while (lo < minLength && rawEqual(ls, lc[lo], rs, rc[lo])) lo++;
    let lhi = lc.length;
    let rhi = rc.length;
    while (lhi > lo && rhi > lo && rawEqual(ls, lc[lhi - 1], rs, rc[rhi - 1])) {
      lhi--;
      rhi--;
    }
    const ml = lhi - lo;
    const mr = rhi - lo;
    if (ml === 0 && mr === 0) return;
    const lm = new Int32Array(ml).fill(-1);
    const rm = new Int32Array(mr).fill(-1);
    if (ml > 0 && mr > 0 && (ml > 1 || mr > 1)) matchElements(ctx, lc, rc, lo, ml, mr, lm, rm);
    let leftover = 0;
    for (let j = 0; j < mr; j++) {
      const rn = rc[lo + j];
      const mate = rm[j];
      if (mate >= 0) {
        const ln = lc[lo + mate];
        if (!rawEqual(ls, ln, rs, rn)) diffValues(ctx, ln, rn, indexPath(ctx, path, lo + j));
      } else if (mate <= -2) {
        const ln = lc[lo - 2 - mate];
        const at = indexPath(ctx, path, lo + j);
        emit(ctx, 'moved', at, ln, rn, lo - 2 - mate, lo + j, null);
        if (!rawEqual(ls, ln, rs, rn)) diffValues(ctx, ln, rn, at);
      } else {
        while (leftover < ml && lm[leftover] !== -1) leftover++;
        if (leftover < ml) diffValues(ctx, lc[lo + leftover++], rn, indexPath(ctx, path, lo + j));
        else emit(ctx, 'added', indexPath(ctx, path, lo + j), null, rn, -1, -1, null);
      }
    }
    for (; leftover < ml; leftover++) {
      if (lm[leftover] === -1) emit(ctx, 'removed', indexPath(ctx, path, lo + leftover), lc[lo + leftover], null, -1, -1, null);
    }
  }

  // ---------------------------------------------------------------- warnings

  class WarningSink {
    constructor(side) {
      this.side = side;
      this.list = [];
      this.more = false;
    }
  }

  // Walks only the subtrees that contain duplicate keys, in document order. Returns false once the
  // per-side cap is hit.
  function walkDuplicates(node, path, sink) {
    const type = node.t & 7;
    const kids = node.c;
    if (type === T_ARRAY) {
      for (let i = 0; i < kids.length; i++) {
        if ((kids[i].t & F_ANY_DUP) !== 0 && !walkDuplicates(kids[i], path + '[' + i + ']', sink)) return false;
      }
      return true;
    }
    const keys = node.k;
    const dup = (node.t & F_DUP) !== 0;
    if (dup) {
      const counts = new Map();
      for (let i = 0; i < keys.length; i++) counts.set(keys[i], (counts.get(keys[i]) || 0) + 1);
      for (const [key, count] of counts) {
        if (count < 2) continue;
        if (sink.list.length >= MAX_WARNINGS) {
          sink.more = true;
          return false;
        }
        sink.list.push({ side: sink.side, path, message: 'Duplicate key ' + JSON.stringify(key) + ' appears ' + count + ' times' });
      }
    }
    if ((node.t & F_DUP_BELOW) === 0) return true;
    const seen = dup ? new Map() : null;
    for (let i = 0; i < keys.length; i++) {
      let occurrence = 0;
      if (seen !== null) {
        occurrence = seen.get(keys[i]) || 0;
        seen.set(keys[i], occurrence + 1);
      }
      if ((kids[i].t & F_ANY_DUP) !== 0) {
        const at = path + keySegment(keys[i]) + (occurrence > 0 ? '#' + (occurrence + 1) : '');
        if (!walkDuplicates(kids[i], at, sink)) return false;
      }
    }
    return true;
  }

  function collectWarnings(root, side, out) {
    if ((root.t & F_ANY_DUP) === 0) return;
    const sink = new WarningSink(side);
    walkDuplicates(root, '$', sink);
    if (sink.more) sink.list.push({ side, path: '$', message: 'More duplicate keys not listed' });
    for (let i = 0; i < sink.list.length; i++) out.push(sink.list[i]);
  }

  // ---------------------------------------------------------------- public API

  function compare(leftText, rightText, options) {
    const left = parseText(leftText);
    const right = typeof leftText === 'string' && leftText === rightText && left.error === null ? left : parseText(rightText);
    if (left.error !== null || right.error !== null) {
      const errors = {};
      if (left.error !== null) errors.left = left.error;
      if (right.error !== null) errors.right = right.error;
      return { ok: false, errors };
    }
    const ctx = new Ctx(left.src, right.src, !!(options && options.ignoreOrder));
    if (!rawEqual(ctx.ls, left.root, ctx.rs, right.root)) diffValues(ctx, left.root, right.root, '$');
    const warnings = [];
    collectWarnings(left.root, 'left', warnings);
    collectWarnings(right.root, 'right', warnings);
    const counts = ctx.counts;
    const identical = counts.added + counts.removed + counts.changed + counts.moved + counts.literal === 0;
    return { ok: true, identical, changes: ctx.changes, counts, truncated: ctx.truncated, warnings };
  }

  return { compare };
})();

if (typeof module !== 'undefined') module.exports = jsonDiff;
