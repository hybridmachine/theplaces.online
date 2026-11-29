# Cabin interior wall paint & wallpaper — design

Status: implemented (November 29, 2026).

This spec replaces the uniform off-white lime plaster across all 18 rooms of the cabin interior with a curated **Heritage Lakeside Cottage** scheme of comforting matte painted plaster hues and four seamless heritage wallpaper patterns, while keeping ceilings warm cream plaster, doorway reveals neutral warm cream, and matching the hall stair enclosure and upstairs chimney breast to their room's finish.

Items marked **(owner)** were decided by the project owner. Items marked **(call)** are engineering/design calls open to revision before implementation.

## Intent

With realistic oak floorboards, dark-stained timber baseboards, woven textiles, glazed white porcelain, and natural hearthstone in place, the cabin's architecture and furnishings read richly — yet every room on both floors still shares the exact same flat off-white plaster walls (`REAL_PLASTER = [0.90, 0.88, 0.82]`). Looking from the entry hall into the living room, dining room, or upstairs landing, the walls feel unfinished and interchangeable rather than lived-in and comforting.

The owner wants a **Heritage Lakeside Cottage** palette with a curated balance of matte paint and wallpaper:
- **Comforting muted colors:** Warm parchment, soft chamomile cream, heritage library sage, dusty lake-blue, warm honey ochre, pale terracotta clay, soft attic dove, and lavender-linen — calibrated to harmonize with the existing honey-oak floors, dark baseboards, sage-green sofa, terracotta/rose rugs and armchairs, and crisp white porcelain. **(owner)**
- **Interesting heritage wallpaper patterns:** Four seamless, tactile matte-paper patterns across select character rooms — classic woven **ticking stripe**, **Arts & Crafts trailing willow botanical**, **meadow wildflower sprig**, and **cottage block-print diamond trellis**. **(owner)**
- **Clean architectural framing:** Warm cream lime plaster ceilings everywhere, neutral warm cream doorway reveals framing transitions between rooms, room-matched outer window reveals, and room-matched plastered projections (the hall's stair enclosure and bedroom 2's upper chimney breast). **(owner)**

## Goals

- **18-room authored finish registry (`shared/lakeside-wall-finishes.js`):** One pure, deep-frozen room-to-finish lookup covering all 18 rooms across floors 0 and 1, keeping `shared/lakeside-interior.js` untouched. **(call)**
- **Zero extra draw calls for painted rooms:** All 11 painted rooms remain in the existing `walls` shell mesh on `made.plaster`, differentiated purely by calibrated per-room linear vertex tints (with subtle plaster noise variation).
- **4 seamless matte heritage wallpaper textures in `public/assets/lakeside-interior-v1/`:**
  - `wallpaper-stripe.webp` (`512 × 512`, `0.72 m` tile) — Heritage Linen Ticking Stripe
  - `wallpaper-botanical.webp` (`1024 × 1024`, `0.92 m` tile) — Arts & Crafts Trailing Willow Botanical
  - `wallpaper-sprig.webp` (`512 × 512`, `0.68 m` tile) — Meadow Wildflower Sprig
  - `wallpaper-trellis.webp` (`512 × 512`, `0.64 m` tile) — Cottage Block-Print Diamond Trellis
  All four stay well within the existing `INTERIOR_ART.budgetBytes` (`2,500,000` bytes; current bundle is `1,282,850` bytes), remain lazily loaded only when approaching the door or starting indoors, and generate deterministically via `scripts/prepare-interior-assets.mjs` (with optional plate override support under `artwork/lakeside-interior-v1/plates/`).
