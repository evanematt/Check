// Малювання: фактури матеріалів (карти висот), візерунки, принти.
import { edges } from './model.js';

/* ---------- фактури ---------- */
const fr = x => x - Math.floor(x), hash = (x, y) => fr(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
// шум, що повторюється з періодом p
function noise(x, y, p) {
  const a = Math.floor(x), b = Math.floor(y), u = fr(x), v = fr(y), w = i => ((i % p) + p) % p, s = t => t * t * (3 - 2 * t);
  const h = (i, j) => hash(w(a + i), w(b + j)), m = (p, q, k) => p + (q - p) * k;
  return m(m(h(0, 0), h(1, 0), s(u)), m(h(0, 1), h(1, 1), s(u)), s(v));
}
const fbm = (x, y, p) => (noise(x * p, y * p, p) * 4 + noise(x * p * 2, y * p * 2, p * 2) * 2 + noise(x * p * 4, y * p * 4, p * 4)) / 7;
const stitch = (x, y) => { // петля в'язки: дві косі ниточки у формі V
  const h = Math.abs(fr(x) - .5) * 2, r = fr(y + h * .62), a = Math.sin(Math.PI * r), b = Math.sin(Math.PI * (.07 + h * .86));
  return Math.pow(Math.max(0, a), .55) * Math.pow(Math.max(0, b), .6) * (.9 + .1 * Math.sin((r * 3 + h * 2) * Math.PI * 2));
};
function voronoi(x, y, p) {
  let a = 9, b = 9; const i = Math.floor(x), j = Math.floor(y), w = k => ((k % p) + p) % p;
  for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) {
    const d = Math.hypot(i + u + hash(w(i + u), w(j + v)) - x, j + v + hash(w(j + v) + 9, w(i + u)) - y);
    d < a ? (b = a, a = d) : d < b && (b = d);
  }
  return b - a;
}
// f: висота 0..1; tile: см на плитку; h: рельєф, мм; k: наскільки темніють западини; t: типова товщина, мм
// el: як тягнеться [жорсткість, межа розтягу, сила повернення, затухання, згин]
export const MATS = {
  jacq: { n: 'Жакард', el: [0.02, 1.25, 18, 2.4, 0.02], tile: 2, h: .7, k: .42, t: 4, r: .95, sheen: .25, f: (x, y) => stitch(y * 8, x * 8) },
  knit: { n: "В'язка", el: [0.006, 1.5, 14, 1.7, 0.008], tile: 4, h: 1.5, k: .62, t: 7, r: .95, sheen: .35, f: (x, y) => stitch(y * 6, x * 8) },
  rib: { n: 'Резинка', el: [0.004, 1.75, 20, 1.5, 0.006], tile: 4, h: 3, k: .72, t: 8, r: .95, sheen: .35, f: (x, y) => { const e = Math.sin(Math.PI * fr(y * 2)); return stitch(y * 8, x * 8) * (.25 + .75 * Math.pow(e, .7)); } },
  cable: { n: 'Коси', el: [0.015, 1.35, 14, 2.6, 0.03], tile: 9, h: 5, k: .7, t: 10, r: .95, sheen: .35, f: (x, y) => {
    const c = .5 + .17 * Math.sin(x * 2 * Math.PI), d = .5 - .17 * Math.sin(x * 2 * Math.PI), o = Math.cos(x * 2 * Math.PI);
    const s = (q, z, sg) => { const e = 1 - ((y - q) / .15) ** 2; return e > 0 ? Math.sqrt(e) * (.72 + .2 * z) * (.72 + .28 * stitch((y - q) * 14 + .5, x * 12)) : 0; };
    return Math.max(s(c, o), s(d, -o), Math.abs(y - .5) > .38 ? .1 + .3 * stitch(y * 16, x * 12) : .06);
  } },
  wool: { n: 'Вовна', el: [0.12, 1.1, 18, 3, 0.04], tile: 3, h: .5, k: .4, t: 3, r: .95, sheen: .5, f: (x, y) => .55 * (.5 + .5 * Math.sin((x * 14 + y * 14) * 2 * Math.PI)) + .45 * fbm(x, y, 16) },
  cash: { n: 'Кашемір', el: [0.05, 1.16, 11, 2.6, 0.01], tile: 5, h: .25, k: .16, t: 2.5, r: .85, sheen: .9, f: (x, y) => .7 * fbm(x, y * 1, 12) + .3 * noise(x * 6, y * 60, 60) },
  mohair: { n: 'Мохер', el: [0.008, 1.4, 9, 2.8, 0.008], tile: 4, h: 1, k: .4, t: 6, r: 1, sheen: .6, fur: .011, f: (x, y) => .5 * stitch(x * 5, y * 6) + .5 * fbm(x, y, 10) },
  fleece: { n: 'Фліс', el: [0.03, 1.25, 15, 3, 0.03], tile: 5, h: 1.2, k: .3, t: 5, r: 1, sheen: .5, f: (x, y) => { const v = fbm(x, y, 14); return Math.min(1, Math.max(0, (v - .25) * 2)); } },
  cotton: { n: 'Бавовна', el: [0.3, 1.05, 20, 3, 0.03], tile: 1.6, h: .22, k: .3, t: 1.5, r: .9, sheen: .1, f: (x, y) => { const a = x * 16, b = y * 16, o = (Math.floor(a) + Math.floor(b)) % 2; return Math.sin(Math.PI * fr(o ? a : b)) * (.75 + .25 * Math.sin(Math.PI * fr(o ? b : a))); } },
  silk: { n: 'Шовк', el: [0.4, 1.03, 7, 1.2, 0.002], tile: 2, h: .02, k: .04, t: 1, r: .32, sheen: .3, spec: 1, f: (x, y) => .5 + .5 * Math.sin((x * 40 + y * 20) * 2 * Math.PI) },
  velvet: { n: 'Оксамит', el: [0.15, 1.1, 13, 3, 0.03], tile: 4, h: .15, k: .14, t: 3, r: .8, sheen: 1, dark: .55, f: (x, y) => fbm(x, y, 24) },
  chiffon: { n: 'Шифон', el: [0.3, 1.06, 5, 1.5, 0.001], tile: 1, h: .05, k: .2, t: 1, r: .7, sheen: .2, op: .62, f: (x, y) => .5 + .25 * (Math.sin(x * 20 * Math.PI) + Math.sin(y * 20 * Math.PI)) },
  leather: { n: 'Шкіра', el: [0.6, 1.01, 34, 5, 0.35], tile: 6, h: .5, k: .45, t: 2, r: .48, sheen: 0, spec: .6, f: (x, y) => Math.min(1, voronoi(x * 22, y * 22, 22) * 3.2) * .8 + .2 * fbm(x, y, 12) },
};
const hCache = {};
export function heightTile(id) {
  if (hCache[id]) return hCache[id];
  const N = 384, c = Object.assign(document.createElement('canvas'), { width: N, height: N }), g = c.getContext('2d'), d = g.createImageData(N, N), f = MATS[id].f;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = Math.max(0, Math.min(1, f(x / N, y / N))) * 255, o = (y * N + x) * 4;
    d.data[o] = d.data[o + 1] = d.data[o + 2] = v; d.data[o + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return hCache[id] = c;
}
export function matThumb(cv, id, hex) {
  const w = cv.width = 200, h = cv.height = 104, g = cv.getContext('2d'), M = MATS[id];
  const src = heightTile(id).getContext('2d').getImageData(0, 0, 384, 384).data, out = g.createImageData(w, h);
  const q = rgb(hex), up = Math.max(0, 105 - Math.max(...q)), [r, gg, b] = q.map(v => v + up), z = id === 'cable' ? 2.3 : 1.25, at = (x, y) => src[((y * z | 0) % 384 * 384 + (x * z | 0) % 384) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = at(x, y), l = (1 - M.k + M.k * v) * (1 + (v - at(x + 1, y + 1)) * Math.min(1.6, M.h * 1.2)) * (M.spec ? .85 + .45 * Math.exp(-((((x - y * .6) - 60) / 26) ** 2)) : 1) * (id === 'velvet' ? .6 + .5 * Math.abs(x / w - .5) * 2 : 1), o = (y * w + x) * 4;
    out.data[o] = r * l; out.data[o + 1] = gg * l; out.data[o + 2] = b * l; out.data[o + 3] = 255;
  }
  g.putImageData(out, 0, 0);
}
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

/* ---------- візерунки: малюють у сантиметрах, полотно l×w ---------- */
const poly = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
const grid = (l, w, a, b, f) => { for (let i = -1; i * a < l + a; i++) for (let j = -1; j * b < w + b; j++) f(i * a, j * b, i, j); };
const FOLK = ['0001000', '0011100', '0110110', '1101011', '0110110', '0011100', '0001000'];
export const PATS = {
  none: { n: 'Без', d() {} },
  across: { n: 'Поперек', d(g, l, w, z, A, B) { for (let x = 0, i = 0; x < l; x += z, i++) if (i % 2) { g.fillStyle = i % 4 == 1 ? A : B; g.fillRect(x, 0, z, w); } } },
  along: { n: 'Вздовж', d(g, l, w, z, A, B) { const n = Math.max(3, Math.round(w / z) | 1), h = w / n; for (let i = 1; i < n; i += 2) { g.fillStyle = i % 4 == 1 ? A : B; g.fillRect(0, i * h, l, h); } } },
  blocks: { n: 'Кінці', d(g, l, w, z, A, B) { const a = Math.min(z * 3, l * .3); for (const s of [0, 1]) { const r = (x, k) => g.fillRect(s ? l - x - k : x, 0, k, w); g.fillStyle = A; r(0, a); g.fillStyle = B; r(a + z * .4, z * .5); r(a + z * 1.3, z * .25); } } },
  tartan: { n: 'Картатий', d(g, l, w, z, A, B) {
    const T = z * 3, one = (c, o, k, al) => { g.globalAlpha = al; g.fillStyle = c; for (let x = o * T; x < l; x += T) g.fillRect(x, 0, k * T, w); for (let y = o * T - T; y < w; y += T) g.fillRect(0, y, l, k * T); };
    one(A, .1, .38, .55); one(A, .2, .18, .5); one(B, .72, .05, .9); one(B, .84, .025, .8); g.globalAlpha = 1; } },
  hound: { n: 'Гусяча лапка', d(g, l, w, z, A) { const u = z / 8; g.fillStyle = A; grid(l, w, z, z, (x, y) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 4 < 2 ? i < 4 : j < 4) g.fillRect(x + i * u, y + j * u, u * 1.04, u * 1.04); }); } },
  dots: { n: 'Горох', d(g, l, w, z, A, B) { grid(l, w, z, z, (x, y, i, j) => { g.fillStyle = (i + j) % 3 ? A : B; g.beginPath(); g.arc(x + (j & 1 ? z / 2 : 0), y + z / 2, z * .22, 0, 7); g.fill(); }); } },
  zig: { n: 'Зигзаг', d(g, l, w, z, A, B) { g.lineJoin = 'miter'; g.lineWidth = z * .34; for (let i = -1; i * z < l + z; i++) { g.strokeStyle = i & 1 ? A : B; g.beginPath(); for (let y = -z, k = 0; y < w + z; y += z / 2, k++) g.lineTo(i * z + (k & 1 ? z * .55 : 0), y); g.stroke(); } } },
  argyle: { n: 'Ромби', d(g, l, w, z, A, B) { const a = z * 2, b = z * 1.4; grid(l, w, a, b, (x, y, i) => { g.fillStyle = i & 1 ? A : B; poly(g, [[x, y + b / 2], [x + a / 2, y], [x + a, y + b / 2], [x + a / 2, y + b]]); }); g.strokeStyle = '#fff'; g.globalAlpha = .6; g.lineWidth = z * .05; g.setLineDash([z * .16, z * .12]); grid(l, w, a, b, (x, y) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + a, y + b); g.moveTo(x + a, y); g.lineTo(x, y + b); g.stroke(); }); g.setLineDash([]); g.globalAlpha = 1; } },
  folk: { n: 'Вишивка', d(g, l, w, z, A, B) {
    const u = z / 7, H = Math.max(1, Math.floor(w / z)), y0 = (w - H * z) / 2, cr = (x, y, c) => { g.strokeStyle = c; g.lineWidth = u * .3; g.beginPath(); g.moveTo(x + u * .14, y + u * .14); g.lineTo(x + u * .86, y + u * .86); g.moveTo(x + u * .86, y + u * .14); g.lineTo(x + u * .14, y + u * .86); g.stroke(); };
    const band = x0 => { for (let r = 0; r < H; r++) for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) if (FOLK[j][i] === '1') cr(x0 + i * u, y0 + r * z + j * u, Math.abs(i - 3) + Math.abs(j - 3) < 2 ? B : A); };
    const line = x0 => { for (let y = y0, k = 0; y < y0 + H * z - .01; y += u, k++) { cr(x0, y, A); if (k & 1) cr(x0 + u, y, B); } };
    for (const s of [0, 1]) { const at = x => s ? l - x : x; [1, 2].forEach(k => band(at(k * z * 1.02 + 2) - (s ? 0 : z))); line(at(2.4 - u * 2) - (s ? 0 : 0)); line(at(z * 2.04 + 2 + u * 2)); } } },
  grad: { n: 'Градієнт', d(g, l, w, z, A, B) { const q = g.createLinearGradient(0, 0, l, 0), c = x => { const [r, h, b] = rgb(x); return `rgba(${r},${h},${b},0)`; }; q.addColorStop(0, A); q.addColorStop(.45, c(A)); q.addColorStop(.55, c(B)); q.addColorStop(1, B); g.fillStyle = q; g.fillRect(0, 0, l, w); } },
  camo: { n: 'Плями', d(g, l, w, z, A, B) { const R = (i, k) => hash(i * 1.7, k * 3.1); [A, B].forEach((c, q) => { g.fillStyle = c; const n = l * w / (z * z) * .34; for (let i = 0; i < n; i++) { const x = R(i, 1 + q * 9) * l, y = R(i, 2 + q * 9) * w; g.beginPath(); for (let k = 0; k < 5; k++) { const X = x + (R(i, 10 + k) - .5) * z * 1.6, Y = y + (R(i, 20 + k) - .5) * z, r = z * (.25 + R(i, 30 + k) * .3); g.moveTo(X + r, Y); g.arc(X, Y, r, 0, 7); } g.fill(); } }); } },
};

