# The Celestial · performance at the mooring

[Measurements](profile.json) · [Phase 6 targets](../../../superpowers/plans/2026-12-18-celestial.md#cost-and-resilience)

## Boarding

Chrome 159.0.8154.110 on Apple M1, ANGLE Metal, 1440 × 810 at pixel ratio 1. Five cold visits and five warm visits on full detail gave these medians in milliseconds. The stages overlap.

| Stage | Cold | Warm |
| --- | ---: | ---: |
| Module import | 13.5 | 0.4 |
| Longest image decode | 82.5 | 84.4 |
| Deck worker | 119.5 | 0 |
| Parallel preparation | 152.4 | 85.8 |
| Main thread assembly | 91.4 | 72.0 |
| Shader preparation | 17.1 | 26.7 |
| First update | 17.4 | 13.7 |
| Worker + assembly + first update | **228.1** | **85.7** |
| First offscreen draw | 278.3 | 112.9 |
| Foreground submission | 90.0 | 88.1 |
| GPU fence observed after submission | 19.8 | 21.0 |
| Request to readiness | **561.5** | **319.6** |
| Request to controllable frame | 1,560.2 | 1,314.0 |
| Longest loading gap | 296.3 | 131.8 |

Warm visits met both the 100 ms construction and 500 ms readiness targets. Cold construction exceeded 100 ms. The cottage rendered during preparation, but the 8 ms work slices remain unmet. The longest observed cold animation-frame gap was 308.2 ms. The first draw is the largest main-thread cost.

All ten inspection cycles returned to 60 geometries, 15 textures, 23 programs and 156 event listeners. Each emitted one boarding and one page cue. No ship timers, handlers on the action panel or room targets survived a return. The full cabin retained a single 23,939,616-byte CPU template.

## Frames and memory

Every walk averaged roughly 60 Hz display refresh, with 30.03 fps median rendered cadence. No interval exceeded 100 ms. The unlocked meter remained on full.

| Walk | Seconds | Rendered frames | Live roof frames | p95 ms | Max ms | Peak calls | Peak triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 30.032 | 902 | 328 | 34.3 | 35.4 | 114 | 236,371 |
| Light | 30.032 | 902 | 328 | 33.5 | 35.3 | 113 | 236,369 |
| Plain | 30.017 | 901 | 327 | 33.6 | 50.2 | 114 | 236,417 |
| Adaptive | 30.031 | 902 | 328 | 34.6 | 35.4 | 114 | 236,371 |

All 13 full-tier destination views, the berth doorway, the live roof and the timed rail walk stayed within 120 calls and 250,000 triangles. The busiest walk frame included 42 room calls, 36 skylight calls, one glass draw and 35 foreground calls. See the per-pass breakdowns for every station and both walk peaks in the measurements.

| Standing view | Calls | Triangles |
| --- | ---: | ---: |
| Quarterdeck | 67 | 214,536 |
| Main deck | 74 | 108,726 |
| Forecastle | 36 | 108,270 |
| Mainmast lookout | 74 | 103,048 |
| Great cabin | 58 | 88,084 |
| Chart room | 75 | 137,908 |
| Naturalist’s study | 65 | 169,897 |
| Mess | 41 | 84,933 |
| Galley | 98 | 199,353 |
| Crew berths | 66 | 99,782 |
| Carpenter’s workshop | 13 | 11,816 |
| Stores and cargo | 13 | 10,966 |
| Sounding well | 42 | 78,082 |
| Live skylight | 81 | 152,620 |
| Berth doorway | 65 | 105,924 |

| Bytes | Full | Light and plain |
| --- | ---: | ---: |
| Encoded art | 924,138 | 356,982 |
| Resident art with mipmaps | 67,633,156 | 17,301,508 |
| Geometry payload | 32,891,500 | 32,891,360 |
| Room target | 9,331,200 | 0 |

The six unique sheets total 1,281,120 bytes. After the timed full walk, simulated slow samples through the real tier meter triggered a downgrade. All three full image uploads were disposed, three 1024² replacements appeared, and the template and room target were released. Art including the cargo mask then measured 17,301,508 bytes.

## Reading the measurements

Each cold visit uses a new browser context at the upstairs pedestal. Ten more visits use the final context, with the first five used for warm timings. Every visit includes opening the captain’s log, then returning to the Sky Room and waiting until the model can be entered again. The browser process, localhost server and OS caches survive between contexts.

The resource entries separate request-to-first-byte and response transfer for each WebP. A transfer size of zero indicates cache reuse. Decode is the longest image decode. CPU construction adds the deck worker, foreground assembly and first update **within each visit**. These timings include scheduled-out time. Preparation overlaps decode with the worker.

Readiness includes the first offscreen draw and excludes the glass crossing. The draw includes updates and uploads. The narrower submit interval measures CPU submission of the ship foreground. The completion interval starts at submission and ends when an animation-frame poll first sees its GPU fence signalled, so it includes queued work and polling latency. Arrival marks the controllable frame. The input sample checks the unlocked state immediately afterwards. The loading gap measures the longest pause between animation frames from request through readiness.

The walk feeds the ordinary walker forward and strafe input along the rail between stations 13.5 and 22.5, turning and tilting between the planks and skylight. After 90 display intervals to settle, it records at least 30 seconds between actual rendered steps, including long intervals. Fixed tiers isolate the cost of each mode. The adaptive pass leaves the downward-only meter free. The peak work for the walk need not occur at the same instant for calls and triangles.

The 13 destinations, live roof and berth doorway use the same viewport. Counters reset once before each frame. The report checks the sum of all render submissions against the frame total. A room outside the ship’s visible openings can be skipped. The glass pass draws once when used, independently of the number of stern windows.

Geometry counts the attribute and index payload for ship meshes, temporary furniture replacements and the glass quad, excluding reused cabin attributes and CPU scratch space. The separate `templateBytes` figure counts the worker buffers cached by a full-tier cabin. Static attributes share this storage on the CPU. Texture estimates assume RGBA8 and include generated mip levels. The separate target estimate allows four bytes each for colour and packed depth/stencil. These figures exclude driver overhead and the existing cottage.

The repeated-return check samples renderer counts, counts browser listeners after garbage collection, watches target disposal, timer registrations from ship modules and panel cleanup, and counts emitted sound cues before mixing. A warm worker time of zero means the cabin reused its deck template.

## Reproduce

With the temporary database server on port 4190, quit other active rendering tasks and run the following from the repository root. Supply an installed browser path if needed.

```sh
caffeinate -di env SKY_GPU=metal SHIP_VALIDATION_DIR="$(mktemp -d)" \
  BROWSER_EXECUTABLE="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  node scripts/check-ship-browser.mjs --profile
```

The optional `--smoke` flag exercises a short version of the harness and writes a separate `smoke.json`. Its two-second walks are unsuitable for performance decisions. During development, one smoke run overwrote the frame array with the sample count. The next found an uninitialized cue list in the light-tier probe. Both were corrected and the three fixed tiers passed the short exercise. The measurements here come from the first complete isolated run on the integrated renderer.
