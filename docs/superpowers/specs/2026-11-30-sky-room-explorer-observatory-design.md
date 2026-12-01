# Upstairs sky room explorer observatory — design

Status: built and validated (November 30, 2026). See **As built** below.

This change transforms the upstairs **sky room** (`room('sky-room', 'sky room', 1, [0, 7], [7, 12])`, adjacent to the library nook) into a four-wall **Explorer's Observatory** while preserving its existing name (`sky room`), Dusty Twilight Sky Blue plaster walls, sloped skylight, burgundy rug, daybed with cushions and throw, brass tripod telescope, and the 60 cm ship in a bottle on its display pedestal (removing the two loose floor cushions to open up the center rug and walkways).

## Intent

Turn the spacious `7.0 m × 5.0 m` attic observatory into a lived-in, handcrafted lakeside explorer's sanctuary with distinct storytelling zones around all four walls, rich dark-walnut and burnished-brass instruments, translucent blown-glass curios, and museum-grade painted cartography:

- **Dedicated painted cartography & specimen texture atlas (`explorer-atlas.webp`, `1024 × 1024`, procedural via `scripts/interior-painter/explorer-atlas.js`):**
  - Aged parchment **World & Ocean Chart** (continents, coastline hatching, latitude/longitude graticule, compass rose, rhumb lines, dashed maritime routes, decorative border).
  - **Northern & Southern Celestial Hemisphere Star Charts** (deep Prussian-indigo sky domes, Milky Way wash, golden ecliptic rings, constellation lines, magnitude stars, parchment mats).
  - **Archipelago & Coastal Expedition Chart** (island contours, bay soundings, compass rose, voyage track).
  - **Botanical Specimen Plate** and **Alpine Peak Topographic Plate**.
  - **Entomology Butterfly Specimen Plate** (cream linen mounting board, museum grid, handwritten-style Latin labels, six richly patterned pinned butterflies: Blue Morpho, Golden Swallowtail, Monarch, Emerald Birdwing, Crimson Peacock, Ivory Sulphur).
  - **Four brass instrument & manuscript faces**: ship's barometer dial, ship's chronometer Roman face, 16-point compass rose, and an open illustrated field journal / star atlas spread.
- **West Gable Maritime Gallery (`a = 0`, framing the kept ship in a bottle):**
  - Carved mahogany **Ship's Wheel** (`sky-ships-wheel`) mounted high on the sunlit gable slope.
  - Museum-framed **Storm-at-Sea Tall Ship Oil Painting** (`sky-storm-painting`, `1.50 × 0.96 m`) in a stepped dark-walnut gallery frame with gilt inner slip and brass nameplate.
  - Matched brass **Ship's Barometer & Chronometer** (`sky-west-instruments`) with glass bezels framing the ship in a bottle.
  - Free-standing **Mahogany Floor Globe** (`sky-floor-globe`, `1.12 m` tall) in a four-legged meridian cradle — large observatory counterpart to the ground-floor study's shelf globe.
- **South Eave & Expedition Corner (`d = 12`, behind and beside the kept daybed):**
  - Balanced horizontal **Celestial & Coastal Triptych** (`sky-chart-south-1`, `sky-chart-south-2`, `sky-chart-south-3`) in dark walnut frames under the `1.90 m` eave.
  - **Brass-Bound Expedition Steamer Trunk** (`sky-trunk`) tucked in the south-east corner (`[5.85, 11.52]`), topped with a translucent-glass **Brass Storm Lantern & Coiled Hemp Rope** (`sky-lantern-rope`).
- **Center Stargazer's Station (beside the kept telescope):**
  - Turned walnut **Observation Stool** (`sky-obs-stool`, `[4.45, 9.65]`) holding an **Open Leather Star Atlas & Brass Pocket Compass** (`sky-star-atlas`).
