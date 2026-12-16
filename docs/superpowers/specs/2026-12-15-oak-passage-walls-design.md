# Old Oak passage walls

Looking south down the Lake Gallery passage from the Great Fork, the back of
the Entrance Hall's pressed sprig and the rail above it break through the
pale wall. The Tea Room passage has the same problem. Both room finishes and
the backs of adjoining timber pieces share one depth.

Give each room an inward-facing lining just inside its boundary. Keep the
plan, door and window cuts, woodwork fronts, walking clearance and lighting
pipeline intact. Use the existing wall sheets and batches. Check the backing
boards and rails from both passages, the decorated side from the entrance,
and the return view toward the Great Fork.

## As built

The Old Oak wall builder sets the lining 4 mm inside the room. Full-height
wall runs keep their original cuts and stop the trim 4 mm inside the jambs.
The opening width and walker plan are unchanged.

The regression test reproduced both the panel and jamb depth ties before
the respective fixes. It probes six wall locations, four jambs and two open
doorways in the merged meshes. Matched Chrome views from (7.24, −5.96) in
10, yaw π + 0.54 and pitch −0.08, showed a continuous wall after the fix.
Full tier used 26 draw calls before and after. The same five viewpoints
were captured on light at phone width and plain with bare rooms.

All four Great Fork browser checks passed. The full Node run passed 1,033
tests, and all 76 Old Oak tests passed again after the jamb adjustment.
JavaScript and Bash syntax checks passed. ShellCheck was unavailable.

## PR review · exposed joinery

Preserve caps where a post faces the stairwell and where the Crown's
turned balusters have different spacing from the rising square posts.
Keep both faces of the library guard and gallery clerestory. Run skirting
continuously below windows. Test the joinery from its exposed side and
compare overlapping faces without a single rounded plane key. Include the
hall when checking the moving entrance leaves.

### As built

Flight H keeps full-height square posts under the sloping rail. Only
aligned posts meet at the landing. Restored the undersides over the void
and the exposed backs of both fixed frames. Skirting runs across window
bays and stops at floor-level openings, including the tall stair window.

The scanner compares triangles in every cell touched by their padded bounds
and checks distances to both planes. Synthetic pairs 2 µm apart across the
old rounding boundary now fail as expected. The entrance hall participates
in all three open-door samples. No overlaps were detected.

All 1,038 Node tests passed. Chrome passed 70 of 71 checks while Node ran.
The initial room build took 145.1 ms against a 100 ms budget. Three fresh
pages running the same check in isolation passed at 91.4, 95.8 and 92.5 ms.
The culled yard stayed at 15 draw calls. Checked the upper stair, Lookout
skirting and both fixed windows in Chrome and probed the exterior faces
with rays. Bash and JavaScript syntax passed. ShellCheck was unavailable
locally.

## Follow-up · furniture and structure

The end panels of the Great Fork bookcase share their outer faces with six
shelves. Check the whole treehouse for the same problem, including deferred
rooms, stair flights, decks, the spiral and the garden entrance. Inspect
overlapping triangles with the same facing, distinguishing exposed surfaces
from internal seams and pieces that cannot appear together. Fit boards
between their supports and give each visible surface one owner. Preserve
walking, floor picking, lighting, live windows and the existing batches.

### As built

Shelf boards now fit between their uprights in all three bookcases. Shared
rails and posts are built once. Trim omits hidden faces at flush joints.
The same review covered furniture, windows, vault timbers, planters, lanterns,
the spiral landings and both sides of the folding entrance.

The follow-up scan found 15,438 pairs of overlapping same-facing triangles
among 399,558 nondegenerate triangles, including hidden joins. It checked
the interior and exterior separately, with a 5 µm plane tolerance and a
0.1 mm² overlap threshold. After the changes it found zero pairs among
393,196 triangles with the doors closed, halfway open or fully open. The
bare, open-door scan also found zero pairs among 338,974 triangles.
These counts cover the sampled geometry. Depth precision at a distance
and intermediate animation frames can still vary by device.

The new Node regression checks the merged meshes, including deferred rooms
and double-sided faces. Chrome captures covered eight viewpoints on full,
light at phone width and plain with bare rooms. The dark stripes on the
Great Fork bookcase were gone in the matched close-up. All 71 Old Oak
browser checks and 1,034 Node tests passed. The culled yard stayed at 15
draw calls and the initial room build took 54.7 ms in the local browser run.
JavaScript and Bash syntax checks passed. ShellCheck was unavailable.
