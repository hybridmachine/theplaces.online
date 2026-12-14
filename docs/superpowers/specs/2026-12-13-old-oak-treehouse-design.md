# The Old Oak treehouse

**Proposed design · 13 December 2026** · [Storyboard and blueprints](../../storyboards/old-oak-treehouse.pptx) · [Phased implementation plan](../plans/2026-12-13-old-oak-treehouse.md)

## The first walk

From the path, a few rail posts interrupt the leaves. The cottage still draws the eye. Walk toward the garden and the first step comes into view. The stair bends away from the visitor, so the next discovery is the little landing under a bough. From here, a round window and a recessed door suggest room for a table and perhaps two chairs.

The first few paces inside should confirm that impression. Keep the entrance low and close. Let the visitor see a patch of lake light before they can see its source. Three shallow rises bring the floor up into the Great Fork. A branch passes over the table and carries a crossing high above it. A chair and shelves mark the way left. A stair climbs on the right. At the foot of the living trunk, a small arch offers a third direction.

**The first playable milestone ends with a walk back to the garden.** Visitors should be able to find the front door again by the low ceiling, the worn rail and the round window. They can stop anywhere, look over their shoulder or retrace a step. There is no guided camera move.

## How to read the drawings

Use slides 2–4 for the reveal, slide 5 for the spread of the canopy and slides 6–9 for the four destinations. Take dimensions from A01–A10 and room centers from the speaker notes. Slide 1 governs the spiral's silhouette. Slide 20 is the final walking review. The drawings describe a virtual space. Preserve the routes, views and clearances when fitting irregular walls to the proposed envelopes.

| Reference | Geometry to preserve | What a visitor should notice |
| --- | --- | --- |
| A01 · yard | Existing 14 m oak at (4.50, 4.50), base radius 0.70 m, collision radius 1.10 m. Door at +3.60 m. | Only the first fork looks inhabited. Keep the first flight hidden from arrival and the real nest undisturbed. |
| A02 · lower boughs | 01 is 4 × 4 m centered at (−3, −8.5). 02 is 14 × 11 m centered at (0, 0), floor +4.08 m. Start with about 9 m of height over the open hall. | The trunk divides the routes. A branch seems to hold up the room above. The lake is visible past the table. |
| A03 · upper boughs | 21 at +7.32 m wraps an 8 × 6 m opening over 02. The Library spans two levels. | Look down at the same table, then find another route back through older hollows. |
| A04–A05 · canopy | +10.56 m across a 34.5 m spread. Two distinct 16 m crossings. Crown at +13.80 m. | One crossing looks into the hall, the other across the canopy. The Crown opens to the sky. |
| A06–A08 · Heartwood | 29 shares the hall axis. Shaft diameter 4.80 m around a 2 m open well. Three turns descend 12.24 m to 31. | The first turns are visible from above. The closed root door appears only on the last turn. |
| A09 · connections | 1.40 m clear paths, 1.20 m openings, 2.20 m clear overhead. A–H each rise 3.24 m over 4.25 m. | A visitor can walk forward and back without steering around posts, branches or low beams. |
| A10 · Nest Hide | Inside 08, a 0.85 m sill and 1.80 × 1.10 m opening frame the actual nest. | The rim reads from the central stopping point even when the bird is away. Leaves can enter the edges. |

## The yard and the larger interior

Keep two coordinate frames. Yard coordinates are east, north and height above the lake. Interior coordinates are local east, local north and height above the oak's base, with the Heartwood axis at (0, 0). Sample the base with `terrainHeight` at the oak center, approximately 2.400 m above the lake. Add that offset only when converting a relative height into the yard frame. Convert to Three.js with `toThree` at the rendering boundary.

**A01 setting out.** Measure bearings clockwise from yard north. Put the door 2.20 m along bearing 331° from the trunk. The 1.20 m square landing extends to radius 3.40 m. From its outer edge, walk outward and turn clockwise through 180° while descending. The stair curves about its own center, east of the landing. With radius 5.20/π m the walking line advances 0.26 m per 9° sector. Keep 1.20 m clear between rails. Twenty rises of 0.18 m put the landing at +3.60 m.

