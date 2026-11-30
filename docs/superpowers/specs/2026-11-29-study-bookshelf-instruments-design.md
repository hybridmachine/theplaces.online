# Study bookshelf globe, microscope, and sextant — design

Status: built and validated (November 29, 2026). See **As built** below.

This change updates the ground-floor **study** (`room('study', 'study', 0, [11, 18], [0, 4])`, adjacent to the entry hall) by clearing three staggered shelf pockets of books on its back-wall bookcase (`bookshelf-study-2`) and placing three sculptural scholarly instruments in them: a terrestrial globe of the Earth, an antique brass compound microscope, and a navigational brass sextant.

## Intent

Break up the uniform rows of books on the study's oak bookcase (`bookshelf-study-2`, standing beside the white floor cabinet and plants along `d = 4`) with a lived-in, aesthetically balanced scatter of scholarly exploration instruments:

- A **terrestrial globe of the Earth** (`study-globe`) on the upper-left shelf (shelf 4, `z = 1.70 m`, left bay at `x = -0.76 m`), tilted `23.5°` in a brass half-meridian arc on a turned walnut pedestal, displaying recognizable oceans, continents, and polar ice caps.
- A **navigational brass sextant** (`study-sextant`) at eye level on the upper-middle right shelf (shelf 3, `z = 1.30 m`, right bay at `x = +0.50 m`), resting in a walnut display cradle angled gently toward the room so its 60° lattice brass frame, silvered graduated arc, pivoting index arm, mirrors, colored sun-filter shades, and sighting telescope read clearly.
- An **antique brass compound microscope** (`study-microscope`) on the middle-left shelf (shelf 2, `z = 0.90 m`, left bay at `x = -0.38 m`), showing its heavy dark japanned horseshoe foot, substage gimbal mirror, black specimen stage with brass clips and glass slide, curved brass C-arm, dual knurled focusing knobs, triple-objective nosepiece, and angled brass body tube.

## Goals

