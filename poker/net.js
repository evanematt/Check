// Онлайн-столи без власного сервера. Карти здає браузер хоста, повідомлення йдуть через Supabase Realtime.
// Канал бачать усі, хто знає код, тому кожному гравцеві його вид столу шифрується окремо (ECDH P-256 + AES-GCM):
// чужих карт із трафіку не дістати, а хід за іншого не зробити. Сам хост технічно може підглянути через консоль.
const Net = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const EC = { name: 'ECDH', namedCurve: 'P-256' };
  const idOf = pub => pub.slice(2, 16);
  const store = { get(k, s = localStorage) { try { return JSON.parse(s.getItem(k)); } catch { return null; } }, set(k, v, s = localStorage) { try { v === null ? s.removeItem(k) : s.setItem(k, JSON.stringify(v)); } catch {} } };

  /* ---------- особистий ключ ---------- */
  let me = null;
  const keys = new Map();
  async function identity(fresh) {
    if (me && !fresh) return me;
    let k = fresh ? null : store.get('river-key', sessionStorage) || store.get('river-key');
    if (!k) {
      const p = await crypto.subtle.generateKey(EC, true, ['deriveKey']);
      k = { jwk: await crypto.subtle.exportKey('jwk', p.privateKey), pub: b64(await crypto.subtle.exportKey('raw', p.publicKey)) };
      store.set('river-key', k, fresh ? sessionStorage : localStorage);
    }
    keys.clear();
    me = { pub: k.pub, id: idOf(k.pub), priv: await crypto.subtle.importKey('jwk', k.jwk, EC, false, ['deriveKey']) };
    return me;
  }
  function shared(pub) {
    if (!keys.has(pub)) keys.set(pub, crypto.subtle.importKey('raw', unb(pub), EC, false, [])
      .then(p => crypto.subtle.deriveKey({ name: 'ECDH', public: p }, me.priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])));
    return keys.get(pub);
  }
  async function seal(pub, o) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return [b64(iv), b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await shared(pub), enc.encode(JSON.stringify(o))))];
  }
  async function unseal(pub, [iv, ct]) {
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb(iv) }, await shared(pub), unb(ct))));
  }

  /* ---------- сокет (протокол Phoenix, рівно те, що треба для broadcast) ---------- */
  class Wire {
    constructor(code, onMsg, onLink) {
      Object.assign(this, { topic: 'realtime:river-' + code, onMsg, onLink, up: false, n: 1, tries: 0, dead: false });
      this.wake = () => { if (document.visibilityState === 'visible' && !this.dead) { if (!this.up) this.open(); else this.beat(); } };
      document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake);
      this.open();
    }
    open() {
      clearTimeout(this.rt); clearInterval(this.hb);
      if (this.ws) { this.ws.onclose = this.ws.onmessage = null; try { this.ws.close(); } catch {} }
      const C = window.RIVER_CONFIG;
      const ws = this.ws = new WebSocket(C.SUPABASE_URL.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + C.SUPABASE_ANON_KEY + '&vsn=1.0.0');
      ws.onopen = () => { this.join = this.raw('phx_join', { config: { broadcast: { self: false, ack: false }, presence: { enabled: false }, private: false } }); this.hb = setInterval(() => this.beat(), 20000); };
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.topic === 'phoenix') { this.wait = 0; return; }
        if (m.topic !== this.topic) return;
        if (m.event === 'phx_reply' && m.ref === this.join) { if (m.payload.status === 'ok') { this.up = true; this.tries = 0; this.onLink(true); } else ws.close(); }
        else if (m.event === 'broadcast' && m.payload && m.payload.event === 'm') this.onMsg(m.payload.payload);
        else if (m.event === 'phx_error' || m.event === 'phx_close') ws.close();
      };
      ws.onclose = () => this.lost();
    }
    lost() {
      clearInterval(this.hb); this.wait = 0;
      if (this.up) { this.up = false; this.onLink(false); }
      if (!this.dead) { clearTimeout(this.rt); this.rt = setTimeout(() => this.open(), Math.min(8000, 500 * 2 ** this.tries++)); }
    }
    beat() { // сокет після сну телефона часто мертвий, хоч і «відкритий»
      if (!this.ws || this.ws.readyState !== 1) return this.open();
      if (this.wait) { this.up = false; this.onLink(false); return this.open(); }
      const w = this.wait = Date.now();
      this.ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(this.n++) }));
      setTimeout(() => { if (this.wait === w && !this.dead) { this.up = false; this.onLink(false); this.open(); } }, 6000);
    }
    raw(event, payload) { const ref = String(this.n++); this.ws.send(JSON.stringify({ topic: this.topic, event, payload, ref, join_ref: event === 'phx_join' ? ref : this.join })); return ref; }
    send(p) { if (this.up && this.ws.readyState === 1) this.raw('broadcast', { type: 'broadcast', event: 'm', payload: p }); }
    close() {
      this.dead = true; clearTimeout(this.rt); clearInterval(this.hb);
      document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake);
      if (this.ws) { this.ws.onclose = this.ws.onmessage = null; const w = this.ws; setTimeout(() => w.close(), 400); }
      this.up = false;
    }
  }

  /* ---------- кімната: той самий обʼєкт для хоста й гостя, бо роль може змінитись ---------- */
  const SILENT = 22; // скільки секунд мовчання хоста терпимо, перш ніж стіл перехопить інший
  class Room {
    constructor(code, who, cb) { Object.assign(this, { code, who, cb, online: true, host: null, term: 0, seq: 0, quiet: 0, pubs: {}, seen: {}, ctr: {}, banned: new Set(), lost: new Set(), last: null, link: false, nap: 0, chain: Promise.resolve(), ticks: 0, asked: {}, gave: {} }); }
    get isHost() { return !!this.table; }
    get id() { return me.id; }
    static async create(code, who, cfg, cb, kind) {
      await identity(); const r = new Room(code, who, cb);
      const g = newGame(kind, cfg); rules(g).addSeat(g, { id: me.id, ...who });
      r.lead(g, 1); r.go(); return r;
    }
    static async join(code, who, cb) { await identity(); const r = new Room(code, who, cb); r.go(); return r; }
    static saved(code) { const s = store.get('river-room'); return s && Date.now() - s.at < 3 * 3600e3 && (!code || s.code === code) ? s : null; }
    static async resume(s, who, cb) {
      await identity();
      const r = new Room(s.code, who, cb);
      if (s.g && s.id === me.id) { r.pubs = s.pubs; r.nap = Date.now(); r.lead(s.g, s.term); } // поки нас не було, стіл міг перейняти інший
      r.go(); return r;
    }
    go() {
      this.wire = new Wire(this.code, m => { this.chain = this.chain.then(() => this.hear(m)).catch(() => {}); }, up => {
        this.link = up; if (up) { this.hi(); if (this.isHost) this.publish(); } else this.nap = Date.now();
        this.cb.link(up);
      });
      this.tickAt = Date.now(); this.iv = setInterval(() => this.tick(), 1000); this.save();
    }
    save() {
      if (this.gone) return;
      store.set('river-room', { code: this.code, at: Date.now(), id: me.id, ...(this.isHost ? { term: this.term, g: this.table.g, pubs: this.pubs } : {}) });
    }
    tick() {
      const now = Date.now(); if (now - this.tickAt > 9000) this.nap = now; this.tickAt = now; this.ticks++;
      if (this.isHost) {
        for (const s of this.table.g.seats) if (!s.bot && s.id !== me.id && !s.away && !s.left) {
          if (now - this.nap < 12000) this.seen[s.id] = Math.max(this.seen[s.id] || 0, now - 4000);
          if (now - (this.seen[s.id] || 0) > 15000) { this.lost.add(s.id); this.table.away(s.id); }
        }
        if (this.ticks % 5 === 0) this.publish();
      } else {
        if (this.ticks % (this.last ? 5 : 2) === 0) this.hi();
        if (this.link) this.quiet++;
        if (!this.last && this.quiet === 9) this.cb.lost();
        if (this.last) {
          if (this.quiet === 9) this.cb.quiet();
          const line = this.last.seats.filter(s => !s.bot && !s.left && s.id !== this.host.id && (!s.away || s.id === me.id)).map(s => s.id), k = line.indexOf(me.id);
          if (k >= 0 && this.quiet > SILENT + k * 10) this.takeover(false);
        }
      }
    }
    hi() { if (!this.isHost) this.wire.send({ k: 'hi', id: me.id, pub: me.pub, name: this.who.name, ava: this.who.ava, card: Me.pics.slim(this.who.card) }); }
    // Малюнок аватара: хто бачить невідомий відбиток, питає, а відповідає хост або власник. Кожен малюнок іде каналом один раз.
    need(cards) {
      const now = Date.now(); for (const c of cards) { const h = c && c.look && c.look.pic; if (!Me.pics.isRef(h) || Me.pics.get(h) || now - (this.asked[h] || 0) < 4000) continue; this.asked[h] = now; this.wire && this.wire.send({ k: 'pq', id: me.id, h }); }
    }
    hearPic(m) {
      if (m.k === 'pq') {
        const own = this.who.card && Me.pics.slim(this.who.card).look.pic, t = Me.pics.isRef(m.h) && (this.isHost || own === m.h) && Me.pics.get(m.h), now = Date.now();
        if (t && now - (this.gave[m.h] || 0) > 1500) { this.gave[m.h] = now; this.wire.send({ k: 'pic', id: me.id, s: t }); } return;
      }
      if (!Me.pics.ok(m.s)) return; const h = '#' + Me.pics.hash(m.s); if (!this.asked[h] || Me.pics.get(h)) return; // беремо лише те, що просили
      Me.pics.put(m.s); this.cb.pic && this.cb.pic();
    }

    /* хост */
    lead(g, term) {
      this.host = { id: me.id, pub: me.pub }; this.term = term; this.pubs[me.id] = me.pub;
      const now = Date.now(); for (const s of g.seats) { this.seen[s.id] = now; if (s.away) this.lost.add(s.id); }
      this.table = new Table(g, { online: true, onChange: () => this.publish() });
      const mine = this.table.seat(me.id); if (mine) mine.away = false;
      this.table.poke(); this.publish();
    }
    publish() { // кілька змін поспіль злипаються в одне повідомлення
      if (this.pt) return;
      this.pt = setTimeout(() => {
        this.pt = 0; if (!this.isHost || this.gone) return;
        this.save(); this.show(this.wrap(me.id)); this.cast();
      }, 30);
    }
    wrap(id) { const v = this.table.view(id); return { ...v, seats: v.seats.map(s => s.card ? { ...s, card: Me.pics.slim(s.card) } : s), code: this.code, hostId: me.id, pubs: this.pubs }; }
    cast(extra) {
      const seq = this.seq = Math.max(this.seq + 1, Date.now()), out = this.table.g.seats.filter(s => !s.bot && s.id !== me.id && this.pubs[s.id]).map(s => [s.id, this.pubs[s.id], { ...this.wrap(s.id), ...extra }]);
      const term = this.term;
      return this.sending = (this.sending || Promise.resolve()).then(async () => {
        const box = {}; for (const [id, pub, v] of out) box[id] = await seal(pub, v);
        this.wire && this.wire.send({ k: 'st', id: me.id, pub: me.pub, term, seq, box });
      }).catch(() => {});
    }
    hostHi(m) {
      if (typeof m.pub !== 'string' || idOf(m.pub) !== m.id || m.pub.length !== 87) return;
      if (m.id === me.id) return this.wire.send({ k: 'dup', id: m.id }); // та сама людина у другій вкладці
      if (this.banned.has(m.id)) return this.wire.send({ k: 'no', id: m.id });
      const s = this.table.seat(m.id), card = Me.clean(m.card);
      this.pubs[m.id] = m.pub; this.seen[m.id] = Date.now();
      if (s && !s.left) { if (JSON.stringify(card) !== JSON.stringify(s.card)) { s.card = card; this.publish(); } if (this.lost.delete(m.id)) this.table.back(m.id); return; }
      if (s) return;
      const p = { id: m.id, name: String(m.name || 'Гравець').slice(0, 14), ava: Math.min(7, Math.max(0, m.ava | 0)), card };
      if (this.table.sit(p)) return;
      const bot = this.table.g.seats.find(x => x.bot); // людина важливіша за бота
      if (this.table.g.seats.some(x => x.left)) return;
      if (bot) { this.table.leave(bot.id); this.table.sit(p); } else this.wire.send({ k: 'full', id: m.id });
    }
    async hostDo(m) {
      const pub = this.pubs[m.id]; if (!pub) return;
      const o = await unseal(pub, m.b);
      if (!(o.n > (this.ctr[m.id] || 0))) return; this.ctr[m.id] = o.n; this.seen[m.id] = Date.now();
      this.run(m.id, o);
    }
    run(id, o) {
      const T = this.table, boss = id === me.id;
      if (o.t === 'act') T.act(id, o.a, o.v, o.mv);
      else if (o.t === 'say') T.say(id, o.s);
      else if (o.t === 'rebuy') T.rebuy(id);
      else if (o.t === 'back') T.back(id);
      else if (o.t === 'bye') T.leave(id);
      else if (!boss) return;
      else if (o.t === 'start') T.start();
      else if (o.t === 'restart') T.restart();
      else if (o.t === 'finish') T.finish();
      else if (o.t === 'game') T.game(o.kind, o.cfg);
      else if (o.t === 'bot') T.addBot(o.level);
      else if (o.t === 'kick') { if (!o.id.startsWith('bot-')) { this.banned.add(o.id); this.wire.send({ k: 'no', id: o.id }); } T.leave(o.id); }
      else if (o.t === 'cfg') { Object.assign(T.g.cfg, o.cfg); if (T.g.phase === 'lobby' && T.g.kind !== 'durak') for (const s of T.g.seats) s.stack = T.g.cfg.stack; T.changed(); }
    }

    /* спільне */
    async hear(m) {
      if (!m || this.gone) return;
      if (m.k === 'st') return this.hearState(m);
      if (m.k === 'pq' || m.k === 'pic') return this.hearPic(m);
      if (this.isHost) { if (m.k === 'hi') this.hostHi(m); else if (m.k === 'do') await this.hostDo(m); return; }
      if (m.id !== me.id) return;
      if (m.k === 'dup' && !this.last) { await identity(true); this.hi(); }
      else if (m.k === 'full' && !this.last) this.cb.full();
      else if (m.k === 'no') this.cb.kicked();
    }
    async hearState(m) {
      if (!m.box || !m.box[me.id] || typeof m.pub !== 'string' || idOf(m.pub) !== m.id) {
        return;
      }
      const same = this.host && m.id === this.host.id;
      if (same ? m.term < this.term || (m.term === this.term && m.seq <= this.seq) : false) return;
      if (this.host && !same) {
        if (m.term < this.term) { if (this.isHost) this.publish(); return; }
        if (m.term === this.term && !(this.isHost && m.id < me.id)) return;
        const known = this.pubs[m.id] === m.pub;
        const mayMove = this.isHost ? Date.now() - this.nap < 60000 : this.quiet > 10 || this.handover;
        if (!known || !mayMove) return;
      }
      const v = await unseal(m.pub, m.box[me.id]);
      if (this.isHost) { this.table.stop(); this.table = null; }
      const moved = this.host && !same;
      this.host = { id: m.id, pub: m.pub }; this.term = m.term; this.seq = m.seq; this.quiet = 0; this.handover = false; this.pubs = v.pubs || this.pubs;
      if (v.bye) { // хост виходить сам: стіл бере перший за списком
        this.last = v; this.handover = true;
        const next = v.seats.find(s => !s.bot && !s.left && !s.away && s.id !== m.id);
        if (next && next.id === me.id) this.takeover(true); else this.quiet = 5;
        return;
      }
      const first = !this.last; this.show(v); if (first || moved) this.save();
      if (moved) this.cb.moved(v);
    }
    takeover(left) {
      const v = this.last, old = this.host.id;
      const g = { ...newGame(v.kind, v.cfg), fool: v.fool, gid: v.gid, ended: v.ended, hand: v.hand, dealerId: v.dealerId, phase: v.phase, seats: v.seats.map(({ n, ...s }) => ({ ...s, cards: [], acted: false, miss: 0 })) };
      if (g.phase === 'play' || g.phase === 'show') { rules(g).voidHand(g); g.phase = 'wait'; }
      const o = g.seats.find(s => s.id === old); if (o) { if (left) g.seats.splice(g.seats.indexOf(o), 1); else o.away = true; }
      this.quiet = 0; this.handover = false; this.lead(g, this.term + 1);
      if (g.phase === 'wait') { this.table.next(); this.table.changed(); }
      this.cb.moved(this.wrap(me.id));
    }
    show(v) { if (this.gone) return; this.last = v; this.need(v.seats.map(s => s.card)); this.cb.view(v, this); }
    async do(t, a = {}) {
      if (this.isHost) return this.run(me.id, { t, ...a });
      if (!this.host) return;
      this.wire.send({ k: 'do', id: me.id, b: await seal(this.host.pub, { t, ...a, n: Date.now() }) });
    }
    async leave() {
      if (this.gone) return; store.set('river-room', null); clearInterval(this.iv);
      if (this.isHost) { clearTimeout(this.pt); this.table.stop(); this.gone = true; await this.cast({ bye: true }); }
      else { await this.do('bye'); this.gone = true; }
      this.wire.close();
    }
  }

  /* ---------- гра з ботами: той самий інтерфейс, але без мережі ---------- */
  class Solo {
    constructor(g, cb) { this.id = 'me'; this.online = false; this.isHost = true; this.cb = cb; this.table = new Table(g, { onChange: () => this.push() }); }
    static create(who, cfg, bots, level, cb, kind) {
      const g = newGame(kind, cfg); rules(g).addSeat(g, { id: 'me', ...who });
      const r = new Solo(g, cb); for (let i = 0; i < bots; i++) r.table.addBot(level === 3 ? i % 3 : level);
      r.table.start(); return r;
    }
    static saved() { return store.get('river-solo'); }
    static resume(g, who, cb) { const r = new Solo(g, cb), s = r.table.seat('me'); Object.assign(s, who); r.table.changed(); return r; }
    push() {
      if (this.gone) return;
      const g = this.table.g; store.set('river-solo', g.phase === 'over' ? null : g);
      this.last = { ...this.table.view('me'), hostId: 'me' }; this.cb.view(this.last, this);
    }
    do(t, a = {}) { const T = this.table; ({ act: () => T.act('me', a.a, a.v, a.mv), say: () => T.say('me', a.s), rebuy: () => T.rebuy('me'), restart: () => T.restart() }[t] || (() => {}))(); }
    leave() { this.gone = true; this.table.stop(); }
  }

  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), n => ABC[n % ABC.length]).join('');
  const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  return { Room, Solo, Wire, newCode, cleanCode, store };
})();
