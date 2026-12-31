const test = require('node:test'), A = require('node:assert/strict'), D = require('../durak.js');
const C = s => (('6789TJQKA'.indexOf(s[0]) + 4) << 2) + 'shdc'.indexOf(s[1]), H = s => s ? s.split(' ').map(C) : [];
function mk(n, cfg, lv = 1) { const g = D.newGame(cfg); for (let i = 0; i < n; i++) D.addSeat(g, { id: 'p' + i, name: 'П' + i, bot: true, level: Array.isArray(lv) ? lv[i] : lv }); return g; }
// Стіл із заданими картами: hands[i], колода, козир
function set(hands, { deck = '', trump = '6d', att = 0, cfg, bouts = 1 } = {}) {
  const g = mk(hands.length, cfg); D.startHand(g); hands.forEach((h, i) => { g.seats[i].cards = H(h); }); g.deck = H(deck); g.trump = C(trump);
  Object.assign(g, { att, def: (att + 1) % hands.length, turn: att, table: [], bouts }); g.cap = Math.min(bouts ? 6 : 5, g.seats[g.def].cards.length); return g;
}
const all = g => [...g.deck, ...g.gone, ...g.table.flat().filter(c => c !== null), ...g.seats.flatMap(s => s.cards)];
function play(g) { let n = 0; D.startHand(g); while (g.phase === 'play') { if (++n > 3000) throw Error('партія не кінчається'); if (g.pend) D.step(g); else { const m = D.botMove(g, g.turn); A.ok(D.act(g, g.turn, ...m), JSON.stringify(m)); } const a = all(g); A.equal(a.length, 36); A.equal(new Set(a).size, 36); } return g; }

