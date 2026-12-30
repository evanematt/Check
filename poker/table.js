// Ведучий столу: крутить рушій у часі (паузи, боти, таймер ходу). Працює і для гри з ботами, і в хоста онлайн-столу.
const BOTS = ['Мурчик', 'Рудя', 'Потап', 'Пугач', 'Гвинтик', 'Кваша', 'Вухань', 'Зорик'];

class Table {
  constructor(g, { online = false, onChange } = {}) {
    this.g = g; this.online = online; this.onChange = onChange || (() => {});
    this.mv = Date.now(); /* щоб після перезапуску ведучого номери ходів не повторились */ this.key = ''; this.deadline = 0; this.says = []; this.sayN = Date.now(); this.t = 0;
  }
  view(id) {
    const v = Engine.view(this.g, id), now = Date.now();
    return { ...v, mv: this.mv, left: this.deadline ? Math.max(0, this.deadline - now) : 0, says: this.says.filter(s => now - s.at < 4000).map(({ id, t, n }) => ({ id, t, n })) };
  }
  changed() { this.poke(); this.onChange(); }
  idx(id) { return this.g.seats.findIndex(s => s.id === id); }
  seat(id) { return this.g.seats[this.idx(id)]; }

  poke() { // запланувати наступну автоматичну дію
    clearTimeout(this.t);
    const g = this.g, solo = !this.online, me = solo && g.seats.find(s => !s.bot);
    const fast = me && (!me.in || me.folded) ? .4 : 1;
    const later = (ms, f) => { this.t = setTimeout(() => { f(); this.changed(); }, ms); };
    if (g.phase === 'play' && g.pend) {
      this.deadline = 0;
      return later((g.open ? 1500 : 850) * (g.open ? 1 : fast), () => Engine.step(g));
    }
    if (g.phase === 'play') {
      const i = g.turn, s = g.seats[i], k = g.hand + ':' + this.mv;
      if (s.bot) {
        this.deadline = 0;
        return later((650 + Math.random() * 1100) * fast, () => this.apply(i, ...Engine.botMove(g, i)));
      }
      if (solo) { this.deadline = 0; return; }
      if (k !== this.key) { this.key = k; this.deadline = Date.now() + g.cfg.time * 1000; }
      const idle = () => { if (!s.away && ++s.miss >= 2) s.away = true; this.apply(i, Engine.legal(g, i).check ? 'check' : 'fold'); };
      return later(s.away || s.left ? 700 : Math.max(0, this.deadline - Date.now()) + 400, idle);
    }
    this.deadline = 0;
    if (g.phase === 'show') {
      if (me && me.stack === 0) return; // у грі з ботами чекаємо, чи людина докупиться
      return later(g.result.show ? 5500 : 2600 * fast, () => this.next());
    }
  }
  apply(i, type, amt) { const ok = Engine.act(this.g, i, type, amt); if (ok) this.mv++; return ok; }
  next() { this.mv++; Engine.startHand(this.g); }

  /* дії людей */
  act(id, type, amt, mv) {
    if (mv !== undefined && mv !== this.mv) return; // хід, який уже запізнився
    const i = this.idx(id); if (i < 0) return;
    if (this.apply(i, type, amt)) { this.g.seats[i].miss = 0; this.changed(); }
  }
  start() {
    if (this.g.phase === 'play' || this.g.phase === 'show') return;
    this.next(); this.changed();
  }
  restart() { // нова гра тим самим складом
    const g = this.g;
    g.seats = g.seats.filter(s => !s.left);
    for (const s of g.seats) Object.assign(s, { stack: g.cfg.stack, buys: 1, total: 0, bet: 0, in: false, cards: [] });
    g.gid = Engine.gid(); g.ended = false; g.hand = 0; g.dealerId = null; this.next(); this.changed();
  }
  finish() { // хост закриває партію достроково, місця рахуються за фішками
    const g = this.g; if (g.phase === 'lobby' || g.phase === 'over') return;
    if (g.phase === 'play') Engine.voidHand(g);
    g.phase = 'over'; g.ended = true; this.mv++; this.changed();
  }
  rebuy(id) {
    const s = this.seat(id), g = this.g;
    if (!s || g.ended || s.stack > 0 || (s.in && g.phase === 'play')) return;
    s.stack = g.cfg.stack; s.buys++;
    if (g.phase === 'over' || g.phase === 'wait' || (!this.online && g.phase === 'show')) this.next();
    this.changed();
  }
  say(id, t) {
    t = String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); if (!this.seat(id) || !t) return;
    this.says = this.says.filter(s => s.id !== id && Date.now() - s.at < 4000);
    this.says.push({ id, t, n: ++this.sayN, at: Date.now() }); this.onChange();
  }
  addBot(level) {
    const used = this.g.seats.map(s => s.ava), free = BOTS.map((_, i) => i).filter(i => !used.includes(i));
    const pool = free.length ? free : BOTS.map((_, i) => i), ava = pool[Math.floor(Math.random() * pool.length)];
    const s = Engine.addSeat(this.g, { id: 'bot-' + Math.random().toString(36).slice(2, 10), name: BOTS[ava], ava, bot: true, level });
    if (s) this.changed(); return s;
  }
  sit(p) {
    const s = Engine.addSeat(this.g, p);
    if (s) { s.miss = 0; if (this.g.phase === 'wait' || (this.g.phase === 'over' && !this.g.ended)) this.next(); this.changed(); }
    return s;
  }
  back(id) {
    const s = this.seat(id); if (!s || !s.away) return;
    s.away = false; s.miss = 0; if (this.g.phase === 'wait') this.next(); this.changed();
  }
  away(id) { const s = this.seat(id); if (s && !s.away) { s.away = true; this.changed(); } }
  leave(id) {
    const g = this.g, i = this.idx(id); if (i < 0) return;
    if (g.phase !== 'play' && g.phase !== 'show') g.seats.splice(i, 1);
    else {
      g.seats[i].left = true;
      if (g.turn === i) this.apply(i, 'fold');
    }
    this.changed();
  }
  stop() { clearTimeout(this.t); this.t = 0; }
}
