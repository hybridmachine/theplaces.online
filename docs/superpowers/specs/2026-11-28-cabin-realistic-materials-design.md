# Cabin interior realistic materials & textures — design

Status: implemented (November 28, 2026).

This spec redesigns the visual presentation inside the 18-room cabin interior so it reads as a **realistic, crisp cottage interior** — natural wood grain and plank floorboards, clean bright white glazed porcelain, authentic woven fabric and rugs, matte lime plaster, dressed hearthstone, brushed/cast metals, and woven wicker — while leaving the exterior lakeside yard and 2D painting completely untouched in their oil-painted style.

Items marked **(owner)** were decided by the project owner. Items marked **(call)** are engineering/design calls open to revision before implementation.

## Intent

Outside in the yard, the oil-painted look (brushwork textures + anisotropic Kuwahara `PainterlyPass`) gives the lakeside landscape its quiet, painterly character. Inside the cabin, however, reusing the yard's blotchy `hills.webp` brushwork and yellow exterior `stone.webp` masonry — then running the oil-paint Kuwahara, impasto, bristle, and canvas-weave post-processing over the room — makes wooden tables look mottled, fabric sofas look smeared, and white porcelain bathtubs, toilets, basins, and china plates look like yellow stacked stonework.

Inside the cabin, the owner wants **realism**:
- **Wood** shows clear, natural wood grain (wide oak floorboards with plank seams on floors/treads; fine grain on furniture, doors, frames, and stair joinery). **(owner)**
- **Porcelain & china** look crisp, clean, luminous **white** like real glazed porcelain (bathtubs, toilets, basins, shower tray, kitchen sink, plates, bowls, cups, jugs, jars). **(owner)**
- **Fabric** looks like real woven textile (visible weave on sofas, armchairs, cushions, bedding, drapes, towels, shower curtains, throws, coats, books, folded linens, plus heavier woven rugs). **(owner)**
- **No oil-paint look indoors:** `PainterlyPass` is turned off inside the cabin, and every interior surface uses realistic textures and subtle physically plausible surface sheen. **(owner)**

## Goals

- **Disable `PainterlyPass` indoors:** `SpaceView.drawIndoors()` renders the cabin interior, live window/door views, and lighting overlay directly to the WebGL2 canvas with hardware MSAA and the canvas's own stencil buffer. No Kuwahara stroke blur, no impasto ridges, no bristle streaks, and no canvas weave over any indoor frame. **(owner)**
- **Dedicated, lazy-loaded interior texture bundle (`public/assets/lakeside-interior-v1/`):** 9 seamless WebP textures authored specifically for interior realism, defined in `shared/lakeside-interior-art.js`, loaded lazily on demand (`public/space/interior-art-loader.js`) so initial yard startup and `?space=0` pay **zero** extra bytes or requests. **(owner)**
- **Hybrid high-realism asset pipeline (`scripts/prepare-interior-assets.mjs`):** seamless photorealistic texture plates under `artwork/lakeside-interior-v1/plates/` for organic surfaces (`plaster`, `floorboards`, `wood`, `fabric`, `rug`, `hearthstone`, `wicker`) paired with clean procedural/glazed maps for `porcelain` and `metal`, exported to WebP with `export.json` manifest (SHA-256, dimensions, byte budget) and a 2×2-tiled contact sheet at `docs/interior-validation/art-sheet.png`. **(owner)**
- **Subtle material sheen under vertex-baked lighting (`public/space/interior/light.js`):** keep zero runtime Three.js lights indoors and keep the exact `vLight` light-field math, while adding lightweight per-material Fresnel + overhead-fill specular glaze/sheen (`sheen`, `gloss`, `metalness` tint) so white porcelain/china looks genuinely glazed, metals have soft metallic glint, wood has gentle satin finish, and plaster/fabric/rugs/wicker remain true matte. **(owner)**
- **Clean material separation across all 18 rooms:** expand `SURFACES` and furniture mesh buckets in `public/space/interior/furniture.js` (`wood`, `cloth`, `rug`, `porcelain`, `metal`, `wicker`, `stone`, `shades`, `grounding`), migrate early slice 4a recipes (`living` & `hall`) to route every sub-part to its true surface, and wire shell/fireplace/fittings to their dedicated interior maps.
- **Natural UV alignment and grain direction:** anchor floorboard UVs in world coordinates so planks align seamlessly across doorways and stairwell cuts, and orient furniture wood grain along vertical posts/legs/balusters as well as horizontal tabletops and rails.
- **Clean fallbacks and zero regressions:** missing/broken interior textures fall back gracefully without locking the door shut; `inside.fallBack()` (Lambert fallback) works across every new material; all Node tests, CI checks, build-time budgets, and indoor frame-time budgets pass (with indoor GPU frame time expected to improve noticeably after skipping `PainterlyPass`).

