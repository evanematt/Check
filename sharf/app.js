import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildScarf, edgePaths, clamp } from './model.js';
import { makeSim, clearBody } from './sim.js';
import { makeFigure } from './figure.js';
import { makeBox } from './box.js';
import { MATS, PATS, MOTIFS, FONTS, heightTile, matThumb, patThumb, paint, itemBox, outline } from './paint.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Math.random().toString(36).slice(2, 9);

/* ================= стан ================= */
const SHAPES = { straight: 'Прямий', round: 'Заокруглений', point: 'Гострі кінці', ascot: 'Вузька середина', snood: 'Снуд', tri: 'Трикутний' };
const SHAPE_ICON = { straight: 'M3 13h50v10H3z', round: 'M8 13h40a5 5 0 0 1 0 10H8a5 5 0 0 1 0-10z', point: 'M10 13h36l7 5-7 5H10l-7-5z', ascot: 'M3 11h11c7 0 6 5 14 5s7-5 14-5h11v14H42c-7 0-6-5-14-5s-7 5-14 5H3z', snood: 'M10 12c0-9 36-9 36 0v12c0 9-36 9-36 0zM10 12c0 9 36 9 36 0', tri: 'M3 7h50L28 32z' };
const LIM = { straight: [60, 260, 8, 70], round: [60, 260, 8, 70], point: [60, 260, 8, 70], ascot: [70, 260, 10, 50], snood: [55, 170, 12, 50], tri: [80, 220, 25, 100] };
const POSES = { fold: 'Складений', flat: 'Розкладений', wrap: 'Обмотаний', drape: 'Накинутий' };
const BACK = { neg: 'Негатив', same: 'Як лице', plain: 'Один колір' }, KNITS = ['jacq', 'knit', 'mohair'];
const EDGES = { none: 'Рівний', fringe: 'Бахрома', tassel: 'Китиці', pom: 'Помпони' };
const EDGE_ICON = { none: 'M8 6h40v20H8z', fringe: 'M8 6h40v12H8zM11 18v12M18 18v12M25 18v12M32 18v12M39 18v12M45 18v12', tassel: 'M8 6h40v9H8zM15 15v4M11 31l2-12h4l2 12zM40 15v4M36 31l2-12h4l2 12z', pom: 'M8 5h40v11H8zM15 16v3M28 16v3M41 16v3M10 24a5 5 0 1 0 10 0 5 5 0 0 0-10 0M23 24a5 5 0 1 0 10 0 5 5 0 0 0-10 0M36 24a5 5 0 1 0 10 0 5 5 0 0 0-10 0' };
const BTNS = { b4: 'Чотири дірки', b2: 'Дві дірки', square: 'Квадрат', heart: 'Серце', dome: 'Кнопка', toggle: 'Паличка' };
const BTN_ICON = { b4: 'M12 18a16 16 0 1 0 32 0 16 16 0 0 0-32 0M23 13h.01M33 13h.01M23 23h.01M33 23h.01', b2: 'M12 18a16 16 0 1 0 32 0 16 16 0 0 0-32 0M23 18h.01M33 18h.01', square: 'M17 4h22q3 0 3 3v22q0 3-3 3H17q-3 0-3-3V7q0-3 3-3zM23 13h.01M33 13h.01M23 23h.01M33 23h.01', heart: 'M28 33C4 17 16-2 28 9c12-11 24 8 0 24zM24 17h.01M32 17h.01', dome: 'M12 18a16 16 0 1 0 32 0 16 16 0 0 0-32 0M20 18a8 8 0 1 0 16 0 8 8 0 0 0-16 0', toggle: 'M8 18q0-6 9-6h22q9 0 9 6t-9 6H17q-9 0-9-6zM24 18h.01M32 18h.01' };
const BMAT = { plastic: ['Пластик', .35, 0], wood: ['Дерево', .75, 0], metal: ['Метал', .28, 1], pearl: ['Перламутр', .2, .1] };
const YARN = ['#f1ece0', '#d8c3a0', '#b9895a', '#6b4630', '#8f2436', '#d0402f', '#e88a3a', '#e9c04a', '#6f7f46', '#2f5a48', '#7fa9c4', '#27467a', '#6d4b80', '#d98ea6', '#ffffff', '#b8b8b6', '#77777a', '#3c3d42', '#171719', '#20243a', '#4a1f2a'];
const BASE = { shape: 'straight', len: 160, wid: 20, thick: 4, folds: 15, mat: 'jacq', tex: 100, knit: true, gauge: 4.5, c1: '#171719', c2: '#f1ece0', c3: '#b8b8b6', pat: 'none', patSize: 5, back: 'neg', cb: '#f1ece0', edge: 'fringe', edgeLen: 7, edgeGap: .7, edgeCol: '#f1ece0', edgeCol2: '#171719', stitch: false, stitchCol: '#f1ece0', pose: 'fold', tent: true, items: [] };
const art = (k, u, size, rot, o) => ({ id: uid(), k, side: 0, u, v: .5, size, rot, op: 100, mode: 'one', col: '#f1ece0', out: false, ...o });
const btn = (u, v, o) => ({ id: uid(), k: 'btn', side: 0, u, v, size: 2.8, rot: 0, type: 'b4', bm: 'wood', col: '#b9895a', thr: '#f1ece0', ...o });
const PRESETS = [ // назва, зміни до BASE, яку частину показати на мініатюрі
  ['Готика', () => ({ items: [art('txt', .5, 17, 0, { text: 'MIDNIGHT', font: 'goth', out: true }), art('mot', .1, 12, 0, { mot: 'cross', out: true }), art('mot', .9, 12, 0, { mot: 'cross', out: true })] })],
  ['Розсип', () => ({ c1: '#1f4fa8', c2: '#f1ece0', c3: '#1f4fa8', pat: 'grad', edgeCol: '#1f4fa8', edgeCol2: '#f1ece0', items: [art('mot', .9, 13, -90, { mot: 'flower' }), art('mot', .74, 12, -90, { mot: 'eye' }), art('mot', .58, 13, -90, { mot: 'sun' }), art('mot', .12, 13, 90, { mot: 'sun', col: '#1f4fa8' }), art('mot', .28, 12, 90, { mot: 'eye', col: '#1f4fa8' })] }), .8],
  ['Фанатський', () => ({ c1: '#8f2436', c2: '#f1ece0', c3: '#e9c04a', pat: 'blocks', patSize: 5, edgeCol: '#8f2436', edgeCol2: '#f1ece0', items: [art('txt', .5, 11, 0, { text: 'НАШІ', font: 'mono' })] })],
  ['Тартан', () => ({ mat: 'wool', knit: false, back: 'same', thick: 3, folds: 30, c1: '#a8332c', c2: '#1d2a3f', c3: '#e9c04a', pat: 'tartan', patSize: 5, wid: 28, len: 180, edgeCol: '#a8332c', edgeCol2: '#1d2a3f' })],
  ['Вишивка', () => ({ c1: '#f1ece0', c2: '#b3202c', c3: '#171719', pat: 'folk', patSize: 9.5, edge: 'tassel', edgeCol: '#b3202c', edgeGap: 3.3 }), 0],
  ['Мохер', () => ({ mat: 'mohair', thick: 6, knit: false, back: 'same', folds: 40, len: 180, wid: 28, c1: '#d98ea6', c2: '#7fa9c4', c3: '#f1ece0', pat: 'grad', edge: 'pom', edgeLen: 4.5, edgeGap: 6 }), .2],
];
const fresh = i => ({ ...structuredClone(BASE), ...PRESETS[i][1]() });
let S = fresh(0), imgs = {}, srcs = {}, sel = null, tab = 'shape', tap = false, rowN = 4, rowGap = 5, newBtn = { type: 'b4', bm: 'wood', col: '#b9895a', thr: '#f1ece0', size: 2.8 };

