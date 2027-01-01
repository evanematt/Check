// «Рвоне»: льох, три полиці із закрутками, серед них здуті банки. Хто взяв здуту й не має закатки, вилітає; останній перемагає.
// Чиста логіка без DOM, стан g це JSON. Картка c: вид c >> 3, номер c & 7.
const Boom = (() => {
  const MAX_SEATS = 6, DEF = { time: 30 }, BAD = 0, LID = 1, LIGHT = 2, KNOCK = 3, SKIP = 4, PUSH = 5, QUAKE = 6, SWAP = 7, FOOD = 8; // 8…12: наїдки
  const COUNT = { [LIGHT]: 5, [KNOCK]: 4, [SKIP]: 5, [PUSH]: 4, [QUAKE]: 3, [SWAP]: 2, 8: 4, 9: 4, 10: 4, 11: 4, 12: 4 };
  const T = c => c >> 3, rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const gid = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const alive = s => s.in && !s.place;

  function newGame(cfg) {
    return { kind: 'boom', gid: gid(), ended: false, cfg: { ...DEF, ...cfg }, seats: [], hand: 0, phase: 'lobby', pend: null, shelves: [[], [], []], junk: [], turn: -1, main: -1, need: 0, stage: 'act', bad: null, know: {}, evs: [], evN: 0, bouts: 0, result: null };
  }
  function addSeat(g, p) {
    if (g.seats.length >= MAX_SEATS || g.seats.some(s => s.id === p.id)) return null;
    const s = { id: p.id, name: p.name, ava: p.ava | 0, card: p.card || null, bot: !!p.bot, level: p.level || 0, cards: [], in: false, place: 0, away: false, left: false };
    g.seats.push(s); return s;
  }
  function next(g, i) { const n = g.seats.length; for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (alive(g.seats[j])) return j; } return -1; }
  const blank = () => ({ top: [null, null, null], bad: [null, null, null] });
  const ev = (g, t, o) => { g.evs.push({ n: ++g.evN, t, ...o }); if (g.evs.length > 8) g.evs.shift(); };
  const spread = (g, a) => { g.shelves = [[], [], []]; mix(a).forEach((c, i) => g.shelves[i % 3].push(c)); for (const s of g.seats) g.know[s.id] = blank(); };

  function startHand(g) {
    g.seats = g.seats.filter(s => !s.left);
    for (const s of g.seats) Object.assign(s, { cards: [], in: !s.away, place: 0 });
    Object.assign(g, { shelves: [[], [], []], junk: [], turn: -1, main: -1, need: 0, stage: 'act', bad: null, know: {}, evs: [], bouts: 0, pend: null, result: null });
    const P = g.seats.filter(s => s.in), n = P.length;
    if (n < 2) { for (const s of g.seats) s.in = false; g.phase = 'wait'; return false; }
    g.hand++; g.phase = 'play';
    const deck = mix(Object.entries(COUNT).flatMap(([t, k]) => Array.from({ length: k }, (_, i) => t * 8 + i)));
    P.forEach((s, i) => { s.cards = [LID * 8 + i, ...deck.splice(0, 5)]; });
    const rest = deck.slice(0, 12 + n * 4); // удвох повний льох був би задовгий
    for (let i = n; i < Math.min(8, n + 2); i++) rest.push(LID * 8 + i);
    for (let i = 0; i < n - 1; i++) rest.push(BAD * 8 + i);
    spread(g, rest); const w = g.seats.findIndex(s => s.in && s.id === g.won), a = w >= 0 ? next(g, w) : g.seats.indexOf(P[rnd(n)]);
    g.turn = g.main = a; g.need = 1; return true;
  }
  function pass(g, need = 1) { g.bouts++; g.stage = 'act'; g.main = g.turn = next(g, g.main); g.need = need; }
  // Банку взято: хто ще винен банки, бере далі, інакше хід іде по колу.
  function took(g) {
    if (g.stage === 'must' || g.turn !== g.main) { g.stage = 'act'; g.turn = g.main; if (!alive(g.seats[g.main])) pass(g); return; }
    if (--g.need > 0) { g.stage = 'act'; return; } pass(g);
  }

  // Що можна зіграти цими картками: назва дії і кого або що треба обрати
  function combo(cards) {
    const t = cards.map(T); if (t.length === 1 && t[0] >= LIGHT && t[0] < FOOD) return { a: t[0], to: t[0] === KNOCK ? 'shelf' : t[0] === SWAP ? 'seat' : null };
    if (t.some(x => x < FOOD)) return null;
    if (t.length === 2 && t[0] === t[1]) return { a: 'pull', to: 'seat' };
    return t.length === 3 && new Set(t).size === 3 ? { a: 'feast', to: 'seat' } : null;
  }
  function legal(g, i) {
    const s = g.seats[i]; if (!s || g.phase !== 'play' || g.pend || g.turn !== i) return null;
    return { stage: g.stage, need: g.need, play: g.stage === 'act' ? s.cards.filter(c => T(c) > LID) : [] };
  }
  // take полиця | hide [полиця, зверху?] | play [картки, кого або яку полицю]
  function act(g, i, type, x) {
    const l = legal(g, i); if (!l) return false; const s = g.seats[i], ok = k => Number.isInteger(k) && k >= 0 && k < 3;
    if (type === 'take') {
      if (l.stage === 'hide' || !ok(x) || !g.shelves[x].length) return false;
      const c = g.shelves[x].pop(), bad = T(c) === BAD; for (const k of Object.values(g.know)) { k.top[x] = null; if (bad && k.bad[x]) k.bad[x]--; }
      if (!bad) { s.cards.push(c); ev(g, 'take', { by: s.id, s: x, c }); took(g); return true; }
      const lid = s.cards.find(q => T(q) === LID); g.bad = c;
      if (lid === undefined) { ev(g, 'boom', { by: s.id, s: x }); g.pend = 'boom'; return true; }
      s.cards.splice(s.cards.indexOf(lid), 1); g.junk.push(lid); ev(g, 'saved', { by: s.id, s: x }); g.must = l.stage === 'must'; g.stage = 'hide'; return true;
    }
    if (type === 'hide') {
      if (l.stage !== 'hide' || !Array.isArray(x) || !ok(x[0])) return false; const [k, up] = x, S = g.shelves[k], mine = g.know[s.id];
      // де саме стоїть, знає лише той, хто ховав; решта бачить тільки полицю
      for (const q of g.seats) { const w = g.know[q.id]; if (w) { if (w !== mine) w.top[k] = null; if (w.bad[k] !== null) w.bad[k]++; } }
      if (up || !S.length) { S.push(g.bad); mine.top[k] = g.bad; } else S.splice(rnd(S.length), 0, g.bad);
      g.bad = null; ev(g, 'hide', { by: s.id, s: k }); g.stage = g.must ? 'must' : 'act'; g.must = false; took(g); return true;
    }
    if (type !== 'play' || l.stage !== 'act' || !Array.isArray(x) || !Array.isArray(x[0])) return false;
    const [cs, to] = x; if (!cs.length || new Set(cs).size !== cs.length || cs.some(c => !l.play.includes(c))) return false;
    const m = combo(cs); if (!m) return false; let o = null;
    if (m.to === 'shelf' && (!ok(to) || !g.shelves[to].length)) return false;
    if (m.to === 'seat') { o = g.seats.find(q => q.id === to && q !== s && alive(q)); if (!o || m.a === 'pull' && !o.cards.length) return false; }
    s.cards = s.cards.filter(c => !cs.includes(c)); g.junk.push(...cs); const k = g.know[s.id], E = e => ev(g, m.a, { by: s.id, cs, ...e });
    if (m.a === LIGHT) { k.top = g.shelves.map(a => a.length ? a[a.length - 1] : null); E(); }
    else if (m.a === KNOCK) { k.bad[to] = g.shelves[to].filter(c => T(c) === BAD).length; E({ s: to }); }
    else if (m.a === SKIP) { E(); if (--g.need <= 0) pass(g); }
    else if (m.a === PUSH) { E(); pass(g, g.need + 1); }
    else if (m.a === QUAKE) { spread(g, g.shelves.flat()); E(); }
    else if (m.a === SWAP) { [s.cards, o.cards] = [o.cards, s.cards]; E({ to: o.id }); }
    else if (m.a === 'pull') { const c = o.cards.splice(rnd(o.cards.length), 1)[0]; s.cards.push(c); E({ to: o.id, c }); }
    else { E({ to: o.id }); g.stage = 'must'; g.turn = g.seats.indexOf(o); }
    return true;
  }

  function out(g, i) {
    const s = g.seats[i]; s.place = g.seats.filter(alive).length; g.junk.push(...s.cards); s.cards = [];
    const L = g.seats.filter(alive); if (L.length > 1) return false;
    if (L[0]) L[0].place = 1; g.won = L[0] ? L[0].id : null; g.result = { won: g.won }; g.phase = 'over'; g.turn = -1; g.pend = null; g.bad = null; return true;
  }
  function step(g) { // після вибуху
    if (!g.pend) return; const i = g.turn; g.pend = null; g.bad = null; g.bouts++; if (out(g, i)) return;
    if (i === g.main) { g.bouts--; pass(g); } else { g.stage = 'act'; g.turn = g.main; }
  }
  // Гравець пішов: вилітає, а одну здуту банку прибираємо, щоб їх лишалось на одну менше, ніж гравців.
  function gone(g, i) {
    const s = g.seats[i]; if (g.phase !== 'play' || !alive(s)) return; const mine = g.turn === i, held = mine && g.bad !== null;
    if (held) { g.bad = null; g.pend = null; } else for (const a of mix([0, 1, 2])) { const k = g.shelves[a].findIndex(c => T(c) === BAD); if (k >= 0) { g.shelves[a].splice(k, 1); for (const w of Object.values(g.know)) { w.top[a] = null; if (w.bad[a]) w.bad[a]--; } break; } }
    ev(g, 'left', { by: s.id }); if (out(g, i)) return;
    if (g.main === i) pass(g); else if (mine) { g.stage = 'act'; g.turn = g.main; }
  }
  function voidHand(g) {
    for (const s of g.seats) Object.assign(s, { cards: [], in: false, place: 0 });
    Object.assign(g, { shelves: [[], [], []], junk: [], turn: -1, main: -1, need: 0, stage: 'act', bad: null, know: {}, evs: [], bouts: 0, pend: null, result: null });
  }

  // Те, що дозволено бачити гравцеві id: свої картки, скільки банок на полицях і лише власні підказки.
  function view(g, id) {
    const me = g.seats.findIndex(s => s.id === id);
    return {
      kind: 'boom', gid: g.gid, ended: g.ended, cfg: g.cfg, hand: g.hand, phase: g.phase, pend: g.pend, turn: g.turn, main: g.main, need: g.need, stage: g.stage, holds: g.bad !== null,
      shelves: g.shelves.map(a => a.length), junk: g.junk.length ? g.junk[g.junk.length - 1] : null, bads: Math.max(0, g.seats.filter(alive).length - 1), know: g.know[id] || null, bouts: g.bouts, result: g.result, me,
      evs: g.evs.map(({ c, ...e }) => c !== undefined && (e.by === id || e.to === id) ? { ...e, c } : e),
      seats: g.seats.map(s => { const { cards, ...o } = s; return { ...o, n: cards.length, cards: s.id === id ? cards : null }; }), legal: legal(g, me),
    };
  }

  /* ---------- бот ---------- */
  // Знає свої картки, кількість банок на полицях, скільки здутих лишилось, і те, що сам підсвітив або вистукав.
  function odds(g, i) {
    const k = g.know[g.seats[i].id] || blank(), n = g.shelves.map(a => a.length), total = g.seats.filter(alive).length - 1;
    const sure = k.bad.reduce((a, b) => a + (b || 0), 0), free = n.reduce((a, x, s) => a + (k.bad[s] === null ? x : 0), 0);
    return n.map((x, s) => !x ? 9 : k.top[s] !== null ? +(T(k.top[s]) === BAD) : k.bad[s] !== null ? k.bad[s] / x : Math.max(0, total - sure) / Math.max(1, free));
  }
  function botMove(g, i) {
    const l = legal(g, i), s = g.seats[i], lv = s.bot ? s.level : 1, R = Math.random, p = odds(g, i), low = Math.min(...p), best = p.indexOf(low);
    const has = t => s.cards.find(c => T(c) === t), lids = s.cards.filter(c => T(c) === LID).length, foes = g.seats.filter(q => alive(q) && q !== s);
    const pick = () => lv ? best : (a => a[rnd(a.length)])([0, 1, 2].filter(k => p[k] < 1)) ?? best;
    if (l.stage === 'hide') { const a = [0, 1, 2].sort((x, y) => g.shelves[x].length - g.shelves[y].length); return ['hide', [lv ? a[R() < .6 ? 0 : 1] : rnd(3), R() < (lv ? .55 : .3)]]; }
    if (l.stage === 'must') return ['take', pick()];
    const foods = s.cards.filter(c => T(c) >= FOOD), kinds = [...new Set(foods.map(T))], twin = kinds.find(t => foods.filter(c => T(c) === t).length > 1), pair = twin && foods.filter(c => T(c) === twin).slice(0, 2), trio = kinds.length > 2 && kinds.slice(0, 3).map(has);
    const rich = foes.filter(q => q.cards.length).sort((a, b) => b.cards.length - a.cards.length)[0], weak = foes[rnd(foes.length)], use = (t, to) => has(t) === undefined ? null : ['play', [[has(t)], to]];
    if (lv === 0) { const c = l.play.filter(c => T(c) < FOOD && T(c) !== KNOCK && T(c) !== SWAP); if (c.length && R() < .28) return ['play', [[c[rnd(c.length)]]]]; if (pair && rich && R() < .3) return ['play', [pair, rich.id]]; return ['take', pick()]; }
    const fear = lids > 1 ? .6 : lids ? (lv > 1 ? .3 : .4) : .1, dark = (g.know[s.id] || blank()).top.every(c => c === null);
    if (rich && (!lids || rich.cards.length > 3) && pair && R() < (lids ? .5 : .9)) return ['play', [pair, rich.id]];
    if (low > fear || g.need > 1 && low > fear / 2) {
      const big = g.shelves.map((a, k) => [p[k] < 1 ? a.length : 0, k]).sort((a, b) => b[0] - a[0])[0][1];
      const m = (dark && use(LIGHT)) || (trio && g.need === 1 && lv > 1 && ['play', [trio, weak.id]]) || use(PUSH) || use(SKIP) || (trio && ['play', [trio, weak.id]]) || (low === 1 && use(QUAKE)) || ((g.know[s.id] || blank()).bad[big] === null && g.shelves[big].length && use(KNOCK, big)) || use(QUAKE) || (rich && !lids && rich.cards.length > s.cards.length && use(SWAP, rich.id)) || (pair && rich && ['play', [pair, rich.id]]);
      if (m) return m;
    }
    return ['take', pick()];
  }
  function idle(g, i) { const a = [0, 1, 2].filter(k => g.shelves[k].length); return g.stage === 'hide' ? ['hide', [rnd(3), false]] : ['take', a[rnd(a.length)]]; }

  return { MAX_SEATS, DEF, BAD, LID, LIGHT, KNOCK, SKIP, PUSH, QUAKE, SWAP, FOOD, T, gid, newGame, addSeat, startHand, step, act, legal, combo, view, voidHand, gone, botMove, idle, alive, odds };
})();
if (typeof module !== 'undefined') module.exports = Boom;
