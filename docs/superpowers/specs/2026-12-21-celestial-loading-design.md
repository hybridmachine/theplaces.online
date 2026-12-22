# Celestial boarding performance

Issue #106 covers the remaining Phase 6 loading work. On main at 14350ce the current five cold visits cost 277.9 ms of construction and first update at the median. The maximum cold frame gap is 423 ms. Preserve the seven sightlines, collision and interaction geometry, material quality, lighting and the opt-in entry.

## Design

Keep ship code and large assets behind boarding. Reuse immutable geometry, with a reproducible compact static deck asset if necessary, validating against the source recipes and keeping a local fallback. Slice setup across browser tasks, including study construction, and yield between expensive renderer operations. Keep cancellation and context recovery effective at each boundary. Only publish a ready scene after warm-up. Retain per-visit resource ownership and disposal. Reduce Sky Room setup cost without changing its appearance.

## Acceptance

Count worker computation, active main-thread assembly and the first update toward the 100 ms median construction goal. Track wall time and longest uninterrupted assembly work separately, aiming for 8 ms slices. Report first uploads and draw costs, longest frame gap, and readiness over five cold and ten return visits. Aim for warm readiness within 500 ms. Check the 35 ms Sky Room budget, full and lower tier walking, memory stability, routes, recovery and rendered parity. Keep default enablement a separate decision.

## Live rail follow-up

The first profile met the entry goals but reached 144 calls with the live skylight and cabin lighting. Reproduce the busiest pose and compare passes against the earlier 113 calls. For objects excluded by the Sky Room doorway or skylight, cull conservatively using physical bounds, restore visibility on exceptions and retain the all-visible reference. Exercise the same view in lit and unlit conditions before repeating the full profile.

## As built · Phase 6 boarding, 21 December 2026

The [boarding profile](../../ship-validation/phase-6/loading/README.md) measured 89.4 ms cold and 30.8 ms warm construction and first update. Median readiness reached 391.5 and 168.1 ms before the crossing. The longest assembly slice took 5.8 ms across 15 visits. The largest cold loading gap was 83.1 ms. A live rail view initially reached 144 calls with a burning hearth. After bounding the fireplace and outdoor objects against the two openings, the full walk peaked at 104 calls and 240,624 triangles. All 331 visibility comparisons and 21 recovery checks passed. Default enablement and its release checks remain open.
