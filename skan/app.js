'use strict';
/* СКАН — сканер стін. Камера → кути → вирівнювання перспективи → фільтр зі скан-ефектом → збереження / PDF. */

const $ = s => document.querySelector(s);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctx2d = c => c.getContext('2d', { willReadFrequently: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
const SRC_MAX = 3200;   // max side of a captured photo
const OUT_MAX = 2400;   // max side of a finished scan

/* ---------------- screens ---------------- */
const SCREENS = ['cam', 'crop', 'result', 'gal'];
let current = 'cam';
function show(id) {
  current = id;
  for (const s of SCREENS) $('#' + s).classList.toggle('hidden', s !== id);
  if (id === 'cam') { startCam(); sizeGuide(); }
}

function toast(msg, ms = 1800) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms);
}
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---------------- sound (tiny, synthesized) ---------------- */
let actx;
function beep(f = 1400, d = 0.06, v = 0.05, type = 'square') {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = f; g.gain.value = v;
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d);
  } catch (e) {}
}
function scanHum(dur) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(110, t + dur);
    f.type = 'lowpass'; f.frequency.value = 600;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.08);
    g.gain.setValueAtTime(0.035, t + dur - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.05);
  } catch (e) {}
}

/* ================================================================
   CAMERA
   ================================================================ */
const video = $('#video');
let stream = null, track = null, torchOn = false;

async function startCam() {
  if (stream && stream.active) return;
  const empty = $('#camEmpty');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $('#camEmptyText').textContent = location.protocol === 'https:' || location.hostname === 'localhost'
      ? 'Цей браузер не дає камеру. Можна обрати готове фото.'
      : 'Камера працює тільки по https. Можна обрати готове фото.';
    $('#camRetry').classList.add('hidden');
    empty.classList.remove('hidden'); return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }
    });
  } catch (e) {
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
    catch (e2) {
      $('#camEmptyText').textContent = 'Немає доступу до камери. Дозволь її в налаштуваннях браузера або обери фото.';
      empty.classList.remove('hidden'); return;
    }
  }
  empty.classList.add('hidden');
  video.srcObject = stream;
  try { await video.play(); } catch (e) {}
  track = stream.getVideoTracks()[0];
  const caps = (track.getCapabilities && track.getCapabilities()) || {};
  $('#torchBtn').hidden = !caps.torch;
  try { if (caps.focusMode && caps.focusMode.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
}
function stopCam() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; track = null; torchOn = false; $('#torchBtn').classList.remove('on');
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopCam(); else if (current === 'cam') startCam();
});

function sizeGuide() {
  const g = $('#guide');
  g.style.setProperty('--gh', g.clientHeight + 'px');
}
addEventListener('resize', () => { sizeGuide(); if (current === 'crop') layoutCrop(); if (current === 'result') layoutResult(); });

$('#torchBtn').onclick = async () => {
  if (!track) return;
  torchOn = !torchOn;
  try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch (e) { torchOn = false; }
  $('#torchBtn').classList.toggle('on', torchOn);
};
$('#camRetry').onclick = startCam;
$('#camPick').onclick = () => $('#file').click();
$('#importBtn').onclick = () => $('#file').click();

/* full-resolution still from the camera */
function grabFull() {
  const vw = video.videoWidth, vh = video.videoHeight;
  const s = Math.min(1, SRC_MAX / Math.max(vw, vh));
  const c = mk(Math.round(vw * s), Math.round(vh * s));
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  return { c, s };
}
function flashShot() {
  const fl = $('#flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  buzz(30); beep(2200, 0.05, 0.04);
}

$('#shutter').onclick = () => {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) { $('#file').click(); return; }
  if (autoMode && DET.found && DET.best && !DET.busy) { quickCapture(DET.best); return; }
  const { c, s } = grabFull();

  // where the on-screen guide frame lands on the captured frame (video uses object-fit: cover)
  const r = video.getBoundingClientRect(), g = $('#guide').getBoundingClientRect();
  const k = Math.max(r.width / vw, r.height / vh);
  const ox = (r.width - vw * k) / 2, oy = (r.height - vh * k) / 2;
  const map = (px, py) => [
    clamp((px - r.left - ox) / k * s, 0, c.width),
    clamp((py - r.top - oy) / k * s, 0, c.height)
  ];
  const pts = [map(g.left, g.top), map(g.right, g.top), map(g.right, g.bottom), map(g.left, g.bottom)];

  flashShot();
  res.editId = null;
  openCrop(c, pts);
};

$('#file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const img = await loadImage(f);
    const s = Math.min(1, SRC_MAX / Math.max(img.width, img.height));
    const c = mk(Math.round(img.width * s), Math.round(img.height * s));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    const ix = c.width * 0.04, iy = c.height * 0.04;
    res.editId = null;
    openCrop(c, [[ix, iy], [c.width - ix, iy], [c.width - ix, c.height - iy], [ix, c.height - iy]]);
  } catch (err) { toast('Не вдалося відкрити фото'); }
};
function loadImage(file) {
  if (window.createImageBitmap) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => viaImg(file));
  }
  return viaImg(file);
}
function viaImg(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), i = new Image();
    i.onload = () => { URL.revokeObjectURL(u); res(i); };
    i.onerror = rej; i.src = u;
  });
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ================================================================
   CORNERS
   ================================================================ */
const crop = { src: null, data: null, pts: null, k: 1, ox: 0, oy: 0, drag: -1, grab: [0, 0] };
const stage = $('#cropStage'), svg = $('#cropSvg'), loupe = $('#loupe');

function openCrop(src, pts) {
  crop.src = src; crop.data = null; crop.pts = pts.map(p => p.slice());
  show('crop');
  requestAnimationFrame(layoutCrop);
}

function layoutCrop() {
  if (!crop.src) return;
  const W = stage.clientWidth, H = stage.clientHeight, pad = 26;
  const k = Math.min((W - pad * 2) / crop.src.width, (H - pad * 2) / crop.src.height);
  const dw = crop.src.width * k, dh = crop.src.height * k;
  crop.k = k; crop.ox = (W - dw) / 2; crop.oy = (H - dh) / 2;
  const cv = $('#cropCanvas'), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(dw * dpr); cv.height = Math.round(dh * dpr);
  Object.assign(cv.style, { width: dw + 'px', height: dh + 'px', left: crop.ox + 'px', top: crop.oy + 'px' });
  const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(crop.src, 0, 0, cv.width, cv.height);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  drawQuad();
}
const toScreen = ([x, y]) => [crop.ox + x * crop.k, crop.oy + y * crop.k];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function drawQuad() {
  const W = stage.clientWidth, H = stage.clientHeight;
  const s = crop.pts.map(toScreen);
  const P = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  let grid = '';
  for (const t of [1 / 3, 2 / 3]) {
    grid += `M${P(lerp(s[0], s[1], t))}L${P(lerp(s[3], s[2], t))}`;
    grid += `M${P(lerp(s[0], s[3], t))}L${P(lerp(s[1], s[2], t))}`;
  }
  let h = `<path d="M0 0H${W}V${H}H0Z M${P(s[0])}L${P(s[1])}L${P(s[2])}L${P(s[3])}Z" fill="rgba(0,0,0,.55)" fill-rule="evenodd"/>`;
  h += `<path d="${grid}" stroke="rgba(255,255,255,.35)" stroke-width="1" fill="none"/>`;
  h += `<path d="M${P(s[0])}L${P(s[1])}L${P(s[2])}L${P(s[3])}Z" stroke="#c8ff1a" stroke-width="2.5" fill="none" stroke-linejoin="round"/>`;
  s.forEach((p, i) => {
    const on = i === crop.drag;
    h += `<circle cx="${p[0]}" cy="${p[1]}" r="${on ? 22 : 15}" fill="rgba(200,255,26,${on ? .25 : .18})" stroke="#c8ff1a" stroke-width="2.5"/>`;
    h += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#c8ff1a"/>`;
  });
  svg.innerHTML = h;
}