## Non-goals

- Changing the exterior yard, exterior cabin walls/roof, 2D painting, or `public/assets/lakeside-space-v1/`.
- Adding runtime Three.js scene lights, shadow maps, or PBR environment cubemaps (the zero-light vertex-baked `shared/interior-light.js` system stays the single source of indoor illumination).
- Changing the cabin blueprint, room dimensions, furniture placements, walker collision rules, or sightline culling (`shared/lakeside-interior.js`, `shared/interior.js`, `shared/walker.js`, `shared/sight.js`).
- Adding interactive fixtures (taps, switches, drawers, telescope).
- Server or database schema changes.

## Anti-goals

- Loading interior textures on page load in the yard or under `?space=0`.
- Letting missing/slow interior texture fetches permanently trap the visitor outside the front door.
- Blowing out bright white porcelain or cream plaster into flat clipped white under noon daylight (subtle form shading, recessed `TUCK` shadows, and gentle sheen must keep 3D geometry readable at every hour).
- Leaving any room or slice-4a prop (cup, mantel jug, candlesticks, fire irons, clock, umbrella stand, log basket, mirror, picture) on the wrong material.

## Constraints found in the project

- **Zero runtime dependencies & zero build step:** plain ES modules on Node ≥ 24, vendored Three.js 0.170, static WebP assets under `public/assets/`. Every new `.js`/`.mjs` file must be appended to `scripts.check` in `package.json`.
- **Two sources of the oil-painted look indoors:**
  1. `SpaceView.drawIndoors()` (`public/space/space-view.js:321–322`) routes indoor frames through `this.pass.render(this.inside.scene, this.camera, {water: false, views: hook})`, running Kuwahara, impasto, bristle, and canvas-weave shaders over the entire room.
  2. `public/space/interior/index.js`, `fireplace.js`, `fittings.js`, and `furniture.js` map only `art.surfaces.hills` (dark greenish-brown oil brushwork, ~0.33 linear average) and `art.surfaces.stone` (yellow-ochre exterior masonry) onto every surface in all 18 rooms — including `enamel` and `china` mapped onto `stone`.
- **Window views & `PainterlyPass` simplification:** `SpaceView.drawIndoors()` already has a working direct-to-canvas path (`renderer.render(scene, camera); hook.draw(renderer); hook.over?.(renderer);`). Making indoors always draw directly to the canvas eliminates the need for a stencil buffer on `PainterlyPass`'s multisampled `sceneTarget` and removes the `viewsBarred()` restriction on devices with `WEBGL_multisampled_render_to_texture` (live windows now work on those devices too!).
- **Lazy build synchronization:** `SpaceView.buildInside()` is currently synchronous and triggered when `doorWanted(...)` becomes true (within 1.5 m of the front door) or on indoor startup. Introducing async interior art loading requires prefetching before/at `doorWanted` (and awaiting in `build()` when starting indoors) while keeping a clean timeout/error fallback so `buildInside()` always completes.
- **Test contracts to update intentionally:**
  - `test/interior-lit.test.js` pins exact GLSL lines in `light.js` for diffuse materials (`sheen = 0`). Keeping diffuse shaders byte-identical when `sheen === 0` preserves every existing assertion while adding new tests for `sheen > 0`.
  - `test/interior-furniture.test.js` asserts `MESHES` names, `inside.furniture.meshes === 5` for the first set, and `furniture-wood.material === floors.material`. Splitting `floors` (`floorboards`) from `furniture-wood` (`wood`) and adding `rug`/`porcelain`/`metal`/`wicker` requires updating those specific material/mesh-count assertions cleanly.
  - `test/space-view.test.js` tests `PainterlyPass` with `{water: false, views}` and `viewsBarred()`. Those tests should be updated to reflect direct-to-canvas indoor rendering (while keeping `PainterlyPass` unit tests for the yard intact).
  - `scripts/check-space-browser.mjs` checks `SPACE_FILES` (`?space=0`), `waterMask === 0` indoors (check 33/34), draw-call limits, build-time budgets, and ABBA speed checks.

