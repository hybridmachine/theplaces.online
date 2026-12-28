# Mementos and the Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private map that fills in as a visitor explores, and twelve ordinary objects they can carry anywhere and use to go back to where each was found.

**Architecture:** Pure rules and authored data live in `shared/`. Two small lazy layers sit beside `SpaceView`: an explorer that records where someone has stood, and a memento visit that draws, offers and moves the objects. All travel goes through the existing door passage. Each place keeps its own lighting and lights a shared model at the spot where it lies.

**Tech Stack:** Strict TypeScript, vendored three.js 0.170, `localStorage`, `node:test`, Playwright for browser checks.

**Spec:** [Mementos and the map](../specs/2026-12-27-mementos-and-map-design.md). Read it with this plan. The spec wins on behaviour.

**Sparks, not tags.** On 2026-12-27 the owner replaced the paper tags with [a soft light and drifting motes](../specs/2026-12-27-mementos-and-map-design.md#finding-one), so wherever Tasks 9 and 12–16 or the design notes below speak of a tag, `tags.ts`, `tagAtlas`, `paper` or `side`, read `sparks.ts` and its one shared material.

**Two releases.** Tasks 1–5 are the map and end ready to release. Tasks 6–16 are the objects, off unless `?mementos=1` until Task 16.

## Global Constraints

- Node.js 24 or newer. No new packages. Relative `.ts` imports, no enums, no unchecked casts. New modules stay under 500 lines.
- `shared/` imports nothing from `public/`, `src/`, `node:` or `three`.
- The server stays GET/HEAD only and learns nothing of this. No inline `style` attributes in markup.
- "Memento" is a code name. Visitors never see it, nor "keepsake".
- Never show a count, percentage, checklist, badge or any sign of what is left to find.
- Nobody travels without pressing **Go to …**. Walking past, tapping and the map never travel.
- An object is never lost or duplicated. When in doubt it goes to the bag.
- Nothing is requested before the first view is up. `space-view.ts` and `app.ts` reach every new module except types through `import()`.
- Every optional part fails whole and leaves the view beneath working. Saved records are not touched by a failure.
- Exact copy: **Map**, **Bag**, **Pick up the {object}**, **Go to {place}**, **Cancel**, **Set it down here**, **Put it back**, **Start the map again**, "The {object} is in your bag.", "Your bag is empty.", "There's no room to set anything down here.", "Find level ground first.", "The way there is closed just now.", "The map won't open just now.", "Clear your map and put everything back where you found it?", "Clear your map?"
- Use a throwaway database for every server: `A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start`.
- Work in a worktree on a new branch from `main`. The main checkout holds other people's uncommitted files. Bring only this plan, the spec and the three `mementos` pictures.
- The captain's chess set is planned separately and also changes the Celestial and `SpaceView`. If it lands first, treat its open board like a ship close-up station: no memento, Bag or Map buttons.

## Review Focus

1. **Someone presses Go, then walks through a door, sits down or boards the ship while the far place is loading.** The journey is dropped and they stay where they walked. Pinned in Task 8.
2. **Someone picks up an object in one tab that another tab has just moved.** The second tab shows the newer state and does nothing else. Pinned in Task 6.
3. **The furniture under a saved object moves in a later release.** The object is in the bag on the next visit, with no message. Pinned in Task 7.
4. **A phone is rotated, or the page is hidden, during the fade.** The visitor arrives once, at the right place, and the view is not left dark. Pinned in Task 8.
5. **An object is set down in front of the ship in a bottle, a door or a stair.** Boarding, the door and tap-to-walk still work. Pinned in Tasks 7 and 12.

## Decisions made in this plan

- A spot has the same shape as a standing pose without pitch, so the walking rules check both.
- Explored areas are saved by name. A corridor is saved by its room number and corner, because the oak's corridors share the number of the room they lead to.
- Models bake to world space where they lie. That lets the cabin, oak and ship weigh light with the code they already have.
- One transparent atlas, drawn on a canvas at run time, holds the twelve tags and the contact shadow. Each object is therefore two draws and needs no download.
- Memento meshes ignore raycasts. A tap passes through to the floor, and an object can never hide the bottle or a door from a pick.
- The rope reuses `resumeShip`, the path that already returns a visitor to a saved spot aboard.

## Files

| File | Responsibility |
| --- | --- |
| `public/kept-record.ts` | One JSON record in this browser: read, set aside, never overwrite newer |
| `shared/explored.ts` | Areas, the page each belongs to, and what counts as standing in one |
| `shared/map-plan.ts` | A map page as lines, labels and gaps, from the blueprints |
| `public/space/map/explorer.ts` | Records areas as the visitor moves |
| `public/space/map/drawing.ts` | A page as SVG and as words |
| `public/map-page.ts` | The Map button and panel |
| `shared/mementos.ts` | Where each object is, and what can be done with it |
| `shared/lakeside-mementos.ts` | The twelve: words, homes and arrivals |
| `shared/resting.ts` | Where an object can lie, and what is in reach |
| `public/space/travel.ts` | Makes a place ready, then sends the visitor there |
| `public/space/mementos/models.ts`, `tags.ts` | The twelve models, and the tag and shadow atlas |
| `public/space/mementos/visit.ts` | Saving, drawing and offering the objects |
| `public/bag-page.ts` | The object buttons and the bag |
| `scripts/check-mementos-browser.ts` | Browser checks for both releases |

---

## Release 1: the map

### Task 1: A record kept in this browser

**Files:**
- Create: `public/kept-record.ts`
- Test: `test/kept-record.test.ts`

**Interfaces:**
- Consumes: `BrowserStorage` from `public/visit-memory.ts`
- Produces:

```ts
export class KeptRecord<T> {
  constructor(options: {storage?: BrowserStorage | null; key: string; version: number;
    read: (value: unknown) => T | null; write: (value: T) => object});
  readonly available: boolean;          // false once storage has refused
  load(): {state: 'empty' | 'kept' | 'damaged' | 'ahead'; value: T | null};
  save(value: T): 'saved' | 'newer' | 'unavailable';   // 'newer': stored text is not what this tab last read or wrote
}
```

`write` returns the fields without `version`, which the class adds. After `'ahead'`, `save` always answers `'unavailable'` and writes nothing.

- [ ] **Step 1: Write the failing tests**, using the `store()` helper style of `test/place-memory.test.ts`

```ts
test('a record round-trips with its version')            // save → 'saved'; a fresh KeptRecord loads {state: 'kept', value}
test('a damaged record is set aside, not deleted')       // '{oops' → state 'damaged'; `${key}:unreadable` holds '{oops'; key is gone
test('a second damaged record takes the next spare key') // `${key}:unreadable-2`
test('a later version is never touched')                 // {version: 2} with version 1 → 'ahead'; save → 'unavailable'; text unchanged
test('another tab’s write wins')                         // a and b load; a saves; b.save → 'newer'; text is a's; b.load() then b.save → 'saved'
test('storage that throws is survived')                  // getItem throws → 'empty', available false, save 'unavailable', no throw
```

- [ ] **Step 2: Run** `node --test test/kept-record.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `KeptRecord`.** Follow `JigsawMemory` for setting aside and for giving up after a failed write.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then `npm run check`: no errors.
- [ ] **Step 5: Commit** `feat: keep small private records without overwriting newer ones`

### Task 2: Which area someone is standing in

**Files:**
- Create: `shared/explored.ts`
- Test: `test/explored.test.ts`

**Interfaces:**
- Consumes: `roomAt`, `onStair` (`shared/interior.ts`), the four room lists, `oakFlights` and `isHeart` (`shared/oak-rooms.ts`, `oak-heartwood.ts`), `roomAt`, `DECKS`, `FLIGHTS` (`shared/ship-plan.ts`)
- Produces:

```ts
export type PageId = 'yard' | 'cottage-down' | 'cottage-up' | 'oak-lower' | 'oak-galleries' | 'oak-canopy' | 'oak-crown'
  | 'oak-heartwood' | 'ship-upper' | 'ship-living' | 'ship-hold';
export interface Standing {place?: string; floor?: number; surface?: string; position: readonly number[]}
export interface Area {id: string; pages: readonly PageId[]; name: string | null}   // name null for a corridor or a stair
export const PAGES: readonly {id: PageId; group: string; name: string}[];   // the spec's order, groups and names
export const AREAS: ReadonlyMap<string, Area>;
export function areaAt(at: Standing): Area | null;
export function pageAt(at: Standing): PageId;
export interface Explored {reset: number; areas: ReadonlySet<string>}
export const nothingExplored: Explored;                                     // reset 0, no areas
export function explore(e: Explored, at: Standing): Explored;               // the same object when nothing is new
export function joinExplored(a: Explored, b: Explored): Explored;           // higher reset wins; equal resets combine
export function readExplored(value: unknown): Explored | null;
export function writeExplored(e: Explored): {reset: number; areas: string[]};
```

Area ids: `yard`, `cabin:<room id>`, `cabin:stair`, `oak:<room id>`, `oak:<room id>@<west>,<south>` for a corridor, `oak:<flight letter>`, `ship:<room id>`, `ship:lookout`, `ship:<flight id>`. A connector whose id has no other rectangle, such as the High Bridge, is a room. The Great Fork's Heartwood surfaces each have an area on `oak-heartwood`. Stairs list both pages they join. The yard's oak stair and landing belong to `yard`.

- [ ] **Step 1: Write the failing tests**

```ts
test('a room is itself, not its neighbour')      // cabin floor 0 at the low table → 'cabin:living'; floor 1 at the trunk → 'cabin:sky-room'
test('a corridor is not the room it leads to')   // {place:'treehouse', surface:'10', position:[7.2,-8]} → name null, id ≠ 'oak:10'
test('a bridge with no other room is a room')    // surface '24' → name 'High Bridge'
test('a stair is on both its pages')             // surface 'A' → ['oak-lower','oak-galleries']; onStair in the cabin → both cottage pages
test('every place someone can stand has one area') // sample each room, corridor, flight, Heartwood surface and ship deck on a .5 m grid,
                                                   // keep the valid poses, assert areaAt(p) is non-null and pageAt(p) is in area.pages
test('the study is the Cottage library')         // AREAS.get('cabin:study').name
test('an older tab cannot bring back a cleared map') // join({reset:1,∅},{reset:0,{a}}) → reset 1, empty; same reset → union
test('records reject what they cannot trust')    // null for a negative or fractional reset, a non-array, more than 300 areas; unknown ids are dropped
```

- [ ] **Step 2: Run** `node --test test/explored.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `shared/explored.ts`.** Build `AREAS` once from the blueprints. Names come from `room.name`, `oakNames` and the ship's `DESTINATIONS`, except the study.
- [ ] **Step 4: Run** the test and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 5: Commit** `feat: name every area a visitor can stand in`

### Task 3: A page as a drawing

**Files:**
- Create: `shared/map-plan.ts`
- Test: `test/map-plan.test.ts`

**Interfaces:**
- Consumes: Task 2, plus `LAKESIDE_SPACE`, `LAKESIDE_INTERIOR`, the oak lists, `spiralPoint`, `halfWidth`, `OPENINGS`
- Produces:

```ts
export type Point = readonly [number, number];            // plan metres, y up the page
export interface MapPlan {
  page: PageId; bounds: readonly [number, number, number, number];   // west, south, east, north. Fixed for a page, whatever is explored
  areas: {id: string; outline: Point[]; name: string | null; label: Point | null; stair: boolean}[];
  walls: Point[][];                                       // open lines, broken at every doorway
  ground: {kind: 'shore' | 'path' | 'cottage' | 'oak' | 'bed'; line: Point[]; closed: boolean}[];   // yard only
}
export function mapPlan(page: PageId, explored: Explored): MapPlan;
export function pagesReached(explored: Explored, at: Standing): PageId[];     // 'yard' always, in PAGES order
export function onPage(page: PageId, at: Standing): Point | null;             // where a marker goes
```

`bounds` covers the whole page from the start so that the drawing doesn't jump as it fills. That empty margin is allowed. No outline, name or wall of an unexplored area may appear. The upper deck page sets the lookout in a corner inset, and `onPage` maps into it.

- [ ] **Step 1: Write the failing tests**

```ts
test('the yard is drawn from the start')              // nothingExplored → ground has all five kinds
test('nothing unexplored is drawn or named')          // for every page and every single area: mapPlan(page,{that area}).areas ids ⊆ {that area}
test('every area is drawn once it is explored')       // for every area and each of its pages: present, outline ≥ 3 points, inside bounds
test('a doorway is a gap in the wall')                // living room alone: no wall segment crosses the middle of its opening to the hall
test('bounds do not depend on what is explored')
test('a tab appears only for a floor reached')        // {yard} → ['yard']; standing upstairs adds 'cottage-up'
test('markers land inside the area they stand in')    // for one valid pose in each area, onPage is inside that outline (±.05 m)
```

- [ ] **Step 2: Run** `node --test test/map-plan.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `shared/map-plan.ts`.** Cut walls with each blueprint's own openings: cabin `openings` spans, oak `west/east/north/south` gaps, ship `OPENINGS`.
- [ ] **Step 4: Run** the test and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 5: Commit** `feat: draw each floor from its blueprint`

### Task 4: Remembering where someone has been

**Files:**
- Create: `public/space/map/explorer.ts`
- Modify: `public/space/space-view.ts` (constructor flags near 216, `init` after `shown`, both ends of `step()`, `dispose`)
- Test: `test/explorer.test.ts`, `test/space-view.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2
- Produces:

```ts
export const EXPLORED_KEY = 'a-view:explored:lakeside-cottage';
export class Explorer {
  constructor(options: {storage?: BrowserStorage | null});
  readonly explored: Explored; readonly kept: boolean;    // kept: false when this browser isn't saving it
  note(at: Standing): void;                               // saves at once when an area is new
  clear(at: Standing): void;                              // reset + 1, then only the area stood in
  storageChanged(key: string | null): void;
}
// SpaceView
explorer: Explorer | null;                                // null until loaded, or with ?map=0
```

- [ ] **Step 1: Write the failing tests**

```ts
test('a new area is saved at once, and an old one is not saved again')   // count setItem calls: 1 after ten notes in one room
test('two tabs combine what they have seen')              // a notes X, b notes Y → stored has both, b.explored has both
test('a map cleared in one tab stays cleared in the other')
test('a map from a later version is left alone, and this visit still has one')  // kept false, explored grows, text unchanged
// space-view.test.ts
test('walking, arriving and being aboard are all noted, a crossing is not')   // stub explorer; no note while passage.busy
test('the explorer is loaded only after the first view')  // init() resolves with explorer null; then set
test('?map=0 never loads it')
```

- [ ] **Step 2: Run** `node --test test/explorer.test.ts test/space-view.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement `Explorer`** on `KeptRecord`. On `'newer'`, load, `joinExplored`, save once more.
- [ ] **Step 4: Wire it into `SpaceView`.** Load it with `import()` once `shown` is true. A failed import warns once and leaves `explorer` null. Call `note(this.state)` at the end of `step()` and in the aboard branch.
- [ ] **Step 5: Run** both files and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 6: Commit** `feat: remember the rooms a visitor has stood in`

### Task 5: The map panel, ready to release

**Files:**
- Create: `public/space/map/drawing.ts`, `public/map-page.ts`, `scripts/check-mementos-browser.ts`
- Modify: `public/index.html` (topbar beside `#notes-button`; a `dialog.panel` after `#notes-dialog`), `public/style.css`, `public/app.ts` (`showSpace`, `frame`, `usePainting`, the `storage` listener), `public/field-notes.ts:251`, `README.md`, `CLAUDE.md`, `.gitignore`
- Test: `test/map-drawing.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4
- Produces:

```ts
// drawing.ts
export interface Marker {at: Point; kind: 'you' | 'left'; yaw?: number; id?: string; label: string}
export function pageSvg(plan: MapPlan, markers: readonly Marker[]): string;      // one <svg>, presentation attributes only
export function pageWords(plan: MapPlan, markers: readonly Marker[]): string;    // "Explored here: Great Fork, Workshop. You are in the Workshop."
// map-page.ts
export interface MapSource {explorer: Explorer; at: Standing & {yaw: number}; left(): {id: string; name: string; leadsTo: string; at: Standing}[] | null;
  bag(): {name: string; leadsTo: string}[] | null; restart(): void}               // null lists: no objects in this visit
export class MapPage { constructor(options: {root?: Document; source: () => MapSource | null; open: (id: string) => void});
  sync(shown: boolean): void; show(): Promise<void>; }
```

- [ ] **Step 1: Write the failing tests** in `test/map-drawing.test.ts`

```ts
test('a page has no inline styles or scripts')        // no /\sstyle=|<script|on\w+=/ in pageSvg
test('names are escaped')                             // a label with & and < comes out as entities
test('the words name what is explored and nothing else')
test('the visitor’s marker points the way they face') // yaw π/2 → rotate(90
```

- [ ] **Step 2: Run** `node --test test/map-drawing.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `drawing.ts`,** matching `2026-12-27-mementos-map.jpg`: ink lines on the panel's paper, a light wash in explored areas, red for the visitor, gold for objects. Give no stroke below 1 CSS px at 340 px wide.
- [ ] **Step 4: Implement the panel.** `#map-button` sits beside Field notes and is hidden in the painting. The panel opens on the visitor's page. Use `role="tablist"` with arrow keys and 44 px targets, tabs grouped as in `PAGES`. `pageWords` is the picture's text alternative. The two object lists and gold dots are drawn only when `left()` is not null. **Start the map again** asks once, inside the panel, with "Clear your map?".
- [ ] **Step 5: Wire up `app.ts`.** Load `map-page.ts` and `drawing.ts` on the first press. If that fails, toast "The map won't open just now." and try again on the next press. Hide the button whenever `captureKind` would be null, and during the ship's close-ups. Forward `storage` events.
- [ ] **Step 6: Say what is kept.** The Field notes storage line ends "Puzzles and your map are kept separately." When `kept` is false the panel says "This browser isn't keeping your map. It lasts for this visit."
- [ ] **Step 7: Write the browser checks** behind `--map`, with `MEMENTOS_VALIDATION_DIR` and port 4190 like the puzzle suite. Seed records with `localStorage`. Check: first visit shows only the yard; walking into the hall adds a tab and one room; reload keeps it; every page early and full at 1280×800, 390×844 and 844×390 with no overlapping labels and no sideways scroll; keyboard only; blocked storage; `?map=0`; `?space=0`; opening within 200 ms after the first load; at most 30 KB compressed for the map's own files; none of them requested before the first view.
- [ ] **Step 8: Run** `npm test`, `npm run check` and `node scripts/check-mementos-browser.ts --map`. Expected: all pass. Look at every capture.
- [ ] **Step 9: Document it** in `README.md` and `CLAUDE.md`, and add the map to the spec's new **As built** section with the measured numbers. Keep six captures, each with its own `!` line in `.gitignore`.
- [ ] **Step 10: Commit** `feat: a private map that fills in as you explore`

**Release point.** The map can go out here.

---

## Release 2: the objects

### Task 6: The twelve, and where each one is

**Files:**
- Create: `shared/mementos.ts`, `shared/lakeside-mementos.ts`
- Test: `test/mementos.test.ts`

**Interfaces:**
- Consumes: `KeptRecord` in tests
- Produces:

```ts
// mementos.ts
export type MementoId = 'brush' | 'stone' | 'seeds' | 'candlestick' | 'glasses' | 'compass' | 'bell' | 'feather' | 'boat' | 'lantern' | 'acorn' | 'rope';
export interface Spot {place: 'yard' | 'cabin' | 'treehouse' | 'ship'; floor?: number; surface?: string; position: readonly [number, number]; yaw: number}
export type Where = 'home' | 'bag' | Spot;
export interface Belongings {found: readonly MementoId[]; where: Readonly<Record<MementoId, Where>>}
export const untouched: Belongings;
export function pickUp(b: Belongings, id: MementoId): Belongings;                 // marks it found
export function setDown(b: Belongings, id: MementoId, spot: Spot): Belongings;    // only from the bag, otherwise b unchanged
export function putBack(b: Belongings, id: MementoId): Belongings;                // only from the bag
export function leads(b: Belongings, id: MementoId): boolean;                     // true only when it lies away from home
export function readBelongings(value: unknown): Belongings | null;
export function writeBelongings(b: Belongings): object;                           // only found ids and those away from home
// lakeside-mementos.ts
export interface Memento {id: MementoId; name: string; tag: string; goTo: string; at: string;
  home: Spot & {on?: string; height?: number}; below?: Spot; stand?: Spot; arrive: Spot & {pitch: number}}
export const MEMENTOS: readonly Memento[];
```

`name` fits "Pick up the …", `goTo` fits "Go to …" and `at` is the arrival announcement. `on` names the furniture it lies on, `height` its top above that floor, `below` where it lies if that piece is missing, and `stand` a pose from which it can be reached.

| Id | `name` | `tag` | `goTo` | `at` | `home` | `arrive`, facing |
| --- | --- | --- | --- | --- | --- | --- |
| `brush` | paintbrush | The painting's view | the painting's view | At the painting's view | yard [0.9, 0.8] | `LAKESIDE_SPACE.arrival` |
| `stone` | lake stone | The water's edge | the water's edge | At the water's edge | yard [3, −7] | yard [2.6, −5.9], the lake |
| `seeds` | seed packet | The kitchen garden | the kitchen garden | In the kitchen garden | yard, on the soil of the corn bed, in the corner nearest the path | 1.2 m out from it, the beds |
| `candlestick` | brass candlestick | The hearth | the hearth | By the hearth | cabin 0, on `low-table` | cabin 0 [3.47, 4], the fire |
| `glasses` | reading glasses | The cottage library | the cottage library | In the cottage library | cabin 0, on `study-cabinet`, clear of its three plants | cabin 0 [14.4, 4.79], the bookshelves |
| `compass` | pocket compass | The Sky Room | the Sky Room | In the Sky Room | cabin 1, on `sky-trunk`, clear of its rope | cabin 1 [6.11, 10.55], the telescope |
| `bell` | handbell | The Great Fork | the Great Fork | In the Great Fork | oak `02`, on `table` | oak `02` [4.12, −2.6], the lake windows |
| `feather` | fallen feather | The Nest Hide | the Nest Hide | In the Nest Hide | oak `08` [17, −5.5] | oak `08` [17.5, −4.5], the viewing slot |
| `boat` | toy boat | The Water Porch | the Water Porch | On the Water Porch | oak `11` [3.5, −18] | oak `11` [4, −17], the water |
| `lantern` | copper lantern | The roots | the foot of the Heartwood | At the foot of the Heartwood | oak `31` [1, −4] | oak `31` [0, −3.2], the carved door |
| `acorn` | carved acorn | The Crown | the Crown | On the Crown | oak `28` [−13.4, −0.6] | oak `28` [−12.5, −1.5], the widest view |
| `rope` | knotted rope | The Celestial | the Celestial | Aboard the Celestial | ship `lookout` [16.3, 0.4] | ship `lookout` [15.72, 0], yaw 2.74, pitch −0.29 |

Most positions were tried against the walking rules while planning. Task 7's test settles them all. Move one rather than weaken the test.

- [ ] **Step 1: Write the failing tests**

```ts
test('there are twelve, each with every word filled in and a tag of at most 20 letters')
test('an object is in one place through any run of actions')  // 2,000 seeded random actions; each id has one Where, found never shrinks
test('an object at home or in the bag leads nowhere')
test('setting down something not in the bag changes nothing')
test('put back, it is at home and still found')
test('belongings round-trip under 2 KB with all twelve set down')
test('records reject unknown ids, bad places and non-finite numbers')     // null, so KeptRecord sets it aside
test('a second tab takes up the newer state and does nothing of its own') // two KeptRecords: b.save → 'newer', b.load() is a's
```

- [ ] **Step 2: Run** `node --test test/mementos.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement both modules.** Freeze the data.
- [ ] **Step 4: Run** the test and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 5: Commit** `feat: twelve objects and the rules for carrying them`

### Task 7: Where an object can lie, and what is in reach

**Files:**
- Create: `shared/resting.ts`
- Test: `test/resting.test.ts`

**Interfaces:**
- Consumes: Task 6, `oakValid`, `oakHeight`, `floorArea`, `onStair`, `indoorHeight`, `oakSurface`, `validOakPose`, `oakEye`, `validShipPose`, `shipGroundHeight`
- Produces:

```ts
export const REST = Object.freeze({radius: .12, ahead: .7, apart: .25, doorway: .35, reach: 1.6, view: Math.PI / 3});
export type Facing = Pose & {floor?: number; surface?: string};
export function canRest(spot: Spot): boolean;                       // level floor, clear of walls, furniture, doorways and door swings
export function restHeight(spot: Spot): number;                     // world height of the floor there
export function restTilt(spot: Spot): readonly [number, number, number];   // unit normal in plan axes; [0,0,1] except in the yard and on the High Bridge
export function restingPlace(at: Facing, others: readonly Spot[]): Spot | 'stair' | 'full';
export function nearHome(at: Facing, id: MementoId): boolean;     // same floor, within REST.reach
export function inReach(at: Facing, lying: readonly {id: MementoId; spot: Spot}[]): MementoId | null;
export function settle(b: Belongings): Belongings;                  // any spot that fails canRest goes to the bag
```

`restingPlace` tries, in order: ahead at .7, .5 and .35 m; ±35° then ±70° at .6 m; ±90° at .4 m. It takes the first where `canRest` holds, others are `REST.apart` away and nothing solid lies on the straight line from the visitor. `'stair'` when the visitor is on any stair, ladder or flight, `'full'` when nothing fits. `inReach` needs the same height within .6 m, distance within `reach`, bearing within `view` and no wall between, and returns the one nearest the middle of the view.

- [ ] **Step 1: Write the failing tests**

```ts
test('every home, fallback and arrival is sound')
  // floor homes and `below`: canRest. `arrive` and `stand`: valid for that place's walker at full width.
  // home with `on`: the piece exists, home lies inside its footprint less .06 m, height equals KINDS or the oak table's top,
  // no set-on piece overlaps it, and inReach(stand, [home]) finds it. arrive is .9–1.6 m from home, except rope (≥ .5 m)
test('stairs refuse')                        // cabin stair, oak A–H, 30:0–30:2, yard oak stair, ship flights → 'stair'
test('doorways and door swings refuse')      // the middle of every cabin, oak and ship opening: canRest false
test('it lands ahead, or beside when a wall is ahead')   // facing a wall at .3 m → a spot at the side, never beyond the wall
test('objects never overlap')                // set down twelve from one pose: every pair ≥ .25 m, or 'full'
test('a wall hides what is behind it')       // object .5 m beyond the living room's back wall → null
test('the one nearest the middle of the view is offered')
test('things upstairs are out of reach from below')      // same a, d on floors 0 and 1
test('a spot inside furniture goes to the bag')          // settle() with a spot at the low table's centre
test('the slope at the water’s edge is allowed')         // canRest at the stone's home, tilt z < 1
```

- [ ] **Step 2: Run** `node --test test/resting.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `shared/resting.ts`.** The yard's rules test a point, so test the centre and eight points on the .12 m circle. Pass .12 as the walker radius elsewhere.
- [ ] **Step 4: Adjust homes** in `lakeside-mementos.ts` until the first test passes.
- [ ] **Step 5: Run** the test and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 6: Commit** `feat: rules for where an object can lie`

### Task 8: Travel

**Files:**
- Create: `public/space/travel.ts`
- Modify: `public/space/passage.ts`, `public/space/space-view.ts` (aboard branch of `step()`, `resumeShip` use near 1433, `returnToArrival`), `public/space/ship/room-view.ts` (settable `pose`)
- Test: `test/travel.test.ts`, `test/passage.test.ts`, `test/space-view.test.ts`

**Interfaces:**
- Consumes: `createPassage().send`, `buildInside`, `prefetchInteriorArt`, `loadOak`, `finishShip`, `shipHome`, `resumeShip`
- Produces:

```ts
export type Journey = 'preparing' | 'leaving' | 'boarding';
export class Travel {
  constructor(view: TravelHost, options?: {limit?: number; clock?: () => number});   // limit 10000 ms
  readonly state: Journey | null;
  readonly failed: boolean;                          // true once after a failure, cleared by takeFailure()
  takeFailure(): boolean;
  canGo(to: ViewPose): boolean;                      // false for a place that is switched off or has failed
  go(to: ViewPose): void; cancel(): void; frame(): void;   // frame() once per step()
}
// SpaceView
travel: Travel;                                      // created with the view; small enough to import statically
```

`TravelHost` is the narrow part of `SpaceView` that it uses. `preparing` ends when the place is built: the cabin when `inside.pending` is empty, the oak when `oakInside` exists. The yard and an already-built place are ready at once. A ship destination from elsewhere sends the visitor to `shipHome(…)`, then sets `resumeShip` to the destination and is `boarding` until `state.place === 'ship'` or the ship reports an error.

- [ ] **Step 1: Write the failing tests**

```ts
// passage.test.ts
test('a fade asked for aboard carries the visitor once')          // state.place 'ship': veil rises, one move, veil returns to 0
test('a position aboard never opens the cottage door')            // state.place 'ship' at the yard door's coordinates → door 0
// travel.test.ts, with a fake host
test('a ready place starts its fade on the next frame')
test('the far place is made ready first, and nothing moves meanwhile')
test('walking, a door, sitting, the telescope or boarding cancels a journey still preparing')
test('ten seconds without the place is a failure, and the visitor has not moved')
test('a place that fails to build is a failure at once')
test('go() twice makes one journey')
test('hiding the page during the fade still arrives once and leaves the veil at 0')   // 30 s between two frames
// space-view.test.ts
test('leaving the ship for the yard never shows the Sky Room')    // record state.place each frame: ship … ship, yard
test('the rope aboard moves only the pose')                       // shipPreview is the same object, finishShip not called
test('the rope from the yard ends at the lookout')                // cabin sky-room, then ship lookout [15.72, 0]
test('resumeShip waits for the fade to end')
test('a ship that fails leaves the visitor in the Sky Room')
```

- [ ] **Step 2: Run** `node --test test/travel.test.ts test/passage.test.ts test/space-view.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Let the passage run aboard.** In the aboard branch, while `passage.busy`, skip walking, call `passage.frame`, set the canvas opacity, and on `move` either set `shipPreview.pose` (a ship destination) or call `finishShip()` and then set `state` to the move in the same frame. Treat `place: 'ship'` as away from both doors in `wanted`.
- [ ] **Step 4: Hold `resumeShip`** while `passage.busy`. Today it is cleared as soon as the cabin is built, whether or not boarding can begin yet.
- [ ] **Step 5: Implement `Travel`** and call `travel.frame()` at the start of `step()`. `returnToArrival` cancels a journey first.
- [ ] **Step 6: Run** the three files, `npm test` and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 7: Check it in the browser.** Add `--travel` to `check-mementos-browser.ts`. With `?check`, expose `view.travel` and go between every ordered pair of yard, cabin 0, cabin 1, oak and ship, each from a fresh load and again once built. Expected: right pose, opacity 1, no console errors, cold journeys under 3 s to the cabin and oak on the reference laptop.
- [ ] **Step 8: Commit** `feat: carry a visitor between any two places`

### Task 9: The models and their tags

**Files:**
- Create: `public/space/mementos/models.ts`, `public/space/mementos/tags.ts`, `public/dev/mementos-study.html`, `public/dev/mementos-study.ts`
- Test: `test/memento-models.test.ts`

**Interfaces:**
- Consumes: Tasks 6–7, `tube`, `sheet`, `mergeGeometries`, `toThree`
- Produces:

```ts
export interface Baked {body: THREE.BufferGeometry; paper: THREE.BufferGeometry}   // world space, position/normal/color/uv
export function bakeMemento(three: typeof THREE, id: MementoId, spot: Spot, height: number, normal: readonly number[]): Baked;
export function tagAtlas(three: typeof THREE, canvas?: HTMLCanvasElement): THREE.CanvasTexture;   // 4 × 4 cells: twelve tags, string, shadow
export function tagCell(id: MementoId): readonly [number, number, number, number];
```

Sizes are the spec's. `paper` holds the shadow first, then the string and tag, in one draw. The tag lies beside the object, turned to read from the arrival side. The acorn copies the oak's finial motif. The compass, stone, rope and lantern must differ in shape from the instruments, shore stones, rigging and fixed lanterns near them.

- [ ] **Step 1: Write the failing tests**

```ts
test('every object is its size')            // bounding box longest side within 10% of the spec's cm
test('every object rests on its floor')     // lowest point within 3 mm of height, for a level and a sloping spot
test('models stay light')                   // body ≤ 900 triangles, paper ≤ 12, all twelve bodies ≤ 7,000
test('normals and colours are finite')
test('no two tags share a cell')
```

- [ ] **Step 2: Run** `node --test test/memento-models.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Build the twelve** and the atlas. Tags are cream paper with a red string and dark serif lettering, as in `2026-12-27-mementos-cues.jpg`, column 1. Letters fill at least 70% of the tag's width.
- [ ] **Step 4: Build the study page:** all twelve at 2 m from standing height, by day and by lamplight, with a turntable.
- [ ] **Step 5: Run** the test and `npm run check`, then look at the study page. Expected: PASS, and each object is recognisable without its tag.
- [ ] **Step 6: Commit** `feat: model the twelve objects and their tags`

### Task 10: Objects in the yard

**Files:**
- Create: `public/space/mementos/visit.ts`
- Modify: `public/space/space-view.ts`
- Test: `test/memento-visit.test.ts`, `test/space-view.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 6–9
- Produces:

```ts
export const MEMENTOS_KEY = 'a-view:mementos:lakeside-cottage';
export interface Shelf {add(baked: Baked, spot: Spot, atlas: THREE.Texture): () => void}   // one per place; returns its remover
export interface Offer {id: MementoId; name: string; goTo: string | null}                    // goTo null: at home, or nowhere to go
export class MementoVisit {
  constructor(options: {three: typeof THREE; storage?: BrowserStorage | null; travel: Travel; atlas?: THREE.Texture});
  readonly belongings: Belongings; readonly everFound: boolean; readonly absent: boolean;   // absent: a later version's record
  shelf(place: Spot['place'], shelf: Shelf | null, missing?: readonly string[]): void;       // null when the place is torn down
  look(at: Facing | null): void;                                                           // once a frame; null when nothing may be offered
  readonly offer: Offer | null;
  take(id: MementoId): boolean; go(id: MementoId): void;
  place(at: Facing): Spot | 'stair' | 'full'; setDown(id: MementoId, at: Facing): boolean; canPutBack(id: MementoId, at: Facing): boolean;
  restart(): void; storageChanged(key: string | null): void; describe(): string; dispose(): void;
}
// SpaceView
mementos: MementoVisit | null;     // null until loaded, when it fails, or without ?mementos=1
```

- [ ] **Step 1: Write the failing tests**

```ts
test('an object is drawn only in the place it lies in')         // stub shelves count adds and removes
test('taking one removes it, marks it found and saves at once')
test('at home it offers no journey; away from home it does; at home again it does not')
test('a place that is switched off or failed is not offered, but its object can be taken')
test('set down near home, it goes back to its exact spot')
test('furniture that is missing puts the object on the floor below')
test('damaged belongings start again at home; a later version means no objects and no writes')
test('a change in another tab moves the drawing')
test('one model that throws leaves the others, and that one can still be taken')
test('nothing is offered during a crossing, at the telescope, desk, or a ship station')   // space-view.test.ts
test('a pick through an object reaches the floor behind it')                              // its meshes have a no-op raycast
```

- [ ] **Step 2: Run** `node --test test/memento-visit.test.ts test/space-view.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement `MementoVisit`** and the yard's shelf: `MeshLambertMaterial` with vertex colours for bodies, a transparent one with the atlas for paper, added to `SpaceView.scene` so the painterly pass and the live windows include them. Lifting takes .3 s and is skipped without motion. Any throw drops the whole visit, warns once and leaves the record alone.
- [ ] **Step 4: Keep them clear of the grass.** At each yard spot, hide the grass cards whose base is within .3 m, and restore them when the object leaves. If the card batch can't be edited per card, raise the object on its slope until half of it and its tag clear the blades.
- [ ] **Step 5: Tap an object on furniture** (`home.on`) to walk to its `stand`. Do this in `walkToScreen`, before `pickDestination`, with the visit's own ray test.
- [ ] **Step 6: Run** both files and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 7: Commit** `feat: find, carry and set down objects in the yard`

### Task 11: The buttons, the bag and the lists

**Files:**
- Create: `public/bag-page.ts`
- Modify: `public/index.html` (caption row after `#seat-line`; tools after `#follow-button`; a bag `dialog.panel`), `public/style.css`, `public/app.ts`, `public/map-page.ts`, `public/scene-description.ts`, `public/sound.ts`, `public/field-notes.ts:251`
- Test: `test/bag-page.test.ts`, `test/scene-description.test.ts` (create), `test/sound.test.ts`

**Interfaces:**
- Consumes: Task 10, `MapSource`
- Produces: `class BagPage {constructor(options: {root?: Document; view: () => View; toast: (text: string) => void; open: (id: string) => void}); sync(): void}` and `Ambience.mementoCue(name: 'take' | 'set')`

- [ ] **Step 1: Write the failing tests** with the page stub style of `test/jigsaw-page.ts`

```ts
test('the offer reads as buttons')              // "Go to the water's edge" first, then "Pick up the lake stone"; only the second at home
test('the bag button waits for the first find, then stays')
test('while a place is made ready, Go reads Cancel')
test('a focused button that goes hands focus to Walking help')
test('set down is disabled with its reason')    // both exact sentences
test('near its home the row says Put it back')
test('an offer that changes under the pointer is not pressed')   // a new id within 400 ms of appearing ignores a press
test('the description names a nearby object only when it is drawn')  // "A lake stone lies here, tagged The water's edge."
test('the two sounds are silent when sound is off')
```

- [ ] **Step 2: Run** the three files. Expected: the new tests FAIL.
- [ ] **Step 3: Implement `BagPage`,** the lists on the map and the two cues. Choosing a line in **Where you left things** turns to its page and rings the marker. It does not travel. A found object back at home is drawn there. **Start the map again** uses the longer question and calls `restart()`; with `mementos` null it keeps the short one and clears the map alone.
- [ ] **Step 4: Lay it out.** At 390×844 and 844×390, **Go**, **Pick up** and one existing button fit without covering the tools.
- [ ] **Step 5: Announce** `at` once after arriving. The Field notes line becomes "Puzzles, your map and your bag are kept separately." once something has been found.
- [ ] **Step 6: Run** `npm test` and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 7: Add `--carry`** to the browser checks: find the stone, take it, set it down by the oak, walk off, come back and use it, by mouse, touch and keyboard, then reload with it in the bag and on the ground. Expected: pass, with captures by day, dusk, night and rain on all three tiers.
- [ ] **Step 8: Commit** `feat: a bag, and buttons for the objects in reach`

### Task 12: Objects in the cabin

**Files:**
- Modify: `public/space/mementos/visit.ts`, `public/space/space-view.ts`
- Test: `test/memento-visit.test.ts`, `test/interior-lit.test.ts`

**Interfaces:** Consumes `inside.attach(name, room, make)`, `inside.skipped`. Produces the cabin's `Shelf`.

- [ ] **Step 1: Write the failing tests**

```ts
test('an object in the cabin carries light weights for its spot')   // a body at the hearth has more fire weight than one in the pantry
test('it goes flat with the room, and is freed when taken')
test('it is hidden with its room')
test('an object before the bottle does not stop boarding')          // rest one between [1.93,10.32] and the pedestal: bottleHit still finds the knot
```

- [ ] **Step 2: Run** both files. Expected: the new tests FAIL.
- [ ] **Step 3: Implement the shelf** with `attach`, passing the baked body and paper through its `lit`. Use `material({})` for the body and `material({map: atlas, transparent: true})` for paper. Brass gets the metals' `sheen`, `gloss` and `metallic`. Add the shelf after `buildInside`, never in a frame that builds a room.
- [ ] **Step 4: Run** both files and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 5: Look at it.** Extend `--carry` to the three cabin homes and the lake stone in the hall and Sky Room, day and night. Expected: readable in the darkest corner, no brighter than a lamp-lit wall.
- [ ] **Step 6: Commit** `feat: light the objects like the cabin around them`

### Task 13: Objects in the Old Oak

**Files:**
- Modify: `public/space/oak-rooms.ts` (light setup at 538–558 and 790–792, `update`, `fallBack`, `dispose`), `public/space/space-view.ts`
- Test: `test/oak-render.test.ts`, `test/memento-visit.test.ts`

**Interfaces:** Produces `oakInside.attach(name: string, surface: string, make: (tools: {lit(g: BufferGeometry, colour: Vector | null): BufferGeometry; material(options: object): Material}) => Object3D): () => void`

- [ ] **Step 1: Write the failing tests**

```ts
test('an attached object takes its room’s lamps, not the last room built')   // attach to 02 after building 28; weights differ from 28's
test('it shows only with its room, on every surface that room is seen from')  // 31, a niche, 02 and 28
test('it goes flat, and is freed, with the tree')
```

- [ ] **Step 2: Run** both files. Expected: the new tests FAIL.
- [ ] **Step 3: Name the light setup.** Move the three assignments of `lights`, `pane` and `dim` into one `lightRoom(id)`, called where they are now and by `attach`. The existing oak tests must pass unchanged.
- [ ] **Step 4: Implement `attach`** and the oak's shelf. The paper material is transparent, which `fallBack` skips today, so handle attached objects there separately.
- [ ] **Step 5: Run** both files, `node --test test/oak-*.test.ts` and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 6: Look at it.** Extend `--carry` to the five oak homes. Check the acorn at dusk and the lantern on the dark landing. Run `node scripts/check-oak-browser.ts --fork` with `OAK_VALIDATION_DIR` set. Expected: pass.
- [ ] **Step 7: Commit** `feat: light the objects in the Old Oak`

### Task 14: Objects aboard the Celestial

**Files:**
- Modify: `public/space/ship/decks.ts` (`installDecks`), `public/space/ship/room-view.ts`, `public/space/space-view.ts`
- Test: `test/ship-decks.test.ts`, `test/ship-render.test.ts`, `test/memento-visit.test.ts`

**Interfaces:** Produces `preview.attach(name: string, spot: {surface: string; position: readonly number[]}, make: …): () => void`, with the same `make` as Task 13.

- [ ] **Step 1: Write the failing tests**

```ts
test('an object aboard takes the light of the deck beneath it')    // weights equal the nearest deck vertex's `light`, in 05 and in the hold
test('it is drawn only when its room is in sight')                 // the same spans test as the deck's own meshes
test('objects return on every boarding')                           // leave and board twice: one add each, one remove each
test('the shared deck template is not changed')                    // template arrays equal before and after
```

- [ ] **Step 2: Run** the three files. Expected: the new tests FAIL.
- [ ] **Step 3: Implement `attach`.** Copy the `light` weights of the nearest floor vertex in that room, scaled by the usual shading of the normal. The study at the stern is a separate scene, so for room 05 take the weights from its floor. Use the decks' `light.material` and `receivers.shade`.
- [ ] **Step 4: Register the shelf** when `shipPreview` is set and drop it in `finishShip`.
- [ ] **Step 5: Run** the three files, `node --test test/ship-*.test.ts` and `npm run check`. Expected: PASS, no errors.
- [ ] **Step 6: Look at it.** Extend `--carry`: find the rope, leave it by the cottage door, use it, then use the acorn from the hold. Run `node scripts/check-ship-browser.ts --frames` and `--circuits` with `SHIP_VALIDATION_DIR` set, at the same time on two ports. Expected: pass, with no change to existing frames.
- [ ] **Step 7: Commit** `feat: bring the objects aboard, and the rope to the lookout`

### Task 15: Failures, budgets and the whole visit

**Files:**
- Modify: `scripts/check-mementos-browser.ts`, and whatever the checks find
- Create: `docs/mementos-validation/README.md`

**Interfaces:** With `?check`, `&mementoFail=load|model|draw|map` forces each failure.

- [ ] **Step 1: Add `--faults`:** every row of the spec's failure table, both switches, `?ship=0`, `?oak=0`, `?interior=0`, `&bare=1`, blocked storage and reduced motion. Expected: what the table says, and the saved records byte for byte as they were.
- [ ] **Step 2: Add `--tabs`:** two pages in one context. Move an object in one and act on it in the other; clear the map in one and keep walking in the other.
- [ ] **Step 3: Add `--budgets`:** no memento request before the first view; at most 60 KB compressed; two draws for each object in view and none in a place without any; all twelve in one room at most 1 ms a frame; adding a place's objects under 8 ms; **Go** to a built place fades within 100 ms. Run it alone. Expected: pass. Record the numbers.
- [ ] **Step 4: Add `--homes`:** each object at home and in one foreign place, day, dusk, night and rain, on three tiers, as contact sheets. Look at every sheet. Fix any that can't be recognised at standing height, or whose tag can't be seen.
- [ ] **Step 5: Run everything:** `npm test`, `npm run check`, the memento suite's groups except `--budgets` two at a time, then `node scripts/check-space-browser.ts` and `node scripts/check-puzzle-browser.ts --page` on their own servers. Expected: all pass.
- [ ] **Step 6: Commit** `test: check the objects through failures, tabs and budgets`

### Task 16: Turn it on

**Files:**
- Modify: `public/space/space-view.ts`, `README.md`, `ARTWORK.md`, `CLAUDE.md`, `.gitignore`, the spec
- Test: `test/space-view.test.ts`

- [ ] **Step 1: Change the test, then the flag:** objects load unless `?mementos=0`, and older `?mementos=1` links still work. Run `node --test test/space-view.test.ts`. Expected: FAIL, then PASS.
- [ ] **Step 2: Have someone who hasn't read the spec explore for twenty minutes.** Note whether they find one unprompted, and whether they know where it leads before using it. This needs a person, so ask the owner to arrange it. Bring them the result before releasing.
- [ ] **Step 3: Document it.** `README.md`: behaviour and honest limits. `ARTWORK.md`: the models and tags are made in code. `CLAUDE.md`: the rules that must hold, the commands and the switches. The spec: complete **As built** with measured numbers and any change from the design.
- [ ] **Step 4: Run** `npm test`, `npm run check`, `npm run docs` and `node scripts/check-mementos-browser.ts` from the ordinary URL. Expected: all pass.
- [ ] **Step 5: Commit** `feat: leave twelve objects about the world for visitors to find`