/* ---------- мотиви: квадрат -1..1 ---------- */
export const MOTIFS = {
  heart: { n: 'Серце', p: 'M0 .85C-1.5-.2-.75-1 0-.4.75-1 1.5-.2 0 .85Z' },
  star: { n: 'Зірка', p: 'M0-1 .26-.32.98-.3.42.14.62.84 0 .44-.62.84-.42.14-.98-.3-.26-.32Z' },
  bolt: { n: 'Блискавка', p: 'M.25-1-.6.15-.08.15-.25 1 .6-.2.08-.2Z' },
  snow: { n: 'Сніжинка', s: 'M0-.95V.95M-.82-.48.82.48M.82-.48-.82.48M-.22-.85 0-.6.22-.85M-.22.85 0 .6.22.85M-.85-.2-.53-.31-.62-.64M.85.2.53.31.62.64M.85-.2.53-.31.62-.64M-.85.2-.53.31-.62.64' },
  flower: { n: 'Квітка', p: [0, 1, 2, 3, 4].map(i => { const a = i * 1.2566 - 1.5708, x = Math.cos(a) * .55, y = Math.sin(a) * .55; return `M${x + .4} ${y}A.4.4 0 1 1 ${x - .4} ${y}A.4.4 0 1 1 ${x + .4} ${y}Z`; }).join('') },
  cross: { n: 'Хрест', p: 'M-.14-.14Q-.16-.55-.42-.78L-.2-.82 0-1 .2-.82.42-.78Q.16-.55.14-.14 .55-.16.78-.42L.82-.2 1 0 .82.2.78.42Q.55.16.14.14 .16.55.42.78L.2.82 0 1-.2.82-.42.78Q-.16.55-.14.14-.55.16-.78.42L-.82.2-1 0-.82-.2-.78-.42Q-.55-.16-.14-.14Z' },
  eye: { n: 'Око', s: 'M-.95 0Q0-1 .95 0 0 1-.95 0ZM0-.3V.3M-.08-.25V.25M.08-.25V.25' },
  sun: { n: 'Сонце', p: 'M' + Array.from({ length: 28 }, (_, i) => { const a = i * Math.PI / 14, r = i & 1 ? .55 : 1; return `${(Math.cos(a) * r).toFixed(3)} ${(Math.sin(a) * r).toFixed(3)}`; }).join('L') + 'Z' },
  moon: { n: 'Місяць', p: 'M.35-.92A.95.95 0 1 0 .8.55.8.8 0 0 1 .35-.92Z' },
};
export const FONTS = { goth: ['Готика, Abc', '400', 'Jacquard 24'], onest: ['Простий', '600', 'Onest'], mono: ['Блок', '400', 'Rubik Mono One'], hand: ['Рукопис', '700', 'Caveat'], serif: ['Класика', '700', 'Playfair Display'] };

