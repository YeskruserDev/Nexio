'use strict';

const TAB_TIMELINE_LIMIT = 48;
const tabTimeline = [];
let tabTimelineScheduled = false;
let tabTimelineRefresh;

function timelinePages(openTabs) {
  const pages = new Map();
  for (const tab of openTabs) {
    if (tab.incognito || tab.google || tab.internal || tab.closing) continue;
    const url = URL.parse(tab.url);
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
    const previous = pages.get(url.href);
    if (previous && !tab.title) continue;
    pages.set(url.href, { url: url.href, host: url.host, title: tab.title || url.host });
  }
  return pages;
}

function compareTimelinePages(then, now) {
  return {
    missing: [...then.values()].filter(page => !now.has(page.url)),
    added: [...now.values()].filter(page => !then.has(page.url))
  };
}

function captureTabTimeline(frames, pages, time = Date.now()) {
  const previous = frames.at(-1);
  // Reuse the previous checkpoint's page objects when nothing about them changed, so 48 checkpoints
  // of mostly the same tabs hold one copy of each page instead of 48.
  if (previous) {
    for (const [url, page] of pages) {
      const before = previous.pages.get(url);
      if (before?.title === page.title) pages.set(url, before);
    }
  }
  const { missing, added } = compareTimelinePages(previous?.pages || new Map(), pages);
  if (previous && !missing.length && !added.length) {
    if ([...pages.values()].every(page => previous.pages.get(page.url).title === page.title)) return false;
    previous.pages = pages;
  } else {
    frames.push({ pages, time, added: added.length, removed: missing.length });
    if (frames.length > TAB_TIMELINE_LIMIT) frames.shift();
  }
  return true;
}

