# Upstairs sky room ship in a bottle on a pedestal — design

Status: built and validated (November 29, 2026). See **As built** below.

This change updates the upstairs **sky room** (observatory, `room('sky-room', 'sky room', 1, [0, 7], [7, 12])`, adjacent to the library nook) by placing a craftsman wood-and-brass **display pedestal** (`sky-pedestal`) topped with a **60 cm ship in a bottle** (`sky-ship-bottle`) in the open sunlit corner against the pale sky-blue west gable wall, complementing the brass tripod telescope, daybed, and floor cushions under the roof skylight.

## Intent

Give the spacious upstairs observatory a maritime curio focal piece that pairs naturally with its brass telescope and stands out crisply against the calm sky-blue plaster wall under direct skylight daylight:

- A **display pedestal** (`sky-pedestal`, `0.74 × 0.42 m`, `1.10 m` tall) in dark walnut and mahogany with a stepped plinth, four-sided recessed gallery shaft, brushed brass exhibition nameplate with corner studs, brass capital trim band, overhanging display deck, and a deep maritime-green velvet top pad.
- A **60 cm ship in a bottle** (`sky-ship-bottle`, glass bottle `0.60 m` long from punt to rolled lip, `0.224 m` barrel diameter, sitting in carved walnut saddle chocks at `z = 1.10–1.46 m` above floor 1):
  - **Blown translucent antique glass bottle** rendered via a dedicated `furniture-glass` lit material (`transparent: true, opacity: 0.16, depthWrite: false`, view-dependent Fresnel rim opacity + crisp overhead specular glint modulated by `vLight`), cleanly wrapping the ship while keeping its interior details sharp and legible from every angle.
  - **Sculpted lacquered miniature sea** (`porcelain` glossy bucket) filling the lower barrel inside the glass radius with deep Prussian-teal swells and white foam bow wake.
  - **Three-masted full-rigged tall ship** (`wood` hull with copper waterline and gold gunport stripe, deckhouses, tapered masts, fighting tops, yards, bowsprit, spanker spars; `cloth` DoubleSide billowing square sails braced at `0.62 rad` / ~35°, 2 triangular jibs, aft spanker, standing rigging, and crimson commissioning pennant & ensign; `metal` gilded stern gallery trim, bow scroll, cathead anchors, cradle pins, and braided brass neck collar), strictly contained inside the inner glass cylinder.
  - **Natural cork stopper with glossy crimson sealing wax cap** seated cleanly in the bottle neck.
- **Open observatory placement:** positioned at `[1.25, 10.55]` (`turn: 1.25 rad`) facing east-northeast toward the doorway and center of the sky room, leaving generous walk-around space (`≥ 86 cm` off the west and back walls, `≥ 93 cm` off the daybed, `≥ 30 cm` off the floor cushions) and `73 cm` of vertical headroom beneath the sloped ceiling (`1.46 m` vs `2.19 m` ceiling at `d = 10.97 m`, Rule 10).

## Goals

- Glass bottle length of `0.60 m` (`60 cm`), strictly contained on the `0.74 × 0.42 × 1.10 m` pedestal's top deck and well below the sloped ceiling (Rule 10).
- Zero new runtime dependencies, zero new art textures, zero added meshes/draw calls in any room other than `sky-room`.
- Keep `furniture-sky-room` within its check-116 mesh limit (`≤ 7` meshes: `wood`, `cloth`, `rug`, `porcelain`, `metal`, `glass`, `grounding`), `≤ 35 ms` queued build time, and `u1` draw calls within `≤ +7` over `&furnish=4d` (check 118).
- Clean `fallBack()` degradation for `furniture-glass` (translucent Lambert glass material), deterministic builds, and honest `skippedPieces`-gated accessible descriptions in `public/scene-description.js`.
- Preserve all numbered interior validation rules (Rules 1–10) and wide-walker (`0.9 m`) clearances across floor 1.

## Non-goals

- Modifying the library nook (`nook`), the sky room's existing daybed/cushions/telescope, or any other room on floor 0 or floor 1.
- Adding interactive inspection/rotation controls, animations, or server/world-state persistence.

## Design

### Blueprint & Furniture Kinds (`shared/furniture.js`, `shared/lakeside-interior.js`)

Add two entries to `KINDS`:

| Kind | Standing | Size `[w, d]` (m) | Height (m) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `pedestal` | `solid` | `[.74, .42]` | `1.1` | Display plinth standing on floor 1; generates a walker obstacle and grounding patch. |
| `ship-in-a-bottle` | `set-on` | `[0, 0]` | `.36` | `0.60 m` glass bottle on carved walnut chocks resting on its parent's top (`1.10 + 0.36 = 1.46 m ≤ 2.19 m` ceiling). |

