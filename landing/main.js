// Shared hover card (same panel as the book's): open next to an element and follow it while it moves.
window.HoverCard = (card) => {
  const hero = document.querySelector('.hero');
  let open = false, hideTimer = 0, raf = 0, getRect = null;
  function place() {
    if (!open || !getRect) return;
    const h = hero.getBoundingClientRect(), r = getRect();
    const b = { l: r.left - h.left, r: r.right - h.left, t: r.top - h.top, b: r.bottom - h.top };
    const vw = h.width, vh = h.height, cw = card.offsetWidth, ch = card.offsetHeight, gap = 28, pad = 16;
    let x, y, from = '-10px', origin = 'left center';
    if (b.r + gap + cw + pad <= vw) { x = b.r + gap; y = (b.t + b.b) / 2 - ch / 2; }
    else if (b.l - gap - cw >= pad) { x = b.l - gap - cw; y = (b.t + b.b) / 2 - ch / 2; from = '10px'; origin = 'right center'; }
    else { x = (b.l + b.r) / 2 - cw / 2; y = b.t - gap - ch; from = '0px'; origin = 'center bottom'; }
    x = Math.min(Math.max(x, pad), vw - cw - pad);
    y = Math.min(Math.max(y, 72), vh - ch - pad);
    card.style.left = `${x}px`; card.style.top = `${y}px`;
    card.style.setProperty('--from-x', from); card.style.setProperty('--origin', origin);
    raf = requestAnimationFrame(place);
  }
  return {
    hovered: () => card.matches(':hover'),
    show(rectFn) {
      getRect = rectFn;
      clearTimeout(hideTimer);
      if (open) return;
      open = true;
      card.hidden = false;
      cancelAnimationFrame(raf); place();
      requestAnimationFrame(() => card.classList.add('is-open'));
    },
    hide() {
      if (!open) return;
      open = false;
      cancelAnimationFrame(raf);
      card.classList.remove('is-open');
      hideTimer = setTimeout(() => { if (!open) card.hidden = true; }, 400);
    },
  };
};