## Design

### 1. Direct-to-Canvas Realistic Rendering Indoors (`public/space/space-view.js`, `public/space/painterly-pass.js`)

- In `SpaceView.drawIndoors()`:
  - Always bind the default framebuffer (`this.renderer.setRenderTarget(null)`) and render directly to the WebGL2 canvas:
    ```js
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.inside.scene, this.camera);
    hook.draw(this.renderer);
    hook.over?.(this.renderer);
    ```
  - Never call `this.pass.render(...)` indoors. Hardware MSAA (`antialias: true`) and the canvas's own stencil buffer (`stencil: !!this.interior`) handle antialiasing and live window/door views cleanly at full resolution.
  - Live window views (`window-views.js`) draw the shared yard scene (which keeps its painted `lakeside-space-v1` textures and sky dome) straight into each stenciled pane — crisp frames, zero Kuwahara bleed across mullions, and lower GPU cost.
- `SpaceView.viewsBarred()` becomes unnecessary (always `false`), and `makePass()` no longer needs `{stencil: true}` on the painterly pass's multisampled `sceneTarget` (simplifying yard rendering on mobile GPUs as a bonus). **(call)**
- Keep `PainterlyPass` intact for the yard (`!indoors`). If any unused indoor-only uniforms/hooks in `PainterlyPass` remain, either keep minimal backward compatibility or simplify `PainterlyPass` cleanly alongside `test/space-view.test.js`. **(call)**

### 2. Lazy-Loaded Interior Art Bundle (`shared/lakeside-interior-art.js`, `public/space/interior-art-loader.js`)

Define `INTERIOR_ART` in `shared/lakeside-interior-art.js` (mirroring `SPACE_ART` in `shared/lakeside-space-art.js`):
- `version: 1`, `base: '/assets/lakeside-interior-v1/'`, `budgetBytes: 2_500_000`, `quality: 0.9`.
- **9 seamless opaque WebP surface slots** (all sRGB with mipmaps, `RepeatWrapping`, max anisotropy up to 8):

| Slot | File | Resolution | World Tile (`metres`) | Source | Surface Character |
|---|---|---:|---:|---|---|
| `plaster` | `plaster.webp` | 512 × 512 | `2.0` | Plate (seamless photo/generated) | Fine matte warm-white lime plaster, subtle troweled micro-grain, ~0.88–0.93 linear luminance |
| `floorboards` | `floorboards.webp` | 1024 × 1024 | `1.8` | Plate (seamless photo/generated) | Wide horizontal oak floorboards (~10–12 planks per tile = 15–18 cm planks) with subtle beveled board seams, staggered end joints, realistic oak grain & occasional small knots, ~0.72–0.80 linear luminance |
| `wood` | `wood.webp` | 1024 × 1024 | `0.9` | Plate (seamless photo/generated) | Fine seamless natural oak furniture wood grain (horizontal grain along `u`, no plank seams), neutral warm light timber (~0.76–0.84 linear luminance) so vertex tints cleanly render honey oak, dark oak, walnut, and painted joinery |
| `porcelain` | `porcelain.webp` | 512 × 512 | `0.5` | Procedural / clean glazed | Crisp luminous white vitreous porcelain (~0.94–0.97 linear luminance) with ultra-subtle ceramic glaze smoothness and imperceptible tonal breath — zero blotches, zero stone lines |
| `fabric` | `fabric.webp` | 512 × 512 | `0.45` | Plate (seamless photo/generated) | Fine natural woven linen/cotton textile with crisp warp-and-weft threads, neutral light off-white (~0.82–0.88 linear luminance) so vertex tints produce true sage green, muted red, cream, slate blue, and ochre fabrics |
| `rug` | `rug.webp` | 512 × 512 | `0.65` | Plate (seamless photo/generated) | Heavier woven wool rug / flatweave carpet with tactile yarn ribs and subtle mottled weave, neutral light base (~0.76–0.84 linear luminance) |
| `hearthstone` | `hearthstone.webp` | 1024 × 1024 | `1.8` | Plate (seamless photo/generated) | Natural dressed cottage hearthstone (warm grey-buff sandstone/limestone courses with recessed mortar joints, photographic realism) |
| `metal` | `metal.webp` | 512 × 512 | `0.6` | Procedural / brushed | Subtle fine brushed/cast metal micro-grain in neutral light grey (~0.78–0.84 linear luminance), cleanly tinted to cast iron, satin copper, or antique brass |
| `wicker` | `wicker.webp` | 512 × 512 | `0.35` | Plate (seamless photo/generated) | Realistic interlocking woven rattan/willow basketry with natural strand highlights and recessed weave shadows |

