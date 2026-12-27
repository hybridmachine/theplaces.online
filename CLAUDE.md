# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"A View": a full-window living painting of one shared, persistent world (The Lakeside Cottage), served by a small Node server. The page opens a walkable 3D yard and enterable two-storey cabin interior by default (three.js), falling back to the original 2D painting (`?space=0`). `?interior=0` keeps the cabin door shut (yard only, no stencil buffer).

Use Node.js 24 or newer. The runtime uses Node built-ins, SQLite and vendored Three.js. Run `npm ci` to install development tools. TypeScript emits ES modules into `dist/`. See [Developing A View](docs/typescript.md) for module conventions, checks and TypeDoc.

## Commands

```sh
npm ci
npm run build                          # emits dist/
A_VIEW_DB="$(mktemp -d)/world.sqlite" npm start
A_VIEW_DB="$(mktemp -d)/world.sqlite" npm run dev
npm test                               # HTTP integration first, then the parallel suite
node --test test/interior.test.ts      # one file
node --test --test-name-pattern "vertical field of view" test/space-view.test.ts   # one test
npm run check                          # TypeScript and ESLint
npm run docs                           # docs/api/index.html
```

- `PORT` and `A_VIEW_DB` select the port and SQLite file. For anything experimental, run against a throwaway database so the real world in `data/` is not advanced or migrated: `A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4174 npm start`.
- Strict TypeScript covers first-party modules, tests and tools. Add scripts with relative `.ts` imports. Narrow unknown inputs and model missing values at their boundaries. Keep the compiler checks enabled.
- CI (`.github/workflows/ci.yml`) runs shell checks, `npm ci`, `npm run check`, `npm test` and `npm run docs` on Node 24 and 26. Run browser suites separately.

### Browser check suites

