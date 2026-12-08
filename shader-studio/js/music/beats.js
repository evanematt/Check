// Beat / tempo detection for cutting video on the beat. Pure functions, no DOM, so it can be tested in Node.
//
//   const a = analyze(monoSamples, sampleRate)  ->  { bpm, offset, downbeat, confidence, hopSec, rms, low }
//
// Assumes a roughly constant tempo (true for most pop / dance / hip-hop). Beat k happens at
// `offset + k * 60 / bpm` seconds; beat k is a downbeat when (k - downbeat) % 4 === 0.

const EPS = 1e-6;

/** Average channels into one Float32Array. Accepts an AudioBuffer or anything with the same shape. */
export function mixToMono(buffer) {
  const n = buffer.length, ch = buffer.numberOfChannels;
  const out = new Float32Array(n);
  for (let c = 0; c < ch; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += d[i] / ch;
  }
  return out;
}

/** Box-filter downsample (cheap and good enough for envelopes). */
export function decimate(samples, factor) {
  if (factor <= 1) return { samples, factor: 1 };
  const n = Math.floor(samples.length / factor);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < factor; j++) s += samples[i * factor + j];
    out[i] = s / factor;
  }
  return { samples: out, factor };
}

/** Frame energies: full band (rms) and a low band (< ~200 Hz, kicks), one value per hop. */
export function energies(samples, sampleRate, hopSec = 0.0116) {
  const hop = Math.max(16, Math.round(sampleRate * hopSec));
  const frames = Math.floor(samples.length / hop);
  const rms = new Float32Array(frames);
  const low = new Float32Array(frames);
  const a = 1 - Math.exp((-2 * Math.PI * 200) / sampleRate); // one-pole low-pass at 200 Hz
  let y = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0, el = 0;
    for (let i = f * hop, end = i + hop; i < end; i++) {
      const x = samples[i];
      y += a * (x - y);
      e += x * x;
      el += y * y;
    }
    rms[f] = Math.sqrt(e / hop);
    low[f] = Math.sqrt(el / hop);
  }
  return { rms, low, hopSec: hop / sampleRate };
}

/** Onset strength: positive jumps in log energy, minus a moving average, normalised. */
export function onsetStrength(rms, low, hopSec) {
  const n = rms.length;
  const o = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    const dl = Math.log(EPS + low[i]) - Math.log(EPS + low[i - 1]);
    const df = Math.log(EPS + rms[i]) - Math.log(EPS + rms[i - 1]);
    o[i] = Math.max(0, Math.min(dl, 4)) + 0.6 * Math.max(0, Math.min(df, 4));
  }
  // subtract a centred moving average (+-0.4 s) so only local peaks survive
  const w = Math.max(2, Math.round(0.4 / hopSec));
  const P = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) P[i + 1] = P[i] + o[i];
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - w), hi = Math.min(n, i + w + 1);
    out[i] = Math.max(0, o[i] - (P[hi] - P[lo]) / (hi - lo));
  }
  let max = 0;
  for (let i = 0; i < n; i++) if (out[i] > max) max = out[i];
  if (max > 0) for (let i = 0; i < n; i++) out[i] /= max;
  return out;
}

const at = (arr, x) => {
  const i = Math.floor(x), f = x - i;
  if (i < 0 || i + 1 >= arr.length) return 0;
  return arr[i] * (1 - f) + arr[i + 1] * f;
};

/** Tempo prior: people mostly make music around 90-150 BPM. */
const prior = (bpm) => Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.6, 2));