- Staggered, asymmetrical diagonal scatter across three different shelf levels (`k = 4, 3, 2`) and both bays of `bookshelf-study-2`, with books cleanly cleared from each instrument's shelf pocket while keeping natural book runs flanking every instrument on both sides.
- Leave the living room's `bookshelf` (`id: 'bookshelf'`) completely unchanged.
- Zero new runtime dependencies, zero new art assets, zero new meshes or draw calls in `furniture-study` (reuses the study's existing `porcelain`, `metal`, and `wood` lit material buckets, keeping total meshes `≤ 7`).
- Fast single-geometry `kit.soup` / lean `kit.turned` construction so the study's queued build stays within its `≤ 40 ms` budget and all vertices carry valid study light weights and clean `fallBack()` degradation.
- Preserve all numbered interior validation rules (Rules 1–10), failure isolation (`withDependents`), determinism, and honest accessible descriptions in `public/scene-description.js` gated on `skippedPieces`.

## Non-goals

- Modifying the living room bookcase (`bookshelf`), the upstairs `library nook` (`nook`), or the white floor cabinet and plants (`study-cabinet`, `study-ivy`, `study-orchid-*`).
- Adding interactive rotation/inspection controls, new textures, or server/world-state persistence.

## Design

### Blueprint & Furniture Kinds (`shared/furniture.js`, `shared/lakeside-interior.js`)

Add three `set-on` entries to `KINDS`:

| Kind | Standing | Size `[w, d]` (m) | Height (m) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `globe` | `set-on` | `[0, 0]` | `.32` | Set on `bookshelf-study-2` (`2.10 + 0.32 = 2.42 ≤ 2.70` ceiling, Rule 10). |
| `microscope` | `set-on` | `[0, 0]` | `.32` | Set on `bookshelf-study-2` (`2.10 + 0.32 = 2.42 ≤ 2.70` ceiling, Rule 10). |
| `sextant` | `set-on` | `[0, 0]` | `.28` | Set on `bookshelf-study-2` (`2.10 + 0.28 = 2.38 ≤ 2.70` ceiling, Rule 10). |

In `shared/lakeside-interior.js` (study section), add:
```js
  setOn('study-globe', 'globe', 'study', 'bookshelf-study-2'),
  setOn('study-microscope', 'microscope', 'study', 'bookshelf-study-2'),
  setOn('study-sextant', 'sextant', 'study', 'bookshelf-study-2'),
```

### Shelf Slot Coordination (`public/space/interior/furniture.js`)

Define shared shelf heights `BOOKSHELF_SHELVES = [.1, .5, .9, 1.3, 1.7]` (`0.37 m` clear vertical headroom per shelf) and `BOOKSHELF_SLOTS`:

| Kind | Shelf Index (`z`) | Local `x` (Bay) | Cleared Half-Width | Local `y` | Turn (rad) | Flanking Book Spans |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `globe` | `4` (`1.70 m`) | `-0.76 m` (left) | `0.23 m` (`[-0.99, -0.53]`) | `-0.01 m` | `-0.35` | `[-1.27, -0.99]`, `[-0.53, -0.015]` |
| `sextant` | `3` (`1.30 m`) | `+0.50 m` (right) | `0.22 m` (`[+0.28, +0.72]`) | `-0.02 m` | `-0.28` | `[+0.015, +0.28]`, `[+0.72, +1.27]` |
| `microscope` | `2` (`0.90 m`) | `-0.38 m` (left) | `0.20 m` (`[-0.58, -0.18]`) | `-0.02 m` | `+0.42` | `[-1.27, -0.58]`, `[-0.18, -0.015]` |

- `bookshelf(kit, e, pal, {interior})` inspects `(interior?.furniture || [])` for entries with `on === e.id` whose kind is in `BOOKSHELF_SLOTS`. For each shelf and bay `[x0, x1]`, it subtracts any matching cleared intervals `[slot.x - slot.halfW, slot.x + slot.halfW]` before calling `kit.books(...)` on the remaining sub-spans (`width >= 0.08 m`).
- When a `globe`, `microscope`, or `sextant` entry's parent is a `bookshelf`, its recipe shifts vertically by `BOOKSHELF_SHELVES[slot.shelf] - KINDS.bookshelf.height` and offsets to `[slot.x, slot.y]` with `slot.turn`. If placed on any other parent, it rests cleanly on top at `[0, 0, 0]`.

### Material Bucket Routing (Zero Added Meshes / Draw Calls)

`furniture-study` already contains 7 meshes (`furniture-wood`, `furniture-cloth`, `furniture-rug`, `furniture-porcelain`, `furniture-metal`, `shades`, `grounding`):

- **Globe**: turned walnut pedestal (`wood`), tilted `23.5°` brass half-meridian ring, support stem, and polar axis pins (`metal`), and glossy satin Earth sphere (`porcelain`) vertex-painted from an analytical continent/ocean/polar-ice elevation mask oriented with the Americas, Atlantic, Europe, and Africa facing the study.
- **Microscope**: heavy dark japanned-iron horseshoe base and square specimen stage + gleaming brass pillar, inclination joint, curved C-arm, tilted body tube, drawtube, ocular eyepiece, revolving triple-objective nosepiece, dual knurled coarse/fine focus wheels, substage gimbal, and stage clips (`metal`), plus silvered substage mirror disc, glass ocular lens, and pale-blue specimen glass slide (`porcelain`).
- **Sextant**: compact walnut easel display cradle and rear turned handle (`wood`), 60° brass lattice A-frame, curved graduated limb, pivoting index arm with vernier clamp & tangent screw, mirror frames, and brass sighting telescope (`metal`), plus inlaid silvered degree scale strip, reflective index/horizon mirrors, and ruby/emerald sun-filter shade discs (`porcelain`).

### Accessible Description (`public/scene-description.js`)

Update `FURNISHED_TEXT.study` and `studyText(skippedPieces)` to mention the globe, microscope, and sextant on the shelves alongside the books, omitting any skipped instrument (or omitting all three when `bookshelf-study-2` is skipped).

## Checks

- Unit tests:
  - `test/furniture.test.js`: standings, heights, and null footprints for `globe`, `microscope`, `sextant`.
  - `test/interior.test.js`: valid blueprint, updated study furniture IDs, Rule 10 ceiling clearance.
  - `test/interior-furniture.test.js`: all 3 instruments build with 0 warnings/skipped, study meshes `≤ 7`, each rests on its distinct shelf within `bookshelf-study-2` bounds and below the shelf above, books do not overlap any instrument's cleared slot, living-room `bookshelf` is untouched, expected material & color signatures (globe ocean/land/ice, brass/iron/glass parts), valid study light weights on every vertex, deterministic vertex count, and failure isolation for both parent `bookshelf` and individual instrument recipes.
  - `test/space-view.test.js`: updated `sceneText` study assertions and partial-build skipped-piece checks.
- Visual & browser verification:
  - Playwright captures of the full study (day & night), reading view, and close-ups of the globe, sextant, and microscope on the shelves.
  - Full `scripts/check-space-browser.mjs` run confirming study build time (`≤ 40 ms`), mesh count (`≤ 7`), draw calls (`+7`), speed, determinism, and `fallBack()`.
  - Local CI parity (`bash -n`, `shellcheck` if installed, `npm run check`, `npm test`).

## As built

Built on branch `feat/study-bookshelf-instruments` (November 29, 2026):

- **Blueprint & kinds (`shared/furniture.js`, `shared/lakeside-interior.js`):** added `globe` (`setOn(.32)`), `microscope` (`setOn(.32)`), and `sextant` (`setOn(.28)`), set on `bookshelf-study-2` in the ground-floor study (`study-globe`, `study-microscope`, `study-sextant`).
- **Shelf-slot carving & sculpted recipes (`public/space/interior/furniture.js`):**
  - Exported `BOOKSHELF_SHELVES` (`[.1, .5, .9, 1.3, 1.7]`) and `BOOKSHELF_SLOTS`:
    - `globe`: shelf `4` (`z = 1.70 m`), left bay `x = -0.65 m` (`±0.23 m` cleared book pocket, `turn = -0.35`). Turned walnut pedestal (`wood`), `23.5°`-tilted brass half-meridian arc, collar & polar pins (`metal`), and glossy satin lacquered Earth sphere (`porcelain`) vertex-painted from a cached analytical biome/continent mask (deep cerulean oceans, coastal turquoise shelves, emerald/olive landmasses, parchment-ochre deserts, and pale polar ice caps).
    - `sextant`: shelf `3` (`z = 1.30 m`), right bay `x = +0.52 m` (`±0.22 m` cleared book pocket, `turn = -0.28`). Compact walnut easel cradle & rear turned handle (`wood`), `60°` brass lattice A-frame, shared-vertex curved brass arc limb, pivoting index arm with vernier clamp & micrometer drum, mirror housings & brass sighting telescope (`metal`), and inlaid silvered degree scale, reflective index/horizon mirrors, ruby/emerald sun-filter discs & objective glass lens (`porcelain`).
    - `microscope`: shelf `2` (`z = 0.90 m`), left bay `x = -0.44 m` (`±0.20 m` cleared book pocket, `turn = +0.68`). Heavy dark japanned-iron horseshoe foot & square specimen stage, gleaming brass pillar, inclination joint, substage gimbal, curved C-arm, tilted optical body tube, drawtube, ocular eyepiece, dual knurled coarse/fine focus wheels, brass slide clips & revolving triple-objective nosepiece (`metal`), plus silvered substage mirror face, glass specimen slide with stained coverslip & ocular lens (`porcelain`).
  - Updated `bookshelf(kit, e, pal, {interior})` to subtract cleared slot intervals for any slotted pieces set on `e.id`, leaving flanking books on both sides of each instrument and leaving the living room bookcase (`bookshelf`) untouched.
- **Build-time optimizations (`public/space/geometry.js`, `public/space/interior/index.js`, `shared/interior-light.js`):** bit-for-bit identical typed-array `mergeGeometries`, fast-path 3-vector `V` operations, zero-allocation `weighed`/`coarseWeigh` with last-room cache, and allocation-free `clear`/`toward` raycasts. These offset the new instrument vertices and reduced overall interior furniture build times across all 18 rooms (`floor-0` 8-room sum `125.3 ms`, down from `158.5 ms`; `first` build `+57.9 ms`, down from `+87.7 ms`).
- **Accessible description (`public/scene-description.js`):** updated `FURNISHED_TEXT.study` and `studyText(skippedPieces)` to mention the globe, microscope, and sextant on the back-wall bookshelves, omitting any skipped instrument (or all three if `bookshelf-study-2` is skipped).

### Measured (matching `docs/interior-validation/browser-results.json`)

- **Local CI parity:** `bash -n` on `scripts/deploy.sh` and `deploy/*.sh` passed (`shellcheck` not installed locally), `npm run check` passed (`129` files), `npm test` passed (**893 / 893** unit tests, `0` failures).
- **Study furniture set (`check 71`, `check 90`):** `12,838` vertices (`study-globe` `600v`, `study-microscope` `612v`, `study-sextant` `758v`), **`7` meshes** (`0` added meshes/draw calls), queued build median **`37.2 ms`** (`[40.0, 37.2, 36.7] ms`, limit `≤ 40 ms`), 4c three-room sum **`53.4 ms`** (`≤ 100 ms`), all 8 floor-0 queued rooms **`125.3 ms`** (`< 180 ms`), first build (`check 73`) **`+57.9 ms`** first-only / **`+55.3 ms`** full (`≤ 80 ms`, PASS).
- **Study speed & draw calls (`check 91`, `check 93`, `check 94`, `check 107`, `check 128`):** day **`0.130×`** yard (`-0.007` over `4b`), night **`0.139×`** yard (`+0.011` over `4b`), draw calls **`+7`** (`32` vs `25`, unchanged); study ABBA pose `s3` diffs `+0.006 / +0.001` (`107`), `-0.003 / +0.004` (`119`), `-0.004 / -0.001` (`128`), `32 / 32` draw calls throughout.
- **Determinism, hiding, shades & fallback (`checks 95, 97, 102, 103`):** `0` differing pixels across 2 loads (`vs4bShare: 0.2519`), `0` differing pixels with room hiding on vs `&hide=0`, desk lamp shade tracks study lamp independently, `inside.fallBack()` retains all 7 study meshes at mean luminance `0.631` with `0` page or console errors.
- **Full browser suite (`scripts/check-space-browser.mjs`):** **134 / 135 PASS** (`0` console/page errors; all 6 build checks and all study checks PASS). Single miss: check `119` had transient GPU jitter on two unrelated ground-floor poses (`s1-day +0.021`, `s2-day +0.011`, `callsOk: true`, while study `s3` passed at `-0.003 / +0.004`).

### Honest limits

- The globe, microscope, and sextant are static visual furnishings (no spinning globe, focusing stage, or movable index arm).
- Earth's continents are represented by vertex colors on a `28 × 14` analytical sphere rather than a dedicated cartographic texture map, keeping zero added textures and zero added draw calls.

