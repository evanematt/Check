const test = require('node:test'), assert = require('node:assert');
const E = require('../engine.js'), Me = require('../me.js');
const fresh = () => { Me.load(null); return Me.d; };
const game = (n, gid) => { const g = E.newGame({ grow: false }); g.gid = gid; for (let i = 0; i < n; i++) E.addSeat(g, { id: 'p' + i, name: 'P' + i, bot: i > 0, level: 1, ava: i }); return g; };
// зіграти роздачу з потрібним кінцем: stacks після неї
const hand = (g, stacks, winner = 0) => {
  E.startHand(g); const n = g.seats.length; g.phase = 'show'; g.turn = -1;
  g.seats.forEach((s, i) => { s.stack = stacks[i]; s.total = s.bet = 0; });
  g.board = [0, 5, 10, 15, 33]; g.seats[0].cards = [1, 2]; g.result = { wins: { ['p' + winner]: 100 }, pots: [], show: true, best: [], names: {}, sum: 100 };
  return Me.watch(E.view(g, 'p0'));
};
test('рівні суперники: перемога і поразка симетричні', () => {
  assert.equal(Me.delta(1100, [[1100, 1]], 50), 12); assert.equal(Me.delta(1100, [[1100, 0]], 50), -12);
  assert.ok(Me.delta(1000, [[1400, 1]], 50) > Me.delta(1000, [[800, 1]], 50));
  assert.equal(Me.delta(1000, [], 0), 0);
});
test('виграна партія: рейтинг, стрік, фішка', () => {
  const d = fresh(), g = game(3, 'a');
  assert.equal(hand(g, [4000, 1000, 1000]), null);
  assert.equal(hand(g, [5000, 1000, 0]), null);
  const r = hand(g, [6000, 0, 0]);
  assert.equal(r.match.place, 1); assert.equal(r.match.win, true); assert.ok(r.match.delta > 0);
  assert.equal(d.wins, 1); assert.equal(d.streak, 1); assert.deepEqual(r.chips.map(c => c.id), ['melon']); assert.equal(d.look.chip, 'melon');
  assert.equal(Me.watch(E.view(g, 'p0')), null, 'той самий вид удруге не рахується');
  assert.equal(d.days[Me.dayKey()].w, 1); assert.equal(d.hands, 3); assert.equal(d.bots[1].w, 1);
});
test('виліт другим: одна перемога, одна поразка, стрік обнулено, докупка вже не рахується', () => {
  const d = fresh(); d.streak = 4; const g = game(3, 'b');
  hand(g, [3000, 3000, 0], 1); const r = hand(g, [0, 6000, 0], 1);
  assert.equal(r.match.place, 2); assert.equal(d.streak, 0); assert.equal(d.games, 1);
  g.seats[0].stack = 2000; g.seats[0].buys++;
  assert.equal(hand(g, [8000, 0, 0]), null); assert.equal(d.games, 1);
});
test('кинута партія = поразка, але не раніше трьох роздач', () => {
  const d = fresh(), g = game(2, 'c');
  hand(g, [2100, 1900]); assert.equal(Me.resign(E.view(g, 'p0')), null);
  hand(g, [2100, 1900]); hand(g, [2100, 1900]); assert.ok(Me.pending());
  const r = Me.resign(E.view(g, 'p0')); assert.ok(r.delta < 0); assert.equal(d.games, 1); assert.equal(Me.resign(E.view(g, 'p0')), null);
});
test('стіл закрито достроково: рахуємо за фішками з урахуванням докупок', () => {
  const d = fresh(), g = game(3, 'd');
  for (let i = 0; i < 3; i++) hand(g, [2500, 3500, 2000]);
  g.seats[1].buys = 2; g.phase = 'over'; g.result = null;
  const r = Me.watch(E.view(g, 'p0')); assert.equal(r.match.place, 1); assert.equal(d.wins, 1);
});
test('каре відкриває конюшину', () => {
  const d = fresh(), g = game(2, 'e'); const b = [0, 1, 10, 15, 33];
  E.startHand(g); g.phase = 'show'; g.board = b; g.seats[0].cards = [2, 3]; g.result = { wins: { p0: 10 } };
  assert.ok(Me.watch(E.view(g, 'p0')).chips.some(c => c.id === 'clover')); assert.equal(d.combo[7], 1); assert.equal(d.top.n, 'Каре двійок');
});
test('чужа візитка: сміття відсікається', () => {
  const c = Me.clean({ code: 'ab<c>12', name: 'x'.repeat(99), ava: 99, elo: 1e9, look: { p: -5, chip: 'nope', st: [[1, 2], 'x', [99, 999, -9, 999, 1], ...Array(20).fill([1, 1, 1, 1, 1])] }, evil: 1 });
  assert.equal(c.name.length, 14); assert.equal(c.ava, 7); assert.equal(c.elo, 3500); assert.equal(c.look.chip, ''); assert.ok(c.look.st.length <= 6); assert.equal(c.evil, undefined); assert.match(c.code, /^[A-Z0-9]*$/);
  assert.equal(Me.clean(null), null); assert.equal(Me.clean('x'), null);
});