| A01 check point | Yard east (m) | Yard north (m) | Height above base (m) |
| --- | ---: | ---: | ---: |
| Door center | 3.433 | 6.424 | 3.60 |
| Landing outer midpoint | 2.852 | 7.474 | 3.60 |
| Halfway along flight | 3.497 | 9.724 | 1.80 |
| Foot of flight | 5.747 | 9.079 | 0.00 |

These are derived checks, rounded to millimetres. Generate the path from the bearings and radius. The terrain at the foot is about 0.079 m higher than the datum. Blend a short approach into the grass and match the walking surface to it. Keep the rest of the yard unchanged. The deck's sampled margins to wood were about 0.75 m on the flight and only 0.19 m on the landing. Include the assembled rail, brackets, jamb, roof and moving door in the next clearance check.

**Door crossing.** Place the interior door on the south side of 01, provisionally at (−3, −10.5). Carry lateral offset, pitch and relative yaw through the recessed jamb. Subtract 151° from yard yaw on entry and add it on exit, wrapping angles. Straight in becomes local north. Local south on the way out becomes yard bearing 331°, facing the stair. Keep both sides at +3.60 m. Place the three 0.16 m rises inside 01 early enough to serve both side exits at +4.08 m. Bridge the 1 m gap between the north edge of 01 and the south edge of 02 with a short throat at hall height.

**Sightlines.** The Great Fork's forward window looks south into the yard through its own mapped opening. It does not inherit the door rotation. Test the view from the last rise and again after walking around the core. If the trunk hides the lake, move the table and reshape the opening before moving the visitor's starting position. At the Nest Hide use a second independent mapping, tied to the existing south branch. A visitor at either window sees the yard at the same displayed instant as someone outside.

## What belongs to the oak

- **Oldest layer.** Let a continuous fork rise through floor collars and out through the gallery. The Heartwood steps grow out of its grain. Carry the same branching carving from the Ancient Hollow to the root door. Leave occasional places where later occupants could only build around the wood.
- **First carpenters.** Shape the fitted floorboards, pegged braces, polished handrail and deep window reveals to the branch carrying them. Give a bridge a visible bearing at each end. Check the underside from the room below.
- **Later occupants.** Use a replaced tread, a mismatched spindle and a chair worn smooth in the light. Place repairs where hands and feet would wear the surface. Keep enough bare wood to see the original hollow.

Give each junction a recognizable view back. At the High Bridge, the Lantern Walk seen below should be the walk already traveled. At the small Heartwood arch, the table should still be recognizable on the way out. Let the lanterns and sightlines guide exploration without labels, quests or triggers.

## Implementation boundaries

These are proposed engineering choices for the [walkable yard](2026-11-15-navigable-yard-design.md) and [cabin interior](2026-11-17-cabin-interior-design.md).

1. **One authored plan.** Store frozen treehouse data separately from the cabin. Describe connected walking surfaces, portals, obstacles, room IDs, view anchors and stairs. Derive floors, rails, tap targets, collision and route tests from the same profiles. A surface ID distinguishes grass under a landing from its top and one turn of the spiral from another. The cabin's rectangular two-floor validation rules stay intact.
2. **One active visitor.** Keep the exterior stair in the yard. Give the expanded interior a distinct place identity. Reuse the walker's substeps, the passage fade and the reduced-motion cut. Only cross for deliberate forward travel through a ready doorway. Never save a half-crossed pose. Reject invalid saved positions and recover on a known clear surface.
3. **One shared world.** Use existing time, weather, bird, nest and oak data. No shared state changes on arrival or entry. Render only the small shell in the yard. Build the hall on approach and defer distant rooms. Use vertex-weighted indoor light and a flat fallback. Keep the live-view limits of three on full and two on light or plain. Only hide the building hosting the active view, so the cottage remains visible from the tree.
4. **Reversible rollout.** Propose an opt-in preview during implementation. A failed exterior leaves the original yard intact. A failed hall build leaves a closed door with a safe descent. A failed view leaves an opaque pane and the walk still works. Preserve the painting under `?space=0` and yard-only behavior under `?interior=0`. Leave unfinished routes visibly closed at their thresholds. Report only visible, built features in descriptions and captures.

