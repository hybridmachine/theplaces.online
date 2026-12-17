# Old Oak overnight walk

15–16 December 2026 · Chicago time · [Design and acceptance criteria](../specs/2026-12-15-old-oak-room-details-design.md)

Work locally on `codex/old-oak-room-details` from merged main `1f63f2c`.
Keep the separate security audit untouched. Leave the new visuals for
morning review before publication. The room numbers below identify actual
walking surfaces. Aim for one substantial, tested change per group before
working down to the smallest details.

## Overnight sequence

- [x] **11 pm.** Capture the 23 day views below on the merged build.
  Validate each position with `validOakPose` and confirm the rendered room.
- [x] **Midnight · 03, 04.** Built the dresser, turned tea service, folded
  runner and arched botanical panel. The first close-up exposed floating
  cups and stems crossing a shelf. Corrected both and added a shelf and
  place-setting regression. Saved matched views for 03 and 04. Reviewed
  close, side, phone, night and plain bare views. Syntax and all 46 tests
  across oak-overlap, oak-render, oak-network and oak-rooms passed.
  Chrome initial build took 59.5 ms. Direct interior draws rose from 10
  to 12 and 4 to 7 respectively. Median first room update times in Node
  rose from 41.9 to 45.8 ms and 7.2 to 13.3 ms across seven paired samples
  against 1f63f2c after warm-up. These include adjacent deferred rooms.
- [x] **1 am · 13, 13b, 14, 15.** Fitted both cases with grouped bindings,
  curved spines and laid volumes. Added a piped armchair, fitted panelling,
  a writing desk with a sealed letter and two lake studies. Corrected the
  cushion seam and inset the corner posts after the overlap check. Verified
  both shelf ends from the side and added a ray check at all five shelf
  heights on each floor. Walked B both ways in Chrome, looking back over
  the guard at 8.92 m. Saved all four matching day views and checked phone,
  night and plain bare views. Syntax and all 47 focused tests passed.
  Chrome initial build took 55.3 ms. Direct draws changed from 10, 12, 4, 5
  to 16, 15, 5, 9 in the order above. Median first updates across seven
  paired Node samples changed from 49.3, 52.8, 46.8, 28.3 ms on 1f63f2c
  to 66.5, 65.1, 58.2, 36.7 ms including adjacent rooms.
- [x] **2 am · 05, 06, 07.** Set an open ribbed hull below its sail plan,
  pinned three specimens above the press and fitted a brass and green
  refractor beside the cottage view. Separated the chalk strokes and
  crossed ribbons after the overlap check. Turned the tripod so its feet
  clear the skirting sightline under the jamb. Added ray checks through
  the ribs, onto the sheets and along the optical axis. Syntax and all
  48 focused tests passed. Walked C both ways, checked the return at
  night and saved matching day views plus close, side, phone and bare
  studies. Chrome initial build took 51.9 ms. Direct draws changed from
  26, 15, 3 to 28, 20, 5. Seven paired Node samples gave median first
  updates of 48.2, 52.9, 8.0 ms on 1f63f2c and 53.6, 62.5, 14.0 ms now.
- [x] **3 am · 10, 11, 12.** Finished three hulls from the workshop
  pattern, carried a sail stripe onto the porch cushions and set three
  stepped bowls under arched screens. Close views exposed protruding
  thwarts and missing backs on the sails. Resized the boards and made the
  canvas two-sided. Closed a 4 mm daylight gap at the ceiling infill above
  the boats. Added tests for both ceiling joints, both sides of the canvas,
  the seat and pool heights. Syntax and all 50 focused tests passed.
  Walked D both ways and checked the corridor, sill, opposite ends of the
  boats and night return. Saved matched day, phone, night and bare views.
  Chrome initial build took 53.6 ms. Direct draws changed from 9, 9, 9 to
  15, 15, 17. Median first updates across seven paired Node samples changed
  from 47.1, 44.5, 5.5 ms on 1f63f2c to 54.9, 52.2, 17.9 ms.
- [x] **4 am · 09, 16, 17, 18, 19, 20.** Fitted the fern trough, paired
  lanterns, longcase clock, ivy and ring pull, three root straps and a
  narrow frame around the Hollow carving. Seated the sloping roots on
  level foot rings to fix a 2 cm intrusion below the floor. The reverse
  view showed door trim piercing both outer walls of Lantern Walk.
  Shortened the trim and checked both ends again. Added ray tests for
  those walls and the fittings, and checked the actual tube vertices.
  Walked E both ways, checked the high bridge sightline and saved matching
  day, phone, night and bare views. Syntax and all 52 focused tests passed.
  Chrome initial build took 55.4 ms. Direct draws changed from 4, 2, 16,
  20, 9, 6 to 7, 4, 21, 29, 15, 7. Median first updates across seven
  paired Node samples changed from 6.9, 5.8, 59.0, 60.9, 22.7, 40.3 ms
  on 1f63f2c to 16.9, 14.7, 76.5, 91.6, 26.2, 46.9 ms. Include the
  approach to 18 in the return walk to check for a hitch on first entry.
