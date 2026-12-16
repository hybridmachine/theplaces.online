# High Bridge and the west garden

[Design](../specs/2026-12-15-high-bridge-design.md) · [Storyboard work](2026-12-14-storyboard-richness.md)

1. Match the full-tier bridge-west view on df042e6. Record the reverse crossing, approach to the garden, planter, dusk, rain and lower view. Include the lantern, hall crossing and Crown controls. Repeat on the phone and bare plain tier.
2. Extend geometry checks across the board edges, guard, garden entrances and the whole roof. In `oak-decks.js` give the bridge its own boards, rope and landings. Keep every plank pickable.
3. Fit open garden ribs above the existing plan. Train the plants in `oak-details.js` and add high boughs with leaf clusters. Keep sightlines, all walking areas, bare mode and asset fallbacks intact. Review from both ends of the walk and refine against slide 7.
4. Check the moving crossing, both lantern and hall sightlines, the views from the Crown and the full oak route. Run syntax and Node tests. Compare five paired loads, retain representative matched views and record performance, limits and remaining work.

## Second crossing

A check of the actual vertices found a low garden limb and the ends of two curved braces just inside the walking envelope. Shift the branch outside the north edge and lift the braces. Check all deck geometry with and without the atlas. Two trial draws from the west view took about 2 ms per frame, up from 1 ms. Reduce the cost of the rope windings and overlapping foliage, share the spray program with the hall and reserve the full dapple calculation for the deck.

## Walk review

For PR #59, check the full width of the southern opening at the post and both sides of the gate arch. Move the post outside the connector and complete the overhead trim. Check the bridge centreline fallback. Separate outdoor spray lighting from the hall and share the Nest Hide wood program. Run the focused views and complete oak route again, then retain the corrected gate view and final timings.

The [bridge comparison](../../oak-validation/README.md#high-bridge-and-canopy-garden) and [construction notes](../specs/2026-12-15-high-bridge-design.md#as-built) cover the second crossing. The Crown control frames still show a bare, abruptly cut fork behind a flat bench. The cottage roof is partly screened by the top rail. In the Crown review, check that exact downward view as well as the open lake before shaping the rail or adding leaves.
