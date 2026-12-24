// Рамка навколо вибраного принта: ручки розміру, розтягування й повороту. Лежить поверх полотна й іде за тканиною.
import * as THREE from 'three';
import { clamp } from './model.js';
import { itemBox } from './paint.js';

const H = [['nw', -1, -1], ['ne', 1, -1], ['se', 1, 1], ['sw', -1, 1], ['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]];
export function makeBox(svg, o) { // o: item(), S(), imgs, model(), cam, world, size(), change(), done()
  svg.innerHTML = '<path class="ln bk"/><path class="ln"/><path class="st"/>' + [...H.map(q => q[0]), 'rot'].map(k => `<g data-h="${k}"><circle class="hit"/>${k === 'rot' ? '<circle r="10"/><path d="M4.5-3A5.4 5.4 0 1 0 5.2 2M5-6.5V-2.6H1.1"/>' : k.length === 2 ? '<rect x="-6" y="-6" width="12" height="12" rx="3"/>' : '<circle r="5"/>'}</g>`).join('');
  const g = Object.fromEntries([...svg.querySelectorAll('[data-h]')].map(e => [e.dataset.h, e])), ln = svg.querySelectorAll('.ln'), st = svg.querySelector('.st'), v = new THREE.Vector3();
  let drag = null;
  // точка шарфа (см, вісь y вниз) -> екран; за краєм тканини продовжуємо по дотичній
  function scr(it, x, y) {
    const S = o.S(), cx = clamp(x, 0, S.len), cy = clamp(y, 0, S.wid), ix = clamp(x, 1.5, S.len - 1.5), iy = clamp(y, 1.5, S.wid - 1.5), e = o.model().at(it.side, cx / S.len, 1 - cy / S.wid), [w, h] = o.size();
    const q = ix === cx && iy === cy ? e : { ...o.model().at(it.side, ix / S.len, 1 - iy / S.wid), p: e.p }; // на самому краї тканина закруглена, беремо нахил трохи далі
    v.copy(q.p).addScaledVector(q.t, (x - cx) / 100).addScaledVector(q.a, (cy - y) / 100).applyMatrix4(o.world.matrixWorld);
    const face = q.n.clone().transformDirection(o.world.matrixWorld).dot(o.cam.position.clone().sub(v).normalize()); v.project(o.cam);
    return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h, face];
  }
  const geom = it => { const S = o.S(), [w, h] = itemBox(it, o.imgs()), r = it.rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), x = it.u * S.len, y = (1 - it.v) * S.wid; return { w, h, x, y, at: (a, b) => [x + a * w / 2 * c - b * h / 2 * s, y + a * w / 2 * s + b * h / 2 * c] }; };
  function draw() {
    const it = o.item(); svg.toggleAttribute('hidden', !it); if (!it) return;
    const G = geom(it), P = (a, b) => scr(it, ...G.at(a, b)), n = 14, pts = [];
    for (let e = 0; e < 4; e++) { const [, a, b] = H[e], [, c, d] = H[(e + 1) % 4]; for (let i = 0; i < n; i++) pts.push(P(a + (c - a) * i / n, b + (d - b) * i / n)); }
    const path = 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z'; ln.forEach(l => l.setAttribute('d', path));
    const at = Object.fromEntries(H.map(([k, a, b]) => [k, P(a, b)])), len = (a, b) => Math.hypot(at[a][0] - at[b][0], at[a][1] - at[b][1]), sx = len('nw', 'ne'), sy = len('nw', 'sw');
    const N = at.n, C = P(0, 0), dx = N[0] - C[0], dy = N[1] - C[1], l = Math.hypot(dx, dy) || 1, rot = [N[0] + dx / l * 34, N[1] + dy / l * 34, N[2]];
    const [W, Hh] = o.size(); if (rot[1] < 74 || rot[1] > Hh - 80 || rot[0] < 14 || rot[0] > W - 14) { rot[0] = N[0] - dx / l * Math.min(34, l * .8); rot[1] = N[1] - dy / l * Math.min(34, l * .8); } // не ховати ручку під шапкою
    st.setAttribute('d', `M${N[0]} ${N[1]}L${rot[0]} ${rot[1]}`); at.rot = rot;
    for (const k in g) { const side = k.length === 1, big = side ? (k === 'n' || k === 's' ? sx : sy) > 58 : true, on = drag ? drag.k === k : big && at[k][2] > .05; g[k].toggleAttribute('hidden', !on); g[k].setAttribute('transform', `translate(${at[k][0]} ${at[k][1]})`); g[k].firstChild.setAttribute('r', clamp(Math.min(sx, sy) * .28, 10, 19)); }
    st.toggleAttribute('hidden', g.rot.hasAttribute('hidden'));
    const deg = Math.atan2(at.e[1] - at.w[1], at.e[0] - at.w[0]) * 180 / Math.PI, cur = a => ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][((Math.round((a + deg) / 45) % 4) + 4) % 4];
    g.e.style.cursor = g.w.style.cursor = cur(0); g.n.style.cursor = g.s.style.cursor = cur(90); g.nw.style.cursor = g.se.style.cursor = cur(45); g.ne.style.cursor = g.sw.style.cursor = cur(-45); g.rot.style.cursor = 'grab';
  }
  // знайти точку шарфа під курсором, ідучи від попередньої (працює й поза тканиною)
  function chase(it, p, X, Y) {
    for (let i = 0; i < 5; i++) {
      const a = scr(it, p[0], p[1]), b = scr(it, p[0] + .5, p[1]), c = scr(it, p[0], p[1] + .5), j = [(b[0] - a[0]) * 2, (c[0] - a[0]) * 2, (b[1] - a[1]) * 2, (c[1] - a[1]) * 2], det = j[0] * j[3] - j[1] * j[2], ex = X - a[0], ey = Y - a[1];
      if (Math.abs(det) < .15 || Math.hypot(ex, ey) < .4) return; const dx = (ex * j[3] - ey * j[1]) / det, dy = (ey * j[0] - ex * j[2]) / det, k = Math.min(1, 12 / Math.hypot(dx, dy)); p[0] += dx * k; p[1] += dy * k;
    }
  }
  const loc = e => { const b = svg.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  svg.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-h]'), it = o.item(); if (!h || !it || drag || e.button) return; e.preventDefault(); e.stopPropagation(); svg.setPointerCapture(e.pointerId);
    const k = h.dataset.h, G = geom(it), q = H.find(z => z[0] === k), [X, Y] = loc(e), base = { ...it };
    if (k === 'rot') { const c = scr(it, G.x, G.y); drag = { k, id: e.pointerId, it, base, c, a: Math.atan2(Y - c[1], X - c[0]), sg: 1 }; const a = scr(it, G.x + 1, G.y), b = scr(it, G.x, G.y + 1); drag.sg = Math.sign((a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0])) || 1; }
    else { const p = G.at(q[1], q[2]), f = G.at(-q[1], -q[2]), s = scr(it, ...p); drag = { k, id: e.pointerId, it, base, p, f, D: [p[0] - f[0], p[1] - f[1]], off: [X - s[0], Y - s[1]] }; }
  });
  svg.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return; const { it, base, k } = drag, S = o.S(), [X, Y] = loc(e); drag.moved = true;
    if (k === 'rot') { let r = base.rot + (Math.atan2(Y - drag.c[1], X - drag.c[0]) - drag.a) * 180 / Math.PI * drag.sg; r = ((r + 180) % 360 + 360) % 360 - 180; const s = e.shiftKey ? 15 : 90, z = Math.round(r / s) * s; if (e.shiftKey || Math.abs(r - z) < 4) r = z; it.rot = Math.round(r * 10) / 10; }
    else {
      chase(it, drag.p, X - drag.off[0], Y - drag.off[1]); const { D, f, p } = drag; let q = ((p[0] - f[0]) * D[0] + (p[1] - f[1]) * D[1]) / (D[0] ** 2 + D[1] ** 2);
      const sq = base.sq || 1, lo = k === 'n' || k === 's' ? .15 / sq : Math.max(1 / base.size, k.length === 1 ? sq / 6 : 0), hi = k === 'n' || k === 's' ? 6 / sq : Math.min(160 / base.size, k.length === 1 ? sq / .15 : 1e9); q = clamp(q, lo, hi);
      if (k === 'n' || k === 's') it.sq = sq * q; else { it.size = base.size * q; if (k.length === 1) it.sq = sq / q; }
      it.u = clamp((f[0] + D[0] * q / 2) / S.len, 0, 1); it.v = clamp(1 - (f[1] + D[1] * q / 2) / S.wid, 0, 1);
    }
    o.change();
  });
  const end = e => { if (!drag || e.pointerId !== drag.id) return; const m = drag.moved; drag = null; if (m) o.done(); draw(); };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  return { draw };
}
