// "Variants" pane: many versions of the same part of the song (different hook, text style, footage, look, cut rhythm),
// previewed as thumbnails, then exported one by one or all together as a .zip.
import { h } from '../dom.js';
import { icon } from './icons.js';
import { toggle, select, toast } from './components.js';
import { load, save } from '../storage.js';
import { makeVariants, DEFAULT_HOOKS } from '../music/variants.js';
import { makeZip } from '../music/zip.js';

const raf = () => new Promise((r) => requestAnimationFrame(r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createVariantsPanel({ project, montage, actions, music }) {
  const root = h('div', { class: 'vp' });
  const cfg = load('variants', { count: 6, vary: { hook: true, text: true, footage: true, look: false, cuts: false }, hooks: '' });
  const persist = () => save('variants', cfg);

  let variants = [];
  let base = null; // snapshot of the user's own version
  let current = null;
  let exporting = false;
  let cancelled = false;
  const chosen = new Set();

  const grid = h('div', { class: 'vgrid' });
  const status = h('p', { class: 'gen-status', role: 'status', 'aria-live': 'polite' });
  const exportBar = h('div', { class: 'btn-row' });
  const hooksArea = h('textarea', { id: 'variantHooks', rows: '4', maxlength: '800', 'aria-label': 'Hooks, one per line', value: cfg.hooks,
    placeholder: `One hook per line (optional). Without it these are used:\n${DEFAULT_HOOKS.slice(0, 3).join('\n')}` });
  hooksArea.value = cfg.hooks;
  hooksArea.addEventListener('input', () => { cfg.hooks = hooksArea.value; persist(); });

  const varyToggles = [['hook', 'Hook'], ['text', 'Text style'], ['footage', 'Footage'], ['look', 'Picture look'], ['cuts', 'Cut rhythm']].map(([k, label]) =>
    toggle({ label, value: cfg.vary[k], onChange: (v) => { cfg.vary[k] = v; persist(); } }));

  const countSel = select({ label: 'How many', value: cfg.count, options: [3, 6, 9, 12].map((n) => ({ value: n, label: `${n} variants` })), onChange: (v) => { cfg.count = +v; persist(); } });

  function ensureBase() { if (!base) base = project.snapshot(); return base; }
  async function settle(ms = 280) { actions.markDirty(); await raf(); await raf(); await sleep(ms); actions.markDirty(); await raf(); }

  async function thumb() {
    const src = document.getElementById('canvas');
    const c = document.createElement('canvas');
    const k = 150 / src.width;
    c.width = 150; c.height = Math.max(1, Math.round(src.height * k));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  async function generate() {
    if (!montage.clips.length) { status.textContent = 'Select some background clips in Build first.'; status.classList.add('error'); return; }
    status.classList.remove('error');
    await actions.useMontage(montage);
    if (current) project.restore(base);
    base = project.snapshot();
    current = null;
    chosen.clear();
    variants = makeVariants({
      count: cfg.count, vary: cfg.vary, hooks: cfg.hooks.split('\n'), clipIds: base.clips.map((c) => c.id), seed: Date.now() % 100000,
    });
    grid.replaceChildren();
    const wasPlaying = !montage.paused;
    montage.pause();
    for (let i = 0; i < variants.length; i++) {
      status.textContent = `Preparing previews ${i + 1}/${variants.length}…`;
      const v = variants[i];
      project.applyVariant(v, base);
      montage.seek(Math.min(1.2, montage.segLen / 3));
      await settle(420);
      v.thumb = await thumb();
      renderGrid();
    }
    project.restore(base);
    montage.seek(0);
    if (wasPlaying) montage.play();
    status.textContent = `${variants.length} variants. Click one to preview it, tick the ones to export.`;
    renderBar();
  }

  function renderGrid() {
    grid.replaceChildren(...variants.map((v) => {
      const box = h('input', { type: 'checkbox', id: `vx-${v.id}`, checked: chosen.has(v.id), 'aria-label': `Export ${v.label}`,
        onChange: (e) => { e.target.checked ? chosen.add(v.id) : chosen.delete(v.id); renderBar(); } });
      return h('div', { class: `variant${current === v.id ? ' on' : ''}`, dataset: { id: v.id } },
        h('button', { class: 'vthumb', type: 'button', title: 'Preview this variant', onClick: () => preview(v) }, v.thumb || h('span', { class: 'ph' }, '…')),
        h('label', { class: 'vcap', for: `vx-${v.id}` }, box, h('span', {}, v.label)));
    }));
  }

  function renderBar() {
    const n = chosen.size;
    exportBar.replaceChildren(
      h('button', { class: 'btn', type: 'button', disabled: !variants.length, onClick: () => { variants.forEach((v) => chosen.add(v.id)); renderGrid(); renderBar(); } }, 'Select all'),
      h('button', { class: 'btn primary grow', type: 'button', disabled: !n || exporting, onClick: exportChosen }, icon('download', 14), n ? `Export ${n} (.zip)` : 'Export selected'),
      current ? h('button', { class: 'btn ghost', type: 'button', onClick: backToMine }, 'Back to mine') : null);
  }

  async function preview(v) {
    if (exporting) return;
    await actions.useMontage(montage);
    project.applyVariant(v, base);
    current = v.id;
    montage.seek(0);
    montage.play();
    renderGrid(); renderBar();
  }
  function backToMine() {
    if (!base) return;
    project.restore(base);
    current = null;
    montage.seek(0);
    renderGrid(); renderBar();
  }

  async function exportChosen() {
    const list = variants.filter((v) => chosen.has(v.id));
    if (!list.length || exporting) return;
    exporting = true; cancelled = false; renderBar();
    const files = [];
    const name = (montage.song?.name || 'music-video').replace(/[^\w\-]+/g, '_').slice(0, 40);
    try {
      for (let i = 0; i < list.length; i++) {
        if (cancelled) break;
        const v = list[i];
        project.applyVariant(v, base);
        current = v.id; renderGrid();
        status.textContent = `Exporting ${i + 1}/${list.length}: ${v.label}`;
        const r = await actions.record({ label: `Variant ${i + 1}/${list.length} · ` });
        if (!r || cancelled) break;
        files.push({ name: `${name}-${v.id}.${r.ext}`, data: r.blob });
      }
      if (files.length) {
        const blob = files.length === 1 ? files[0].data : await makeZip(files);
        actions.downloadBlob(blob, files.length === 1 ? files[0].name : `${name}-variants.zip`);
        toast(`Exported ${files.length} ${files.length === 1 ? 'video' : 'videos'}`);
      }
    } catch (err) {
      toast(err.message || 'Export failed', { error: true });
    } finally {
      exporting = false;
      project.restore(base);
      current = null;
      status.textContent = cancelled ? 'Export cancelled.' : 'Done. Your own version is back.';
      renderGrid(); renderBar();
    }
  }

  const cancelBtn = h('button', { class: 'btn ghost', type: 'button', onClick: () => { cancelled = true; actions.stopRecording(); } }, 'Cancel export');

  root.append(
    h('section', { class: 'section' },
      h('h3', { class: 'section-title' }, '/ MAKE A BATCH'),
      h('p', { class: 'meta' }, 'Each change is a new video. Pick what should vary; the song section, lyrics and format stay the same.'),
      countSel, ...varyToggles,
      h('label', { class: 'field' }, h('span', { class: 'ctl-label' }, 'Hooks'), hooksArea),
      h('button', { class: 'btn primary wide', type: 'button', onClick: () => generate().catch((e) => { status.classList.add('error'); status.textContent = e.message; }) }, icon('sparkle', 14), 'Generate variants'),
      status),
    h('section', { class: 'section' },
      h('h3', { class: 'section-title' }, '/ VARIANTS'), grid, exportBar,
      h('p', { class: 'meta' }, 'Videos are recorded in real time, one after another, so a batch takes as long as the part of the song times the number of variants.'),
      cancelBtn),
  );
  renderBar();
  return { el: root, reset() { variants = []; base = null; current = null; grid.replaceChildren(); renderBar(); } };
}