- **North Cartographer's Wall (`d = 7`, tallest wall `3.32 m`):**
  - Dark walnut **Explorer's Chart & Specimen Table** (`sky-chart-table`, `[3.45, 7.37]`) holding a sculptural **Brass Armillary Sphere** (`sky-armillary`) and an **Unrolled Sea Chart, Brass Dividers, Spyglass, Open Field Journal & Glass Inkwell** (`sky-table-chart`).
  - **Naturalist's Flat-Drawer Map Chest** (`sky-map-chest`, `[1.45, 7.32]`) topped with a clear translucent blown-glass **Specimen Bell Jar** containing branching coral and sea shells (`sky-bell-jar`) plus a **Brass Mariner's Astrolabe & Leather Field Books** (`sky-astrolabe`).
  - **Turned Map-Scroll Stand** (`sky-map-rack`, `[5.05, 7.36]`) holding rolled parchment charts and a brass-tipped wooden walking stick.
  - Gallery wall above: large **Framed World Map** (`sky-wall-map-north`), a **Framed Butterfly Specimen Case** (`sky-butterfly-case` — deep walnut shadowbox with pinned specimen plate, raised 3D angled butterfly wing reliefs, and translucent glass front), and flanking **Botanical & Alpine Field Plates** (`sky-plate-north-west`, `sky-plate-north-east`).
- **East Doorway Wall (`a = 7`, north of the Library Nook opening):**
  - Vertical walnut **Brass Compass & Barometer Panel** (`sky-compass-panel`).

## Goals

- Preserve the existing room display name (`sky room`), Dusty Twilight Sky Blue walls, daybed, cushions, throw, rug, skylight, brass tripod telescope, and ship-in-a-bottle pedestal (`sky-pedestal`, `sky-ship-bottle`).
- Zero new runtime dependencies, zero build step, deterministic offline procedural painting for `explorer-atlas.webp` staying well inside `INTERIOR_ART.budgetBytes` (`2,500,000` bytes).
- Zero added meshes or draw calls in any room other than `sky-room`.
- Add one new lit furniture material bucket (`atlas` / `'furniture-atlas'`) for `sky-room` only (`8` meshes total in `sky-room`, `+8` draw calls at `u1` vs `&furnish=4d`, explicitly updating check 116's `sky-room` mesh cap to `8` and check 118's `UP1_CALLS_BUDGET` to `8`).
- Keep `sky-room` queued build time `≤ 35 ms`, 4e five-room sum `≤ 120 ms`, and all 8 floor-1 rooms `≤ 120 ms` using lean single-geometry `kit.soup` / `kit.turned` recipes.
- Clean `fallBack()` degradation for `furniture-atlas` (`MeshLambertMaterial` using the same texture or legacy `hills` fallback), failure isolation via `withDependents`, deterministic builds, all Rules 1–10 + wide-walker clearances, and honest `skippedPieces`-gated accessible descriptions in `public/scene-description.js`.

## Non-goals

- Changing the room name, wall finish color, daybed styling, or any other room on floor 0 or floor 1.
- Adding interactive controls, animations, or server/world-state persistence.

## Design

### 1. Cartography & Specimen Texture Atlas (`shared/lakeside-interior-art.js`, `scripts/interior-painter/explorer-atlas.js`)

