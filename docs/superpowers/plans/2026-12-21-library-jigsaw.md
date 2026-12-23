# Library Jigsaw Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three 200-piece jigsaws at the study desk, each remembered in the visitor's browser and hung on the study wall when finished.

**Architecture:** Pure rules in `shared/` decide the cut, joins and saved records. A 2D canvas table, loaded on demand from `public/space/jigsaw/`, draws and handles input. `SpaceView` owns only the seat camera and a small three.js group for the desk picture, boxes and frames, which share one canvas texture.

**Tech Stack:** Browser ES modules as written, Canvas 2D, the vendored three.js 0.170, `localStorage`, `node:test`. Playwright for browser checks and picture export.

**Spec:** [Jigsaws at the library desk](../specs/2026-12-21-library-jigsaw-design.md). Read it with this plan. The spec wins on behaviour.

## Global Constraints

- Node.js 24 or newer. No runtime dependencies and no build step. Do not add packages.
- Every new `.js`/`.mjs` file joins the `check` list in `package.json` in the task that creates it.
- The server stays GET/HEAD only. Nothing about a puzzle is sent to it.
- The security policy is `style-src 'self'`: no inline `style` attributes in markup. Setting `element.style` from a script is fine.
- No timer, piece count, percentage, streak, score, badge or "welcome back" prompt. Nothing marks a wrong placement.
- Never lose or rearrange someone's pieces.
- Exact copy: **Sit at the desk**, **Step back**, **Choose another box**, **Look at the lid**, **Open this box**, **Carry on with this one**, **Put it down**, **Start again**, "Tip these pieces back in the box?", **Hang it on the wall**, *Just as you left it*, *Still in its box*, *On the wall*, "This box won't open just now."
- Code calls the room `study`. The upstairs `nook` is a different room.
- Use a throwaway database for every server: `A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start`.
- Work on a new branch from `main`, in its own worktree. Don't include unrelated uncommitted work from the current checkout.

## Review Focus

1. **The window resizes or a phone rotates mid-drag.** The held piece stays held at the same table position and the view refits. Pinned in Task 4.
2. **Storage fills up halfway through a puzzle.** The puzzle carries on in memory and says so once, not after every piece. Pinned in Task 2.
3. **A large group is turned near the table's edge, or the whole picture is finished sideways.** It stays on the table and still completes. Pinned in Task 1.
4. **A double-click wobbles by a few pixels, or lands on a joined group.** It turns once and does not drag. Pinned in Task 4.
5. **Someone steps back while the picture is still loading.** They return to where they stood and the late picture opens nothing. Pinned in Task 6.

## Files

| File | Responsibility |
| --- | --- |
| `shared/jigsaw.js` | Cut, tipping out, moving, turning, joining, completion, packing and checking records. Pure |
| `shared/lakeside-puzzles.js` | The three puzzles, their seeds and files, the desk area, seat and wall spans |
| `public/space/jigsaw/memory.js` | `JigsawMemory`: storage keys, revisions, unreadable records |
| `public/space/jigsaw/table-view.js` | Pan and zoom arithmetic. Pure |
| `public/space/jigsaw/table-draw.js` | Piece sprites and drawing the table |
| `public/space/jigsaw/table-input.js` | Mouse, touch and keyboard to commands |
| `public/space/jigsaw/index.js` | `JigsawTable`: boxes, lid, buttons, saving, finishing |
| `public/space/jigsaw/seat.js` | Seat and lean camera poses and phases. Pure |
| `public/space/jigsaw/desk.js` | Three.js group: boxes, desk picture, frames |
| `public/space/jigsaw/table-light.js` | Flat table tint from the room's dials. Pure |
| `scripts/prepare-puzzle-assets.mjs` | Exports pictures in two sizes |
| `scripts/check-puzzle-browser.mjs` | Browser checks and captures |

`lakeside-puzzles.js`, `memory.js` and `seat.js` are small and may load with the page. Everything else in `public/space/jigsaw/` is imported on demand.

---

### Task 1: The rules of the puzzle

**Files:** Create `shared/jigsaw.js`. Test `test/jigsaw.test.js`. Modify `package.json`.

**Interfaces — Produces:**