function stagePos(e) { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
stage.addEventListener('pointerdown', e => {
  if (!crop.src) return;
  const m = stagePos(e), s = crop.pts.map(toScreen);
  let best = -1, bd = 64;
  s.forEach((p, i) => { const d = Math.hypot(p[0] - m[0], p[1] - m[1]); if (d < bd) { bd = d; best = i; } });
  if (best < 0) return;
  crop.drag = best; crop.grab = [s[best][0] - m[0], s[best][1] - m[1]];
  stage.setPointerCapture(e.pointerId);
  buzz(8); dragTo(m);
});
stage.addEventListener('pointermove', e => { if (crop.drag >= 0) dragTo(stagePos(e)); });
const endDrag = () => { if (crop.drag < 0) return; crop.drag = -1; loupe.classList.add('hidden'); drawQuad(); };
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);

function dragTo(m) {
  const sx = m[0] + crop.grab[0], sy = m[1] + crop.grab[1];
  const p = [clamp((sx - crop.ox) / crop.k, 0, crop.src.width), clamp((sy - crop.oy) / crop.k, 0, crop.src.height)];
  crop.pts[crop.drag] = p;
  drawQuad(); drawLoupe(p, sx, sy);
}
function drawLoupe(p, sx, sy) {
  const x = loupe.getContext('2d'), S = loupe.width, zoom = 3;
  const r = (S / 2) / (crop.k * zoom * 2); // loupe canvas is 2x its css size
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  x.imageSmoothingEnabled = true;
  x.drawImage(crop.src, p[0] - r, p[1] - r, r * 2, r * 2, 0, 0, S, S);
  x.strokeStyle = '#c8ff1a'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(S / 2, S / 2 - 28); x.lineTo(S / 2, S / 2 + 28); x.moveTo(S / 2 - 28, S / 2); x.lineTo(S / 2 + 28, S / 2); x.stroke();
  loupe.classList.toggle('right', sx < 160 && sy < 160);
  loupe.classList.remove('hidden');
}

$('#cropBack').onclick = () => show('cam');
$('#cropAll').onclick = () => {
  const w = crop.src.width, h = crop.src.height;
  crop.pts = [[0, 0], [w, 0], [w, h], [0, h]]; drawQuad();
};
$('#cropRotate').onclick = () => {
  const s = crop.src, n = mk(s.height, s.width), x = n.getContext('2d');
  x.translate(n.width, 0); x.rotate(Math.PI / 2); x.drawImage(s, 0, 0);
  const p = crop.pts.map(([px, py]) => [s.height - py, px]);
  crop.pts = [p[3], p[0], p[1], p[2]];
  crop.src = n; crop.data = null; layoutCrop();
};
$('#cropGo').onclick = () => startScan();

/* order 4 points as tl, tr, br, bl whatever way the user dragged them */
function orderPts(pts) {
  const cx = pts.reduce((a, p) => a + p[0], 0) / 4, cy = pts.reduce((a, p) => a + p[1], 0) / 4;
  const s = pts.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let i0 = 0; s.forEach((p, i) => { if (p[0] + p[1] < s[i0][0] + s[i0][1]) i0 = i; });
  return [0, 1, 2, 3].map(i => s[(i0 + i) % 4]);
}

/* ================================================================
   PERSPECTIVE WARP (unit square → quad homography, bilinear sampling)
   ================================================================ */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function outSize(pts) {
  const [p0, p1, p2, p3] = pts;
  let W = Math.max(dist(p0, p1), dist(p3, p2)), H = Math.max(dist(p0, p3), dist(p1, p2));
  const s = Math.min(1, OUT_MAX / Math.max(W, H));
  return [Math.max(16, Math.round(W * s)), Math.max(16, Math.round(H * s))];
}
function homography(pts) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = pts;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g, h;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; g = 0; h = 0;
  } else {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
    a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; c = x0;
    d = y1 - y0 + g * y1; e = y3 - y0 + h * y3; f = y0;
  }
  return { a, b, c, d, e, f, g, h };
}
function warp(src, srcData, pts, W, H) {
  const { a, b, c, d, e, f, g, h } = homography(pts);
  const sw = src.width, sh = src.height, sd = srcData.data;
  const out = new ImageData(W, H), o = out.data;
  let i = 0;
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    for (let x = 0; x < W; x++, i += 4) {
      const u = (x + 0.5) / W;
      const den = g * u + h * v + 1;
      let sx = (a * u + b * v + c) / den - 0.5, sy = (d * u + e * v + f) / den - 0.5;
      if (sx < 0) sx = 0; else if (sx > sw - 1.001) sx = sw - 1.001;
      if (sy < 0) sy = 0; else if (sy > sh - 1.001) sy = sh - 1.001;
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy;
      const p = (iy * sw + ix) * 4, q = p + sw * 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      o[i] = sd[p] * w00 + sd[p + 4] * w10 + sd[q] * w01 + sd[q + 4] * w11;
      o[i + 1] = sd[p + 1] * w00 + sd[p + 5] * w10 + sd[q + 1] * w01 + sd[q + 5] * w11;
      o[i + 2] = sd[p + 2] * w00 + sd[p + 6] * w10 + sd[q + 2] * w01 + sd[q + 6] * w11;
      o[i + 3] = 255;
    }
  }
  const cv = mk(W, H); cv.getContext('2d').putImageData(out, 0, 0);
  return cv;
}

/* ================================================================
   FILTERS
   ================================================================ */
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

function rng(seed = 1234567) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* very smooth light map: progressive halving to a tiny image, then smooth upscale */
function lightMap(c, size) {
  let cur = c, w = c.width, h = c.height;
  while (Math.max(w, h) > size) {
    w = Math.max(1, Math.round(w / 2)); h = Math.max(1, Math.round(h / 2));
    const n = mk(w, h), x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, w, h); cur = n;
  }
  const big = mk(c.width, c.height), bx = ctx2d(big);
  bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high';
  bx.drawImage(cur, 0, 0, c.width, c.height);
  return bx.getImageData(0, 0, c.width, c.height).data;
}

/* evens out shadows / light falloff across the wall */
function flatten(d, map, strength) {
  let sum = 0; const n = d.length;
  for (let i = 0; i < n; i += 16) sum += lum(map[i], map[i + 1], map[i + 2]);
  const mean = sum / (n / 16);
  for (let i = 0; i < n; i += 4) {
    const L = Math.max(10, lum(map[i], map[i + 1], map[i + 2]));
    const f = 1 + strength * (mean / L - 1);
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
  }
}

