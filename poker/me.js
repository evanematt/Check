// Акаунт гравця: рейтинг Ело, стріки, нагородні фішки, календар ігор, друзі. Без DOM, щоб можна було тестувати.
// Живе в localStorage (river-me). Якщо в Supabase запущено setup.sql, cloud.js ще й синхронізує його.
const Me = (() => {
  const E = typeof Engine !== 'undefined' ? Engine : require('./engine.js');
  const KEY = 'river-me', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const BOT_ELO = [800, 1100, 1400], START = 1000, MIN_HANDS = 3;
  const rand = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => ABC[x % ABC.length]).join('');
  const RANKS = [[0, 'Новачок'], [900, 'Гравець'], [1050, 'Спритник'], [1200, 'Майстер'], [1350, 'Акула'], [1500, 'Гросмейстер'], [1700, 'Легенда']];
  const rank = e => RANKS.reduce((a, r) => e >= r[0] ? r[1] : a, RANKS[0][1]);
  const CAT = ['Старша карта', 'Пара', 'Дві пари', 'Трійка', 'Стріт', 'Флеш', 'Фул-хаус', 'Каре', 'Стріт-флеш', 'Флеш-рояль'];

  // Нагородні фішки. have / need — для смужки прогресу; порядок збігається зі спрайтом.
  const CHIPS = [
    ['melon', 'Кавун', '1 виграна партія', d => d.wins, 1], ['donut', 'Пончик', '3 виграні партії', d => d.wins, 3], ['vinyl', 'Платівка', '5 виграних партій', d => d.wins, 5],
    ['sunflower', 'Соняшник', '10 виграних партій', d => d.wins, 10], ['disco', 'Диско', '25 виграних партій', d => d.wins, 25], ['galaxy', 'Галактика', '50 виграних партій', d => d.wins, 50], ['crown', 'Корона', '100 виграних партій', d => d.wins, 100],
    ['fire', 'Вогонь', 'Стрік: 3 перемоги поспіль', d => d.best, 3], ['bolt', 'Блискавка', 'Стрік: 5 перемог поспіль', d => d.best, 5], ['eye', 'Око', 'Рейтинг 1200', d => d.peak, 1200], ['holo', 'Голограма', 'Рейтинг 1500', d => d.peak, 1500],
    ['clover', 'Конюшина', 'Виграти банк із каре', d => d.combo[7], 1], ['unicorn', 'Єдиноріг', 'Стріт-флеш або флеш-рояль', d => d.combo[8] + d.combo[9], 1], ['cat', 'Чорний кіт', 'Обіграти живу людину', d => d.human, 1],
  ].map(([id, name, how, have, need], i) => ({ id, name, how, have, need, i: 18 + i }));

  const blank = () => ({
    v: 1, rev: 0, code: rand(6), secret: rand(26), elo: START, peak: START, games: 0, wins: 0, streak: 0, best: 0, hands: 0, taken: 0, big: 0, human: 0,
    combo: Array(10).fill(0), top: null, durak: { g: 0, w: 0, f: 0 }, boom: { g: 0, w: 0 }, hist: [], days: {}, chips: {}, friends: {}, reqs: {}, bots: {}, match: null,
    look: { p: Math.floor(Math.random() * 10), c: Math.floor(Math.random() * 10), f: 0, line: '', chip: '', pic: '', art: '', st: [] }, // art: власний малюнок, pic: він же, коли обраний замість персонажа
  });
  let d = null; const subs = [];
  function load(raw) {
    if (raw === undefined) try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { raw = null; }
    const b = blank(); d = raw && raw.v === 1 ? { ...b, ...raw, look: { ...b.look, ...raw.look }, durak: { ...b.durak, ...raw.durak }, boom: { ...b.boom, ...raw.boom } } : b; return d;
  }
  function save(quiet) { d.rev++; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} if (!quiet) subs.forEach(f => f()); }

  /* ---------- намальовані аватари ---------- */
  // Рядок малюнка (див. doodle.js) важкий, тому за столом ходить лише «#відбиток», а сам малюнок net.js передає окремо один раз.
  const pics = (() => {
    const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', MAX = 2400, M = new Map();
    const ok = t => typeof t === 'string' && t.length > 5 && t.length <= MAX && /^[\w-](\.[\w-]{5,})+$/.test(t) && t.split('.').slice(1).every(q => q.length % 2);
    function hash(t) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a ^= b >>> 15; b ^= a >>> 13; return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
    function put(t) { if (!ok(t)) return ''; const h = '#' + hash(t); M.delete(h); M.set(h, t); if (M.size > 60) M.delete(M.keys().next().value); return h; }
    const isRef = t => typeof t === 'string' && /^#[a-z0-9]{2,16}$/.test(t);
    const get = t => isRef(t) ? M.get(t) || '' : ok(t) ? t : ''; // '' = ще не маємо
    const slim = c => { const t = c && c.look && c.look.pic; return t && !isRef(t) ? { ...c, look: { ...c.look, pic: put(t) } } : c; };
    return { ABC, MAX, ok, hash, put, get, isRef, slim };
  })();

  /* ---------- публічна візитка ---------- */
  const int = (x, a, b) => Math.min(b, Math.max(a, Math.round(Number(x)) || 0)), str = (x, n) => String(x == null ? '' : x).slice(0, n);
  const chipIds = new Set(CHIPS.map(c => c.id));
  // Усе, що прийшло з мережі, проходить тут: лише відомі поля, числа в межах, рядки короткі. HTML екранує той, хто малює.
  function clean(c) {
    if (!c || typeof c !== 'object') return null;
    const l = c.look && typeof c.look === 'object' ? c.look : {};
    return {
      code: str(c.code, 6).toUpperCase().replace(/[^A-Z0-9]/g, ''), name: str(c.name, 14) || 'Гравець', ava: int(c.ava, 0, 7), elo: int(c.elo, 100, 3500), games: int(c.games, 0, 1e6), wins: int(c.wins, 0, 1e6), streak: int(c.streak, 0, 1e6), best: int(c.best, 0, 1e6),
      look: { p: int(l.p, 0, 9), c: int(l.c, 0, 9), f: int(l.f, 0, 5), line: str(l.line, 28), chip: chipIds.has(l.chip) ? l.chip : '', pic: pics.get(l.pic) || (pics.isRef(l.pic) ? l.pic : ''), st: (Array.isArray(l.st) ? l.st : []).slice(0, 6).filter(Array.isArray).map(s => [int(s[0], 0, 31), int(s[1], 0, 100), int(s[2], 0, 100), int(s[3], -180, 180), int(s[4], 50, 200)]) },
    };
  }
  const card = who => clean({ code: d.code, name: who.name, ava: who.ava, elo: d.elo, games: d.games, wins: d.wins, streak: d.streak, best: d.best, look: d.look });

  /* ---------- Ело ---------- */
  // foes: [[рейтинг, результат]], результат 1 / .5 / 0 проти кожного окремо. Більший стіл важить більше, але не пропорційно.
  function delta(elo, foes, games) {
    if (!foes.length) return 0;
    const K = games < 10 ? 40 : 24, s = foes.reduce((a, [e, r]) => a + r - 1 / (1 + 10 ** ((e - elo) / 400)), 0) / foes.length;
    return Math.round(K * s * Math.sqrt(foes.length));
  }
  const dayKey = (t = new Date()) => t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  const today = () => d.days[dayKey()] || (d.days[dayKey()] = { h: 0, t: 0, g: 0, w: 0, e: 0, c: -1 }); // роздачі, виграні роздачі, партії, перемоги, зміна рейтингу, найкраща рука

  function unlock() { const got = []; for (const c of CHIPS) if (!d.chips[c.id] && c.have(d) >= c.need) { d.chips[c.id] = Date.now(); if (!d.look.chip) d.look.chip = c.id; got.push(c); } return got; }

  // Результат партії. res: id → 1 / .5 / 0.
  function settle(m, res, now = Date.now()) {
    const ids = Object.keys(res); m.done = true;
    if (!ids.length) return null;
    const dl = delta(d.elo, ids.map(i => [m.foes[i].elo, res[i]]), d.games), old = d.elo;
    d.elo = Math.max(100, d.elo + dl); d.peak = Math.max(d.peak, d.elo); d.games++;
    const place = 1 + ids.filter(i => res[i] === 0).length, win = ids.every(i => res[i] === 1);
    if (win) { d.wins++; d.streak++; d.best = Math.max(d.best, d.streak); } else d.streak = 0;
    for (const i of ids) {
      const f = m.foes[i];
      if (!f.bot && res[i] === 1) d.human++;
      if (f.bot) { const b = d.bots[f.ava] || (d.bots[f.ava] = { w: 0, l: 0, lv: f.lv }); res[i] === 1 ? b.w++ : res[i] === 0 && b.l++; b.lv = f.lv; }
      else if (f.code && d.friends[f.code]) { const r = d.friends[f.code]; r.w = (r.w || 0) + (res[i] === 1); r.l = (r.l || 0) + (res[i] === 0); }
    }
    const day = today(); day.g++; day.w += +win; day.e += d.elo - old;
    d.hist.push([now, d.elo, d.elo - old, place, ids.length + 1]); if (d.hist.length > 120) d.hist.shift();
    return { old, elo: d.elo, delta: d.elo - old, place, n: ids.length + 1, win, streak: d.streak };
  }

  const foe = (m, s) => { const f = m.foes[s.id] || (m.foes[s.id] = { bot: !!s.bot, out: false }), c = s.card; return Object.assign(f, { elo: s.bot ? BOT_ELO[s.level] || 1100 : c ? int(c.elo, 100, 3500) : START, ava: s.ava, lv: s.level, code: c ? c.code : '' }); };
  // Дурень і «Рвоне»: одна роздача = одна партія. У дурні вище той, хто раніше лишився без карт, у «Рвоне» той, хто довше протримався. Рахуємо, щойно своє місце відоме.
  function watchPlace(v) {
    const boom = v.kind === 'boom';
    const me = v.seats[v.me]; if (!me.in) return null; let m = d.match;
    if (!m || m.gid !== v.gid) m = d.match = { gid: v.gid, kind: v.kind, done: false, foes: {}, hands: 0, hand: 0 };
    if (m.done) return null;
    for (const s of v.seats) if (s.id !== me.id && s.in) foe(m, s);
    if (!m.hands && v.bouts) { m.hands = 1; save(); }
    if (!me.place) return null;
    if (!m.hands) { m.done = true; save(); return null; } // суперник утік ще до першого відбою
    const res = {}; for (const i of Object.keys(m.foes)) { const s = v.seats.find(x => x.id === i), p = s && s.in ? s.place : 0; res[i] = boom && s && s.in && !p ? 0 : !p || p > me.place ? 1 : p === me.place ? .5 : 0; }
    const fool = !!(v.result && v.result.fool === me.id), match = settle(m, res); if (!match) return null;
    if (boom) { d.boom.g++; d.boom.w += +match.win; } else { d.durak.g++; d.durak.w += +match.win; d.durak.f += +fool; }
    const chips = unlock(); save(); return { match: { ...match, [v.kind]: true, fool }, chips };
  }

  // Викликати на кожен новий вид столу. Повертає { match, chips }, коли щось сталося.
  function watch(v) {
    if (!v || v.phase === 'lobby' || v.me < 0) return null;
    if (v.kind === 'durak' || v.kind === 'boom') return watchPlace(v);
    let m = d.match; const me = v.seats[v.me], gid = v.gid || 'old';
    if (!m || m.gid !== gid) m = d.match = { gid, done: false, foes: {}, hands: 0, hand: 0 };
    let out = null, dirty = false;
    for (const s of v.seats) if (s.id !== me.id && s.in) foe(m, s);
    const left = id => { const s = v.seats.find(x => x.id === id); return s && !s.left ? s.stack : 0; };
    let match = null;
    if (v.result && m.hand !== v.hand && (me.in || me.stack === 0)) {
      m.hand = v.hand; const day = today(), won = v.result.wins[me.id] || 0;
      if (me.in) { m.hands++; dirty = true; d.hands++; day.h++; }
      if (won) {
        d.taken++; day.t++; d.big = Math.max(d.big, won);
        const all = me.cards ? [...me.cards, ...v.board] : [];
        const cat = all.length >= 5 ? Math.floor(E.score(all) / 16 ** 5) : all.length === 2 && all[0] >> 2 === all[1] >> 2 ? 1 : 0;
        d.combo[cat]++; day.c = Math.max(day.c, cat);
        if (all.length >= 5) { const sc = E.score(all); if (!d.top || sc > d.top.s) d.top = { s: sc, n: E.name(all), c: E.best5(all) }; }
      }
      if (!m.done) {
        const ids = Object.keys(m.foes), res = {}; let alive = 0;
        if (me.stack === 0) { for (const i of ids) { const now = left(i) > 0; res[i] = now ? 0 : m.foes[i].out ? 1 : .5; } match = settle(m, res); }
        else { for (const i of ids) if (left(i) > 0) alive++; else m.foes[i].out = true; if (!alive && ids.length) { for (const i of ids) res[i] = 1; match = settle(m, res); } }
      }
    }
    if (!m.done && v.phase === 'over' && m.hands) { // стіл закрили раніше, ніж лишився один: рахуємо за фішками
      const res = {}, net = s => s.stack - s.buys * v.cfg.stack;
      for (const i of Object.keys(m.foes)) { const s = v.seats.find(x => x.id === i); res[i] = !s || s.left ? 1 : Math.sign(net(me) - net(s)) / 2 + .5; }
      dirty = true; if (m.hands >= MIN_HANDS) match = settle(m, res); else m.done = true;
    }
    const chips = dirty ? unlock() : [];
    if (match || chips.length) out = { match, chips };
    if (dirty) save();
    return out;
  }
  // Вийти посеред партії = здатися. Повертає результат або null, якщо партія ще не рахується.
  const counts = m => !!m && !m.done && m.hands >= (m.kind ? 1 : MIN_HANDS);
  function resign(v) {
    const m = d.match; if (!counts(m)) return null;
    const res = {}; for (const i of Object.keys(m.foes)) { const s = v && v.seats.find(x => x.id === i); res[i] = m.foes[i].out || (v && (!s || s.left || m.kind === 'boom' && s.place > 0)) ? 1 : 0; }
    if (!Object.values(res).includes(0)) return null;
    const r = settle(m, res); if (r && m.kind === 'durak') { d.durak.g++; d.durak.f++; } if (r && m.kind === 'boom') d.boom.g++; save(); return r;
  }
  const pending = () => counts(d.match);

  /* ---------- друзі ---------- */
  function befriend(c, extra = {}) { c = clean(c); if (!c || c.code.length !== 6 || c.code === d.code) return false; d.friends[c.code] = { w: 0, l: 0, at: Date.now(), ...d.friends[c.code], card: c, ...extra }; delete d.reqs[c.code]; save(); return true; }
  function unfriend(code) { delete d.friends[code]; save(); }
  function request(c) { c = clean(c); if (!c || c.code.length !== 6 || c.code === d.code || d.friends[c.code]) return false; if (Object.keys(d.reqs).length > 30 && !d.reqs[c.code]) return false; d.reqs[c.code] = { card: c, at: Date.now() }; save(); return true; }

  load(typeof localStorage === 'undefined' ? null : undefined);
  return { get d() { return d; }, load, save, on: f => subs.push(f), blank, clean, card, delta, watch, resign, pending, befriend, unfriend, request, unlock, pics, rank, RANKS, CHIPS, CAT, BOT_ELO, START, MIN_HANDS, dayKey };
})();
if (typeof module !== 'undefined') module.exports = Me;
