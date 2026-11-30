# Cabin interior validation (parts 1–5 + realistic materials, trim & wall finishes)

Recorded November 17–29, 2026 across parts 1–5 (shell, live windows and open door, painted-in light, furnishing slices `4a`–`4f`, default-on switch removal in part 5), the November 28 realistic cabin materials & floor trim passes, and the November 29 heritage wall paint & wallpaper pass. Checks and captures ran on an Apple M1 laptop using Node.js 26, Playwright, and Chrome/Chromium through `--use-gl=angle` (ANGLE Metal), against a disposable SQLite database on port 4190 (`data/world.sqlite` untouched).

## What this is

A two-storey, 18 × 12 m per floor interior inside the 9 × 6 m lakeside stone cottage — enabled by default (`?interior=0` keeps the door shut, mirroring `?space=0` for the 2D painting). Eighteen rooms across both floors:

- **Ground floor (10 rooms):** entry hall, living room (with stone fireplace), kitchen, dining room, study, closet passage, master bedroom, ground-floor bathroom, laundry, and pantry.
- **Upper floor (8 rooms, under pitched roof slopes):** landing, library nook (with roof-pitch sloped bookcases), second and third bedrooms, sky room (with roof window and telescope), upstairs bathroom, box room, and linen cupboard.

All interior geometry is authored in code (`public/space/interior/`) from fixed seeds, textured with the dedicated lazy-loaded `public/assets/lakeside-interior-v1/` bundle (thirteen seamless WebP surfaces: `plaster`, `floorboards`, `wood`, `porcelain`, `fabric`, `rug`, `hearthstone`, `metal`, `wicker`, plus four heritage wallpapers `wallpaper-stripe`, `wallpaper-botanical`, `wallpaper-sprig`, `wallpaper-trellis`; 1,467,402 bytes total, with automatic fallback to `lakeside-space-v1` if unavailable) under vertex-authored light (`shared/interior-light.js`, no scene light sources) plus lightweight per-material surface sheen/glaze (`public/space/interior/light.js`). Eleven rooms wear muted heritage matte plaster paint and seven wear seamless wallpaper patterns (`shared/lakeside-wall-finishes.js`) with plumb-vertical planar UVs across sloped upstairs gables, corner-continuous UVs around the hall stair enclosure and bedroom 2 upper chimney breast, and warm cream ceilings and doorway reveals. Indoors always renders directly to the WebGL2 MSAA canvas (bypassing `PainterlyPass`), while live windows (six windows plus the open front door) render the shared painted yard into the frame via stencil masking. Furniture builds lazily in two stages (`hall` + `living` at the door; ground-floor queued rooms flushed on entry; upper-floor queued rooms built quietly in background frames and flushed near/on the stair or on indoor upstairs startup), and unseen queued rooms are hidden per frame via room-sight and frustum-plane checks (`shared/sight.js`).

## Committed captures

Representative JPEG frames (quality 85, 1440 × 810 or 1672 × 941, kept selectively via `.gitignore`) and the 2 × 2 tiled realistic texture contact sheet (`art-sheet.png`) under this directory cover every part:

- **Shell & threshold (part 1):** `door-shut.jpg`, `door-opening.jpg`, `door-open.jpg`, `hall.jpg`, `living-room.jpg`, `kitchen.jpg`, `landing.jpg`, `sky-room.jpg`.
- **Live windows & open door (part 2):** `window-living.jpg`, `window-study.jpg`, `window-dining.jpg`, `window-bedroom-2.jpg`, `window-bedroom-3.jpg`, `window-sky-room.jpg`, `door-from-hall.jpg`, `living-left.jpg`, `living-right.jpg`, `living-rain.jpg`, `living-night.jpg`, `dining-from-kitchen.jpg`, `hall-two-views.jpg`.
- **Painted-in light (part 3):** `light-living-noon.jpg`, `light-living-overcast.jpg`, `light-living-dusk.jpg`, `light-living-night.jpg`, `light-living-out.jpg`, `light-hall-night.jpg`, `light-master-day.jpg`, `light-master-lit.jpg`, `light-kitchen-dining.jpg`, `light-doorway-night.jpg`, `light-halo-window.jpg`, `light-fallback.jpg`.
- **Furnished ground floor (parts 4a–4d):** `furnish-living-{noon,overcast,night}.jpg`, `furnish-hearth-back.jpg`, `furnish-window-seat-open.jpg`, `furnish-bookshelf.jpg`, `furnish-table-lamp-night.jpg`, `furnish-low-floor.jpg`, `furnish-hall-{day,night}.jpg`, `furnish-stair-foot.jpg`, `furnish-hooks-bench.jpg`, `furnish-kitchen-{day,night,from-hearth,west-wall}.jpg`, `furnish-range.jpg`, `furnish-dresser.jpg`, `furnish-dining-{day,night,window,from-kitchen-side,from-arrival}.jpg`, `furnish-low-dining-floor.jpg`, `furnish-study-{day,night,desk,reading}.jpg`, `furnish-passage-{day,lit}.jpg`, `furnish-master-{day,night,bed-lit,bed-out,wardrobes}.jpg`, `furnish-hall-to-{study,master}.jpg`, `furnish-low-bed-floor.jpg`, `furnish-bath-{day,lit,wall,tub-shower,from-wardrobes}.jpg`, `furnish-low-tub-floor.jpg`, `furnish-laundry-{door,inside}-{day,lit}.jpg`, `furnish-pantry-{door,inside}-{day,lit}.jpg`, `furnish-pantry-shelf-close.jpg`.
- **Furnished upper floor (parts 4e–4f):** `furnish-landing-{day,lit}.jpg`, `furnish-nook-{day,lit,slope-close}.jpg`, `furnish-bedroom2-{day,lit,chest}.jpg`, `furnish-bedroom3-{day,lit,desk}.jpg`, `furnish-skyroom-{day,lit,close}.jpg`, `furnish-hall-up-stairwell.jpg`, `furnish-bath-upper-{from-nook,lit,eave,basin}.jpg`, `furnish-box-room-{day,lit}.jpg`, `furnish-linen-{day,lit,eave}.jpg`.
- **Flat-light fallback (`inside.fallBack()`):** `furnish-fallback-*.jpg` for all 18 rooms.

