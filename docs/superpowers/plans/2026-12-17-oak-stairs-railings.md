# Old Oak Stairs and Railings — Implementation Plan

Spec: [2026-12-17-oak-stairs-railings-design.md](../specs/2026-12-17-oak-stairs-railings-design.md)
Team thread: `TASK-oak-stairs-railings`

## Slices (Non-Overlapping Worktrees)

### Slice 1 — Straight Flights `B`–`H` & Entrance Hall `01` (`agent/claude-work`)
1. Create `public/space/oak-stairs.js`:
   - Shared profile arrays & palette constants (`walnut`, `oak`, `gold`, `NEWEL_PROFILE`, `NEWEL_FLAT_PROFILE`, `BALUSTER_PROFILE`, `CLIMB_RAILS`, `GUARD_RAILS`).
   - `straightStair(kit, f, {bare, acornFinial})`:
     - 17 treads (`oak-floor`), walnut edge inlay (`+0.0005 m`, `oak-floor`), walnut risers, flush oak nosing (`z - 0.014, r = 0.014`, `oak-floor`), gold under-bead (`z - 0.038, r = 0.009`).
     - Open sloped walnut soffit (`pitch - 0.19`) and paired oak stringers at `±0.745 m` with walnut bottom moulding, gold bead, and walnut cap.
     - Climbing balustrade centered at `±0.715 m`: 17 6-sided turned oak balusters centered on treads from `+0.16` to `+1.00`, moulded handrail stack (`+0.94` walnut, `+1.00` oak `r = 0.034`, `+1.032` gold bead).
     - Turned walnut foot newels at `(-0.05, ±0.715, base)` and shared head newels at `(length + 0.05, ±0.755, top)` with 3 gold collar rings; `acornFinial` when `!bare && f.id !== 'H'`, turned knob otherwise.
     - Upper stairwell perimeter guard at `side = ±0.79 m`, foot return at `along = -0.06`: turned corner/mid newels, 6-sided turned oak balusters on tread pitch, walnut shoe (`+0.08`), walnut mid (`+0.45`), oak sub (`+0.89`), walnut cap (`+1.00, r = 0.038`), gold bead (`+1.036`).
   - `entranceSteps(kit, room, entrance)`:
     - 3 walnut risers, flush oak nosings (`oak-floor`), gold under-beads, consistent oak treads (keeping final tread/landing face `'oak-floor'`).
     - Moulded walnut wall handrail + gold top bead with turned-down ends on 3 walnut/brass brackets per wall.
2. Update `public/space/oak-rooms.js`:
   - Import `straightStair`, `entranceSteps` from `./oak-stairs.js`.
   - Route `stair(f)` to `f.turn ? forkStair(...) : straightStair(...)`.
   - Route Entrance Hall `01` steps/rails to `entranceSteps(...)`.
   - Simplify `rail()` by removing unused rising-post parameters (`rise`, `cap`, `aligned`) while preserving flat `rail()` delegation to `galleryEdge` in `21`.
3. Register `public/space/oak-stairs.js` in `package.json` `scripts.check`.
4. Tests:
   - Add `test/oak-stairs.test.js`.
   - Update `test/oak-render.test.js:251` to test turned balusters & upper guards instead of old square-post corners; extend descending tread-pick tests to flights `B`–`G`.
   - Run `npm run check` and `node --test test/oak-*.test.js`.

### Slice 2 — Outdoor Canopy Deck Guards (`agent/codex-work`)
1. Update `guards()` in `public/space/oak-decks.js`:
   - Preserve `bridgeRopes` (`24`), `crownGuard` (`28`), and `guardRuns` plan-order edge assignment & post deduplication.
   - Replace plain square posts + 2 rods on `16`, `landing`, `crossing`, `23`, `25`, `26` with turned weathered-Crown posts (bronze collar rings, `r <= 0.068 m`), 5-sided turned `worn` balusters at ~0.32 m spacing, and moulded weathered rail stack (`+0.16` timber shoe, `+0.935` heart under-rail, `+1.00` worn cap `r = 0.042`).
   - Enforce clearances around `gardenRibs` feet (`23`, skip within `0.14 m`), `gateFlowers` (`23` east edge, post top `<= 1.04 m`), `lanternBeam` posts (`16`, skip within `0.10 m`), near-plane (`<= 0.12 m` inboard), `crossing` raycast, and max height `<= 1.19 m`.
2. Tests:
   - Add `test/oak-deck-guards.test.js` covering clearances, visit-order independence, bare/fallback, and zero coplanar overlap.
   - Run `npm run check` and `node --test test/oak-*.test.js`.

### Integration, Browser Validation & Close-Out (Lead)
1. Cherry-pick / integrate Slice 1 and Slice 2 into `feat/oak-stairs-railings`.
2. Run full local CI parity (`bash -n`, `shellcheck`, `npm run check`, `npm test`).
3. Start throwaway-DB server on port `4190`, run `scripts/check-oak-browser.mjs` (full, `--crown`, `--garden`), and capture visual verification screenshots of flights `B`, `C`, `D`, `F`, `H`, Entrance `01`, and canopy deck guards. Inspect rendered images directly.
4. Append **As built** section to the spec with exact measured test counts, triangle deltas, and build/browser metrics; sync `CLAUDE.md` / `README.md` if needed.