`scripts/check-*-browser.ts` drive a real page with Playwright against a server you start yourself; each has its own default port (the space suite uses 4190) and writes captures and a results JSON under `docs/*-validation/`.

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
node scripts/check-space-browser.ts
node scripts/check-pictures-browser.ts   # wall pictures on 4190, INTERIOR_VALIDATION_DIR
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --public  # public URLs, saved reload and touch round trip
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --study  # baseline + Celestial on 4190
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --actions  # log, shutters and signal
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --review   # four passes
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --trips    # reload, postcard, timings
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/ship-landmarks-browser.ts       # real room, lamp and occlusion
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --circuits  # keyboard, touch, paired room views
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --weather-deck  # working stations, lookout and reboarding
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --living-deck   # six rooms, stations and touch controls
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --hold   # frames 15–20 and private watch
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --frames   # 01–20 and 24, four layouts
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --recovery # faults and opt-outs
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.ts --profile  # timed walks, run in isolation
node scripts/check-ship-depth.ts  # offline, exposed coplanar faces on the built ship
node scripts/ship-sections.ts  # regenerate measured sections and route results
node scripts/check-telescope-browser.ts  # telescope subset on 4190, INTERIOR_VALIDATION_DIR
PUZZLE_VALIDATION_DIR="$(mktemp -d)" node scripts/check-puzzle-browser.ts  # library jigsaws on 4190, or --visits, --presses, --budgets …
MEMENTOS_VALIDATION_DIR="$(mktemp -d)" node scripts/check-mementos-browser.ts --map  # the visitor's map on 4190
SKY_PREVIEW_URL=http://127.0.0.1:4190 KEEP_3D=1 node scripts/check-keep-view-browser.ts  # Playwright + Sharp, KEEP_VALIDATION_DIR
```

Shared environment options: `SKY_PREVIEW_URL` (another base URL), `BROWSER_EXECUTABLE` (an existing Chromium), `SKY_GPU=metal`, and a per-suite `*_VALIDATION_DIR`. They need `npx playwright install chromium` once. Checks in `check-space-browser.ts` are numbered in run order and the specs and PR descriptions refer to them by number, so add new checks at the end.

Boarding the Celestial is available by default in the furnished Sky Room. Use `?ship=0` to disable it. Older `?ship=1` links still work.

The pages take `?check` for fixtures: `?check&tier=full|light|plain` locks a render tier, `&interior=0` disables the cabin interior, `&hide=0` disables unseen-room furniture hiding, and `&bare=1` (no furniture) and `&furnish=first|4b|4c|4d|4e` (slice baselines) exist for comparison captures. Unlinked developer studies live under `/dev/` (for example `/dev/sky-study.html`) and are refused when `NODE_ENV=production`.

`scripts/prepare-*-assets.ts` regenerate the art bundles (Sharp or Playwright); the 3D yard art in `public/assets/lakeside-space-v1/` is painted in code from fixed seeds by `scripts/space-painter/`, and the lazy-loaded realistic cabin interior materials in `public/assets/lakeside-interior-v1/` are exported by `scripts/prepare-interior-assets.ts` from plates under `artwork/lakeside-interior-v1/plates/` plus procedural generators in `scripts/interior-painter/`.

## Architecture

### Three layers

- **`shared/`** — pure, deterministic modules imported by both the server and the browser (served at `/shared/`). The rules of the world live here: clock and calendar, weather, wind, sky, bird, cottage, coincidences, and all geometry and validation for the 3D space. Files named `lakeside-*.ts` are the authored data for this scene (blueprints, layouts, routes); the unprefixed neighbour holds the rules that read it (`interior.ts` validates `lakeside-interior.ts`, and so on).
- **`public/space/tap-walk.ts`** picks a screen destination against the yard or cabin geometry and supplies collision-checked movement to the existing walker and door passage.
- **`src/`** — `server.ts` (static files, `/api/world`, `/api/stream` SSE, `/api/notes`, security headers) and `store.ts` (`WorldStore`: one JSON state row plus an `events` table in SQLite). GET/HEAD only; nothing a visitor does changes the world.
- **`public/`** — the browser. `app.ts` is the entry; `world-client.ts` owns snapshot ordering and display time; `painting.ts` and the `*-renderer.ts` files are the 2D painting; `public/space/` is the 3D view.

### The shared world and its two clocks

Every visitor sees the same world. The server ticks every 2 s and pushes a **complete snapshot** over SSE (no deltas, so reconnects never replay). Clients do not simulate; they *sample* pure functions in `shared/` at a displayed time, which is how the 2D painting and the 3D yard stay in agreement.

Two time domains are deliberate (see `DESIGN.md`): the **calendar** runs 365 world days per 30 real days (seasons, sun, moon), while **visible motion** (flights, the casement, smoke, rain) runs in real seconds. Anything that changes the world is a *committed action* with a start and an end, decided on a fixed real-time grid and persisted before it is shown; `nextCommitAt` in `store.ts` is the earliest such boundary, and the client holds just before it until a snapshot containing its effects arrives. Catch-up after downtime must produce the same state and event order as continuous running, and opening the page must never start or hasten an event. Tests in `test/world.test.ts` enforce this.

The world state is versioned (currently 5) and migrated forward inside the `WorldStore` constructor. Migrations introduce a feature at upgrade time without backfilling history, and older code cannot read a migrated database.

### Fallback is a first-class path

Each optional layer validates its own assets and, on any failure (missing bundle, shader error, context loss), removes itself whole and leaves the layer beneath intact: 3D falls back to the painting, each painting pass falls back to the original plate, a lit interior falls back to flat materials (`fallBack()`), and furniture that cannot be built leaves a room bare. New rendering code is expected to keep this shape, and to respect reduced motion, local pause and the private light studies, none of which write to the server.

### The 3D view (`public/space/`)

`space-view.ts` (`SpaceView`) owns the renderer, the frame loop and the walker's state. `scene/` builds the yard, `life/` adds what moves (each module sampling the same `shared/` functions as the painting), `painterly-pass.ts` is the post-process, and `tier.ts` steps `full` → `light` → `plain` by measured frame time and never back up.

Coordinates: blueprints use an interior/plan frame `[a, d, z]` (a across, d depth, z up); three.js is y-up, and code converts as `[a, z, -d]` (`geometry.ts`'s `toThree`). Walking is rule-based, not physics: `shared/walker.ts` steps a pose against the blueprint's rooms, openings and obstacles.

The [cottage surround](docs/superpowers/specs/2026-12-15-cottage-door-design.md) uses the front wall, eaves and dabs in `scene/cabin.ts`. Keep the vine stems and cards under the building so they hide in the live window pass. The exterior door ray tests include the transparent edges of the cards.

The lake in `scene/ground.ts` reads a one-row profile from `scene/hills.ts` and a local grid of the shoreline, reed roots and stones. The ridge and lake materials own those textures respectively. The live cloud uniforms and GLSL sampler come from `sky-dome.ts`. Keep the same clock and atlas for the sky and water. A scene without cloud uniforms or a missing atlas still shows the gradient and hills. To check the bank, the three tiers, live windows and the Crown, run `node scripts/check-lake-browser.ts` with a temporary `SPACE_VALIDATION_DIR` and the usual temporary database server. The [lake review](docs/space-validation/README.md#under-the-same-sky) explains its contrast measurement.

The cabin interior is built lazily by `interior/index.ts` (`buildInterior`) when the visitor nears the door:

- **Blueprint and rules.** `shared/lakeside-interior.ts` is one frozen blueprint (rooms, openings, windows, fittings, furniture, named `spots`). `shared/interior.ts` validates it with numbered rules (reachability, clear ways through at walker width, window and lamp clearances); the specs and tests cite the rule numbers. Moving a piece of furniture can fail a rule far from where it stands.
- **Light is painted in, not cast.** There are no scene lights indoors. `shared/interior-light.ts` computes a light field; each vertex stores weights (`day`, `lamp`, `fire`, room index) and per-surface materials in `public/space/interior/light.ts` multiply them by per-frame *dials* derived from the world snapshot (with optional lightweight Fresnel/specular `sheen`, `gloss`, and `metallic` response on glazed porcelain, satin wood, and metals). Indoors always renders directly to the WebGL2 canvas (bypassing `PainterlyPass`) with lazy-loaded realistic textures from `public/assets/lakeside-interior-v1/` (`interior-art-loader.ts`), falling back to `lakeside-space-v1` if unavailable. New geometry must go through `face`/`lit` so it carries those weights.
- **Furniture.** `shared/furniture.ts` holds `KINDS` (footprint, height, how a piece stands: solid, walk-over, wall-hung, set-on) used by both the walker and the validator; `interior/furniture.ts` holds `RECIPES`, one function per kind, built from the helpers in `furniture-kit.ts` and merged into a few meshes per set. Rooms named in the blueprint's `furnishLater` are queued and built one per frame (`buildNext`), and all at once on entry (`buildRest`), to keep the first build inside its time budget. A piece that fails is skipped with everything set on it, and `SpaceView.walkPlan` drops skipped pieces so the walker never collides with something not drawn.
- **Wall pictures.** `shared/lakeside-pictures.ts` assigns each picture ID a Met object, title, frame finish and atlas cell. `node scripts/prepare-interior-assets.ts --only wall-art` fits the verified local JPEGs in `artwork/lakeside-interior-v1/pictures/` to the blueprint spans and frame heights. Re-export after changing a picture size and update the cache tag. `SpaceView.loadWallArt` loads the optional atlas once when building a furnished interior. Its material is shared across sets and falls back to plain paper.
- **Telescope.** Near the upstairs tripod, `SpaceView.observe` dynamically imports `public/space/telescope.ts`. The eyepiece renders the existing sky group with a separate camera. `shared/telescope.ts` constrains aim to the roof opening and samples six planets at the same celestial time as the sky. Aim stays separate from the walker and place memory. The four local WebPs load on demand and fall back individually. Use [the six fixtures](docs/superpowers/specs/2026-12-12-sky-room-telescope-design.md#six-sightlines-to-reproduce) for review.
- **The Celestial.** A clear view of the upstairs bottle enables **Step aboard**. Only an explicit boarding action or a valid saved visit should call `SpaceView.previewShip()`. Keep the full ship off the yard and cabin loading paths. The lazy `ship/index.ts` loads artwork, unpacks verified deck and study geometry in a module worker, falls back to the original recipes, yields between assembly tasks, warms a complete view and commits `place:'ship'` after the crossing. The v4 record stores a validated standing pose and cabin home. Keep close-up cameras and private settings in `ship/actions.ts` and `shared/ship-actions.ts`. A signal targets the storm artwork in the real Sky Room, which stays at cottage scale behind the 1:150 foreground. Alternate indices temporarily remove the bottle. Only the skylight can be live. Full tier adds one room target capped at two megapixels. Other tiers draw directly. Use `shared/ship-plan.ts` for rendering and walking, and test visible object picks before floor routing. Keep `shared/lakeside-ship.ts` separate from astronomy in `shared/celestial.ts`. See [validation and failure cases](docs/ship-validation/phase-2/README.md). Use the current helm, trim and anchor values from the private reducer for moving parts. Reuse the same rig in [ship-rig.ts](shared/ship-rig.ts) for drawing, picking and clearance tests. The [weather deck review](docs/ship-validation/phase-3/README.md) covers paired views of both sides of the grating and the lookout sights.
- **Living deck.** Keep the private station state in `shared/ship-living.ts`. Only the sheet choice joins the existing saved controls. Use the same score for the comb, printed strip and sound. The galley owns the single tray on both sides of the hatch. Check station reach against the occupied room before picking. Inspect [frames 09–14](docs/ship-validation/phase-4/README.md) and rerun the cabin visit and visibility pairs after moving furniture.
- **Lower hold and unseen watch.** `shared/ship-hold.ts` owns the model, lids and sounding controls. Compute the lead stop from the same inner bottle profile as the sea. `public/space/ship/watch.ts` tests the whole affected volume against the actual ship camera after projection. Keep this independent of room culling. Include any future reflection cameras in `otherViews`. The Sky Room pass excludes the bottle. Preserve the displayed calendar, motion clock, and private study copy. See the [hold review](docs/ship-validation/phase-5/README.md).
- **Celestial sightlines.** The miniature and the aboard rig share the reef in `SHIP_MASTS`. Read the globe equator from `KINDS` for the sphere, sight and markings. The boat, its obstacle, contact shadow and watch volume use `LONGBOAT`. Keep the cargo controls keyed by stencil even though the physical order is globe, ship, telescope. Use `sternLamp` for both scales. New visitors see amber and a saved closed shade stays closed. A lighting study borrows a private copy. See the [seven views](docs/ship-validation/phase-6/sightlines/README.md).
- **Moored qualification.** Check [the release routes](docs/ship-validation/phase-6/release/README.md) from the ordinary URL as well as with both explicit ship flags. With `?ship=0`, a saved ship visit should restore its safe cabin home. No boarding prompt should appear without the bottle. The full-tier cabin reuses immutable deck and study templates. Copy moving hardware, rig and water data on every boarding. After recipe changes, regenerate the affected binary with `node scripts/prepare-ship-decks.ts` or `node scripts/prepare-ship-study.ts` and copy the printed integrity value into the corresponding archive module. The [boarding report](docs/ship-validation/phase-6/loading/README.md) explains the timing boundaries and fallback checks. Keep the anchor chain's own draw range and the sail index out of `ship/draw-ranges.ts`. The mapped eye can narrow sight through the nook and omit landscape below the skylight. Preserve the whole background on stairs and at glass. Run both `--frames` and `--circuits` after visibility changes. The reference draw with `shipAllVisible` must bypass every ship optimization.
- **Library jigsaws.** Three 200-piece puzzles at the `study` desk, off with `?puzzle=0`. `shared/jigsaw.ts` holds the rules (cut, tipping out, joining, bounds, saved records) and `shared/lakeside-puzzles.ts` the data. **Never change a `seed`, `CUT` or the cut's arithmetic**: people have half-made puzzles saved, and `test/jigsaw.test.ts` pins them. `test/jigsaw-saved.test.ts` holds version 1 records and keys as visitors have them, and must never be changed to suit new code: a new format raises `VERSION` and still reads the old one. In `public/space/jigsaw/`, `index.ts` (`JigsawTable`) owns the flat table, with `table-*.ts` for drawing, input, keys and light, `boxes.ts` for lids, `memory.ts` for saving, `seat.ts` for the camera and `desk.ts` for the boxes, pieces and frames in the room. `SpaceView.sit` and `stand` join them, and `syncSeat` in `app.ts` keeps the page's button, focus and footer. Rules that must hold: nobody's pieces are lost or moved by anything but their own hand; a tab never overwrites a newer revision, nor other pieces under its own (compare pieces, since `localStorage` lags between tabs even under a Web Lock); an unreadable record is set aside, not deleted; one with a greater `version` or `cut` is never touched, and its box stays shut; nothing counts, scores, hurries or marks a wrong place; no run of presses in one spot can tip out pieces by accident, so **Start again** never lies where a box or **Tip them back in** does; the walking pose is never touched; and nothing is requested in the yard, or for a new visitor outside the study. Page code reaches the table only through `SpaceView`. Run `PUZZLE_VALIDATION_DIR="$(mktemp -d)" node scripts/check-puzzle-browser.ts` on 4190 after changing any of it, or name groups (`--visits`, `--presses`, `--budgets` and others, listed at its top). Changes to the lid or button styles need `--layouts`, `--presses` and `--edges`. The seat rules in `app.ts` (`syncSeat`, and the presses, keys and Escape around the desk) have no unit tests, so changes there need `--page`. See the [review](docs/puzzle-validation/README.md) and the [design](docs/superpowers/specs/2026-12-21-library-jigsaw-design.md#as-built).
- **The visitor's map.** Off with `?map=0`. `shared/explored.ts` says which area and page a pose belongs to, and `shared/map-plan.ts` draws each floor from its own blueprint, so a room moved there moves on the map. Give a new room or surface an area in `explored.ts`, and never change the ID of an old one: they are what visitors have saved. `Explorer` in `public/space/map/` is loaded after the first view and keeps the record. Page code reaches it through `SpaceView.tellExplorer`, which drops a map that throws. `public/map-page.ts` (the panel), `drawing.ts` and `names.ts` load at the first press. The map must never draw, name, count or hint at a place not yet explored. Run `--map` above after changing a plan, a room's name or the panel's styles: it checks that every name fits at three sizes.
- **Keep this view.** `app.ts` services a pending `KeepView` request synchronously after drawing. `captureKind` identifies the visible view or returns null during transitions and solar shading. `captureScene` supplies the authored cottage metadata. `public/view-capture.ts` copies the final canvas and recreates the CSS shading or telescope mask. Keep its rings and gradient in sync with `#eyepiece` in `public/style.css`. Do not retain the WebGL buffer or read pixels on idle frames.
- **Windows** show the live yard drawn into the frame (`window-views.ts`, `view-budget.ts`), a bounded number at a time by tier.

