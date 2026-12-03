# AGENTS.md: landing page "Намалюй мені рись"

Technical brief for an AI coding agent working on this project. The human-facing guide (Ukrainian) is `README.md`. Read this whole file before editing. Most "simple" visual changes touch two or three coupled places, and those couplings are listed below.

## 1. What this is

A charity colouring-book landing page: an interactive hero plus static content blocks (Roboneers × СЕНС). It is a static site with no build step and no package manager: plain HTML, CSS and JS. three.js 0.160.0 comes in through an import map from jsDelivr, and the fonts (Montserrat, Pangolin, Geist Mono) from Google Fonts. Headline font Mateur is licensed and not in the repo (see §9).

The scene is assembled from separate layers that match a reference composition (2000×1306). Back to front:

1. **Sky** (`assets/sky.webp`): night sky with an aurora, cover-fitted to the whole hero, plus canvas sparkles.
2. **Far dunes** (`assets/snow-dunes.webp`, transparent PNG-style WebP).
3. **Ground robot (НРК) with a lynx, left.** It stands *behind* the left drift.
   - Three DOM layers: `nrk-base.webp`, then `nrk-front.webp`, the garland light canvas, then the lynx sprite on top (9×4 frames, frames size-matched by the designer, 558×866 cells; the gaze follows the cursor).
   - A garland is drawn as SVG and throws warm light onto the robot, the lynx, the dunes and the left drift.
   - **On hover (or tap) the robot hops up out of the drift** (CSS transform) and settles back when the pointer leaves.
4. **Left drift** (`assets/drift-left.webp`), in front of the robot.
5. **Colouring book (WebGL, three.js),** one transparent canvas covering the hero. The book stands *behind* the right drift.
   - On hover, tap or focus it springs up and fully out of the drift, with a snow puff.
   - An info card opens beside it.
6. **Right drift** (`assets/drift-right.webp`), in front of the book, with **the book's garland** (`svg#driftGarland`) laid along its crest so it never covers the cover art. A warm point light in `book.js` (`garlandLight`) stands for it on the book.
   - **Snowfall** (`canvas.snowfall`, in `main.js`): three depth layers with wind and sway, in front of everything in the scene.
   - **Warm garland light on the snow:** `.dunes-light`, `.drift-left-light` and `.drift-right-light`, **multiply** tints clipped to each snow image (see §7).
7. **Info cards** (`.book-card`, `#nrkCard`, `#patchCard`): frosted panels with a title, copy from the brief and buttons «Детальніше» (`#book` / `#about`) and «Замовити» (`#order`).
8. **Header** (`.site-header`): a cream «sticker» pill (black outline, offset shadow) with the logo, four links, the pencil switcher and a lime «Замовити» button. Hides on scroll down, returns on scroll up (`main.js`).

The old full-scene heat-haze filter (`#warp`) is still defined in `index.html` but is **no longer applied** (it caused jank); its animation in `nrk.js` is disabled.

The UI language is Ukrainian. Keep all user-facing copy in Ukrainian.

## 2. Run and verify

```bash
python3 -m http.server 8000        # from this folder; file:// will NOT work (ES modules + GLB)
node tools/screenshot.mjs http://localhost:8000 ./shots   # needs `playwright` + chromium
```

`tools/screenshot.mjs` writes desktop (1440×900) and phone (390×844) shots:
- the resting state;
- the book hovered or tapped, with the card open;
- several cursor positions so the lynx's gaze can be checked.

**Always look at those shots after a visual change.** To check the robot's hop, hover the robot (§7). Headless Chromium needs `--use-gl=angle --use-angle=swiftshader` for WebGL, and the script already passes those flags.

There are no automated tests. "Done" means the screenshots look right at both sizes, the console has no errors, and the page doesn't scroll sideways.

## 3. File map

