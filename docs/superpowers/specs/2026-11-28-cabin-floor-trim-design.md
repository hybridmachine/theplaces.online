# Cabin interior floor-level wall trim (baseboards) — design

Status: implemented (November 28, 2026).

This spec adds classic dark-stained timber floor-level wall trim (baseboards / skirting boards) around the interior walls of all 18 rooms across both floors of the cabin, matching the cabin's existing dark timber joinery (window frames, sills, stair landing rail, and front door leaf).

Items marked **(owner)** were decided by the project owner. Items marked **(call)** are engineering/design calls.

## Intent

With realistic oak floorboards and warm lime plaster walls in place, the raw 90° plaster-to-floorboard seam around every room looks unfinished — especially at doorways, along open hall and bedroom walls, behind claw-foot bathtubs and pedestals, and around the plastered stair enclosure and upstairs chimney breast. Adding crisp, mitered dark-stained skirting boards anchors every wall to the floor, ties the rooms visually to the existing dark window frames, sills, stair rail, and front door leaf, and gives the subtle floor-edge grounding shadow natural architectural form.

## Goals

- **Consistent dark-stained joinery finish:** Reuse the shell's existing `made.wood` material (`wood.webp` grain, `sheen: 0.10, gloss: 16`) and `dark` vertex tint (`REAL_DARK` / legacy fallback) so baseboards match window frames, sills, stair rail, and front door leaf identically across lit, fallback-texture, and flat-light (`inside.fallBack()`) modes. **(owner)**
- **Classic cottage chamfered profile:** `11 cm` tall (`0.11 m`), `1.5 cm` proud of the inner plaster wall (`0.015 m`), with a `1.5 cm` 45° top bevel (`0.015 m`) that catches overhead room light and subtle wood sheen cleanly along the top edge. **(owner)**
- **Clean architectural edge handling across all 18 rooms:**
  - Mitered 45° inside corners (`'in'`) where trimmed walls meet, and mitered 45° outside corners (`'out'`) around plastered projections — zero overlapping bevels, zero z-fighting, zero cracks.
  - Closed trapezoidal end-caps (`'cap'`) at all exposed terminations: internal doorways (17 openings), front door jambs, stair foot/top, landing rail, stone fireplace breast sides, and corner shower edges. **(owner)**
  - Wrap the plastered stair enclosure in the entry hall (west side `a = 9.6` and back `d = 5.4`, meeting the hall's east wall in an inside corner) and the plastered upper chimney breast in bedroom 2 (`d = 2.9`, `a = 0.4`, `d = 4.1`). **(owner)**
  - Skip the stone living-room fireplace breast (trim stops flush against both stone sides) and both corner showers (`bath-ground` and `bath-upper`, derived from blueprint `shower` footprints so trim never pokes into white porcelain shower trays). **(owner)**
- **Zero new textures, shaders, or scene lights:** One single merged shell mesh (`trim`) on `made.wood` (`+1` draw call, `~2,600` vertices across all 18 rooms), vertex-lit by the exact room light field (`shared/interior-light.js`) with `inside.fallBack()` support via `FLAT`. **(call)**
- **Zero blueprint, walking, or furniture regressions:** No changes to `shared/lakeside-interior.js`, `shared/interior.js`, `shared/walker.js`, `shared/sight.js`, or any furniture positions. Every flush-against-wall cabinet/shelf back (`≥ 16 mm` thick) stays clear of the `15 mm` trim depth, and walker `eyeClear` (`0.25 m`) is far wider than `0.015 m`.

## Non-goals

- Doorway casings / architraves, ceiling crown molding, chair rails, or dado rails.
- Wrapping skirting inside the `15 cm` doorway reveals.
- Putting wooden trim over the dressed-stone fireplace breast or inside corner shower enclosures.
- Modifying the exterior yard, 2D painting, server, database, or any asset bundle.

## Anti-goals

- Z-fighting or bevel overlap at inside or outside wall corners.
- Trim poking visibly through the inside of corner shower trays or open shelving backs (such as `pantry-shelf`'s `16 mm` back board).
- Trim crossing any doorway, front door threshold, stair flight, or upstairs stairwell void.
- Leaving `trim` unlit or stuck on the lit shader after `inside.fallBack()`.
- Regressing build-time, draw-call-delta, or indoor GPU frame-time budgets.

## Constraints found in the project

- **Zero runtime dependencies & zero build step:** Any new module (`public/space/interior/trim.js`) must be registered in `package.json`'s `scripts.check` list.
- **Shell mesh test contracts (`test/interior-scene.test.js`):** `frames` has a test verifying all its vertices stay within window opening bounds, so trim must be its own shell mesh (`trim`) rather than merged into `frames`. Adding `trim` to `FLAT` in `public/space/interior/index.js` keeps `inside.fallBack()` consistent across all shell meshes.
- **Wall-flush furniture clearances:** Auditing all 45 solid pieces within `3 cm` of a room wall confirms:
  - `shower` (`bath-ground`, `bath-upper`): porcelain tray is only `5.5 cm` tall with open wall sides above it — trim **must** clip around `shower` footprints.
  - `pantry-shelf` (`pantry`): back board is `16 mm` thick (`[hy - 0.016, hy]`) — keeping `TRIM.depth = 0.015 m` (`15 mm`) guarantees trim stays behind the back board without poking through.
  - `boot-bench` (`hall`): end legs sit `20 mm` off the wall — `15 mm` trim passes cleanly behind them.
  - `trunk` (`box-room`): carcass back sits `15 mm` off the wall — flush against `15 mm` trim.
  - `bathtub`, `basin`, `toilet`, `small-desk`, `desk`, `double-bed`, `single-bed`, `wash-tub`, `drying-rack`: open pedestals/legs/feet clear of the wall; trim running behind them reads naturally.
  - Closed-back cabinets (`window-seat`, `bookshelf`, `wardrobe`, `dresser`, `sideboard`, `sink-unit`, `range`, `worktop`, `eave-bookshelf`, `sloped-bookshelf`, `linen-press`, `linen-shelf`): solid backs/plinths (`≥ 28 mm`) fully conceal the `15 mm` trim behind them.
- **Bare blueprint mode (`&bare=1` / `bareInterior(I)`):** When `I.furniture` is empty, no shower cutouts apply and trim runs cleanly into bare bathroom corners. Because `trim` is part of the shell (present in both `bare` and `full`), all furniture-delta draw-call and build-time checks (`full - bare`) remain unaffected.

## Design

### 1. Cross-Section Profile & UV Mapping (`public/space/interior/trim.js`)

```js
export const TRIM = Object.freeze({
  height: .11,     // 11 cm above storey floor
  depth: .015,     // 1.5 cm proud of inner plaster wall face
  chamfer: .015,   // 1.5 cm 45° top bevel to wall face
});
```

Each trim run sits at storey floor `z0 = floor * I.floorRise` along wall plane `wallOff` with room-inward direction `outwardSign ∈ {-1, +1}`:

1. **Front vertical face:**
   - Offset `wallOff + outwardSign * D`, height `z ∈ [z0, z0 + H - CH]` (`0.095 m`), outward normal `outward`.
   - Subdivided along length by `STEP` (`0.4 m`) for smooth vertex-baked daylight/lamp/fire falloff (`rows = 1`).
   - Horizontal wood grain (`swapUv: false`) anchored in world coordinates (`uvOffset: [frontLo / woodTile, 0]`).
2. **45° top chamfer bevel:**
   - Connects `(off = D, z = z0 + H - CH)` along `[frontLo, frontHi]` to `(off = 0, z = z0 + H)` along `[wallLo, wallHi]`.
   - Exact outward normal `V.norm([outward[0] * CH, outward[1] * CH, D])` — catches overhead room light and `made.wood` satin sheen (`sheen: 0.10, gloss: 16`).
   - Planar trapezoid with `rows = 1`, `cols = steps(maxLen)`, continuous horizontal wood grain (`uvOffset: [frontLo / woodTile, (H - CH) / woodTile]`).
3. **Trapezoidal end-cap (`'cap'` ends only):**
   - Single `1 × 1` quad (`sheet`) mapping `(s, t) ∈ [0, 1]²` onto `(out = s * D, z = z0 + t * (H - s * CH))`, facing `-along` at `lo` and `+along` at `hi`.
   - Closes every doorway jamb, stair foot/top, fireplace breast abutment, and shower edge with 2 triangles and zero gaps.

### 2. Mitered Corner Math

Every run endpoint carries an end-type in `{'cap', 'in', 'out'}`:

| End type | Wall-face coordinate | Front-face coordinate | End-cap emitted? |
|---|---|---|---|
| `'cap'` | `lo` / `hi` | `lo` / `hi` | Yes |
| `'in'` (inside corner) | `lo` / `hi` | `lo + D` / `hi - D` | No |
| `'out'` (outside corner) | `lo` / `hi` | `lo - D` / `hi + D` | No |

At every inside or outside 90° corner, the front vertical faces meet on an exact shared vertical edge `(a ± D, d ± D)` and the two 45° bevels meet point-for-point along the exact 45° diagonal miter line from `(wallCorner, z0 + H)` to `(frontCorner, z0 + H - CH)`.

### 3. Pure Run Generation (`trimRuns(interior)`)

Export a pure, Three.js-free `trimRuns(I)` function from `public/space/interior/trim.js` that returns an ordered list of `{room, floor, axis, wallOff, outwardSign, lo, hi, loEnd, hiEnd}` segments:

1. **Four inner walls of every room `r` in `I.rooms`:**
   - West (`a = r.a[0] + half`, `+1`), East (`a = r.a[1] - half`, `-1`), Front (`d = r.d[0] + half`, `+1`), Back (`d = r.d[1] - half`, `-1`), initially spanning `[r[along][0] + half, r[along][1] - half]` with `loEnd = 'in', hiEnd = 'in'`.
2. **Cutouts subtracted per wall (`subtractCuts`):**
   - **Internal openings (`I.openings`):** matching `floor`, `rooms.includes(r.id)`, `line === axis`, `at === wallLine` → cutout `[span[0], span[1]]` (`cap` / `cap`).
   - **Front door (`I.door`):** on `floor === 0`, front wall `d = 0` → cutout `[door.a - width/2, door.a + width/2]` (`cap` / `cap`).
   - **Stair / stairwell (`I.stair`):** on `axis === 'a'`, east wall `at === I.stair.a[1]` (`11`) in the room bordering it (`hall` on floor 0, `landing` on floor 1) → cutout `[sd0, sd1]`:
     - Floor 0 (`hall`): `leftEnd = 'cap'` (first stair riser at `d = 1.5`), `rightEnd = 'in'` (meets stair enclosure back wall at `d = 5.4`).
     - Floor 1 (`landing`): `leftEnd = 'cap'` (landing rail at `d = 1.5`), `rightEnd = 'cap'` (stair top at `d = 5.4`).
   - **Chimney breasts (`I.fireplace`):** on `axis === 'a'`, west wall `at === I.fireplace.a` (`0`):
     - Floor 0 (`living`): stone breast cutout `[fp.d - fp.breast.width/2, fp.d + fp.breast.width/2]` (`cap` / `cap`).
     - Floor 1 (`bedroom-2`): plastered upper breast cutout `[fp.d - fp.upper.width/2, fp.d + fp.upper.width/2]` (`in` / `in`, meeting the breast's side trim).
   - **Corner showers (`I.furniture` where `kind === 'shower'`):** for each shower in room `r`, compute `footprint(e)`; if the footprint touches `wallOff` within `0.02 m`, subtract its span along that wall (`cap` / `cap`).
3. **Plastered architectural projections:**
   - **Floor 0 stair enclosure (`hall`):**
     - West side: `axis: 'a'`, `wallOff: sa0`, `outwardSign: -1`, `[sd0, sd1]`, `loEnd: 'cap'` (2 cm clear of newel post at stair foot), `hiEnd: 'out'`.
     - Back wall: `axis: 'd'`, `wallOff: sd1`, `outwardSign: +1`, `[sa0, sa1 - half]`, `loEnd: 'out'`, `hiEnd: 'in'` (meets hall east wall at `d = 5.4`).
   - **Floor 1 upper chimney breast (`bedroom-2`):**
     - South side: `axis: 'd'`, `wallOff: u0`, `outwardSign: -1`, `[half, up.depth]`, `loEnd: 'in'`, `hiEnd: 'out'`.
     - Front face: `axis: 'a'`, `wallOff: up.depth`, `outwardSign: +1`, `[u0, u1]`, `loEnd: 'out'`, `hiEnd: 'out'`.
     - North side: `axis: 'd'`, `wallOff: u1`, `outwardSign: +1`, `[half, up.depth]`, `loEnd: 'in'`, `hiEnd: 'out'`.

### 4. Integration in `public/space/interior/index.js`

- Import `buildTrim` from `./trim.js`.
- Build one merged mesh named `'trim'` on `made.wood` using `index.js`'s `face`, `dark`, `woodTile`, `into`, and `roomOf` helpers:
  ```js
  const trim = buildTrim(THREE, {interior: I, face, into, roomOf, colour: dark, tile: woodTile});
  mesh('trim', trim, made.wood);
  ```
- Register `trim: 'wood'` in `FLAT` so `inside.fallBack()` switches `trim.material` to `flat.wood` cleanly.
- Every vertex is weighed in its own room (`place: into(roomOf(run.room))`, `floorOf: () => run.floor`) using the exact `field.weigh` field, matching the adjacent wall and floorboard lighting without stepping or room bleed.

## Validation Plan

1. **Unit tests (`test/interior-trim.test.js` + `test/interior-scene.test.js`):**
   - Pure `trimRuns(LAKESIDE_INTERIOR)` tests: all 18 rooms covered; zero overlap with all 17 openings, front door, floor-0 stair, floor-1 stairwell, floor-0 stone fireplace breast, and both corner showers; exact stair-box and upper-breast wrap runs; symmetric 1-to-1 pairing of every `'in'` and `'out'` miter corner across the entire cabin; `bareInterior(I)` runs cleanly without shower cutouts.
   - Built `trim` mesh tests: finite attributes (`position`, `normal`, `uv`, `color`, `light`, `spill`); all vertices within `[base(floor), base(floor) + TRIM.height]` and blueprint bounds; raycasts at `z = 0.05` through all 17 openings and the front door hit `0` triangles; `trim.material === frames.material` (`made.wood`); `inside.fallBack()` switches `trim.material` to Lambert `flat.wood`.
2. **Local CI parity:** `bash -n`, `npm run check` (including `public/space/interior/trim.js`), full `npm test`.
3. **Browser validation & visual review:** Run `scripts/check-space-browser.mjs` (all 135 checks, build-time/speed/ABBA budgets) and visually inspect refreshed captures of representative rooms (`living`, `hall` + stair enclosure, `kitchen`, `dining`, `bath-ground` shower & tub, `landing`, `bedroom-2` upper chimney breast, `bath-upper` shower, plus flat-light fallback).

## As built

Implemented on November 28, 2026 across [trim.js](../../../public/space/interior/trim.js), [index.js](../../../public/space/interior/index.js), [package.json](../../../package.json), [stub-art.js](../../../test/stub-art.js), [interior-trim.test.js](../../../test/interior-trim.test.js), and [interior-scene.test.js](../../../test/interior-scene.test.js).

- **Measured geometry:** **`116` trim runs** totalling **`265.07` linear metres** across all 18 rooms (floors 0 and 1), merged into **1 shell mesh (`trim`)** on the shared `made.wood` material (**`3,684` vertices**, **`3,060` triangles**, `+1` draw call: `47` furnished / `39` bare at check 73, `0` new textures, `0` new shader programs, `0` Three.js lights). If either corner shower fails to build (or furniture fails outright), `syncTrim()` automatically restores the mitered baseboard across the skipped shower's walls.
- **Local CI parity:**
  - Shell script syntax checks (`bash -n scripts/deploy.sh deploy/*.sh`): PASS
  - `scripts.check` syntax verification: **`126 / 126`** JS/MJS files PASS (including `public/space/interior/trim.js`)
  - Unit tests (`node --test test/*.test.js`): **`884 / 884`** PASS (`7` focused trim tests in `test/interior-trim.test.js` via `test/stub-art.js` covering all 18 rooms, opening/door/stair/fireplace/shower cutouts, 1-to-1 inside/outside corner miter pairing, bare-blueprint mode, doorway raycast clearance at `z = 0.05`, lighting attributes, `inside.fallBack()`, and skipped-shower baseboard restoration).
- **Chromium browser validation (`scripts/check-space-browser.mjs`, Apple M1, Chrome/ANGLE, 1440 × 810, tier `full`, awake via `caffeinate -di`, raw results committed in [browser-results.json](../../interior-validation/browser-results.json)):**
  - **`135 / 135` PASS** (`104 / 104` interior checks, `31 / 31` yard checks) with **`0`** page or console errors.
  - Living room facing window (`50`, `63`): day **`0.157×`** (`2.03 ms` vs `12.89 ms` yard; hall door-open `3.58 ms`), night **`0.175×`** (`2.27 ms` vs `12.94 ms` yard; hall door-open `3.48 ms`).
  - First build at door (`73`): **`+63.7 ms`** first-only / **`+66.1 ms`** full (limit `≤ 80 ms`), **`+8`** draw calls (`47` vs `39` bare; `+0` extra for all rooms).
  - Queued build totals (`126`): floor-0 8 rooms **`150.6 ms`** (`< 180 ms`), floor-1 8 rooms **`107.9 ms`** (`≤ 120 ms`; `4f` 3 rooms `41.3 ms` vs `≤ 50 ms`).
  - All ABBA checks PASS (`94` `[-0.007, +0.004]`, `107` `[-0.010, +0.003]`, `119` `[-0.004, +0.008]` with `s1-night = +0.002`, `128` `[-0.006, +0.004]` across all 16 poses, `0` added draw calls on `s0..s5` & `u1`, `+9` at `u0` `35/26`).
- **Visual inspection:** Verified fresh captures across `hall` (front door jambs, boot bench, umbrella stand, plastered stair enclosure, newel post), `living` (stone fireplace abutment, window seat, bookshelf, doorways, and `inside.fallBack()`), `bath-ground` & `bath-upper` (clean termination flush against both white porcelain corner shower trays and continuous trim behind claw-foot tub), `bedroom-2` (inside and outside 45° miters wrapping the plastered upper chimney breast), `landing` (termination against wooden landing rail and miter behind window seat), and `pantry` (zero poke-through behind `16 mm` pantry-shelf back board).

### Honest limits

- Doorway casings / architraves were subsequently added in December 2026 (`2026-12-02-cabin-door-frames-design.md`), widening doorway baseboard cutouts by `DOOR_FRAME.casingWidth` (`0.08 m`) so skirting terminates flush against the casing legs; ceiling crown molding remains out of scope.
- Trim runs behind solid wall-flush cabinets (`bookshelf`, `wardrobe`, `window-seat`, `dresser`, `sideboard`, `sink-unit`, `range`, `worktop`) remain hidden inside their carcasses rather than being cut out per furniture piece, which keeps `trim` independent of lazy furniture build order (only corner `shower` enclosures clip the trim).