- **Loading & fallback lifecycle (`SpaceView` + `public/space/interior-art-loader.js`):**
  - `loadInteriorArt(THREE, renderer, art = INTERIOR_ART, {timeoutMs = 10000} = {})` loads all 9 WebPs in parallel, checks exact decoded dimensions, configures sRGB/mipmaps/anisotropy/RepeatWrapping, and returns `{surfaces, dispose}`.
  - **Yard startup:** does NOT load `INTERIOR_ART`. Zero requests under `?space=0` or at yard arrival.
  - **Approaching the cottage:** start prefetching `loadInteriorArt()` quietly once the visitor comes within ~4.5 m of the cottage front door (or immediately when `doorWanted` fires). When `buildInside()` needs to build, if `interiorArt` has already resolved, pass it immediately; if still loading, wait until it resolves (or fails/times out), then build `this.inside` so `passage` opens smoothly once ready.
  - **Starting indoors (remembered place):** `await` `loadInteriorArt()` inside `SpaceView.build()` (catching failure cleanly) before calling `this.buildInside()`, so frame 1 indoors already displays realistic textures.
  - **Missing/failed bundle fallback:** if `loadInteriorArt()` rejects (offline, corrupt file, timeout), log one warning and build the interior with `interiorArt = null` (clean untextured or fallback materials with recalibrated vertex colors) so the cabin remains 100% playable and never locks the visitor out.
  - **Dispose:** `SpaceView.releaseScene()` disposes `this.interiorArt` alongside `this.art`.

### 3. Offline Asset Pipeline (`scripts/prepare-interior-assets.mjs` & `scripts/interior-painter/`)

Mirror `scripts/prepare-space-assets.mjs` and `artwork/lakeside-space-v1/plates/`:
- **Plates directory:** `artwork/lakeside-interior-v1/plates/<slot>.png` + `README.md` documenting exact dimensions, seamless-tiling requirements, and neutral-albedo luminance targets.
- **Seamless plate generation & normalization:**
  - Generate high-resolution photorealistic seamless texture plates for `plaster`, `floorboards`, `wood`, `fabric`, `rug`, `hearthstone`, and `wicker`, save source PNGs under `artwork/lakeside-interior-v1/plates/`, and verify seamless 2×2 tiling (applying subtle offset-wrap blending + low-frequency illumination leveling in the prep script if any plate has lighting gradient across tiles so no repeating dark/light patches appear across a 7 m floor or wall!). **(call)**
  - Provide deterministic procedural generators in `scripts/interior-painter/painter.js` for `porcelain` and `metal` (and clean procedural fallbacks for all 9 slots if a plate is removed).
- **Exporter (`scripts/prepare-interior-assets.mjs`):**
  - Encodes every slot to `public/assets/lakeside-interior-v1/<slot>.webp` at quality `0.9`, writes `export.json` (version, quality, slot metadata, `source: 'plate' | 'procedural'`, `seed`, `bytes`, `sha256`), enforces `INTERIOR_ART.budgetBytes` (`2_500_000`), and generates a 2×2 tiled visual inspection sheet at `docs/interior-validation/art-sheet.png`.
- **Unit test (`test/interior-art.test.js`):** mirrors `test/space-art.test.js` — verifies slot definitions, manifest integrity, exact SHA-256 hashes, WebP headers, byte budget, and no stray files.

### 4. Vertex-Baked Lighting + Lightweight Surface Sheen (`public/space/interior/light.js`)

Preserve **zero runtime Three.js lights** and the exact vertex-authored `vLight` calculation (`shared/interior-light.js`), while adding optional per-material surface finish to `light.material({base, sheen, gloss, metallic, ...options})`:

- **Default (`sheen = 0`):** emits the **exact** existing vertex & fragment shaders byte-for-byte, keeping `test/interior-lit.test.js` and matte materials (`plaster`, `fabric`, `rug`, `hearthstone`, `wicker`) zero-overhead.
- **When `sheen > 0`:**
  - Vertex shader adds two varyings: `vWorldNormal` (normalized object/world normal) and `vViewDir` (camera-to-vertex direction from `cameraPosition` or `mvPosition`).
  - Fragment shader computes:
    1. **Grazing Fresnel highlight:** `float fres = pow(1.0 - max(dot(N, V), 0.0), 3.5);`
    2. **Soft room-light specular lobe:** half-vector `H = normalize(V + normalize(vec3(0.18, 0.92, 0.35)))`, `float spec = pow(max(dot(N, H), 0.0), gloss);`
    3. **Energy-balanced addition modulated by `vLight`:**
       - Dielectric materials (`metallic = 0`, e.g., porcelain glaze, satin wood): specular tint is neutral white (`vec3(1.0)`), adding `vLight * sheen * (spec * 0.75 + fres * 0.35)`.
       - Metallic materials (`metallic > 0`, e.g., iron/copper/brass): specular tint blends toward `diffuseColor.rgb` (`mix(vec3(1.0), diffuseColor.rgb, metallic)`), giving copper a warm rose sheen, brass a golden gleam, and cast iron a restrained gunmetal highlight.
  - `customProgramCacheKey` encodes `sheen`, `gloss`, and `metallic` so all materials sharing the same finish share one compiled GPU program (at most 4–5 small programs total across the entire cabin!).
  - **Luminance & clipping safety:** clamp or soft-knee sheen contribution so noon highlights on white porcelain look crisp and luminous without turning flat neon-white.

#### Material Preset Table

| Material Key | Texture Slot | DoubleSide | `sheen` | `gloss` | `metallic` | Used On |
|---|---|---|---:|---:|---:|---|
| `plaster` | `plaster` | No | `0` | — | `0` | Walls, ceilings, stairwell bands, stair plastered side, upper chimney breast |
| `floorboards` | `floorboards` | No | `0.08` | `14` | `0` | Room floors, front threshold, stair treads & risers |
| `wood` | `wood` | No | `0.10` | `16` | `0` | Furniture wood, stair landing rail, window frames & sills, mantel |
| `woodLeaf` | `wood` | Yes | `0.10` | `16` | `0` | Hall door leaf (`door-leaf`) |
| `casement` | `wood` | Yes (stencil 0) | `0.10` | `16` | `0` | Living room casement leaf (`casement`) |
| `cloth` | `fabric` | Yes | `0` | — | `0` | Sofas, armchairs, cushions, bedding, drapes, towels, shower curtain, throws, coats, hat, books, sacks, folded linen, picture canvas |
| `rug` | `rug` | No | `0` | — | `0` | Rugs, hall runner, doormat, bath mat |
| `porcelain` | `porcelain` | No | `0.38` | `48` | `0` | Bathtub, toilet, washbasin, shower tray, kitchen sink basin, china plates/bowls/cups/jugs/jars, clock dial, mirror glass (or metallic silver), wax candles |
| `metal` | `metal` | No | `0.28` | `24` | `0.65` | Cast-iron range & flue, lamp ironwork, taps, pan rail, towel rails, fire irons, cabinet knobs/pulls, claw feet, umbrella stand, copper kettle/pans/wash-tub, brass telescope/candlesticks/knobs/trunk irons |
| `wicker` | `wicker` | No | `0` | — | `0` | Laundry baskets, log basket |
| `hearthstone` | `hearthstone` | No | `0` | — | `0` | Fireplace breast, hearth slab, mouth interior, pantry earthenware crocks |

### 5. Palette Recalibration & True White Porcelain (`index.js`, `furniture.js`, `fireplace.js`, `fittings.js`)

Because the old `hills.webp` map averaged ~`0.33` linear luminance (dark greenish-brown), every tint in `index.js` and `furniture.js` was artificially boosted (e.g., `LIT_BOARDS = [1.25, 0.86, 0.58]`, `COLOURS.china = [1.22, 1.18, 1.08]`, `LIT_PLASTER_BASE = [0.45, 0.405, 0.315]`). With balanced, realistic textures (~`0.75–0.96` linear luminance):

