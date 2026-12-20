# The Celestial · First playable visit

Follow [the detailed plan](2026-12-18-celestial.md#2-finish-one-walk-to-storyboard-quality) and [design](../specs/2026-12-19-celestial-first-visit-design.md).

1. Implement cancellable boarding, controls and action state (#80–81). Model the hull, great cabin, miniature and lighting (#82–84) in parallel.
2. Connect the log, five shutters and signal to the painting and returned model (#85). Integrate validated v4 saves, private study state, sound, descriptions and capture (#86–87).
3. Verify the route with real keyboard and touch input, failure recovery and render comparisons. Record matching poses, evaluation, costs and limitations for #88. Keep the board and design notes in sync. Run local CI before pushing.

## As built

All three steps are complete. [Visual review, remaining limits and reproduction commands](../../ship-validation/phase-2/README.md) cover the 78 poses and passes, two input routes, 87 visibility pairs and ten returns. The worker keeps construction off the input path during loading. Main assembly still takes longer than the proposed 8 ms work slices. The measured limits remain part of the release review.
