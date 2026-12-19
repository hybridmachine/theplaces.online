# Old Oak Stairs and Railings

The Great Fork curved stair (`A` in `public/space/great-fork.js`) established a refined architectural language for the Old Oak treehouse: an open-underside walnut soffit, paired moulded oak stringers, distinct treads with walnut inlays and flush oak nosings, turned walnut newels with brass/gold collars, turned oak balusters aligned to every tread, and a continuous moulded handrail stack.

By contrast, the seven straight flights (`B`–`H` in `public/space/oak-rooms.js`), the Entrance Hall (`01`) wall rails, and the canopy deck guards (`guards()` in `public/space/oak-decks.js`) remained early blockout geometry:
- `stair()` built each straight step as a solid floor-to-tread column box, producing a blocky stepped wall underneath.
- `rail()` placed 7.2 cm square posts every 0.65 m (misaligned with the 17 treads), shortened upper rising posts so the final posts floated above the treads without reaching the handrail, ran two thick 10 cm pale poles, and overlapped flat upper stairwell guards directly through the rising rail.
- Outdoor canopy deck guards (`16`, `landing`, `crossing`, `23`, `25`, `26`) used plain 6.8 cm square posts with two simple rods, clashing with `galleryEdge` (`21`) and `crownGuard` (`28`).

This design brings all straight Old Oak flights (`B`–`H`), the Entrance Hall steps/rails, and the canopy deck guards into one cohesive, realistic carpentry system while keeping the flights straight, preserving all walking/picking invariants, and adding zero draw calls.

## 1. Straight Flights `B`–`H` (`public/space/oak-stairs.js`)

Create a dedicated, pure kit-based module `public/space/oak-stairs.js` exporting `straightStair`, `entranceSteps`, and shared profile constants (`NEWEL`, `BALUSTER`, `RAIL_STACK`). Register it in `package.json`'s `scripts.check`.

### Carriage, Treads, and Stringers
- Keep the blueprint dimensions untouched: `length = 4.25 m`, `width = 1.40 m`, `18` rises of `0.18 m`, `17` treads of `0.25 m` (`run = length / 17`), `top = base + 3.24 m`.
- Keep the existing upper stairwell cut `stairHole` (`±0.75 m`, full length) untouched so no floor notches or margin reductions occur (preserving `landing`'s south margin beside `F` and `28`'s Crown layout around `H`).
- Seat the stair carriage cleanly inside the stairwell opening (`±0.745 m`, 5 mm inboard of the `±0.75 m` upper floor apron wall so zero coplanar overlap is possible with `test/oak-overlap.test.js`):
  - **Treads (`i = 1..17`):** 3×3 `sheet` spanning `±0.74 m` at `z = base + i * rise` on `'oak-floor'` (warm oak `[1.04, .76, .5]`, removing the unexplained pale tread 4), plus a `0.5 mm`-lifted walnut edge inlay strip on `'oak-floor'`, a vertical walnut riser `face`, a flush round oak nosing (`z - 0.014, r = 0.014`, top flush with `z`, named `'oak-floor'` so descending tap-picks never clip), and a gold under-nosing bead (`z - 0.038, r = 0.009` on `'joinery'`).
  - **Soffit & Stringers:** Open-underside continuous sloped walnut soffit `sheet` at `pitch(t) - 0.19` across `±0.74 m`, flanked by paired oak stringer side sheets at `±0.745 m` from `pitch(t) - 0.19` to `pitch(t) + 0.20`, trimmed with walnut bottom moulding (`-0.16, r = 0.042`), gold stringer bead (`-0.08, r = 0.014`), and walnut stringer cap (`+0.18, r = 0.036`).

### Climbing Balustrade & Newels
- Center the climbing balustrade at `side = ±0.715 m`:
  - **One turned oak baluster per tread** (`17` per side, centered at `(i - 0.5) * run`, 6-sided lathe profile) rising vertically from the stringer cap (`+0.16`) cleanly into the climbing handrail (`+1.00`) — never misaligned, floating, or cut short.
  - **Moulded climbing handrail stack** (no mid-height pole): walnut under-rail (`+0.94, r = 0.024`), oak handrail (`+1.00, r = 0.034`), gold top bead (`+1.032, r = 0.013`). Outer edge reaches `0.715 + 0.034 = 0.749 m < 0.75 m` (clears the stairwell apron cleanly); inner edge reaches `0.715 - 0.034 = 0.681 m > 0.66 m` (clears all headroom and tread-pick test rays).
  - **Foot newels** at `along = -0.05, side = ±0.715` on the lower floor (`z = base`), turned walnut with three gold collar rings.
  - **Shared head newels** at `along = length + 0.05, side = ±0.755` on the upper floor (`z = top`), block radius `0.078 m` (spanning `0.677..0.833 m`), cleanly receiving **both** the climbing handrail (`±0.715`) and the upper landing guard rail (`±0.79`).
  - **Finials:** On `B`–`G` in furnished mode (`!bare`), foot and head newels end at a clean flat cap and mount `acornFinial` (passing the exact cap top so its `+0.003 m` clearance holds). In `bare` mode and on `H`, newels finish with `forkStair`'s turned finial knob.