In `shared/lakeside-interior.js` (sky room section), add:
- `standing('sky-pedestal', 'pedestal', 'sky-room', [1.25, 10.55], 1.25)`
- `setOn('sky-ship-bottle', 'ship-in-a-bottle', 'sky-room', 'sky-pedestal')`

### Translucent Lit Glass Material (`public/space/interior/light.js`, `index.js`, `furniture.js`)

- Add an optional `fresnelAlpha = 0` finish parameter to `createInteriorLight(...).material(...)`. When `fresnelAlpha === 0` (every existing material), the compiled GLSL and `customProgramCacheKey` are bit-for-bit unchanged. When `sheen > 0` and `fresnelAlpha > 0`, the fragment shader boosts `diffuseColor.a` along grazing Fresnel edges and specular highlights (`clamp(diffuseColor.a + sheenFres * fresnelAlpha + sheenSpec * 0.45, 0.0, 0.92)`), keeping the bottle's center clear (`~0.16` alpha) while defining crisp blown-glass rims and reflections modulated by `vLight`.
- Add `clearGlass` in `buildInterior`'s `made` and `lambert()` fallback sets (`transparent: true, opacity: .16, depthWrite: false, sheen: .78, gloss: 72, fresnelAlpha: .56` when lit; `MeshLambertMaterial({vertexColors: true, transparent: true, opacity: .24, depthWrite: false})` on `fallBack()`).
- Wire a `glass` (`'furniture-glass'`) bucket into `buildFurniture` (`MESHES`, `SURFACES`, `lists`, `counts`, `material`, and `fallBack`). Rooms without glass pieces emit no `furniture-glass` mesh (`0` cost outside `sky-room`).

### Accessible Description (`public/scene-description.js`)

Add `skyRoomText(skippedPieces)` (mirroring `studyText(skippedPieces)`) and update `FURNISHED_TEXT['sky room']` to:
`'A daybed and cushions lie under the roof window, a small telescope beside them. A ship in a bottle stands on a display pedestal across the room. '`
Omitting the ship in a bottle if `sky-ship-bottle` is skipped, and omitting the entire pedestal clause if `sky-pedestal` is skipped.

## Checks

- Unit tests:
  - `test/furniture.test.js`: standings, sizes, heights, and footprints for `pedestal` and `ship-in-a-bottle`.
  - `test/interior.test.js`: valid blueprint, updated sky-room furniture IDs (`sky-pedestal`, `sky-ship-bottle`), Rule 10 ceiling clearance, wide-walker reachability.
  - `test/interior-lit.test.js`: `fresnelAlpha` shader patch, distinct cache key, option stripping, unchanged existing cache keys.
  - `test/interior-furniture.test.js`: `sky-room` builds with 0 warnings/skipped and `≤ 7` meshes, `sky-pedestal` within footprint & `1.10 m` tall, `sky-ship-bottle` glass length `≈ 0.60 m` (`[0.595, 0.605] m`), resting on pedestal top (`z = 4.10 m`), ship interior vertices strictly inside the glass cylinder, translucent `furniture-glass` material (`transparent: true, depthWrite: false`) and `fallBack()` Lambert preservation, zero glass meshes in any other room, valid sky-room light weights on every vertex, deterministic vertex count, and failure isolation for both `pedestal` and `ship-in-a-bottle`.
  - `test/space-view.test.js`: updated `sky room` description assertions and skipped-piece checks.
- Visual & browser verification:
  - Playwright captures of the sky room (day, lit, close-up, and `fallBack()`).
  - Full `scripts/check-space-browser.mjs` run confirming sky-room build time (`≤ 35 ms`), mesh count (`≤ 7`), `u1` draw calls (`≤ +7`), hiding (check 121), two-stage startup clause (check 123), determinism (check 124), and `fallBack()` (check 125).
  - Local CI parity (`bash -n`, `shellcheck` if installed, `npm run check`, `npm test`).

## As built

Built on branch `feat/sky-room-ship-in-a-bottle` (November 29, 2026):

