// Generates the installer artwork (24-bit BMPs, as NSIS requires) with no dependencies:
//   installerSidebar.bmp 164x314  — a sunset-over-the-ocean scene with the Nexio logo
//   installerHeader.bmp  150x57   — dark gradient with the logo
const fs = require('fs');
const path = require('path');

const TAN = Math.tan(-10 * Math.PI / 180), ROT = -20 * Math.PI / 180;
const inRR = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
function inPoly(x, y, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
// 1 = logo white, 0 = cut-out, null = not part of logo (64x64 design grid)
function logoAt(x, y) {
  const dx = x - 32, dy = y - 32;
  const lx = dx * Math.cos(-ROT) - dy * Math.sin(-ROT), ly = dx * Math.sin(-ROT) + dy * Math.cos(-ROT);
  const g = lx * lx / 841 + ly * ly / 169 - 1, grad = 2 * Math.sqrt(lx * lx / 841 ** 2 + ly * ly / 169 ** 2) || 1, d = Math.abs(g / grad);
  const inGlobe = Math.hypot(dx, dy) <= 19, front = ly > 0;
  if (d < 1.3 && (front || !inGlobe)) return 1;
  if (!inGlobe) return null;
  if (front && d < 3.2) return 0;
  const ux = x - TAN * y - 5;
  if (inRR(ux, y, 21, 21, 26, 39, .6) || inRR(ux, y, 36, 21, 41, 39, .6) || inPoly(ux, y, [[21, 21], [26.4, 21], [41, 39], [35.6, 39]])) return 0;
  return 1;
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function grad(stops, t) { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [t0, c0] = stops[i - 1], [t1, c1] = stops[i]; return mix(hex(c0), hex(c1), (t - t0) / (t1 - t0)); } return hex(stops[stops.length - 1][1]); }

function render(W, H, pixel) {
  const SS = 4, out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) { const c = pixel(x + (sx + .5) / SS, y + (sy + .5) / SS); r += c[0]; g += c[1]; b += c[2]; }
    const o = (y * W + x) * 3, n = SS * SS;
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }
  return out;
}
function writeBmp(file, W, H, rgb) {
  const row = Math.ceil(W * 3 / 4) * 4, size = 54 + row * H, buf = Buffer.alloc(size);
  buf.write('BM', 0); buf.writeUInt32LE(size, 2); buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14); buf.writeInt32LE(W, 18); buf.writeInt32LE(H, 22); buf.writeUInt16LE(1, 26); buf.writeUInt16LE(24, 28); buf.writeUInt32LE(row * H, 34);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = (y * W + x) * 3, d = 54 + (H - 1 - y) * row + x * 3; // bottom-up, BGR
    buf[d] = rgb[s + 2]; buf[d + 1] = rgb[s + 1]; buf[d + 2] = rgb[s];
  }
  fs.writeFileSync(file, buf);
}

// sidebar: sky -> sun -> sea, logo near the top
const SW = 164, SH = 314, HZ = 236;
const SKY = [[0, '#0b0418'], [.35, '#2a0b45'], [.62, '#7a1b66'], [.82, '#e04a6e'], [1, '#ffb03b']];
const SEA = [[0, '#1d0b33'], [.35, '#0b1f33'], [1, '#030b14']];
const side = render(SW, SH, (x, y) => {
  let c = y < HZ ? grad(SKY, y / HZ) : grad(SEA, (y - HZ) / (SH - HZ));
  // stars
  if (y < HZ * .55 && ((x * 7.13 + y * 13.7) % 97) < .35) c = mix(c, [255, 235, 250], .9);
  // striped sun sitting on the horizon
  const sx = SW / 2, sy = HZ + 6, sr = 56, d = Math.hypot(x - sx, y - sy);
  if (d < sr && y < HZ) {
    const t = (y - (sy - sr)) / sr;
    const stripe = t > .45 && ((y - (sy - sr)) % 9) > 9 - Math.min(5, (t - .45) * 14);
    if (!stripe) c = grad([[0, '#ffe08a'], [.5, '#ffb03b'], [1, '#ff4f8b']], Math.max(0, Math.min(1, t)));
  }
  if (d < sr + 18 && d >= sr && y < HZ) c = mix(c, [255, 120, 140], (1 - (d - sr) / 18) * .35);
  // reflection + neon grid on the sea
  if (y >= HZ) {
    const k = (y - HZ) / (SH - HZ);
    if (Math.abs(x - sx) < 40 * (1 - k) + 6 && ((y - HZ) % 6) < 1.6) c = mix(c, [255, 176, 120], .55 * (1 - k));
    const lineY = [2, 6, 12, 20, 31, 45, 62, 78].some(v => Math.abs(y - HZ - v) < .6);
    const vx = Array.from({ length: 13 }, (_, i) => i - 6).some(i => { const xx = sx + i * (3 + k * 26); return Math.abs(x - xx) < .55; });
    if (lineY || vx) c = mix(c, [255, 46, 136], .35 + k * .25);
  }
  // logo
  const L = 92, lx = (x - (SW - L) / 2) / L * 64, ly = (y - 44) / L * 64;
  if (lx >= 0 && lx < 64 && ly >= 0 && ly < 64) {
    const v = logoAt(lx, ly);
    if (v === 1) c = [255, 255, 255];
    else if (v === 0) c = mix(c, [10, 4, 22], .85);
  }
  // soft glow behind the logo
  const gd = Math.hypot(x - SW / 2, y - 44 - L / 2);
  if (gd < 70) c = mix(c, [255, 255, 255], (1 - gd / 70) * .06);
  return c;
});
writeBmp(path.join(__dirname, 'installerSidebar.bmp'), SW, SH, side);

// header: dark-to-violet gradient, logo on the right
const HW = 150, HH = 57;
const header = render(HW, HH, (x, y) => {
  let c = mix(hex('#0d0618'), hex('#3a0d52'), Math.pow(x / HW, 1.6));
  c = mix(c, hex('#ff2e88'), Math.max(0, (x / HW - .7)) * .35);
  const L = 44, lx = (x - (HW - L - 8)) / L * 64, ly = (y - (HH - L) / 2) / L * 64;
  if (lx >= 0 && lx < 64 && ly >= 0 && ly < 64) { const v = logoAt(lx, ly); if (v === 1) c = [255, 255, 255]; else if (v === 0) c = mix(c, [10, 4, 22], .85); }
  if (y >= HH - 2) c = mix(hex('#ff2e88'), hex('#2ee6d6'), x / HW);
  return c;
});
writeBmp(path.join(__dirname, 'installerHeader.bmp'), HW, HH, header);
console.log('installer art written');