function timelineAgo(then, now) {
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function timelineHue(host) {
  let hue = 0;
  for (const char of host) hue = (hue * 31 + char.charCodeAt(0)) % 360;
  return hue;
}

function timelineRow(page, state) {
  return { url: page.url, host: page.host, title: page.title, letter: (page.host[0] || '?').toUpperCase(), hue: timelineHue(page.host), state };
}

// Everything the dialog shows, with no DOM. `state` is 'missing' (can be reopened), 'kept' or 'new'.
function timelineViewModel(frames, selected, now = Date.now(), formatClock = time => new Date(time).toLocaleTimeString()) {
  const latest = frames.at(-1);
  const current = latest?.pages || new Map();
  const frame = frames.includes(selected) ? selected : frames[0];
  const past = frame?.pages || current;
  const { missing, added } = compareTimelinePages(past, current);
  const position = Math.max(0, frames.indexOf(frame));
  const isNow = !frame || frame === latest;
  const peak = Math.max(1, ...frames.map(item => item.pages.size));
  return {
    position,
    last: Math.max(0, frames.length - 1),
    scrubbable: frames.length > 1,
    isNow,
    clock: isNow ? 'Now' : formatClock(frame.time),
    ago: isNow ? '' : timelineAgo(frame.time, now),
    earliest: frames.length > 1 ? timelineAgo(frames[0].time, now) : '',
    pastCount: past.size,
    currentCount: current.size,
    missingCount: missing.length,
    addedCount: added.length,
    missingUrls: missing.map(page => page.url),
    checkpoints: frames.map((item, index) => ({
      index,
      count: item.pages.size,
      level: item.pages.size / peak,
      added: item.added,
      removed: item.removed,
      selected: index === position,
      clock: index === frames.length - 1 ? 'Now' : formatClock(item.time),
      ago: timelineAgo(item.time, now)
    })),
    // pages that can be brought back come first
    then: [...past.values()].map(page => timelineRow(page, current.has(page.url) ? 'kept' : 'missing'))
      .sort((a, b) => (b.state === 'missing') - (a.state === 'missing')),
    now: [...current.values()].map(page => timelineRow(page, past.has(page.url) ? 'kept' : 'new'))
      .sort((a, b) => (b.state === 'new') - (a.state === 'new'))
  };
}

function scheduleTabTimeline() {
  if (tabTimelineScheduled) return;
  tabTimelineScheduled = true;
  queueMicrotask(() => {
    tabTimelineScheduled = false;
    if (S.win?.incognito) return;
    if (captureTabTimeline(tabTimeline, timelinePages(tabs))) tabTimelineRefresh?.();
  });
}

function clearTabTimeline() {
  tabTimeline.length = 0;
  tabTimelineRefresh?.();
}

function openTabTimeMachine() {
  if (S.win?.incognito || active?.incognito || active?.google) {
    toast('Open Tab Time Machine from a regular tab.');
    return;
  }
  if ($('#tab-time-machine')) return;
  closePop();
  hidePreview();
  captureTabTimeline(tabTimeline, timelinePages(tabs));

  const dialog = document.createElement('dialog');
  dialog.id = 'tab-time-machine';
  dialog.setAttribute('aria-labelledby', 'ttm-title');
  dialog.innerHTML = timelineShellHTML();

  const slider = $('input[type="range"]', dialog);
  const chart = $('.ttm-chart', dialog);
  const pastList = $('.ttm-past ul', dialog);
  const currentList = $('.ttm-current ul', dialog);
  const reopenAll = $('[data-action="all"]', dialog);
  const formatClock = time => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(time);
  const newest = tabTimeline.at(-1);
  let selected = tabTimeline.findLast(frame => [...frame.pages.keys()].some(url => !newest.pages.has(url))) ||
    tabTimeline.at(-2) || newest;
  let model;

  function draw() {
    if (!tabTimeline.includes(selected)) selected = tabTimeline[0];
    model = timelineViewModel(tabTimeline, selected, Date.now(), formatClock);
    slider.max = model.last;
    slider.value = model.position;
    slider.disabled = !model.scrubbable;
    slider.setAttribute('aria-valuetext', `${model.clock}, ${model.pastCount} ${model.pastCount === 1 ? 'page' : 'pages'}`);
    dialog.dataset.scrubbable = model.scrubbable;
    dialog.dataset.now = model.isNow;
    drawTimelineView(dialog, model);
    reopenAll.disabled = !model.missingCount;
  }

  function reopen(urls) {
    const current = timelinePages(tabs);
    for (const url of urls) {
      if (!current.has(url)) createTab(url, { background: true, lazy: true });
    }
    scheduleTabTimeline();
    slider.focus({ preventScroll: true });
  }

  slider.oninput = () => { selected = tabTimeline[Number(slider.value)]; draw(); };
  chart.onclick = event => {
    const frame = event.target.closest('[data-frame]');
    if (!frame || slider.disabled) return;
    slider.value = frame.dataset.frame;
    slider.oninput();
    slider.focus({ preventScroll: true });
  };
  dialog.onclick = event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    switch (button.dataset.action) {
      case 'close': dialog.close(); break;
      case 'clear': clearTabTimeline(); button.focus(); break;
      case 'all': reopen(model.missingUrls); break;
      case 'reopen': reopen([button.dataset.url]); break;
    }
  };
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('close', () => { tabTimelineRefresh = undefined; dialog.remove(); }, { once: true });
  tabTimelineRefresh = draw;
  document.body.append(dialog);
  draw();
  dialog.showModal();
  if (!slider.disabled) slider.focus();
}

// ---- view: markup only. Reads the model from timelineViewModel; owns no logic. ----

function timelineShellHTML() {
  return `<header class="ttm-top">
    <h2 id="ttm-title">Tab Time Machine</h2>
    <button class="icon-btn" type="button" data-action="close" aria-label="Close Tab Time Machine">${icon('x')}</button>
  </header>
  <div class="ttm-readout"><p class="ttm-big" data-role="ago"></p><p class="ttm-sub" data-role="sub"></p></div>
  <section class="ttm-track" aria-label="Tab timeline">
    <div class="ttm-scrub">
      <span class="ttm-flag" data-role="time" aria-hidden="true"></span>
      <div class="ttm-chart" aria-hidden="true"></div>
      <input type="range" min="0" step="1" aria-label="Tab checkpoint">
    </div>
    <div class="ttm-ruler" aria-hidden="true"><span data-role="earliest"></span><span>Now</span></div>
  </section>
  <div class="ttm-body">
    <section class="ttm-group ttm-past" aria-labelledby="ttm-h-past"><h3 id="ttm-h-past"><span class="ttm-sign" aria-hidden="true">−</span>Closed since then <span class="ttm-count" data-role="past-summary"></span></h3><ul></ul></section>
    <section class="ttm-group ttm-current" aria-labelledby="ttm-h-new"><h3 id="ttm-h-new"><span class="ttm-sign" aria-hidden="true">+</span>Opened since <span class="ttm-count" data-role="current-summary"></span></h3><ul></ul></section>
    <section class="ttm-group ttm-kept" aria-labelledby="ttm-h-kept"><h3 id="ttm-h-kept"><span class="ttm-sign" aria-hidden="true">=</span><span data-role="kept-label"></span> <span class="ttm-count" data-role="kept-summary"></span></h3><ul></ul></section>
  </div>
  <footer class="ttm-bar">
    <span class="ttm-note">Kept in this window until you close it.</span>
    <button class="btn sm ttm-clear" type="button" data-action="clear">Clear timeline</button>
    <button class="btn primary sm" type="button" data-action="all" data-role="all"></button>
  </footer>`;
}

