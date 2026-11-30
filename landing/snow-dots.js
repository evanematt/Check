// Pointer position in the same space as getBoundingClientRect(): clientX/Y. (Don't use offsetX —
// under CSS zoom it is measured in a different scale than offsetWidth.) Kept as a helper so every
// script reads the pointer the same way.
window.pointerXY = window.pointerXY || ((e) => [e.clientX, e.clientY]);

// Snow as a coloured halftone: round dots on a regular grid whose size follows the brightness —
// highlights become big overlapping circles, shadows shrink to pin-pricks (like the referenced
// dotted lettering). Each cell has a dark base in the snow's own colour, so the layer is opaque. The front drifts
// are fully opaque (no see-through onto the robot / book behind them). Dots near the cursor
// are pushed aside and spring back.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RADIUS = 210;     // px around the cursor: the magnifying-glass lens
  const ZOOM = 0.9;       // how much bigger the dots get at the lens centre (+90%)
  const PUSH = 12;        // max displacement while the cursor moves, px

  const layers = [];
  const mouse = { x: -1e4, y: -1e4, on: false, energy: 0 };   // energy: 1 while moving, fades when the cursor stops
  const spray = [];   // free snow flakes kicked up by a hop

  function setup(img) {
    const canvas = document.createElement('canvas');
    canvas.className = img.className + ' snow-dots';
    canvas.setAttribute('aria-hidden', 'true');
    img.after(canvas);
    img.classList.add('snow-src');   // hidden; it stays in the DOM because other scripts measure it
    const L = { img, canvas, ctx: canvas.getContext('2d'), cols: 0, rows: 0, cell: 7, dpr: 1, base: null, lite: null, rad: null, off: new Map() };
    layers.push(L);
    const build = () => layout(L);
    if (img.complete && img.naturalWidth) build(); else img.addEventListener('load', build, { once: true });
    // the canvas measures itself (its own CSS layout size), so the drawing always matches what is displayed
    new ResizeObserver(build).observe(canvas);
  }

  function layout(L) {
    // layout size in CSS px (not getBoundingClientRect: hosts that scale the page make that disagree)
    const r = { width: L.canvas.clientWidth, height: L.canvas.clientHeight };
    if (!r.width || !r.height || !L.img.naturalWidth) return;
    L.cell = innerWidth < 700 ? 5 : 7;
    L.dpr = Math.min(devicePixelRatio || 1, 2);
    L.w = r.width; L.h = r.height;
    L.cols = Math.ceil(r.width / L.cell); L.rows = Math.ceil(r.height / L.cell);
    L.canvas.width = Math.round(r.width * L.dpr); L.canvas.height = Math.round(r.height * L.dpr);

    // one averaged colour sample per cell
    const s = document.createElement('canvas');
    s.width = L.cols; s.height = L.rows;
    const sx = s.getContext('2d', { willReadFrequently: true });
    sx.imageSmoothingQuality = 'high';
    sx.drawImage(L.img, 0, 0, L.cols, L.rows);
    const d = sx.getImageData(0, 0, L.cols, L.rows).data;
    const n = L.cols * L.rows;
    L.base = new Array(n); L.lite = new Array(n); L.rad = new Float32Array(n); L.edge = new Uint8Array(n);
    // spread the layer's own brightness range over the full dot-size range
    const lums = [];
    for (let i = 0; i < n; i++) if (d[i * 4 + 3] >= 128) lums.push((0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255);
    lums.sort((a, b) => a - b);
    const lo = lums[Math.floor(lums.length * 0.04)] ?? 0, hi = lums[Math.floor(lums.length * 0.97)] ?? 1;
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      if (d[p + 3] < 128) { L.base[i] = null; continue; }
      const r0 = d[p], g0 = d[p + 1], b0 = d[p + 2];
      const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
      const t = Math.min(1, Math.max(0, (lum - lo) / Math.max(0.05, hi - lo)));
      L.base[i] = `rgb(${r0 * 0.3 | 0},${g0 * 0.34 | 0},${Math.min(255, b0 * 0.5 + 12) | 0})`;
      L.lite[i] = `rgb(${Math.min(255, r0 * 1.08 + 10) | 0},${Math.min(255, g0 * 1.08 + 10) | 0},${Math.min(255, b0 * 1.05 + 12) | 0})`;
      // radius in cell units: 0.07 (pin-prick) … 0.74 (overlapping circles)
      L.rad[i] = 0.07 + 0.67 * Math.pow(t, 1.3);
      L.edge[i] = d[p + 3] < 200 ? 1 : 0;
    }
    // dark base = the snow image itself, darkened: follows the image's own smooth edge (no stair-step pixels)
    L.baseCanvas = document.createElement('canvas');
    L.baseCanvas.width = L.canvas.width; L.baseCanvas.height = L.canvas.height;
    const bc = L.baseCanvas.getContext('2d');
    bc.filter = 'brightness(0.36) saturate(1.25)';
    bc.drawImage(L.img, 0, 0, L.baseCanvas.width, L.baseCanvas.height);
    L.off.clear();
    drawRegion(L, 0, 0, L.cols - 1, L.rows - 1, true);
  }

  // redraw the cells [c0..c1]×[r0..r1] (clipped to that rectangle); circles from neighbouring
  // cells that overlap into it are drawn too. Displaced dots are drawn at their offset.
  function drawRegion(L, c0, r0, c1, r1, full) {
    const { ctx, cell, cols, rows } = L;
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    ctx.save();
    if (!full) {
      ctx.beginPath();
      ctx.rect(c0 * cell, r0 * cell, (c1 - c0 + 1) * cell, (r1 - r0 + 1) * cell);
      ctx.clip();
    }
    ctx.clearRect(c0 * cell, r0 * cell, (c1 - c0 + 1) * cell, (r1 - r0 + 1) * cell);
    ctx.drawImage(L.baseCanvas, 0, 0, L.w, L.h);          // solid base: nothing behind shows through
    const xa = Math.max(0, c0 - 1), xb = Math.min(cols - 1, c1 + 1), ya = Math.max(0, r0 - 1), yb = Math.min(rows - 1, r1 + 1);
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const i = y * cols + x;
      if (!L.base[i] || L.edge[i]) continue;
      const o = L.off.get(i);
      const rr = L.rad[i] * cell * (o ? 1 + o.s : 1);
      if (rr < 0.45) continue;
      ctx.fillStyle = L.lite[i];
      ctx.beginPath();
      ctx.arc((x + 0.5) * cell + (o ? o.x : 0), (y + 0.5) * cell + (o ? o.y : 0), rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // physics: every displaced dot is a damped spring pulled toward its target (the cursor push, or 0)
  function step() {
    mouse.energy *= 0.93;
    for (const L of layers) {
      if (!L.base) continue;
      const r = L.canvas.getBoundingClientRect();
      // cursor (screen space) → this canvas's own CSS px, whatever scaling sits in between
      const mx = (mouse.x - r.left) * (L.w / r.width), my = (mouse.y - r.top) * (L.h / r.height), cell = L.cell;
      let c0 = Infinity, r0 = Infinity, c1 = -1, r1 = -1;
      const mark = (x, y) => { if (x < c0) c0 = x; if (x > c1) c1 = x; if (y < r0) r0 = y; if (y > r1) r1 = y; };
      const near = new Set();
      // magnifying glass: inside the lens dots are pushed outward along a smooth bulge and grow,
      // like looking at the snow through a loupe. Moving the cursor adds a little extra push.
      const cx = Math.floor(mx / cell), cy = Math.floor(my / cell);
      const onSnow = cx >= 0 && cy >= 0 && cx < L.cols && cy < L.rows && !!L.base[cy * L.cols + cx];
      if (mouse.on && onSnow) {
        const ca = Math.max(0, Math.floor((mx - RADIUS) / cell)), cb = Math.min(L.cols - 1, Math.floor((mx + RADIUS) / cell));
        const ra = Math.max(0, Math.floor((my - RADIUS) / cell)), rb = Math.min(L.rows - 1, Math.floor((my + RADIUS) / cell));
        for (let y = ra; y <= rb; y++) for (let x = ca; x <= cb; x++) {
          const i = y * L.cols + x;
          if (!L.base[i]) continue;
          const dx = x * cell + cell / 2 - mx, dy = y * cell + cell / 2 - my, dist = Math.hypot(dx, dy);
          if (dist >= RADIUS) continue;
          const u = dist / RADIUS, w = (1 - u * u) * (1 - u * u);          // smooth bell, 1 at centre → 0 at rim
          const bulge = u * (1 - u) * 0.55 + PUSH * mouse.energy / RADIUS * (1 - u);
          let o = L.off.get(i);
          if (!o) { o = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, s: 0, ts: 0 }; L.off.set(i, o); }
          o.tx = dist ? dx / dist * bulge * RADIUS * 0.45 : 0; o.ty = dist ? dy / dist * bulge * RADIUS * 0.45 : 0;
          o.ts = ZOOM * w;
          near.add(i);
        }
      }
      for (const [i, o] of L.off) {
        if (!near.has(i)) { o.tx = 0; o.ty = 0; o.ts = 0; }
        o.s = (o.s || 0) + ((o.ts || 0) - (o.s || 0)) * 0.2;
        o.vx = (o.vx + (o.tx - o.x) * 0.14) * 0.8;
        o.vy = (o.vy + (o.ty - o.y) * 0.14) * 0.8;
        o.x += o.vx; o.y += o.vy;
        const x = i % L.cols, y = (i / L.cols) | 0;
        mark(x, y);
        if (!near.has(i) && Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.vx) + Math.abs(o.vy) + Math.abs(o.s) < 0.15) L.off.delete(i);
      }
      if (c1 >= 0) {
        let maxOff = PUSH + cell * (1 + ZOOM);
        for (const o of L.off.values()) maxOff = Math.max(maxOff, Math.abs(o.x), Math.abs(o.y));
        const m = Math.ceil(maxOff / cell) + 1;
        drawRegion(L, Math.max(0, c0 - m), Math.max(0, r0 - m), Math.min(L.cols - 1, c1 + m), Math.min(L.rows - 1, r1 + m), false);
      }
    }
    drawSpray();
    requestAnimationFrame(step);
  }

  /* ───────── hop burst: snow swept aside where an object flies out ───────── */
  const sprayCanvas = document.querySelector('.snow-spray');
  const sctx = sprayCanvas ? sprayCanvas.getContext('2d') : null;
  let sprayDpr = 1;
  function fitSpray() {
    if (!sprayCanvas) return;
    sprayDpr = Math.min(devicePixelRatio || 1, 2);
    sprayCanvas.width = Math.round(sprayCanvas.clientWidth * sprayDpr);
    sprayCanvas.height = Math.round(sprayCanvas.clientHeight * sprayDpr);
  }
  function drawSpray() {
    if (!sctx) return;
    sctx.setTransform(sprayDpr, 0, 0, sprayDpr, 0, 0);
    sctx.clearRect(0, 0, sprayCanvas.clientWidth, sprayCanvas.clientHeight);
    const cr = sprayCanvas.getBoundingClientRect();
    for (let k = spray.length - 1; k >= 0; k--) {
      const f = spray[k];
      f.vy += 0.35; f.vx *= 0.985; f.x += f.vx; f.y += f.vy; f.life -= 1;
      if (f.life <= 0) { spray.splice(k, 1); continue; }
      sctx.globalAlpha = Math.min(1, f.life / 25);
      sctx.fillStyle = f.c;
      const kx = sprayCanvas.clientWidth / cr.width, ky = sprayCanvas.clientHeight / cr.height;
      sctx.beginPath(); sctx.arc((f.x - cr.left) * kx, (f.y - cr.top) * ky, f.r, 0, Math.PI * 2); sctx.fill();
    }
    sctx.globalAlpha = 1;
  }

  // x, y in client px; width = how wide the object is where it leaves the snow
  window.snowBurst = (x, y, width = 160, strength = 1) => {
    if (reduce) return;
    const R = Math.max(90, width * 0.75);
    for (const L of layers) {
      if (!L.base) continue;
      const r = L.canvas.getBoundingClientRect(), cell = L.cell;
      const lx = (x - r.left) * (L.w / r.width), ly = (y - r.top) * (L.h / r.height);
      if (lx < -R || ly < -R || lx > L.w + R || ly > L.h + R) continue;
      const ca = Math.max(0, Math.floor((lx - R) / cell)), cb = Math.min(L.cols - 1, Math.floor((lx + R) / cell));
      const ra = Math.max(0, Math.floor((ly - R * 0.6) / cell)), rb = Math.min(L.rows - 1, Math.floor((ly + R * 0.6) / cell));
      for (let yy = ra; yy <= rb; yy++) for (let xx = ca; xx <= cb; xx++) {
        const i = yy * L.cols + xx;
        if (!L.base[i]) continue;
        const dx = xx * cell + cell / 2 - lx, dy = (yy * cell + cell / 2 - ly) / 0.6, dist = Math.hypot(dx, dy);
        if (dist >= R) continue;
        const f = Math.pow(1 - dist / R, 1.5) * 14 * strength / (dist || 1);
        let o = L.off.get(i);
        if (!o) { o = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, s: 0, ts: 0 }; L.off.set(i, o); }
        o.vx += dx * f * (0.8 + Math.random() * 0.4);
        o.vy += dy * 0.6 * f * (0.8 + Math.random() * 0.4) - 3 * strength * (1 - dist / R);
      }
    }
    // a spray of flakes thrown up and outwards
    const n = Math.round(46 * strength);
    for (let k = 0; k < n; k++) {
      const side = Math.random() < 0.5 ? -1 : 1, sx = x + side * Math.random() * width * 0.5;
      spray.push({
        x: sx, y: y + (Math.random() - 0.5) * 10,
        vx: side * (1 + Math.random() * 4.5), vy: -(4 + Math.random() * 7) * strength,
        r: 1.2 + Math.random() * 3, life: 40 + Math.random() * 35,
        c: Math.random() < 0.7 ? '#eef2ff' : '#c9d4ff',
      });
    }
  };

  document.querySelectorAll('img.dunes, img.drift-left, img.drift-right').forEach(setup);
  if (sprayCanvas) { fitSpray(); new ResizeObserver(fitSpray).observe(sprayCanvas); }
  if (reduce) return;
  addEventListener('pointermove', (e) => { [mouse.x, mouse.y] = window.pointerXY(e); mouse.on = true; mouse.energy = 1; }, { passive: true });
  // leaving the window (or switching away) lets the snow settle instead of leaving a hole behind
  const off = () => { mouse.on = false; };
  document.documentElement.addEventListener('pointerleave', off);
  addEventListener('mouseout', (e) => { if (!e.relatedTarget) off(); });
  addEventListener('blur', off);
  requestAnimationFrame(step);
})();