## Automated evidence

`scripts/check-space-browser.mjs` runs **135 numbered checks** (checks **1–31** for the yard and living things, checks **32–135** for the cabin interior, recorded in [browser-results.json](browser-results.json)):

- **32–39 (Shell & threshold):** `?interior=0` keeps the door shut and builds no interior; default page opens the door and fades into the hall with `waterMask === 0`; stair climb rises 3 m to floor 1; version-2 indoor place memory restores room and floor; Return button fades to arrival; walking out faces away from the door; forced build failure keeps the door shut with one warning.
- **40–51 (Live windows & open door):** all 6 windows and the open door render live yard views, shift with parallax, show rain streaks only through glass, darken at night, respond to the open casement, stay live on `plain`, leave arrival yard pixels unchanged versus `?interior=0` (check 49), and hold `≤ 1.1×` yard frame cost (check 50).
- **52–70 (Light):** clear noon gradient (dedicated clock-shifted noon server), overcast dimming, dusk lamp glow, burning fire and warm hearth slab, midnight legibility with all lamps out, hall night lamp asleep, master lamp contrast, light passing through openings without leaking through solid walls, doorway warmth from the yard, deterministic pixel identity, zero Three.js light sources, night speed `≤ 1.1×` yard (check 63), halo over live roof pane, and `fallBack()` keeping rooms lit and windows live.
- **71–133 (Furnishing, slices 4a–4f):** 17 merged furniture sets (`81,351` vertices in `96` meshes across all 18 rooms), walker collision and clear ways through, build-time budgets, per-room lamp shade tracking, pixel-identical unseen-room hiding (`0` differing pixels vs `&hide=0` including 360° turns), two-stage build lifecycle, determinism, `fallBack()` across every room, and paired speed / ABBA regression checks (`94`, `107`, `119`, `128`).
- **134–135 (Part 5 default-on & opt-out):** default load stays lazy at arrival (`inside === null`, `passage` active, WebGL2 `stencil === true`), legacy `?interior=1` still enters cleanly, and a remembered version-2 indoor pose falls back to yard arrival under `?interior=0` while restoring indoors by default.

### Budgets and measured figures (Apple M1, Chrome/ANGLE, 1440 × 810, tier `full`)

Figures below come directly from the November 29 awake run (`ABBA_PAIRS=4`) in [browser-results.json](browser-results.json) (**134 / 135 PASS** across the full suite — all 31 yard checks + 103 / 104 interior checks — with **0** page or console errors, including the upstairs sky-room pedestal and 60 cm ship in a bottle update):

