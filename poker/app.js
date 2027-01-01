// Інтерфейс: головна, лобі, стіл. Малює лише те, що прийшло у «виді» гравця (Engine.view).
{
  const $ = id => document.getElementById(id), store = Net.store, C = window.RIVER_CONFIG;
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u2009');
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const inClaude = 'claude' in window || /claude/.test(location.hostname); // у вікні Claude сокети закриті, тож онлайн живе на сайті
  const SAY = ['Іди нахуй, дура', 'Та що ти блефуєш', 'Гамно', 'Сука, нахуй', 'Что? Не слышу'];
  const LEVEL = ['Легкі', 'Середні', 'Сильні'];

  const set = { game: 'poker', move: false, name: '', ava: Math.floor(Math.random() * 8), sound: true, dark: false, bots: 3, level: 1, stack: 2000, grow: true, time: 30, ...store.get('river-set') };
  const keep = () => store.set('river-set', set);
  const GAMES = [['poker', 'Покер'], ['durak', 'Дурень'], ['boom', 'Рвоне']], KIND = [[false, 'Підкидний'], [true, 'Переводний']], kindOf = x => x && (x.kind === 'durak' || x.kind === 'boom') ? x.kind : 'poker', isD = x => kindOf(x) === 'durak', own = x => kindOf(x) !== 'poker'; // own: своя розкладка столу, без банку й фішок
  const IN = { poker: 'покер', durak: 'дурня', boom: '«Рвоне»' }, RULES = { poker: 'Комбінації та правила', durak: 'Правила дурня', boom: 'Правила «Рвоне»' }, TITLE = { poker: 'Покер', durak: 'Дурень', boom: 'Рвоне' };
  const cfgOf = kind => kind === 'durak' ? { move: set.move, time: set.time } : kind === 'boom' ? { time: set.time } : { stack: set.stack, grow: set.grow, time: set.time };
  const who = () => { const w = { name: set.name || 'Гравець', ava: set.ava }; return { ...w, card: Me.card(w) }; };
  let room = null, v = null, prev = null, at = 0; const log = [];

  /* ---------- звук ---------- */
  let ac = null;
  addEventListener('pointerdown', () => { if (!ac) try { ac = new AudioContext(); } catch {} else if (ac.state === 'suspended') ac.resume(); });
  function tone(f, t, d, vol = .08, type = 'sine') {
    const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, s); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + .008); g.gain.exponentialRampToValueAtTime(.0001, s + d);
    o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d);
  }
  function hiss(t, d, freq, vol) {
    const n = ac.sampleRate * d | 0, b = ac.createBuffer(1, n, ac.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(ac.destination); s.start(ac.currentTime + t);
  }
  const FX = {
    card: (n = 1) => { for (let i = 0; i < n; i++) hiss(i * .11, .09, 2600, .5); },
    chip: () => { for (let i = 0; i < 3; i++) tone(2900 + i * 420, i * .045, .06, .035, 'triangle'); },
    check: () => { hiss(0, .05, 320, 1.2); hiss(.1, .05, 320, 1); },
    pop: () => { tone(180, 0, .22, .16, 'triangle'); hiss(.02, .2, 900, .8); }, boom: () => { hiss(0, .9, 120, 4); hiss(0, .35, 700, 1.6); tone(70, 0, .7, .25, 'triangle'); hiss(.25, .5, 3800, .35); },
    turn: () => { tone(660, 0, .18, .07); tone(990, .1, .25, .06); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .35, .06, 'triangle')),
  };
  const fx = (n, a) => { if (set.sound && ac && ac.state === 'running' && !document.hidden) FX[n](a); };

  /* ---------- дрібниці ---------- */
  let tt = 0;
  const toast = m => { ($('dlg').open ? $('dlg') : document.body).append($('toast')); $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2800); };
  const screen = id => { for (const s of document.querySelectorAll('.scr')) s.classList.toggle('on', s.id === id); };
  const dlg = $('dlg');
  function sheet(html, wire) { $('dlgBody').innerHTML = html; dlg.onclose = null; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; if (wire) wire($('dlgBody')); }
  const shut = () => { if (dlg.open) dlg.close(); };
  dlg.addEventListener('click', e => { if (e.target === dlg) shut(); });
  dlg.addEventListener('close', () => { if (!dlg.open) document.body.append($('toast')); }); // відкрита шторка перекриває все, що не в ній
  dlg.querySelector('.close').onclick = shut; dlg.querySelector('.close').innerHTML = Art.icon('x');
  const seg = (key, opts, cur) => `<div class="seg" data-k="${key}">${opts.map(([val, lab]) => `<button aria-pressed="${val === cur}" data-v='${JSON.stringify(val)}'>${lab}</button>`).join('')}</div>`;
  function segs(root, on) { for (const s of root.querySelectorAll('.seg')) s.onclick = e => { const b = e.target.closest('button'); if (!b) return; for (const x of s.children) x.setAttribute('aria-pressed', x === b); on(s.dataset.k, JSON.parse(b.dataset.v)); }; }
  const link = code => (location.protocol.startsWith('http') && !inClaude ? location.origin + location.pathname : C.SITE) + '#' + code;
  async function copy(t, msg) { try { await navigator.clipboard.writeText(t); toast(msg); } catch { toast(t); } }
  const share = () => shareLink(`Сідай грати в ${IN[kindOf(v)]}. Код столу: ${room.code}`, link(room.code));
  async function shareLink(text, url) {
    const data = { title: 'Полупокєр', text, url };
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share(data); } catch {} } else copy(url, 'Посилання скопійовано');
  }

  /* ---------- головна ---------- */
  function pick() { // яку гру обрано на головній
    const D = set.game === 'durak', M = set.game === 'boom'; $('home').classList.toggle('dur', D || M);
    $('fan').innerHTML = M ? [8, 2, 1, 10, 0].map((t, i) => BU.card(t * 8).replace('<div class="card', `<div style="--i:${i - 2}" class="card`)).join('') : (D ? [[4, 2], [5, 0], [6, 1], [7, 3], [8, 2]] : [[8, 0], [9, 1], [10, 2], [11, 3], [12, 0]]).map(([r, s], i) => Art.card(r * 4 + s).replace('<div class="card', `<div style="--i:${i - 2}" class="card`)).join('');
    $('lead').textContent = M ? 'Бери банки з льоху й не підірвись' : D ? 'Дурень: підкидний або переводний' : 'Техаський холдем на віртуальні фішки'; $('goHelp').textContent = RULES[set.game];
    $('pick').innerHTML = seg('game', GAMES, set.game); segs($('pick'), (k, x) => { if (set.game === x) return; set.game = x; keep(); pick(); fx('card', 3); });
  }
  $('heap').innerHTML = [5000, 1000, 500, 100].map(n => Art.chip ? Art.chip(Art.DEN.find(d => d[0] === n)) : '').join('');
  $('who').onclick = () => Cabinet.open();
  $('drift').innerHTML = [[0, 4, 12], [16, 80, 8], [5, 86, 27], [2, 3, 33], [14, 72, 40], [11, 42, 37]].map(([d, x, y], i) => Look.dd(d, '', `left:${x}%;top:${y}%;--i:${i}`)).join('');
  $('goSolo').innerHTML = Art.icon('bot') + 'Грати з ботами';
  $('goHost').innerHTML = Art.icon('people') + 'Створити лобі';
  $('goJoin').innerHTML = Art.icon('key') + 'Ввести код';
  $('goHelp').onclick = () => help(set.game);
  function home() {
    screen('home'); const D = Me.d, ch = D.look.chip && Look.chipOf(D.look.chip);
    $('whoAva').innerHTML = Look.stampAva(set.ava, D.look.c, D.look.pic); $('whoName').textContent = set.name || 'Гравець'; $('whoRank').textContent = Me.rank(D.elo) + ' · ' + D.elo;
    $('whoPen').innerHTML = (D.streak ? `<span class="fl">${Look.dd(25)}${D.streak}</span>` : '') + (ch ? Look.dd(ch.i, 'cc') : '') + (D.streak || ch ? '' : Art.icon('pen')); Cabinet.badge();
    const g = Net.Solo.saved(), r = !inClaude && Net.Room.saved();
    $('resume').innerHTML = (r ? `<button class="btn" id="reRoom">Повернутись за стіл ${esc(r.code)}</button>` : '') + (g ? `<button class="btn" id="reSolo">Продовжити ${IN[kindOf(g)]} з ботами</button>` : '');
    if (r) $('reRoom').onclick = () => rejoin(r);
    if (g) $('reSolo').onclick = () => { begin(); room = Net.Solo.resume(g, who(), cb); };
  }
  function profile(then) {
    let ava = set.ava, own = !!Me.d.look.pic; const L = Me.d.look;
    sheet(`<h2>${then ? 'Хто сідає за стіл?' : 'Твій гравець'}</h2><div class="avs">${Art.NAMES.map((n, i) => `<button aria-label="${n}" aria-pressed="${!own && i === ava}" data-i="${i}">${Art.avatar(i)}</button>`).join('')}${L.art ? `<button aria-label="Мій малюнок" aria-pressed="${own}" data-i="own">${Doodle.html(L.art)}</button>` : ''}<button class="dwn" aria-label="${L.art ? 'Змінити свій малюнок' : 'Намалювати себе'}" data-i="draw">${Art.icon('pen')}</button></div>
      <label class="fld">Імʼя<input id="pName" maxlength="14" autocomplete="nickname" value="${esc(set.name)}" placeholder="Як тебе звати за столом"></label><button class="pill" id="pOk">${then ? 'Далі' : 'Зберегти'}</button>`, d => {
      d.querySelector('.avs').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = b.dataset.i; if (i === 'draw') { const nm = $('pName').value; return Doodle.open(L.art, DX, t => { L.art = L.pic = t; set.name = nm.trim().slice(0, 14); keep(); Me.save(); if (!room) home(); profile(then); }); } own = i === 'own'; if (!own) ava = +i; for (const x of d.querySelectorAll('.avs button')) x.setAttribute('aria-pressed', x === b); };
      const ok = () => { L.pic = own ? L.art : ''; Me.save(); set.ava = ava; set.name = $('pName').value.trim().slice(0, 14); keep(); if (!room) home(); shut(); if (then) then(); };
      $('pOk').onclick = ok; $('pName').onkeydown = e => { if (e.key === 'Enter') ok(); };
    });
  }
  const DX = { sheet, shut, toast, seg, segs };
  const named = f => set.name ? f() : profile(f);

  $('goSolo').onclick = () => sheet(`<h2>${TITLE[set.game]} з ботами</h2>
    <div class="opt"><span>Скільки суперників</span>${seg('bots', [1, 2, 3, 4, 5].map(n => [n, n]), set.bots)}</div>
    <div class="opt"><span>Рівень</span>${seg('level', [...LEVEL.map((l, i) => [i, l]), [3, 'Різні']], set.level)}</div>
    ${set.game === 'durak' ? `<div class="opt"><span>Який дурень</span>${seg('move', KIND, set.move)}</div>` : set.game === 'boom' ? '' : `<div class="opt"><span>Фішки на старті</span>${seg('stack', [1000, 2000, 5000].map(n => [n, num(n)]), set.stack)}</div>
    <div class="opt"><span>Блайнди 10 / 20</span>${seg('grow', [[true, 'Ростуть'], [false, 'Незмінні']], set.grow)}</div>`}
    <button class="pill" id="soloGo">Роздати карти</button>`, d => {
    segs(d, (k, x) => { set[k] = x; keep(); });
    const g = Net.Solo.saved(), m = Me.d.match, drop = g && m && m.gid === g.gid && Me.pending(); // недограна партія, яку ця заміняє
    if (drop) $('soloGo').insertAdjacentHTML('beforebegin', '<p class="note" style="margin-bottom:12px">Є недограна партія. Нова зарахує її як поразку.</p>');
    $('soloGo').onclick = () => { shut(); if (drop) Me.resign(rules(g).view(g, 'me')); begin(); room = Net.Solo.create(who(), cfgOf(set.game), set.bots, set.level, cb, set.game); };
  });

  /* ---------- онлайн ---------- */
  if (inClaude) {
    $('onlineBtns').hidden = true; $('onlineNote').hidden = false;
    $('onlineNote').innerHTML = `Лобі для друзів працює на <a href="${C.SITE}" target="_blank" rel="noopener">сайті гри</a>`;
  }
  $('goHost').onclick = () => named(host);
  async function host() {
    begin(); try { room = await Net.Room.create(Net.newCode(), who(), cfgOf(set.game), cb, set.game); entered(); } catch (e) { fail(e); }
  }
  $('goJoin').onclick = () => joinSheet('');
  function joinSheet(code) {
    sheet(`<h2>${code ? 'Тебе кличуть за стіл' : 'Код столу'}</h2><label class="fld">Пʼять знаків від того, хто створив лобі<input class="cd" id="jCode" maxlength="5" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(code)}"></label><button class="pill" id="jOk">Сісти за стіл</button>`, () => {
      const ok = () => { const c = Net.cleanCode($('jCode').value); if (c.length < 5) return toast('У коді має бути пʼять знаків'); shut(); named(() => join(c)); };
      $('jOk').onclick = ok; $('jCode').onkeydown = e => { if (e.key === 'Enter') ok(); }; if (!code) $('jCode').focus();
    });
  }
  const fail = e => { console.error(e); quit(); toast('Не вдалося відкрити стіл. Спробуй ще раз'); };
  async function join(code) { begin(); seeking(code); try { room = await Net.Room.join(code, who(), cb); entered(); } catch (e) { fail(e); } }
  async function rejoin(s) { begin(); if (!s.g) seeking(s.code); try { room = await Net.Room.resume(s, who(), cb); entered(); } catch (e) { fail(e); } }
  function seeking(code, note) {
    sheet(`<div class="wait"><div class="spin"></div><h2 style="margin:0">Шукаємо стіл ${esc(code)}</h2><p>${note || 'Хост має тримати гру відкритою.'}</p><button class="btn" id="noSeek">Скасувати</button></div>`, () => { $('noSeek').onclick = quit; });
    dlg.onclose = () => { if (!dlg.open && room && !v) quit(); }; // close приходить із запізненням, коли шторку вже могли відкрити знову
  }
  function entered() { if (!room) return; history.replaceState(null, '', '#' + room.code); awake(); }
  // Кличемо друга: якщо сидимо за столом із ботами або ніде, спершу відкриваємо лобі.
  async function call(c) {
    if (!room || !room.online) { await host(); if (!room) return; }
    toast('Кличемо: ' + c.name); const r = await Cloud.invite(c.code, room.code); if (!room) return;
    if (r) toast(c.name + ': запрошення дійшло'); else sheet(`<h2>${esc(c.name)} зараз не в грі</h2><p style="margin-bottom:16px">Надішли посилання на стіл туди, де ви спілкуєтесь.</p><button class="pill" id="cShare">${Art.icon('share')}Надіслати посилання</button>`, () => { $('cShare').onclick = share; });
  }
  function called(c, code) {
    if (code.length !== 5 || (room && room.code === code)) return;
    if (room && room.online) return toast(c.name + ' кличе за стіл ' + code);
    const show = () => { if (dlg.open) return toast(c.name + ' кличе за стіл ' + code); fx('turn'); sheet(`<h2>${esc(c.name)} кличе за стіл</h2><div style="margin-bottom:16px">${Look.cardHtml(c)}</div><div class="two"><button class="btn" id="iNo">Не зараз</button><button class="pill" id="iYes">Сісти</button></div>`, () => { $('iNo').onclick = shut; $('iYes').onclick = () => { shut(); named(() => join(code)); }; }); };
    show();
  }
  let lock = null;
  async function awake() { try { if (room && room.online) lock = await navigator.wakeLock.request('screen'); } catch {} } // не дати екрану погаснути
  document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });

  const cb = {
    view(x, r) { if (!room) room = r; else if (room !== r) return; const first = !v; prev = v; v = x; at = Date.now(); if (first && $('noSeek')) { dlg.onclose = null; shut(); } const got = Me.watch(v); draw(); if (got) Cabinet.event(got); },
    link(up) { $('net').hidden = up || !v; $('net').textContent = 'Звʼязок зник, відновлюємо…'; if (up && v) $('net').hidden = true; },
    pic() { if (v) draw(); }, // доїхав намальований аватар
    lost() { if (!v && room) seeking(room.code, 'Поки ніхто не відповідає. Перевір код і чи відкрита гра в хоста. Ми й далі шукаємо.'); },
    quiet() { $('net').hidden = false; $('net').textContent = 'Хост мовчить, чекаємо…'; setTimeout(() => { if (room && room.quiet < 5) $('net').hidden = true; }, 4000); },
    full() { quit(); toast('За столом уже немає місця'); },
    kicked() { quit(); toast('Хост прибрав тебе зі столу'); },
    moved(x) { $('net').hidden = true; toast(x.hostId === room.id ? 'Хост зник, тепер стіл ведеш ти. Ставки повернуто' : 'Стіл веде інший гравець, гра триває'); },
  };
  function recard() { // свіжий рейтинг на візитці за столом
    if (!room) return; room.who = who(); const s = room.isHost && room.table && room.table.seat(room.id);
    if (s && JSON.stringify(s.card) !== JSON.stringify(room.who.card)) { s.card = room.who.card; room.table.onChange(); }
  }
  Me.on(() => setTimeout(recard));
  // Вийти кнопкою. Онлайн недограна партія = поразка, з ботами її можна продовжити потім.
  function out() {
    if (!room || !room.online || !v || v.phase === 'lobby' || !Me.pending()) return quit();
    sheet('<h2>Вийти зі столу?</h2><p style="margin-bottom:16px">Партія ще триває. Якщо вийти зараз, вона зарахується як поразка.</p><div class="two"><button class="btn" id="oYes" style="color:var(--red)">Вийти</button><button class="pill" id="oNo">Грати далі</button></div>', () => {
      $('oNo').onclick = shut; $('oYes').onclick = () => { const r = Me.resign(v); quit(); if (r) Cabinet.event({ match: { ...r, resign: true } }, 300); };
    });
  }
  const wipe = () => { ui.key = ui.raise = ui.pre = null; $('opps').innerHTML = $('board').innerHTML = $('hand').innerHTML = ''; delete $('hand').dataset.k; seats.clear(); D.clear(); BU.clear(); };
  function begin() { Cabinet.close(); if (room) room.leave(); room = v = prev = null; log.length = 0; wipe(); $('net').hidden = true; }
  function quit() { dlg.onclose = null; shut(); const r = room; room = null; if (r) r.leave(); if (lock) { lock.release().catch(() => {}); lock = null; } v = prev = null; D.clear(); BU.clear(); $('net').hidden = true; if (location.hash) history.replaceState(null, '', location.pathname + location.search); home(); if (Cabinet.queue) Cabinet.next(400); }
  const act = (a, x) => { const mv = v.mv; ui.raise = null; ui.pre = null; navigator.vibrate && navigator.vibrate(8); room.do('act', { a, v: x, mv }); ui.sent = mv; dock();
    setTimeout(() => { if (room && v && v.mv === mv && ui.sent === mv) { ui.sent = -1; dock(); clock(); } }, 3500); }; // повідомлення загубилось: повертаємо кнопки

  function draw() { if (v.phase === 'lobby') return lobby(); if (!$('game').classList.contains('on')) { shut(); screen('game'); } table(); }

  /* ---------- лобі ---------- */
  const swap = kind => { set.game = kind; keep(); pick(); room.do('game', { kind, cfg: cfgOf(kind) }); }; // ті самі люди, інша гра
  $('lobbyBack').innerHTML = Art.icon('back'); $('lobbyMenu').innerHTML = Art.icon('menu');
  $('share').innerHTML = Art.icon('share') + 'Запросити'; $('copy').innerHTML = Art.icon('copy') + 'Код';
  $('share').onclick = share; $('copy').onclick = () => copy(room.code, 'Код скопійовано');
  $('lobbyBack').onclick = out;
  $('lobFr').onclick = e => { const b = e.target.closest('[data-f]'); if (b && Me.d.friends[b.dataset.f]) call(Me.d.friends[b.dataset.f].card); };
  $('lobbyMenu').onclick = () => menu();
  $('start').onclick = () => room.do('start');
  function lobby() {
    screen('lobby'); const boss = room.isHost, n = v.seats.length;
    $('code').textContent = room.code; $('count').textContent = n + ' з 6';
    const FR = Object.values(Me.d.friends).filter(f => !v.seats.some(s => s.card && s.card.code === f.card.code)).sort((a, b) => (a.seen ?? 1e9) - (b.seen ?? 1e9));
    put($('lobFr'), FR.length ? `<h2>Покликати друга</h2><div class="frs">${FR.map(f => `<button data-f="${f.card.code}">${Look.stampAva(f.card.ava, f.card.look.c, f.card.look.pic)}<span>${f.seen < 100 ? '<i class="dot"></i>' : ''}${esc(f.card.name)}</span></button>`).join('')}</div>` : '');
    $('lobSeats').innerHTML = Array.from({ length: 6 }, (_, i) => {
      const s = v.seats[i];
      if (!s) return boss ? `<button class="sl free" data-bot>${Art.icon('plus')}Бот</button>` : '<div class="sl free">Вільно</div>';
      return `<div class="sl ${s.away ? 'off' : ''}"><div class="av" data-p="${i}">${face(s)}${ownChip(s)}</div><b>${esc(s.name)}</b><small>${s.away ? 'Не тут' : s.id === v.hostId ? 'Хост' : s.bot ? ['Легкий', 'Середній', 'Сильний'][s.level] : s.id === room.id ? 'Це ти' : 'За столом'}</small>${boss && s.id !== room.id ? `<button class="k" data-kick="${esc(s.id)}" aria-label="Прибрати: ${esc(s.name)}">${Art.icon('x')}</button>` : ''}</div>`;
    }).join('');
    const c = v.cfg, dur = isD(v), boo = kindOf(v) === 'boom', key = JSON.stringify(['lob', boss, kindOf(v), c]);
    if (ui.key !== key) {
      ui.key = key;
      $('cfg').innerHTML = boss ? `<h2>Налаштування</h2>
        <div class="opt"><span>Гра</span>${seg('game', GAMES, kindOf(v))}</div>
        ${dur ? `<div class="opt"><span>Який дурень</span>${seg('move', KIND, !!c.move)}</div>` : boo ? '' : `<div class="opt"><span>Фішки на старті</span>${seg('stack', [1000, 2000, 5000].map(x => [x, num(x)]), c.stack)}</div>
        <div class="opt"><span>Блайнди 10 / 20</span>${seg('grow', [[true, 'Ростуть'], [false, 'Незмінні']], c.grow)}</div>`}
        <div class="opt"><span>Час на хід</span>${seg('time', [[15, '15 с'], [30, '30 с'], [60, '60 с']], c.time)}</div>
        <div class="opt"><span>Рівень ботів, яких додаєш</span>${seg('level', LEVEL.map((l, i) => [i, l]), Math.min(2, set.level))}</div>`
        : dur ? `<p class="note">Граємо в дурня: ${c.move ? 'переводний' : 'підкидний'}, ${c.time} секунд на хід.</p>` : boo ? `<p class="note">Граємо в «Рвоне», ${c.time} секунд на хід.</p>` : `<p class="note">Граємо в покер. На старті ${num(c.stack)} фішок, блайнди 10 / 20 ${c.grow ? 'ростуть кожні ' + Engine.GROW_EVERY + ' роздач' : 'незмінні'}, ${c.time} секунд на хід.</p>`;
      segs($('cfg'), (k, x) => { if (k === 'game') { if (x !== kindOf(v)) swap(x); return; } set[k] = x; keep(); if (k !== 'level') room.do('cfg', { cfg: { [k]: x } }); });
    }
    const here = v.seats.filter(s => !s.away).length;
    $('start').hidden = !boss; $('start').disabled = here < 2;
    $('lobMsg').textContent = boss ? here < 2 ? 'Запроси друга або додай бота' : '' : 'Чекаємо, поки хост почне гру';
    if (prev && n > prev.seats.length) fx('chip');
  }
  $('lobSeats').onclick = e => { const a = e.target.closest('[data-p]'); if (a) { const s = v.seats[+a.dataset.p]; return s && Cabinet.peek(s, s.id === room.id); } const b = e.target.closest('button'); if (!b) return; if (b.dataset.kick) room.do('kick', { id: b.dataset.kick }); else room.do('bot', { level: Math.min(2, set.level) }); };

  /* ---------- стіл ---------- */
  const seats = new Map(), ui = { key: null, raise: null, pre: null, sent: -1, kind: 'poker' };
  const TALL = { 1: [[50, 2]], 2: [[23, 3], [77, 3]], 3: [[17, 12], [50, 1], [83, 12]], 4: [[14, 21], [32, 1], [68, 1], [86, 21]], 5: [[14, 24], [16, 1], [50, 1], [84, 1], [86, 24]] };
  const WIDE = { 1: [[50, 2]], 2: [[20, 8], [80, 8]], 3: [[13, 24], [50, 1], [87, 24]], 4: [[9, 34], [27, 5], [73, 5], [91, 34]], 5: [[9, 38], [26, 6], [50, 1], [74, 6], [91, 38]] };
  const LOW = { 1: [[34, 2]], 2: [[20, 8], [80, 8]], 3: [[12, 24], [34, 2], [82, 14]], 4: [[9, 34], [27, 4], [73, 4], [91, 34]], 5: [[8, 40], [20, 5], [35, 1], [66, 1], [87, 28]] }; // телефон боком: середина зверху лишається для банку
  let wide = 0;
  const stageRO = new ResizeObserver(([e]) => { const w = e.contentRect.width >= e.contentRect.height * 1.25 ? e.contentRect.height < 330 ? 2 : 1 : 0; if (w !== wide) { wide = w; if (v && v.phase !== 'lobby') place(); } D.relay(); BU.relay(); });
  stageRO.observe($('stage'));
  const others = () => { const n = v.seats.length, m = v.me; return m < 0 ? v.seats.slice(0, 5) : Array.from({ length: n - 1 }, (_, k) => v.seats[(m + 1 + k) % n]); };
  function place() {
    const list = others(), P = [TALL, WIDE, LOW][wide][list.length] || [];
    list.forEach((s, i) => { const el = seats.get(s.id); if (!el) return; el.style.left = P[i][0] + '%'; el.style.top = P[i][1] + (own(v) && !wide && P[i][1] > 20 ? 3 : 0) + '%'; el.classList.toggle('l', P[i][0] < 40); el.classList.toggle('r', P[i][0] > 60); });
  }
  const ACT = { sb: 'Мал. блайнд', bb: 'Вел. блайнд', fold: 'Фолд', check: 'Чек', call: 'Кол', bet: 'Бет', raise: 'Рейз', allin: 'Ол-ін' };
  function stat(s) { // підпис над гравцем
    const w = v.result && v.result.wins[s.id];
    if (w) return ['+' + num(w), 'win'];
    if (v.result && v.result.show && v.result.names[s.id]) return [v.result.names[s.id], ''];
    if (s.away) return ['Не тут', ''];
    if (!s.in && s.stack === 0) return ['Без фішок', ''];
    if (!s.in) return v.phase === 'play' ? ['Чекає', ''] : ['', ''];
    return s.last ? [ACT[s.last.t], s.last.t] : ['', ''];
  }
  const face = s => Look.face(s.ava, !s.bot && s.card && s.card.look && s.card.look.pic);
  const chipIx = s => { const c = s.card && s.card.look && Look.chipOf(s.card.look.chip); return c ? c.i : -1; };
  const ownChip = s => { const i = chipIx(s); return i < 0 ? '' : Look.dd(i, 'own'); };
  const betHtml = s => { if (!s.bet) return ''; const i = chipIx(s), p = Art.pile(s.bet, i < 0 ? 2 : 1); return (i < 0 ? p : p.slice(0, -7) + Look.dd(i) + '</span>') + num(s.bet); };
  const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
  const text = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const dimmed = c => v.result && v.result.show ? v.result.best.includes(c) ? 'win' : 'off' : '';

  function fly(from, to, sum, delay = 0) {
    if (calm.matches || document.hidden || !from || !to) return;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); if (!a.width && !a.height || !b.width && !b.height) return;
    const e = document.createElement('div'); e.className = 'fly'; e.innerHTML = Art.pile(sum, 3); document.body.append(e);
    const p = r => `translate(${r.left + r.width / 2 - 16}px,${r.top + r.height / 2 - 13}px)`;
    e.animate([{ transform: p(a), opacity: 1 }, { transform: p(b), opacity: 1, offset: .9 }, { transform: p(b), opacity: 0 }], { duration: 480, delay, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' }).onfinish = () => e.remove();
  }
  const spot = id => id === room.id ? $('myStack') : seats.get(id) && seats.get(id).querySelector('.av');
  const betSpot = id => id === room.id ? $('myBet') : seats.get(id) && seats.get(id).querySelector('.bt');

  // Місця суперників: спільні для обох ігор
  function sit(stat) {
    const list = others(), ids = new Set(list.map(s => s.id));
    for (const [id, el] of seats) if (!ids.has(id)) { el.remove(); seats.delete(id); }
    for (const s of list) {
      let el = seats.get(s.id);
      if (!el) { el = document.createElement('div'); el.className = 'seat'; el.innerHTML = '<div class="av"><span class="st"></span><div class="mini"></div></div><div class="nm"></div><div class="sk"></div><div class="bet bt"></div>'; el.firstChild.insertAdjacentHTML('afterbegin', '<i class="ava"></i>'); el.firstChild.onclick = () => { const x = v && v.seats.find(y => y.id === s.id); if (x && !BU.pick(x)) Cabinet.peek(x); }; $('opps').append(el); seats.set(s.id, el); }
      const q = c => el.querySelector(c), [t, c] = stat(s, v.seats.indexOf(s));
      text(q('.st'), t); q('.st').className = 'st c-' + c;
      const fc = face(s); if (el._f !== fc) { el._f = fc; q('.av>.ava').outerHTML = fc; }
      const oc = chipIx(s), ow = q('.own'); if (el._c !== oc) { el._c = oc; if (ow) ow.remove(); if (oc >= 0) q('.av').insertAdjacentHTML('beforeend', ownChip(s)); }
      text(q('.nm'), s.name);
    }
    return list;
  }
  const speak = () => { for (const s of v.says) if (!shown.has(s.n)) { shown.add(s.n); bubble(s.id, s.t); } };
  function table() {
    const kind = kindOf(v), dur = kind === 'durak', U = dur ? D : BU; if (ui.kind !== kind) { wipe(); ui.kind = kind; } $('game').classList.toggle('dur', dur); $('game').classList.toggle('boo', kind === 'boom');
    if (own(v)) {
      text($('info'), (room.online ? room.code + '  ' : '') + (dur ? v.cfg.move ? 'Переводний' : 'Підкидний' : 'Рвоне'));
      U.see(v); for (const s of sit(U.stat)) U.seat(seats.get(s.id), s); place(); U.table(v, prev); speak();
      if (log.length > 150) log.splice(0, log.length - 150);
      if (v.turn === v.me && v.me >= 0 && !(prev && prev.turn === v.me && prev.mv === v.mv)) { fx('turn'); if (room.online && navigator.vibrate) navigator.vibrate(60); }
      dock(); return clock();
    }
    const p = prev && prev.phase !== 'lobby' ? prev : null, fresh = !p || p.hand !== v.hand, res = v.result;
    // фішки, що летять у банк, стартують зі старих місць
    if (p && !fresh && (v.street > p.street || (res && !p.result))) for (const s of p.seats) if (s.bet) fly(betSpot(s.id), $('potSum'), s.bet);

    const [sb, bb] = v.hand ? [v.sb, v.bb] : [10, 20];
    text($('info'), (room.online ? room.code + '  ' : '') + num(sb) + ' / ' + num(bb));
    for (const s of sit(stat)) {
      const el = seats.get(s.id), q = c => el.querySelector(c);
      text(q('.sk'), num(s.stack)); put(q('.bt'), betHtml(s));
      el.classList.toggle('act', v.turn >= 0 && v.seats[v.turn].id === s.id);
      el.classList.toggle('gone', s.away || !s.in || s.folded); el.classList.toggle('won', !!(res && res.wins[s.id]));
      const m = q('.mini'), d = q('.d'), dealt = s.in && s.n;
      if (dealt) put(m, s.cards ? s.cards.map((x, i) => Art.card(x, dimmed(x) + ' in').replace('<div ', `<div style="--dl:${i * 120}ms" `)).join('') : Art.back() + Art.back());
      m.classList.toggle('open', !!(s.cards && dealt)); m.classList.toggle('away', !dealt || s.folded);
      if (v.dealerId === s.id && !d) q('.av').insertAdjacentHTML('beforeend', '<span class="d" title="Дилер">Д</span>'); else if (v.dealerId !== s.id && d) d.remove();
    }
    place();

    const B = $('board');
    if (!B.children.length) B.innerHTML = '<div class="sl0"></div>'.repeat(5);
    let k = 0;
    [...B.children].forEach((el, i) => {
      const c = v.board[i], cur = el.dataset.c;
      if (c === undefined) { if (cur) { el.innerHTML = ''; delete el.dataset.c; el.classList.remove('has'); } return; }
      if (cur !== String(c)) { el.dataset.c = c; el.innerHTML = Art.card(c, 'in'); el.firstChild.style.setProperty('--dl', k++ * 130 + 'ms'); el.classList.add('has'); }
      const x = dimmed(c); el.firstChild.classList.toggle('win', x === 'win'); el.firstChild.classList.toggle('off', x === 'off');
    });
    if (k) fx('card', k);

    const me = v.seats[v.me], H = $('hand');
    if (me) {
      const key = me.n ? v.hand + ':' + me.cards : '';
      if (H.dataset.k !== key) { H.dataset.k = key; H.innerHTML = me.n ? me.cards.map(c => Art.card(c)).join('') : ''; if (me.n) { if (!calm.matches) [...H.children].forEach((c, i) => c.animate([{ transform: 'translateY(-160%) rotate(-30deg) scale(.5)', opacity: 0 }, {}], { duration: 420, delay: 120 * i, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' })); fx('card', 2); } }
      for (const c of H.children) { const x = res && res.show && !me.folded ? dimmed(+c.dataset.c) : ''; c.classList.toggle('win', x === 'win'); c.classList.toggle('off', x === 'off'); }
      H.classList.toggle('out', me.folded);
      const [t, c] = stat(me); text($('myStat'), v.turn === v.me || t === v.label ? '' : t); $('myStat').className = 'c-' + c;
      text($('myStack'), num(me.stack)); text($('myHand'), v.label); put($('myBet'), betHtml(me)); $('myBet').className = 'bet';
      text($('myTag'), v.dealerId === me.id ? 'Д' : '');
    }

    // банк або підсумок роздачі
    const wins = res ? Object.keys(res.wins) : [];
    $('pot').classList.toggle('res', !!res);
    text($('potLab'), v.ended ? 'Партію завершено' : res ? wins.length > 1 ? 'Банк ділять' : v.seats.find(s => s.id === wins[0]) ? wins[0] === room.id ? 'Твій банк' : 'Забирає ' + v.seats.find(s => s.id === wins[0]).name : '' : 'Банк');
    const sum = res ? wins.length > 1 ? res.sum : res.wins[wins[0]] : v.pot;
    text($('potSum'), num(sum)); put($('potPile'), Art.pile(sum, 3));
    text($('potSub'), res && res.show ? wins.length > 1 ? wins.map(i => (v.seats.find(s => s.id === i) || {}).name).join(' і ') : res.names[wins[0]] : '');

    // рух фішок, звуки, журнал
    if (p) for (const s of v.seats) {
      const o = p.seats.find(x => x.id === s.id); if (!o) continue;
      if (s.bet > (fresh ? 0 : o.bet)) { fly(spot(s.id), betSpot(s.id), s.bet - (fresh ? 0 : o.bet)); if (!fresh) fx('chip'); }
      if (!fresh && s.last && JSON.stringify(s.last) !== JSON.stringify(o.last)) {
        if (s.last.t === 'check') fx('check'); if (s.last.t === 'fold') fx('card');
        log.push(`${esc(s.name)}: ${ACT[s.last.t].toLowerCase()}${s.last.v ? ' ' + num(s.last.v) : ''}`);
      }
    }
    if (fresh && v.hand && v.phase === 'play') log.push(`<b>Роздача ${v.hand}</b>`);
    if (p && !fresh && v.board.length > p.board.length) log.push('Стіл: ' + v.board.map(c => Art.RK[c >> 2] + '♠♥♦♣'[c & 3]).join(' '));
    if (res && !(p && p.result)) {
      wins.forEach((id, i) => { setTimeout(() => room && fly($('potSum'), spot(id), res.wins[id]), 500 + i * 120); log.push(`${esc((v.seats.find(s => s.id === id) || {}).name || '')} забирає ${num(res.wins[id])}${res.names[id] ? ' (' + res.names[id].toLowerCase() + ')' : ''}`); });
      if (wins.includes(room.id)) fx('win');
    }
    if (log.length > 150) log.splice(0, log.length - 150);
    speak();
    if (v.turn === v.me && v.me >= 0 && !(p && p.turn === v.me && p.mv === v.mv)) {
      if (ui.pre && !v.legal.check) { ui.pre = null; const mv = v.mv; setTimeout(() => room && v && v.mv === mv && v.legal && act('fold'), 350); }
      else if (ui.pre) { ui.pre = null; const mv = v.mv; setTimeout(() => room && v && v.mv === mv && v.legal && act('check'), 350); }
      else { fx('turn'); if (room.online && navigator.vibrate) navigator.vibrate(60); }
    }
    if (!p || p.mv !== v.mv) ui.raise = null;
    if (!me || !me.in || me.folded || fresh && p) ui.pre = null;
    dock(); clock();
  }
  const shown = new Set();
  function bubble(id, t) {
    const host = id === room.id ? own(v) ? $(isD(v) ? 'dMe' : 'dMeB') : document.querySelector('.mine .left') : seats.get(id); if (!host || !t) return;
    host.querySelectorAll('.bub').forEach(b => b.remove());
    const b = document.createElement('div'); b.className = 'bub'; b.textContent = t; host.append(b); setTimeout(() => b.remove(), 2600 + t.length * 40);
  }

  /* ---------- годинник ходу ---------- */
  function clock() {
    if (!v || v.turn < 0) return;
    const T = v.cfg.time * 1000, left = v.left ? Math.max(0, v.left - (Date.now() - at)) : 0, pc = v.left ? left / T * 100 : 100;
    const s = v.seats[v.turn], el = s && seats.get(s.id); if (el) el.querySelector('.av').style.setProperty('--p', pc);
    const tm = document.querySelector('.tm'); if (tm) { tm.style.setProperty('--p', pc); const i = tm.querySelector('i'); if (i) text(i, '0:' + String(Math.min(59, Math.ceil(left / 1000))).padStart(2, '0')); }
  }
  setInterval(clock, 200);

  /* ---------- пульт ---------- */
  $('gameMenu').innerHTML = Art.icon('menu'); $('gameMenu').onclick = $('info').onclick = () => menu();
  $('sayBtn').innerHTML = Art.icon('say');
  const sound = () => { $('snd').innerHTML = Art.icon(set.sound ? 'on' : 'off'); $('snd').setAttribute('aria-pressed', set.sound); };
  const flip = k => { set[k] = !set[k]; keep(); sound(); document.body.classList.toggle('dark', set.dark); };
  $('snd').onclick = () => flip('sound');
  $('sayBox').innerHTML = SAY.map((t, i) => `<button data-i="${i}">${t}</button>`).join('') + `<form id="sayForm"><input id="sayIn" maxlength="60" placeholder="Напиши своє" aria-label="Своя репліка" autocomplete="off" enterkeyhint="send"><button class="round" aria-label="Надіслати">${Art.icon('send')}</button></form>`;
  $('sayBtn').onclick = e => { e.stopPropagation(); $('sayBox').hidden = !$('sayBox').hidden; liftSay(); };
  // клавіатура телефона не змінює висоту сторінки, тому панель піднімаємо над нею самі
  const vv = window.visualViewport, liftSay = () => { if ($('sayBox').hidden) return; const kb = vv ? $('game').getBoundingClientRect().bottom - vv.offsetTop - vv.height : 0; $('sayBox').style.bottom = Math.max($('dock').offsetHeight, kb) + 8 + 'px'; };
  if (vv) { vv.addEventListener('resize', liftSay); vv.addEventListener('scroll', liftSay); }
  $('sayBox').onclick = e => { if (e.target.dataset.i) room.do('say', { s: SAY[e.target.dataset.i] }); else e.stopPropagation(); };
  $('sayIn').onblur = () => scrollTo(0, 0);
  $('sayForm').onsubmit = e => { e.preventDefault(); const s = $('sayIn').value.trim(); if (!s) return $('sayIn').focus(); room.do('say', { s }); $('sayIn').value = ''; $('sayIn').blur(); $('sayBox').hidden = true; };
  document.addEventListener('click', () => { $('sayBox').hidden = true; });

  function dock() {
    const me = v.seats[v.me], l = ui.sent === v.mv ? null : v.legal, cur = v.turn >= 0 ? v.seats[v.turn] : null, boss = room.isHost;
    let bar = '', html = '', key; if (own(v)) { [bar, html, key] = (isD(v) ? D : BU).dock(boss); return pult(bar, html, key); }
    const btn = (id, cls, txt) => `<button class="${cls}" data-do="${id}">${txt}</button>`;
    if (l && me) {
      bar = `<span class="tm">Твій хід${v.left ? ' <i></i>' : ''}</span>`;
      if (ui.raise !== null) { key = 'raise' + v.mv; html = raiseHtml(l); }
      else {
        const call = l.call >= me.stack && !l.check;
        key = 'acts' + v.mv;
        html = `<div class="acts"><button class="a f" data-do="fold"><kbd>F</kbd><span>${Art.icon('fold')}</span>Фолд</button>
          <button class="a c" data-do="${l.check ? 'check' : 'call'}"><kbd>C</kbd><span>${Art.icon(l.check ? 'check' : 'call')}</span>${l.check ? 'Чек' : (call ? 'Ол-ін ' : 'Кол ') + num(l.call)}</button>
          <button class="a r" data-do="raise" ${l.raise ? '' : 'disabled'}><kbd>R</kbd><span>${Art.icon('raise')}</span>${v.cur ? 'Рейз' : 'Бет'}</button></div>`;
      }
    } else if (v.phase === 'over' || (me && me.stack === 0 && !me.in) || (me && me.stack === 0 && v.phase === 'show')) {
      const rich = v.seats.filter(s => s.stack > 0), won = v.phase === 'over' && me && me.stack > 0, bust = me && me.stack === 0;
      key = 'end' + v.phase + v.hand + bust + rich.length + boss;
      html = `<div class="msg"><p>${v.ended ? 'Хост завершив партію' : won ? 'Стіл твій: усі фішки в тебе' : v.phase === 'over' && rich[0] ? 'Усі фішки забирає ' + esc(rich[0].name) : 'Фішки скінчились'}</p><div class="two">
        ${boss && (v.phase === 'over' || !room.online) ? btn('restart', 'pill', 'Нова партія') : ''}${bust && !v.ended ? btn('rebuy', boss && (v.phase === 'over' || !room.online) ? 'btn' : 'pill', 'Докупити ' + num(v.cfg.stack)) : btn('quit', 'btn', 'Вийти')}</div></div>`;
    } else if (me && me.away) { key = 'away'; html = `<div class="msg"><p>Кілька ходів минули без тебе, тож зараз ти не в грі</p>${btn('back', 'pill', 'Повернутись за стіл')}</div>`; }
    else if (v.phase === 'wait') { key = 'wait'; html = `<div class="msg"><p>Чекаємо, поки хтось повернеться за стіл</p>${btn('share', 'pill', 'Запросити')}</div>`; }
    else if (me && !me.in) { key = 'next'; html = '<div class="msg"><p>Сядеш у гру з наступної роздачі</p></div>'; }
    else if (me && me.folded) { key = 'folded'; html = '<div class="msg"><p>Твої карти скинуто, дограють інші</p></div>'; }
    else if (v.phase === 'show') { key = 'show'; html = '<div class="msg"><p>Зараз буде нова роздача</p></div>'; }
    else if (me && me.allin) { key = 'allin'; html = '<div class="msg"><p>Усі твої фішки в банку. Тримаємо кулаки</p></div>'; }
    else { key = 'pre' + !!ui.pre; html = `<div class="msg"><button class="btn pre" data-do="pre" aria-pressed="${!!ui.pre}">Чек або фолд, коли дійде до мене</button></div>`; }
    if (!l) bar = cur ? (cur.id === room.id ? '' : `Ходить <b>${esc(cur.name)}</b>`) : v.pend && v.open ? 'Карти на стіл' : '';
    pult(bar, html, key, l);
  }
  function pult(bar, html, key, l) {
    put($('turn'), bar);
    if (ui.key !== key) { ui.key = key; $('acts').innerHTML = html; if (key.startsWith('raise')) wireRaise(l); }
    $('dock').classList.toggle('raising', key.startsWith('raise'));
  }
  const XU = { $, text, put, esc, fx, log, plural: Cabinet.plural, act, dock, wide: () => wide, calm: () => calm.matches, busy: () => !v || ui.sent === v.mv, seatOf: id => seats.get(id) }, D = DurakUI(XU), BU = BoomUI(XU); pick();
  const DO = {
    fold: () => act('fold'), check: () => act('check'), call: () => act('call'), raise: () => { ui.raise = v.legal.min; dock(); clock(); }, noraise: () => { ui.raise = null; dock(); clock(); }, bet: () => act('raise', ui.raise),
    pre: () => { ui.pre = !ui.pre; dock(); }, rebuy: () => room.do('rebuy'), restart: () => room.do('restart'), back: () => room.do('back'), quit, share, ...D.DO, ...BU.DO,
  };
  $('acts').onclick = e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) DO[b.dataset.do](); };

  function raiseHtml(l) {
    const dens = Art.DEN.filter(d => d[0] >= v.cfg.sb && d[0] >= v.bb / 4 && d[0] <= Math.max(v.bb, l.max)).slice(-5);
    return `<div class="rz"><div class="top"><div><small>${v.cur ? 'Підняти до' : 'Поставити'}</small><b id="rSum"></b></div><div class="ps">${[['min', 'Мін'], ['half', '½'], ['pot', 'Банк'], ['max', 'Ол-ін']].map(([k, t]) => `<button data-p="${k}">${t}</button>`).join('')}</div></div>
      <div class="cs">${dens.map(d => `<button data-add="${d[0]}" aria-label="Додати ${d[2]}">${Art.chip(d)}</button>`).join('')}</div>
      <input type="range" id="rng" aria-label="Розмір ставки" min="${l.min}" max="${l.max}" step="1">
      <div class="go"><button class="round" data-do="noraise" aria-label="Назад">${Art.icon('back')}</button><button class="pill" data-do="bet" id="rGo"></button></div></div>`;
  }
  function wireRaise(l) {
    const R = $('rng'), unit = v.cfg.sb;
    const to = x => {
      x = Math.min(l.max, Math.max(l.min, Math.round(x))); ui.raise = x; R.value = x; R.style.setProperty('--f', (l.max > l.min ? (x - l.min) / (l.max - l.min) * 100 : 100) + '%');
      text($('rSum'), num(x)); text($('rGo'), x >= l.max ? 'Ол-ін ' + num(x) : (v.cur ? 'Рейз до ' : 'Бет ') + num(x));
    };
    R.oninput = () => { const x = +R.value; to(x >= l.max - unit / 2 ? l.max : x <= l.min + unit / 2 ? l.min : Math.round(x / unit) * unit); };
    $('acts').querySelector('.ps').onclick = e => { const p = e.target.dataset.p, base = v.cur + l.call; if (p) to(p === 'min' ? l.min : p === 'max' ? l.max : Math.round((v.cur + (l.pot + l.call) * (p === 'half' ? .5 : 1)) / unit) * unit); };
    $('acts').querySelector('.cs').onclick = e => { const b = e.target.closest('[data-add]'); if (b) { fx('chip'); const a = +b.dataset.add; to(ui.raise + a); } };
    to(l.min);
  }
  addEventListener('keydown', e => {
    if (e.target.id === 'sayIn') { if (e.key === 'Escape') { e.target.blur(); $('sayBox').hidden = true; } return; } // літери в полі не мають ставати ходами
    if (!v || dlg.open || e.metaKey || e.ctrlKey || e.altKey || !v.legal || !$('game').classList.contains('on')) return;
    const k = e.code; if (e.target.tagName === 'BUTTON' && k === 'Enter') return; if (own(v)) return (isD(v) ? D : BU).key(k);
    if (ui.raise !== null) { if (k === 'Enter') DO.bet(); else if (k === 'Escape') DO.noraise(); return; }
    if (ui.sent === v.mv) return;
    if (k === 'KeyF') DO.fold(); else if (k === 'KeyC') DO[v.legal.check ? 'check' : 'call'](); else if (k === 'KeyR' && v.legal.raise) DO.raise();
  });

  /* ---------- меню, довідка ---------- */
  function menu() {
    const boss = room.isHost && v.phase !== 'lobby', chipsOn = !own(v), K = kindOf(v), sw = (k, t) => `<button class="sw" data-sw="${k}" aria-pressed="${!!set[k]}">${t}<i></i></button>`;
    sheet(`<h2>${room.online ? 'Стіл ' + esc(room.code) : TITLE[K] + ' з ботами'}</h2><div class="stack">${room.online ? '<button class="pill" id="mShare">Запросити друзів</button>' : ''}
      <div>${sw('sound', 'Звук')}${sw('dark', 'Чорні карти')}</div><button class="btn" id="mHelp">${RULES[K]}</button>${boss && room.online && (v.phase === 'over' || v.phase === 'wait') ? GAMES.filter(g => g[0] !== K).map(g => `<button class="btn" data-swap="${g[0]}">Перейти на ${IN[g[0]]}</button>`).join('') : ''}${boss && chipsOn && room.online && v.phase !== 'over' && Me.pending() ? '<button class="btn" id="mEnd">Завершити партію й порахувати фішки</button>' : ''}${boss ? `<button class="btn" id="mNew">Почати гру спочатку${!room.online && Me.pending() ? '<br><small>Ця партія зарахується як поразка</small>' : ''}</button>` : ''}<button class="btn" id="mQuit" style="color:var(--red)">${room.online ? 'Вийти зі столу' : 'На головну'}</button></div>
      ${log.length ? `<h3>Хід гри</h3><div class="log" id="mLog">${log.map(x => x.startsWith('<b>') ? x : `<span>${x}</span>`).join('')}</div>` : ''}`, d => {
      for (const b of d.querySelectorAll('.sw')) b.onclick = () => { flip(b.dataset.sw); b.setAttribute('aria-pressed', !!set[b.dataset.sw]); };
      if ($('mShare')) $('mShare').onclick = share; $('mHelp').onclick = () => help(K); for (const b of d.querySelectorAll('[data-swap]')) b.onclick = () => { shut(); swap(b.dataset.swap); }; $('mQuit').onclick = out; if ($('mEnd')) $('mEnd').onclick = () => { shut(); room.do('finish'); };
      if ($('mNew')) $('mNew').onclick = () => { shut(); if (!room.online) { Me.resign(v); } room.do('restart'); };
      if ($('mLog')) $('mLog').scrollTop = 1e6;
    });
  }
  function help(kind) {
    if (kind === 'boom') return sheet(`<h2>Правила «Рвоне»</h2><p>Бабусин льох, три полиці закруток, і кілька банок уже здулись. Бери по одній і не підірвись. Виграє той, хто лишився останнім.</p>
      <h3>Хід</h3><p>Зіграй скільки завгодно карток або жодної, а тоді візьми крайню банку з будь-якої полиці. Що в ній, те йде тобі в руку. Чого не видно, те й небезпечно.</p>
      <h3>Здута банка</h3><p>Є закатка: вона рятує, і ти ховаєш банку назад на будь-яку полицю, скраю чи кудись углиб. Нема закатки: рвонуло, і ти вилітаєш. Здутих завжди на одну менше, ніж гравців.</p>
      <h3>Картки</h3><div class="bhelp">${[1, 2, 3, 4, 5, 6, 7].map(t => `<div>${BU.card(t * 8)}<p><b>${BU.NAME[t]}</b><br>${BU.WHAT[t]}</p></div>`).join('')}</div>
      <h3>Наїдки</h3><p>Огірки, помідори, варення, компот і гриби поодинці нічого не роблять.<br><b>Дві однакові банки</b>: тягнеш у когось картку навмання.<br><b>Три різні</b>: застілля, хтось на твій вибір бере банку просто зараз.</p>
      <h3>На початку</h3><p>Кожен має закатку й ще пʼять карток.</p>
      <h3>Рейтинг</h3><p>Спільний з іншими іграми. Хто довше протримався, той вище. Вийти зі столу посеред партії означає поразку.</p>`);
    if (kind === 'durak') return sheet(`<h2>Правила дурня</h2><p>Колода на 36 карт, від шістки до туза, по шість карт у руки. Мета: позбутись усіх карт. Хто лишився з картами останнім, той дурень.</p>
      <h3>Хід</h3><p>Нападник кладе карту або кілька однакових. Захисник бʼє кожну старшою картою тієї ж масті або козирем. Козир бʼє все, а його бʼє лише старший козир.</p>
      <h3>Підкидання</h3><p>Коли все побито, решта може підкинути карти тих рангів, що вже лежать на столі. Разом не більше шести й не більше, ніж карт у захисника. Перший відбій: до пʼяти.</p>
      <h3>Біта або «беру»</h3><p>Відбито: карти йдуть у біту, далі ходить захисник. Не відбито: він забирає все зі столу й пропускає хід. Потім усі добирають до шести карт.</p>
      <h3>Переводний</h3><p>Поки ще нічого не побито, можна покласти карту того ж рангу, і відбиватиметься вже наступний гравець.</p>
      <h3>Як ходити</h3><p>Торкнись карти, щоб обрати, і ще раз, щоб походити. Або просто перетягни її на стіл.</p>
      <h3>Перший хід</h3><p>Першим ходить той, у кого найменший козир. У наступних партіях ходять під дурня.</p>
      <h3>Рейтинг</h3><p>Спільний із покером. Хто раніше лишився без карт, той вище, дурень програє всім. Перемога зараховується тому, хто вийшов першим. Якщо вийти зі столу, поки карти в руках, це поразка.</p>`);
    const P = t => t.split(' ').map(x => Art.card('23456789TJQKA'.indexOf(x[0]) * 4 + 'shdc'.indexOf(x[1]))).join('');
    const L = [['Флеш-рояль', 'Ts Js Qs Ks As'], ['Стріт-флеш', '5h 6h 7h 8h 9h'], ['Каре', 'Qs Qh Qd Qc 4s'], ['Фул-хаус', 'Ks Kh Kd 9c 9s'], ['Флеш', '2d 6d 9d Jd Ad'], ['Стріт', '4s 5h 6d 7c 8s'], ['Трійка', '8s 8h 8d Kc 3s'], ['Дві пари', 'Js Jh 5d 5c As'], ['Пара', 'As Ah 9d 6c 2s'], ['Старша карта', 'As Jh 8d 5c 3s']];
    sheet(`<h2>Комбінації та правила</h2><div class="combo">${L.map(([n, c]) => `<div>${n}<span>${P(c)}</span></div>`).join('')}</div>
      <h3>Як грати</h3><p>Кожен отримує дві закриті карти. На стіл викладають пʼять спільних: три, потім одну й ще одну. Найкраща пʼятірка із семи карт забирає банк, або всі інші скидають раніше.</p>
      <h3>Слова за столом</h3><p><b>Блайнди</b>: обовʼязкові ставки двох гравців після дилера.<br><b>Чек</b>: пропустити, якщо ніхто не ставив.<br><b>Кол</b>: зрівняти ставку.<br><b>Рейз</b>: підняти її.<br><b>Фолд</b>: скинути карти.<br><b>Ол-ін</b>: поставити все.</p>
      <h3>Чесність</h3><p>Фішки віртуальні, купити чи вивести їх не можна. Онлайн карти здає телефон хоста, чужі карти до тебе не приходять до розкриття. Сам хост теоретично може підглянути, тож грай із тими, кому довіряєш.</p>
      <h3>Рейтинг</h3><p>Працює як у шахах: старт 1000, за перемогу над сильнішими дають більше. Партія рахується з третьої роздачі й закінчується, коли в тебе всі фішки або жодної. Докупка партію не рятує. Рейтинг рахує твій телефон, тож він для своїх, а не для турнірів.</p>`);
  }

  /* ---------- старт ---------- */
  Cabinet.init({ sheet, shut, toast, screen, home, who, set, keep, seg, segs, copy, fx, inClaude, dlg, call, url: link, share: shareLink, solo: () => $('goSolo').click() });
  document.body.classList.toggle('dark', set.dark); sound(); home();
  const look = x => { if (x.name) set.name = String(x.name).slice(0, 14); if (x.ava >= 0) set.ava = x.ava | 0; keep(); if ($('home').classList.contains('on')) home(); }; // акаунт приїхав з іншого пристрою
  Cloud.start(() => ({ ...who(), name: set.name || (Me.d.hands ? 'Гравець' : '') }), { look, changed: () => { Cabinet.refresh(); if (v && v.phase === 'lobby') lobby(); }, request: c => { toast(c.name + ' хоче дружити'); fx('turn'); Cabinet.refresh(); }, call: called });
  function route() {
    const fr = location.hash.match(/^#u-([A-Z0-9]{6})$/i); if (fr) { history.replaceState(null, '', location.pathname + location.search); if (!inClaude && !room) named(() => { Cabinet.open('Fr'); Cabinet.addSheet(fr[1].toUpperCase()); }); return; }
    const code = Net.cleanCode(location.hash.slice(1)); if (inClaude || code.length !== 5 || room) return;
    const s = Net.Room.saved(code); s ? rejoin(s) : joinSheet(code);
  }
  addEventListener('hashchange', route); route();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !inClaude) navigator.serviceWorker.register('sw.js').catch(() => {});
}
