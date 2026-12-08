// Optional: transcribe the chosen segment with OpenAI Whisper (the user's own key) and get word timings.
import { groupWords } from './lyrics.js';

/** 16-bit mono WAV from float samples. */
export function encodeWav(samples, rate) {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Blob([buf], { type: 'audio/wav' });
}

/** Cut [start, start+len] out of an AudioBuffer as 16 kHz mono (small and enough for speech). */
export async function sliceMono16k(buffer, start, len, rate = 16000) {
  const frames = Math.round(len * rate);
  const off = new OfflineAudioContext(1, frames, rate);
  const src = off.createBufferSource();
  src.buffer = buffer;
  src.connect(off.destination);
  src.start(0, start, len);
  return (await off.startRendering()).getChannelData(0);
}

export async function transcribeSegment({ buffer, start, len, key, base = 'https://api.openai.com', model = 'whisper-1', language = '', signal }) {
  const wav = encodeWav(await sliceMono16k(buffer, start, len), 16000);
  const form = new FormData();
  form.append('file', wav, 'segment.wav');
  form.append('model', model);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  if (language) form.append('language', language);
  const res = await fetch(`${base.replace(/\/+$/, '')}/v1/audio/transcriptions`, { method: 'POST', headers: key ? { authorization: `Bearer ${key}` } : {}, body: form, signal });
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).error?.message || ''; } catch { /* not JSON */ }
    throw new Error(`${res.status} ${msg || res.statusText}`.trim());
  }
  const data = await res.json();
  const words = (data.words || []).map((w) => ({ text: String(w.word).trim(), t0: w.start, t1: w.end })).filter((w) => w.text);
  if (!words.length) throw new Error('No words were recognised in this part of the song.');
  return groupWords(words);
}
