// "Templates" pane: finished looks by genre. One click sets the cut rhythm, the picture style, the lyric style,
// the hook and the preferred background clips; everything stays editable afterwards.
import { h } from '../dom.js';
import { icon } from './icons.js';
import { toast } from './components.js';
import { GENRES, TEMPLATES } from '../music/templates.js';

export function createTemplatesPanel({ project, music }) {
  const root = h('div', { class: 'tpl' });
  let genre = 'All';
  const chips = h('div', { class: 'chips' });
  const grid = h('div', { class: 'tpl-grid' });

  const paintChips = () => chips.replaceChildren(...['All', ...GENRES].map((g) =>
    h('button', { class: `chip-btn${g === genre ? ' on' : ''}`, type: 'button', onClick: () => { genre = g; paintChips(); paintGrid(); } }, g)));

  function paintGrid() {
    grid.replaceChildren(...TEMPLATES.filter((t) => genre === 'All' || t.genre === genre).map((t) =>
      h('button', {
        class: `tpl-card${project.templateId === t.id ? ' on' : ''}`, type: 'button', title: `${t.name} · ${t.genre}`, dataset: { id: t.id },
        onClick: () => { project.applyTemplate(t, music.api); paintGrid(); toast(`Template “${t.name}” applied. Everything is still editable.`); },
      },
        h('span', { class: 'sw', style: { background: `linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[1]} 55%, ${t.swatch[2]})` } },
          h('span', { class: 'ttl', style: { color: t.swatch[2] } }, t.look.styleId.replace(/-/g, ' '))),
        h('b', {}, t.name),
        h('small', {}, `${t.genre} · cut every ${t.cuts.everyBeats} beat${t.cuts.everyBeats > 1 ? 's' : ''}`))));
  }
  project.addEventListener('change', () => { const on = grid.querySelector('.tpl-card.on')?.dataset.id; if (on !== project.templateId) paintGrid(); });

  root.append(
    h('section', { class: 'section' },
      h('h3', { class: 'section-title' }, '/ START FROM A FINISHED LOOK'),
      h('p', { class: 'meta' }, 'Pick your genre. A template sets the cuts, the picture style, the lyric style, a hook and the footage; change anything afterwards.'),
      chips, grid),
  );
  paintChips();
  paintGrid();
  return { el: root };
}
