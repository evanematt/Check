// Lyrics: parsing (plain text, LRC, SRT), automatic timing on the beat grid, and lookup by time.
// Pure functions (no DOM) so they can be tested in Node.
//
// A timed line is { t0, t1, text, words: [{ text, t0, t1 }] }. Times are seconds, either in song time
// or in segment time (0 = start of the chosen segment); toSegment() converts.

export const splitWords = (text) => String(text).trim().split(/\s+/).filter(Boolean);
export const plainLines = (text) => String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

const weight = (w) => Math.max(2, [...w].length);

/** Spread a line's words across [t0, t1] in proportion to their length. */
export function spreadWords(text, t0, t1) {
  const ws = splitWords(text);
  const total = ws.reduce((s, w) => s + weight(w), 0) || 1;
  let t = t0;
  return ws.map((w) => {
    const d = ((t1 - t0) * weight(w)) / total;
    const out = { text: w, t0: t, t1: t + d };
    t += d;
    return out;
  });
}

function stamp(mm, ss) {
  return Number(mm) * 60 + Number(ss);
}

/** LRC -> timed lines in song time. Supports several stamps per line and enhanced <mm:ss.xx> word stamps. */
export function parseLrc(text) {
  const raw = [];
  for (const line of String(text).split(/\r?\n/)) {
    const stamps = [...line.matchAll(/\[(\d+):(\d+(?:[.,]\d+)?)\]/g)].map((m) => stamp(m[1], m[2].replace(',', '.')));
    if (!stamps.length) continue; // metadata tags like [ar:...] or blank lines
    const body = line.replace(/\[(\d+):(\d+(?:[.,]\d+)?)\]/g, '').trim();
    for (const t of stamps) raw.push({ t0: t, body });
  }
  raw.sort((a, b) => a.t0 - b.t0);
  const lines = [];
  for (let i = 0; i < raw.length; i++) {
    const { t0, body } = raw[i];
    const plain = body.replace(/<\d+:\d+(?:[.,]\d+)?>/g, '').replace(/\s+/g, ' ').trim();
    if (!plain) continue;
    const next = raw[i + 1]?.t0 ?? t0 + 4;
    const n = splitWords(plain).length;
    const t1 = Math.min(next, t0 + n * 0.75 + 0.6);
    let words;
    const enhanced = [...body.matchAll(/<(\d+):(\d+(?:[.,]\d+)?)>\s*([^<]*)/g)];
    if (enhanced.length) {
      words = [];
      enhanced.forEach((m, k) => {
        const wt0 = stamp(m[1], m[2].replace(',', '.'));
        const wt1 = k + 1 < enhanced.length ? stamp(enhanced[k + 1][1], enhanced[k + 1][2].replace(',', '.')) : t1;
        splitWords(m[3]).forEach((w, j, arr) => words.push({ text: w, t0: wt0 + ((wt1 - wt0) * j) / arr.length, t1: wt0 + ((wt1 - wt0) * (j + 1)) / arr.length }));
      });
    } else words = spreadWords(plain, t0, t1);
    lines.push({ t0, t1, text: plain, words });
  }
  return lines;
}

