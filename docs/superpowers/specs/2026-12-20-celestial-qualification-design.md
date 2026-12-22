# The Celestial · moored release review

The decision belongs to [Phase 6](https://github.com/hybridmachine/theplaces.online/issues/71). Preserve the existing walking eye, physical rail and glass geometry, stationary bottle, private controls and opt-outs. Qualify the everyday visit independently of sailing. A visitor who has never boarded must pay no cost for ship detail on the yard route.

Use the [acceptance sheet and budgets](../plans/2026-12-18-celestial.md#storyboard-acceptance-sheet) as written. Review 01–20 and 24 against the illustrations with mobile and reverse views. Score the five criteria separately and name an owner for shortfalls. Compare only controlled renders numerically. Exercise both stair loops and inspect all 13 destinations. Distinguish emulation from physical devices.

Measure all passes, first readiness and resource lifetime. Prefer avoiding work behind opaque decks and batching compatible pieces to dropping visible detail. Preserve the live skylight, room parallax, signs of use, control feedback, accessibility and graceful recovery. Test degraded loads, interrupted boarding, old places and return from aboard. Keep qualification tooling outside ordinary page loads.

Enable boarding by default only when the visual and functional review passes. Otherwise publish the misses with the opt-in preview intact. No night crossing or production deployment in this change.

## As built · 20 December 2026

[Review and reproducible commands](../../ship-validation/phase-6/README.md) · [Frames](../../ship-validation/phase-6/frames/README.md) · [Measurements](../../ship-validation/phase-6/performance/README.md) · [Recovery](../../ship-validation/phase-6/recovery/README.md)

Fourteen of 21 illustrations met the threshold. The first crossing, helm, port rail, lookout, great cabin, berths and stores need another visual pass. Preserve the opt-in visit. The 279 captured views include four layouts. Every one of the 233 aboard comparisons and the 88 route comparisons matched with visibility checks on and off. On the 1000 × 600 route the highest call count dropped from 185 to 120 and the highest triangle count fell from 617,091 to 229,661. The first trials lost pixels at the stairs, chain, cabin and well. The final comparisons also protect the outer faces of the open shutters.

Two keyboard circuits and two 30-tap emulated phone circuits passed. All 19 recovery scenarios passed after fixing unavailable landmarks and the warning position. Physical phones and screen readers remain unverified. The local run passed 1,202 Node tests, 53 Keep 3D checks, 24 sound checks and 12 telescope checks. The space run passed 225 of 226, including Sky Room checks 116 and 118. Check 119 measured +0.012 for s0-night against +0.010, then −0.005 in an isolated 48-pair repeat.

The full cabin keeps 22.83 MiB of immutable deck data after returning. It frees the template on downgrade or disposal. Median cold readiness was 561.5 ms, warm readiness 319.6 ms. Cold construction and update took 228.1 ms against 100 ms planned. All ten returns held steady at 60 geometries, 15 textures, 23 programs and 156 listeners. No ship timers or render targets remained.

At 1440 × 810 on Apple M1, the full-detail walk sustained 30.03 fps with a 34.3 ms p95 interval. Peak work was 114 calls and 236,371 triangles. Dropping to light reduced resident ship art from 64.5 MiB to 16.5 MiB and freed the glass target. Main-thread assembly still needs smaller work slices. The cold and warm medians of 91.4 and 72 ms both exceed the proposed 8 ms slice.

## As built · Moored release, 21 December 2026

The [release review](../../ship-validation/phase-6/release/README.md) covers all 21 moored frames, 13 destinations, 331 visibility comparisons and 21 recovery cases. Default boarding, saved reload, `?ship=0`, the previous `?ship=1` link and touch return passed. The full-detail repeat reached 30.03 fps at 1440 × 810 with a 33.9 ms p95 interval. Construction and first update measured 97.8 ms cold and 30.8 ms warm. The first skylight interval fell from 228 ms in the isolated sweep to 38.2 ms after bounding the yard draw. The busy-machine run missed cold construction at 151.8 ms. The cottage suite passed 224 of 226 checks, with isolated passes for both timing misses. All 1,222 tests with two workers passed. Physical phone and screen-reader use remain unverified. Sailing is separate.