### Budgets are tested

The space and interior work carries explicit budgets (first-build milliseconds, per-room build time, mesh and draw-call counts, frame cost at named `spots.speed` positions, asset bundle size). They are asserted in `scripts/check-space-browser.ts` and recorded in each spec's "As built" section, so a change that adds meshes or materials should be checked against them.

## Conventions

- The accessible description (`public/scene-description.ts`) must only claim what is actually drawn, including in fallback states.
- Features are designed before they are built: a spec in `docs/superpowers/specs/` and a plan in `docs/superpowers/plans/`, with an **As built** section added to the spec when the work lands. Older features have `*_IMPLEMENTATION_PLAN.md` files at the root. Read the relevant spec before changing a feature; it records decisions and measured numbers that the code does not.
- Validation captures are committed selectively: `.gitignore` ignores each `docs/*-validation/` directory's images and re-includes named representative frames. A new capture meant to be kept needs its own `!` line there.
- `README.md` documents behaviour and honest limits per feature and is kept current with the code; `ARTWORK.md` records artwork provenance.
- Deployment (`scripts/deploy.sh`, `deploy/`, `docs/deployment.md`) targets Ubuntu with Caddy and systemd, backs up SQLite before activating a release, and is covered by `test/deploy.test.ts`.

### Old Oak

