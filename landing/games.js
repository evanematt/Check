// Mini-games in the «Розмальовка» section: colour a page with marker scribble (Сенс style)
// and share it as an Instagram story, and draw one continuous line out of a maze.
(() => {
  /* ───────── 1. Colouring: flood-fill a region with a marker scribble in the chosen colour ───────── */
  (() => {
    const cv = document.getElementById('colorCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const line = new Image();
    let W = 0, H = 0, wall = null, paint = null, color = [59, 72, 196];

    function render() {
      const img = ctx.createImageData(W, H), d = img.data;
      for (let i = 0; i < W * H; i++) {
        const p = i * 4;
        let rr = 255, gg = 253, bb = 248;               // paper
        if (paint[p + 3]) { const al = paint[p + 3] / 255; rr += (paint[p] - rr) * al; gg += (paint[p + 1] - gg) * al; bb += (paint[p + 2] - bb) * al; }
        if (wall[i]) { rr = gg = bb = 40; }
        d[p] = rr; d[p + 1] = gg; d[p + 2] = bb; d[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }

    // Marker scribble like the Сенс Christmas card: one dense zig-zag of coloured strokes per region,
    // at a random angle, with white paper showing between the strokes. Re-filling a region replaces its colour.
    const scratch = document.createElement('canvas');
    function fill(x0, y0) {
      if (wall[y0 * W + x0]) return;
      const seen = new Uint8Array(W * H), stack = [y0 * W + x0], region = [];
      seen[stack[0]] = 1;
      let minX = W, minY = H, maxX = 0, maxY = 0;
      while (stack.length) {
        const i = stack.pop(), x = i % W, y = (i / W) | 0;
        region.push(i);
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (x > 0 && !seen[i - 1] && !wall[i - 1]) { seen[i - 1] = 1; stack.push(i - 1); }
        if (x < W - 1 && !seen[i + 1] && !wall[i + 1]) { seen[i + 1] = 1; stack.push(i + 1); }
        if (y > 0 && !seen[i - W] && !wall[i - W]) { seen[i - W] = 1; stack.push(i - W); }
        if (y < H - 1 && !seen[i + W] && !wall[i + W]) { seen[i + W] = 1; stack.push(i + W); }
      }
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      scratch.width = bw; scratch.height = bh;
      const g = scratch.getContext('2d', { willReadFrequently: true });
      const ang = (Math.random() * 120 - 60) * Math.PI / 180;     // stroke direction for this region
      const ux = Math.cos(ang), uy = Math.sin(ang), vx = -uy, vy = ux;
      const cx = bw / 2, cy = bh / 2, reach = Math.hypot(bw, bh) / 2 + 6;
      g.lineCap = 'round'; g.lineJoin = 'round';
      const pass = (step, width, alpha, jitter) => {
        g.lineWidth = width; g.globalAlpha = alpha;
        g.strokeStyle = `rgb(${color[0]},${color[1]},${color[2]})`;
        g.beginPath();
        let side = -1, first = true;
        for (let t = -reach; t <= reach; t += step * (0.75 + Math.random() * 0.5)) {
          side = -side;
          const over = reach * (0.92 + Math.random() * 0.16);
          const px = cx + vx * t + ux * over * side + (Math.random() - 0.5) * jitter;
          const py = cy + vy * t + uy * over * side + (Math.random() - 0.5) * jitter;
          if (first) { g.moveTo(px, py); first = false; } else g.lineTo(px, py);
        }
        g.stroke();
      };
      const k = Math.max(1, W / 1200);  // keep the marker the same size on screen for big pages
      pass(4.2 * k, 2.1 * k, 0.95, 3 * k);   // main scribble
      pass(9 * k, 1.4 * k, 0.55, 6 * k);     // a looser second pass, like going over it again
      const sd = g.getImageData(0, 0, bw, bh).data;
      for (const i of region) {
        const x = i % W - minX, y = ((i / W) | 0) - minY, a = sd[(y * bw + x) * 4 + 3], p = i * 4;
        paint[p] = color[0]; paint[p + 1] = color[1]; paint[p + 2] = color[2]; paint[p + 3] = a;
      }
      render();
    }

    line.onload = () => {
      W = cv.width = line.naturalWidth; H = cv.height = line.naturalHeight;
      ctx.drawImage(line, 0, 0);
      const src = ctx.getImageData(0, 0, W, H).data;
      wall = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) wall[i] = src[i * 4] < 200 ? 1 : 0;
      paint = new Uint8ClampedArray(W * H * 4);
      render();
    };
    line.src = cv.dataset.src;

    // zoom & pan: the canvas is scaled inside .cg-stage; a short tap fills, a drag pans (when zoomed), two fingers pinch
    const stage = document.getElementById('colorStage') || cv.parentElement;
    let zs = 1, tx = 0, ty = 0;
    const MAXZ = 4;
    const apply = () => {
      const sw = stage.clientWidth, sh = stage.clientHeight;
      zs = Math.min(MAXZ, Math.max(1, zs));
      tx = Math.min(0, Math.max(sw - sw * zs, tx)); ty = Math.min(0, Math.max(sh - sh * zs, ty));
      cv.style.transform = zs === 1 ? '' : `translate(${tx}px, ${ty}px) scale(${zs})`;
      stage.classList.toggle('is-zoomed', zs > 1);
      stage.querySelectorAll('[data-zoom]').forEach((b) => { b.disabled = b.dataset.zoom === '1' ? zs >= MAXZ : zs <= 1; });
    };
    const zoomAt = (f, px, py) => {          // px/py: point in stage px that stays put
      const nz = Math.min(MAXZ, Math.max(1, zs * f)), k = nz / zs;
      tx = px - (px - tx) * k; ty = py - (py - ty) * k; zs = nz; apply();
    };
    stage.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => {
      zoomAt(b.dataset.zoom === '1' ? 1.6 : 1 / 1.6, stage.clientWidth / 2, stage.clientHeight / 2);
    }));
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && zs === 1) return;    // plain wheel scrolls the page until you've zoomed in
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.002), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    new ResizeObserver(apply).observe(stage);

    const pts = new Map();
    let downAt = null, moved = 0, pinch = null;
    cv.addEventListener('pointerdown', (e) => {
      if (!wall) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { downAt = [e.clientX, e.clientY]; moved = 0; }
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zs };
        stage.classList.add('is-zoomed');    // stop the browser from scrolling while pinching
      }
      if (zs > 1 || pts.size === 2) cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const [px, py] = pts.get(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      moved += Math.hypot(e.clientX - px, e.clientY - py);
      const r = stage.getBoundingClientRect();
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        zoomAt((pinch.z * d / pinch.d) / zs, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      } else if (pts.size === 1 && zs > 1) {
        tx += e.clientX - px; ty += e.clientY - py; apply();
      }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      const wasPinch = !!pinch;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (!pts.size) apply();
      if (e.type === 'pointerup' && !wasPinch && pts.size === 0 && moved < 10 && downAt) {
        const r = cv.getBoundingClientRect();
        const x = Math.floor((e.clientX - r.left) / r.width * W), y = Math.floor((e.clientY - r.top) / r.height * H);
        if (x >= 0 && y >= 0 && x < W && y < H) fill(x, y);
      }
      if (!pts.size) downAt = null;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

    const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
    const swatches = [...document.querySelectorAll('.cg-swatch')];
    const picker = document.getElementById('colorPick');
    const choose = (h, el) => {
      color = hex(h);
      swatches.forEach((s) => s.setAttribute('aria-pressed', String(s === el)));
      if (picker && !el) picker.value = h;
    };
    swatches.forEach((s) => s.addEventListener('click', () => { choose(s.dataset.c, s); if (picker) picker.value = s.dataset.c; }));
    picker?.addEventListener('input', () => choose(picker.value, null));
    document.getElementById('colorReset')?.addEventListener('click', () => { if (paint) { paint.fill(0); render(); } });

    // Instagram story, drawn after the supplied template (1080×1920): navy ground with a double blue frame,
    // lime sticker title, the logo, the coloured page, the call to action, the price and the site address.
    const logo = new Image(); logo.src = 'assets/logos-roboneers-sens.png';
    const TITLE = '"Mateur", "Pangolin", "Comic Sans MS", cursive';
    const BODY = '"Montserrat", "Inter", sans-serif';
    function roundRect(x, X, Y, W, H, R) { x.beginPath(); x.roundRect(X, Y, W, H, R); }
    function sparkle(x, cx, cy, r, color, rot = 0) {     // four-point "twinkle" star, hand-drawn look
      x.save(); x.translate(cx, cy); x.rotate(rot); x.strokeStyle = color; x.lineWidth = 7; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(0, -r);
      x.quadraticCurveTo(r * 0.12, -r * 0.12, r, 0); x.quadraticCurveTo(r * 0.12, r * 0.12, 0, r);
      x.quadraticCurveTo(-r * 0.12, r * 0.12, -r, 0); x.quadraticCurveTo(-r * 0.12, -r * 0.12, 0, -r);
      x.stroke(); x.restore();
    }
    function burst(x, cx, cy, r, color) {                 // scribbled asterisk
      x.save(); x.translate(cx, cy); x.strokeStyle = color; x.lineWidth = 7; x.lineCap = 'round';
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.15, rr = r * (0.75 + (k % 2) * 0.3);
        x.beginPath(); x.moveTo(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12); x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); x.stroke(); }
      x.restore();
    }
    async function storyBlob() {
      try { await Promise.all([document.fonts.load(`80px ${TITLE}`), document.fonts.load(`500 44px ${BODY}`)]); } catch (e) {}
      if (!logo.complete) await new Promise((r) => { logo.onload = logo.onerror = r; });
      const S = document.createElement('canvas'); S.width = 1080; S.height = 1920;
      const x = S.getContext('2d');
      const k = 1080 / 1125;                               // template coordinates are 1125×2000
      x.scale(k, k);
      const bg = x.createLinearGradient(0, 0, 0, 2000); bg.addColorStop(0, '#0a0f5c'); bg.addColorStop(1, '#070b44');
      x.fillStyle = bg; x.fillRect(0, 0, 1125, 2000);
      x.strokeStyle = '#4b55ff'; x.lineWidth = 2;
      x.strokeRect(48, 204, 1028, 1620); x.fillStyle = 'rgba(30,34,140,.35)'; x.fillRect(97, 257, 930, 1482); x.strokeRect(97, 257, 930, 1482);
      // lime sticker title in two slips
      x.fillStyle = '#c5f33a';
      x.save(); x.translate(452, 325); x.rotate(-0.025); roundRect(x, -327, -100, 654, 200, 28); x.fill(); x.restore();
      x.save(); x.translate(600, 495); x.rotate(0.012); roundRect(x, -378, -88, 756, 176, 28); x.fill(); x.restore();
      x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `400 104px ${TITLE}`; x.fillText('Благодійна', 452, 318);
      x.fillText('розмальовка', 600, 490);
      // logo
      if (logo.naturalWidth) { const lw = 560, lh = lw * logo.naturalHeight / logo.naturalWidth; x.drawImage(logo, 562 - lw / 2, 630 - lh / 2, lw, lh); }
      // the coloured page
      const pw = 552, ph = Math.round(pw * cv.height / cv.width), px = 562 - pw / 2, py = 677;
      x.fillStyle = '#fff'; x.fillRect(px, py, pw, ph); x.drawImage(cv, px, py, pw, ph);
      // call to action + price
      const ty = Math.max(1515, py + ph + 50);
      x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.font = `500 40px ${BODY}`;
      x.fillText('Поділись  своїм', 50, ty + 30); x.fillText('результатом та донатом!', 50, ty + 84);
      x.fillStyle = '#c5f33a'; x.font = `400 104px ${TITLE}`; x.textAlign = 'right'; x.fillText('500 грн', 1062, ty + 82);
      // site pill
      x.fillStyle = '#fff'; roundRect(x, 259, ty + 160, 608, 108, 54); x.fill();
      x.fillStyle = '#7b82ff'; x.font = `500 46px ${BODY}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('charity.roboneers.com', 563, ty + 216);
      // doodles
      sparkle(x, 955, 182, 42, '#c5f33a', 0.1); burst(x, 108, 467, 46, '#f4d23a');
      burst(x, 1002, 940, 46, '#f4d23a'); sparkle(x, 114, 1852, 42, '#c5f33a', -0.2); burst(x, 1015, 1858, 46, '#f4d23a');
      return new Promise((res) => S.toBlob(res, 'image/png'));
    }
    const modal = document.getElementById('storyModal');
    document.getElementById('colorShare')?.addEventListener('click', async () => {
      if (!wall) return;
      const blob = await storyBlob();
      const file = new File([blob], 'namaliuy-meni-rys-story.png', { type: 'image/png' });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });   // Instagram in the sheet → Stories
          return;
        }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      const img = document.getElementById('storyImg');
      if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
      modal.hidden = false;
      document.getElementById('storyClose').focus();
    });
    const closeStory = () => { modal.hidden = true; document.getElementById('colorShare')?.focus(); };
    document.getElementById('storyClose')?.addEventListener('click', closeStory);
    modal?.addEventListener('click', (e) => { if (e.target === modal) closeStory(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal && !modal.hidden) closeStory(); });
  })();

  /* ───────── 2. Maze: draw ONE continuous line from the start to the exit ─────────
     Press on the start cell (the НРК), drag through the corridors to the exit on the right edge.
     Touching a wall or lifting the finger/mouse before the exit resets the line.
     Dragging back over the line erases it. Arrow keys / WASD extend the line too. */
  (() => {
    const cv = document.getElementById('mazeCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const msg = document.getElementById('mazeMsg');
    const timeEl = document.getElementById('mazeTime');
    const car = new Image(); car.src = 'assets/nrk-still.webp';
    // phones get a tall maze with bigger cells (7×10) instead of the wide 11×8 one
    const narrowMQ = matchMedia('(max-width: 640px)');
    let C = 11, R = 8;
    let walls, path, drawing = false, tip = null, t0 = 0, done = false, flash = 0;
    let geo = { s: 1, ox: 0, oy: 0 };

    function generate() {
      C = narrowMQ.matches ? 7 : 11; R = narrowMQ.matches ? 10 : 8;
      // walls[y][x] = [top, right, bottom, left]
      walls = Array.from({ length: R }, () => Array.from({ length: C }, () => [1, 1, 1, 1]));
      const seen = Array.from({ length: R }, () => Array(C).fill(false));
      const stack = [[0, 0]]; seen[0][0] = true;
      const D = [[0, -1, 0, 2], [1, 0, 1, 3], [0, 1, 2, 0], [-1, 0, 3, 1]];
      while (stack.length) {
        const [x, y] = stack[stack.length - 1];
        const opts = D.filter(([ddx, ddy]) => { const nx = x + ddx, ny = y + ddy; return nx >= 0 && ny >= 0 && nx < C && ny < R && !seen[ny][nx]; });
        if (!opts.length) { stack.pop(); continue; }
        const [ddx, ddy, w, ow] = opts[(Math.random() * opts.length) | 0];
        walls[y][x][w] = 0; walls[y + ddy][x + ddx][ow] = 0;
        seen[y + ddy][x + ddx] = true; stack.push([x + ddx, y + ddy]);
      }
      walls[R - 1][C - 1][1] = 0;   // the exit, on the right edge of the last cell
      reset(); t0 = 0; done = false;
      msg.textContent = (window.TOUCH ? 'Торкнись НРК і веди пальцем' : 'Затисни НРК і веди лінію') + ' до виходу →'; timeEl.textContent = '0.0';
    }
    function reset() { path = [[0, 0]]; tip = null; drawing = false; }

    function fail(text) {
      reset(); flash = performance.now(); t0 = 0; timeEl.textContent = '0.0';
      msg.textContent = text;
    }

    // step from the last cell of the path towards cell (cx, cy); returns false on a wall
    function stepTo(cx, cy) {
      const [lx, ly] = path[path.length - 1];
      if (cx === lx && cy === ly) return true;
      if (Math.abs(cx - lx) + Math.abs(cy - ly) !== 1) return true;          // not a neighbour (handled by sampling)
      const prev = path[path.length - 2];
      if (prev && prev[0] === cx && prev[1] === cy) { path.pop(); return true; }   // going back erases
      const dir = cx > lx ? 1 : cx < lx ? 3 : cy > ly ? 2 : 0;
      if (walls[ly][lx][dir]) return false;
      const i = path.findIndex(([x, y]) => x === cx && y === cy);
      if (i >= 0) path.length = i + 1;                                         // looped onto itself: cut the loop
      else path.push([cx, cy]);
      return true;
    }
    const open = (ax, ay, bx, by) => !walls[ay][ax][bx > ax ? 1 : bx < ax ? 3 : by > ay ? 2 : 0];
    function win() {
      done = true; drawing = false;
      msg.textContent = `Виїхав! ${((performance.now() - t0) / 1000).toFixed(1)} с`;
      timeEl.textContent = ((performance.now() - t0) / 1000).toFixed(1);
    }

    const toGrid = (e) => {
      const r = cv.getBoundingClientRect(), k = cv.width / r.width;
      return [((e.clientX - r.left) * k - geo.ox) / geo.s, ((e.clientY - r.top) * k - geo.oy) / geo.s];
    };
    let last = null;
    function follow(gx, gy) {
      // sample the pointer's movement in small steps so fast strokes can't jump over walls
      const [px, py] = last, n = Math.max(1, Math.ceil(Math.hypot(gx - px, gy - py) / 0.2));
      for (let i = 1; i <= n; i++) {
        const x = px + (gx - px) * i / n, y = py + (gy - py) * i / n;
        const [lx, ly] = path[path.length - 1];
        if (lx === C - 1 && ly === R - 1 && x >= C) { win(); return; }        // out through the exit
        if (x < 0 || y < 0 || x >= C || y >= R) { fail('Лінія вийшла за лабіринт — почни знову від НРК'); return; }
        const cx = Math.floor(x), cy = Math.floor(y);
        let ok;
        if (cx !== lx && cy !== ly) {                                            // cut a corner: go round whichever side is open
          const via = open(lx, ly, lx, cy) && open(lx, cy, cx, cy) ? [lx, cy] : [cx, ly];
          ok = stepTo(...via) && stepTo(cx, cy);
        } else ok = stepTo(cx, cy);
        if (!ok) { fail('Ой, стіна! Спробуй ще раз від НРК'); return; }
      }
      last = [gx, gy]; tip = [gx, gy];
    }

    cv.addEventListener('pointerdown', (e) => {
      if (done) return;
      const [gx, gy] = toGrid(e);
      const [lx, ly] = path[path.length - 1];
      // start on the НРК, or carry on from the end of the line
      const onStart = Math.floor(gx) === 0 && Math.floor(gy) === 0;
      const onEnd = Math.floor(gx) === lx && Math.floor(gy) === ly;
      if (!onStart && !onEnd) { msg.textContent = 'Починай від НРК ліворуч угорі'; return; }
      if (onStart && path.length > 1 && !onEnd) reset();
      cv.setPointerCapture(e.pointerId); cv.focus();
      drawing = true; last = [gx, gy]; tip = [gx, gy];
      if (!t0) t0 = performance.now();
      msg.textContent = 'Веди до виходу →';
    });
    cv.addEventListener('pointermove', (e) => { if (drawing && !done) follow(...toGrid(e)); });
    const up = () => {
      if (!drawing || done) return;
      fail(window.TOUCH ? 'Лінія має бути суцільною — не відривай палець! Ще раз від НРК' : 'Лінія має бути суцільною — не відпускай! Ще раз від НРК');
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

    const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
    cv.addEventListener('keydown', (e) => {
      const k = KEYS[e.key]; if (!k || done) return;
      e.preventDefault();
      if (!t0) t0 = performance.now();
      const [lx, ly] = path[path.length - 1], nx = lx + k[0], ny = ly + k[1];
      if (lx === C - 1 && ly === R - 1 && nx >= C) { win(); return; }
      if (nx < 0 || ny < 0 || nx >= C || ny >= R) return;
      if (!stepTo(nx, ny)) { flash = performance.now(); msg.textContent = 'Там стіна'; }
    });

    function draw(now) {
      const w = cv.width, h = cv.height, s = Math.min(w / C, h / R), ox = (w - s * C) / 2, oy = (h - s * R) / 2;
      geo = { s, ox, oy };
      ctx.fillStyle = '#0b0f22'; ctx.fillRect(0, 0, w, h);
      // exit glow
      const g = ctx.createRadialGradient(ox + s * C, oy + s * (R - 0.5), 0, ox + s * C, oy + s * (R - 0.5), s * 1.5);
      g.addColorStop(0, 'rgba(255, 200, 90, 0.6)'); g.addColorStop(1, 'rgba(255, 200, 90, 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // walls (flash red for a moment after a crash)
      const hit = now - flash < 450;
      ctx.strokeStyle = hit ? '#ff5a5f' : '#e9ecff'; ctx.lineWidth = Math.max(2, s * 0.08); ctx.lineCap = 'round';
      ctx.beginPath();
      for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
        const [t, r, b, l] = walls[y][x], X = ox + x * s, Y = oy + y * s;
        if (t) { ctx.moveTo(X, Y); ctx.lineTo(X + s, Y); }
        if (r) { ctx.moveTo(X + s, Y); ctx.lineTo(X + s, Y + s); }
        if (b) { ctx.moveTo(X, Y + s); ctx.lineTo(X + s, Y + s); }
        if (l) { ctx.moveTo(X, Y); ctx.lineTo(X, Y + s); }
      }
      ctx.stroke();
      // the drawn line: through the cell centres, then to the pointer
      const pts = path.map(([x, y]) => [ox + (x + 0.5) * s, oy + (y + 0.5) * s]);
      if (done) pts.push([ox + (C + 0.4) * s, oy + (R - 0.5) * s]);
      else if (drawing && tip) pts.push([ox + tip[0] * s, oy + tip[1] * s]);
      if (pts.length > 1) {
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(197, 243, 58, 0.25)'; ctx.lineWidth = s * 0.34;
        ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
        ctx.strokeStyle = '#c5f33a'; ctx.lineWidth = Math.max(3, s * 0.12);
        ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      }
      // the НРК: waits at the start; drives out of the exit once you've won
      const cw = s * 0.82, ch = cw * 900 / 757;
      const [cx, cy] = done ? [ox + (C - 0.5) * s, oy + (R - 0.5) * s] : [ox + 0.5 * s, oy + 0.5 * s];
      if (car.complete && car.naturalWidth) ctx.drawImage(car, cx - cw / 2, cy - ch / 2 - s * 0.05, cw, ch);
      else { ctx.fillStyle = '#2b2bff'; ctx.fillRect(cx - s * 0.3, cy - s * 0.3, s * 0.6, s * 0.6); }
    }

    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
    }
    function loop(now) {
      if (t0 && !done) timeEl.textContent = ((now - t0) / 1000).toFixed(1);
      draw(now);
      requestAnimationFrame(loop);
    }
    document.getElementById('mazeNew')?.addEventListener('click', () => { generate(); cv.focus(); });
    cv.mazeWalls = () => walls;   // for automated checks
    narrowMQ.addEventListener('change', generate);
    generate();
    new ResizeObserver(resize).observe(cv);
    requestAnimationFrame(loop);
  })();
})();
