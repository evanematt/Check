const test = require('node:test'), assert = require('node:assert');
globalThis.Me = require('../me.js'); const D = require('../doodle.js'), P = Me.pics;
const pic = { bg: 4, s: [{ c: 0, w: 1, p: [[10, 200]] }, { c: 63, w: 2, p: [[0, 0], [255, 255], [3, 250]] }, { c: 13, w: 0, p: [[255, 1], [254, 1]] }] };
test('малюнок: рядок і назад, довгі зсуви діляться', () => {
  const t = D.enc(pic), d = D.dec(t); assert.ok(P.ok(t)); assert.equal(D.enc(d), t); assert.equal(d.bg, 4);
  d.s.forEach((s, i) => { assert.equal(s.c, pic.s[i].c); assert.equal(s.w, pic.s[i].w); assert.deepEqual(s.p[0], pic.s[i].p[0]); assert.deepEqual(s.p.at(-1), pic.s[i].p.at(-1)); });
});
test('малюнок: сміття не проходить', () => {
  for (const x of ['', 'A', 'A.', 'A.<b>xx', 'A.AAAAAA', 'A.' + 'A'.repeat(2401), null, 5, {}, 'A.AAAAA"']) assert.equal(P.ok(x), false, String(x).slice(0, 20));
  assert.equal(Me.clean({ look: { pic: '"><img src=x>' } }).look.pic, ''); assert.equal(Me.clean({ look: { pic: '#<b>' } }).look.pic, '');
  for (let i = 0; i < 300; i++) { const t = 'z.' + Array.from({ length: 5 + 2 * (i % 9) }, () => P.ABC[Math.random() * 64 | 0]).join(''); for (const s of D.dec(t).s) for (const [x, y] of s.p) assert.ok(x >= 0 && x < 256 && y >= 0 && y < 256); }
});
test('малюнок: за столом лише відбиток, він же повертає оригінал', () => {
  const t = D.enc(pic), c = Me.clean({ code: 'ABCDEF', look: { pic: t } }), s = P.slim(c);
  assert.equal(c.look.pic, t); assert.match(s.look.pic, /^#/); assert.ok(JSON.stringify(s).length < 400); assert.equal(Me.clean(s).look.pic, t); assert.equal(Me.clean({ look: { pic: '#unknown1' } }).look.pic, '#unknown1'); assert.equal(P.get('#unknown1'), '');
});