| File | Responsibility |
|---|---|
| `index.html` | DOM structure and layer order, import map, SVG filter defs (`#boil0-2` title wobble; unused `#warp`), the three cards (book, robot, patch), header |
| `styles.css` | All styling. The composition frame and drift/robot placement variables live on `.hero`. The portrait override is `@media (max-aspect-ratio: 4/5)`; the header collapses at 720 px |
| `book.js` (ES module) | three.js: book, lights, halo, snow puff, colour grading, placement against the right drift, hover/tap/keyboard interaction, card positioning, animation loop |
| `nrk.js` (classic script, deferred) | Lynx gaze, garland SVG construction, garland light maps (`paintLight`), robot hover/tap hop (disabled on phones) |
| `main.js` (classic script, deferred) | Canvas sparkles, snowfall, and the patch's hover/tap hop + 360° spin |
| `games.js` (classic script, deferred) | Two mini-games in `#book` (tabs; the colouring tab is open by default — the story tabs in main.js are scoped to `#about` so they never hide the game panes): colouring (`#colorCanvas`: flood fill on the line art `assets/coloring-spread.png` (first spread, pages 4–5, rasterised from the .ai at 2000 px; walls = luma < 200), filled with a marker zig-zag scribble in the chosen colour (Сенс Christmas-card style); the same spread is used inside the opened 3D book in `models3d.js`, left half on the cover's inside, right half on the page block), maze (`#mazeCanvas`: 11×8 recursive-backtracker maze, the player presses on the НРК at the start and draws ONE continuous line through the corridors to the exit at bottom-right; touching a wall or lifting the pointer resets the line, dragging back erases it, arrow keys/WASD extend it; the pointer path is sampled in 0.2-cell steps so fast strokes can't skip walls) |
| `boil.js` (classic script, deferred) | Hand-drawn "boiling" pencil lines that follow the outline of the robot (a traced silhouette, `NRK`) and of the book (its projected cover outline, `window.__bookOutline` from `book.js`). Drawn with grainy soft-pencil dabs every frame so they follow the hops, re-jittered at 8 fps across 3 drawings. Two canvases, `.boil-nrk` and `.boil-book`, each sits just behind its drift so the lines sink into the snow with the object |
| `tools/screenshot.mjs` | Verification screenshots (Playwright) |

## 4. Layer and stacking order

Everything visual is inside `.scene` (`position:absolute; inset:0; z-index:0`, no filter). Inside it, **stacking is by DOM order**, with no z-indexes:

```
.sky  →  .hero-sparkles  →  .ground [ img.dunes → .dunes-light ]
      →  .ground.ground-left [ .nrk-spill → .nrk → canvas.boil-nrk → img.drift-left → .drift-left-light ]
      →  canvas.book-scene  →  canvas.boil-book
      →  .ground [ .patch → img.drift-right → .drift-right-light → svg#driftGarland ]
      →  canvas.snowfall
```

Outside `.scene`, so not distorted:
- `.book-hit` (z 2): an invisible focus target for keyboard users, repositioned over the book every frame;
- `.book-card` (z 3);
- `.site-header` (z 10), which is outside `.hero` entirely.

## 5. Coordinate systems (most bugs come from mixing these)

1. **Composition frame (`.ground`):** the reference composition is 2000×1306 (`--frame-ratio: 1.5314`).
   - Every `.ground` box is `width: var(--gw)`, with that aspect ratio, bottom-aligned and centred (`left: var(--gx)`).
   - On landscape screens `--gw = max(100vw, 100svh·ratio)`. The frame covers the screen and only sky gets cropped.
   - On portrait screens `--gw: 230vw`, and the drifts are pulled towards the centre so both the robot and the book are visible.
   - Everything inside `.ground` is placed in **% of the frame**. These values were measured by feature-matching the layers against the reference composition:
     - dunes: `left -10.47%, top 17.15%, width 131.5%`;
     - left drift: `--dl-x / --dl-y / --dl-w`;
     - right drift: `--dr-x / --dr-y / --dr-w`.
