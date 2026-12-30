// Правила техаського холдему без лімітів і мозок ботів. Чиста логіка: ні DOM, ні мережі, ні таймерів.
// Карта — число 0..51: ранг = c>>2 (0 = двійка … 12 = туз), масть = c&3 (0 піка, 1 чирва, 2 бубна, 3 трефа).
// Стан g — звичайний JSON, тому його можна зберегти й відновити.
const Engine = (() => {
  const MAX_SEATS = 6;
  const GROW = [1, 2, 3, 5, 8, 12, 20, 30, 50, 80];
  const GROW_EVERY = 8;

  /* ---------- випадковість ---------- */
  function rnd(n) { // рівномірно 0..n-1
    const lim = Math.floor(4294967296 / n) * n, a = new Uint32Array(1);
    do crypto.getRandomValues(a); while (a[0] >= lim);
    return a[0] % n;
  }
  function newDeck() {
    const d = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  /* ---------- оцінка руки ---------- */
  function straightTop(m) {
    for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h;
    return (m & 0x100f) === 0x100f ? 3 : -1; // туз як одиниця
  }
  function pack(cat, ks) { let v = cat; for (let i = 0; i < 5; i++) v = v * 16 + (ks[i] || 0); return v; }
  function tops(mask, n) { const r = []; for (let h = 12; h >= 0 && r.length < n; h--) if (mask >> h & 1) r.push(h); return r; }
  const cnt = new Int8Array(13), sm = new Int32Array(4), sc = new Int8Array(4);
  function score(cards) { // 5..7 карт, більше число = сильніша рука
    cnt.fill(0); sm.fill(0); sc.fill(0);
    let all = 0;
    for (const c of cards) { const r = c >> 2, s = c & 3; cnt[r]++; sm[s] |= 1 << r; sc[s]++; all |= 1 << r; }
    let fl = -1; for (let s = 0; s < 4; s++) if (sc[s] >= 5) fl = s;
    if (fl >= 0) { const t = straightTop(sm[fl]); if (t >= 0) return pack(8, [t]); }
    let q = -1, t = -1, p = -1, p2 = -1;
    for (let r = 12; r >= 0; r--) {
      if (cnt[r] === 4) { if (q < 0) q = r; }
      else if (cnt[r] === 3 && t < 0) t = r;
      else if (cnt[r] >= 2) { if (p < 0) p = r; else if (p2 < 0) p2 = r; }
    }
    if (q >= 0) return pack(7, [q, ...tops(all & ~(1 << q), 1)]);
    if (t >= 0 && p >= 0) return pack(6, [t, p]);
    if (fl >= 0) return pack(5, tops(sm[fl], 5));
    const st = straightTop(all); if (st >= 0) return pack(4, [st]);
    if (t >= 0) return pack(3, [t, ...tops(all & ~(1 << t), 2)]);
    if (p2 >= 0) return pack(2, [p, p2, ...tops(all & ~(1 << p) & ~(1 << p2), 1)]);
    if (p >= 0) return pack(1, [p, ...tops(all & ~(1 << p), 3)]);
    return pack(0, tops(all, 5));
  }
  function best5(cards) { // які саме пʼять карт склали руку
    const n = cards.length, want = score(cards);
    if (n <= 5) return cards.slice();
    for (let a = 0; a < n; a++) for (let b = n === 6 ? a : a + 1; b < n; b++) {
      const five = cards.filter((_, i) => i !== a && i !== b);
      if (five.length === 5 && score(five) === want) return five;
    }
    return cards.slice(0, 5);
  }
  const GEN = ['двійок', 'трійок', 'четвірок', 'пʼятірок', 'шісток', 'сімок', 'вісімок', 'девʼяток', 'десяток', 'валетів', 'дам', 'королів', 'тузів'];
  const NOM = ['двійка', 'трійка', 'четвірка', 'пʼятірка', 'шістка', 'сімка', 'вісімка', 'девʼятка', 'десятка', 'валет', 'дама', 'король', 'туз'];
  const high = r => (r === 9 || r === 11 || r === 12 ? 'Старший ' : 'Старша ') + NOM[r];
  function name(cards) {
    if (cards.length < 5) {
      if (cards.length === 2 && cards[0] >> 2 === cards[1] >> 2) return 'Пара ' + GEN[cards[0] >> 2];
      return high(Math.max(...cards.map(c => c >> 2)));
    }
    const v = score(cards), cat = Math.floor(v / 16 ** 5), k = Math.floor(v / 16 ** 4) % 16, k2 = Math.floor(v / 16 ** 3) % 16;
    return [
      () => high(k), () => 'Пара ' + GEN[k], () => 'Дві пари', () => 'Трійка ' + GEN[k], () => 'Стріт',
      () => 'Флеш', () => 'Фул-хаус', () => 'Каре ' + GEN[k], () => k === 12 ? 'Флеш-рояль' : 'Стріт-флеш',
    ][cat](k2);
  }

  /* ---------- стіл ---------- */
  const DEF = { stack: 2000, sb: 10, grow: true, time: 30 };
  const gid = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');
  function newGame(cfg) {
    return { gid: gid(), ended: false, cfg: { ...DEF, ...cfg }, seats: [], hand: 0, dealerId: null, phase: 'lobby', pend: null, board: [], deck: [], street: 0, cur: 0, minRaise: 0, sb: 0, bb: 0, turn: -1, open: false, result: null };
  }
  function seat(p, cfg) {
    return { id: p.id, name: p.name, ava: p.ava | 0, card: p.card || null, bot: !!p.bot, level: p.level || 0, stack: cfg.stack, buys: 1, bet: 0, total: 0, cards: [], in: false, folded: false, allin: false, acted: false, last: null, away: false, left: false };
  }
  function addSeat(g, p) {
    if (g.seats.length >= MAX_SEATS || g.seats.some(s => s.id === p.id)) return null;
    const s = seat(p, g.cfg); g.seats.push(s); return s;
  }
  const live = g => g.seats.filter(s => s.in && !s.folded);
  const canAct = s => s.in && !s.folded && !s.allin;
  const pot = g => g.seats.reduce((a, s) => a + s.total, 0);
  function after(g, i, ok) { // перше місце після i, що підходить
    const n = g.seats.length;
    for (let k = 1; k <= n; k++) { const j = (i + k + n) % n; if (ok(g.seats[j])) return j; }
    return -1;
  }
  function blinds(g, hand) {
    const m = g.cfg.grow ? GROW[Math.min(GROW.length - 1, Math.floor((hand - 1) / GROW_EVERY))] : 1;
    return [g.cfg.sb * m, g.cfg.sb * m * 2];
  }
  function put(s, amt) {
    const a = Math.min(s.stack, amt); s.stack -= a; s.bet += a; s.total += a;
    if (s.stack === 0) s.allin = true;
  }

  const plays = s => s.stack > 0 && !s.away && !s.left;
  // Нова роздача. false — грати нема кому (phase стає 'over' або 'wait').
  function startHand(g) {
    const di = g.seats.findIndex(s => s.id === g.dealerId);
    const nd = after(g, di, plays);
    const nextDealer = nd >= 0 ? g.seats[nd].id : null;
    g.seats = g.seats.filter(s => !s.left);
    for (const s of g.seats) Object.assign(s, { bet: 0, total: 0, cards: [], in: false, folded: false, allin: false, acted: false, last: null });
    Object.assign(g, { board: [], deck: [], street: 0, cur: 0, turn: -1, pend: null, open: false, result: null });
    if (g.seats.filter(plays).length < 2) {
      g.phase = g.seats.filter(s => s.stack > 0).length < 2 ? 'over' : 'wait';
      return false;
    }
    g.hand++; g.phase = 'play'; g.dealerId = nextDealer; g.deck = newDeck();
    [g.sb, g.bb] = blinds(g, g.hand);
    for (const s of g.seats) s.in = plays(s);
    const D = g.seats.findIndex(s => s.id === nextDealer), inn = s => s.in;
    const hu = g.seats.filter(inn).length === 2;
    const si = hu ? D : after(g, D, inn), bi = after(g, si, inn);
    for (let r = 0; r < 2; r++) for (let k = 1; k <= g.seats.length; k++) { const s = g.seats[(D + k) % g.seats.length]; if (s.in) s.cards.push(g.deck.pop()); }
    put(g.seats[si], g.sb); put(g.seats[bi], g.bb);
    g.seats[si].last = { t: 'sb', v: g.seats[si].bet }; g.seats[bi].last = { t: 'bb', v: g.seats[bi].bet };
    g.cur = g.bb; g.minRaise = g.bb;
    pass(g, bi);
    return true;
  }

  // Передати хід далі або закрити коло торгів.
  function pass(g, from) {
    const L = live(g);
    if (L.length === 1) return close(g);
    const A = L.filter(canAct);
    if (A.length === 0) return close(g);
    if (A.length === 1 && A[0].bet >= Math.max(...L.filter(s => s !== A[0]).map(s => s.bet))) return close(g);
    const i = after(g, from, s => canAct(s) && (!s.acted || s.bet < g.cur));
    if (i < 0) return close(g);
    g.turn = i;
  }
  function close(g) {
    g.turn = -1;
    // незрівняна частина ставки повертається
    const by = g.seats.filter(s => s.in).sort((a, b) => b.bet - a.bet), d = by[0].bet - by[1].bet;
    if (d > 0) { const s = by[0]; s.bet -= d; s.total -= d; s.stack += d; if (s.stack > 0) s.allin = false; }
    const L = live(g);
    if (L.length === 1) { g.pend = 'show'; return; }
    if (L.filter(canAct).length <= 1) g.open = true;
    g.pend = g.street === 3 ? 'show' : 'street';
  }
  // Крок, який робить ведучий після паузи: наступна вулиця або розплата.
  function step(g) {
    if (g.pend === 'show') return payout(g);
    if (g.pend !== 'street') return;
    g.pend = null; g.street++;
    for (const s of g.seats) { s.bet = 0; s.acted = false; if (canAct(s)) s.last = null; }
    g.cur = 0; g.minRaise = g.bb;
    g.deck.pop(); // спалена карта
    for (let k = g.street === 1 ? 3 : 1; k > 0; k--) g.board.push(g.deck.pop());
    if (g.open) { g.pend = g.street === 3 ? 'show' : 'street'; return; }
    pass(g, g.seats.findIndex(s => s.id === g.dealerId));
  }

  function legal(g, i) {
    const s = g.seats[i];
    if (!s || g.turn !== i || g.phase !== 'play') return null;
    const call = Math.min(s.stack, Math.max(0, g.cur - s.bet)), max = s.bet + s.stack;
    const rivals = live(g).some(o => o !== s && canAct(o));
    const raise = !s.acted && max > g.cur && rivals;
    return { call, check: call === 0, raise, min: Math.min(max, g.cur + g.minRaise), max, pot: pot(g) };
  }
  // type: fold | check | call | raise (amount — до якої суми підняти). Повертає true, якщо хід прийнято.
  function act(g, i, type, amount) {
    const l = legal(g, i); if (!l) return false;
    const s = g.seats[i];
    if (type === 'raise' && !l.raise) type = 'call';
    if (type === 'call' && l.check) type = 'check';
    if (type === 'check' && !l.check) return false;
    if (type === 'fold') { s.folded = true; s.last = { t: 'fold' }; }
    else if (type === 'check') s.last = { t: 'check' };
    else if (type === 'call') { put(s, l.call); s.last = { t: s.allin ? 'allin' : 'call', v: s.bet }; }
    else if (type === 'raise') {
      let to = Math.floor(Number(amount)); if (!Number.isFinite(to)) return false;
      to = Math.min(l.max, Math.max(l.min, to));
      const first = g.cur === 0, size = to - g.cur;
      put(s, to - s.bet); g.cur = to;
      if (size >= g.minRaise) { g.minRaise = size; for (const o of g.seats) if (o !== s) o.acted = false; }
      s.last = { t: s.allin ? 'allin' : first ? 'bet' : 'raise', v: to };
    } else return false;
    s.acted = true;
    pass(g, i);
    return true;
  }

  function payout(g) {
    const L = live(g), wins = {}, pots = [], sc = {};
    const show = L.length > 1;
    if (show) for (const s of L) sc[s.id] = score([...s.cards, ...g.board]);
    const D = g.seats.findIndex(s => s.id === g.dealerId), n = g.seats.length;
    let prev = 0;
    for (const lv of [...new Set(L.map(s => s.total))].sort((a, b) => a - b)) {
      const amt = g.seats.reduce((a, s) => a + Math.max(0, Math.min(s.total, lv) - prev), 0);
      const el = L.filter(s => s.total >= lv);
      const top = show ? Math.max(...el.map(s => sc[s.id])) : 0;
      const w = show ? el.filter(s => sc[s.id] === top) : el;
      // неподільна фішка йде першому зліва від дилера
      w.sort((a, b) => ((g.seats.indexOf(a) - D - 1 + n) % n) - ((g.seats.indexOf(b) - D - 1 + n) % n));
      const share = Math.floor(amt / w.length); let odd = amt - share * w.length;
      for (const s of w) wins[s.id] = (wins[s.id] || 0) + share + (odd-- > 0 ? 1 : 0);
      pots.push({ amt, to: w.map(s => s.id) });
      prev = lv;
    }
    for (const s of g.seats) { s.stack += wins[s.id] || 0; s.bet = 0; s.total = 0; }
    const main = pots[pots.length - 1].to[0], best = show ? best5([...g.seats.find(s => s.id === main).cards, ...g.board]) : [];
    const names = {}; if (show) for (const s of L) names[s.id] = name([...s.cards, ...g.board]);
    g.result = { wins, pots, show, best, names, sum: pots.reduce((a, p) => a + p.amt, 0) };
    g.phase = 'show'; g.pend = null; g.turn = -1; if (show) g.open = true;
  }

  // Повернути ставки незавершеної роздачі (коли стіл перехопив інший хост).
  function voidHand(g) {
    for (const s of g.seats) { s.stack += s.total; Object.assign(s, { bet: 0, total: 0, cards: [], in: false, folded: false, allin: false, last: null }); }
    Object.assign(g, { turn: -1, pend: null, board: [], deck: [], result: null, open: false, cur: 0 });
  }

  // Те, що дозволено бачити гравцеві id. Чужі карти сюди не потрапляють.
  function view(g, id) {
    const me = g.seats.findIndex(s => s.id === id), m = g.seats[me];
    const know = m && m.in && !m.folded ? [...m.cards, ...g.board] : null;
    return {
      gid: g.gid, ended: !!g.ended, cfg: g.cfg, hand: g.hand, dealerId: g.dealerId, phase: g.phase, pend: g.pend, board: g.board, street: g.street, cur: g.cur, sb: g.sb, bb: g.bb,
      turn: g.turn, open: g.open, result: g.result, pot: pot(g), me,
      seats: g.seats.map(s => {
        const { cards, acted, ...o } = s;
        return { ...o, n: cards.length, cards: s.id === id || (g.open && s.in && !s.folded) ? cards : null };
      }),
      legal: legal(g, me), label: know && know.length ? name(know) : '',
    };
  }

  /* ---------- бот ---------- */
  // Частка виграних роздач проти opp випадкових рук (метод Монте-Карло). Знає лише свої карти й стіл.
  function equity(cards, board, opp, sims) {
    const used = new Set([...cards, ...board]), rest = [];
    for (let c = 0; c < 52; c++) if (!used.has(c)) rest.push(c);
    const need = 5 - board.length, take = need + opp * 2;
    let win = 0;
    for (let n = 0; n < sims; n++) {
      for (let i = 0; i < take; i++) { const j = i + Math.floor(Math.random() * (rest.length - i)); const t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
      const b = board.concat(rest.slice(0, need)), my = score(cards.concat(b));
      let same = 1, lost = false;
      for (let o = 0; o < opp; o++) {
        const h = score([rest[need + o * 2], rest[need + o * 2 + 1], ...b]);
        if (h > my) { lost = true; break; } if (h === my) same++;
      }
      if (!lost) win += 1 / same;
    }
    return win / sims;
  }
  const LV = [
    { sims: 120, noise: .2, aggr: .22, bluff: .05, margin: -.09, fear: 0 },
    { sims: 260, noise: .1, aggr: .5, bluff: .07, margin: -.01, fear: .1 },
    { sims: 500, noise: .04, aggr: .72, bluff: .11, margin: .015, fear: .16 },
  ];
  function botMove(g, i) {
    const s = g.seats[i], l = legal(g, i), L = LV[s.level] || LV[1], R = Math.random;
    const opp = live(g).length - 1, P = l.pot;
    let e = equity(s.cards, g.board, opp, L.sims) + (R() - .5) * L.noise;
    if (l.call > g.bb) e -= L.fear * Math.min(1, l.call / Math.max(1, P)); // велика ставка = сильніша рука суперника
    const fair = 1 / (opp + 1), odds = l.call / (P + l.call);
    const unit = Math.max(1, g.cfg.sb);
    const size = k => {
      const to = Math.round((g.cur + k * (P + l.call)) / unit) * unit;
      return to > l.max * .7 ? l.max : Math.max(l.min, to);
    };
    const strong = e > fair + (1 - fair) * .3, monster = e > .86;
    if (l.raise && strong && R() < L.aggr) {
      const to = size(.45 + R() * .5);
      if (to < s.bet + s.stack * .5 || monster || e > .72 && R() < .4) return ['raise', to];
    }
    if (l.check) {
      if (l.raise && R() < L.bluff * (opp === 1 ? 1.6 : 1) && P < s.stack) return ['raise', size(.4 + R() * .25)];
      return ['check'];
    }
    if (e > odds + L.margin) {
      if (l.call >= s.stack * .6 && e < Math.max(.45, odds + .06) && s.level > 0) return ['fold'];
      return ['call'];
    }
    if (l.raise && opp === 1 && R() < L.bluff * .35 && P < s.stack * .6) return ['raise', size(.7)];
    return ['fold'];
  }

  return { gid, MAX_SEATS, GROW_EVERY, DEF, newGame, addSeat, startHand, step, act, legal, view, voidHand, blinds, score, best5, name, equity, botMove, pot, live, plays };
})();
if (typeof module !== 'undefined') module.exports = Engine;