```js
// Lengths are integers, 1/100 mm. x runs right, y toward the sitter. turn is 0–3 clockwise quarter turns.
export const CUT = 1, COLS = 20, ROWS = 10, COUNT = 200;
export const PIECE = [3000, 3375], TABLE = [120000, 66000], SNAP = 600, TILT = 7;
export const LID_CORNER = [26000, 17000];            // kept clear at the top right when tipping out
// State: {order: number[200] (bottom to top), pieces: {x, y, turn, group}[200]}. group is its smallest piece index.
export function cutEdges(seed)                        // {across: Edge[11][20], down: Edge[10][21]}, Edge = {sign, a, b, c, d, e} or null on the border
export function outline(cut, index)                   // [x, y][] bezier points about the piece's centre at turn 0: a start, then triples
export function tipOut(seed)                          // State
export function groupOf(state, index)                 // number[]
export function move(state, index, dx, dy)            // State; the whole group, kept on the table
export function turn(state, index, direction)         // State; direction 1 or -1, about that piece's centre
export function settle(state, index)                  // {state, joined}; joined = neighbours' groups merged
export function raise(state, index)                   // State; its group on top
export function putDown(state, index)                 // {state, joined}; raise, settle, then lift loose pieces lying beneath the group
export function isComplete(state)                     // boolean
export function straighten(state)                     // State; a complete picture upright and centred
export const tiltOf = index => /* degrees, -7..7, fixed per piece */
```

All functions return new state and never change their input. Use a small integer generator (mulberry32), and only `+ - * /` in the cut, so every browser makes the same shapes.

The edge curve is the one approved in the mockup. With `t = .1`, `l` along the edge and `w` across it (times `sign` and 2850), and each of `a, c, d, e` in ±.04 and `b` in ±.05:

```text
(0,0)  (.2,a) (.5+b+d,-t+c) (.5-t+b,t+c)  (.5-2t+b-d,3t+c) (.5+2t+b-d,3t+c) (.5+t+b,t+c)  (.5+b+d,-t+c) (.8,e) (1,0)
```

- [ ] **Step 1: Write the failing tests** in `test/jigsaw.test.js`:
  - `the cut is fixed for a seed`: SHA-256 of `JSON.stringify(cutEdges(1041))` equals a constant. Paste in the value from the first passing run. It must never change afterwards.
  - `neighbours share one edge`: for every inner edge, the two pieces' outline points agree when placed `[3000, 0]` or `[0, 3375]` apart, one reversed. Border edges are straight.
  - `tipping out buries nothing`: for seeds 1–50, all centres are at least 3600 apart, at least 2200 from every edge and outside `LID_CORNER`; all four turns occur; every `group` is its own index; two seeds differ.
  - `a true neighbour within reach joins`: piece 1 at `[3000 + 599, 0]` from piece 0, both at turn 0, gives `joined === 1` and an exact offset of `[3000, 0]`. At 601 it gives 0 and does not move. Repeat at turns 1, 2 and 3 with the offset rotated `(x, y) → (-y, x)`.
  - `only true neighbours at the same turn join`: pieces 0 and 2 at `[3000, 0]` do not; pieces 0 and 1 with different turns do not.
  - `one drop closes several gaps`: dropping piece 21 among placed 1, 20, 22 and 41 gives `joined === 4` and one group of five.
  - `a group stays on the table` (Review Focus 3): a full 20-piece row turned at the table's corner keeps every cell inside `TABLE`. So does the complete picture after `turn`.
  - `a picture finished sideways is complete` (Review Focus 3): build all 200 at turn 1. `isComplete` is true, and `straighten` returns turn 0, centred.
  - `loose pieces are never lost under a group`: a loose piece whose centre is inside a dropped group's cells comes after that group in `order`.
  - `every start can be solved`: for seeds 1–5, move and turn each piece to its neighbour in index order; finishes with `isComplete`.
  - `inputs are not changed`: deep-freeze a state, run every function.
