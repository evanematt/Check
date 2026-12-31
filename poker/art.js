// Графіка гри. Персонажі, фішки, карти: крейдяні спрайти з tools/drawn.cjs. Іконки: SVG з явними width і height.
const Art = (() => {
  // Клітинка спрайта drawn.webp: 8 персонажів, далі 9 номіналів фішок (8 колонок, 3 рядки)
  const at = i => `background-position:${i % 8 / 7 * 100}% ${(i / 8 | 0) / 2 * 100}%`;
  const NAMES = ['Кіт у шапці', 'Лис', 'Ведмідь', 'Пугач', 'Робот', 'Жаба', 'Заєць', 'Космічний гість'];
  const avatar = i => `<i class="ava" style="${at(i)}"></i>`;

  /* ---------- масті, карти ---------- */
  const SN = ['піка', 'чирва', 'бубна', 'трефа'], RK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const mk = i => `--m:${(i / 16 * 100).toFixed(2)}%`; // marks.webp: 13 рангів і 4 масті, рядок (колір) обирає --r у style.css
  const card = (c, cls = '') => `<div class="card s${c & 3} ${cls}" data-c="${c}" role="img" aria-label="${RK[c >> 2]} ${SN[c & 3]}"><b style="${mk(c >> 2)}"></b><i class="su sm" style="${mk(13 + (c & 3))}"></i><i class="su bg" style="${mk(13 + (c & 3))}"></i></div>`;
  const back = (cls = '') => `<div class="card back ${cls}" role="img" aria-label="Закрита карта"></div>`;

  /* ---------- фішки ---------- */
  const DEN = [[10000, '#e8374f', '10K'], [5000, '#ff5a12', '5K'], [1000, '#fdb913', '1K'], [500, '#1c9a57', '500'], [100, '#33363f', '100'], [50, '#0fa39a', '50'], [10, '#2f6bff', '10'], [5, '#f0788e', '5'], [1, '#8a90a0', '1']];
  const chip = (d, k = 0) => `<i class="chip" style="${at(8 + DEN.indexOf(d))};--k:${k}"></i>`;
  const pile = (sum, max = 3) => { // купка з найбільших номіналів
    const r = []; for (const d of DEN) while (sum >= d[0] && r.length < max) { r.push(d); sum -= d[0]; }
    return `<span class="pile">${r.reverse().map(chip).join('')}</span>`;
  };

  /* ---------- іконки ---------- */
  const P = {
    back: '<path d="M15 5l-7 7 7 7"/>', undo: '<path d="M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2" transform="translate(0 -2)"/>', bin: '<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/>', send: '<path d="M12 19V5M5.5 12L12 5l6.5 7"/>', menu: '<path d="M4 7h16M4 12h16M4 17h10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    share: '<path d="M12 15V4m0 0L8 8m4-4l4 4M5 12v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
    on: '<path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 010 6M19 6.500a8 8 0 010 11"/>', off: '<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4m0-4l-4 4"/>',
    fold: '<rect x="4" y="6" width="9" height="13" rx="2" transform="rotate(-10 8 12)"/><path d="M14 6l4 .6a2 2 0 011.7 2.300l-1.3 8.400a2 2 0 01-2.3 1.700l-1-.2M7 10l3.5 5M10.5 10L7 15"/>',
    check: '<path d="M5 12.500l4.5 4.500L19 7.5"/>', call: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>', raise: '<path d="M12 11V3m0 0L9 6m3-3l3 3"/><path d="M6 11.500c-1 .5-1.5 1-1.5 1.7 0 1.5 3.4 2.8 7.5 2.800s7.5-1.3 7.5-2.800c0-.7-.5-1.2-1.5-1.700M4.5 13.500v4c0 1.5 3.4 2.8 7.5 2.800s7.5-1.3 7.5-2.800v-4"/>',
    take: '<path d="M4 13v4a3 3 0 003 3h10a3 3 0 003-3v-4M12 4v11m0 0l-4-4m4 4l4-4"/>', hit: '<rect x="4" y="8" width="9" height="12" rx="2" transform="rotate(-8 8 14)"/><path d="M13 5l5-1a2 2 0 012.300 1.600l1.5 7.900a2 2 0 01-1.600 2.300l-3.200.6"/>', next: '<path d="M4 17c0-6 4-9 9-9h6m0 0l-4-4m4 4l-4 4"/>',
    say: '<path d="M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-5 4v-4H5a2 2 0 01-2-2V7a2 2 0 012-2z"/>', bot: '<rect x="5" y="8" width="14" height="11" rx="4"/><path d="M12 8V4M9.5 13v1M14.5 13v1"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3.5 3.5 0 010 6.500M18 14.500c2 .8 3 2.7 3 5.5"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8m-3 3l3 3"/>', pen: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>',
  };
  const icon = n => `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

  return { avatar, NAMES, card, back, chip, DEN, pile, icon, RK };
})();
