# Cabin Interior Realistic Materials & Textures Implementation Plan

**Goal:** Replace the cabin interior's oil-painted look with realistic textures and materials — oak floorboards, fine wood grain, bright white glazed porcelain, woven fabric and rugs, fine matte lime plaster, dressed hearthstone, brushed/cast metals, and woven wicker — while disabling `PainterlyPass` indoors and keeping the exterior lakeside yard completely untouched in its oil-painted style.

**Architecture:**
1. Create a lazy-loaded interior texture bundle (`shared/lakeside-interior-art.js`, `public/space/interior-art-loader.js`, `public/assets/lakeside-interior-v1/`) generated via an offline pipeline (`scripts/prepare-interior-assets.mjs` + `artwork/lakeside-interior-v1/plates/` + `scripts/interior-painter/painter.js`).
2. Disable `PainterlyPass` indoors in `public/space/space-view.js` so `drawIndoors()` always renders rooms, live window views, and overlay straight to the MSAA WebGL2 canvas.
3. Extend `public/space/interior/light.js` with optional per-material surface sheen (`sheen`, `gloss`, `metallic`) under the existing zero-light vertex-baked `vLight` system.
4. Wire realistic material presets, world-anchored floor/wall UVs, vertical wood-grain UV orientation, recalibrated realistic palettes (including true bright white porcelain), and separated furniture mesh buckets (`wood`, `cloth`, `rug`, `porcelain`, `metal`, `wicker`, `stone`, `shades`, `grounding`) across `geometry.js`, `interior/index.js`, `interior/fireplace.js`, `interior/fittings.js`, `interior/furniture-kit.js`, and `interior/furniture.js`.
5. Validate with unit tests, full Playwright browser suite, and visual inspection of refreshed captures across all representative rooms.

**Tech Stack:** Plain ES modules, Three.js 0.170 (vendored), `node --test`, Playwright (offline WebP export + browser validation).

**Spec:** `docs/superpowers/specs/2026-11-28-cabin-realistic-materials-design.md`.

## Global Constraints

- **Zero runtime dependencies & zero build step.** Register every new `.js`/`.mjs` file in `package.json`'s `scripts.check`.
- **Zero exterior regression.** Do not modify `public/assets/lakeside-space-v1/`, yard rendering, or `?space=0` behavior (`?space=0` and yard arrival must make zero requests to `lakeside-interior-v1`).
- **Zero runtime Three.js scene lights indoors.** Keep `shared/interior-light.js` and `vLight` math intact.
- **Do not break blueprint or walker rules.** `shared/lakeside-interior.js`, `shared/interior.js`, `shared/walker.js`, and `shared/sight.js` stay untouched.
- **Never dirty `data/world.sqlite`.** Use throwaway `A_VIEW_DB` for browser runs.

## File Structure

- **New files:**
  - `shared/lakeside-interior-art.js` — frozen `INTERIOR_ART` manifest & `interiorArtFiles()` helper
  - `public/space/interior-art-loader.js` — lazy `loadInteriorArt(THREE, renderer, ...)` loader
  - `scripts/interior-painter/painter.js` — deterministic procedural textures (`porcelain`, `metal`, plus fallbacks for all 9 slots) and plate tileability/leveling helpers
  - `scripts/prepare-interior-assets.mjs` — offline Chromium WebP exporter, manifest writer, and 2×2 contact-sheet generator
  - `artwork/lakeside-interior-v1/plates/README.md` + seamless source plates (`plaster.png`, `floorboards.png`, `wood.png`, `fabric.png`, `rug.png`, `hearthstone.png`, `wicker.png`)
  - `public/assets/lakeside-interior-v1/*.webp` + `export.json`
  - `test/interior-art.test.js`
- **Modified files:**
  - `public/space/geometry.js` — optional `uvOffset` and `swapUv` on `sheet()`
  - `public/space/interior/light.js` — optional `sheen`, `gloss`, `metallic` finish on `light.material(...)`
  - `public/space/interior/index.js` — 11 realistic material presets + Lambert fallbacks, world-anchored floor/wall UVs, recalibrated plaster/floorboard/joinery palettes, passing interior materials to fireplace/fittings/furniture
  - `public/space/interior/fireplace.js` — `hearthstone` material for breast/slab, `wood` for mantel, `plaster` for upper breast
  - `public/space/interior/fittings.js` — `metal` material with cast-iron tint for lamp ironwork
  - `public/space/interior/furniture-kit.js` — `swapUv` support for vertical wood grain on posts/rolls/turned wood
  - `public/space/interior/furniture.js` — expanded `SURFACES` & `MESHES` (`wood`, `cloth`, `rug`, `porcelain`, `metal`, `wicker`, `stone`, `shades`, `grounding`), recalibrated realistic `COLOURS` (true white porcelain/china), per-surface tile sizes, slice 4a recipe migration
  - `public/space/space-view.js` — disable `PainterlyPass` indoors (direct canvas render), lazy `loadInteriorArt()` prefetch & indoor-start await with graceful fallback, dispose `interiorArt`
  - `package.json` — add new `.js`/`.mjs` files to `scripts.check`
  - Tests: `test/interior-lit.test.js`, `test/interior-scene.test.js`, `test/interior-furniture.test.js`, `test/interior-fireplace.test.js`, `test/interior-fittings.test.js`, `test/space-view.test.js`, `scripts/check-space-browser.mjs`
  - Docs: `ARTWORK.md`, `README.md`, `DESIGN.md`, `CLAUDE.md`, `docs/interior-validation/README.md`, and `As built` section in the spec