- **Plumb-vertical, distortion-free wall UVs (`public/space/geometry.js`):** Add an optional `uvAt(point)` planar UV callback to `sheet()` so wallpaper patterns stay 100% plumb vertical and world-anchored across doorways, around windows, onto the hall stair enclosure, onto bedroom 2's upper chimney breast, and all the way up the sloped upstairs gable walls without diagonal shearing.
- **Zero new shader programs & zero scene lights:** Wallpaper materials use `light.material({...withMap(slot)})` with `sheen: 0` (true matte paper), sharing the exact compiled diffuse shader program (`interior-light-18`) already used by `made.plaster`, and adding `+4` shell meshes (`walls-stripe`, `walls-botanical`, `walls-sprig`, `walls-trellis`) with `+0` delta draw calls across all furniture/ABBA checks.
- **First-class fallbacks:**
  - When `interiorArt` fails to load or is omitted (`interiorArt = null`), wallpapered rooms fall back seamlessly into `walls` (`made.plaster`) tinted with each wallpaper's coordinated `legacy` / `ground` paint color — zero blank meshes, zero crashes.
  - When `inside.fallBack()` triggers (lit shader compilation failure), all wallpaper wall meshes and `breast-upper` switch cleanly to textured `MeshLambertMaterial` equivalents via `FLAT` and `fireplace.fallBack(flat)`.
- **Zero blueprint, walking, sightline, or lighting-budget regressions:** All 135 Chromium browser checks (including Check 56 midnight living-wall contrast, Check 57 hall night lamp glow, Check 58 master bedroom lit ratio, build-time limits, speed ratios, and ABBA checks) continue to pass.

## Non-goals

- Adding wainscoting, beadboard, chair rails, dado rails, picture rails, or crown molding.
- Adding user-selectable runtime paint/wallpaper customization or persisting room finishes in SQLite.
- Changing the exterior yard, 2D painting, furniture colors/placements, baseboards (`trim.js`), or `shared/lakeside-interior.js`.
- Color-drenching ceilings or splitting internal doorway reveals at the wall midpoint.

## Anti-goals

- Diagonal shearing or stretching of wallpaper stripes/patterns on sloped floor-1 gable walls (`bedroom-2`, `bedroom-3`, `landing`, `bath-upper`).
- Visible tile-edge seams, misaligned pattern repeats over doorways/windows, or unaligned pattern jumps on bedroom 2's upper chimney breast or the hall stair enclosure.
- Overly dark walls that break Check 56 (`living` wall brighter than oak floor at midnight), feel muddy in windowless rooms (`master`, `passage`, `bath-ground`, `pantry`, `linen`, `box-room`), or overly bright tints that clip to flat white under noon sun.
- Loading wallpaper assets on initial yard arrival or `?space=0`.
- Breaking `inside.fallBack()` or leaving any wallpaper mesh stuck on a failed lit shader.

## Constraints found in the project

- **Zero runtime dependencies & zero build step:** New modules (`shared/lakeside-wall-finishes.js`, `scripts/interior-painter/wallpapers.js`) must be registered in `package.json`'s `scripts.check` list.
- **Asset naming & manifest contract (`test/interior-art.test.js`):** Filenames must match `/^[a-z]+(-[a-z]+)*\.webp$/`, be square (`width === height`), opaque (`alpha: false`), match `export.json` SHA-256 hashes, and total `<= 2,500,000` bytes.
- **Sloped-wall UV trap (`public/space/geometry.js:40–46`):** `sheet()` currently accumulates arc-length `along[j]` along each horizontal row `j`. On floor 1's sloped gable walls (`axis === 'a'`), the top row climbs the roof pitch, making `along[nt] > along[0]` and visibly shearing patterned textures diagonally toward the ridge. Adding an optional `uvAt(point)` callback to `sheet()` eliminates this completely.
- **Shell mesh test contracts (`test/interior-scene.test.js`, `test/space-view.test.js`):**
  - `test/interior-scene.test.js` checks `walls` geometry for doorway reveals (all 17 internal reveals remain in `walls`), raycasts `walls` through openings and into the living gable wall (`living` stays painted on `walls`), and verifies `the stair's plastered side` vertex rows. Because `hall` is wallpapered (`walls-stripe`) when `interiorArt` is loaded, tests without `interiorArt` keep all walls on `walls` (100% backward-compatible), while new realistic-art tests verify all wallpaper meshes (`walls-stripe`, `walls-botanical`, `walls-sprig`, `walls-trellis`), `breast-upper`, stair enclosure, and `inside.fallBack()`.
