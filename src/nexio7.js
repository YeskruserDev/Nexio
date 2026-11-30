'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.7 — the code viewer: Nexio's own view-source page with syntax
   highlighting, virtual scrolling for huge files, search, pretty print,
   word wrap, clickable links, copy and save
   ===================================================================== */

PAGES.source = { title: 'Source', icon: 'code' };
Object.assign(DEFAULT_SETTINGS, { srcWrap: false, srcFont: 13 });
Object.assign(I, {
  wrap: '<path d="M4 6h16M4 12h13a3 3 0 0 1 0 6h-4M4 18h6M13 16l-2 2 2 2"/>',
  braces: '<path d="M8 4c-2 0-3 1-3 3v2c0 1.5-1 2.5-2 3 1 .5 2 1.5 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1.5 1 2.5 2 3-1 .5-2 1.5-2 3v2c0 2-1 3-3 3"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
  hash: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>'
});

/* ------------------------------------------------------------ highlighter: tokens -> one HTML string per line */
function nxSvEmitter() {
  const lines = []; let cur = '';
  const add = (cls, text, extra = '') => {
    const parts = text.split('\n');
    for (let k = 0; k < parts.length; k++) {
      if (k) { lines.push(cur); cur = ''; }
      const p = parts[k];
      if (!p) continue;
      cur += cls ? `<span class="${cls}"${extra}>${esc(p)}</span>` : esc(p);
    }
  };
  return { add, raw: html => { cur += html; }, done: () => { lines.push(cur); return lines; } };
}
const NX_JS_RE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|`(?:\\[\s\S]|[^`\\])*`?)|\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|import|from|export|default|try|catch|finally|throw|typeof|instanceof|in|of|await|async|yield|this|super|null|undefined|true|false|void|delete|static)\b|(\b0x[\da-fA-F]+\b|\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)|([{}()[\];,.])|([+\-*/%=&|!?:^~<>]+)|(\s+)|([\s\S])/g;
const NX_JS_CLS = [null, 'c-com', 'c-str', 'c-kw', 'c-num', 'c-fn', '', 'c-pun', 'c-op', '', ''];
function nxHlJS(src, E) {
  NX_JS_RE.lastIndex = 0;
  let m;
  while ((m = NX_JS_RE.exec(src))) {
    let g = 1; while (m[g] === undefined) g++;
    E.add(NX_JS_CLS[g], m[0]);
  }
}
const NX_CSS_RE = /(\/\*[\s\S]*?(?:\*\/|$))|("(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?)|(@[\w-]+)|(#[\da-fA-F]{3,8}\b)|(-?(?:\d*\.)?\d+(?:%|[a-zA-Z]+)?)|(!important)|([{}])|([();:,>+~])|(\s+)|([^\s{}();:,"'\/#@!]+|[\s\S])/g;
function nxHlCSS(src, E) {
  NX_CSS_RE.lastIndex = 0;
  let m, depth = 0, prop = true;
  while ((m = NX_CSS_RE.exec(src))) {
    const v = m[0];
    if (m[1]) E.add('c-com', v);
    else if (m[2]) E.add('c-str', v);
    else if (m[3]) E.add('c-kw', v);
    else if (m[4]) { E.add('c-num', v); E.raw(`<i class="sv-sw" style="background:${v}"></i>`); }
    else if (m[5]) E.add('c-num', v);
    else if (m[6]) E.add('c-kw', v);
    else if (m[7]) { E.add('c-pun', v); depth += v === '{' ? 1 : -1; if (depth < 0) depth = 0; prop = true; }
    else if (m[8]) { E.add('c-pun', v); if (v === ';') prop = true; if (v === ':' && depth > 0) prop = false; }
    else if (m[9]) E.add('', v);
    else E.add(depth > 0 ? (prop ? 'c-attr' : 'c-val') : 'c-tag', v);
  }
}
function nxHlHTML(src, E, base) {
  const low = src.toLowerCase(), n = src.length;
  let i = 0;
  const text = s => { const re = /&[#\w]+;/g; let last = 0, m; while ((m = re.exec(s))) { if (m.index > last) E.add('', s.slice(last, m.index)); E.add('c-ent', m[0]); last = m.index + m[0].length; } if (last < s.length) E.add('', s.slice(last)); };
  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { text(src.slice(i)); break; }
    if (lt > i) text(src.slice(i, lt));
    i = lt;
    if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i + 4), end = e < 0 ? n : e + 3; E.add('c-com', src.slice(i, end)); i = end; continue; }
    if (src[i + 1] === '!' || src[i + 1] === '?') { const e = src.indexOf('>', i), end = e < 0 ? n : e + 1; E.add('c-doc', src.slice(i, end)); i = end; continue; }
    const m = /^<\/?([A-Za-z][\w:.-]*)/.exec(src.substr(i, 80));
    if (!m) { E.add('', '<'); i++; continue; }
    const closing = src[i + 1] === '/', tag = m[1].toLowerCase();
    E.add('c-pun', closing ? '</' : '<'); E.add('c-tag', m[1]); i += m[0].length;
    while (i < n) {
      const c = src[i];
      if (c === '>') { E.add('c-pun', '>'); i++; break; }
      if (c === '/' && src[i + 1] === '>') { E.add('c-pun', '/>'); i += 2; break; }
      if (/\s/.test(c)) { let j = i; while (j < n && /\s/.test(src[j])) j++; E.add('', src.slice(i, j)); i = j; continue; }
      const an = /^[^\s=>\/"']+/.exec(src.substr(i, 200));
      if (!an) { E.add('', c); i++; continue; }
      const name = an[0]; E.add('c-attr', name); i += name.length;
      const eq = /^\s*=\s*/.exec(src.substr(i, 40));
      if (!eq) continue;
      E.add('c-pun', eq[0]); i += eq[0].length;
      let val;
      if (src[i] === '"' || src[i] === "'") { const e = src.indexOf(src[i], i + 1), end = e < 0 ? n : e + 1; val = src.slice(i, end); }
      else { const v = /^[^\s>]+/.exec(src.substr(i, 4000)); val = v ? v[0] : ''; }
      i += val.length;
      const ln = name.toLowerCase(), bare = val.replace(/^["']|["']$/g, '');
      let abs = null;
      if (/^(href|src|action|poster|data-src)$/.test(ln) && bare && !/^(javascript|data|mailto|#)/i.test(bare)) { try { abs = new URL(bare.replace(/&amp;/g, '&'), base).href; } catch { } }
      if (abs) E.add('c-str sv-link', val, ` data-u="${esc(abs)}" title="Click: view its source · Ctrl+click: open it"`);
      else E.add('c-str', val);
    }
    if (!closing && (tag === 'script' || tag === 'style')) {
      const close = low.indexOf('</' + tag, i), end = close < 0 ? n : close;
      const body = src.slice(i, end);
      if (tag === 'script') nxHlJS(body, E); else nxHlCSS(body, E);
      i = end;
    }
  }
}
function nxSvLang(type, url, text) {
  const ext = ((url || '').split(/[?#]/)[0].match(/\.(\w+)$/) || [])[1] || '';
  if (/json/.test(type) || ext === 'json' || ext === 'map') return 'json';
  if (/javascript|ecmascript/.test(type) || /^(m?js|cjs|ts)$/.test(ext)) return 'js';
  if (/css/.test(type) || ext === 'css') return 'css';
  if (/html|xml|svg/.test(type) || /^(html?|xml|svg)$/.test(ext) || /^\s*</.test(text)) return 'html';
  return 'text';
}
function nxSvHighlight(text, lang, base) {
  const E = nxSvEmitter();
  const big = text.length > 3 * 1024 * 1024;
  if (big || lang === 'text') E.add('', text);
  else if (lang === 'html') nxHlHTML(text, E, base);
  else if (lang === 'css') nxHlCSS(text, E);
  else nxHlJS(text, E);
  return E.done();
}

/* ------------------------------------------------------------ pretty print */
function nxPrettyCode(text, lang) {
  if (lang === 'json') { try { return JSON.stringify(JSON.parse(text), null, 2); } catch { } }
  if (lang === 'html') {
    const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr|!doctype)$/i;
    const parts = text.replace(/>\s*</g, '>\n<').split('\n');
    let depth = 0;
    return parts.map(line => {
      const s = line.trim();
      if (!s) return '';
      const close = /^<\//.test(s), open = /^<([A-Za-z][\w-]*)/.exec(s);
      if (close) depth = Math.max(0, depth - 1);
      const out = '  '.repeat(depth) + s;
      if (open && !close && !VOID.test(open[1]) && !/\/>$/.test(s) && !new RegExp('</' + open[1] + '\\s*>\\s*$', 'i').test(s)) depth++;
      return out;
    }).join('\n');
  }
  // js / css: re-flow around braces and semicolons, leaving strings and comments alone
  const re = lang === 'css' ? NX_CSS_RE : NX_JS_RE;
  re.lastIndex = 0;
  let out = '', depth = 0, paren = 0, pend = false, m;
  const stack = [];
  const nl = () => { out = out.replace(/[ \t]+$/, '') + '\n' + '  '.repeat(depth); };
  while ((m = re.exec(text))) {
    const v = m[0];
    if (/^\s+$/.test(v)) { if (!pend && !/\s$/.test(out)) out += ' '; continue; }
    // after a closing brace, glue on ; , ) ] . else catch finally instead of starting a new line
    if (pend) { pend = false; if (/^[;,)\].]$/.test(v)) { out += v; if (v === ';' && paren === 0) nl(); else if (v === ',') { if (paren === 0) nl(); } continue; } if (/^(else|catch|finally|while)$/.test(v)) { out += ' ' + v; continue; } if (v !== '}') nl(); }
    if (v === '(' || v === '[') paren++;
    if (v === ')' || v === ']') paren = Math.max(0, paren - 1);
    if (v === '{') { out = out.replace(/\s*$/, '') + ' {'; depth++; stack.push(paren); paren = 0; nl(); continue; }
    if (v === '}') { depth = Math.max(0, depth - 1); paren = stack.length ? stack.pop() : 0; if (/\{\s*$/.test(out)) out = out.replace(/\s*$/, '') + '}'; else { nl(); out += '}'; } pend = true; continue; }
    if (v === ';' && paren === 0) { out += ';'; nl(); continue; }
    if (v.startsWith('//')) { out += v; nl(); continue; }
    out += v;
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/* ------------------------------------------------------------ opening the viewer */
let nxPendingSrc = null;
function nxOpenSource(url, o = {}) {
  if (o.google || active?.google) return toast('Page source is unavailable in Google session tabs');
  if (!/^https?:/i.test(url || '')) return toast('Only web pages can be shown in the code viewer');
  nxPendingSrc = { url, incognito: !!o.incognito };
  if (o.here && active) { navigate(active, 'view-source:' + url); }
  else createTab('emi://source', { afterActive: true, incognito: !!o.incognito });
}
viewSource = function () {
  const t = active;
  if (!t || t.internal) return toast('Open a web page first');
  if (!/^https?:/.test(t.url)) return toast('Only web pages have source to show');
  nxOpenSource(t.url, { incognito: t.incognito });
};
SC['ctrl+u'] = () => viewSource();
const nxNavigate7 = navigate;
navigate = function (t, input, deferLoad) {
  const m = /^\s*view-source:(.+)$/i.exec(String(input || ''));
  if (m) {
    const url = resolveInput(m[1]);
    if (t.internal === 'source' && t.srcUrl && t.srcUrl !== url) (t.srcBack = t.srcBack || []).push(t.srcUrl);
    t.srcUrl = url; t.srcData = null; t.svTop = 0;
    return nxNavigate7(t, 'emi://source');
  }
  return nxNavigate7(t, input, deferLoad);
};
const nxUpdateOmni7 = updateOmni;
updateOmni = function () {
  nxUpdateOmni7();
  const t = active;
  if (t && t.internal === 'source' && t.srcUrl && document.activeElement !== $('#url')) $('#url').value = 'view-source:' + t.srcUrl;
};

/* ------------------------------------------------------------ the viewer page */
const NX_SV_CHUNK = 200;
const nxRenderInternal7 = renderInternal;
renderInternal = function (name) {
  if (name !== 'source') { if (window.nxSvCleanup) nxSvCleanup(); return nxRenderInternal7(name); }
  const el = $('#internal');
  clearInterval(clockTimer);
  el.scrollTop = 0;
  const t = active;
  if (nxPendingSrc && t && !t.srcUrl) { t.srcUrl = nxPendingSrc.url; }
  nxPendingSrc = null;
  nxRenderSource(el, t);
};
function nxSvCleanup() { try { CSS.highlights && CSS.highlights.clear(); } catch { } }
async function nxRenderSource(el, t) {
  nxSvCleanup();
  if (!t.srcUrl) {
    el.innerHTML = `<div class="sv-page"><div class="sv-empty">${nxSvBadge()}<h2>Code viewer</h2><p>Paste a web address to see its source code.</p><form class="sv-go"><input class="inp" placeholder="https://example.com" spellcheck="false"><button class="btn primary">${icon('fwd')}View source</button></form></div></div>`;
    nxBindDevEgg($('.sv-ic', el), 'assets/slop/slop.png', 'Slop, a white cartoon cat, smoking');
    hydrateIcons(el);
    const f = $('.sv-go', el);
    f.onsubmit = e => { e.preventDefault(); const v = $('input', f).value.trim(); if (v) { t.srcUrl = resolveInput(v); t.srcData = null; nxRenderSource(el, t); updateOmni(); } };
    setTimeout(() => $('input', f).focus(), 40);
    return;
  }
  const host = hostOf(t.srcUrl) || t.srcUrl;
  t.title = 'Source · ' + host; updateTab(t);
  if (!t.srcData) {
    el.innerHTML = `<div class="sv-page"><div class="sv-loading"><span class="spinner"></span>Loading the source of ${esc(host)}…</div></div>`;
    const r = await api.pageSource(t.srcUrl, t.incognito).catch(e => ({ error: String(e) }));
    if (active !== t || t.internal !== 'source') return;
    if (r.error) {
      el.innerHTML = `<div class="sv-page"><div class="sv-empty">${icon('alert')}<h2>Couldn’t load the source</h2><p>${esc(r.error)}</p><button class="btn" id="sv-retry">${icon('reload')}Try again</button></div></div>`;
      hydrateIcons(el); $('#sv-retry', el).onclick = () => nxRenderSource(el, t); return;
    }
    t.srcData = { ...r, lang: nxSvLang(r.type, r.url, r.text), pretty: false };
  }
  nxSvMount(el, t);
}
function nxSvPrepare(d) {
  const text = d.pretty ? (d.prettyText || (d.prettyText = nxPrettyCode(d.text, d.lang))) : d.text;
  const key = d.pretty ? 'p' : 'r';
  if (!d.cache) d.cache = {};
  if (!d.cache[key]) {
    const t0 = performance.now();
    d.cache[key] = { raw: text.split('\n'), html: nxSvHighlight(text, d.lang, d.url), ms: performance.now() - t0 };
  }
  return d.cache[key];
}
function nxSvBadge() {
  return `<button type="button" class="sv-ic dev-egg-trigger" title="Code viewer" aria-label="Show the code viewer easter egg">${icon('code')}</button>`;
}
function nxSvMount(el, t) {
  const d = t.srcData, s = S.settings;
  const view = nxSvPrepare(d);
  const N = view.raw.length;
  const kb = d.size > 1048576 ? (d.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(d.size / 1024)) + ' KB';
  const LANG = { html: 'HTML', js: 'JavaScript', css: 'CSS', json: 'JSON', text: 'Text' }[d.lang];
  el.innerHTML = `<div class="sv-page ${s.srcWrap ? 'wrap' : ''}" style="--svf:${s.srcFont}px">
    <div class="sv-bar">
      ${nxSvBadge()}
      <div class="sv-title"><b title="${esc(d.url)}">${esc(nxPretty7Url(d.url))}</b><small><span class="sv-chip">${LANG}</span>${N.toLocaleString()} lines · ${kb}${d.status && d.status >= 400 ? ` · <span class="sv-bad">HTTP ${d.status}</span>` : ''}${d.truncated ? ' · first 8 MB' : ''}</small></div>
      <div class="sv-tools">
        <button class="icon-btn ${s.srcWrap ? 'on' : ''}" data-a="wrap" title="Word wrap (Alt+Z)">${icon('wrap')}</button>
        ${d.lang !== 'text' ? `<button class="icon-btn ${d.pretty ? 'on' : ''}" data-a="pretty" title="Pretty print">${icon('braces')}</button>` : ''}
        <button class="icon-btn" data-a="smaller" title="Smaller text">${icon('zoomout')}</button>
        <button class="icon-btn" data-a="bigger" title="Bigger text">${icon('zoomin')}</button>
        <button class="icon-btn" data-a="goto" title="Go to line (Ctrl+G)">${icon('hash')}</button>
        <button class="icon-btn" data-a="find" title="Find (Ctrl+F)">${icon('search')}</button>
        <span class="sv-sep"></span>
        <button class="btn sm" data-a="copy">${icon('copy')}Copy</button>
        <button class="btn sm" data-a="save">${icon('save')}Save</button>
        <button class="btn sm" data-a="open">${icon('globe')}Open page</button>
        <button class="icon-btn" data-a="reload" title="Reload source">${icon('reload')}</button>
      </div>
    </div>
    <div class="sv-find"><span>${icon('search')}</span><input id="sv-q" placeholder="Find in source" spellcheck="false"><button class="sv-case" data-a="case" title="Match case">Aa</button><span id="sv-count">0/0</span><button class="icon-btn" data-a="prev" title="Previous (Shift+Enter)">${icon('up')}</button><button class="icon-btn" data-a="next" title="Next (Enter)">${icon('down')}</button><button class="icon-btn" data-a="closefind" title="Close (Esc)">${icon('x')}</button></div>
    <div class="sv-scroll" tabindex="0"><div class="sv-code" style="--gw:${String(N).length + 1}ch"></div></div>
  </div>`;
  nxBindDevEgg($('.sv-ic', el), 'assets/slop/slop.png', 'Slop, a white cartoon cat, smoking');
  hydrateIcons(el);
  const page = $('.sv-page', el), scroller = $('.sv-scroll', el), code = $('.sv-code', el);
  const LH = () => Math.round((+S.settings.srcFont || 13) * 1.55);
  page.style.setProperty('--svlh', LH() + 'px');
  // chunks with content-visibility: only what you scroll to is ever built
  const chunks = [];
  for (let a = 0; a < N; a += NX_SV_CHUNK) {
    const c = document.createElement('div');
    c.className = 'sv-chunk'; c.dataset.a = a;
    const n = Math.min(NX_SV_CHUNK, N - a);
    c.style.height = n * LH() + 'px';
    code.appendChild(c); chunks.push(c);
  }
  const fill = c => {
    if (c.dataset.f) return;
    const a = +c.dataset.a, b = Math.min(N, a + NX_SV_CHUNK);
    let h = '';
    for (let k = a; k < b; k++) h += `<div class="sv-l" data-n="${k + 1}"><span class="sv-n">${k + 1}</span><span class="sv-t">${view.html[k] || ''}</span></div>`;
    c.innerHTML = h; c.dataset.f = 1; c.style.height = '';
    c.style.containIntrinsicSize = `auto ${(b - a) * LH()}px`;
  };
  // draw only the blocks near the viewport (worked out from scroll position: observers misfire inside the zoomed page)
  let raf = 0;
  const visible = () => {
    raf = 0;
    if (!scroller.isConnected) return;
    const top = scroller.scrollTop - 1500, bot = scroller.scrollTop + scroller.clientHeight + 1500;
    let any = false;
    for (const c of chunks) { if (c.dataset.f) continue; const y = c.offsetTop; if (y > bot) break; if (y + c.offsetHeight >= top) { fill(c); any = true; } }
    if (any) paintHits();
  };
  scroller.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(visible); }, { passive: true });
  new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(visible); }).observe(scroller);
  requestAnimationFrame(visible);
  const lineEl = n => { const c = chunks[Math.floor((n - 1) / NX_SV_CHUNK)]; if (!c) return null; fill(c); return c.querySelector(`.sv-l[data-n="${n}"]`); };
  const goLine = (n, sel = true) => {
    n = Math.max(1, Math.min(N, n | 0));
    const l = lineEl(n); if (!l) return;
    requestAnimationFrame(() => requestAnimationFrame(visible));
    if (sel) { $$('.sv-l.sel', code).forEach(x => x.classList.remove('sel')); l.classList.add('sel'); }
    const top = l.offsetTop - scroller.clientHeight / 2 + LH();
    scroller.scrollTo({ top: Math.max(0, top), behavior: Math.abs(scroller.scrollTop - top) > 4000 ? 'auto' : 'smooth' });
    return l;
  };
  // clicks: line numbers select, links open
  code.addEventListener('click', e => {
    const lk = e.target.closest('.sv-link');
    if (lk) { if (e.ctrlKey || e.metaKey) createTab(lk.dataset.u, { afterActive: true, background: true, incognito: t.incognito }); else navigate(t, 'view-source:' + lk.dataset.u); return; }
    const num = e.target.closest('.sv-n');
    if (num) { const l = num.parentElement; const was = l.classList.contains('sel'); $$('.sv-l.sel', code).forEach(x => x.classList.remove('sel')); if (!was) l.classList.add('sel'); }
  });
  code.addEventListener('auxclick', e => { const lk = e.target.closest('.sv-link'); if (lk && e.button === 1) { e.preventDefault(); createTab(lk.dataset.u, { afterActive: true, background: true, incognito: t.incognito }); } });

  /* ---- find: CSS Custom Highlight API, so the code is never re-rendered while you search */
  const q = $('#sv-q', el), count = $('#sv-count', el);
  let hits = [], cur = -1, caseOn = false;
  const search = () => {
    hits = []; cur = -1;
    const needle = q.value;
    if (needle) {
      const nd = caseOn ? needle : needle.toLowerCase();
      for (let k = 0; k < N && hits.length < 20000; k++) {
        const line = caseOn ? view.raw[k] : view.raw[k].toLowerCase();
        let p = line.indexOf(nd);
        while (p >= 0 && hits.length < 20000) { hits.push([k + 1, p, needle.length]); p = line.indexOf(nd, p + Math.max(1, nd.length)); }
      }
      const top = Math.floor(scroller.scrollTop / LH()) + 1;
      cur = hits.findIndex(h => h[0] >= top); if (cur < 0 && hits.length) cur = 0;
    }
    jump(0);
  };
  const rangeFor = (l, col, len) => {
    const tEl = l && l.querySelector('.sv-t'); if (!tEl) return null;
    const w = document.createTreeWalker(tEl, NodeFilter.SHOW_TEXT);
    let pos = 0, r = null, nd;
    while ((nd = w.nextNode())) {
      const L = nd.nodeValue.length;
      if (!r && col < pos + L) { r = new Range(); r.setStart(nd, col - pos); }
      if (r && col + len <= pos + L) { r.setEnd(nd, col + len - pos); return r; }
      pos += L;
    }
    return null;
  };
  function paintHits() {
    if (!window.CSS || !CSS.highlights || typeof Highlight !== 'function') return;
    CSS.highlights.delete('sv-hit'); CSS.highlights.delete('sv-cur');
    if (!hits.length) return;
    const all = new Highlight(), one = new Highlight();
    const c0 = cur >= 0 ? hits[cur][0] : 1;
    for (let k = 0; k < hits.length; k++) {
      const [n, col, len] = hits[k];
      if (Math.abs(n - c0) > 600) continue;
      const c = chunks[Math.floor((n - 1) / NX_SV_CHUNK)];
      if (!c || !c.dataset.f) continue;
      const r = rangeFor(c.querySelector(`.sv-l[data-n="${n}"]`), col, len);
      if (r) (k === cur ? one : all).add(r);
    }
    CSS.highlights.set('sv-hit', all); CSS.highlights.set('sv-cur', one);
  }
  function jump(d) {
    if (!hits.length) { count.textContent = q.value ? 'No results' : '0/0'; count.classList.toggle('none', !!q.value); paintHits(); return; }
    cur = (cur + d + hits.length) % hits.length;
    count.textContent = `${cur + 1}/${hits.length}${hits.length >= 20000 ? '+' : ''}`; count.classList.remove('none');
    goLine(hits[cur][0], false);
    paintHits();
  }
  let qT = null;
  q.oninput = () => { clearTimeout(qT); qT = setTimeout(search, N > 20000 ? 160 : 60); };
  q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); jump(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') { e.preventDefault(); closeF(); } };
  const openF = () => { page.classList.add('finding'); q.focus(); q.select(); if (q.value) search(); };
  const closeF = () => { page.classList.remove('finding'); hits = []; cur = -1; paintHits(); scroller.focus(); };
  t.svFind = openF;

  /* ---- toolbar */
  const act = async a => {
    if (a === 'wrap') { S.settings.srcWrap = !S.settings.srcWrap; saveSettings(); return nxSvRemount(el, t); }
    if (a === 'pretty') { d.pretty = !d.pretty; if (d.pretty && !d.prettyText) toast('Formatting…', '', 1200, 'svp'); setTimeout(() => nxSvRemount(el, t), 30); return; }
    if (a === 'smaller' || a === 'bigger') { S.settings.srcFont = Math.max(10, Math.min(22, (+S.settings.srcFont || 13) + (a === 'bigger' ? 1 : -1))); saveSettings(); return nxSvRemount(el, t); }
    if (a === 'goto') { const r = await modal('Go to line', [{ label: `Line (1–${N.toLocaleString()})`, placeholder: '1' }], 'Go'); if (r && r[0]) goLine(parseInt(r[0], 10)); return; }
    if (a === 'find') return page.classList.contains('finding') ? closeF() : openF();
    if (a === 'copy') { await navigator.clipboard.writeText(view.raw.join('\n')); return toast(`Copied ${N.toLocaleString()} lines`, 'ok'); }
    if (a === 'save') { const ext = { html: 'html', js: 'js', css: 'css', json: 'json', text: 'txt' }[d.lang]; const base = (new URL(d.url).pathname.split('/').pop() || hostOf(d.url) || 'source').replace(/\.\w+$/, ''); if (await api.saveFile(`${base || 'source'}.${ext}`, view.raw.join('\n'))) toast('Saved', 'ok'); return; }
    if (a === 'open') return createTab(d.url, { afterActive: true, incognito: t.incognito });
    if (a === 'reload') { t.srcData = null; return nxRenderSource(el, t); }
    if (a === 'case') { caseOn = !caseOn; $('[data-a=case]', el).classList.toggle('on', caseOn); return search(); }
    if (a === 'next') return jump(1);
    if (a === 'prev') return jump(-1);
    if (a === 'closefind') return closeF();
  };
  $$('[data-a]', el).forEach(b => b.onclick = () => act(b.dataset.a));
  page.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key.toLowerCase() === 'g') { e.preventDefault(); act('goto'); }
    if (e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); act('wrap'); }
    if (e.key === 'Escape' && page.classList.contains('finding')) { e.preventDefault(); e.stopPropagation(); closeF(); }
  });
  // keep the scroll position across re-mounts (wrap / font / pretty)
  if (t.svTop) scroller.scrollTop = t.svTop;
  scroller.addEventListener('scroll', () => { t.svTop = scroller.scrollTop; }, { passive: true });
  if (t.svFindOpen) { q.value = t.svFindOpen; openF(); }
  t.svQuery = () => (page.classList.contains('finding') ? q.value : '');
  setTimeout(() => scroller.focus({ preventScroll: true }), 30);
}
function nxSvRemount(el, t) { const qv = t.svQuery && t.svQuery(); t.svFindOpen = qv || ''; nxSvMount(el, t); t.svFindOpen = ''; }
function nxPretty7Url(u) { try { const x = new URL(u); return x.host + (x.pathname === '/' ? '' : x.pathname) + x.search; } catch { return u; } }

// Ctrl+F on the code viewer uses its own finder (the page find bar only works on web pages)
const nxOpenFind7 = openFind;
openFind = function () { if (active && active.internal === 'source' && active.svFind) return active.svFind(); return nxOpenFind7(); };
SC['ctrl+f'] = () => openFind();
// the page's right-click menu and the palette get it too
const nxPalette7 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  return [...nxPalette7(), c('View page source', 'code', 'Ctrl+U', () => viewSource()), c('Open the code viewer', 'code', '', () => openPage('source'))];
};

// Back from the code viewer: first through the sources you followed, then back to the page itself
const nxCanBack7 = canBack;
canBack = function (t) { if (t && t.internal === 'source' && ((t.srcBack && t.srcBack.length) || (t.view && t.srcFromView))) return true; return nxCanBack7(t); };
const nxGoBack7 = goBack;
goBack = function () {
  const t = active;
  if (t && t.internal === 'source') {
    if (t.srcBack && t.srcBack.length) { t.srcUrl = t.srcBack.pop(); t.srcData = null; t.svTop = 0; renderInternal('source'); updateOmni(); updateNav(); return; }
    if (t.view && t.srcFromView) { t.internal = null; t.srcFromView = false; try { t.url = t.view.getURL(); t.title = t.view.getTitle(); } catch { } showActive(); updateTab(t); return; }
  }
  return nxGoBack7();
};
const nxNavigate7b = navigate;
navigate = function (t, input, deferLoad) {
  // typing view-source: on a web page keeps that page one Back press away
  if (/^\s*view-source:/i.test(String(input || '')) && t && !t.internal && t.view) t.srcFromView = true;
  return nxNavigate7b(t, input, deferLoad);
};
