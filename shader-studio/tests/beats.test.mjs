import { analyze, beatTimes, pickSegment } from '../js/music/beats.js';
const SR = 44100;
function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function track({ bpm, offset, secs = 40, hats = true, noise = 0.03, seed = 1, swing = 0 }) {
  const n = SR * secs, out = new Float32Array(n), r = rng(seed);
  const period = 60 / bpm;
  for (let k = 0; ; k++) {
    const t0 = offset + k * period; if (t0 >= secs) break;
    const i0 = Math.round(t0 * SR);
    for (let i = 0; i < SR * 0.18 && i0 + i < n; i++) { const t = i / SR; out[i0 + i] += Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 18) * 0.9; }
    if (hats) { const h0 = Math.round((t0 + period / 2 + swing) * SR); for (let i = 0; i < SR * 0.03 && h0 + i < n; i++) out[h0 + i] += (r() - 0.5) * 0.35 * Math.exp(-i / (SR * 0.008)); }
  }
  for (let i = 0; i < n; i++) out[i] += (r() - 0.5) * noise + 0.12 * Math.sin(2 * Math.PI * 110 * i / SR);
  return out;
}
let fails = 0;
for (const c of [{ bpm: 128, offset: 0.37 }, { bpm: 100, offset: 0.21 }, { bpm: 140, offset: 0.5 }, { bpm: 90, offset: 0.12 }, { bpm: 150, offset: 0.3, hats: false }, { bpm: 120, offset: 1.1, noise: 0.15 }]) {
  const a = analyze(track(c), SR);
  const period = 60 / c.bpm;
  let err = ((a.offset - c.offset) % period + period) % period; if (err > period / 2) err -= period;
  const okBpm = Math.abs(a.bpm - c.bpm) < 0.4, okOff = Math.abs(err) < 0.03;
  if (!okBpm || !okOff) fails++;
  console.log(`${okBpm && okOff ? 'PASS' : 'FAIL'} bpm=${c.bpm} -> ${a.bpm.toFixed(2)}  offset err ${(err * 1000).toFixed(0)} ms  downbeat=${a.downbeat} conf=${a.confidence.toFixed(2)}`);
}
// downbeat: kick louder every 4th beat
{
  const bpm = 128, offset = 0.4, x = track({ bpm, offset, hats: false }); const period = 60 / bpm;
  for (let k = 0; k < 80; k += 4) { const i0 = Math.round((offset + (k + 2) * period) * SR); for (let i = 0; i < SR * 0.2 && i0 + i < x.length; i++) x[i0 + i] += Math.sin(2 * Math.PI * 45 * i / SR) * Math.exp(-i / SR * 12) * 0.9; }
  const a = analyze(x, SR); const ok = a.downbeat === 2; if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} downbeat on beat index 2 -> ${a.downbeat}`);
}
// segment picker: loud section in the middle
{
  const bpm = 120, secs = 120, x = track({ bpm, offset: 0.25, secs, noise: 0.01 });
  for (let i = SR * 50; i < SR * 85; i++) x[i] *= 3;
  const a = analyze(x, SR); const start = pickSegment({ rms: a.rms, hopSec: a.hopSec, duration: secs, segLen: 30, bpm: a.bpm, offset: a.offset, downbeat: a.downbeat });
  const ok = start > 45 && start < 58; if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} loudest 30 s window starts at ${start.toFixed(1)} s (expected ~50-55)`);
  const bt = beatTimes(a.bpm, a.offset, 10, 12); console.log('beats in 10-12 s:', bt.map((b) => b.t.toFixed(2)).join(' '));
}
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
