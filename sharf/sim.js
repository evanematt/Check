// Фізика шарфа: майже нерозтяжна тканина з вагою, згином, тертям і контактом шарів.
// Нічого не тягне її назад: де поклали чи відпустили, там вона й лежить.
import { edges, clamp } from './model.js';
import { field } from './slender-field.js';

/* ---------- поверхня фігури ---------- */
const [GX, GY, GZ] = field.size, [OX, OY, OZ] = field.origin, CELL = field.cell;
function unpack(b64) {
  const s = atob(b64), D = new Float32Array(GX * GY * GZ).fill(.05); let q = 0;
  for (let i = 0; i < s.length; i++) { const v = s.charCodeAt(i); if (v === 127) { q += s.charCodeAt(i + 1) | s.charCodeAt(i + 2) << 8; i += 2; } else D[q++] = (v > 127 ? v - 256 : v) * .0008; }
  return D;
}
const maps = {}, bodyMap = tent => maps[+tent] ||= (() => { const a = unpack(field.body); if (tent) { const b = unpack(field.tent); for (let i = 0; i < a.length; i++) if (b[i] < a[i]) a[i] = b[i]; } return a; })();
const hit = new Float64Array(4); // відстань і напрям назовні
function probe(D, x, y, z) {
  const fx = (x - OX) / CELL, fy = (y - OY) / CELL, fz = (z - OZ) / CELL, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
  if (i < 0 || j < 0 || k < 0 || i >= GX - 1 || j >= GY - 1 || k >= GZ - 1) { hit[0] = 1; return 1; }
  const u = fx - i, v = fy - j, w = fz - k, q = (i * GY + j) * GZ + k, sx = GY * GZ;
  const a = D[q], b = D[q + 1], c = D[q + GZ], d = D[q + GZ + 1], e = D[q + sx], f = D[q + sx + 1], g = D[q + sx + GZ], h = D[q + sx + GZ + 1];
  const a0 = a + (b - a) * w, c0 = c + (d - c) * w, e0 = e + (f - e) * w, g0 = g + (h - g) * w, l = a0 + (c0 - a0) * v, r = e0 + (g0 - e0) * v;
  hit[0] = l + (r - l) * u;
  if (hit[0] < .04) {
    let nx = r - l, ny = (c0 - a0) * (1 - u) + (g0 - e0) * u, nz = ((b - a) * (1 - v) + (d - c) * v) * (1 - u) + ((f - e) * (1 - v) + (h - g) * v) * u;
    const n = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; hit[1] = nx / n; hit[2] = ny / n; hit[3] = nz / n;
  }
  return hit[0];
}

