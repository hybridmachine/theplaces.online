# Great Fork sunlight

In slide 4 of The Old Oak, warm light wraps the boughs, picks out the leaves and spills across the timber in small, bright pools. In the [foliage pass](2026-12-14-great-fork-foliage-design.md) the centre of the room still looks dim. The indoor leaves and their projected pattern stand still in a breeze.

## Light and motion

Use the local light on the Great Fork materials to soften the shaded wood with warm reflected light, put bright edges on sunlit leaves and give the polished floor a soft reflection. Let distant surfaces near the openings pick up the colour of the light. Preserve dark seams, the lake view and the pools of shade beneath the table. Keep the cooler rain and lamp-lit night.

Use the yard's motion time and foliage sampler to drive several groups of oak sprays. Apply each group's displacement to the matching projected leaf layer across all receivers. Keep the bases steadier than the tips. The projection stays anchored to the room as the visitor turns. Reduced motion holds the wind sample, and paused views must remain reproducible. No new pass, asset, runtime dependency, floor plan change or phase 2 work.

## Evidence

Check the same entrance, boards and crown before and after. Show the light moving from a still camera. Check repeated times, reduced motion, weather, night, fallback rendering and navigation. Measure room cost against the foliage version.

The tabletop should receive the same projected light as the runner. The floor shade should follow both jambs of the entrance and leave the centre clear. Retain the framed sprigs on full wall bays and omit the table from the description when absent. An approach from the threshold should join the first tread before following the curve. Older gallery positions displaced by the guard should resume between the guard and south wall.

## As built

[Storyboard and matched views](../../oak-validation/light-comparison.jpg) · [Checks and costs](../../oak-validation/README.md#great-fork-sunlight)

The hall shader adds reflected warmth to shaded wood, a soft glow along sightlines through three shafts, transmitted light in the painted leaves and a broken reflection on the boards. Bright highlights roll off to preserve the shape of the pale ceramics. The window draw temporarily increases the yard lights near the hall, then restores them even on failure. No new render passes, geometry or texture files are needed.

The 1,549 existing painted quads use three samples of the yard's foliage motion per frame, with different delays, bend and flutter. Their tips move farther than their bases. Each projected layer uses one of those same vectors, including the change in height. Positions are sampled in room coordinates at the displayed motion time. This approximates the canopy's shifting shade. The sun direction stays fixed and the folded ivy and ferns are still. The flat fallback keeps its static cutouts.

The Old Oak walk passed all 71 checks. In daylight 23,061 of 43,200 sampled floor pixels changed over six seconds. The night floor, repeat sample and reduced motion checks recorded zero changes above the threshold. All 1,009 Node tests passed on rerun after a server fixture timed out during video capture. JavaScript and Bash syntax checks passed. The pre-push check also passed with ShellCheck 0.12.0 from the local Homebrew cache.

The entrance retained 39 direct draws. The paired median build plus first update rose from 97.2 to 99.9 ms. Two of five samples exceeded 100 ms, with a maximum of 100.6 ms. The separate browser walk took 104.9 ms combined.

### Review corrections

The [revised hall](../../oak-validation/review-fixes.jpg) uses the tabletop height for the shadow cutoff and the jamb distance for the floor shade. The final tread and level approach share the hall board pattern. Three framed sprigs now sit on solid bays. The bare description omits the table. Entrance taps line up with the first tread before climbing. A sweep of 11,421 south gallery positions kept all 243 already valid poses unchanged and recovered the other 11,178 inside the aisle.
