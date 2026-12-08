// Montage engine: background clips cut on the beat of a song, drawn into a canvas.
//
// It looks like a <video> to the rest of the app (paused, currentTime, duration, loop, play(), pause(),
// 'seeked' / 'ended' events, videoWidth/Height) but its picture is `frameSource` (a canvas) and its sound is
// `audioStream` (for recording). The timeline is one segment of the song, starting at 0.
import { beatTimes } from './beats.js';
import { getAudioContext } from './audio.js';
import { localUrl } from './library.js';

export const FORMATS = {
  '9:16': [720, 1280],
  '4:5': [720, 900],
  '1:1': [800, 800],
  '16:9': [1280, 720],
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Montage extends EventTarget {
  constructor() {
    super();
    this.isMontage = true;
    this.canvas = document.createElement('canvas');
    this.frameSource = this.canvas;
    this.g = this.canvas.getContext('2d');
    this.format = '9:16';
    [this.canvas.width, this.canvas.height] = FORMATS[this.format];
    this.readyState = 4;
    this.loop = true;
    this.ended = false;

    this.song = null; // { buffer, name, duration }
    this.segStart = 0; // seconds into the song
    this.segLen = 30;
    this.bpm = 120;
    this.offset = 0; // time of beat 0 in the song (seconds)
    this.downbeat = 0;
    this.clips = []; // clip refs in use
    this.opts = { everyBeats: 2, order: 'sequence', transition: 'cut', seed: 1 };
    this.cuts = [];

    this._playing = false;
    this._at = 0; // timeline position while paused
    this._started = 0; // clock reading when playback (re)started
    this._startedAt = 0; // timeline position when playback (re)started
    this._src = null;
    this._dest = null;
    this._videos = new Map();
    this._active = -1;
    this._rebuildTimer = 0;
    this._drewFrame = false;
    this.rebuild();
  }

  // --- <video>-like surface -----------------------------------------------------------
  get videoWidth() { return this.canvas.width; }
  get videoHeight() { return this.canvas.height; }
  get duration() { return this.segLen; }
  get paused() { return !this._playing; }
  get currentTime() { return this._now(); }
  set currentTime(t) { this.seek(t); }
  /** Audio of the current segment as a MediaStream, for recording. Create it before play(). */
  get audioStream() {
    if (!this._dest) this._dest = getAudioContext().createMediaStreamDestination();
    return this._dest.stream;
  }

  _emit(name) { this.dispatchEvent(new Event(name)); }

  _clock() {
    return this.song ? getAudioContext().currentTime : performance.now() / 1000;
  }

  _now() {
    if (!this._playing) return this._at;
    return Math.min(this.segLen, this._startedAt + (this._clock() - this._started));
  }

  async play() {
    if (this._playing) return;
    if (this.ended || this._at >= this.segLen - 0.01) { this._at = 0; this.ended = false; }
    if (this.song) await getAudioContext().resume();
    this._startPlayback(this._at);
  }

  pause() {
    if (!this._playing) return;
    this._at = this._now();
    this._playing = false;
    this._stopAudio();
    this._videos.forEach((v) => v && v.pause());
  }

  seek(t) {
    t = Math.max(0, Math.min(this.segLen, Number(t) || 0));
    this.ended = false;
    const was = this._playing;
    this._at = t;
    this._active = -1; // re-sync the clip for this position
    if (was) { this._stopAudio(); this._startPlayback(t); } else this._playing = false;
    this.tick();
    // the new frame may need a moment to decode
    setTimeout(() => this._emit('seeked'), 90);
  }

  _startPlayback(t) {
    this._playing = true;
    this._startedAt = t;
    this._started = this._clock();
    if (this.song) {
      const ctx = getAudioContext();
      const src = ctx.createBufferSource();
      src.buffer = this.song.buffer;
      src.connect(ctx.destination);
      if (this._dest) src.connect(this._dest);
      const from = Math.min(this.song.duration - 0.01, this.segStart + t);
      src.start(0, from, Math.max(0.01, this.segLen - t));
      this._src = src;
      this._started = ctx.currentTime;
    }
  }

  _stopAudio() {
    if (this._src) {
      try { this._src.stop(); } catch { /* already stopped */ }
      this._src.disconnect();
      this._src = null;
    }
  }

  // --- configuration ----------------------------------------------------------------------
  setSong(song) {
    this.pause();
    this.song = song;
    this._at = 0;
    this.rebuild();
  }
  setSegment(start, len) {
    this.segStart = Math.max(0, start);
    if (len) this.segLen = len;
    this._restartIfPlaying();
    this.rebuild();
  }
  setTempo({ bpm, offset, downbeat }) {
    if (bpm) this.bpm = bpm;
    if (offset != null) this.offset = offset;
    if (downbeat != null) this.downbeat = downbeat;
    this.rebuild();
  }
  setClips(clips) {
    this.clips = clips;
    this.rebuild();
  }
  setOptions(o) {
    Object.assign(this.opts, o);
    this.rebuild();
  }
  setFormat(f) {
    if (!FORMATS[f] || f === this.format) return;
    this.format = f;
    [this.canvas.width, this.canvas.height] = FORMATS[f];
    this._drewFrame = false;
    this._emit('format');
    this.tick();
  }

  _restartIfPlaying() {
    if (this._playing) { const t = Math.min(this._now(), this.segLen - 0.05); this._stopAudio(); this._startPlayback(t); }
    else this._at = Math.min(this._at, this.segLen);
  }

  /** Re-plan the cuts (debounced so dragging a slider is cheap). */
  rebuild() {
    clearTimeout(this._rebuildTimer);
    this._rebuildTimer = setTimeout(() => this.rebuildNow(), 30);
  }

  rebuildNow() {
    clearTimeout(this._rebuildTimer);
    const { everyBeats, order, seed } = this.opts;
    const len = this.segLen;
    const from = this.song ? this.segStart : 0;
    const beats = beatTimes(this.bpm, this.offset, from, from + len).map((b) => ({ t: b.t - from, k: b.k }));
    let bounds = beats.filter((b) => ((b.k - this.downbeat) % everyBeats + everyBeats) % everyBeats === 0).map((b) => b.t);
    bounds = bounds.filter((t) => t > 0.2 && t < len - 0.2);
    const edges = [0, ...bounds, len];
    this.cuts = [];
    if (this.clips.length) {
      const rnd = mulberry32(seed * 7919 + 13);
      let queue = [];
      let last = null;
      const nextClip = (i) => {
        if (order === 'sequence') return this.clips[i % this.clips.length];
        if (!queue.length) {
          queue = this.clips.slice();
          for (let j = queue.length - 1; j > 0; j--) { const k = Math.floor(rnd() * (j + 1)); [queue[j], queue[k]] = [queue[k], queue[j]]; }
          if (queue.length > 1 && queue[0] === last) queue.push(queue.shift());
        }
        return (last = queue.shift());
      };
      for (let i = 0; i < edges.length - 1; i++) {
        const clip = nextClip(i);
        const cutLen = edges[i + 1] - edges[i];
        const room = Math.max(0, (clip.duration || 8) - cutLen);
        this.cuts.push({ t0: edges[i], t1: edges[i + 1], clip, offset: room > 0 ? rnd() * room : 0 });
      }
    }
    this._active = -1;
    this._emit('cuts');
    this._at = Math.min(this._at, len);
    this.tick();
    this._emit('seeked');
  }

  // --- drawing ----------------------------------------------------------------------------
  /** The <video> for a clip, or null while it is still loading (a 'seeked' event fires when it is ready). */
  _videoFor(clip) {
    if (!this._videos.has(clip.id)) {
      this._videos.set(clip.id, null);
      localUrl(clip).then((url) => {
        const v = document.createElement('video');
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.preload = 'auto';
        v.src = url;
        v.addEventListener('loadeddata', () => { this._active = -1; this._emit('seeked'); });
        this._videos.set(clip.id, v);
      }).catch(() => this._videos.set(clip.id, false));
    }
    return this._videos.get(clip.id) || null;
  }

  _cutAt(t) {
    const c = this.cuts;
    if (!c.length) return -1;
    let lo = 0, hi = c.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m].t0 <= t) lo = m; else hi = m - 1; }
    return lo;
  }

  _mediaTime(cut, t, v) {
    const d = v && v.duration > 0 && Number.isFinite(v.duration) ? v.duration : cut.clip.duration || 8;
    return (cut.offset + (t - cut.t0)) % d;
  }

  /** Draw the frame for the current time. Called every animation frame by the app while playing. */
  tick() {
    const t = this._now();
    if (this._playing && t >= this.segLen - 0.005) this._finish();
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    const idx = this._cutAt(this._now());
    const cut = this.cuts[idx];
    if (!cut) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      return;
    }
    const tt = this._now();
    const v = this._videoFor(cut.clip);
    const want = this._mediaTime(cut, tt, v);
    if (v && idx !== this._active) {
      this._videos.forEach((o) => { if (o && o !== v) o.pause(); });
      if (v.readyState >= 1 && Math.abs(v.currentTime - want) > 0.08) v.currentTime = want;
      if (this._playing) v.play().catch(() => {});
      this._active = idx;
    } else if (v && this._playing) {
      if (v.paused && !v.seeking) v.play().catch(() => {}); // e.g. right after a resume
      else if (v.readyState >= 2 && Math.abs(v.currentTime - want) > 0.4 && !v.seeking) v.currentTime = want;
    }
    if (v && v.readyState >= 2 && v.videoWidth) {
      const s = Math.max(W / v.videoWidth, H / v.videoHeight);
      const sw = W / s, sh = H / s;
      g.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, W, H);
      this._drewFrame = true;
    } else if (!this._drewFrame) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
    }
    // warm up the next clip just before the cut so it switches without a hitch
    const next = this.cuts[idx + 1];
    if (next && this._playing && next.t0 - tt < 0.7) {
      const nv = this._videoFor(next.clip);
      if (nv && nv !== v && nv.paused && nv.readyState >= 1 && Math.abs(nv.currentTime - next.offset) > 0.2) nv.currentTime = next.offset;
    }
    if (this.opts.transition === 'flash') {
      const since = tt - cut.t0;
      if (since < 0.14 && idx > 0) {
        g.fillStyle = `rgba(255,255,255,${0.55 * (1 - since / 0.14)})`;
        g.fillRect(0, 0, W, H);
      }
    }
  }

  _finish() {
    if (this.loop) {
      this._stopAudio();
      this._startPlayback(0);
      this._active = -1;
      this._emit('seeked');
      return;
    }
    this._at = this.segLen;
    this._playing = false;
    this._stopAudio();
    this._videos.forEach((v) => v && v.pause());
    this.ended = true;
    this._emit('ended');
  }

  dispose() {
    this.pause();
    this._videos.forEach((v) => { if (v) { v.removeAttribute('src'); v.load(); } });
    this._videos.clear();
  }
}
