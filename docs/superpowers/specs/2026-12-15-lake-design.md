# Under the same sky

[Keep this view, slides 3, 5 and 8](../../storyboards/keep-this-view.pptx) · [Storyboard direction](2026-12-14-storyboard-richness-design.md) · [Plan](../plans/2026-12-15-lake.md)

The lake in the paintings holds a dark, broken reflection of the far bank. Pale patches of sky sit between cooler blue strokes. At the near edge stones and reeds interrupt the water. The [Crown view](../../oak-validation/crown-seat-lake.jpg) revealed an unintended fan of concentric rings centred under the viewer. The shader maps the same horizontal paint to logarithmic arcs around every eye. Those rings follow the visitor through the yard and every window. Only the fish should make circles.

Start the fifth phase at the water. Keep the actual plane and shore, the existing brush texture and the sky driving the yard. Lay broken strokes in fixed bands on the water, across the prevailing view and along the bank, with a second scale to soften the repeat. Follow the original gradient, weather and cloud shapes in the reflection. Let the real ridge profiles break up its far edge. A lookup of the heights already built for the hills can stand in for drawing the landscape twice. Treat this as painted reflected colour. It need not mirror individual trees or buildings. Keep the distant bands cooler than the verge.

No new art files, runtime dependencies, cameras or render passes. Use the same material from the path, the cabin, the oak window and the open Crown. Preserve the sky's motion clock, reduced motion, clear fallback without the atlas, wet path, fish timing, three ripple centres, clipped windows and the visitor's navigation. Keep changes that help at walking height as well as on the deck. Leave the cottage approach for its own review.

## First water study

The old shore frame shows the bases of the crossed reed cards as isolated V shapes. The first reflection study loses the circular bands, but the two fixed directions form an obvious grid when walking diagonally. Use a closer pair of directions at each bearing. Keep the dark bank much less saturated, add a soft cast of colour under the reeds using their actual positions and break up the edge of the shallows. Check a clear sky as well as the two cloud layers. All density and slope values come from the built scene. No extra art download.

## From the opposite bank

The first painted reflection was too blue and the lengthwise strokes crossed each other. The next version restores the view from the bank, but long strokes still dominate from the Crown. Shorten and interrupt the strokes. Give the second and third layers of the far hills a cooler tone and enough height to separate above the southern water. Keep the distant sky open and check the moon and stars. Revisit the reeds at close range.

## Waterline

From the Crown the brush tile's pale stripe lines up across several bearings. Check the layers separately, then remove the tile's broad tonal bias and keep the short strokes. At the bank try small groups of flattish stones between the reeds. Use the drystone already on the wall, darken the wet lower edges and keep every stone below the walkable bank. Compare from a standing eye on each side. Avoid a necklace of identical pebbles.

## As built

[Matched views and figures](../../space-validation/README.md#under-the-same-sky) cover the lake from ground level, two live windows and the Crown. The water blends strokes from neighbouring fixed orientations, removes the coarse stripe from the original tile and borrows broader dabs from the hills. A 512 × 1 profile of the four ridges, a 256 × 96 grid of the nearby shore and the two live cloud layers supply reflected colour on the existing plane. The two grids use 51,200 bytes. The yard art stays at 1,821,202 encoded bytes. The 84 shore stones add 2,940 triangles in the wall draw. There are no new passes or draw calls.

Both versions passed 44/44 matched checks. Across a 60° fan on open water, shared radial contrast fell from 55.4% to 4.0% of mean square contrast. The total local variation increased. Direct draws at the bank took a median 1.46 ms against 1.31 ms before. South over open water they took 1.32 ms against 0.99 ms. These are five pairs on desktop Chrome. The woods pose stayed at 15 calls.

All three fish appeared, all 644 walking samples stayed on the yard, all 71 oak checks passed and the three tiers stepped down without error. The [broad walk](../../space-validation/lake-walk.json) passed 222/223 before the separate check of the [shelter sightline](2026-12-15-garden-stair-design.md#checking-the-shelter-from-the-grass). Node passed 1,029/1,029 on 26.13.1. Syntax checks passed for JavaScript and every deployment shell script. ShellCheck was unavailable.

The four ridges share an approximate bearing. The straight waterline, occasional diagonal strokes and hard-edged rain clouds remain visible. The lake omits the mirrored buildings, trees and celestial discs. The cottage itself is unchanged. Chrome touch emulation leaves performance and appearance on real phones unverified.
