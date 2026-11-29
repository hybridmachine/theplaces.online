# Cabin Interior Wall Paint & Wallpaper Implementation Plan

**Goal:** Replace the uniform off-white plaster walls across all 18 cabin rooms with a Heritage Lakeside Cottage palette of 11 comforting matte painted plaster rooms and 7 wallpapered rooms using 4 seamless matte heritage wallpaper patterns, while keeping ceilings warm cream plaster, doorway reveals neutral warm cream, and matching the hall stair enclosure and bedroom 2 upper chimney breast to their room's finish.

**Architecture:**
1. Add a pure, deep-frozen room wall-finish registry (`shared/lakeside-wall-finishes.js`) mapping all 18 room IDs to either matte painted plaster tints or one of 4 wallpaper slots (with optional colorway vertex tints and coordinated fallback ground colors).
2. Add 4 seamless opaque WebP wallpaper slots to `shared/lakeside-interior-art.js` and deterministic high-craft Canvas 2D heritage wallpaper generators in `scripts/interior-painter/wallpapers.js` (wired into `scripts/interior-painter/painter.js` and exported via `scripts/prepare-interior-assets.mjs`).
3. Extend `sheet()` in `public/space/geometry.js` with an optional `uvAt(point)` planar UV callback so wallpapered walls stay 100% plumb vertical and world-anchored even on sloped upstairs gable walls.
4. Route room walls, stair enclosure, stairwell bands, outer window reveals, and `bedroom-2`'s upper chimney breast (`fireplace.js`) to their room finish in `public/space/interior/index.js`, sharing the existing matte diffuse vertex-baked light shader (`sheen: 0`, zero new shader programs) with full `interiorArt = null` and `inside.fallBack()` support.
5. Add comprehensive unit tests (`test/interior-wall-finishes.test.js`), register all new files in `package.json`'s `scripts.check`, and run full CI parity + Chromium browser validation and visual review.

**Tech Stack:** Plain ES modules, Three.js 0.170 (vendored), `node --test`, Playwright offline asset exporter & browser check suite.

**Spec:** `docs/superpowers/specs/2026-11-29-cabin-wall-paint-wallpaper-design.md`.

## Global Constraints

- **Zero runtime dependencies & zero build step.** Register every new `.js` file in `package.json`'s `scripts.check`.
- **Zero new shader programs & zero scene lights.** All wallpaper materials use `sheen: 0` on `createInteriorLight`, sharing `made.plaster`'s compiled diffuse program.
- **Keep `INTERIOR_ART.budgetBytes` (`2,500,000` bytes) intact** and keep interior art lazily loaded (zero bytes on yard startup or `?space=0`).
- **Do not modify blueprint or walker rules.** `shared/lakeside-interior.js`, `shared/interior.js`, `shared/walker.js`, and `shared/sight.js` stay untouched.
- **Never dirty `data/world.sqlite`.** Use throwaway `A_VIEW_DB` for all browser runs.

## File Structure

- **New files:**
  - `shared/lakeside-wall-finishes.js` — deep-frozen `WALL_FINISHES`, `WALLPAPER_SLOTS`, `WALLPAPER_MESHES`, and `wallFinishOf(roomId)`
  - `scripts/interior-painter/wallpapers.js` — deterministic seamless Canvas 2D generators for `wallpaper-stripe`, `wallpaper-botanical`, `wallpaper-sprig`, and `wallpaper-trellis`
  - `public/assets/lakeside-interior-v1/wallpaper-{stripe,botanical,sprig,trellis}.webp` — exported WebP wallpaper assets
  - `test/interior-wall-finishes.test.js` — unit tests covering all 18 room finishes, planar sloped-wall UVs, wallpaper mesh routing, stair box, upper chimney breast, doorway raycasts, `inside.fallBack()`, and `interiorArt = null` fallback
- **Modified files:**
  - `shared/lakeside-interior-art.js` — register the 4 wallpaper slots in `INTERIOR_ART.surfaces`
  - `scripts/interior-painter/painter.js` — wire wallpaper seeds, plate configs, and `paintSlot` cases
  - `public/assets/lakeside-interior-v1/export.json` — regenerated manifest with hashes and byte sizes
  - `public/space/geometry.js` — add optional `uvAt` planar UV callback to `sheet()`
  - `public/space/interior/index.js` — per-room wall finish routing, 4 matte wallpaper materials, `FLAT` fallback wiring, planar wall UVs, stair box & window-reveal coloring
  - `public/space/interior/fireplace.js` — accept `upperWall` finish for `breast-upper` with planar UVs and `fallBack(flat)` switching
  - `package.json` — add `shared/lakeside-wall-finishes.js` and `scripts/interior-painter/wallpapers.js` to `scripts.check`
  - `test/stub-art.js` — add `stubInteriorArt()` helper
  - `test/interior-art.test.js` — add the 4 wallpaper slots to `EXPECTED_SLOTS`
  - `test/interior-furniture.test.js` — include the 4 wallpaper slots in the realistic-art material-binding test
  - Docs (on close-out): `docs/superpowers/specs/2026-11-29-cabin-wall-paint-wallpaper-design.md` (`As built`), `ARTWORK.md`, `README.md`, `CLAUDE.md`, `docs/interior-validation/README.md`, `docs/interior-validation/art-sheet.png`, `docs/interior-validation/browser-results.json`

