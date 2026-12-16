# Garden stair under the oak

[Slide 3 of The Old Oak](../../storyboards/old-oak-treehouse.pptx) · [Storyboard sequence](2026-12-14-storyboard-richness-design.md) · [Plan](../plans/2026-12-15-garden-stair.md)

In the painting the stair curls around a tree that holds up the doorway. The garden walk should lead from roots and shadow under the landing to a small amber window cradled by bark. From the path the cottage still leads. From the garden make the destination legible before the visitor can see the first step. Keep the outside small.

Shape the existing support posts into forked knees, cup the little landing between rising ribs of timber and give the round light a deep reveal and leaded panes. Separate smooth wear on the stair from the coarse bark at the roots. Keep moss and roots inside the existing trunk clearance. Keep overhead braces clear of the grass walk and stay clear of all live limbs and bird paths. Keep the same folded door and staircase, all four triangles per tread, 1.2 m walk, 20 rises, landing and the temporary pruning of the branch tips. No new textures, lights, prompts, routes or camera changes.

Compare the agreed day and dusk garden poses, the approach, walking surface and descent, the round light from the upper flight, root flare from nearby and the cottage at arrival. Check reduced motion on a narrow phone and plain tier. Record room-independent draw cost and verify picking, headroom and fallback.

## First walk

The first frame showed a gap between the back of the high knees and the trunk. Fit the knees around a short branch stub on the north side of the oak. The stub belongs to the tree and remains when the stair is disabled. The first root mesh stretched the bark sideways around the shoulders. Anchor the grain to the angle around the tree and its height so it runs through the flares. At night the lamp and glass should give the neighbouring boards and door a small warm reflection. Use the existing materials and local positions for the falloff.

In the second review, the grass ran at full brightness into the base. Add a small, irregular contact shadow to the existing terrain and grass tint together, easing away before the garden. Leave the underlying path weights, wetness and scatter positions intact.

## As built

[Matched frames and timings](../../oak-validation/README.md#garden-stair)

The stair now climbs past fluted roots to a timber hood over the little door. Curving knees meet the tree on a short north limb. A caged lantern and leaded round light put a fixed amber reflection on the boards. Moss follows the root hollows and the grass shares the ground shadow. The stair still swings wider than the painting. We kept the original walk, collision circle, shared state and folding door.

All 30 matched views kept their draw counts. At the garden pose the full tier kept 46 calls and added 16,390 triangles in the visual review. Over five paired loads the median direct draw rose from 2.019 to 2.087 ms. Median combined build and first update reached 107.4 ms against a proposed target under 100 ms. The full walk measured 49.7 ms to build and 54.6 ms to update.

The short review passed 4/4 on each version and the complete oak walk passed 71/71. Shell syntax checks, `npm run check` and 1,014/1,014 Node tests passed. ShellCheck was unavailable. This pass used headless Chrome with phone emulation. Physical phones, other browsers and the complete space and cabin benchmarks remain unverified.

## Checking the shelter from the grass

The December 15 space walk found that the old 315° view of the sheltered bird looks through the solid landing. Replaying 2963a01 gave the same result. The bird still appears there with the oak house switched off. Keep that check and the hidden view from the arrival. Also look from a standable position just west of the landing, at the same radius, with the entire staircase visible. Do not move the bird, reduce the pixel threshold, cut a hole in the landing or change the visitor’s position in the game.

### As built

The [shelter study](../../space-validation/README.md#shelter-beside-the-stair) confirmed the blocked angle on both 2963a01 and the revised stair. With the house hidden, the old bearing changed 263 pixels. With the house present, the added 290° bearing changed 316. The arrival remained fully occluded. All 29 checks in the rerun passed. Only the browser test changed in response to this finding.