test('роздача: по шість карт, козир під колодою, перший ходить найменший козир', () => {
  for (let n = 2; n <= 6; n++) { const g = mk(n); D.startHand(g); A.equal(g.deck.length, 36 - 6 * n); A.ok(g.seats.every(s => s.cards.length === 6)); A.equal(new Set(all(g)).size, 36);
    const low = Math.min(...g.seats.flatMap(s => s.cards).filter(c => (c & 3) === (g.trump & 3)).map(c => c >> 2)); if (g.first.why === 'low') A.ok(g.seats[g.att].cards.some(c => (c & 3) === (g.trump & 3) && c >> 2 === low)); }
});
test('бити можна старшою тієї ж масті або козирем', () => {
  const t = 2; A.ok(D.beats(C('9s'), C('7s'), t)); A.ok(!D.beats(C('6s'), C('7s'), t)); A.ok(!D.beats(C('Ah'), C('7s'), t)); A.ok(D.beats(C('6d'), C('As'), t)); A.ok(!D.beats(C('6d'), C('7d'), t));
});
test('відбій: карти в біту, добір, ходить захисник', () => {
  const g = set(['7s 7h Kc', '9s Th Ac'], { deck: '6d 8c 8h 9c 9d Tc Td Jc' });
  A.ok(!D.act(g, 1, 'beat', [C('9s'), 0])); A.ok(!D.act(g, 0, 'put', [C('7s'), C('Kc')])); A.ok(!D.act(g, 0, 'put', [C('As')])); A.ok(!D.act(g, 0, 'pass')); A.ok(D.act(g, 0, 'put', [C('7s')]));
  A.ok(!D.act(g, 1, 'beat', [C('Th'), 0])); A.ok(D.act(g, 1, 'beat', [C('9s'), 0])); A.equal(g.turn, 0); A.deepEqual(D.legal(g, 0).put, [C('7h')]);
  A.ok(D.act(g, 0, 'pass')); A.equal(g.pend, 'bito'); D.step(g); A.deepEqual(g.gone, H('7s 9s')); A.equal(g.att, 1); A.equal(g.seats[0].cards.length, 6); A.equal(g.seats[1].cards.length, 6);
});
test('беру: докидають, карти йдуть у руку, хід пропущено', () => {
  const g = set(['7s 7h Kc', '9h Th Ac', '7c Qs Qh'], {});
  D.act(g, 0, 'put', [C('7s')]); A.ok(D.act(g, 1, 'take')); A.equal(g.turn, 0); A.ok(D.act(g, 0, 'put', [C('7h')])); A.equal(g.turn, 2); D.act(g, 2, 'put', [C('7c')]); A.equal(g.pend, 'take'); D.step(g);
  A.equal(g.seats[1].cards.length, 6); A.equal(g.att, 2); A.equal(g.def, 0);
});
test('не більше карт, ніж у захисника, і пʼять у першому відбої', () => {
  const g = set(['7s 7h 7c', '9h Th'], {}); A.ok(!D.act(g, 0, 'put', H('7s 7h 7c'))); A.ok(D.act(g, 0, 'put', H('7s 7h')));
  const f = set(['7s 7h', '9h Th Ac Kc Qc Jc'], { bouts: 0 }); A.equal(f.cap, 5);
});
test('переводний: переводиться далі, а в підкидному ні', () => {
  const h = ['7s Kc', '7h Th Ac', 'Qs Qh Jc'], a = set(h, {}); D.act(a, 0, 'put', [C('7s')]); A.ok(!D.act(a, 1, 'move', C('7h')));
  const g = set(h, { cfg: { move: true } }); D.act(g, 0, 'put', [C('7s')]); A.ok(!D.act(g, 1, 'move', C('Th'))); A.ok(D.act(g, 1, 'move', C('7h'))); A.equal(g.att, 1); A.equal(g.def, 2); A.equal(g.turn, 2); A.equal(g.table.length, 2);
  const s = set(['7s Kc', '7h Th Ac', 'Qs'], { cfg: { move: true } }); D.act(s, 0, 'put', [C('7s')]); A.deepEqual(D.legal(s, 1).move, []); // у наступного замало карт
  const b = set(['7s Kc 9c', '7h 9s Ac', 'Qs Qh Jc'], { cfg: { move: true } }); D.act(b, 0, 'put', [C('7s')]); D.act(b, 1, 'beat', [C('9s'), 0]); D.act(b, 0, 'put', [C('9c')]); A.deepEqual(D.legal(b, 1).move, []); // уже бився
});
test('кінець: дурень, місця, нічия', () => {
  const g = set(['7s', '6h 8c'], {}); D.act(g, 0, 'put', [C('7s')]); D.act(g, 1, 'take'); D.step(g); A.equal(g.phase, 'over'); A.equal(g.result.fool, 'p1'); A.deepEqual(g.seats.map(s => s.place), [1, 2]); A.equal(g.seats[1].fools, 1);
  const d = set(['7s', '8s'], {}); D.act(d, 0, 'put', [C('7s')]); D.act(d, 1, 'beat', [C('8s'), 0]); D.step(d); A.equal(d.phase, 'over'); A.equal(d.result.fool, null); A.deepEqual(d.seats.map(s => s.place), [1, 1]);
  g.seats[0].last = null; D.startHand(g); A.equal(g.def, 1); A.equal(g.first.why, 'fool');
  const h = mk(4); h.fool = 'p2'; D.startHand(h); A.equal(h.att, 1); A.equal(h.def, 2);
});
test('пішов: удвох партію закінчено, втрьох дограє бот', () => {
  const g = mk(2); D.startHand(g); g.seats[0].left = true; D.gone(g, 0); A.equal(g.phase, 'over'); A.equal(g.result.fool, 'p0'); A.equal(g.seats[1].place, 1);
  const h = mk(3); D.startHand(h); h.seats[0].left = true; D.gone(h, 0); A.equal(h.phase, 'play'); h.seats[1].left = true; D.gone(h, 1); A.equal(h.phase, 'over'); A.equal(h.seats[2].place, 1);
});
test('чужих карт у виді нема', () => {
  const g = mk(4, { move: true }); D.startHand(g);
  for (let k = 0; k < 60 && g.phase === 'play'; k++) {
    for (const s of g.seats) { const v = D.view(g, s.id), pub = new Set([g.trump, ...g.table.flat(), ...s.cards]); A.ok(v.seats.every(x => x.id === s.id || x.cards === null)); A.equal(typeof v.deck, 'number'); A.equal(typeof v.gone, 'number'); if (v.legal) A.ok([...(v.legal.put || []), ...(v.legal.move || []), ...(v.legal.beat || []).map(b => b[0])].every(c => pub.has(c))); }
    if (g.pend) D.step(g); else D.act(g, g.turn, ...D.botMove(g, g.turn));
  }
});
test('хід за сонного завжди законний', () => { for (let k = 0; k < 60; k++) { const g = mk(3, { move: k % 2 > 0 }); let n = 0; D.startHand(g); while (g.phase === 'play' && n++ < 4000) { if (g.pend) D.step(g); else A.ok(D.act(g, g.turn, ...(g.turn ? D.botMove(g, g.turn) : D.idle(g, 0)))); } A.equal(g.phase, 'over'); } });
test('сотні партій ботів закінчуються, карти не губляться', () => { for (let k = 0; k < 400; k++) { const n = 2 + k % 5, g = play(mk(n, { move: k % 3 === 0 }, [0, 1, 2, 1, 0, 2])); A.ok(g.seats.filter(s => s.id === g.result.fool).length <= 1); A.ok(g.seats.every(s => s.place >= 1 && s.place <= n)); } });
test('сильніший бот рідше лишається дурнем', () => { for (const [a, b, min] of [[2, 0, .62], [1, 0, .56], [2, 1, .53]]) { let w = 0, t = 0; for (let k = 0; k < 600; k++) { const g = play(mk(2, {}, k % 2 ? [a, b] : [b, a])); if (!g.result.fool) continue; t++; if (g.seats.find(s => s.id !== g.result.fool).level === a) w++; } console.log(`рівень ${a} проти ${b}: ${(w / t * 100).toFixed(0)}%`); A.ok(w / t > min); } });