- [ ] **Step 2:** Run `node --test test/jigsaw.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `shared/jigsaw.js`. In `settle`, join the nearest matching neighbour first and move the held group to it. Then repeat, moving any further group within `SNAP` to the enlarged one. Keep the result on the table last.
- [ ] **Step 4:** Paste the cut hash, add both files to `check`, and run `node --test test/jigsaw.test.js && npm run check`. Expected: PASS.
- [ ] **Step 5:** Commit `Add the rules of a 200-piece jigsaw`.

---

### Task 2: Remembering each puzzle

**Files:** Modify `shared/jigsaw.js`, `public/field-notes.js` (the `storageMessage` text), `package.json`. Create `public/space/jigsaw/memory.js`. Test `test/jigsaw-memory.test.js`, `test/field-notes.test.js`.

**Interfaces — Consumes:** Task 1's state. **Produces:**

```js
// shared/jigsaw.js. Record: {version: 1, cut: 1, id, rev, order, pieces: [x, y, turn, group][], view: {x, y, scale} | null, done: epochMs | null}
export function pack(id, state, {rev, view, done})    // Record
export function unpack(value, id)                     // {state, rev, view, done} | null
// public/space/jigsaw/memory.js
export const JIGSAW_KEY = 'a-view:jigsaw:lakeside-cottage';   // {version: 1, open: id | null}; each puzzle at `${JIGSAW_KEY}:${id}`
export class JigsawMemory {
  constructor({storage, ids, clock = Date.now})
  load(id)                // {state, rev, view, done} | null
  save(id, {state, view, done})   // 'saved' | 'newer' | 'unavailable'
  get open() / set open(id)
  finished()              // ids whose record has `done`, in puzzle order
  get available()         // false after storage throws
}
```

- [ ] **Step 1: Write the failing tests**, using the injected `store()` helper pattern in `test/place-memory.test.js`:
  - `a half-made puzzle comes back exactly`: save after several joins, load in a new instance, `deepEqual` state, view and done. The stored text is under 8 KB.
  - `a damaged record is refused`: `unpack` returns null for 199 pieces, a repeated `order` entry, a turn of 4, a non-integer, a centre off the table, a wrong `id`, `cut` or `version`, a group naming the wrong smallest index, a group whose pieces don't adjoin, and a group with an offset wrong by 1.
  - `an unreadable record is set aside`: after `load` meets broken text, that text is at `${key}:unreadable`, and `load` returns null.
  - `a newer tab wins`: two instances load rev 3; one saves; the other's `save` returns `'newer'` and leaves storage unchanged; its next `load` returns the newer state and it can then save.
  - `finished puzzles stay on the wall`: with `done` set, saving a fresh tip-out that passes `done` through keeps the id in `finished()`.
  - `storage that fails partway is survived` (Review Focus 2): `setItem` throws on the third call; `save` returns `'unavailable'` from then on without calling storage again, and `available` is false.
  - In `field-notes.test.js`: the storage message includes "Puzzles are kept separately." when memory is available, and forgetting a visit leaves both jigsaw keys in place.
- [ ] **Step 2:** Run both files. Expected: FAIL.
- [ ] **Step 3:** Implement. `save` reads the stored revision first and writes `rev + 1`.
- [ ] **Step 4:** Run `node --test test/jigsaw*.test.js test/field-notes.test.js && npm run check`. Expected: PASS.
- [ ] **Step 5:** Commit `Remember each jigsaw in the visitor's browser`.

---

### Task 3: Puzzle data and the cottage picture

**Files:** Create `shared/lakeside-puzzles.js`, `scripts/prepare-puzzle-assets.mjs`, `public/assets/lakeside-puzzles-v1/cottage.webp`, `cottage-small.webp`, `export.json`. Test `test/puzzles.test.js`. Modify `package.json`, `ARTWORK.md`.

**Interfaces — Produces:**

```js
export const PUZZLES = Object.freeze([
  {id: 'cottage',    title: 'The Lakeside Cottage', seed: 1041, ready: true,  wall: [14.72, 15.62]},
  {id: 'sealed-sea', title: 'The Sealed Sea',       seed: 2087, ready: false, wall: [15.72, 16.62]},
  {id: 'lanterns',   title: 'Lanterns on the Lake', seed: 3119, ready: false, wall: [16.72, 17.62]},
]);
export const available = () => PUZZLES.filter(p => p.ready);
export const pictureUrl = (id, small = false)   // '/assets/lakeside-puzzles-v1/<id>[-small].webp?v=1'
export const FULL = [1672, 941], SMALL = [836, 470];
export const DESK_AREA = {centre: [13.78, .45], size: [1.2, .66], top: .75};   // a, d; metres
export const DESK_REACH = 1.2;                                                // metres from the chair side of the desk
export const FRAME_CENTRE = 1.55;
```