// Twinkling snow sparkles + faint star motes over the hero painting.
(() => {
  const canvas = document.querySelector('.hero-sparkles');
  if (!canvas) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, motes = [], raf = 0, visible = true;

  function seed() {
    const count = Math.round(Math.min(140, (w * h) / 9000));
    motes = Array.from({ length: count }, () => {
      const inSnow = Math.random() < 0.7;
      return {
        x: Math.random() * w,
        // the snowfield occupies roughly the lower 55% of the painting
        y: inSnow ? h * (0.45 + Math.random() * 0.55) : Math.random() * h * 0.45,
        r: (inSnow ? 0.6 : 0.4) + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.6,
        hue: inSnow ? 230 : 210 + Math.random() * 40,
      };
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width; h = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    if (reduce) draw(0);
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    const s = t / 1000;
    for (const m of motes) {
      const a = Math.max(0, Math.sin(s * m.speed + m.phase));
      const alpha = a * a * 0.9;
      if (alpha < 0.02) continue;
      const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 4);
      g.addColorStop(0, `hsla(${m.hue}, 100%, 96%, ${alpha})`);
      g.addColorStop(1, `hsla(${m.hue}, 100%, 80%, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function loop(t) {
    draw(t);
    raf = visible ? requestAnimationFrame(loop) : 0;
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  if (reduce) return;

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(loop);
  }).observe(canvas);
})();

// Constant snowfall: three depth layers (far = small and slow, near = bigger, faster, softer), drifting in a light wind.
(() => {
  const canvas = document.querySelector('.snowfall');
  if (!canvas) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d');
  const LAYERS = [
    { share: 0.55, r: [0.6, 1.2], v: [18, 32], a: [0.35, 0.6] },   // far
    { share: 0.33, r: [1.3, 2.2], v: [34, 58], a: [0.55, 0.8] },   // mid
    { share: 0.12, r: [2.4, 3.8], v: [60, 95], a: [0.6, 0.9] },    // near
  ];
  let w = 0, h = 0, flakes = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const SOFT = document.createElement('canvas'); SOFT.width = SOFT.height = 32;
  { const g = SOFT.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(240,244,255,1)'); gr.addColorStop(1, 'rgba(240,244,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }

  function seed() {
    const total = Math.round(Math.min(window.LOWPOWER ? 160 : 420, (w * h) / (window.LOWPOWER ? 7000 : 5200)));
    flakes = [];
    for (const L of LAYERS) {
      for (let i = 0; i < Math.round(total * L.share); i++) {
        flakes.push({
          x: Math.random() * w, y: Math.random() * h,
          r: rnd(...L.r), v: rnd(...L.v), a: rnd(...L.a),
          sway: rnd(8, 26), freq: rnd(0.3, 0.9), phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  function resize() {
    const dpr = window.HERO_DPR || Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    if (reduce) draw(0);
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      const x = f.x + Math.sin(t * f.freq + f.phase) * f.sway;
      if (f.r > 2.2) {   // near flakes are soft, out-of-focus (one pre-rendered sprite, no per-frame gradients)
        const R = f.r * 1.8;
        ctx.globalAlpha = f.a; ctx.drawImage(SOFT, x - R, f.y - R, R * 2, R * 2); ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = `rgba(240, 244, 255, ${f.a})`;
        ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (window.heroOn?.() === false) { requestAnimationFrame(loop); return; }
    const wind = 10 + 8 * Math.sin(now / 5000);
    for (const f of flakes) {
      f.y += f.v * dt;
      f.x += wind * dt * (f.r / 2);
      if (f.y - f.r * 2 > h) { f.y = -f.r * 2; f.x = Math.random() * w; }
      if (f.x > w + 30) f.x = -30;
    }
    draw(now / 1000);
    requestAnimationFrame(loop);
  }

  new ResizeObserver(resize).observe(canvas);
  if (!reduce) requestAnimationFrame(loop);
})();

// The patch: hop up out of the drift on hover (tap on touch screens), spin a full 360° each time it rises,
// then hang in the air (CSS float) with its card open until the pointer leaves both the patch and the card.
(() => {
  const patch = document.querySelector('.patch');
  const cardEl = document.getElementById('patchCard');
  if (!patch) return;
  const card = cardEl ? window.HoverCard(cardEl) : null;
  let downTimer = 0;
  const rect = () => patch.getBoundingClientRect();
  const up = () => {
    clearTimeout(downTimer);
    if (card) card.show(rect);
    if (patch.classList.contains('is-up')) return;
    patch.classList.add('is-up');
    if (window.snowBurst) { const r = patch.getBoundingClientRect(); window.snowBurst(r.left + r.width / 2, r.top + r.height * 0.62, r.width, 0.6); }
    patch.classList.remove('is-spinning');
    void patch.offsetWidth;            // restart the spin animation
    patch.classList.add('is-spinning');
  };
  const down = () => { patch.classList.remove('is-up'); if (card) card.hide(); };
  const later = () => {
    clearTimeout(downTimer);
    downTimer = setTimeout(() => { if (!patch.matches(':hover') && !(card && card.hovered())) down(); }, 280);
  };
  patch.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') up(); });
  patch.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') later(); });
  if (cardEl) {
    cardEl.addEventListener('pointerenter', () => clearTimeout(downTimer));
    cardEl.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') later(); });
  }
  patch.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || window.LOWPOWER) return;
    if (patch.classList.contains('is-up')) down(); else up();
  });
  // a tap anywhere else closes it on touch screens
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || patch.contains(e.target) || (cardEl && cardEl.contains(e.target))) return;
    if (patch.classList.contains('is-up')) down();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') down(); });
  patch.addEventListener('animationend', (e) => { if (e.animationName === 'patch-spin') patch.classList.remove('is-spinning'); });
})();

// Tabs in the story block (arrow keys move between them, as in an ARIA tablist)
(() => {
  const tabs = [...document.querySelectorAll('#about .rb-tab')];   // scoped: the game tabs have their own handler
  if (!tabs.length) return;
  const select = (t) => {
    for (const x of tabs) {
      const on = x === t;
      x.classList.toggle('is-active', on);
      x.setAttribute('aria-selected', String(on));
      x.tabIndex = on ? 0 : -1;
      const pane = document.getElementById(x.getAttribute('aria-controls'));
      pane.hidden = !on;
      pane.classList.toggle('is-active', on);
    }
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length];
      select(n); n.focus();
    });
  });
})();

// Game tabs (same behaviour as the story tabs)
(() => {
  const tabs = [...document.querySelectorAll('.rb-game-tabs .rb-tab')];
  if (!tabs.length) return;
  const select = (t) => {
    for (const x of tabs) {
      const on = x === t;
      x.classList.toggle('is-active', on); x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
      const pane = document.getElementById(x.getAttribute('aria-controls'));
      pane.hidden = !on; pane.classList.toggle('is-active', on);
    }
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length]; select(n); n.focus();
    });
  });
})();

// Pencil switcher: yellow draws fireflies, blue draws snow (trail.js reads html[data-pencil]).
// The cursors are the supplied pixel pencils, shortened, as 56 px PNGs.
(() => {
  const dots = [...document.querySelectorAll('.pencil-dot')];
  if (!dots.length) return;
  const apply = (name) => {
    if (name !== 'blue') name = 'yellow';
    dots.forEach((d) => d.setAttribute('aria-pressed', String(d.dataset.pencil === name)));
    document.documentElement.dataset.pencil = name;
    document.documentElement.style.cursor = `url("assets/cursor-pencil-${name}.png") 1 54, auto`;
  };
  let saved = 'yellow';
  try { saved = localStorage.getItem('pencil') || 'yellow'; } catch (e) {}
  apply(saved);
  dots.forEach((d) => d.addEventListener('click', () => {
    apply(d.dataset.pencil);
    try { localStorage.setItem('pencil', d.dataset.pencil); } catch (e) {}
  }));
})();

// While any card (book, robot, patch) is open, mark the hero so its headline fades back behind the card.
(() => {
  const hero = document.querySelector('.hero');
  const cards = [...document.querySelectorAll('.book-card')];
  if (!hero || !cards.length) return;
  const sync = () => hero.classList.toggle('card-open', cards.some((c) => c.classList.contains('is-open')));
  const mo = new MutationObserver(sync);
  cards.forEach((c) => mo.observe(c, { attributes: true, attributeFilter: ['class'] }));
})();

// Header: slides away while scrolling down, comes back on any scroll up (always shown near the top)
(() => {
  const header = document.querySelector('.site-header');
  if (!header) return;
  let lastY = scrollY, ticking = false;
  const update = () => {
    const y = scrollY, dy = y - lastY;
    if (y < 80) header.classList.remove('is-hidden');
    else if (dy > 6) header.classList.add('is-hidden');
    else if (dy < -6) header.classList.remove('is-hidden');
    if (Math.abs(dy) > 6 || y < 80) lastY = y;
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  header.addEventListener('focusin', () => header.classList.remove('is-hidden'));
})();
