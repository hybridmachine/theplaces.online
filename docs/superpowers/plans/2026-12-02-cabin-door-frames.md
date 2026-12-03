# Cabin interior doorway frames and cased openings — implementation plan

Spec: [2026-12-02-cabin-door-frames-design.md](../specs/2026-12-02-cabin-door-frames-design.md)

## Tasks

1. **Create `public/space/interior/door-frames.js`:**
   - Export `DOOR_FRAME` dimensions, pure `doorFrameSpecs(interior)`, and `buildDoorFrames(THREE, {interior, face, into, roomOf, colour, tile})`.
   - Implement jamb liner (full depth internal, `4 mm` / `3 mm`-pane-clear front door) + `reveal` strips, 3-sided door-stop strip for `standard` (`≤ 1.2 m`) and `front` openings, and 45°-mitered beveled architrave casings clipped cleanly against `ceilingHeight(I, floor, d)` with true vertical/horizontal wood grain UVs and room-accurate vertex light weighting.
2. **Integrate baseboards in `public/space/interior/trim.js`:**
   - Import `DOOR_FRAME` from `./door-frames.js`.
   - Expand opening and front-door cutouts by `DOOR_FRAME.casingWidth` (`0.08 m`) on both sides so baseboards butt 100% flush against the casing's flat `0..0.015 m` vertical side return.
3. **Wire shell mesh in `public/space/interior/index.js`:**
   - Import `buildDoorFrames` from `./door-frames.js`.
   - Build and add shell mesh `'door-frames'` on `made.wood` and register `'door-frames': 'wood'` in `FLAT`.
4. **Register syntax checks & add unit tests:**
   - Append `public/space/interior/door-frames.js` and `test/interior-door-frames.test.js` to `scripts.check` in `package.json`.
   - Create `test/interior-door-frames.test.js` covering specs, geometry/ceiling bounds, furniture/door-leaf clearance, raycasts, lighting attributes, and `fallBack()`.
   - Update `test/interior-scene.test.js` (`'door-frames'` in shell & `LIT` lists) and `test/interior-trim.test.js` (verify baseboard cutouts clear casing width and meet casings flush).
5. **Run local CI parity:**
   - `bash -n` loop over `scripts/deploy.sh deploy/*.sh`, `shellcheck`, `npm run check`, `npm test`.
6. **Run Chromium browser validation & visual review:**
   - Start throwaway server on `PORT=4190` with temp `A_VIEW_DB`.
   - Run `scripts/check-space-browser.mjs` into temp `SPACE_VALIDATION_DIR` / `INTERIOR_VALIDATION_DIR` under `caffeinate -di`.
   - Visually inspect refreshed captures (`furnish-hall-to-study.jpg`, `furnish-hall-to-master.jpg`, `furnish-pantry-door-day.jpg`, `furnish-hall-day.jpg`, `door-from-hall.jpg`, `furnish-bath-upper-from-nook.jpg`, `furnish-nook-day.jpg`, `furnish-fallback-hall.jpg`).
   - Copy back updated `docs/interior-validation/browser-results.json` and retained captures if needed.
7. **Close out docs:**
   - Append measured **As built** section to `docs/superpowers/specs/2026-12-02-cabin-door-frames-design.md` and update `docs/interior-validation/README.md` and `docs/superpowers/specs/2026-11-28-cabin-floor-trim-design.md` (honest limits note).