- [ ] **Step 1: Write the failing test** `test/puzzles.test.js`: ids and seeds are unique; every `ready` puzzle has both files, `export.json` lists their sizes as `FULL` and `SMALL`, and they are at most 700 KB and 160 KB; the wall spans don't overlap and lie within the study (`a` 14.5–18).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Write the export script: `node scripts/prepare-puzzle-assets.mjs [--only id]`, encoding in headless Chromium as `prepare-interior-assets.mjs` does. Sources are `public/assets/lakeside-day.png` and, later, `artwork/lakeside-puzzles-v1/<id>.png`. It refuses a source under 1672 × 941 or more than 1% off 16:9, and `--grid` writes an overlay of the 20 × 10 cut to `docs/puzzle-validation/<id>-grid.jpg`.
- [ ] **Step 4:** Export the cottage, look at the grid overlay, and record the export in `ARTWORK.md`. Run the test. Expected: PASS.
- [ ] **Step 5:** Commit `Add the puzzle list and the cottage picture`.

---

### Task 4: The flat table

**Files:** Create `public/space/jigsaw/table-view.js`, `table-draw.js`, `table-input.js`, `index.js`, `public/dev/jigsaw-study.html`, `public/dev/jigsaw-study.js`. Modify `public/index.html`, `public/style.css`, `package.json`. Test `test/jigsaw-table.test.js`.

**Interfaces — Consumes:** Tasks 1–3. **Produces:**

```js
// table-view.js. View = {x, y, scale}: table point at the screen's centre, and CSS px per mm. Screen = {width, height}.
export const NATURAL = 1672 / 600, PHONE_PIECE = 44;
export function fitScale(screen); export function maxScale(screen);  // max(NATURAL, fitScale)
export function firstView(screen); export function clampView(view, screen);
export function zoomAt(view, screen, point, factor); export function panBy(view, screen, dx, dy);
export function toTable(view, screen, point); export function toScreen(view, screen, point);
// table-draw.js
export function makeSprites(image, cut)             // reused across frames; joined neighbours get the softer seam
export function drawTable(ctx, {state, sprites, view, screen, held, light, wood})
export function drawPieces(ctx, {state, sprites, width, height})   // transparent background, for the desk picture
// table-input.js. Calls back: pick(index), dragTo(index, dx, dy), drop(index), turn(index, direction), pan(dx, dy), zoom(point, factor)
export class TableInput { constructor(canvas, {hit, on}); cancel(); dispose() }
// index.js
export class JigsawTable {
  constructor({root, memory, puzzles, loadImage, cue = () => {}, onLeave, onHang, reducedMotion})
  open(id); render(light); close(); dispose()
  get state(); get view(); get puzzle()
}
```

`#puzzle-table` is a hidden `<section>` in `index.html` holding a canvas and the buttons. The dev page mounts `JigsawTable` alone, so the table can be built and judged before the room is touched.

- [ ] **Step 1: Write the failing tests** in `test/jigsaw-table.test.js`, with a stub canvas target:
  - `the first view fits the table, unless pieces would be tiny`: at 1440 × 840 scale is `fitScale`; at 390 × 844 and 844 × 390 a piece is 44 px wide. The threshold is 28 px.
  - `zoom keeps the point under the cursor`: `toTable` of that point is unchanged within 1 unit unless clamped. Scale stays within `fitScale` and `maxScale`, including at 3840 × 2160.
  - `any table edge can reach the middle of the screen`, so nothing stays under the lid.
  - `six pixels makes a drag`: 5 px and release picks; 6 px drags.
  - `a wobbling double-click turns once` (Review Focus 4): two presses within 350 ms, each moving 3 px, call `turn` once and never `dragTo`, on a loose piece and on a group.
  - `a second finger puts the piece down and pinches`; `pointercancel` drops the piece where it is.
  - `resizing mid-drag keeps the piece` (Review Focus 1): change the screen between two moves; the held index is unchanged and its table position equals `toTable` of the pointer minus the grab offset.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement `table-view.js` and `table-input.js`. Turning works by double-click, double-tap, right-click while holding, and a **Turn** button beside the last-touched piece on touch screens. Run the tests. Expected: PASS.
- [ ] **Step 4:** Implement drawing. Render each piece once into an offscreen canvas and blit it with its turn and tilt. Hit-test against the outline, topmost first. While dragging, scroll when the pointer is within 40 px of the edge. A lifted piece rises 3 px with a wider shadow. Match the approved mockup `2026-12-21-library-jigsaw-table.jpg`.
- [ ] **Step 5:** Wire `JigsawTable.open` to load the picture, restore or tip out, and save on every drop and turn, on `pagehide` and on `visibilitychange`. On `'newer'`, adopt the stored state once nothing is held. On `'unavailable'`, show "This browser isn't keeping your puzzle." once.
- [ ] **Step 6:** Open `/dev/jigsaw-study.html` at 1440 × 900 and 390 × 844. Drag, turn, join, zoom, reload. Every piece is where it was. No console errors.
- [ ] **Step 7:** Run `npm test && npm run check`. Commit `Add the flat jigsaw table`.

