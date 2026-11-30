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
    for (let i = idx - 1; i >= 0; i--) {
      if (['text', 'email', 'tel'].includes(all[i].type)) return all[i];
    }
    return scope.querySelector('input[autocomplete~=username], input[type=email], input[name*=user i], input[name*=email i], input[id*=user i], input[id*=email i]');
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

  function fillField(field, value) {
    const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    nativeValue.set.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  let offered;
  async function offer(field) {
    if (offered?.field === field) return;
    const generated = field.type === 'password' &&
      (field.autocomplete.includes('new-password') || pwFields(field.form).length >= 2);
    const attempt = { field, form: field.form, type: field.type };
    offered = attempt;
    const reply = await ipcRenderer.invoke('guest-password:request-fill', origin, generated).catch(() => null);
    if (offered !== attempt) return;
    offered = undefined;
    if (!reply || document.activeElement !== field || !field.isConnected || field.form !== attempt.form || field.type !== attempt.type) return;

    if (generated) {
      for (const passwordField of field.form ? pwFields(field.form) : [field]) {
        passwordEdited.add(passwordField);
        fillField(passwordField, reply.password);
      }
      return;
    }

    const passwordField = field.type === 'password' ? field : pwFields(field.form)[0];
    if (!vis(passwordField)) return;
    const usernameField = userFieldFor(passwordField);
    if (usernameField && reply.username) fillField(usernameField, reply.username);
    passwordEdited.add(passwordField);
    fillField(passwordField, reply.password);
  }

  function selectField(event) {
    const field = event.target;
    if (!event.isTrusted || !navigator.userActivation.isActive ||
        !(field instanceof HTMLInputElement) || !vis(field)) return;
    const isLogin = field.type === 'password' ||
      (field.type === 'email' || /user|mail|login|account|phone/i.test(field.name + field.id + field.autocomplete)) && pwFields(field.form).length;
    if (isLogin) void offer(field);
  }

  document.addEventListener('click', selectField, true);
  document.addEventListener('keydown', event => {
    if (event.altKey && event.key === 'ArrowDown') selectField(event);
  }, true);
  document.addEventListener('focusin', event => {
    if (offered && event.target !== offered.field) {
      offered = undefined;
      ipcRenderer.send('guest-password:cancel-fill');
    }
  }, true);
}