---

### Task 1: Create `shared/lakeside-wall-finishes.js`

1. Author deep-frozen `WALLPAPER_SLOTS` (`['wallpaper-stripe', 'wallpaper-botanical', 'wallpaper-sprig', 'wallpaper-trellis']`) and `WALLPAPER_MESHES` (`{'wallpaper-stripe': 'walls-stripe', ...}`).
2. Define `WALL_FINISHES` for all 18 room IDs matching the spec table:
   - 11 matte paint rooms (`living`, `kitchen`, `study`, `passage`, `bath-ground`, `laundry`, `pantry`, `nook`, `sky-room`, `box-room`, `linen`), each with `kind: 'paint'`, `name`, `tint`, `legacy`, and `depth`.
   - 7 wallpaper rooms (`hall`, `dining`, `master`, `landing`, `bedroom-2`, `bedroom-3`, `bath-upper`), each with `kind: 'wallpaper'`, `name`, `slot`, `mesh`, `tint`, `ground`, `legacy`, and `depth`.
3. Export `DEFAULT_WALL_FINISH` (warm cream plaster) and `wallFinishOf(roomId)` returning `WALL_FINISHES[roomId] ?? DEFAULT_WALL_FINISH`.
4. Add `shared/lakeside-wall-finishes.js` to `package.json`'s `scripts.check`.

### Task 2: Register Wallpaper Slots & Build Procedural Heritage Wallpaper Generators

1. Add the 4 wallpaper slots to `INTERIOR_ART.surfaces` in `shared/lakeside-interior-art.js`:
   - `'wallpaper-stripe': {file: 'wallpaper-stripe.webp', size: 512, metres: .72}`
   - `'wallpaper-botanical': {file: 'wallpaper-botanical.webp', size: 1024, metres: .92}`
   - `'wallpaper-sprig': {file: 'wallpaper-sprig.webp', size: 512, metres: .68}`
   - `'wallpaper-trellis': {file: 'wallpaper-trellis.webp', size: 512, metres: .64}`
2. Create `scripts/interior-painter/wallpapers.js` with shared seamless rag-paper texture helper (`paperGround`) and exact 3×3 toroidal wraparound drawing helper (`drawWrapped`) for:
   - `paintWallpaperStripe(size, seed)` — woven oat-linen rag paper + heirloom ticking stripe bands and woven dash accents
   - `paintWallpaperBotanical(size, seed)` — celadon-sage matte paper + intertwining Arts & Crafts willow stems, two-tone lanceolate leaves with midribs, and cream/dusty-rose buds
   - `paintWallpaperSprig(size, seed)` — warm cream-parchment matte paper + half-drop wildflower sprigs (dusty rose, periwinkle blue, sage foliage, ochre buds)
   - `paintWallpaperTrellis(size, seed)` — warm chalk-cream paper + block-printed dusty lake-blue diagonal lattice, clover intersection rosettes, and delicate leaf medallions
3. Wire seeds, `PLATE_CONFIG` entries, and `paintSlot` switch cases in `scripts/interior-painter/painter.js`, and add `scripts/interior-painter/wallpapers.js` to `package.json`'s `scripts.check`.
4. Run `node scripts/prepare-interior-assets.mjs --only wallpaper-stripe,wallpaper-botanical,wallpaper-sprig,wallpaper-trellis` (then inspect `docs/interior-validation/art-sheet.png` and verify byte budget + zero 2×2 tiling seams).

### Task 3: Add Planar `uvAt` Support to `public/space/geometry.js`

1. Update `sheet(THREE, f, {ns = 1, nt = 1, tile = 1, uvOffset = [0, 0], uvAt = null, swapUv = false, outward = [0, 0, 1], colour} = {})` in `public/space/geometry.js`.
2. When `uvAt` is provided, compute `[u, v] = uvAt(p)` directly from the world point `p` (honoring `swapUv`), avoiding arc-length shearing along sloped upstairs wall tops while preserving exact existing output when `uvAt` is omitted.

### Task 4: Wire Per-Room Paint, Wallpaper Meshes, Projections & Fallbacks (`index.js`, `fireplace.js`)

