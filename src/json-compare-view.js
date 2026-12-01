'use strict';

// Compare JSON — markup only. No logic, no state: functions take data and return HTML strings.
// The controller (json-compare.js) renders the shell once, then re-renders .jc-results on every change.
//
// HOOKS THE CONTROLLER DEPENDS ON — keep every one of these:
//   shell:   textarea[data-side="left"|"right"]            the two payload editors (controller sets maxlength-free; limit is in the status)
//            [data-role="side-status"][data-side=...]       one status line per editor; controller sets data-state = empty|ok|warn|error and its text
//            input[type=checkbox][data-option="ignoreOrder"] "Ignore array order"
//            button[data-action="compare"|"swap"|"clear"|"close"]
//            .jc-results                                   container (aria-live) whose innerHTML is jsonCompareResultsHTML(view)
//   dialog:  <dialog id="json-compare" aria-labelledby="jc-title"> gets data-state = idle|invalid|identical|diff
//   results: button[data-filter="all|added|removed|changed|moved|literal"]  (set aria-pressed; only render kinds with count > 0, plus "all")
//            button[data-action="copy-paths"]              copies every path in the current filter
//            button[data-action="copy-path"][data-path]    per-row copy
//            button[data-action="more"]                    only when view.hiddenCount > 0
//
// Layout: one quiet frame holds both editors (Before | After, split by a hairline) over a toolbar; the results
// fill the rest of a fixed-height dialog and scroll under a sticky filter bar. Each change is one dense grid row:
// kind glyph · path (parents dimmed, last segment bright, ellipsized from the left) · old → new values · copy.
// The kind glyph is drawn by CSS (::before) from data-kind; the element's own text is the spoken kind label.

if (typeof I !== 'undefined') {
  Object.assign(I, {
    'jc-swap': '<path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"/>'
  });
}

const JSON_COMPARE_KIND_LABEL = { added: 'Added', removed: 'Removed', changed: 'Changed', moved: 'Moved', literal: 'Spelling' };
const JSON_COMPARE_KIND_HINT = {
  added: 'Only in After',
  removed: 'Only in Before',
  changed: 'Different value',
  moved: 'Same element, different position in the array',
  literal: 'Same value, written differently, such as 1 and 1.0 or "\\u0041" and "A"'
};
const JSON_COMPARE_ARROW = '<span class="jc-arrow">→</span>';
const JSON_COMPARE_SIDE = { left: 'Before', right: 'After' };

function jsonCompareShellHTML({ limit }) {
  const side = (name, label, placeholder) => `<div class="jc-pane" data-side="${name}">
      <label class="jc-pane-label" for="jc-${name}"><span class="jc-pane-mark" aria-hidden="true"></span>${label}</label>
      <textarea id="jc-${name}" class="jc-editor" data-side="${name}" rows="12" spellcheck="false" wrap="off" autocomplete="off"
        autocapitalize="off" aria-describedby="jc-${name}-status" placeholder="${placeholder}"></textarea>
      <p class="jc-side-status" id="jc-${name}-status" data-role="side-status" data-side="${name}"></p>
    </div>`;
  return `<header class="jc-header">
    <h2 id="jc-title">Compare JSON</h2>
    <span class="jc-local" title="Payloads stay in this window and are dropped when it closes. Up to ${Number(limit).toLocaleString()} characters per side.">Local only</span>
    <button class="jc-close" type="button" data-action="close" aria-label="Close Compare JSON" title="Close (Esc)">${icon('x')}</button>
  </header>
  <div class="jc-editors">${side('left', 'Before', 'Paste the original payload')}${side('right', 'After', 'Paste the new payload')}</div>
  <div class="jc-toolbar">
    <label class="jc-option"><input type="checkbox" data-option="ignoreOrder"><span>Ignore array order</span></label>
    <span class="jc-toolbar-gap"></span>
    <button class="jc-btn" type="button" data-action="clear">Clear</button>
    <button class="jc-btn" type="button" data-action="swap" title="Swap Before and After">${icon('jc-swap')}Swap</button>
    <button class="jc-btn jc-primary" type="button" data-action="compare" aria-keyshortcuts="Control+Enter">Compare<kbd>Ctrl+Enter</kbd></button>
  </div>
  <section class="jc-results" aria-live="polite" aria-label="Differences"></section>`;
}

// Where the last path segment starts: after the last "." or at the last "[" outside a quoted key.
function jsonComparePathCut(path) {
  let cut = 0;
  let quoted = false;
  for (let i = 0; i < path.length; i++) {
    const c = path[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '.') cut = i + 1;
    else if (c === '[') cut = i;
  }
  return cut;
}

