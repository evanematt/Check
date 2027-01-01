// Стіл дурня. Кожна відкрита карта (рука, стіл, козир) це один елемент у шарі #dCards, позицію задає transform,
// тому карта сама перелітає з руки на стіл, у біту або до того, хто бере. X: помічники з app.js.
const DurakUI = X => {
  const { $, text, put, esc, fx, plural } = X, els = new Map(), SU = '♠♥♦♣', nm = c => Art.RK[c >> 2] + SU[c & 3];
  let v = null, sel = [], tgt = -1, G = null, drag = null, gid = '', mv = 0;
  const val = c => (c >> 2) + ((c & 3) === (v.trump & 3) ? 20 : 0) , order = a => [...a].sort((x, y) => val(x) - val(y) || (x & 3) - (y & 3));
  const me = () => v.seats[v.me], mine = () => { const m = me(); return m && m.cards ? order(m.cards) : []; };
  const legal = () => X.busy() ? null : v.legal, name = i => v.seats[i] ? esc(v.seats[i].name) : '';
  const beats = c => { const l = legal(), b = l && l.role === 'def' && l.beat.find(q => q[0] === c); return b ? b[1] : []; };
  const moves = c => { const l = legal(); return !!(l && l.move && l.move.includes(c)); };
  const can = c => { const l = legal(); return !!l && (l.role === 'def' ? beats(c).length > 0 || moves(c) : l.put.includes(c)); };

  /* ---------- місця ---------- */
  function geo() {
    const W = $('stage').clientWidth, H = $('stage').clientHeight, wide = X.wide(), n = v.table.length, N = mine().length;
    const hw = wide === 2 ? Math.min(H * .3, 90) : wide ? Math.min(H * .2, 120) : Math.min(W * .2, H * .155, 110), hh = hw * 1.4;
    const span = Math.min(W - 28, wide ? 900 : 1e4), rows = N > 1 && (span - hw) / (N - 1) < 25 ? 2 : 1, per = Math.ceil(N / rows), step = per > 1 ? Math.min(hw * .8, (span - hw) / (per - 1)) : 0, gap = hw * .62;
    const base = H - hh * (wide === 2 ? .64 : 1) - (wide === 2 ? 0 : 14), top = base - (rows - 1) * gap, yT = H * (wide === 2 ? (n > 3 ? .3 : .2) : wide ? .37 : .42), yB = top - hw * .24;
    const cols = wide ? Math.max(1, n) : n <= 3 ? Math.max(1, n) : n === 4 ? 2 : 3, lines = Math.max(1, Math.ceil(n / cols));
    const tw = Math.min(wide ? Math.min(H * (wide === 2 ? .25 : .19), 104) : W * .2, (yB - yT) / (lines * 1.72 + (lines - 1) * .06), W * (wide ? .56 : .94) / (cols * 1.46)), cy = (yT + yB) / 2;
    const dw = wide ? Math.min(H * .13, 62) : Math.min(W * .115, H * .08, 60), dx = wide ? W * .2 : W / 2, dy = wide ? H * .56 : H * .315;
    return { W, H, hw, hh, rows, per, step, gap, base, top, cols, lines, tw, cy, dw, dx, dy, N, n };
  }
  const slot = (k, b) => { const { W, cols, lines, tw, cy, n } = G, r = k / cols | 0, inRow = r === lines - 1 ? n - r * cols : cols; return { x: W / 2 + (k % cols - (inRow - 1) / 2) * 1.46 * tw + (b ? .13 : -.13) * tw, y: cy + (r - (lines - 1) / 2) * 1.78 * tw + (b ? .15 : -.15) * tw, r: b ? 9 : -4, w: tw, z: 10 + k * 2 + (b ? 1 : 0) }; };
  const inHand = (i, c) => { const { W, hw, hh, rows, per, step, gap, base, N } = G, r = rows === 2 && i >= per ? 1 : 0, cnt = rows === 1 ? N : r ? N - per : per, k = (r ? i - per : i) - (cnt - 1) / 2, a = cnt > 1 ? k / ((cnt - 1) / 2) : 0;
    return { x: W / 2 + k * step, y: base + hh / 2 - (rows === 2 && !r ? gap : 0) + a * a * hw * .1 - (sel.includes(c) ? hw * .24 : 0), r: a * Math.min(9, cnt * 1.3), w: hw, z: 40 + i }; };
  const seatAt = i => { const s = v.seats[i], el = s && X.seatOf(s.id); if (!el) return { x: G.W / 2, y: G.H + 60, r: 0, w: G.hw * .6, z: 90 }; const a = el.querySelector('.av').getBoundingClientRect(), b = $('stage').getBoundingClientRect(); return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top, r: 20, w: a.width * .4, z: 90 }; };
  const set = (el, p, ms, dl = 0) => { const st = el.style; st.transition = ms ? `transform ${ms}ms cubic-bezier(.25,.8,.25,1) ${dl}ms,opacity ${ms}ms ${dl}ms,filter .2s` : 'none'; st.zIndex = p.z; st.transform = `translate(${p.x - G.hw / 2}px,${p.y - G.hh / 2}px) rotate(${p.r}deg) scale(${p.w / G.hw})`; st.opacity = p.o ?? 1; };

  function lay(old, ms = 420) {
    G = geo(); const L = $('dCards'), want = new Map(), hand = mine(), l = legal(); L.style.setProperty('--hw', G.hw + 'px');
    if (v.deck > 0) want.set(v.trump, { x: G.dx + G.dw * .62, y: G.dy, r: 90, w: G.dw, z: 1 });
    v.table.forEach(([a, b], k) => { want.set(a, slot(k)); if (b !== null) want.set(b, slot(k, 1)); });
    hand.forEach((c, i) => want.set(c, inHand(i, c)));
    // те, що зникає: біта летить убік, забрані карти до того, хто бере
    const was = old ? new Set(old.table.flat()) : new Set();
    for (const [c, el] of els) if (!want.has(c)) {
      els.delete(c); const to = was.has(c) && old.taking ? { ...seatAt(old.def), o: 0 } : was.has(c) && old.gid === v.gid ? { x: G.W + G.hw, y: G.cy, r: 80, w: G.tw, z: 5 } : { x: G.dx, y: G.dy, r: 0, w: G.dw, z: 0, o: 0 };
      set(el, to, ms); setTimeout(() => el.remove(), ms + 60);
    }
    let k = 0; const from = old && old.gid === v.gid && old.turn >= 0 ? old.turn : -1;
    for (const [c, p] of want) {
      let el = els.get(c), dl = 0;
      if (!el) {
        const t = document.createElement('div'); t.innerHTML = Art.card(c); el = t.firstChild; els.set(c, el); L.append(el);
        if (ms) { const h = p.z >= 40; if (h) dl = k++ * 60; set(el, h || c === v.trump && p.z === 1 ? { x: G.dx, y: G.dy, r: 0, w: G.dw, z: p.z, o: 0 } : { ...seatAt(from), z: p.z }, 0); el.offsetWidth; }
      }
      const h = p.z >= 40, ok = h && !!l && can(c), u = p.z < 40 && p.z >= 10 && !(p.z & 1) ? (p.z - 10) / 2 : -1;
      el.classList.toggle('no', h && !!l && !ok); el.classList.toggle('mineC', h); el.classList.toggle('win', h ? sel.includes(c) : u >= 0 && u === tgt && !!l && l.role === 'def' && v.table[u][1] === null && l.beat.length > 0 && v.table.filter(q => q[1] === null).length > 1);
      if (ok) { el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-pressed', sel.includes(c)); } else { el.setAttribute('role', 'img'); el.removeAttribute('tabindex'); el.removeAttribute('aria-pressed'); }
      if (!drag || drag.c !== c) set(el, p, ms, dl);
    }
    // колода
    const D = $('dDeck'); D.style.transform = `translate(${G.dx}px,${G.dy}px)`; D.style.setProperty('--w', G.dw + 'px');
    put(D, v.trump < 0 ? '' : `${v.deck > 1 ? Art.back().repeat(Math.min(3, Math.ceil(v.deck / 8))) : ''}${v.deck ? `<span>${v.deck}</span>` : `<i class="su s${v.trump & 3}" style="--m:${((13 + (v.trump & 3)) / 16 * 100).toFixed(2)}%"></i><em>Козир</em>`}`);
    D.setAttribute('aria-label', v.trump < 0 ? '' : `У колоді ${v.deck}, козир ${Art.RK[v.trump >> 2]}`);
    const S = $('dSlot'), hint = !v.table.length && v.phase === 'play' && v.att === v.me; S.hidden = !hint;
    if (hint) { S.style.cssText = `left:${G.W / 2 - G.tw * .5}px;top:${G.cy - G.tw * .7}px;width:${G.tw}px;height:${G.tw * 1.4}px`; }
    $('dMe').style.top = G.top - G.hw * .3 + 'px';
  }

  /* ---------- вибір і хід ---------- */
  function sync() { const l = legal(); sel = l ? sel.filter(can) : []; if (l && l.role === 'def') { const open = v.table.map((p, k) => p[1] === null ? k : -1).filter(k => k >= 0), ks = sel.length ? beats(sel[0]) : []; if (ks.length ? !ks.includes(tgt) : !open.includes(tgt)) tgt = ks.length ? ks[0] : open[0]; } else tgt = -1; }
  const redraw = () => { sync(); lay(v, 200); X.dock(); };
  function nope(c) { const e = els.get(c); if (e && !X.calm()) e.animate([{ translate: '0' }, { translate: '-6px' }, { translate: '6px' }, { translate: '0' }], 180); }
  function tap(c) {
    const l = legal(); if (!l) return; if (!can(c)) { sel = []; nope(c); return redraw(); }
    if (sel.includes(c)) return play();
    if (l.role === 'def') { sel = [c]; const ks = beats(c); if (ks.length && !ks.includes(tgt)) tgt = ks[0]; }
    else if (sel.length && sel.length < l.room && (l.role === 'add' || sel[0] >> 2 === c >> 2)) sel.push(c); else sel = [c];
    fx('card'); redraw();
  }
  function play() {
    const l = legal(); if (!l || !sel.length) return; const c = sel[0];
    if (l.role !== 'def') X.act('put', [...sel]); else if (beats(c).includes(tgt)) X.act('beat', [c, tgt]); else if (moves(c)) X.act('move', c);
  }
  function move() { const l = legal(); if (!l || !l.move.length) return; X.act('move', sel.length && moves(sel[0]) ? sel[0] : order(l.move)[0]); }
  function drop(c, x, y) {
    const l = legal(); if (!l || !can(c)) return false; if (!sel.includes(c)) sel = [c];
    if (l.role === 'def') {
      const near = v.table.map((p, k) => { const s = slot(k); return [Math.hypot(s.x - x, s.y - y), k]; }).filter(q => q[0] < G.tw * 1.05).sort((a, b) => a[0] - b[0]).map(q => q[1]), ks = beats(c), hit = near.find(k => ks.includes(k));
      if (hit === undefined && moves(c)) { X.act('move', c); return true; } if (!ks.length) return false; tgt = hit ?? ks[0];
    }
    play(); return true;
  }
  const at = e => { const b = $('stage').getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  $('dCards').addEventListener('pointerdown', e => {
    const el = e.target.closest('.card'); if (!el || drag || e.button) return; const c = +el.dataset.c, h = el.classList.contains('mineC');
    if (!h) { const k = v.table.findIndex(p => p[0] === c || p[1] === c), l = legal(); if (l && l.role === 'def' && k >= 0 && v.table[k][1] === null) { if (sel.length && beats(sel[0]).includes(k)) { if (tgt === k) return play(); tgt = k; redraw(); } else if (!sel.length) { tgt = k; redraw(); } } return; }
    const [x, y] = at(e), i = mine().indexOf(c); drag = { c, x, y, el, p: inHand(i, c), id: e.pointerId, far: false }; try { el.setPointerCapture(e.pointerId); } catch {}
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return; const [x, y] = at(e); if (!drag.far && Math.hypot(x - drag.x, y - drag.y) < 9) return; if (!can(drag.c)) return;
    drag.far = true; set(drag.el, { ...drag.p, x: drag.p.x + x - drag.x, y: drag.p.y + y - drag.y, r: 0, z: 95 }, 0); $('dk').classList.toggle('over', y < G.top - 4);
  });
  const end = (e, off) => {
    if (!drag || e.pointerId !== drag.id) return; const g = drag, [x, y] = at(e); drag = null; $('dk').classList.remove('over'); if (!v || !els.has(g.c)) return;
    if (off) return redraw(); if (!g.far) return tap(g.c); if (y < G.top - 4 && drop(g.c, x, y)) return; redraw();
  };
  addEventListener('pointerup', e => end(e)); addEventListener('pointercancel', e => end(e, true));
  $('dCards').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const el = e.target.closest('.mineC'); if (el) { e.preventDefault(); e.stopPropagation(); tap(+el.dataset.c); } });
  $('stage').addEventListener('click', e => { if (v && sel.length && !e.target.closest('button,.card,.seat')) { sel = []; redraw(); } });

  /* ---------- підписи ---------- */
  function stat(s, i) {
    if (v.phase === 'over') return !s.in ? ['', ''] : v.result && v.result.fool === s.id ? ['Дурень', 'fold'] : s.place ? [s.place + ' місце', 'win'] : ['', ''];
    if (!s.in) return v.phase === 'play' ? ['Чекає', ''] : s.away ? ['Не тут', ''] : ['', ''];
    if (s.place) return [s.place + ' місце', 'win']; if (s.left || s.away) return ['Грає бот', ''];
    if (i === v.def) return v.taking ? ['Бере', 'fold'] : ['Захист', 'call']; if (i === v.att) return s.last === 'pass' ? ['Досить', ''] : ['Атака', 'raise'];
    return s.last === 'pass' ? ['Досить', ''] : s.last === 'put' ? ['Підкидає', 'raise'] : ['', ''];
  }
  const cards = n => plural(n, 'карта', 'карти', 'карт');
  function seat(el, s) {
    const i = v.seats.indexOf(s), over = v.phase === 'over', q = c => el.querySelector(c);
    text(q('.sk'), over ? s.fools ? 'Дурень ×' + s.fools : '' : s.in && !s.place ? cards(s.n) : ''); put(q('.mini'), Art.back().repeat(Math.min(3, s.n)));
    q('.mini').className = 'mini' + (s.n ? '' : ' away'); el.classList.toggle('gone', !s.in || (s.place > 0 && !over)); el.classList.toggle('won', over && s.place === 1); el.classList.toggle('act', v.turn === i);
  }

  function table(x, prev) {
    const p = prev && prev.kind === 'durak' && prev.gid === x.gid && prev.hand === x.hand && prev.phase !== 'lobby' ? prev : null; v = x;
    if (gid !== v.gid + v.hand) { gid = v.gid + v.hand; sel = []; for (const e of els.values()) e.remove(); els.clear(); }
    if (mv !== v.mv) { mv = v.mv; sel = []; } sync();
    lay(p, X.calm() || document.hidden ? 0 : 420);
    // журнал і звуки
    const log = X.log, was = p ? new Set(p.table.flat()) : new Set(), who = p ? name(p.turn) : '';
    if (!p && v.phase === 'play') { log.push('<b>Партія</b>'); fx('card', 6); if (v.first) log.push(`Ходить ${name(v.att)}${v.first.why === 'low' ? ': найменший козир' : ''}`); }
    let n = 0; if (p) for (const [a, b] of v.table) { if (!was.has(a)) { n++; log.push(`${who}: ${nm(a)}`); } if (b !== null && !was.has(b)) { n++; log.push(`${who} бʼє: ${nm(b)}`); } }
    if (n) fx('card', Math.min(3, n)); if (p && v.taking && !p.taking) log.push(name(v.def) + ' бере'); if (p && p.table.length && !v.table.length) { if (!p.taking) log.push('Біта'); fx(p.taking ? 'card' : 'check', 2); }
    const m = me(); if (m && m.place === 1 && !(p && p.seats[p.me] && p.seats[p.me].place)) fx('win');
    if (v.phase === 'over' && !(p && p.phase === 'over')) log.push(v.result && v.result.fool ? 'Дурень: ' + esc((v.seats.find(s => s.id === v.result.fool) || {}).name || '') : 'Нічия');
    // напис посередині
    const f = v.result && v.seats.find(s => s.id === v.result.fool), M = $('dMsg');
    put(M, v.phase === 'over' ? f ? `<small>Цього разу дурень</small><b>${f === m ? 'Ти' : esc(f.name)}</b>` : '<small>Дурня нема</small><b>Нічия</b>' : v.phase === 'play' && !v.bouts && !v.table.length && v.att !== v.me ? `<small>${v.first && v.first.why === 'low' ? 'Найменший козир має' : 'Перший хід'}</small><b>${name(v.att)}</b>` : '');
    M.style.top = G.cy + 'px'; M.classList.toggle('red', !!f && f === m);
  }

  const btn = (id, cls, ic, txt, off) => `<button class="a ${cls}" data-do="${id}" ${off ? 'disabled' : ''}><span>${Art.icon(ic)}</span>${txt}</button>`;
  // Рядок над кнопками, кнопки, ключ
  function dock(boss) {
    const l = legal(), m = me(), tm = t => `<span class="tm">${t}${v.left ? ' <i></i>' : ''}</span>`, msg = (t, b = '') => `<div class="msg"><p>${t}</p>${b}</div>`, B = (id, cls, t) => `<button class="${cls}" data-do="${id}">${t}</button>`;
    if (l) {
      const many = sel.length > 1 ? ': ' + cards(sel.length) : '', key = 'd' + v.mv + sel + '|' + tgt;
      if (l.role === 'att') return [tm('Твій хід'), `<div class="acts one">${btn('dplay', 'c', 'hit', sel.length ? 'Походити' + many : 'Обери карту', !sel.length)}</div>`, key];
      if (l.role === 'add') return [tm(v.taking ? 'Докинеш?' : 'Підкинеш?'), `<div class="acts duo">${btn('dpass', 'f', 'check', 'Досить')}${btn('dplay', 'c', 'hit', (v.taking ? 'Докинути' : 'Підкинути') + many, !sel.length)}</div>`, key];
      const hit = sel.length && beats(sel[0]).includes(tgt);
      return [tm('Відбивайся'), `<div class="acts ${l.move.length ? '' : 'duo'}">${btn('dtake', 'f', 'take', 'Беру')}${btn('dplay', 'c', 'hit', l.beat.length ? 'Побити' : 'Нема чим', !hit)}${l.move.length ? btn('dmove', 'r', 'next', 'Перевести') : ''}</div>`, key];
    }
    if (v.phase === 'over') return ['', msg(boss ? m && m.place === 1 ? 'Карти скинуто раніше за всіх' : 'Зіграємо ще?' : 'Хост може почати ще одну партію', boss ? `<div class="two">${B('restart', 'pill', 'Ще партія')}${B('quit', 'btn', 'Вийти')}</div>` : B('quit', 'btn', 'Вийти')), 'dover' + boss + (m && m.place)];
    if (m && m.away) return ['', msg('Кілька ходів минули без тебе, тож зараз за тебе грає бот', B('back', 'pill', 'Повернутись за стіл')), 'daway'];
    if (v.phase === 'wait') return ['', msg('Чекаємо, поки хтось повернеться за стіл', B('share', 'pill', 'Запросити')), 'dwait'];
    if (m && !m.in) return ['', msg('Сядеш у гру з наступної партії'), 'dnext'];
    const t = v.turn, bar = v.pend === 'bito' ? 'Біта' : t < 0 || t === v.me ? '' : `${t === v.def ? 'Відбивається' : v.table.length ? 'Думає, чи підкинути' : 'Ходить'} <b>${name(t)}</b>`;
    if (m && m.place) return [bar, msg('Карт у тебе нема, тож дурень не ти. Дограють інші'), 'dfree'];
    const s = v.pend === 'bito' ? 'Усе побито' : v.taking ? v.def === v.me ? 'Береш карти' : `${name(v.def)} бере карти` : v.def === v.me ? 'Тебе атакують' : v.att === v.me ? `Твоя атака. Захист: ${name(v.def)}` : `Атака: ${name(v.att)}. Захист: ${name(v.def)}`;
    return [bar, msg(s), 'dmsg' + s];
  }
  function clear() { for (const e of els.values()) e.remove(); els.clear(); gid = ''; sel = []; drag = null; v = null; }
  function key(k) { const l = legal(); if (!l) return; if (k === 'Enter' || k === 'KeyC') play(); else if (k === 'KeyF') l.role === 'def' ? X.act('take') : l.role === 'add' && X.act('pass'); else if (k === 'KeyR' && l.move) move(); else if (k === 'Escape' && sel.length) { sel = []; redraw(); } }

  return { see: x => { v = x; }, table, seat, stat, dock, clear, key, relay: () => v && $('game').classList.contains('dur') && lay(v, 0), DO: { dplay: play, dmove: move, dtake: () => X.act('take'), dpass: () => X.act('pass') } };
};