const okCol = c => /^#[0-9a-f]{6}$/i.test(c);
function sanitize(o) { // проєкт міг прийти з файлу: беремо лише знайоме й у межах
  const r = structuredClone(BASE); if (!o || typeof o !== 'object') return r;
  const pick = (k, set) => { if (Object.hasOwn(set, o[k])) r[k] = o[k]; };
  pick('shape', SHAPES); pick('mat', MATS); pick('pat', PATS); pick('edge', EDGES); pick('pose', POSES);
  for (const k of ['c1', 'c2', 'c3', 'cb', 'edgeCol', 'edgeCol2', 'stitchCol']) if (okCol(o[k])) r[k] = o[k];
  const l = LIM[r.shape], num = (k, a, b) => { if (Number.isFinite(o[k])) r[k] = clamp(o[k], a, b); };
  num('len', l[0], l[1]); num('wid', l[2], l[3]); num('thick', 1, 14); num('folds', 0, 100); num('tex', 50, 250); num('patSize', 2, 20); num('gauge', 2, 8); num('edgeLen', 2, 25); num('edgeGap', .6, 10);
  pick('back', BACK); r.knit = !!o.knit; r.tent = o.tent !== false; r.stitch = !!o.stitch;
  r.items = (Array.isArray(o.items) ? o.items : []).slice(0, 200).map(i => {
    const n = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d, c = (v, d) => okCol(v) ? v : d;
    const q = { id: uid(), k: i.k, side: i.side ? 1 : 0, u: n(i.u, 0, 1, .5), v: n(i.v, 0, 1, .5), size: n(i.size, 1, 160, 5), rot: n(i.rot, -180, 180, 0) };
    if (i.k === 'btn') return { ...q, type: Object.hasOwn(BTNS, i.type) ? i.type : 'b4', bm: Object.hasOwn(BMAT, i.bm) ? i.bm : 'plastic', col: c(i.col, '#ffffff'), thr: c(i.thr, '#ffffff') };
    Object.assign(q, { op: n(i.op, 5, 100, 100), mode: ['one', 'both', 'tile'].includes(i.mode) ? i.mode : 'one', col: c(i.col, '#ffffff'), out: !!i.out, sq: n(i.sq, .15, 6, 1) });
    if (i.k === 'txt') return { ...q, text: String(i.text ?? '').slice(0, 60), font: Object.hasOwn(FONTS, i.font) ? i.font : 'onest' };
    if (i.k === 'mot' && Object.hasOwn(MOTIFS, i.mot)) return { ...q, mot: i.mot };
    if (i.k === 'img' && typeof i.img === 'string' && Object.hasOwn(srcs, i.img)) return { ...q, img: i.img, duo: !!i.duo, inv: !!i.inv, lvl: n(i.lvl, 0, 100, 50) };
  }).filter(Boolean);
  return r;
}
function addImg(id, src) { srcs[id] = src; const im = new Image(); imgs[id] = im; im.onload = () => mark('tex'); im.src = src; }
function loadImgs(o) { for (const [k, v] of Object.entries(o || {})) if (typeof v === 'string' && /^data:image\/(png|jpeg|webp);/.test(v)) addImg(k, v); }
const pack = () => { const used = {}; S.items.forEach(i => i.k === 'img' && (used[i.img] = srcs[i.img])); return { v: 1, s: S, imgs: used }; };

/* ================= сцена ================= */
let R;
try { R = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true }); }
catch (e) { $('msg').textContent = 'Браузер не дає запустити 3D (WebGL). Увімкни апаратне прискорення або відкрий в іншому браузері.'; throw e; }
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .05, 30), world = new THREE.Group(); scene.add(world);
{ const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5; }
const key = new THREE.DirectionalLight('#fff4e6', 2.5); key.position.set(1.5, 3.1, 2.6); key.target.position.set(0, 1, 0); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -2.3, near: .5, far: 8 }); key.shadow.normalBias = .006; key.shadow.bias = -.0004; key.shadow.radius = 5;
const rim = new THREE.DirectionalLight('#cfe0ff', 1.3); rim.position.set(-2.4, 2, -2.2); scene.add(key, key.target, rim);

const std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const cast = (m, c = true) => { m.castShadow = c; m.receiveShadow = true; return m; };
const bust = new THREE.Group(), wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShadowMaterial({ opacity: .3 })), floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.ShadowMaterial({ opacity: .34 }));
const fig = makeFigure(); bust.add(...fig.group.children);
{  floor.rotation.x = -Math.PI / 2; floor.position.y = fig.floor; floor.receiveShadow = wall.receiveShadow = true; wall.position.set(0, 1, -.09); scene.add(floor, wall); world.add(bust); }

