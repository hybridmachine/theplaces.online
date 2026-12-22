# Phase 6 loading plan

1. Record the 14350ce baseline from the sightline profile and update #106.
2. Reduce cold preparation in the deck worker. Test generated data against the original geometry and cover fallback.
3. Optimize the study and Sky Room. Preserve visual and interaction contracts.
4. Schedule bounded main-thread assembly, separate GPU work and preserve cancellation, disposal, re-entry and context recovery. Extend the profile to time each stage.
5. Run browser qualification on a temporary database, repeat five cold and ten warm visits in isolation, and compare results with the original targets. Document any misses.
6. Run local CI, post measurements to the project, open a PR, and verify both Node jobs before merging. Leave default boarding gated.

## Rail follow-up

Trace the busiest illuminated frame by object. Apply conservative culling only during the mapped view. Add a fixed regression for this lighting case and compare the final image with all objects visible. Keep the first profile alongside the retest.

## As built · Phase 6 boarding, 21 December 2026

The [boarding profile](../../ship-validation/phase-6/loading/README.md) measured 89.4 ms cold and 30.8 ms warm construction and first update. Median readiness reached 391.5 and 168.1 ms before the crossing. The longest assembly slice took 5.8 ms across 15 visits. The largest cold loading gap was 83.1 ms. A live rail view initially reached 144 calls with a burning hearth. After bounding the fireplace and outdoor objects against the two openings, the full walk peaked at 104 calls and 240,624 triangles. All 331 visibility comparisons and 21 recovery checks passed. Default enablement and its release checks remain open.