The treehouse opens by default with 3D interiors. Use `?oak=0` to disable it independently. The yard still owns the small shell, stair and landing. The expanded scene loads on approach. See `shared/treehouse.ts` for yard geometry, `shared/oak-rooms.ts` for local surfaces, and `public/space/oak-rooms.ts` for the lit builder. Version 3 place records include a surface. Cabin and grass saves retain their formats. Both doors use one passage fade. Tree windows render the same yard clock through a separate mapping and hide only their own exterior.

The Old Oak starts the optional tree atlas download after building the entrance. Rooms are walkable while it loads. A failed download can retry on the next crossing. `public/space/oak-portraits.ts` holds the plate order, captions and wall locations. Repack after changing text or order using the [offline instructions](artwork/old-oak-trees-v1/README.md). The wall UVs select the matching reading panel. Bare mode skips the atlas.

Run `node scripts/check-oak-browser.ts` with the server on 4190 and `OAK_VALIDATION_DIR` pointing at a temporary directory. It also runs at the end of the space suite. With `?check&oak=1`, use `&oakFail=exterior|rooms|windows` to exercise degraded states.

Pass `--garden` to the oak browser check for the matched yard walk on full, light phone and plain tiers. Keep each exterior tread at four triangles, top then riser. Put trim in the rail batch. Keep `amberSpill` in the same coordinates as the folding door and the jamb glass. The north branch stub belongs to the yard and must clear the grass route under the landing even without the stair.