test('дурень: місце рахується, щойно відоме, дурень програє всім', () => {
  Me.load(null); const seat = (id, place, o) => ({ id, name: id, ava: 1, bot: id !== 'me', level: 1, in: true, place, left: false, ...o });
  const v = (gid, bouts, pl, fool) => ({ kind: 'durak', gid, phase: fool === undefined ? 'play' : 'over', bouts, me: 0, result: fool === undefined ? null : { fool }, seats: [seat('me', pl[0]), seat('a', pl[1]), seat('b', pl[2])] });
  assert.equal(Me.watch(v('g1', 0, [0, 0, 0])), null); assert.equal(Me.pending(), false); Me.watch(v('g1', 1, [0, 0, 0])); assert.equal(Me.pending(), true);
  const w = Me.watch(v('g1', 9, [1, 0, 0])); assert.equal(w.match.win, true); assert.equal(w.match.place, 1); assert.ok(w.match.delta > 0); assert.ok(w.chips.some(c => c.id === 'melon'));
  assert.equal(Me.watch(v('g1', 12, [1, 2, 3], 'b')), null); assert.equal(Me.d.games, 1); assert.equal(Me.pending(), false);
  Me.watch(v('g2', 1, [0, 0, 0])); const l = Me.watch(v('g2', 9, [3, 1, 2], 'me')); assert.equal(l.match.place, 3); assert.equal(l.match.fool, true); assert.ok(l.match.delta < 0); assert.deepEqual(Me.d.durak, { g: 2, w: 1, f: 1 });
  Me.watch(v('g3', 0, [0, 0, 0])); assert.equal(Me.watch(v('g3', 0, [1, 3, 3], 'b')), null); assert.equal(Me.d.games, 2);
  Me.watch(v('g4', 2, [0, 0, 0])); const r = Me.resign(v('g4', 2, [0, 0, 0])); assert.ok(r.delta < 0); assert.equal(Me.resign(), null);
});

test('«Рвоне»: хто ще за столом, той вище; здатися означає поступитись лише живим', () => {
  Me.load(null); const seat = (id, place) => ({ id, name: id, ava: 1, bot: id !== 'me', level: 1, in: true, place, left: false });
  const v = (gid, bouts, pl, won) => ({ kind: 'boom', gid, phase: won ? 'over' : 'play', bouts, me: 0, result: won ? { won } : null, seats: [seat('me', pl[0]), seat('a', pl[1]), seat('b', pl[2])] });
  Me.watch(v('b1', 0, [0, 0, 0])); assert.equal(Me.pending(), false); Me.watch(v('b1', 1, [0, 0, 3])); assert.equal(Me.pending(), true);
  const l = Me.watch(v('b1', 5, [2, 0, 3])); assert.equal(l.match.place, 2); assert.equal(l.match.boom, true); assert.equal(l.match.win, false); assert.equal(Me.watch(v('b1', 6, [2, 1, 3], 'a')), null);
  Me.watch(v('b2', 1, [0, 0, 0])); const w = Me.watch(v('b2', 9, [1, 2, 3], 'me')); assert.equal(w.match.win, true); assert.deepEqual(Me.d.boom, { g: 2, w: 1 }); assert.equal(Me.d.durak.g, 0);
  Me.watch(v('b3', 3, [0, 0, 3])); const r = Me.resign(v('b3', 3, [0, 0, 3])); assert.equal(r.place, 2); assert.equal(Me.d.boom.g, 3);
});