---

### Task 5: Boxes and the lid

**Files:** Modify `public/space/jigsaw/index.js`, `public/index.html`, `public/style.css`, the dev page. Test `test/jigsaw-boxes.test.js`.

**Interfaces — Produces:** `JigsawTable.showBoxes()`, `.pickUp(id)`, `.lookAtLid()`, `.startAgain(id)`, `.back()` (closes the topmost thing; returns false when there is nothing to close), and `boxState(record) → 'closed' | 'started' | 'finished'`, exported from `index.js`.

- [ ] **Step 1: Write the failing tests**: `boxState` for no record, a half-made one, a complete one, and one restarted after finishing (`'started'`, though its frame remains); `back()` closes confirmation, then lid, then held piece, then returns false; switching A → B → A leaves A's state, stacking and view `deepEqual`; `startAgain` on an unfinished puzzle does nothing until confirmed, uses a new seed and keeps `done`; a picture that fails leaves the box closed and reports "This box won't open just now.", and a second attempt can succeed.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement to match `2026-12-21-library-jigsaw-boxes.jpg`. Draw only `available()` boxes, and check the layout with one, two and three.
- [ ] **Step 4:** The lid rests at the top right of the screen, and enlarges when selected. At 600 px wide or less only the button shows. All buttons are at least 44 px. A missing small picture leaves the title on plain card.
- [ ] **Step 5:** Run `npm test && npm run check`, repeat the dev page walk, and commit `Choose, switch and restart puzzle boxes`.

---

### Task 6: Sitting at the desk

**Files:** Create `public/space/jigsaw/seat.js`. Modify `shared/furniture.js` (`desk` to `[1.8, .7]`), `shared/lakeside-interior.js` (remove `book-desk-1`, `book-desk-2`, `cup-desk`), `public/space/interior/furniture.js` (lamp offset on a desk to `[-.76, .16, 0]`), `public/space/space-view.js`, `public/app.js`, `public/index.html`, `public/style.css`. Test `test/jigsaw-seat.test.js`, and update `test/furniture.test.js:142`, `test/interior.test.js:443`, `test/interior-furniture.test.js`.

**Interfaces — Produces:**

```js
// seat.js
export function seatPose()                         // {eye: [a, d, z], yaw, pitch, fov}
export function leanPose(aspect)                   // straight down; eye 1.5 m above the desk top, fov widened to contain DESK_AREA
export const PHASES = {sitting: 900, resting: 1000, leaning: 800, blending: 350};
export class Seat { constructor({reducedMotion}); start(from, now); leave(now); skip(now); frame(now, aspect) }  // → {phase, pose, blend: 0..1}
// SpaceView
get canSit(); get sitting()                        // null | 'arriving' | 'table' | 'leaving'
sit(); stand(); jigsawFailure(error); jigsawFailed; jigsawTable
```

- [ ] **Step 1: Write the failing tests**: the blueprint with the 1.8 m desk passes `validInterior`; `leanPose` contains the four corners of `DESK_AREA` at aspects 16/9, 4/3 and 390/844, with its eye below 2.7 m; phases run in order and `skip` lands on the table; reduced motion yields one cross-fade of at most 350 ms; `leave` ends at the starting pose exactly.
  In `test/space-view.test.js`: `canSit` is true within `DESK_REACH` in the study and false in the yard, hall and nook, when bare, with the desk skipped, and with `?puzzle=0`; walking pose and place record are unchanged by sitting; `captureKind` is null while sitting; **stepping back during loading** (Review Focus 5) returns to standing, and the late import or picture opens nothing.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement the room changes and update the three older tests to the new desk.
