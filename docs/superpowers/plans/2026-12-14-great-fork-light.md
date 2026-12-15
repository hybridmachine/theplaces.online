# Great Fork lighting plan

Follow the [lighting design](../specs/2026-12-14-great-fork-light-design.md).

- [x] Preserve the foliage renderer and record baseline views.
- [x] Use the displayed wind time for the sprays and overlapping dapple layers.
- [x] Tune the hall's golden bounce, leaf transmission and floor highlights against slide 4.
- [x] Check movement, stillness, light studies, sightlines and cost. Save a matched comparison and record the results.

## As built

Three wind samples drive the canopy and dapple. All 1,009 Node tests and 71 browser checks passed. The entrance retained 39 direct draws and measured 99.9 ms median combined build and first update. Two paired samples and the separate walk exceeded the 100 ms target. See the [light study and timings](../../oak-validation/README.md#great-fork-sunlight). Phase 2 remains open.
