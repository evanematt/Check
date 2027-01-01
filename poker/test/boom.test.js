const test = require('node:test'), A = require('node:assert/strict'), B = require('../boom.js');
const c = (t, k = 0) => t * 8 + k;
function mk(n, lv = 1) { const g = B.newGame(); for (let i = 0; i < n; i++) B.addSeat(g, { id: 'p' + i, name: 'П' + i, bot: true, level: Array.isArray(lv) ? lv[i] : lv }); return g; }
function set(hands, shelves, turn = 0) { const g = mk(hands.length); B.startHand(g); hands.forEach((h, i) => { g.seats[i].cards = [...h]; }); g.shelves = shelves.map(a => [...a]); g.turn = g.main = turn; g.evs = []; return g; }
const all = g => [...g.shelves.flat(), ...g.junk, ...g.seats.flatMap(s => s.cards), ...(g.bad === null ? [] : [g.bad])];
const bads = g => g.shelves.flat().filter(x => B.T(x) === B.BAD).length + (g.bad === null ? 0 : 1);
function play(g, mv = B.botMove) { let n = 0; B.startHand(g); const size = all(g).length; while (g.phase === 'play') { if (++n > 2000) throw Error('партія не кінчається'); if (g.pend) B.step(g); else { const m = mv(g, g.turn); A.ok(B.act(g, g.turn, ...m), JSON.stringify(m)); } const a = all(g); A.equal(new Set(a).size, a.length); A.ok(a.length <= size); if (g.phase === 'play' && !g.pend) A.equal(bads(g), g.seats.filter(B.alive).length - 1); } return g; }

