// Ready-made looks by genre. A template sets the cut rhythm, the picture style (shader + adjustments),
// the lyric style, a hook and which background clips to prefer (by tag).
//
//   look: { styleId, params: {..}, adjust: {..} }   (anything omitted keeps its default)
//   cuts: { everyBeats, order, transition }
//   text: partial lyric style (see DEFAULT_TEXT_STYLE)
//   hook: partial hook ({ on, text, mode, font, bg, color })
//   tags: preferred clip tags
export const GENRES = ['House', 'Techno', 'Hip-hop', 'Pop', 'Rock', 'Indie', 'R&B', 'Electronic'];

export const TEMPLATES = [
  {
    id: 'daybreak', name: 'Daybreak', genre: 'House', swatch: ['#ff9a5a', '#ffd84a', '#3a1c5c'],
    tags: ['sun', 'gold', 'warm'], cuts: { everyBeats: 4, order: 'shuffle', transition: 'flash' },
    look: { styleId: 'dream-glow', params: { radius: 30, intensity: 1.1, haze: 0.25, hazeColor: '#ffb27a' }, adjust: { saturation: 112, grain: 18, vignette: 20 } },
    text: { mode: 'stack', font: 'inter', color: '#ffffff', accent: '#ffd84a', y: 0.66 },
    hook: { on: true, text: 'play this at sunrise', mode: 'pill', font: 'oswald', bg: '#ffd84a', color: '#1b1205' },
  },
  {
    id: 'terrace', name: 'Terrace', genre: 'House', swatch: ['#ff5ea8', '#ffb3d1', '#2a0d3a'],
    tags: ['pink', 'purple', 'dreamy'], cuts: { everyBeats: 2, order: 'shuffle', transition: 'cut' },
    look: { styleId: 'chroma', params: { edge: 1.4, base: 0.55, spread: 1.4 }, adjust: { saturation: 120, grain: 12 } },
    text: { mode: 'karaoke', font: 'playfair', caps: false, color: '#fff3f8', accent: '#ff8ec4', y: 0.64 },
    hook: { on: true, text: 'summer, but louder', mode: 'big', font: 'playfair', bg: '#fff3f8' },
  },
  {
    id: 'voltage', name: 'Voltage', genre: 'Techno', swatch: ['#35e0ff', '#0a0f1a', '#d7f4ff'],
    tags: ['cyan', 'dark', 'blue', 'space'], cuts: { everyBeats: 1, order: 'shuffle', transition: 'flash' },
    look: { styleId: 'column-display', params: { cell: 9, glow: 1.4, boxOn: true, boxes: 0.5 }, adjust: { contrast: 12 } },
    text: { mode: 'word', font: 'oswald', color: '#d7f4ff', accent: '#35e0ff', y: 0.55 },
    hook: { on: true, text: 'no. this is not a loop', mode: 'pill', font: 'oswald', bg: '#35e0ff', color: '#03121a' },
  },
  {
    id: 'concrete', name: 'Concrete', genre: 'Techno', swatch: ['#f4f4f0', '#0a0a0c', '#8d8d94'],
    tags: ['dark', 'space', 'galaxy'], cuts: { everyBeats: 2, order: 'sequence', transition: 'cut' },
    look: { styleId: 'dither', params: { pixel: 3, levels: 3, mode: 0 }, adjust: { contrast: 8 } },
    text: { mode: 'box', font: 'oswald', color: '#f4f4f0', accent: '#ffffff', y: 0.7 },
    hook: { on: true, text: 'hard to explain. easy to feel.', mode: 'big', font: 'oswald', bg: '#f4f4f0' },
  },
  {
    id: 'gold-chain', name: 'Gold Chain', genre: 'Hip-hop', swatch: ['#ffb000', '#1a1305', '#ff5a1f'],
    tags: ['sun', 'fire', 'orange', 'gold'], cuts: { everyBeats: 2, order: 'shuffle', transition: 'flash' },
    look: { styleId: 'heat-scan', params: { top: '#ffd27a', bot: '#ff5a1f', glow: 0.6, grain: 0.5 }, adjust: { contrast: 10, vignette: 30 } },
    text: { mode: 'outline', font: 'oswald', size: 0.095, color: '#fff3d6', accent: '#ffb000', y: 0.62 },
    hook: { on: true, text: 'if you know, you know', mode: 'pill', font: 'oswald', bg: '#ffb000', color: '#1a1305' },
  },
  {
    id: 'block-party', name: 'Block Party', genre: 'Hip-hop', swatch: ['#ff3d6e', '#ffffff', '#111111'],
    tags: ['fire', 'red', 'orange'], cuts: { everyBeats: 1, order: 'shuffle', transition: 'cut' },
    look: { styleId: 'hope', params: { tones: 4 }, adjust: { grain: 10 } },
    text: { mode: 'karaoke', font: 'oswald', color: '#ffffff', accent: '#ff3d6e', y: 0.64 },
    hook: { on: true, text: 'run it back', mode: 'big', font: 'oswald', bg: '#ffffff' },
  },
  {
    id: 'candy', name: 'Candy', genre: 'Pop', swatch: ['#ff7ac8', '#ffe27a', '#7a5cff'],
    tags: ['pink', 'purple', 'dreamy', 'colorful'], cuts: { everyBeats: 2, order: 'shuffle', transition: 'flash' },
    look: { styleId: 'dream-glow', params: { radius: 22, intensity: 1.2, sat: 1.5, haze: 0.18, hazeColor: '#ffb0e0' }, adjust: { saturation: 125 } },
    text: { mode: 'karaoke', font: 'inter', color: '#ffffff', accent: '#ffe27a', y: 0.66 },
    hook: { on: true, text: 'pov: it is stuck in your head', mode: 'pill', font: 'inter', bg: '#ffe27a', color: '#2a0d3a' },
  },
  {
    id: 'sparkle', name: 'Sparkle', genre: 'Pop', swatch: ['#ffffff', '#ff9ed2', '#4a2a8a'],
    tags: ['gold', 'pink', 'sun'], cuts: { everyBeats: 4, order: 'sequence', transition: 'cut' },
    look: { styleId: 'led-matrix', params: { cell: 12, glow: 1.1, mode: 1 }, adjust: {} },
    text: { mode: 'typewriter', font: 'caveat', caps: false, size: 0.1, color: '#ffffff', accent: '#ff9ed2', y: 0.62 },
    hook: { on: true, text: 'wait for the chorus', mode: 'big', font: 'caveat', bg: '#ffffff' },
  },
  {
    id: 'static', name: 'Static', genre: 'Rock', swatch: ['#e8e8e0', '#1a1a1a', '#ff3b30'],
    tags: ['fire', 'red', 'dark'], cuts: { everyBeats: 2, order: 'shuffle', transition: 'cut' },
    look: { styleId: 'vhs-camcorder', params: { cam: 'CAMERA1', tape: 'LIVE TAPE', device: 'ROOM 4' }, adjust: {} },
    text: { mode: 'box', font: 'oswald', color: '#f1efe3', accent: '#ff3b30', y: 0.7 },
    hook: { on: true, text: 'recorded loud', mode: 'pill', font: 'oswald', bg: '#ff3b30', color: '#ffffff' },
  },
  {
    id: 'film-notes', name: 'Film Notes', genre: 'Indie', swatch: ['#d9b27c', '#3a2a1a', '#f4ead6'],
    tags: ['warm', 'gold', 'amber'], cuts: { everyBeats: 4, order: 'sequence', transition: 'cut' },
    look: { styleId: 'dream-glow', params: { radius: 16, intensity: 0.7, soft: 0.35, haze: 0.25, hazeColor: '#d9b27c', grain: 0.55 }, adjust: { saturation: 90, grain: 30, vignette: 35 } },
    text: { mode: 'stack', font: 'playfair', caps: false, color: '#f4ead6', accent: '#ffd9a0', y: 0.66 },
    hook: { on: true, text: 'we wrote this on the way home', mode: 'big', font: 'playfair', bg: '#f4ead6' },
  },
  {
    id: 'velvet', name: 'Velvet', genre: 'R&B', swatch: ['#c8643c', '#2a0f1a', '#ffd0a0'],
    tags: ['amber', 'gold', 'warm', 'purple'], cuts: { everyBeats: 8, order: 'sequence', transition: 'cut' },
    look: { styleId: 'dream-glow', params: { radius: 34, intensity: 1.0, hazeColor: '#c8643c', haze: 0.3 }, adjust: { saturation: 105, vignette: 40, grain: 14 } },
    text: { mode: 'karaoke', font: 'playfair', caps: false, color: '#fff0e0', accent: '#ffb27a', y: 0.66 },
    hook: { on: true, text: 'for the late hours', mode: 'big', font: 'playfair', bg: '#fff0e0' },
  },
  {
    id: 'pulse', name: 'Pulse', genre: 'Electronic', swatch: ['#3dff9a', '#02080a', '#52e6ff'],
    tags: ['cyan', 'blue', 'space', 'dark'], cuts: { everyBeats: 1, order: 'shuffle', transition: 'flash' },
    look: { styleId: 'scan-relief', params: { relief: 22, glow: 1.4 }, adjust: { contrast: 10 } },
    text: { mode: 'word', font: 'inter', color: '#d9fff0', accent: '#3dff9a', y: 0.55 },
    hook: { on: true, text: 'turn it up', mode: 'pill', font: 'oswald', bg: '#3dff9a', color: '#02120a' },
  },
  {
    id: 'prism', name: 'Prism', genre: 'Electronic', swatch: ['#ff5a1f', '#9be822', '#1f55d6'],
    tags: ['colorful', 'cyan', 'red', 'gold'], cuts: { everyBeats: 2, order: 'shuffle', transition: 'cut' },
    look: { styleId: 'thermal', params: { bands: 6, edge: 1.4 }, adjust: {} },
    text: { mode: 'outline', font: 'oswald', color: '#ffffff', accent: '#9be822', y: 0.62 },
    hook: { on: true, text: 'heat map of a feeling', mode: 'pill', font: 'oswald', bg: '#9be822', color: '#0a1204' },
  },
];

