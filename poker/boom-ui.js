// Стіл гри «Рвоне»: три полиці з банками, рука, підказки. Картки руки живуть у шарі #bCards, позицію задає transform. X: помічники з app.js.
const BoomUI = X => {
  const { $, text, put, esc, fx, plural } = X, els = new Map(), B = Boom, T = B.T;
  const NAME = ['Здута банка', 'Закатка', 'Ліхтарик', 'Стук', 'Тихцем', 'Ще одну', 'Землетрус', 'Мінька', 'Огірки', 'Помідори', 'Варення', 'Компот', 'Гриби'];
  const WHAT = ['', 'Спрацює сама, коли візьмеш здуту банку', 'Покаже тобі крайню банку на кожній полиці', 'Обери полицю й дізнайся, скільки там здутих', 'Пропусти одну банку й нічого не бери', 'Твій хід закінчено, а наступний бере на банку більше', 'Усі банки перемішаються по полицях', 'Поміняйся з кимось усіма картками'];
  const shelfName = i => (G && G.low ? ['ліва', 'середня', 'права'] : ['верхня', 'середня', 'нижня'])[i], jars = n => plural(n, 'банка', 'банки', 'банок'), cards = n => plural(n, 'картка', 'картки', 'карток');
  const pic = (t, cls = '') => `<i class="bp ${cls}" style="background-position:${t % 8 / 7 * 100}% ${(t / 8 | 0) * 100}%"></i>`;
  const card = (c, cls = '') => `<div class="card bc ${cls}" data-c="${c}" role="img" aria-label="${NAME[T(c)]}">${pic(T(c))}<em>${NAME[T(c)]}</em></div>`;
  let v = null, sel = [], sh = -1, aim = false, G = null, gid = '', mv = 0, seen = 0, tm = 0;
  const me = () => v.seats[v.me], mine = () => { const m = me(); return m && m.cards ? [...m.cards].sort((a, b) => a - b) : []; };
  const legal = () => X.busy() ? null : v.legal, by = id => v.seats.find(s => s.id === id), name = id => id === (me() || {}).id ? 'Ти' : esc((by(id) || {}).name || '');
  const combo = () => sel.length ? B.combo(sel) : null;
  const foes = m => v.seats.filter((s, i) => i !== v.me && B.alive(s) && (m.a !== 'pull' || s.n > 0));
  const ready = () => { const m = combo(); return !!m && (m.to === 'shelf' ? sh >= 0 && v.shelves[sh] > 0 : m.to !== 'seat' || foes(m).length > 0); };

  /* ---------- місця ---------- */
  function geo() {
    const W = $('stage').clientWidth, H = $('stage').clientHeight, wide = X.wide(), N = mine().length, n = v.seats.length - (v.me >= 0 ? 1 : 0), low = wide === 2;
    const hw = low ? Math.min(H * .32, 84) : wide ? Math.min(H * .19, 112) : Math.min(W * .22, H * .15, 100), hh = hw * 1.4, span = Math.min(W - 28, wide ? 860 : 1e4), rows = N > 1 && (span - hw) / (N - 1) < hw * .36 ? 2 : 1, per = Math.ceil(N / rows), step = per > 1 ? Math.min(hw * .92, (span - hw) / (per - 1)) : 0, gap = hw * .5;
    const base = H - hh * (low ? .62 : 1) - (low ? 0 : 12), top = base - (rows - 1) * gap, a = Math.max(42, Math.min(W * .17, H * .125, 104));
    let y0 = low ? H * .4 : (wide ? .01 : n > 3 ? .25 : n === 3 ? .12 : .03) * H + a + 62, y1 = top - (low ? 4 : 40) - hw * .1, lw = low ? Math.min(W * .4, 420) : Math.min(W - 28, wide ? W * .46 : 1e4, 470), rh = low ? y1 - y0 : Math.min((y1 - y0) / 3, 84);
    if (!wide && rh < 42) { y0 = H * .01 + a + 56; lw = W * .46; rh = Math.min((y1 - y0) / 3, 60); } // тісно: полиці стають між боковими гравцями
    return { W, H, hw, hh, rows, per, step, gap, base, top, N, low, lw, rh, y0: y0 + (low ? 0 : Math.max(0, (y1 - y0 - rh * 3) / 2)), y1 };
  }
  const at = (i, c) => { const { W, hw, hh, rows, per, step, gap, base, N } = G, r = rows === 2 && i >= per ? 1 : 0, cnt = rows === 1 ? N : r ? N - per : per, k = (r ? i - per : i) - (cnt - 1) / 2, a = cnt > 1 ? k / ((cnt - 1) / 2) : 0; return { x: W / 2 + k * step, y: base + hh / 2 - (rows === 2 && !r ? gap : 0) + a * a * hw * .06 - (sel.includes(c) ? hw * .2 : 0), r: a * Math.min(5, cnt), z: (sel.includes(c) ? 65 : 40) + i }; };
  const mid = el => { if (!el) return { x: G.W / 2, y: G.H + 40 }; const a = el.getBoundingClientRect(), b = $('stage').getBoundingClientRect(); return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top }; };
  const seatAt = id => { const el = X.seatOf(id); return mid(el && el.querySelector('.av')); }, edge = k => mid($('bShelf').querySelector(`[data-s="${k}"] .e`) || $('bShelf').children[k]);
  const set = (el, p, ms, dl = 0) => { const s = el.style; s.transition = ms ? `transform ${ms}ms cubic-bezier(.25,.8,.25,1) ${dl}ms,opacity ${ms}ms ${dl}ms,filter .2s` : 'none'; s.zIndex = p.z; s.transform = `translate(${p.x - G.hw / 2}px,${p.y - G.hh / 2}px) rotate(${p.r || 0}deg) scale(${p.s ?? 1})`; s.opacity = p.o ?? 1; };

  function lay(ms, from) {
    G = geo(); const L = $('bCards'), hand = mine(), l = legal(), want = new Set(hand); L.style.setProperty('--hw', G.hw + 'px');
    for (const [c, el] of els) if (!want.has(c)) { els.delete(c); el.classList.remove('win'); set(el, { x: G.W / 2, y: G.y0 + G.rh, z: 70, s: .7, o: 0 }, ms); setTimeout(() => el.remove(), ms + 60); }
    let k = 0; hand.forEach((c, i) => {
      let el = els.get(c), dl = 0; if (!el) { const t = document.createElement('div'); t.innerHTML = card(c); el = t.firstChild; els.set(c, el); L.append(el); if (ms) { dl = k++ * 60; set(el, { ...(from || { x: G.W / 2, y: G.y0 }), z: 90, s: .4, o: .2 }, 0); el.offsetWidth; } }
      el.classList.toggle('win', sel.includes(c)); el.classList.toggle('no', !!l && l.stage !== 'act'); el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-pressed', sel.includes(c)); set(el, at(i, c), ms, dl);
    });
    shelves(); $('dMeB').style.top = G.top - G.hw * .3 + 'px';
  }
  function shelves() {
    const S = $('bShelf'), l = legal(), m = combo(), k = v.know, on = !!l && (l.stage !== 'act' || !sel.length || !!m && m.to === 'shelf'); if (!v.shelves.length) return put(S, '');
    const gap = G.low ? 10 : 0, w = G.low ? (G.lw - gap * 2) / 3 : G.lw; S.style.cssText = `left:${(G.W - G.lw) / 2}px;top:${G.y0}px;width:${G.lw}px;--rh:${G.rh}px;gap:${gap}px`; S.classList.toggle('low', G.low);
    put(S, v.shelves.map((n, i) => {
      const t = k && k.top[i] !== null && n ? T(k.top[i]) : -1, b = k && n ? k.bad[i] : null, jw = Math.min(G.rh * .8, w * (G.low ? .36 : 1)), room = w - (G.low ? 34 : 74) - jw, st = n > 1 ? Math.min(jw * .7, room / (n - 1)) : 0, free = on && (n > 0 || l.stage === 'hide');
      return `<button class="shf${sh === i ? ' on' : ''}${t === 0 ? ' bad' : ''}" data-s="${i}" ${free ? '' : 'disabled'} aria-pressed="${sh === i}" aria-label="Полиця ${shelfName(i)}: ${jars(n)}${t >= 0 ? ', скраю ' + NAME[t].toLowerCase() : ''}${b !== null ? ', здутих ' + b : ''}"><span class="n">${n}${b !== null ? `<u class="${b ? 'r' : ''}">${pic(0)}${b}</u>` : ''}</span><span class="jr" style="--jw:${jw}px">${Array.from({ length: n }, (_, q) => `<b class="${q === n - 1 ? 'e' : ''}" style="right:${((n - 1 - q) * st).toFixed(1)}px">${pic(q === n - 1 && t >= 0 ? t : 13)}</b>`).join('')}</span></button>`;
    }).join(''));
    const H = $('bHint'); text(H, G.low ? '' : hint()); H.style.top = G.top - G.hw * .1 - 40 + 'px';
  }
  function hint() { // одна фраза: що буде, якщо натиснути
    const l = legal(), m = combo(), t = sel.length ? T(sel[0]) : -1; if (v.phase !== 'play' || v.pend) return '';
    if (aim) return m.a === 'pull' ? 'Торкнись того, у кого тягнеш картку' : m.a === 'feast' ? 'Торкнись того, хто візьме банку' : 'Торкнись того, з ким міняєшся';
    if (sel.length) return t < B.FOOD ? WHAT[t] : !m ? sel.length === 1 ? 'Дві однакові: тягнеш чужу картку. Три різні: хтось бере банку' : 'Треба дві однакові або три різні' : m.a === 'pull' ? 'Пара: тягнеш у когось картку навмання' : 'Застілля: хтось бере банку замість тебе';
    if (!l) return `Здутих у льоху: ${v.bads}`; if (l.stage === 'hide') return sh < 0 ? 'Закатка врятувала. Куди сховати здуту?' : `Ховаємо на полицю: ${shelfName(sh)}`;
    return sh >= 0 ? `Береш крайню банку, полиця ${shelfName(sh)}` : l.stage === 'must' ? 'Тебе пригощають: візьми одну банку' : `Зіграй картку або бери банку. Здутих: ${v.bads}`;
  }

  /* ---------- вибір і хід ---------- */
  const redraw = () => { lay(200); X.dock(); mark(); };
  const mark = () => { const m = aim && combo(), f = m ? foes(m).map(s => s.id) : []; for (const s of v.seats) { const e = X.seatOf(s.id); if (e) e.classList.toggle('aim', f.includes(s.id)); } };
  function tap(c) {
    aim = false; if (legal() && legal().stage === 'act') sh = -1;
    if (sel.includes(c)) { if (sel.length === 1 && T(c) < B.FOOD && ready() && legal() && legal().stage === 'act') return play(); sel = sel.filter(x => x !== c); }
    else sel = T(c) >= B.FOOD && sel.length && sel.length < 3 && T(sel[0]) >= B.FOOD ? [...sel, c] : [c];
    fx('card'); redraw();
  }
  function shelf(i) {
    const l = legal(); if (!l) return; const m = l.stage === 'act' ? combo() : null;
    if (m && m.to === 'shelf') { if (sh === i) return play(); sh = i; } else { if (sel.length) { sel = []; aim = false; } if (sh === i && l.stage !== 'hide') return take(); sh = i; }
    fx('check'); redraw();
  }
  const take = () => { const l = legal(); if (l && l.stage !== 'hide' && sh >= 0 && v.shelves[sh]) X.act('take', sh); };
  const hide = up => { const l = legal(); if (l && l.stage === 'hide' && sh >= 0) X.act('hide', [sh, up]); };
  function play(to) {
    const l = legal(), m = combo(); if (!l || l.stage !== 'act' || !ready()) return;
    if (m.to === 'seat' && !to) { const f = foes(m); if (f.length > 1) { aim = true; return redraw(); } to = f[0].id; }
    const x = [[...sel], m.to === 'shelf' ? sh : m.to === 'seat' ? to : undefined]; aim = false; X.act('play', x); mark();
  }
  function pick(s) { if (!v || !aim || !foes(combo()).some(f => f.id === s.id)) return false; play(s.id); return true; } // клік по гравцю, коли обираємо ціль
  $('bCards').addEventListener('click', e => { const el = e.target.closest('.card'); if (el && v && els.has(+el.dataset.c)) tap(+el.dataset.c); });
  $('bCards').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const el = e.target.closest('.card'); if (el) { e.preventDefault(); e.stopPropagation(); tap(+el.dataset.c); } });
  $('bShelf').addEventListener('click', e => { const b = e.target.closest('.shf'); if (b && !b.disabled) shelf(+b.dataset.s); });
  $('stage').addEventListener('click', e => { if (v && (sel.length || aim) && !e.target.closest('button,.card,.seat')) { sel = []; aim = false; redraw(); } });

  /* ---------- підписи ---------- */
  function stat(s, i) {
    if (v.phase === 'over') return !s.in ? ['', ''] : s.place === 1 ? ['Вижив', 'win'] : [s.place + ' місце', '']; if (!s.in) return v.phase === 'play' ? ['Чекає', ''] : s.away ? ['Не тут', ''] : ['', ''];
    if (s.place) return ['Рвонуло', 'fold']; if (i === v.turn) return v.pend ? ['Рвонуло', 'fold'] : v.stage === 'hide' ? ['Ховає', 'call'] : v.stage === 'must' ? ['Мусить брати', 'raise'] : [v.need > 1 ? 'Бере ' + v.need : 'Ходить', 'raise']; return s.away ? ['Грає бот', ''] : ['', ''];
  }
  function seat(el, s) { const i = v.seats.indexOf(s), q = c => el.querySelector(c), on = B.alive(s); text(q('.sk'), on ? cards(s.n) : ''); put(q('.mini'), Art.back().repeat(Math.min(3, s.n))); q('.mini').className = 'mini' + (s.n ? '' : ' away'); el.classList.toggle('gone', !s.in || s.place > 1); el.classList.toggle('won', s.place === 1); el.classList.toggle('act', v.turn === i); }

  function fly(t, a, b, ms = 520) { if (X.calm() || document.hidden) return; const e = document.createElement('div'); e.className = 'bfly'; e.innerHTML = pic(t); $('bFx').append(e); const p = (q, s) => `translate(${q.x}px,${q.y}px) translate(-50%,-50%) scale(${s})`; e.animate([{ transform: p(a, .8) }, { transform: p(b, .7), opacity: 1, offset: .85 }, { transform: p(b, .4), opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' }).onfinish = () => e.remove(); }
  function show(html, cls = '', ms = 1500) { const M = $('bMsg'); clearTimeout(tm); M.className = cls; M.innerHTML = html; M.style.top = G.y0 + (G.low ? G.rh / 2 : G.rh * 1.5) + 'px'; M.hidden = false; if (ms) tm = setTimeout(() => { M.hidden = true; }, ms); }
  // Подія: рядок у журнал, звук і картка посеред столу
  function event(e, live) {
    const w = name(e.by), self = e.by === (me() || {}).id, to = e.to && name(e.to), log = t => X.log.push(t), big = (sub, t) => show(`<div class="pl">${e.cs.map(c => card(c)).join('')}</div><small>${w}${sub ? ' · ' + sub : ''}</small>`, '', t);
    if (e.t === 'take') { log(`${w}: банка, полиця ${shelfName(e.s)}${e.c !== undefined ? ' (' + NAME[T(e.c)].toLowerCase() + ')' : ''}`); if (live) { fx('card'); if (!self) fly(13, edge(e.s), seatAt(e.by)); } }
    else if (e.t === 'saved') { log(`${w}: здута банка, але є закатка`); if (live) { fx('pop'); show(`${pic(0, 'big shake')}<b>Здута!</b><small>${self ? 'Закатка врятувала тебе' : w + ' рятується закаткою'}</small>`, '', 1900); } }
    else if (e.t === 'hide') { log(`${w}: здуту сховано, полиця ${shelfName(e.s)}`); if (live) { fx('check'); if (!self) fly(0, seatAt(e.by), edge(e.s)); } }
    else if (e.t === 'boom') { log(`${w}: рвонуло!`); if (live) { fx('boom'); show(`${pic(14, 'big bang')}<b>Рвонуло!</b><small>${self ? 'Закатки не було' : w + ' вилітає'}</small>`, 'red', 2100); if (!X.calm() && !document.hidden) $('stage').animate([{ translate: '0' }, { translate: '-9px 5px' }, { translate: '8px -6px' }, { translate: '-6px -3px' }, { translate: '4px 3px' }, { translate: '0' }], 480); if (navigator.vibrate) navigator.vibrate([40, 30, 120]); } }
    else if (e.t === 'left') log(`${w}: вихід з-за столу`);
    else {
      const you = e.to && e.to === (me() || {}).id, sub = e.t === 'pull' ? (you ? 'тягне картку в тебе' : 'тягне картку: ' + to) : e.t === 'feast' ? (you ? 'банку береш ти' : 'банку бере ' + to) : e.t === B.SWAP ? (you ? 'міняється з тобою' : 'міняється: ' + to) : e.t === B.KNOCK ? 'полиця ' + shelfName(e.s) : '';
      log(`${w}: ${e.t === 'pull' ? 'пара' : e.t === 'feast' ? 'застілля' : NAME[e.t].toLowerCase()}${sub ? ', ' + sub : ''}${e.c !== undefined ? ' (' + NAME[T(e.c)].toLowerCase() + ')' : ''}`);
      if (live) { fx(e.t === B.KNOCK ? 'check' : e.t === B.QUAKE ? 'pop' : 'card', 2); if (!self || e.t === B.QUAKE) big(sub, 1500); if (e.t === B.QUAKE && !X.calm()) $('bShelf').animate([{ rotate: '0deg' }, { rotate: '-3deg' }, { rotate: '3deg' }, { rotate: '-2deg' }, { rotate: '0deg' }], 520); }
    }
  }
  function table(x, prev) {
    const p = prev && prev.kind === 'boom' && prev.gid === x.gid && prev.hand === x.hand && prev.phase !== 'lobby' ? prev : null, id = x.gid + x.hand; v = x; let fresh = false;
    if (gid !== id) { gid = id; fresh = true; seen = 0; sel = []; sh = -1; aim = false; clearTimeout(tm); $('bMsg').hidden = true; for (const e of els.values()) e.remove(); els.clear(); }
    if (mv !== v.mv) { mv = v.mv; sh = -1; aim = false; const h = mine(); sel = v.turn === v.me && p && p.turn === v.me ? [] : sel.filter(c => h.includes(c)); }
    G = geo(); const news = v.evs.filter(e => e.n > seen), live = !fresh || !!p, got = news.find(e => e.c !== undefined && (e.by === (me() || {}).id)); if (v.evs.length) seen = v.evs[v.evs.length - 1].n;
    const from = got ? got.t === 'take' ? edge(got.s) : seatAt(got.to) : null;
    if (fresh && v.phase === 'play' && !v.bouts) { X.log.push('<b>Партія</b>'); fx('card', 5); }
    lay(X.calm() || document.hidden ? 0 : 420, from); mark();
    for (const e of news) event(e, live && e === news[news.length - 1]);
    const m = me(); if (v.phase === 'over' && v.result) { if (!(p && p.phase === 'over')) { X.log.push(`Останній за столом: ${name(v.result.won)}`); if (m && v.result.won === m.id) fx('win'); } show(`<small>Льох пережив</small><b>${m && v.result.won === m.id ? 'Ти' : esc((by(v.result.won) || {}).name || '')}</b>`, '', 0); }
  }

  const btn = (id, cls, ic, txt, off) => `<button class="a ${cls}" data-do="${id}" ${off ? 'disabled' : ''}><span>${Art.icon(ic)}</span>${txt}</button>`;
  function dock(boss) {
    const l = legal(), m = me(), t = x => `<span class="tm">${x}${v.left ? ' <i></i>' : ''}</span>${G && G.low ? `<small class="bh">${hint()}</small>` : ''}`, msg = (x, b = '') => `<div class="msg"><p>${x}</p>${b}</div>`, Q = (id, cls, x) => `<button class="${cls}" data-do="${id}">${x}</button>`;
    if (l) {
      const key = 'b' + v.mv + sel + '|' + sh + aim;
      if (l.stage === 'hide') return [t('Ховай банку'), `<div class="acts duo">${btn('bdeep', 'f', 'next', 'Кудись углиб', sh < 0)}${btn('bedge', 'c', 'take', 'Скраю', sh < 0)}</div>`, key];
      const grab = btn('btake', 'f', 'take', 'Взяти банку', sh < 0 || sel.length > 0); if (l.stage === 'must') return [t('Бери банку'), `<div class="acts one">${btn('btake', 'c', 'take', 'Взяти банку', sh < 0)}</div>`, key];
      if (aim) return [t('Кого обираєш?'), msg('Торкнись гравця за столом', Q('bno', 'btn', 'Передумати')), key];
      const c = combo(); return [t(l.need > 1 ? `Твій хід: ${jars(l.need)}` : 'Твій хід'), `<div class="acts duo">${grab}${btn('bplay', 'c', 'hit', !sel.length ? 'Зіграти картку' : c ? c.to === 'shelf' && sh < 0 ? 'Обери полицю' : c.a === 'pull' ? 'Потягнути' : c.a === 'feast' ? 'Пригостити' : 'Зіграти' : T(sel[0]) === B.LID ? 'Спрацює сама' : 'Замало карток', !ready())}</div>`, key];
    }
    if (v.phase === 'over') return ['', msg(boss ? m && m.place === 1 ? 'Усі банки рвонули не в тебе' : 'Зіграємо ще?' : 'Хост може почати ще одну партію', boss ? `<div class="two">${Q('restart', 'pill', 'Ще партія')}${Q('quit', 'btn', 'Вийти')}</div>` : Q('quit', 'btn', 'Вийти')), 'bover' + boss + (m && m.place)];
    if (m && m.away) return ['', msg('Кілька ходів минули без тебе, тож зараз за тебе грає бот', Q('back', 'pill', 'Повернутись за стіл')), 'baway'];
    if (v.phase === 'wait') return ['', msg('Чекаємо, поки хтось повернеться за стіл', Q('share', 'pill', 'Запросити')), 'bwait']; if (m && !m.in) return ['', msg('Сядеш у гру з наступної партії'), 'bnext'];
    const s = v.seats[v.turn], bar = v.turn < 0 || v.turn === v.me ? '' : `${v.stage === 'hide' ? 'Ховає банку' : v.stage === 'must' ? 'Бере банку' : 'Ходить'} <b>${esc(s.name)}</b>`;
    if (m && m.place) return [bar, msg('Тебе рвонуло. Дограють інші'), 'bout']; const k = v.need > 1 && v.turn === v.main && v.turn !== v.me ? `Має взяти ${jars(v.need)}` : 'Торкнись картки, щоб згадати, що вона робить'; return [bar, msg(k), 'bmsg' + k];
  }
  function clear() { for (const e of els.values()) e.remove(); els.clear(); gid = ''; sel = []; sh = -1; aim = false; v = null; seen = 0; clearTimeout(tm); $('bMsg').hidden = true; $('bFx').innerHTML = ''; }
  function key(k) { const l = legal(); if (!l) return; const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(k); if (n >= 0) { if (v.shelves[n] || l.stage === 'hide') shelf(n); } else if (k === 'Enter' || k === 'KeyC') l.stage === 'hide' ? hide(true) : sel.length ? play() : take(); else if (k === 'KeyF') l.stage === 'hide' ? hide(false) : take(); else if (k === 'Escape') { sel = []; aim = false; sh = -1; redraw(); } }

  return { see: x => { v = x; }, table, seat, stat, dock, clear, key, pick, card, NAME, WHAT, relay: () => v && $('game').classList.contains('boo') && lay(0), DO: { btake: take, bplay: () => play(), bdeep: () => hide(false), bedge: () => hide(true), bno: () => { aim = false; redraw(); } } };
};
