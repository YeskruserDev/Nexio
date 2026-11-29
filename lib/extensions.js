'use strict';
// Explicit developer loading uses Electron's unpacked extension support.
const fs = require('fs');
const path = require('path');

function createExtensions({ getSession, getStore, save, log = () => { } }) {
  const api = () => { const s = getSession(); return s.extensions || s; }; // Electron 35+ moved these under ses.extensions

  const list = () => { const { extensions } = getStore(); return Array.isArray(extensions) ? extensions.filter(Boolean) : []; };
  const persist = l => { getStore().extensions = l; save(); };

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

  async function loadOne(rec) {
    try {
      const ext = await api().loadExtension(rec.path, { allowFileAccess: false });
      return describe(ext, rec);
    } catch (e) { log('extension failed to load: ' + rec.path + ' ' + e.message); return null; }
  }

  async function loadAll() {
    const out = [];
    for (const rec of list()) {
      if (rec.source !== 'unpacked' || typeof rec.path !== 'string' || !path.isAbsolute(rec.path)) continue;
      const loaded = await loadOne(rec);
      if (loaded) out.push(loaded);
    }
    return out;
  }

  function installed() {
    try { return api().getAllExtensions().map(e => describe(e, list().find(r => r.id === e.id))); } catch { return []; }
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

  async function remove(id) {
    try { await api().removeExtension(id); } catch { }
    persist(list().filter(x => x.id !== id));
  }

  return { loadAll, installed, installUnpacked, remove };
}

module.exports = { createExtensions };