/* ---------- тканина ---------- */
const cvs = [0, 1].map(() => document.createElement('canvas')), maps = [null, null], bumps = {}, meshes = [], furs = [];
const uni = { dk: { value: .5 }, dim: { value: 1 }, fur: { value: 0 } };
const shade = sh => { // западини фактури темнішають, інакше в'язка виглядає пласкою
  sh.uniforms.uDk = uni.dk; sh.uniforms.uDim = uni.dim;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDk,uDim;')
    .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=uDim*(1.-uDk+uDk*texture2D(bumpMap,vBumpMapUv).r);');
};
const N_FUR = 16;
for (const sd of [0, 1]) {
  const m = new THREE.MeshPhysicalMaterial({ side: THREE.FrontSide }); m.onBeforeCompile = shade;
  const q = cast(new THREE.Mesh(new THREE.BufferGeometry(), m)); q.userData.side = sd; world.add(q); meshes.push(q);
  const f = new THREE.MeshStandardMaterial({ roughness: 1 });
  f.onBeforeCompile = sh => { sh.uniforms.uFur = uni.fur; sh.uniforms.uSc = uni.sc;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFur;varying float vSh;varying vec2 vF;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSh=float(gl_InstanceID+1)/${N_FUR}.;vF=uv;transformed+=objectNormal*vSh*uFur+vec3(sin(position.y*90.),-1.,cos(position.x*80.))*vSh*vSh*uFur*.35;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uSc;varying float vSh;varying vec2 vF;float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}')
      .replace('#include <map_fragment>', `#include <map_fragment>\nvec2 g=vF*uSc+vec2(sin(vF.y*uSc.y*.13),cos(vF.x*uSc.x*.11))*vSh*1.6;vec2 c=floor(g);float h=hs(c);if(h<vSh*.9+.08||length(fract(g)-.5)>.62*(1.-vSh)+.12)discard;diffuseColor.rgb*=.62+.5*vSh;`); };
  const fm = new THREE.InstancedMesh(q.geometry, f, N_FUR), I = new THREE.Matrix4(); for (let i = 0; i < N_FUR; i++) fm.setMatrixAt(i, I);
  fm.frustumCulled = false; fm.raycast = () => {}; fm.receiveShadow = true; world.add(fm); furs.push(fm);
}
uni.sc = { value: new THREE.Vector2(1, 1) };
let model, sim, relay = false, told = false; // relay: вкласти шарф заново
function doGeo() {
  const keep = sim && !relay && sim.shape === S.shape && sim.pose === S.pose && sim.size === S.len + '×' + S.wid ? sim : null; relay = false; if (drag?.kind === 'pull') drag = null;
  model = buildScarf(S); sim = makeSim(model, S, MATS[S.mat], fig.floor, keep); told = false; wall.position.z = sim.wall;
  meshes.forEach((q, i) => { q.geometry.dispose(); q.geometry = furs[i].geometry = model.geos[i]; });
  const p = S.pose, tri = S.shape === 'tri', worn = p === 'wrap' || p === 'drape';
  bust.visible = floor.visible = worn; fig.tentacles.visible = S.tent; wall.visible = !worn;
  world.rotation.z = 0; world.position.set(0, 0, 0);
  if (wall.visible && p === 'flat' && !tri && cam.aspect < .9) { world.rotation.z = -Math.PI / 2; world.position.set(-1, 1, 0); }
  world.updateMatrixWorld(true);
  $('dims').textContent = `${Math.round(S.len)} × ${Math.round(S.wid)} см, ${MATS[S.mat].n.toLowerCase()}`;
}
function doTex() {
  for (const i of [0, 1]) {
    const w = cvs[i].width, h = cvs[i].height; paint(cvs[i], S, i, imgs);
    if (!maps[i] || w !== cvs[i].width || h !== cvs[i].height) { maps[i]?.dispose(); const t = maps[i] = new THREE.CanvasTexture(cvs[i]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; meshes[i].material.map = furs[i].material.map = t; meshes[i].material.needsUpdate = furs[i].material.needsUpdate = true; }
    maps[i].needsUpdate = true;
  }
}
function doMat() {
  const M = MATS[S.mat], t = bumps[S.mat] ||= Object.assign(new THREE.CanvasTexture(heightTile(S.mat)), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const tile = S.mat === 'jacq' ? 8 / S.gauge : M.tile * S.tex / 100, rx = S.len / tile; t.repeat.set(S.shape === 'snood' ? Math.max(1, Math.round(rx)) : rx, S.wid / tile); t.offset.y = S.mat === 'cable' ? .5 - S.wid / tile / 2 : 0;
  uni.dk.value = M.k; uni.dim.value = M.dark || 1; uni.fur.value = M.fur || 0; uni.sc.value.set(S.len * 7, S.wid * 7);
  meshes.forEach((q, i) => {
    const m = q.material, tr = !!M.op; furs[i].visible = !!M.fur;
    if (m.transparent !== tr || !m.bumpMap) m.needsUpdate = true;
    Object.assign(m, { bumpMap: t, bumpScale: M.h / 1000 * S.tex / 100 * 1.6, roughness: M.r, sheen: M.sheen, sheenRoughness: S.mat === 'velvet' ? .3 : .55, transparent: tr, opacity: M.op || 1, specularIntensity: M.spec || .35 });
    m.sheenColor.set(i && S.back !== 'same' ? S.back === 'neg' ? S.c2 : S.cb : S.c1).lerp(new THREE.Color('#ffffff'), .35).multiplyScalar(S.mat === 'velvet' ? .9 : .35);
    q.castShadow = true;
  });
}

/* ---------- край: бахрома, китиці, помпони ---------- */
let fr = { an: [], ims: [] }; // кріплення й екземпляри: рухаються разом із тканиною
const frameAt = (u, v) => { const q = model.at(0, u, v); return new THREE.Matrix4().makeBasis(q.t, q.a, q.n).setPosition(q.p.add(model.at(1, 1 - u, v).p).multiplyScalar(.5)); };
function moveEdge(dt) {
  const D = new THREE.Vector3(), d1 = new THREE.Vector3(), q = new THREE.Quaternion(), T = new THREE.Matrix4(), O = new THREE.Matrix4();
  for (const a of fr.an) {
    const m = frameAt(a.u, a.v).multiply(a.inv), p = a.p.clone().applyMatrix4(m);
    a.vel.lerp(D.copy(p).sub(a.now).divideScalar(dt), .3); a.now.copy(p); // нитки трохи відстають від руху
    D.copy(a.dir).transformDirection(m); d1.copy(D).addScaledVector(a.vel, -.12);
    if (bust.visible) { d1.y -= 1.6; d1.normalize(); const e = D.copy(p).addScaledVector(d1, S.edgeLen / 100); clearBody(e, S.tent, .01); d1.copy(e.sub(p)); D.copy(a.dir).transformDirection(m); } else if (S.pose !== 'flat' && S.shape !== 'tri' || d1.z < 0) d1.z *= .25;
    d1.normalize();
    a.m.makeTranslation(p).multiply(T.makeRotationFromQuaternion(q.setFromUnitVectors(D, d1))).multiply(O.makeTranslation(-p.x, -p.y, -p.z)).multiply(m);
  }
  for (const { im, m0, ai } of fr.ims) { for (let i = 0; i < ai.length; i++) im.setMatrixAt(i, T.multiplyMatrices(fr.an[ai[i]].m, m0[i])); im.instanceMatrix.needsUpdate = true; }
}
const edgeG = new THREE.Group(); world.add(edgeG);
const strand = (r, seg = 7) => { const g = new THREE.CylinderGeometry(r * .75, r, 1, 6, seg); g.translate(0, .5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 5) * r * 1.6 * y); p.setZ(i, p.getZ(i) + Math.sin(y * 7 + 1) * r * y); } g.computeVertexNormals(); return g; };
const pomG = (() => { const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const h = Math.abs(Math.sin(v.x * 91.7 + v.y * 57.3 + v.z * 73.1) * 437.5) % 1; v.multiplyScalar(.8 + h * .3); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; })();
function doEdge() {
  edgeG.children.slice().forEach(c => { edgeG.remove(c); c.dispose?.(); c.geometry !== pomG && c.geometry.dispose(); c.material.dispose(); });
  fr = { an: [], ims: [] }; if (S.edge === 'none') return;
  const L = S.len, W = S.wid, gap = S.edgeGap / 100, len = S.edgeLen / 100, A = [], flat = S.pose === 'flat' || S.shape === 'tri' && S.pose === 'fold', tri = S.shape === 'tri', worn = bust.visible;
  for (const P of edgePaths(S)) {
    let tot = 0; const D = [0]; for (let i = 1; i < P.length; i++) D.push(tot += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const n = Math.max(1, Math.round(tot / gap));
    for (let k = 0, i = 1; k < n; k++) {
      const d = (k + .5) / n * tot; while (i < P.length - 1 && D[i] < d) i++;
      const f = (d - D[i - 1]) / (D[i] - D[i - 1] || 1), a = P[i - 1], b = P[i], s = a[0] + (b[0] - a[0]) * f, t = a[1] + (b[1] - a[1]) * f;
      let dx = b[1] - a[1], dy = a[0] - b[0]; const l = Math.hypot(dx, dy) || 1;
      const u = s / L * 100, v = t / W * 100 + .5, q = model.at(0, u, v), r = model.at(1, 1 - u, v), dir = q.t.clone().multiplyScalar(dx / l).addScaledVector(q.a, dy / l), p = q.p.clone().add(r.p).multiplyScalar(.5);
      if (!flat || tri) dir.addScaledVector(new THREE.Vector3(0, -1, 0), flat ? .8 : 2.2).normalize();
      if (worn) { const e = p.clone().addScaledVector(dir, len); clearBody(e, S.tent, .01); dir.copy(e.sub(p)).normalize(); }
      A.push([p, dir]); fr.an.push({ u, v, p: p.clone(), now: p.clone(), dir: dir.clone(), vel: new THREE.Vector3(), m: new THREE.Matrix4(), inv: frameAt(u, v).invert() });
    }
  }
  const mat = std('#fff', .95), Y = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(), cols = [S.edgeCol, S.edge === 'fringe' ? S.edgeCol2 : S.edgeCol].map(x => new THREE.Color(x)), c = new THREE.Color();
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const inst = (g, list) => { const im = cast(new THREE.InstancedMesh(g, mat, list.length)); list.forEach(([p, q, s], i) => { im.setMatrixAt(i, M.compose(p, q, s)); im.setColorAt(i, c.copy(cols[rnd() < .5 ? 0 : 1]).multiplyScalar(.82 + rnd() * .3)); }); im.frustumCulled = false; edgeG.add(im); fr.ims.push({ im, ai: list.map(l => l[3]), m0: list.map(([p, q, s]) => new THREE.Matrix4().compose(p, q, s)) }); };
  const spin = d => new THREE.Quaternion().setFromUnitVectors(Y, d).multiply(Q.setFromAxisAngle(Y, rnd() * 6.28)).clone();
  const jig = (d, k) => d.clone().add(new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(k)).normalize();
  if (S.edge === 'pom') {
    const r = len / 2; inst(pomG, A.map(([p, d], i) => [p.clone().addScaledVector(d, r * .9 + .006), spin(d), new THREE.Vector3(r, r, r), i]));
  } else {
    const tas = S.edge === 'tassel', per = tas ? 26 : 9, list = [], kn = [], r = tas ? .0011 : .0013;
    for (const [ai, [p, d]] of A.entries()) {
      const h = tas ? Math.min(.02, len * .25) : .004, o = p.clone().addScaledVector(d, h);
      kn.push([p.clone().addScaledVector(d, tas ? h * .75 : .001), spin(d), tas ? new THREE.Vector3(.0065, .009, .0065) : new THREE.Vector3(.0032, .005, .0032), ai]);
      for (let i = 0; i < per; i++) { const e = jig(d, tas ? .3 : .32); list.push([(tas ? o : p).clone().add(new THREE.Vector3(rnd() - .5, 0, rnd() - .5).multiplyScalar(tas ? .008 : .006)), spin(e), new THREE.Vector3(1, len * (.88 + rnd() * .14) - (tas ? h : 0), 1), ai]); }
    }
    inst(strand(r), list); inst(new THREE.SphereGeometry(1, 14, 10), kn);
  }
}

/* ---------- гудзики ---------- */
const btnG = new THREE.Group(); world.add(btnG);
const shapeOf = t => {
  const s = new THREE.Shape(), hole = (x, y, r = .12) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); };
  let H = [[.24, .24], [-.24, .24], [-.24, -.24], [.24, -.24]];
  if (t === 'square') { const a = .84, r = .22; s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.quadraticCurveTo(a, -a, a, -a + r); s.lineTo(a, a - r); s.quadraticCurveTo(a, a, a - r, a); s.lineTo(-a + r, a); s.quadraticCurveTo(-a, a, -a, a - r); s.lineTo(-a, -a + r); s.quadraticCurveTo(-a, -a, -a + r, -a); }
  else if (t === 'heart') { s.moveTo(0, -.92); s.bezierCurveTo(-1.65, .15, -.85, 1.15, 0, .52); s.bezierCurveTo(.85, 1.15, 1.65, .15, 0, -.92); H = [[-.22, .1], [.22, .1]]; }
  else if (t === 'toggle') { s.absellipse(0, 0, 1, .3, 0, Math.PI * 2); H = [[-.22, 0], [.22, 0]]; }
  else { s.absarc(0, 0, .92, 0, Math.PI * 2); if (t === 'b2') H = [[-.24, 0], [.24, 0]]; }
  H.forEach(([x, y]) => hole(x, y, t === 'toggle' ? .07 : .11)); return [s, H];
};
const bCache = {}, bGeo = t => bCache[t] ||= (() => {
  if (t === 'dome') return [new THREE.LatheGeometry([[0, .5], [.25, .47], [.48, .36], [.6, .22], [.66, .2], [.72, .26], [.9, .24], [1, .12], [1, 0]].reverse().map(p => new THREE.Vector2(...p)), 48).rotateX(Math.PI / 2), []];
  const [s, H] = shapeOf(t), g = new THREE.ExtrudeGeometry(s, { depth: t === 'toggle' ? .22 : .12, bevelThickness: t === 'toggle' ? .12 : .06, bevelSize: .07, bevelSegments: 5, curveSegments: 40 }); g.translate(0, 0, .06); return [g, H];
})();
const rimG = new THREE.TorusGeometry(.8, .075, 10, 48), ringG = new THREE.TorusGeometry(1.25, .05, 8, 48), box = new THREE.BoxGeometry(1, .09, .07), ringM = new THREE.MeshBasicMaterial({ color: '#fff', depthTest: false, transparent: true });
function doBtns() {
  btnG.children.slice().forEach(g => { g.userData.mats.forEach(m => m.dispose()); btnG.remove(g); });
  for (const it of S.items) if (it.k === 'btn') {
    const [g, H] = bGeo(it.type), [, r, mt] = BMAT[it.bm], G = new THREE.Group(), body = new THREE.MeshPhysicalMaterial({ color: it.col, roughness: r, metalness: mt, clearcoat: it.bm === 'plastic' || it.bm === 'pearl' ? .6 : 0, iridescence: it.bm === 'pearl' ? 1 : 0 }), th = std(it.thr, .95);
    G.add(cast(new THREE.Mesh(g, body))); if (it.type === 'b4' || it.type === 'b2') { const q = cast(new THREE.Mesh(rimG, body)); q.position.z = .24; G.add(q); }
    const line = (a, b) => { const q = cast(new THREE.Mesh(box, th)); q.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, it.type === 'toggle' ? .47 : .25); q.scale.set(Math.hypot(a[0] - b[0], a[1] - b[1]) + .08, 1, 1); q.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); G.add(q); };
    if (H.length === 4) { line(H[0], H[2]); line(H[1], H[3]); } else if (H.length) line(H[0], H[1]);
    if (sel === it.id) { const q = new THREE.Mesh(ringG, ringM); q.position.z = .3; q.renderOrder = 5; q.raycast = () => {}; G.add(q); }
    G.scale.setScalar(it.size / 200); G.userData = { id: it.id, it, mats: [body, th] }; btnG.add(G);
  }
  moveBtns();
}
function moveBtns() {
  for (const G of btnG.children) { const it = G.userData.it, q = model.at(it.side, it.u, it.v); G.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(q.t, q.a, q.n)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -it.rot * Math.PI / 180)); G.position.copy(q.p); }
}

