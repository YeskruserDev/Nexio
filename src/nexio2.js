'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.2 — passwords, downloads rewrite, Vice Sunset theme, QOL
   (loaded after renderer.js and nexio.js; shares their globals)
   ===================================================================== */

Object.assign(I, {
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14 9l2 2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  wand: '<path d="M15 4V2M15 10V8M11 6h2M17 6h2M4 20L14 10"/><path d="M18 14l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>',
  pin: '<path d="M12 17v5M8 3h8l-1 6 3 4H6l3-4z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
});
PAGES.passwords = { title: 'Passwords', icon: 'key' };
Object.assign(DEFAULT_SETTINGS, { passwordManager: true, searchSuggest: false });
nxAddSection('security', ['passwords', 'key', 'Passwords']);

// GTA 6 inspired "Vice Sunset" theme — neon pink, sunset orange, ocean teal
THEMES.vice = { name: 'Vice Sunset', bg: '#0d0618', panel: '#160a26', panel2: '#221034', border: '#3d1b55', text: '#fff1f8', muted: '#c890b8', accent: '#ff2e88', style: 'vice' };
THEME_STYLES.vice = 'vice';

/* ------------------------------------------------------------ toasts with buttons */
function nxToast(msg, kind = '', actions = [], ms = 4500) {
  const el = document.createElement('div');
  el.className = 'toast ' + kind + (actions.length ? ' has-actions' : '');
  el.innerHTML = `${icon(kind === 'err' ? 'alert' : kind === 'ok' ? 'check' : 'info')}<span>${esc(msg)}</span>${actions.map((a, i) => `<button class="btn sm" data-i="${i}">${esc(a.label)}</button>`).join('')}`;
  const close = () => { if (el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => el.remove(), dur(260) + 30); };
  $$('button', el).forEach(b => b.onclick = () => { actions[+b.dataset.i].run(); close(); });
  nxToastSlot(el, 'act:' + msg);
  let t = setTimeout(close, ms);
  el.addEventListener('mouseenter', () => clearTimeout(t));
  el.addEventListener('mouseleave', () => { t = setTimeout(close, 1500); });
  return el;
}
api.on('toast', d => d && toast(String(d.msg || ''), d.kind || ''));

