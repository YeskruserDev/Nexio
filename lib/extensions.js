'use strict';
/* =====================================================================
   Chrome extensions (experimental): install from the Chrome Web Store
   or load an unpacked folder. Uses Electron's built-in extension support,
   which covers many — but not all — extension APIs.
   ===================================================================== */
const fs = require('fs');
const path = require('path');

function createExtensions({ dir, getSession, chromeVersion, store, save, log = () => { } }) {
  const api = () => { const s = getSession(); return s.extensions || s; }; // Electron 35+ moved these under ses.extensions
  fs.mkdirSync(dir, { recursive: true });

  const list = () => (store.extensions || []);
  const persist = l => { store.extensions = l; save(); };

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
    for (const rec of list()) { const d = await loadOne(rec); if (d) out.push(d); }
    return out;
  }

  function installed() {
    try { return api().getAllExtensions().map(e => describe(e, list().find(r => r.id === e.id))); } catch { return []; }
  }

  // CRX2/CRX3 -> zip offset
  function crxZip(buf) {
    if (buf.slice(0, 4).toString() !== 'Cr24') {
      if (buf[0] === 0x50 && buf[1] === 0x4b) return buf; // already a zip
      throw new Error('Not a Chrome extension file');
    }
    const version = buf.readUInt32LE(4);
    if (version === 3) return buf.slice(12 + buf.readUInt32LE(8));
    if (version === 2) return buf.slice(16 + buf.readUInt32LE(8) + buf.readUInt32LE(12));
    throw new Error('Unsupported extension format');
  }

  function unzipTo(zipBuf, target) {
    const AdmZip = require('adm-zip');
    const zip = new AdmZip(zipBuf);
    const root = path.resolve(target);
    for (const e of zip.getEntries()) {
      // block "zip-slip" path traversal
      const out = path.resolve(root, e.entryName);
      if (!out.startsWith(root + path.sep) && out !== root) throw new Error('Unsafe path in extension archive');
    }
    zip.extractAllTo(root, true);
  }

  async function installFromStore(input, fetchImpl) {
    const m = /([a-p]{32})/.exec(String(input || ''));
    if (!m) throw new Error('Paste a Chrome Web Store link or a 32-letter extension ID');
    const id = m[1];
    const url = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=${chromeVersion}&acceptformat=crx2,crx3&x=id%3D${id}%26uc`;
    const r = await fetchImpl(url);
    if (!r.ok) throw new Error('Download failed (' + r.status + ')');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 100) throw new Error('That extension is not available');
    const target = path.join(dir, id);
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    unzipTo(crxZip(buf), target);
    fs.rmSync(path.join(target, '_metadata'), { recursive: true, force: true });
    try { await api().removeExtension(id); } catch { }
    const rec = { id, path: target, source: 'store' };
    const d = await loadOne(rec);
    if (!d) throw new Error('Nexio could not load this extension (it may need APIs Nexio does not support yet)');
    rec.id = d.id; rec.name = d.name;
    persist([...list().filter(x => x.id !== d.id), rec]);
    return d;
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
    const rec = list().find(x => x.id === id);
    if (rec && rec.source === 'store' && rec.path.startsWith(path.resolve(dir))) fs.rmSync(rec.path, { recursive: true, force: true });
    persist(list().filter(x => x.id !== id));
  }

  return { loadAll, installed, installFromStore, installUnpacked, remove };
}

module.exports = { createExtensions };
