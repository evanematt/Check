// "Text" pane of the Music tab: lyrics (paste, import LRC/SRT, optional AI transcription), their style, and the hook.
import { h } from '../dom.js';
import { icon } from './icons.js';
import { slider, toggle, color, select, toast } from './components.js';
import { load, save } from '../storage.js';
import { parseTimed } from '../music/lyrics.js';
import { FONTS, TEXT_MODES } from '../music/lyric-render.js';
import { transcribeSegment } from '../music/transcribe.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function createTextPanel({ project, montage, actions }) {
  const root = h('div', { class: 'tp' });
  const cfg = load('transcribe', { key: '', base: 'https://api.openai.com', language: '' });
  const persist = () => save('transcribe', cfg);
  const section = (title, ...kids) => h('section', { class: 'section' }, h('h3', { class: 'section-title' }, `/ ${title}`), ...kids);

  // ----------------------------------------------------------------------- lyrics
  const area = h('textarea', {
    id: 'lyricsText', rows: '9', maxlength: '4000', 'aria-label': 'Lyrics', value: project.text,
    placeholder: 'Paste the lyrics here, one line per row. They are timed to the beat of the chosen part of the song.\n\nВставте текст пісні: кожен рядок з нового рядка.',
  });
  area.value = project.text;
  let typing = 0;
  area.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { project.setText(area.value); }, 350); });

  const status = h('p', { class: 'meta' });
  const strip = h('canvas', { class: 'tl-strip', width: 560, height: 36, 'aria-label': 'Lyrics timing across the chosen part of the song' });
  function paintStatus() {
    const n = project.lines.length;
    status.textContent = !project.text.trim() ? 'No lyrics yet.'
      : project.timed ? (n ? `Timed from ${project.timed.kind.toUpperCase()} · ${n} lines in this part of the song`
        : `Timed from ${project.timed.kind.toUpperCase()}, but none of it falls in the chosen part. The lyrics run ${fmt(project.timed.lines[0].t0)} – ${fmt(project.timed.lines.at(-1).t1)} in the song.`)
        : `Timed automatically on the beat · ${n} lines`;
    const g = strip.getContext('2d'), W = strip.width, H = strip.height, len = montage.segLen;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, W, H);
    project.lines.forEach((l, i) => {
      g.fillStyle = i % 2 ? '#ffd84a' : '#ececee';
      g.fillRect((l.t0 / len) * W, 6, Math.max(2, ((l.t1 - l.t0) / len) * W - 1), H - 12);
    });
    g.fillStyle = '#8d8d94'; g.font = '10px ui-monospace, monospace'; g.textBaseline = 'top';
    g.fillText('0:00', 3, H - 11); g.textAlign = 'right'; g.fillText(fmt(len), W - 3, H - 11);
  }
  project.addEventListener('lines', paintStatus);
  montage.addEventListener('cuts', paintStatus);

  const lrcInput = h('input', { type: 'file', accept: '.lrc,.srt,.txt,text/plain', hidden: true });
  lrcInput.addEventListener('change', async () => {
    const f = lrcInput.files?.[0]; lrcInput.value = '';
    if (!f) return;
    const text = await f.text();
    const lines = parseTimed(text, f.name);
    if (lines.length) {
      project.setTimed(/\.srt$/i.test(f.name) || /-->/.test(text) ? 'srt' : 'lrc', lines);
      // lyrics outside the chosen part: move the part to where the lyrics start
      if (!project.lines.length && montage.song) {
        montage.setSegment(Math.max(0, Math.min(lines[0].t0 - 1, montage.song.duration - montage.segLen)), montage.segLen);
      }
      area.value = project.text;
      toast(`${lines.length} timed lines imported`);
    } else {
      project.setText(text); area.value = text;
      toast('No timestamps found, so the lines were timed automatically');
    }
  });

  const keyInput = h('input', { type: 'password', class: 'text-input', value: cfg.key, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'OpenAI API key',
    onInput: () => { cfg.key = keyInput.value.trim(); persist(); paintAi(); } });
  const langInput = h('input', { type: 'text', class: 'text-input', value: cfg.language, maxlength: '5', placeholder: 'auto (e.g. uk, en)', 'aria-label': 'Language', onInput: () => { cfg.language = langInput.value.trim(); persist(); } });
  const baseInput = h('input', { type: 'text', class: 'text-input', value: cfg.base, spellcheck: 'false', 'aria-label': 'Base URL', onInput: () => { cfg.base = baseInput.value.trim(); persist(); } });
  const aiBtn = h('button', { class: 'btn wide', type: 'button', onClick: transcribe }, icon('sparkle', 14), 'Transcribe this part with AI');
  const aiNote = h('p', { class: 'meta' });
  let aborter = null;
  function paintAi() {
    aiBtn.disabled = !montage.song || !cfg.key;
    aiNote.textContent = !montage.song ? 'Upload a song in Build to transcribe it.' : !cfg.key ? 'Add an OpenAI API key below to recognise the words from the audio.' : 'Sends only the chosen part of the song (mono, 16 kHz) to OpenAI Whisper.';
  }
  async function transcribe() {
    aborter?.abort(); aborter = new AbortController();
    try {
      actions.setBusy('Recognising the words…');
      const lines = await transcribeSegment({ buffer: montage.song.buffer, start: montage.segStart, len: montage.segLen, key: cfg.key, base: cfg.base, language: cfg.language, signal: aborter.signal });
      // the words are in segment time already: store them in song time so they follow the segment
      const shifted = lines.map((l) => ({ ...l, t0: l.t0 + montage.segStart, t1: l.t1 + montage.segStart, words: l.words.map((w) => ({ ...w, t0: w.t0 + montage.segStart, t1: w.t1 + montage.segStart })) }));
      project.setTimed('ai', shifted);
      area.value = project.text;
      toast(`${lines.length} lines recognised`);
    } catch (err) {
      toast(err.name === 'TypeError' ? 'Couldn’t reach the provider. Check the key, the Base URL and your connection.' : err.message, { error: true });
    } finally { actions.setBusy(null); }
  }
  montage.addEventListener('cuts', paintAi);

  const offsetSlider = slider({ label: 'Lyrics offset', min: -3, max: 3, step: 0.05, unit: ' s', value: project.offset, def: 0, onInput: (v) => project.setOffset(v) });

  // ----------------------------------------------------------------------- style
  const chips = (items, current, onPick) => {
    const row = h('div', { class: 'chips' });
    const paint = () => row.replaceChildren(...items.map(([id, label]) =>
      h('button', { class: `chip-btn${current() === id ? ' on' : ''}`, type: 'button', onClick: () => { onPick(id); paint(); } }, label)));
    paint();
    return { el: row, paint };
  };
  const modeChips = chips(TEXT_MODES, () => project.style.mode, (id) => project.setStyle({ mode: id }));
  const fontChips = chips(Object.entries(FONTS).map(([id, f]) => [id, f.label]), () => project.style.font, (id) => project.setStyle({ font: id }));
  const hookModeChips = chips([['pill', 'Pill'], ['big', 'Big text']], () => project.hook.mode, (id) => project.setHook({ mode: id }));
  const hookFontChips = chips(Object.entries(FONTS).map(([id, f]) => [id, f.label]), () => project.hook.font, (id) => project.setHook({ font: id }));

  const hookText = h('textarea', { id: 'hookText', rows: '2', maxlength: '120', 'aria-label': 'Hook text', placeholder: 'The first thing viewers read, e.g. “wait for the drop”' });
  hookText.value = project.hook.text;
  hookText.addEventListener('input', () => project.setHook({ text: hookText.value }));

  // everything that the panel shows can be changed by a template or a variant: repaint on change
  const dyn = [];
  const repaintAll = () => {
    area.value = project.text; hookText.value = project.hook.text;
    modeChips.paint(); fontChips.paint(); hookModeChips.paint(); hookFontChips.paint();
    dyn.forEach((fn) => fn());
  };
  let lastSig = '';
  project.addEventListener('change', () => {
    const sig = JSON.stringify([project.style, project.hook, project.templateId]);
    if (sig !== lastSig) { lastSig = sig; repaintAll(); }
  });

  const live = (build) => { const box = h('div', {}); const paint = () => box.replaceChildren(build()); dyn.push(paint); paint(); return box; };

  root.append(
    section('LYRICS', area,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', type: 'button', onClick: () => lrcInput.click() }, icon('upload', 14), 'Import LRC / SRT'),
        h('button', { class: 'btn ghost', type: 'button', onClick: () => { project.setText(''); area.value = ''; } }, icon('trash', 14), 'Clear')),
      status, strip, offsetSlider, lrcInput),
    section('SPEECH RECOGNITION (OPTIONAL)', aiNote, aiBtn,
      h('details', { class: 'gen-settings' }, h('summary', {}, 'OpenAI key & language'),
        h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'API key'), keyInput),
        h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Language hint'), langInput),
        h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Base URL'), baseInput),
        h('p', { class: 'note' }, 'The key stays in this browser and is sent only to the provider. Recognition costs a few cents per minute of audio.'))),
    section('TEXT STYLE', h('p', { class: 'meta' }, 'Animation'), modeChips.el, h('p', { class: 'meta' }, 'Font'), fontChips.el,
      live(() => slider({ label: 'Size', min: 0.04, max: 0.14, step: 0.005, value: project.style.size, def: 0.075, onInput: (v) => project.setStyle({ size: v }) })),
      live(() => slider({ label: 'Vertical position', min: 0.15, max: 0.9, step: 0.01, value: project.style.y, def: 0.66, onInput: (v) => project.setStyle({ y: v }) })),
      live(() => toggle({ label: 'Uppercase', value: project.style.caps, onChange: (v) => project.setStyle({ caps: v }) })),
      live(() => toggle({ label: 'Shadow', value: project.style.shadow, onChange: (v) => project.setStyle({ shadow: v }) })),
      live(() => color({ label: 'Text color', value: project.style.color, onInput: (v) => project.setStyle({ color: v }) })),
      live(() => color({ label: 'Highlight color', value: project.style.accent, onInput: (v) => project.setStyle({ accent: v }) }))),
    section('HOOK', live(() => toggle({ label: 'Show the hook', value: project.hook.on, onChange: (v) => project.setHook({ on: v }) })),
      hookText,
      live(() => slider({ label: 'Duration', min: 1, max: 6, step: 0.1, unit: ' s', value: project.hook.dur, def: 2.5, onInput: (v) => project.setHook({ dur: v }) })),
      hookModeChips.el, hookFontChips.el,
      live(() => color({ label: 'Hook color', value: project.hook.bg, onInput: (v) => project.setHook({ bg: v }) })),
      live(() => color({ label: 'Hook text color', value: project.hook.color, onInput: (v) => project.setHook({ color: v }) }))),
  );
  paintStatus();
  paintAi();
  return { el: root, repaint: repaintAll };
}
