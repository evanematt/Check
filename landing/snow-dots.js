// Snow as a coloured halftone: round dots on a regular grid whose size follows the brightness —
// highlights become big overlapping circles, shadows shrink to pin-pricks (like the referenced
// dotted lettering). Each cell has a dark base in the snow's own colour, so the layer is opaque. The front drifts
// are fully opaque (no see-through onto the robot / book behind them). Dots near the cursor
// are pushed aside and spring back.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RADIUS = 70;      // px around the cursor that the dots react to
  const PUSH = 9;         // max displacement, px

  const layers = [];
  const mouse = { x: -1e4, y: -1e4, on: false };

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
    new ResizeObserver(build).observe(img);
  }

  function layout(L) {
    const r = L.img.getBoundingClientRect();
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
    L.base = new Array(n); L.lite = new Array(n); L.rad = new Float32Array(n);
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
    }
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
    for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) {
      const i = y * cols + x;
      if (!L.base[i]) continue;
      ctx.fillStyle = L.base[i];
      ctx.fillRect(x * cell, y * cell, cell, cell);       // solid base: nothing behind shows through
    }
    const xa = Math.max(0, c0 - 1), xb = Math.min(cols - 1, c1 + 1), ya = Math.max(0, r0 - 1), yb = Math.min(rows - 1, r1 + 1);
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const i = y * cols + x;
      if (!L.base[i]) continue;
      const rr = L.rad[i] * cell;
      if (rr < 0.45) continue;
      const o = L.off.get(i);
      ctx.fillStyle = L.lite[i];
      ctx.beginPath();
      ctx.arc((x + 0.5) * cell + (o ? o.x : 0), (y + 0.5) * cell + (o ? o.y : 0), rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function step() {
    for (const L of layers) {
      if (!L.base) continue;
      const r = L.canvas.getBoundingClientRect();
      const mx = mouse.x - r.left, my = mouse.y - r.top, cell = L.cell;
      let c0 = Infinity, r0 = Infinity, c1 = -1, r1 = -1;
      const mark = (x, y) => { if (x < c0) c0 = x; if (x > c1) c1 = x; if (y < r0) r0 = y; if (y > r1) r1 = y; };
      // targets for dots around the cursor
      const near = new Set();
      if (mouse.on && mx > -RADIUS && my > -RADIUS && mx < L.w + RADIUS && my < L.h + RADIUS) {
        const ca = Math.max(0, Math.floor((mx - RADIUS) / cell)), cb = Math.min(L.cols - 1, Math.floor((mx + RADIUS) / cell));
        const ra = Math.max(0, Math.floor((my - RADIUS) / cell)), rb = Math.min(L.rows - 1, Math.floor((my + RADIUS) / cell));
        for (let y = ra; y <= rb; y++) for (let x = ca; x <= cb; x++) {
          const i = y * L.cols + x;
          if (!L.base[i]) continue;
          const dx = x * cell + cell / 2 - mx, dy = y * cell + cell / 2 - my, dist = Math.hypot(dx, dy);
          if (dist >= RADIUS) continue;
          const k = Math.pow(1 - dist / RADIUS, 2) * PUSH / (dist || 1);
          let o = L.off.get(i);
          if (!o) { o = { x: 0, y: 0, tx: 0, ty: 0 }; L.off.set(i, o); }
          o.tx = dx * k; o.ty = dy * k;
          near.add(i);
        }
      }
      for (const [i, o] of L.off) {
        if (!near.has(i)) { o.tx = 0; o.ty = 0; }
        o.x += (o.tx - o.x) * 0.25; o.y += (o.ty - o.y) * 0.25;
        const x = i % L.cols, y = (i / L.cols) | 0;
        mark(x, y);
        if (!near.has(i) && Math.abs(o.x) < 0.1 && Math.abs(o.y) < 0.1) L.off.delete(i);
      }
      if (c1 >= 0) {
        const m = Math.ceil(PUSH / cell) + 1;
        drawRegion(L, Math.max(0, c0 - m), Math.max(0, r0 - m), Math.min(L.cols - 1, c1 + m), Math.min(L.rows - 1, r1 + m), false);
      }
    }
    requestAnimationFrame(step);
  }

  document.querySelectorAll('img.dunes, img.drift-left, img.drift-right').forEach(setup);
  if (reduce) return;
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.on = false; });
  requestAnimationFrame(step);
})();