function jsonComparePathHTML(path) {
  const text = String(path ?? '');
  const cut = jsonComparePathCut(text);
  return `<code class="jc-path" title="${esc(text)}"><bdi dir="ltr">${esc(text.slice(0, cut))}<b>${esc(text.slice(cut))}</b></bdi></code>`;
}

function jsonCompareValueHTML(value, side) {
  return value ? `<code class="jc-v" data-side="${side}" data-type="${esc(value.type)}" title="${esc(value.text)}">${esc(value.text)}</code>` : '';
}

function jsonCompareRowHTML(change, ghost = false) {
  const kind = esc(change.kind);
  let values;
  if (change.kind === 'moved') {
    values = `<span class="jc-idx">[${Number(change.from)}] → [${Number(change.to)}]</span>${jsonCompareValueHTML(change.right || change.left, 'same')}`;
  } else if (change.kind === 'literal') {
    values = jsonCompareValueHTML(change.left, 'same') + JSON_COMPARE_ARROW + jsonCompareValueHTML(change.right, 'same');
  } else {
    values = jsonCompareValueHTML(change.left, 'left') + (change.left && change.right ? JSON_COMPARE_ARROW : '') + jsonCompareValueHTML(change.right, 'right');
  }
  const note = change.note ? `<small class="jc-note" title="${esc(change.note)}">${esc(change.note)}</small>` : '';
  const copy = ghost ? '' : `<button class="jc-copy" type="button" data-action="copy-path" data-path="${esc(change.path)}" aria-label="Copy path ${esc(change.path)}" title="Copy path">${icon('copy')}</button>`;
  return `<li class="jc-row" data-kind="${kind}"><span class="jc-k" title="${esc(JSON_COMPARE_KIND_HINT[change.kind] || '')}">${esc(JSON_COMPARE_KIND_LABEL[change.kind] || change.kind)}</span>${jsonComparePathHTML(change.path)}<span class="jc-vals">${values}${note}</span>${copy}</li>`;
}

function jsonCompareIdleHTML() {
  const sample = [
    { kind: 'changed', path: '$.order.items[0].price', left: { type: 'number', text: '19.99' }, right: { type: 'number', text: '24.99' } },
    { kind: 'added', path: '$.order.items[0].onSale', right: { type: 'boolean', text: 'true' } },
    { kind: 'removed', path: '$.order.coupon', left: { type: 'string', text: '"SPRING10"' } },
    { kind: 'moved', path: '$.order.tags[2]', from: 2, to: 0, right: { type: 'string', text: '"priority"' } }
  ];
  return `<div class="jc-state jc-idle">
    <p class="jc-state-title">Paste JSON into Before and After</p>
    <p class="jc-state-sub">Compares as you type. Paths come out, payloads never leave this window.</p>
    <ol class="jc-list jc-ghost" aria-hidden="true">${sample.map(change => jsonCompareRowHTML(change, true)).join('')}</ol>
  </div>`;
}

function jsonCompareInvalidHTML(errors) {
  const side = name => {
    const error = errors[name];
    if (!error) {
      return `<div class="jc-inv" data-side="${name}" data-ok="true"><p class="jc-inv-head">${icon('check')}${JSON_COMPARE_SIDE[name]} is valid</p></div>`;
    }
    return `<div class="jc-inv" data-side="${name}">
      <p class="jc-inv-head">${JSON_COMPARE_SIDE[name]} is not valid JSON</p>
      <p class="jc-inv-where">Line ${Number(error.line)}, column ${Number(error.column)}</p>
      <p class="jc-inv-msg">${esc(error.message)}</p>
    </div>`;
  };
  const count = ['left', 'right'].filter(name => errors[name]).length;
  return `<p class="jc-sr">${count === 2 ? 'Neither side is valid JSON.' : `${JSON_COMPARE_SIDE[errors.left ? 'left' : 'right']} is not valid JSON.`}</p>
    <div class="jc-invalid">${side('left')}${side('right')}</div>`;
}

function jsonCompareWarningsHTML(warnings) {
  if (!warnings?.length) return '';
  const items = warnings.map(warning =>
    `<li><span class="jc-w-side">${JSON_COMPARE_SIDE[warning.side] || esc(warning.side)}</span>${jsonComparePathHTML(warning.path)}<span class="jc-w-msg">${esc(warning.message)}</span></li>`).join('');
  const n = warnings.length;
  return `<details class="jc-dupes"><summary>${icon('alert')}<span>${n.toLocaleString()} duplicate ${n === 1 ? 'key' : 'keys'}</span><span class="jc-dupes-more">Each occurrence is compared on its own</span></summary><ul>${items}</ul></details>`;
}

