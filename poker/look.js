// Вигляд акаунта: візитка (малюнок, кольори, шрифт, наліпки), марки, крейдяні малюнки зі спрайта doodles.webp.
const Look = (() => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const dd = (i, cls = '', st = '') => `<i class="dd ${cls}" style="background-position:${(i % 8) / 7 * 100}% ${(i / 8 | 0) / 3 * 100}%;${st}"></i>`;

  const PAL = [ // тло, друга, третя, чорнило
    ['#f53d22', '#1c1a16', '#ffd9c7', '#1c1a16'], ['#ffa3c4', '#e8175f', '#fff1f4', '#4a0614'], ['#12482f', '#f06a2a', '#eaf3dc', '#f4f0dd'], ['#a9d6f5', '#1f6bd1', '#ff5a36', '#0b2540'], ['#fdf9ec', '#ff6a2e', '#6fc3ff', '#1c1a16'],
    ['#1a1916', '#ff6a2e', '#f7e43c', '#ffffff'], ['#1f6fff', '#ffce1f', '#ffffff', '#ffffff'], ['#ffce1f', '#ff5a12', '#1c1a16', '#1c1a16'], ['#12b5a5', '#07403d', '#ffe9c2', '#04201e'], ['#7a1238', '#ff7a95', '#ffd21f', '#ffe6eb'],
  ];
  const PNAME = ['Масть', 'Скатертина', 'Трикутники', 'Хвилі', 'Галька', 'Серпантин', 'Промені', 'Очка', 'Шахівниця', 'Канат'];
  const FNAME = ['Рівна', 'Важка', 'Блочна', 'Від руки', 'Піксель', 'Книжна'];
  const h = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const EY = (x, y) => `<circle cx="${x - 5}" cy="${y}" r="3.6" fill="#fff"/><circle cx="${x + 5}" cy="${y}" r="3.6" fill="#fff"/><circle cx="${x - 4.4}" cy="${y + .4}" r="1.8" fill="#1c1a16"/><circle cx="${x + 5.6}" cy="${y + .4}" r="1.8" fill="#1c1a16"/><path d="M${x - 3} ${y + 6}q3 2.6 6 0" stroke="#1c1a16" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
  const PAT = [ // усе в полотні 160×100, ліворуч угорі лишається місце для імені
    (b, c) => `<g transform="translate(74 8) rotate(12 50 50) scale(1.15)" fill="${b}"><path d="M50 6C44 24 12 38 12 62c0 14 10 22 21 22 6 0 11-3 14-7-1 9-4 14-10 18h26c-6-4-9-9-10-18 3 4 8 7 14 7 11 0 21-8 21-22C88 38 56 24 50 6z"/></g><g transform="translate(124 -12) rotate(20) scale(.42)" fill="${c}"><path d="M50 92C22 68 8 52 8 33 8 19 18 10 30 10c9 0 16 5 20 13 4-8 11-13 20-13 12 0 22 9 22 23 0 19-14 35-42 59z"/></g>`,
    (b, c) => `<g fill="${b}" fill-opacity=".45">${Array.from({ length: 10 }, (_, i) => `<path d="M${i * 16} 0h8v100h-8z"/>`).join('')}${Array.from({ length: 7 }, (_, i) => `<path d="M0 ${i * 16}h160v8H0z"/>`).join('')}</g><ellipse cx="66" cy="40" rx="62" ry="30" fill="${c}" opacity=".0"/>`,
    (b, c, a) => Array.from({ length: 40 }, (_, i) => { const x = i % 8 * 20, y = (i / 8 | 0) * 20, k = h(i, 3), q = h(i, 7); return x + y > 60 ? `<path d="${q < .5 ? `M${x} ${y}h20v20z` : `M${x} ${y + 20}V${y}h20z`}" fill="${k < .55 ? b : k < .8 ? c : a}"/>` : ''; }).join(''),
    (b, c) => Array.from({ length: 9 }, (_, i) => `<path d="M-10 ${58 + i * 7}q20 -14 40 0t40 0 40 0 40 0 40 0" fill="none" stroke="${i % 3 === 1 ? c : b}" stroke-width="3.4"/>`).join(''),
    (b, c) => Array.from({ length: 42 }, (_, i) => { const x = i % 7 * 17 + 52, y = (i / 7 | 0) * 18 + 6; return x + y * 1.2 > 88 ? `<ellipse cx="${x + h(i) * 4}" cy="${y + h(i, 2) * 4}" rx="6.5" ry="8" fill="${[b, c, b, c, b][Math.floor(h(i, 5) * 5)]}" transform="rotate(${h(i, 9) * 40 - 20} ${x} ${y})"/>` : ''; }).join(''),
    (b, c) => Array.from({ length: 34 }, (_, i) => `<path d="M0 0q5 -7 10 0t8 -2" transform="translate(${h(i, 1) * 165 - 5} ${h(i, 2) * 105}) rotate(${h(i, 3) * 360})" fill="none" stroke="${i % 2 ? b : c}" stroke-width="2.6" stroke-linecap="round"/>`).join(''),
    (b, c) => `<g transform="translate(160 104)">${Array.from({ length: 18 }, (_, i) => i % 2 ? '' : `<path d="M0 0L-200 -16L-200 16z" transform="rotate(${i * 5.8})" fill="${i % 4 ? c : b}"/>`).join('')}<circle r="30" fill="${b}"/></g>`,
    (b, c) => `<path d="M8 100l3-13-8-7 10-4-1-11 9 6 6-10 6 10 9-6-1 11 10 4-8 7 3 13z" fill="#b6ff2e"/>${EY(27, 84)}<path d="M56 100V82a19 19 0 0 1 38 0v18z" fill="${c}"/>${EY(75, 80)}<path d="M104 100V88a22 22 0 0 1 44 0v12z" fill="${b}"/>${EY(126, 74)}`,
    (b, c) => `<g transform="translate(108 50) rotate(45)">${Array.from({ length: 64 }, (_, i) => { const x = i % 8, y = i / 8 | 0; return (x + y) % 2 ? `<path d="M${x * 15 - 60} ${y * 15 - 60}h15v15h-15z" fill="${x > 4 && y < 4 ? c : b}"/>` : ''; }).join('')}</g>`,
    (b, c) => `<path d="M-6 88C40 96 60 50 92 42s44 30 20 38-30-34 2-56 40-14 60-20" fill="none" stroke="${b}" stroke-width="15" stroke-linecap="round"/><path d="M-6 88C40 96 60 50 92 42s44 30 20 38-30-34 2-56 40-14 60-20" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/>`,
  ];
  const pattern = (p, c) => { const [a, b, t] = PAL[c]; return `<svg class="pt" viewBox="0 0 160 100" width="160" height="100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${PAT[p](b, t, a)}</svg>`; };

  const chipOf = id => Me.CHIPS.find(c => c.id === id);
  function cardHtml(c, cls = '') {
    const l = c.look, P = PAL[l.c], n = [...c.name].length, ch = l.chip && chipOf(l.chip);
    return `<div class="vc f${l.f} ${cls}" style="--a:${P[0]};--b:${P[1]};--c:${P[2]};--k:${P[3]};--n:${Math.max(4.5, n)}">${pattern(l.p, l.c)}
      <b class="vn"><span>${esc(c.name)}</span></b><span class="vs">${stampAva(c.ava, l.c, l.pic)}</span>
      <span class="vl">${esc(l.line || Me.rank(c.elo))}</span><span class="ve">${c.elo}</span>${ch ? dd(ch.i, 'vch') : ''}
      <span class="vst">${l.st.map(([i, x, y, r, s], k) => dd(i, 'stk', `left:${x}%;top:${y}%;--r:${r}deg;--s:${s / 100};`).replace('<i ', `<i data-k="${k}" `)).join('')}</span><span class="shine"></span></div>`;
  }

  /* ---------- марки ---------- */
  const SCOL = [['#4c4a42', '#a9b5ac'], ['#ffd9e2', '#ff5a78'], ['#fff1b8', '#27c6ff'], ['#0f4a3a', '#b6ff2e'], ['#1f6fff', '#d6ff1f'], ['#ffe9c2', '#ff2e58'], ['#27c6ff', '#ffffff'], ['#fdf9ec', '#22d368'], ['#0b2c33', '#ff5a1f'], ['#e3123c', '#ffc51f']];
  // марка за день: малюнок найкращої комбінації, якою того дня забрано банк
  function stamp(cat, txt = '', cls = '', st = '') {
    const [a, b] = SCOL[Math.max(0, cat)];
    return `<span class="stamp ${cls}" style="--sa:${a};--sb:${b};${st}"><span><u></u>${dd(Math.max(0, cat))}${txt ? `<small>${esc(txt)}</small>` : ''}</span></span>`;
  }
  const face = (ava, pic) => pic && Doodle.html(pic) || Art.avatar(ava);
  const stampAva = (ava, c, pic) => `<span class="stamp face" style="--sa:${PAL[c][2]};--sb:${PAL[c][1]}"><span>${face(ava, pic)}</span></span>`;

  /* ---------- боти теж мають візитки ---------- */
  const BL = [[9, 5, 1, 'Мʼяв або пас'], [1, 0, 0, 'Хвіст трубою'], [7, 4, 2, 'Мед і рейзи'], [6, 3, 5, 'Бачу тебе наскрізь'], [8, 8, 4, 'біп. кол. біп.'], [4, 2, 3, 'Ква, підвищую'], [3, 6, 3, 'Стрибаю в банк'], [5, 5, 4, 'Не з цієї планети']];
  const botCard = (ava, level, name) => { const [p, c, f, line] = BL[ava]; return Me.clean({ code: '', name: name || BOTS[ava], ava, elo: Me.BOT_ELO[level] || 1100, look: { p, c, f, line, chip: '', st: [[10 + ava, 62, 78, (ava * 37) % 40 - 20, 80]] } }); };
  const cardOf = s => s.bot ? botCard(s.ava, s.level, s.name) : { ...(Me.clean(s.card) || Me.clean({ elo: Me.START, look: { p: s.ava, c: s.ava } })), name: s.name, ava: s.ava };

  return { esc, dd, PAL, PNAME, FNAME, pattern, cardHtml, stamp, stampAva, face, chipOf, botCard, cardOf, h };
})();