/** SRT -> timed lines in song time. */
export function parseSrt(text) {
  const lines = [];
  const blocks = String(text).replace(/\r/g, '').split(/\n\s*\n/);
  for (const b of blocks) {
    const m = /(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/.exec(b);
    if (!m) continue;
    const t0 = +m[1] * 3600 + +m[2] * 60 + +m[3] + +`0.${m[4]}`;
    const t1 = +m[5] * 3600 + +m[6] * 60 + +m[7] + +`0.${m[8]}`;
    const body = b.slice(m.index + m[0].length).split('\n').map((l) => l.replace(/<[^>]+>/g, '').trim()).filter(Boolean).join(' ');
    if (body) lines.push({ t0, t1, text: body, words: spreadWords(body, t0, t1) });
  }
  return lines.sort((a, b) => a.t0 - b.t0);
}

/** Pick the right parser for a file's contents. */
export function parseTimed(text, filename = '') {
  const lrc = /\[\d+:\d+(?:[.,]\d+)?\]/.test(text);
  const srt = /\d+:\d+:\d+[,.]\d+\s*-->/.test(text);
  if (srt && !/\.lrc$/i.test(filename)) return parseSrt(text);
  if (lrc) return parseLrc(text);
  return [];
}

/** Keep the lines that start inside the segment (a line that began before it is dropped) and move them to segment time. */
export function toSegment(lines, segStart, segLen, offset = 0) {
  const out = [];
  for (const l of lines) {
    const t0 = l.t0 - segStart + offset, t1 = l.t1 - segStart + offset;
    if (t1 <= 0 || t0 >= segLen || t0 < -0.3) continue;
    out.push({ ...l, t0, t1, words: l.words.map((w) => ({ ...w, t0: w.t0 - segStart + offset, t1: w.t1 - segStart + offset })) });
  }
  return out;
}

/** Shift already segment-timed lines (the "lyrics offset" slider). */
export function shiftLines(lines, dt) {
  return lines.map((l) => ({ ...l, t0: l.t0 + dt, t1: l.t1 + dt, words: l.words.map((w) => ({ ...w, t0: w.t0 + dt, t1: w.t1 + dt })) }));
}

/**
 * Time plain lyrics across a segment of `segLen` seconds. Lines start on beats (`beats` = beat times in segment time),
 * words are spread by length inside each line, and the whole song section is filled in at a singable pace.
 */
export function autoTime(text, { segLen, beats = [] }) {
  const lines = plainLines(text);
  if (!lines.length) return [];
  const counts = lines.map((l) => splitWords(l).length);
  const totalWords = counts.reduce((a, b) => a + b, 0);
  const lead = beats.find((t) => t >= 0) ?? 0;
  const room = Math.max(1, segLen - lead - 0.4);
  const perWord = Math.min(0.8, Math.max(0.28, room / totalWords));
  const durs = counts.map((n) => n * perWord);
  let total = durs.reduce((a, b) => a + b, 0);
  let scale = 1;
  if (total > room) { scale = room / total; total = room; }
  const gap = lines.length > 1 ? Math.max(0, room - total) / lines.length : 0;
  const out = [];
  let t = lead + gap / 2;
  let prevEnd = 0;
  lines.forEach((text, i) => {
    let start = t;
    if (beats.length) {
      // snap to the nearest beat, but never before the previous line ends
      let best = beats[0];
      for (const b of beats) if (Math.abs(b - start) < Math.abs(best - start)) best = b;
      start = Math.max(best, prevEnd);
    }
    const dur = durs[i] * scale;
    const end = Math.min(segLen, start + dur);
    out.push({ t0: start, t1: end, text, words: spreadWords(text, start, start + (end - start) * 0.92) });
    prevEnd = end;
    t = Math.max(t, end) + gap;
  });
  return out;
}

/** Index of the line to show at time t (-1 before the first line), keeping a line up until the next starts. */
export function activeLine(lines, t, hold = 0.45) {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) if (lines[i].t0 - 0.12 <= t) idx = i;
  if (idx >= 0 && t > lines[idx].t1 + hold && (!lines[idx + 1] || lines[idx + 1].t0 > t)) return -1;
  return idx;
}

/** Index of the word being sung in a line at time t (-1 = none yet; words.length-1 stays on the last word). */
export function activeWord(line, t) {
  let idx = -1;
  for (let i = 0; i < line.words.length; i++) if (line.words[i].t0 <= t) idx = i;
  return idx;
}

/** Group word timings (e.g. from speech recognition) into lines on pauses, punctuation or a word limit. */
export function groupWords(words, { maxWords = 6, pause = 0.6 } = {}) {
  const lines = [];
  let cur = [];
  const flush = () => {
    if (!cur.length) return;
    lines.push({ t0: cur[0].t0, t1: cur[cur.length - 1].t1, text: cur.map((w) => w.text).join(' '), words: cur });
    cur = [];
  };
  words.forEach((w, i) => {
    const prev = cur[cur.length - 1];
    if (prev && (w.t0 - prev.t1 > pause || cur.length >= maxWords || /[.!?;]$/.test(prev.text))) flush();
    cur.push(w);
    if (i === words.length - 1) flush();
  });
  return lines;
}