### Upper Stairwell Perimeter Guard
- Runs solidly on the upper floor deck just outboard of the `±0.75 m` opening rim: side guards at `side = ±0.79 m` (`along = -0.06..length + 0.05`) and foot-return guard at `along = -0.06` (`side = -0.79..+0.79`), leaving the head open.
- Inner edge of the upper guard rail (`0.79 - 0.038 = 0.752 m`) stays strictly outside the climbing handrail (`0.749 m`) — eliminating all climbing-rail/guard intersections and staying well within the `0.85 m` return guard raycast test (`test/oak-render.test.js:327`).
- Styled after `galleryEdge`: turned walnut corner newels at `(-0.06, ±0.79)` and midpoint newels along the sides, 6-sided turned oak balusters aligned on tread spacing (`0.25 m`), walnut shoe rail (`+0.08`), walnut mid rail (`+0.45`, satisfying upper guard ray tests), oak sub-rail (`+0.89`), walnut handrail (`+1.00, r = 0.038`), gold top bead (`+1.036, r = 0.015`).
- Preserve exact room ownership (`B, C, D, E, G, H` built in their lower room; `F` built in `landing`) and remove `rail()`'s unused rising-post hack while retaining flat `rail()` for `21`'s `galleryEdge` delegation.

## 2. Entrance Hall (`01`) Steps and Wall Rails

- Upgrade the three wall-to-wall steps (`oak-rooms.js:638-653`) via `entranceSteps` in `oak-stairs.js`: walnut risers, flush round oak nosings (`'oak-floor'`), and gold under-beads; drop the pale `i === 2` tread while keeping the final tread and level approach face as `'oak-floor'` for the hall shader board seams.
- Replace the plain pale wall cylinders with a moulded walnut handrail (`r = 0.044`) + gold top bead (`r = 0.015`) mounted on three walnut-and-brass wall brackets per wall, preserving the graceful turned-down end.

## 3. Outdoor Canopy Deck Guards (`public/space/oak-decks.js`)

Upgrade `guards()` for outdoor decks (`16` Lantern Walk, `landing`, `crossing`, `23` Canopy Garden, `25` Aviary Walk, `26` Observatory Deck) to the weathered Crown architectural language (`crownGuard`: `timber`, `worn`, `heart`, `bronze` collars — no indoor gold), while leaving `bridgeRopes` (`24`) and `crownGuard` (`28`) untouched:
- Preserve `guardRuns` plan-order edge ownership and visit-order-independent post deduplication.
- Upgrade corner/interval posts (`post === true` or run ends) to turned timber newels (`r <= 0.068 m`) with bronze collar rings and weathered turned caps; insert 5-sided turned `worn` balusters at ~0.32 m spacing between posts.
- Moulded weathered rail stack: `timber` shoe rail (`+0.16, r = 0.032`), `heart` under-rail (`+0.935, r = 0.022`), `worn` cap rail (`+1.00, r = 0.042`).
- Respect all outdoor clearances:
  - `gardenRibs` (`23`): skip turned posts/balusters within `0.14 m` of any rib foot on the guard line.
  - `gateFlowers` (`23` east edge): keep cap radius `<= 0.044 m` and east-edge post tops `<= 1.04 m`.
  - `lanternBeam` (`16`): skip turned posts/balusters within `0.10 m` of the `(w|e, mid y)` beam columns so rails terminate cleanly into them.
  - Keep all posts/rails within `0.12 m` inboard of the deck edge (near-plane safety), keep `crossing` rail hittable at `h + 1.0` within `0.87 m`, and keep max guard height `<= 1.19 m` (preserving the High Bridge sightline to Lantern Walk).

## 4. Budgets, Fallbacks, and Verification