The Great Fork uses `public/space/great-fork.ts` for the relief around the shaft, fitted woodwork, lamps, plants, table and hall shader. The rug and floor seams use local coordinates. Keep their alignment with `oakFittings.table` and the gallery sightline when editing the hall. Run `node scripts/check-oak-browser.ts --fork` with the same temporary server and output settings for a short full-tier visual review and a phone tap round trip on A. The complete oak walk also reviews phone, bare and paused views.

The painted oak sprays and hall sunlight share the yard's `art.cards` atlas. Keep the leaf shader's top row in sync with `SPACE_ART.cards.cells.oak`. Keep the whole quads clear of the walks, name their mesh `leaves` for tap handling and preserve alpha cutouts on light failure. Without the atlas, folded leaves and procedural dapple still work.

Pass the displayed `motionSeconds` into `drawOak` for the leaves and projected sunlight. `forkBreeze` samples the yard's `foliageMotion` and shares the resulting vectors across the hall materials. Keep the brighter window exposure local to the hall and Nest Hide draws and restore yard intensities on failure. The `--fork` check compares pixels at fixed times and under reduced motion.

In 02 and 21 the fixed arched lights use depth-only masks facing inward, drawn before the room meshes to preserve the canopy background. The north bay in 02 maps to yard south through a single live stencil. Check both lake and canopy from 01 through 02. Keep the interior door and passage aligned with `entrance.x` and use `galleryVoid` for the opening, deck and guards. Review older saved positions in `place-memory.ts` when moving an approach or flight. Keep the clear gallery panels pickable as `oak-floor` from above and the opening over A unobstructed. Check the high bridge ray to Lantern Walk before changing the north and west eaves.

