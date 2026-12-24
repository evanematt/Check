// Фігура, на якій висить шарф: висока, худа, без обличчя, у чорному костюмі. Зроблена з нуля під поле відстаней з model.js.
import * as THREE from 'three';
import { torso, torsoGeometry } from './model.js';

const FLOOR = -.36;
// смужка тканини на грудях: ширина задана функцією від висоти, притиснута до тулуба
function onChest(y0, y1, edge, off) {
  const pos = [], idx = [], n = 40, m = 8;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const y = y0 + (y1 - y0) * i / n, [a, b] = edge(i / n), x = a + (b - a) * j / m; let lo = 0, hi = .4;
    for (let k = 0; k < 18; k++) { const z = (lo + hi) / 2; torso(x, y, z) < off ? lo = z : hi = z; }
    pos.push(x, y, lo); if (i < n && j < m) { const q = i * (m + 1) + j; idx.push(q, q + 1, q + m + 2, q, q + m + 2, q + m + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// трубка зі змінним радіусом уздовж кривої
function limb(pts, r0, r1) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n = 40, m = 20, g = new THREE.TubeGeometry(c, n, 1, m), p = g.attributes.position, v = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { c.getPointAt(i / n, o); const r = r0 + (r1 - r0) * i / n; for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j; v.fromBufferAttribute(p, k).sub(o).multiplyScalar(r).add(o); p.setXYZ(k, v.x, v.y, v.z); } }
  g.computeVertexNormals(); return g;
}
export function makeFigure() {
  const G = new THREE.Group(), M = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const suit = M('#34343a', .85), lapel = M('#27272c', .7), skin = M('#dedbd4', .62), shirt = M('#e9e7e1', .8), tie = M('#1b1b1e', .5), shoe = M('#1c1c1e', .35);
  const add = (g, m, x = 0, y = 0, z = 0, s) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); if (s) q.scale.set(...s); q.castShadow = q.receiveShadow = true; G.add(q); return q; };
  add(torsoGeometry(.72, 1.4), suit); // перший: ним перевіряємо, чи не затуляє тулуб тканину
  add(new THREE.CylinderGeometry(.045, .05, .32, 32), skin, 0, 1.5, -.012);
  add(new THREE.SphereGeometry(1, 48, 36), skin, 0, 1.735, 0, [.078, .125, .092]);
  add(new THREE.CylinderGeometry(.056, .064, .05, 40, 1, true), shirt, 0, 1.405, -.012);
  add(onChest(1.08, 1.4, t => [-.052 * t - .001, .052 * t + .001], .003), shirt);
  add(onChest(1.0, 1.385, t => { const w = t > .93 ? .015 : t < .06 ? .003 + t * .22 : .0165 - t * .006; return [-w, w]; }, .007), tie);
  for (const s of [-1, 1]) {
    add(onChest(1.07, 1.4, t => { const a = .052 * t + .001, b = a + .012 + .034 * Math.sin(Math.min(1, t * 1.25) * Math.PI * .9); return s > 0 ? [a, b] : [-b, -a]; }, .005), lapel);
    add(limb([[s * .12, 1.318, -.012], [s * .178, 1.3, -.012], [s * .213, 1.22, -.012], [s * .232, .95, -.02], [s * .238, .56, .02]], .05, .029), suit);
    add(new THREE.SphereGeometry(1, 24, 18), skin, s * .238, .525, .026, [.018, .046, .028]);
    for (let i = 0; i < 4; i++) add(limb([[s * .238, .5, .008 + i * .013], [s * .24, .43, .006 + i * .016], [s * .232, .36 - Math.sin(i + .6) * .012, .014 + i * .016]], .0072, .004), skin);
    add(limb([[s * .23, .54, .05], [s * .222, .48, .068], [s * .218, .44, .068]], .008, .005), skin);
    add(limb([[s * .066, .84, -.005], [s * .078, .4, .004], [s * .082, FLOOR + .05, -.01]], .078, .044), suit);
    add(new THREE.SphereGeometry(1, 28, 18), shoe, s * .084, FLOOR + .032, .035, [.042, .034, .11]);
  }
  add(new THREE.CylinderGeometry(.006, .006, .004, 20), tie, .012, 1.05, .124).rotation.x = Math.PI / 2;
  return { group: G, floor: FLOOR };
}
