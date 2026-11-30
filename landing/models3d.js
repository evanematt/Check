// Small 3D viewers in the set cards: the colouring book (opens to its first spread) and the patch.
// Drag to turn them; they idle-rotate slowly. Rendered only while on screen.
import * as THREE from 'three';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const loader = new THREE.TextureLoader();
const tex = (url) => { const t = loader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// placeholder for the book's first page until the real spread is supplied
function firstPageTexture() {
  const c = document.createElement('canvas'); c.width = 700; c.height = 999;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, 700, 999);
  g.fillStyle = '#2f8a3c'; g.textAlign = 'center';
  g.font = '700 64px Pangolin, "Comic Sans MS", cursive';
  g.fillText('Намалюй', 350, 330); g.fillText('мені рись', 350, 410);
  g.fillStyle = '#555'; g.font = '28px Montserrat, sans-serif';
  g.fillText('Перша сторінка — заглушка', 350, 520);
  g.fillText('(замінимо на справжній розворот)', 350, 565);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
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

  // page block, its top face is page 2 (the colouring page)
  const top = new THREE.MeshStandardMaterial({ map: tex('assets/coloring-page.png'), roughness: 0.95 });
  const block = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, H * 0.98, T), [paper, paper, paper, paper, top, paper]);
  block.position.set(W / 2, 0, 0);
  root.add(block);

  // front cover, hinged at the spine (x = 0): outside = front cover art, inside = page 1
  const hinge = new THREE.Group();
  hinge.position.set(0, 0, T / 2 + B / 2);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(W, H, B), [board, board, board, board,
    new THREE.MeshStandardMaterial({ map: tex('assets/book-cover-front.webp'), roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ map: firstPageTexture(), roughness: 0.95 })]);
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
  toggle?.addEventListener('click', () => {
    openTarget = openTarget ? 0 : 1;
    toggle.textContent = openTarget ? 'Закрити' : 'Відкрити';
    toggle.setAttribute('aria-pressed', String(!!openTarget));
    if (openTarget) { yaw = 0; pitch = -0.08; vyaw = 0; idle = 0; }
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
    if (dragging && !wasDrag && isBook && e.type === 'pointerup') toggle?.click();
    dragging = false;
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  let visible = false, raf = 0, last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; idle += dt;
    if (!dragging) {
      yaw += vyaw; vyaw *= 0.92;
      if (!reduce && idle > 1.5 && !openTarget) yaw += dt * 0.5;       // slow idle spin
    }
    open += (openTarget - open) * Math.min(1, dt * 5);
    if (isBook) {
      obj.userData.hinge.rotation.y = -Math.PI * 0.97 * open;           // cover swings open to the left
      obj.position.x = -obj.userData.W / 2 + (obj.userData.W / 2) * open;
      camera.position.set(0, 0, 3.3 + 1.5 * open);
    } else {
      camera.position.set(0, 0, 2.6);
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
