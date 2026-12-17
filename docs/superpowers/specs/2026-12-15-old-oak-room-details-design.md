# A walk through the other rooms of the Old Oak

15 December 2026 · [Work plan](../plans/2026-12-15-old-oak-room-details.md)

The [Great Fork](2026-12-14-storyboard-richness-design.md) sets the standard.
At the threshold the eye finds a table in a pool of light. A few steps
closer, cloth bends over a wooden edge and the lip of a cup catches the
light. Give the quieter rooms that same change of scale. Keep the warmth,
soft edges and clear stretches of grain. Leave the hall, Nest Hide, bridge,
Crown and Heartwood as reference points.

## What the walk needs

The day views from 1f63f2c show what to address first. In 04 the pot and
cups share the same flat finish as the boards and float visually against
a bright wall. In 13 a repeating four-colour stripe dominates the shelves.
In 27 the needles are lost against large square panels. Solve those shapes
before adding small objects.

* **Tea and kitchen.** Carry the blue runner over a rounded apron. Let a
  curled handle, foot ring and dark tea surface give each cup a readable
  profile. Pick up a stripe from the cloth on one kitchen jar. Use a
  restrained backdrop of fitted wood behind the tea table.
* **Reading and writing.** Break the shelf rhythm with differently bound
  sets, page blocks, worn bands and one laid volume. Give the nook chair a
  soft crest and piping. At the desk, a lifted sheet edge casts a narrow
  dark line. The same paper appears under a pressed leaf across the gallery.
* **Workshop and lookout.** A fitted tray with a half-built hull relates the
  bench to the boats in the Lake Gallery. Carry a small brass collar from
  the workshop to the lookout scope. Leave the cottage roof in full view.
* **Rooms by the water.** Give the displayed boats keels, contrasting rails
  and sails with a little belly. Let the Rain Room bowls catch a bright
  rim above a dark interior. Repeat a single sail stripe in the porch linen.
  Leave a clear view through to the open water.
* **Older walks.** Follow the lantern through fern fronds, past the old
  clock and into the roots. Show how the carpenters fitted brackets around
  an irregular branch. Keep the closed door and the Hollow carving distinct.
* **Above the leaves.** The Weather Loft gets recessed round enamel dials,
  fine divisions and separate needle pivots. Repeat the turned brass on
  the telescope. A folded coverlet and a compressed pillow soften the
  Sleeping Loft. Leave space for the sky between the garden and aviary.

## Construction

Keep the [built plan](2026-12-13-old-oak-treehouse-design.md) and sightlines.
Stay inside existing footprints and mount architectural details outside
the walkable envelope. Preserve all door, pane, stair and tap clearances.
Keep instruments static. No new simulation, interaction or dependencies.

Work in the existing lazy room builders. Share geometry recipes for turned
rims, cloth edges and instrument faces where that reduces duplication.
Use the existing lit batches, flat fallback and material palette. Keep
wood grain off paper, glaze, metal and cloth. Use shape, value and contact
to distinguish things even on plain. Keep furniture detail out of bare
rooms. Check the backs and undersides of each join and keep visible faces
separate as in the [overlap review](2026-12-15-oak-passage-walls-design.md).

## Acceptance

Review each changed group at a doorway, from the side and close up.
At phone width the main object must still read. Check the return view at
night. Keep the original viewpoints for direct before and after comparison.
If a detail vanishes at walking height, change its silhouette or remove it.
Measure the first build in isolation against the existing 100 ms gate.
Compare deferred room costs and draw calls at matching poses. Keep the
culled yard unchanged. Record test counts, misses and unfinished rooms in
an As built section after the final review.

## As built

16 December 2026 · Local review on `codex/old-oak-room-details` against
`1f63f2c`. All six groups and all 23 day comparisons are complete. The
gallery also includes a night view and a second angle for every stop.
The [work plan](../plans/2026-12-15-old-oak-room-details.md) lists the
camera positions and the measurements taken while each group was built.

The tea service, bindings, upholstered seats and desk now reward a closer
look. A hull on the stocks in the Workshop reappears under sail beside the
lake. A folded blue coverlet picks up the stripe from the Water Porch.
The two telescopes share turned collars, and the enamel gauges use the
clock's bezel. The hands, gauges, vane and telescopes are static. The
existing room layout, walking surfaces, lights and live views are unchanged.

### Verification

* Bash syntax, ShellCheck 0.11.0, `npm run check` and 1,047 of 1,047 tests
  passed on Node 26.13.1. The first full run caught the new frame being
  counted as part of the shared tree carving. Separating the frame kept
  the original branch-by-branch comparison intact. The final run includes
  both overlap tests and furnished and bare clearance checks.
* Chrome passed 71 of 71 Old Oak checks, 43 of 43 High Bridge checks and
  41 of 41 Crown checks. This covered stairs A–H in both directions, the
  walk through the niches and back to the garden, phone taps, live views
  and flat shading after a simulated lighting failure.
* A separate continuous walk from the Entrance Hall followed the tea
  table, Lantern Walk, Library, Scriptorium and Forgotten Hall. It crossed
  the High Bridge, visited the garden and both instruments, went up and
  down H and finished in the Sleeping Loft. Pitch drift was zero, live
  views peaked at two and Chrome reported no page errors. The first
  driver attempt timed out mid-walk on a 21.6 m leg. Splitting that leg
  at bridge waypoints kept the same route and time limit per waypoint.
* The final gallery was checked at 1,220 and 390 pixels wide. Every image
  decoded and every day, night and detail control worked. The gallery and
  its checks are local review materials outside the repository.

### Cost and limits

The main browser suite measured 53.6 ms for the shell against the 100 ms
gate, then 79.2 ms for the first room update. Together these took 132.8 ms,
excluding downloads, GPU compilation and rendering. The initial shell had
22 meshes. The lake view had 101 including deferred rooms and used two
live views. The resource sample contained 627,319 encoded bytes. At the
culled woods pose the yard drew 15 calls with the oak disabled and 15
with it enabled.

Final direct interior calls at the matched day poses include adjoining
rooms. The counts below supersede the interim values in the plan.

| Stops in camera order | Before | After |
| --- | --- | --- |
| 03, 04 | 10, 4 | 14, 7 |
| 13, 13b, 14, 15 | 10, 12, 4, 5 | 16, 15, 5, 9 |
| 05, 06, 07 | 26, 15, 3 | 29, 21, 5 |
| 09, 10, 11, 12 | 4, 9, 9, 9 | 7, 15, 15, 17 |
| 16, 17, 18, 19, 20 | 2, 16, 20, 9, 6 | 4, 21, 29, 15, 9 |
| 22, 23, 25, 26, 27 | 17, 7, 5, 4, 18 | 25, 8, 7, 6, 24 |

Restoring directly onto a cold canopy still carries a cost. The five
median Node updates rose from 101–113 ms to 145–163 ms. In the continuous
Chrome walk the slowest model update after leaving the entrance took
52.9 ms on G, which first exposed the canopy. Forgotten Hall peaked at
18.5 ms. These measurements exclude rendering. A short pause on first
entry remains possible. Physical phones, Safari and Firefox were not
tested. These timings predate the [tree portrait collection](2026-12-16-old-oak-tree-portraits-design.md).