- [ ] **Step 4:** Implement the seat after `observe`/`stepBack`: a request token guards late loads, `step()` ignores walking while seated, and any failure calls `jigsawFailure`, which saves, stands the visitor up, hides the button for the visit and shows "The puzzle is unavailable." A lost WebGL context while seated saves and closes the table before the painting takes over. Skip drawing the room only while `phase === 'table'`. Keep sky, clock, light dials and sound running.
- [ ] **Step 5:** Wire **Sit at the desk** beside `#scope-button`. Add body class `puzzling` with its own rules: sound, pause and fullscreen stay at every size, the rest of the page controls hide. Escape calls `back()` first, then `stand()`. Focus returns to the button.
- [ ] **Step 6:** In a browser, sit, let it lean, step back; repeat on 390 × 844 and with reduced motion. The flat table lines up with the desk at the blend. Run `node scripts/check-space-browser.mjs`; budgets still pass.
- [ ] **Step 7:** Commit `Sit at the study desk and lean over the table`.

---

### Task 7: The desk, the wall and the last piece

**Files:** Create `public/space/jigsaw/desk.js`. Modify `public/space/interior/index.js`, `shared/furniture.js` (add `'picture-wide': wallHung(.55)`), `public/space/space-view.js`, `public/space/jigsaw/index.js`. Test `test/jigsaw-desk.test.js`.

**Interfaces — Produces:**

```js
// interior/index.js: a visitor's own objects in one room, following its light, culling and fallBack()
inside.attach(name, roomId, build)      // build({THREE, kit, face, lit, material}) → Object3D; returns a remove function
// desk.js
export function createDesk(inside, {puzzles})
//   .setTable(sprites, state | null)   .setBoxes({id: boxState})   .setFrames(ids)   .setSmall(id, image)   .dispose()
```

One 2048 × 2048 canvas texture holds the desk picture (2048 × 1126) and the three small pictures. Alpha-test the desk picture at .5 so it needs no sorting. This keeps the study at two extra draw calls, inside the limit of four.

- [ ] **Step 1: Write the failing tests**: with `picture-wide` entries at all three `wall` spans, `line` 0, `z` 1.55, a copy of the blueprint passes `validInterior`; `createDesk` adds at most four meshes; only finished ids draw a frame and an empty wall draws nothing; the group follows the study's visibility and survives `fallBack()`; `dispose` frees its texture and geometry.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. Boxes stand at the end away from the lamp (`a` about 13.02), 24 cm wide, with titles on plain card until pictures arrive.
- [ ] **Step 4:** Loading: a new visitor requests nothing until they step into the study. A returning visitor's own desk and frames load after the cabin is built, at low priority. Draw the desk picture with `drawPieces` and sprites made from the **small** picture, on standing up and when the room is built, not every frame.
- [ ] **Step 5:** The last piece: when `isComplete`, set `done`, soften the seams, ease to `straighten`, wait 1.2 s, and show only **Hang it on the wall**. It and **Step back** do the same thing: return to the chair, turn to that frame for 1.6 s, then stand. A reload between finishing and hanging shows the frame and a clear desk.
- [ ] **Step 6:** Check the frames against the armchair, side table and lamp by day and by lamplight, and with one, two and three hung. Look also from the hall doorway.
- [ ] **Step 7:** Run `npm test && npm run check` and commit `Leave puzzles on the desk and hang finished ones`.

---

### Task 8: Light and sound at the table

**Files:** Create `public/space/jigsaw/table-light.js`. Modify `public/space/space-view.js`, `table-draw.js`, `public/sound.js`, `public/app.js`. Test `test/jigsaw-light.test.js`, `test/sound.test.js`.

**Interfaces — Produces:** `tableLight(dials, roomIndex) → {tint: [r, g, b], wash: 0..1}` and `Ambience.puzzleCue(name)` with names `join`, `rest`, `tip`, `finish`.

- [ ] **Step 1: Write the failing tests**: across every hour, each weather and lamp on or off, `tint` luminance stays between .72 and 1; night with the lamp lit is warmer than noon; `puzzleCue` is silent when sound is off, the page is hidden or the name is unknown; it plays in the cottage without the ship flag; `join` varies its pitch by at most 4% and repeats within 60 ms play once.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. Ease the tint over about two seconds. Pause holds the light while pieces still move. Rain, water and birds keep their present levels.
- [ ] **Step 4:** Compare the flat table with the desk at the blend by day, dusk, night and rain. Adjust until the change isn't noticeable. Listen to each cue.
- [ ] **Step 5:** Run `npm test && npm run check` and commit `Light and sound the puzzle table from the room`.

---

### Task 9: Keyboard, descriptions and reduced motion