export const getTemplate = (id) => TEMPLATES.find((t) => t.id === id);

/** Footage packs: groups of bundled clips that go together (by clip id in assets/clips/manifest.json). */
export const BUNDLED_PACKS = [
  { id: 'solar', name: 'Solar', ids: ['sun-gold-closeup', 'sun-orange-flare', 'sun-surface', 'sun-amber', 'sun-purple-flare', 'sun-pink-flare'] },
  { id: 'deep-space', name: 'Deep space', ids: ['cosmic-web', 'nebula-drift', 'gold-galaxies', 'protostar-disk'] },
  { id: 'cool', name: 'Cool tones', ids: ['sun-cyan-closeup', 'sun-triple', 'cosmic-web', 'nebula-drift'] },
  { id: 'warm', name: 'Warm tones', ids: ['sun-gold-closeup', 'sun-orange-flare', 'sun-amber', 'protostar-disk', 'gold-galaxies'] },
];

/**
 * Stock packs: sets of search queries. "Use this pack" pulls the top vertical results for each query from Pexels or
 * Pixabay (with the user's own key) into My clips. Nothing is bundled, so nothing is redistributed.
 */
export const STOCK_PACKS = [
  { id: 'violet-hour', name: 'Violet hour', queries: ['purple sunset silhouette', 'dusk ocean waves', 'twilight city skyline', 'violet sky clouds'] },
  { id: 'night-drive', name: 'Night drive', queries: ['night highway lights', 'city traffic night', 'neon street rain', 'car tail lights'] },
  { id: 'nature-calm', name: 'Nature calm', queries: ['forest fog morning', 'ocean waves aerial', 'mountain clouds timelapse', 'river slow motion'] },
  { id: 'neon-club', name: 'Neon club', queries: ['neon lights abstract', 'laser lights dark', 'club crowd silhouette', 'colorful smoke'] },
  { id: 'golden-hour', name: 'Golden hour', queries: ['golden hour field', 'sunlight through trees', 'beach sunset warm', 'lens flare sun'] },
  { id: 'abstract-motion', name: 'Abstract motion', queries: ['abstract fluid gradient', 'ink in water', 'particles dark background', 'glitch abstract'] },
];