2. **Robot box:** `.nrk` is placed *relative to the left drift*: `left = --dl-x + --nrk-dx`, `top = --dl-y + --nrk-dy`, `width = --nrk-w`. Move the drift and the robot follows it.
3. **Robot space:** 1274×1517 px, the native size of the НРК images.
   - Garland strands (`STRANDS` in `nrk.js`) and the lamp list for the light maps are in this space.
   - The lynx box is `left 32.564%, top 16%, 32.547% × 50%` of the robot box.
   - The spill canvas spans −70 %…170 % × −45 %…145 % of the robot box.
4. **three.js world:**
   - The book's pivot is at the origin, which is the book's "snow line"; Y is up.
   - `layout()` in `book.js` reads the **right drift image's on-screen rect** and puts the origin at `PLACE.fx/fy` (fractions of that image).
   - It sizes the book with `camera.zoom`, so the visible height is about `PLACE.size × drift width`. It positions it with a **lens shift** (projection matrix elements `[8]` and `[9]`) and then updates `projectionMatrixInverse`, which raycasting needs.

## 6. Coupled values (change them together)

| If you change… | …also change |
|---|---|
| The reference composition or any layer image | Re-measure that layer's box in % of the 2000×1306 frame (feature-match it against the composite, e.g. OpenCV SIFT and `estimateAffinePartial2D`), then update the CSS variables |
| Left drift box (`--dl-*`) | The robot follows automatically. Check that its wheels are still hidden behind the drift's crest, using `--nrk-dy` |
| Right drift box or image | Book `PLACE.fx/fy/size` in `book.js`. The book's straight bottom edge (the clip at `SNOW_Y`) must stay hidden behind the drift's top edge, including where the drift slopes down |
| `BURY`, `HOP` (`book.js`) | `HOP` must lift the book's base above the drift's crest. Check that the book's top doesn't leave the screen when it is out |
| Robot hop height (`.hero.nrk-up` `translateY`) | The hit area in `nrk.js` (`overRobot`) ignores the part hidden by the drift. Keep it in sync if the robot's position changes a lot |
| Lynx sprite sheet | `.nrk-lynx` box percentages, `COLS/ROWS` in `nrk.js`, `background-size`/`mask-size` `900% 400%` (both in `.nrk-lynx` and `.nrk-lynx::before`) |
| Cards | Book card: `positionCard()` in `book.js`. Robot and patch cards (`#nrkCard`, `#patchCard`) use the shared `window.HoverCard` helper in `main.js` (same placing rules, follows the object every frame); opened from `nrk.js` and the patch block in `main.js`. Card markup or size: `positionCard()` in `book.js` measures `offsetWidth/Height`. It places the card right, then left, then above the book |

## 7. Invariants and gotchas

- **`mix-blend-mode` only blends inside the nearest isolated group.** `filter`, `opacity < 1`, `transform`, `z-index` stacking contexts and `mask` all isolate.
  - `.ground` boxes deliberately have **no** z-index, filter or transform, so `.nrk-spill` and `.drift-left-light` (screen-blended) can blend with the dunes behind them.
  - Don't add `filter`, `opacity` or `transform` to `.ground`.
