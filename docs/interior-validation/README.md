# Cabin interior validation (parts 1–5 + realistic materials, trim & wall finishes)

Recorded November 17–December 2, 2026 across parts 1–5 (shell, live windows and open door, painted-in light, furnishing slices `4a`–`4f`, default-on switch removal in part 5), the November 28 realistic cabin materials & floor trim passes, the November 29 heritage wall paint, wallpaper, study instruments & sky-room ship-in-a-bottle passes, the November 30 upstairs sky-room Explorer's Observatory pass, and the December 2 dark-stained timber door frames and cased openings pass. Checks and captures ran on an Apple M1 laptop using Node.js 26, Playwright, and Chrome/Chromium through `--use-gl=angle` (ANGLE Metal), against a disposable SQLite database on port 4190 (`data/world.sqlite` untouched).

## What this is

A two-storey, 18 × 12 m per floor interior inside the 9 × 6 m lakeside stone cottage — enabled by default (`?interior=0` keeps the door shut, mirroring `?space=0` for the 2D painting). Eighteen rooms across both floors:

- **Ground floor (10 rooms):** entry hall, living room (with stone fireplace), kitchen, dining room, study, closet passage, master bedroom, ground-floor bathroom, laundry, and pantry.
- **Upper floor (8 rooms, under pitched roof slopes):** landing, library nook (with roof-pitch sloped bookcases), second and third bedrooms, sky room (with roof window and telescope), upstairs bathroom, box room, and linen cupboard.

All interior geometry is authored in code (`public/space/interior/`) from fixed seeds, textured with the dedicated lazy-loaded `public/assets/lakeside-interior-v1/` bundle (fifteen WebP textures: `plaster`, `floorboards`, `wood`, `porcelain`, `fabric`, `rug`, `hearthstone`, `metal`, `wicker`, four heritage wallpapers `wallpaper-stripe`, `wallpaper-botanical`, `wallpaper-sprig`, `wallpaper-trellis`, and two clamped 2048 × 2048 atlases for the sky room and wall pictures, totalling 2,384,368 bytes across all fifteen files) under vertex-authored light (`shared/interior-light.js`, no scene light sources) plus lightweight per-material surface sheen/glaze (`public/space/interior/light.js`). Eleven rooms wear muted heritage matte plaster paint and seven wear seamless wallpaper patterns (`shared/lakeside-wall-finishes.js`) with plumb-vertical planar UVs across sloped upstairs gables, corner-continuous UVs around the hall stair enclosure and bedroom 2 upper chimney breast, and warm cream ceilings and doorway reveals. Indoors always renders directly to the WebGL2 MSAA canvas (bypassing `PainterlyPass`), while live windows (six windows plus the open front door) render the shared painted yard into the frame via stencil masking. Furniture builds lazily in two stages (`hall` + `living` at the door; ground-floor queued rooms flushed on entry; upper-floor queued rooms built quietly in background frames and flushed near/on the stair or on indoor upstairs startup), and unseen queued rooms are hidden per frame via room-sight and frustum-plane checks (`shared/sight.js`).

## Wall pictures, December 12, 2026

