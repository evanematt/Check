import { parseLrc, parseSrt, parseTimed, autoTime, toSegment, activeLine, activeWord, groupWords, plainLines } from '../js/music/lyrics.js';
let fails = 0;
const t = (name, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

const lrc = `[ar:Someone]\n[ti:Song]\n[00:12.50]Привіт світе\n[00:15.00]Hello world again\n[00:18.2]<00:18.20>one <00:18.80>two <00:19.50>three\n[00:21,0][00:30.5]Repeated line\n`;
const L = parseLrc(lrc);
t('LRC: skips metadata, keeps 5 lines (repeated stamps expand)', L.length === 5, `(${L.length})`);
t('LRC: Cyrillic text kept', L[0].text === 'Привіт світе' && L[0].t0 === 12.5);
t('LRC: line end is the next line start (capped)', Math.abs(L[0].t1 - 15) < 1e-9 || L[0].t1 <= 15);
t('LRC: enhanced word stamps', L[2].words.length === 3 && Math.abs(L[2].words[1].t0 - 18.8) < 1e-6 && Math.abs(L[2].words[2].t0 - 19.5) < 1e-6);
t('LRC: repeated stamps sorted', L[3].t0 === 21 && L[4].t0 === 30.5);

const srt = `1\n00:00:01,000 --> 00:00:03,500\nFirst line\nsecond row\n\n2\n00:01:02,250 --> 00:01:04,000\n<i>Italic</i> text\n`;
const S = parseSrt(srt);
t('SRT: 2 cues, multi-line joined', S.length === 2 && S[0].text === 'First line second row');
t('SRT: times', S[0].t0 === 1 && S[0].t1 === 3.5 && Math.abs(S[1].t0 - 62.25) < 1e-9);
t('SRT: markup stripped', S[1].text === 'Italic text');
t('parseTimed picks the format', parseTimed(srt).length === 2 && parseTimed(lrc).length === 5 && parseTimed('just words').length === 0);

const seg = toSegment(L, 14, 8);   // segment 14..22 s in song time
t('toSegment keeps lines inside the window, shifts to segment time', seg.length === 3 && Math.abs(seg[0].t0 - 1) < 1e-9, `(${seg.map((l) => l.t0.toFixed(1))})`);

// auto timing
const beats = []; for (let b = 0.3; b < 30; b += 0.5) beats.push(+b.toFixed(3));
const text = 'one two three four\nfive six seven eight\n\nnine ten eleven twelve thirteen\nfourteen fifteen';
const A = autoTime(text, { segLen: 30, beats });
t('autoTime: 4 lines (blank line ignored)', A.length === 4);
t('autoTime: lines start on beats', A.every((l) => beats.some((b) => Math.abs(b - l.t0) < 1e-6)));
t('autoTime: no overlaps, inside the segment', A.every((l, i) => l.t0 >= 0 && l.t1 <= 30 && (i === 0 || l.t0 >= A[i - 1].t1 - 1e-9)));
t('autoTime: words inside their line', A.every((l) => l.words.every((w) => w.t0 >= l.t0 - 1e-9 && w.t1 <= l.t1 + 1e-9)));
const long = Array.from({ length: 60 }, (_, i) => `word${i} another${i} third${i}`).join('\n');
const B = autoTime(long, { segLen: 20, beats: [] });
t('autoTime: too much text is compressed to fit', B.length === 60 && B[B.length - 1].t1 <= 20 + 1e-9, `(last ends ${B[59].t1.toFixed(2)})`);
t('autoTime: nothing for empty text', autoTime('  \n ', { segLen: 20 }).length === 0);

// lookup
t('activeLine before / during / after', activeLine(A, 0) === -1 && activeLine(A, A[1].t0 + 0.1) === 1 && activeLine(A, 29.99) === -1 || activeLine(A, 29.99) === 3);
const w = A[0]; t('activeWord advances', activeWord(w, w.t0 - 0.5) === -1 && activeWord(w, w.words[2].t0 + 0.01) === 2);

// speech recognition grouping
const words = [['Hello', 0, 0.4], ['there', 0.45, 0.9], ['friend.', 0.95, 1.4], ['Next', 1.5, 1.9], ['line', 1.95, 2.3], ['after', 4.0, 4.4], ['pause', 4.45, 4.9]].map(([text, t0, t1]) => ({ text, t0, t1 }));
const G = groupWords(words);
t('groupWords splits on punctuation and pauses', G.length === 3 && G[0].text === 'Hello there friend.' && G[2].text === 'after pause', `(${G.map((g) => g.text)})`);
t('plainLines trims', plainLines(' a \n\n b ').length === 2);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