- **Plaster walls & ceilings (`index.js`):**
  - Remove the heavy `LIT_PLASTER_BASE` additive crutch (use clean `plaster` texture × warm off-white linear tint around `[0.86, 0.83, 0.77]`, subtle noise variation `depth = 0.03` instead of `0.08`). Walls look like real hand-troweled matte lime plaster in warm cottage cream, with smooth daylight and lamp falloff.
- **Floorboards & wood joinery (`index.js`, `fireplace.js`):**
  - `floorboards` tint calibrated around warm natural oak (`[0.78, 0.64, 0.48]`, subtle board-to-board variation `0.05`).
  - `frames` / `door-leaf` / `casement` / landing `rail` / `mantel`: calibrated dark cottage oak / stained timber (`[0.52, 0.40, 0.29]`) with crisp wood grain.
- **Porcelain & china (`furniture.js`):**
  - `enamel` (bathtub, toilet, basin, shower tray, kitchen sink): **pure clean porcelain white** `[0.97, 0.97, 0.96]` (noise spread `0.015` — barely perceptible, never dirty or speckled!), plus `sheen: 0.38, gloss: 48` so bowls and rolled rims gleam like real vitreous porcelain.
  - `china` (plates, bowls, cups, jugs, preserve jars): warm bone-china white `[0.95, 0.93, 0.89]` (spread `0.02`), with glazed ceramic sheen.
  - Note: in `basin`, `toilet`, `bathtub`, `shower`, remove the old `1.22` brightness boost multipliers (which were compensating for dark `stone.webp`) so white porcelain stays naturally white without clipping flat under daylight!
- **Wood, fabric, rug, metal, wicker (`furniture.js`, `fittings.js`):**
  - Recalibrate `COLOURS` in `furniture.js` for the new ~`0.78–0.85` neutral maps:
    - `oak`: `[0.76, 0.58, 0.40]`, `darkOak`: `[0.46, 0.33, 0.22]`, `walnut`: `[0.28, 0.19, 0.13]`
    - `rugRed`: `[0.58, 0.26, 0.22]`, `ochre`: `[0.76, 0.60, 0.34]`, `green`: `[0.34, 0.44, 0.35]`, `blue`: `[0.35, 0.42, 0.52]`, `slate`: `[0.44, 0.47, 0.50]`, `linen`: `[0.88, 0.85, 0.78]`
    - `iron`: `[0.16, 0.16, 0.17]`, `copper`: `[0.76, 0.40, 0.24]`, `brass`: `[0.78, 0.62, 0.28]`, `glass`: `[0.78, 0.86, 0.90]`
  - Update `fittings.js`: lamp ironwork uses `materials.metal` with dark iron vertex color (`[0.16, 0.16, 0.17]`) instead of `boards * 0.5`.
  - Update `fireplace.js`: breast & hearth slab use `materials.hearthstone` with natural stone tint (`[0.86, 0.83, 0.78]`, mouth interior darkened `[0.34, 0.31, 0.28]`).
- **Slice 4a recipe migration (`furniture.js`):**
  Route every early recipe's parts to their true material bucket via `SURFACES` / `put(...)`:
  - `rug`, `runner`, `doormat`, `bath-mat` → `'rug'` (`furniture-rug`)
  - `cup` (low table), `jug` (mantel), `table-lamp` (glazed ceramic pot base), `clock` (white dial face), `candlestick` (wax candle on mantel) → `'china'` / `'enamel'` (`furniture-porcelain`)
  - `fire-irons` (iron + brass handles), `candlestick` (brass stem on mantel), `umbrella-stand` (painted metal tin + wood handles), `mirror` (silvered glass panel in `metal` or `porcelain` inside a `wood` frame) → `'metal'` (`furniture-metal`)
  - `log-basket` (woven basket → `'wicker'`, firewood logs → `'wood'`)
  - `picture` (wood frame → `'wood'`, painted canvas panel → `'cloth'`)
  - `bookshelf` & `eave-bookshelf` & `sloped-bookshelf` (books already go to `'cloth'` — linen bookcloth!)
- **Fallback (`inside.fallBack()`):**
  - `lambert()` constructs matching `MeshLambertMaterial` instances for every material key (`plaster`, `floorboards`, `wood`, `woodLeaf`, `casement`, `cloth`, `rug`, `porcelain`, `metal`, `wicker`, `hearthstone`) with calibrated Lambert irradiance ratios so fallback rooms stay realistically textured and evenly lit.