**Files:** Modify `public/space/jigsaw/table-input.js`, `index.js`, `public/scene-description.js`, `public/app.js`. Test `test/jigsaw-table.test.js`, and the `sceneText` cases in `test/interior-furniture.test.js`.

**Interfaces — Produces:** `nearestPiece(state, from, direction) → index` and `describePiece(state, index) → string` in `index.js`; `puzzle: {boxes, unfinished: title | null, hung: title[], atTable}` among the options of `sceneText`.

- [ ] **Step 1: Write the failing tests**: arrows reach every loose piece and group from any start; Space or Enter lifts and puts down; arrows move 500 units, with Shift 3000; R and Shift+R turn; `+`, `-` and `0` change the view; the view follows the chosen piece; a piece reads like "Edge piece, loose, upper left." and never gives its number or true place; the room text mentions boxes, an unfinished puzzle and hung pictures only when drawn, and drops them on failure.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. Announce *Joined* once per join. Give the canvas a visible focus ring and the chosen piece an outline.
- [ ] **Step 4:** Join two pieces, change box, look at the lid and leave, using only the keyboard. Repeat with a screen reader and with reduced motion.
- [ ] **Step 5:** Run `npm test && npm run check` and commit `Make the puzzle table work by keyboard and describe it`.

---

### Task 10: The two new paintings

**Depends on:** Task 3 for the export. The painting itself can start at once. **The owner makes and approves the pictures.**

**Files:** Create `artwork/lakeside-puzzles-v1/sealed-sea.png`, `lanterns.png` and their exports. Modify `shared/lakeside-puzzles.js` (`ready: true`), `ARTWORK.md`.

- [ ] **Step 1:** Generate *The Sealed Sea* with the spec's prompt, supplying storyboard frame 02 (upper right of plate 1 in `docs/storyboards/celestial.html`).
- [ ] **Step 2:** Generate *Lanterns on the Lake* with the spec's prompt, supplying `public/assets/lakeside-night.png` for style.
- [ ] **Step 3:** Run `node scripts/prepare-puzzle-assets.mjs --only sealed-sea,lanterns --grid`. Reject a picture with more than about 20 interchangeable pieces, or a lantern scene that is hard to read at tint .72.
- [ ] **Step 4:** Get the owner's approval of each picture. Then set `ready`, and record prompts, dates and originals in `ARTWORK.md`.
- [ ] **Step 5:** Run `node --test test/puzzles.test.js`. Expected: PASS for all three. Commit `Add The Sealed Sea and Lanterns on the Lake`.

---

### Task 11: Qualify and release

**Files:** Create `scripts/check-puzzle-browser.mjs`, `docs/puzzle-validation/README.md` and captures. Modify `.gitignore`, `README.md`, `ARTWORK.md`, `CLAUDE.md`, `DESIGN.md`, the spec's **As built**, `package.json`.

- [ ] **Step 1:** Write the browser suite on port 4190 with `PUZZLE_VALIDATION_DIR`, `SKY_PREVIEW_URL` and `BROWSER_EXECUTABLE`, like its neighbours. Cover each item under "Browser checks" in the spec, by mouse, emulated touch and keyboard.
- [ ] **Step 2:** Add a check for every row of the spec's failure table, plus `?puzzle=0`, blocked storage and two tabs.
- [ ] **Step 3:** Assert the network rules: no puzzle requests in the yard, upstairs, or for a new visitor who enters the cabin but not the study; full pictures only on opening a box.
- [ ] **Step 4:** Measure and record: at most four extra draw calls in the study and none elsewhere; dragging one piece under 8 ms and a 150-piece group under 12 ms per frame; opening a box under 600 ms after its picture arrives; phone dragging under 16 ms at four-times slowdown. Investigate a miss before changing a target.
- [ ] **Step 5:** Run `npm test`, `npm run check`, `check-space-browser.mjs`, `check-pictures-browser.mjs`, `check-telescope-browser.mjs` and `check-puzzle-browser.mjs`. All pass, or each failure is recorded with its cause.
- [ ] **Step 6:** Capture day, dusk, night and rain at laptop size and on portrait and landscape phones. Compare with the three approved mockups.
- [ ] **Step 7:** Have a person work a puzzle for half an hour on a real phone and on a laptop. Record what they say, and fix what gets in the way.
- [ ] **Step 8:** Update the documents, add **As built** with measured numbers and known limits, and commit `Qualify and release the library jigsaws`.
