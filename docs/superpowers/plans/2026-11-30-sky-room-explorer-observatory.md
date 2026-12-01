# Upstairs sky room explorer observatory — implementation plan

1. **Texture atlas (`shared/lakeside-interior-art.js`, `public/space/interior-art-loader.js`, `scripts/interior-painter/explorer-atlas.js`, `scripts/interior-painter/painter.js`, `package.json`):**
   - Register `explorer-atlas` (`1024 × 1024`, `clamp: true`) in `INTERIOR_ART.surfaces`.
   - Respect `clamp: true` in `loadInteriorArt` (`ClampToEdgeWrapping`).
   - Author deterministic procedural painter `scripts/interior-painter/explorer-atlas.js` rendering the World & Ocean Chart, Northern & Southern Star Hemispheres, Archipelago Coastal Chart, Botanical & Alpine Field Plates, 6-Butterfly Entomology Specimen Plate, Barometer/Chronometer/Compass Rose dials, and Open Journal Spread.
   - Register `scripts/interior-painter/explorer-atlas.js` in `package.json` `scripts.check`.
   - Run `node scripts/prepare-interior-assets.mjs --only explorer-atlas` and visually inspect `public/assets/lakeside-interior-v1/explorer-atlas.webp` and `docs/interior-validation/art-sheet.png`.
2. **Blueprint, kinds & material bucket (`shared/furniture.js`, `shared/lakeside-interior.js`, `public/space/interior/index.js`, `public/space/interior/furniture.js`):**
   - Add the 20 explorer furniture kinds to `KINDS` and place all `sky-room` entries in `LAKESIDE_INTERIOR`.
   - Wire `explorerAtlas` (`furniture-atlas` mesh bucket) into `buildInterior` (`made` and `lambert()`) and `buildFurniture` (`SURFACES`, `MESHES`, `lists`, `counts`, `material`, `fallBack()`).
   - Implement lean `kit.soup` / `kit.turned` recipes in `public/space/interior/furniture.js` for all 20 kinds, mapping crisp UVs from `explorer-atlas` and reusing `wood`, `metal`, `glass`, `porcelain`, `cloth`, and `atlas` buckets.
3. **Accessible description & unit tests (`public/scene-description.js`, `test/*.test.js`):**
   - Update `FURNISHED_TEXT['sky room']` and `skyRoomText(skippedPieces)` in `public/scene-description.js`.
   - Update `test/interior-art.test.js`, `test/furniture.test.js`, `test/interior.test.js`, `test/interior-furniture.test.js`, and `test/space-view.test.js`.
   - Run `npm run check` and `npm test`.
4. **Browser validation & visual inspection (`scripts/check-space-browser.mjs`, captures):**
   - Update check 116 (`sky-room` mesh cap `8`) and check 118 (`UP1_CALLS_BUDGET = 8`) in `scripts/check-space-browser.mjs`.
   - Run Playwright visual captures of all angles (entry day/night, north cartographer's wall, butterfly specimen case close-up, west gable & floor globe, SE steamer trunk & triptych) and inspect every frame.
   - Run the full `scripts/check-space-browser.mjs` suite (with `caffeinate -di` and temporary DB/output dirs), verify budgets and zero errors, and update retained captures & `docs/interior-validation/browser-results.json`.
5. **Docs sync & close-out (`ARTWORK.md`, `README.md`, `docs/interior-validation/README.md`, spec **As built**, CI parity):**
   - Document `explorer-atlas.webp` provenance in `ARTWORK.md`.
   - Sync `docs/interior-validation/README.md`, `README.md`, and append **As built** to `docs/superpowers/specs/2026-11-30-sky-room-explorer-observatory-design.md`.
   - Run full local CI parity (`bash -n`, `npm run check`, `npm test`) and verify clean `git status`.
