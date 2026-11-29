# Cabin Interior Floor-Level Wall Trim Implementation Plan

**Goal:** Add mitered, chamfered dark-stained timber floor-level wall trim (baseboards / skirting boards) around all 18 rooms on both floors of the cabin, matching the existing window frames, sills, stair rail, and front door leaf.

**Architecture:**
1. Author a dedicated `public/space/interior/trim.js` module with a pure `trimRuns(interior)` layout solver (handling room perimeters, 17 internal openings, front door, stair/stairwell cutouts, stone vs. plastered chimney breasts, corner showers, and mitered inside/outside corners) and a `buildTrim(THREE, ...)` geometry builder using `index.js`'s `face` helper.
2. Merge all floor trim into a single shell mesh named `'trim'` on the existing shared `made.wood` material in `public/space/interior/index.js`, wired into `FLAT` for `inside.fallBack()`.
3. Add comprehensive unit tests (`test/interior-trim.test.js` + updates to `test/interior-scene.test.js`), register the new file in `package.json`'s `scripts.check`, and run full CI parity + Chromium browser validation and visual review.

**Tech Stack:** Plain ES modules, Three.js 0.170 (vendored), `node --test`, Playwright browser check suite.

**Spec:** `docs/superpowers/specs/2026-11-28-cabin-floor-trim-design.md`.

## Global Constraints

- **Zero runtime dependencies & zero build step.** Register `public/space/interior/trim.js` in `package.json`'s `scripts.check`.
- **Zero new textures, shaders, or scene lights.** Reuse `made.wood` (`wood.webp`, `sheen: 0.10, gloss: 16`) and `dark` vertex tint under the existing vertex-baked `shared/interior-light.js` light field.
- **Do not modify blueprint or walker rules.** `shared/lakeside-interior.js`, `shared/interior.js`, `shared/walker.js`, and `shared/sight.js` stay untouched.
- **Never dirty `data/world.sqlite`.** Use throwaway `A_VIEW_DB` for browser validation.

## File Structure

- **New files:**
  - `public/space/interior/trim.js` — `TRIM` dimensions, pure `trimRuns(interior)`, and `buildTrim(THREE, ...)` geometry builder
  - `test/interior-trim.test.js` — unit tests for `trimRuns`, corner miter symmetry, cutouts, raycast clearance, lighting attributes, and `fallBack()`
- **Modified files:**
  - `public/space/interior/index.js` — build and add shell mesh `'trim'` on `made.wood`, add `trim: 'wood'` to `FLAT`
  - `package.json` — add `public/space/interior/trim.js` to `scripts.check`
  - `test/interior-scene.test.js` — include `'trim'` in shell mesh and `LIT` lists
  - Docs (on close-out): `docs/superpowers/specs/2026-11-28-cabin-floor-trim-design.md` (`As built`), `docs/interior-validation/README.md` (updated metrics/captures if refreshed), `CLAUDE.md` / `DESIGN.md` if applicable

---

### Task 1: Implement `public/space/interior/trim.js`

1. Define `TRIM = Object.freeze({height: .11, depth: .015, chamfer: .015})`.
2. Implement `subtractCuts(lo, hi, loEnd, hiEnd, cuts)` to cleanly split/clip wall runs around openings, doors, stairs, chimney breasts, and corner showers while propagating `'cap' | 'in' | 'out'` end types.
3. Implement `trimRuns(I)`:
   - Iterate `I.rooms` (floors 0 and 1), generating each room's 4 inner wall faces (`west`, `east`, `front`, `back`) at `±I.wall / 2`.
   - Collect per-wall cutouts from:
     - `I.openings` on that room wall (`cap` / `cap`)
     - `I.door` on floor-0 front wall (`cap` / `cap`)
     - `I.stair` on `a = I.stair.a[1]` (floor 0 `cap`/`in`; floor 1 `cap`/`cap`)
     - `I.fireplace` on `a = I.fireplace.a` (floor 0 stone breast `cap`/`cap`; floor 1 plastered upper breast `in`/`in`)
     - `I.furniture` entries with `kind === 'shower'` in room `r` via `footprint(e)` from `shared/furniture.js` (`cap` / `cap` on walls within `0.02 m` of the shower footprint)
   - Append architectural plastered wrap runs:
     - Floor 0 stair enclosure in `hall`: west side (`a = sa0`, `-1`, `[sd0, sd1]`, `cap`/`out`) and back wall (`d = sd1`, `+1`, `[sa0, sa1 - half]`, `out`/`in`).
     - Floor 1 upper chimney breast in `bedroom-2`: south side (`d = u0`, `-1`, `[half, up.depth]`, `in`/`out`), front face (`a = up.depth`, `+1`, `[u0, u1]`, `out`/`out`), north side (`d = u1`, `+1`, `[half, up.depth]`, `in`/`out`).