/* auto levels: stretch shadows/highlights; per channel = auto white balance (softened) */
function levels(d, lo = 0.006, hi = 0.994, chanMix = 0.6) {
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  let n = 0;
  for (let i = 0; i < d.length; i += 8) {
    hist[0][d[i]]++; hist[1][d[i + 1]]++; hist[2][d[i + 2]]++; hist[3][lum(d[i], d[i + 1], d[i + 2]) | 0]++; n++;
  }
  const pct = (H, p) => { let acc = 0, t = n * p; for (let v = 0; v < 256; v++) { acc += H[v]; if (acc >= t) return v; } return 255; };
  const Llo = pct(hist[3], lo), Lhi = pct(hist[3], hi);
  const luts = [0, 1, 2].map(ch => {
    let a = Llo + (pct(hist[ch], lo) - Llo) * chanMix, b = Lhi + (pct(hist[ch], hi) - Lhi) * chanMix;
    if (b - a < 24) { const m = (a + b) / 2; a = m - 12; b = m + 12; }
    const lut = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) lut[v] = (v - a) * 255 / (b - a);
    return lut;
  });
  for (let i = 0; i < d.length; i += 4) { d[i] = luts[0][d[i]]; d[i + 1] = luts[1][d[i + 1]]; d[i + 2] = luts[2][d[i + 2]]; }
}

/* S-curve contrast + gamma through one LUT */
function curve(d, contrast = 1.2, gamma = 1) {
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let x = Math.pow(v / 255, gamma);
    x = x < 0.5 ? 0.5 * Math.pow(2 * x, contrast) : 1 - 0.5 * Math.pow(2 * (1 - x), contrast);
    lut[v] = x * 255;
  }
  for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
}
function saturate(d, s) {
  for (let i = 0; i < d.length; i += 4) {
    const L = lum(d[i], d[i + 1], d[i + 2]);
    d[i] = L + (d[i] - L) * s; d[i + 1] = L + (d[i + 1] - L) * s; d[i + 2] = L + (d[i + 2] - L) * s;
  }
}
function gray(d) { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = lum(d[i], d[i + 1], d[i + 2]); }
function sharpen(d, w, h, amt) {
  const s = new Uint8ClampedArray(d), row = w * 4;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const j = i + c, m = (s[j - 4] + s[j + 4] + s[j - row] + s[j + row]) * 0.25;
        d[j] = s[j] + amt * (s[j] - m);
      }
    }
  }
}
function grain(d, amt, seed) {
  const r = rng(seed);
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
}
/* gentle paper-scan vignette: corners slightly lifted & warmer, like a flatbed lid */
function scanTone(d, w, h) {
  for (let y = 0; y < h; y++) {
    const vy = (y / h - 0.5) * 2;
    for (let x = 0; x < w; x++) {
      const vx = (x / w - 0.5) * 2, v = Math.min(1, (vx * vx + vy * vy) * 0.5), i = (y * w + x) * 4;
      d[i] += v * 6; d[i + 1] += v * 5; d[i + 2] += v * 2;
    }
  }
}

const FILTERS = [
  { id: 'doc', name: 'Документ', run(c, d, w, h) {
      // like a phone document scanner: light evened out, paper/sky blown to white, colours punched
      flatten(d, lightMap(c, 16), 0.5); levels(d, 0.02, 0.93, 0.3); curve(d, 1.3, 0.95); saturate(d, 1.25);
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2], L = lum(r, g, b);
        if (L < 170) continue;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = (mx - mn) / (mx + 1);
        if (sat > 0.3) continue;
        const t = Math.min(1, (L - 170) / 50) * (1 - sat / 0.3);
        d[i] = r + (255 - r) * t; d[i + 1] = g + (255 - g) * t; d[i + 2] = b + (255 - b) * t;
      }
      sharpen(d, w, h, 0.8);
  } },
  { id: 'scan', name: 'Скан', run(c, d, w, h) {
      flatten(d, lightMap(c, 10), 0.55); levels(d); curve(d, 1.18, 0.96); saturate(d, 1.18);
      sharpen(d, w, h, 0.7); scanTone(d, w, h); grain(d, 7, 7);
  } },
  { id: 'juicy', name: 'Соковито', run(c, d, w, h) {
      flatten(d, lightMap(c, 10), 0.4); levels(d, 0.01, 0.99, 0.8); curve(d, 1.4, 0.95); saturate(d, 1.65);
      sharpen(d, w, h, 0.9); grain(d, 5, 3);
  } },
  { id: 'orig', name: 'Оригінал', run() {} },
  { id: 'bw', name: 'Ч/Б', run(c, d, w, h) {
      gray(d); flatten(d, lightMap(c, 12), 0.55); levels(d, 0.01, 0.985, 0); curve(d, 1.5, 1);
      sharpen(d, w, h, 1); grain(d, 10, 11);
  } },
  { id: 'xerox', name: 'Ксерокс', run(c, d, w, h) {
      gray(d); flatten(d, lightMap(c, 32), 1); levels(d, 0.02, 0.9, 0);
      const r = rng(99);
      for (let i = 0; i < d.length; i += 4) {
        let x = d[i] / 255 + (r() - 0.5) * 0.22;
        x = x < 0.42 ? 0 : x > 0.62 ? 1 : (x - 0.42) / 0.2;
        if (r() < 0.0015) x = 0;            // toner specks
        const v = 18 + x * 232;
        d[i] = v; d[i + 1] = v; d[i + 2] = v - x * 6;
      }
  } },
  { id: 'riso', name: 'Різо', run(c, d, w, h) {
      flatten(d, lightMap(c, 12), 0.5); levels(d, 0.01, 0.99, 0.7); curve(d, 1.25);
      const s = new Uint8ClampedArray(d), r = rng(5);
      const off = Math.max(1, Math.round(Math.max(w, h) / 500)) * 4 * (w + 1); // misregistration shift
      const ink1 = [0, 120, 191], ink2 = [255, 72, 176], paper = [244, 239, 226];
      for (let i = 0; i < d.length; i += 4) {
        const j = Math.min(d.length - 4, i + off);
        let a = 1 - s[i] / 255;           // blue ink eats red
        let b = 1 - s[j + 1] / 255;       // pink ink eats green (shifted plate)
        a = clamp(Math.pow(a, 1.1) + (r() - 0.5) * 0.16, 0, 1);
        b = clamp(Math.pow(b, 1.2) + (r() - 0.5) * 0.16, 0, 1);
        for (let k = 0; k < 3; k++) d[i + k] = paper[k] * (1 - a * (1 - ink1[k] / 255)) * (1 - b * (1 - ink2[k] / 255));
      }
  } },
];

function applyFilter(src, id) {
  const f = FILTERS.find(f => f.id === id);
  const c = mk(src.width, src.height), x = ctx2d(c);
  x.drawImage(src, 0, 0);
  if (f.id === 'orig') return c;
  const img = x.getImageData(0, 0, c.width, c.height);
  f.run(src, img.data, c.width, c.height);
  x.putImageData(img, 0, 0);
  return c;
}

/* ================================================================
   RESULT
   ================================================================ */
const res = { warped: null, small: null, filter: localStorage.getItem('skan.filter') || 'doc', editId: null, out: null, busy: false };
const wrap = $('#scanwrap'), outC = $('#out'), rawC = $('#raw');

function layoutResult() {
  const dims = res.dims; if (!dims) return;
  const st = $('#resStage'), W = st.clientWidth - 32, H = st.clientHeight - 32;
  const k = Math.min(W / dims[0], H / dims[1]);
  wrap.style.width = Math.round(dims[0] * k) + 'px';
  wrap.style.height = Math.round(dims[1] * k) + 'px';
  wrap.style.setProperty('--h', Math.round(dims[1] * k) + 'px');
}
function paint(canvas, from) {
  canvas.width = from.width; canvas.height = from.height;
  canvas.getContext('2d').drawImage(from, 0, 0);
}

