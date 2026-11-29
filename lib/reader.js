'use strict';
/* Nexio Reader mode — turns an article into a clean, distraction-free page.
   Runs in an isolated world; text is inserted with textContent only (no page HTML is copied). */
const READER = `(() => {
  const old = document.getElementById('__nexio_reader');
  if (old) { old.remove(); document.documentElement.style.overflow = ''; return 'off'; }
  const scoreOf = el => [...el.querySelectorAll('p')].reduce((a, p) => a + Math.min(p.textContent.trim().length, 600), 0);
  let best = null, score = 0;
  for (const c of document.querySelectorAll('article, main, [role=main], .post, .article, .entry-content, .post-content, #content, .content')) { const s = scoreOf(c); if (s > score) { score = s; best = c; } }
  if (!best || score < 500) {
    const m = new Map();
    document.querySelectorAll('p').forEach(p => { const par = p.parentElement; m.set(par, (m.get(par) || 0) + p.textContent.trim().length); });
    for (const [el, s] of m) if (s > score) { score = s; best = el; }
  }
  if (!best || score < 250) return 'none';
  const title = ((document.querySelector('h1') || {}).textContent || document.title || '').trim();
  const parts = [];
  best.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre,img,figcaption').forEach(n => {
    if (n.closest('nav,aside,footer,form,button,[aria-hidden=true]')) return;
    const tag = n.tagName.toLowerCase();
    if (tag === 'img') { const src = n.currentSrc || n.src; if (/^https?:/.test(src) && (n.naturalWidth || n.width) > 160) parts.push({ tag, src, alt: n.alt || '' }); return; }
    if (tag === 'li' && n.querySelector('p')) return;
    const txt = n.textContent.replace(/\\s+/g, ' ').trim();
    if (!txt || (tag === 'h1' && txt === title)) return;
    parts.push({ tag, txt });
  });
  const words = parts.reduce((a, p) => a + (p.txt ? p.txt.split(' ').length : 0), 0);
  const host = document.createElement('div');
  host.id = '__nexio_reader';
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;';
  const sr = host.attachShadow({ mode: 'closed' });
  sr.innerHTML = \`<style>
    :host{all:initial}
    .w{position:fixed;inset:0;overflow:auto;background:var(--bg);color:var(--fg);font:var(--size) / 1.75 Georgia, 'Iowan Old Style', serif;animation:in .35s cubic-bezier(.2,.9,.25,1)}
    @keyframes in{from{opacity:0;transform:translateY(16px)}}
    .w.dark{--bg:#121214;--fg:#e8e8ea;--mut:#8d8d96;--ln:#2a2a30}.w.light{--bg:#fbfbfa;--fg:#1d1d1f;--mut:#6e6e73;--ln:#e5e5e5}.w.sepia{--bg:#f4ecd8;--fg:#433422;--mut:#8a7556;--ln:#e0d3b6}
    .bar{position:sticky;top:0;display:flex;gap:6px;justify-content:flex-end;padding:12px 18px;background:linear-gradient(var(--bg) 60%,transparent);font:600 13px system-ui}
    .bar b{margin-right:auto;font:700 12px system-ui;letter-spacing:.12em;color:var(--mut);align-self:center}
    button{font:600 13px system-ui;color:var(--fg);background:transparent;border:1px solid var(--ln);border-radius:9px;padding:6px 11px;cursor:pointer}
    button:hover{border-color:var(--fg)}
    article{max-width:680px;margin:0 auto;padding:10px 24px 120px}
    h1{font:800 2.1em/1.2 system-ui, sans-serif;margin:.2em 0 .3em;letter-spacing:-.01em}
    .meta{color:var(--mut);font:14px system-ui;margin-bottom:2em}
    h2,h3,h4{font-family:system-ui,sans-serif;line-height:1.3;margin:1.6em 0 .5em}
    img{max-width:100%;border-radius:12px;margin:1em 0}
    blockquote{border-left:3px solid var(--mut);margin:1.2em 0;padding-left:1em;color:var(--mut);font-style:italic}
    pre{white-space:pre-wrap;font:13px/1.5 Consolas,monospace;background:var(--ln);padding:12px;border-radius:10px}
    figcaption{color:var(--mut);font:13px system-ui;margin-top:-.5em}
  </style><div class="w dark"><div class="bar"><b>NEXIO READER</b><button data-a="-">A−</button><button data-a="+">A+</button><button data-a="t">Theme</button><button data-a="x">Close ✕</button></div><article><h1></h1><div class="meta"></div></article></div>\`;
  const w = sr.querySelector('.w'), art = sr.querySelector('article');
  sr.querySelector('h1').textContent = title;
  sr.querySelector('.meta').textContent = location.hostname.replace(/^www\\./, '') + ' · ' + Math.max(1, Math.round(words / 230)) + ' min read';
  for (const p of parts) {
    if (p.tag === 'img') { const i = document.createElement('img'); i.src = p.src; i.alt = p.alt; art.appendChild(i); continue; }
    const el = document.createElement(p.tag === 'li' ? 'p' : p.tag);
    el.textContent = (p.tag === 'li' ? '• ' : '') + p.txt;
    art.appendChild(el);
  }
  let size = 19; const themes = ['dark', 'light', 'sepia']; let ti = 0;
  w.style.setProperty('--size', size + 'px');
  const close = () => { host.remove(); document.documentElement.style.overflow = ''; removeEventListener('keydown', key, true); };
  const key = e => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', key, true);
  sr.querySelector('.bar').addEventListener('click', e => {
    const a = e.target.dataset && e.target.dataset.a;
    if (a === '+') size = Math.min(30, size + 1); if (a === '-') size = Math.max(14, size - 1);
    if (a === 't') { w.classList.remove(themes[ti]); ti = (ti + 1) % 3; w.classList.add(themes[ti]); }
    if (a === 'x') return close();
    w.style.setProperty('--size', size + 'px');
  });
  document.documentElement.style.overflow = 'hidden';
  document.documentElement.appendChild(host);
  return 'on';
})()`;
module.exports = { READER };