function jsonCompareSummaryText(model) {
  const parts = Object.keys(JSON_COMPARE_KIND_LABEL).filter(kind => model.counts[kind])
    .map(kind => `${model.counts[kind]} ${JSON_COMPARE_KIND_LABEL[kind].toLowerCase()}`);
  const n = Math.max(model.changes.length, Object.values(model.counts).reduce((sum, value) => sum + (Number(value) || 0), 0));
  const listed = model.truncated ? ` The first ${model.changes.length.toLocaleString()} are listed.` : '';
  return `${n.toLocaleString()} ${n === 1 ? 'difference' : 'differences'}${parts.length ? ': ' + parts.join(', ') : ''}.${listed}`;
}

function jsonCompareListHTML(view) {
  const { model } = view;
  // When the engine stopped listing, its counts cover more than the list holds; the chips count what they will show.
  let counts = model.counts;
  if (model.truncated) {
    counts = { added: 0, removed: 0, changed: 0, moved: 0, literal: 0 };
    for (const change of model.changes) if (Object.hasOwn(counts, change.kind)) counts[change.kind]++;
  }
  const chips = ['all', ...Object.keys(JSON_COMPARE_KIND_LABEL).filter(kind => counts[kind])].map(kind => {
    const count = kind === 'all' ? model.changes.length : counts[kind];
    const label = kind === 'all' ? 'All' : JSON_COMPARE_KIND_LABEL[kind];
    let title = JSON_COMPARE_KIND_HINT[kind] || '';
    if (model.truncated && kind !== 'all' && model.counts[kind] > count) title += `. ${model.counts[kind].toLocaleString()} found in total`;
    return `<button type="button" class="jc-chip" data-filter="${kind}" aria-pressed="${kind === view.filter}"${title ? ` title="${esc(title)}"` : ''}>${label}<span class="jc-count">${count.toLocaleString()}</span></button>`;
  }).join('');
  const n = view.filtered.length;
  const total = Object.values(model.counts).reduce((sum, value) => sum + (Number(value) || 0), 0);
  const listed = model.changes.length.toLocaleString();
  const cap = model.truncated
    ? `<span class="jc-cap" title="The payloads differ in ${total > model.changes.length ? total.toLocaleString() : 'more'} places. Only the first ${listed} are listed.">First ${listed} of ${total > model.changes.length ? total.toLocaleString() : 'more'}</span>`
    : '';
  const hint = view.filter === 'literal'
    ? `<p class="jc-hint">Same value, written differently, such as <code>1</code> and <code>1.0</code> or <code>"\\u0041"</code> and <code>"A"</code>. Most parsers read these as equal.</p>`
    : '';
  const more = view.hiddenCount
    ? `<button class="jc-more" type="button" data-action="more">Show ${Math.min(view.hiddenCount, 200).toLocaleString()} more<span>${view.hiddenCount.toLocaleString()} not shown</span></button>`
    : '';
  const foot = model.truncated
    ? `<p class="jc-foot">Listing stops at ${model.changes.length.toLocaleString()} differences. Compare smaller parts of the payloads to see the rest.</p>`
    : '';
  return `<div class="jc-bar">
      <div class="jc-filters" role="group" aria-label="Show">${chips}</div>${cap}
      <button class="jc-btn jc-copy-all" type="button" data-action="copy-paths">${icon('copy')}Copy ${n.toLocaleString()} ${n === 1 ? 'path' : 'paths'}</button>
    </div>${hint}${jsonCompareWarningsHTML(model.warnings)}
    <ol class="jc-list" aria-label="Differences" aria-live="off">${view.visible.map(change => jsonCompareRowHTML(change)).join('')}</ol>${more}${foot}`;
}

function jsonCompareResultsHTML(view) {
  const { state, model } = view;
  if (state === 'idle') return jsonCompareIdleHTML();
  if (state === 'invalid') return jsonCompareInvalidHTML(model.errors || {});
  if (state === 'identical') {
    const spelled = model.changes.length;
    const sub = spelled
      ? `Same values, but ${spelled.toLocaleString()} ${spelled === 1 ? 'is' : 'are'} written differently.`
      : 'Before and After hold the same JSON value.';
    const head = `<div class="jc-state jc-same">
        <span class="jc-same-mark" aria-hidden="true">${icon('check')}</span>
        <p class="jc-state-title">No differences</p>
        <p class="jc-state-sub">${sub}</p>
      </div>`;
    return spelled ? head + jsonCompareListHTML(view) : head + jsonCompareWarningsHTML(model.warnings);
  }
  return `<p class="jc-sr">${esc(jsonCompareSummaryText(model))}</p>${jsonCompareListHTML(view)}`;
}

if (typeof module !== 'undefined') module.exports = { jsonCompareShellHTML, jsonCompareResultsHTML, jsonComparePathCut };
