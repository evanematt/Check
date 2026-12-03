// Small 3D viewers in the set cards: the colouring book (opens to its first spread) and the patch.
// Drag to turn them; they idle-rotate slowly. Rendered only while on screen.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const loader = new THREE.TextureLoader();
const tex = (url) => { const t = loader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// the first spread (pages 4–5): left half goes inside the front cover, right half on the page block
const spread = new Image(); spread.src = 'assets/coloring-spread.png';
function spreadHalf(side) {
  const c = document.createElement('canvas'); c.width = 700; c.height = 999;
  const g = c.getContext('2d'); g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, 700, 999);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = () => {
    const w = spread.naturalWidth / 2, h = spread.naturalHeight;
    g.drawImage(spread, side * w, 0, w, h, 0, 0, 700, 999); t.needsUpdate = true;
  };
  if (spread.complete && spread.naturalWidth) draw(); else spread.addEventListener('load', draw);
  return t;
}

function buildBook() {
  const W = 1, H = 1.428, T = 0.06, B = 0.012;            // page width/height, block thickness, board thickness
  const root = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.9 });
  const board = new THREE.MeshStandardMaterial({ color: 0x2f6a35, roughness: 0.8 });

  // back board with the back cover on its outside
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, B), [board, board, board, board,
    board, new THREE.MeshStandardMaterial({ map: tex('assets/book-cover-back.webp'), roughness: 0.8 })]);
  back.position.set(W / 2, 0, -T / 2 - B / 2);
  root.add(back);

  // page block, its top face is page 5
  const top = new THREE.MeshStandardMaterial({ map: spreadHalf(1), roughness: 0.95 });
  const block = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, H * 0.98, T), [paper, paper, paper, paper, top, paper]);
  block.position.set(W / 2, 0, 0);
  root.add(block);

  // front cover, hinged at the spine (x = 0): outside = front cover art, inside = page 4
  const hinge = new THREE.Group();
  hinge.position.set(0, 0, T / 2 + B / 2);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(W, H, B), [board, board, board, board,
    new THREE.MeshStandardMaterial({ map: tex('assets/book-cover-front.webp'), roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ map: spreadHalf(0), roughness: 0.95 })]);
  cover.position.set(W / 2, 0, 0);
  hinge.add(cover);
  root.add(hinge);

  // spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(B, H, T + B * 2), board);
  spine.position.set(-B / 2, 0, 0);
  root.add(spine);

  root.userData = { hinge, W };
  return root;
}

function buildPatch() {
  const R = 0.62, T = 0.06;
  const side = new THREE.MeshStandardMaterial({ color: 0x24402a, roughness: 0.95 });
  // cylinder cap UVs run sideways once the caps face ±z: turn the art upright
  const frontT = tex('assets/patch-front.webp'); frontT.center.set(0.5, 0.5); frontT.rotation = Math.PI / 2;
  const front = new THREE.MeshStandardMaterial({ map: frontT, roughness: 0.85, transparent: true });
  const backT = tex('assets/patch-back.webp'); backT.center.set(0.5, 0.5); backT.rotation = -Math.PI / 2;
  const back = new THREE.MeshStandardMaterial({ map: backT, roughness: 0.95, transparent: true });
  const geo = new THREE.CylinderGeometry(R, R, T, 96, 1);
  geo.rotateX(Math.PI / 2);                                  // caps face ±z
  const m = new THREE.Mesh(geo, [side, front, back]);
  const g = new THREE.Group(); g.add(m);
  return g;
}

// The pouch the patch is tried on (assets/pouch.glb, meshopt + webp). Loaded only on the first «Приміряти».
// The artifact build has no binary files: it sets window.POUCH_DATA_SRC to a script that defines window.POUCH_GLB (base64).
const POUCH_SCALE = 7;                                   // model is 0.31 m wide → ~2.2 units
const VELCRO = { x: 0, y: -0.0085, z: 0.0645, d: 0.092 }; // centre / front face / patch diameter on the velcro field (model units)
let pouchPromise = null;
function loadPouch() {
  if (pouchPromise) return pouchPromise;
  pouchPromise = (async () => {
    let buf;
    if (window.POUCH_DATA_SRC) {
      if (!window.POUCH_GLB) await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = window.POUCH_DATA_SRC; sc.onload = res; sc.onerror = rej; document.head.append(sc); });
      buf = Uint8Array.from(atob(window.POUCH_GLB.split(',')[1]), (c) => c.charCodeAt(0)).buffer;
    } else {
      buf = await (await fetch('assets/pouch.glb')).arrayBuffer();
    }
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
    const g = new THREE.Group(); g.add(gltf.scene); g.scale.setScalar(POUCH_SCALE);
    return g;
  })();
  return pouchPromise;
}