The lower boughs use matching cuts in room and connector rectangles. Oak room IDs are strings. Each frame the builder loads rooms on visible paths through those cuts. Keep openings in sync with collision and `OAK_PANES`. The Nest Hide uses the existing yard bird and nest presenters, including in the focused browser fixtures. Run `node scripts/check-oak-browser.ts --hide` for the room, desk, bare and phone views and the branch fixtures. Keep the curved reveal outside the five viewing rays. The yard shoots in `scene/trees.ts` share the existing limb mesh. The paper and its ink share one deferred mesh in 08.

A uses `stairPoint` in `shared/oak-rooms.ts` for the fanned treads, handrails, tap path and gallery glass. Fraction 0 is the foot and 1 is the head. `stairCoordinates` recovers progress and signed lateral offset. The 4.25 m plan depth differs from the 4.66 m curved walking distance. Saved positions on A carry a `curved` marker so earlier straight poses can be remapped once.

A flight has a surface ID of its own. Its lower and upper room IDs determine legal approach ends. Use the flight schedule to derive the risers, walking ramp, overhead opening and guard returns. A tap must finish at the selected elevation. Do not infer the storey from horizontal coordinates alone.

The canopy uses a mapped yard camera for outdoor views. Keep rain centred at the same carried eye. Use the bridge height function for walking, rails, deck and tap elevation. The garden dome is open to the weather. Keep its ribs outside the walking envelope, the fruit and ferns inside the planter and the flowers beyond the guard. The bridge and Crown share the hall wind and oak cards. The Crown fork grows outside the west rail and stays visible in bare mode. The bench and its shadow disappear together. Use the Crown review in `scripts/check-oak-browser.ts --crown` to check the elevated view and phone route from H. Keep upper and lower room sets distinct when matching portals at the same horizontal location.