- **The robot hop is CSS.** `nrk.js` toggles `.hero.nrk-up`, which translates both `.nrk` and `.nrk-spill`. The robot has `pointer-events:none` because the WebGL canvas is above it, so hover is hit-tested in JS against `.nrk-body`'s rect, ignoring the bottom part hidden by the drift. On touch, a tap makes it hop for about 1.4 s.
- **The book hides behind an image, not 3D snow.** Book materials are clipped at `y > SNOW_Y`. The drift image in front must cover that cut. The puff starts below the crest, so it rises over it.
- **Additive blending does not show on the transparent WebGL canvas.** Use normal alpha blending for any glow drawn there.
- **The book's hit area and the card position use `bookHolder`** (the model only), never `pivot`.
- **Garlands are built by one function,** `buildGarland(id, strands, k)` in `nrk.js`. Strand points are in the SVG's own units: 1274×1517 for the robot, 1660×580 for the drift. `k` scales bulbs, glows and spacing so both garlands keep the right perspective: the drift is in the foreground, so it uses 1.4 (bulbs about 3.4× the robot's on screen). The drift strand follows the measured crest of `drift-right.webp` plus about 40 units. Re-measure it if that image changes.
- **Warm light on white snow must be a multiply tint**, not `screen`: screen over white stays white, and over the dark sky it paints an orange halo. The snow-light layers' gradient centres are computed in CSS from the layout variables (`--dl-*`, `--nrk-*`, `--dr-*`), so they follow the robot and the book on every breakpoint. Keep them in sync if you change how the book is placed (`PLACE.fx`).
- **Grading is injected** with `onBeforeCompile`, replacing `#include <dithering_fragment>`, which runs after the sRGB conversion. So the maths is in display sRGB, the same as CSS filters.
- **Garland light maps are additive canvases** with ~45 lamps. Per-lamp alphas look tiny (0.02–0.1) on purpose: higher values saturate to yellow-white or paint a large orange halo on the sky.
- **The lynx sprite** was repaired. The original cut-out had holes and ragged edges, so its mask was closed, filled, smoothed and feathered (~2 px inward), and the edge colours were inpainted from the interior to remove the old background fringe. Check any replacement sheet for holes, because they show as flicker when the head turns.
- **Accessibility:**
  - Respect `prefers-reduced-motion`. The CSS turns off animations, transitions and the warp; the JS skips the book's spring, idle nudges and the warp animation.
  - Keep the card reachable by keyboard: Tab to `.book-hit` opens it, Esc closes it.
- **Performance:**
  - Hero loops are gated by `heroOn()` and `HERO_DPR` from `perf.js` — keep new hero animations behind the same gate.
  - The lynx sheet is 1.6 MB, the heaviest asset.

## 8. Tuning knobs (quick reference)