function sweep(dur) {
  wrap.classList.add('scanning');
  const t0 = performance.now(), ro = $('#readout');
  scanHum(dur / 1000);
  return new Promise(done => {
    const step = t => {
      const p = Math.min(1, (t - t0) / dur), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      wrap.style.setProperty('--p', (e * 100).toFixed(2) + '%');
      ro.textContent = String(Math.round(e * 100)).padStart(3, '0') + '%';
      if (p < 1) requestAnimationFrame(step);
      else { wrap.classList.remove('scanning'); done(); }
    };
    requestAnimationFrame(step);
  });
}

async function startScan() {
  if (res.busy) return;
  res.busy = true;
  const pts = orderPts(crop.pts);
  const [W, H] = outSize(pts);
  res.dims = [W, H]; res.out = null; res.warped = null;
  $('#resTitle').textContent = 'Сканую…';
  $('#resSave').disabled = true;
  show('result');
  // blurred preview of the region while we work
  outC.width = 4; outC.height = 4; outC.getContext('2d').clearRect(0, 0, 4, 4);
  layoutResult();
  wrap.classList.add('busy');
  await frame();
  try {
    if (!crop.data) crop.data = ctx2d(crop.src).getImageData(0, 0, crop.src.width, crop.src.height);
    res.warped = warp(crop.src, crop.data, pts, W, H);
    paint(rawC, res.warped); paint(outC, res.warped);
    await frame();
    const out = applyFilter(res.warped, res.filter);
    res.out = out; paint(outC, out);
    wrap.classList.remove('busy');
    buildChips();
    await sweep(1500);
    beep(1800, 0.07, 0.05); beep(2600, 0.09, 0.04); buzz([15, 40, 15]);
    $('#resTitle').textContent = 'Готово';
  } catch (e) {
    console.error(e); wrap.classList.remove('busy'); toast('Щось зламалось при скануванні');
  }
  $('#resSave').disabled = false;
  res.busy = false;
}

function buildChips() {
  const box = $('#filters'); box.innerHTML = '';
  const w = res.warped, s = 144 / Math.min(w.width, w.height);
  const small = mk(Math.max(1, Math.round(w.width * s)), Math.max(1, Math.round(w.height * s)));
  const x = small.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(w, 0, 0, small.width, small.height);
  for (const f of FILTERS) {
    const b = document.createElement('button');
    b.className = 'chip' + (f.id === res.filter ? ' on' : ''); b.dataset.id = f.id;
    const cv = mk(144, 144), t = applyFilter(small, f.id);
    cv.getContext('2d').drawImage(t, (144 - t.width) / 2, (144 - t.height) / 2);
    b.append(cv); const sp = document.createElement('span'); sp.textContent = f.name; b.append(sp);
    b.onclick = () => pickFilter(f.id);
    box.append(b);
  }
}

async function pickFilter(id) {
  if (res.busy || id === res.filter || !res.warped) return;
  res.busy = true; res.filter = id; localStorage.setItem('skan.filter', id);
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.id === id));
  paint(rawC, res.out);                         // old look stays under the laser
  wrap.style.setProperty('--p', '0%'); wrap.classList.add('scanning');
  await frame();
  res.out = applyFilter(res.warped, id);
  paint(outC, res.out);
  buzz(10);
  await sweep(700);
  res.busy = false;
}

$('#resBack').onclick = () => { if (!res.busy) show('crop'); requestAnimationFrame(layoutCrop); };
$('#resRetake').onclick = () => { if (!res.busy) { res.editId = null; show('cam'); } };
$('#resSave').onclick = async () => {
  if (res.busy || !res.out) return;
  $('#resSave').disabled = true;
  try {
    if (res.editId != null) {
      await updateScan(res.editId, res.out, res.filter, crop.src, orderPts(crop.pts));
      res.editId = null; buzz(20); toast('Оновлено'); renderGallery(); show('gal');
    } else {
      await saveScan(res.out, res.filter, crop.src, orderPts(crop.pts));
      buzz(20); toast(`Збережено · ${scans.length} шт.`);
      show('cam');
    }
  } catch (e) { toast('Не вдалося зберегти'); }
  $('#resSave').disabled = false;
};
$('#resShare').onclick = async () => {
  if (res.busy || !res.out) return;
  const blob = await toBlob(res.out);
  shareOrDownload(blob, fileName(Date.now()));
};

/* ================================================================
   STORAGE (IndexedDB, falls back to memory)
   ================================================================ */