---

### Task 1: Define interior art manifest, loader, and offline asset pipeline

**Files:**
- Create: `shared/lakeside-interior-art.js`
- Create: `public/space/interior-art-loader.js`
- Create: `scripts/interior-painter/painter.js`
- Create: `scripts/prepare-interior-assets.mjs`
- Create: `artwork/lakeside-interior-v1/plates/README.md`
- Create: `test/interior-art.test.js`
- Modify: `package.json` (`scripts.check`)

- [ ] **Step 1:** Author `shared/lakeside-interior-art.js` defining `INTERIOR_ART` (`version: 1`, `base: '/assets/lakeside-interior-v1/'`, `budgetBytes: 2_500_000`, `quality: 0.9`, 9 slots: `plaster`, `floorboards`, `wood`, `porcelain`, `fabric`, `rug`, `hearthstone`, `metal`, `wicker`) and `interiorArtFiles()`.
- [ ] **Step 2:** Author `public/space/interior-art-loader.js` exporting `loadInteriorArt(THREE, renderer, art = INTERIOR_ART, {timeoutMs = 10000} = {})` mirroring `art-loader.js` (all slots repeating sRGB with mipmaps and anisotropy up to 8, strict dimension check, clean timeout & disposal on failure).
- [ ] **Step 3:** Author `scripts/interior-painter/painter.js` with clean procedural generators (`porcelain` glazed ceramic, `metal` brushed/cast micro-grain, plus procedural fallback generators for the remaining 7 slots) and a subtle seamless-leveling pass for plates so no plate has large-scale brightness gradients when tiled across large walls/floors.
- [ ] **Step 4:** Author `scripts/prepare-interior-assets.mjs` (`node scripts/prepare-interior-assets.mjs [--only slot,slot]`) to encode plates/procedural canvases to WebP, write `public/assets/lakeside-interior-v1/export.json`, enforce `budgetBytes`, and render the 2×2 tiled contact sheet `docs/interior-validation/art-sheet.png`.
- [ ] **Step 5:** Add all new `.js`/`.mjs` files to `package.json` `scripts.check` and add `test/interior-art.test.js`.

---

### Task 2: Generate & verify realistic seamless interior texture plates

**Files:**
- Create: `artwork/lakeside-interior-v1/plates/{plaster,floorboards,wood,fabric,rug,hearthstone,wicker}.png`
- Generate: `public/assets/lakeside-interior-v1/*.webp`, `public/assets/lakeside-interior-v1/export.json`, `docs/interior-validation/art-sheet.png`

- [ ] **Step 1:** Generate photorealistic, flat-lit, orthogonal top-down seamless texture plates for:
  - `floorboards.png` (1024×1024): horizontal wide oak floorboards with clean subtle seams & natural wood grain, even flat illumination.
  - `wood.png` (1024×1024): fine seamless light oak furniture wood grain running horizontally (no board seams), neutral tone for tinting.
  - `fabric.png` (512×512): fine natural off-white woven linen/cotton cloth with clear crisp warp-and-weft threads.
  - `rug.png` (512×512): tactile light woven wool flatweave rug texture.
  - `plaster.png` (512×512): fine warm-white matte troweled lime plaster with very subtle micro-grain.
  - `hearthstone.png` (1024×1024): natural dressed cottage sandstone/limestone courses with recessed mortar.
  - `wicker.png` (512×512): natural interlocking woven rattan/willow basketry.
- [ ] **Step 2:** Verify seamless wrap (toroidal offset-check & seamless edge blending if needed) and flat luminance profile on every plate so tiling across a 7 m room shows zero seams or repeating dark bands.
- [ ] **Step 3:** Run `node scripts/prepare-interior-assets.mjs` to export all 9 WebP textures (`7` plates + `porcelain` & `metal` procedural) and `docs/interior-validation/art-sheet.png`.
- [ ] **Step 4:** Visually inspect `docs/interior-validation/art-sheet.png` (checking 2×2 tile seams, luminance balance, and clarity of wood grain, porcelain white, and fabric weave).
- [ ] **Step 5:** Run `npm run check && node --test test/interior-art.test.js`.

