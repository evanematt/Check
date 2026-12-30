// Уся графіка гри: аватари, карти, фішки, іконки. Лише SVG, без картинок. Скрізь явні width і height, інакше на айфоні розтягується.
const Art = (() => {
  /* ---------- аватари «з пластиліну» ---------- */
  const G = { // світло, основа, тінь
    cat: ['#a7a1c9', '#746d96', '#423c5f'], cat2: ['#fff', '#e9e4f5', '#b5adcf'], red: ['#ff8a7f', '#e5484d', '#8f1d2c'], blue: ['#7ea2ff', '#3158ea', '#152a94'],
    fox: ['#ffb066', '#f47a1f', '#a84205'], cream: ['#fff', '#fbeedd', '#cfae8b'], green: ['#8ff0b0', '#2fb56a', '#0e6136'],
    bear: ['#b98560', '#80502f', '#432311'], bear2: ['#eccaa6', '#cf9e74', '#96653e'], owl: ['#e9c9a0', '#b98552', '#6d4421'], owl2: ['#fff4dd', '#f1d9ae', '#c49b60'],
    metal: ['#fff', '#c6cedb', '#77829a'], dark: ['#4a5070', '#191c2e', '#05060c'], frog: ['#b6f27c', '#63c23c', '#24701b'], frog2: ['#f3ffd9', '#d3f0a2', '#8dbb58'],
    white: ['#fff', '#f1eef6', '#b7b0c9'], pink: ['#ffd1dd', '#ff9db8', '#c95f80'], yellow: ['#fff08f', '#ffce1f', '#c48300'], alien: ['#c9b1ff', '#8c5cf5', '#4a22ac'], teal: ['#9cf3ea', '#22b8ad', '#0a6c69'],
  };
  const BG = [['#ffd05a', '#f5a70a'], ['#6c86ff', '#2c47e0'], ['#ff7a3d', '#e63f00'], ['#a06bff', '#6a2be8'], ['#33d6c5', '#0c9c90'], ['#ff96c0', '#ea4f8f'], ['#8dd2ff', '#3a9ff0'], ['#3a3470', '#151130']];
  const f = n => `fill="url(#a-${n})"`;
  const eye = (x, y, r = 9, p = 5.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x}" cy="${y + .6}" r="${p}" fill="#17131f"/><circle cx="${x - p * .35}" cy="${y - p * .4}" r="${p * .34}" fill="#fff"/>`;
  const body = (c, neck = '') => `<path d="M12 104c0-19 16-29 38-29s38 10 38 29z" ${f(c)}/>${neck}`;
  const FACE = [
    // кіт у шапці
    () => body('blue', '<path d="M34 77q16 13 32 0l4 6q-20 16-40 0z" fill="#1c3bb8"/>') + `<path d="M23 42 20 18q0-4 4-2l19 12zM77 42l3-24q0-4-4-2L57 28z" ${f('cat')}/><rect x="19" y="27" width="62" height="54" rx="27" ${f('cat')}/>
      <path d="M20 45q0-25 30-25t30 25q-30-9-60 0z" ${f('red')}/><path d="M18 46q32-13 64 0v-4q0-6-5-7-27-8-54 0-5 1-5 7z" fill="#c22f3c"/><circle cx="50" cy="17" r="7" ${f('cat2')}/>
      ${eye(37, 56)}${eye(63, 56)}<ellipse cx="50" cy="70" rx="12" ry="8" ${f('cat2')}/><path d="M46.5 65.500h7L50 69.500z" fill="#ff8fa6"/><path d="M50 69v3m0 0q-3 3-6 1m6-1q3 3 6 1" stroke="#5a5276" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
    // лис у шарфі
    () => body('dark') + `<path d="M20 48 16 14q0-5 5-2l23 17zM80 48l4-34q0-5-5-2L56 29z" ${f('fox')}/><path d="M23 38 21 21l12 9zM77 38l2-17-12 9z" fill="#5c2208"/>
      <path d="M50 24c22 0 33 13 33 27 0 13-18 31-33 31S17 64 17 51c0-14 11-27 33-27z" ${f('fox')}/><path d="M17.5 53c10-4 23 3 32.5 20 9.5-17 22.5-24 32.5-20C80 66 64 82 50 82S20 66 17.5 53z" ${f('cream')}/>
      ${eye(36, 50, 8, 5.2)}${eye(64, 50, 8, 5.2)}<ellipse cx="50" cy="71" rx="6" ry="4.5" fill="#1d1420"/><ellipse cx="48.5" cy="69.5" rx="1.8" ry="1" fill="#fff" opacity=".7"/>
      <path d="M24 79q26 16 52 0 5 4 3 10-29 13-58 0-2-6 3-10z" ${f('green')}/><path d="M62 88l12-2 3 17H64z" ${f('green')}/>`,
    // ведмідь в окулярах
    () => body('cream', '<path d="M31 78h38v10q-19 7-38 0z" fill="#e6cfae"/>') + `<circle cx="25" cy="30" r="12" ${f('bear')}/><circle cx="75" cy="30" r="12" ${f('bear')}/><circle cx="25" cy="31" r="6" ${f('bear2')}/><circle cx="75" cy="31" r="6" ${f('bear2')}/>
      <rect x="17" y="22" width="66" height="60" rx="30" ${f('bear')}/><ellipse cx="50" cy="67" rx="17" ry="13" ${f('bear2')}/><ellipse cx="50" cy="61" rx="7" ry="5" fill="#22130c"/><ellipse cx="48" cy="59.5" rx="2.2" ry="1.2" fill="#fff" opacity=".6"/><path d="M50 66v4q-4 5-9 2m9-2q4 5 9 2" stroke="#54301a" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="35" cy="47" r="12" ${f('teal')}/><circle cx="65" cy="47" r="12" ${f('teal')}/><path d="M27 45q3-6 9-7M57 45q3-6 9-7" stroke="#fff" stroke-width="2.5" opacity=".7" fill="none" stroke-linecap="round"/><g fill="none" stroke="#ffd23c" stroke-width="3"><circle cx="35" cy="47" r="12"/><circle cx="65" cy="47" r="12"/><path d="M47 46q3-3 6 0"/></g>`,
    // пугач
    () => `<path d="M14 104c-2-34 8-52 36-52s38 18 36 52z" ${f('owl')}/><path d="M32 104c0-16 6-26 18-26s18 10 18 26z" ${f('owl2')}/><path d="M18 34 16 12l20 12zM82 34l2-22-20 12z" ${f('owl')}/><rect x="16" y="18" width="68" height="60" rx="30" ${f('owl')}/>
      <circle cx="34" cy="46" r="18" ${f('owl2')}/><circle cx="66" cy="46" r="18" ${f('owl2')}/><circle cx="34" cy="46" r="12" ${f('yellow')}/><circle cx="66" cy="46" r="12" ${f('yellow')}/>${[34, 66].map(x => `<circle cx="${x}" cy="46" r="7" fill="#17131f"/><circle cx="${x - 2.5}" cy="43" r="2.3" fill="#fff"/>`).join('')}
      <path d="M44 54h12l-6 12z" fill="#ff8a1f"/><path d="M50 84 34 76v16zM50 84l16-8v16z" ${f('red')}/><circle cx="50" cy="84" r="4" fill="#a62433"/>`,
    // робот
    () => body('metal', '<rect x="40" y="70" width="20" height="12" rx="3" fill="#5c667d"/><circle cx="50" cy="94" r="5" fill="#ff5d4d"/>') + `<path d="M50 22V11" stroke="#77829a" stroke-width="4"/><circle cx="50" cy="9" r="6" ${f('red')}/><rect x="10" y="40" width="10" height="20" rx="5" ${f('yellow')}/><rect x="80" y="40" width="10" height="20" rx="5" ${f('yellow')}/>
      <rect x="16" y="20" width="68" height="56" rx="22" ${f('metal')}/><rect x="23" y="31" width="54" height="33" rx="15" ${f('dark')}/><path d="M35 41v8M65 41v8" stroke="#5ff3ff" stroke-width="7" stroke-linecap="round"/><path d="M43 56q7 5 14 0" stroke="#5ff3ff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M29 40q3-6 10-6" stroke="#fff" stroke-width="2.5" opacity=".45" fill="none" stroke-linecap="round"/>`,
    // жаба
    () => body('yellow') + `<circle cx="29" cy="31" r="15" ${f('frog')}/><circle cx="71" cy="31" r="15" ${f('frog')}/><path d="M50 30c26 0 37 13 37 28S71 83 50 83 13 73 13 58s11-28 37-28z" ${f('frog')}/><path d="M19 66q31 14 62 0-7 16-31 16T19 66z" ${f('frog2')}/><path d="M22 62q28 13 56 0" stroke="#1d5a16" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <circle cx="46" cy="50" r="1.5" fill="#1d5a16"/><circle cx="54" cy="50" r="1.5" fill="#1d5a16"/><path d="M14 25h72l-3 11q-3 9-14 9-11 0-14-9l-2-4h-6l-2 4q-3 9-14 9-11 0-14-9z" fill="#15121e"/><path d="M21 29h10l-6 9zM60 29h10l-6 9z" fill="#fff" opacity=".28"/>`,
    // заєць у кепці
    () => body('red') + `<path d="M30 40C20 26 19 4 28 2s14 18 14 34zM70 40c10-14 11-36 2-38S58 20 58 36z" ${f('white')}/><path d="M31 32c-5-11-5-24-2-25s7 13 8 24zM69 32c5-11 5-24 2-25s-7 13-8 24z" ${f('pink')}/><rect x="19" y="27" width="62" height="55" rx="27" ${f('white')}/>
      <path d="M22 44q4-19 28-19t28 19q-28-8-56 0z" ${f('yellow')}/><path d="M22 44q28-10 56 0 12 1 13 5-16 1-28-2-20-4-41-3z" fill="#d89a00"/>${eye(37, 57, 8, 5.4)}${eye(63, 57, 8, 5.4)}<circle cx="27" cy="67" r="5" fill="#ffb3c6" opacity=".8"/><circle cx="73" cy="67" r="5" fill="#ffb3c6" opacity=".8"/>
      <path d="M46.5 65h7L50 69z" fill="#ff7d9c"/><rect x="46" y="71" width="8" height="7" rx="2" fill="#fff" stroke="#cfc8de" stroke-width="1"/><path d="M50 71v7" stroke="#cfc8de"/>`,
    // космічний гість
    () => `<g fill="#fff"><circle cx="16" cy="28" r="1.5"/><circle cx="84" cy="20" r="2"/><circle cx="88" cy="52" r="1.2"/><circle cx="24" cy="12" r="1.2"/><circle cx="66" cy="8" r="1.2"/></g>` + body('white', '<rect x="28" y="76" width="44" height="9" rx="4.5" fill="#ff7a2d"/><circle cx="66" cy="95" r="4" fill="#3158ea"/>') + `<circle cx="50" cy="47" r="36" ${f('white')}/><circle cx="50" cy="48" r="29" ${f('dark')}/>
      <path d="M50 25c17 0 24 11 24 22S62 73 50 73 26 58 26 47s7-22 24-22z" ${f('alien')}/><path d="M31 46q10-3 14 9-12 3-14-9zM69 46q-10-3-14 9 12 3 14-9z" fill="#120c22"/><circle cx="36" cy="49" r="1.8" fill="#fff"/><circle cx="60" cy="51" r="1.8" fill="#fff"/><path d="M45 64q5 3 10 0" stroke="#3a1890" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M27 38q5-13 17-16" stroke="#fff" stroke-width="4" opacity=".6" fill="none" stroke-linecap="round"/>`,
  ];
  const NAMES = ['Кіт у шапці', 'Лис', 'Ведмідь', 'Пугач', 'Робот', 'Жаба', 'Заєць', 'Космічний гість'];
  const avatar = i => `<svg class="ava" viewBox="0 0 100 100" width="100" height="100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="url(#a-bg${i})"/><g clip-path="url(#a-clip)">${(FACE[i] || FACE[0])()}</g></svg>`;

  /* ---------- масті, карти ---------- */
  const SUIT = [
    'M50 6C44 24 12 38 12 62c0 14 10 22 21 22 6 0 11-3 14-7-1 9-4 14-10 18h26c-6-4-9-9-10-18 3 4 8 7 14 7 11 0 21-8 21-22C88 38 56 24 50 6z',
    'M50 92C22 68 8 52 8 33 8 19 18 10 30 10c9 0 16 5 20 13 4-8 11-13 20-13 12 0 22 9 22 23 0 19-14 35-42 59z',
    'M50 4c9 17 21 32 36 46-15 14-27 29-36 46-9-17-21-32-36-46C29 36 41 21 50 4z',
    'M50 6c12 0 21 9 21 20 0 6-3 11-6 14 4-2 7-2 9-2 11 0 20 9 20 20s-9 20-20 20c-8 0-15-4-19-10 0 12 3 20 11 27H34c8-7 11-15 11-27-4 6-11 10-19 10C15 78 6 69 6 58s9-20 20-20c2 0 5 0 9 2-3-3-6-8-6-14C29 15 38 6 50 6z',
  ];
  const SN = ['піка', 'чирва', 'бубна', 'трефа'], RK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const suit = (s, c = '') => `<svg class="su ${c}" viewBox="0 0 100 100" width="20" height="20" aria-hidden="true"><path d="${SUIT[s]}"/><path class="fold" d="${SUIT[s]}" clip-path="url(#a-half)"/></svg>`;
  const card = (c, cls = '') => `<div class="card s${c & 3} ${cls}" data-c="${c}" role="img" aria-label="${RK[c >> 2]} ${SN[c & 3]}"><b>${RK[c >> 2]}</b>${suit(c & 3, 'sm')}${suit(c & 3, 'bg')}</div>`;
  const back = (cls = '') => `<div class="card back ${cls}" role="img" aria-label="Закрита карта"><i></i></div>`;

  /* ---------- фішки ---------- */
  const DEN = [[10000, '#e8374f', '10K'], [5000, '#ff5a12', '5K'], [1000, '#fdb913', '1K'], [500, '#6a27ea', '500'], [100, '#33363f', '100'], [50, '#0fa39a', '50'], [10, '#2f6bff', '10'], [5, '#d6447f', '5'], [1, '#8a90a0', '1']];
  function chip([, col, lab]) {
    const dots = Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45} 50 50)">${i % 2 ? '<rect x="47" y="17" width="6" height="6" rx="1" transform="rotate(45 50 20)" fill="#fff"/>' : '<path d="M46.5 1h7v8h-7z" fill="#fff"/><path d="M50 15l4 5-4 5-4-5z" fill="#fff"/>'}</g>`).join('');
    const arcs = [22, 112, 202, 292].map(a => `<path d="M50 4.500a45.5 45.5 0 0 1 30 11.3" transform="rotate(${a - 12} 50 50)" stroke="#fff" stroke-width="6" fill="none" opacity=".95"/>`).join('');
    return `<svg class="chip" viewBox="0 0 100 100" width="60" height="60" aria-hidden="true"><circle cx="50" cy="50" r="49" fill="${col}"/>${arcs}<circle cx="50" cy="50" r="49" fill="url(#a-gloss)"/>${dots}<circle cx="50" cy="50" r="33.5" fill="none" stroke="#fff" stroke-opacity=".28"/><circle cx="50" cy="50" r="24" fill="#fff" fill-opacity=".2"/><text x="50" y="56" text-anchor="middle" font-size="${lab.length > 2 ? 16 : 18}" fill="#fff">${lab}</text></svg>`;
  }
  const pile = (sum, max = 3) => { // купка з найбільших номіналів
    const r = []; for (const d of DEN) while (sum >= d[0] && r.length < max) { r.push(d); sum -= d[0]; }
    return `<span class="pile">${r.reverse().map(chip).join('')}</span>`;
  };

  /* ---------- іконки ---------- */
  const P = {
    back: '<path d="M15 5l-7 7 7 7"/>', menu: '<path d="M4 7h16M4 12h16M4 17h10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    share: '<path d="M12 15V4m0 0L8 8m4-4l4 4M5 12v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
    on: '<path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 010 6M19 6.500a8 8 0 010 11"/>', off: '<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4m0-4l-4 4"/>',
    fold: '<rect x="4" y="6" width="9" height="13" rx="2" transform="rotate(-10 8 12)"/><path d="M14 6l4 .6a2 2 0 011.7 2.300l-1.3 8.400a2 2 0 01-2.3 1.700l-1-.2M7 10l3.5 5M10.5 10L7 15"/>',
    check: '<path d="M5 12.500l4.5 4.500L19 7.5"/>', call: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>', raise: '<path d="M12 11V3m0 0L9 6m3-3l3 3"/><path d="M6 11.500c-1 .5-1.5 1-1.5 1.7 0 1.5 3.4 2.8 7.5 2.800s7.5-1.3 7.5-2.800c0-.7-.5-1.2-1.5-1.700M4.5 13.500v4c0 1.5 3.4 2.8 7.5 2.800s7.5-1.3 7.5-2.800v-4"/>',
    say: '<path d="M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-5 4v-4H5a2 2 0 01-2-2V7a2 2 0 012-2z"/>', bot: '<rect x="5" y="8" width="14" height="11" rx="4"/><path d="M12 8V4M9.5 13v1M14.5 13v1"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3.5 3.5 0 010 6.500M18 14.500c2 .8 3 2.7 3 5.5"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8m-3 3l3 3"/>', pen: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>',
  };
  const icon = n => `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

  const defs = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    ${Object.entries(G).map(([k, [a, b, c]]) => `<radialGradient id="a-${k}" cx=".36" cy=".22" r=".95"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`).join('')}
    ${BG.map(([a, b], i) => `<radialGradient id="a-bg${i}" cx=".4" cy=".25" r=".9"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}
    <linearGradient id="a-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
    <clipPath id="a-clip"><circle cx="50" cy="50" r="50"/></clipPath><clipPath id="a-half"><path d="M50 0h50v100H50z"/></clipPath></defs></svg>`;
  return { avatar, NAMES, card, back, chip, DEN, pile, icon, suit, defs, RK };
})();
