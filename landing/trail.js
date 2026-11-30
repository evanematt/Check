// Below the hero, a trail of snow dots follows the cursor with a slight lag, scatters to the sides and
// drifts down like falling snow. It sits behind the content (z-index 0; sections are transparent).
(() => {
  const canvas = document.querySelector('.dot-trail');
  const hero = document.querySelector('.hero');
  if (!canvas || !hero || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  const COLORS = ['#eef2ff', '#c9d4ff', '#9fb0ff', '#ffffff'];
  const SPACING = 7;       // px between dots along the path
  const LIFE = 2200;       // ms a dot lives
  const LAG = 0.16;        // how quickly the trail head catches up with the cursor (0..1 per frame)
  let dpr = 1, w = 0, h = 0;
  const target = { x: 0, y: 0, on: false }, head = { x: 0, y: 0, init: false };
  const dots = [];
  let carry = 0;

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // the trail only lives below the hero
  const belowHero = (y) => y > hero.getBoundingClientRect().bottom;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    target.x = (e.clientX - r.left) * (w / r.width); target.y = (e.clientY - r.top) * (h / r.height);
    target.on = belowHero(e.clientY);
    if (!head.init) { head.x = target.x; head.y = target.y; head.init = true; }
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { target.on = false; });

  function loop(now) {
    if (head.init) {
      const px = head.x, py = head.y;
      head.x += (target.x - head.x) * LAG; head.y += (target.y - head.y) * LAG;
      if (target.on) {
        // lay dots along the head's path at even spacing
        const seg = Math.hypot(head.x - px, head.y - py);
        let d = SPACING - carry;
        while (d <= seg) {
          const t = d / seg;
          const ang = Math.random() * Math.PI * 2, sp = 0.4 + Math.random() * 1.6;
          dots.push({ x: px + (head.x - px) * t + (Math.random() - 0.5) * 10, y: py + (head.y - py) * t + (Math.random() - 0.5) * 10,
            vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp * 0.6 - 0.3,
            sway: Math.random() * Math.PI * 2,
            r: 2.2 + Math.random() * 3, born: now, life: LIFE * (0.7 + Math.random() * 0.8), c: COLORS[(Math.random() * COLORS.length) | 0] });
          d += SPACING;
        }
        carry = seg - (d - SPACING);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (let i = dots.length - 1; i >= 0; i--) {
      const d = dots[i], age = (now - d.born) / d.life;
      if (age >= 1) { dots.splice(i, 1); continue; }
      // scatter, then settle into a gentle snowfall: sideways drift dies off, gravity takes over, a little sway
      d.vx *= 0.96; d.vy = d.vy * 0.96 + 0.045;
      d.x += d.vx + Math.sin(now / 400 + d.sway) * 0.25; d.y += d.vy;
      ctx.globalAlpha = (1 - age) * (age < 0.08 ? age / 0.08 : 1);
      ctx.fillStyle = d.c;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (1 - age * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
