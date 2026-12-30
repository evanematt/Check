// Малює крейдяні персонажі, фішки, карти й стіл: гладкий SVG рендериться в Chromium, а draw.py робить із нього малюнок від руки.
// Запуск: node poker/tools/drawn.cjs  (потрібні playwright, python3 з numpy і Pillow, інтернет для шрифтів)
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs');
const G = { // світло, основа, тінь
  cat: ['#c9c4b8', '#8d887c', '#4b473f'], cat2: ['#fff', '#efeade', '#bdb5a3'], red: ['#ff8a7f', '#e5484d', '#8f1d2c'], blue: ['#7ec0ff', '#2a7bea', '#0f3f8f'],
  fox: ['#ffb066', '#f47a1f', '#a84205'], cream: ['#fff', '#fbeedd', '#cfae8b'], green: ['#8ff0b0', '#2fb56a', '#0e6136'],
  bear: ['#b98560', '#80502f', '#432311'], bear2: ['#eccaa6', '#cf9e74', '#96653e'], owl: ['#e9c9a0', '#b98552', '#6d4421'], owl2: ['#fff4dd', '#f1d9ae', '#c49b60'],
  metal: ['#fff', '#cfd4cf', '#7c8680'], dark: ['#5a5c5a', '#232522', '#080908'], frog: ['#b6f27c', '#63c23c', '#24701b'], frog2: ['#f3ffd9', '#d3f0a2', '#8dbb58'],
  white: ['#fff', '#f4f0e6', '#beb6a4'], pink: ['#ffd1dd', '#ff9db8', '#c95f80'], yellow: ['#fff08f', '#ffce1f', '#c48300'], alien: ['#f0ff9a', '#b6f23a', '#5c9210'], teal: ['#9cf3ea', '#22b8ad', '#0a6c69'],
};
const BG = [['#ffd05a', '#f5a70a'], ['#6fc0ff', '#1f86e0'], ['#ff7a3d', '#e63f00'], ['#5fd08a', '#1c8a50'], ['#33d6c5', '#0c9c90'], ['#ff96ab', '#ea4f6e'], ['#8dd2ff', '#3a9ff0'], ['#2b6a72', '#0b2c33']];
const f = n => `fill="url(#a-${n})"`;
const eye = (x, y, r = 9, p = 5.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x}" cy="${y + .6}" r="${p}" fill="#1a1712"/><circle cx="${x - p * .35}" cy="${y - p * .4}" r="${p * .34}" fill="#fff"/>`;
const body = (c, neck = '') => `<path d="M12 104c0-19 16-29 38-29s38 10 38 29z" ${f(c)}/>${neck}`;
const FACE = [
  // кіт у шапці
  () => body('blue', '<path d="M34 77q16 13 32 0l4 6q-20 16-40 0z" fill="#1c5fb0"/>') + `<path d="M23 42 20 18q0-4 4-2l19 12zM77 42l3-24q0-4-4-2L57 28z" ${f('cat')}/><rect x="19" y="27" width="62" height="54" rx="27" ${f('cat')}/>
    <path d="M20 45q0-25 30-25t30 25q-30-9-60 0z" ${f('red')}/><path d="M18 46q32-13 64 0v-4q0-6-5-7-27-8-54 0-5 1-5 7z" fill="#c22f3c"/><circle cx="50" cy="17" r="7" ${f('cat2')}/>
    ${eye(37, 56)}${eye(63, 56)}<ellipse cx="50" cy="70" rx="12" ry="8" ${f('cat2')}/><path d="M46.5 65.5h7L50 69.5z" fill="#ff8fa6"/><path d="M50 69v3m0 0q-3 3-6 1m6-1q3 3 6 1" stroke="#4b473f" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  // лис у шарфі
  () => body('dark') + `<path d="M20 48 16 14q0-5 5-2l23 17zM80 48l4-34q0-5-5-2L56 29z" ${f('fox')}/><path d="M23 38 21 21l12 9zM77 38l2-17-12 9z" fill="#5c2208"/>
    <path d="M50 24c22 0 33 13 33 27 0 13-18 31-33 31S17 64 17 51c0-14 11-27 33-27z" ${f('fox')}/><path d="M17.5 53c10-4 23 3 32.5 20 9.5-17 22.5-24 32.5-20C80 66 64 82 50 82S20 66 17.5 53z" ${f('cream')}/>
    ${eye(36, 50, 8, 5.2)}${eye(64, 50, 8, 5.2)}<ellipse cx="50" cy="71" rx="6" ry="4.5" fill="#1a1712"/><ellipse cx="48.5" cy="69.5" rx="1.8" ry="1" fill="#fff" opacity=".7"/>
    <path d="M24 79q26 16 52 0 5 4 3 10-29 13-58 0-2-6 3-10z" ${f('green')}/><path d="M62 88l12-2 3 17H64z" ${f('green')}/>`,
  // ведмідь в окулярах
  () => body('cream', '<path d="M31 78h38v10q-19 7-38 0z" fill="#e6cfae"/>') + `<circle cx="25" cy="30" r="12" ${f('bear')}/><circle cx="75" cy="30" r="12" ${f('bear')}/><circle cx="25" cy="31" r="6" ${f('bear2')}/><circle cx="75" cy="31" r="6" ${f('bear2')}/>
    <rect x="17" y="22" width="66" height="60" rx="30" ${f('bear')}/><ellipse cx="50" cy="67" rx="17" ry="13" ${f('bear2')}/><ellipse cx="50" cy="61" rx="7" ry="5" fill="#22130c"/><ellipse cx="48" cy="59.5" rx="2.2" ry="1.2" fill="#fff" opacity=".6"/><path d="M50 66v4q-4 5-9 2m9-2q4 5 9 2" stroke="#54301a" stroke-width="2" fill="none" stroke-linecap="round"/>
    <circle cx="35" cy="47" r="12" ${f('teal')}/><circle cx="65" cy="47" r="12" ${f('teal')}/><path d="M27 45q3-6 9-7M57 45q3-6 9-7" stroke="#fff" stroke-width="2.5" opacity=".7" fill="none" stroke-linecap="round"/><g fill="none" stroke="#ffd23c" stroke-width="3"><circle cx="35" cy="47" r="12"/><circle cx="65" cy="47" r="12"/><path d="M47 46q3-3 6 0"/></g>`,
  // пугач
  () => `<path d="M14 104c-2-34 8-52 36-52s38 18 36 52z" ${f('owl')}/><path d="M32 104c0-16 6-26 18-26s18 10 18 26z" ${f('owl2')}/><path d="M18 34 16 12l20 12zM82 34l2-22-20 12z" ${f('owl')}/><rect x="16" y="18" width="68" height="60" rx="30" ${f('owl')}/>
    <circle cx="34" cy="46" r="18" ${f('owl2')}/><circle cx="66" cy="46" r="18" ${f('owl2')}/><circle cx="34" cy="46" r="12" ${f('yellow')}/><circle cx="66" cy="46" r="12" ${f('yellow')}/>${[34, 66].map(x => `<circle cx="${x}" cy="46" r="7" fill="#1a1712"/><circle cx="${x - 2.5}" cy="43" r="2.3" fill="#fff"/>`).join('')}
    <path d="M44 54h12l-6 12z" fill="#ff8a1f"/><path d="M50 84 34 76v16zM50 84l16-8v16z" ${f('red')}/><circle cx="50" cy="84" r="4" fill="#a62433"/>`,
  // робот
  () => body('metal', '<rect x="40" y="70" width="20" height="12" rx="3" fill="#5f6863"/><circle cx="50" cy="94" r="5" fill="#ff5d4d"/>') + `<path d="M50 22V11" stroke="#7c8680" stroke-width="4"/><circle cx="50" cy="9" r="6" ${f('red')}/><rect x="10" y="40" width="10" height="20" rx="5" ${f('yellow')}/><rect x="80" y="40" width="10" height="20" rx="5" ${f('yellow')}/>
    <rect x="16" y="20" width="68" height="56" rx="22" ${f('metal')}/><rect x="23" y="31" width="54" height="33" rx="15" ${f('dark')}/><path d="M35 41v8M65 41v8" stroke="#5ff3ff" stroke-width="7" stroke-linecap="round"/><path d="M43 56q7 5 14 0" stroke="#5ff3ff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M29 40q3-6 10-6" stroke="#fff" stroke-width="2.5" opacity=".45" fill="none" stroke-linecap="round"/>`,
  // жаба
  () => body('yellow') + `<circle cx="29" cy="31" r="15" ${f('frog')}/><circle cx="71" cy="31" r="15" ${f('frog')}/><path d="M50 30c26 0 37 13 37 28S71 83 50 83 13 73 13 58s11-28 37-28z" ${f('frog')}/><path d="M19 66q31 14 62 0-7 16-31 16T19 66z" ${f('frog2')}/><path d="M22 62q28 13 56 0" stroke="#1d5a16" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <circle cx="46" cy="50" r="1.5" fill="#1d5a16"/><circle cx="54" cy="50" r="1.5" fill="#1d5a16"/><path d="M14 25h72l-3 11q-3 9-14 9-11 0-14-9l-2-4h-6l-2 4q-3 9-14 9-11 0-14-9z" fill="#171511"/><path d="M21 29h10l-6 9zM60 29h10l-6 9z" fill="#fff" opacity=".28"/>`,
  // заєць у кепці
  () => body('red') + `<path d="M30 40C20 26 19 4 28 2s14 18 14 34zM70 40c10-14 11-36 2-38S58 20 58 36z" ${f('white')}/><path d="M31 32c-5-11-5-24-2-25s7 13 8 24zM69 32c5-11 5-24 2-25s-7 13-8 24z" ${f('pink')}/><rect x="19" y="27" width="62" height="55" rx="27" ${f('white')}/>
    <path d="M22 44q4-19 28-19t28 19q-28-8-56 0z" ${f('yellow')}/><path d="M22 44q28-10 56 0 12 1 13 5-16 1-28-2-20-4-41-3z" fill="#d89a00"/>${eye(37, 57, 8, 5.4)}${eye(63, 57, 8, 5.4)}<circle cx="27" cy="67" r="5" fill="#ffb3c6" opacity=".8"/><circle cx="73" cy="67" r="5" fill="#ffb3c6" opacity=".8"/>
    <path d="M46.5 65h7L50 69z" fill="#ff7d9c"/><rect x="46" y="71" width="8" height="7" rx="2" fill="#fff" stroke="#cfc7b6" stroke-width="1"/><path d="M50 71v7" stroke="#cfc7b6"/>`,
  // космічний гість
  () => `<g fill="#fff"><circle cx="16" cy="28" r="1.5"/><circle cx="84" cy="20" r="2"/><circle cx="88" cy="52" r="1.2"/><circle cx="24" cy="12" r="1.2"/><circle cx="66" cy="8" r="1.2"/></g>` + body('white', '<rect x="28" y="76" width="44" height="9" rx="4.5" fill="#ff7a2d"/><circle cx="66" cy="95" r="4" fill="#2a7bea"/>') + `<circle cx="50" cy="47" r="36" ${f('white')}/><circle cx="50" cy="48" r="29" ${f('dark')}/>
    <path d="M50 25c17 0 24 11 24 22S62 73 50 73 26 58 26 47s7-22 24-22z" ${f('alien')}/><path d="M31 46q10-3 14 9-12 3-14-9zM69 46q-10-3-14 9 12 3 14-9z" fill="#14160c"/><circle cx="36" cy="49" r="1.8" fill="#fff"/><circle cx="60" cy="51" r="1.8" fill="#fff"/><path d="M45 64q5 3 10 0" stroke="#33520a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M27 38q5-13 17-16" stroke="#fff" stroke-width="4" opacity=".6" fill="none" stroke-linecap="round"/>`,
];
const DEN = [[10000, '#e8374f', '10K'], [5000, '#ff5a12', '5K'], [1000, '#fdb913', '1K'], [500, '#1c9a57', '500'], [100, '#3b3934', '100'], [50, '#0fa39a', '50'], [10, '#2f6bff', '10'], [5, '#f0788e', '5'], [1, '#a09a8d', '1']];
const SUIT = [
  'M50 6C44 24 12 38 12 62c0 14 10 22 21 22 6 0 11-3 14-7-1 9-4 14-10 18h26c-6-4-9-9-10-18 3 4 8 7 14 7 11 0 21-8 21-22C88 38 56 24 50 6z',
  'M50 92C22 68 8 52 8 33 8 19 18 10 30 10c9 0 16 5 20 13 4-8 11-13 20-13 12 0 22 9 22 23 0 19-14 35-42 59z',
  'M50 4c9 17 21 32 36 46-15 14-27 29-36 46-9-17-21-32-36-46C29 36 41 21 50 4z',
  'M50 6c12 0 21 9 21 20 0 6-3 11-6 14 4-2 7-2 9-2 11 0 20 9 20 20s-9 20-20 20c-8 0-15-4-19-10 0 12 3 20 11 27H34c8-7 11-15 11-27-4 6-11 10-19 10C15 78 6 69 6 58s9-20 20-20c2 0 5 0 9 2-3-3-6-8-6-14C29 15 38 6 50 6z',
];

const RK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const defs = `<svg width="0" height="0" style="position:absolute"><defs>${Object.entries(G).map(([k, [a, b, c]]) => `<radialGradient id="a-${k}" cx=".34" cy=".2" r=".95"><stop offset="0" stop-color="${a}"/><stop offset=".42" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`).join('')}
${BG.map(([a, b], i) => `<radialGradient id="a-bg${i}" cx=".4" cy=".25" r=".9"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}
<radialGradient id="top" cx=".32" cy=".2" r="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient>
<linearGradient id="side" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".1"/><stop offset=".3" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>
<radialGradient id="felt" gradientUnits="userSpaceOnUse" cx="640" cy="90" r="900"><stop offset="0" stop-color="#2f8058"/><stop offset=".45" stop-color="#1b5239"/><stop offset="1" stop-color="#113023"/></radialGradient>
<linearGradient id="rim" x1="0" x2="1"><stop offset="0" stop-color="#b53a10"/><stop offset=".4" stop-color="#ff8a4a"/><stop offset="1" stop-color="#c2410f"/></linearGradient>
<clipPath id="c"><circle cx="50" cy="50" r="47"/></clipPath></defs></svg>`;
const ava = i => `<g clip-path="url(#c)"><circle cx="50" cy="50" r="50" fill="url(#a-bg${i})"/>${FACE[i]()}<circle cx="50" cy="50" r="50" fill="url(#top)" opacity=".35"/></g>`;
// фішка трохи збоку: верх-еліпс і видимий бік
const chip = ([, col, lab]) => {
  const P = (a, r) => [50 + Math.cos(a) * 46 * r, 41 + Math.sin(a) * 34 * r].map(x => x.toFixed(1)).join(' '), D = Math.PI / 180;
  const wed = Array.from({ length: 6 }, (_, i) => { const a = (i * 60 + 12) * D, b = a + 24 * D; return `<path d="M${P(a, 1)}A46 34 0 0 1 ${P(b, 1)}L${P(b, .74)}A34 25 0 0 0 ${P(a, .74)}z" fill="#fff6e2"/>`; }).join('');
  const bands = [[12, 36], [72, 96], [132, 156]].map(([a, b]) => { const x = t => (50 + Math.cos(t * D) * 46).toFixed(1), y = t => (41 + Math.sin(t * D) * 34).toFixed(1); return `<path d="M${x(a)} ${y(a)}A46 34 0 0 1 ${x(b)} ${y(b)}v15A46 34 0 0 1 ${x(a)} ${+y(a) + 15}z" fill="#fff6e2"/>`; }).join('');
  const side = 'M4 41v15a46 34 0 0 0 92 0V41z';
  return `<path d="${side}" fill="${col}"/><path d="${side}" fill="#000" opacity=".28"/>${bands}<path d="${side}" fill="url(#side)"/><ellipse cx="50" cy="41" rx="46" ry="34" fill="${col}"/>${wed}<ellipse cx="50" cy="41" rx="33" ry="24" fill="${col}"/><ellipse cx="50" cy="42.5" rx="33" ry="23" fill="#000" opacity=".22"/><ellipse cx="50" cy="42" rx="31" ry="22" fill="${col}"/><ellipse cx="50" cy="41" rx="46" ry="34" fill="url(#top)"/>
    <text transform="translate(50 41) scale(1 .8)" y="7.5" text-anchor="middle" font-family="Unbounded" font-weight="900" font-size="${lab.length > 2 ? 18 : 23}" fill="#fff6e2">${lab}</text>`;
};
const cardBody = (fill, edge, inner) => `<rect x="7" y="8" width="188" height="268" rx="25" fill="${edge}"/><rect x="5" y="4" width="186" height="266" rx="24" fill="${fill}"/>${inner}`;
const lat = (a, b) => `<rect x="19" y="18" width="158" height="238" rx="13" fill="${a}"/><g stroke="${b}" stroke-width="7" fill="none">${Array.from({ length: 14 }, (_, i) => `<path d="M${-222 + i * 34} 18l238 238M${418 - i * 34} 18l-238 238" clip-path="url(#lc)"/>`).join('')}</g><g transform="translate(98 137)" clip-path="none"><circle r="37" fill="${b}"/><circle r="29" fill="${a}"/><path d="${SUIT[0]}" transform="translate(-21 -21) scale(.42)" fill="${b}"/></g>`;
const CARDS = [
  cardBody('#fffaf0', '#c9bda2', '<path d="M20 262h160q8-3 9-12V60q-3 150-20 178-60 18-149 24z" fill="#d9ccb0" opacity=".5"/>'), cardBody('#26241f', '#0b0a08', '<path d="M20 262h160q8-3 9-12V60q-3 150-20 178-60 18-149 24z" fill="#000" opacity=".35"/><path d="M14 40q0-24 24-26h110" stroke="#5c574c" stroke-width="4" fill="none" stroke-linecap="round"/>'),
  cardBody('#fff6e2', '#b9ab8c', lat('#e8431c', '#ffd9b0')), cardBody('#26241f', '#0b0a08', lat('#1b1a16', '#ff6a2e')),
  '<rect x="9" y="9" width="182" height="262" rx="24" fill="none" stroke="#f7e43c" stroke-width="13"/>',
];
const lc = '<svg width="0" height="0" style="position:absolute"><clipPath id="lc"><rect x="19" y="18" width="158" height="238" rx="13"/></clipPath></svg>';
const mark = i => i < 13 ? `<text x="50" y="82" text-anchor="middle" font-family="Unbounded" font-weight="${RK[i] === '10' ? 800 : 800}" font-size="88" textLength="${RK[i] === '10' ? 98 : ''}" lengthAdjust="spacingAndGlyphs" fill="#fff">${RK[i]}</text>` : `<path d="${SUIT[i - 13]}" fill="#fff"/><path d="${SUIT[i - 13]}" fill="#000" opacity=".0"/>`;
const mk = i => mark(i).replace(' textLength="" lengthAdjust="spacingAndGlyphs"', '');
const page = (cols, w, h, vb, list) => `<body style="margin:0;width:${cols * w}px">${defs}${lc}${list.map(x => `<svg viewBox="${vb}" width="${w}" height="${h}" style="float:left">${x}</svg>`).join('')}`;
const font = '<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@800;900&display=block" rel="stylesheet">';
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'river-')), b = await chromium.launch(), out = path.join(__dirname, '..');
  const shot = async (name, w, h, html) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(font + html); await p.evaluate(() => Promise.all([document.fonts.load('900 20px Unbounded', '10K'), document.fonts.load('800 20px Unbounded', 'AKQJ')]).then(() => document.fonts.ready)); await p.waitForTimeout(300); await p.screenshot({ path: path.join(tmp, name + '.png'), omitBackground: true }); await p.close(); };
  await shot('drawn', 448 * 8, 448 * 3, page(8, 448, 448, '-3 -3 106 106', [...FACE.map((_, i) => ava(i)), ...DEN.map(chip)]));
  await shot('cards', 400 * 5, 560, page(5, 400, 560, '0 0 200 280', CARDS));
  await shot('marks', 256 * 17, 256, page(17, 256, 256, '-2 -2 104 104', RK.concat([0, 1, 2, 3]).map((_, i) => mk(i))));
  await shot('felt', 1400, 672, `<body style="margin:0">${defs}<svg viewBox="0 0 1400 672" width="1400" height="672"><ellipse cx="700" cy="600" rx="694" ry="594" fill="url(#rim)"/><ellipse cx="700" cy="608" rx="668" ry="580" fill="#0c0b09"/><ellipse cx="700" cy="612" rx="654" ry="574" fill="url(#felt)"/></svg>`);
  await b.close(); execFileSync('python3', [path.join(__dirname, 'draw.py'), tmp, out], { stdio: 'inherit' }); fs.rmSync(tmp, { recursive: true });
})();
