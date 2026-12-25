# The Celestial · default boarding

[Phase 6](../README.md) · [Release task](https://github.com/hybridmachine/theplaces.online/issues/106) · [First 14 views](../frames/README.md) · [Seven revised views](../sightlines/README.md)

At the upstairs pedestal, face the glass and choose **Step aboard**, press Enter or tap the bottle. The ship stays moored. **Return to Sky Room** takes you back from any deck. Reloading a valid saved visit can take you straight aboard. Use `?ship=0` to return to the cottage and suppress boarding. Existing `?ship=1` links still work.

## Through the glass and back

| At the pedestal | Main deck | Back in the Sky Room |
| --- | --- | --- |
| [![Step aboard at the miniature](phone-pedestal.jpg)](phone-pedestal.jpg) | [![Bell and giant telescope behind the rail](phone-aboard.jpg)](phone-aboard.jpg) | [![Return to the bottle](phone-return.jpg)](phone-return.jpg) |

[Public URLs](public.json) ran without the check interface or a forced quality tier. One context started in the yard. Three started with a saved cabin pose at the pedestal. The desktop run used Enter, waited for the browser to save a standing place, reloaded aboard and opened `?ship=0` with that save. The emulated 390 × 844 phone used both named buttons. The older link used Enter and Escape. No detailed ship code or art was requested in the yard, at the pedestal before boarding or on the disabled visit. The miniature still uses its shared dimensions.

The [storyboard review](../sightlines/README.md) covers 01–20 and 24. The criterion is the composition and action in motion. At phone width the desk, casks and outer deck can require a pan. The pictures are illustrations, so pixel comparisons use controlled renders of the same scene.

## What changed on approach

The [baseline](baseline.json) follows the same keyboard route from the Sky Room doorway by day and at dusk. Only the default visit offered boarding. All 16 pairs of canvas captures matched between default and disabled visits, including the telescope and both speed poses. The Sky Room used 41 calls by day and 43 at night, with 26 textures in both cases. This run shared the machine with other checks. Use the dedicated timing runs below for speed.

The [291 captures](comparisons.json) cover full, phone, light and plain. All 243 visibility comparisons and 24 repeat draws matched. Each of the seven revised comparison sheets matched the archived JPEG byte for byte. The hashes are in the report, so the originals remain the reference.

## Interrupted visits

All [21 cases](recovery.json) passed. The run included a cancelled load and retry, a disabled worker and archive path, focus restoration, storage denial, context loss, text feedback without audio and version 4 saves with missing furnishings. Accessible names, descriptions and keyboard and touch controls were exercised in Chrome. A physical phone and a screen reader remain unverified.

| Fault | Result |
| --- | --- |
| [Lost room target](rail.png) | The direct room view stays visible from the rail. |
| [Missing painting and audio](stern.png) | The answer is available in words. |
| [Missing telescope](lookout.png) | The spyglass omits the missing landmark. |
| [No storage, reduced motion](well.png) | The well remains usable. Losing WebGL here returns to the painting. |

## Walks and actions

Both [keyboard circuits](keyboard.json) crossed the hold, once down A and once down B. Reload restored the upper A flight, then the visitor climbed to the lookout and returned to the pedestal. Both [touch circuits](touch.json) passed with 30 taps apiece. All [88 route comparisons](views.json) across the 13 destinations and connecting flights matched. Together with the 243 above this gives 331 visibility pairs.

The [keyboard](keyboard-actions.json) and [touch](phone-actions.json) runs exercised the knot, log, shutters and signal. They returned to the miniature with opposite lamp settings. The [extra visit run](trips.json) covered the paused lens, reload and ten reboardings.

## Release measurements

Chrome 159.0.8154.113 used ANGLE Metal on Apple M1. The server used disposable SQLite data on loopback. A first boarding transfers about 4.8 MB of compressed geometry plus the painted sheets. Full detail retains about 27.4 MiB of geometry for a return. A slow network or a different GPU can change the results.

The [initial isolated profile](first-profile.json) measured 83.5 ms cold and 30.3 ms warm for construction and the first update. It recorded one 461.3 ms gap on full. The [isolated 1000 × 600 sweep](isolated-trips.json) also recorded a long interval of 228 ms. We added diagnostics to the profiling script that retain the surrounding poses, draw times and time between render calls for gaps over 100 ms. The application and target thresholds stayed unchanged.

The [diagnostic repeat](diagnostic-profile.json) met the planning targets with no gap above 35.4 ms, but the smaller sweep still needed investigation. The [first-turn record](first-turn.json) keeps the intermediate measurements. The first 1000 × 600 run alongside the cottage tests had a 474.9 ms gap. Three more sweeps in separate Chrome sessions with a long animation frame observer found one gap each, 217.4, 235.6 and 225 ms, just as the live pane appeared. Timing the calls in that frame put about 200 ms in the yard draw, both after a fresh load and after ten returns. That test started from a saved Sky Room, so the yard had never been drawn.

Removing scenery below the sill alone left the shared foliage texture to upload for the shrubs. Preparing yard textures in advance brought the first interval down to 101 ms but that run also missed the 100 ms cold construction target at 106.8 ms. The release version prepares the cloud atlas and checks what can be seen through the roof. It tests low objects against the sill, includes wind movement and rechecks the garden as crops grow. It skips a tree mesh only when each triangle lies beyond a side of the opening. This runs only when a live pane draws. The first sweep after this change measured 80.7 ms for the first reveal and three other gaps above 100 ms. The longest was 162.2 ms.

## Final profile

The [first sweep after the fix](busy-trips.json) and [first four-tier profile](busy-profile.json) ran while the Mac was busy. All four walks sustained 30.03 fps. The largest interval in the profile was 75.4 ms. Cold construction and first update missed the 100 ms target at 151.8 ms. The five cold samples spanned 128.7–234.6 ms.

The [confirmation sweep](trips.json) recorded 38.2 ms for the first skylight interval and 38.2 ms for the worst frame. The [confirmation profile](profile.json) used 1440 × 810 at device scale 1. Each tier walked for at least 30 seconds. The two moving peaks below may occur on different frames. The profile also covers all 13 destinations and three additional views.

| Tier | Median fps | p95 ms | Worst ms | Calls | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full | 30.03 | 33.9 | 34.4 | 83 | 173,302 |
| Light | 30.03 | 34.1 | 43.9 | 82 | 173,300 |
| Plain | 30.03 | 33.8 | 34.4 | 82 | 173,300 |
| Adaptive | 30.03 | 33.7 | 34.5 | 83 | 173,302 |

The confirmation used five cold contexts and ten returns, taking medians of the first five in each group. Construction and first update took 97.8 ms cold and 30.8 ms warm. Readiness took 456.6 and 194.5 ms respectively before the crossing. The longest assembly slice took 5.7 ms. Resource counts after warm-up held at 56 geometries, 16 textures, 29 programs and 156 listeners with no targets or timers left.

## Cottage and local checks

[Original failures and isolated repeats](regressions.json) include both timing misses. The full cottage and Old Oak suite with `ABBA_PAIRS=4` passed 224 of 226 checks with no page errors. The two targeted repeats passed. The full suite result remains 224 of 226.

* **116 · queued construction.** Sky Room setup took 40.7, 33.0 and 36.9 ms. The median exceeded the 35 ms allowance by 1.9 ms. All five upstairs rooms together took 85.6 ms against 120 ms. In isolation, three ABBA blocks repeated the suite's full-detail day entry from the yard and `buildRest()` in fresh 1440 × 810 contexts. A used `&ship=0` and B used the default. The six-load medians were 31.95 and 32.2 ms, respectively. All twelve loads were under 35 ms, each with eight Sky Room meshes and 12,565 vertices.
* **118 · Sky Room rendering.** The original check passed. Day and night each cost 0.133 of a yard frame, up 0.009 and 0.001 respectively over the earlier furniture fixture. There were eight additional calls.
* **119 · ground floor.** One living room pose at night measured +0.011 of a yard frame against +0.010 over `&furnish=4d` across 24 pairs. Both sides used 53 calls. Repeating only `s0-night` with the same pose, fixture and `measureAbba` code gave +0.007 across 48 pairs, eight loads with six rounds each.

The cottage matrix and its repeats preceded the final ship-only roof optimization. The public, ship, visibility, action, recovery and full Node checks ran again after that change. The standalone telescope suite passed 12 checks, Keep 3D passed 53 with temporary Sharp 0.34.5, and sound passed 24. The focused Node command in [#106](https://github.com/hybridmachine/theplaces.online/issues/106) passed 594 tests. Bash parsing, ShellCheck and `npm run check` passed. Two `npm test` runs on Node 26.13.1 passed 1,221 of 1,222 tests. Both timed out in `test/integration/server-catchup.test.ts`. That test passed by itself. The entire suite passed with `node --test --test-concurrency=2 test/*.test.ts`. No tests were skipped and no timeout was changed.

## Reproduce

Use the [disposable world and separate outputs](../README.md#reproduce). Add `actions` and `trips` to the ship loop and run one browser workload at a time for timing. The public route needs no debug flags. The other checks use `?check` for deterministic poses, tiers or fault injection. The two switch comparisons deliberately use `?ship=0` and `?ship=1`. No production deployment or night crossing is part of this review.