const SUB = 10, DT = 1 / 60, h = DT / SUB, h2 = h * h, G = 9.8;
export function makeSim(model, S, M, floorY, old) {
  const { mid, sArr, xArr, n, m } = model, loop = S.shape === 'snood', worn = S.pose === 'wrap' || S.pose === 'drape', L = S.len / 100, Wd = S.wid / 100, H = S.thick / 1000;
  const step = Math.max(.017, Math.sqrt(L * Wd / 1500)), NI = Math.min(128, Math.round(L / step) + (loop ? 0 : 1)), NJ = clamp(Math.round(Wd / step) + 1, 6, 30), N = NI * NJ;
  const X = new Float64Array(N * 3), P = new Float64Array(N * 3), Nr = new Float64Array(N * 3), rest = new Float64Array(N * 2), id = (i, j) => (loop ? (i + NI) % NI : i) * NJ + j;
  const D = worn ? bodyMap(S.tent) : null, [kS, kB0, mu, air] = M.el, kB = kB0 * .25 * 2 ** ((50 - S.folds) / 14);
  const gap = H + .003 + (M.fur || 0) * .5, skin = H / 2 + .005 + (M.fur || 0) * .3;
  let planeZ = 1; for (let c = 2; c < mid.length; c += 3) planeZ = Math.min(planeZ, mid[c] - skin); // стіл рівно під шарфом

  /* викрійка: пласкі координати кожного вузла */
  const sOf = i => L * i / (loop ? NI : NI - 1), find = (a, x) => { let p = 0, q = a.length - 1; while (q - p > 1) { const c = p + q >> 1; a[c] <= x ? p = c : q = c; } return [p, clamp((x - a[p]) / (a[q] - a[p] || 1), 0, 1)]; };
  for (let i = 0; i < NI; i++) {
    const s = sOf(i), [lo, hi] = edges(S, s), [a, fa] = find(sArr, s);
    for (let j = 0; j < NJ; j++) {
      const x = j / (NJ - 1) * 2 - 1, k = id(i, j), [b, fb] = find(xArr, x), at = (i, j, c) => mid[(i * (m + 1) + j) * 3 + c]; rest[k * 2] = s; rest[k * 2 + 1] = lo + (hi - lo) * (x + 1) / 2;
      for (let c = 0; c < 3; c++) X[k * 3 + c] = (at(a, b, c) * (1 - fa) + at(a + 1, b, c) * fa) * (1 - fb) + (at(a, b + 1, c) * (1 - fa) + at(a + 1, b + 1, c) * fa) * fb;
    }
  }
  if (old) for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) old.sample(i / (loop ? NI : NI - 1), j / (NJ - 1), X, id(i, j) * 3); // змінили розмір чи матеріал: шарф лишається, де лежав
  P.set(X);

  /* зв'язки: вздовж і впоперек, діагоналі, згин */
  const C = [], link = (a, b, k, kc) => { let ds = Math.abs(rest[a * 2] - rest[b * 2]); if (loop) ds = Math.min(ds, L - ds); C.push(a, b, Math.hypot(ds, rest[a * 2 + 1] - rest[b * 2 + 1]), k, kc); };
  for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) {
    const a = id(i, j), r = loop || i < NI - 1;
    if (loop || i < NI - 2) link(a, id(i + 2, j), 0, kB); if (j < NJ - 2) link(a, id(i, j + 2), 0, kB);
    if (r && j < NJ - 1) { link(a, id(i + 1, j + 1), kS * .25, kS * .05); link(id(i + 1, j), id(i, j + 1), kS * .25, kS * .05); }
    if (j < NJ - 1) link(a, id(i, j + 1), kS, kS * .5);
    if (r) link(a, id(i + 1, j), kS, kS * .5);
  }
  const con = Float64Array.from(C), nc = con.length;

  /* шари шарфа не проходять один крізь одного */
  let pairs = new Int32Array(0), np = 0; const reach = step, hc = step * 1.6, head = new Int32Array(4096), next = new Int32Array(N);
  const key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 4095;
  function neighbours() {
    head.fill(-1); np = 0; const R2 = (reach + .012) ** 2, list = [];
    for (let a = 0; a < N; a++) { const c = a * 3, ax = X[c], ay = X[c + 1], az = X[c + 2], x = Math.floor(ax / hc), y = Math.floor(ay / hc), z = Math.floor(az / hc);
      for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) for (let k = z - 1; k <= z + 1; k++) for (let b = head[key(i, j, k)]; b >= 0; b = next[b]) {
        const d = b * 3, dx = X[d] - ax, dy = X[d + 1] - ay, dz = X[d + 2] - az; if (dx * dx + dy * dy + dz * dz > R2 || Math.floor(X[d] / hc) !== i || Math.floor(X[d + 1] / hc) !== j || Math.floor(X[d + 2] / hc) !== k) continue;
        let ds = Math.abs(rest[b * 2] - rest[a * 2]); if (loop) ds = Math.min(ds, L - ds); const dw = rest[b * 2 + 1] - rest[a * 2 + 1]; if (ds * ds + dw * dw < 12 * step * step) continue; /* сусіди по тканині, а не інший шар */ list.push(a, b);
      }
      const q = key(x, y, z); next[a] = head[q]; head[q] = a; }
    if (list.length > pairs.length) pairs = new Int32Array(list.length * 2); pairs.set(list); np = list.length;
  }
  function normals() {
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) {
      const a = id(loop || i ? i - 1 : 0, j) * 3, b = id(loop || i < NI - 1 ? i + 1 : i, j) * 3, c = id(i, j ? j - 1 : 0) * 3, d = id(i, j < NJ - 1 ? j + 1 : j) * 3, o = id(i, j) * 3;
      const ax = X[b] - X[a], ay = X[b + 1] - X[a + 1], az = X[b + 2] - X[a + 2], bx = X[d] - X[c], by = X[d + 1] - X[c + 1], bz = X[d + 2] - X[c + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.sqrt(x * x + y * y + z * z); if (l > 1e-9) { Nr[o] = x / l; Nr[o + 1] = y / l; Nr[o + 2] = z / l; }
    }
  }
  function layers() {
    for (let q = 0; q < np; q += 2) {
      const a = pairs[q] * 3, b = pairs[q + 1] * 3, dx = X[a] - X[b], dy = X[a + 1] - X[b + 1], dz = X[a + 2] - X[b + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > reach * reach) continue;
      let nx = Nr[b], ny = Nr[b + 1], nz = Nr[b + 2]; const f = nx * Nr[a] + ny * Nr[a + 1] + nz * Nr[a + 2], sg = f < 0 ? -1 : 1; if (f * sg < .4) { if (d2 < gap * gap && d2 > 1e-10) { const l = Math.sqrt(d2), e = Math.min(gap - l, .002) * .25 / l; X[a] += dx * e; X[a + 1] += dy * e; X[a + 2] += dz * e; X[b] -= dx * e; X[b + 1] -= dy * e; X[b + 2] -= dz * e; } continue; } // шари впоперек: просто не злипаються
      nx += Nr[a] * sg; ny += Nr[a + 1] * sg; nz += Nr[a + 2] * sg;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      const px = P[a] - P[b], py = P[a + 1] - P[b + 1], pz = P[a + 2] - P[b + 2], was = px * nx + py * ny + pz * nz; if (was < 0) { nx = -nx; ny = -ny; nz = -nz; } // з якого боку був шар, з того й лишається
      const s = dx * nx + dy * ny + dz * nz; if (s >= gap) continue;
      const lat = 1 - (d2 - s * s) / (reach * reach); if (lat <= 0) continue; const e = Math.min(gap - s, .002) * .5 * lat; X[a] += nx * e; X[a + 1] += ny * e; X[a + 2] += nz * e; X[b] -= nx * e; X[b + 1] -= ny * e; X[b + 2] -= nz * e;
      const rx = dx - px, ry = dy - py, rz = dz - pz, rn = rx * nx + ry * ny + rz * nz, up = clamp((rn + 2 * e) / 2, 0, e), tx = rx - rn * nx, ty = ry - rn * ny, tz = rz - rn * nz, t = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (up) { P[a] += nx * up; P[a + 1] += ny * up; P[a + 2] += nz * up; P[b] -= nx * up; P[b + 1] -= ny * up; P[b + 2] -= nz * up; } // без відскоку, далі тертя між шарами
      if (t > 1e-9) { const w = Math.min(1, mu * 2 * e / t) * .5; X[a] -= tx * w; X[a + 1] -= ty * w; X[a + 2] -= tz * w; X[b] += tx * w; X[b + 1] += ty * w; X[b + 2] += tz * w; }
    }
  }
  // виштовхнути вузол на поверхню; тертя тримає, поки ковзання менше за притиск
  function contact(c, pen, nx, ny, nz, mu) {
    X[c] += nx * pen; X[c + 1] += ny * pen; X[c + 2] += nz * pen;
    const dx = X[c] - P[c], dy = X[c + 1] - P[c + 1], dz = X[c + 2] - P[c + 2], dn = dx * nx + dy * ny + dz * nz, tx = dx - dn * nx, ty = dy - dn * ny, tz = dz - dn * nz, t = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (t > 1e-9) { const w = Math.min(1, mu * pen / t); X[c] -= tx * w; X[c + 1] -= ty * w; X[c + 2] -= tz * w; }
    if (dn > 0) { P[c] += nx * dn; P[c + 1] += ny * dn; P[c + 2] += nz * dn; } // поверхня не підкидає тканину
  }
  function solve(from, to, by) {
    for (let q = from; q !== to; q += by) {
      const a = con[q] * 3, b = con[q + 1] * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz), r = l - con[q + 2], k = r > 0 ? con[q + 3] : con[q + 4];
      if (!k || l < 1e-9) continue; const f = r * k / l / 2; X[a] += dx * f; X[a + 1] += dy * f; X[a + 2] += dz * f; X[b] -= dx * f; X[b + 1] -= dy * f; X[b + 2] -= dz * f;
    }
  }

  let grab = null, awake = true, acc = 0, calm = 0, idle = 0, age = old ? 1 : 0;
  const force = 1.5 * G * N; // рука не сильніша за півтори ваги шарфа, тому він їде слідом, а не тягнеться
  function sub() {
    const dmp = Math.exp(-(air + (age < .7 ? 10 : 0) + Math.min(14, calm * 5) + Math.max(0, idle - 3) * 12) * h), top = .0045;
    for (let c = 0; c < X.length; c += 3) {
      let vx = (X[c] - P[c]) * dmp, vy = (X[c + 1] - P[c + 1]) * dmp, vz = (X[c + 2] - P[c + 2]) * dmp; const v = Math.sqrt(vx * vx + vy * vy + vz * vz); if (v > top) { const f = top / v; vx *= f; vy *= f; vz *= f; }
      P[c] = X[c]; P[c + 1] = X[c + 1]; P[c + 2] = X[c + 2]; X[c] += vx; X[c + 1] += vy - (worn ? G * h2 : 0); X[c + 2] += vz - (worn ? 0 : G * h2);
    }
    if (grab) {
      let ex = 0, ey = 0, ez = 0; for (const [k, dx, dy, dz] of grab.nodes) { ex += grab.x + dx - X[k * 3]; ey += grab.y + dy - X[k * 3 + 1]; ez += grab.z + dz - X[k * 3 + 2]; }
      const c = grab.nodes.length; ex /= c; ey /= c; ez /= c; const l = Math.hypot(ex, ey, ez), f = Math.min(.12, force / c * h2 / (l || 1));
      for (const [k] of grab.nodes) { X[k * 3] += ex * f; X[k * 3 + 1] += ey * f; X[k * 3 + 2] += ez * f; for (let q = k * 3; q < k * 3 + 3; q++) P[q] += (X[q] - P[q]) * .12; }
    }
    solve(0, nc, 5); layers(); solve(nc - 5, -5, -5);
    for (let c = 0; c < X.length; c += 3) {
      if (D) { if (probe(D, X[c], X[c + 1], X[c + 2]) < skin) contact(c, Math.min(skin - hit[0], .01), hit[1], hit[2], hit[3], mu); if (X[c + 1] < floorY + skin) contact(c, floorY + skin - X[c + 1], 0, 1, 0, mu); }
      else if (X[c + 2] < planeZ + skin) contact(c, planeZ + skin - X[c + 2], 0, 0, 1, mu);
    }
  }

  /* вузли -> усі вершини моделі, плавно (Катмулл-Ром) */
  const fine = new Float32Array(mid.length), row = new Float64Array(NJ * 3);
  function weights(f, cnt, wrap) {
    let a = Math.floor(f); if (!wrap) a = clamp(a, 0, cnt - 2); const t = f - a, u = t * t, v = u * t, w = [(-v + 2 * u - t) / 2, (3 * v - 5 * u + 2) / 2, (-3 * v + 4 * u + t) / 2, (v - u) / 2], k = [a - 1, a, a + 1, a + 2];
    if (wrap) return [k.map(q => (q % cnt + cnt) % cnt), w];
    if (k[0] < 0) { w[1] += 2 * w[0]; w[2] -= w[0]; k[0] = 0; w[0] = 0; } if (k[3] > cnt - 1) { w[2] += 2 * w[3]; w[1] -= w[3]; k[3] = cnt - 1; w[3] = 0; } // край продовжуємо по прямій
    return [k, w];
  }
  const WI = sArr.map(s => weights(s / L * (loop ? NI : NI - 1), NI, loop)), WJ = xArr.map(x => weights((x + 1) / 2 * (NJ - 1), NJ, false));
  function apply() {
    for (let i = 0, o = 0; i <= n; i++) {
      const [r, w] = WI[i], a = r[0] * NJ * 3, b = r[1] * NJ * 3, c = r[2] * NJ * 3, d = r[3] * NJ * 3;
      for (let q = 0; q < NJ * 3; q++) row[q] = w[0] * X[a + q] + w[1] * X[b + q] + w[2] * X[c + q] + w[3] * X[d + q];
      for (let j = 0; j <= m; j++) { const [k, y] = WJ[j]; for (let q = 0; q < 3; q++) fine[o++] = y[0] * row[k[0] * 3 + q] + y[1] * row[k[1] * 3 + q] + y[2] * row[k[2] * 3 + q] + y[3] * row[k[3] * 3 + q]; }
    }
    if (D) for (let c = 0; c < fine.length; c += 3) if (probe(D, fine[c], fine[c + 1], fine[c + 2]) < skin - .002) { const e = skin - .002 - hit[0]; fine[c] += hit[1] * e; fine[c + 1] += hit[2] * e; fine[c + 2] += hit[3] * e; } // між вузлами тіло теж не проступає
    model.skin(fine);
  }
  if (old) apply();
  return {
    shape: S.shape, pose: S.pose, size: S.len + '×' + S.wid, X, N, con, wall: planeZ + skin - H / 2 - .0015,
    get awake() { return awake; }, get grabbed() { return !!grab; },
    get fallen() { let y = -9; for (let c = 1; c < X.length; c += 3) y = Math.max(y, X[c]); return worn && y < 1; },
    wake() { awake = true; calm = idle = 0; },
    sample(u, v, out, o) { const [a, w] = weights(u * (loop ? NI : NI - 1), NI, loop), [b, y] = weights(v * (NJ - 1), NJ, false); for (let c = 0; c < 3; c++) { let s = 0; for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) s += w[p] * y[q] * X[(a[p] * NJ + b[q]) * 3 + c]; out[o + c] = s; } },
    grab(p) {
      let best = 1e9, bk = 0; for (let k = 0; k < N; k++) { const d = Math.hypot(X[k * 3] - p.x, X[k * 3 + 1] - p.y, X[k * 3 + 2] - p.z); if (d < best) best = d, bk = k; }
      const bi = Math.floor(bk / NJ), bj = bk % NJ, nodes = [];
      for (let i = bi - 2; i <= bi + 2; i++) for (let j = bj - 2; j <= bj + 2; j++) if ((loop || i >= 0 && i < NI) && j >= 0 && j < NJ) { const k = id(i, j); nodes.push([k, X[k * 3] - p.x, X[k * 3 + 1] - p.y, X[k * 3 + 2] - p.z]); }
      grab = { nodes, x: p.x, y: p.y, z: p.z }; awake = true; calm = 0;
    },
    pull(p) { if (grab) { grab.x = p.x; grab.y = p.y; grab.z = p.z + (worn ? 0 : .035); } }, // на столі тканину трохи піднімаємо пальцями
    release() { grab = null; calm = 0; },
    step(dt) {
      if (!awake) return false; acc = Math.min(acc + dt, DT * 2.2); if (acc < DT) return false;
      while (acc >= DT) {
        acc -= DT; age += DT; idle = grab ? 0 : idle + DT; normals(); neighbours(); for (let i = 0; i < SUB; i++) sub();
        let v = 0, s = 0; for (let c = 0; c < X.length; c += 3) { const e = Math.hypot(X[c] - P[c], X[c + 1] - P[c + 1], X[c + 2] - P[c + 2]) / h; s += e; if (e > v) v = e; }
        s /= N; calm = grab || age < 1.2 ? 0 : s < .06 ? calm + DT : Math.max(0, calm - DT); if (calm > .8 && s < .004 && v < .05 || calm > 5 || idle > 8) awake = false;
      }
      apply(); return true;
    },
  };
}
// відсунути кінчик нитки від фігури
export function clearBody(p, tent, r) { const D = bodyMap(tent); for (let i = 0; i < 3 && probe(D, p.x, p.y, p.z) < r; i++) { const e = r - hit[0]; p.x += hit[1] * e; p.y += hit[2] * e; p.z += hit[3] * e; } }
