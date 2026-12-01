'use strict';

// Compare JSON: paste two payloads, see which paths changed, copy the paths (never the payloads).
// Controller only. The diff engine is json-compare-diff.js and the markup is json-compare-view.js.
// Nothing is stored: texts and results live in this dialog and are dropped when it closes.

const JSON_COMPARE_LIMIT = 500_000;
const JSON_COMPARE_PAGE = 200;
const JSON_COMPARE_DEBOUNCE = 350;

// Pure: which rows the results panel shows for a model, filter and page size.
function jsonCompareSelect(model, filter = 'all', limit = JSON_COMPARE_PAGE) {
  if (!model) return { state: 'idle', model: null, filter: 'all', filtered: [], visible: [], hiddenCount: 0 };
  if (!model.ok) return { state: 'invalid', model, filter: 'all', filtered: [], visible: [], hiddenCount: 0 };
  // A kind with no listed rows (none found, past the 2,000 cap, or not a kind at all) shows everything.
  // Check the listed rows, not model.counts: counts keep growing after the engine stops listing.
  const active = filter !== 'all' && model.changes.some(change => change.kind === filter) ? filter : 'all';
  const filtered = active === 'all' ? model.changes : model.changes.filter(change => change.kind === active);
  const visible = filtered.slice(0, limit);
  return {
    state: model.identical ? 'identical' : 'diff',
    model,
    filter: active,
    filtered,
    visible,
    hiddenCount: filtered.length - visible.length
  };
}

// Pure: the paths to copy for the rows currently in the filter, each once, in order.
function jsonCompareCopyPaths(view) {
  return [...new Set(view.filtered.map(change => change.path))];
}

function jsonCompareSideStatus(text, error) {
  if (error) return { state: 'error', text: `Line ${error.line}, column ${error.column}: ${error.message}` };
  if (!text) return { state: 'empty', text: 'Paste JSON' };
  const size = `${text.length.toLocaleString()} characters`;
  return text.length >= JSON_COMPARE_LIMIT
    ? { state: 'warn', text: `${size} — the limit is ${JSON_COMPARE_LIMIT.toLocaleString()}, so a long paste may be cut off` }
    : { state: 'ok', text: size };
}

function openJsonCompare() {
  closePop();
  const open = $('#json-compare');
  if (open) { $('textarea', open).focus(); return; }

  const dialog = document.createElement('dialog');
  dialog.id = 'json-compare';
  dialog.setAttribute('aria-labelledby', 'jc-title');
  dialog.innerHTML = jsonCompareShellHTML({ limit: JSON_COMPARE_LIMIT });

  const inputs = { left: $('textarea[data-side="left"]', dialog), right: $('textarea[data-side="right"]', dialog) };
  const statuses = { left: $('[data-role="side-status"][data-side="left"]', dialog), right: $('[data-role="side-status"][data-side="right"]', dialog) };
  const results = $('.jc-results', dialog);
  const ignoreOrder = $('[data-option="ignoreOrder"]', dialog);
  let model = null;
  let view = jsonCompareSelect(null);
  let filter = 'all';
  let limit = JSON_COMPARE_PAGE;
  let timer = 0;

  const refocus = selector => {
    const element = $(selector, dialog);
    element?.focus({ preventScroll: true });
    return Boolean(element);
  };

  function showStatus(side, error) {
    const { state, text } = jsonCompareSideStatus(inputs[side].value, error);
    statuses[side].dataset.state = state;
    statuses[side].textContent = text;
    inputs[side].setAttribute('aria-invalid', state === 'error');
  }

  function render() {
    view = jsonCompareSelect(model, filter, limit);
    filter = view.filter;
    dialog.dataset.state = view.state;
    results.innerHTML = jsonCompareResultsHTML(view);
  }

  function run() {
    clearTimeout(timer);
    const left = inputs.left.value;
    const right = inputs.right.value;
    filter = 'all';
    limit = JSON_COMPARE_PAGE;
    if (!left.trim() || !right.trim()) {
      model = null;
    } else {
      model = jsonDiff.compare(left, right, { ignoreOrder: ignoreOrder.checked });
    }
    showStatus('left', model?.errors?.left);
    showStatus('right', model?.errors?.right);
    render();
  }

  async function copy(text, done) {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      toast('Could not copy to the clipboard.');
    }
  }

  dialog.addEventListener('input', event => {
    if (!event.target.matches('textarea')) return;
    clearTimeout(timer);
    showStatus(event.target.dataset.side);
    if (inputs.left.value.trim() && inputs.right.value.trim()) timer = setTimeout(run, JSON_COMPARE_DEBOUNCE);
    else { model = null; render(); }
  });
  ignoreOrder.onchange = run;

  dialog.onclick = event => {
    const chip = event.target.closest('[data-filter]');
    if (chip) {
      filter = chip.dataset.filter;
      limit = JSON_COMPARE_PAGE;
      render();
      refocus(`[data-filter="${filter}"]`);
      return;
    }
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    switch (button.dataset.action) {
      case 'close': dialog.close(); break;
      case 'compare': run(); break;
      case 'swap':
        [inputs.left.value, inputs.right.value] = [inputs.right.value, inputs.left.value];
        run();
        break;
      case 'clear':
        inputs.left.value = inputs.right.value = '';
        run();
        inputs.left.focus();
        break;
      case 'more':
        limit += JSON_COMPARE_PAGE;
        render();
        refocus('[data-action="more"]') || refocus('[data-action="copy-paths"]');
        break;
      case 'copy-paths': {
        const paths = jsonCompareCopyPaths(view);
        if (paths.length) copy(paths.join('\n'), `Copied ${paths.length} ${paths.length === 1 ? 'path' : 'paths'}`);
        break;
      }
      case 'copy-path': copy(button.dataset.path, 'Copied path'); break;
    }
  };
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) run();
  });
  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    inputs.left.value = inputs.right.value = '';
    model = null;
    view = jsonCompareSelect(null);
    dialog.remove();
  }, { once: true });

  document.body.append(dialog);
  showStatus('left');
  showStatus('right');
  render();
  dialog.showModal();
  inputs.left.focus();
}

if (typeof module !== 'undefined') module.exports = { jsonCompareSelect, jsonCompareCopyPaths, jsonCompareSideStatus };