const meas = document.createElement('canvas').getContext('2d');
const font = (it, px) => `${FONTS[it.font][1]} ${px}px "${FONTS[it.font][2]}", sans-serif`;
// розмір елемента в см [ширина, висота]; size — висота літер для тексту, ширина для решти
export function itemBox(it, imgs) { // sq — розтяг у висоту
  const q = it.sq || 1;
  if (it.k === 'txt') { meas.font = font(it, 100); return [Math.max(1, meas.measureText(it.text || ' ').width / 100 * it.size), it.size * 1.2 * q]; }
  if (it.k === 'img') { const im = imgs[it.img]; return [it.size, it.size * (im && im.naturalWidth ? im.naturalHeight / im.naturalWidth : 1) * q]; }
  return [it.size, it.size * q];
}
function stamp(g, it, imgs, px) {
  const [w, h] = itemBox(it, imgs);
  g.lineJoin = 'round';
  if (it.k === 'img') { const im = imgs[it.img]; if (im && im.naturalWidth) g.drawImage(im, -w / 2, -h / 2, w, h); return; }
  // контур: літера, навколо неї смужка основи, далі тонка лінія кольору принта
  const pass = (fill, line) => { if (it.out) { const o = it.k === 'txt' ? it.size * .034 : w * .035; line(it.col, o * 4.4); line(it.bg, o * 2.2); } fill(it.col); };
  g.save(); g.scale(1, it.sq || 1);
  if (it.k === 'txt') { g.scale(1 / px, 1 / px); g.font = font(it, it.size * px); g.textAlign = 'center'; g.textBaseline = 'middle';
    pass(c => { g.fillStyle = c; g.fillText(it.text, 0, 0); }, (c, o) => { g.strokeStyle = c; g.lineWidth = o * px; g.strokeText(it.text, 0, 0); }); }
  else { const m = MOTIFS[it.mot], p = new Path2D(m.s || m.p), b = m.s ? .15 : 0, k = w / 2; g.scale(k, k); g.lineCap = 'round';
    pass(c => { if (m.s) { g.strokeStyle = c; g.lineWidth = b; g.stroke(p); } else { g.fillStyle = c; g.fill(p); } }, (c, o) => { g.strokeStyle = c; g.lineWidth = b + o / k; g.stroke(p); }); }
  g.restore();
}
export function outline(g, S, inset = 0) {
  const L = S.len, W = S.wid, n = 160, a = [], b = [];
  for (let i = 0; i <= n; i++) { const s = inset + (L - 2 * inset) * i / n, [lo, hi] = edges(S, s / 100).map(v => v * 100); const m = Math.min(inset, (hi - lo) / 2); a.push([s, W / 2 - hi + m]); b.push([s, W / 2 - lo - m]); }
  g.beginPath(); a.concat(b.reverse()).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
}
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const lum = (d, o) => (d[o] * .3 + d[o + 1] * .59 + d[o + 2] * .11) / 255;
// звести кольори до ниток палітри; dith — розсипати переходи петлями
function yarns(g, w, h, pal, dith) {
  const im = g.getImageData(0, 0, w, h), d = im.data, P = [...new Set(pal)].map(rgb), F = dith && Float32Array.from(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, s = F || d; let b = P[0], m = 1e9;
    for (const p of P) { const e = (s[o] - p[0]) ** 2 + (s[o + 1] - p[1]) ** 2 + (s[o + 2] - p[2]) ** 2; if (e < m) m = e, b = p; }
    for (let k = 0; k < 3; k++) { if (F) { const e = F[o + k] - b[k]; if (x < w - 1) F[o + 4 + k] += e * .44; if (y < h - 1) { if (x) F[o + w * 4 - 4 + k] += e * .19; F[o + w * 4 + k] += e * .31; } } d[o + k] = b[k]; }
  }
  g.putImageData(im, 0, 0);
}
// шар принта -> петлі: літери й мотиви з чіткими краями, картинка у дві нитки з розсипом
function knitLayer(g, w, h, it) {
  const im = g.getImageData(0, 0, w, h), d = im.data;
  if (it.k === 'img' && it.duo) {
    const F = new Float32Array(w * h), c = rgb(it.col), sh = (it.lvl - 50) / 60;
    for (let i = 0; i < F.length; i++) { const a = d[i * 4 + 3] / 255; if (a > .02) { const l = lum(d, i * 4); F[i] = a * clamp01(((it.inv ? 1 - l : l) - .5) * 1.25 + .5 + sh); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, on = F[i] > .5, e = F[i] - (on ? 1 : 0); if (x < w - 1) F[i + 1] += e * .44; if (y < h - 1) { if (x) F[i + w - 1] += e * .19; F[i + w] += e * .31; } d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = on ? 255 : 0; }
  } else {
    const P = [it.col, it.bg].map(v => rgb(v || '#000000'));
    for (let o = 0; o < d.length; o += 4) { d[o + 3] = d[o + 3] > 120 ? 255 : 0; if (it.k !== 'img' && d[o + 3]) { const e = P.map(p => (d[o] - p[0]) ** 2 + (d[o + 1] - p[1]) ** 2 + (d[o + 2] - p[2]) ** 2), p = P[e[1] < e[0] ? 1 : 0]; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; } }
  }
  g.putImageData(im, 0, 0);
}
const clamp01 = v => Math.min(1, Math.max(0, v));
function places(S, it, imgs, put) {
  const L = S.len, W = S.wid, [bw, bh] = itemBox(it, imgs), x = it.u * L, y = (1 - it.v) * W;
  if (it.mode === 'tile') {
    const r = it.rot * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), sx = Math.max(1, (bw * c + bh * s) * 1.35), sy = Math.max(1, (bw * s + bh * c) * 1.35), x0 = x % sx - sx, y0 = y % sy - sy;
    for (let i = 0; x0 + i * sx < L + sx; i++) for (let j = 0; y0 + j * sy < W + sy * 1.5; j++) put(x0 + i * sx, y0 + j * sy + (i & 1 ? sy / 2 : 0), it.rot);
    return;
  }
  put(x, y, it.rot);
  if (S.shape === 'snood') { if (x < bw) put(x + L, y, it.rot); if (x > L - bw) put(x - L, y, it.rot); }
  if (it.mode === 'both') put(L - x, W - y, it.rot + 180);
}
function items(g, w, h, S, side, imgs, ground) {
  const kx = w / S.len, ky = h / S.wid;
  for (const src of S.items) {
    if (src.k === 'btn' || src.side !== side) continue;
    const it = { ...src, bg: ground }, t = S.knit ? mk(w, h) : null, q = t ? t.getContext('2d', { willReadFrequently: true }) : g;
    q.save(); q.setTransform(kx, 0, 0, ky, 0, 0); if (!t) q.globalAlpha = it.op / 100;
    places(S, it, imgs, (x, y, r) => { q.save(); q.translate(x, y); q.rotate(r * Math.PI / 180); stamp(q, it, imgs, kx); q.restore(); });
    q.restore();
    if (t) { knitLayer(q, w, h, it); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = it.op / 100; g.drawImage(t, 0, 0); g.restore(); }
  }
}
function layer(S, side, imgs, w, h) { // один бік цілком
  const L = S.len, W = S.wid, c = mk(w, h), g = c.getContext('2d', { willReadFrequently: S.knit });
  if (side && S.back === 'neg') { // справжній жакард: той самий малюнок, нитки помінялись місцями
    const sw = v => v === S.c1 ? S.c2 : v === S.c2 ? S.c1 : v;
    const f = layer({ ...S, c1: S.c2, c2: S.c1, items: S.items.filter(i => !i.side).map(i => ({ ...i, col: sw(i.col) })) }, 0, imgs, w, h);
    g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(f, 0, 0); g.restore(); items(g, w, h, S, 1, imgs, S.c2); return c;
  }
  const plain = side && S.back === 'plain', T = () => g.setTransform(w / L, 0, 0, h / W, 0, 0); T();
  g.fillStyle = plain ? S.cb : S.c1; g.fillRect(0, 0, L, W);
  if (!plain) { g.save(); PATS[S.pat].d(g, L, W, S.patSize, S.c2, S.c3); g.restore(); }
  if (S.knit && !plain) yarns(g, w, h, [S.c1, S.c2, S.c3], S.pat === 'grad');
  if (S.stitch) { g.save(); g.strokeStyle = S.stitchCol; g.lineWidth = .28; g.lineCap = 'round'; g.setLineDash([.9, .75]);
    if (S.shape === 'snood') { g.beginPath(); for (const y of [1.2, W - 1.2]) { g.moveTo(0, y); g.lineTo(L, y); } } else outline(g, S, 1.2);
    g.stroke(); g.restore(); }
  items(g, w, h, S, side, imgs, plain ? S.cb : S.c1);
  if (S.edge === 'fringe' && (S.shape === 'straight' || S.shape === 'ascot')) { // меланжева планка, з якої виходить бахрома
    T(); const n = Math.round(W * 4), a = .25; for (let i = 0; i < 6; i++) for (let j = 0; j < n; j++) { g.fillStyle = hash(i + 3, j) < .5 ? S.edgeCol : S.edgeCol2; for (const x of [i * a, L - (i + 1) * a]) g.fillRect(x, j * W / n, a * 1.05, W / n * 1.05); }
  }
  return c;
}
// side: 0 лице, 1 виворіт
export function paint(cv, S, side, imgs, maxLen = 3072) {
  const L = S.len, W = S.wid, px = Math.min(maxLen / L, 2048 / W), g = cv.getContext('2d'), st = S.knit ? Math.min(S.gauge, px) : px;
  const w = Math.round(L * st), h = Math.round(W * st), up = S.knit ? Math.max(1, Math.floor(px / st)) : 1, c = layer(S, side, imgs, w, h);
  if (cv.width !== w * up || cv.height !== h * up) { cv.width = w * up; cv.height = h * up; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, cv.width, cv.height);
}
export function patThumb(cv, id, S) {
  cv.width = 200; cv.height = 104; const g = cv.getContext('2d'); g.scale(4, 4);
  g.fillStyle = S.c1; g.fillRect(0, 0, 50, 26); g.save(); PATS[id].d(g, 50, 26, id === 'folk' ? 12 : id === 'hound' ? 8 : 6, S.c2, S.c3); g.restore();
}
