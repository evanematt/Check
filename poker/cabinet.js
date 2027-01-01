// Кабінет гравця: візитка з редактором, фішки з фізикою, календар марок, гаманець друзів. Плюс підсумок партії й вручення фішки.
const Cabinet = (() => {
  const $ = id => document.getElementById(id), { esc, dd } = Look, calm = matchMedia('(prefers-reduced-motion:reduce)');
  const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u2009');
  const plural = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);
  const MON = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
  const MONG = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
  const TABS = [['Card', 'Візитка'], ['Chips', 'Фішки'], ['Cal', 'Календар'], ['Fr', 'Друзі']];
  let X = null, tab = 'Card', stop = null, edit = null;
  const mine = () => Me.card(X.who());
  const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n), dir = n => n > 0 ? 'up' : n < 0 ? 'dn' : '';
  // цикл анімації, що сам зупиняється, коли елемент зник; f повертає true, коли можна заснути
  function loop(el, f) {
    let id = 0, last = 0, dead = false;
    const go = t => { id = 0; if (dead || !el.isConnected) return; const dt = Math.min(.032, (t - (last || t - 16)) / 1000); last = t; if (f(dt)) { last = 0; return; } id = requestAnimationFrame(go); };
    const wake = () => { if (!id && !dead) id = requestAnimationFrame(go); }; wake();
    return { wake, stop() { dead = true; cancelAnimationFrame(id); } };
  }

  /* ---------- каркас ---------- */
  function init(x) {
    X = x; $('meBack').innerHTML = Art.icon('back'); $('meShare').innerHTML = Art.icon('share');
    $('meBack').onclick = () => { if (edit) return endEdit(); if (wallet && wallet.back()) return; close(); X.home(); };
    $('meShare').onclick = shareMe;
    $('meNav').innerHTML = '<i></i>' + TABS.map(([k, t]) => `<button role="tab" data-t="${k}">${t}</button>`).join('');
    $('meNav').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.t !== tab) show(b.dataset.t); };
    addEventListener('resize', () => { if ($('me').classList.contains('on') && !edit) show(tab); });
  }
  const isOpen = () => $('me').classList.contains('on');
  function open(t = 'Card') { X.screen('me'); show(t); }
  function close() { if (stop) stop(); stop = null; edit = null; $('meNav').classList.remove('hide'); }
  function show(t) {
    if (stop) stop(); stop = null; edit = null; tab = t; $('meNav').classList.remove('hide');
    for (const [k] of TABS) { const el = $('t' + k); el.classList.toggle('on', k === t); if (k !== t) el.innerHTML = ''; }
    $('meTitle').textContent = TABS.find(x => x[0] === t)[1]; $('meShare').classList.toggle('ghost', t !== 'Card' || X.inClaude);
    for (const b of $('meNav').querySelectorAll('button')) { const on = b.dataset.t === t; b.setAttribute('aria-selected', on); if (on) { const i = $('meNav').firstChild; i.style.width = b.offsetWidth + 'px'; i.style.transform = `translateX(${b.offsetLeft}px)`; } }
    badge(); $('t' + t).scrollTop = 0; stop = { Card: tabCard, Chips: tabChips, Cal: tabCal, Fr: tabFr }[t]($('t' + t)) || null;
  }
  const badge = () => { const n = Object.keys(Me.d.reqs).length; for (const b of document.querySelectorAll('[data-t=Fr],#who')) b.classList.toggle('new', n > 0); };
  const refresh = () => { badge(); if (isOpen() && !edit && !(tab === 'Fr' && wallet && wallet.busy())) show(tab); };
  const myUrl = () => X.url('u-' + Me.d.code);
  const shareMe = () => X.share('Моя візитка в «Полупокєрі». Додавай у друзі: ' + Me.d.code, myUrl());

  /* ---------- візитка, яку можна крутити ---------- */
  const back = c => `<div class="vback"><div><small>Код для друзів</small><b>${esc(c.code || '······')}</b></div><div class="r"><span><small>Ранг</small><br>${Me.rank(c.elo)}</span><span><small>Перемог</small><br>${c.wins}</span><span class="bars"></span></div></div>`;
  function flipper(root) { // тягнеш: крутиться слідом, тап: перевертає
    const box = root.querySelector('.flip'), el = box.firstElementChild; let ry = calm.matches ? 0 : -70, rx = 0, vy = 0, goal = 0, tx = 0, drag = null, moved = 0;
    const paint = () => { el.classList.toggle('turned', Math.cos(ry * Math.PI / 180) < 0); el.style.setProperty('--ry', ry.toFixed(2)); el.style.setProperty('--rx', rx.toFixed(2)); el.style.setProperty('--gx', (60 - ((ry % 360) * 2.2)).toFixed(1)); };
    const L = loop(box, dt => {
      if (!drag) { vy += ((goal - ry) * 90 - vy * 11) * dt; ry += vy * dt; } rx += (tx - rx) * Math.min(1, dt * 10); paint();
      return !drag && Math.abs(goal - ry) < .05 && Math.abs(vy) < .1 && Math.abs(tx - rx) < .05;
    });
    paint();
    box.onpointerdown = e => { if (edit) return; drag = { x: e.clientX, r: ry, lx: e.clientX, t: performance.now() }; moved = 0; box.setPointerCapture(e.pointerId); };
    box.onpointermove = e => {
      if (edit) return; const b = box.getBoundingClientRect(); tx = -((e.clientY - b.top) / b.height - .5) * 12; L.wake();
      if (drag) { const now = performance.now(), d = e.clientX - drag.x; moved = Math.max(moved, Math.abs(d)); const n = drag.r + d * .55; vy = (n - ry) / Math.max(.008, (now - drag.t) / 1000); drag.t = now; ry = n; }
      else if (e.pointerType === 'mouse') goal = Math.round(goal / 180) * 180 + ((e.clientX - b.left) / b.width - .5) * 16;
    };
    const up = () => { if (!drag) return; drag = null; const base = Math.round(goal / 180) * 180; goal = moved < 6 ? base + 180 : Math.round((ry + Math.max(-400, Math.min(400, vy)) * .18) / 180) * 180; tx = 0; L.wake(); X.fx('card'); };
    box.onpointerup = box.onpointercancel = up; box.onpointerleave = () => { if (drag || edit) return; tx = 0; goal = Math.round(goal / 180) * 180; L.wake(); };
    box.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goal = Math.round(goal / 180) * 180 + 180; L.wake(); } };
    return { stop: L.stop, front() { goal = Math.round(ry / 360) * 360; tx = 0; L.wake(); } };
  }

  function tabCard(root) {
    const d = Me.d, c = mine(), i = Me.RANKS.findIndex(r => r[0] > d.elo), nx = Me.RANKS[i], lo = i > 0 ? Me.RANKS[i - 1][0] : 0;
    const f = (l, v) => `<div><small>${l}</small><b>${v}</b></div>`;
    root.innerHTML = `<div class="flip" tabindex="0" role="button" aria-label="Візитка. Натисни, щоб перевернути"><div><div id="vFront">${Look.cardHtml(c)}</div>${back(c)}</div></div>
      <div id="vBelow"><div class="two" style="margin-top:16px"><button class="pill" id="vEdit">${Art.icon('pen')}Змінити</button><button class="btn" id="vChip">${d.look.chip ? dd(Look.chipOf(d.look.chip).i, '', 'width:32px') : ''}Фішка</button></div>
      <div class="elo"><div><small>Рейтинг Ело</small><b id="eloN">${d.elo}</b></div><div class="fl ${d.streak ? '' : 'zero'}">${dd(25)}<span>${d.streak ? 'Стрік<br>' + plural(d.streak, 'перемога', 'перемоги', 'перемог') : 'Стріку<br>поки нема'}</span></div></div>
      <div class="next"><span>${Me.rank(d.elo)}</span><span>${nx ? `${nx[1]} з ${nx[0]}` : 'Вищого рангу нема'}</span></div><div class="pr" style="width:100%"><i style="width:${nx ? Math.max(3, (d.elo - lo) / (nx[0] - lo) * 100) : 100}%"></i></div>
      ${d.hist.length > 1 ? '<div class="spark" id="spark"></div>' : '<p class="note" style="padding:16px 0 18px">Рейтинг змінюється після кожної партії. Зіграй дві, і тут зʼявиться крива.</p>'}
      <div class="facts" ${d.hist.length > 1 ? 'style="margin-top:18px"' : ''}>${f('Партій', num(d.games))}${f('Перемог', num(d.wins))}${f('Кращий стрік', d.best)}${f('Роздач', num(d.hands))}${f('Забрано банків', num(d.taken))}${f('Рекордний банк', num(d.big))}${d.durak.g ? f('Партій у дурня', num(d.durak.g)) + f('Без карт першим', num(d.durak.w)) + f('Разів дурень', num(d.durak.f)) : ''}${d.boom.g ? f('Партій у «Рвоне»', num(d.boom.g)) + f('Льох пережито', num(d.boom.w)) : ''}
      ${d.top ? `<div class="w"><span><small>Найкраща рука</small><b>${esc(d.top.n)}</b></span><span>${d.top.c.map(x => Art.card(x)).join('')}</span></div>` : ''}</div>
      ${d.hist.length ? `<h2 style="margin-top:8px">Останні партії</h2><div class="games">${d.hist.slice(-6).reverse().map(([t, e, dl, p, n]) => { const D = new Date(t); return `<div><small>${D.getDate()} ${MONG[D.getMonth()]}</small><span>${p} місце з ${n}</span><span class="${dir(dl)}">${signed(dl)}</span><b>${e}</b></div>`; }).join('')}</div>` : ''}
      ${!X.inClaude && Cloud.state !== 'none' ? '<button class="link" id="vMove" style="margin-top:14px;width:100%">Перенести акаунт на інший пристрій</button>' : ''}</div>`;
    const F = flipper(root); $('vEdit').onclick = () => startEdit(F); $('vChip').onclick = () => show('Chips'); if ($('vMove')) $('vMove').onclick = moveSheet;
    if ($('spark')) spark($('spark'), [[0, d.hist[0][1] - d.hist[0][2]], ...d.hist].slice(-60));
    return F.stop;
  }
  function spark(box, H) {
    const W = box.clientWidth, HT = box.clientHeight, V = H.map(h => h[1]), a = Math.min(...V), b = Math.max(...V), pad = Math.max(8, (b - a) * .12);
    const x = i => 2 + i / (V.length - 1) * (W - 12), y = v => HT - 6 - (v - a + pad) / (b - a + pad * 2) * (HT - 20), P = V.map((v, i) => x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('L'), n = V.length - 1;
    box.innerHTML = `<svg viewBox="0 0 ${W} ${HT}" width="${W}" height="${HT}" role="img" aria-label="Рейтинг: від ${V[0]} до ${V[n]}, найвищий ${b}, найнижчий ${a}">${[a, b].filter((v, i, z) => z.indexOf(v) === i).map(v => `<path d="M0 ${y(v)}H${W}" stroke="#ffffff1f"/>`).join('')}
      <path d="M${x(0)} ${HT}L${P}L${x(n)} ${HT}z" fill="#ff6a2e" opacity=".12"/><path class="ln" pathLength="1" d="M${P}" fill="none" stroke="#ff8a55" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <path class="cr" d="M0 0V${HT}" stroke="#ffffff66" visibility="hidden"/><circle class="pt1" cx="${x(n)}" cy="${y(V[n])}" r="5" fill="#ff8a55" stroke="#0d0d0c" stroke-width="2"/></svg><div class="tip" hidden></div>`;
    const cr = box.querySelector('.cr'), pt = box.querySelector('.pt1'), tip = box.querySelector('.tip'), ln = box.querySelector('.ln');
    if (!calm.matches) ln.animate([{ strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDasharray: 1, strokeDashoffset: 0 }], { duration: 900, easing: 'ease-out' });
    const at = i => { pt.setAttribute('cx', x(i)); pt.setAttribute('cy', y(V[i])); };
    box.onpointermove = box.onpointerdown = e => {
      const i = Math.max(0, Math.min(n, Math.round((e.clientX - box.getBoundingClientRect().left - 2) / (W - 12) * n))), h = H[i], D = new Date(h[0]);
      at(i); cr.setAttribute('d', `M${x(i)} 0V${HT}`); cr.setAttribute('visibility', 'visible'); tip.hidden = false; tip.style.left = Math.max(56, Math.min(W - 56, x(i))) + 'px';
      tip.innerHTML = `<b>${h[1]}</b>${h[0] ? `${signed(h[2])}, ${D.getDate()} ${MONG[D.getMonth()]}` : 'Старт'}`;
    };
    box.onpointerleave = box.onpointerup = () => { at(n); cr.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  }
  function moveSheet() {
    X.sheet(`<h2>Перенести акаунт</h2><p style="margin-bottom:12px">Відкрий гру на іншому пристрої, зайди сюди й встав ключ. Нікому його не показуй: хто має ключ, той має акаунт.</p><button class="btn" id="kCopy" style="margin-bottom:22px">${Art.icon('copy')}Скопіювати мій ключ</button>
      <label class="fld">Ключ з іншого пристрою<input id="kIn" autocomplete="off" autocapitalize="characters" spellcheck="false" style="font:500 15px var(--mono)"></label><p id="kMsg" class="note" role="status" style="margin-bottom:12px">Поточний акаунт на цьому пристрої буде замінено.</p><button class="pill" id="kOk">Перенести сюди</button>`, () => {
      $('kCopy').onclick = () => X.copy(Cloud.key, 'Ключ скопійовано');
      $('kOk').onclick = async () => { $('kOk').disabled = true; const r = await Cloud.restore($('kIn').value); if (!$('kOk')) return; $('kOk').disabled = false; if (r === 'ok') { X.shut(); X.toast('Акаунт тут'); show('Card'); } else $('kMsg').textContent = r === 'bad' ? 'Такого ключа нема. Скопіюй його цілком, разом із дефісом.' : 'Не вдалося зʼєднатися. Спробуй ще раз.'; };
    });
  }

  /* ---------- редактор ---------- */
  const EDS = ['Малюнок', 'Кольори', 'Шрифт', 'Наліпки', 'Герой', 'Слова'];
  function startEdit(F) {
    edit = { k: 0, sel: -1 }; F.front(); $('meNav').classList.add('hide'); $('meTitle').textContent = 'Вигляд'; $('meShare').classList.add('ghost'); $('tCard').scrollTop = 0; $('tCard').classList.add('editing');
    $('vBelow').className = 'edit'; $('vBelow').innerHTML = `${X.seg('ed', EDS.map((t, i) => [i, t]), 0)}<div id="edBody"></div><button class="pill" id="edOk" style="margin-top:18px">Готово</button>`;
    X.segs($('vBelow'), (_, i) => { edit.k = i; edit.sel = -1; edBody(); front(); }); $('edOk').onclick = endEdit; edBody(); dragStickers();
  }
  function endEdit() { $('tCard').classList.remove('editing'); Me.save(); X.keep(); show('Card'); }
  function front(pop) {
    $('vFront').innerHTML = Look.cardHtml(mine()); const el = $('vFront').firstChild;
    if (edit && edit.sel >= 0) { const s = el.querySelector(`[data-k="${edit.sel}"]`); if (s) s.classList.add('sel'); }
    if (pop && !calm.matches) el.animate([{ transform: 'scale(.965) rotate(-.6deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  }
  function edBody() {
    const l = Me.d.look, B = $('edBody'), grid = (cls, items, on) => { B.innerHTML = `<div class="gr ${cls}">${items.map((h, i) => `<button data-i="${i}" ${h[1]}>${h[0]}</button>`).join('')}</div>`; B.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; on(+b.dataset.i); X.fx('chip'); front(true); edBody(); }; };
    const pr = (on, lab) => `aria-pressed="${on}" aria-label="${lab}"`;
    if (edit.k === 0) grid('', Look.PNAME.map((n, i) => [Look.pattern(i, l.c), pr(l.p === i, n) + ` style="background:${Look.PAL[l.c][0]}"`]), i => { l.p = i; });
    if (edit.k === 1) grid('', Look.PAL.map((p, i) => [`<span class="pal" style="position:absolute;inset:0"><i style="background:${p[0]}"></i><i style="background:${p[1]}"></i><i style="background:${p[2]}"></i></span>`, pr(l.c === i, 'Кольори ' + (i + 1))]), i => { l.c = i; });
    if (edit.k === 2) grid('w3', Look.FNAME.map((n, i) => [`<span style="font-family:${['Geologica', 'Unbounded', "'Rubik Mono One'", 'Caveat', "'Press Start 2P'", "'Playfair Display'"][i]};font-weight:${[700, 900, 400, 700, 400, 800][i]};font-size:${[20, 15, 13, 26, 11, 20][i]}px;${i === 5 ? 'font-style:italic' : ''}">${n}</span>`, pr(l.f === i, n)]), i => { l.f = i; });
    if (edit.k === 4) {
      const draw = () => Doodle.open(l.art, X, t => { l.art = l.pic = t; Me.save(); front(true); edBody(); }), own = l.art ? [[Doodle.html(l.art), pr(!!l.pic, 'Мій малюнок')]] : [];
      grid('a4', [...Art.NAMES.map((n, i) => [Art.avatar(i), pr(!l.pic && X.set.ava === i, n)]), ...own], i => { if (i < 8) { X.set.ava = i; l.pic = ''; } else l.pic = l.art; X.keep(); });
      B.insertAdjacentHTML('beforeend', `<button class="btn" id="edDraw" style="margin-top:16px">${Art.icon('pen')}${l.art ? 'Змінити малюнок' : 'Намалювати себе'}</button>`); $('edDraw').onclick = e => { e.stopPropagation(); draw(); };
    }
    if (edit.k === 5) {
      B.onclick = null; B.innerHTML = `<label class="fld">Імʼя<input id="eName" maxlength="14" autocomplete="nickname" value="${esc(X.set.name)}" placeholder="Як тебе звати за столом"></label><label class="fld">Девіз<input id="eLine" maxlength="28" autocomplete="off" value="${esc(l.line)}" placeholder="${Me.rank(Me.d.elo)}"></label>`;
      $('eName').oninput = () => { X.set.name = $('eName').value.trim().slice(0, 14); front(); }; $('eLine').oninput = () => { l.line = $('eLine').value.trim().slice(0, 28); front(); };
    }
    if (edit.k === 3) {
      const has = i => i > 9 || Me.d.combo[i] > 0, order = [...Array(8).keys()].map(i => i + 10).concat([...Array(10).keys()]);
      B.innerHTML = `${edit.sel >= 0 ? '<div class="stbar"><button data-s="r">Повернути</button><button data-s="b">Більше</button><button data-s="m">Менше</button><button data-s="x">Зняти</button></div>' : `<p class="note" style="margin-bottom:12px">${l.st.length ? 'Наліпки можна тягати просто по візитці.' : 'Обери наліпку, вона стрибне на візитку. Нові відкриваються, коли забираєш банк із цією комбінацією.'}</p>`}
        <div class="gr">${order.map(i => has(i) ? `<button data-add="${i}" aria-label="Додати наліпку">${dd(i)}</button>` : `<button disabled aria-label="Закрито: ${Me.CAT[i]}">${dd(i, '', 'filter:grayscale(1) brightness(.4)')}</button>`).join('')}</div>`;
      B.onclick = e => {
        const a = e.target.closest('[data-add]'), s = e.target.closest('[data-s]');
        if (a) { if (l.st.length >= 6) return X.toast('На візитку влазить шість наліпок'); l.st.push([+a.dataset.add, 30 + Math.round(Math.random() * 40), 45 + Math.round(Math.random() * 25), Math.round(Math.random() * 40 - 20), 100]); edit.sel = l.st.length - 1; X.fx('chip'); }
        else if (s) { const t = l.st[edit.sel]; if (!t) return; const k = s.dataset.s; if (k === 'r') t[3] = t[3] + 20 > 180 ? t[3] - 340 : t[3] + 20; if (k === 'b') t[4] = Math.min(200, t[4] + 20); if (k === 'm') t[4] = Math.max(50, t[4] - 20); if (k === 'x') { l.st.splice(edit.sel, 1); edit.sel = -1; } }
        else return; front(); edBody();
        if (a && !calm.matches) $('vFront').querySelector('.sel').animate([{ scale: 2.4, opacity: 0 }, { scale: .85, opacity: 1, offset: .6 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
      };
    }
  }
  function dragStickers() {
    const F = $('vFront'); F.onpointerdown = e => {
      if (!edit) return; const s = e.target.closest('.stk'); if (!s) { if (edit.sel >= 0) { edit.sel = -1; front(); edBody(); } return; }
      e.preventDefault(); const k = +s.dataset.k, t = Me.d.look.st[k], b = F.firstChild.getBoundingClientRect(), dx = e.clientX - b.width * t[1] / 100, dy = e.clientY - b.height * t[2] / 100;
      edit.sel = k; for (const x of F.querySelectorAll('.stk')) x.classList.toggle('sel', x === s); s.setPointerCapture(e.pointerId);
      s.onpointermove = m => { t[1] = Math.round(Math.max(0, Math.min(100, (m.clientX - dx) / b.width * 100))); t[2] = Math.round(Math.max(0, Math.min(100, (m.clientY - dy) / b.height * 100))); s.style.left = t[1] + '%'; s.style.top = t[2] + '%'; };
      s.onpointerup = s.onpointercancel = () => { s.onpointermove = null; if (edit.k !== 3) { edit.k = 3; for (const x of $('vBelow').querySelectorAll('.seg button')) x.setAttribute('aria-pressed', x.dataset.v === '3'); } edBody(); };
    };
  }

  /* ---------- фішки ---------- */
  function tray(box, items) { // кружальця з вагою: падають, штовхаються, їх можна кидати
    const W = box.clientWidth, H = box.clientHeight, fit = Math.min(1, Math.sqrt(W * H * .6 / items.reduce((a, x) => a + 3.14 * x[1] ** 2, 1))); items = items.map(([i, r, id]) => [i, r * fit, id]); // щоб усе влізло
    const B = items.map(([i, r, id], k) => { const el = document.createElement('i'); el.className = 'dd'; el.style.cssText = `background-position:${(i % 8) / 7 * 100}% ${(i / 8 | 0) / 3 * 100}%;--d:${r * 2}px`; box.append(el); return { el, id, r: r * .93, R: r, x: r + Math.random() * (W - r * 2), y: -r - k * r * .9, vx: Math.random() * 160 - 80, vy: 0, a: Math.random() * 60 - 30, w: 0 }; });
    let hold = null, still = 0, px = 0, py = 0, moved = 0;
    function step(h) {
      let e = 0;
      for (const b of B) {
        if (b === hold) { b.vx = (px - b.x) * 16; b.vy = (py - b.y) * 16; } else b.vy += 1700 * h;
        const s = Math.hypot(b.vx, b.vy); if (s > 2200) { b.vx *= 2200 / s; b.vy *= 2200 / s; }
        b.x += b.vx * h; b.y += b.vy * h; b.vx *= 1 - .5 * h; b.a += b.w * h; b.w *= 1 - 2.5 * h;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * .4; } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * .4; }
        if (b.y > H - b.r) { b.y = H - b.r; b.vy = b.vy > 60 ? -b.vy * .34 : 0; b.vx *= 1 - 4 * h; b.w += (b.vx / b.r * 57 - b.w) * Math.min(1, 12 * h); }
        e = Math.max(e, Math.abs(b.vx) + Math.abs(b.vy));
      }
      for (let n = 0; n < 3; n++) for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
        const p = B[i], q = B[j], dx = q.x - p.x, dy = q.y - p.y, m = p.r + q.r, D = Math.hypot(dx, dy) || 1; if (D >= m) continue;
        const nx = dx / D, ny = dy / D, o = (m - D) / 2, v = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        p.x -= nx * o; p.y -= ny * o; q.x += nx * o; q.y += ny * o;
        if (v < 0) { const J = v * (v < -80 ? .62 : .5); p.vx += J * nx; p.vy += J * ny; q.vx -= J * nx; q.vy -= J * ny; const t = ((q.vx - p.vx) * -ny + (q.vy - p.vy) * nx) * .6; p.w += t * .1; q.w += t * .1; }
      }
      return e;
    }
    const paint = () => { for (const b of B) { b.x = Math.max(b.r, Math.min(W - b.r, b.x)); b.y = Math.min(H - b.r, b.y); b.el.style.transform = `translate(${(b.x - b.R).toFixed(1)}px,${(b.y - b.R).toFixed(1)}px) rotate(${b.a.toFixed(1)}deg)`; } };
    if (calm.matches) { for (let i = 0; i < 900; i++) step(1 / 120); paint(); }
    const L = loop(box, dt => { let e = 0; for (let i = 0; i < 3; i++) e = step(dt / 3); paint(); still = e < 26 && !hold ? still + 1 : 0; return still > 40; });
    const loc = e => { const r = box.getBoundingClientRect(); px = e.clientX - r.left - box.clientLeft; py = e.clientY - r.top - box.clientTop; };
    box.onpointerdown = e => { loc(e); hold = B.find(b => b.el === e.target) || null; moved = 0; if (hold) { box.setPointerCapture(e.pointerId); still = 0; L.wake(); } };
    box.onpointermove = e => { if (!hold) return; const x = px, y = py; loc(e); moved += Math.abs(px - x) + Math.abs(py - y); };
    box.onpointerup = box.onpointercancel = () => { const b = hold; hold = null; if (b && moved < 7) { if (b.id) chipSheet(b.id); else { b.vy = -620; b.w = 500; } } L.wake(); };
    return L.stop;
  }
  function tabChips(root) {
    const d = Me.d, got = Me.CHIPS.filter(c => d.chips[c.id]), small = innerWidth < 380 ? .86 : 1;
    const items = [...got.map(c => [c.i, 38 * small, c.id]), ...d.combo.flatMap((n, i) => n ? Array(Math.min(n, i > 5 ? 1 : 2)).fill([i, 30 * small]) : [])].slice(0, 26);
    root.innerHTML = `<div class="box"><h2>${got.length ? plural(got.length, 'фішка', 'фішки', 'фішок') + ' з ' + Me.CHIPS.length : 'Скринька'}</h2><p>${items.length ? 'Бери й кидай. Сюди падає все, що ти виграєш.' : 'Фішки дають за виграні партії, малюнки за виграні банки.'}</p><div class="tray" id="tray">${items.length ? '' : '<p>Поки порожньо. Забери перший банк, і щось упаде</p>'}</div></div>
      ${d.taken ? `<div class="tally">${d.combo.map((n, i) => [n, i]).filter(x => x[0]).reverse().map(([n, i]) => `<div>${dd(i)}${Me.CAT[i]} <em>×${n}</em></div>`).join('')}</div>` : ''}
      <h2 style="margin:22px auto 14px">Усі фішки</h2><div class="chips">${Me.CHIPS.map(c => { const has = d.chips[c.id], h = Math.min(c.have(d), c.need); return `<button data-c="${c.id}" class="${has ? d.look.chip === c.id ? 'on' : '' : 'no'}">${dd(c.i)}<b style="font-weight:500">${c.name}</b>${has ? '' : `<span class="pr" role="img" aria-label="${h} з ${c.need}"><i style="width:${(c.need > 999 ? Math.max(0, (h - 1000) / (c.need - 1000)) : h / c.need) * 100}%"></i></span>`}</button>`; }).join('')}</div>`;
    root.querySelector('.chips').onclick = e => { const b = e.target.closest('[data-c]'); if (b) chipSheet(b.dataset.c); };
    return tray($('tray'), items);
  }
  const EDGE = { melon: '#0c5a29', donut: '#cf4f69', vinyl: '#191814', sunflower: '#c08c00', disco: '#6e6a60', galaxy: '#06262d', crown: '#9c6d00', fire: '#b32512', bolt: '#9cbd00', eye: '#087069', holo: '#e07a8e', clover: '#063d1c', unicorn: '#15799c', cat: '#0d0d0b' };
  const coinHtml = (c, cls = '') => `<div class="coin ${cls}" style="--e:${cls === 'lock' ? '#1b1a18' : EDGE[c.id]}"><div>${[-8, -6, -4, -2, 0, 2, 4, 6, 8].map(z => `<u style="--z:${z}px"></u>`).join('')}${dd(c.i)}${dd(c.i)}</div></div>`;
  function coin(root, spin = 0) {
    const box = root.querySelector('.coin'), el = box.firstChild; let ry = calm.matches ? -18 : 0, vy = spin, rx = 8, drag = null;
    const L = loop(box, dt => { if (!calm.matches || drag || Math.abs(vy) > 1) { if (!drag) { vy += ((calm.matches ? 0 : 46) - vy) * dt * 1.1; ry += vy * dt; } } el.style.setProperty('--ry', ry.toFixed(1)); el.style.setProperty('--rx', rx.toFixed(1)); return calm.matches && !drag && Math.abs(vy) < 1; });
    box.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, t: performance.now() }; box.setPointerCapture(e.pointerId); L.wake(); };
    box.onpointermove = e => { if (!drag) return; const n = performance.now(), dx = e.clientX - drag.x; ry += dx * .9; vy = vy * .4 + dx * .9 / Math.max(.008, (n - drag.t) / 1000) * .6; rx = Math.max(-50, Math.min(50, rx - (e.clientY - drag.y) * .4)); drag = { x: e.clientX, y: e.clientY, t: n }; };
    box.onpointerup = box.onpointercancel = () => { drag = null; vy = Math.max(-1400, Math.min(1400, vy)); };
  }
  function chipSheet(id) {
    const c = Look.chipOf(id), d = Me.d, has = d.chips[id], on = d.look.chip === id, h = Math.min(c.have(d), c.need), D = new Date(has);
    X.sheet(`<div class="cen">${coinHtml(c, has ? '' : 'lock')}<h2>${c.name}</h2><p>${c.how}</p>${has ? `<small>У тебе з ${D.getDate()} ${MONG[D.getMonth()]}</small>` : `<small>${h} з ${c.need}</small>`}</div>${has ? `<button class="${on ? 'btn' : 'pill'}" id="cPut" style="margin-top:18px">${on ? 'Зняти з візитки' : 'Поставити на візитку'}</button>` : ''}`, r => {
      coin(r, 420); if ($('cPut')) $('cPut').onclick = () => { d.look.chip = on ? '' : id; Me.save(); X.shut(); X.fx('chip'); X.toast(on ? 'Фішку знято' : 'Фішка на візитці й за столом'); refresh(); };
    });
  }

  /* ---------- календар ---------- */
  let ym = null;
  function tabCal(root) {
    const now = new Date(), d = Me.d; if (!ym) ym = [now.getFullYear(), now.getMonth()];
    const [y, m] = ym, n = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7, key = k => Me.dayKey(new Date(y, m, k)), isNow = y === now.getFullYear() && m === now.getMonth();
    const played = Array.from({ length: n }, (_, i) => i + 1).filter(k => d.days[key(k)]), W = Math.min(root.clientWidth, 520), last = played.slice(-7);
    const first = Object.keys(d.days).sort()[0] || Me.dayKey(), older = Me.dayKey(new Date(y, m, 1)) > first;
    const cas = last.length ? last.map((k, i) => { const s = d.days[key(k)], q = last.length - 1 - i; return Look.stamp(s.c, k + ' ' + MONG[m].slice(0, 3), '', `--i:${i};--x:${W * .68 - q * W * .115}px;--y:${-26 + q * 24}px;z-index:${20 - q}`); }).join('') : '';
    let j = 0;
    root.innerHTML = `<div class="cas">${cas || `${[0, 1, 2, 3].map(i => `<span class="stamp ghost" style="--i:${i};--x:${W * (.7 - i * .13)}px;--y:${-20 + i * 26}px"><span></span></span>`).join('')}<p class="note" style="position:absolute;left:18px;top:14px;max-width:min(210px,46%)">${isNow ? 'Зіграй роздачу, і за сьогодні зʼявиться марка. Малюнок залежить від найкращої руки дня.' : 'Цього місяця марок нема.'}</p>`}
      <button class="round" id="cPrev" aria-label="Попередній місяць" ${older ? '' : 'disabled'}>${Art.icon('back')}</button><button class="round" id="cNext" aria-label="Наступний місяць" style="rotate:180deg" ${isNow ? 'disabled' : ''}>${Art.icon('back')}</button>
      <div class="mon"><small>${y}</small><b>${MON[m]}</b></div></div>
      <div class="cal">${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'].map(x => `<small>${x}</small>`).join('')}${'<span></span>'.repeat(lead)}${Array.from({ length: n }, (_, i) => { const k = i + 1, s = d.days[key(k)], today = isNow && k === now.getDate(); return s ? `<button data-d="${k}" aria-label="${k} ${MONG[m]}, ${plural(s.g, 'партія', 'партії', 'партій')}">${Look.stamp(s.c, '', '', `--i:${j++}`)}</button>` : `<span class="${today ? 'now' : isNow && k > now.getDate() ? 'fut' : ''}">${k}</span>`; }).join('')}${'<span></span>'.repeat((7 - (lead + n) % 7) % 7)}</div>`;
    const go = s => { ym = [new Date(y, m + s, 1).getFullYear(), new Date(y, m + s, 1).getMonth()]; show('Cal'); };
    $('cPrev').onclick = () => go(-1); $('cNext').onclick = () => go(1);
    root.querySelector('.cal').onclick = e => { const b = e.target.closest('[data-d]'); if (b) daySheet(d.days[key(+b.dataset.d)], b.dataset.d + ' ' + MONG[m]); };
    let sx = null; root.ontouchstart = e => { sx = [e.touches[0].clientX, e.touches[0].clientY]; }; root.ontouchend = e => { if (!sx) return; const t = e.changedTouches[0], dx = t.clientX - sx[0]; if (Math.abs(dx) > 60 && Math.abs(t.clientY - sx[1]) < 50) { if (dx > 0 && older) go(1 - 2); else if (dx < 0 && !isNow) go(1); } sx = null; };
    return () => { root.ontouchstart = root.ontouchend = null; };
  }
  function daySheet(s, t) {
    const f = (l, v, c = '') => `<div><small>${l}</small><b class="${c}">${v}</b></div>`;
    X.sheet(`<div class="cen"><div style="rotate:-5deg;margin:6px 0 10px">${Look.stamp(s.c, t, '', '--sw:150px')}</div><h2>${t}</h2><p>${s.c < 0 ? s.h ? 'Банків того дня не було, тож на марці привид' : 'Того дня без покеру, тож на марці привид' : 'Найкраща виграшна рука: ' + Me.CAT[s.c].toLowerCase()}</p></div><div class="facts" style="border:0;padding-bottom:0">${f('Роздач', s.h)}${f('Банків', s.t)}${f('Рейтинг', signed(s.e) || 0, dir(s.e))}${f('Партій', s.g)}${f('Перемог', s.w)}</div>`);
  }

  /* ---------- гаманець друзів ---------- */
  let wallet = null, mode = 2;
  const MI = ['<rect x="4" y="10" width="16" height="10" rx="2.5"/><path d="M6 7h12M8 4h8"/>', '<rect x="4" y="4" width="16" height="7" rx="2"/><path d="M4 14.5h16M4 18.5h16"/>', '<path d="M4 6h8M7 12h10M12 18h8"/>', '<rect x="3" y="4" width="9" height="7" rx="2" transform="rotate(-10 7 7)"/><rect x="12" y="12" width="9" height="7" rx="2" transform="rotate(12 16 15)"/>'];
  const MN = ['Стос', 'Список', 'Спіраль', 'Розсип'];
  const people = () => [...Object.values(Me.d.friends).sort((a, b) => b.at - a.at).map(f => ({ c: f.card, f })), ...Object.entries(Me.d.bots).filter(([, b]) => b.w).map(([a, b]) => ({ c: Look.botCard(+a, b.lv), b }))];
  const ago = s => s < 100 ? '' : s < 3600 ? Math.round(s / 60) + ' хв тому' : s < 86400 ? plural(Math.round(s / 3600), 'годину', 'години', 'годин') + ' тому' : plural(Math.round(s / 86400), 'день', 'дні', 'днів') + ' тому';
  function tabFr(root) {
    const P0 = people(), none = !P0.length, L = none ? [{ c: mine() }] : P0, n = L.length, R = Object.values(Me.d.reqs).slice(-2);
    root.innerHTML = `<div class="wtop"><div class="modes" ${n > 1 ? '' : 'style="visibility:hidden"'}>${MI.map((p, i) => `<button aria-label="${MN[i]}" aria-pressed="${i === mode}" data-m="${i}"><svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg></button>`).join('')}</div>${X.inClaude ? '' : `<button class="btn" id="fAdd">${Art.icon('plus')}Додати</button>`}</div>
      <div class="wal" id="wal">${L.map((p, i) => `<button class="wc" data-i="${i}" aria-label="${esc(p.c.name)}, рейтинг ${p.c.elo}">${Look.cardHtml(p.c)}</button>`).join('')}</div>
      ${R.length ? `<div class="reqs">${R.map(r => `<div><span>${esc(r.card.name)} хоче дружити</span><button data-yes="${r.card.code}">Додати</button><button data-no="${r.card.code}" aria-label="Відхилити">${Art.icon('x')}</button></div>`).join('')}</div>` : ''}
      <p class="void">${!none ? Object.keys(Me.d.friends).length || X.inClaude ? '' : 'Поки тут боти, яких тобі вдалося обіграти.<br>Поклич друзів за кодом' : X.inClaude ? 'Поки тут лише твоя візитка. Обіграй бота, і забереш його.<br>Друзі працюють на сайті гри' : 'Поки тут лише твоя візитка.<br>Додай друга або обіграй бота, і вона матиме компанію'}</p>
      <div class="det off" id="det"></div>`;
    if ($('fAdd')) $('fAdd').onclick = () => addSheet('');
    root.querySelector('.modes').onclick = e => { const b = e.target.closest('button'); if (!b) return; mode = +b.dataset.m; for (const x of e.currentTarget.children) x.setAttribute('aria-pressed', x === b); off = mode === 2 && n > 2 ? 1 : 0; aim(); X.fx('card', 3); };
    const rq = root.querySelector('.reqs'); if (rq) rq.onclick = e => { const y = e.target.closest('[data-yes]'), no = e.target.closest('[data-no]'); if (y) addFriend(y.dataset.yes); if (no) { delete Me.d.reqs[no.dataset.no]; Me.save(); refresh(); } };

    const box = $('wal'), W = box.clientWidth, H = box.clientHeight, cw = Math.min(W * .8, 370, (H - 150) * 1.1), ch = cw / 1.6, els = [...box.children]; box.style.setProperty('--cw', cw + 'px');
    const KEYS = ['x', 'y', 'rx', 'ry', 'rz', 's', 'o'], S = els.map((el, i) => ({ el, x: 0, y: H + i * 50, rx: 0, ry: 0, rz: Look.h(i) * 40 - 20, s: .8, o: 0, v: {}, t: {} }));
    let off = mode === 2 && n > 2 ? 1 : 0, vo = 0, drag = null, sel = -1, stiff = 120, moved = 0;
    const mid = (H - 90) / 2 - ch / 2 + 20, top = 66 + R.length * 68, rows = Math.ceil(n / 2);
    const span = () => mode === 1 ? Math.max(0, (n - 1) * ch * .4 + ch + top + 100 - H) / (ch * .4) : mode === 3 ? Math.max(0, (rows - 1) * ch * .62 + ch + top + 100 - H) / (ch * .62) : n - 1;
    const unit = () => mode === 1 ? ch * .4 : mode === 3 ? ch * .62 : ch * .6;
    function target(i) {
      if (sel >= 0) { const s = Math.min((Math.min(W, 480) - 36) / cw, H * .44 / ch); return i === sel ? { x: 0, y: 58 + (s - 1) * ch / 2, rx: 0, ry: 0, rz: 0, s, o: 1, z: 99 } : { ...at(i), o: 0, s: .8 }; }
      return at(i);
    }
    function at(i) {
      const k = i - off, a = Math.abs(k);
      if (mode === 0) return k < -.02 ? { x: k * W * .9, y: mid + k * -30, rx: 0, ry: k * -20, rz: k * 16, s: 1, o: Math.max(0, 1 + k), z: 60 - i } : { x: 0, y: mid - Math.min(k, 6) * 26 + 40, rx: -Math.min(k, 6) * 3, ry: 0, rz: (Look.h(i, 4) * 5 - 2.5) * Math.min(1, k), s: 1 - Math.min(k, 6) * .055, o: k > 5 ? Math.max(0, 6 - k) : 1, z: 60 - i };
      if (mode === 1) return { x: 0, y: top + k * ch * .4, rx: -6, ry: 0, rz: 0, s: 1, o: 1, z: i };
      if (mode === 2) return { x: Math.sin(k * .85) * W * .27, y: mid + k * ch * .58 - Math.sign(k) * a * a * 4, rx: 0, ry: k * 34, rz: -k * 2, s: Math.max(.3, 1 - a * .2), o: Math.max(0, 1.05 - a * .3), z: 60 - Math.round(a * 4) };
      return { x: (i % 2 ? .2 : -.2) * W + (Look.h(i, 1) * 30 - 15), y: top + ((i / 2 | 0) + (i % 2) * .4 - off) * ch * .62, rx: 0, ry: 0, rz: Look.h(i, 2) * 34 - 17, s: .72, o: 1, z: Math.floor(Look.h(i, 3) * 30) };
    }
    const aim = () => { S.forEach((c, i) => { c.t = target(i); if (c.z !== c.t.z) { c.z = c.t.z; c.el.style.zIndex = c.z; } }); LP.wake(); };
    const LP = loop(box, dt => {
      if (!drag && Math.abs(vo) > .02) { off += vo * dt; vo *= Math.exp(-3.4 * dt); }
      if (!drag) { const m = span(), g = off < 0 ? 0 : off > m ? m : mode === 0 || mode === 2 ? Math.abs(vo) < 1.2 ? Math.round(off) : null : null; if (g !== null) { off += (g - off) * Math.min(1, dt * 9); if (Math.abs(vo) < 1.2 || off < 0 || off > m) vo *= .8; } }
      let e = Math.abs(vo) + (drag ? 1 : 0); S.forEach((c, i) => { c.t = target(i); if (c.z !== c.t.z) { c.z = c.t.z; c.el.style.zIndex = c.z; } });
      S.forEach((c, i) => {
        const k = calm.matches ? 0 : stiff * (1 - Math.min(.45, i * .035)), z = 2 * Math.sqrt(k) * .74;
        for (const p of KEYS) { if (calm.matches) { c[p] = c.t[p]; continue; } const v = c.v[p] = (c.v[p] || 0) + ((c.t[p] - c[p]) * k - (c.v[p] || 0) * z) * dt; c[p] += v * dt; const u = p === 's' || p === 'o' ? 200 : 1; e = Math.max(e, Math.abs(v) * u, Math.abs(c.t[p] - c[p]) * u * 4); }
        const o = Math.max(0, Math.min(1, c.o)); c.el.style.opacity = o.toFixed(2); c.el.style.visibility = o < .02 ? 'hidden' : '';
        c.el.style.transform = `translate3d(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px,0) rotateX(${c.rx.toFixed(1)}deg) rotateY(${c.ry.toFixed(1)}deg) rotate(${c.rz.toFixed(1)}deg) scale(${c.s.toFixed(3)})`;
      });
      return e < 1;
    });
    const move = e => { if (!drag) return; const p = mode === 0 ? -(e.clientX - drag.x) * .9 + -(e.clientY - drag.y) * .4 : -(e.clientY - drag.y), q = drag.o + p / unit(), m = span(), now = performance.now(); moved = Math.max(moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); const w = q < 0 ? q * .35 : q > m ? m + (q - m) * .35 : q; vo = (w - off) / Math.max(.008, (now - drag.t) / 1000) * .7; off = w; drag.t = now; stiff = 420; };
    const up = () => { drag = null; if (performance.now() - (up.t || 0) > 0) stiff = 200; vo = Math.max(-14, Math.min(14, vo)); LP.wake(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    box.onpointerdown = e => { if (sel >= 0 || !n) return; drag = { x: e.clientX, y: e.clientY, o: off, t: performance.now() }; moved = 0; vo = 0; LP.wake(); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); };
    box.onwheel = e => { if (sel >= 0) return; e.preventDefault(); off = Math.max(0, Math.min(span(), off + e.deltaY / unit() * .7)); stiff = 200; LP.wake(); };
    box.onclick = e => { const b = e.target.closest('.wc'); if (!b || moved > 8) return; const i = +b.dataset.i; if (none) return X.inClaude ? show('Card') : addSheet(''); if (sel === i) return shutDet(); if (sel < 0) openDet(i); };
    box.addEventListener('focusin', e => { const b = e.target.closest('.wc'); if (b && b.matches(':focus-visible') && sel < 0) { off = Math.min(span(), mode === 3 ? b.dataset.i >> 1 : +b.dataset.i); stiff = 160; LP.wake(); } });
    function openDet(i) {
      sel = i; stiff = 130; aim(); X.fx('card'); $('meNav').classList.add('hide'); root.querySelector('.wtop').style.visibility = 'hidden'; if (rq) rq.hidden = true; root.querySelector('.void').hidden = true;
      const D = $('det'), t = target(i); D.style.setProperty('--dt', 58 + ch * t.s + 22 + 'px'); const { c, f, b } = L[i], sc = f || b;
      D.innerHTML = `<h2>${esc(c.name)}</h2><p style="color:var(--dim)">${b ? 'Бот, ' + ['легкий', 'середній', 'сильний'][b.lv] : f.wait ? 'Ще не підтверджує дружбу' : f.seen !== undefined ? f.seen < 100 ? '<span class="on1"><i class="dot"></i>Зараз у грі</span>' : 'Тут востаннє ' + ago(f.seen) : 'У друзях'}</p>
        <div class="acts2">${b ? '<button class="pill" id="dPlay">Зіграти ще</button>' : `<button class="pill" id="dCall">Покликати за стіл</button>`}</div>
        <div class="facts"><div><small>Рейтинг</small><b>${c.elo}</b></div><div><small>Ранг</small><b style="font-size:18px;line-height:1.6">${Me.rank(c.elo)}</b></div><div><small>${b ? 'Ти : бот' : 'Ти : друг'}</small><b>${sc.w || 0} : ${sc.l || 0}</b></div>${b ? '' : `<div><small>Партій</small><b>${num(c.games)}</b></div><div><small>Перемог</small><b>${num(c.wins)}</b></div><div><small>Кращий стрік</small><b>${c.best}</b></div>`}</div>${b ? '' : '<button class="link" id="dDel" style="width:100%">Прибрати з друзів</button>'}`;
      D.classList.remove('off');
      if ($('dPlay')) $('dPlay').onclick = () => X.solo(); if ($('dCall')) $('dCall').onclick = () => X.call(c);
      if ($('dDel')) $('dDel').onclick = () => X.sheet(`<h2>Прибрати ${esc(c.name)}?</h2><p style="margin-bottom:16px">Візитка зникне з гаманця в обох. Рахунок між вами теж.</p><button class="btn" id="xDel" style="color:var(--red)">Прибрати</button>`, () => { $('xDel').onclick = () => { X.shut(); sel = -1; Cloud.remove(c.code); show('Fr'); }; });
    }
    function shutDet() { sel = -1; stiff = 110; aim(); $('det').classList.add('off'); $('meNav').classList.remove('hide'); root.querySelector('.wtop').style.visibility = ''; if (rq) rq.hidden = false; root.querySelector('.void').hidden = false; }
    wallet = { busy: () => sel >= 0 || !!drag, back: () => sel >= 0 && (shutDet(), true) }; aim();
    return () => { LP.stop(); wallet = null; up(); };
  }
  function addSheet(code) {
    X.sheet(`<h2>Додати друга</h2><section class="code" style="margin-bottom:18px"><small>Твій код</small><b style="font-size:44px;margin-bottom:12px">${Me.d.code}</b><button class="btn" id="aShare">${Art.icon('share')}Надіслати посилання</button></section>
      <label class="fld">Код друга<input class="cd" id="aCode" maxlength="6" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(code)}"></label><p class="note" id="aMsg" role="status"></p><button class="pill" id="aOk" style="margin-top:10px">Додати</button>`, () => {
      $('aShare').onclick = shareMe; const ok = async () => {
        const c = $('aCode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''), say = t => { if ($('aMsg')) $('aMsg').textContent = t; };
        if (c.length !== 6) return say('У коді шість знаків.'); if (c === Me.d.code) return say('Це твій власний код.'); if (Me.d.friends[c]) return say('Ви вже дружите.');
        $('aOk').disabled = true; say('Шукаємо…'); const r = await Cloud.add(c); if (!$('aOk')) return; $('aOk').disabled = false;
        if (r) { X.shut(); welcome(r); } else say(Cloud.state === 'on' ? 'Такого коду нема. Перевір знаки.' : 'Не знайшли. Зараз додати можна, лише коли гра відкрита в обох.');
      }; $('aOk').onclick = ok; $('aCode').onkeydown = e => { if (e.key === 'Enter') ok(); };
    });
  }
  function welcome(c) { X.toast(c.name + ': візитка в гаманці'); X.fx('win'); if (isOpen()) show('Fr'); }
  async function addFriend(code, card) { const c = await Cloud.add(code, card); if (c) welcome(c); else X.toast('Не вдалося додати. Спробуй ще раз'); return c; }

  // Візитка будь-кого за столом
  function peek(s, me) {
    const c = me ? mine() : Look.cardOf(s), b = s.bot && Me.d.bots[s.ava], f = !s.bot && c.code && Me.d.friends[c.code], sc = b || f;
    X.sheet(`<div style="margin:44px 0 16px">${Look.cardHtml(c)}</div><div class="facts" style="border:0;padding-top:4px"><div><small>Рейтинг</small><b>${c.elo}</b></div><div><small>Ранг</small><b style="font-size:18px;line-height:1.6">${Me.rank(c.elo)}</b></div>${me ? `<div><small>Стрік</small><b>${c.streak}</b></div>` : `<div><small>Між вами</small><b>${sc ? (sc.w || 0) + ' : ' + (sc.l || 0) : '0 : 0'}</b></div>`}${s.bot ? '' : `<div><small>Партій</small><b>${num(c.games)}</b></div><div><small>Перемог</small><b>${num(c.wins)}</b></div><div><small>Кращий стрік</small><b>${c.best}</b></div>`}</div>
      ${!me && !s.bot && c.code ? f ? '<p class="note" style="text-align:center">Ви дружите</p>' : '<button class="pill" id="kAdd">Додати в друзі</button>' : ''}`, () => { if ($('kAdd')) $('kAdd').onclick = () => { X.shut(); addFriend(c.code, c); }; });
  }

  /* ---------- підсумок партії й вручення ---------- */
  const queue = []; let qt = 0;
  function burst(ids, n = 16) {
    if (calm.matches) return; const host = X.dlg.open ? X.dlg : document.body;
    for (let i = 0; i < n; i++) { const t = document.createElement('div'); t.innerHTML = dd(ids[i % ids.length], 'burst'); const e = t.firstChild, a = i / n * 6.28 + Math.random() * .5, r = 130 + Math.random() * 190, x = Math.cos(a) * r - 29, y = Math.sin(a) * r * .8 - 120; host.append(e);
      e.animate([{ transform: 'translate(-29px,0) scale(.2)', opacity: 1 }, { transform: `translate(${x}px,${y}px) rotate(${Math.random() * 300 - 150}deg) scale(1)`, opacity: 1, offset: .35, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${x * 1.25}px,${innerHeight * .8}px) rotate(${Math.random() * 700 - 350}deg) scale(.8)`, opacity: 1 }], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' }).onfinish = () => e.remove(); }
  }
  function result(r) {
    const nc = Me.CHIPS.filter(c => !Me.d.chips[c.id] && c.need < 1000 && c.i < 25).sort((a, b) => a.need - b.need)[0], h = nc && nc.have(Me.d);
    X.sheet(`<div class="cen fin">${r.win ? '<div class="rays"></div>' : ''}<h2 style="margin-top:20px!important">${r.win ? 'Перемога' : r.resign ? 'Партію здано' : r.fool ? 'Цього разу дурень ти' : r.durak && r.n === 2 ? 'Нічия' : r.boom ? `Рвонуло: ${r.place} місце з ${r.n}` : `${r.place} місце з ${r.n}`}</h2><small>Рейтинг</small><b class="big" id="fN">${r.old}</b><span class="d ${dir(r.delta)}">${signed(r.delta) || '0'}</span>
      <div class="fl">${r.streak ? dd(25) + 'Стрік: ' + plural(r.streak, 'перемога', 'перемоги', 'перемог') : Me.rank(r.elo) !== Me.rank(r.old) ? 'Тепер ти ' + Me.rank(r.elo).toLowerCase() : 'Ранг: ' + Me.rank(r.elo).toLowerCase()}</div></div>
      ${nc ? `<div class="next" style="padding-top:20px;align-items:center"><span style="display:flex;align-items:center;gap:8px">${dd(nc.i, '', 'width:40px;filter:grayscale(1) brightness(.6)')}До фішки «${nc.name}»</span><span>${h} з ${nc.need}</span></div><div class="pr" style="width:100%"><i id="fP" style="width:${Math.max(0, (h - (r.win ? 1 : 0)) / nc.need * 100)}%;transition:width .8s .7s var(--ease)"></i></div>` : ''}
      <button class="pill" id="fOk" style="margin-top:22px">Далі</button>`, () => {
      $('fOk').onclick = X.shut; const el = $('fN'), t0 = performance.now(), T = calm.matches ? 1 : 1100;
      loop(el, () => { const k = Math.max(0, Math.min(1, (performance.now() - t0 - 350) / T)), q = 1 - (1 - k) ** 3; el.textContent = Math.round(r.old + (r.elo - r.old) * q); return k >= 1; });
      if ($('fP')) requestAnimationFrame(() => requestAnimationFrame(() => { if ($('fP')) $('fP').style.width = h / nc.need * 100 + '%'; }));
      if (r.win) { X.fx('win'); setTimeout(() => burst([9, 10, 16, 5, 4, 12, 14]), 250); }
    });
  }
  function award(c) {
    X.sheet(`<div class="cen"><div class="rays"></div><small style="margin-top:14px">Нова фішка</small>${coinHtml(c, 'in')}<h2>${c.name}</h2><p>${c.how}</p></div><div class="two" style="margin-top:20px"><button class="btn" id="wNo">Потім</button><button class="pill" id="wPut" style="font-size:15px;padding:0 8px">На візитку</button></div>`, r => {
      coin(r, 1300); X.fx('win'); setTimeout(() => burst([c.i, 10, 16, 4]), 500);
      $('wNo').onclick = X.shut; $('wPut').onclick = () => { Me.d.look.chip = c.id; Me.save(); X.shut(); X.toast('Фішка на візитці й за столом'); };
    });
  }
  function next(ms = 0) {
    clearTimeout(qt); if (!queue.length) return;
    qt = setTimeout(() => { if (X.dlg.open || document.hidden) return next(900); const f = queue.shift(); if (!f) return; f(); X.dlg.onclose = () => { if (!X.dlg.open) { X.dlg.onclose = null; next(250); } }; }, ms);
  }
  // Подія з Me.watch. Фішку посеред партії показуємо рядком, а вручаємо, коли партія скінчиться, щоб не закрити хід.
  function event(o, ms = 2600) {
    if (o.match) queue.push(() => result(o.match)); for (const c of o.chips || []) queue.push(() => award(c));
    if (o.match) next(ms); else if (o.chips && o.chips.length) X.toast('Нова фішка: ' + o.chips.map(c => c.name).join(', '));
  }

  return { init, open, close, show, isOpen, refresh, badge, peek, addSheet, addFriend, event, next, mine, plural, get queue() { return queue.length; } };
})();
