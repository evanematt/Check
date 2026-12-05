// Автотюн для голосових «браток».
// Висота голосу: YIN. Зсув: TD-PSOLA. Ноти жорстко притягуються до гами (без плавності) — звідси роботизований ефект.
(function () {
  const SR = 16000;
  // Ля мінор: A B C D E F G
  const SCALE = [0, 2, 3, 5, 7, 8, 10], ROOT = 9;

  function resample(x, from, to) {
    if (from === to) return Float32Array.from(x);
    const r = from / to, n = Math.floor(x.length / r), y = new Float32Array(n);
    const win = Math.max(1, Math.round(r)); // простий НЧ-фільтр: середнє по вікну
    for (let i = 0; i < n; i++) {
      const c = i * r, a = Math.max(0, Math.floor(c - win / 2)), b = Math.min(x.length, Math.floor(c + win / 2) + 1);
      let s = 0; for (let k = a; k < b; k++) s += x[k];
      y[i] = s / (b - a);
    }
    return y;
  }

  function normalize(x, peak) {
    let m = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; }
    if (m > 1e-6) { const g = peak / m; for (let i = 0; i < x.length; i++) x[i] *= g; }
    return x;
  }

  function yin(x) {
    const W = 512, hop = 160, minT = Math.floor(SR / 900), maxT = Math.floor(SR / 70);
    const n = Math.max(0, Math.floor((x.length - W - maxT) / hop));
    const f0 = new Float32Array(n), d = new Float32Array(maxT + 2);
    for (let i = 0; i < n; i++) {
      const o = i * hop;
      let e = 0; for (let j = 0; j < W; j++) e += x[o + j] * x[o + j];
      if (e / W < 6e-4) continue; // тиша
      for (let t = 1; t <= maxT; t++) {
        let s = 0; for (let j = 0; j < W; j++) { const v = x[o + j] - x[o + j + t]; s += v * v; }
        d[t] = s;
      }
      let run = 0;
      for (let t = 1; t <= maxT; t++) { run += d[t]; d[t] = run ? d[t] * t / run : 1; }
      let tau = -1;
      for (let t = minT; t <= maxT; t++) {
        if (d[t] < 0.15) { while (t + 1 <= maxT && d[t + 1] < d[t]) t++; tau = t; break; }
      }
      if (tau < 2) continue;
      const a = d[tau - 1], b = d[tau], c = tau + 1 <= maxT ? d[tau + 1] : b, den = a + c - 2 * b;
      f0[i] = SR / (den ? tau + (a - c) / (2 * den) : tau);
    }
    // медіанний фільтр і прибирання поодиноких «голосних» кадрів
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const w = []; for (let k = i - 2; k <= i + 2; k++) if (k >= 0 && k < n) w.push(f0[k]);
      const voiced = w.filter(v => v > 0);
      if (!f0[i] || voiced.length < 3) continue;
      voiced.sort((p, q) => p - q); out[i] = voiced[voiced.length >> 1];
    }
    return { f0: out, hop, W };
  }

  function snap(f) {
    const m = 69 + 12 * Math.log2(f / 440);
    let best = Math.round(m), bd = 99;
    for (let k = Math.floor(m) - 2; k <= Math.ceil(m) + 2; k++) {
      if (!SCALE.includes(((k - ROOT) % 12 + 12) % 12)) continue;
      const dd = Math.abs(k - m); if (dd < bd) { bd = dd; best = k; }
    }
    return 440 * Math.pow(2, (best - 69) / 12);
  }


  // Ноти по кадрах: виправлення октавних помилок, гістерезис і мінімальна тривалість ноти,
  // щоб автотюн не «смикався» між сусідніми нотами.
  function targets(p) {
    const f = p.f0, n = f.length, midi = new Float32Array(n), out = new Float32Array(n);
    for (let i = 0; i < n; i++) midi[i] = f[i] ? 69 + 12 * Math.log2(f[i] / 440) : 0;
    for (let i = 0; i < n; i++) {
      if (!midi[i]) continue;
      const w = []; for (let k = i - 6; k <= i + 6; k++) if (k >= 0 && k < n && midi[k]) w.push(midi[k]);
      w.sort((a, b) => a - b); const med = w[w.length >> 1];
      while (midi[i] - med > 7) midi[i] -= 12;
      while (med - midi[i] > 7) midi[i] += 12;
    }
    // згладжування ~150 мс: прибирає вібрато й тремтіння, лишає саму мелодію інтонації
    const sm = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (!midi[i]) continue; let s = 0, c = 0;
      for (let k = i - 7; k <= i + 7; k++) if (k >= 0 && k < n && midi[k]) { s += midi[k]; c++; }
      sm[i] = s / c;
    }
    const inScale = k => SCALE.includes(((k - ROOT) % 12 + 12) % 12);
    const nearest = m => { let b = Math.round(m), bd = 99; for (let k = Math.floor(m) - 2; k <= Math.ceil(m) + 2; k++) if (inScale(k) && Math.abs(k - m) < bd) { bd = Math.abs(k - m); b = k; } return b; };
    let cur = 0, held = 0;
    const HOLD = 10, HYST = 0.6; // ≥100 мс на ноту; перемикання лише при явному відході
    for (let i = 0; i < n; i++) {
      if (!sm[i]) { cur = 0; continue; }
      const cand = nearest(sm[i]);
      if (!cur) { cur = cand; held = 0; }
      else if (cand !== cur && held >= HOLD && Math.abs(sm[i] - cand) + HYST < Math.abs(sm[i] - cur)) { cur = cand; held = 0; }
      held++;
      out[i] = 440 * Math.pow(2, (cur - 69) / 12);
    }
    return out;
  }

  function psola(x, p) {
    const N = x.length, y = new Float32Array(N), uv = Math.round(SR * 0.01), tg = targets(p);
    const tgt = s => { const i = Math.min(tg.length - 1, Math.max(0, Math.round((s - p.W / 2) / p.hop))); return tg.length ? tg[i] : 0; };
    const per = s => { const i = Math.min(p.f0.length - 1, Math.max(0, Math.round((s - p.W / 2) / p.hop))); return p.f0.length && p.f0[i] ? SR / p.f0[i] : 0; };
    const marks = [];
    for (let m = 0; m < N;) {
      const P = per(m);
      if (P) {
        // мітки рівно через період: стабільна фаза, без «стрибків» між піками
        marks.push(Math.round(m)); m += P;
      } else { marks.push(Math.round(m)); m += uv; }
    }
    let k = 0;
    for (let t = 0; t < N;) {
      while (k + 1 < marks.length && Math.abs(marks[k + 1] - t) <= Math.abs(marks[k] - t)) k++;
      const am = marks[k], P = per(am);
      let L, step;
      const T = P ? tgt(am) : 0;
      if (P && T) { L = Math.round(P); step = Math.max(8, Math.round(SR / T)); }
      else { L = uv; step = uv; }
      const g = step / L;
      for (let j = -L; j < L; j++) {
        const si = am + j, ti = t + j;
        if (si < 0 || si >= N || ti < 0 || ti >= N) continue;
        y[ti] += x[si] * (0.5 - 0.5 * Math.cos(Math.PI * (j + L) / L)) * g;
      }
      t += step;
    }
    return y;
  }

  function wav(x) {
    const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
    return new Blob([b], { type: 'audio/wav' });
  }

  // raw: Float32Array моно, rate: частота запису. Повертає {tuned, plain} як WAV і тривалість.
  window.Autotune = {
    SR,
    process(raw, rate) {
      const x = normalize(resample(raw, rate, SR), 0.9);
      const tuned = normalize(psola(x, yin(x)), 0.9);
      return { tuned: wav(tuned), plain: wav(x), dur: x.length / SR, tunedPcm: tuned, pcm: x };
    },
    _yin: yin, _snap: snap, _psola: psola, _targets: targets,
  };
})();