The Heartwood uses a 72-step coordinate in `shared/oak-heartwood.ts`. The turn is part of the saved surface (`30:0`, `30:1`, `30:2`). Resolve movement from the last accepted step. The selected tread height can reject a tap but cannot change turns. The four alcoves, 29 at the arch and 31 at the bottom are level surfaces. Stop at the shut root door.

In the renderer, 29 carries the first turn and continuous rail. The lower flights in 30 wait until the visitor leaves 01. Only 30:2 and 31 show the carved root door. Keep the jamb relief within 13 cm of the wall and the carving shared with 20. Pass `--heart` to the oak browser check for matched views of the hall, descent and both carvings on full, light phone and bare plain.

`public/space/oak-atmosphere.ts` provides sunlit Great Fork dust motes, dry-dusk fireflies above 23 and 24, `lanternBreath` on the `fire` vertex channel (coupled with `pathLightLevel(calendar)` dusk kindling in `oak-rooms.ts`), and the Entrance Hall stained-glass oak-leaf roundel, height marks, and coat rail. `public/space/oak-lamps.ts` supplies six room-family hanging lanterns, carved doorway lintel emblems, and stair `B`–`G` acorn finials. `public/space/oak-stairs.ts` builds the straight interior flights `B`–`H` (`straightStair`: open walnut soffit, paired moulded stringers, tread-centered turned balusters, climbing rail inside `±0.75 m`, shared head newels, and `galleryEdge`-style upper stairwell guards at `±0.79 m`) and Entrance Hall `01` steps/brackets (`entranceSteps`), while `public/space/oak-decks.ts` `guards()` renders weathered-Crown turned deck balustrades on `16`, `landing`, `crossing`, `23`, `25`, and `26`. `oak-rooms.ts` exposes `kit.animated(geometry, colour, name, pivot, updateFn)` for deterministic world-reading motion (Old Gallery clock, Weather Loft dials/vane, Rain Room ripples, Garden mobile, Crown chimes, and Heartwood orrery), freezing cleanly under reduced motion and `fallBack()`. Walkable brass deck inlays (Crown compass rose) use the `oak-brass-floor` batch name accepted by `pickOak`.