- **Blueprint & kinds (`shared/furniture.js`, `shared/lakeside-interior.js`):** added `pedestal` (`solid([.74, .42], 1.1)`) and `'ship-in-a-bottle'` (`setOn(.36)`). Placed `sky-pedestal` at `[1.25, 10.55], 1.25` in the upstairs sky room (observatory) with `sky-ship-bottle` set on it, leaving generous 360° walk-around clearance and keeping the library nook uncluttered in its original layout.
- **Translucent lit Fresnel glass (`public/space/interior/light.js`, `index.js`, `furniture.js`):** added optional `fresnelAlpha` finish option to `createInteriorLight.material` (bit-for-bit unchanged for existing opaque materials) and exported shared `CLEAR_GLASS` presets (`real`, `legacy`, `lambert`) consumed by both `index.js` (`made.clearGlass` / `lambert().clearGlass`) and `furniture.js` (`getGlass()` / `fallBack()`), degrading cleanly to a translucent `MeshLambertMaterial` on `fallBack()`. Rooms without glass pieces emit zero `furniture-glass` meshes.
- **Sculpted recipes (`public/space/interior/furniture.js`):**
  - `pedestal`: stepped dark-walnut plinth, recessed four-sided mahogany gallery shaft, brushed brass exhibition nameplate with four corner studs, gleaming brass capital trim band, overhanging top deck, and deep maritime-green velvet display pad (`0.74 × 0.42 × 1.10 m`).
  - `ship-in-a-bottle` (`BOTTLE_SCALE = 2`, **`0.600 m` / 60 cm** glass length): carved walnut saddle cradle (`wood`), glossy Prussian-teal sculpted ocean waves with white bow foam and crimson sealing wax cap (`porcelain`), three-masted full-rigged tall ship with copper-bottomed/ebony/gold-striped clipper hull, deckhouses, tapered masts, fighting tops, bowsprit, spanker spars, cork stopper (`wood`), 8 square sails braced at `0.62 rad` (~35° broad-reach trim), 2 triangular jibs, aft spanker, standing rigging, crimson commissioning pennant and ensign (`cloth`), gilded stern/bow brass trim, cathead anchors, and braided neck collar (`metal`), enclosed in a spun translucent blown-glass bottle (`glass`).
- **Accessible description (`public/scene-description.js`):** updated `FURNISHED_TEXT['sky room']` and added `skyRoomText(skippedPieces)` to describe the daybed, cushions, telescope, and ship in a bottle on its display pedestal, omitting any skipped piece.

### Measured (matching `docs/interior-validation/browser-results.json`)

- **Local CI parity:** `bash -n` on `scripts/deploy.sh` and `deploy/*.sh` passed locally (`shellcheck` runs in GitHub Actions `.github/workflows/ci.yml` on both `Checks/Node 24` and `Checks/Node 26`), `npm run check` passed (`129` files), `npm test` passed (**895 / 895** unit tests, `0` failures).
- **Sky-room furniture set (`check 71`, `check 116`, `check 126`):** `5,045` vertices (up from `2,423`), **`7` meshes** (within `≤ 7` limit; `0` added meshes/draw calls in any other room), queued build median **`15.3 ms`** (`[14.7, 15.3, 18.3] ms`, limit `≤ 35 ms`), 4e five-room sum **`53.9 ms`** (`≤ 120 ms`), all 8 floor-1 queued rooms **`81.0 ms`** (`≤ 120 ms`), all 8 floor-0 queued rooms **`129.9 ms`** (`< 180 ms`), first build (`check 73`) **`+28.2 ms`** first-only / **`+30.9 ms`** full (`≤ 80 ms`, PASS).
- **Sky-room speed & draw calls (`check 118`, `check 128`):** `u1` (sky room) day **`0.144×`** yard (`+0.006` over `4d`), night **`0.151×`** yard (`+0.016` over `4d`), draw calls **`+7`** (`38` vs `31`, limit `≤ +7`, PASS); `128` `u1-day +0.007`, `u1-night -0.001` (`38 / 38` draw calls).
- **Hiding, startup, determinism & fallback (`checks 121, 123, 124, 125`):** `0` differing pixels with room hiding on vs `&hide=0`, starting indoors in `sky-room` builds floor 1 on frame 1 with its room clause, `0` differing pixels across 2 loads (`vs4dShare: 0.2234`), `inside.fallBack()` retains all 7 sky-room meshes (including translucent Lambert glass) at mean luminance `0.662` with `0` page or console errors.
- **Full browser suite (`scripts/check-space-browser.mjs`, `ABBA_PAIRS=4`):** **134 / 135 PASS** (`0` console/page errors; all 6 build checks and all sky-room/upper-floor checks PASS; checks `94` (`s2-day -0.005`, `s2-night -0.009`), `107`, and `119` (`s2-day -0.009`, `s2-night +0.001`) all PASS). One transient GPU jitter miss shifted to an unrelated ground-floor living-room pose in `check 128` (`s1-day +0.012`, `s1-night -0.006`, `callsOk: true`), matching a focused `main` (`8b7c433`) ABBA run showing the same `±0.01` GPU jitter envelope (`c94 s2-night +0.009`, `c119 s2-day +0.003`, `c128 s1-day +0.001`).

### Honest limits

- The ship in a bottle and pedestal are static visual furnishings (no interactive inspection/rotation control).
- The blown-glass bottle uses single-sided front-face Fresnel alpha blending (`depthWrite: false`) without physical glass refraction, keeping draw calls to 1 and avoiding transparent self-sorting artifacts.
- `sky-room` now sits at its current mesh and draw-call budget ceiling (`7 / 7` meshes, `+7 / +7` draw calls at `u1`); any future addition introducing another material bucket in `sky-room` will need an explicit budget update.