- Add `'explorer-atlas': {file: 'explorer-atlas.webp', size: 1024, metres: 1.0, clamp: true}` to `INTERIOR_ART.surfaces`.
- In `public/space/interior-art-loader.js`, set `ClampToEdgeWrapping` when `art.surfaces[slot]?.clamp` is true (preserving `RepeatWrapping` for all seamless tiling textures) so atlas borders never wrap.
- Paint `explorer-atlas` deterministically in `scripts/interior-painter/explorer-atlas.js` (`SEEDS['explorer-atlas'] = 167`), exported via `node scripts/prepare-interior-assets.mjs --only explorer-atlas`.
- UV layout (`1024 × 1024`, Three.js `flipY = true`, so `v = 1 - y / 1024`; every region has `≥ 6 px` inner inset when sampled to avoid bilinear bleed):
  - **World & Ocean Chart:** pixel `[0..1024, 0..512]` (`u ∈ [0.008, 0.992], v ∈ [0.508, 0.992]`)
  - **Northern Star Hemisphere:** pixel `[0..256, 512..768]` (`u ∈ [0.008, 0.242], v ∈ [0.258, 0.492]`)
  - **Southern Star Hemisphere:** pixel `[256..512, 512..768]` (`u ∈ [0.258, 0.492], v ∈ [0.258, 0.492]`)
  - **Coastal & Archipelago Chart:** pixel `[0..256, 768..1024]` (`u ∈ [0.008, 0.242], v ∈ [0.008, 0.242]`)
  - **Botanical Field Plate:** pixel `[256..384, 768..1024]` (`u ∈ [0.256, 0.369], v ∈ [0.008, 0.242]`)
  - **Alpine Peak Field Plate:** pixel `[384..512, 768..1024]` (`u ∈ [0.381, 0.494], v ∈ [0.008, 0.242]`)
  - **Butterfly Specimen Case Plate:** pixel `[512..1024, 512..896]` (`u ∈ [0.508, 0.992], v ∈ [0.133, 0.492]`)
  - **Barometer Dial:** pixel `[512..640, 896..1024]` (`u ∈ [0.508, 0.617], v ∈ [0.008, 0.117]`)
  - **Ship's Chronometer Dial:** pixel `[640..768, 896..1024]` (`u ∈ [0.633, 0.742], v ∈ [0.008, 0.117]`)
  - **16-Point Compass Rose Dial:** pixel `[768..896, 896..1024]` (`u ∈ [0.758, 0.867], v ∈ [0.008, 0.117]`)
  - **Open Field Journal / Star Atlas Spread:** pixel `[896..1024, 896..1024]` (`u ∈ [0.883, 0.992], v ∈ [0.008, 0.117]`)

### 2. Material Bucket Wiring (`public/space/interior/index.js`, `furniture.js`)

- In `buildInterior`, add `explorerAtlas` to `made` (`light.material({...withMap('explorer-atlas', 'hills'), ...(hasReal ? {sheen: .04, gloss: 10} : {})})`) and `lambert()` (`MeshLambertMaterial({...withMap('explorer-atlas', 'hills'), vertexColors: true, color: linear(boardsK)})`).
- In `furniture.js`, add `atlas` to `SURFACES`, `MESHES` (`'furniture-atlas'`), `lists`, `counts`, `material`, and `fallBack()`. Rooms without `atlas` parts emit no `furniture-atlas` mesh (`0` cost in all other 17 rooms).

### 3. Blueprint & Furniture Kinds (`shared/furniture.js`, `shared/lakeside-interior.js`)

| Kind | Standing | Size `[w, d]` (m) | Height (m) | Sky-Room Instance(s) & Placement |
| :--- | :--- | :--- | :--- | :--- |
| `chart-table` | `solid` | `[1.56, .54]` | `.78` | `sky-chart-table` at `[2.32, 7.35], Math.PI` |
| `map-chest` | `solid` | `[1.14, .48]` | `.88` | `sky-map-chest` at `[4.62, 7.32], Math.PI` |
| `map-rack` | `solid` | `[.40, .40]` | `1.05` | `sky-map-rack` at `[1.12, 7.34], Math.PI` |
| `floor-globe` | `solid` | `[.56, .56]` | `1.12` | `sky-floor-globe` at `[0.68, 8.55], Math.PI / 2 + .25` |
| `observation-stool` | `solid` | `[.36, .36]` | `.54` | `sky-obs-stool` at `[4.22, 9.72], .25` |
| `explorer-trunk` | `solid` | `[.96, .50]` | `.54` | `sky-trunk` at `[5.85, 11.52], -.14` |
| `armillary` | `set-on` | `[0, 0]` | `.46` | `sky-armillary` on `sky-chart-table` |
| `table-chart` | `set-on` | `[0, 0]` | `.10` | `sky-table-chart` on `sky-chart-table` |
| `bell-jar` | `set-on` | `[0, 0]` | `.42` | `sky-bell-jar` on `sky-map-chest` |
| `astrolabe` | `set-on` | `[0, 0]` | `.32` | `sky-astrolabe` on `sky-map-chest` |
| `star-atlas` | `set-on` | `[0, 0]` | `.10` | `sky-star-atlas` on `sky-obs-stool` |
| `expedition-gear` | `set-on` | `[0, 0]` | `.38` | `sky-lantern-rope` on `sky-trunk` |
| `ships-wheel` | `wall-hung` | `[0, 0]` | `.76` | `sky-ships-wheel` on `a = 0`, `[7.45, 8.21]`, `z = 2.02` |
| `storm-painting` | `wall-hung` | `[0, 0]` | `.96` | `sky-storm-painting` on `a = 0`, `[8.45, 9.95]`, `z = 1.72` |
| `ship-instruments` | `wall-hung` | `[0, 0]` | `.42` | `sky-west-instruments` on `a = 0`, `[10.22, 10.94]`, `z = 1.74` |
| `chart-frame` | `wall-hung` | `[0, 0]` | `.60` | `sky-chart-south-1` (`[2.45, 3.05]`), `sky-chart-south-2` (`[3.20, 3.80]`), `sky-chart-south-3` (`[3.95, 4.75]`) on `d = 12`, `z = 1.30` |
| `framed-map` | `wall-hung` | `[0, 0]` | `.94` | `sky-wall-map-north` on `d = 7`, `[1.54, 3.10]`, `z = 1.88` |
| `butterfly-case` | `wall-hung` | `[0, 0]` | `.54` | `sky-butterfly-case` on `d = 7`, `[4.26, 4.98]`, `z = 1.84` |
| `expedition-plate` | `wall-hung` | `[0, 0]` | `.46` | `sky-plate-north-west` (`[3.32, 3.76]`), `sky-plate-north-east` (`[5.30, 5.74]`) on `d = 7`, `z = 2.04` |
| `compass-panel` | `wall-hung` | `[0, 0]` | `.64` | `sky-compass-panel` on `a = 7`, `[8.05, 8.55]`, `z = 1.62` |