function viewer(el) {
  const canvas = el.querySelector('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch (e) { el.classList.add('no-webgl'); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a8, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-2, 3, 4); scene.add(key);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

  const isBook = el.dataset.model === 'book';
  const obj = isBook ? buildBook() : buildPatch();
  const pivot = new THREE.Group(); pivot.add(obj); scene.add(pivot);

  let open = 0, openTarget = 0, yaw = isBook ? -0.35 : 0, pitch = -0.12, vyaw = 0, dragging = false, lastX = 0, lastY = 0, idle = 0;

  function size() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(size).observe(el);
  size();

  const toggle = el.querySelector('.rb-3d-toggle');
  let pouch = null, loading = false;
  toggle?.addEventListener('click', async () => {
    if (!isBook && !pouch) {                    // first «Приміряти»: fetch the pouch, then stick the patch on
      if (loading) return;
      loading = true; toggle.textContent = 'Завантажую…';
      try { pouch = await loadPouch(); } catch (e) { loading = false; toggle.textContent = 'Приміряти'; return; }
      pouch.scale.setScalar(0.001); pivot.add(pouch); loading = false;
    }
    openTarget = openTarget ? 0 : 1;
    toggle.textContent = isBook ? (openTarget ? 'Закрити' : 'Відкрити') : (openTarget ? 'Зняти' : 'Приміряти');
    toggle.setAttribute('aria-pressed', String(!!openTarget));
    if (openTarget) { yaw = isBook ? 0 : -0.45; pitch = -0.08; vyaw = 0; idle = 0; }
  });

  el.addEventListener('pointerdown', (e) => {
    if (e.target === toggle) return;
    dragging = true; lastX = downX = e.clientX; lastY = downY = e.clientY; el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    vyaw = (e.clientX - lastX) * 0.012; yaw += vyaw;
    pitch = Math.max(-0.6, Math.min(0.5, pitch + (e.clientY - lastY) * 0.006));
    lastX = e.clientX; lastY = e.clientY; idle = 0;
  });
  // a click (not a drag) on the book opens / closes it
  let downX = 0, downY = 0;
  const up = (e) => {
    const wasDrag = Math.hypot(e.clientX - downX, e.clientY - downY) > 6;
    if (dragging && !wasDrag && e.type === 'pointerup') toggle?.click();   // a click opens the book / tries the patch on
    dragging = false;
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  let visible = false, raf = 0, last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; idle += dt;
    if (!dragging) {
      yaw += vyaw; vyaw *= 0.92;
      if (!reduce && idle > 1.5 && (!openTarget || !isBook)) yaw += dt * (openTarget ? 0.25 : 0.5);   // slow idle spin
    }
    open += (openTarget - open) * Math.min(1, dt * 5);
    if (isBook) {
      obj.userData.hinge.rotation.y = -Math.PI * 0.97 * open;           // cover swings open to the left
      obj.position.x = -obj.userData.W / 2 + (obj.userData.W / 2) * open;
      // open: come close enough that the spread fills the card
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const dOpen = Math.max(1.5 / (2 * tan), 2.12 / (2 * tan * camera.aspect)) + 0.1;
      camera.position.set(0, 0, 3.3 + (dOpen - 3.3) * open);
    } else {
      // try-on: the pouch grows in behind, the patch flies onto its velcro field and presses in
      const k = open * open * (3 - 2 * open);                           // smoothstep
      if (pouch) {
        const ps = POUCH_SCALE * Math.min(1, Math.max(0.001, open * 1.6));
        pouch.scale.setScalar(ps); pouch.visible = open > 0.01;
      }
      const tx = VELCRO.x * POUCH_SCALE, ty = VELCRO.y * POUCH_SCALE, tz = VELCRO.z * POUCH_SCALE + 0.03 * 0.55;
      const press = open > 0.85 && open < 0.995 ? 1 - Math.sin((open - 0.85) / 0.145 * Math.PI) * 0.12 : 1;   // squash as it sticks
      const sc = 1 + (VELCRO.d * POUCH_SCALE / (2 * 0.62) - 1) * k;
      obj.position.set(tx * k, ty * k, tz * k + Math.sin(k * Math.PI) * 0.6);
      obj.scale.set(sc, sc, sc * press);
      camera.position.set(0, 0, 2.6 + 1.9 * k);
    }
    camera.lookAt(0, 0, 0);
    pivot.rotation.set(pitch, yaw, 0);
    renderer.render(scene, camera);
    raf = visible ? requestAnimationFrame(frame) : 0;
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }).observe(el);
}

document.querySelectorAll('.rb-3d').forEach(viewer);