/* ------------------------------------------------------------ downloads: smooth, flicker-free */
const nxDlRate = {};
const nxKey = d => d.id + '-' + d.started;
function nxShortHost(u) { const h = hostOf(u); const p = h.split('.'); return p.length > 2 && h.length > 24 ? p.slice(-2).join('.') : h; }
function nxDur(sec) { if (!isFinite(sec) || sec <= 0) return ''; if (sec < 60) return Math.ceil(sec) + 's'; if (sec < 3600) return Math.floor(sec / 60) + 'm ' + Math.round(sec % 60) + 's'; return Math.floor(sec / 3600) + 'h ' + Math.round(sec % 3600 / 60) + 'm'; }
function nxDlSub(d) {
  if (d.state === 'progressing') {
    const r = nxDlRate[nxKey(d)];
    const speed = r && r.speed > 0 ? `${fmtBytes(r.speed)}/s` : '';
    const eta = r && r.speed > 0 && d.total ? nxDur((d.total - d.received) / r.speed) + ' left' : '';
    if (d.paused) return `Paused · ${fmtBytes(d.received)}${d.total ? ' of ' + fmtBytes(d.total) : ''}`;
    return [`${fmtBytes(d.received)}${d.total ? ' of ' + fmtBytes(d.total) : ''}`, speed, eta].filter(Boolean).join(' · ');
  }
  if (d.state === 'completed') return `${fmtBytes(d.total || d.received)} · ${nxShortHost(d.url)}`;
  return d.state === 'cancelled' ? 'Cancelled' : 'Failed — the connection was interrupted';
}
function nxDlActs(d) {
  if (d.state === 'progressing') return `<button class="icon-btn" data-a="${d.paused ? 'resume' : 'pause'}" title="${d.paused ? 'Resume' : 'Pause'}">${icon(d.paused ? 'play' : 'pause')}</button><button class="icon-btn" data-a="cancel" title="Cancel">${icon('x')}</button>`;
  if (d.state === 'completed') return `<button class="icon-btn" data-a="open" title="Open">${icon('file')}</button><button class="icon-btn" data-a="show" title="Show in folder">${icon('folder')}</button>`;
  return `<button class="icon-btn" data-a="retry" title="Try again">${icon('reload')}</button>`;
}
function nxDlRow(d, i, anim) {
  const pct = d.total ? Math.min(100, d.received / d.total * 100) : 0;
  const ext = (d.name.split('.').pop() || 'file').slice(0, 4);
  return `<div class="dli st-${d.state}" data-k="${i}" data-key="${nxKey(d)}" data-state="${d.state}${d.paused ? '-p' : ''}" ${anim ? '' : 'style="animation:none"'}>
    <div class="fi">${d.state === 'completed' ? icon('check') : esc(ext)}</div>
    <div class="meta"><div class="nm" title="${esc(d.path || d.name)}">${esc(d.name)}</div><div class="sub">${esc(nxDlSub(d))}</div>
      <div class="bar ${d.state === 'progressing' ? '' : 'gone'}"><i style="width:${pct.toFixed(1)}%"></i></div></div>
    <div class="acts">${nxDlActs(d)}</div></div>`;
}
dlItems = function (limit) {
  const list = limit ? S.downloads.slice(0, limit) : S.downloads;
  if (!list.length) return `<div class="dl-empty">${icon('download')}<div>No downloads yet</div></div>`;
  return list.map((d, i) => nxDlRow(d, i, true)).join('');
};
function nxPatchList(box, limit) {
  if (!box) return;
  const list = limit ? S.downloads.slice(0, limit) : S.downloads;
  const rows = $$('.dli', box);
  const same = rows.length === list.length && rows.every((r, i) => r.dataset.key === nxKey(list[i]));
  if (!same) {
    const known = new Set(rows.map(r => r.dataset.key));
    box.innerHTML = list.length ? list.map((d, i) => nxDlRow(d, i, !known.has(nxKey(d)))).join('') : dlItems(limit);
    hydrateIcons(box);
    return;
  }
  list.forEach((d, i) => {
    const r = rows[i];
    const st = d.state + (d.paused ? '-p' : '');
    if (r.dataset.state !== st) {
      // state changed (finished / paused / failed): swap the row, with a little celebration when done
      const tmp = document.createElement('div');
      tmp.innerHTML = nxDlRow(d, i, false);
      const nr = tmp.firstElementChild;
      if (d.state === 'completed') nr.classList.add('just-done');
      r.replaceWith(nr);
      hydrateIcons(nr);
    } else {
      $('.sub', r).textContent = nxDlSub(d);
      const bar = $('.bar i', r);
      if (bar && d.total) bar.style.width = Math.min(100, d.received / d.total * 100).toFixed(1) + '%';
    }
  });
}
function nxRefreshDownloads() {
  if (openPop && openPop.el.classList.contains('dlwrap')) nxPatchList($('#dl-list', openPop.el), 6);
  if (active && active.internal === 'downloads') nxPatchList($('#dl-page-list'), 0);
  const live = S.downloads.filter(o => o.state === 'progressing');
  const btn = $('#btn-downloads');
  btn.classList.toggle('active', live.length > 0);
  const tot = live.reduce((a, d) => a + (d.total || 0), 0), got = live.reduce((a, d) => a + (d.received || 0), 0);
  btn.style.setProperty('--p', tot ? (got / tot * 100).toFixed(1) : 0);
}
onDownload = function (d) {
  const k = nxKey(d);
  let x = S.downloads.find(o => nxKey(o) === k);
  if (!x) { x = { ...d }; S.downloads.unshift(x); toast('Downloading ' + d.name); bounceDl(); }
  else Object.assign(x, d);
  // speed (smoothed)
  const now = performance.now(), r = nxDlRate[k] || (nxDlRate[k] = { t: now, b: d.received, speed: 0 });
  if (now - r.t > 400) { const inst = (d.received - r.b) / ((now - r.t) / 1000); r.speed = r.speed ? r.speed * .6 + inst * .4 : inst; r.t = now; r.b = d.received; }
  if (d.state === 'completed' && !x.notified) {
    x.notified = true; bounceDl();
    const b = $('#btn-downloads'); b.classList.remove('dl-done'); void b.offsetWidth; b.classList.add('dl-done');
    nxToast('Downloaded ' + d.name, 'ok', [{ label: 'Open', run: () => api.dl('open', d.id, d.path) }, { label: 'Show in folder', run: () => api.dl('show', d.id, d.path) }]);
  }
  if (d.done && (d.state === 'cancelled' || d.state === 'interrupted') && !x.notified) {
    x.notified = true;
    if (d.state === 'interrupted') nxToast('Download failed: ' + d.name, 'err', [{ label: 'Try again', run: () => active && active.ready && active.view.downloadURL(d.url) }]);
  }
  if (d.state !== 'progressing') delete nxDlRate[k];
  saveDownloads();
  nxRefreshDownloads();
};
downloadsPopover = function () {
  const done = S.downloads.some(d => d.state !== 'progressing');
  const el = popover($('#btn-downloads'), `<div class="dlpop"><h4>Downloads<span class="dl-head-acts">${done ? `<button class="btn sm" id="dl-clear-done">Clear</button>` : ''}<button class="btn sm" id="dl-all">Show all</button></span></h4><div id="dl-list">${dlItems(6)}</div></div>`, { cls: 'dlwrap' });
  el.classList.add('dlpop');
  $('#dl-all', el).onclick = () => { closePop(); openPage('downloads'); };
  const c = $('#dl-clear-done', el);
  if (c) c.onclick = () => { S.downloads = S.downloads.filter(d => d.state === 'progressing'); saveDownloads(); nxPatchList($('#dl-list', el), 6); c.remove(); };
};
// retry failed downloads
document.addEventListener('click', e => {
  const b = e.target.closest('.dli [data-a="retry"]');
  if (!b) return;
  const d = S.downloads[+b.closest('.dli').dataset.k];
  if (d && active && active.ready && !active.internal) active.view.downloadURL(d.url);
  else if (d) createTab(d.url, { background: true });
}, true);

