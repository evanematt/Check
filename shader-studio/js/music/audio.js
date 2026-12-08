// Song loading and waveform.
import { analyze, mixToMono } from './beats.js';

let ctx = null;
export function getAudioContext() {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

export async function decodeFile(file) {
  const bytes = await file.arrayBuffer();
  try {
    return await getAudioContext().decodeAudioData(bytes);
  } catch {
    throw new Error('This browser can’t decode that audio file. Try MP3, WAV, M4A or OGG.');
  }
}

/** Max-abs peaks across channels, n values, for drawing the waveform. */
export function waveformPeaks(buffer, n) {
  const out = new Float32Array(n);
  const len = buffer.length, step = len / n;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) {
      let m = out[i];
      const a = Math.floor(i * step), b = Math.min(len, Math.floor((i + 1) * step));
      const stride = Math.max(1, Math.floor((b - a) / 64));
      for (let j = a; j < b; j += stride) { const v = Math.abs(d[j]); if (v > m) m = v; }
      out[i] = m;
    }
  }
  return out;
}

/** Tempo + beat grid for a decoded song (yields to the UI between steps). */
export async function analyzeBuffer(buffer) {
  await new Promise((r) => setTimeout(r));
  const mono = mixToMono(buffer);
  await new Promise((r) => setTimeout(r));
  return analyze(mono, buffer.sampleRate);
}