---

### Task 3: Add lightweight surface sheen to vertex-baked indoor lighting (`light.js`)

**Files:**
- Modify: `public/space/interior/light.js`
- Modify: `test/interior-lit.test.js`

- [ ] **Step 1:** Extend `createInteriorLight(...).material({base = null, sheen = 0, gloss = 24, metallic = 0, ...options})` in `public/space/interior/light.js`:
  - When `sheen <= 0`, emit the **exact** existing vertex & fragment shaders unchanged.
  - When `sheen > 0`, add `vWorldNormal` and `vViewDir` varyings and apply subtle grazing Fresnel + overhead-fill Blinn-Phong specular glint modulated by `vLight` (neutral white for porcelain/wood dielectric; blended toward `diffuseColor.rgb` by `metallic` for metals), with distinct `customProgramCacheKey` per finish preset.
- [ ] **Step 2:** Add unit tests in `test/interior-lit.test.js` confirming:
  - Diffuse materials (`sheen = 0`) keep exact GLSL and program cache key parity.
  - Glossy (`porcelain`), satin (`wood`), and metallic (`metal`) materials compile clean GLSL, share the exact same lighting uniforms (`day`, `fill`, `lamps`, `fire`, `warm`, `fireWarm`), use distinct program cache keys, and strip custom finish props (`sheen`, `gloss`, `metallic`) before passing options to `MeshBasicMaterial`.
- [ ] **Step 3:** Run `npm run check && node --test test/interior-lit.test.js`.

---

### Task 4: Wire realistic materials, UV alignment, and palettes across shell, fireplace, fittings, and furniture

**Files:**
- Modify: `public/space/geometry.js`
- Modify: `public/space/interior/index.js`
- Modify: `public/space/interior/fireplace.js`
- Modify: `public/space/interior/fittings.js`
- Modify: `public/space/interior/furniture-kit.js`
- Modify: `public/space/interior/furniture.js`
- Modify: `test/interior-scene.test.js`, `test/interior-fireplace.test.js`, `test/interior-fittings.test.js`, `test/interior-furniture.test.js`

- [ ] **Step 1:** Add optional `uvOffset = [0, 0]` and `swapUv = false` to `sheet()` in `public/space/geometry.js` (and `swapUv` option on `grid()` / `hexahedron()` / `post()` / `roll()` / `turned()` in `furniture-kit.js` so vertical wooden legs, posts, balusters, and rails align wood grain lengthwise).
- [ ] **Step 2:** Update `buildInterior(THREE, {interior, art, interiorArt = null, openings, ...})` in `public/space/interior/index.js`:
  - Build the 11 named lit materials (`plaster`, `floorboards`, `wood`, `woodLeaf`, `casement`, `cloth`, `rug`, `porcelain`, `metal`, `wicker`, `hearthstone`) from `interiorArt?.surfaces` (with clean fallback if `interiorArt` is absent) and matching `lambert()` fallbacks in `fallBack()`.
  - Apply `plaster` to `walls` & `ceilings`, `floorboards` to `floors` & stair treads/risers (world-anchored UVs so planks align seamlessly across doorways), `wood` to `frames`, `casement`, `door-leaf`, and stair landing rail.
  - Recalibrate plaster, floorboard, and dark joinery tints for the new realistic maps.
- [ ] **Step 3:** Update `public/space/interior/fireplace.js` to use `materials.hearthstone` for breast & slab, `materials.wood` for mantel, and `materials.plaster` for upper breast, with recalibrated realistic stone tints.
- [ ] **Step 4:** Update `public/space/interior/fittings.js` to use `materials.metal` with realistic cast-iron vertex tint for all 18 room lamp fixtures.
- [ ] **Step 5:** Update `public/space/interior/furniture.js`:
  - Expand `MESHES` and `SURFACES` to separate `wood`, `cloth`, `rug`, `porcelain` (`china` & `enamel`), `metal` (`iron`, `copper`, `brass`), `wicker`, `stone`, `shades`, and `grounding`.
  - Recalibrate `COLOURS` for realistic textures — making `enamel` pure crisp porcelain white and `china` warm bone-china white (removing the old dark-stone brightness hacks in `basin`, `toilet`, `bathtub`, `shower`, `jug`, `plates`, `bowl`, `cup`).
  - Migrate slice 4a recipes (`rug`, `runner`, `doormat`, `cup`, `clock`, `table-lamp`, `log-basket`, `fire-irons`, `umbrella-stand`, `jug`, `candlestick`, `mirror`, `picture`, `boots`) to emit parts onto their true realistic surface buckets with proper tile scales (`WOOD_TILE`, `FABRIC_TILE`, `RUG_TILE`, `PORCELAIN_TILE`, `METAL_TILE`, `WICKER_TILE`, `STONE_TILE`).
  - Update `fallBack(flat)` so every new furniture mesh bucket cleanly swaps to its matching Lambert fallback.