- **Draw calls:** `0` added draw calls in both furnished and bare modes (all geometry routes through `lit`/`face`/`rod`/`box` on existing `joinery`, `oak-floor`, and `bronze` batches, with gold carried in vertex colour on `joinery`).
- **Fallbacks & bare mode:** Every surface carries vertex light weights and degrades cleanly through `fallBack()`; bare mode omits ornamental `acornFinial` caps in favour of turned newel knobs.
- **Verification:**
  - New `test/oak-stairs.test.js` (17 tread-aligned balusters per side, flush nosings, clearance between climbing rail and upper guard/apron, `acornFinial` furnished vs bare, Entrance Hall steps/brackets).
  - New `test/oak-deck-guards.test.js` (visit-order independence, `gardenRibs`/`lanternBeam`/`gateFlowers` clearances, crossing rail raycast, heights `<= 1.19 m`, bare/fallback).
  - Updated `test/oak-render.test.js` (replace obsolete square-post check on `H`/`B` with turned-baluster & upper-guard continuity checks; extend descending tread-pick tests from `A`/`H` to all straight flights `B`–`G`).
  - Zero coplanar overlaps in `test/oak-overlap.test.js` (furnished and bare).
  - Full local CI parity (`bash -n`, `shellcheck`, `npm run check`, `npm test`) plus Chromium browser validation (`scripts/check-oak-browser.mjs`, `--crown`, `--garden`) and visual inspection of straight flights and deck rails.

## As built

- **Straight flights `B`–`H` and Entrance Hall `01`:** Implemented in [public/space/oak-stairs.js](../../../public/space/oak-stairs.js) (`straightStair`, `entranceSteps`) and wired from [public/space/oak-rooms.js](../../../public/space/oak-rooms.js), replacing stacked-box steps and the rising-post `rail()` path. Treads use zero-overhang tangent round oak nosings (`a0 + 0.012, z - 0.012, r = 0.012` on `'oak-floor'`) so descending tap rays stay clear on every flight `A`–`H`. All seven straight flights preserve exact room ownership (`F` in `landing`, `B/C/D/E/G/H` in their lower room) and keep `stairHole` at `±0.75 m`.
- **Outdoor canopy deck guards:** Upgraded `guards()` in [public/space/oak-decks.js](../../../public/space/oak-decks.js) for rooms `16`, `landing`, `crossing`, `23`, `25`, and `26` to weathered Crown-style turned newels, 5-sided `worn` balusters, bronze vertex-coloured collars, and moulded rails while preserving `guardRuns` plan-order ownership, `gardenRibs` (`0.14 m`) and `lanternBeam` (`0.10 m`) clearances, shallow caps on `crossing` and `23` east edge (`<= 1.036 m`), and untouched `bridgeRopes` (`24`) and `crownGuard` (`28`).
- **Measured geometry & budgets:**
  - Furnished shell (`01` + `02`): `17` meshes (unchanged), `102,162` triangles (`+792` vs `101,370` baseline).
  - Bare shell (`01` + `02`): `13` meshes (unchanged), `88,040` triangles (`+792` vs `87,248` baseline).
  - Workshop `05` (with straight flight `C`): `5` meshes / `23,492` triangles furnished; `2` meshes (`joinery`, `oak-floor`) / `11,896` triangles bare (`0` added material batches).
  - Browser (`scripts/check-oak-browser.mjs`, full Chrome): `buildMs = 62.8 ms` (`< 100 ms` gate), culled yard draw calls `15 -> 15` (`0` added), `74/74` full suite checks passed, plus all `--crown` checks (full, light phone, plain, dusk, rain, `0` page errors).
- **Verification:** `npm run check` passed (including `public/space/oak-stairs.js`, `test/oak-stairs.test.js`, `test/oak-deck-guards.test.js`), per-file `bash -n` on `scripts/deploy.sh` and `deploy/*.sh` passed (`shellcheck` not installed locally), and `npm test` passed **1,097/1,097** tests (including furnished and bare coplanar overlap checks and descending tread-pick checks across `A`–`H`). Visual review captures verified `B`, `C`, `D`, `F`, `H`, Entrance Hall `01`, Lantern Walk `16`, Canopy Garden `23`, and Hall Crossing.
- **Honest limits:** `shellcheck` is not installed in the local macOS environment (verified in CI on push); physical mobile devices, non-Chromium browsers, and the full 135-check yard/cabin space suite were not re-run because cabin/yard geometry was untouched.

