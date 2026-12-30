// Аватар, намальований власноруч. Малюнок це короткий рядок (до 2400 знаків) із мазками, а не картинка:
// чужий рядок можна лише намалювати на canvas, тому нічого зайвого він у сторінку не занесе.
// Формат: тло, далі мазки «.» + колір + товщина + точка (3 знаки) + зсуви по 2 знаки. Поле 256×256.
const Doodle = (() => {
  const A = Me.pics.ABC, MAX = Me.pics.MAX, N = 256, ERASE = 63, W = [5, 12, 26];
  const COL = ['#1a1712', '#fff8ea', '#e8341f', '#ff7a1f', '#ffc917', '#a6d92b', '#1c9a57', '#16b3a4', '#5cbcff', '#1f6fe0', '#ff8fa6', '#8a5230', '#f3c6a0', '#9b968a'];
  const NAME = ['Чорний', 'Білий', 'Червоний', 'Помаранчевий', 'Жовтий', 'Салатовий', 'Зелений', 'Бірюзовий', 'Блакитний', 'Синій', 'Рожевий', 'Коричневий', 'Тілесний', 'Сірий'];
  const lim = (x, a, b) => Math.min(b, Math.max(a, x));

  /* ---------- рядок ↔ мазки ---------- */
  function thin(P, e) { // Дуглас — Пекер: лишає тільки точки, що тримають форму
    if (P.length < 3) return P;
    const [x, y] = P[0], [X, Y] = P[P.length - 1], L = Math.hypot(X - x, Y - y); let m = 0, k = 0;
    for (let i = 1; i < P.length - 1; i++) { const [a, b] = P[i], d = L ? Math.abs((X - x) * (y - b) - (x - a) * (Y - y)) / L : Math.hypot(a - x, b - y); if (d > m) { m = d; k = i; } }
    return m > e ? [...thin(P.slice(0, k + 1), e).slice(0, -1), ...thin(P.slice(k), e)] : [P[0], P[P.length - 1]];
  }
  function enc1({ c, w, p }) {
    let [x, y] = p[0], r = '.' + A[c] + A[w] + A[x >> 2] + A[(x & 3) << 4 | y >> 4] + A[y & 15];
    for (const [X, Y] of p.slice(1)) while (x !== X || y !== Y) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(X - x), Math.abs(Y - y)) / 31)), a = Math.round((X - x) / n), b = Math.round((Y - y) / n); r += A[a + 32] + A[b + 32]; x += a; y += b; }
    return r;
  }
  const enc = d => A[d.bg] + d.s.map(enc1).join('');
  function dec(t) {
    if (!Me.pics.ok(t)) return null; const [b, ...S] = t.split('.'), v = c => A.indexOf(c);
    return { bg: v(b) % COL.length, s: S.map(q => {
      let x = v(q[2]) << 2 | v(q[3]) >> 4, y = (v(q[3]) & 15) << 4 | v(q[4]) & 15; const p = [[x, y]], c = v(q[0]);
      for (let i = 5; i < q.length; i += 2) { x = lim(x + v(q[i]) - 32, 0, N - 1); y = lim(y + v(q[i + 1]) - 32, 0, N - 1); p.push([x, y]); }
      return { c: c === ERASE ? c : c % COL.length, w: v(q[1]) % W.length, p };
    }) };
  }

  /* ---------- крейда: кожен колір це плитка зі штрихами й просвітами ---------- */
  const T = 128, tiles = new Map(); let noise = null;
  function grain() {
    let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, a = Float32Array.from({ length: T * T }, rnd), r = new Float32Array(T * T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { let z = 0; for (let i = 0; i < 9; i++) z += a[(y + i) % T * T + (x - i + T) % T]; r[y * T + x] = (z / 9 - .5) * 6.5 + (a[y * T + x] - .5) * .9; } // приблизно −1…1
    return r;
  }
  function tile(c, rough) {
    const k = c + (rough ? 'r' : ''); if (tiles.has(k)) return tiles.get(k); noise = noise || grain();
    const cv = document.createElement('canvas'); cv.width = cv.height = T; const g = cv.getContext('2d'), im = g.createImageData(T, T), rgb = [1, 3, 5].map(i => parseInt(COL[c].slice(i, i + 2), 16));
    noise.forEach((n, i) => { const t = n > .75 ? 26 : n > .3 ? 11 : n < -.8 ? -26 : n < -.35 ? -11 : 0; for (let j = 0; j < 3; j++) im.data[i * 4 + j] = rgb[j] + t; im.data[i * 4 + 3] = rough ? (n > .15 ? 255 : 0) : n < -1.25 ? 90 : 255; });
    g.putImageData(im, 0, 0); tiles.set(k, cv); return cv;
  }
  function chalk(g, c, rough, k) { const p = g.createPattern(tile(c, rough), 'repeat'); try { p.setTransform(new DOMMatrix().scale(k * .8)); } catch {} return p; }
  function line(g, k, p) {
    g.beginPath(); g.moveTo(p[0][0] * k, p[0][1] * k); if (p.length === 1) g.lineTo(p[0][0] * k + .01, p[0][1] * k);
    for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0] * k, p[i][1] * k, (p[i][0] + p[i + 1][0]) / 2 * k, (p[i][1] + p[i + 1][1]) / 2 * k);
    if (p.length > 1) g.lineTo(p[p.length - 1][0] * k, p[p.length - 1][1] * k); g.stroke();
  }
  function stroke(g, k, s, bg) {
    const c = s.c === ERASE ? bg : s.c; g.lineCap = g.lineJoin = 'round';
    g.lineWidth = W[s.w] * k * 1.16 + k; g.strokeStyle = chalk(g, c, true, k); line(g, k, s.p); g.lineWidth = W[s.w] * k; g.strokeStyle = chalk(g, c, false, k); line(g, k, s.p);
  }
  function fill(g, k, bg) { g.fillStyle = COL[bg]; g.fillRect(0, 0, N * k, N * k); g.fillStyle = chalk(g, bg, false, k); g.fillRect(0, 0, N * k, N * k); }
  function picture(d, S = 256) { // готовий аватар: нерівний круг і трохи тіні, як у решти персонажів
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), k = S / N;
    fill(g, k, d.bg); for (const s of d.s) stroke(g, k, s, d.bg);
    const sh = g.createRadialGradient(S * .34, S * .24, S * .1, S * .5, S * .5, S * .56); sh.addColorStop(0, '#ffffff24'); sh.addColorStop(.45, '#ffffff00'); sh.addColorStop(1, '#00000040'); g.fillStyle = sh; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000'; g.beginPath();
    for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2, r = S * (.47 + Math.sin(a * 5 + 1) * .006 + Math.sin(a * 13) * .006 + (i * 7 % 5 - 2) * .0025); g.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); }
    g.fill(); return cv.toDataURL('image/png');
  }

  /* ---------- показ: картинка живе в правилі CSS, у розмітці лише короткий клас ---------- */
  const done = new Set(); let css = null;
  function html(t) {
    t = Me.pics.get(t); if (!t) return ''; const c = 'd-' + Me.pics.hash(t);
    if (!done.has(c)) {
      const d = dec(t); if (!d) return ''; if (!css) { css = document.createElement('style'); document.head.append(css); } if (done.size > 80) { done.clear(); css.textContent = ''; }
      css.append(`.ava.${c}{background:url(${picture(d)}) 0 0/100% 100%}`); done.add(c);
    }
    return `<i class="ava ${c}"></i>`;
  }

  /* ---------- малювання ---------- */
  let draft = null; // якщо вікно закрити випадково, малюнок лишиться
  function open(from, X, onDone) {
    let d = draft || dec(from) || { bg: 4, s: [] }, size = 0; const st = { m: 'p', c: 0, w: 1 }; d = { bg: d.bg, s: [...d.s] };
    const ic = Art.icon;
    X.sheet(`<h2>Намалюй себе</h2><div class="dw"><div class="dwc"><canvas id="dwC" aria-label="Полотно"></canvas></div><div class="dwt">
      <div class="dwr">${X.seg('m', [['p', 'Крейда'], ['e', 'Гумка'], ['b', 'Тло']], 'p')}<button class="round" id="dwU" aria-label="Скасувати мазок">${ic('undo')}</button><button class="round" id="dwX" aria-label="Стерти все">${ic('bin')}</button></div>
      <div class="dwp" id="dwP">${COL.map((c, i) => `<button data-c="${i}" aria-label="${NAME[i]}" style="--c:${c}"></button>`).join('')}</div>
      <div class="dww" id="dwW">${['Тонко', 'Середньо', 'Товсто'].map((n, i) => `<button data-w="${i}" aria-label="${n}"><i style="width:${[7, 14, 26][i]}px"></i></button>`).join('')}</div>
      <p class="note" id="dwN" role="status"></p><button class="pill" id="dwOk">Готово</button></div></div>`, () => {
      const cv = $('dwC'), g = cv.getContext('2d'), base = document.createElement('canvas'), B = base.getContext('2d'); let cur = null, raf = 0;
      const S = cv.width = cv.height = base.width = base.height = Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1)) || 512, k = S / N;
      const show = () => { raf = 0; g.drawImage(base, 0, 0); if (cur) stroke(g, k, { ...cur, p: cur.p }, d.bg); }, later = () => { raf = raf || requestAnimationFrame(show); };
      const redo = () => { fill(B, k, d.bg); for (const s of d.s) stroke(B, k, s, d.bg); size = enc(d).length; show(); ui(); };
      const ui = () => {
        for (const b of $('dwP').children) b.setAttribute('aria-pressed', +b.dataset.c === (st.m === 'b' ? d.bg : st.c) && st.m !== 'e'); for (const b of $('dwW').children) b.setAttribute('aria-pressed', +b.dataset.w === st.w);
        $('dwW').classList.toggle('dim', st.m === 'b'); $('dwU').disabled = $('dwX').disabled = !d.s.length; $('dwOk').disabled = !d.s.length;
        $('dwN').textContent = size > MAX - 60 ? 'Полотно заповнене. Щоб малювати далі, скасуй кілька мазків.' : size > MAX * .8 ? 'Місця лишилось на кілька мазків.' : ''; draft = d.s.length ? d : null;
      };
      const at = e => { const b = cv.getBoundingClientRect(); return [lim(Math.round((e.clientX - b.left) / b.width * N), 0, N - 1), lim(Math.round((e.clientY - b.top) / b.height * N), 0, N - 1)]; };
      cv.onpointerdown = e => {
        if (cur || e.button) return; e.preventDefault(); if (size > MAX - 60) return ui();
        if (st.m === 'b') { st.m = 'p'; for (const x of dlgSeg()) x.setAttribute('aria-pressed', x.dataset.v === 'p'); ui(); }
        cur = { id: e.pointerId, c: st.m === 'e' ? ERASE : st.c, w: st.w, p: [at(e)] }; try { cv.setPointerCapture(e.pointerId); } catch {} later();
      };
      cv.onpointermove = e => { if (!cur || e.pointerId !== cur.id) return; for (const x of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) { const p = at(x), q = cur.p[cur.p.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1.5) cur.p.push(p); } later(); };
      cv.onpointerup = cv.onpointercancel = e => {
        if (!cur || e.pointerId !== cur.id) return; const s = { c: cur.c, w: cur.w, p: thin(cur.p, .8) }; cur = null;
        while (s.p.length > 1 && size + enc1(s).length > MAX) s.p.pop(); // довший за залишок мазок обрізаємо
        d.s.push(s); size += enc1(s).length; stroke(B, k, s, d.bg); show(); ui();
      };
      const dlgSeg = () => document.querySelectorAll('.dwr .seg button');
      X.segs(document.querySelector('.dwr'), (_, x) => { st.m = x; ui(); });
      $('dwP').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; if (st.m === 'b') { d.bg = +b.dataset.c; redo(); } else { st.c = +b.dataset.c; if (st.m === 'e') { st.m = 'p'; for (const x of dlgSeg()) x.setAttribute('aria-pressed', x.dataset.v === 'p'); } ui(); } };
      $('dwW').onclick = e => { const b = e.target.closest('[data-w]'); if (b) { st.w = +b.dataset.w; ui(); } };
      $('dwU').onclick = () => { d.s.pop(); redo(); }; $('dwX').onclick = () => { d.s = []; redo(); };
      $('dwOk').onclick = () => { const t = enc(d); if (!Me.pics.ok(t)) return X.toast('Малюнок завеликий, скасуй кілька мазків'); draft = null; X.shut(); onDone(t); };
      redo();
    });
  }
  const $ = id => document.getElementById(id);
  return { html, open, enc, dec, thin, COL };
})();
if (typeof module !== 'undefined') module.exports = Doodle;