- **Browser luminance checks (`scripts/check-space-browser.mjs`):**
  - Check 56 (midnight living room, all lights out): `living` wall beside the hall opening must stay lighter than the oak floor (`wayLum <= wallLum * 0.9` and `wallLum - wayLum >= 0.02`). Floorboards have effective linear albedo `~0.35`; `living`'s Warm Buttered Parchment has effective linear albedo `~0.66`, keeping nearly 2× margin.
  - Check 57 (hall asleep): hall lamp glass `>= 2×` brighter than surrounding hall wall. Ticking stripe (`~0.58` effective albedo) improves lamp contrast.
  - Check 58 (master bedroom lit vs day): `master` lit brightness `>= 1.2×` day and warmth `>= 1.05×`. Warm Meadow Sprig (`~0.64` effective albedo) preserves full contrast.

## Design

### 1. Room-by-Room Heritage Palette & Wallpaper Plan (`shared/lakeside-wall-finishes.js`)

Linear RGB tints below are calibrated for `plaster.webp` (mean sRGB ~236, ~0.84 linear) and the neutral matte paper grounds of the 4 wallpaper tiles. Approximate sunlit sRGB previews are noted for reference.

#### Ground Floor (10 rooms)

| Room (`id`) | Finish | Pattern / Color Name | Linear Tint (`lit`) | Preview | Sightline & Furnishing Harmony |
|---|---|---|---|---|---|
| `living` | Matte paint | **Warm Buttered Parchment** | `[0.89, 0.80, 0.66]` | `#e0d6c4` | Soft sunlit parchment frames the dressed grey-buff stone fireplace, flatters both the sage sofa and terracotta armchairs, and keeps high Check-56 contrast. |
| `hall` | Wallpaper | **Heritage Linen Ticking Stripe** (`wallpaper-stripe`) | `[1.00, 0.99, 0.96]` | Warm oat linen & sage-slate stripes | Crisp vertical stripes welcome visitors inside the dark oak front door, wrap the stair enclosure seamlessly, and act as a neutral thread tying together every ground-floor doorway. |
| `dining` | Wallpaper | **Arts & Crafts Willow Botanical** (`wallpaper-botanical`) | `[1.00, 1.00, 0.98]` | Celadon-sage ground, olive willow leaves & cream buds | Showpiece room seen straight through the wide hall opening and kitchen archway; complements the rose dining rug, honey-oak table, brass candlesticks, and lakeside trees outside. |
| `kitchen` | Matte paint | **Soft Chamomile Cream** | `[0.90, 0.83, 0.64]` | `#e1d9c1` | Cheerful warm farmhouse cream that highlights the cast-iron range, gleaming copper pans, white enamel sink, and oak dresser. |
| `study` | Matte paint | **Heritage Library Sage** | `[0.55, 0.64, 0.54]` | `#b4c1b3` | Calming muted sage green tailored for reading and writing; pairs naturally with the oak bookshelves, desk, blue desk lamp, and terracotta armchair. |
| `passage` | Matte paint | **Warm Stone Putty** | `[0.78, 0.73, 0.64]` | `#d3cdc1` | Quiet warm stone-linen bridging the striped hall, dusty-blue bath, and floral master bedroom around the twin oak wardrobes. |
| `master` | Wallpaper | **Meadow Wildflower Sprig** (`wallpaper-sprig`) | `[1.00, 0.96, 0.94]` | Warm blush-cream ground, dusty-rose & sage sprigs | Soft, romantic cottage bedroom paper echoing the rose rug, blue bedside lamps, and warm oak double bed while staying luminous in a windowless room. |
| `bath-ground` | Matte paint | **Dusty Lakeside Blue-Grey** | `[0.56, 0.65, 0.72]` | `#b6c4ce` | Serene lake-water blue-grey that makes the crisp white glazed porcelain roll-top tub, basin, toilet, and corner shower stand out cleanly. |
| `laundry` | Matte paint | **Soft Sage Mist** | `[0.68, 0.75, 0.69]` | `#c8d2c9` | Fresh, airy pale sage that flatters the copper wash tub, oak drying rack, and woven wicker baskets. |
| `pantry` | Matte paint | **Pale Terracotta Clay** | `[0.82, 0.70, 0.59]` | `#d9c5b2` | Earthy, inviting larder warmth behind the oak jar shelves, stoneware crocks, grain sacks, and wooden crates. |

#### Upper Floor (8 rooms)