[The hanging schedule](../superpowers/specs/2026-12-12-cabin-wall-art-design.md#hanging-schedule) identifies all 22 works. The saved views of the [library nook](picture-nook.jpg) and [third bedroom](picture-fuji.jpg) come from **Keep this view**. The original captures below predate this collection.

- [Picture checks](picture-results.json) passed in all five cases. Full and phone-width visitors received one local WebP for ten meshes across 11 rooms. A corrupt file left plain mounts. The December 13 rerun checked the rendered `#scene-description` after the next frame. It named *Lake George* on desktop and at phone width and omitted the title with a corrupt file, in the bare cabin and in the yard. Bare and yard visitors made zero picture requests. Repeat with `node scripts/check-pictures-browser.mjs` using the [temporary server and output settings](../../.agents/skills/browser-validation/SKILL.md).
- The [regression record](picture-regression.json) keeps selected results from the 152-check browser run, all six timing misses and the focused reruns. There were no page errors. The initial timings used the previous frame construction and lighting code for checks 73, 90, 116 and 126. After optimization the same six build assertions passed over nine fresh page loads. The first furniture set added 65.7 ms and nine draw calls compared with bare. The ground and upper queues took 111.1 and 103.8 ms respectively, summing each room's median.
- The living room facing the window measured 2.05 ms against 9.52 ms outdoors in check 50. At that same view, checks 107 and 119 each showed a daytime difference of +0.016 of a yard frame against a limit of +0.01. Check 107 also showed +0.012 at night. All three comparisons drew 48 calls on each side. Check 128 passed under the implemented limit of 11 added calls at the landing, despite an older label mentioning seven. The landing showed nine additional calls for the visible rooms.
- With 24 pairs per view instead of 12, the full cabin relative to `&furnish=4d` measured −0.020 by day and −0.002 at night. Against `&furnish=4c` it measured +0.019 by day and −0.011 at night. The daytime 4c comparison still exceeded +0.01, with medians of 1.821 and 1.685 ms. Both sides of this test already display the same living-room pictures.
- A separate comparison used fully furnished rooms with and without this feature. Chrome served the original modules from `6490ef2` on the baseline side. Across 24 pairs the living room measured +0.011 of a yard frame by day and 0.000 at night. The study measured +0.001 and −0.001 respectively. The daytime living-room medians were 1.801 ms with the collection and 1.664 ms before. These differences use the median of paired, normalized samples.

## Committed captures

Representative JPEG frames (quality 85, 1440 × 810 or 1672 × 941, kept selectively via `.gitignore`) and the material and atlas contact sheet (`art-sheet.png`) under this directory cover every part:

- **Shell & threshold (part 1):** `door-shut.jpg`, `door-opening.jpg`, `door-open.jpg`, `hall.jpg`, `living-room.jpg`, `kitchen.jpg`, `landing.jpg`, `sky-room.jpg`.
- **Live windows & open door (part 2):** `window-living.jpg`, `window-study.jpg`, `window-dining.jpg`, `window-bedroom-2.jpg`, `window-bedroom-3.jpg`, `window-sky-room.jpg`, `door-from-hall.jpg`, `living-left.jpg`, `living-right.jpg`, `living-rain.jpg`, `living-night.jpg`, `dining-from-kitchen.jpg`, `hall-two-views.jpg`.
- **Painted-in light (part 3):** `light-living-noon.jpg`, `light-living-overcast.jpg`, `light-living-dusk.jpg`, `light-living-night.jpg`, `light-living-out.jpg`, `light-hall-night.jpg`, `light-master-day.jpg`, `light-master-lit.jpg`, `light-kitchen-dining.jpg`, `light-doorway-night.jpg`, `light-halo-window.jpg`, `light-fallback.jpg`.
- **Furnished ground floor (parts 4a–4d):** `furnish-living-{noon,overcast,night}.jpg`, `furnish-hearth-back.jpg`, `furnish-window-seat-open.jpg`, `furnish-bookshelf.jpg`, `furnish-table-lamp-night.jpg`, `furnish-low-floor.jpg`, `furnish-hall-{day,night}.jpg`, `furnish-stair-foot.jpg`, `furnish-hooks-bench.jpg`, `furnish-kitchen-{day,night,from-hearth,west-wall}.jpg`, `furnish-range.jpg`, `furnish-dresser.jpg`, `furnish-dining-{day,night,window,from-kitchen-side,from-arrival}.jpg`, `furnish-low-dining-floor.jpg`, `furnish-study-{day,night,desk,reading}.jpg`, `furnish-passage-{day,lit}.jpg`, `furnish-master-{day,night,bed-lit,bed-out,wardrobes}.jpg`, `furnish-hall-to-{study,master}.jpg`, `furnish-low-bed-floor.jpg`, `furnish-bath-{day,lit,wall,tub-shower,from-wardrobes}.jpg`, `furnish-low-tub-floor.jpg`, `furnish-laundry-{door,inside}-{day,lit}.jpg`, `furnish-pantry-{door,inside}-{day,lit}.jpg`, `furnish-pantry-shelf-close.jpg`.
- **Furnished upper floor (parts 4e–4f):** `furnish-landing-{day,lit}.jpg`, `furnish-nook-{day,lit,slope-close}.jpg`, `furnish-bedroom2-{day,lit,chest}.jpg`, `furnish-bedroom3-{day,lit,desk}.jpg`, `furnish-skyroom-{day,lit,close,north,butterflies}.jpg`, `furnish-hall-up-stairwell.jpg`, `furnish-bath-upper-{from-nook,lit,eave,basin}.jpg`, `furnish-box-room-{day,lit}.jpg`, `furnish-linen-{day,lit,eave}.jpg`.
- **Flat-light fallback (`inside.fallBack()`):** `furnish-fallback-*.jpg` for all 18 rooms.

## Automated evidence

The December 2 baseline of `scripts/check-space-browser.mjs` ran **135 numbered checks** (checks **1–31** for the yard and living things, checks **32–135** for the cabin interior, recorded in [browser-results.json](browser-results.json)):

- **32–39 (Shell & threshold):** `?interior=0` keeps the door shut and builds no interior; default page opens the door and fades into the hall with `waterMask === 0`; stair climb rises 3 m to floor 1; version-2 indoor place memory restores room and floor; Return button fades to arrival; walking out faces away from the door; forced build failure keeps the door shut with one warning.
- **40–51 (Live windows & open door):** all 6 windows and the open door render live yard views, shift with parallax, show rain streaks only through glass, darken at night, respond to the open casement, stay live on `plain`, leave arrival yard pixels unchanged versus `?interior=0` (check 49), and hold `≤ 1.1×` yard frame cost (check 50).
- **52–70 (Light):** clear noon gradient (dedicated clock-shifted noon server), overcast dimming, dusk lamp glow, burning fire and warm hearth slab, midnight legibility with all lamps out, hall night lamp asleep, master lamp contrast, light passing through openings without leaking through solid walls, doorway warmth from the yard, deterministic pixel identity, zero Three.js light sources, night speed `≤ 1.1×` yard (check 63), halo over live roof pane, and `fallBack()` keeping rooms lit and windows live.
- **71–133 (Furnishing, slices 4a–4f):** 17 merged furniture sets (`88,186` vertices in `97` meshes across all 18 rooms), walker collision and clear ways through, build-time budgets, per-room lamp shade tracking, pixel-identical unseen-room hiding (`0` differing pixels vs `&hide=0` including 360° turns), two-stage build lifecycle, determinism, `fallBack()` across every room, and paired speed / ABBA regression checks (`94`, `107`, `119`, `128`).
- **134–135 (Part 5 default-on & opt-out):** default load stays lazy at arrival (`inside === null`, `passage` active, WebGL2 `stencil === true`), legacy `?interior=1` still enters cleanly, and a remembered version-2 indoor pose falls back to yard arrival under `?interior=0` while restoring indoors by default.

### Budgets and measured figures (Apple M1, Chrome/ANGLE, 1440 × 810, tier `full`)

Figures below come directly from the December 2 awake run (`ABBA_PAIRS=2`, 12 pairs/pose) in [browser-results.json](browser-results.json) (**135 / 135 PASS** across the full suite — all 31 yard checks + all 104 interior checks — with **0** page or console errors, including dark-stained timber door frames and cased openings across all 18 doorways):

- **Realistic interior texture bundle:** `14` WebP textures (`1,901,056` bytes against `2,500,000`-byte budget: `9` material surfaces + `4` procedural matte heritage wallpapers loaded at cabin entry [`1,467,402` bytes], plus `1` clamped `2048 × 2048` `explorer-atlas` [`433,654` bytes, `lazy: true`, compositing the `storm-ship.png` oil painting plate with procedural cartography, butterfly plate, and instrument dials] loaded on demand when approaching the stairs or entering/starting on floor 1; zero requests at yard arrival or `?space=0`).
- **Wall paint & wallpaper shell meshes:** `11` painted rooms + doorway/window reveals in `walls`, plus `4` matte wallpaper shell meshes (`walls-stripe`, `walls-botanical`, `walls-sprig`, `walls-trellis`) sharing `made.plaster`'s diffuse shader (`0` new shader programs).
- **Doorway frames & floor-level cabin trim (`door-frames` and `trim` shell meshes):** `18` framed openings (`12` standard `1.0 m` doorways + `5` wide cased passages + front entrance door) merged into `1` shell mesh (`door-frames`, `8,962` vertices, `7,564` triangles) plus `116` baseboard runs (`259.47` linear metres, `3,644` vertices, `3,020` triangles in `trim`), both sharing `made.wood` (`+1` shell draw call for `door-frames`: `50` furnished / `42` bare at Check 73).
- **Total interior furniture:** `17` sets, `97` meshes (`wood`, `cloth`, `rug`, `porcelain`, `metal`, `wicker`, `stone`, `glass`, `atlas`, `shades`, `grounding`), `88,186` vertices across all `18` rooms (`sky-room`: `11,880` vertices in `8` meshes including translucent Fresnel `furniture-glass` and `furniture-atlas`; `0` glass or atlas meshes and `0` added draw calls in any other room).
- **Build times (6 / 6 build checks PASS, median of 3 loads):**
  - First build at the door (`73`: `hall` + `living`, added over `&bare=1`): **`+55.0 ms`** first-only, **`+56.6 ms`** full (limit `≤ 80 ms`, PASS), **`+8`** draw calls (`50` vs `42` bare, `0` extra with all rooms furnished).
  - Floor-0 queued 8 rooms (`83`, `90`, `104`): **`121.6 ms`** total (limit `< 180 ms`, PASS).
  - Floor-1 queued 8 rooms (`116`, `126`): **`95.4 ms`** total (`landing 3.0 ms`, `bedroom-2 7.9 ms`, `bedroom-3 7.7 ms`, `sky-room 31.8 ms`, `nook 20.4 ms` [5-sum `70.8 ms` vs `≤ 120 ms`]; `bath-upper 7.0 ms`, `box-room 5.9 ms`, `linen 11.7 ms` [3-sum `24.6 ms` vs `≤ 50 ms`]; limit `≤ 120 ms`, PASS).
- **Speed and ABBA regression (all checks PASS):**
  - Living room facing window (`50`, `63`): day **`0.166×`** (`2.06 ms` vs `12.38 ms` yard), night **`0.170×`** (`2.16 ms` vs `12.71 ms` yard).
  - Sky room facing daybed, pedestal, storm painting & roof skylight (`118`, `u1`): day **`0.133×`** (`+0.010` over `4d`), night **`0.140×`** (`+0.014` over `4d`), draw calls **`+8`** (`40` vs `32`, limit `≤ +8`, PASS).
  - ABBA checks (`ABBA_PAIRS=2`, 12 pairs/pose): `94`, `107`, `119`, and `128` all PASS (`callsOk: true` throughout; check `94`: `s0-day +0.003`, `s0-night -0.010`, `s1-day -0.001`, `s1-night +0.003`, `s2-day +0.008`, `s2-night +0.004`; check `119`: `s0-night -0.009`; check `128`: `s0-night -0.005`, `u0-night +0.019`, `u1-day +0.006`, `u1-night +0`, `40 / 40` draw calls).
- **Node unit tests:** `904 / 904` passing across the repository (`npm test`), and all `132` syntax checks passing (`npm run check`).

*Power-throttling caveat:* When macOS enters screen-lock / 30 Hz low-power throttling during a long unattended run, CPU build times scale ~1.4× across all rooms while GPU frame ratios remain valid; run with the machine awake for build-budget verification.

## What was not measured

- No phone, tablet, or integrated-GPU (non-Apple-Silicon) measurement indoors; whether `full` holds 24 fps on modest hardware with 1–3 live windows is unknown (though bypassing `PainterlyPass` indoors substantially lowers indoor GPU load).
- Only Chrome/Chromium through ANGLE/Metal on macOS was exercised; Safari, Firefox, Linux/Windows GPU drivers, and touch navigation remain untested.
- `WEBGL_multisampled_render_to_texture` behaviour is covered by Node unit tests (`test/space-view.test.js`), not on a physical mobile GPU that exposes the extension.

## What still looks weakest

- **Procedural rug & wallpaper textures:** `rug.webp` uses a procedural ribbed flatweave wool generator rather than a photographed patterned woven rug plate, and the four heritage wallpapers are procedural Canvas 2D prints rather than scanned paper plates; bathrooms still use painted plaster or ticking-stripe wallpaper rather than ceramic wall tile.
- **Grounding without cast shadows:** darkened floor strips keep pieces from floating, yet remain subtle under bright daylight or in low-angle views.
- Switches, taps, drawers, cupboard doors and interior doors remain purely visual. The telescope has its own checks below.

## Reproduction

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
BROWSER_EXECUTABLE="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node scripts/check-space-browser.mjs
```

Environment overrides: `SKY_PREVIEW_URL` (default `http://127.0.0.1:4190`), `BROWSER_EXECUTABLE`, `SKY_GPU=metal`, `NOON_PORT`, `ABBA_PAIRS` (even integer `≥ 2`, default `2` balanced context pairs × 6 rounds = 12 pairs), `SPACE_VALIDATION_DIR`, and `INTERIOR_VALIDATION_DIR`.

## Telescope, December 12

The suite appends checks 136–147. Run them independently against the temporary server above with
`INTERIOR_VALIDATION_DIR="$(mktemp -d)" node scripts/check-telescope-browser.mjs`.
The [focused run](telescope-results.json) passed 12/12 in headless Chrome. The six fixtures pin the displayed time and
aim with clouds suppressed, then compare a 32 × 32 pixel sample with and without the planet. Live use has normal weather.
The plain-tier run blocks all four WebPs to exercise the procedural replacements. Only those aborted requests are
exempt from the console error check. Each tier also checks that Cancel appears on first load and that the mask and
accessible hint change with the rendered view on repeat entry and exit. These are desktop Chrome measurements,
including touch emulation. They give no physical phone or Safari measurements.

| Tier and viewport | Opening including input and load | Eyepiece frame | Yard frame |
| --- | ---: | ---: | ---: |
| Full, 1280 × 800 | 64 ms | 0.81 ms | 13.60 ms |
| Light, 390 × 844 touch | 147 ms | 0.54 ms | 3.57 ms |
| Plain, 1280 × 800 | 55 ms | 0.68 ms | 4.16 ms |

Frame costs use the median of five batches of ten forced frames, with clouds restored and a final GPU readback.
Ten reentries in the full-tier run kept 70 geometries, 33 textures and 48 programs. The tests cover pause, reduced motion,
keyboard and touch entry, drag, exit, return home, a bare room and context loss in landscape.

[Room](telescope-room.jpg) · [Venus](telescope-full-Venus.jpg) · [Mars](telescope-full-Mars.jpg) ·
[Jupiter](telescope-full-Jupiter.jpg) · [Saturn](telescope-full-Saturn.jpg) · [Uranus](telescope-full-Uranus.jpg) ·
[Neptune](telescope-full-Neptune.jpg) · [Portrait](telescope-phone-Saturn.jpg) · [Landscape](telescope-landscape.jpg)

The [regression excerpt](telescope-regression.json) retains checks 116, 118 and 126 from the broader run.
That process started before the pause/reentry and landscape/context-loss checks were added. It passed all
145 checks it loaded (135 existing and 10 telescope checks). The final focused run covers the expanded 12.
The sky-room median was 32.9 ms for 8 meshes. Its day and night frames cost 0.167× and 0.158× the yard,
with 40 draws versus 32 on the 4d baseline. Upstairs queued builds totalled 102.9 ms.

For the Old Oak rollout, see the [cabin timing repeats](../oak-validation/README.md#cabin-regression-and-timing-repeats). They include the initial misses at 107 and 119 and the larger paired runs with the exterior visible.