test('роздача: закатка і пʼять карток кожному, здутих на одну менше, ніж гравців', () => { for (let n = 2; n <= 6; n++) { const g = mk(n); B.startHand(g); A.ok(g.seats.every(s => s.cards.length === 6 && s.cards.filter(x => B.T(x) === B.LID).length === 1)); A.equal(bads(g), n - 1); A.equal(new Set(all(g)).size, all(g).length); } });
test('здута банка: закатка рятує і банку ховають, без неї вилітаєш', () => {
  const g = set([[c(1)], [c(8)]], [[c(9), c(0)], [c(10)], [c(11)]]); A.ok(B.act(g, 0, 'take', 0)); A.equal(g.stage, 'hide'); A.equal(g.turn, 0); A.ok(!B.act(g, 0, 'take', 1)); A.ok(B.act(g, 0, 'hide', [1, true])); A.equal(g.turn, 1); A.deepEqual(g.shelves[1], [c(10), c(0)]);
  A.equal(B.view(g, 'p0').know.top[1], c(0)); A.equal(B.view(g, 'p1').know.top[1], null);
  A.ok(B.act(g, 1, 'take', 1)); A.equal(g.pend, 'boom'); B.step(g); A.equal(g.phase, 'over'); A.equal(g.result.won, 'p0'); A.deepEqual(g.seats.map(s => s.place), [1, 2]);
});
test('ліхтарик і стук знає лише той, хто зіграв', () => {
  const g = set([[c(2), c(3)], [c(8)]], [[c(9), c(0)], [c(10)], [c(11)]]); A.ok(B.act(g, 0, 'play', [[c(2)]])); A.deepEqual(B.view(g, 'p0').know.top, [c(0), c(10), c(11)]); A.deepEqual(B.view(g, 'p1').know.top, [null, null, null]);
  A.ok(!B.act(g, 0, 'play', [[c(3)], 7])); A.ok(B.act(g, 0, 'play', [[c(3)], 0])); A.equal(B.view(g, 'p0').know.bad[0], 1); A.equal(B.view(g, 'p1').know.bad[0], null); A.equal(g.turn, 0);
});
test('тихцем, ще одну, землетрус, мінька', () => {
  const S = [[c(9), c(9, 1)], [c(10), c(10, 1)], [c(11), c(0)]];
  let g = set([[c(4)], [c(8)]], S); B.act(g, 0, 'play', [[c(4)]]); A.equal(g.turn, 1); A.equal(g.need, 1);
  g = set([[c(5)], [c(5, 1)]], S); B.act(g, 0, 'play', [[c(5)]]); A.equal(g.need, 2); B.act(g, 1, 'play', [[c(5, 1)]]); A.equal(g.turn, 0); A.equal(g.need, 3); B.act(g, 0, 'take', 0); A.equal(g.turn, 0); A.equal(g.need, 2);
  g = set([[c(6)], [c(8)]], S); B.act(g, 0, 'play', [[c(6)]]); A.deepEqual(g.shelves.flat().sort(), S.flat().sort()); A.equal(g.turn, 0);
  g = set([[c(7)], [c(8), c(1)]], S); A.ok(!B.act(g, 0, 'play', [[c(7)], 'p0'])); B.act(g, 0, 'play', [[c(7)], 'p1']); A.deepEqual(g.seats[0].cards, [c(8), c(1)]); A.deepEqual(g.seats[1].cards, []);
});
test('пара тягне картку, застілля змушує іншого брати', () => {
  const S = [[c(9), c(9, 1)], [c(10), c(10, 1)], [c(11), c(0)]];
  let g = set([[c(8), c(8, 1), c(9, 2)], [c(1)], []], S); A.ok(!B.act(g, 0, 'play', [[c(8)], 'p1'])); A.ok(!B.act(g, 0, 'play', [[c(8), c(9, 2)], 'p1'])); A.ok(!B.act(g, 0, 'play', [[c(8), c(8, 1)], 'p2'])); A.ok(B.act(g, 0, 'play', [[c(8), c(8, 1)], 'p1'])); A.ok(g.seats[0].cards.includes(c(1)));
  A.equal(B.view(g, 'p2').evs.at(-1).c, undefined); A.equal(B.view(g, 'p1').evs.at(-1).c, c(1));
  g = set([[c(8), c(9, 2), c(12)], [c(1)], [c(2)]], S); A.ok(B.act(g, 0, 'play', [[c(8), c(9, 2), c(12)], 'p2'])); A.equal(g.turn, 2); A.ok(!B.act(g, 2, 'play', [[c(2)]])); A.ok(B.act(g, 2, 'take', 0)); A.equal(g.turn, 0); A.equal(g.need, 1);
  g = set([[c(8), c(9, 2), c(12)], [c(1)], [c(2)]], S); B.act(g, 0, 'play', [[c(8), c(9, 2), c(12)], 'p1']); B.act(g, 1, 'take', 2); A.equal(g.stage, 'hide'); B.act(g, 1, 'hide', [0, false]); A.equal(g.turn, 0); A.equal(g.stage, 'act');
  g = set([[c(8), c(9, 2), c(12)], [c(1)], [c(2)]], S); B.act(g, 0, 'play', [[c(8), c(9, 2), c(12)], 'p2']); B.act(g, 2, 'take', 2); B.step(g); A.equal(g.turn, 0); A.equal(g.seats[2].place, 3);
});
test('хто пішов, вилітає, і здутих меншає', () => { for (let k = 0; k < 40; k++) { const g = mk(3); B.startHand(g); for (let j = 0; j < k && g.phase === 'play'; j++) g.pend ? B.step(g) : B.act(g, g.turn, ...B.botMove(g, g.turn)); if (g.phase !== 'play') continue; const i = g.turn >= 0 ? g.turn : 0, n = g.seats.filter(B.alive).length; B.gone(g, k % 2 ? i : (i + 1) % 3); if (g.phase === 'play') { A.equal(bads(g), g.seats.filter(B.alive).length - 1); A.ok(B.alive(g.seats[g.turn])); } else A.ok(n <= 2); } });
test('у виді нема чужих карток і вмісту полиць', () => { const g = mk(4); B.startHand(g); for (let k = 0; k < 80 && g.phase === 'play'; k++) { for (const s of g.seats) { const v = B.view(g, s.id); A.ok(v.seats.every(x => x.id === s.id || x.cards === null)); A.ok(v.shelves.every(Number.isInteger)); A.ok(v.evs.every(e => e.c === undefined || e.by === s.id || e.to === s.id)); A.ok(!('bad' in v)); } if (g.pend) B.step(g); else B.act(g, g.turn, ...B.botMove(g, g.turn)); } });
test('сотні партій закінчуються, хід за сонного законний', () => { let t = 0; for (let k = 0; k < 400; k++) { const n = 2 + k % 5, g = play(mk(n, [0, 1, 2, 1, 0, 2]), k % 7 ? undefined : (g, i) => i ? B.botMove(g, i) : B.idle(g, i)); A.deepEqual(g.seats.map(s => s.place).sort(), Array.from({ length: n }, (_, i) => i + 1)); t += g.bouts; } console.log('ходів у партії в середньому', (t / 400).toFixed(0)); });
test('сильніший бот виживає частіше', () => { for (const [a, b, min] of [[2, 0, .6], [1, 0, .57], [2, 1, .47]]) { let w = 0; const N = 800; for (let k = 0; k < N; k++) { const g = play(mk(2, k % 2 ? [a, b] : [b, a])); if (g.seats.find(s => s.place === 1).level === a) w++; } console.log(`рівень ${a} проти ${b}: ${(w / N * 100).toFixed(0)}%`); A.ok(w / N > min); } });