/* ------------------------------------------------------------ password fill in browser chrome */
function nxOwnsFill(guestId) {
  return active?.ready && active.view?.getWebContentsId() === guestId;
}

api.on('pw-fill', ({ id, guestId, origin, options }) => {
  if (!nxOwnsFill(guestId)) return api.pw.chooseFill(id, null);
  let answered = false;
  const header = '<div class="pw-fill-origin">Passwords for ' + esc(origin) + '</div>';
  const menu = popover($('#url'), header + menuHtml(options.map(option => ({ icon: 'key', label: option.label }))), {
    cls: 'pw-fill-menu',
    align: 'left',
    onClose: () => { if (!answered) api.pw.chooseFill(id, null); }
  });
  menu.dataset.requestId = id;
  $$('.mi', menu).forEach((button, index) => {
    button.onclick = () => {
      answered = true;
      closePop();
      if (nxOwnsFill(guestId)) active.view.focus();
      api.pw.chooseFill(id, nxOwnsFill(guestId) ? options[index].id : null);
    };
  });
});

api.on('pw-fill-closed', requestId => {
  if (openPop?.el.dataset.requestId === requestId) closePop();
});

/* ------------------------------------------------------------ password save prompt */
const nxPwQueue = [];
api.on('pw-save', p => { nxPwQueue.push(p); if (nxPwQueue.length === 1) nxShowPwSave(); });
function nxShowPwSave() {
  let bar = $('#pw-bar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'pw-bar'; $('#content').appendChild(bar); }
  const p = nxPwQueue[0];
  if (!p) return bar.classList.remove('show');
  bar.innerHTML = `<div class="perm-card pw-card"><span class="perm-ic pw-ic">${icon('key')}</span><div class="perm-txt"><b>${p.update ? 'Update' : 'Save'} password for ${esc(p.origin)}?</b><small>${esc(p.username || 'No username')} · ••••••••</small></div>
    <button class="btn sm" data-a="never">Never</button><button class="btn sm" data-a="dismiss">Not now</button><button class="btn sm primary" data-a="save">${p.update ? 'Update' : 'Save'}</button></div>`;
  void bar.offsetWidth;
  bar.classList.add('show');
  $$('[data-a]', bar).forEach(b => b.onclick = () => {
    api.pw.answer(p.id, b.dataset.a);
    if (b.dataset.a === 'save') { nxBurst(b, 12); toast(p.update ? 'Password updated' : 'Password saved', 'ok'); }
    nxPwQueue.shift();
    bar.classList.remove('show');
    setTimeout(nxShowPwSave, dur(260) + 30);
  });
}

/* ------------------------------------------------------------ password manager page */
let nxPwFilter = '';
async function renderPasswords(el) {
  const st = await api.pw.status().catch(() => ({ available: false }));
  const head = `<div class="page-head"><div class="grow"><h1>${icon('key')}Passwords</h1><p class="lead">Saved logins are encrypted with your ${navigator.platform.startsWith('Win') ? 'Windows account' : 'system keyring'} and only filled in when you click.</p></div>`;
  if (!st.available) {
    el.innerHTML = `<div class="page">${head}</div><div class="card pw-empty">${icon('alert')}<b>Secure storage isn’t available</b><p>${navigator.platform.startsWith('Win') ? 'Windows data protection could not be used.' : 'Install and unlock a keyring (GNOME Keyring or KWallet) so Nexio can encrypt your passwords.'} Nexio won’t store passwords without it.</p></div></div>`;
    return;
  }
  if (st.broken) {
    el.innerHTML = '<div class="card pw-empty"><b>Nexio could not open the password vault or its encrypted backup.</b><p>Keep both vault files and check that your OS account and keyring are available.</p></div>';
    return;
  }
  if (st.locked) {
    el.innerHTML = `<div class="page pw-lock-page"><div class="pw-lock"><div class="pw-lock-ic">${icon('lock')}</div><h2>Passwords are locked</h2><p>Enter your PIN to view them.</p>
      <form id="pw-unlock"><input class="inp pw-pin" id="pw-pin" type="password" inputmode="numeric" maxlength="12" placeholder="PIN" autocomplete="off"><button class="btn primary">${icon('key')}Unlock</button></form><div class="pw-err" id="pw-err"></div></div></div>`;
    hydrateIcons(el);
    const f = $('#pw-unlock', el);
    setTimeout(() => $('#pw-pin', el).focus(), 50);
    f.onsubmit = async e => {
      e.preventDefault();
      const r = await api.pw.unlock($('#pw-pin', el).value);
      if (r.ok) { $('.pw-lock', el).classList.add('opening'); setTimeout(() => renderInternal('passwords'), dur(380)); }
      else { $('#pw-err', el).textContent = r.error; $('.pw-lock', el).animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }], { duration: 380 }); $('#pw-pin', el).select(); }
    };
    return;
  }
  const list = await api.pw.list().catch(() => []);
  el.innerHTML = `<div class="page">${head}
      <input class="inp" id="pw-q" placeholder="Search passwords" value="${esc(nxPwFilter)}" style="width:240px" spellcheck="false">
      <button class="btn primary" id="pw-add">${icon('plus')}Add</button>${st.hasPin ? `<button class="btn" id="pw-lock">${icon('lock')}Lock</button>` : ''}</div>
    <div class="pw-layout">
      <div class="pw-main">
        <div class="pw-stats"><div><b>${list.length}</b><span>saved logins</span></div><div><b>${new Set(list.map(x => x.site)).size}</b><span>websites</span></div><div><b>${st.hasPin ? 'On' : 'Off'}</b><span>PIN lock</span></div></div>
        <div class="list" id="pw-list"></div>
      </div>
      <div class="pw-side">
        <div class="card pw-gen"><h2>${icon('wand')}Password generator</h2>
          <div class="pw-out" id="pw-out">…</div>
          <div class="opt"><div class="ol"><b>Length</b></div><div class="oc"><input type="range" id="pw-len" min="8" max="48" value="18"><span class="rv" id="pw-len-v">18</span></div></div>
          <div class="opt"><div class="ol"><b>Symbols</b></div><div class="oc"><label class="switch"><input type="checkbox" id="pw-sym" checked><b></b></label></div></div>
          <div class="btns"><button class="btn" id="pw-regen">${icon('reload')}New</button><button class="btn primary" id="pw-copy-gen">${icon('copy')}Copy</button></div></div>
        <div class="card"><h2>${icon('settings')}Options</h2>
          <div class="opt"><div class="ol"><b>Offer to save &amp; autofill</b><small>Click a login field or press Alt+Down to open the browser’s password menu</small></div><div class="oc"><label class="switch"><input type="checkbox" id="pw-on" ${S.settings.passwordManager !== false ? 'checked' : ''}><b></b></label></div></div>
          <div class="opt"><div class="ol"><b>PIN lock</b><small>Ask for a PIN before showing or copying passwords</small></div><div class="oc"><button class="btn sm" id="pw-pin-set">${st.hasPin ? 'Change' : 'Set PIN'}</button>${st.hasPin ? `<button class="btn sm danger" id="pw-pin-off">Remove</button>` : ''}</div></div>
          <div class="opt"><div class="ol"><b>Import</b><small>CSV exported from Chrome, Edge, Brave, Opera or Firefox</small></div><div class="oc"><button class="btn sm" id="pw-import">${icon('upload')}Import</button></div></div>
          <div class="opt"><div class="ol"><b>Export</b><small>Unencrypted CSV — keep it safe and delete it after use</small></div><div class="oc"><button class="btn sm" id="pw-export">${icon('download')}Export</button></div></div>
          <div id="pw-never"></div>
        </div>
      </div>
    </div></div>`;
  hydrateIcons(el);
  const draw = () => {
    const q = nxPwFilter.toLowerCase();
    const rows = list.filter(x => !q || x.site.includes(q) || (x.username || '').toLowerCase().includes(q));
    const box = $('#pw-list', el);
    box.innerHTML = rows.map(x => {
      const c = iconChain(x.origin);
      return `<div class="row pw-row" data-id="${esc(x.id)}"><img class="fav" src="${esc(c[0] || '')}" data-chain="${esc(c.slice(1).join(' '))}" alt="">
        <span class="pw-site">${esc(x.site)}</span><span class="pw-user">${esc(x.username || '—')}</span><span class="pw-pass">••••••••••</span>
        <span class="acts"><button class="icon-btn" data-a="reveal" title="Show">${icon('eye')}</button><button class="icon-btn" data-a="copyu" title="Copy username">${icon('user')}</button><button class="icon-btn" data-a="copyp" title="Copy password">${icon('copy')}</button><button class="icon-btn" data-a="edit" title="Edit">${icon('edit')}</button><button class="icon-btn" data-a="del" title="Delete">${icon('trash')}</button></span></div>`;
    }).join('') || `<div class="empty">${icon('key')}<div>${list.length ? 'No matches' : 'No saved passwords yet. Log in to a site and Nexio will offer to save it.'}</div></div>`;
    hydrateIcons(box);
    $$('img[data-chain]', box).forEach(img => img.onerror = () => { const rest = (img.dataset.chain || '').split(' ').filter(Boolean); if (rest.length) { img.dataset.chain = rest.slice(1).join(' '); img.src = rest[0]; } else img.style.visibility = 'hidden'; });
    $$('.pw-row', box).forEach(row => {
      const id = row.dataset.id, x = list.find(i => i.id === id);
      $$('[data-a]', row).forEach(b => b.onclick = async () => {
        const a = b.dataset.a;
        if (a === 'reveal') {
          const span = $('.pw-pass', row);
          if (row.classList.contains('shown')) { row.classList.remove('shown'); span.textContent = '••••••••••'; b.innerHTML = icon('eye'); return; }
          const p = await api.pw.reveal(id).catch(() => null);
          if (p == null) return renderInternal('passwords');
          span.textContent = p; row.classList.add('shown'); b.innerHTML = icon('eyeoff');
          setTimeout(() => { if (row.isConnected && row.classList.contains('shown')) { row.classList.remove('shown'); span.textContent = '••••••••••'; b.innerHTML = icon('eye'); } }, 15000);
        }
        if (a === 'copyu') { await api.pw.copy(id, 'user'); toast('Username copied'); }
        if (a === 'copyp') { await api.pw.copy(id, 'pass'); toast('Password copied — clipboard clears in 30 s', 'ok'); }
        if (a === 'edit') {
          const r = await modal('Edit login for ' + x.site, [
            { label: 'Username', value: x.username },
            { label: 'New password', placeholder: 'Leave blank to keep the saved password', secret: true }
          ], 'Save');
          if (r) { await api.pw.edit(id, { username: r[0], password: r[1] }); renderInternal('passwords'); toast('Saved', 'ok'); }
        }
        if (a === 'del') {
          const r = await modal(`Delete the saved login for ${x.site}${x.username ? ' (' + x.username + ')' : ''}?`, [], 'Delete');
          if (r) { row.classList.add('out'); await api.pw.remove(id); setTimeout(() => renderInternal('passwords'), dur(220)); }
        }
      });
    });
  };
  draw();
  $('#pw-q', el).oninput = e => { nxPwFilter = e.target.value; draw(); };
  $('#pw-add', el).onclick = async () => {
    const r = await modal('Add a password', [{ label: 'Website', placeholder: 'example.com' }, { label: 'Username', placeholder: 'you@example.com' }, { label: 'Password', secret: true }], 'Add');
    if (!r || !r[0] || !r[2]) return;
    try { await api.pw.add(resolveInput(r[0]), r[1], r[2]); renderInternal('passwords'); toast('Password added', 'ok'); } catch (e) { toast(String(e.message || e), 'err'); }
  };
  const lk = $('#pw-lock', el); if (lk) lk.onclick = async () => { await api.pw.lock(); renderInternal('passwords'); };
  // generator
  const gen = async () => { const p = await api.pw.generate(+$('#pw-len', el).value, $('#pw-sym', el).checked); const o = $('#pw-out', el); o.textContent = p; o.animate([{ opacity: .3, filter: 'blur(3px)' }, { opacity: 1, filter: 'none' }], { duration: dur(260) + 1 }); };
  $('#pw-len', el).oninput = e => { $('#pw-len-v', el).textContent = e.target.value; gen(); };
  $('#pw-sym', el).onchange = gen;
  $('#pw-regen', el).onclick = gen;
  $('#pw-copy-gen', el).onclick = async () => { await api.pw.copyText($('#pw-out', el).textContent); toast('Password copied — clipboard clears in 30 s', 'ok'); };
  gen();
  // options
  $('#pw-on', el).onchange = e => { S.settings.passwordManager = e.target.checked; saveSettings(); };
  $('#pw-pin-set', el).onclick = async () => {
    const r = await modal(st.hasPin ? 'Change your PIN' : 'Set a PIN (4–12 digits)', [
      { label: 'New PIN', secret: true }, { label: 'Repeat PIN', secret: true }
    ], 'Save');
    if (!r) return;
    if (r[0] !== r[1]) return toast('The PINs don’t match', 'err');
    if (!/^\d{4,12}$/.test(r[0])) return toast('Enter a PIN with 4–12 digits', 'err');
    const res = await api.pw.setPin(r[0]);
    if (res.error) return toast(res.error, 'err');
    toast('PIN set — passwords now lock after 10 minutes', 'ok'); renderInternal('passwords');
  };
  const off = $('#pw-pin-off', el); if (off) off.onclick = async () => { await api.pw.setPin(''); toast('PIN removed'); renderInternal('passwords'); };
  $('#pw-import', el).onclick = async () => { const r = await api.pw.import(); if (!r) return; if (r.error) return toast(r.error, 'err'); toast(`Imported ${r.count} passwords`, 'ok'); renderInternal('passwords'); };
  $('#pw-export', el).onclick = async () => {
    const ok = await modal('Export passwords as plain text? Anyone who gets the file can read them.', [], 'Export');
    if (ok && await api.pw.export()) toast('Passwords exported', 'ok');
  };
  const nv = await api.pw.never().catch(() => []);
  const nb = $('#pw-never', el);
  if (nb && nv.length) {
    nb.innerHTML = `<div class="sub-h small">Never saved for</div>` + nv.map(o => `<div class="perm-row"><span>${esc(hostOf(o) || o)}</span><button class="icon-btn" data-nv="${esc(o)}" title="Remove">${icon('x')}</button></div>`).join('');
    hydrateIcons(nb);
    $$('[data-nv]', nb).forEach(b => b.onclick = async () => { await api.pw.neverRemove(b.dataset.nv); b.closest('.perm-row').remove(); });
  }
}
const nxRenderInternalBase = renderInternal;
renderInternal = function (name) {
  if (name !== 'passwords') return nxRenderInternalBase(name);
  const el = $('#internal');
  clearInterval(clockTimer);
  el.scrollTop = 0;
  renderPasswords(el).then(() => { hydrateIcons(el); });
};

