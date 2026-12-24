// Фізика тканини: сітка вузлів з пружними зв'язками, яку можна тягнути; пружина повертає її в позу.
import { sdf, pushOut, clamp } from './model.js';

const SUB = 8, DT = 1 / 60, h = DT / SUB, Q = 4; // Q: один вузол на 4 клітинки сітки моделі
export function makeSim(model, S, M) {
  const { n, m, mid, sArr } = model, loop = S.shape === 'snood', worn = S.pose === 'wrap' || S.pose === 'drape', fold = S.pose === 'fold' && S.shape !== 'tri';
  const L = S.len / 100, NI = n / Q + (loop ? 0 : 1), NJ = m / Q + 1, N = NI * NJ, id = (i, j) => (loop ? (i + NI) % NI : i) * NJ + j;
  const R = new Float64Array(N * 3), X = new Float64Array(N * 3), P = new Float64Array(N * 3), K = new Float64Array(N), lim = new Float64Array(N), pin = new Int32Array(N).fill(-1), reach = new Float64Array(N), back = new Uint8Array(N); // back: задня половина складеного шарфа, не пускаємо її крізь передню
  const E = M.el; // [жорсткість, межа розтягу, повернення, затухання, згин]
  for (let i = 0; i < NI; i++) {
    const s = sArr[i * Q], far = Math.abs(s - L / 2);
    for (let j = 0; j < NJ; j++) {
      const k = id(i, j), o = (i * Q * (m + 1) + j * Q) * 3;
      for (let c = 0; c < 3; c++) X[k * 3 + c] = P[k * 3 + c] = R[k * 3 + c] = mid[o + c];
      const hold = fold ? far < .035 : worn && !loop ? far < (S.pose === 'wrap' ? .3 : .13) : false;
      K[k] = E[2] * (hold ? 26 : S.pose === 'flat' ? 5 : worn ? 2 : 1);
      back[k] = fold && !loop && s < L / 2 ? 1 : 0;
      if (worn) lim[k] = Math.min(sdf(R[k * 3], R[k * 3 + 1], R[k * 3 + 2]), .007 + S.thick / 2000);
      if (!loop && (fold || worn) && !hold) { // далі від місця, де шарф тримається, ніж дозволяє тканина, не відтягнеш
        const lock = fold ? .035 : S.pose === 'wrap' ? .3 : .13; let a = i;
        while (Math.abs(sArr[a * Q] - L / 2) >= lock && (s > L / 2 ? a > 0 : a < NI - 1)) a += s > L / 2 ? -1 : 1;
        pin[k] = id(a, j); reach[k] = Math.abs(s - sArr[a * Q]) * E[1] + .004;
      }
    }
  }
  const C = [], link = (a, b, k, soft) => { const d = Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2]); C.push(a, b, d, k, soft ? 1e9 : d * E[1] + .0004); };
  for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) {
    const ii = loop || i < NI - 1, a = id(i, j);
    if (ii) link(a, id(i + 1, j), E[0]);
    if (j < NJ - 1) link(a, id(i, j + 1), E[0]);
    if (ii && j < NJ - 1) { link(a, id(i + 1, j + 1), E[0] * .4, 1); link(id(i + 1, j), id(i, j + 1), E[0] * .4, 1); }
    if (loop || i < NI - 2) link(a, id(i + 2, j), E[4], 1);
    if (j < NJ - 2) link(a, id(i, j + 2), E[4], 1);
  }
  const con = Float64Array.from(C), damp = Math.exp(-E[3] * h), fine = new Float32Array(mid.length), row = new Float64Array(NJ * 3);
  // ваги Катмулла-Рома: зсуви вузлів -> плавні зсуви всіх вершин
  const W = [0, 1, 2, 3].map(q => { const t = q / Q, a = t * t, b = a * t; return [(-b + 2 * a - t) / 2, (3 * b - 5 * a + 2) / 2, (-3 * b + 4 * a + t) / 2, (b - a) / 2]; });
  let grab = null, awake = false, acc = 0, free = 0; // free: скільки секунд минуло, як відпустили

  function sub() {
    const h2 = h * h, kr = 1 + free * free * 1.5, home = grab ? 0 : clamp((free - 1.2) * .006, 0, .05); // якщо шарф заплутався, повернення поступово сильнішає
    for (let k = 0; k < N; k++) for (let c = k * 3, e = c + 3; c < e; c++) { const x = X[c], v = (x - P[c]) * damp; P[c] = x; X[c] = x + v - K[k] * kr * (x - R[c]) * h2; if (home) { const d = (R[c] - X[c]) * home; X[c] += d; P[c] += d * .9; } }
    if (grab) for (const [k, w, dx, dy, dz] of grab.nodes) { const g = .22 * w; X[k * 3] += (grab.x + dx - X[k * 3]) * g; X[k * 3 + 1] += (grab.y + dy - X[k * 3 + 1]) * g; X[k * 3 + 2] += (grab.z + dz - X[k * 3 + 2]) * g; }
    for (let q = 0; q < con.length; q += 5) {
      const a = con[q] * 3, b = con[q + 1] * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l < 1e-7) continue;
      let f = (l - con[q + 2]) * con[q + 3]; if (l - f > con[q + 4]) f = l - con[q + 4]; f = f / l / 2;
      X[a] += dx * f; X[a + 1] += dy * f; X[a + 2] += dz * f; X[b] -= dx * f; X[b + 1] -= dy * f; X[b + 2] -= dz * f;
    }
    for (let k = 0; k < N; k++) {
      const c = k * 3;
      if (pin[k] >= 0) { const p = pin[k] * 3, dx = X[c] - X[p], dy = X[c + 1] - X[p + 1], dz = X[c + 2] - X[p + 2], l = Math.hypot(dx, dy, dz); if (l > reach[k]) { const f = reach[k] / l; X[c] = X[p] + dx * f; X[c + 1] = X[p + 1] + dy * f; X[c + 2] = X[p + 2] + dz * f; } }
      if (!worn) { if (!loop) { if (back[k]) { if (X[c + 2] > R[c + 2]) X[c + 2] = R[c + 2]; else if (X[c + 2] < R[c + 2] - .03) X[c + 2] = R[c + 2] - .03; } else if (X[c + 2] < R[c + 2]) X[c + 2] = R[c + 2]; } else if (loop && fold && X[c + 2] < -.08) X[c + 2] = -.08; }
    }
  }
  const tmp = { x: 0, y: 0, z: 0 };
  function collide() { for (let k = 0; k < N; k++) { const c = k * 3; if (sdf(X[c], X[c + 1], X[c + 2]) < lim[k]) { tmp.x = X[c]; tmp.y = X[c + 1]; tmp.z = X[c + 2]; pushOut(tmp, lim[k]); X[c] = tmp.x; X[c + 1] = tmp.y; X[c + 2] = tmp.z; } } }
  function spread() {
    const ci = i => loop ? (i + NI) % NI : clamp(i, 0, NI - 1), cj = j => clamp(j, 0, NJ - 1);
    for (let i = 0, o = 0; i <= n; i++) {
      const a = Math.floor(i / Q), w = W[i % Q], r = [ci(a - 1), ci(a), ci(a + 1), ci(a + 2)].map(v => v * NJ * 3);
      for (let c = 0; c < NJ * 3; c++) { let v = 0; for (let q = 0; q < 4; q++) if (w[q]) v += w[q] * (X[r[q] + c] - R[r[q] + c]); row[c] = v; }
      for (let j = 0; j <= m; j++, o += 3) { const b = Math.floor(j / Q), y = W[j % Q], k = [cj(b - 1), cj(b), cj(b + 1), cj(b + 2)]; for (let c = 0; c < 3; c++) fine[o + c] = mid[o + c] + y[0] * row[k[0] * 3 + c] + y[1] * row[k[1] * 3 + c] + y[2] * row[k[2] * 3 + c] + y[3] * row[k[3] * 3 + c]; }
    }
    model.skin(fine);
  }
  return {
    get awake() { return awake; }, get grabbed() { return !!grab; },
    // p — точка дотику; тягнеться пляма радіусом кілька сантиметрів
    grab(p) {
      const nodes = []; let best = 1e9, bk = 0;
      for (let k = 0; k < N; k++) { const d = Math.hypot(X[k * 3] - p.x, X[k * 3 + 1] - p.y, X[k * 3 + 2] - p.z); if (d < best) best = d, bk = k; }
      const bi = Math.floor(bk / NJ);
      for (let k = 0; k < N; k++) { let di = Math.abs(Math.floor(k / NJ) - bi); if (loop) di = Math.min(di, NI - di); if (di > 6) continue; // сусідні шари тканини не чіпляємо
        const dx = X[k * 3] - p.x, dy = X[k * 3 + 1] - p.y, dz = X[k * 3 + 2] - p.z, w = Math.exp(-(dx * dx + dy * dy + dz * dz) / (2 * .028 ** 2)); if (w > .03 || k === bk) nodes.push([k, k === bk ? 1 : w, dx, dy, dz]); }
      grab = { nodes, x: p.x, y: p.y, z: p.z, x0: p.x, y0: p.y, z0: p.z, front: worn || S.pose === 'flat' || sArr[bi * Q] > L / 2 }; awake = true; free = 0;
    },
    pull(p) {
      if (!grab) return; const dx = p.x - grab.x0, dy = p.y - grab.y0, dz = p.z - grab.z0, l = Math.hypot(dx, dy, dz), f = Math.min(1, .7 / (l || 1));
      grab.x = grab.x0 + dx * f; grab.y = grab.y0 + dy * f; grab.z = grab.z0 + dz * f + (grab.front ? Math.min(.035, l * .25) : 0);
    },
    release() { grab = null; },
    step(dt) {
      if (!awake) return false; acc = Math.min(acc + dt, DT * 2.5); if (acc < DT) return false;
      while (acc >= DT) { acc -= DT; for (let i = 0; i < SUB; i++) sub(); if (worn && free < 2) collide(); if (!grab) free += DT; }
      if (!grab) { let e = 0, v = 0; for (let c = 0; c < X.length; c++) { e = Math.max(e, Math.abs(X[c] - R[c])); v = Math.max(v, Math.abs(X[c] - P[c]) * 90); } if (e < .0013 && v < .0013 || free > 3.5 && e < .003 || free > 8) { X.set(R); P.set(R); awake = false; } }
      if (awake) spread(); else model.skin(mid);
      return true;
    },
  };
}
