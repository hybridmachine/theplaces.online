# Great Fork foliage plan

Follow the [foliage design](../specs/2026-12-14-great-fork-foliage-design.md).

- [x] Save the stair renderer and capture the unchanged entrance, bough and crown views.
- [x] Plant layered sprays along the living wood, gallery and arches using the existing oak atlas. Preserve the hall sightlines, fallback and tap handling.
- [x] Shape warm dapple and cooler shade in the local hall shader, then compare daylight, rain and night.
- [x] Check picks, clearance, routes, lighting and rendering cost. Publish matched views and measurements for this pass.

## As built

The 1,549 painted quads add one draw. All 1,007 Node tests and 70 browser checks passed. Median combined build and first update reached 98.2 ms in the paired sample, with a 114.5 ms separate walkthrough. See the [matched views and timings](../../oak-validation/README.md#great-fork-foliage). Phase 2 remains open.
