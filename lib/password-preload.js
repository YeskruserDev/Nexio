'use strict';

const { ipcRenderer } = require('electron');

// made by kaffein your local tech furry dude
// This preload owns the credential IPC. The page gets no bridge into it.
if (process.isMainFrame && location.protocol === 'https:' &&
    !['accounts.google.com', 'accounts.youtube.com'].includes(location.hostname)) {
  const origin = location.origin;
  const vis = el => el && el.offsetParent !== null && !el.disabled && el.type !== 'hidden';
  const pwFields = root => [...(root || document).querySelectorAll('input[type=password]')].filter(vis);
  const userFieldFor = (pw) => {
    const scope = pw.form || document;
    const all = [...scope.querySelectorAll('input')].filter(vis);
    const idx = all.indexOf(pw);
    for (let i = idx - 1; i >= 0; i--) { const t = (all[i].type || 'text').toLowerCase(); if (['text', 'email', 'tel', ''].includes(t)) return all[i]; }
    return document.querySelector('input[autocomplete~=username], input[type=email], input[name*=user i], input[name*=email i], input[id*=user i], input[id*=email i]');
  };
  let lastUser = '';
  const grab = root => {
    const pws = pwFields(root).filter(p => p.value);
    if (!pws.length) return;
    const pw = pws.length >= 2 && pws[pws.length - 1].value === pws[pws.length - 2].value ? pws[pws.length - 1] : pws[0];
    const u = userFieldFor(pw);
    const username = (u && u.value) || lastUser || '';
    if (passwordEdited.has(pw) && pw.value.length <= 1024) {
      ipcRenderer.send('guest-password:save', origin, username.slice(0, 300), pw.value);
    }
  };
  const passwordEdited = new WeakSet();
  document.addEventListener('input', e => {
    const el = e.target;
    if (!e.isTrusted || !(el instanceof HTMLInputElement)) return;
    if (el.type === 'password') passwordEdited.add(el);
    else if (el.value && /user|mail|login|name|phone/i.test(el.name + el.id + el.autocomplete + el.type)) {
      lastUser = el.value;
    }
  }, true);
  document.addEventListener('submit', e => {
    if (e.isTrusted && navigator.userActivation.isActive) grab(e.target);
  }, true);
  document.addEventListener('keydown', e => {
    if (e.isTrusted && e.key === 'Enter' && navigator.userActivation.isActive &&
        e.target instanceof HTMLInputElement && e.target.form) grab(e.target.form);
  }, true);
  document.addEventListener('click', e => {
    if (!e.isTrusted || !navigator.userActivation.isActive) return;
    const button = e.target.closest?.('button, input[type=submit], [role=button]');
    if (button && button.type !== 'button' && button.type !== 'reset') grab(button.closest('form') || document);
  }, true);

  const setVal = (el, v) => {
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    el.focus(); d.set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  let focusEl = null;
  const fill = (u, p) => {
    const pw = (focusEl && focusEl.type === 'password' ? focusEl : null) || pwFields()[0];
    if (!pw) return false;
    const uf = userFieldFor(pw);
    if (uf && u) setVal(uf, u);
    passwordEdited.add(pw);
    setVal(pw, p);
    hide();
    return true;
  };
  async function choose(el, id) {
    const result = await ipcRenderer.invoke('guest-password:fill', origin, id).catch(() => null);
    if (!result || document.activeElement !== el || !el.isConnected) return;
    if (id === null) {
      const fields = el.form ? pwFields(el.form) : [el];
      for (const field of fields) {
        passwordEdited.add(field);
        setVal(field, result.password);
      }
      hide();
    } else {
      fill(result.username, result.password);
    }
  }

  // ---- dropdown (closed shadow DOM so the page can't read it)
  let host = null, box = null;
  const hide = () => { if (host) host.style.display = 'none'; };
  const isUserish = el => el && el.tagName === 'INPUT' && vis(el) && el.type !== 'password' && (/user|mail|login|account|phone/i.test((el.name || '') + (el.id || '') + (el.autocomplete || '')) || el.type === 'email') && pwFields(el.form || document).length;
  const isNewPw = el => el.type === 'password' && (/new-password/i.test(el.autocomplete || '') || pwFields(el.form || document).length >= 2);
  async function show(el) {
    hide();
    const accounts = await ipcRenderer.invoke('guest-password:accounts', origin).catch(() => null);
    if (!accounts || focusEl !== el || document.activeElement !== el) return;
    const items = [];
    if (accounts.length && !isNewPw(el)) accounts.forEach(a => items.push({ label: a.u || '(no username)', sub: '••••••••', act: () => choose(el, a.id) }));
    if (el.type === 'password' && isNewPw(el)) items.push({ label: 'Use a strong password', sub: 'Nexio makes one and saves it', act: () => choose(el, null) });
    if (!items.length) return hide();
    if (!host) {
      host = document.createElement('nexio-autofill');
      host.style.cssText = 'position:fixed;z-index:2147483647;display:none;';
      const sr = host.attachShadow({ mode: 'closed' });
      sr.innerHTML = '<style>.b{font:13px system-ui,sans-serif;background:#141418;color:#eee;border:1px solid #2c2c33;border-radius:12px;padding:6px;min-width:240px;box-shadow:0 18px 40px -12px rgba(0,0,0,.6);animation:i .18s cubic-bezier(.2,.9,.25,1)}@keyframes i{from{opacity:0;transform:translateY(-6px) scale(.97)}}.h{display:flex;align-items:center;gap:6px;font-size:11px;color:#9a9aa6;padding:4px 8px 6px;letter-spacing:.04em}.h i{width:8px;height:8px;border-radius:50%;background:linear-gradient(135deg,#8b7bff,#22d3ee)}.r{display:flex;flex-direction:column;padding:8px 10px;border-radius:8px;cursor:pointer}.r:hover{background:#22222a}.r b{font-weight:600}.r s{text-decoration:none;color:#8a8a96;font-size:11.5px}</style><div class="b"></div>';
      box = sr.querySelector('.b');
      document.documentElement.appendChild(host);
    }
    box.innerHTML = '<div class="h"><i></i>NEXIO PASSWORDS</div>';
    items.forEach(it => { const r = document.createElement('div'); r.className = 'r'; r.innerHTML = '<b></b><s></s>'; r.firstChild.textContent = it.label; r.lastChild.textContent = it.sub; r.addEventListener('mousedown', e => {
      e.preventDefault();
      if (e.isTrusted && e.button === 0 && navigator.userActivation.isActive) it.act();
    }); box.appendChild(r); });
    const rc = el.getBoundingClientRect();
    host.style.left = Math.max(4, Math.min(rc.left, innerWidth - 260)) + 'px';
    host.style.top = Math.min(rc.bottom + 6, innerHeight - 40) + 'px';
    host.style.display = 'block';
  }
  document.addEventListener('focusin', e => { const el = e.target; if (el && el.tagName === 'INPUT' && (el.type === 'password' || isUserish(el))) { focusEl = el; show(el); } else { focusEl = null; hide(); } }, true);
  document.addEventListener('mousedown', e => { if (host && !host.contains(e.target) && e.target !== focusEl) hide(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); }, true);
  addEventListener('scroll', hide, true);
}
