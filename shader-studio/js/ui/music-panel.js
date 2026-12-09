// "Music" mode of the left panel: song + segment + beats, format, cut settings and the background-video library.
import { h } from '../dom.js';
import { icon } from './icons.js';
import { toast } from './components.js';
import { load, save } from '../storage.js';
import { decodeFile, waveformPeaks, analyzeBuffer } from '../music/audio.js';
import { beatTimes, pickSegment } from '../music/beats.js';
import { FORMATS } from '../music/montage.js';
import { loadBundled, listMine, addMine, removeMine } from '../music/library.js';
import { STOCK_PROVIDERS, getStockProvider, downloadStock } from '../music/stock.js';
import { BUNDLED_PACKS, STOCK_PACKS } from '../music/templates.js';
import { createTextPanel } from './text-panel.js';
import { createTemplatesPanel } from './templates-panel.js';
import { createVariantsPanel } from './variants-panel.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const SEG_LENGTHS = [15, 20, 30, 45, 60];

export function createMusicPanel({ actions, montage, project }) {
  const cfg = load('music', {
    format: '9:16', everyBeats: 2, order: 'sequence', transition: 'cut', segLen: 30, selected: null, tab: 'bundled',
    stock: { provider: 'pexels', query: 'abstract', orientation: 'portrait', providers: {} }, pane: 'build', safeZones: false,
  });
  const persist = () => save('music', cfg);

  let analysis = null; // { rms, hopSec, bpm, offset, downbeat }
  let peaks = null;
  let bundledRefs = [];
  let mineRefs = [];
  let selected = new Set(cfg.selected || []);
  let filter = '';
  let stockResults = [];
  let stockAbort = null;

  const root = h('div', { class: 'mp' });
  const buildPane = h('div', { class: 'pane' });

  // ---------------------------------------------------------------- song section
  const fileInput = h('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac', hidden: true });
  fileInput.addEventListener('change', () => { const f = fileInput.files?.[0]; if (f) loadSong(f); fileInput.value = ''; });
  const songBox = h('div', {});

  const wave = h('canvas', { class: 'wave', width: 560, height: 112, 'aria-label': 'Song waveform. Drag the highlighted window to choose the part to use.' });
  const range = h('span', { class: 'meta' });
  const bpmInput = h('input', { type: 'number', min: '40', max: '240', step: '0.1', class: 'num', 'aria-label': 'BPM' });
  const offsetInput = h('input', { type: 'range', min: '-250', max: '250', step: '1', value: '0', 'aria-label': 'Beat offset in milliseconds' });
  const offsetVal = h('span', { class: 'val' }, '0 ms');
  const lenSel = h('select', { 'aria-label': 'Segment length', onChange: () => { cfg.segLen = +lenSel.value; persist(); applySegment(montage.segStart, cfg.segLen); } },
    SEG_LENGTHS.map((n) => h('option', { value: n }, `${n} s`)));

  let baseOffset = 0;
  function applyTempo() {
    const bpm = Math.max(40, Math.min(240, +bpmInput.value || 120));
    bpmInput.value = bpm.toFixed(1);
    offsetVal.textContent = `${offsetInput.value} ms`;
    montage.setTempo({ bpm, offset: baseOffset + offsetInput.value / 1000, downbeat: analysis?.downbeat ?? 0 });
    drawWave();
  }
  bpmInput.addEventListener('change', applyTempo);
  offsetInput.addEventListener('input', applyTempo);

  const songLen = () => montage.song?.duration ?? cfg.segLen;
  function applySegment(start, len) {
    const total = montage.song ? montage.song.duration : len;
    len = Math.min(len, total);
    start = Math.max(0, Math.min(start, total - len));
    montage.setSegment(start, len);
    drawWave();
  }

  function paintSongBox() {
    songBox.replaceChildren();
    const song = montage.song;
    if (!song) {
      lenSel.value = String(cfg.segLen);
      bpmInput.value = montage.bpm.toFixed(1);
      songBox.append(
        h('button', { class: 'btn wide', type: 'button', onClick: () => fileInput.click() }, icon('upload', 14), 'Upload a song'),
        h('p', { class: 'meta' }, 'MP3, WAV, M4A or OGG. Without a song you can still build a silent montage at a tempo you set.'),
        h('div', { class: 'two' },
          h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Length'), h('div', { class: 'select' }, lenSel, icon('chevronDown', 12))),
          h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Tempo (BPM)'), bpmInput)),
      );
      return;
    }
    lenSel.value = String(cfg.segLen);
    songBox.append(
      h('div', { class: 'song-head' },
        h('b', { title: song.name }, song.name),
        h('button', { class: 'icon-btn', type: 'button', title: 'Remove the song', 'aria-label': 'Remove the song', onClick: removeSong }, icon('x', 14))),
      wave, range,
      h('div', { class: 'two' },
        h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Tempo (BPM)'),
          h('div', { class: 'bpm-row' }, bpmInput,
            h('button', { class: 'chip-btn', type: 'button', title: 'Half speed', onClick: () => { bpmInput.value = (+bpmInput.value / 2).toFixed(1); applyTempo(); } }, '÷2'),
            h('button', { class: 'chip-btn', type: 'button', title: 'Double speed', onClick: () => { bpmInput.value = (+bpmInput.value * 2).toFixed(1); applyTempo(); } }, '×2'))),
        h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Segment'), h('div', { class: 'select' }, lenSel, icon('chevronDown', 12)))),
      h('div', { class: 'ctl' }, h('div', { class: 'ctl-row' }, h('span', { class: 'ctl-label' }, 'Beat offset'), offsetVal), offsetInput),
      h('button', { class: 'btn wide ghost', type: 'button', onClick: autoPick }, icon('sparkle', 14), 'Auto-pick the best part'),
      h('p', { class: 'meta' }, 'Press Space (or ▶ under the picture) to play. Cuts land on the beat markers.'),
    );
    drawWave();
  }

  async function loadSong(file) {
    try {
      actions.setBusy('Reading the song…');
      const buffer = await decodeFile(file);
      actions.setBusy('Finding the beat…');
      const a = await analyzeBuffer(buffer);
      analysis = a;
      peaks = waveformPeaks(buffer, 560);
      baseOffset = a.offset;
      offsetInput.value = '0';
      const song = { buffer, name: file.name.replace(/\.[^.]+$/, ''), duration: buffer.duration };
      cfg.segLen = Math.min(cfg.segLen, Math.floor(buffer.duration));
      montage.setSong(song);
      bpmInput.value = a.bpm.toFixed(1);
      montage.setTempo({ bpm: a.bpm, offset: a.offset, downbeat: a.downbeat });
      const start = pickSegment({ rms: a.rms, hopSec: a.hopSec, duration: buffer.duration, segLen: cfg.segLen, bpm: a.bpm, offset: a.offset, downbeat: a.downbeat });
      montage.setSegment(start, cfg.segLen);
      paintSongBox();
      toast(`${a.bpm.toFixed(0)} BPM · ${fmt(buffer.duration)}`);
    } catch (err) {
      toast(err.message || 'Could not read that song', { error: true });
    } finally {
      actions.setBusy(null);
    }
  }

  function removeSong() {
    montage.setSong(null);
    analysis = null;
    peaks = null;
    baseOffset = 0;
    montage.setTempo({ bpm: 120, offset: 0, downbeat: 0 });
    montage.setSegment(0, cfg.segLen);
    paintSongBox();
  }

  function autoPick() {
    if (!analysis || !montage.song) return;
    const start = pickSegment({ rms: analysis.rms, hopSec: analysis.hopSec, duration: montage.song.duration, segLen: montage.segLen, bpm: montage.bpm, offset: montage.offset, downbeat: analysis.downbeat });
    applySegment(start, montage.segLen);
  }

  // --- waveform drawing + dragging
  function drawWave() {
    const song = montage.song;
    if (!song || !peaks) return;
    const g = wave.getContext('2d'), W = wave.width, H = wave.height;
    const css = getComputedStyle(document.documentElement);
    g.clearRect(0, 0, W, H);
    const x = (t) => (t / song.duration) * W;
    const x0 = x(montage.segStart), x1 = x(montage.segStart + montage.segLen);
    g.fillStyle = 'rgba(255,255,255,0.07)';
    g.fillRect(x0, 0, x1 - x0, H);
    for (let i = 0; i < peaks.length; i++) {
      const hh = Math.max(2, peaks[i] * H * 0.9);
      g.fillStyle = i >= x0 && i <= x1 ? '#ececee' : '#4a4a52';
      g.fillRect(i, (H - hh) / 2, 1, hh);
    }
    const bs = beatTimes(montage.bpm, montage.offset, montage.segStart, montage.segStart + montage.segLen);
    for (const b of bs) {
      const down = (((b.k - montage.downbeat) % 4) + 4) % 4 === 0;
      g.fillStyle = down ? 'rgba(255,200,90,0.95)' : 'rgba(255,200,90,0.4)';
      g.fillRect(Math.round(x(b.t)), down ? 0 : H * 0.7, 1, down ? H : H * 0.3);
    }
    g.fillStyle = css.getPropertyValue('--text') || '#fff';
    g.fillRect(x0, 0, 2, H);
    g.fillRect(x1 - 2, 0, 2, H);
    range.textContent = `${fmt(montage.segStart)} – ${fmt(montage.segStart + montage.segLen)}  ·  ${montage.cuts.length} cuts`;
  }
  let drag = null;
  wave.addEventListener('pointerdown', (e) => {
    const song = montage.song; if (!song) return;
    const r = wave.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * song.duration;
    const inside = t >= montage.segStart && t <= montage.segStart + montage.segLen;
    drag = { grab: inside ? t - montage.segStart : montage.segLen / 2 };
    wave.setPointerCapture(e.pointerId);
    applySegment(t - drag.grab, montage.segLen);
  });
  wave.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = wave.getBoundingClientRect();
    applySegment(((e.clientX - r.left) / r.width) * montage.song.duration - drag.grab, montage.segLen);
  });
  const endDrag = () => {
    if (!drag) return;
    drag = null;
    // snap the start to the nearest downbeat so the segment starts on a bar
    if (analysis) {
      const period = 60 / montage.bpm;
      const k = Math.round((montage.segStart - montage.offset) / period / 4 - montage.downbeat / 4);
      const snapped = montage.offset + (k * 4 + montage.downbeat) * period;
      if (snapped >= 0) applySegment(snapped, montage.segLen);
    }
  };
  wave.addEventListener('pointerup', endDrag);
  wave.addEventListener('pointercancel', endDrag);

  // ---------------------------------------------------------------- format + cuts
  const formatRow = h('div', { class: 'seg-row' });
  function paintFormat() {
    formatRow.replaceChildren(...Object.keys(FORMATS).map((f) =>
      h('button', { class: `seg-btn${f === cfg.format ? ' active' : ''}`, type: 'button', onClick: () => { cfg.format = f; persist(); montage.setFormat(f); paintFormat(); } }, f)));
  }
  const selEls = {};
  const sel = (label, key, options, onSet) => {
    const el = selEls[key] = h('select', { 'aria-label': label, onChange: () => { cfg[key] = isNaN(+el.value) ? el.value : +el.value; persist(); onSet(cfg[key]); } },
      options.map(([v, l]) => h('option', { value: v, selected: String(cfg[key]) === String(v) }, l)));
    return h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, label), h('div', { class: 'select' }, el, icon('chevronDown', 12)));
  };
  const summary = h('p', { class: 'meta' });
  const cutsBox = h('div', {},
    sel('Cut every', 'everyBeats', [[1, 'Beat'], [2, '2 beats'], [4, '4 beats (1 bar)'], [8, '8 beats (2 bars)']], (v) => montage.setOptions({ everyBeats: v })),
    sel('Clip order', 'order', [['sequence', 'In order'], ['shuffle', 'Shuffle']], (v) => montage.setOptions({ order: v })),
    sel('Transition', 'transition', [['cut', 'Hard cut'], ['flash', 'Flash on the beat']], (v) => montage.setOptions({ transition: v })),
    h('button', { class: 'btn wide ghost', type: 'button', onClick: () => { montage.setOptions({ seed: montage.opts.seed + 1 }); } }, icon('dice', 14), 'Re-shuffle the cuts'),
    summary,
  );
  montage.addEventListener('cuts', () => {
    summary.textContent = `${montage.cuts.length} cuts · ${montage.bpm.toFixed(0)} BPM · ${fmt(montage.segLen)}`;
    drawWave();
  });

  // ---------------------------------------------------------------- backgrounds library
  const tabs = h('div', { class: 'tabs small' });
  const libBody = h('div', {});
  const filterInput = h('input', { type: 'search', placeholder: 'Filter by name or tag', 'aria-label': 'Filter clips', autocomplete: 'off', onInput: (e) => { filter = e.target.value.trim().toLowerCase(); paintLibrary(); } });

  const allRefs = () => [...bundledRefs, ...mineRefs];
  function applySelection() {
    cfg.selected = [...selected];
    persist();
    montage.setClips(allRefs().filter((c) => selected.has(c.id)));
    paintLibrary(false);
  }
  const matches = (c) => !filter || [c.title, ...(c.tags || [])].join(' ').toLowerCase().includes(filter);

  function clipTile(c, { removable = false } = {}) {
    return h('div', {
      class: `clip${selected.has(c.id) ? ' on' : ''}`, role: 'button', tabindex: '0', title: `${c.title}${c.credit ? ` · ${c.credit}` : ''}`, dataset: { id: c.id },
      onClick: () => { selected.has(c.id) ? selected.delete(c.id) : selected.add(c.id); applySelection(); },
      onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } },
    },
      h('img', { src: c.poster, alt: '', loading: 'lazy', draggable: 'false' }),
      h('span', { class: 'dur' }, fmt(c.duration || 0)),
      h('span', { class: 'tick' }, icon('check', 12)),
      removable ? h('button', { class: 'rm', type: 'button', 'aria-label': `Delete ${c.title}`, title: 'Delete from my clips',
        onClick: async (e) => { e.stopPropagation(); await removeMine(c.id); mineRefs = mineRefs.filter((x) => x.id !== c.id); selected.delete(c.id); applySelection(); } }, icon('x', 11)) : null,
      h('span', { class: 'cap' }, c.title));
  }

  function paintTabs() {
    tabs.replaceChildren(...[['bundled', 'Bundled'], ['mine', 'My clips'], ['stock', 'Stock']].map(([id, label]) =>
      h('button', { class: `tab${cfg.tab === id ? ' active' : ''}`, type: 'button', onClick: () => { cfg.tab = id; persist(); paintTabs(); paintLibrary(); } }, label)));
  }

  const addInput = h('input', { type: 'file', accept: 'video/*,.mp4,.webm,.mov,.m4v', multiple: true, hidden: true });
  addInput.addEventListener('change', async () => {
    const files = [...addInput.files]; addInput.value = '';
    for (const f of files) {
      try {
        actions.setBusy(`Adding ${f.name}…`);
        const ref = await addMine(f, { name: f.name.replace(/\.[^.]+$/, ''), tags: ['mine'] });
        mineRefs.unshift(ref); selected.add(ref.id);
      } catch (err) { toast(`${f.name}: ${err.message}`, { error: true }); }
    }
    actions.setBusy(null);
    applySelection();
  });

  function paintLibrary(rebuildStock = true) {
    if (cfg.tab === 'stock' && !rebuildStock) return; // keep the search form and results while clips are added
    libBody.replaceChildren();
    const bar = (extra) => h('div', { class: 'lib-bar' },
      h('button', { class: 'link-btn', type: 'button', onClick: () => { allRefs().forEach((c) => selected.add(c.id)); applySelection(); } }, 'Select all'),
      h('button', { class: 'link-btn', type: 'button', onClick: () => { selected.clear(); applySelection(); } }, 'None'),
      h('span', { class: 'grow' }), h('span', { class: 'val' }, `${selected.size} selected`), extra);
    if (cfg.tab === 'bundled') {
      libBody.append(bar(),
        h('div', { class: 'chips' }, h('span', { class: 'meta' }, 'Packs:'), ...BUNDLED_PACKS.map((p) =>
          h('button', { class: 'chip-btn', type: 'button', title: `Use only the ${p.name} clips`, onClick: () => {
            selected = new Set(p.ids.map((id) => `bundled:${id}`).filter((id) => bundledRefs.some((c) => c.id === id)));
            applySelection();
          } }, p.name))),
        h('div', { class: 'clip-grid' }, bundledRefs.filter(matches).map((c) => clipTile(c))));
      if (!bundledRefs.length) libBody.append(h('p', { class: 'empty-note' }, 'The bundled clips could not be loaded.'));
      else libBody.append(h('p', { class: 'meta' }, 'Excerpts of NASA footage (public domain). Sources and licence: assets/clips/CREDITS.md.'));
    } else if (cfg.tab === 'mine') {
      libBody.append(bar(), h('button', { class: 'btn wide', type: 'button', onClick: () => addInput.click() }, icon('plus', 14), 'Add videos from your device'),
        mineRefs.length ? h('div', { class: 'clip-grid' }, mineRefs.filter(matches).map((c) => clipTile(c, { removable: true })))
          : h('p', { class: 'empty-note' }, 'Your own clips and anything you add from Stock live here. They stay in this browser.'));
    } else if (rebuildStock) {
      paintStock();
    }
  }

  // --- stock search
  const stockCfg = () => {
    const p = getStockProvider(cfg.stock.provider);
    return (cfg.stock.providers[p.id] ||= { key: '', base: p.defaultBase });
  };
  function paintStock() {
    const p = getStockProvider(cfg.stock.provider), s = stockCfg();
    const status = h('p', { class: 'gen-status', role: 'status', 'aria-live': 'polite' });
    const resultsEl = h('div', { class: 'clip-grid' });
    const query = h('input', { type: 'text', value: cfg.stock.query, placeholder: 'e.g. neon city, ocean, smoke', 'aria-label': 'Search stock video', onChange: () => { cfg.stock.query = query.value; persist(); } });
    const orient = h('select', { 'aria-label': 'Orientation', onChange: () => { cfg.stock.orientation = orient.value; persist(); } },
      [['portrait', 'Portrait'], ['landscape', 'Landscape'], ['any', 'Any']].map(([v, l]) => h('option', { value: v, selected: cfg.stock.orientation === v }, l)));
    const paintResults = () => {
      resultsEl.replaceChildren(...stockResults.map((r) => {
        const btn = h('button', { class: 'btn add', type: 'button' }, icon('plus', 12), 'Add');
        btn.addEventListener('click', async () => {
          btn.disabled = true; btn.textContent = 'Adding…';
          try {
            const blob = await downloadStock(r);
            const ref = await addMine(blob, { name: r.title, tags: [r.provider, 'stock'], credit: r.credit, link: r.link, license: r.license });
            mineRefs.unshift(ref); selected.add(ref.id); applySelection();
            btn.textContent = 'Added'; toast(`Added “${r.title}” to My clips`);
          } catch (err) { btn.disabled = false; btn.textContent = 'Add'; toast(err.message || 'Download failed', { error: true }); }
        });
        return h('div', { class: 'clip result', title: r.credit }, h('img', { src: r.thumb, alt: '', loading: 'lazy' }), h('span', { class: 'dur' }, fmt(r.duration || 0)), btn, h('span', { class: 'cap' }, r.title));
      }));
    };
    const search = async () => {
      if (!s.key) { status.textContent = `Add your ${p.name} API key first.`; status.classList.add('error'); keyEl.focus(); return; }
      stockAbort?.abort();
      stockAbort = new AbortController();
      status.classList.remove('error'); status.textContent = 'Searching…';
      try {
        cfg.stock.query = query.value; persist();
        stockResults = await p.search({ key: s.key, base: s.base || p.defaultBase, query: query.value, orientation: orient.value, signal: stockAbort.signal });
        status.textContent = stockResults.length ? `${stockResults.length} results · ${p.license}` : 'No results.';
        paintResults();
      } catch (err) {
        if (err.name === 'AbortError') return;
        status.classList.add('error');
        status.textContent = err.name === 'TypeError'
          ? `Couldn’t reach ${p.name}. Check the key and Base URL, or use a proxy if the provider blocks browser requests.`
          : err.message;
      }
    };
    const provSel = h('select', { 'aria-label': 'Provider', onChange: () => { cfg.stock.provider = provSel.value; persist(); stockResults = []; paintStock(); } },
      STOCK_PROVIDERS.map((x) => h('option', { value: x.id, selected: x.id === p.id }, x.name)));
    const keyEl = h('input', { type: 'password', value: s.key, autocomplete: 'off', spellcheck: 'false', 'aria-label': `${p.name} API key`, onInput: () => { s.key = keyEl.value.trim(); persist(); } });
    const baseEl = h('input', { type: 'text', value: s.base || p.defaultBase, spellcheck: 'false', 'aria-label': 'Base URL', onInput: () => { s.base = baseEl.value.trim(); persist(); } });
    libBody.replaceChildren(
      h('details', { class: 'gen-settings', open: !s.key },
        h('summary', {}, `${p.name} access`),
        h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Provider'), h('div', { class: 'select' }, provSel, icon('chevronDown', 12))),
        h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'API key'), keyEl, h('small', {}, p.keyHint)),
        h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Base URL'), baseEl),
        h('p', { class: 'note' }, 'The key stays in this browser and is sent only to the provider. Check the provider’s licence before publishing; the credit of each clip is saved with it.')),
      h('div', { class: 'chips' }, h('span', { class: 'meta' }, 'Packs:'), ...STOCK_PACKS.map((pk) =>
        h('button', { class: 'chip-btn', type: 'button', title: `Search: ${pk.queries.join(' · ')}`, onClick: () => usePack(pk, p, s, status) }, pk.name))),
      h('div', { class: 'stock-bar' }, query, h('div', { class: 'select' }, orient, icon('chevronDown', 12)),
        h('button', { class: 'btn primary', type: 'button', onClick: search }, icon('search', 14), 'Search')),
      status, resultsEl);
    query.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
    paintResults();
  }

  // A stock pack is a set of searches: the top vertical results of each are added to My clips (nothing is bundled).
  let packBusy = false;
  async function usePack(pk, p, s, status) {
    if (packBusy) return;
    if (!s.key) { status.textContent = `Add your ${p.name} API key first.`; status.classList.add('error'); return; }
    packBusy = true;
    status.classList.remove('error');
    let added = 0;
    try {
      for (let i = 0; i < pk.queries.length; i++) {
        status.textContent = `Pack “${pk.name}”: ${pk.queries[i]} (${i + 1}/${pk.queries.length})…`;
        const found = await p.search({ key: s.key, base: s.base || p.defaultBase, query: pk.queries[i], orientation: 'portrait' });
        for (const r of found.slice(0, 2)) {
          actions.setBusy(`Downloading ${r.title}…`);
          const blob = await downloadStock(r);
          const ref = await addMine(blob, { name: r.title, tags: [r.provider, 'stock', pk.id], credit: r.credit, link: r.link, license: r.license });
          mineRefs.unshift(ref); selected.add(ref.id); added++;
        }
      }
      status.textContent = `Pack “${pk.name}”: ${added} clips added to My clips.`;
      toast(`${added} clips added`);
    } catch (err) {
      status.classList.add('error');
      status.textContent = err.name === 'TypeError' ? `Couldn’t reach ${p.name}. Check the key and Base URL.` : err.message;
    } finally {
      packBusy = false;
      actions.setBusy(null);
      applySelection();
    }
  }

  // ---------------------------------------------------------------- api for templates and variants
  const api = {
    /** Prefer the clips whose tags match (and keep at least four so the cuts have variety). */
    selectByTags(tags = []) {
      const want = new Set(tags);
      const ranked = allRefs().map((c) => ({ c, score: (c.tags || []).filter((t) => want.has(t)).length }));
      let pick = ranked.filter((r) => r.score > 0).sort((a, b) => b.score - a.score).map((r) => r.c);
      for (const r of ranked) if (pick.length < 4 && !pick.includes(r.c)) pick.push(r.c);
      selected = new Set(pick.slice(0, 8).map((c) => c.id));
      applySelection();
    },
    /** Re-read the cut settings from the montage after a template or variant changed them. */
    syncCuts() {
      for (const k of ['everyBeats', 'order', 'transition']) {
        cfg[k] = montage.opts[k];
        if (selEls[k]) selEls[k].value = String(cfg[k]);
      }
      persist();
    },
  };

  // safe zones (the parts of a 9:16 video that Reels / TikTok / Shorts cover with their buttons)
  const zonesBtn = h('button', { class: `chip-btn${cfg.safeZones ? ' on' : ''}`, type: 'button', title: 'Show where the apps cover the picture (9:16)',
    onClick: () => { cfg.safeZones = !cfg.safeZones; persist(); zonesBtn.classList.toggle('on', cfg.safeZones); actions.setSafeZones(cfg.safeZones); } }, 'Safe zones');

  // ---------------------------------------------------------------- assemble
  const section = (title, ...kids) => h('section', { class: 'section' }, h('h3', { class: 'section-title' }, `/ ${title}`), ...kids);
  buildPane.append(
    section('SONG', songBox, fileInput),
    section('FORMAT', formatRow, h('div', { class: 'chips' }, zonesBtn)),
    section('CUTS', cutsBox),
    section('BACKGROUNDS', tabs, h('div', { class: 'search' }, icon('search', 14), filterInput), libBody, addInput),
  );

  async function init() {
    [bundledRefs, mineRefs] = await Promise.all([loadBundled(), listMine()]);
    if (!cfg.selected) selected = new Set(bundledRefs.slice(0, 6).map((c) => c.id));
    selected = new Set([...selected].filter((id) => allRefs().some((c) => c.id === id)));
    paintFormat(); paintTabs(); paintSongBox();
    montage.setFormat(cfg.format);
    montage.setOptions({ everyBeats: cfg.everyBeats, order: cfg.order, transition: cfg.transition });
    montage.setSegment(0, cfg.segLen);
    applySelection();
    paintLibrary();
  }
  const ready = init();

  const music = { api };
  const textPane = createTextPanel({ project, montage, actions });
  const templatesPane = createTemplatesPanel({ project, music });
  const variantsPane = createVariantsPanel({ project, montage, actions, music });
  const panes = { build: buildPane, text: textPane.el, templates: templatesPane.el, variants: variantsPane.el };
  const paneTabs = h('div', { class: 'tabs pane-tabs', role: 'tablist' });
  function showPane(id) {
    cfg.pane = id; persist();
    paneTabs.replaceChildren(...[['build', 'Build'], ['text', 'Text'], ['templates', 'Templates'], ['variants', 'Variants']].map(([k, label]) =>
      h('button', { class: `tab${cfg.pane === k ? ' active' : ''}`, type: 'button', role: 'tab', onClick: () => showPane(k) }, label)));
    Object.entries(panes).forEach(([k, el]) => { el.hidden = k !== id; });
  }
  root.append(paneTabs, buildPane, textPane.el, templatesPane.el, variantsPane.el);
  showPane(cfg.pane || 'build');
  ready.then(() => { actions.setSafeZones(cfg.safeZones); });

  return { el: root, ready, api, activate: () => { ready.then(() => actions.useMontage(montage)); } };
}