The final playable boundary is the closed door at −8.16 m. The subterranean world, its contents and any interaction to open the door are outside this design.

## As built

### Phase 1

The preview keeps the A01 bearings, 20 rises and 1.20 m landing. The door folds into two pairs to clear the oak. The existing metre grid blends the meadow into the foot. The landing temporarily trims obstructing leaf cards and one decorative twig. A 625-ray check covers the assembled landing. The inner jamb changes frames at the passage midpoint and carries pitch and lateral position across. The 4 × 4 m hall reaches the 14 × 11 m Great Fork over three 16 cm rises. Because the lake window shares the south wall with the throat, the visitor must enter the Great Fork and look back to see the lake. The transom uses sky colour. The hall window renders a live yard.

The [validation notes](../../oak-validation/README.md) distinguish the focused walk from the longer cabin suite. Future phases should keep the first build under 100 ms, leave the culled yard draw count unchanged and stay within the shared three/two live pane budget. Defer distant rooms if they would push the first build over budget.

[Phase 1](../../oak-validation/phase-1.json) passed 11/11 focused browser checks. The first build took 76.3 ms with 10 meshes and 390,347 encoded bytes in the resource sample. The lake pose used 1 live pane. At the woods pose, the preview changed 15 calls to 15 and 0.383 ms to 0.492 ms. The keyboard and phone checks both start on the grass two metres before the first tread. The yard timings are a single pair under load, not a speed guarantee.

All 947 Node tests passed locally. Shell syntax checks, ShellCheck and the syntax list passed.

### Phase 2 · Lower boughs

Fourteen numbered rooms now have walking surfaces. Sight through the open doorways determines which rooms to build and draw. A failed deferred build puts the visitor on the landing. The Nest Hide eye is at (18, −6) in the local plan. The mapping uses the yard nest anchor with measured central wood clearance of 0.098 m. The east leaf clearance ratio falls to 0.786 at +0.90 m. The browser fixtures replace only the local frame sample for empty, perched and twig-carrying views.


[Phase 2](../../oak-validation/phase-2.json) passed 24/24 focused browser checks. The first build took 27.1 ms with 13 meshes and 402,821 encoded bytes in the resource sample. The lake pose used 1 live pane. At the woods pose, the preview changed 33 calls to 33 and 0.217 ms to 0.225 ms. Both circuits passed in both directions in movement tests. Window poses are independent browser captures. Reducing the jamb depth to 10 cm kept the nearest trim outside the camera near plane.

Local shell syntax, ShellCheck, npm run check and all 957 Node tests passed.

### Phase 3 · Upper boughs

A–E each rise 3.24 m in 18 rises over 17 treads. The Library’s upper shelves use surface 13b. Extending the Workshop and Naturalist’s Study to 7 m deep gives C 1.375 m beyond each end. The east hall exit moved to −3.25 m. Floor slabs meet the actual ceiling below, including the overhangs. At the tested gallery pose the central camera ray hits the original table runner at 4.872 m. The movement flood uses 10 cm steps with 45 cm radius on both storeys, furnished and bare.

[Phase 3](../../oak-validation/phase-3.json) passed 34/34 focused browser checks. The first build took 27.1 ms with 13 meshes and 417,217 encoded bytes in the resource sample. The lake pose used 1 live pane. At the woods pose, the preview changed 17 calls to 17 and 0.133 ms to 0.217 ms. The initial mesh count excludes later rooms. The browser sequence includes all five climbs and reverse descents and reloads in the middle of A.

Local shell syntax, ShellCheck, npm run check and all 968 Node tests passed.

### Phase 4 · High canopy and Crown