/* ---------- оновлення ---------- */
const dirty = new Set(['geo', 'tex', 'mat', 'edge', 'btn']); let draw = true;
function mark(...w) { w.forEach(k => dirty.add(k)); if (dirty.has('geo')) { dirty.add('edge'); dirty.add('btn'); dirty.add('mat'); } draw = true; }
const all = () => mark('geo', 'tex');
function flush() { if (!dirty.size) return; const d = new Set(dirty); dirty.clear(); if (d.has('geo')) doGeo(); if (d.has('tex')) doTex(); if (d.has('mat')) doMat(); if (d.has('edge')) doEdge(); if (d.has('btn')) doBtns(); }

/* ---------- камера і дотики ---------- */
const cv = $('gl'), ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(), tmpV = new THREE.Vector3(); let drag = null, down = null, hand = true;
const aim = e => { const b = cv.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ptr, cam); };
const hitCloth = () => { const h = ray.intersectObjects(bust.visible ? [...meshes, bust.children[0]] : meshes, false)[0]; return h && h.object.userData.side !== undefined ? { side: h.object.userData.side, u: h.uv.x, v: h.uv.y, d: h.distance, p: h.point } : null; };
const hitBtn = c => { const h = ray.intersectObjects(btnG.children, true)[0]; if (!h || c && h.distance > c.d + .012) return null; let o = h.object; while (!o.userData.id) o = o.parent; return S.items.find(i => i.id === o.userData.id); };
const hitPrint = c => c && S.items.filter(i => i.k !== 'btn' && i.side === c.side && i.mode !== 'tile').reverse().find(i => { const [w, h] = itemBox(i, imgs), x = (c.u - i.u) * S.len, y = -(c.v - i.v) * S.wid, a = -i.rot * Math.PI / 180, X = x * Math.cos(a) - y * Math.sin(a), Y = x * Math.sin(a) + y * Math.cos(a); return Math.abs(X) < Math.max(w / 2, 1.5) && Math.abs(Y) < Math.max(h / 2, 1.5); });
cv.addEventListener('pointerdown', e => {
  if (!e.isTrusted) return;
  if (!e.isPrimary) { // другий палець: відпускаємо тканину й віддаємо обидва дотики камері
    if (drag?.kind === 'pull') { const d = drag; drag = null; down = null; sim?.release(); ctl.enabled = true; cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: d.pid, pointerType: 'touch', clientX: d.x, clientY: d.y, button: 0, buttons: 1 })); }
    return;
  }
  down = { x: e.clientX, y: e.clientY }; if (e.button) return; aim(e);
  const c = hitCloth(), b = hitBtn(c), p = !b && hitPrint(c), it = b || (p && p.id === sel ? p : null);
  if (it) { drag = { kind: 'item', it, du: c && it.side === c.side ? it.u - c.u : 0, dv: c && it.side === c.side ? it.v - c.v : 0, moved: false }; ctl.enabled = false; cv.setPointerCapture(e.pointerId); }
  else if (hand && c) { drag = { kind: 'pull', p: c.p, pid: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; ctl.enabled = false; cv.setPointerCapture(e.pointerId); }
});
cv.addEventListener('pointermove', e => {
  if (!drag) { if (e.pointerType === 'mouse' && !e.buttons) { aim(e); const c = hitCloth(); const p = hitPrint(c); cv.style.cursor = hitBtn(c) || p && p.id === sel ? 'move' : p ? 'pointer' : tap && tab === 'btn' && c ? 'copy' : hand && c ? 'grab' : 'default'; } return; }
  if (drag.kind === 'pull' && e.pointerId !== drag.pid) return;
  if (!drag.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) return;
  if (drag.kind === 'pull') {
    drag.x = e.clientX; drag.y = e.clientY; aim(e);
    if (!drag.moved) { drag.moved = true; cv.style.cursor = 'grabbing'; plane.setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()), drag.p); sim.grab(world.worldToLocal(drag.p.clone())); }
    if (ray.ray.intersectPlane(plane, tmpV)) sim?.pull(world.worldToLocal(tmpV)); return;
  }
  drag.moved = true; aim(e); const c = hitCloth(); if (!c) return; const { it } = drag;
  if (c.side !== it.side) { it.side = c.side; drag.du = drag.dv = 0; }
  it.u = clamp(c.u + drag.du, 0, 1); it.v = clamp(c.v + drag.dv, 0, 1); if (Math.abs(it.v - .5) * S.wid < .7) it.v = .5;
  mark(it.k === 'btn' ? 'btn' : 'tex');
});
const up = e => {
  if (!e.isPrimary) return;
  const still = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5; ctl.enabled = true;
  if (drag?.kind === 'pull') { const m = drag.moved; drag = null; cv.style.cursor = ''; if (m) { sim?.release(); down = null; return; } }
  if (drag) { const d = drag; drag = null; if (d.moved) commit(); select(d.it.id); }
  else if (still && e.type === 'pointerup') { aim(e); const c = hitCloth(), p = hitPrint(c);
    if (tap && tab === 'btn' && c) add({ ...btn(c.u, c.v, newBtn), side: c.side }); else if (p) select(p.id); else if (sel) select(null); }
  down = null;
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
const ctl = new OrbitControls(cam, cv); Object.assign(ctl, { enableDamping: true, dampingFactor: .12, minDistance: .25, maxDistance: 6, zoomSpeed: .8, panSpeed: .8 });
function fit(reset) {
  flush(); const b = new THREE.Box3(), g = new THREE.Box3(); meshes.forEach(m => b.union(g.setFromObject(m)));
  if (S.edge !== 'none') b.expandByScalar(S.edgeLen / 100 * .6);
  if (bust.visible) b.union(new THREE.Box3(new THREE.Vector3(-.24, .9, -.1), new THREE.Vector3(.24, 1.71, .1)));
  const c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), t = Math.tan(cam.fov * Math.PI / 360);
  const vh = $('stage').clientHeight, free = vh / Math.max(120, vh - 150); // місце під заголовок і перемикач виду
  const d = Math.max(z.y / t / 2 * free * 1.05, z.x / t / 2 / cam.aspect * 1.2) + z.z / 2;
  const dir = reset ? new THREE.Vector3(bust.visible ? .32 : .1, .06, 1).normalize() : cam.position.clone().sub(ctl.target).normalize();
  ctl.target.copy(c); cam.position.copy(c).addScaledVector(dir, d); ctl.update(); draw = true;
}
let portrait;
const roView = new ResizeObserver(() => { const w = $('stage').clientWidth, h = $('stage').clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.setViewOffset(w, h, 0, 8, w, h); const p = w / h < .9; if (p !== portrait) { portrait = p; mark('geo'); } if (!roView.t) { roView.t = 1; fit(true); } else fit(false); });
ctl.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }; ctl.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
const frame = makeBox($('box'), { item: () => tab === 'print' && S.items.find(i => i.id === sel && i.k !== 'btn'), S: () => S, imgs: () => imgs, model: () => model, cam, world, size: () => [$('stage').clientWidth, $('stage').clientHeight],
  change: () => mark('tex'), done: () => { commit(); ui(); } });