### 4. Accessible Description (`public/scene-description.js`)

Extend `skyRoomText(skippedPieces)` and `FURNISHED_TEXT['sky room']` to describe the kept anchors (daybed, cushions, telescope, ship in a bottle on its display pedestal) together with the new explorer furnishings (chart table with brass armillary sphere, map chest with specimen bell jar, framed butterfly case, floor globe, wall maps and star charts, ship's wheel, and expedition trunk with storm lantern), honestly omitting any piece present in `skippedPieces`.

## Checks

- Unit tests:
  - `test/interior-art.test.js`: includes `explorer-atlas` slot, manifest hash, WebP verification, and bundle size budget.
  - `test/furniture.test.js`: standings, sizes, heights, and footprints for all 20 new explorer kinds.
  - `test/interior.test.js`: valid blueprint, updated `sky-room` furniture IDs, Rule 5 wall-hung clearances, Rule 10 ceiling clearances, wide-walker reachability to `skyWindow` and `upperSpots.speed[1]`.
  - `test/interior-furniture.test.js`: `sky-room` builds with 0 warnings/skipped and `≤ 8` meshes (including `furniture-atlas` and `furniture-glass`), zero `furniture-atlas` meshes in any other room, bounds/height/resting assertions for the chart table, map chest, floor globe, trunk, observation stool, butterfly specimen case, and wall maps, valid sky-room light weights, determinism, `fallBack()` Lambert preservation, and failure isolation.
  - `test/space-view.test.js`: updated `sky room` description assertions and partial `skippedPieces` coverage.
- Browser & visual verification:
  - Playwright captures of the Explorer's Observatory from multiple angles: entry view (day & night), close-up of west gable & ship in a bottle, north cartographer's wall & butterfly specimen case, SE steamer trunk & triptych, and `fallBack()`.
  - Full `scripts/check-space-browser.mjs` run confirming `sky-room` build time (`≤ 35 ms`), mesh count (`≤ 8`), `u1` draw calls (`≤ +8`), hiding, startup, determinism, and `fallBack()`.
  - Local CI parity (`bash -n`, `shellcheck` if installed, `npm run check`, `npm test`).

## As built

Built on branch `feat/sky-room-explorer-observatory` (November 30, 2026):

- **Dedicated 2048 × 2048 cartography, painting & specimen atlas (`shared/lakeside-interior-art.js`, `public/space/interior-art-loader.js`, `public/space/space-view.js`, `scripts/interior-painter/explorer-atlas.js`, `scripts/interior-painter/painter.js`, `scripts/prepare-interior-assets.mjs`):** added `explorer-atlas.webp` (`2048 × 2048`, clamped UV wrapping via `clamp: true`, seed `167`, **`433,654` bytes**, total interior bundle `1,901,056 / 2,500,000` bytes). `scripts/prepare-interior-assets.mjs` requires `artwork/lakeside-interior-v1/plates/storm-ship.png` (failing loudly if missing) and records `source: "procedural+plate"`, `plate`, and `plateSha256` in `export.json`. All 14 interior slots carry 8-character `sha256`-derived cache-bust tags (`v`) verified by `test/interior-art.test.js` and appended as `?v=<v>` by `interior-art-loader.js`. `explorer-atlas` is marked `lazy: true` and loaded on demand via `loadInteriorSurface` / `SpaceView.prefetchExplorerAtlas()` when approaching the stairs or entering/starting on floor 1, avoiding 434 KB over the wire and ~21 MB of GPU VRAM for ground-floor visitors.
- **Lit `furniture-atlas` bucket (`public/space/interior/index.js`, `furniture.js`):** wired `explorerAtlas` into `buildInterior` (`made`, `lambert()`, and `setExplorerAtlas(tex)`) and `buildFurniture` (`SURFACES.atlas`, `MESHES.atlas = 'furniture-atlas'`, `fallBack()` Lambert swap, and `dispose()`). When `explorer-atlas` has not loaded or fails to load, the material stays mapless (clean flat warm-parchment vertex colours rather than sampling unrelated yard `hills` paint). Emits `0` atlas meshes or draw calls in any room outside `sky-room`.
- **Blueprint & 20 new explorer recipes (`shared/furniture.js`, `shared/lakeside-interior.js`, `public/space/interior/furniture.js`):** removed the two loose floor cushions (`floor-cushion-1`, `floor-cushion-2`) from `sky-room` to open up the burgundy center rug (intentionally keeping the `floor-cushion` kind and recipe in `shared/furniture.js` / `furniture.js` for unit test coverage) and added 23 new pieces across all four walls of `sky-room` while preserving the kept brass tripod telescope, 60 cm ship in a bottle on its display pedestal, daybed, cushions, rug, Dusty Twilight Sky Blue walls, room name (`sky room`), and every existing check pose (`[6.4, 7.6]`, `[3, 9]`, `[3.5, 7.6]`, `skyWindow [3.5, 8.2]`, `u1 [5.8, 9.5]`):
  - **West gable gallery:** carved mahogany ship's wheel (`sky-ships-wheel`), museum-framed storm-at-sea tall ship oil painting in a stepped dark-walnut gallery frame with gilt inner slip and brass nameplate (`sky-storm-painting`), matched brass barometer & chronometer with glass bezels (`sky-west-instruments`), and four-legged mahogany floor globe (`sky-floor-globe`).
  - **South eave & SE corner:** horizontal walnut-framed Northern Star / Southern Star / Archipelago triptych (`sky-chart-south-1..3`) behind the daybed, plus a brass-bound expedition steamer trunk (`sky-trunk`) topped with a blown-glass brass hurricane storm lantern and coiled hemp rope (`sky-lantern-rope`).
  - **Center stargazer's station:** turned walnut observation stool (`sky-obs-stool`) beside the telescope holding an open leather star atlas and hinged brass pocket compass (`sky-star-atlas`).
  - **North cartographer's wall:** framed world map (`sky-wall-map-north`), **framed butterfly specimen case** (`sky-butterfly-case`: deep walnut shadowbox, pinned specimen board, 3D lifted wing reliefs, brass pins, and translucent glass glazing), flanking botanical & alpine plates (`sky-plate-north-west`, `sky-plate-north-east`), explorer's chart table (`sky-chart-table`) with brass armillary sphere (`sky-armillary`) and unrolled map / dividers / spyglass / journal / glass inkwell (`sky-table-chart`), flat-drawer map chest (`sky-map-chest`) with blown-glass coral & shell specimen bell jar (`sky-bell-jar`) and brass astrolabe & field books (`sky-astrolabe`), and turned map-scroll stand with rolled charts & walking stick (`sky-map-rack`).
  - **East doorway wall:** vertical walnut compass & barometer panel (`sky-compass-panel`) north of the library nook doorway.
- **Accessible description (`public/scene-description.js`):** extended `FURNISHED_TEXT['sky room']` and `skyRoomText(skippedPieces)` to honestly describe the kept anchors and new explorer furnishings while omitting any piece in `skippedPieces`.

### Measured (matching `docs/interior-validation/browser-results.json`)

- **Local CI parity:** `bash -n` on `scripts/deploy.sh` and `deploy/*.sh` passed, `npm run check` passed (`130` files), `npm test` passed (**898 / 898** unit tests, `0` failures).
- **Sky-room furniture set (`check 71`, `check 116`, `check 126`):** `11,880` vertices (up from `5,045`), **`8` meshes** (`wood`, `cloth`, `rug`, `porcelain`, `metal`, `glass`, `atlas`, `grounding`; `0` added meshes or draw calls in any other room), queued build median **`32.0 ms`** (`[32.2, 32.0, 32.0] ms`, limit `≤ 35 ms`, PASS), 4e five-room sum **`70.3 ms`** (`≤ 120 ms`, PASS), all 8 floor-1 queued rooms **`95.1 ms`** (`≤ 120 ms`, PASS), all 8 floor-0 queued rooms **`121.6 ms`** (`< 180 ms`, PASS), first build (`check 73`) **`+55.5 ms`** first-only / **`+54.4 ms`** full (`≤ 80 ms`, PASS).
- **Deliberate draw-call budget decision (`check 116`, `check 118`):** prior to this change, `sky-room` already used all 7 non-shade furniture buckets (`wood`, `cloth`, `rug`, `porcelain`, `metal`, `glass`, `grounding`). Introducing the single room-wide `furniture-atlas` material bucket deliberately raises `sky-room`'s mesh cap and `UP1_CALLS_BUDGET` from `7` to `8` (matching the existing `8`-mesh ceiling used by lamp-shade rooms). Because all pieces in a room merge by material bucket, future explorer props using any of those existing 7 surface buckets add `0` extra meshes or draw calls; only introducing a brand-new material bucket in `sky-room` would exceed `8`.
- **Sky-room speed & draw calls (`check 118`, `check 128`):** `u1` (sky room) day **`0.127×`** yard (`-0.003` over `4d`), night **`0.130×`** yard (`+0.010` over `4d`), draw calls **`+8`** (`39` vs `31`, limit `≤ +8`, PASS); `128` `u1-day +0.009`, `u1-night -0.006` (`39 / 39` draw calls, PASS).
- **Lazy loading, hiding, startup, determinism & fallback (`checks 33, 121, 123, 124, 125`):** floor-0 entry loads only the `13` core interior textures (`hasAtlas: false`), while climbing the stair or starting indoors in `sky-room` loads `explorer-atlas` (`atlasLoaded: true`, floor-1 build `69.0 ms`); `0` differing pixels with room hiding on vs `&hide=0`; `0` differing pixels across 2 loads (`vs4dShare: 0.3059`); `inside.fallBack()` retains all 8 sky-room meshes at mean luminance `0.647` with `0` page or console errors.
- **Full browser suite (`scripts/check-space-browser.mjs`, `ABBA_PAIRS=4`, 24 pairs/pose matching `main`):** **135 / 135 PASS** (`0` failures, `0` console/page errors; all 4 ABBA checks `94`, `107`, `119`, `128` PASS cleanly — check `94`: `s0-day -0.001`, `s0-night -0.002`, `s1-day +0.003`, `s1-night +0.003`, `s2-day +0.001`, `s2-night +0`, `callsOk: true`).

### Honest limits

- All new observatory instruments, charts, drawers, trunk, storm lantern, and specimen cases are static visual furnishings (the storm lantern does not emit its own dynamic scene light; room illumination remains driven by the vertex-baked light field and the sky room's hanging lamp + roof skylight).
- Cartography charts, butterfly board, and brass dials in `explorer-atlas.webp` are painted procedurally in Canvas 2D from a fixed seed alongside the required `storm-ship.png` plate, and `sky-room` now sits near its current `35 ms` single-room queued build ceiling (`32.0 ms` median) with zero remaining draw-call headroom for *new* material buckets (`8 / 8` meshes, `+8 / +8` draw calls at `u1`), though additional geometry using existing buckets adds zero draw calls.