4. Implement `buildTrim(THREE, {interior: I, face, into, roomOf, colour, tile})`:
   - For each run from `trimRuns(I)`, compute `frontLo`/`frontHi` from `loEnd`/`hiEnd` (`'in'` insets by `D`, `'out'` extends by `D`, `'cap'` shifts `0`).
   - Emit 3 geometry pieces via `face(...)` (weighed in `into(roomOf(run.room))` on `floorOf: () => run.floor`):
     - Vertical front face (`z ∈ [z0, z0 + H - CH]`, `rows: 1`, world-anchored horizontal UVs `uvOffset: [frontLo / tile, 0]`).
     - 45° chamfered top bevel connecting `(D, frontLo..frontHi, z0 + H - CH)` to `(0, wallLo..wallHi, z0 + H)` with exact normal `V.norm([outward[0] * CH, outward[1] * CH, D])`, `rows: 1`, continuous horizontal UVs.
     - Trapezoidal `1 × 1` end-caps at `'cap'` ends (`loEnd === 'cap'` facing `-along`, `hiEnd === 'cap'` facing `+along`).
   - Return the array of `BufferGeometry` sheets ready to merge into one shell mesh in `index.js`.

### Task 2: Wire `trim` into `public/space/interior/index.js` and `package.json`

1. In `public/space/interior/index.js`:
   - Import `buildTrim` from `./trim.js`.
   - Call `buildTrim(THREE, {interior: I, face, into, roomOf, colour: dark, tile: woodTile})` and merge via `mesh('trim', trim, made.wood)`.
   - Add `trim: 'wood'` to `FLAT` so `inside.fallBack()` converts `trim` to Lambert `flat.wood`.
2. In `package.json`:
   - Append `public/space/interior/trim.js` to `scripts.check`.

### Task 3: Unit Tests (`test/interior-trim.test.js` & `test/interior-scene.test.js`)

1. Create `test/interior-trim.test.js` covering:
   - All 18 rooms have positive-length floor trim runs.
   - Zero runs cross any of the 17 openings, the front door, floor-0 stair flight, floor-1 stairwell void, floor-0 stone fireplace breast, or either corner shower (`bath-ground`, `bath-upper`).
   - Hall stair enclosure wrap (`a = 9.6`, `d = 5.4`) and bedroom-2 upper chimney breast wrap (`d = 2.9`, `a = 0.4`, `d = 4.1`) are present with exact miter types.
   - Global corner miter invariant: every `'in'` and `'out'` endpoint across all runs pairs 1-to-1 with an orthogonal run at the exact same corner coordinate and same miter type.
   - `bareInterior(LAKESIDE_INTERIOR)` produces clean runs without shower cutouts.
   - Built `trim` mesh geometry: finite `position`, `normal`, `uv`, `color`, `light`, `spill` attributes; vertices strictly within `[floor * rise, floor * rise + TRIM.height]` and blueprint bounds; material matches `frames` (`made.wood`); raycasts at `z = 0.05` through all 17 openings and the front door hit `0` triangles; `inside.fallBack()` replaces `trim.material` with Lambert `flat.wood`.
2. Update `test/interior-scene.test.js`:
   - Add `'trim'` to the named shell parts check and the `LIT` mesh array.

### Task 4: Verification, Visual Review & Close-out

1. Run local CI parity:
   ```sh
   (for f in scripts/deploy.sh deploy/*.sh; do bash -n "$f" || exit 1; done)
   npm run check
   npm test
   ```
2. Run Chromium browser validation (`scripts/check-space-browser.mjs`) against a throwaway `A_VIEW_DB`, verifying all 135 checks pass (including build-time budgets, indoor speed ratios, ABBA checks, and `fallBack()`).
3. Capture and visually inspect key angles (`hall` + stair enclosure, `living` + fireplace abutment + doorway jambs, `kitchen`, `dining`, `bath-ground` shower/tub, `landing`, `bedroom-2` upper chimney breast, `bath-upper` shower) to verify crisp miters, chamfer highlights, zero z-fighting, and zero clipping with furniture or showers.
4. Append an **As built** section to `docs/superpowers/specs/2026-11-28-cabin-floor-trim-design.md` with actual measured vertex/triangle counts, test counts, and browser validation metrics, and update any affected docs cleanly.
