const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
test('репліка: свій текст, обрізка, порожнє й чужі не проходять', () => {
  const src = fs.readFileSync(path.join(__dirname, '../table.js'), 'utf8'), m = src.match(/  say\(id, t\) \{[\s\S]*?\n  \}/)[0];
  const T = eval(`({ says: [], sayN: 0, onChange() {}, seat: id => id === 'a', ${m.trim()} })`);
  T.say('a', '  своє \n слово '); assert.equal(T.says[0].t, 'своє слово');
  T.say('a', 'x'.repeat(99)); assert.equal(T.says.length, 1); assert.equal(T.says[0].t.length, 60);
  T.say('a', '   '); T.say('a'); T.say('b', 'привіт'); assert.equal(T.says.length, 1); assert.equal(T.says[0].n, 2);
});