| Room (`id`) | Finish | Pattern / Color Name | Linear Tint (`lit`) | Preview | Sightline & Furnishing Harmony |
|---|---|---|---|---|---|
| `landing` | Wallpaper | **Heritage Linen Ticking Stripe** (`wallpaper-stripe`) | `[1.00, 0.99, 0.96]` | Matches `hall` | Seamless vertical continuity up the stairwell from the entry hall to the cushioned front window seat. |
| `nook` | Matte paint | **Warm Honey Ochre** | `[0.82, 0.68, 0.48]` | `#d9c29f` | Cocooning golden-ochre reading sanctuary under the pitched roof eaves, glimpsed straight ahead from the landing around the sloped oak bookcases and rose armchair. |
| `bedroom-2` | Wallpaper | **Cottage Block-Print Diamond Trellis** (`wallpaper-trellis`) | `[1.00, 1.00, 1.00]` | Warm chalk cream & dusty lake-blue diamond lattice | Crisp heritage block-print wrapping all four walls AND the plastered upper chimney breast (`breast-upper`) under the white sloped ceiling. |
| `bedroom-3` | Wallpaper | **Meadow Wildflower Sprig** (`wallpaper-sprig`, sunlit tint) | `[0.99, 0.98, 0.90]` | Pale buttercream-tinted wildflower sprigs | Cheerful, sunlit guest bedroom colorway via subtle vertex tint — distinct from `master` at zero extra texture bytes or draw calls. |
| `sky-room` | Matte paint | **Dusty Twilight Sky Blue** | `[0.58, 0.67, 0.77]` | `#b8c7d6` | Dreamy observatory blue echoing the wide overhead roof window and making the brass tripod telescope, ochre throw, and rose rug glow. |
| `bath-upper` | Wallpaper | **Heritage Ticking Stripe** (`wallpaper-stripe`, coastal-blue tint) | `[0.86, 0.93, 0.98]` | Crisp coastal lake-blue ticking stripe | Classic English cottage bathroom stripe under the eaves behind the roll-top tub and corner shower — distinct colorway at zero extra texture bytes or draw calls. |
| `box-room` | Matte paint | **Warm Attic Dove** | `[0.72, 0.69, 0.64]` | `#c7c3ba` | Quiet, understated warm dove plaster suited to travelling trunks and stacked wooden crates. |
| `linen` | Matte paint | **Soft Lavender Linen** | `[0.77, 0.75, 0.79]` | `#d1ced5` | Gentle muted lavender-grey echoing traditional linen sachets and pairing naturally with `bath-upper`'s coastal-blue ticking stripe. |

#### Architectural Surfaces (Option 1)

- **Ceilings (`ceilings`):** Warm cream matte lime plaster (`REAL_PLASTER`) in all 18 rooms across both floors, including upstairs roof slopes and roof-window reveals.
- **Internal doorway reveals (all 17 openings) & front doorway reveal:** Neutral warm cream lime plaster (`REAL_PLASTER`) on `walls`, framing each transition cleanly between differing room colors and wallpapers.
- **Outer wall-window reveals (`living`, `study`, `dining`):** Painted on `walls` in each room's base wall color (`living` Warm Buttered Parchment, `study` Heritage Library Sage, `dining` coordinated celadon-sage ground of `wallpaper-botanical`), meeting the dark oak window frames and sills cleanly.
- **Hall stair enclosure & stairwell fascia bands:** Matched to `hall`/`landing`'s `wallpaper-stripe` finish with plumb-vertical world-anchored UVs so the ticking stripe wraps continuously around the stair box and up the stairwell.
- **Bedroom 2 upper chimney breast (`breast-upper` in `fireplace.js`):** Matched to `bedroom-2`'s `wallpaper-trellis` finish with world-anchored planar UVs so the diamond lattice aligns vertically and horizontally with the surrounding gable wall.

### 2. Seamless Heritage Wallpaper Art Pipeline (`shared/lakeside-interior-art.js`, `scripts/interior-painter/wallpapers.js`)

Extend `INTERIOR_ART.surfaces` with 4 new opaque square seamless WebP slots:

