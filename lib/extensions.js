'use strict';
const fs = require('fs');
const path = require('path');
const { tmpdir } = require('node:os');
const { MAX_PACKAGE, verifyCrx3, extractStoreExtension, validId } = require('./store-crx');

function storeId(input) {
  if (validId(input)) return input;
  let url;
  if (typeof input === 'string' && input.length < 2048) {
    try { url = new URL(input); } catch {}
  }
  const id = url?.pathname.split('/').filter(Boolean).at(-1);
  if (url?.origin !== 'https://chromewebstore.google.com' || url.username || url.password ||
      !url.pathname.startsWith('/detail/') || !validId(id)) {
    throw new Error('Enter a Chrome Web Store detail link or extension ID');
  }
  return id;
}

function createExtensions({ dir, getSession, getStore, save, verify = verifyCrx3, log = () => { } }) {
  const api = () => { const s = getSession(); return s.extensions || s; }; // Electron 35+ moved these under ses.extensions

  const list = () => { const { extensions } = getStore(); return Array.isArray(extensions) ? extensions.filter(Boolean) : []; };
  const persist = l => { getStore().extensions = l; save(); };
  const activeStore = new Map();
  const archive = id => path.join(dir, id + '.crx');
  let workDir;
  let queue = Promise.resolve();

  function enqueue(operation) {
    const next = queue.then(operation);
    queue = next.catch(() => {});
    return next;
  }

  function discard(folder) {
    try { fs.rmSync(folder, { recursive: true, force: true }); } catch {}
  }

  function stage(bytes, id) {
    const verified = verify(bytes, id);
    workDir ??= fs.mkdtempSync(path.join(tmpdir(), 'nexio-extensions-'));
    const folder = fs.mkdtempSync(path.join(workDir, 'package-'));
    try { return { folder, manifest: extractStoreExtension(verified, folder) }; }
    catch (error) { discard(folder); throw error; }
  }

  function describe(ext, rec) {
    const m = ext.manifest || {};
    const action = m.action || m.browser_action || m.page_action || {};
    const icons = m.icons || action.default_icon || {};
    const iconPath = typeof icons === 'string' ? icons : icons[Object.keys(icons).sort((a, b) => b - a)[0]];
    let name = m.name || ext.name;
    if (/^__MSG_/.test(name || '')) name = rec && rec.name || ext.name;
    return {
      id: ext.id, name, version: m.version || ext.version, description: (m.description || '').replace(/^__MSG_.*__$/, ''),
      popup: action.default_popup ? `chrome-extension://${ext.id}/${action.default_popup}` : null,
      options: m.options_page || (m.options_ui && m.options_ui.page) ? `chrome-extension://${ext.id}/${m.options_page || m.options_ui.page}` : null,
      icon: iconPath ? `chrome-extension://${ext.id}/${iconPath}` : null,
      source: rec ? rec.source : 'unpacked'
    };
  }

  async function loadOne(rec, expectedId) {
    let extension;
    try {
      extension = await api().loadExtension(rec.path, { allowFileAccess: false });
      if (expectedId && extension.id !== expectedId) throw new Error('Electron loaded an unexpected extension ID');
      return describe(extension, rec);
    } catch (error) {
      if (expectedId && extension) {
        try { api().removeExtension(extension.id); } catch {}
      }
      log('extension failed to load: ' + error.message);
      return null;
    }
  }

  async function loadAll() {
    const out = [];
    for (const rec of list()) {
      if (rec.source === 'verified-store' && validId(rec.id)) {
        const file = archive(rec.id);
        let staged;
        try {
          const stat = fs.lstatSync(file);
          if (!stat.isFile() || stat.size > MAX_PACKAGE) continue;
          staged = stage(fs.readFileSync(file), rec.id);
          if (staged.manifest.version !== rec.version) throw new Error('Store package version changed');
          const loaded = await loadOne({ ...rec, path: staged.folder }, rec.id);
          if (!loaded) throw new Error('Electron could not load the verified extension');
          activeStore.set(rec.id, staged.folder);
          out.push(loaded);
        } catch {
          if (staged) discard(staged.folder);
          log('Could not load verified Store extension', rec.id);
        }
      } else if (rec.source === 'unpacked' && typeof rec.path === 'string' && path.isAbsolute(rec.path)) {
        const loaded = await loadOne(rec);
        if (loaded) out.push(loaded);
      }
    }
    return out;
  }

  function installed() {
    try { return api().getAllExtensions().map(e => describe(e, list().find(r => r.id === e.id))); } catch { return []; }
  }

  async function installFromStore(input, download, authorize) {
    const id = storeId(input);
    const oldRecord = list().find(rec => rec.id === id);
    if (oldRecord?.source === 'unpacked') throw new Error('Remove the matching developer extension before installing from the Store');
    const bytes = await download(id);
    const { folder, manifest } = stage(bytes, id);
    const prior = activeStore.get(id);
    const rec = { id, source: 'verified-store', name: manifest.name, version: manifest.version };
    let temporary;
    let activated = false;
    let replaced = false;
    try {
      if (!await authorize(manifest, id)) return null;
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      temporary = fs.mkdtempSync(path.join(dir, '.pending-'));
      const candidate = path.join(temporary, 'package.crx');
      fs.writeFileSync(candidate, bytes, { flag: 'wx', mode: 0o600 });

      if (prior) {
        api().removeExtension(id);
        replaced = true;
      }
      const extension = await loadOne({ ...rec, path: folder }, id);
      if (!extension) throw new Error('Electron could not load this Chrome Web Store extension');
      activated = true;
      fs.renameSync(candidate, archive(id));
      persist([...list().filter(entry => entry.id !== id), rec]);
      activeStore.set(id, folder);
      if (prior) discard(prior);
      return extension;
    } catch (error) {
      if (activated) { try { api().removeExtension(id); } catch {} }
      if (replaced && !await loadOne({ ...oldRecord, path: prior }, id)) {
        throw new Error('The update failed and the previous extension could not be reloaded');
      }
      throw error;
    } finally {
      if (temporary) discard(temporary);
      if (activeStore.get(id) !== folder) discard(folder);
    }
  }

  async function installUnpacked(folder) {
    if (!fs.existsSync(path.join(folder, 'manifest.json'))) throw new Error('That folder has no manifest.json');
    const rec = { path: folder, source: 'unpacked' };
    const d = await loadOne(rec);
    if (!d) throw new Error('Nexio could not load this extension');
    rec.id = d.id; rec.name = d.name;
    persist([...list().filter(x => x.id !== d.id), rec]);
    return d;
  }

  function remove(id) {
    if (!validId(id)) return false;
    const folder = activeStore.get(id);
    if (api().getExtension(id)) api().removeExtension(id);
    if (list().some(rec => rec.source === 'verified-store' && rec.id === id)) {
      fs.rmSync(archive(id), { force: true });
    }
    activeStore.delete(id);
    if (folder) discard(folder);
    persist(list().filter(x => x.id !== id));
    return true;
  }

  return {
    loadAll: () => enqueue(loadAll), installed,
    installFromStore: (...args) => enqueue(() => installFromStore(...args)),
    installUnpacked: folder => enqueue(() => installUnpacked(folder)),
    remove: id => enqueue(() => remove(id)),
    close: () => { if (workDir) discard(workDir); }
  };
}

module.exports = { createExtensions };