F–H complete the straight stair schedule. The east rim of 21 now extends 60 cm past 02 so the gallery retains a 1.45 m path alongside A. Two 16 × 1.60 m walks span the branches. The High Bridge uses a 40 cm parabolic sag and two new openings frame the lantern on 16 through the actual rooms. The hall crossing runs south of the central bough. Low lamps in the upper passages now leave 2.205 m clear.

The 8 m square Crown at +13.80 m uses a view of the actual yard. Its visible room set includes the Weather Loft and Observatory Deck, omitting the expanded hall beyond the parapet. The mapping switches on the ascent before the eye clears the deck. A conservative sky background shares the live pane budget. A separate footprint test places the rain and describes the open decks.

[Phase 4](../../oak-validation/phase-4.json) passed 44/44 focused browser checks. The first build took 20.6 ms with 13 meshes and 430,418 encoded bytes in the resource sample. The lake pose used 2 live views. At the woods pose, the preview changed 17 calls to 17 and 0.158 ms to 0.142 ms. The lamp on 16 is a small detail seen through the rails. The camera ray on the southern crossing hits the Great Fork floor at 4.08 m. Movement checks run both circuits from F to G and back.

Local shell syntax, ShellCheck, npm run check and all 982 Node tests passed.

### Phase 5 · Heartwood and root door

The 4.80 m shaft has an open 2 m centre, a 1.05 m inner rail and a 1.40 m stair. Each 15° sector drops 17 cm. The 72nd reaches −8.16 m, 21.96 m below the Crown. The inner stair follows the walking ramp and its outer edge eases into each recess. The flat ends extend a sector and a half past the south seam for turning. The 1.50 m niches open at steps 8, 16, 24 and 48. Green Landing projects through the hall floor, with its own solid enclosure. The Knothole frames grass from 23 cm above the yard terrain. The Keeper’s ledger sits on an 18 cm shelf.

The root landing fits a 4 × 3 m envelope with the north edge curved around the shaft. The closed 1.20 × 2.20 m door at (0, −4.70) repeats the Ancient Hollow carving. Its detail is drawn only for the third turn and the root landing. There is no next room. The upper hall stays visible when looking up from the lower turns. Independent review caught a missing bound on restored root locations and a missing sightline through the arch. Both now have regression tests.

The full-width route checks use a 90 cm walker in furnished and bare layouts. They reach all 31 destinations, both Library levels and all A–H. A separate sweep tests 648 tread picks against identical horizontal coordinates a turn away. The browser walk follows the Nest Hide circuit, enters each recess, descends to the door, turns around and exits to the garden with zero pitch drift. Reload checks sample steps 5, 29 and 53. A phone-width screen pick crosses the first turn boundary in each direction. The paused capture check prepares a PNG locally.

[Phase 5](../../oak-validation/phase-5.json) passed 63/63 focused browser checks. The first build took 22.3 ms with 15 meshes and 449,947 encoded bytes in the resource sample. The lake pose used 2 live views. At the woods pose, the preview changed 15 calls to 15 and 0.125 ms to 0.158 ms. The first update inside 01 took a further 67.6 ms, including construction of the stair in the shaft. Total measured construction and first update came to 89.9 ms, excluding download, GPU compilation and rendering. The lake pose had 52 meshes built, including deferred geometry. With the visible exterior, arrival changed from 40 to 43 calls and the garden from 36 to 40.

The treehouse now opens by default with 3D interiors. Use `?oak=0` to disable it. The release walk also verified disabled interiors, the 2D painting, a failed exterior or interior, a deferred build failure, a missing live view, corrupt wood and flat shading. The [validation notes](../../oak-validation/README.md) separate the original 161/163 space run, the two timing checks that passed on repeat with the oak enabled, and the final focused walk. All 12 telescope checks passed on the final configuration. Mobile checks use Chrome touch emulation. Physical devices, Safari and Firefox remain unverified.

Local shell syntax, ShellCheck, npm run check and all 995 Node tests passed.
