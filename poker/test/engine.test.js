// node --test poker/test/*.test.js
const test = require('node:test'), assert = require('node:assert');
const E = require('../engine.js');
const c = t => t.split(' ').map(x => '23456789TJQKA'.indexOf(x[0]) * 4 + 'shdc'.indexOf(x[1]));
const S = t => E.score(c(t));
const table = (stacks, cfg) => {
  const g = E.newGame({ grow: false, ...cfg });
  stacks.forEach((n, i) => { E.addSeat(g, { id: 'p' + i, name: 'P' + i }); g.seats[i].stack = n; });
  return g;
};
const deal = (g, hands, board) => { hands.forEach((h, i) => g.seats[i].cards = c(h)); g._b = c(board); };
const runout = g => { while (g.pend) { E.step(g); if (g._b && g.street) g.board = g._b.slice(0, g.street + 2); } };

test('комбінації стоять у правильному порядку', () => {
  const up = ['2s 4h 6d 8c Ts Qh Kd', '2s 2h 6d 8c Ts Qh Kd', '2s 2h 6d 6c Ts Qh Kd', '2s 2h 2d 8c Ts Qh Kd', 'As 2h 3d 4c 5s Qh Kd',
    '2s 3h 4d 5c 6s Qh Kd', '2s 4s 6s 8s Ts Qh Kd', '2s 2h 2d 8c 8s Qh Kd', '2s 2h 2d 2c Ts Qh Kd', 'As 2s 3s 4s 5s Qh Kd', 'Ts Js Qs Ks As 2h 3d'].map(S);
  for (let i = 1; i < up.length; i++) assert.ok(up[i] > up[i - 1], 'рядок ' + i);
});
test('кікери, дві трійки, три пари, нічия', () => {
  assert.ok(S('As Ah Kd 7c 5s 3h 2d') > S('Ad Ac Qd 7h 5c 3s 2c'));
  assert.equal(S('9s 9h 9d 5c 5s 5h 2d'), S('9s 9h 9d 5c 5s 3h 2d'));
  assert.equal(S('9s 9h 5d 5c 3s 3h Kd'), S('9d 9c 5s 5h Ks 2h 4d'));
  assert.equal(S('2s 3h Ts Jh Qd Kc As'), S('2d 3c Ts Jh Qd Kc As'));
  assert.ok(S('6s 7s 8s 9s Ts Ah Kh') > S('As Ks 9s 8s 7s 6s 2h'));
});
test('назва і пʼятірка карт', () => {
  assert.equal(E.name(c('Qs Qh 6d 8c Ts 2h Kd')), 'Пара дам');
  assert.equal(E.name(c('Ts Js Qs Ks As 2h 3d')), 'Флеш-рояль');
  assert.deepEqual(E.best5(c('Ts Js Qs Ks As 2h 3d')).sort(), c('Ts Js Qs Ks As').sort());
  assert.equal(E.best5(c('Ts Js Qs Ks As 2h')).length, 5);
});
test('удвох дилер ставить малий блайнд і ходить першим, далі останнім', () => {
  const g = table([1000, 1000]); E.startHand(g);
  const d = g.seats.findIndex(s => s.id === g.dealerId);
  assert.equal(g.seats[d].bet, 10); assert.equal(g.turn, d);
  E.act(g, d, 'call'); assert.equal(g.turn, 1 - d, 'великий блайнд має право ходу');
  E.act(g, 1 - d, 'check'); assert.equal(g.pend, 'street'); E.step(g);
  assert.equal(g.board.length, 3); assert.equal(g.turn, 1 - d);
});
test('побічні банки: короткий стек виграє лише свою частину', () => {
  const g = table([100, 500, 1000]); E.startHand(g);
  deal(g, ['As Ah', 'Ks Kh', '7c 2d'], '3s 4h 9d Jc Qs');
  while (g.turn >= 0) E.act(g, g.turn, 'raise', 1e9);
  runout(g);
  assert.deepEqual(g.seats.map(s => s.stack), [300, 800, 500]);
});
test('незрівняна ставка повертається, якщо всі скинули', () => {
  const g = table([1000, 1000, 1000]); E.startHand(g);
  const a = g.turn; E.act(g, a, 'raise', 600); E.act(g, g.turn, 'fold'); E.act(g, g.turn, 'fold'); runout(g);
  assert.equal(g.seats[a].stack, 1030); assert.equal(g.result.sum, 50); assert.equal(g.result.show, false);
  assert.equal(E.view(g, 'zzz').seats[a].cards, null, 'карти не показані');
});
test('короткий ол-ін не відкриває торги заново', () => {
  const g = table([1000, 1000, 250]); E.startHand(g); // дилер p0
  assert.equal(g.turn, 0);
  E.act(g, 0, 'raise', 200); E.act(g, 1, 'fold'); E.act(g, 2, 'raise', 1e9);
  assert.equal(g.cur, 250); assert.equal(g.turn, 0);
  assert.equal(E.legal(g, 0).raise, false); assert.equal(E.legal(g, 0).call, 50);
});
test('мінімальний рейз = попередній крок', () => {
  const g = table([5000, 5000, 5000]); E.startHand(g);
  E.act(g, g.turn, 'raise', 100); assert.equal(E.legal(g, g.turn).min, 180);
  E.act(g, g.turn, 'raise', 110); assert.equal(g.cur, 180, 'замала сума підтягується до мінімуму');
});
test('чужих карт у виді гравця нема до розкриття', () => {
  const g = table([1000, 1000, 1000]); E.startHand(g);
  const v = E.view(g, 'p0'), s = JSON.stringify(v);
  assert.equal(v.seats[0].cards.length, 2); assert.equal(v.seats[1].cards, null); assert.ok(!s.includes('deck'));
});
test('чужий і неможливий хід не проходить', () => {
  const g = table([1000, 1000, 1000]); E.startHand(g);
  assert.equal(E.act(g, (g.turn + 1) % 3, 'fold'), false);
  assert.equal(E.act(g, g.turn, 'check'), false);
  assert.equal(E.act(g, g.turn, 'raise', 'NaN'), false);
  assert.equal(E.act(g, g.turn, 'nope'), false);
});
test('4000 випадкових роздач: фішки не зникають і гра не зависає', () => {
  const R = Math.random;
  for (let t = 0; t < 400; t++) {
    const n = 2 + Math.floor(R() * 5), g = table(Array.from({ length: n }, () => 5 + Math.floor(R() * 1500)), { grow: true });
    const sum = () => g.seats.reduce((a, s) => a + s.stack + s.total, 0), all = sum();
    for (let h = 0; h < 10 && E.startHand(g); h++) {
      let k = 0;
      while (g.phase === 'play') {
        assert.ok(k++ < 400, 'зависла'); assert.equal(sum(), all);
        for (const s of g.seats) assert.ok(s.stack >= 0 && Number.isInteger(s.stack));
        if (g.pend) { E.step(g); continue; }
        assert.ok(g.turn >= 0);
        const l = E.legal(g, g.turn), x = R();
        x < .15 ? E.act(g, g.turn, 'fold') : x < .7 ? E.act(g, g.turn, l.check ? 'check' : 'call') : E.act(g, g.turn, 'raise', l.min + R() * R() * (l.max - l.min));
      }
      assert.equal(sum(), all); assert.equal(g.seats.reduce((a, s) => a + s.stack, 0), all);
    }
  }
});
test('сильніший бот виграє у слабшого', () => {
  let w = 0; const N = 60;
  for (let t = 0; t < N; t++) {
    const g = E.newGame({ stack: 1000, grow: true });
    E.addSeat(g, { id: 'hard', bot: true, level: 2 }); E.addSeat(g, { id: 'easy', bot: true, level: 0 });
    g.seats[0].level = 2; g.seats[1].level = 0;
    for (let h = 0; h < 150 && E.startHand(g); h++) while (g.phase === 'play') g.pend ? E.step(g) : assert.ok(E.act(g, g.turn, ...E.botMove(g, g.turn)));
    if (g.seats[0].stack > g.seats[1].stack) w++;
  }
  console.log('складний бот виграв', w, 'з', N);
  assert.ok(w > N * .55);
});
