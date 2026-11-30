'use strict';
/* =====================================================================
   Nexio FX — canvas effects: live wallpapers, cinematic intro & outro.
   Everything pauses when hidden and switches off in Extreme mode.
   ===================================================================== */
const FX = (() => {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const css = (name, fb) => (getComputedStyle(document.body).getPropertyValue(name) || '').trim() || fb;
  const rgb = () => css('--accent-rgb', '255, 255, 255');

  function sizeCanvas(c, maxDpr = 1.5) {
    const dpr = Math.min(maxDpr, devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g, w, h };
  }

  /* ---------------------------------------------------------------- live wallpapers */
  const SCENES = {
    constellation(state, g, w, h, t, mouse) {
      if (!state.p) state.p = Array.from({ length: Math.round(w * h / 16000) + 30 }, () => ({ x: rnd(0, w), y: rnd(0, h), vx: rnd(-.25, .25), vy: rnd(-.25, .25), r: rnd(1, 2.2) }));
      const c = rgb();
      g.clearRect(0, 0, w, h);
      for (const p of state.p) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        if (mouse.on) { const dx = mouse.x - p.x, dy = mouse.y - p.y, d = Math.hypot(dx, dy); if (d < 160) { p.x -= dx / d * .6; p.y -= dy / d * .6; } }
      }
      g.lineWidth = 1;
      for (let i = 0; i < state.p.length; i++) {
        const a = state.p[i];
        for (let j = i + 1; j < state.p.length; j++) {
          const b = state.p[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 130) { g.strokeStyle = `rgba(${c}, ${(1 - d / 130) * .22})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
        }
        if (mouse.on) { const d = Math.hypot(a.x - mouse.x, a.y - mouse.y); if (d < 180) { g.strokeStyle = `rgba(${c}, ${(1 - d / 180) * .4})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(mouse.x, mouse.y); g.stroke(); } }
        g.fillStyle = `rgba(${c}, .7)`; g.beginPath(); g.arc(a.x, a.y, a.r, 0, 7); g.fill();
      }
    },
    starfield(state, g, w, h) {
      if (!state.s) state.s = Array.from({ length: 260 }, () => ({ x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(.1, 1) }));
      const c = rgb();
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, w, h);
      for (const s of state.s) {
        const px = w / 2 + s.x / s.z * w * .5, py = h / 2 + s.y / s.z * h * .5;
        s.z -= .006;
        if (s.z <= .05 || px < 0 || px > w || py < 0 || py > h) { s.x = rnd(-1, 1); s.y = rnd(-1, 1); s.z = 1; continue; }
        const qx = w / 2 + s.x / (s.z + .03) * w * .5, qy = h / 2 + s.y / (s.z + .03) * h * .5;
        g.strokeStyle = `rgba(${c}, ${Math.min(1, (1 - s.z) * 1.3)})`; g.lineWidth = (1 - s.z) * 2.2;
        g.beginPath(); g.moveTo(qx, qy); g.lineTo(px, py); g.stroke();
      }
    },
    aurora(state, g, w, h, t) {
      g.clearRect(0, 0, w, h);
      const c = rgb();
      const bands = [[c, .22, 0], ['46, 230, 214', .16, 2], ['168, 116, 255', .18, 4]];
      g.globalCompositeOperation = 'lighter';
      for (const [col, a, ph] of bands) {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, `rgba(${col}, 0)`); grad.addColorStop(.45, `rgba(${col}, ${a})`); grad.addColorStop(1, `rgba(${col}, 0)`);
        g.fillStyle = grad;
        g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) g.lineTo(x, h * .42 + Math.sin(x / 210 + t / 2600 + ph) * 60 + Math.sin(x / 90 + t / 1700 + ph * 2) * 22);
        g.lineTo(w, h); g.closePath(); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    },
    fireflies(state, g, w, h, t) {
      if (!state.f) state.f = Array.from({ length: 46 }, () => ({ x: rnd(0, w), y: rnd(0, h), a: rnd(0, 7), s: rnd(.2, .7), ph: rnd(0, 7) }));
      const c = rgb();
      g.clearRect(0, 0, w, h);
      for (const f of state.f) {
        f.a += rnd(-.15, .15); f.x += Math.cos(f.a) * f.s; f.y += Math.sin(f.a) * f.s;
        if (f.x < -10) f.x = w + 10; if (f.x > w + 10) f.x = -10; if (f.y < -10) f.y = h + 10; if (f.y > h + 10) f.y = -10;
        const al = .35 + .65 * Math.max(0, Math.sin(t / 600 + f.ph));
        const rg = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, 14);
        rg.addColorStop(0, `rgba(${c}, ${al})`); rg.addColorStop(1, `rgba(${c}, 0)`);
        g.fillStyle = rg; g.beginPath(); g.arc(f.x, f.y, 14, 0, 7); g.fill();
      }
    },
    // Vice Sunset: stars, shooting stars, gulls, a neon perspective grid and sun glitter on the water
    synthwave(state, g, w, h, t) {
      const hz = h * .64;
      if (!state.st) {
        state.st = Array.from({ length: 140 }, () => ({ x: rnd(0, w), y: rnd(0, hz * .8), r: rnd(.4, 1.5), ph: rnd(0, 7), sp: rnd(.6, 2) }));
        state.shoot = []; state.next = t + 1500;
        state.birds = Array.from({ length: 3 }, (_, i) => ({ x: rnd(-200, w * .3), y: rnd(h * .12, h * .35), s: rnd(.25, .45), ph: rnd(0, 7), k: i }));
        state.glit = Array.from({ length: 40 }, () => ({ x: rnd(-.5, .5), y: rnd(0, 1), w: rnd(8, 40), ph: rnd(0, 7) }));
      }
      g.clearRect(0, 0, w, h);
      // stars
      for (const s of state.st) {
        const a = .25 + .75 * Math.abs(Math.sin(t / 1000 * s.sp + s.ph));
        g.fillStyle = `rgba(255, 236, 250, ${a * (1 - s.y / hz)})`;
        g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill();
      }
      // shooting stars
      if (t > state.next) { state.shoot.push({ x: rnd(w * .1, w * .9), y: rnd(0, hz * .35), vx: rnd(-9, -5), vy: rnd(2.5, 4.5), life: 1 }); state.next = t + rnd(2500, 6000); }
      state.shoot = state.shoot.filter(s => s.life > 0);
      for (const s of state.shoot) {
        s.x += s.vx; s.y += s.vy; s.life -= .018;
        const grad = g.createLinearGradient(s.x, s.y, s.x - s.vx * 14, s.y - s.vy * 14);
        grad.addColorStop(0, `rgba(255,255,255,${s.life})`); grad.addColorStop(1, 'rgba(255,46,136,0)');
        g.strokeStyle = grad; g.lineWidth = 2; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 14, s.y - s.vy * 14); g.stroke();
      }
      // gulls
      g.strokeStyle = 'rgba(20, 4, 30, .85)'; g.lineWidth = 2; g.lineCap = 'round';
      for (const b of state.birds) {
        b.x += b.s; if (b.x > w + 40) { b.x = -60; b.y = rnd(h * .12, h * .35); }
        const flap = Math.sin(t / 180 + b.ph) * 5, sz = 9 + b.k * 2;
        g.beginPath(); g.moveTo(b.x - sz, b.y - flap); g.quadraticCurveTo(b.x - sz / 2, b.y - 4 - flap / 2, b.x, b.y); g.quadraticCurveTo(b.x + sz / 2, b.y - 4 - flap / 2, b.x + sz, b.y - flap); g.stroke();
      }
      // perspective grid on the sea
      const vx = w / 2, speed = (t / 1400) % 1;
      g.save(); g.beginPath(); g.rect(0, hz, w, h - hz); g.clip();
      const fade = g.createLinearGradient(0, hz, 0, h);
      fade.addColorStop(0, 'rgba(255,46,136,0)'); fade.addColorStop(.25, 'rgba(255,46,136,.35)'); fade.addColorStop(1, 'rgba(46,230,214,.55)');
      g.strokeStyle = fade; g.lineWidth = 1.4;
      for (let i = 0; i < 16; i++) {
        const z = (i + speed) / 16, y = hz + Math.pow(z, 2.2) * (h - hz);
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }
      for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(vx + i * 14, hz); g.lineTo(vx + i * w * .16, h); g.stroke(); }
      // sun glitter
      for (const p of state.glit) {
        const y = hz + 6 + p.y * (h - hz) * .5, spread = 40 + p.y * w * .22;
        const a = Math.max(0, Math.sin(t / 260 + p.ph)) * (1 - p.y) * .8;
        g.fillStyle = `rgba(255, 210, 140, ${a})`;
        g.fillRect(vx + p.x * spread * 2 - p.w / 2, y, p.w * (1 - p.y * .5), 2);
      }
      g.restore();
    }
  };

  let live = null;
  // Startup is the busiest moment (intro, first tab, adblock lists), so animated backgrounds wait
  // until the intro is gone and a second has passed with nothing else to do.
  let calmAt = 0;
  function settled(now) {
    if (document.getElementById('splash')) { calmAt = 0; return false; }
    if (!calmAt) {
      calmAt = Infinity;
      const go = () => { calmAt = performance.now() + 1000; };
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 500);
    }
    return now >= calmAt;
  }
  function stopLive() { if (live) { cancelAnimationFrame(live.raf); live.ro.disconnect(); live = null; } }
  function startLive(canvas, kind) {
    stopLive();
    if (!SCENES[kind]) return;
    const state = {}, mouse = { x: 0, y: 0, on: false };
    const host = canvas.parentElement;
    const onMove = e => { const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.on = true; };
    host.addEventListener('mousemove', onMove, { passive: true });
    host.addEventListener('mouseleave', () => { mouse.on = false; });
    const ro = new ResizeObserver(() => { for (const k in state) delete state[k]; });
    ro.observe(canvas);
    // Quality steps: 30 fps at 1x, then half resolution (soft backgrounds barely change), then 15 fps.
    const STEPS = [{ dpr: 1, gap: 32 }, { dpr: .5, gap: 32 }, { dpr: .5, gap: 64 }];
    let last = 0, drawn = false, step = 0, slow = 0, seen = 0;
    const frame = t => {
      if (!canvas.isConnected) return stopLive();
      live.raf = requestAnimationFrame(frame);
      const q = STEPS[step];
      if (document.hidden || document.body.classList.contains('idle') || t - last < q.gap) return;
      // first frame right away so the page isn't empty, then hold still until startup has settled
      if (drawn && !settled(t)) return;
      const late = last && t - last > q.gap * 2.2; // frames arriving far too late: the GPU or CPU is behind
      last = t;
      const { g, w, h } = sizeCanvas(canvas, q.dpr);
      if (!w || !h) return;
      const t0 = performance.now();
      SCENES[kind](state, g, w, h, t, mouse);
      drawn = true;
      // judge each step over ~2 s; 1 in 3 frames slow or late means step down
      if (performance.now() - t0 > 8 || late) slow++;
      if (++seen >= 60) { if (slow > 20 && step < STEPS.length - 1) { step++; for (const k in state) delete state[k]; } seen = slow = 0; }
    };
    live = { raf: requestAnimationFrame(frame), ro };
  }

  /* ---------------------------------------------------------------- logo-shaped particle targets */
  function logoPoints(cx, cy, size, n) {
    const pts = [], s = size / 64;
    const R = 19 * s, rx = 29 * s, ry = 13 * s, rot = -20 * Math.PI / 180;
    for (let i = 0; i < n; i++) {
      if (i % 3 === 0) { // orbit
        const a = Math.random() * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
        pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
      } else { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    }
    return pts;
  }

  /* ---------------------------------------------------------------- cinematic intro */
  function intro(splash, anim) {
    return new Promise(resolve => {
      const c = document.createElement('canvas');
      c.className = 'fx-canvas';
      splash.prepend(c);
      const { g, w, h } = sizeCanvas(c);
      const logo = splash.querySelector('.splash-logo');
      const lr = logo.getBoundingClientRect();
      const cx = lr.left + lr.width / 2, cy = lr.top + lr.height / 2;
      const N = 420;
      const targets = logoPoints(cx, cy, lr.width, N);
      const P = targets.map(([tx, ty]) => { const a = rnd(0, 7), d = rnd(Math.max(w, h) * .5, Math.max(w, h) * .9); return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, tx, ty, sw: rnd(-1.5, 1.5), hue: Math.random() }; });
      const c1 = rgb();
      const T = 1100 * anim, t0 = performance.now();
      let raf;
      const frame = now => {
        const k = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - k, 3);
        g.clearRect(0, 0, w, h);
        g.globalCompositeOperation = 'lighter';
        for (const p of P) {
          const ang = (1 - e) * p.sw * 2.4;
          const dx = p.x - cx, dy = p.y - cy;
          const sx = cx + dx * Math.cos(ang) - dy * Math.sin(ang), sy = cy + dx * Math.sin(ang) + dy * Math.cos(ang);
          const x = sx + (p.tx - sx) * e, y = sy + (p.ty - sy) * e;
          g.fillStyle = p.hue < .5 ? `rgba(${c1}, ${.35 + e * .5})` : `rgba(255, 255, 255, ${.3 + e * .5})`;
          g.fillRect(x - 1, y - 1, 2.2, 2.2);
        }
        g.globalCompositeOperation = 'source-over';
        if (k < 1) raf = requestAnimationFrame(frame);
        else {
          splash.classList.add('fx-formed'); // real logo takes over + shockwave
          let a = 1;
          const fade = () => { a -= .06; g.clearRect(0, 0, w, h); if (a > 0) { g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; for (const p of P) { g.fillStyle = `rgba(255,255,255,${a * .5})`; g.fillRect(p.tx - 1, p.ty - 1, 2, 2); } g.globalAlpha = 1; requestAnimationFrame(fade); } else { c.remove(); resolve(); } };
          fade();
        }
      };
      raf = requestAnimationFrame(frame);
      splash.addEventListener('click', () => { cancelAnimationFrame(raf); c.remove(); resolve('skip'); }, { once: true });
    });
  }

  /* ---------------------------------------------------------------- outro implosion */
  function implode(host, anim) {
    const c = document.createElement('canvas');
    c.className = 'fx-canvas';
    host.appendChild(c);
    const { g, w, h } = sizeCanvas(c);
    const cx = w / 2, cy = h / 2 - 10;
    const c1 = rgb();
    const P = Array.from({ length: 520 }, () => { const a = rnd(0, 7), d = rnd(80, Math.max(w, h) * .7); return { a, d, s: rnd(.6, 1.4), sw: rnd(1.5, 3.5) }; });
    const T = 650 * anim, t0 = performance.now();
    const frame = now => {
      const k = Math.min(1, (now - t0) / T), e = k * k * k;
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (const p of P) {
        const d = p.d * (1 - e), a = p.a + e * p.sw;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * .9;
        g.fillStyle = `rgba(${Math.random() < .5 ? c1 : '255,255,255'}, ${.25 + e * .75})`;
        g.fillRect(x, y, 1.8 * p.s, 1.8 * p.s);
      }
      // core flash
      const rg = g.createRadialGradient(cx, cy, 0, cx, cy, 30 + e * 160);
      rg.addColorStop(0, `rgba(255,255,255,${e})`); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      if (k < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  const register = (name, fn) => { SCENES[name] = fn; };
  return { startLive, stopLive, intro, implode, register, rnd, get scenes() { return Object.keys(SCENES); } };
})();
