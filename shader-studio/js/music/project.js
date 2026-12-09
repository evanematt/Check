// Project state for the music video: lyrics (text, timing, style), the hook, and applying templates / variants.
// Owns the text layer canvas that is drawn on top of the finished picture.
import { beatTimes } from './beats.js';
import { autoTime, toSegment, shiftLines } from './lyrics.js';
import { drawLyrics, drawHook, DEFAULT_TEXT_STYLE, DEFAULT_HOOK, loadTextFonts } from './lyric-render.js';
import { DEFAULT_ADJUST, clone } from '../state.js';
import { load, save } from '../storage.js';

export class Project extends EventTarget {
  constructor({ montage, store }) {
    super();
    this.montage = montage;
    this.store = store;
    const saved = load('project', {});
    this.text = saved.text || '';
    this.timed = saved.timed || null; // { kind: 'lrc'|'srt'|'ai', lines } in song time
    this.offset = saved.offset || 0;
    this.style = { ...DEFAULT_TEXT_STYLE, ...(saved.style || {}) };
    this.hook = { ...DEFAULT_HOOK, ...(saved.hook || {}) };
    this.templateId = saved.templateId || null;
    this.lines = [];
    this.canvas = document.createElement('canvas');
    this.g = this.canvas.getContext('2d');
    this.version = 0; // bumps whenever the text layer picture changes
    this._lastKey = '';
    this._syncSize();
    montage.addEventListener('format', () => { this._syncSize(); this.version++; this._lastKey = ''; });
    montage.addEventListener('cuts', () => { this.rebuildLines(); });
    loadTextFonts().then(() => { this._lastKey = ''; this._emit('change'); });
    this.rebuildLines();
  }

  _emit(n) { this.dispatchEvent(new Event(n)); }
  _syncSize() {
    this.canvas.width = this.montage.canvas.width;
    this.canvas.height = this.montage.canvas.height;
  }
  _persist() {
    save('project', { text: this.text, timed: this.timed, offset: this.offset, style: this.style, hook: this.hook, templateId: this.templateId });
  }

  /** Lines in segment time, for the current text/timing, segment and beat grid. */
  rebuildLines() {
    const m = this.montage;
    const from = m.song ? m.segStart : 0;
    if (this.timed) this.lines = toSegment(this.timed.lines, from, m.segLen, this.offset);
    else {
      const beats = beatTimes(m.bpm, m.offset, from, from + m.segLen).map((b) => b.t - from).filter((t) => t >= 0);
      this.lines = shiftLines(autoTime(this.text, { segLen: m.segLen, beats }), this.offset);
    }
    this._lastKey = '';
    this._emit('lines');
    this._emit('change');
  }

  setText(text) { this.text = text; this.timed = null; this._persist(); this.rebuildLines(); }
  setTimed(kind, lines, text) { this.timed = { kind, lines }; this.text = text ?? lines.map((l) => l.text).join('\n'); this._persist(); this.rebuildLines(); }
  setOffset(s) { this.offset = s; this._persist(); this.rebuildLines(); }
  setStyle(p) { Object.assign(this.style, p); this._persist(); this._lastKey = ''; this._emit('change'); }
  setHook(p) { Object.assign(this.hook, p); this._persist(); this._lastKey = ''; this._emit('change'); }

  /** Draw the text layer for time t; returns true when the picture changed since the last call. */
  paint(t) {
    const key = `${t.toFixed(3)}|${this.version}`;
    if (key === this._lastKey) return false;
    this._lastKey = key;
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    g.clearRect(0, 0, W, H);
    if (this.lines.length) drawLyrics(g, W, H, t, this.lines, this.style);
    drawHook(g, W, H, t, this.hook);
    this.version++;
    this._lastKey = `${t.toFixed(3)}|${this.version}`;
    return true;
  }
  get hasText() { return this.lines.length > 0 || (this.hook.on && !!this.hook.text.trim()); }

  // --- looks, templates, variants ------------------------------------------------------------
  currentLook() {
    const s = this.store.state;
    return { styleId: s.styleId, params: clone(s.params[s.styleId] || {}), adjust: clone(s.adjust) };
  }
  applyLook(look, { commit = true } = {}) {
    if (!look) return;
    this.store.update((s) => {
      s.styleId = look.styleId;
      s.params[look.styleId] = { ...(look.params || {}) };
      s.adjust = { ...DEFAULT_ADJUST, ...(look.adjust || {}) };
    }, { structure: true });
    if (commit) this.store.commit();
  }

  applyTemplate(tpl, api) {
    this.templateId = tpl.id;
    this.style = { ...DEFAULT_TEXT_STYLE, ...tpl.text };
    this.hook = { ...DEFAULT_HOOK, ...tpl.hook };
    this.applyLook(tpl.look);
    this.montage.setOptions({ ...tpl.cuts, seed: this.montage.opts.seed });
    api?.selectByTags?.(tpl.tags);
    api?.syncCuts?.();
    this._persist();
    this._lastKey = '';
    this._emit('change');
  }

  /** Everything a variant can change, so it can be restored. */
  snapshot() {
    return {
      style: { ...this.style }, hook: { ...this.hook }, look: this.currentLook(),
      opts: { ...this.montage.opts }, clips: this.montage.clips.slice(),
    };
  }
  restore(snap) {
    this.style = { ...snap.style }; this.hook = { ...snap.hook };
    this.applyLook(snap.look);
    this.montage.setClips(snap.clips);
    this.montage.setOptions(snap.opts);
    this._persist();
    this._lastKey = '';
    this._emit('change');
  }
  applyVariant(v, base) {
    this.style = { ...base.style, ...(v.text || {}) };
    this.hook = { ...base.hook, ...(v.hook || {}) };
    if (v.look) this.applyLook(v.look, { commit: false });
    else this.applyLook(base.look, { commit: false });
    const ids = v.clipIds ? new Set(v.clipIds) : null;
    this.montage.setClips(ids ? base.clips.filter((c) => ids.has(c.id)) : base.clips);
    this.montage.setOptions({ ...base.opts, ...(v.seed ? { seed: v.seed } : {}), ...(v.order ? { order: v.order } : {}), ...(v.cuts || {}) });
    this._lastKey = '';
    this._emit('change');
  }
}