/* ------------------------------------------------------------ settings: passwords card */
const nxRenderSettings2 = renderSettings;
renderSettings = function (el) {
  nxRenderSettings2(el);
  const ref = $('#sec-security', el);
  if (!ref) return;
  ref.insertAdjacentHTML('afterend', `<section class="card" id="sec-passwords"><h2>${icon('key')}Passwords</h2><p class="d">Nexio’s built-in password manager: encrypted on your PC, autofill on login pages, a strong-password generator, and CSV import from other browsers.</p>
    <div class="btns"><button class="btn primary" data-open="passwords">${icon('key')}Open password manager</button></div></section>`);
  hydrateIcons($('#sec-passwords', el));
  $('#sec-passwords [data-open]', el).onclick = () => openPage('passwords');
};

/* ------------------------------------------------------------ search suggestions in the address bar */
let nxSugSeq = 0;
$('#url').addEventListener('input', () => {
  const q = $('#url').value.trim();
  if (!S.settings.searchSuggest || active?.incognito || active?.google || !q || /^[a-z]+:\/\//i.test(q) || q.length > 120) return;
  const seq = ++nxSugSeq;
  debounce('sug', async () => {
    const list = await api.suggest(q, active && active.incognito).catch(() => []);
    if (seq !== nxSugSeq || $('#url').value.trim() !== q || !$('#suggest').classList.contains('show') || !list.length) return;
    const engine = (ENGINES[S.settings.searchEngine] || ENGINES.google);
    const extra = list.filter(s => s.toLowerCase() !== q.toLowerCase() && !sugg.some(x => x.kind === 'search' && x.title === s)).slice(0, 5)
      .map(s => ({ kind: 'search', url: engine.url.replace('%s', encodeURIComponent(s)), title: s, sug: true }));
    if (!extra.length) return;
    sugg = [sugg[0], ...extra, ...sugg.slice(1)].slice(0, 10);
    const box = $('#suggest');
    box.innerHTML = sugg.map((s, i) => {
      const ic = s.kind === 'search' ? icon('search') : s.kind === 'go' ? icon('fwd') : s.kind === 'bookmark' ? icon('star') : s.kind === 'internal' ? icon('sparkle') : (s.fav ? `<img src="${esc(s.fav)}" alt="">` : icon('history'));
      const title = s.kind === 'search' && !s.sug ? `${esc(s.title)} <span style="color:var(--muted)">— ${esc(engine.name)} search</span>` : esc(s.title || s.url);
      return `<div class="sg ${i === suggSel ? 'sel' : ''} ${s.sug ? 'sug' : ''}" data-i="${i}" style="${s.sug ? `animation-delay:${dur(i * 20)}ms` : 'animation:none'}">${ic}<span class="t">${title}</span>${s.kind !== 'search' && s.kind !== 'go' ? `<span class="u">${esc(s.url)}</span>` : ''}</div>`;
    }).join('');
  }, 110);
});

/* ------------------------------------------------------------ address bar: readable URLs */
function nxPretty(u) { try { return decodeURI(u); } catch { return u; } }
const nxUpdateOmniBase = updateOmni;
updateOmni = function () {
  nxUpdateOmniBase();
  const t = active;
  if (t && !t.internal && document.activeElement !== $('#url')) $('#url').value = nxPretty(t.url);
};
$('#url').addEventListener('focus', () => { const t = active; if (t && !t.internal && $('#url').value === nxPretty(t.url)) $('#url').value = t.url; });

/* ------------------------------------------------------------ right-click menu for Nexio's own text boxes */
document.addEventListener('contextmenu', e => {
  const el = e.target.closest && e.target.closest('input:not([type=checkbox]):not([type=range]):not([type=color]):not([type=radio]), textarea');
  if (!el) return;
  e.preventDefault();
  el.focus();
  const s0 = el.selectionStart, s1 = el.selectionEnd, sel = el.value.slice(s0, s1);
  const insert = text => { el.focus(); el.setRangeText(text, s0, s1, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const items = [
    sel && el.type !== 'password' ? { icon: 'copy', label: 'Cut', k: 'Ctrl+X', run: () => { navigator.clipboard.writeText(sel); insert(''); } } : null,
    sel && el.type !== 'password' ? { icon: 'copy', label: 'Copy', k: 'Ctrl+C', run: () => navigator.clipboard.writeText(sel) } : null,
    { icon: 'file', label: 'Paste', k: 'Ctrl+V', run: () => navigator.clipboard.readText().then(insert).catch(() => { }) },
    el.id === 'url' ? { icon: 'fwd', label: 'Paste and go', run: () => navigator.clipboard.readText().then(t => { if (t.trim()) { el.blur(); navigate(active, t.trim()); } }).catch(() => { }) } : null,
    '-',
    { icon: 'check', label: 'Select all', k: 'Ctrl+A', run: () => { el.focus(); el.select(); } }
  ].filter(Boolean);
  showMenu(null, items, { at: { x: e.clientX, y: e.clientY } });
});

/* ------------------------------------------------------------ pinned tabs */
function nxPin(t, on) {
  t.pinned = !!on;
  flipTabs(() => {
    t.el.classList.toggle('pinned', t.pinned);
    // pinned tabs live at the left, in pin order
    const pinned = tabs.filter(x => x.pinned), rest = tabs.filter(x => !x.pinned);
    tabs.splice(0, tabs.length, ...pinned, ...rest);
    tabs.forEach(x => $('#tabs').appendChild(x.el));
  });
  nxSavePinned();
}
function nxSavePinned() { debounce('pinned', () => api.storeSet('pinned', tabs.filter(t => t.pinned && !t.incognito && !t.google).map(t => t.url)), 400); }
tabMenu = function (t, e) {
  const i = tabs.indexOf(t);
  showMenu(null, [
    { icon: 'pin', label: t.pinned ? 'Unpin tab' : 'Pin tab', run: () => nxPin(t, !t.pinned) },
    { icon: 'newtab', label: 'New tab to the right', run: () => { activate(t); createTab('emi://newtab', { afterActive: true }); } },
    { icon: 'reload', label: 'Reload', run: () => { activate(t); reload(); } },
    { icon: 'duplicate', label: 'Duplicate', run: () => duplicateTab(t) },
    { icon: t.muted ? 'volume' : 'mute', label: t.muted ? 'Unmute site' : 'Mute site', run: () => toggleMute(t) },
    { icon: 'copy', label: 'Copy address', run: () => { navigator.clipboard.writeText(t.url || ''); toast('Address copied'); } },
    { icon: 'bookmark', label: 'Bookmark tab', run: () => addBookmark(t) },
    { icon: 'moon', label: 'Put tab to sleep', run: () => { sleepTab(t); if (t.sleeping) toast('Tab is sleeping — it wakes up when you open it'); } },
    '-',
    { icon: 'x', label: 'Close tab', k: 'Ctrl+W', run: () => closeTab(t) },
    { icon: 'tabs', label: 'Close other tabs', run: () => tabs.filter(x => x !== t && !x.pinned).forEach(closeTab) },
    { icon: 'fwd', label: 'Close tabs to the right', run: () => tabs.slice(i + 1).forEach(closeTab) },
    { icon: 'history', label: 'Reopen closed tab', k: 'Ctrl+Shift+T', run: reopenClosed }
  ], { at: { x: e.clientX, y: e.clientY } });
};
const nxUpdateTab2 = updateTab;
updateTab = function (t) { nxUpdateTab2(t); if (t.pinned) nxSavePinned(); };

/* ------------------------------------------------------------ small fixes */
const nxCloseTabBase = closeTab;
closeTab = function (t, options) { hidePreview(); nxCloseTabBase(t, options); if (t && t.pinned) nxSavePinned(); };
reopenClosed = function () {
  let c;
  while ((c = S.closed.pop()) && /^emi:\/\/newtab/.test(c.url)) { /* skip empty new tabs */ }
  if (c) createTab(c.url, { index: c.index });
  else toast('No recently closed tabs');
};
const nxActivateBase = activate;
activate = function (t) {
  const changed = t && t !== active;
  nxActivateBase(t);
  if (changed && t.el && S.settings.perfMode !== 'extreme') { t.el.classList.remove('tab-pop'); void t.el.offsetWidth; t.el.classList.add('tab-pop'); }
};

/* ------------------------------------------------------------ bookmark star burst */
function nxBurst(anchor, n = 10) {
  if (!anchor || +S.settings.animSpeed === 0 || S.settings.perfMode === 'extreme') return;
  const r = anchor.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'nx-spark';
    p.style.left = cx + 'px'; p.style.top = cy + 'px';
    document.body.appendChild(p);
    const a = (i / n) * Math.PI * 2 + Math.random() * .4, d = 22 + Math.random() * 18;
    p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(.2)`, opacity: 0 }], { duration: dur(620) + 1, easing: 'cubic-bezier(.2,.9,.25,1)' }).onfinish = () => p.remove();
  }
}
const nxToggleBookmarkBase = toggleBookmark;
toggleBookmark = function () {
  const was = active && S.bookmarks.some(b => b.url === active.url);
  nxToggleBookmarkBase();
  if (!was && active && S.bookmarks.some(b => b.url === active.url)) nxBurst($('#btn-star'));
};

/* ------------------------------------------------------------ theme switch: circular reveal */
let nxLastPointer = { x: innerWidth / 2, y: 80 };
document.addEventListener('pointerdown', e => { nxLastPointer = { x: e.clientX, y: e.clientY }; }, true);
function nxReveal(change) {
  const can = document.startViewTransition && active && active.internal && +S.settings.animSpeed > 0 && S.settings.perfMode !== 'extreme';
  if (!can) return change();
  const { x, y } = nxLastPointer;
  const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.documentElement.classList.add('vt');
  const vt = document.startViewTransition(change);
  vt.ready.then(() => document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] }, { duration: dur(650) + 1, easing: 'cubic-bezier(.3,.8,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => { });
  vt.finished.finally(() => document.documentElement.classList.remove('vt'));
}
document.addEventListener('click', e => {
  const card = e.target.closest && e.target.closest('#sec-appearance .theme[data-theme]');
  if (!card) return;
  e.stopImmediatePropagation();
  const k = card.dataset.theme, s = S.settings;
  nxReveal(() => {
    s.theme = k; s.themeCss = '';
    if (THEMES[k]) { s.colors = { ...THEMES[k] }; delete s.colors.name; delete s.colors.style; }
    settingChanged('theme');
    $$('#sec-appearance .theme[data-theme]').forEach(x => x.classList.toggle('on', x === card));
    $$('#sec-appearance [data-color]').forEach(c => { c.value = s.colors[c.dataset.color].slice(0, 7); const code = c.parentElement.querySelector('code'); if (code) code.textContent = c.value; });
  });
}, true);
const nxApplyTheme2 = applyTheme;
applyTheme = function (k) { nxReveal(() => nxApplyTheme2(k)); };

/* ------------------------------------------------------------ menu + palette */
const nxMainMenu2 = mainMenu;
mainMenu = function () {
  nxMainMenu2();
  const m = openPop && openPop.el;
  if (!m) return;
  const ref = [...$$('.mi', m)].find(b => /Plugins & extensions/.test(b.textContent));
  if (!ref) return;
  const mk = (ic, label, k, run) => { const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon(ic)}<span>${esc(label)}</span>${k ? `<span class="k">${k}</span>` : ''}`; b.onclick = () => { closePop(); run(); }; return b; };
  let at = ref;
  const add = b => { at.after(b); at = b; };
  add(mk('key', 'Passwords', '', () => openPage('passwords')));
  const closed = S.closed.filter(c => !/^emi:\/\/newtab/.test(c.url)).slice(-4).reverse();
  if (closed.length) {
    const h = document.createElement('div'); h.className = 'mhead'; h.textContent = 'Recently closed'; add(h);
    closed.forEach(c => add(mk('history', hostOf(c.url) || c.url, '', () => { S.closed.splice(S.closed.lastIndexOf(c), 1); createTab(c.url, { index: c.index }); })));
  }
};
const nxPalette2 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  return [...nxPalette2(), c('Passwords', 'key', '', () => openPage('passwords')), c('Generate a strong password', 'wand', '', async () => { const p = await api.pw.generate(18, true); await api.pw.copyText(p); toast('Strong password copied — clipboard clears in 30 s', 'ok'); }),
    c('Pin / unpin this tab', 'pin', '', () => active && nxPin(active, !active.pinned))];
};

/* ------------------------------------------------------------ boot: restore pinned tabs */
(function nxBoot2() {
  const iv = setInterval(() => {
    if (!S.settings || !tabs.length) return;
    clearInterval(iv);
    api.storeGet().then(d => {
      const urls = Array.isArray(d.pinned) ? d.pinned : [];
      [...urls].reverse().forEach(u => {
        let t = tabs.find(x => x.url === u && !x.pinned);
        if (!t) t = createTab(u, { index: 0, background: true });
        t.pinned = true; t.el.classList.add('pinned');
      });
      if (urls.length) { const pinned = tabs.filter(x => x.pinned), rest = tabs.filter(x => !x.pinned); tabs.splice(0, tabs.length, ...pinned, ...rest); tabs.forEach(x => $('#tabs').appendChild(x.el)); }
    });
    if (active && active.internal === 'settings') renderInternal('settings');
  }, 40);
})();