let last = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, Math.max(.001, (now - last) / 1000 || .016)); last = now;
  if (ctl.update()) draw = true; flush();
  if (sim?.awake && sim.step(dt)) { moveEdge(dt); moveBtns(); draw = true; if (!told && !sim.grabbed && sim.fallen) { told = true; say('Шарф упав. Поверни його кнопкою «Поправити» вгорі.'); } }
  if (draw) { draw = false; cam.updateMatrixWorld(); R.render(scene, cam); frame.draw(); }
}

/* ================= історія та збереження ================= */
const KEY = 'sharf-v1'; let hist = [], pos = -1;
function store() { try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, s: S, imgs: {} })); } catch {} } window.claude?.hot?.snapshot?.(pack); }
function commit() { const j = JSON.stringify(S); if (j === hist[pos]) return; hist = hist.slice(Math.max(0, pos - 80), pos + 1); hist.push(j); pos = hist.length - 1; store(); btns(); }
function go(d) { if (!hist[pos + d]) return; pos += d; const was = S; S = JSON.parse(hist[pos]); if (!S.items.some(i => i.id === sel)) sel = null; all(); ui(); poseUI(); if (was.pose !== S.pose || was.shape !== S.shape) fit(true); store(); btns(); }
const btns = () => { $('undo').disabled = pos <= 0; $('redo').disabled = pos >= hist.length - 1; };
let msgT; function say(t) { $('msg').textContent = t; clearTimeout(msgT); if (t) msgT = setTimeout(() => $('msg').textContent = '', 3800); }

function add(it) { S.items.push(it); sel = it.id; mark('tex', 'btn'); commit(); ui(); }
function select(id) { const it = S.items.find(i => i.id === id); if (sel === (id || null) && !it) return; sel = it ? id : null; if (it) tab = it.k === 'btn' ? 'btn' : 'print'; mark('btn'); ui(); }
function del(id) { S.items = S.items.filter(i => i.id !== id); if (sel === id) sel = null; mark('tex', 'btn'); commit(); ui(); }
function spot() { // видиме місце для нового елемента в поточній позі
  if (S.shape === 'tri') return { u: .5, v: .5, rot: 0 }; if (S.shape === 'snood') return { u: S.pose === 'wrap' || S.pose === 'drape' ? (S.len > 105 ? .75 : .5) : S.pose === 'fold' ? .7 : .5, v: .5, rot: 0 };
  return S.pose === 'flat' && !portrait ? { u: .5, v: .5, rot: 0 } : { u: .86, v: .5, rot: -90 };
}
// якщо звичне місце зайняте іншим принтом, беремо найвільніше поруч
function roomy(p) {
  if (S.shape === 'tri' || S.shape === 'snood') return p;
  const free = u => Math.min(...S.items.filter(i => i.side === 0 && i.k !== 'btn' && i.mode !== 'tile').flatMap(i => { const [w, h] = itemBox(i, imgs), r = i.rot * Math.PI / 180, half = (Math.abs(Math.cos(r)) * w + Math.abs(Math.sin(r)) * h) / 2 / S.len; return (i.mode === 'both' ? [i.u, 1 - i.u] : [i.u]).map(q => Math.abs(q - u) - half); }), 1);
  const c = [p.u]; for (let u = p.rot ? .58 : .1; u <= .91; u += .02) c.push(u);
  if (free(p.u) < .04) p.u = c.reduce((a, b) => free(b) > free(a) + 1e-6 ? b : a);
  return p;
}
const place = o => { const p = o.k === 'btn' ? spot() : roomy(spot()), n = S.items.filter(i => i.side === 0 && Math.abs(i.v - p.v) < .05 && Math.abs(i.u - p.u) < .3).length; if (o.k === 'btn') { p.rot = 0; p.u = clamp(p.u - .04 + n * .025, .03, .97); } add({ id: uid(), side: 0, size: 10, op: 100, mode: 'one', col: S.c2, out: false, ...o, ...p }); };

/* ================= панель ================= */
const TABS = { shape: ['Форма', 'M3 8h18v8H3zM7 8v3M11 8v3M15 8v3'], mat: ['Матеріал', 'M4 5l4 4 4-4 4 4 4-4M4 11l4 4 4-4 4 4 4-4M4 17l4 4 4-4 4 4 4-4'], color: ['Колір', 'M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z'], print: ['Принт', 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M16 9h.01'], btn: ['Гудзики', 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0M10 10h.01M14 10h.01M10 14h.01M14 14h.01'], edge: ['Краї', 'M4 4h16v7H4zM6 11v9M10 11v9M14 11v9M18 11v9'] };
const ctlOf = {}; // id поля -> { get, set, live, done }
const reg = (id, o) => (ctlOf[id] = o, id);
const field = (key, what, extra) => ({ set: v => { S[key] = v; mark(...what); }, ...extra });
const ifield = (it, key) => ({ set: v => { it[key] = v; if (it.k === 'btn') { if (key in newBtn) newBtn[key] = v; mark('btn'); } else mark('tex'); } });
const rng = (id, label, v, a, b, st, unit, o) => { reg(id, o); return `<div class="rng"><label for="${id}">${label}</label><span class="num"><input type="number" id="${id}-n" data-f="${id}" aria-label="${label}" min="${a}" max="${b}" step="${st}" value="${+(+v).toFixed(1)}">${unit}</span><input type="range" id="${id}" data-f="${id}" min="${a}" max="${b}" step="${st}" value="${v}" style="--p:${(v - a) / (b - a) * 100}%"></div>`; };
const col = (id, label, v, o) => { reg(id, o); return `<label class="col">${label}<input type="color" id="${id}" data-f="${id}" value="${v}"></label>`; };
const chk = (id, label, v, o) => { reg(id, { ...o, re: 1 }); return `<label class="col chk">${label}<input type="checkbox" id="${id}" data-f="${id}" ${v ? 'checked' : ''}></label>`; };
const tiles = (act, set, cur, pic, cls = '') => `<div class="tiles ${cls}">${Object.keys(set).map(k => `<button data-a="${act}" data-v="${k}" ${cur === null ? '' : `aria-pressed="${cur === k}"`}>${pic(k)}${typeof set[k] === 'string' ? set[k] : set[k].n}</button>`).join('')}</div>`;
const seg = (act, set, cur) => `<div class="row">${Object.entries(set).map(([k, n]) => `<button data-a="${act}" data-v="${k}" aria-pressed="${String(cur) === k}">${n}</button>`).join('')}</div>`;
const svg = (p, vb = '0 0 56 36') => `<svg viewBox="${vb}" aria-hidden="true"><path d="${p}"/></svg>`;
const swatches = (act, cur) => `<div class="sw">${YARN.map(c => `<button data-a="${act}" data-v="${c}" style="--c:${c}" aria-label="Колір ${c}" aria-pressed="${c === cur}"></button>`).join('')}</div>`;
const grp = (h, body, sep) => `<div class="grp${sep ? ' sep' : ''}">${h ? `<h2>${h}</h2>` : ''}${body}</div>`;
const feel = ([, b, mu]) => `${b < .001 ? 'Дуже м’яка тканина, лягає дрібними складками' : b < .005 ? 'М’яка тканина, добре облягає' : b < .02 ? 'Щільна тканина, складки великі' : 'Жорсткий матеріал, тримає форму'}. ${mu < .3 ? 'Слизька, легко сповзає з плечей.' : mu < .6 ? 'Помірно тримається на плечах.' : 'Добре тримається на плечах.'}`;
const nameOf = i => i.k === 'btn' ? `${BTNS[i.type]}, ${i.size.toFixed(1).replace('.', ',')} см` : i.k === 'txt' ? `«${i.text}»` : i.k === 'img' ? 'Картинка' : MOTIFS[i.mot].n;
const list = f => { const a = S.items.filter(f); return a.length ? `<ul class="list">${a.map(i => `<li><button data-a="sel" data-v="${i.id}" aria-pressed="${i.id === sel}"><i style="--c:${i.k === 'img' ? `url(${srcs[i.img]})` : i.col}"></i><span>${esc(nameOf(i))}</span></button><button data-a="del" data-v="${i.id}" aria-label="Видалити ${esc(nameOf(i))}">${svg('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', '0 0 24 24')}</button></li>`).join('')}</ul>` : ''; };