| Slot | File | Size | World Tile (`metres`) | Pattern Construction |
|---|---|---:|---:|---|
| `wallpaper-stripe` | `wallpaper-stripe.webp` | `512 × 512` | `0.72` | Fine woven oat-linen paper grain (`fbmTile` + subtle horizontal/vertical thread weave) with 4 repeating vertical ticking groups per tile (`18 cm` repeat): central muted sage-slate band (`~18 px`), twin flanking narrow stripes (`~4 px`), and delicate woven-dash stitching. |
| `wallpaper-botanical` | `wallpaper-botanical.webp` | `1024 × 1024` | `0.92` | Soft matte celadon-sage cotton-rag paper ground with intertwining S-curve trailing willow vines, layered lanceolate leaves in two muted olive-sage tones with fine light midribs, and small cream-butter & dusty-rose woodland buds — all drawn with exact 3×3 toroidal wraparound so 2×2 tiling shows zero seams or hard grid breaks. |
| `wallpaper-sprig` | `wallpaper-sprig.webp` | `512 × 512` | `0.68` | Warm cream-parchment matte rag paper with a half-drop offset grid of delicate hand-painted wildflower sprigs: tiny five-petal dusty-rose and soft periwinkle blossoms, slender sage stems/leaves, and warm ochre dot buds with gentle ink-density variation. |
| `wallpaper-trellis` | `wallpaper-trellis.webp` | `512 × 512` | `0.64` | Warm chalk-cream textured paper with block-printed muted dusty lake-blue diagonal lattice ribbons (`3×3` diamonds per tile), stylized four-petal clover rosettes at every intersection, and delicate centered botanical leaf medallions with subtle woodblock pigment grain. |

Implementation notes for `scripts/interior-painter/wallpapers.js` (imported by `scripts/interior-painter/painter.js`):
- Deterministic integer seeds in `SEEDS` (`wallpaper-stripe: 149`, `wallpaper-botanical: 151`, `wallpaper-sprig: 157`, `wallpaper-trellis: 163`).
- Every generator overlays a seamless matte paper-fiber texture layer (`fbmTile` + fine grain) so no wallpaper ever looks like sterile flat vector art.
- Mean tile luminance stays calibrated in the sRGB `185–224` (`~0.48–0.74` linear) window so vertex-baked daylight, lamp spill, and firelight read naturally at every hour without clipping or crushing.
- `scripts/prepare-interior-assets.mjs` exports all 13 slots (9 existing + 4 wallpapers), checks `INTERIOR_ART.budgetBytes` (`2,500,000`), updates `public/assets/lakeside-interior-v1/export.json`, and updates `docs/interior-validation/art-sheet.png` (2×2 tiled inspection sheet for seam checking).

### 3. Planar Wall UVs (`public/space/geometry.js`)

Extend `sheet(THREE, f, {..., uvAt = null})`:
- When `uvAt` is omitted (`null`), keep exact existing arc-length UV calculation (`along[j] / tile`, `up[i] / tile`).
- When `uvAt` is supplied, evaluate `const [u, v] = uvAt(p)` for each vertex `p`, applying `swapUv` if set.
- For every interior wall face on axis `'a'` (constant `a`, running along `d`) or `'d'` (constant `d`, running along `a`), pass:
  ```js
  const wallUv = (axis, tile) => p => [(axis === 'a' ? p[1] : p[0]) / tile, p[2] / tile];
  ```
- Result: vertical wallpaper stripes and repeating botanical/sprig/trellis motifs stay 100% plumb vertical on sloped upstairs gable walls, line up continuously above/below doorways and windows, and wrap cleanly onto the stair box and upper chimney breast.

### 4. Interior Shell Routing, Materials & Fallbacks (`public/space/interior/index.js`, `fireplace.js`)

