// Draws lyrics and the opening "hook" text into a 2D canvas (the text layer that sits on top of the picture).
import { activeLine, activeWord } from './lyrics.js';

export const FONTS = {
  inter: { label: 'Inter', family: 'Inter', weight: 800, italic: false, scale: 1 },
  oswald: { label: 'Oswald', family: 'Oswald', weight: 600, italic: false, scale: 1.12 },
  playfair: { label: 'Playfair', family: 'Playfair Display', weight: 700, italic: true, scale: 1.02 },
  caveat: { label: 'Caveat', family: 'Caveat', weight: 700, italic: false, scale: 1.3 },
};

export const TEXT_MODES = [
  ['karaoke', 'Karaoke'], ['word', 'One word'], ['stack', 'Stack'], ['box', 'Caption box'], ['outline', 'Outline'], ['typewriter', 'Typewriter'],
];

export const DEFAULT_TEXT_STYLE = {
  mode: 'karaoke', font: 'inter', size: 0.075, caps: true, color: '#ffffff', accent: '#ffd84a', y: 0.66, maxWidth: 0.84, shadow: true, anim: 'pop',
};
export const DEFAULT_HOOK = { on: false, text: '', dur: 2.5, mode: 'pill', font: 'oswald', size: 0.085, y: 0.3, color: '#0b0b0d', bg: '#ffd84a' };

const fontStr = (f, px) => `${f.italic ? 'italic ' : ''}${f.weight} ${px}px "${f.family}", system-ui, sans-serif`;
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/** Make sure the web fonts are loaded (both Latin and Cyrillic subsets) before drawing. */
export function loadTextFonts() {
  if (!document.fonts) return Promise.resolve();
  return Promise.all(Object.values(FONTS).map((f) => document.fonts.load(fontStr(f, 32), 'AaBb Привіт Ґєї'))).catch(() => {});
}

function wrap(ctx, words, maxW, spaceW) {
  const rows = [[]];
  let w = 0;
  for (const word of words) {
    const add = word.w + (rows[rows.length - 1].length ? spaceW : 0);
    if (w + add > maxW && rows[rows.length - 1].length) { rows.push([]); w = 0; }
    rows[rows.length - 1].push(word);
    w += word.w + (rows[rows.length - 1].length > 1 ? spaceW : 0);
  }
  return rows;
}

function setLetterSpacing(ctx, px) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

/** Draw one line of words centred at y, colouring each word by its state. Returns the height used. */
function drawLine(ctx, W, H, line, t, st, opts = {}) {
  const f = FONTS[st.font] || FONTS.inter;
  const S = Math.min(W, H);
  const px = S * st.size * f.scale * (opts.scale || 1);
  const caps = (s) => (st.caps ? s.toUpperCase() : s);
  ctx.font = fontStr(f, px);
  setLetterSpacing(ctx, st.caps && f.family !== 'Caveat' ? px * 0.02 : 0);
  const spaceW = ctx.measureText(' ').width + px * 0.12;
  const aw = activeWord(line, t);
  let words = line.words.map((w, i) => ({ ...w, text: caps(w.text), w: ctx.measureText(caps(w.text)).width, i }));
  if (st.mode === 'typewriter') words = words.filter((w) => w.t0 <= t + 0.02);
  if (!words.length) return 0;
  const rows = wrap(ctx, words, W * st.maxWidth, spaceW);
  const rh = px * 1.14;
  const block = rows.length * rh;
  const cy = (opts.y ?? st.y) * H;
  let y = cy - block / 2 + rh / 2;

  if (st.mode === 'box') {
    const widest = Math.max(...rows.map((r) => r.reduce((s, w) => s + w.w, 0) + spaceW * (r.length - 1)));
    const pad = px * 0.42;
    ctx.save();
    ctx.globalAlpha *= 0.92;
    ctx.fillStyle = 'rgba(8,8,10,0.82)';
    const bx = (W - widest) / 2 - pad, by = cy - block / 2 - pad * 0.55, bw = widest + pad * 2, bh = block + pad * 1.1;
    ctx.beginPath();
    (ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, px * 0.32) : ctx.rect(bx, by, bw, bh));
    ctx.fill();
    ctx.restore();
  }

  for (const row of rows) {
    const rowW = row.reduce((s, w) => s + w.w, 0) + spaceW * (row.length - 1);
    let x = (W - rowW) / 2;
    for (const w of row) {
      const state = w.t1 <= t && w.i < aw ? 'done' : w.i === aw ? 'active' : w.t0 <= t ? 'done' : 'future';
      let fill = st.color, alpha = 1;
      if (opts.dim) alpha = opts.dim;
      if (st.mode === 'outline') fill = state === 'future' ? 'transparent' : state === 'active' ? st.accent : st.color;
      else if (st.mode === 'typewriter') fill = state === 'active' ? st.accent : st.color;
      else if (state === 'done') fill = st.accent;
      else if (state === 'active') fill = st.accent;
      else alpha *= 0.55;
      const pop = state === 'active' && st.anim !== 'none' && !opts.dim ? 1 + 0.1 * (1 - ease((t - w.t0) / 0.14)) : 1;
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.translate(x + w.w / 2, y);
      ctx.scale(pop, pop);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      if (st.shadow && st.mode !== 'box') { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = px * 0.14; ctx.shadowOffsetY = px * 0.04; }
      if (st.mode === 'outline') {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, px * 0.07);
        ctx.strokeStyle = state === 'future' ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.0)';
        if (state === 'future') ctx.strokeText(w.text, 0, 0);
      }
      if (fill !== 'transparent') { ctx.fillStyle = fill; ctx.fillText(w.text, 0, 0); }
      ctx.restore();
      x += w.w + spaceW;
    }
    y += rh;
  }
  return block;
}

