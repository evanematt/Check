// Mini-games in the «Розмальовка» section: colour a page with marker scribble (Сенс style)
// and share it as an Instagram story, and drive a tiny НРК out of a maze.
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
      pass(4.2, 2.1, 0.95, 3);          // main scribble
      pass(9, 1.4, 0.55, 6);            // a looser second pass, like going over it again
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
      for (let i = 0; i < W * H; i++) wall[i] = src[i * 4] < 140 ? 1 : 0;
      paint = new Uint8ClampedArray(W * H * 4);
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

  /* ───────── 2. Maze: drive the little НРК from the start to the exit ───────── */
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