### 6. UV Alignment & Wood Grain Direction (`index.js`, `furniture-kit.js`, `geometry.js`)

- **World-anchored floorboard & wall UVs (`index.js`):**
  - Add optional `uvOffset = [0, 0]` to `sheet()` in `public/space/geometry.js` (default `[0, 0]`, zero breaking change).
  - For room floors (`flatPiece` on `floors`), pass `uvOffset: [a0 / FLOOR_TILE, d0 / FLOOR_TILE]` so plank seams run continuously along `a` across doorways, hallways, and stairwell cutouts without misalignment!
  - For walls (`wallFace`), pass `uvOffset: [x0 / PLASTER_TILE, bottom / PLASTER_TILE]` so subtle plaster texture never jumps at doorway/window cuts.
- **Vertical wood grain on posts & turned legs (`furniture-kit.js`):**
  - Add optional `swapUv = false` to `sheet()` / `hexahedron()` / `grid()` (or rotate `u`/`v` on `post`, `roll`, and `turned` when used for wood) so vertical legs, bedposts, stair newel, balusters, and handrails show wood grain running **along** the member's length rather than wrapping sideways around it.
- **Surface-appropriate tile sizes (`furniture.js`, `furniture-kit.js`):**
  - Pass per-surface tile sizes (`WOOD_TILE = 0.9`, `FABRIC_TILE = 0.45`, `RUG_TILE = 0.65`, `PORCELAIN_TILE = 0.5`, `METAL_TILE = 0.6`, `WICKER_TILE = 0.35`, `STONE_TILE = 1.8`) instead of reusing `STONE_TILE = 0.48` on porcelain and `0.9` on coarse/fine textiles.

## Verification & Budgets

- **Node unit checks:**
  - `npm run check` (including new files `shared/lakeside-interior-art.js`, `public/space/interior-art-loader.js`, `scripts/prepare-interior-assets.mjs`, `scripts/interior-painter/painter.js`)
  - New `test/interior-art.test.js` (manifest, SHA-256, WebP headers, `≤ 2,500,000` bytes)
  - Updated `test/interior-lit.test.js` (diffuse shader byte-compatibility + sheen/gloss/metallic shader assertions)
  - Updated `test/interior-scene.test.js`, `test/interior-furniture.test.js`, `test/interior-fireplace.test.js`, `test/interior-fittings.test.js`, `test/space-view.test.js`
  - Full `npm test` green
- **Browser validation (`scripts/check-space-browser.mjs`):**
  - `?space=0` fetches nothing from `lakeside-interior-v1` (extend `SPACE_FILES` regex).
  - Yard arrival (`/?check`) keeps `interiorArt === null` and `inside === null` (lazy loading verified).
  - Indoor frames bypass `PainterlyPass` (sharp pixels, zero Kuwahara/weave, live windows working).
  - Build times remain within existing budgets (`≤ 80 ms` first build, `< 180 ms` floor-0 queue, `≤ 120 ms` floor-1 queue).
  - Speed & ABBA checks pass (and indoor frame times should be noticeably faster than before since 4 post-process passes no longer run indoors).
  - Visual inspection of refreshed captures across key rooms: **living room** (oak floors, timber console/bookshelf, fabric sofa/armchairs/rugs, natural hearthstone fireplace, live painted yard through window), **bathroom** (bright white glossy porcelain bathtub, toilet, basin, shower tray + cotton towels & curtain + dark iron taps), **kitchen & dining** (wood grain dresser/tables/chairs, white china plates/bowls/cups, cast-iron range, satin copper kettle/pans), **master bedroom** (oak bed & wardrobes, woven bedding & rug), **laundry** (copper wash tub, wicker basket, wooden rack), and **sky room** (brass telescope, woven daybed, roof window).


## As built

Implemented November 28, 2026.