export function estimateTempo(onset, hopSec, { minBpm = 70, maxBpm = 180 } = {}) {
  const n = onset.length;
  const lagMin = Math.max(2, Math.floor(60 / (maxBpm * hopSec)));
  const lagMax = Math.ceil(60 / (minBpm * hopSec));
  const acf = (L) => {
    let s = 0;
    for (let i = 0; i + L < n; i++) s += onset[i] * onset[i + L];
    return s / Math.max(1, n - L);
  };
  const cache = new Map();
  const A = (L) => (cache.has(L) ? cache.get(L) : (cache.set(L, acf(L)), cache.get(L)));
  let best = { score: -1, lag: lagMin };
  for (let L = lagMin; L <= lagMax; L++) {
    const bpm = 60 / (L * hopSec);
    const s = (A(L) + 0.5 * A(2 * L) + 0.25 * A(4 * L)) * prior(bpm);
    if (s > best.score) best = { score: s, lag: L };
  }
  // parabolic refinement of the lag
  const L = best.lag, a = A(L - 1), b = A(L), c = A(L + 1);
  const d = a - 2 * b + c;
  const lagF = L + (d !== 0 ? (0.5 * (a - c)) / d : 0);
  const bpm0 = 60 / (lagF * hopSec);

  // fine search: bpm around a centre x every phase, scored by a comb of beats over the whole track
  const fine = (centre) => {
    let top = { score: -1, bpm: centre, phase: 0 };
    for (let bpm = centre - 3; bpm <= centre + 3; bpm += 0.05) {
      const period = 60 / bpm / hopSec;
      for (let phase = 0; phase < period; phase += 0.5) {
        let s = 0, cnt = 0;
        for (let x = phase; x < n - 1; x += period, cnt++) s += at(onset, x);
        s /= Math.max(1, cnt);
        if (s > top.score) top = { score: s, bpm, phase };
      }
    }
    return top;
  };
  // also try half and double time: a kick-only track at 150 looks the same as one at 75
  const cands = [fine(bpm0)];
  if (bpm0 * 2 <= maxBpm) cands.push(fine(bpm0 * 2));
  if (bpm0 / 2 >= minBpm) cands.push(fine(bpm0 / 2));
  let top = cands[0];
  for (const c of cands) if (c.score * Math.sqrt(prior(c.bpm)) > top.score * Math.sqrt(prior(top.bpm))) top = c;
  return { bpm: top.bpm, offset: top.phase * hopSec, score: top.score };
}

/** Which of the 4 beats in a bar is the downbeat: the one with the most low-frequency energy. */
export function findDownbeat(low, hopSec, bpm, offset) {
  const period = 60 / bpm;
  const sums = [0, 0, 0, 0], cnt = [0, 0, 0, 0];
  for (let k = 0; ; k++) {
    const x = (offset + k * period) / hopSec;
    if (x >= low.length - 1) break;
    sums[k % 4] += at(low, x);
    cnt[k % 4]++;
  }
  let best = 0, bv = -1;
  for (let i = 0; i < 4; i++) {
    const v = sums[i] / Math.max(1, cnt[i]);
    if (v > bv) { bv = v; best = i; }
  }
  return best; // beat k is a downbeat when (k - best) % 4 === 0
}

/** Full analysis of a mono signal. */
export function analyze(samples, sampleRate, opts = {}) {
  const factor = sampleRate > 16000 ? Math.round(sampleRate / 11025) : 1;
  const d = decimate(samples, factor);
  const { rms, low, hopSec } = energies(d.samples, sampleRate / d.factor);
  const onset = onsetStrength(rms, low, hopSec);
  const t = estimateTempo(onset, hopSec, opts);
  const downbeat = findDownbeat(low, hopSec, t.bpm, t.offset);
  // confidence: how much stronger the beat comb is than the average onset level
  let mean = 0;
  for (let i = 0; i < onset.length; i++) mean += onset[i];
  mean /= Math.max(1, onset.length);
  return { bpm: t.bpm, offset: t.offset, downbeat, confidence: mean > 0 ? t.score / (mean * 4) : 0, hopSec, rms, low };
}

/** Beat times (seconds) in [from, to]. */
export function beatTimes(bpm, offset, from, to) {
  const period = 60 / bpm;
  const out = [];
  for (let k = Math.ceil((from - offset) / period); offset + k * period <= to; k++) out.push({ t: offset + k * period, k });
  return out;
}

/**
 * Best segment of `segLen` seconds: the loudest stretch (a chorus / drop), starting on a downbeat.
 * `rms` is the energy envelope from analyze().
 */
export function pickSegment({ rms, hopSec, duration, segLen, bpm, offset, downbeat }) {
  const win = Math.max(1, Math.round(segLen / hopSec));
  if (duration <= segLen + 0.5) return 0;
  const prefix = new Float64Array(rms.length + 1);
  for (let i = 0; i < rms.length; i++) prefix[i + 1] = prefix[i] + rms[i];
  const period = 60 / bpm;
  let best = { score: -1, start: 0 };
  // candidate starts: every downbeat (every 4th beat) that leaves room for the whole segment
  for (let k = downbeat; ; k += 4) {
    const start = offset + k * period;
    if (start < 0) continue;
    if (start + segLen > duration) break;
    const i0 = Math.round(start / hopSec), i1 = Math.min(rms.length, i0 + win);
    const mean = (prefix[i1] - prefix[i0]) / Math.max(1, i1 - i0);
    // mild preference for the middle of the track (verses/choruses over intros and outros)
    const mid = start / Math.max(1, duration - segLen);
    const score = mean * (1 + 0.15 * Math.exp(-Math.pow((mid - 0.45) / 0.3, 2)));
    if (score > best.score) best = { score, start };
  }
  return best.start;
}
