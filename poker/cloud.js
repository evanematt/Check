// Друзі й синхронізація. Два шари:
// 1) база (setup.sql): акаунт на кількох пристроях, пошук за кодом, свіжі рейтинги друзів;
// 2) жива «поштова скринька» в Realtime: запрошення за стіл і знайомство, коли застосунок відкритий в обох. Працює й без бази.
const Cloud = (() => {
  const C = window.RIVER_CONFIG; let state = 'idle', box = null, timer = 0, who = null, hooks = {}, base = 0, busy = false;
  try { base = +localStorage.getItem('river-base') || 0; } catch {}
  const setBase = r => { base = r; try { localStorage.setItem('river-base', r); } catch {} };
  const off = () => 'claude' in window || /claude/.test(location.hostname);
  async function rpc(fn, args) {
    if (off() || state === 'none') return null;
    try {
      const r = await fetch(C.SUPABASE_URL + '/rest/v1/rpc/river_' + fn, { method: 'POST', headers: { apikey: C.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
      if (r.status === 404) { state = 'none'; return null; } // setup.sql ще не запускали
      if (!r.ok) return null;
      state = 'on'; return { v: await r.json() };
    } catch { return null; }
  }
  const auth = () => ({ p_code: Me.d.code, p_secret: Me.d.secret });
  function pack() { // малюнки друзів приїдуть разом із друзями, в акаунт вони не влізуть
    const { secret, code, rev, match, ...x } = Me.d, thin = o => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, f.card && f.card.look ? { ...f, card: { ...f.card, look: { ...f.card.look, pic: '' } } } : f]));
    return { ...x, friends: thin(x.friends), reqs: thin(x.reqs) };
  }
  const adopt = data => { const { code, secret, match } = Me.d; Me.load({ ...data, v: 1, code, secret, match }); Me.save(true); hooks.changed && hooks.changed(); };

  async function sync() {
    if (busy || !who || off() || !who().name) return; busy = true;
    try {
      for (let i = 0; i < 3; i++) {
        const r = await rpc('save', { ...auth(), p_base: base, p_card: Me.card(who()), p_data: { ...pack(), name: who().name, ava: who().ava } }); if (!r) return;
        if (r.v.error === 'taken' && !Me.d.games && !base) { Me.d.code = Me.blank().code; Me.save(true); continue; }
        if (r.v.conflict) { // інший пристрій зберіг раніше: лишаємо того, хто більше зіграв
          setBase(r.v.rev); const x = r.v.data; if (x.games + x.hands > Me.d.games + Me.d.hands) { adopt(x); hooks.look && hooks.look(x); return; } continue;
        }
        if (r.v.rev) setBase(r.v.rev); return;
      }
    } finally { busy = false; }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(sync, 1500); };

  async function friends() {
    const r = await rpc('friends_of', auth()); if (!r || !Array.isArray(r.v)) return false;
    let ch = false;
    for (const f of r.v) {
      const c = Me.clean(f.card), F = Me.d.friends; if (!c) continue;
      if (f.mine) { const n = { w: 0, l: 0, at: Date.now(), ...F[c.code], card: c, seen: f.seen, wait: !f.theirs, up: true }; if (JSON.stringify(n) !== JSON.stringify(F[c.code])) { F[c.code] = n; ch = true; } delete Me.d.reqs[c.code]; }
      else if (f.theirs && F[c.code]) rpc('friend', { ...auth(), p_other: c.code, p_on: true });
      else if (f.theirs && !Me.d.reqs[c.code]) { Me.request(c); ch = true; }
    }
    for (const code of Object.keys(Me.d.friends)) if (!r.v.some(f => f.mine && f.card.code === code)) { // є лише на цьому пристрої
      if (Me.d.friends[code].up) { delete Me.d.friends[code]; ch = true; } else rpc('friend', { ...auth(), p_other: code, p_on: true });
    }
    if (ch) { Me.save(true); hooks.changed && hooks.changed(); }
    return true;
  }

  /* ---------- скринька ---------- */
  const wires = new Map();
  function post(code, msg) { // коротке підключення до скриньки адресата
    if (off()) return; let w = wires.get(code);
    if (!w) { w = { q: [], t: 0 }; w.wire = new Net.Wire('u-' + code, () => {}, up => { if (up) { w.q.forEach(m => w.wire.send(m)); w.q = []; } }); wires.set(code, w); }
    if (w.wire.up) w.wire.send(msg); else w.q.push(msg);
    clearTimeout(w.t); w.t = setTimeout(() => { w.wire.close(); wires.delete(code); }, 7000);
  }
  const waits = new Map();
  function ask(code, msg, ms = 4500) { // відповідь або null, якщо адресата нема на звʼязку
    return new Promise(res => { const id = Math.random().toString(36).slice(2); waits.set(id, x => { clearTimeout(t); waits.delete(id); res(x); }); const t = setTimeout(() => { waits.delete(id); res(null); }, ms); post(code, { ...msg, id, from: Me.d.code, card: Me.card(who()) }); });
  }
  let last = 0;
  function hear(m) {
    if (!m || typeof m !== 'object') return;
    if (m.k === 'ok') { const f = waits.get(m.id); if (f) f(Me.clean(m.card) || {}); return; }
    const c = Me.clean(m.card); if (!c || c.code.length !== 6 || c.code !== m.from || c.code === Me.d.code) return;
    if (Date.now() - last < 250) return; last = Date.now();
    post(c.code, { k: 'ok', id: m.id, card: Me.card(who()) });
    const F = Me.d.friends[c.code]; if (F) { F.card = c; F.seen = 0; }
    if (m.k === 'fr' && !F && Me.request(c)) hooks.request && hooks.request(c);
    if (m.k === 'fr' && F && F.wait) { F.wait = false; Me.save(); }
    if (m.k === 'call' && F) hooks.call && hooks.call(c, Net.cleanCode(m.room)); // за стіл можуть кликати лише друзі
  }

  function start(getWho, h) {
    who = getWho; hooks = h; if (off()) return; Me.on(later);
    const open = () => { if (!box && who().name) { box = new Net.Wire('u-' + Me.d.code, hear, () => {}); sync().then(friends); } }; open(); Me.on(open);
    setInterval(() => { if (!document.hidden && who().name) friends(); }, 60000);
  }
  // Додати за кодом: спершу база, а якщо її нема чи людини там нема, питаємо напряму.
  async function add(code, card) {
    const known = Me.d.reqs[code]; let c = known ? known.card : Me.clean(card);
    if (!c) { const r = await rpc('find', { p_code: code }); c = r && r.v ? Me.clean(r.v) : null; }
    const live = ask(code, { k: 'fr' }); if (!c) c = await live;
    if (!c || c.code !== code) return null;
    Me.befriend(c, { wait: !known }); await sync(); await rpc('friend', { ...auth(), p_other: code, p_on: true }); friends(); return c;
  }
  async function remove(code) { Me.unfriend(code); await rpc('friend', { ...auth(), p_other: code, p_on: false }); }
  const invite = (code, room) => ask(code, { k: 'call', room });
  // Перенести акаунт з іншого пристрою. Ключ: КОД-СЕКРЕТ.
  async function restore(key) {
    const m = String(key).trim().toUpperCase().match(/^([A-Z0-9]{6})-([A-Z0-9]{20,40})$/); if (!m) return 'bad';
    const r = await rpc('load', { p_code: m[1], p_secret: m[2] }); if (!r) return state === 'none' ? 'none' : 'net'; if (!r.v) return 'bad';
    Me.load({ ...r.v.data, v: 1, code: m[1], secret: m[2] }); Me.save(true); setBase(r.v.rev);
    if (box) { box.close(); box = null; } hooks.look && hooks.look(r.v.data); hooks.changed && hooks.changed(); box = new Net.Wire('u-' + Me.d.code, hear, () => {}); friends(); return 'ok';
  }
  return { start, add, remove, invite, restore, friends, sync, off, get state() { return state; }, get key() { return Me.d.code + '-' + Me.d.secret; } };
})();
