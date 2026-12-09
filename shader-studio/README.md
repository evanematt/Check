# Shader Studio

A browser studio for transforming images with GLSL shaders. Vanilla JS + WebGL2, no build step, no dependencies.

## Run

ES modules need a web server (opening `index.html` from disk won't work):

```bash
cd shader-studio
python3 -m http.server 8000   # then open http://localhost:8000
```

## Layout

```
index.html              page shell (top bar · styles panel · stage · controls panel)
css/styles.css          all styling (design tokens at the top)
js/main.js              wiring: engine loop, actions, shortcuts, drag/drop/paste
js/renderer.js          WebGL2 pipeline: style shader -> FBO -> adjust pass -> canvas
js/state.js             store + undo/redo history
js/thumbs.js            renders every style on the current image for the left panel
js/images.js            sample images, file loading, preview sizing
js/shaders/             <- your shaders live here
js/ui/                  topbar, styles-panel, controls-panel, stage, dock, modals, components
```

## Adding a shader

1. Copy `js/shaders/_template.js` to `js/shaders/<name>.js` and edit it.
2. Import it in `js/shaders/index.js` and add it to `RAW_SHADERS`.

That's it. The tile + thumbnail, search, category grouping, Shuffle/Restyle, favourites, recipes and the
right-hand controls are all generated from the shader's metadata.

A shader is `{ id, name, category, tags, animated, params, fragment }`.

**Uniforms provided to every shader**

| Uniform | Meaning |
| --- | --- |
| `sampler2D u_image` | source image (mipmapped, y-up) |
| `vec2 u_resolution` | output size in px |
| `vec2 u_imageSize` | source image size in px |
| `float u_time` | seconds, scaled by the Motion speed |
| `float u_pxScale` | output px / preview px - multiply px values by it so 2x–4x exports match the preview |
| `vec2 u_mouse` | pointer over the canvas, 0..1, y-up |
| `in vec2 v_uv`, `out vec4 outColor` | 0..1 coordinates, y-up / the result |

**Accepted `fragment` formats** (auto-detected): a bare `void main()`, a Shadertoy-style
`mainImage(out vec4, in vec2)` (with `iResolution`, `iTime`, `iFrame`, `iMouse`, `iChannel0`), or a full
`#version 300 es` source used verbatim.

**`params`** become right-panel controls *and* uniforms (default `u_<id>`):

| `type` | GLSL | extra fields |
| --- | --- | --- |
| `range` | `float` | `min`, `max`, `step`, `default`, `unit` |
| `select` | `int` | `options: [{ value, label }]` |
| `toggle` | `bool` | |
| `color` | `vec3` | `default: '#rrggbb'` (the control has a picker and a hex field: `ff8800`, `#f80` and `#FF8800` all work) |
| `text` | none | `default`, `maxlength`. A text box; the value is not a uniform, it is read by the style's `overlay` function |

`section` groups controls under a `/ SECTION` heading; `randomize: false` excludes a param from Shuffle.
Compile errors are shown as a toast and logged to the console with the offending shader id.

Shared GLSL helpers (`luma`, `hash`, `blurLuma`, `sobel`) live in `js/shaders/lib.js`; interpolate them into a
fragment string with `${LUMA}${SOBEL}`.

**Styles included**

| Category | Styles |
| --- | --- |
| ASCII & Text | ASCII (procedural 5×7 glyphs), Letter Field (scattered A–Z letters, pixel texture in the darks) |
| Pixel & Blocks | Glyph Tiles, Pixel Squares (hollow squares), Pixel Sketch, Low Poly, Mosaic, Halftone Dots |
| Print & Ink | Dither (Bayer 2/4/8 + noise), Scribbles (hatching), Hope (3/4-tone poster) |
| Technical | Blueprint, HUD Overlay (heat-grid patches, target box, brackets, ruler, number readout) |
| Glitch & Stretch | Pixel Stretch (random boxes with stretched pixels, dash/dot pattern boxes, outlines, numbered labels), Pixel Dissolve (frame breaks into pixel blocks that fly away; animated), Motion Streak (linear/radial smear that drags highlights) |
| Silhouette | Silhouette Glitch (blocky smear growing out of the subject), Silhouette Fill (flat or dotted fill), Cursor Fill (subject filled with mouse-pointer arrows) |
| Glow & Signal | LED Matrix (round LEDs with bloom), Column Display (vertical-bar pixels with glow and detection boxes), Scan Relief (glowing scan lines lifted by brightness over a grid), Dream Glow (soft focus + haze), Hologram (animated), Chroma, CRT Signal (animated) |
| Camera & Tape | VHS Camcorder (editable on-screen text: camera, status, timecode, tape label, device, clock, date; plus tape distortion. Text size, margins and the tape effect all scale with the frame, and long text re-flows to fit) |
| Color & Tone | X-Ray, Thermal Map (5-stop gradient map with banding, solarize, edge heat), Heat Scan (cool-to-hot vertical gradient with defocus, speckle and grain) |

`original` is the passthrough used by "compare".

**Text and graphics in a style**: a style can define `overlay(ctx, { values, time, width, height, pxScale })`, which draws
with Canvas 2D (text, shapes) into a texture the shader reads as `uniform sampler2D u_overlay` (y-up, straight alpha). It is
redrawn when the values change; add `overlayKey(values, time)` for things that change by themselves (a running clock).
`vhs-camcorder.js` is the reference. Its font, VT323 (SIL OFL, see `fonts/OFL-VT323.txt`), is bundled.

**Silhouette styles** need a subject mask. Pick one in *Subject Mask*: auto (nearest of the four corner colours),
a key color, the image's alpha channel (upload a transparent PNG cut-out), or a dark/light brightness threshold.
Person cut-outs from busy photos need real segmentation, which isn't included.

`lib.js` also has a 3×5 digit font (`FONT3X5`), `bspRect` (random rectangles), `subjectMask` + `maskParams()` and `h11`/`h22` hashes.

## Music video (Music tab)

Left panel → **Music** builds a vertical (or 4:5 / 1:1 / 16:9) music video: a song, a stretch of it, and background clips cut on the beat.
Every shader style, the Adjust tab and Dual View then apply on top, and **Record** (video bar) exports the result **with the song's audio**.

- **Song**: upload MP3/WAV/M4A/OGG. The browser decodes it, finds the tempo and the beat grid (`js/music/beats.js`, tested in `tests/beats.test.mjs`)
  and picks the loudest stretch (a chorus or drop) starting on a bar line. Drag the highlighted window on the waveform to choose another part,
  or change its length (15-60 s). Gold markers are the beats. Fix a wrong tempo with ÷2 / ×2 or type a BPM; nudge the grid with *Beat offset*.
  Without a song you can still build a silent montage at a tempo you set.
- **Cuts**: cut every beat / 2 / 4 / 8 beats, clips in order or shuffled, hard cut or a flash on the beat.
- **Backgrounds** (library): **Bundled** (12 excerpts of NASA footage in `assets/clips`, sources and licence in `assets/clips/CREDITS.md`),
  **My clips** (your own videos, kept in the browser's IndexedDB) and **Stock** (search Pexels or Pixabay with your own free API key and add clips to
  My clips; credit and licence are saved with each clip). Tick the clips to use; the montage updates immediately.
- **Packs**: in *Bundled*, packs select groups of clips that go together (Solar, Deep space, Cool, Warm). In *Stock*, packs are sets of searches
  ("Violet hour", "Night drive", "Neon club"…): *use this pack* pulls the top vertical results of each search from Pexels / Pixabay with your key into My clips.
  Nothing is bundled, so nothing is redistributed.
- Add your own bundled clips by dropping files in `assets/clips` and listing them in `assets/clips/manifest.json` (`file`, `poster`, `duration`, `tags`).
- Clips are read into memory before use, so seeking works even on servers without Range support (e.g. `python3 -m http.server`).
- Stock requests go straight from the browser with your key (kept in `localStorage`). If a provider blocks browser requests, put them behind your
  own proxy and set it as *Base URL*. Tested against local mocks of both APIs, not the live ones.

### Text, templates and variants (Music tab)

- **Text pane**: paste lyrics (any language; Latin and Cyrillic fonts are bundled). They are timed on the beat grid of the chosen part of the song, or
  import **LRC / SRT** (word timestamps in enhanced LRC are used; the chosen part jumps to where the lyrics are), or, optionally, **transcribe the part with
  OpenAI Whisper** with your key (only that part is sent, mono 16 kHz, with word timings). *Lyrics offset* nudges the timing by hand.
  Six word styles (karaoke, one word, stack, caption box, outline, typewriter), four fonts, size, position, colours; plus a **hook**: a short text shown at the start.
  Lyrics and hook are drawn above the finished picture, so shader looks never distort them, and they are part of the recording and the PNG export.
- **Templates**: 12 finished looks by genre (House, Techno, Hip-hop, Pop, Rock, Indie, R&B, Electronic). One click sets cuts, picture style, lyric style, hook
  and clips; everything stays editable. They live in `js/music/templates.js`.
- **Variants**: generate 3-12 versions of the same part of the song that differ in hook, text style, footage, picture look and cut rhythm (your own hooks, one per line, or built-in ones).
  Click a thumbnail to preview it live, tick the ones you want and **export them all as one .zip** (recorded in real time, so it takes
  the length of the part × the number of variants). *Back to mine* restores your own version.
- **Safe zones** (Format section) overlay shows where Reels / TikTok / Shorts cover a 9:16 picture.
- Fonts: Inter, Oswald, Playfair Display, Caveat (SIL OFL, `fonts/OFL-lyric-fonts.txt`).
- `tests/lyrics.test.mjs` covers LRC / SRT parsing, automatic timing and word grouping (`node tests/lyrics.test.mjs`).

## Video

Upload (or drop / paste) an MP4, WebM or MOV: the video plays in a loop and **every shader style is applied to each frame in real time**.
A bar under the picture has play/pause (`Space`), a scrub slider, loop, and **Record**.

- Styles that are `animated` follow the **video clock** (`u_time` = `currentTime` × Motion speed), so e.g. *Pixel Dissolve*
  can start at second 2 of the clip and stays in sync when you scrub or loop. Use *Restart video* in the Motion tab.
- **Record** plays the video once from the start and records the rendered canvas in real time (MP4 where the browser can,
  otherwise WebM), then downloads it. It uses the preview size and has no audio. Streams without a duration (the built-in
  *Animated demo* in the Library) record for 8 seconds.
- Which formats play depends on the browser; if one doesn't, convert it to MP4 (H.264) or WebM.
- Heavy styles on large videos can drop frames; the render size is capped at 1600 px on the long side.

## Dual View (Adjust tab)

Shows the result twice, top/bottom or left/right: the normal render and its inverted twin, with an optional gap.
If the style has a toggle param with the id `invert`, the second panel is drawn with it flipped (so each style defines what
"inverted" means, e.g. Pixel Squares puts white squares over the blurred photo). Styles without one get their colors inverted.
Give a new style an `invert` toggle and Dual View picks it up automatically.

## AI restyle (Generative tab)

Left panel -> **Generative**. Describe a style (or click a preset such as *Low-poly 3D*), choose how closely to follow the photo
(Loose / Balanced / Strict) and press Generate. The model restyles the photo; the result is added to **Versions** and
becomes the working image, so you can switch back to **Realtime** and put any shader style on top. "Build on the current
version" feeds the last result back in for iterative edits.

Providers live in `js/ai/providers.js` (`gemini`, `openai`). Each is one `edit({ apiKey, model, baseUrl, prompt, image, signal })`
function that returns an image Blob, so adding another is a few lines. Model names are editable because they change often.

- Calls go **straight from the browser** with your own key, which is stored in `localStorage`. That is fine locally.
  For a shared or public deployment, put the calls behind your own proxy and set its address as *Base URL*.
- The photo is downscaled to 1024 px on its long side before sending.
- The hosted preview blocks outside requests, so the AI tab only works when you run the app yourself.
- Tested against a local mock of the Gemini API (request shape, errors, cancel, text-only replies), not against the live APIs.

## Shortcuts

`Ctrl/⌘+Z` undo · `Ctrl/⌘+Shift+Z` redo · hold `C` compare · `R` restyle · `S` shuffle · `0` fit · `+`/`-` zoom ·
scroll/pinch to zoom · drag to pan · double-click a slider to reset it · drop or paste an image to load it.