/** The lyrics for time t (segment time). */
export function drawLyrics(ctx, W, H, t, lines, st) {
  const idx = activeLine(lines, t);
  if (idx < 0) return;
  const line = lines[idx];
  const fadeIn = st.anim === 'none' ? 1 : ease((t - (line.t0 - 0.12)) / 0.16);
  const fadeOut = st.anim === 'none' ? 1 : 1 - ease((t - (line.t1 + 0.2)) / 0.25);
  const a = Math.min(fadeIn, fadeOut);
  ctx.save();
  ctx.globalAlpha = a;
  if (st.mode === 'word') {
    const aw = Math.max(0, activeWord(line, t));
    const w = line.words[aw];
    drawLine(ctx, W, H, { ...line, words: [w] }, t, { ...st, mode: 'karaoke' }, { scale: 1.9 });
  } else if (st.mode === 'stack') {
    const S = Math.min(W, H), gap = S * st.size * (FONTS[st.font] || FONTS.inter).scale * 1.55;
    const prev = lines[idx - 1], next = lines[idx + 1];
    if (prev) drawLine(ctx, W, H, prev, 1e9, { ...st, mode: 'karaoke', accent: st.color }, { y: st.y - gap / H, dim: 0.32, scale: 0.78 });
    drawLine(ctx, W, H, line, t, st, {});
    if (next) drawLine(ctx, W, H, next, -1, { ...st, mode: 'karaoke' }, { y: st.y + gap / H, dim: 0.32, scale: 0.78 });
  } else {
    drawLine(ctx, W, H, line, t, st, {});
  }
  ctx.restore();
}

/** The opening hook: a short punchy text for the first seconds. */
export function drawHook(ctx, W, H, t, hook) {
  if (!hook.on || !hook.text.trim() || t < 0 || t > hook.dur) return;
  const f = FONTS[hook.font] || FONTS.oswald;
  const S = Math.min(W, H);
  const px = S * hook.size * f.scale;
  const a = Math.min(ease(t / 0.22), 1 - ease((t - (hook.dur - 0.3)) / 0.3));
  const slide = (1 - ease(t / 0.28)) * px * 0.6;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = fontStr(f, px);
  setLetterSpacing(ctx, px * 0.02);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const lines = hook.text.trim().toUpperCase().split(/\n/);
  const maxW = W * 0.84;
  const rows = [];
  for (const l of lines) {
    let row = '';
    for (const w of l.split(/\s+/)) {
      const test = row ? `${row} ${w}` : w;
      if (ctx.measureText(test).width > maxW && row) { rows.push(row); row = w; } else row = test;
    }
    if (row) rows.push(row);
  }
  const rh = px * 1.25;
  const cy = hook.y * H + slide;
  rows.forEach((row, i) => {
    const y = cy + (i - (rows.length - 1) / 2) * rh;
    const w = ctx.measureText(row).width;
    if (hook.mode === 'pill') {
      ctx.fillStyle = hook.bg;
      const pad = px * 0.32;
      ctx.beginPath();
      (ctx.roundRect ? ctx.roundRect(W / 2 - w / 2 - pad, y - px * 0.62, w + pad * 2, px * 1.24, px * 0.22) : ctx.rect(W / 2 - w / 2 - pad, y - px * 0.62, w + pad * 2, px * 1.24));
      ctx.fill();
      ctx.fillStyle = hook.color;
      ctx.fillText(row, W / 2, y);
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = px * 0.16;
      ctx.lineJoin = 'round'; ctx.lineWidth = px * 0.1; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(row, W / 2, y);
      ctx.fillStyle = hook.bg;
      ctx.fillText(row, W / 2, y);
    }
  });
  ctx.restore();
}