let scans = [];
const DB = {
  p: null,
  open() {
    return this.p || (this.p = new Promise((ok, fail) => {
      const r = indexedDB.open('skan-walls', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('scans', { keyPath: 'id', autoIncrement: true });
      r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
    }));
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((ok, fail) => {
      const t = db.transaction('scans', mode), req = fn(t.objectStore('scans'));
      t.oncomplete = () => ok(req.result); t.onerror = () => fail(t.error);
    });
  }
};
let memId = 1;
async function loadScans() {
  try { scans = await DB.run('readonly', s => s.getAll()); } catch (e) { scans = []; }
  scans.sort((a, b) => a.created - b.created);
  updateGalBtn();
}
async function packScan(canvas, filter, src, pts) {
  const blob = await toBlob(canvas);
  const t = mk(...thumbDims(canvas, 360)); t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
  const item = { created: Date.now(), blob, thumb: t.toDataURL('image/jpeg', 0.75), w: canvas.width, h: canvas.height, filter };
  if (src && pts) { item.src = await toBlob(src, 0.85); item.pts = pts.map(p => [p[0], p[1]]); item.sw = src.width; item.sh = src.height; }
  return item;
}
async function saveScan(canvas, filter, src, pts) {
  const item = await packScan(canvas, filter, src, pts);
  try { item.id = await DB.run('readwrite', s => s.add(item)); } catch (e) { item.id = 'm' + memId++; }
  scans.push(item); updateGalBtn();
  return item;
}
async function updateScan(id, canvas, filter, src, pts) {
  const old = scans.find(s => s.id === id); if (!old) return saveScan(canvas, filter, src, pts);
  const item = await packScan(canvas, filter, src, pts);
  item.id = id; item.created = old.created;
  try { await DB.run('readwrite', s => s.put(item)); } catch (e) {}
  scans[scans.indexOf(old)] = item; updateGalBtn();
}
async function deleteScan(id) {
  try { await DB.run('readwrite', s => s.delete(id)); } catch (e) {}
  scans = scans.filter(s => s.id !== id); updateGalBtn();
}
function thumbDims(c, max) { const s = max / Math.max(c.width, c.height); return [Math.round(c.width * s), Math.round(c.height * s)]; }
const toBlob = (c, q = 0.92) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
const fileName = t => 'skan-' + new Date(t).toISOString().slice(0, 19).replace(/[T:]/g, '-') + '.jpg';
function updateGalBtn() {
  const n = scans.length, b = $('#galCount');
  b.textContent = n; b.classList.toggle('zero', !n);
  const img = $('#galThumb');
  if (n) img.src = scans[n - 1].thumb; else img.removeAttribute('src');
}

async function shareOrDownload(blob, name, type = 'image/jpeg') {
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}

/* ================================================================
   GALLERY + VIEWER
   ================================================================ */
const FNAME = Object.fromEntries(FILTERS.map(f => [f.id, f.name]));
$('#galBtn').onclick = () => { renderGallery(); show('gal'); };
$('#galBack').onclick = () => show('cam');

function renderGallery() {
  const g = $('#grid'); g.innerHTML = '';
  $('#galEmpty').classList.toggle('hidden', scans.length > 0);
  g.classList.toggle('hidden', !scans.length);
  scans.slice().reverse().forEach((s, i) => {
    const b = document.createElement('button'); b.className = 'tile';
    b.innerHTML = `<img src="${s.thumb}" alt=""><span class="tag">${FNAME[s.filter] || ''}</span><span class="num">${String(scans.length - i).padStart(2, '0')}</span>`;
    b.onclick = () => openViewer(s);
    g.append(b);
  });
}

let vItem = null, vUrl = null;
function openViewer(s) {
  vItem = s; if (vUrl) URL.revokeObjectURL(vUrl);
  vUrl = URL.createObjectURL(s.blob);
  $('#vImg').src = vUrl;
  $('#vMeta').textContent = `${new Date(s.created).toLocaleString('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${s.w}×${s.h} · ${FNAME[s.filter] || ''}`;
  $('#vEdit').classList.toggle('hidden', !s.src);
  $('#viewer').classList.remove('hidden');
}
function closeViewer() { $('#viewer').classList.add('hidden'); if (vUrl) URL.revokeObjectURL(vUrl); vUrl = null; vItem = null; }
$('#vClose').onclick = closeViewer;
$('#vEdit').onclick = async () => {
  if (!vItem || !vItem.src) return;
  const it = vItem, img = await loadImage(it.src);
  const c = mk(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0);
  closeViewer();
  res.editId = it.id; res.filter = it.filter || res.filter;
  openCrop(c, it.pts);
};
$('#vShare').onclick = () => vItem && shareOrDownload(vItem.blob, fileName(vItem.created));
$('#vDown').onclick = () => {
  if (!vItem) return;
  const u = URL.createObjectURL(vItem.blob), a = document.createElement('a');
  a.href = u; a.download = fileName(vItem.created); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
};
$('#vDel').onclick = async () => {
  if (!vItem || !confirm('Видалити цей скан?')) return;
  await deleteScan(vItem.id); closeViewer(); renderGallery(); toast('Видалено');
};

/* ---- PDF: every scan is a JPEG page, written by hand (no libraries) ---- */
$('#galPdf').onclick = async () => {
  if (!scans.length) { toast('Нема що пакувати в PDF'); return; }
  toast('Збираю PDF…');
  const pdf = await buildPdf(scans);
  shareOrDownload(pdf, 'skan-' + new Date().toISOString().slice(0, 10) + '.pdf', 'application/pdf');
};
async function buildPdf(items) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let pos = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); pos += b.length; };
  const obj = (n, body) => { offs[n] = pos; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  const N = items.length, kids = items.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put(`<< /Type /Pages /Kids [${kids}] /Count ${N} >>`));
  for (let i = 0; i < N; i++) {
    const it = items[i], jpg = new Uint8Array(await it.blob.arrayBuffer());
    const s = 842 / Math.max(it.w, it.h), pw = +(it.w * s).toFixed(2), ph = +(it.h * s).toFixed(2);
    const pg = 3 + i * 3, im = pg + 1, ct = pg + 2, content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(pg, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`));
    obj(im, () => {
      put(`<< /Type /XObject /Subtype /Image /Width ${it.w} /Height ${it.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
      put(jpg); put('\nendstream');
    });
    obj(ct, () => put(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  }
  const xref = pos, size = 3 + N * 3;
  let x = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let n = 1; n < size; n++) x += String(offs[n]).padStart(10, '0') + ' 00000 n \n';
  put(x + `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/* ================================================================
   LIVE QUAD DETECTION — finds the "document" (wall, sign, building)
   Small frame → Sobel gradients → quad search by hill-climbing on
   edge strength along the 4 sides, warm-started from the last frame.
   ================================================================ */
let autoMode = localStorage.getItem('skan.auto') !== '0';
const DET = {
  W: 160, H: 0, g: null, b: null, gx: null, gy: null, cap: 1,
  best: null, score: 0, found: false, prev: null, stableMs: 0, lastT: 0,
  busy: false, coolUntil: 0, shotQuad: null, shotAt: 0, disp: null, lostAt: 0
};
const detC = mk(2, 2), detX = ctx2d(detC);
const FOUND_AT = 0.36, LOST_AT = 0.28, STABLE_PX = 3.2, HOLD_MS = 1100;

function setAuto(on) {
  autoMode = on; localStorage.setItem('skan.auto', on ? '1' : '0');
  document.body.classList.toggle('auto', on);
  $('#autoBtn').classList.toggle('on', on);
  $('#camHint').textContent = on ? 'Наводь на стіну, вивіску, будинок — зніму сам' : 'Впиши стіну в рамку — кути підженеш потім';
  DET.best = null; DET.found = false; DET.disp = null; DET.stableMs = 0; drawDet(0);
}
$('#autoBtn').onclick = () => setAuto(!autoMode);

/* the part of the video that is actually on screen (object-fit: cover) */
function visibleRect() {
  const vw = video.videoWidth, vh = video.videoHeight, r = video.getBoundingClientRect();
  const k = Math.max(r.width / vw, r.height / vh), w = r.width / k, h = r.height / k;
  return { x: (vw - w) / 2, y: (vh - h) / 2, w, h, r };
}

function grabSmall(src, sx, sy, sw, sh) {
  const W = DET.W, H = Math.max(40, Math.round(W * sh / sw));
  if (detC.width !== W || detC.height !== H) {
    detC.width = W; detC.height = H; DET.H = H;
    DET.g = new Float32Array(W * H); DET.b = new Float32Array(W * H);
    DET.gx = new Float32Array(W * H); DET.gy = new Float32Array(W * H);
  }
  detX.drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
  const d = detX.getImageData(0, 0, W, H).data, g = DET.g, b = DET.b, gx = DET.gx, gy = DET.gy;
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    b[i] = (g[i] * 4 + g[i - 1] + g[i + 1] + g[i - W] + g[i + W]) / 8;
  }
  let sum = 0, n = 0;
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x;
    const X = (b[i - W + 1] + 2 * b[i + 1] + b[i + W + 1]) - (b[i - W - 1] + 2 * b[i - 1] + b[i + W - 1]);
    const Y = (b[i + W - 1] + 2 * b[i + W] + b[i + W + 1]) - (b[i - W - 1] + 2 * b[i - W] + b[i - W + 1]);
    gx[i] = X; gy[i] = Y; sum += Math.abs(X) + Math.abs(Y); n++;
  }
  DET.cap = Math.max(40, (sum / n) * 2.2);
}

function quadScore(q) {
  const W = DET.W, H = DET.H, gx = DET.gx, gy = DET.gy, cap = DET.cap;
  let area = 0;
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) & 3]; area += a[0] * b[1] - b[0] * a[1]; }
  area /= 2;
  const af = area / (W * H);
  if (af < 0.06 || af > 0.92) return 0;
  for (let i = 0; i < 4; i++) {
    const p = q[(i + 3) & 3], c = q[i], n = q[(i + 1) & 3];
    const ax = p[0] - c[0], ay = p[1] - c[1], bx = n[0] - c[0], by = n[1] - c[1];
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la < 10 || lb < 10) return 0;
    if (bx * ay - by * ax <= 0) return 0;                  // must stay convex
    const cos = (ax * bx + ay * by) / (la * lb);
    if (cos > 0.8 || cos < -0.8) return 0;                 // ~37°..143°
  }
  // opposite sides shouldn't be wildly different (no slivers / near-triangles)
  const sl = [0, 1, 2, 3].map(i => dist(q[i], q[(i + 1) & 3]));
  if (Math.min(sl[0], sl[2]) < 0.4 * Math.max(sl[0], sl[2]) || Math.min(sl[1], sl[3]) < 0.4 * Math.max(sl[1], sl[3])) return 0;
  let prod = 1;
  for (let e = 0; e < 4; e++) {
    const p = q[e], n = q[(e + 1) & 3], dx = n[0] - p[0], dy = n[1] - p[1], len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len, K = Math.min(36, Math.max(14, len / 3 | 0));
    let sum = 0, hits = 0;
    for (let k = 0; k < K; k++) {
      const t = 0.04 + 0.92 * (k + 0.5) / K, x = p[0] + dx * t, y = p[1] + dy * t;
      let best = 0;
      for (let o = -1.5; o <= 1.5; o += 1.5) {
        const xi = (x + nx * o + 0.5) | 0, yi = (y + ny * o + 0.5) | 0;
        if (xi < 2 || yi < 2 || xi > W - 3 || yi > H - 3) continue;
        const i = yi * W + xi, v = Math.abs(gx[i] * nx + gy[i] * ny);
        if (v > best) best = v;
      }
      const v = Math.min(1, best / cap);
      sum += v; if (v > 0.35) hits++;
    }
    prod *= (sum / K) * (0.5 + 0.5 * hits / K);
  }
  return Math.pow(prod, 0.25) * Math.sqrt(0.4 + af);
}

function randomQuad() {
  const W = DET.W, H = DET.H, r = Math.random;
  const w = W * (0.3 + r() * 0.6), h = H * (0.18 + r() * 0.6);
  const cx = W * (0.2 + r() * 0.6), cy = H * (0.2 + r() * 0.6), j = () => (r() - 0.5) * W * 0.14;
  return [[cx - w / 2 + j(), cy - h / 2 + j()], [cx + w / 2 + j(), cy - h / 2 + j()],
          [cx + w / 2 + j(), cy + h / 2 + j()], [cx - w / 2 + j(), cy + h / 2 + j()]];
}
function climb(q, iters) {
  let s = quadScore(q), step = 7;
  for (let i = 0; i < iters; i++) {
    const nq = q.map(p => p.slice()), r = Math.random;
    if (r() < 0.5) {                                       // nudge one corner
      const c = (r() * 4) | 0; nq[c][0] += (r() - 0.5) * 2 * step; nq[c][1] += (r() - 0.5) * 2 * step;
    } else {                                               // slide one whole side along its normal
      const e = (r() * 4) | 0, a = nq[e], b = nq[(e + 1) & 3];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, m = (r() - 0.5) * 2 * step;
      a[0] += -dy / l * m; a[1] += dx / l * m; b[0] += -dy / l * m; b[1] += dx / l * m;
    }
    const ns = quadScore(nq);
    if (ns > s) { q = nq; s = ns; }
    if (i % 15 === 14) step = Math.max(1.2, step * 0.7);
  }
  return { q, s };
}


/* strong straight lines (Hough, voting only along each pixel's gradient direction) */
const HT = { nT: 90, acc: null, R: 0 };
function houghLines() {
  const W = DET.W, H = DET.H, gx = DET.gx, gy = DET.gy, thr = DET.cap * 0.4;
  const diag = Math.ceil(Math.hypot(W, H)), R = diag * 2 + 1, nT = HT.nT;
  if (!HT.acc || HT.acc.length !== nT * R) { HT.acc = new Float32Array(nT * R); HT.cos = []; HT.sin = [];
    for (let t = 0; t < nT; t++) { HT.cos[t] = Math.cos(t * Math.PI / nT); HT.sin[t] = Math.sin(t * Math.PI / nT); } }
  const acc = HT.acc; acc.fill(0); HT.R = R;
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    const i = y * W + x, X = gx[i], Y = gy[i], m = Math.abs(X) + Math.abs(Y);
    if (m < thr) continue;
    let a = Math.atan2(Y, X); if (a < 0) a += Math.PI; if (a >= Math.PI) a -= Math.PI;
    const t0 = Math.round(a / Math.PI * nT), w = Math.min(m, DET.cap * 2);
    for (let dt = -2; dt <= 2; dt++) {
      const t = (t0 + dt + nT) % nT, rho = Math.round(x * HT.cos[t] + y * HT.sin[t]) + diag;
      acc[t * R + rho] += w;
    }
  }
  const peaks = [];
  for (let t = 0; t < nT; t++) for (let r = 1; r < R - 1; r++) {
    const v = acc[t * R + r];
    if (v < DET.cap * 12) continue;
    if (v < acc[t * R + r - 1] || v < acc[t * R + r + 1]) continue;
    peaks.push({ t, rho: r - diag, v });
  }
  peaks.sort((a, b) => b.v - a.v);
  const out = [];
  for (const p of peaks) {
    if (out.some(q => { const dt = Math.min(Math.abs(q.t - p.t), nT - Math.abs(q.t - p.t));
      return dt <= 3 && Math.abs(q.rho - p.rho) <= 5 || (dt <= 3 && Math.abs(q.rho + p.rho) <= 5 && (q.t < 4 || q.t > nT - 4)); })) continue;
    out.push(p); if (out.length >= 24) break;
  }
  return out.map(p => ({ c: HT.cos[p.t], s: HT.sin[p.t], rho: p.rho, ang: p.t * 180 / nT }));
}
function crossLines(a, b) {
  const det = a.c * b.s - a.s * b.c;
  if (Math.abs(det) < 1e-6) return null;
  return [(a.rho * b.s - a.s * b.rho) / det, (a.c * b.rho - a.rho * b.c) / det];
}
/* candidate quads from pairs of "horizontal" × pairs of "vertical" lines */
function lineQuads() {
  const L = houghLines(), W = DET.W, H = DET.H;
  const hz = L.filter(l => l.ang > 55 && l.ang < 125).slice(0, 8);
  const vt = L.filter(l => l.ang < 35 || l.ang > 145).slice(0, 8);
  const yAt = l => (l.rho - l.c * W / 2) / l.s, xAt = l => (l.rho - l.s * H / 2) / l.c;
  hz.sort((a, b) => yAt(a) - yAt(b)); vt.sort((a, b) => xAt(a) - xAt(b));
  const found = [];
  for (let i = 0; i < hz.length; i++) for (let j = i + 1; j < hz.length; j++) {
    if (yAt(hz[j]) - yAt(hz[i]) < H * 0.1) continue;
    for (let k = 0; k < vt.length; k++) for (let m = k + 1; m < vt.length; m++) {
      if (xAt(vt[m]) - xAt(vt[k]) < W * 0.12) continue;
      const q = [crossLines(hz[i], vt[k]), crossLines(hz[i], vt[m]), crossLines(hz[j], vt[m]), crossLines(hz[j], vt[k])];
      if (q.some(p => !p || p[0] < -2 || p[1] < -2 || p[0] > W + 2 || p[1] > H + 2)) continue;
      const sc = quadScore(q);
      if (sc > 0) found.push({ q, sc });
    }
  }
  found.sort((a, b) => b.sc - a.sc);
  return found.slice(0, 4).map(f => f.q);
}
/* one detection pass on the current small frame */
function detectStep() {
  let best = null, bs = 0;
  const cands = [];
  if (DET.best) {
    const r = climb(DET.best.map(p => p.slice()), 80); best = r.q; bs = r.s;
    // try growing the current find: often it latched onto a part of something bigger
    const cx = best.reduce((a, p) => a + p[0], 0) / 4, cy = best.reduce((a, p) => a + p[1], 0) / 4;
    for (const z of [1.25, 1.6, 2]) cands.push(best.map(p => [cx + (p[0] - cx) * z, cy + (p[1] - cy) * z]));
  }
  for (const q of lineQuads()) cands.push(q);
  for (let i = 0; i < 12; i++) cands.push(randomQuad());
  for (const c of cands) {
    const r = climb(c, 45);
    if (r.s > bs * (DET.best ? 1.1 : 1)) { best = r.q; bs = r.s; }   // a new target has to clearly win
  }
  const moved = DET.best && best ? Math.max(...best.map((p, i) => dist(p, DET.best[i]))) : 99;
  DET.prev = DET.best; DET.best = best; DET.score = bs;
  if (!DET.found && bs > FOUND_AT) DET.found = true;
  else if (DET.found && bs < LOST_AT) DET.found = false;
  return moved;
}

function detLoop(t) {
  requestAnimationFrame(detLoop);
  if (current !== 'cam' || !autoMode || !video.videoWidth || DET.busy || !$('#clip').classList.contains('hidden')) return;
  if (t - DET.lastT >= 85) {
    const dt = Math.min(250, t - (DET.lastT || t)); DET.lastT = t;
    const v = visibleRect();
    grabSmall(video, v.x, v.y, v.w, v.h);
    const moved = detectStep();
    if (DET.found && moved < STABLE_PX) DET.stableMs += dt; else DET.stableMs = Math.max(0, DET.stableMs - dt * 2);
    maybeAutoShoot(t);
  }
  drawDet(t);
}

function maybeAutoShoot(t) {
  const ready = DET.found && DET.stableMs >= HOLD_MS && t > DET.coolUntil;
  let fresh = true;
  if (DET.shotQuad && DET.best && t - DET.shotAt < 6000)
    fresh = Math.max(...DET.best.map((p, i) => dist(p, DET.shotQuad[i]))) > 14;  // don't re-shoot the same thing
  const prog = DET.found && fresh && t > DET.coolUntil ? Math.min(1, DET.stableMs / HOLD_MS) : 0;
  $('#shutter').style.setProperty('--prog', prog.toFixed(3));
  if (ready && fresh) quickCapture(DET.best);
}

/* small-frame coords → screen coords */
function toScreenDet(q) {
  const r = video.getBoundingClientRect(), kx = r.width / DET.W, ky = r.height / DET.H;
  return q.map(p => [r.left + p[0] * kx, r.top + p[1] * ky]);
}
function drawDet() {
  const el = $('#detSvg'), lab = $('#detLabel');
  el.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`);
  if (!DET.found || !DET.best) {
    if (DET.disp) DET.disp = null;
    el.innerHTML = ''; lab.textContent = 'Шукаю документ…'; lab.classList.remove('lock'); return;
  }
  const target = toScreenDet(DET.best);
  DET.disp = DET.disp ? DET.disp.map((p, i) => lerp(p, target[i], 0.45)) : target;
  const P = DET.disp.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const lock = DET.stableMs > HOLD_MS * 0.4;
  el.innerHTML = `<polygon points="${P}" fill="rgba(200,255,26,${lock ? .26 : .16})" stroke="#c8ff1a" stroke-width="${lock ? 4 : 3}" stroke-linejoin="round"/>`
    + DET.disp.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="6" fill="#c8ff1a"/>`).join('');
  lab.textContent = lock ? 'Тримай рівно…' : 'Бачу!';
  lab.classList.toggle('lock', lock);
}

/* auto / quick capture: shoot → flatten → filter → fly into the pile */
async function quickCapture(qSmall) {
  if (DET.busy) return;
  DET.busy = true;
  const t0 = performance.now();
  const v = visibleRect(), { c, s } = grabFull();
  const pts = orderPts(qSmall.map(p => [
    clamp((v.x + p[0] * v.w / DET.W) * s, 0, c.width),
    clamp((v.y + p[1] * v.h / DET.H) * s, 0, c.height)
  ]));
  const scr = toScreenDet(qSmall);
  flashShot();
  $('#detLabel').textContent = 'Є!';
  $('#shutter').style.setProperty('--prog', 0);
  await frame();
  try {
    const data = ctx2d(c).getImageData(0, 0, c.width, c.height);
    const [W, H] = outSize(pts);
    const out = applyFilter(warp(c, data, pts, W, H), res.filter);
    await flyToGallery(out, scr);
    await saveScan(out, res.filter, c, pts);
    beep(1800, 0.06, 0.04);
  } catch (e) { console.error(e); toast('Не вийшло зняти'); }
  DET.shotQuad = qSmall.map(p => p.slice()); DET.shotAt = performance.now();
  DET.coolUntil = DET.shotAt + 900; DET.stableMs = 0; DET.busy = false;
  void t0;
}

function flyToGallery(canvas, quad) {
  const xs = quad.map(p => p[0]), ys = quad.map(p => p[1]);
  const bx = Math.min(...xs), by = Math.min(...ys), bw = Math.max(...xs) - bx, bh = Math.max(...ys) - by;
  const k = Math.min(bw / canvas.width, bh / canvas.height, 1e9);
  const w = canvas.width * k, h = canvas.height * k, x = bx + (bw - w) / 2, y = by + (bh - h) / 2;
  const t = mk(...thumbDims(canvas, 600)); t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
  const img = new Image(); img.className = 'fly'; img.src = t.toDataURL('image/jpeg', 0.8);
  Object.assign(img.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  document.body.append(img);
  const g = $('#galBtn').getBoundingClientRect(), sc = g.width / Math.max(w, h);
  const a = img.animate([
    { transform: 'scale(.92)', opacity: 0 },
    { transform: 'scale(1)', opacity: 1, offset: 0.18 },
    { transform: 'scale(1)', opacity: 1, offset: 0.55 },
    { transform: `translate(${g.left - x}px, ${g.top - y}px) scale(${sc})`, opacity: 0.7 }
  ], { duration: 1050, easing: 'cubic-bezier(.5,0,.25,1)', fill: 'forwards' });
  return new Promise(r => { a.onfinish = () => { img.remove(); r(); }; setTimeout(r, 400); });
}

/* ================================================================
   CLIP — "wait til the end": every scan replayed (find → snap → flat)
   then a rapid-fire finale, recorded to a video file
   ================================================================ */
const clip = { running: false, blob: null, ext: 'mp4', stop: false };
$('#galClip').onclick = () => { if (!scans.length) { toast('Спершу відскануй щось'); return; } makeClip(); };
$('#clipClose').onclick = () => { clip.stop = true; $('#clip').classList.add('hidden'); };
$('#clipAgain').onclick = () => { if (!clip.running) makeClip(); };
$('#clipShare').onclick = () => { if (clip.blob) shareOrDownload(clip.blob, 'skan-clip.' + clip.ext, clip.blob.type); };

function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const m of ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'])
    if (MediaRecorder.isTypeSupported(m)) return m;
  return null;
}
const ease = p => 1 - Math.pow(1 - p, 3);

async function makeClip() {
  clip.running = true; clip.stop = false; clip.blob = null;
  $('#clip').classList.remove('hidden'); $('#clipShare').disabled = true; $('#clipShare').textContent = 'Зберегти відео';
  const cv = $('#clipCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const items = [];
  for (const s of scans) {
    try {
      items.push({ img: await loadImage(s.blob), src: s.src ? await loadImage(s.src) : null, pts: s.pts });
    } catch (e) {}
  }
  if (!items.length) { clip.running = false; return; }
  // timeline
  const segs = []; let T = 0;
  const add = (d, fn) => { segs.push({ t0: T, t1: T + d, fn }); T += d; };
  items.forEach((it, i) => {
    if (it.src) add(0.9, p => drawFind(x, W, H, it, p, i));
    add(0.9, p => drawFlat(x, W, H, it, p, true));
  });
  const fin = items.length > 12 ? 0.14 : 0.22;
  for (const it of items) add(fin, p => drawFlat(x, W, H, it, p, false));
  add(1.0, p => drawFlat(x, W, H, items[items.length - 1], 1, false, p));

  const mime = pickMime();
  let rec = null, chunks = [];
  if (mime && cv.captureStream) {
    try {
      rec = new MediaRecorder(cv.captureStream(30), { mimeType: mime, videoBitsPerSecond: 8e6 });
      rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.start(250);
      clip.ext = mime.includes('mp4') ? 'mp4' : 'webm';
    } catch (e) { rec = null; }
  }
  const t0 = performance.now();
  await new Promise(done => {
    const step = now => {
      const t = (now - t0) / 1000;
      if (clip.stop || t >= T) { done(); return; }
      const s = segs.find(s => t < s.t1) || segs[segs.length - 1];
      s.fn(Math.min(1, (t - s.t0) / (s.t1 - s.t0)));
      $('#clipProg').style.width = (t / T * 100).toFixed(1) + '%';
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  $('#clipProg').style.width = '100%';
  if (rec) {
    await new Promise(r => { rec.onstop = r; rec.stop(); });
    if (!clip.stop) {
      clip.blob = new Blob(chunks, { type: mime.split(';')[0] });
      $('#clipShare').disabled = false;
    }
  } else if (!clip.stop) {
    $('#clipShare').textContent = 'Відео тут не пишеться';
  }
  clip.running = false;
}

function coverFit(img, W, H) {
  const k = Math.max(W / img.width, H / img.height);
  return { k, ox: (W - img.width * k) / 2, oy: (H - img.height * k) / 2 };
}
function brand(x, W, H) {
  x.save(); x.font = '900 30px Unbounded, sans-serif'; x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
  x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 12;
  x.fillText('СКАН', 34, H - 46);
  const w = x.measureText('СКАН').width;
  x.font = '600 18px Unbounded, sans-serif'; x.fillStyle = '#c8ff1a'; x.fillText('/стіни', 34 + w + 6, H - 46);
  x.restore();
}
/* phase 1: camera view, the frame hunts and locks onto the target */
function drawFind(x, W, H, it, p, seed) {
  const f = coverFit(it.src, W, H);
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const z = 1 + 0.04 * p;   // slow push-in like a hand-held phone
  x.save(); x.translate(W / 2, H / 2); x.scale(z, z); x.translate(-W / 2, -H / 2);
  x.drawImage(it.src, f.ox, f.oy, it.src.width * f.k, it.src.height * f.k);
  const r = rng(seed * 97 + 13), lockAt = 0.55, hunt = Math.max(0, 1 - p / lockAt);
  const q = it.pts.map(pt => [f.ox + pt[0] * f.k + (r() - 0.5) * 120 * hunt * Math.sin(p * 31 + r() * 6),
                              f.oy + pt[1] * f.k + (r() - 0.5) * 120 * hunt * Math.cos(p * 27 + r() * 6)]);
  const locked = p >= lockAt;
  x.beginPath(); q.forEach((pt, i) => i ? x.lineTo(...pt) : x.moveTo(...pt)); x.closePath();
  x.fillStyle = `rgba(200,255,26,${locked ? .28 : .16})`; x.fill();
  x.lineWidth = locked ? 6 : 4; x.strokeStyle = '#c8ff1a'; x.lineJoin = 'round'; x.stroke();
  x.fillStyle = '#c8ff1a'; q.forEach(pt => { x.beginPath(); x.arc(pt[0], pt[1], 9, 0, 7); x.fill(); });
  x.restore();
  // label
  const txt = locked ? 'Тримай рівно…' : 'Шукаю документ…';
  x.font = '800 24px Manrope, sans-serif'; const tw = x.measureText(txt).width;
  x.fillStyle = locked ? '#c8ff1a' : 'rgba(0,0,0,.65)';
  roundRect(x, W / 2 - tw / 2 - 18, 70, tw + 36, 46, 14); x.fill();
  x.fillStyle = locked ? '#000' : '#fff'; x.textBaseline = 'middle'; x.fillText(txt, W / 2 - tw / 2, 94);
  if (p > 0.9) { x.fillStyle = `rgba(255,255,255,${(p - 0.9) / 0.1})`; x.fillRect(0, 0, W, H); }
  brand(x, W, H);
}
/* phase 2: the flattened scan on black; with laser reveal or as a quick cut */
function drawFlat(x, W, H, it, p, laser, fade = 0) {
  const img = it.img, k0 = Math.min(W * 0.92 / img.width, H * 0.78 / img.height);
  const sc = laser ? 1 + 0.06 * (1 - ease(Math.min(1, p * 1.6))) : 1 + 0.03 * (1 - ease(p));
  const w = img.width * k0 * sc, h = img.height * k0 * sc, ox = (W - w) / 2, oy = (H - h) / 2;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  if (laser) {
    const lp = ease(Math.min(1, p / 0.7)), ly = oy + h * lp;
    x.globalAlpha = 0.28; x.drawImage(img, ox, oy, w, h); x.globalAlpha = 1;
    x.save(); x.beginPath(); x.rect(ox, oy, w, ly - oy); x.clip(); x.drawImage(img, ox, oy, w, h); x.restore();
    if (lp < 1) {
      const g = x.createLinearGradient(0, ly - 90, 0, ly);
      g.addColorStop(0, 'rgba(200,255,26,0)'); g.addColorStop(1, 'rgba(200,255,26,.35)');
      x.fillStyle = g; x.fillRect(ox, ly - 90, w, 90);
      x.save(); x.shadowColor = '#c8ff1a'; x.shadowBlur = 30; x.fillStyle = '#fff'; x.fillRect(ox - 10, ly - 2, w + 20, 4); x.restore();
    }
    if (p < 0.12) { x.fillStyle = `rgba(255,255,255,${1 - p / 0.12})`; x.fillRect(0, 0, W, H); }
  } else {
    x.drawImage(img, ox, oy, w, h);
  }
  if (fade) { x.fillStyle = `rgba(0,0,0,${Math.max(0, fade - 0.6) / 0.4})`; x.fillRect(0, 0, W, H); }
  brand(x, W, H);
}
function roundRect(x, X, Y, w, h, r) {
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
}

/* ---------------- boot ---------------- */
setAuto(autoMode);
requestAnimationFrame(detLoop);
loadScans();
show('cam');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