- [x] **5 am · 22, 23, 25, 26, 27.** Folded the coverlet below a woven
  moonlit landscape. Added glazed pots, fruit and chamomile, a sheltered
  seed tray, a larger refractor and a bank of three enamel instruments.
  Recessed the trim at each open approach. Close views caught two posts
  showing through the copper roof and a broken stripe at the foot of the
  bed. Tapered the posts and tucked the hem into the mattress. Added ray
  checks across all five rooms. Syntax and all 54 focused tests passed.
  Walked H both ways in Chrome. Checked both Crown horizons, the night
  return, phone and bare views. All 23 matched day pairs are ready.
  Chrome initial build took 52.7 ms. Direct draws changed from 17, 7, 5,
  4, 18 to 25, 8, 7, 6, 24. Median first updates across seven paired
  Node samples changed from 113.1, 103.1, 107.5, 103.4, 100.8 ms on
  1f63f2c to 163.1, 155.2, 159.9, 145.0, 149.4 ms. A cold start here
  requests the whole canopy and multiple lower rooms in a single update.
- [x] **Return walk · finished early at 5:24 am.** Walked from the entrance
  past the tea table and high shelves, through 18 and over the bridge to
  the garden, up to the Crown and back to 22. The 23 matched comparisons
  include night and detail controls. Verified the local preview on 4196
  and the gallery on desktop and phone widths. All 1,047 Node tests
  and 155 Chrome checks passed. See the [final results and timing limits](../specs/2026-12-15-old-oak-room-details-design.md#as-built).

## How to decide what stays

1. Inspect the corresponding baseline, current builder and room tests. Work
   from the main shape to small details. Skip a secondary change if it
   interferes with an opening, the existing composition or the time left.
2. Exercise furnished and bare geometry. Add focused checks for changed
   pieces, then run `node --test test/oak-overlap.test.js test/oak-render.test.js`.
   Check both sides in Chrome and compare at walking scale. Keep screenshots
   outside the repository and mark each finished group above with evidence.
3. For the final review run syntax checks and the complete Node suite,
   then run the Old Oak browser suite separately to avoid CPU contention.
   Use a temporary `A_VIEW_DB` and `OAK_VALIDATION_DIR`. Check full daylight,
   light phone, plain bare and night. Preserve degraded lighting, window
   limits, floor picks, walk paths and the existing build budget.
4. Prefer a smaller finished group over leaving partial geometry. If a
   group runs long, preserve time for the final review. Report any misses.

## Baseline camera sheet

Use a 1000 × 600 viewport, `?check&tier=full`, day study, hidden chrome and
the treehouse place. Wait for `lastStep` to advance after each pose.
Positions are local metres and angles are radians.

| Surface | x | y | Yaw | Pitch |
| --- | ---: | ---: | ---: | ---: |
| 03 | -8.28 | -6.95 | -1.19 | -0.25 |
| 04 | -11.95 | -8.48 | -2.67 | -0.32 |
| 13 | -13.65 | 1.25 | -0.2 | -0.18 |
| 13b | -13.18 | 1.14 | -1.19 | -0.17 |
| 14 | -17.48 | 0.41 | -1.28 | -0.4 |
| 15 | -10.7 | 7.38 | -0.57 | -0.31 |
| 05 | 10.24 | 0.19 | 0.05 | -0.21 |
| 06 | 13.16 | -0.81 | 0.85 | -0.32 |
| 07 | 17.26 | 0.81 | 1.05 | -0.16 |
| 09 | 11.5 | -10.03 | 0.55 | -0.38 |
| 10 | 3.28 | -12.54 | -2.76 | -0.14 |
| 11 | 4.21 | -16.96 | -1.92 | -0.39 |
| 12 | 4.45 | -12.6 | 2.67 | -0.23 |
| 16 | -16.7 | -3.18 | -2.7 | -0.14 |
| 17 | -1.69 | 6.85 | -0.1 | -0.22 |
| 18 | 2.17 | 7.75 | -0.54 | -0.05 |
| 19 | -4.83 | 7.68 | -0.97 | 0.02 |
| 20 | 8.06 | 8.48 | 0.51 | -0.04 |
| 22 | 10.96 | -1.3 | 1.05 | -0.33 |
| 23 | -13.28 | 7.55 | -1.08 | -0.15 |
| 25 | 12.65 | 9.02 | 0.48 | -0.16 |
| 26 | -17.16 | -3 | -1.16 | -0.12 |
| 27 | -11.29 | -3.12 | -1.96 | -0.13 |