function timelineChartHTML(model) {
  return model.checkpoints.map(point => {
    const span = point.selected ? 'sel' : point.index > model.position ? 'since' : 'before';
    return `<div data-frame="${point.index}" class="${span}" style="--l:${point.level.toFixed(3)};--r:${Math.min(4, point.removed)}"></div>`;
  }).join('');
}

function timelineRowHTML(row) {
  const action = row.state === 'missing'
    ? `<button type="button" class="btn sm" data-action="reopen" data-url="${esc(row.url)}" aria-label="Reopen ${esc(row.title)}">Reopen</button>`
    : '';
  return `<li class="ttm-row" data-state="${row.state}"><span class="ttm-fav" style="--site-hue:${row.hue}" aria-hidden="true">${esc(row.letter)}</span>
    <span class="ttm-text"><span class="ttm-title" title="${esc(row.title)}">${esc(row.title)}</span><span class="ttm-host">${esc(row.host)}</span></span>${action}</li>`;
}

function drawTimelineView(dialog, model) {
  const role = name => $(`[data-role="${name}"]`, dialog);
  const pages = count => `${count} ${count === 1 ? 'page' : 'pages'}`;
  const missing = model.then.filter(row => row.state === 'missing');
  const added = model.now.filter(row => row.state === 'new');
  const kept = model.then.filter(row => row.state === 'kept');
  role('ago').textContent = !model.scrubbable ? 'Nothing to rewind yet' : model.isNow ? 'Now' : model.ago;
  role('sub').textContent = !model.scrubbable
    ? (model.currentCount ? 'Each time you open or close a tab, a checkpoint appears here.' : 'Open a web page to start the timeline.')
    : model.isNow ? `${pages(model.currentCount)} open. Drag back on the timeline to see what changed.`
      : `${model.clock} · ${pages(model.pastCount)} then, ${model.currentCount} now`;
  role('time').textContent = model.clock;
  role('earliest').textContent = model.earliest;
  const scrub = $('.ttm-scrub', dialog);
  scrub.style.setProperty('--p', model.last ? model.position / model.last : 1);
  scrub.style.setProperty('--n', Math.max(1, model.checkpoints.length));
  $('.ttm-chart', dialog).innerHTML = timelineChartHTML(model);
  role('past-summary').textContent = missing.length;
  role('current-summary').textContent = added.length;
  role('kept-summary').textContent = kept.length;
  role('kept-label').textContent = model.isNow ? 'Open now' : 'Unchanged';
  role('all').textContent = missing.length === 1 ? 'Reopen 1 page' : `Reopen all ${missing.length}`;
  for (const [section, rows] of [['.ttm-past', missing], ['.ttm-current', added], ['.ttm-kept', kept]]) {
    const group = $(section, dialog);
    group.hidden = !rows.length;
    $('ul', group).innerHTML = rows.map(timelineRowHTML).join('');
  }
}

if (typeof module !== 'undefined') module.exports = { timelinePages, compareTimelinePages, captureTabTimeline, timelineViewModel, timelineAgo };
else api.on('store-sync', ({ key, value }) => {
  if (key === 'history' && Array.isArray(value) && !value.length) clearTabTimeline();
});