const VIEW = {
  shape() {
    const l = LIM[S.shape], tri = S.shape === 'tri', sn = S.shape === 'snood';
    const size = grp('Розмір', rng('len', sn ? 'Довжина по колу' : 'Довжина', S.len, l[0], l[1], 1, 'см', field('len', ['geo', 'tex'], { fit: 1 }))
        + rng('wid', tri ? 'Глибина' : sn ? 'Висота' : 'Ширина', S.wid, l[2], l[3], 1, 'см', field('wid', ['geo', 'tex'], { fit: 1 }))
        + rng('thick', 'Товщина', S.thick, 1, 14, .5, 'мм', field('thick', ['geo'])) + rng('folds', 'М’якість', S.folds, 0, 100, 1, '%', field('folds', ['geo'])), 1);
    return grp('Готові', `<div class="tiles">${PRESETS.map(([n], i) => `<button data-a="preset" data-v="${i}"><canvas data-s="${i}"></canvas>${n}</button>`).join('')}</div>`)
      + size + grp('Форма', tiles('shape', SHAPES, S.shape, k => svg(SHAPE_ICON[k])), 1) + (S.pose === 'wrap' || S.pose === 'drape' ? grp('Фігура', chk('tent', 'Щупальця', S.tent, field('tent', ['geo'])), 1) : '');
  },
  mat: () => grp('Матеріал', tiles('mat', MATS, S.mat, k => `<canvas data-m="${k}"></canvas>`) + `<p class="note">${feel(MATS[S.mat].el)}</p>`) + grp('Малюнок', chk('knit', "Зв'язаний петлями", S.knit, field('knit', ['tex'])) + (S.knit ? rng('gauge', 'Петель на сантиметр', S.gauge, 2, 8, .5, '', field('gauge', ['tex', 'mat'])) : '') + (S.mat === 'jacq' ? '' : rng('tex', 'Розмір фактури', S.tex, 50, 250, 5, '%', field('tex', ['mat']))), 1)
    + grp('Виворіт', seg('back', BACK, S.back) + (S.back === 'neg' ? '<p class="note">Той самий малюнок, але основний і другий колір міняються місцями.</p>' : '') + (S.back === 'plain' ? col('cb', 'Колір вивороту', S.cb, field('cb', ['tex', 'mat'])) : ''), 1),
  color: () => grp('Основний колір', swatches('c1', S.c1) + col('c1', 'Свій колір', S.c1, field('c1', ['tex', 'mat'])))
    + grp('Візерунок', tiles('pat', PATS, S.pat, k => `<canvas data-p="${k}"></canvas>`) + (S.pat === 'none' ? '' : (S.pat === 'grad' ? '' : rng('patSize', 'Розмір візерунка', S.patSize, 2, 20, .5, 'см', field('patSize', ['tex'])))
      + col('c2', 'Другий колір', S.c2, field('c2', ['tex'])) + (S.pat === 'hound' ? '' : col('c3', 'Третій колір', S.c3, field('c3', ['tex'])))), 1),
  print() {
    const it = S.items.find(i => i.id === sel && i.k !== 'btn');
    return grp('Додати принт', `<div class="row"><button class="pri" data-a="img">Завантажити картинку</button><button data-a="txt">Додати текст</button></div><p class="note">Картинку можна й просто перетягнути на шарф. PNG з прозорим фоном ляже найкраще.</p>` + tiles('mot', MOTIFS, null, k => `<svg viewBox="-1.2 -1.2 2.4 2.4" aria-hidden="true"><path d="${MOTIFS[k].s || MOTIFS[k].p}" ${MOTIFS[k].s ? 'stroke-width=".15"' : 'fill="currentColor" stroke="none"'}/></svg>`))
      + (S.items.some(i => i.k !== 'btn') ? grp('На шарфі', list(i => i.k !== 'btn'), 1) : '')
      + (it ? grp('Вибраний принт', (it.k === 'txt' ? (reg('i-text', ifield(it, 'text')), `<input type="text" id="i-text" data-f="i-text" maxlength="60" aria-label="Текст" value="${esc(it.text)}">` + seg('font', Object.fromEntries(Object.entries(FONTS).map(([k, v]) => [k, v[0]])), it.font)) : '')
        + rng('i-size', it.k === 'txt' ? 'Висота літер' : 'Ширина', it.size, 1, 160, .5, 'см', ifield(it, 'size')) + rng('i-rot', 'Поворот', it.rot, -180, 180, 1, '°', ifield(it, 'rot')) + rng('i-op', 'Непрозорість', it.op, 5, 100, 1, '%', ifield(it, 'op'))
        + (it.k === 'img' && S.knit ? chk('i-duo', 'У дві нитки', it.duo, ifield(it, 'duo')) + (it.duo ? chk('i-inv', 'Поміняти світле й темне', it.inv, ifield(it, 'inv')) + rng('i-lvl', 'Скільки світлого', it.lvl, 0, 100, 1, '%', ifield(it, 'lvl')) : '') : '')
        + (it.k === 'img' && !(S.knit && it.duo) ? '' : col('i-col', 'Колір', it.col, ifield(it, 'col'))) + (it.k === 'img' ? '' : chk('i-out', 'Контур', it.out, ifield(it, 'out'))) + seg('mode', { one: 'Один', both: 'На двох кінцях', tile: 'По всьому' }, it.mode) + seg('side', { 0: 'Лице', 1: 'Виворіт' }, it.side) + (Math.abs((it.sq || 1) - 1) > .01 ? '<button data-a="unsq">Повернути пропорції</button>' : '') + pads(it), 1) : S.items.some(i => i.k !== 'btn') ? '<p class="note">Натисни на принт на моделі, і з’явиться рамка, якою його можна рухати, збільшувати й крутити.</p>' : '');
  },
  btn() {
    const it = S.items.find(i => i.id === sel && i.k === 'btn');
    return grp('Додати гудзик', tiles('addbtn', BTNS, null, k => `<svg viewBox="0 0 56 36" style="stroke-width:2.2" aria-hidden="true"><path d="${BTN_ICON[k]}"/></svg>`) + `<button data-a="tap" aria-pressed="${tap}">${tap ? 'Торкайся шарфа, щоб ставити' : 'Ставити дотиком по шарфу'}</button>`)
      + (S.items.some(i => i.k === 'btn') ? grp('На шарфі', list(i => i.k === 'btn'), 1) : '')
      + (it ? grp('Вибраний гудзик', seg('btype', BTNS, it.type) + rng('i-size', 'Розмір', it.size, 1, 8, .1, 'см', ifield(it, 'size')) + rng('i-rot', 'Поворот', it.rot, -180, 180, 1, '°', ifield(it, 'rot')) + seg('bm', Object.fromEntries(Object.entries(BMAT).map(([k, v]) => [k, v[0]])), it.bm)
        + col('i-col', 'Колір гудзика', it.col, ifield(it, 'col')) + (it.type === 'dome' ? '' : col('i-thr', 'Колір нитки', it.thr, ifield(it, 'thr'))) + pads(it), 1)
        + grp('Розкласти в ряд', rng('rowN', 'Скільки гудзиків', rowN, 2, 12, 1, 'шт', { set: v => rowN = v, nohist: 1 }) + rng('rowGap', 'Крок', rowGap, 2, 20, .5, 'см', { set: v => rowGap = v, nohist: 1 }) + `<div class="row"><button data-a="row" data-v="u">Вздовж</button><button data-a="row" data-v="v">Впоперек</button></div>`, 1) : S.items.some(i => i.k === 'btn') ? '<p class="note">Гудзик можна тягнути прямо по моделі.</p>' : '');
  },
  edge: () => grp(S.shape === 'snood' || S.shape === 'tri' ? 'Нижній край' : 'Кінці шарфа', tiles('edge', EDGES, S.edge, k => svg(EDGE_ICON[k]), 'four') + (S.edge === 'none' ? '' : rng('edgeLen', S.edge === 'pom' ? 'Розмір' : 'Довжина', S.edgeLen, 2, 25, .5, 'см', field('edgeLen', ['edge'])) + rng('edgeGap', 'Крок', S.edgeGap, .6, 10, .1, 'см', field('edgeGap', ['edge'])) + col('edgeCol', 'Колір', S.edgeCol, field('edgeCol', ['edge', 'tex'])) + (S.edge === 'fringe' ? col('edgeCol2', 'Друга нитка', S.edgeCol2, field('edgeCol2', ['edge', 'tex'])) : '')))
    + grp('Оздоблення', chk('stitch', 'Декоративний шов', S.stitch, field('stitch', ['tex'])) + (S.stitch ? col('stitchCol', 'Колір шва', S.stitchCol, field('stitchCol', ['tex'])) : ''), 1),
};
const pads = it => `<div class="row"><button data-a="center">По центру</button><button data-a="dup">Копія</button><button data-a="del" data-v="${it.id}">Видалити</button></div>`;
let lastTab;
function ui() {
  const f = document.activeElement?.closest?.('#panel') && document.activeElement, fid = f?.id, fa = f?.dataset.a, fv = f?.dataset.v, y = $('panel').scrollTop;
  $('tabs').innerHTML = Object.entries(TABS).map(([k, [n, p]]) => `<button role="tab" id="tab-${k}" aria-controls="panel" aria-selected="${k === tab}" data-t="${k}">${svg(p, '0 0 24 24')}${n}</button>`).join('');
  $('panel').innerHTML = VIEW[tab](); $('panel').setAttribute('aria-labelledby', 'tab-' + tab); $('panel').scrollTop = tab === lastTab ? y : 0; lastTab = tab; thumbs();
  const t = fid ? $(fid) : fa && [...$('panel').querySelectorAll('[data-a]')].find(b => b.dataset.a === fa && b.dataset.v === fv); t?.focus({ preventScroll: true });
}
const mini = {}; // мініатюри готових варіантів: середина шарфа великим планом
function thumbs() {
  $('panel').querySelectorAll('[data-s]').forEach(c => { const i = +c.dataset.s; if (!mini[i]) { mini[i] = document.createElement('canvas'); paint(mini[i], fresh(i), 0, {}, 1400); } const m = mini[i], w = Math.min(m.width, m.height * 200 / 104); c.width = 200; c.height = 104; c.getContext('2d').drawImage(m, (m.width - w) * (PRESETS[i][2] ?? .5), 0, w, m.height, 0, 0, 200, 104); });
  $('panel').querySelectorAll('[data-m]').forEach(c => matThumb(c, c.dataset.m, S.c1)); $('panel').querySelectorAll('[data-p]').forEach(c => patThumb(c, c.dataset.p, S)); }