| What | Where |
|---|---|
| Layer boxes (dunes, drifts) | `styles.css` → `.dunes`, `.hero { --dl-*, --dr-* }` |
| Robot position and size (relative to the left drift) | `styles.css` → `.hero { --nrk-dx, --nrk-dy, --nrk-w }` (plus the portrait override) |
| Robot hop height and feel | `styles.css` → `.hero.nrk-up .nrk` `translateY(-16%)` and its `transition` curves |
| Book position and size (relative to the right drift) | `book.js` → `PLACE.wide` / `PLACE.narrow` (`fx`, `fy`, `size`) |
| Bury depth, hop height, lean | `book.js` → `BURY`, `HOP`, `LEAN` |
| Book hop feel | `book.js` → `tick()`, `const k = 140, c = 13` |
| Idle "nudge" of the book | `book.js` → `nudgeAt` (6–9 s) |
| Card open/close delays | `book.js` → `scheduleClose` (280 ms), hide after close (400 ms) |
| Book lights and halo | `book.js` → `key`, `rim`, `bounce`, hemisphere, `glow` (on hover), `backGlow` |
| Lynx gaze sensitivity | `nrk.js` → `reach`, the smoothing `k`, idle wander |
| Garland path | `nrk.js` → `STRANDS` (robot space) |
| Garland brightness and flicker | `styles.css` → `.nrk-garland .bulb/.halo/.bloom`, `@keyframes twinkle`, `garland-flicker` |
| Garland light on the robot | `nrk.js` → `paintLight()` |
| Garland light on the snow (both garlands) | `styles.css` → `.dunes-light`, `.drift-left-light`, `.drift-right-light` |
| Book's garland on the drift (path, size) | `nrk.js` → `buildGarland('driftGarland', …, 1.4)` points and size factor; its light on the book: `book.js` → `garlandLight` |
| Pencil lines (colour, speed, thickness, dash layout) | `boil.js` → `INK`, `FPS`, `DRAWINGS`, thickness `T` in `frame()`, `layout(seed, closed, dash, gap)` per target. If the robot/lynx art or the lynx box changes, re-trace `NRK` (alpha of base + front + a middle lynx frame, closed with a large kernel) |
| Patch / robot float while up | `styles.css` → `.patch.is-up .patch-float`, `.hero.nrk-up .nrk-body` (`float-bob`) |
| Patch (position, size, hop, spin) | `styles.css` → `.patch` (placed in the right drift's frame: `--size`, `left`, `top`), `.patch.is-up` `translate`, `@keyframes patch-spin`; two faces `patch-front/back.webp` with `backface-visibility` |
| Snowfall (density, speeds, sizes, wind) | `main.js` → the snowfall block: `LAYERS`, the density cap in `seed()`, `wind` in `loop()` |

## 9. Content still to fill in

- Card description (`.book-card-text`) is placeholder text.
- The order button in `#order` is a placeholder (`data-todo="order-link"`); every other CTA points to `#order`.
- The card title is an outlined SVG from the design (`assets/book-card-title.svg`). To change the wording, re-export it from the design file.
- The logo is a raster PNG, recoloured white from the supplied file. A vector logo would be better.
- Below the hero (static HTML/CSS + small tab JS in `main.js`), in the Roboneers website's language (black / light-grey bands, square corners, one blue `--rb-blue`, Geist + Geist Mono labels) but softer and non-technical: sections follow the copy brief (Google Doc «Лендінг розмальовки»): «Це більше, ніж просто розмальовка» — intro + story tabs (`#about`); «Кожна розмальовка наближає Рись до фронту» — who we help, medical service «Ульф» (`#help` banner); «Що чекає на тебе всередині?» — five fact stickers (`.rb-inside`) + book/patch cards + set bar at 500 ₴ (`#book`/`#buy`), games, where to buy, two-column note; «Твоя Рись уже чекає!» — how to order (`#order`, steps + order card); FAQ; footer. Every main CTA points to `#order`. The order button there is a placeholder (`data-todo="order-link"`, href="#") until the order link (form / monobank jar of БФ «Вовки Да Вінчі») is supplied — no on-page form by design. Styles are the `rb-` classes under "Below the hero" in `styles.css`. Placeholders: `.tbd` (dashed value) and `.tbd-text` (italic). Facts come from the book's back cover.

## 10. Conventions

- **No build step, no frameworks.** Keep it that way unless the human asks.
- **Pinned CDN versions** (`three@0.160.0`). Don't use floating versions.
- **CSS:** placement variables on `.hero`, section banners (`/* ───────── … ───────── */`), overrides in media queries next to the section they change.
- **JS:** small comment banners per subsystem. Explain *why* in comments, not what.
- **Visual changes:** verify with `tools/screenshot.mjs` at both sizes before handing back. Describe what you checked.


Note: there is no colour grading on the robot, lynx, book or patch any more. They show their original colours.


Сенс layer: on top of the Roboneers bands, the `Сенс layer` block in `styles.css` adds the bookstore's identity: lime `--sens-lime`, green `--sens-green`, red `--sens-red`, cream `--sens-cream`; tilted white/lime/red sticker titles (`.sens-sticker`, Oswald caps); the hand-drawn marker headline (`.sens-hand`, Pangolin); scribbled SVG star doodles (`--doodle-*`); the green banner (`.sens-banner`); and the red-framed cream FAQ band. Sections clip horizontal overflow so doodles can't widen the page.

Hero copy: `.hero-copy` (headline in the Сенс marker face, lede, two buttons) sits over the empty sky, outside `.scene` so it is not distorted; only the buttons take pointer events so the objects underneath stay hoverable.

Fonts: titles use `--title` = "Mateur" (a paid font — @font-face at the top of `styles.css` loads `assets/fonts/Mateur.woff2|woff|otf|ttf` once the licensed file is dropped in; until then a 404 for it shows in the console and titles fall back to Pangolin). Body text uses Montserrat (`--sans`, `--rb-sans`). Geist Mono stays for small labels.

The book and the patch are sold as one set: `#book` shows both cards joined by a `.rb-plus`, with a single `.rb-set` order bar (one price, one «Замовити комплект» link). Hero, patch card, FAQ and footer copy say «комплект».

Snow dots: `snow-dots.js` replaces the look of the three snow images (`img.dunes`, `img.drift-left`, `img.drift-right`) with a canvas of the same classes right after each one: a coloured halftone of round dots on a regular grid (7 px, 5 px on phones): a dark base square per cell in the snow's own colour and a lighter circle on top whose radius follows the layer-normalised brightness (pin-pricks in shadow, overlapping circles in highlights), fully opaque so nothing shows through the front drifts. Dots within 130 px of a *moving* cursor are pushed aside (max 12 px; the push fades ~1 s after the cursor stops) and spring back; a layer only reacts when the cursor is on its own snow. The dark base under the dots is the snow image itself darkened (`L.baseCanvas`), so edges follow the image's smooth outline; cells on the outline (alpha < 200) get no dot; only the dirty region is redrawn. The source images stay in the DOM with `.snow-src { visibility: hidden }` because nrk.js/book.js and the CSS light masks measure/use them — don't remove them. Tuning: `RADIUS`, `PUSH`, cell size and the dot radius curve in `layout()`, base/light colour factors.

Hop burst: `window.snowBurst(x, y, width, strength)` (client px, defined in `snow-dots.js`) kicks the dots around that point outwards and up and throws a spray of flakes drawn on `canvas.snow-spray`. It is called when the robot rises (`nrk.js` `setUp`), the book opens (`book.js` `setOpen`) and the patch rises (`main.js`).

Pointer coordinates: compare `e.clientX/Y` (via `window.pointerXY`) with `getBoundingClientRect()` — both are in the same units even when the page is CSS-zoomed. Canvases must be sized from their own `clientWidth/Height` (CSS px) and the pointer converted with `(x - rect.left) * clientWidth / rect.width`; mixing rect sizes with CSS px is what made the snow hole drift away from the cursor at non-100% scale. Don't use `offsetX` (scaled differently under zoom).

Boiling titles: `.hero-title, .rb-title, .sens-hand, .obj-card-title, .rb-banner-title, .rb-card-tab` cycle through three SVG displacement filters (`#boil0-2` in `index.html`, different turbulence seeds, scale 3.2) every 125 ms via `@keyframes boil` with `steps(1)` — a hand-drawn wobble like old animation. Dotted trail: `trail.js` draws snow-coloured dots on the fixed `canvas.dot-trail` along a lagging head that follows the cursor, only while the cursor is below the hero; dots scatter sideways then fall and sway like snow (SPACING, LIFE, LAG at the top). The canvas is z-index 0 *behind* the content: hero and below-hero sections are z-index 1 and the dark bands/footer are transparent (body is black), so cards and panels cover the trail. Both are off with reduced motion.

Cursor: the whole page uses the supplied pencil drawing as the cursor (`assets/cursor-pencil.svg`, 64×58 (the largest size browsers reliably accept), tip at top-left = hotspot 3 3; a white halo keeps it visible on dark backgrounds; original art in `assets/pencil-source.svg`). Elements that set `cursor: pointer` keep the hand.

Set cards: the book and patch images are live 3D viewers (`models3d.js`, three.js): the book is built from boxes (front cover hinged at the spine; outside = `book-cover-front.webp`, inside = page 1 placeholder drawn on a canvas, page block top = `coloring-spread.png` as page 2, back = `book-cover-back.webp`) and opens with the «Відкрити» button; the patch is a thin cylinder with `patch-front/back.webp` on its caps. Drag to turn; slow idle spin; renders only on screen; falls back to the `<img>` without WebGL. Replace the page-1 placeholder and `coloring-spread.png` with the real first spread.
Story share: «Поділитись в Instagram Stories» renders a 1080×1920 PNG of the coloured page; where the browser can share files (phones) it opens the share sheet, otherwise a modal shows the image to save. The reaction mini-game was removed; the hero has «Замовити розмальовку» (→ #order) and a «донат 500 грн» badge.

Mini-games are tabs (`.rb-game-tabs`, panes `#gpane1/2`, logic in `main.js`). «Де купити наживо» (`#where`) lists places to buy in person — two Сенс bookshops (addresses are placeholders) and two placeholder cafés. Clicking the 3D book (without dragging) opens/closes it.

Story image: `storyBlob()` in `games.js` draws the supplied Instagram template at 1080×1920 (navy, double blue frame, lime «Благодійна розмальовка» slips, logo, the coloured page, «Поділись своїм результатом та донатом!», «500 грн», charity.roboneers.com pill, star doodles). The button opens the system share sheet with the image (Instagram → Stories) where the browser supports file sharing; otherwise the modal shows the image to save, with an «Відкрити Instagram» link. A web page cannot open the Stories composer directly (Instagram's stories deep link only works from native apps).

Cards sit above everything in the hero (`.book-card` z-index 8 > `.hero-copy` 4) and are nearly opaque; while any card is open `main.js` adds `.hero.card-open`, which fades the hero headline to 12%.

Patch try-on (`models3d.js`): «Приміряти» (or a click on the patch viewer) lazily loads `assets/pouch.glb` (the supplied pouch, compressed with gltf-transform: meshopt geometry + 1024 px webp textures, so GLTFLoader needs `setMeshoptDecoder`), grows it in behind the patch and flies the patch onto the velcro field (`VELCRO` = centre/front face/diameter in model units, `POUCH_SCALE` = 7). «Зняти» reverses it. The artifact copy has no binary files: it defines `window.POUCH_DATA_SRC = 'pouch-data.js'`, a script with the GLB as base64 (`window.POUCH_GLB`). The opened 3D book moves the camera in so the spread fills the card (distance computed from the canvas aspect).

Header: sticker style (cream, 3px black outline, offset shadow, lime CTA, dark logo via `filter: brightness(0)`); `main.js` adds `.is-hidden` while scrolling down past 80px and removes it on scroll up / focus.

Colouring game: one portrait page (`assets/coloring-page.png`, page 4 cut from the first spread, 1400×2000) inside `#colorStage`; zoom with +/− buttons, ctrl/trackpad pinch or two-finger pinch on touch, drag to pan when zoomed; a short tap fills (taps are detected on pointerup, so drags/pinches never fill). The 3D book still uses `assets/coloring-spread.png`.
Maze: 11×8 on wide screens, 7×10 (portrait canvas) at ≤640px, regenerated when crossing the breakpoint.

Performance (`perf.js`, loaded first): `heroOn()` is false when the hero is off screen or the tab is hidden — the hero loops (snow-dots, snowfall, boil, lynx gaze, WebGL book render) skip their work then. `HERO_DPR` caps canvas/WebGL resolution (1.25 on phones, 1.75 on desktop). `.lowpower` (phones/touch) turns off the per-frame title boil filter and thins the snowfall. The animated full-scene `#warp` SVG filter was removed — it was the main source of jank.

Hero layout (latest): headline block is smaller (title clamp(40px, 5.6vw, 82px), phones clamp(32px, 9.4vw, 46px)); book placed at `PLACE.wide.fx 0.58` / `narrow.fx 0.64` with `BURY -0.02` so the cover is almost fully above the drift; patch x is `--patch-fx` (0.34 of the right drift, 0.8 on tall screens). With `window.LOWPOWER` (phones/touch) the book, robot and patch ignore taps — they are scenery only.

Touch vs mouse: an inline script in `<head>` sets `window.TOUCH` (`(hover: none) and (pointer: coarse)`) and `html.touch` / `html.mouse` before first paint. Copy that differs uses `<span class="t-mouse">…</span><span class="t-touch">…</span>`; maze messages in games.js branch on `window.TOUCH`. On touch the pencil switcher and cursor trail are hidden. On ≤640px the colouring palette is one sticky row above the picture.