- [ ] **Step 6:** Update unit tests (`test/interior-scene.test.js`, `test/interior-fireplace.test.js`, `test/interior-fittings.test.js`, `test/interior-furniture.test.js`) and run:
  `npm run check && node --test test/interior*.test.js test/furniture.test.js test/walker.test.js test/sight.test.js`.

---

### Task 5: Disable `PainterlyPass` indoors and wire lazy interior art loading in `SpaceView`

**Files:**
- Modify: `public/space/space-view.js`
- Modify: `test/space-view.test.js`

- [ ] **Step 1:** Update `SpaceView.drawIndoors()` in `public/space/space-view.js` to always render directly to the WebGL2 canvas (`renderer.setRenderTarget(null); renderer.render(inside.scene, camera); hook.draw(renderer); hook.over?.(renderer);`), bypassing `PainterlyPass` indoors. Remove the now-obsolete `viewsBarred()` restriction and drop `stencil: true` from `makePass()` (since `PainterlyPass` only renders the yard).
- [ ] **Step 2:** Wire lazy `loadInteriorArt(THREE, renderer)` in `SpaceView`:
  - Prefetch when approaching the cottage door (within ~4.5 m or when `doorWanted` fires) and await cleanly in `build()` when restoring a remembered indoor pose.
  - Pass `this.interiorArt` into `buildInterior(...)`.
  - If loading fails or times out, log one warning and build with `interiorArt: null` so the door never stays stuck shut.
  - Dispose `this.interiorArt` in `releaseScene()`.
- [ ] **Step 3:** Update `test/space-view.test.js` for direct-to-canvas indoor rendering, lazy `loadInteriorArt` lifecycle (zero load at yard arrival, clean fallback on rejection, disposal on release), and run `npm run check && npm test`.

---

### Task 6: Browser verification, visual review, and documentation sync

**Files:**
- Modify: `scripts/check-space-browser.mjs`
- Update: `docs/interior-validation/README.md`, `docs/interior-validation/browser-results.json`, refreshed representative captures under `docs/interior-validation/`
- Update: `ARTWORK.md`, `README.md`, `DESIGN.md`, `CLAUDE.md`, `docs/superpowers/specs/2026-11-28-cabin-realistic-materials-design.md` (`As built` section)

- [ ] **Step 1:** Update `scripts/check-space-browser.mjs`:
  - Include `lakeside-interior-v1` in `SPACE_FILES` so `?space=0` proves zero interior asset requests.
  - Verify yard arrival (`/?check`) fetches zero `lakeside-interior-v1` files until approaching the door.
  - Update indoor pass/draw-call assertions where `PainterlyPass` is skipped indoors and new furniture material buckets are present (keep all build-time and frame-time budgets strict).
- [ ] **Step 2:** Start a throwaway server (`A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start`) and run `node scripts/check-space-browser.mjs` with the machine awake.
- [ ] **Step 3:** Visually inspect refreshed screenshots of key rooms:
  - Living room (oak floorboards, wood furniture grain, woven sofa/armchairs/rugs, natural hearthstone fireplace, painted yard through window)
  - Ground & upper bathrooms (clean bright white glossy porcelain bathtub, toilet, washbasin, shower tray, woven towels & shower curtain, dark cast-iron taps)
  - Kitchen & dining (wood grain dresser/table/chairs, white porcelain sink & china plates/bowls/cups, dark cast-iron range, copper kettle/pans)
  - Master bedroom & laundry & sky room (wood grain bed/wardrobes, crisp fabric bedding, woven wicker basket, copper wash tub, brass telescope)
  - Night & dusk views (verify white porcelain and plaster look warm and cozy under lamps/firelight, never glaring or flat)
  - `inside.fallBack()` frames (verify fallback remains clean and well-lit).
- [ ] **Step 4:** Tune any texture contrast, tile scale, sheen strength, or tint values spotted during visual review, then re-verify.
- [ ] **Step 5:** Run full CI parity checks (`bash -n`, `shellcheck`, `npm run check`, `npm test`), sync `ARTWORK.md`, `README.md`, `DESIGN.md`, `CLAUDE.md`, `docs/interior-validation/README.md`, and append the **As built** section to the spec.
