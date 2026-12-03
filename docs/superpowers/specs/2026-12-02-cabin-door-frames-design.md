# Cabin interior doorway frames and cased openings — design

Status: implemented (December 2, 2026).

This spec adds classic dark-stained timber door frames to all 18 room openings across both floors of the cabin — full standard door frames (jamb liner, centered door-stop strip, and mitered architrave casing) on all 12 standard `1.0 m` room doorways and the front entrance door, plus clean cased-opening trim (jamb liner and mitered architrave casing, without a door-stop strip) on the 5 wide room passages (`hall–living`, `hall–dining`, `living–kitchen`, `kitchen–dining`, `landing–nook`).

Items marked **(owner)** were decided by the project owner. Items marked **(call)** are engineering/design calls.

## Intent

With heritage wall paint, striped and floral wallpapers, realistic oak floorboards, and mitered dark-stained baseboards in place, the cabin's room doorways still show raw 90° plaster cutouts with baseboards stopping abruptly at bare drywall edges. Fitting every doorway with cohesive dark-stained timber jambs, subtle door-stop rebates on standard doorways, and mitered architrave casings completes the traditional cottage joinery, gives wallpapers and painted walls a crisp architectural border at every room transition, and anchors the baseboards cleanly against the casing legs.

## Goals

- **Consistent dark-stained joinery finish:** Reuse the shell's existing `made.wood` material (`wood.webp` grain, `sheen: 0.10, gloss: 16`) and `dark` vertex tint (`REAL_DARK` / legacy fallback) so door frames match the baseboards (`trim`), window frames (`frames`), sills, stair rail, and front door leaf identically across lit, fallback-texture, and flat-light (`inside.fallBack()`) modes. **(owner)**
- **Full coverage across all 18 cabin openings:** **(owner)**
  - **12 standard `1.0 m` internal room doorways** (`width ≤ 1.2 m`): wood jamb liner spanning the full `15 cm` wall depth, centered raised door-stop strip along both vertical jambs and head, and 45°-mitered beveled architrave casing on both room faces with a classic `5 mm` carpentry reveal setback from the jamb edge.
  - **5 wide internal room passages** (`hall–living` `3.0 m`, `hall–dining` `2.8 m`, `living–kitchen` `2.5 m`, `kitchen–dining` `4.0 m`, `landing–nook` `3.0 m`; `width > 1.2 m`): full wood jamb liner and 45°-mitered beveled architrave casing on both room faces with the `5 mm` reveal setback, without a door-stop strip.
  - **Front entrance door** (`hall`, `d = 0`, `a ∈ [8.5, 9.5]`): interior wood jamb liner (`3 mm` side jambs, head flush at `doorHead` with the front door's plaster reveal omitted, stopping `1 mm` shy of `pane-door` at `d = -0.075`), exterior-side door-stop strip (`d ∈ [-0.038, -0.002]`, `2 mm` clear behind the closed leaf), coordinated butt-hinged `door-leaf` (`a ∈ [8.505, 9.493], d ∈ [0, 0.050], z ∈ [0, 2.0992]`, hinged at its hall-side west corner `[8.505, 0.050, 0]` swinging `1.48 rad` so it never collides with jambs, stop, or hall casing at any angle), and 45°-mitered beveled interior casing on the hall wall (`d = +0.075`).
- **Flush baseboard integration:** Casing projects `2.0 cm` (`0.020 m`) proud of the plaster wall — `5 mm` deeper than the `1.5 cm` (`0.015 m`) baseboards — with a flat `1.5 cm` outer side return (`out ∈ [0, 0.015]`) and a `5 mm` 45° outer front chamfer (`out ∈ [0.015, 0.020]`). Baseboard cutouts in `public/space/interior/trim.js` widen by `DOOR_FRAME.casingWidth` (`8.0 cm`) on each doorway side so every skirting board terminates 100% flush against the vertical casing side with zero overhang, gap, or z-fighting. **(call)**
- **Clean sloped-ceiling scribing on floor 1:** Any upper-floor doorway casing reaching the roof slope — specifically `bath-upper–linen` (`a = 15, d ∈ [10.2, 11.2]`), where the ceiling drops from `2.41 m` to `2.127 m` over the `2.10 m` doorway — clips its header and high-`d` jamb casing cleanly along the exact roof plane `ceiling(floor, d)` so no trim pokes through the ceiling. **(call)**
- **True carpentry wood-grain orientation:** Vertical grain (`swapUv: true`) on vertical jambs, vertical door stops, and vertical casing legs; horizontal grain (`swapUv: false`) on head jambs, head stops, and horizontal casing headers. **(call)**
- **Zero new textures, shaders, or scene lights:** One single merged shell mesh (`door-frames`) on `made.wood` (`+1` shell draw call, `0` added furniture-delta draw calls), vertex-lit by the exact room light field (`shared/interior-light.js`) with `inside.fallBack()` support via `FLAT`. **(call)**
- **Zero blueprint, walking, sightline, or furniture regressions:** No changes to `shared/lakeside-interior.js`, `shared/interior.js`, `shared/walker.js`, `shared/sight.js`, or any furniture positions. `casingWidth = 0.080 m` stays `2.0 cm` clear of the closest wall-flush furniture (`dresser` in `kitchen`, `nook-shelves-west` and `nook-shelves-east` in `nook`, all `0.100 m` from their doorway edges) and leaves `14.5 cm` of trimmed wall before the closest inside corners (`0.225 m` gap). Rough plaster reveals on `walls` remain untouched behind the jamb liners so existing reveal light/color contracts hold.

## Non-goals

- Hinged internal door leaves, door handles, or hinges (doorways remain open for unobstructed walking).
- Window casings / exterior yard trim changes, ceiling crown molding, or dado rails.
- Modifying the exterior yard, 2D painting, server, database, or any asset bundle.

## Anti-goals

- Z-fighting between door jamb liners and rough plaster reveals, between casings and plaster/wallpaper walls, or between baseboards and casing legs.
- Casing poking through the sloped upstairs ceiling at `bath-upper–linen` or colliding with `dresser`, `nook-shelves-*`, `sink-unit`, `umbrella-stand`, or `door-leaf`.
- Blocking or fighting the live yard stencil pane (`pane-door`) at the front door.
- Leaving `door-frames` unlit or stuck on the lit shader after `inside.fallBack()`.
- Regressing build-time, draw-call-delta, or indoor GPU frame-time budgets.

## Constraints found in the project

- **Zero runtime dependencies & zero build step:** New module `public/space/interior/door-frames.js` must be registered in `package.json`'s `scripts.check` list.
- **Existing `walls` reveal tests (`test/interior-scene.test.js`, `test/interior-wall-finishes.test.js`):** Both tests inspect `walls` mesh vertices inside internal doorway reveals. Keeping the rough plaster reveals intact behind the `18 mm` (`4 mm` front door) timber jamb liner guarantees zero z-fighting and preserves all `walls` contracts.
- **Existing `trim` and `frames` mesh contracts (`test/interior-trim.test.js`, `test/interior-scene.test.js`):** `frames` requires all vertices within window bounds and `trim` requires all vertices within `[base(floor), base(floor) + TRIM.height]`, and `syncTrim()` rebuilds `trim` alone if a corner shower fails. Keeping doorway trim as its own shell mesh (`door-frames`) on `made.wood` keeps all three shell joinery meshes cleanly separated and avoids rebuilding 18 doorways during `syncTrim()`.
- **Closest furniture & corner clearances:**
  - `dresser` (`kitchen`) and `nook-shelves-west` / `nook-shelves-east` (`nook`): `0.100 m` along the wall from their adjacent doorways (`kitchen-laundry`, `kitchen-pantry`, `nook-sky-room`, `nook-bath-upper`) — `casingWidth = 0.080 m` leaves `2.0 cm` clear.
  - `standing-lamp` (`living`): `0.075 m` off the kitchen wall — `casingDepth = 0.020 m` leaves `5.5 cm` clear.
  - Closest room corners (`hall-study`, `hall-passage`, `landing-bedroom-3`): `0.225 m` from rough opening edge — widening baseboard cuts by `0.080 m` leaves `0.145 m` (`> 0.10 m`) of baseboard cleanly mitered into the adjacent wall corner.
- **Front door clearance (`I.door`, `I.doorLeaf`):**
  - `door-leaf` sits at `a ∈ [8.505, 9.493], d ∈ [0, 0.050], z ∈ [0, 2.0992]` when shut and hinges at its hall-side west corner `[8.505, 0.050, 0]` swinging `+1.48 rad` into `hall`, guaranteeing `a'(θ) >= 8.505` and `d'(θ) >= 0` at every angle in the swing.
  - Front door jamb liner uses `frontJambThick = 0.003 m`, `frontHeadThick = 0` (`walls` omits `holeFrame` on `h.door`), and `frontReveal = 0.003 m` over `d ∈ [-0.074, +0.075]` (`1 mm` clear of `pane-door` at `-0.075`), and its stop strip occupies `d ∈ [-0.038, -0.002]` (`2 mm` clear behind the leaf across the full swing).

## Design

### 1. Dimensions (`DOOR_FRAME` in `public/space/interior/door-frames.js`)

```js
export const DOOR_FRAME = Object.freeze({
  casingWidth: .08,       // 8.0 cm outward from rough opening edge along the wall
  casingDepth: .02,       // 2.0 cm proud of plaster wall (5 mm proud of 1.5 cm baseboard)
  casingChamfer: .005,    // 5 mm 45° outer front bevel (flat 0..1.5 cm side mates flush with baseboard)
  jambThick: .018,        // 1.8 cm (3/4") jamb liner thickness inside internal rough openings
  jambReveal: .005,       // 5 mm classic carpentry setback from jamb inner face to casing inner return
  frontJambThick: .003,   // 3 mm front-door side jamb liner thickness clearing the swinging door leaf
  frontHeadThick: 0,      // front-door head jamb flush at doorHead (plaster reveal omitted on front door)
  frontReveal: .003,      // 3 mm front-door side reveal aligning hall casing at [s0, s1] × [0, doorHead]
  frontPaneGap: .001,     // 1 mm gap keeping front jamb liner clear of pane-door at d = -half
  frontLeafClear: .002,   // 2 mm operating gap between front door leaf and jambs/stop across full swing
  stopWidth: .036,        // 3.6 cm door-stop strip width across the jamb
  stopDepth: .012,        // 1.2 cm door-stop projection into the opening
  maxStandardWidth: 1.2,  // openings <= 1.2 m get a door-stop strip; wider passages stay clean cased openings
});
```

### 2. Pure Descriptor Solver (`doorFrameSpecs(interior)`)

Export a pure, Three.js-free `doorFrameSpecs(I)` function returning one descriptor per framed opening (17 internal openings from `I.openings` plus the front door from `I.door` when present):

- `{id, kind: 'standard' | 'cased' | 'front', floor, line, at, span, head, z0, z1, jambSpan, jambThick, reveal, hasStop, stopSpan, sides}`
- `sides`: array of `{room, wallOff, outwardSign}` (`2` sides for internal openings, `1` hall side for the front door).

### 3. Geometry Builder (`buildDoorFrames(THREE, {interior, face, into, roomOf, colour, tile})`)

For each spec in `doorFrameSpecs(I)`:

1. **Jamb liner:**
   - Left jamb inner face at `along = s0 + jambThick` (`+alongVec`, vertical grain), right jamb inner face at `along = s1 - jambThick` (`-alongVec`, vertical grain), head jamb soffit at `z = z1 - jambThick` (`[0, 0, -1]`, horizontal grain), spanning `jambSpan`.
   - Vertex lighting weighed across the wall center line via the same side-aware `place` function as `holeFrame` in `index.js` (single room `hall` for the front door).
   - On each room side in `sides`, three non-overlapping jamb-reveal edge strips at `wallOff` close the `reveal` (`5 mm` / `2 mm`) step between the casing inner return and the jamb inner edge, weighed in that side's room.
2. **Door-stop strip (`hasStop === true`):**
   - Left vertical stop (`z ∈ [z0, jz - stopDepth]`), right vertical stop (`z ∈ [z0, jz - stopDepth]`), and head stop (`along ∈ [j0, j1]`, `z ∈ [jz - stopDepth, jz]`) protruding `stopDepth` (`1.2 cm`) over `stopSpan` (`3.6 cm`), with closed cheek faces facing `-acrossVec` and `+acrossVec` and zero overlapping corners.
3. **Mitered beveled architrave casing (per side in `sides`):**
   - Outer boundary `[xOutLo, xOutHi] × [z0, zOutTop]` (`±casingWidth` outside rough opening); inner boundary `[xInLo, xInHi] × [z0, zInTop]` (`jambThick - reveal` inside rough opening). Equal board width `bw` on legs and header produces exact 45° miter diagonals `(xOutLo, zOutTop)–(xInLo, zInTop)` and `(xInHi, zInTop)–(xOutHi, zOutTop)`.
   - Every casing face (vertical leg fronts, header front, outer flat returns `out ∈ [0, flatD]`, 45° outer chamfers `out ∈ [flatD, D]`, inner returns `out ∈ [0, D]`) clips cleanly against `z <= ceiling(floor, d(x)) - 1e-4`, splitting polygons at exact linear ceiling intersections so `bath-upper–linen` scribes seamlessly against the sloped eave.
   - All casing faces on a side are weighed strictly inside that side's room (`into(roomOf(side.room))`).

### 4. Integration in `trim.js` & `index.js`

- **`public/space/interior/trim.js`:** Import `DOOR_FRAME` from `./door-frames.js` and expand internal opening and front door cutouts by `DOOR_FRAME.casingWidth` (`0.08 m`) on both sides so baseboards butt flush against the casing's `0..0.015 m` vertical outer return.
- **`public/space/interior/index.js`:**
  - Import `buildDoorFrames` from `./door-frames.js`.
  - Build one merged shell mesh named `'door-frames'` on `made.wood`.
  - Register `'door-frames': 'wood'` in `FLAT` so `inside.fallBack()` switches it to Lambert `flat.wood`.

## Validation Plan

1. **Unit tests (`test/interior-door-frames.test.js` + `test/interior-trim.test.js` + `test/interior-scene.test.js`):**
   - Pure `doorFrameSpecs(LAKESIDE_INTERIOR)` tests: all 18 openings (12 `'standard'`, 5 `'cased'`, 1 `'front'`), exact room side assignments, stop flags, and clear widths (`≥ 0.94 m`).
   - Built `door-frames` mesh tests: finite attributes (`position`, `normal`, `uv`, `color`, `light`, `spill`), shares `made.wood` with `frames`/`trim`, all vertices within blueprint & floor ceiling bounds (explicitly verifying `bath-upper–linen` stays strictly `≤ ceilingHeight(I, 1, d)`), raycast clearance through the center of all 17 openings and front door, raycast hits on jambs/casings/stops, no overlap with `dresser`, `nook-shelves-west`, `nook-shelves-east`, or shut `door-leaf`, and `inside.fallBack()` switching to Lambert `flat.wood`.
   - Updated `test/interior-trim.test.js` verifying baseboards clear each opening by `DOOR_FRAME.casingWidth` (`0.08 m`) and butt flush against casings with all mitered corners still paired 1-to-1.
2. **Local CI parity:** `bash -n`, `shellcheck`, `npm run check` (including `public/space/interior/door-frames.js` and `test/interior-door-frames.test.js`), full `npm test`.
3. **Browser validation & visual review:** Run `scripts/check-space-browser.mjs` (all 135 checks, build-time/speed/ABBA budgets) and visually inspect refreshed captures of standard room doorways (`hall–study`, `passage–master`, `passage–bath-ground`, `kitchen–pantry`), wide cased passages (`hall–living`, `hall–dining`, `kitchen–dining`), the front door (`door-from-hall`), and the sloped upstairs doorway (`bath-upper–linen`), plus flat-light fallback.

## As built

Implemented on December 2, 2026 across [door-frames.js](../../../public/space/interior/door-frames.js), [trim.js](../../../public/space/interior/trim.js), [index.js](../../../public/space/interior/index.js), [package.json](../../../package.json), [check-space-browser.mjs](../../../scripts/check-space-browser.mjs), [interior-door-frames.test.js](../../../test/interior-door-frames.test.js), [interior-trim.test.js](../../../test/interior-trim.test.js), and [interior-scene.test.js](../../../test/interior-scene.test.js).

- **Measured geometry:** **`18` framed openings** (`12` standard `1.0 m` internal room doorways with centered door-stop strips, `5` wide cased passages without door-stop strips, and `1` front entrance door with exterior-side door-stop strip, interior hall casing, and coordinated butt-hinged `door-leaf`), merged into **1 shell mesh (`door-frames`)** on the shared `made.wood` material (**`8,962` vertices**, **`7,564` triangles**, `+1` shell draw call: `50` furnished / `42` bare at check 73, `0` added furniture-delta draw calls, `0` new textures, `0` new shader programs, `0` Three.js lights). Baseboard cutouts in `trim.js` widened by `DOOR_FRAME.casingWidth` (`0.08 m`) per side (`116` runs totalling `259.47` linear metres, `3,644` vertices, `3,020` triangles), seating flush into each casing's `0..0.015 m` vertical outer return.
- **Local CI parity:**
  - Shell script syntax checks (`bash -n scripts/deploy.sh deploy/*.sh`): PASS
  - `scripts.check` syntax verification: **`132 / 132`** JS/MJS files PASS (including `public/space/interior/door-frames.js` and `test/interior-door-frames.test.js`)
  - Unit tests (`node --test test/*.test.js`): **`904 / 904`** PASS (`6` focused doorway-frame tests in `test/interior-door-frames.test.js` covering all 18 specs, unit-length normals, ceiling scribing under `bath-upper–linen`, raycast passage clearance and jamb/stop/casing hits, furniture and baseboard clearance, exact 3D triangle-vs-OBB front-door leaf clearance across 21 swing angles `open ∈ [0, 1]`, ridge-crossing / low-ceiling clipping, lighting attributes, and `inside.fallBack()`).
- **Chromium browser validation (`scripts/check-space-browser.mjs`, Apple M1, Chrome/ANGLE, tier `full`, awake via `caffeinate -di`, raw results committed in [browser-results.json](../../interior-validation/browser-results.json)):**
  - **`135 / 135` PASS** (`31 / 31` yard checks + `104 / 104` interior checks) with **`0`** page or console errors.
  - Living room facing window (`50`, `63`): day **`0.166×`** (`2.06 ms` vs `12.38 ms` yard), night **`0.170×`** (`2.16 ms` vs `12.71 ms` yard).
  - First build at door (`73`): **`+55.0 ms`** first-only / **`+56.6 ms`** full (limit `≤ 80 ms`), **`+8`** draw calls (`50` vs `42` bare; `+0` extra for all rooms).
  - Queued build totals (`104`, `116`, `126`): floor-0 8 rooms **`121.6 ms`** (`< 180 ms`), floor-1 8 rooms **`95.4 ms`** (`≤ 120 ms`; `4e` 5 rooms `70.8 ms`, `4f` 3 rooms `24.6 ms` vs `≤ 50 ms`).
  - All ABBA checks (`94` `[-0.010, +0.008]`, `107` `[-0.010, +0.009]`, `119` `[-0.009, +0.008]`, `128` `[-0.009, +0.008]` across `s0..s5`/`u1` and `u0-night = +0.019`) PASS with `0` added draw calls at non-visible poses.
- **Visual inspection:** Verified refreshed captures across `furnish-hall-day.jpg`, `door-from-hall.jpg`, `furnish-hall-to-study.jpg`, `furnish-hall-to-master.jpg`, `furnish-pantry-door-day.jpg`, `furnish-kitchen-day.jpg`, `dining-from-kitchen.jpg`, `furnish-nook-day.jpg`, `furnish-bath-upper-from-nook.jpg` (confirming clean roof-slope scribing on `bath-upper–linen`), `light-living-out.jpg`, and `furnish-fallback-hall.jpg`, plus live interactive browser walkthrough.

### Honest limits

- Doorways remain open without hinged interior door leaves, handles, or hinges so walking stays unobstructed.