const poseUI = () => $('pose').innerHTML = Object.entries(POSES).map(([k, n]) => `<button data-v="${k}" aria-pressed="${S.pose === k}">${n}</button>`).join('');

$('tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { draw = true; tab = b.dataset.t; ui(); $('tab-' + tab).focus(); } };
$('tabs').onkeydown = e => { const k = Object.keys(TABS), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { tab = k[(k.indexOf(tab) + d + k.length) % k.length]; ui(); $('tab-' + tab).focus(); } };
$('pose').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.pose = b.dataset.v; mark('geo'); poseUI(); fit(true); commit(); if (tab === 'shape') ui(); };
const readField = (e, end) => {
  const el = e.target, id = el.dataset.f, o = ctlOf[id]; if (!o) return;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.type === 'range' || el.type === 'number') {
    if (v === '' || !Number.isFinite(+v)) { if (end) ui(); return; } if (el.type === 'number' && !end) return;
    v = clamp(+v, +el.min, +el.max); const r = $(id), n = $(id + '-n'); r.value = v; r.style.setProperty('--p', (v - r.min) / (r.max - r.min) * 100 + '%'); n.value = +v.toFixed(1);
  }
  o.set(v);
  if (!end) return;
  if (o.fit) fit(false); if (o.re) ui(); else if (el.type === 'color') thumbs(); if (!o.nohist) commit(); if (id === 'i-text' || el.type === 'color' && id[0] === 'i' || id === 'i-size') ui();
};
$('panel').addEventListener('input', e => readField(e, false)); $('panel').addEventListener('change', e => readField(e, true));
const loadFont = k => document.fonts.load(`${FONTS[k][1]} 40px "${FONTS[k][2]}"`, 'Шарф їжак Abc 123').then(() => { for (const i in mini) delete mini[i]; mark('tex'); if (tab === 'shape') thumbs(); }).catch(() => {});
$('panel').onclick = e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v, it = S.items.find(i => i.id === sel);
  const done = (...w) => { mark(...w); commit(); ui(); };
  if (a === 'preset') { const { pose, tent } = S; S = { ...fresh(+v), pose, tent }; relay = true; sel = null; all(); fit(true); commit(); ui(); say('Варіант змінено. Повернути старий: «Скасувати».'); }
  else if (a === 'shape') { const was = S.shape; S.shape = v; const l = LIM[v]; if ((v === 'tri') !== (was === 'tri') || (v === 'snood') !== (was === 'snood')) { [S.len, S.wid] = v === 'tri' ? [140, 60] : v === 'snood' ? [70, 28] : [160, 20]; } S.len = clamp(S.len, l[0], l[1]); S.wid = clamp(S.wid, l[2], l[3]); all(); fit(true); done(); }
  else if (a === 'mat') { S.mat = v; S.thick = MATS[v].t; S.knit = KNITS.includes(v); done('geo', 'tex'); }
  else if (a === 'c1') { S.c1 = v; done('tex', 'mat'); }
  else if (a === 'pat') { S.pat = v; done('tex'); }
  else if (a === 'edge') { const d = { fringe: [7, .7], tassel: [7, 4], pom: [4.5, 6] }[v]; if (d && v !== S.edge) [S.edgeLen, S.edgeGap] = d; S.edge = v; done('edge', 'tex'); }
  else if (a === 'sel') select(v === sel ? null : v);
  else if (a === 'del') del(v);
  else if (a === 'img') $('fileImg').click();
  else if (a === 'txt') { place({ k: 'txt', text: 'Привіт', font: 'mono', size: 4 }); $('i-text').focus(); $('i-text').select(); }
  else if (a === 'mot') place({ k: 'mot', mot: v });
  else if (a === 'addbtn') { newBtn.type = v; if (v === 'toggle' && newBtn.size < 4) newBtn.size = 4.5; if (tap) { ui(); say(`${BTNS[v]}: торкнись місця на шарфі.`); } else place({ k: 'btn', ...newBtn }); }
  else if (a === 'tap') { tap = !tap; ui(); }
  else if (!it) return;
  else if (a === 'font') { it.font = v; loadFont(v); done('tex'); }
  else if (a === 'mode') { it.mode = v; done('tex'); }
  else if (a === 'side') { if (it.side !== +v) { it.side = +v; it.u = 1 - it.u; } done('tex'); }
  else if (a === 'btype') { it.type = newBtn.type = v; done('btn'); }
  else if (a === 'bm') { it.bm = newBtn.bm = v; const c = { metal: '#c9a45c', wood: '#b9895a', pearl: '#f1ece0' }[v]; if (c) it.col = newBtn.col = c; done('btn'); }
  else if (a === 'unsq') { it.sq = 1; done('tex'); }
  else if (a === 'center') { it.v = .5; done('tex', 'btn'); }
  else if (a === 'dup') add({ ...it, id: uid(), u: clamp(it.u + (it.u > .5 ? -1 : 1) * (it.size + 1) / S.len, 0, 1) });
  else if (a === 'row') { // ряд центрується на вибраному гудзику й не вилазить за край
    const span = v === 'u' ? S.len : S.wid, g = Math.min(rowGap, (span - 2) / (rowN - 1)), w = g * (rowN - 1), c = clamp(it[v] * span, w / 2 + 1, span - w / 2 - 1);
    S.items = S.items.filter(i => i !== it); for (let k = 0; k < rowN; k++) S.items.push({ ...it, id: uid(), [v]: (c - w / 2 + k * g) / span }); sel = null; done('btn'); }
};

