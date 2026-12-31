// Дурень: правила, боти. Чиста логіка без DOM, стан g це JSON, як в engine.js. Карта c: ранг c >> 2 (4 = шістка … 12 = туз), масть c & 3.
// Хід завжди в одного гравця (g.turn): нападник ходить, захисник бʼється, далі по колу питаємо, хто підкине. Кого нема чим підкидати, того пропускаємо.
const Durak = (() => {
  const MAX_SEATS = 6, HAND = 6, DEF = { move: false, time: 30 };
  const R = c => c >> 2, S = c => c & 3;
  const gid = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');
  function newDeck() {
    const d = Array.from({ length: 36 }, (_, i) => i + 16), r = crypto.getRandomValues(new Uint32Array(36));
    for (let i = 35; i > 0; i--) { const j = r[i] % (i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }
  const beats = (b, a, t) => S(b) === S(a) ? R(b) > R(a) : S(b) === t;

  function newGame(cfg) {
    return { kind: 'durak', gid: gid(), ended: false, cfg: { ...DEF, ...cfg }, seats: [], hand: 0, phase: 'lobby', pend: null, deck: [], trump: -1, gone: [], table: [], att: -1, def: -1, turn: -1, taking: false, cap: 0, passed: [], bouts: 0, first: null, fool: null, result: null };
  }
  function addSeat(g, p) {
    if (g.seats.length >= MAX_SEATS || g.seats.some(s => s.id === p.id)) return null;
    const s = { id: p.id, name: p.name, ava: p.ava | 0, card: p.card || null, bot: !!p.bot, level: p.level || 0, fools: 0, cards: [], in: false, place: 0, last: null, away: false, left: false };
    g.seats.push(s); return s;
  }
  const alive = s => s.in && !s.place;
  function next(g, i, ok = alive) { const n = g.seats.length; for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (ok(g.seats[j])) return j; } return -1; }
  const top = g => g.bouts ? 6 : 5; // перший відбій: не більше пʼяти карт
  const room = g => g.cap - g.table.length;
  const open = g => g.table.every(p => p[1] === null);
  const ranks = g => new Set(g.table.flat().filter(c => c !== null).map(R));

  // Нова роздача. false: грати нема кому.
  function startHand(g) {
    g.seats = g.seats.filter(s => !s.left);
    for (const s of g.seats) Object.assign(s, { cards: [], in: !s.away, place: 0, last: null });
    Object.assign(g, { deck: [], trump: -1, gone: [], table: [], att: -1, def: -1, turn: -1, taking: false, passed: [], bouts: 0, pend: null, result: null, first: null });
    const P = g.seats.filter(s => s.in);
    if (P.length < 2) { for (const s of g.seats) s.in = false; g.phase = 'wait'; return false; }
    g.hand++; g.phase = 'play'; g.deck = newDeck(); g.trump = g.deck[0]; // козир лежить під колодою і йде останнім
    for (let k = 0; k < HAND; k++) for (const s of P) s.cards.push(g.deck.pop());
    let att = -1, why = 'fool'; const f = g.seats.findIndex(s => s.in && s.id === g.fool);
    if (f >= 0) { for (let i = 0, j = f; i < P.length - 1; i++) j = next(g, j), att = j; } // під дурня ходить той, хто сидить перед ним
    else {
      let best = 99; why = 'low';
      g.seats.forEach((s, i) => { for (const c of s.cards) if (S(c) === S(g.trump) && R(c) < best) { best = R(c); att = i; } });
      if (att < 0) { att = g.seats.indexOf(P[Math.floor(Math.random() * P.length)]); why = 'any'; }
    }
    g.first = { id: g.seats[att].id, why };
    bout(g, att); return true;
  }
  function bout(g, att) {
    g.table = []; g.taking = false; g.passed = []; for (const s of g.seats) s.last = null;
    g.att = att; g.def = next(g, att); g.cap = Math.min(top(g), g.seats[g.def].cards.length); g.turn = att;
  }
  const fits = (g, i) => { if (room(g) <= 0) return []; const r = ranks(g); return g.seats[i].cards.filter(c => r.has(R(c))); };
  function poll(g) { // хто ще може підкинути
    const n = g.seats.length;
    for (let k = 0; k < n; k++) {
      const i = (g.att + k) % n, s = g.seats[i];
      if (i !== g.def && alive(s) && !g.passed.includes(s.id) && fits(g, i).length) { g.turn = i; return; }
    }
    g.turn = -1; g.pend = g.taking ? 'take' : 'bito';
  }

  function legal(g, i) {
    const s = g.seats[i]; if (!s || g.phase !== 'play' || g.turn !== i) return null;
    if (i !== g.def) return g.table.length ? { role: 'add', put: fits(g, i), room: room(g) } : { role: 'att', put: [...s.cards], room: g.cap };
    const beat = [];
    for (const c of s.cards) { const k = g.table.map((p, j) => p[1] === null && beats(c, p[0], S(g.trump)) ? j : -1).filter(j => j >= 0); if (k.length) beat.push([c, k]); }
    const to = next(g, i), can = g.cfg.move && open(g) && g.table.length < top(g) && g.seats[to].cards.length > g.table.length;
    return { role: 'def', beat, move: can ? s.cards.filter(c => R(c) === R(g.table[0][0])) : [] };
  }
  // put [карти] | pass | beat [карта, номер на столі] | move карта | take. true, якщо хід прийнято.
  function act(g, i, type, x) {
    const l = legal(g, i); if (!l) return false; const s = g.seats[i], drop = c => s.cards.splice(s.cards.indexOf(c), 1);
    if (l.role !== 'def') {
      if (type === 'pass' && l.role === 'add') { s.last = 'pass'; g.passed.push(s.id); poll(g); return true; }
      if (type !== 'put' || !Array.isArray(x) || !x.length || x.length > l.room || new Set(x).size !== x.length || x.some(c => !l.put.includes(c))) return false;
      if (l.role === 'att' && x.some(c => R(c) !== R(x[0]))) return false;
      for (const c of x) { drop(c); g.table.push([c, null]); }
      s.last = 'put'; if (g.taking) poll(g); else g.turn = g.def; return true;
    }
    if (type === 'take') { g.taking = true; s.last = 'take'; g.passed = []; poll(g); return true; }
    if (type === 'move') {
      if (!l.move.includes(x)) return false;
      drop(x); g.table.push([x, null]); s.last = 'move'; g.passed = [];
      g.att = i; g.def = next(g, i); g.cap = Math.min(top(g), g.seats[g.def].cards.length); g.turn = g.def; return true;
    }
    if (type !== 'beat' || !Array.isArray(x)) return false;
    const b = l.beat.find(q => q[0] === x[0]); if (!b || !b[1].includes(x[1])) return false;
    drop(x[0]); g.table[x[1]][1] = x[0]; s.last = 'beat'; g.passed = []; // нові ранги на столі: питаємо всіх знову
    if (g.table.every(p => p[1] !== null)) poll(g);
    return true;
  }

  // Після паузи: біта або «беру», добір, хто вийшов, наступний хід.
  function step(g) {
    if (!g.pend) return; const took = g.pend === 'take', n = g.seats.length, D = g.def; g.pend = null;
    const all = g.table.flat().filter(c => c !== null); (took ? g.seats[D].cards : g.gone).push(...all); g.table = []; g.bouts++;
    const line = []; for (let k = 0; k < n; k++) { const i = (g.att + k) % n; if (i !== D && alive(g.seats[i])) line.push(i); }
    for (const i of [...line, D]) while (g.seats[i].cards.length < HAND && g.deck.length) g.seats[i].cards.push(g.deck.pop());
    const done = g.seats.filter(s => s.place).length;
    for (const s of g.seats) if (alive(s) && !s.cards.length) s.place = done + 1;
    const L = g.seats.filter(alive); if (L.length <= 1) return over(g, L[0]);
    bout(g, took || !alive(g.seats[D]) ? next(g, D) : D);
  }
  function over(g, fool) {
    if (fool) { fool.place = g.seats.filter(s => s.in).length; fool.fools++; }
    g.fool = fool ? fool.id : null; g.result = { fool: g.fool }; g.phase = 'over'; g.turn = -1; g.pend = null; g.taking = false;
  }
  // Хтось пішов посеред партії. За нього дограє бот, а якщо лишився тільки один живий суперник, партію закінчено.
  function gone(g, i) {
    if (g.phase !== 'play' || !alive(g.seats[i])) return;
    const L = g.seats.filter(alive), stay = L.filter(s => !s.left); if (stay.length > 1) return;
    if (stay[0]) stay[0].place = g.seats.filter(s => s.place).length + 1;
    g.table = []; for (const s of L) if (s.left && s !== g.seats[i]) s.place = g.seats.filter(x => x.in).length;
    over(g, g.seats[i]);
  }
  function voidHand(g) {
    for (const s of g.seats) Object.assign(s, { cards: [], in: false, place: 0, last: null });
    Object.assign(g, { deck: [], trump: -1, gone: [], table: [], att: -1, def: -1, turn: -1, taking: false, passed: [], bouts: 0, pend: null, result: null });
  }

  // Те, що дозволено бачити гравцеві id: свої карти, стіл, козир і скільки карт в інших.
  function view(g, id) {
    const me = g.seats.findIndex(s => s.id === id);
    return {
      kind: 'durak', gid: g.gid, ended: g.ended, cfg: g.cfg, hand: g.hand, phase: g.phase, pend: g.pend, turn: g.turn, att: g.att, def: g.def, taking: g.taking, trump: g.trump, deck: g.deck.length, gone: g.gone.length,
      table: g.table.map(p => [...p]), bouts: g.bouts, first: g.first, fool: g.fool, result: g.result, me,
      seats: g.seats.map(s => { const { cards, ...o } = s; return { ...o, n: cards.length, cards: s.id === id ? cards : null }; }),
      legal: legal(g, me),
    };
  }

  /* ---------- бот ---------- */
  // Дивиться у свої карти, на стіл і памʼятає біту. У чужі карти не зазирає.
  function botMove(g, i) {
    const l = legal(g, i), s = g.seats[i], lv = s.bot ? s.level : 1, t = S(g.trump), rnd = Math.random, val = c => R(c) + (S(c) === t ? 13 : 0);
    const late = !g.deck.length, by = (a, b) => val(a) - val(b), L = g.seats.filter(alive), two = L.length === 2;
    const known = new Set([...s.cards, ...g.gone, ...g.table.flat()]); if (!late) known.add(g.trump);
    const hid = Array.from({ length: 36 }, (_, k) => k + 16).filter(c => !known.has(c)); // коли колоди нема й нас двоє, це рівно карти суперника
    if (lv > 1 && late && two && hid.length + s.cards.length <= 16) { const m = solve(g, i); if (m) return m; }
    if (l.role === 'att') {
      const same = c => s.cards.filter(x => R(x) === R(c));
      if (same(s.cards[0]).length === s.cards.length && late && s.cards.length <= l.room) return ['put', [...s.cards]];
      const score = c => {
        let v = val(c); if (lv > 0) v -= (same(c).filter(x => S(x) !== t).length - 1) * 1.6;
        if (lv > 1 && late) { const b = hid.filter(x => beats(x, c, t)).length; v += two ? (b ? 0 : -9) : b * .25; } // карта, яку нема чим бити
        return v + rnd() * [5, 1, .3][lv];
      };
      const c = s.cards.map(x => [score(x), x]).sort((a, b) => a[0] - b[0])[0][1];
      const more = S(c) === t || (lv === 0 && rnd() < .5) ? [c] : [c, ...same(c).filter(x => x !== c && S(x) !== t)];
      return ['put', more.slice(0, l.room)];
    }
    if (l.role === 'add') {
      const p = [...l.put].sort(by); if (late && p.length === s.cards.length && p.length <= l.room) return ['put', g.taking ? p : [p[0]]];
      if (lv === 0) { const c = p[0]; return S(c) !== t && rnd() < .55 ? ['put', [c]] : ['pass']; }
      const cheap = p.filter(c => S(c) !== t && (late || R(c) <= (g.taking ? 8 : g.deck.length < 8 ? 11 : 10)));
      if (!cheap.length) return ['pass'];
      return ['put', g.taking ? cheap.slice(0, l.room) : [cheap[0]]];
    }
    const mv = [...l.move].sort(by)[0];
    if (mv !== undefined && (S(mv) !== t || R(mv) <= 7 || late) && rnd() < [.5, .9, 1][lv]) return ['move', mv];
    // найдешевший спосіб побити все, що лежить
    const need = g.table.map((p, k) => p[1] === null ? k : -1).filter(k => k >= 0), on = ranks(g); let best = null;
    const cost = c => val(c) + (S(c) === t ? 3 : 0) - (lv > 1 && on.has(R(c)) ? 1.5 : 0);
    (function go(j, used, sum) {
      if (best && sum >= best.sum) return; if (j === need.length) { best = { sum, used: [...used] }; return; }
      for (const [c, ks] of l.beat) if (ks.includes(need[j]) && !used.includes(c)) { used.push(c); go(j + 1, used, sum + cost(c)); used.pop(); }
    })(0, [], 0);
    if (!best) return ['take'];
    if (lv === 0 ? rnd() < .1 : !late && g.deck.length > 6 && g.table.length <= 2 && best.used.some(c => S(c) === t && R(c) >= 11) && s.cards.length <= 7 && rnd() < .75) return ['take'];
    return ['beat', [best.used[0], need[0]]];
  }
  // Колоди нема, лишилось двоє: усі карти відомі, тож сильний бот рахує наперед. Без відповіді в межах бюджету повертає null.
  function solve(g, i) {
    const me = g.seats[i].id, memo = new Map(); let left = 2500;
    const slim = q => ({ ...q, deck: [], gone: [], cfg: q.cfg, passed: [...q.passed], table: q.table.map(p => [...p]), seats: q.seats.map(s => ({ id: s.id, in: s.in, place: s.place, fools: 0, left: false, cards: [...s.cards] })) });
    const moves = q => {
      const l = legal(q, q.turn), hand = q.seats[q.turn].cards;
      if (l.role === 'def') return [...l.beat.flatMap(([c, ks]) => ks.slice(0, 1).map(k => ['beat', [c, k]])), ...l.move.map(c => ['move', c]), ['take']];
      const one = l.put.map(c => ['put', [c]]);
      if (l.role === 'add') return [...one, ['pass']];
      for (const c of hand) { const e = hand.filter(x => R(x) === R(c)); if (e[0] === c && e.length > 1 && e.length <= l.room) one.unshift(['put', e]); }
      return one;
    };
    // 1: виграш, -1: дурень, 0: нічия або невідомо
    function val(q, deep) {
      while (q.pend) step(q);
      if (q.phase === 'over') return q.result.fool === null ? 0 : q.result.fool === me ? -1 : 1;
      if (deep > 34 || --left < 0) return 0;
      const key = q.turn + '|' + q.def + q.taking + q.passed.length + '|' + q.table.join(';') + '|' + q.seats.map(s => [...s.cards].sort().join()).join('/');
      if (memo.has(key)) return memo.get(key); memo.set(key, 0);
      const mine = q.seats[q.turn].id === me, want = mine ? 1 : -1; let best = -want;
      for (const m of moves(q)) { const n = slim(q); act(n, n.turn, ...m); const v = val(n, deep + 1); if (mine ? v > best : v < best) best = v; if (best === want) break; }
      memo.set(key, best); return best;
    }
    let draw = null, lost = true;
    for (const m of moves(g)) { const n = slim(g); act(n, n.turn, ...m); const v = val(n, 1); if (v === 1) return m; if (v === 0) { lost = false; draw = draw || m; } }
    return left < 0 || lost ? null : draw;
  }
  // Хід за того, хто не встиг: найменша карта, «досить» або «беру».
  function idle(g, i) {
    const l = legal(g, i), t = S(g.trump), v = c => R(c) + (S(c) === t ? 13 : 0);
    return l.role === 'att' ? ['put', [[...l.put].sort((a, b) => v(a) - v(b))[0]]] : l.role === 'add' ? ['pass'] : ['take'];
  }

  return { MAX_SEATS, DEF, gid, newGame, addSeat, startHand, step, act, legal, view, voidHand, gone, botMove, idle, beats, alive };
})();
if (typeof module !== 'undefined') module.exports = Durak;
