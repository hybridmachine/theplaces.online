# The Celestial · exposed surfaces

| Original bearing | Fitted bearing |
| --- | --- |
| [![Dark block breaking through the brass cap](before.jpg)](before.jpg) | [![Continuous brass end with support behind it](after.jpg)](after.jpg) |

The brass spindle and its bearing block both ended at station 3.54 m. The block now stops at 3.519 m. The end of the spindle stands 21 mm proud. Camera and depth settings are unchanged.

## Inspecting the ship

Run `node scripts/check-ship-depth.mjs` offline. The check builds the decks and the surrounding ship geometry, including the hull, rig, sails, lookout and bottle. It uses the same triangle intersection check as the Old Oak. The ship adds a visibility test because two solid pieces meeting at a covered end may legitimately share a plane.

The check looks for positive overlap within 0.05 mm of the other triangle’s plane. It takes an interior point of the overlap and checks the line to nearby walking eyes. It uses a half-metre grid of 2,407 valid standing positions on the decks, lookout and four stair flights, including positions up to six metres from the sample. A hit reports the mesh, triangle numbers, sample and eye in ship coordinates. Counts refer to triangle pairs. Several pairs can come from one joint, and matching colours can hide an overlap.

The [measurements](results.json) compare the same checker on the previous ship at `1246829` and on the repair. Resting uses the coast sheet. Open raises the covers and shows the night sheet. Moving includes the depth stencil, partially open lids, the opposite helm and a pouring kettle. These are sampled configurations. The scan can miss a narrow sightline, the visible edge of an otherwise hidden overlap, distant flicker or an intermediate animation pose.

| Configuration | Original pairs | Before chart repair | Final pairs | Final triangles |
| --- | ---: | ---: | ---: | ---: |
| Resting | 637 | 0 | 0 | 255,470 |
| Open | 653 | 2 | 0 | 264,652 |
| Moving | 699 | 48 | 0 | 262,330 |

These are totals across the uncropped geometry for each configuration. The same seam can appear in all three rows. There were 13 spindle pairs in each original configuration.

## Changes

The stern rails terminate at shared posts. The cabin cushions have separate piping. Curved trim, handles, stitches, sight marks and the line at the well use shared rings at each bend. The chart outline closes at a common edge and its stencilled numbers have paper between the strokes. The music roll has straight margins around its perforations. Mug feet are recessed, the cargo chocks use the deck as their base and the workshop cover clears the ends of its hinge pins.

Chrome on Metal covered three close sweeps in both directions, including a grazing view past the helm and the carpenter’s model. The [helm test](../../../test/ship-helm.test.js) casts 144 rays from port and starboard at centre and both steering stops. Run `node scripts/check-ship-browser.mjs --circuits` and `--weather-deck` against a disposable world as in the [moored review](../phase-6/README.md#reproduce). The visibility comparisons check for missing geometry. The depth scan and ray tests check for competing faces.

Both keyboard circuits, two 30-tap phone circuits and all 88 route comparisons passed. All 233 aboard visibility pairs in the 279-view storyboard run matched. The weather-deck and living-deck suites covered 61 and 129 views respectively. Phone checks used Chrome touch emulation.