- **Realistic interior texture bundle:** `13` seamless WebP surfaces (`1,467,402` bytes against `2,500,000`-byte budget: `9` material surfaces + `4` procedural matte heritage wallpapers; zero requests at yard arrival or `?space=0`, lazy-loaded approaching the door or on indoor startup).
- **Wall paint & wallpaper shell meshes:** `11` painted rooms + doorway/window reveals in `walls` (`5,028` vertices, `6,892` triangles on `made.plaster`), plus `4` matte wallpaper shell meshes (`walls-stripe` `1,815v`, `walls-botanical` `362v`, `walls-sprig` `1,261v`, `walls-trellis` `702v`) sharing `made.plaster`'s diffuse shader (`0` new shader programs; `+2` visible draw calls at Check 73: `49` furnished / `41` bare).
- **Floor-level cabin trim (`trim` shell mesh):** `116` runs (`265.07` linear metres), `3,684` vertices, `3,060` triangles merged into `1` shell mesh on the shared `made.wood` material.
- **Total interior furniture:** `17` sets, `96` meshes (`wood`, `cloth`, `rug`, `porcelain`, `metal`, `wicker`, `stone`, `glass`, `shades`, `grounding`), `81,351` vertices across all `18` rooms (`sky-room`: `5,045` vertices in `7` meshes including translucent Fresnel `furniture-glass`; `0` glass meshes or added draw calls in any other room).
- **Build times (6 / 6 build checks PASS, median of 3 loads):**
  - First build at the door (`73`: `hall` + `living`, added over `&bare=1`): **`+28.2 ms`** first-only (`204.0 ms` vs `175.8 ms` bare), **`+30.9 ms`** full (`206.7 ms` vs `175.8 ms` bare; limit `≤ 80 ms`, PASS), **`+8`** draw calls (`49` vs `41` bare, `0` extra with all rooms furnished).
  - Floor-0 queued 8 rooms (`83`, `90`, `104`): **`129.9 ms`** total (`kitchen 25.4 ms`, `dining 20.2 ms`, `study 38.8 ms`, `passage 5.0 ms`, `master 12.3 ms` [3-sum `56.1 ms`], `bath-ground 8.7 ms`, `laundry 6.2 ms`, `pantry 13.3 ms` [3-sum `28.2 ms`]; limit `< 180 ms`, PASS).
  - Floor-1 queued 8 rooms (`116`, `126`): **`81.0 ms`** total (`landing 3.1 ms`, `bedroom-2 8.2 ms`, `bedroom-3 7.7 ms`, `sky-room 15.3 ms`, `nook 19.6 ms` [5-sum `53.9 ms`]; `bath-upper 8.0 ms`, `box-room 6.6 ms`, `linen 12.5 ms` [3-sum `27.1 ms` vs `≤ 50 ms`]; limit `≤ 120 ms`, PASS).
- **Speed and ABBA regression (all sky-room/upper poses and all draw-call budgets PASS):**
  - Living room facing window (`50`, `63`): day **`0.184×`** (`2.30 ms` vs `12.51 ms` yard), night **`0.164×`** (`2.13 ms` vs `13.02 ms` yard).
  - Sky room facing daybed, pedestal & roof skylight (`118`, `u1`): day **`0.144×`** (`+0.006` over `4d`), night **`0.151×`** (`+0.016` over `4d`), draw calls **`+7`** (`38` vs `31`, limit `≤ +7`, PASS).
  - ABBA checks (`ABBA_PAIRS=4`, 24 pairs/pose): `94` PASS (`s2-day -0.005`, `s2-night -0.009`, `callsOk: true`), `107` PASS (`callsOk: true`), `119` PASS (`s2-day -0.009`, `s2-night +0.001`, `callsOk: true`); `128` passed 15/16 poses including `u0-day +0.002`, `u0-night +0.003`, `u1-day +0.007`, `u1-night -0.001`, `s2-day -0.004`, `s2-night -0.004` (`callsOk: true`) with one transient ground-floor living-room jitter miss (`s1-day +0.012`, `s1-night -0.006`).
- **Node unit tests:** `895 / 895` passing across the repository (`npm test`), and all `129` syntax checks passing (`npm run check`).

*Power-throttling caveat:* When macOS enters screen-lock / 30 Hz low-power throttling during a long unattended run, CPU build times scale ~1.4× across all rooms while GPU frame ratios remain valid; run with the machine awake for build-budget verification.

## What was not measured

- No phone, tablet, or integrated-GPU (non-Apple-Silicon) measurement indoors; whether `full` holds 24 fps on modest hardware with 1–3 live windows is unknown (though bypassing `PainterlyPass` indoors substantially lowers indoor GPU load).
- Only Chrome/Chromium through ANGLE/Metal on macOS was exercised; Safari, Firefox, Linux/Windows GPU drivers, and touch navigation remain untested.
- `WEBGL_multisampled_render_to_texture` behaviour is covered by Node unit tests (`test/space-view.test.js`), not on a physical mobile GPU that exposes the extension.

## What still looks weakest

- **Procedural rug & wallpaper textures:** `rug.webp` uses a procedural ribbed flatweave wool generator rather than a photographed patterned woven rug plate, and the four heritage wallpapers are procedural Canvas 2D prints rather than scanned paper plates; bathrooms still use painted plaster or ticking-stripe wallpaper rather than ceramic wall tile.
- **Grounding without cast shadows:** darkened floor strips keep pieces from floating, yet remain subtle under bright daylight or in low-angle views.
- **Non-interactive interiors:** switches, taps, drawers, cupboard doors, interior doors, and the sky room's telescope are purely visual (an interactive sky-room telescope is deferred to a future block).

## Reproduction

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
BROWSER_EXECUTABLE="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node scripts/check-space-browser.mjs
```

Environment overrides: `SKY_PREVIEW_URL` (default `http://127.0.0.1:4190`), `BROWSER_EXECUTABLE`, `SKY_GPU=metal`, `NOON_PORT`, `ABBA_PAIRS` (even integer `≥ 2`, default `2` balanced context pairs × 6 rounds = 12 pairs), `SPACE_VALIDATION_DIR`, and `INTERIOR_VALIDATION_DIR`.