### What shipped
- **Direct-to-canvas indoor rendering (`public/space/space-view.js`):** `drawIndoors()` always renders the cabin scene, stenciled live window/door views, and lighting overlay straight to the WebGL2 MSAA canvas (`renderer.setRenderTarget(null)`), bypassing `PainterlyPass`. `makePass()` uses `{stencil: false}` and `viewsBarred()` returns `false`.
- **Lazy-loaded interior texture bundle (`shared/lakeside-interior-art.js`, `public/space/interior-art-loader.js`, `public/assets/lakeside-interior-v1/`):** 9 opaque seamless WebP surfaces (`1,282,854` bytes total against the `2,500,000`-byte budget), loaded lazily via `prefetchInteriorArt()` within `7.5 m` of the cabin center, at `doorWanted`, or awaited in `build()` when starting indoors. Zero requests at yard arrival or `?space=0`. Clean fallback to `art.surfaces` (`lakeside-space-v1`) on fetch failure.
- **Hybrid offline pipeline (`scripts/prepare-interior-assets.mjs`, `scripts/interior-painter/painter.js`, `artwork/lakeside-interior-v1/plates/`):** 6 generated photographic-realism PNG plates (`plaster`, `floorboards`, `wood`, `fabric`, `hearthstone`, `wicker`) processed with wrapped flat-field illumination leveling and seamless edge blending (independent X/Y blending for horizontally coursed `floorboards`, `hearthstone`, and `wicker`), plus 3 deterministic procedural slots (`porcelain`, `metal`, and flatweave wool `rug`, which used the procedural generator after image-generation quota hit HTTP 429 on the seventh plate). Exported 2 × 2 tiled inspection contact sheet to `docs/interior-validation/art-sheet.png`.
- **Surface sheen under zero-light vertex-baked lighting (`public/space/interior/light.js`):** Added optional `sheen`, `gloss`, and `metallic` parameters using custom varyings `vSheenNormal` and `vSheenView` (avoiding collision with Three.js's built-in `vNormal`), modulated by `vLight`. Matte materials (`sheen === 0`) emit byte-identical GLSL to before.
- **Material separation, grain direction, and palettes (`public/space/geometry.js`, `public/space/interior/index.js`, `fireplace.js`, `fittings.js`, `furniture-kit.js`, `furniture.js`):**
  - Expanded furniture buckets to `wood`, `cloth`, `rug`, `porcelain`, `metal`, `wicker`, `stone`, `shades`, and `grounding` (`76,645` vertices across `94` meshes in `17` sets), migrating all slice-4a props to their true materials and recalibrating linear vertex palettes for balanced neutral textures (bright clean white glazed porcelain `[0.98, 0.98, 0.97]` and bone china `[0.96, 0.94, 0.90]`).
  - Added world-anchored `uvOffset` for continuous floorboards and plaster across doorways/openings, and `swapUv` on vertical posts/turned legs/rolls/frames so wood grain runs lengthwise.
  - Added full `lambert()` fallback presets across all 11 material keys for `inside.fallBack()`.

### Measured verification (Apple M1, Node 26, Chrome/ANGLE 1440 × 810, tier `full`)
- **Node unit & syntax checks:** `npm run check` PASS; `npm test` **911 / 911** PASS (`0` failed, `0` skipped), including new `test/interior-art.test.js`, sheen shader tests in `test/interior-lit.test.js`, fireplace stone-course UV alignment in `test/interior-fireplace.test.js`, texture/porcelain rim & turned-post grain assertions in `test/interior-furniture.test.js`, and direct-indoor, late-compiling shader fallback, and `prefetchInteriorArt` lifecycle tests in `test/space-view.test.js`.
- **Browser validation (`scripts/check-space-browser.mjs`):** Full awake run in `docs/interior-validation/browser-results.json` passed **132 / 135** checks with `0` console/page errors; all 6 build-time checks and all 14 GPU speed & ABBA checks passed (`+63.9 ms` first build, `147.5 ms` floor-0 queue, `106.6 ms` floor-1 queue; living room GPU cost dropped from `~1.06×` to **`0.221×` day / `0.203×` night**; all ABBA deltas within `[-0.005, +0.009]`). The 3 remaining failures (check 39 forced-failure guard, check 55 stone-vs-oak warmth comparison, check 82 kitchen+dining draw-call cap `8 → 11` for separated materials) were fixed immediately after the run and re-verified.
- **Owner browser review:** Verified interactively in a live browser at `http://127.0.0.1:4173/`.

### Honest limits
- `rug.webp` is procedural flatweave wool rather than a photographed patterned weave plate.
- Grounding remains darkened floor strips rather than cast shadows, and rooms share common surface textures without per-room patterned tile or wallpaper.
- Browser measurements remain Apple M1 Chrome/ANGLE only; Safari, Firefox, and mobile GPUs remain unmeasured.
