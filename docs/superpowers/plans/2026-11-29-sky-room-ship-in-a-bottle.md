# Upstairs sky room ship in a bottle on a pedestal — implementation plan

Spec: [2026-11-29-sky-room-ship-in-a-bottle-design.md](../specs/2026-11-29-sky-room-ship-in-a-bottle-design.md)

## Steps

1. **Blueprint & kinds (`shared/furniture.js`, `shared/lakeside-interior.js`)**
   - Add `pedestal: solid([.74, .42], 1.1)` and `'ship-in-a-bottle': setOn(.36)` to `KINDS`.
   - Place `sky-pedestal` at `[1.25, 10.55], 1.25` in `sky-room` with `sky-ship-bottle` set on it.

2. **Translucent lit glass material (`public/space/interior/light.js`, `public/space/interior/index.js`, `public/space/interior/furniture.js`)**
   - Add optional `fresnelAlpha` support to `createInteriorLight.material` with zero impact on existing materials.
   - Add `clearGlass` lit & Lambert fallback materials in `buildInterior` and wire `glass` / `'furniture-glass'` into `buildFurniture`.

3. **Sculpted recipes (`public/space/interior/furniture.js`)**
   - Implement `RECIPES.pedestal`: stepped walnut plinth, four-sided recessed mahogany gallery column, engraved brass plaque with corner pins, brass capital molding band, overhanging display deck, and maritime-green velvet pad.
   - Implement `RECIPES['ship-in-a-bottle']` (`BOTTLE_SCALE = 2`, `0.60 m` glass length): carved walnut saddle cradle, glossy sculpted Prussian-teal miniature ocean with white bow wake, three-masted full-rigged tall ship (clipper hull, masts, yards braced at ~35°, bowsprit, 8 billowing square sails, 2 jibs, spanker, standing rigging, crimson pennants, gilded brass accents), cork stopper with crimson wax seal, and spun translucent blown-glass bottle shell.

4. **Accessible description (`public/scene-description.js`)**
   - Update `FURNISHED_TEXT['sky room']` and add `skyRoomText(skippedPieces)` handling skipped `sky-pedestal` and `sky-ship-bottle`.

5. **Unit tests & CI parity**
   - Update and expand `test/furniture.test.js`, `test/interior.test.js`, `test/interior-lit.test.js`, `test/interior-furniture.test.js`, and `test/space-view.test.js`.
   - Run `bash -n`, `npm run check`, and `npm test`.

6. **Visual captures, full browser suite & close-out**
   - Run full `scripts/check-space-browser.mjs` against a throwaway SQLite DB and temporary validation output directories.
   - Copy back updated sky-room captures (`furnish-skyroom-day.jpg`, `furnish-skyroom-lit.jpg`, `furnish-skyroom-close.jpg`, `furnish-fallback-sky-room.jpg`) and `browser-results.json`, update `docs/interior-validation/README.md`, and append **As built** metrics to the design spec.
