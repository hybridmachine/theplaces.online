# Boarding the Celestial

[Phase 6](../README.md) · [Release checklist](https://github.com/hybridmachine/theplaces.online/issues/106) · [Earlier measurements](../sightlines/profile.json) · [First run](first-profile.json) · [Final profile](profile.json)

This run used `?ship=1` before the [default boarding release](../release/README.md). The first visit on the review Mac took **391.5 ms to readiness** at the median, down from 697.2 ms. The crossing still takes about a second. The longest gap in any cold load fell from 423 to 83.1 ms.

## Entry

Chrome 159.0.8154.113 used ANGLE Metal on Apple M1 at 1440 × 810 and device scale 1, with a local temporary world. Five fresh full-detail browser contexts supplied the cold samples. Ten returns in the last tab each included boarding, opening the log and returning to the pedestal. Medians use the first five of each kind, as in the earlier review. These are local timings. A slow connection can spend considerably longer downloading the archives.

| Median in ms | Cold | Return |
| --- | ---: | ---: |
| Geometry preparation including inflation | 44.3 | 0 |
| Active main-thread assembly | 30.1 | 22.8 |
| Longest assembly slice | 5.2 | 5.2 |
| First update | 14.8 | 7.5 |
| Construction and first update | 89.4 | 30.8 |
| WebGL uploads during preparation | 90.1 | 37.4 |
| First offscreen frame | 42.2 | 20.2 |
| Foreground submission in that frame | 9.3 | 6 |
| Ready before crossing | 391.5 | 168.1 |
| Controllable after crossing | 1388.6 | 1152.7 |
| Largest frame gap during preparation | 74.3 | 66.5 |

Construction includes the worker's active preparation interval, the sum of the main-thread assembly slices and the first foreground update. Overlapping archive inflations count once. Each archive records request, transfer, fetch, native inflation and total decode time. Scheduling waits are included in readiness. The previous medians for construction were 277.9 and 93.7 ms. The largest assembly slice across all 15 visits was 5.8 ms.

Stages overlap. The upload measurement sums CPU time inside texture and buffer upload calls, including the mapped cottage. It is separate from the foreground submission and can overlap the first frame. The longest single texture call took 37.8 ms. Offscreen compilation overlaps uploads. The first frame includes the update, room and ship draws. The fence gives an upper bound for GPU completion at animation-frame resolution.

## Cost and reuse

The two integrity-checked geometry files add 4,791,674 encoded bytes. The three full painted sheets total 924,138 bytes. Together these cost 5,715,812 bytes on first boarding, excluding JavaScript and the existing cottage assets. The smaller sheets add 356,982 bytes if requested. Full detail retains 28,738,632 bytes of shared geometry after leaving, up from 24,743,472. Each visit gets its own moving parts, draw ranges and GPU resources. A tier drop releases the template, replaces all three maps and removes the full-detail room target.

The final return left 56 geometries, 15 textures, 29 programs and 156 listeners. These counts stayed flat after warm-up. No ship targets or timers remained. The rope and page cues played once each per visit.

## Walking

Each route covered at least 30 seconds after settling. Calls and triangles include the room, any live roof view, the glass and the ship. The two maxima can occur on different frames.

| Requested tier | Median fps | p95 ms | Worst ms | Peak calls | Peak triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| full | 30.03 | 33.6 | 34.4 | 104 | 240,624 |
| light | 30.03 | 34.1 | 34.4 | 103 | 240,622 |
| plain | 30.03 | 33.4 | 34.4 | 103 | 240,558 |
| adaptive | 30.03 | 34.1 | 34.5 | 104 | 240,560 |

The first run met the loading targets but reached 144 calls in a lit rail view. The renderer now checks the fireplace and glow against the Sky Room doorway, stationary yard objects against the lowest roof ray and whole smoke cards against the edges of the roof opening. A wisp that crosses the boundary stays visible. The renderer restores the original objects even when a draw throws. A new station repeats the busy view at the same point on the rail.

## Repeatability and recovery

* [Render comparisons](comparisons.json) cover 291 views, 243 comparisons to the uncropped rendering, 24 redraws and 16 inactive comparisons. The seven updated storyboard sheets have identical SHA-256 hashes to 14350ce. The [88 route pairs](views.json) also matched. Both [keyboard circuits](keyboard.json) and both [30-tap routes](touch.json) returned successfully.
* [Recovery](recovery.json) passed all 21 cases. Earlier runs caught a precompiled deck shader being checked before diagnostics existed and a cache-only request failing with browser caching disabled. We now check late errors against the material owner and allow the cached image request to fall back. The new cases cancel an upload before retrying without workers and board from the original recipes with both worker and archive support disabled. In the capture harness, the live and night checks run after the action sequence because a lighting change resets study controls.
* [Sky Room](sky-room.json) used three ABBA blocks in Chrome at full detail. A loaded the two furniture modules from 14350ce, B loaded this revision. Each fresh page used the same daytime approach. Median queued setup fell from 36.1 to 32.0 ms. One revised sample exceeded 35 ms at 38.6 ms. All twelve hashes matched across the 12,565 vertices and indices of eight meshes. No pieces were skipped. This focused measurement does not cover the complete cottage release matrix.

## Reproduce

Follow the [disposable server instructions](../README.md). Run `node scripts/check-ship-browser.mjs` with `--frames`, `--circuits`, `--study` and `--recovery` in separate output directories. Run `--profile` in isolation. Use `SKY_GPU=metal` and set `BROWSER_EXECUTABLE` to the installed Chrome on the reference Mac. See [geometry generation](../../../../ARTWORK.md#geometry-for-boarding) for archive regeneration and tests. No release defaults changed.