1. In `public/space/interior/index.js`:
   - Import `WALLPAPER_SLOTS`, `WALLPAPER_MESHES`, `wallFinishOf` from `../../../shared/lakeside-wall-finishes.js`.
   - Create matte lit materials (`sheen: 0`) and matching Lambert fallback materials for all 4 `WALLPAPER_SLOTS`.
   - Build a cached per-room tint helper resolving lit vs unlit and real vs legacy (`hills.webp`) colors, plus `wallUv(axis, tile)`.
   - In `wallFace(...)`: resolve each single-room wall interval `[x0, x1]` via `roomAt` → `wallFinishOf(room.id)`; route wallpapered faces (when `hasReal`) to `wallBuckets[finish.mesh]` with planar `wallUv` and painted/fallback faces to `walls`.
   - In `holeFrame(...)`: keep internal doorway reveals (`side === 0`) and front doorway reveal (`h.door`) on neutral warm cream `plaster` (`walls`); paint outer wall-window reveals (`side !== 0 && !h.door`) using that room's wall paint color (or coordinated `ground` color for wallpapered `dining`).
   - Route the hall's plastered stair enclosure faces (`a = sa0`, `d = sd1`) and stairwell fascia bands to `hall`/`landing`'s finish (`wallpaper-stripe` when `hasReal`, `walls` on fallback) with planar `wallUv`.
   - Merge each non-empty `wallBuckets[meshName]` into a named shell mesh (`walls-stripe`, `walls-botanical`, `walls-sprig`, `walls-trellis`) and register them in `FLAT`.
   - Resolve `bedroom-2`'s wall finish into `upperWall` and pass it into `buildFireplace(...)`.
2. In `public/space/interior/fireplace.js`:
   - Accept optional `upperWall` (`{material, flatKey, colour, tile, uvFront, uvSide}`) with safe default to `materials.plaster` / `tints.plaster` / `PLASTER_TILE`.
   - Build `breast-upper` with planar UVs aligned to `bedroom-2`'s walls and `upperWall.material`.
   - Update `fireplace.fallBack(flat)` to set `breast-upper.material = flat[upperWall.flatKey] ?? flat.plaster ?? flat.plastered`.

### Task 5: Unit Tests & Local CI Parity

1. Add `stubInteriorArt()` in `test/stub-art.js`.
2. Update `test/interior-art.test.js` (`EXPECTED_SLOTS`) and `test/interior-furniture.test.js` (realistic-art test slots).
3. Create `test/interior-wall-finishes.test.js` testing:
   - Complete 18-room finish coverage & immutability
   - Wallpaper mesh generation, texture bindings, light/spill attributes, and shared light uniforms with `stubInteriorArt()`
   - Plumb-vertical planar UVs on sloped upstairs gable walls (`bedroom-2`, `bedroom-3`, `landing`, `bath-upper`)
   - Neutral warm-cream ceilings and doorway reveals; painted room vertex-color differentiation; room-matched hall stair enclosure and `bedroom-2` upper chimney breast
   - Zero raycast hits through all 17 openings and front door across `walls` and all `walls-*` meshes
   - `inside.fallBack()` Lambert transition across all wallpaper meshes and `breast-upper`
   - Graceful `interiorArt = null` fallback (all walls merged into `walls` with fallback colors, zero wallpaper meshes)
4. Run full local CI parity:
   ```sh
   (for f in scripts/deploy.sh deploy/*.sh; do bash -n "$f" || exit 1; done)
   shellcheck scripts/deploy.sh deploy/*.sh
   npm run check
   npm test
   ```

### Task 6: Chromium Browser Validation, Visual Inspection & Close-Out

1. Start a temporary server on port `4190` with a throwaway `A_VIEW_DB`, run `node scripts/check-space-browser.mjs` (under `caffeinate -di`), and confirm `135 / 135` PASS with `0` errors and all speed/build/ABBA/luminance budgets met.
2. Visually inspect refreshed captures across all key painted and wallpapered rooms (`living`, `hall`, `dining`, `kitchen`, `study`, `master`, `bath-ground`, `landing`, `nook`, `bedroom-2`, `bedroom-3`, `sky-room`, `bath-upper`, and `light-fallback`) to verify color comfort, pattern scale, seamless tiling, vertical alignment on sloped walls, and warm evening lamplight harmony. Tune any tint or pattern contrast if visual inspection reveals anything too loud, too pale, or too busy, then re-verify.
3. Update `ARTWORK.md`, `README.md`, `CLAUDE.md`, `docs/interior-validation/README.md`, and append the **As built** section with measured metrics to `docs/superpowers/specs/2026-11-29-cabin-wall-paint-wallpaper-design.md`.
