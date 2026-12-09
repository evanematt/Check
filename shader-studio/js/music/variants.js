// Variants: many versions of the same song section that differ in the hook, text style, footage, look and cut rhythm.
// Pure logic (seeded), applied by Project.applyVariant().
import { TEMPLATES } from './templates.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULT_HOOKS = [
  'wait for the drop', 'pov: your new favorite song', 'turn this up', 'you needed to hear this', 'save this for later',
  'this one hits different', 'play it twice', 'not a loop. a feeling.',
];

/** Text presets variants can rotate through. */
export const TEXT_PRESETS = [
  { name: 'Karaoke / Inter', mode: 'karaoke', font: 'inter', caps: true, color: '#ffffff', accent: '#ffd84a' },
  { name: 'One word / Oswald', mode: 'word', font: 'oswald', caps: true, color: '#ffffff', accent: '#35e0ff' },
  { name: 'Stack / Playfair', mode: 'stack', font: 'playfair', caps: false, color: '#fff3f8', accent: '#ff8ec4' },
  { name: 'Caption box / Inter', mode: 'box', font: 'inter', caps: true, color: '#ffffff', accent: '#ffd84a' },
  { name: 'Outline / Oswald', mode: 'outline', font: 'oswald', caps: true, color: '#ffffff', accent: '#ff5a1f', size: 0.095 },
  { name: 'Typewriter / Caveat', mode: 'typewriter', font: 'caveat', caps: false, color: '#ffffff', accent: '#9be822', size: 0.1 },
];

const HOOK_MODES = [
  { mode: 'pill', font: 'oswald', bg: '#ffd84a', color: '#1b1205' },
  { mode: 'big', font: 'oswald', bg: '#ffffff', color: '#000000' },
  { mode: 'pill', font: 'inter', bg: '#ffffff', color: '#0b0b0d' },
  { mode: 'big', font: 'playfair', bg: '#fff3f8', color: '#000000' },
];

const uniqueLooks = () => {
  const seen = new Set();
  return TEMPLATES.map((t) => t.look).filter((l) => (seen.has(l.styleId) ? false : seen.add(l.styleId)));
};

/**
 * @param count     how many variants (3-12)
 * @param vary      { hook, text, footage, look, cuts }: which things change between variants
 * @param hooks     the user's hooks (falls back to DEFAULT_HOOKS)
 * @param clipIds   ids of the clips in use (variants with `footage` use different subsets and cut orders)
 */
export function makeVariants({ count = 6, vary = {}, hooks = [], clipIds = [], seed = 1 }) {
  const rnd = rng(seed * 104729 + 7);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const hookPool = (hooks.length ? hooks : DEFAULT_HOOKS).map((h) => h.trim()).filter(Boolean);
  const looks = uniqueLooks();
  const out = [];
  for (let i = 0; i < count; i++) {
    const v = { id: `v${i + 1}`, label: `Variant ${i + 1}`, parts: [] };
    if (vary.hook) {
      v.hook = { ...pick(HOOK_MODES), text: hookPool[i % hookPool.length], on: true };
      v.parts.push('hook');
    }
    if (vary.text) {
      const p = TEXT_PRESETS[i % TEXT_PRESETS.length];
      v.text = { ...p };
      delete v.text.name;
      v.parts.push(p.name);
    }
    if (vary.footage) {
      v.seed = 1 + Math.floor(rnd() * 9999);
      const n = Math.max(Math.min(3, clipIds.length), Math.ceil(clipIds.length * (0.5 + rnd() * 0.4)));
      v.clipIds = clipIds.slice().sort(() => rnd() - 0.5).slice(0, n);
      v.order = 'shuffle';
      v.parts.push('footage');
    }
    if (vary.look) {
      v.look = i === 0 && !vary.keepFirst ? looks[0] : looks[(i + Math.floor(rnd() * 3)) % looks.length];
      v.parts.push(v.look.styleId);
    }
    if (vary.cuts) {
      v.cuts = { everyBeats: pick([1, 2, 2, 4]), transition: pick(['cut', 'flash']) };
      v.parts.push(`${v.cuts.everyBeats}-beat cuts`);
    }
    v.label = `V${i + 1}${v.parts.length ? ' · ' + v.parts.slice(0, 3).join(' · ') : ''}`;
    out.push(v);
  }
  return out;
}