/* ---------- картинки ---------- */
// темний малюнок на світлому або прозорому тлі треба вивернути, щоб нитка лягла на сам малюнок
function dark(c) {
  const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, at = i => [(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255, d[i + 3] / 255];
  let sum = 0, a = 0; for (let i = 0; i < d.length; i += 4 * 37) { const [l, q] = at(i); sum += l * q; a += q; }
  const cor = [0, w - 1, (h - 1) * w, h * w - 1].map(i => at(i * 4)), clear = cor.filter(q => q[1] < .2).length > 1;
  return clear ? sum / (a || 1) < .5 : cor.reduce((s, q) => s + q[0], 0) / 4 > .6;
}
async function takeImg(f) {
  if (!f || !f.type.startsWith('image/')) return say('Це не картинка. Підійдуть PNG, JPG або WebP.');
  const url = URL.createObjectURL(f), im = new Image(); im.src = url;
  try { await im.decode(); } catch { URL.revokeObjectURL(url); return say('Не вдалося відкрити цю картинку. Спробуй PNG або JPG.'); }
  const w = im.naturalWidth || 800, h = im.naturalHeight || 800, k = Math.min(1, 1200 / Math.max(w, h)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, w * k), height: Math.max(1, h * k) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  const id = uid(); addImg(id, c.toDataURL('image/webp', .9)); await imgs[id].decode().catch(() => {}); tab = 'print'; place({ k: 'img', img: id, size: Math.min(16, S.wid * .75), duo: true, inv: dark(c), lvl: 50 });
}
$('fileImg').onchange = e => { takeImg(e.target.files[0]); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) f.name.endsWith('.json') ? openProj(f) : takeImg(f); });
addEventListener('paste', e => { const f = [...e.clipboardData.files][0]; if (f) takeImg(f); });

/* ---------- експорт ---------- */
let dl = null, hosted = !!window.claude?.use; // на claude.ai файли віддає сама платформа, на своєму хостингу — звичайне посилання
if (hosted) window.claude.use('downloads').then(d => { dl = d; }).catch(() => {});
async function save(filename, blob) {
  try {
    if (dl) await dl.save({ filename, data: blob });
    else if (hosted) return say('Тут завантаження недоступне. Відкрий сторінку на claude.ai під своїм акаунтом.');
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }
    say(`Файл ${filename} готовий.`);
  } catch { say('Файл не збережено.'); }
}
const blobOf = c => new Promise(r => c.toBlob(r, 'image/png'));
const bare = f => { const k = sel; sel = null; mark('tex', 'btn'); flush(); try { return f(); } finally { sel = k; mark('tex', 'btn'); } };
const shot = () => { const c = document.createElement('canvas'); bare(() => { R.render(scene, cam); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d'), q = g.createRadialGradient(c.width / 2, c.height * .38, 0, c.width / 2, c.height * .38, Math.hypot(c.width, c.height) * .62); q.addColorStop(0, '#67676a'); q.addColorStop(.62, '#38383a'); q.addColorStop(1, '#29292b'); g.fillStyle = q; g.fillRect(0, 0, c.width, c.height); g.drawImage(cv, 0, 0); }); return c; };
function thumb() { const s = shot(), c = Object.assign(document.createElement('canvas'), { width: 400, height: 300 }), k = Math.max(400 / s.width, 300 / s.height), w = 400 / k, h = 300 / k; c.getContext('2d').drawImage(s, (s.width - w) / 2, (s.height - h) * .35, w, h, 0, 0, 400, 300); return c.toDataURL('image/webp', .82); }
const EXPORT = {
  photo: ['Фото моделі, PNG', () => blobOf(shot()).then(b => save('sharf.png', b))],
  flat: ['Розгортка для друку, PNG', () => { const t = document.createElement('canvas'), c = document.createElement('canvas'); paint(t, S, 0, imgs, 6000); c.width = t.width; c.height = t.height; const g = c.getContext('2d'), k = c.width / S.len; g.scale(k, k); outline(g, S); g.clip(); g.drawImage(t, 0, 0, S.len, S.wid); return blobOf(c).then(b => save('sharf-rozgortka.png', b)); }],
  spec: ['Скопіювати опис для майстра', () => navigator.clipboard.writeText(spec()).then(() => say('Опис скопійовано.'), () => say('Браузер не дав скопіювати.'))],
  proj: ['Проєкт у файл', () => save('sharf.json', new Blob([JSON.stringify(pack())], { type: 'application/json' }))],
  open: ['Відкрити з файлу', () => $('fileProj').click()],
};
function spec() {
  const side = i => i.side ? 'виворіт' : 'лице', cm = x => x.toFixed(1).replace('.', ','), at = i => `${cm(i.u * S.len)} см від лівого краю, ${cm(i.v * S.wid)} см від нижнього, ${side(i)}`;
  return [`Шарф: ${SHAPES[S.shape].toLowerCase()}`, `Розмір: ${S.len} × ${S.wid} см, товщина ${S.thick} мм`, `Матеріал: ${MATS[S.mat].n}`, `Основний колір: ${S.c1}`,
    S.pat !== 'none' && `Візерунок: ${PATS[S.pat].n}, крок ${S.patSize} см, кольори ${S.c2}${S.pat === 'hound' ? '' : ', ' + S.c3}`, `Виворіт: ${BACK[S.back].toLowerCase()}${S.back === 'plain' ? ' ' + S.cb : ''}`, S.knit && `Малюнок зв'язаний петлями, ${S.gauge} петлі на см`,
    S.edge !== 'none' && `Край: ${EDGES[S.edge].toLowerCase()}, ${S.edgeLen} см, крок ${S.edgeGap} см, колір ${S.edgeCol}${S.edge === 'fringe' ? ' + ' + S.edgeCol2 : ''}`, S.stitch && `Декоративний шов: ${S.stitchCol}`,
    ...S.items.map(i => i.k === 'btn' ? `Гудзик: ${BTNS[i.type].toLowerCase()}, ${BMAT[i.bm][0].toLowerCase()}, ${cm(i.size)} см, ${i.col}; ${at(i)}` : `Принт: ${nameOf(i)}, ${cm(i.size)} см, поворот ${Math.round(i.rot)}°, ${{ one: 'один', both: 'на двох кінцях', tile: 'по всьому' }[i.mode]}; ${at(i)}`)].filter(Boolean).join('\n');
}
function openData(o) { if (!o?.s) throw 0; loadImgs(o.imgs); S = sanitize(o.s); sel = null; relay = true; all(); poseUI(); fit(true); commit(); ui(); S.items.forEach(i => i.font && loadFont(i.font)); }
async function openProj(f) {
  try { openData(JSON.parse(await f.text())); say('Проєкт відкрито.'); }
  catch { say('Це не файл проєкту шарфа.'); }
}
$('fileProj').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openProj(f); };
const menuUI = () => $('menu').innerHTML = Object.entries(EXPORT).map(([k, [n]]) => `<button data-x="${k}">${n}</button>`).join('');
menuUI();
if (!hosted) (async () => { // на своєму сайті є сервер, тож додаємо збереження туди
  const r = await fetch('/api/login'); if (!r.ok || !(await r.json()).site) return;
  const show = await (await import('./cloud.js')).makeCloud({ pack, thumb, open: openData, say, esc }), own = { mine: ['Зберегти дизайн', () => show(true)], list: ['Мої дизайни', () => show()] }, files = { ...EXPORT };
  for (const k in EXPORT) delete EXPORT[k]; Object.assign(EXPORT, own, files); menuUI();
})().catch(() => {});
const menu = o => { $('menu').hidden = !o; $('more').setAttribute('aria-expanded', o); };
$('more').onclick = () => menu($('menu').hidden); $('menu').onclick = e => { const b = e.target.closest('[data-x]'); if (b) { menu(false); EXPORT[b.dataset.x][1](); } };
addEventListener('pointerdown', e => { if (!e.target.closest('.tools')) menu(false); }, true);
$('undo').onclick = () => go(-1); $('redo').onclick = () => go(1); $('fit').onclick = () => fit(true); $('lay').onclick = () => { relay = true; mark('geo'); }; $('hand').onclick = () => { hand = !hand; $('hand').setAttribute('aria-pressed', hand); say(hand ? 'Бери шарф мишкою й перекладай. Камера крутиться за фон.' : 'Тепер камера крутиться й за шарф.'); };
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') { if (!$('menu').hidden) { menu(false); $('more').focus(); } else if (sel) select(null); return; }
  if (/^(text|number)$/.test(e.target.type)) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); go(e.shiftKey ? 1 : -1); } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); go(1); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); del(sel); }
});

/* ================= старт ================= */
function start(d) {
  if (!d?.s) try { d = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (d?.s) { loadImgs(d.imgs); S = sanitize(d.s); }
  Object.keys(FONTS).forEach(loadFont);
  try { sessionStorage.removeItem('sharf-try'); } catch {}
  ui(); poseUI(); commit(); btns(); roView.observe($('stage')); say('Бери шарф мишкою й перекладай. Камеру крути за фон.'); requestAnimationFrame(loop);
}
const hot = window.claude?.hot; hot?.ready ? hot.ready(start) : start(hot?.data);