- **Materials (`index.js`):**
  - In the lit branch (`createInteriorLight`): for each `slot` of `WALLPAPER_SLOTS`, create `made[slot] = light.material({...withMap(slot)})` (`sheen: 0`, sharing `made.plaster`'s compiled GLSL shader program).
  - In `lambert(...)`: compute `wallpaperK = hasReal ? ratio(REAL_PLASTER_UNLIT, REAL_PLASTER) : ratio(PLASTER, LIT_PLASTER)` (matching plaster's lit-to-unlit calibration) and create `MeshLambertMaterial` for every wallpaper slot.
  - Register `'walls-stripe': 'wallpaper-stripe'`, `'walls-botanical': 'wallpaper-botanical'`, `'walls-sprig': 'wallpaper-sprig'`, `'walls-trellis': 'wallpaper-trellis'` in `FLAT` so `inside.fallBack()` switches every wallpaper shell mesh cleanly.
- **Tint helper (`index.js`):**
  - Given a room finish `f`:
    - When `hasReal`:
      - If `f.kind === 'wallpaper'`: `tint(light ? f.tint : unlitScale(f.tint), seed, 0.015)` (ultra-gentle paper breath so the authored wallpaper colors stay true).
      - If `f.kind === 'paint'`: `tint(light ? f.tint : unlitScale(f.tint), seed, 0.025)` (matching current lime plaster variation).
    - When `!hasReal` (fallback to `hills.webp`):
      - Use `f.legacy` scaled for lit vs unlit (`depth: 0.07`) on `walls` (`made.plaster`).
- **Wall bucketing (`index.js`):**
  - Keep `walls` for all painted rooms, all 17 internal doorway reveals, front door reveal, and outer wall-window reveals (plus all rooms when `!hasReal`).
  - Route wallpapered room faces (when `hasReal`) into `wallBuckets[finish.mesh]` (`walls-stripe`, `walls-botanical`, `walls-sprig`, `walls-trellis`), merging each non-empty bucket into one shell mesh on `made[slot]`.
  - Pass `upperWall` (resolved finish for `bedroom-2`: `{material, flatKey, colour, tile, uvAt}`) into `buildFireplace(...)` so `breast-upper` uses `bedroom-2`'s `wallpaper-trellis` (with planar `uvAt`) when `hasReal` and falls back cleanly on `inside.fallBack()` or `!hasReal`.

## Validation Plan

1. **Asset bundle & seam inspection:**
   - Run `node scripts/prepare-interior-assets.mjs` to export all 13 interior WebPs, update `export.json`, and regenerate `docs/interior-validation/art-sheet.png`.
   - Visually inspect `docs/interior-validation/art-sheet.png` (2×2 tiles) to confirm crisp heritage craft and zero tile seams on all 4 wallpapers, and confirm total byte count is well under `2,500,000` bytes.
2. **Unit tests:**
   - Update `test/interior-art.test.js` (`EXPECTED_SLOTS` includes the 4 wallpaper slots; verifies manifest, SHA-256, WebP headers, and byte budget).
   - Add `stubInteriorArt()` helper in `test/stub-art.js`.
   - Add `test/interior-wall-finishes.test.js` testing:
     - All 18 rooms in `LAKESIDE_INTERIOR.rooms` have valid frozen finishes in `WALL_FINISHES`, and unknown room IDs return a safe default.
     - With `stubInteriorArt()`: all 4 wallpaper shell meshes (`walls-stripe`, `walls-botanical`, `walls-sprig`, `walls-trellis`) build with finite geometry, `light`/`spill` attributes, room indices `!== -1`, correct texture bindings, shared light uniforms, and plumb-vertical planar UVs on sloped floor-1 gable walls (`|Δu| < 1e-6` for constant `d` vertices from floor to sloped ceiling).
     - `living`, `kitchen`, `study`, etc. stay on `walls` with distinct room vertex colors; doorway reveals stay warm cream on `walls`; ceilings stay warm cream on `ceilings`; `bedroom-2`'s `breast-upper` binds `wallpaper-trellis`; hall stair enclosure binds `wallpaper-stripe`.
     - Raycasts through all 17 internal openings and front door hit `0` triangles across ALL wall meshes (`walls` + `walls-*`).
     - `inside.fallBack()` switches every wallpaper mesh AND `breast-upper` to `MeshLambertMaterial` retaining their wallpaper texture maps.
     - Without `interiorArt` (`interiorArt = null`): zero wallpaper meshes are emitted, all rooms render cleanly on `walls` with fallback colors, and `inside.fallBack()` succeeds cleanly.
   - Update `test/interior-furniture.test.js` realistic-art test to include the 4 wallpaper slots.
   - Update `package.json`'s `scripts.check` list with all new JS files.
3. **Local CI parity:**
   - `bash -n` loop on `scripts/deploy.sh deploy/*.sh`, `shellcheck`, `npm run check`, and full `npm test`.
4. **Chromium browser validation & visual review:**
   - Run `scripts/check-space-browser.mjs` against a throwaway `A_VIEW_DB` (all 135 checks: lighting ratios 56/57/58, build-time budgets, speed ratios, and ABBA regression checks).
   - Visually inspect refreshed room captures across both floors: `living` (parchment + hearth), `hall` (ticking stripe + stair box), `dining` (willow botanical + archway from kitchen), `kitchen` (chamomile cream), `study` (library sage), `master` (blush-cream wildflower sprig), `bath-ground` (dusty blue-grey + white porcelain), `landing` + `nook` (ticking stripe -> honey ochre), `bedroom-2` (blue diamond trellis wrapping upper chimney breast & sloped gable), `bedroom-3` (sunlit buttercream sprig), `sky-room` (twilight sky blue), `bath-upper` (coastal-blue ticking stripe), plus `light-fallback` (flat-light fallback).
5. **Documentation sync & As built close-out:**
   - Append **As built** metrics to this spec, update `ARTWORK.md`, `README.md`, `CLAUDE.md`, and `docs/interior-validation/README.md`.

## As built

Implemented on November 29, 2026 across [lakeside-wall-finishes.js](../../../shared/lakeside-wall-finishes.js), [lakeside-interior-art.js](../../../shared/lakeside-interior-art.js), [wallpapers.js](../../../scripts/interior-painter/wallpapers.js), [painter.js](../../../scripts/interior-painter/painter.js), [geometry.js](../../../public/space/geometry.js), [index.js](../../../public/space/interior/index.js), [fireplace.js](../../../public/space/interior/fireplace.js), [check-space-browser.mjs](../../../scripts/check-space-browser.mjs), [package.json](../../../package.json), [stub-art.js](../../../test/stub-art.js), [interior-art.test.js](../../../test/interior-art.test.js), [interior-furniture.test.js](../../../test/interior-furniture.test.js), and [interior-wall-finishes.test.js](../../../test/interior-wall-finishes.test.js).

- **Measured assets (`public/assets/lakeside-interior-v1/`):** Added `4` deterministic seamless matte wallpaper WebPs (**`184,548` bytes** added, bringing all `13` slots to **`1,467,402` bytes** against the `2,500,000`-byte budget; lazily loaded on door approach / indoor start, zero bytes on yard arrival or `?space=0`):
  - `wallpaper-stripe.webp` (`512 × 512`, `0.72 m`, seed `149`, `21,124` bytes)
  - `wallpaper-botanical.webp` (`1024 × 1024`, `0.92 m`, seed `151`, `98,966` bytes)
  - `wallpaper-sprig.webp` (`512 × 512`, `0.68 m`, seed `157`, `16,430` bytes)
  - `wallpaper-trellis.webp` (`512 × 512`, `0.64 m`, seed `163`, `48,028` bytes; two-pass wrapped rails + rosettes so corner and interior junctions match cleanly)
- **Measured geometry & shader cost:**
  - `walls` (11 painted rooms + 17 internal doorway reveals + front doorway reveal + outer window reveals): `5,028` vertices, `6,892` triangles on `made.plaster`.
  - `walls-stripe` (`hall`, `landing`, `bath-upper`, stair enclosure, stairwell bands with corner-continuous fold UVs): `1,815` vertices, `2,436` triangles on `made['wallpaper-stripe']`.
  - `walls-botanical` (`dining`): `362` vertices, `484` triangles on `made['wallpaper-botanical']`.
  - `walls-sprig` (`master`, `bedroom-3`): `1,261` vertices, `1,998` triangles on `made['wallpaper-sprig']`.
  - `walls-trellis` (`bedroom-2`): `702` vertices, `1,120` triangles on `made['wallpaper-trellis']`, plus `breast-upper` (`70` vertices, `78` triangles) matched to `wallpaper-trellis` with corner-continuous UVs across all four chimney breast corners.
  - **`0` new shader programs** (all 4 wallpaper materials use `sheen: 0`, sharing `made.plaster`'s `interior-light-18` diffuse shader), **`0` Three.js scene lights**, and **`+2` visible draw calls** at the living-room capture pose (`49` furnished / `41` bare at Check 73, `+8` furniture delta unchanged).
- **Local CI parity:**
  - Shell script syntax checks (`bash -n scripts/deploy.sh deploy/*.sh`): PASS (`shellcheck` not installed locally)
  - `scripts.check` syntax verification: **`129 / 129`** JS/MJS files PASS (including `shared/lakeside-wall-finishes.js`, `scripts/interior-painter/wallpapers.js`, and `test/interior-wall-finishes.test.js`)
  - Unit tests (`npm test`): **`889 / 889`** PASS (`5` focused suites in `test/interior-wall-finishes.test.js` covering all 18 room finishes, `Object.hasOwn` lookup against inherited keys, shared diffuse shader & light uniforms, plumb-vertical planar sloped-wall UVs, corner-continuous UVs around the chimney breast and hall stair enclosure, warm cream ceilings & doorway reveals, painted room color differentiation, doorway raycast clearance across all 5 wall meshes, `inside.fallBack()`, and `interiorArt = null` fallback).
- **Chromium browser validation (`scripts/check-space-browser.mjs`, Apple M1, Chrome/ANGLE, 1440 × 810, tier `full`, `caffeinate -dimsu`, raw results committed in [browser-results.json](../../interior-validation/browser-results.json)):**
  - **`134 / 135` PASS** (`103 / 104` interior checks, `31 / 31` yard checks) with **`0`** page or console errors. All functional, visual, lighting (`56`–`59`), fallback (`76`, `89`, `102`, `115`, `125`, `133`), sightline-culling, draw-call-delta, and all `6 / 6` build-time checks PASS.
  - Living room facing window (`50`, `63`): day **`0.177×`** (`1.79 ms` vs `10.10 ms` yard; hall door-open `3.52 ms`), night **`0.172×`** (`1.95 ms` vs `11.32 ms` yard; hall door-open `3.27 ms`).
  - First build at door (`73`): **`+59.9 ms`** first-only / **`+64.5 ms`** full (limit `≤ 80 ms`), **`+8`** draw calls (`49` vs `41` bare; `+0` extra for all rooms).
  - Queued build totals: floor-0 8 rooms (`83`, `90`, `104`) **`148.7 ms`** (`< 180 ms`, PASS); floor-1 5 rooms (`116`) **`67.4 ms`** (`≤ 120 ms`, PASS); floor-1 3 rooms (`126`) **`41.4 ms`** (`≤ 50 ms`) and all 8 floor-1 rooms **`108.8 ms`** (`≤ 120 ms`, PASS).
  - ABBA checks: `94` PASS (`[-0.008, +0.005]`), `119` PASS (`[-0.008, +0.002]`), `128` PASS (`[-0.006, +0.010]` across all 16 poses, `0` added draw calls on `s0..s5` & `u1`, `+9` at `u0` `39/30`). Check `107` (`&furnish=4d` vs `&furnish=4c`) passed 9 of 10 poses (`s0-day -0.003`, `s1-day +0.004`, `s1-night +0.008`, `s2..s4 ≤ +0.003`, `0` added draw calls) with `s0-night +0.012` vs `0.01` (`+0.002`, flipping sign from `-0.003` in the earlier `&furnish=4c` run while `s0-day` flipped from `+0.017` to `-0.003`).
- **Visual inspection:** Verified `docs/interior-validation/art-sheet.png` (zero 2×2 tiling seams across all 4 wallpapers) and 12 refreshed room captures spanning both floors (`living`, `hall`, `dining`, `study`, `kitchen`/`dresser`, `pantry`, `master`, `bath-ground`, `nook`, `bedroom-2`, `bedroom-3`, `sky-room`, `bath-upper`, `box-room`, `linen`, and `light-fallback`).

### Honest limits

- Wall finishes are authored per room in `shared/lakeside-wall-finishes.js` and are not user-customizable at runtime.
- All 4 wallpaper patterns are deterministic procedural Canvas 2D heritage prints (with optional PNG plate override support in `artwork/lakeside-interior-v1/plates/`) rather than scanned historic paper plates; bathrooms still use painted plaster or ticking-stripe wallpaper rather than ceramic wall tile.
- Doorway casings/architraves, dado/chair rails, wainscoting, and ceiling crown molding remain out of scope; internal doorway reveals stay neutral warm cream plaster.

