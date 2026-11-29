// tiny local test server: a fake login form and a slow download
const http = require('http');
const LOGIN = `<!doctype html><title>Test Login</title><style>body{font:16px system-ui;background:#f4f4f7;display:grid;place-items:center;height:100vh;margin:0}form{background:#fff;padding:30px;border-radius:14px;box-shadow:0 10px 30px #0002;display:grid;gap:12px;width:300px}input{padding:10px;border:1px solid #ccc;border-radius:8px}button{padding:10px;border:0;border-radius:8px;background:#4f46e5;color:#fff}</style>
<form method="post" action="/done"><h2>Sign in to TestSite</h2><input name="email" type="email" placeholder="Email" autocomplete="username"><input name="password" type="password" placeholder="Password" autocomplete="current-password"><button id="go">Sign in</button></form>`;
http.createServer((req, res) => {
  if (req.url.startsWith('/login')) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(LOGIN); }
  if (req.url.startsWith('/article')) {
    const p = 'Neon lights flicker across the bay as the sun dips below the horizon, painting the water in shades of pink and gold. ';
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(`<!doctype html><title>Test Article</title><style>body{font-family:Arial;display:flex;gap:20px}nav,aside{width:200px;background:#eee;padding:10px}</style><nav>Menu Home About Contact Shop</nav><article><h1>The Sunset Coast: A Night Drive</h1>${Array.from({ length: 12 }, (_, i) => `<p>${p.repeat(3)} Paragraph ${i + 1}.</p>${i === 3 ? '<h2>Into the city</h2>' : ''}`).join('')}</article><aside>Ad: buy stuff now!</aside>`);
  }
  if (req.url.startsWith('/done')) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>Welcome</title><h1 style="font-family:system-ui">Signed in!</h1>'); }
  if (req.url.startsWith('/file')) {
    const total = 24 * 1024 * 1024;
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': total, 'Content-Disposition': 'attachment; filename="Super Long Test Download Name (Demo Build 2026) [Windows x64].zip"' });
    let sent = 0;
    const chunk = Buffer.alloc(256 * 1024, 7);
    const iv = setInterval(() => { if (sent >= total) { clearInterval(iv); return res.end(); } res.write(chunk); sent += chunk.length; }, 60);
    req.on('close', () => clearInterval(iv));
    return;
  }
  res.writeHead(404); res.end();
}).listen(47123, '127.0.0.1', () => console.log('test server ready'));
