// Three mini-games in the «Розмальовка» section: colour a page with soft-pencil hatching,
// stop the running patch in the middle, and drive a tiny НРК out of a maze.
(() => {
  /* ───────── 1. Colouring: flood-fill a region with grainy pencil hatching in the chosen colour ───────── */
  (() => {
    const cv = document.getElementById('colorCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const line = new Image();
    let W = 0, H = 0, wall = null, paint = null, hatch = null, color = [43, 43, 255];

    // pencil hatching: diagonal strokes of uneven pressure + graphite grain, as alpha 0..1
    function makeHatch(w, h) {
      const a = new Float32Array(w * h);
      let s = 7;
      const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      const grain = new Float32Array(w * h).map(() => r());
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const d = (x + y) % 6;                          // stroke spacing
        const stroke = d < 3 ? 1 - d / 3 : 0;           // soft-edged stroke
        const press = 0.75 + 0.25 * Math.sin((x - y) * 0.05);
        a[y * w + x] = Math.min(1, 0.32 + stroke * 0.6 * press) * (0.55 + 0.45 * grain[y * w + x]);
      }
      return a;
    }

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

    function fill(x0, y0) {
      if (wall[y0 * W + x0]) return;
      const seen = new Uint8Array(W * H), stack = [y0 * W + x0];
      seen[stack[0]] = 1;
      while (stack.length) {
        const i = stack.pop(), x = i % W, y = (i / W) | 0;
        const p = i * 4, a = hatch[i];
        paint[p] = color[0]; paint[p + 1] = color[1]; paint[p + 2] = color[2]; paint[p + 3] = Math.round(a * 235);
        if (x > 0 && !seen[i - 1] && !wall[i - 1]) { seen[i - 1] = 1; stack.push(i - 1); }
        if (x < W - 1 && !seen[i + 1] && !wall[i + 1]) { seen[i + 1] = 1; stack.push(i + 1); }
        if (y > 0 && !seen[i - W] && !wall[i - W]) { seen[i - W] = 1; stack.push(i - W); }
        if (y < H - 1 && !seen[i + W] && !wall[i + W]) { seen[i + W] = 1; stack.push(i + W); }
      }
      render();
    }

    line.onload = () => {
      W = cv.width = line.naturalWidth; H = cv.height = line.naturalHeight;
      ctx.drawImage(line, 0, 0);
      const src = ctx.getImageData(0, 0, W, H).data;
      wall = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) wall[i] = src[i * 4] < 140 ? 1 : 0;
      paint = new Uint8ClampedArray(W * H * 4);
      hatch = makeHatch(W, H);
      render();
    };
    line.src = cv.dataset.src;

    cv.addEventListener('pointerdown', (e) => {
      if (!wall) return;
      const r = cv.getBoundingClientRect();
      fill(Math.floor((e.clientX - r.left) / r.width * W), Math.floor((e.clientY - r.top) / r.height * H));
    });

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
  })();

  /* ───────── 2. Reaction: stop the running patch in the middle ───────── */
  (() => {
    const track = document.getElementById('reactTrack');
    const patch = document.getElementById('reactPatch');
    const btn = document.getElementById('reactBtn');
    const msg = document.getElementById('reactMsg');
    const scoreEl = document.getElementById('reactScore');
    if (!track) return;
    let pos = 0, dir = 1, speed = 0.55, running = true, score = 0, best = 0, last = performance.now(), pause = 0;
    const bestEl = document.getElementById('reactBest');

    function stop() {
      if (!running) return;
      running = false;
      const off = Math.abs(pos - 0.5);                       // 0 = dead centre
      let text, hit = false;
      if (off < 0.025) { text = 'Точно в ціль!'; score += 3; hit = true; }
      else if (off < 0.06) { text = 'Влучив!'; score += 1; hit = true; }
      else { text = 'Мимо, спробуй ще'; score = 0; speed = 0.55; }
      if (hit) speed = Math.min(1.8, speed * 1.15);
      best = Math.max(best, score);
      msg.textContent = text;
      track.classList.toggle('is-hit', hit);
      track.classList.toggle('is-miss', !hit);
      scoreEl.textContent = score; bestEl.textContent = best;
      pause = performance.now() + 900;
    }
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!running && now > pause) { running = true; track.classList.remove('is-hit', 'is-miss'); msg.textContent = ''; }
      if (running) {
        pos += dir * speed * dt;
        if (pos > 1) { pos = 1; dir = -1; } else if (pos < 0) { pos = 0; dir = 1; }
      }
      patch.style.left = `${pos * 100}%`;
      patch.style.rotate = `${pos * 720}deg`;
      requestAnimationFrame(loop);
    }
    btn.addEventListener('click', stop);
    track.addEventListener('pointerdown', stop);
    requestAnimationFrame(loop);
  })();

  /* ───────── 3. Maze: drive the little НРК from the start to the exit ───────── */
  (() => {
    const cv = document.getElementById('mazeCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const msg = document.getElementById('mazeMsg');
    const timeEl = document.getElementById('mazeTime');
    const car = new Image(); car.src = 'assets/nrk-still.webp';
    const C = 11, R = 8;
    let walls, px, py, dx, dy, t0 = 0, done = false, anim = null;

    function generate() {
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
      px = dx = 0; py = dy = 0; t0 = 0; done = false;
      msg.textContent = 'Виїжджай праворуч унизу →'; timeEl.textContent = '0.0';
    }

    function draw() {
      const w = cv.width, h = cv.height, s = Math.min(w / C, h / R), ox = (w - s * C) / 2, oy = (h - s * R) / 2;
      ctx.fillStyle = '#0b0f22'; ctx.fillRect(0, 0, w, h);
      // exit glow
      const g = ctx.createRadialGradient(ox + s * C, oy + s * (R - 0.5), 0, ox + s * C, oy + s * (R - 0.5), s * 1.5);
      g.addColorStop(0, 'rgba(255, 200, 90, 0.55)'); g.addColorStop(1, 'rgba(255, 200, 90, 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e9ecff'; ctx.lineWidth = Math.max(2, s * 0.08); ctx.lineCap = 'round';
      ctx.beginPath();
      for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
        const [t, r, b, l] = walls[y][x], X = ox + x * s, Y = oy + y * s;
        if (t) { ctx.moveTo(X, Y); ctx.lineTo(X + s, Y); }
        if (r) { ctx.moveTo(X + s, Y); ctx.lineTo(X + s, Y + s); }
        if (b) { ctx.moveTo(X, Y + s); ctx.lineTo(X + s, Y + s); }
        if (l) { ctx.moveTo(X, Y); ctx.lineTo(X, Y + s); }
      }
      ctx.stroke();
      const cw = s * 0.78, ch = cw * 900 / 757;
      const cx = ox + (dx + 0.5) * s, cy = oy + (dy + 0.5) * s;
      if (car.complete) ctx.drawImage(car, cx - cw / 2, cy - ch / 2 - s * 0.05, cw, ch);
      else { ctx.fillStyle = '#2b2bff'; ctx.fillRect(cx - s * 0.3, cy - s * 0.3, s * 0.6, s * 0.6); }
    }

    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
      draw();
    }

    function move(mx, my) {
      if (done || anim) return;
      const dir = mx === 1 ? 1 : mx === -1 ? 3 : my === 1 ? 2 : 0;
      if (walls[py][px][dir]) return;
      if (!t0) t0 = performance.now();
      const nx = px + mx, ny = py + my;
      if (nx >= C) {   // drove out of the exit
        done = true;
        msg.textContent = `Виїхав! ${((performance.now() - t0) / 1000).toFixed(1)} с`;
      }
      const fx = px, fy = py, start = performance.now();
      px = Math.min(nx, C - 1); py = ny;
      const tx = nx, ty = ny;
      anim = (now) => {
        const k = Math.min(1, (now - start) / 110);
        dx = fx + (tx - fx) * k; dy = fy + (ty - fy) * k;
        if (k >= 1) anim = null;
      };
    }

    function loop(now) {
      if (anim) anim(now);
      if (t0 && !done) timeEl.textContent = ((now - t0) / 1000).toFixed(1);
      draw();
      requestAnimationFrame(loop);
    }

    const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
    cv.addEventListener('keydown', (e) => { const k = KEYS[e.key]; if (k) { e.preventDefault(); move(...k); } });
    document.querySelectorAll('.mz-pad button').forEach((b) => b.addEventListener('click', () => { move(+b.dataset.x, +b.dataset.y); }));
    // swipe on touch screens
    let sx = 0, sy = 0;
    cv.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; cv.focus(); });
    cv.addEventListener('pointerup', (e) => {
      const ddx = e.clientX - sx, ddy = e.clientY - sy;
      if (Math.max(Math.abs(ddx), Math.abs(ddy)) < 24) return;
      if (Math.abs(ddx) > Math.abs(ddy)) move(Math.sign(ddx), 0); else move(0, Math.sign(ddy));
    });
    document.getElementById('mazeNew')?.addEventListener('click', () => { generate(); cv.focus(); });
    car.onload = draw;
    generate();
    new ResizeObserver(resize).observe(cv);
    requestAnimationFrame(loop);
  })();
})();
