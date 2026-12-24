// Геометрія шарфа: контур (форма) + поза (крива в просторі) -> лицьова і виворітна поверхні.
// Усі розміри в метрах. s — вздовж шарфа, t — впоперек.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;

/* ---------- фігура як поле відстаней ---------- */
const ELL = [[0, 1.295, -.012, .205, .085, .092], [0, 1.15, 0, .168, .23, .118], [0, .9, 0, .16, .22, .112]];
const ell = (x, y, z, e) => {
  const a = (x - e[0]) / e[3], b = (y - e[1]) / e[4], c = (z - e[2]) / e[5];
  const k0 = Math.hypot(a, b, c), k1 = Math.hypot(a / e[3], b / e[4], c / e[5]);
  return k1 < 1e-9 ? -.1 : k0 * (k0 - 1) / k1;
};
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export function torso(x, y, z) {
  const ny = clamp(y, 1.3, 1.62);
  let d = Math.hypot(x, y - ny, z + .012) - .057;
  d = smin(d, ell(x, y, z, ELL[0]), .09);
  d = smin(d, ell(x, y, z, ELL[1]), .06);
  return smin(d, ell(x, y, z, ELL[2]), .08);
}
export function sdf(x, y, z) { // тулуб і руки
  const t = clamp((1.28 - y) / .7, 0, 1);
  return Math.min(torso(x, y, z), Math.hypot(Math.abs(x) - .205 - .03 * t, y - 1.28 + .7 * t, z + .014 - .03 * t) - .046 + .016 * t);
}
function push(p, min) {
  for (let i = 0; i < 3; i++) {
    const d = sdf(p.x, p.y, p.z);
    if (d >= min) return;
    const e = .003;
    let gx = sdf(p.x + e, p.y, p.z) - d, gy = sdf(p.x, p.y + e, p.z) - d, gz = sdf(p.x, p.y, p.z + e) - d;
    const l = Math.hypot(gx, gy, gz) || 1, k = (min - d) / l;
    p.x += gx * k; p.y += gy * k; p.z += gz * k;
  }
}
export function torsoGeometry(y0, y1) {
  const pos = [], idx = [], ny = 90, na = 72;
  for (let i = 0; i <= ny; i++) for (let j = 0; j <= na; j++) {
    const y = mix(y0, y1, i / ny), a = j / na * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a);
    let lo = 0, hi = .5;
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; torso(m * sx, y, m * cz - .01) < 0 ? lo = m : hi = m; }
    pos.push(lo * sx, y, lo * cz - .01);
    if (i < ny && j < na) { const q = i * (na + 1) + j; idx.push(q, q + 1, q + na + 2, q, q + na + 2, q + na + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* ---------- контур ---------- */
export function edges(S, s) {
  const L = S.len / 100, W = S.wid / 100, h = W / 2, e = Math.min(s, L - s), m = .0015;
  switch (S.shape) {
    case 'round': return e < h ? [-1, 1].map(k => k * Math.max(m, Math.sqrt(Math.max(0, h * h - (h - e) ** 2)))) : [-h, h];
    case 'point': { const k = Math.max(m, h * Math.min(1, e / (W * .65))); return [-k, k]; }
    case 'ascot': { const k = h * mix(.42, 1, smooth(L * .12, L * .34, Math.abs(s - L / 2))); return [-k, k]; }
    case 'tri': return [h - Math.max(m * 2, W * Math.min(1, e / (L / 2))), h];
  }
  return [-h, h];
}
// ламані, по яких кріпляться бахрома, китиці й помпони (проти годинникової стрілки)
export function edgePaths(S) {
  const L = S.len / 100, W = S.wid / 100, n = 40, up = s => [s, edges(S, s)[1]], dn = s => [s, edges(S, s)[0]];
  const seq = (a, b, f) => Array.from({ length: n + 1 }, (_, i) => f(mix(a, b, i / n)));
  if (S.shape === 'tri' || S.shape === 'snood') return [seq(0, L, dn)];
  if (S.shape === 'round' || S.shape === 'point') {
    const r = Math.min(L / 2, S.shape === 'round' ? W / 2 : W * .65);
    return [[...seq(L - r, L, dn), ...seq(L, L - r, up)], [...seq(r, 0, up), ...seq(0, r, dn)]];
  }
  return [[dn(L), up(L)], [up(0), dn(0)]];
}

/* ---------- пози ---------- */
const NZ = -.012;
const neck = (phi, r, y) => V(Math.sin(phi) * r, y, NZ + Math.cos(phi) * r);
function sampled(pts, closed) {
  const P = new THREE.CatmullRomCurve3(pts, closed, 'centripetal').getPoints(900), D = [0];
  for (let i = 1; i < P.length; i++) D.push(D[i - 1] + P[i].distanceTo(P[i - 1]));
  return { P, D };
}
function look({ P, D }, d) {
  let a = 0, b = D.length - 1;
  while (b - a > 1) { const m = a + b >> 1; D[m] <= d ? a = m : b = m; }
  return P[a].clone().lerp(P[b], clamp((d - D[a]) / (D[b] - D[a] || 1), 0, 1));
}
function frames(S, sArr) {
  const L = S.len / 100, W = S.wid / 100, H = S.thick / 1000, tri = S.shape === 'tri', loop = S.shape === 'snood';
  const n = sArr.length, F = [], UP = V(0, 1, 0);
  const Wc = tri ? W : Math.min(W * .95, .10 + W * .15), Wh = tri ? W : Math.min(W * .92, .11 + W * .36);
  if (S.pose === 'wrap' || S.pose === 'drape') {
    let at, hang = () => 0;
    if (loop) {
      const turns = L > 1.05 ? 2 : 1, r = Math.max(L / turns / 2 / Math.PI, .085), pts = [], N = 40 * turns;
      const reach = Math.min(2 * r, .235), ca = reach / (2 * r), sa = Math.sqrt(1 - ca * ca);
      for (let i = 0; i < N; i++) {
        const a = -Math.PI + i / N * turns * 2 * Math.PI, lay = turns > 1 ? (1 - Math.cos(i / N * 2 * Math.PI)) / 2 : 0;
        const f = r * (1 + Math.cos(a)), p = V(Math.sin(a) * Math.min(r, .125 + (r - .125) * .4) * (1 + lay * .12), 1.45 - f * sa * (1 - lay * .35) - .03 * (1 + Math.cos(a)) / 2, NZ - .092 - lay * .02 + f * ca + lay * .035 * (1 + Math.cos(a)) / 2);
        push(p, .03 + lay * .02); pts.push(p);
      }
      const c = sampled(pts, true), tot = c.D[c.D.length - 1];
      at = s => look(c, s / L * tot);
    } else {
      const drape = S.pose === 'drape', hx = tri ? .085 : drape ? Wh / 2 + .02 : Wh * .37;
      const half = side => {
        const o = side > 0 ? 0 : .016 + H, r0 = .098 + H, p = [];
        if (!drape) p.push(neck(.5, r0, 1.392), neck(1.1, r0, 1.41), neck(1.9, r0, 1.442), neck(2.6, r0 + o * .6, 1.458));
        p.push(neck(Math.PI, r0 + o, 1.462), neck(3.75, r0 + .012 + o, 1.462), neck(4.4, r0 + .018, 1.45));
        p.push(neck(5.05, r0 + .034 + o * .5, 1.405), V(-(hx * .4 + .062), 1.335, .128 + o), V(-(hx * .8 + .02), 1.24, .146 + o), V(-hx, 1.12, .152 + o), V(-hx, .9, .152 + o), V(-hx, .3, .152 + o), V(-hx, -1.2, .152 + o));
        return p.map(q => (q.x *= side, q));
      };
      const mid = drape ? [] : [neck(0, .1 + H, 1.386)];
      let R = half(1), Lf = half(-1);
      if (drape) { Lf.shift(); }
      const pts = [...Lf.reverse(), ...mid, ...R], c = sampled(pts, false);
      const m = drape ? V(0, 1.462, NZ - .098 - H) : mid[0];
      let c0 = 0, best = 9;
      c.P.forEach((p, i) => { const d = p.distanceTo(m); if (d < best) best = d, c0 = c.D[i]; });
      at = s => look(c, c0 + s - L / 2);
      hang = (p, s) => (drape || Math.abs(s - L / 2) > .34) && p.z > 0 ? smooth(1.42, 1.27, p.y) : 0;
    }
    for (let i = 0; i < n; i++) {
      const s = sArr[i], C = at(s), h = hang(C, s), rad = V(C.x, 0, C.z - NZ).normalize();
      const N = rad.clone(); N.y = tri ? .9 * rad.x * rad.x : .32;
      N.normalize().lerp(V(rad.x * .12, .02, 1), h).normalize();
      F.push({ C, N, h, body: true, w: mix(Wc, Wh, h) / W, bulge: tri ? 0 : (1 - h) * .018, off: tri ? .04 - W / 2 : 0 });
    }
    // згладити нормалі, щоб стрічка не ламалась на переході шия -> груди
    for (let k = 0; k < 8; k++) {
      const M = F.map(f => f.N.clone());
      for (let i = 0; i < n; i++) {
        const a = M[i ? i - 1 : loop ? n - 2 : 0], b = M[i < n - 1 ? i + 1 : loop ? 1 : n - 1];
        F[i].N.add(a).add(b).normalize();
      }
    }
  } else if (S.pose === 'fold' && !tri) { // складений навпіл, кінці розходяться літерою V
    const R = .003 + H * .8, q = Math.PI * R, top = 1.6;
    for (const s of sArr) {
      let d = loop ? s - L / 2 : s - L * .44, a, y = 0, z;
      const str = loop ? (L - 2 * q) / 2 : 9;
      if (Math.abs(d) < q / 2) { a = d / R; F.push({ C: V(0, top + Math.cos(a) * R, Math.sin(a) * R), N: V(0, Math.cos(a), Math.sin(a)) }); }
      else if (Math.abs(d) < q / 2 + str) { z = Math.sign(d); F.push({ C: V(0, top - (Math.abs(d) - q / 2), z * R), N: V(0, 0, z) }); }
      else { a = Math.PI / 2 * Math.sign(d) + (d - Math.sign(d) * (q / 2 + str)) / R; F.push({ C: V(0, top - str + Math.cos(a) * R, Math.sin(a) * R), N: V(0, Math.cos(a), Math.sin(a)) }); }
      const f = F[F.length - 1]; f.h = 1; f.w = 1; f.bulge = 0;
      if (!loop) { const g = .125 * (smooth(-R * 3, R * 3, d) * 2 - 1), y = f.C.y - top; f.C.x = y * Math.sin(g); f.C.y = top + y * Math.cos(g); }
    }
  } else if (loop) {
    const r = L / 2 / Math.PI;
    for (const s of sArr) { const a = s / L * 2 * Math.PI - Math.PI; F.push({ C: V(Math.sin(a) * r, 1, Math.cos(a) * r), N: V(Math.sin(a), 0, Math.cos(a)), h: 0, w: 1, bulge: .012, flat: 1 }); }
  } else for (const s of sArr) F.push({ C: V(s - L / 2, 1, 0), N: V(0, 0, 1), h: 0, w: 1, bulge: 0, flat: 1 });
  for (let i = 0; i < n; i++) {
    const a = i ? i - 1 : loop ? n - 2 : 0, b = i < n - 1 ? i + 1 : loop ? 1 : n - 1;
    const T = F[b].C.clone().sub(F[a].C).normalize(), f = F[i];
    f.A = f.N.clone().cross(T).normalize(); if (!f.A.lengthSq()) f.A.copy(UP);
    f.N = T.clone().cross(f.A).normalize(); f.T = T;
  }
  return F;
}

/* ---------- сітка ---------- */
export function buildScarf(S) {
  const L = S.len / 100, W = S.wid / 100, H = S.thick / 1000, loop = S.shape === 'snood', tri = S.shape === 'tri';
  const n = 320, m = 44, row = m + 1, K = S.folds / 100, sArr = [], xArr = [];
  for (let i = 0; i <= n; i++) { const x = i / n; sArr.push(L * (loop ? x : x - .6 * Math.sin(2 * Math.PI * x) / (2 * Math.PI))); }
  for (let j = 0; j <= m; j++) { const x = j / m * 2 - 1; xArr.push(x * (1.5 - .5 * x * x)); }
  const F = frames(S, sArr), mid = [], p = V(0, 0, 0), E = sArr.map(s => edges(S, s));
  for (let i = 0; i <= n; i++) {
    const f = F[i], s = sArr[i], [b, t] = E[i];
    for (let j = 0; j <= m; j++) {
      const x = xArr[j], q = mix(b, t, (x + 1) / 2);
      p.copy(f.C).addScaledVector(f.A, q * f.w + (f.off || 0));
      let d = f.bulge * (1 - x * x);
      if (f.flat) d += K * (.011 * Math.sin(s * 11 + q * 5) + .008 * Math.sin(s * 23 - q * 14 + 1) + .005 * Math.sin(q * 26 + s * 4)) * (loop ? Math.sin(Math.PI * s / L) ** 2 : 1);
      else {
        const tight = Math.sqrt(Math.max(.08, 1 / f.w - 1)), Ln = W * f.w, k = tri ? 3 : clamp(Math.round(W / .055), 2, 7);
        const a = K * 1.5 * Math.min(.026, Ln / (Math.PI * k) * tight) * (tri ? .5 : 1), wob = loop ? Math.sin(s / L * 4 * Math.PI) : Math.sin(s * 5);
        const u = q / W * k * Math.PI * 2 + wob * .9;
        d += a * (1 + Math.sin(u) * .8 + .2 * Math.sin(u * 1.7 + (loop ? 0 : s * 7)));
      }
      if (f.body) push(p, .007 + H / 2);
      mid.push(p.x + f.N.x * d, p.y + f.N.y * d, p.z + f.N.z * d);
    }
  }
  const get = (i, j) => (i * row + j) * 3, sides = [new Float32Array(mid.length), new Float32Array(mid.length)];
  const uv = [new Float32Array(row * (n + 1) * 2), new Float32Array(row * (n + 1) * 2)], half = new Float32Array(row * (n + 1));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const [eb, et] = E[i], q = mix(eb, et, (xArr[j] + 1) / 2), s = sArr[i], g = i * row + j;
    const e = Math.min(q - eb, et - q, loop ? 9 : Math.min(s, L - s)), k = Math.min(1, e / (H / 2));
    half[g] = H / 2 * Math.sqrt(Math.max(0, 1 - (1 - k) ** 2)) + .00015;
    for (let sd = 0; sd < 2; sd++) { uv[sd][g * 2] = sd ? 1 - s / L : s / L; uv[sd][g * 2 + 1] = q / W + .5; }
  }
  const A = V(0, 0, 0), B = V(0, 0, 0);
  // середина тканини -> лице й виворіт на відстані половини товщини
  function offset(src) {
    for (let i = 0; i <= n; i++) {
      const i0 = i ? i - 1 : loop ? n - 1 : 0, i1 = i < n ? i + 1 : loop ? 1 : n;
      for (let j = 0; j <= m; j++) {
        const a = get(i0, j), b = get(i1, j), c = get(i, j ? j - 1 : 0), d = get(i, j < m ? j + 1 : m), o = get(i, j);
        const ax = src[b] - src[a], ay = src[b + 1] - src[a + 1], az = src[b + 2] - src[a + 2], bx = src[d] - src[c], by = src[d + 1] - src[c + 1], bz = src[d + 2] - src[c + 2];
        let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.sqrt(x * x + y * y + z * z), h = half[i * row + j];
        if (l > 1e-12) { x *= h / l; y *= h / l; z *= h / l; } else { x = F[i].N.x * h; y = F[i].N.y * h; z = F[i].N.z * h; }
        sides[0][o] = src[o] + x; sides[0][o + 1] = src[o + 1] + y; sides[0][o + 2] = src[o + 2] + z;
        sides[1][o] = src[o] - x; sides[1][o + 1] = src[o + 1] - y; sides[1][o + 2] = src[o + 2] - z;
      }
    }
  }
  const normals = g => {
    g.computeVertexNormals(); if (!loop) return;
    const N = g.attributes.normal; for (let j = 0; j <= m; j++) { const k = n * row + j; A.fromBufferAttribute(N, j); B.fromBufferAttribute(N, k); A.add(B).normalize(); N.setXYZ(j, A.x, A.y, A.z); N.setXYZ(k, A.x, A.y, A.z); }
  };
  offset(mid);
  const geos = sides.map((pos, sd) => {
    const idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = i * row + j, b = a + row, c = b + 1, d = a + 1;
      sd ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv[sd], 2));
    g.setIndex(idx); normals(g); g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere.radius += 1; // запас, бо тканину відтягують
    return g;
  });
  const skin = src => { offset(src); geos.forEach(g => { g.attributes.position.needsUpdate = true; normals(g); }); };
  // точка поверхні за координатами сторони u,v (0..1)
  const find = (arr, x) => { let a = 0, b = arr.length - 1; while (b - a > 1) { const k = a + b >> 1; arr[k] <= x ? a = k : b = k; } return [a, clamp((x - arr[a]) / (arr[b] - arr[a] || 1), 0, 1)]; };
  function at(side, u, v) {
    const s = clamp(side ? 1 - u : u, 0, 1) * L, [eb, et] = edges(S, s), [i, fi] = find(sArr, s);
    const [j, fj] = find(xArr, clamp(((v - .5) * W - eb) / (et - eb), 0, 1) * 2 - 1);
    const rd = (at, i, j) => V(0, 0, 0).fromBufferAttribute(at, i * row + j);
    const bil = at => rd(at, i, j).lerp(rd(at, i + 1, j), fi).lerp(rd(at, i, j + 1).lerp(rd(at, i + 1, j + 1), fi), fj);
    const P = geos[side].attributes.position, N = bil(geos[side].attributes.normal).normalize();
    const T = rd(P, i + 1, j).sub(rd(P, i, j)).normalize(); if (side) T.negate();
    T.addScaledVector(N, -T.dot(N)).normalize();
    return { p: bil(P), n: N, t: T, a: N.clone().cross(T) };
  }
  return { geos, at, skin, mid, n, m, sArr };
}

export const pushOut = push;
