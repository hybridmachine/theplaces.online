# The Celestial · seven revised views

[Project](https://github.com/users/hybridmachine/projects/13) · [Release checklist](https://github.com/hybridmachine/theplaces.online/issues/106) · [First review](../frames/README.md) · [Action comparisons](pairs.jpg)

**The seven revised views meet the visual criteria.** This brings the moored chapter to 21 of 21 in the storyboard review. This review preceded [loading improvements](../loading/README.md) and [default boarding](../release/README.md). Scores are a visual assessment. The pixel comparisons below test rendering consistency.

[![The five stern lights, floor globe, writing desk and berth from the cabin door](09.jpg)](09.jpg)

## Compare the views

Open a new sheet for the illustration, desktop, emulated phone, both sidesteps, reverse and plain. The [original rubric](../frames/README.md#reading-the-scores) requires convincing composition and action, at least four convincing scores overall, no missing element and consistent focal objects on plain. C means convincing and P means partial.

| Before → now | Composition | Materials | Light | Use | Action | What to look for |
| --- | --- | --- | --- | --- | --- | --- |
| [03](../frames/03.jpg) → [Miniature](03.jpg) | C | P | C | C | C | Eleven recessed panes wrap the gilt stern. Three face the crossing. The carving is simpler than the plate. The phone centres the knot and star, so inspect the stern from the pedestal first. |
| [05](../frames/05.jpg) → [Helm](05.jpg) | C | C | P | C | C | The [longboat](longboat.jpg) sits to starboard of the mizzen with round supports. It reaches the right edge on phones. Contact shade is still soft. |
| [06](../frames/06.jpg) → [Port rail](06.jpg) | C | C | C | C | C | Six pins, three worn hanks and dark bindings sit below the storm painting. The new pins stow spare line. The working trim remains at the mainmast. |
| [08](../frames/08.jpg) → [Lookout](08.jpg) | C | C | C | C | C | The reefed topsail clears the quilt, blue cushions and wall charts. Pan towards the telescope or choose Eye through the spyglass. |
| [09](../frames/09.jpg) → [Great cabin](09.jpg) | C | C | P | C | C | The globe rises above the sill alongside the open log. The berth uses unbleached canvas. The desk lamp still washes some colour from the pages. Pan on a phone to see the desk. |
| [14](../frames/14.jpg) → [Berths](14.jpg) | C | C | C | C | C | The higher hammock hangs farther outboard, tipped towards the doorway. Look through its seven holes from the [lower hammock at night](night-stars.jpg). |
| [16](../frames/16.jpg) → [Stores](16.jpg) | C | C | C | C | C | Ribs and two stacks of casks flank the boxes. Open the middle crate to raise the [model](phone-crate-ship.jpg) on a brass cradle. The ship and telescope traded places. Pan to see the casks on phones. |

## Where the eye stands

All seven marks retain their original positions, 75° vertical field of view and 1:150 mapping to the live Sky Room. At 08 the original heading looked straight past the quilt even with the canvas removed. Both the actual ladder arrival and the lookout station now face the quilt. The [comparison pairs](pairs.jpg) include the original telescope heading and the climb arrival. The raised yard and shortened sail also appear on the miniature. The globe’s equator is 1.10 m above the Sky Room floor, up from 0.84 m. The log, lamp, drawers, weight and pick target moved one metre aft. The desk and floor globe keep their original footprints.

The 16 sheet shows the raised ship. The pairs include the closed and open crate from the same spot. The cradle waits for the lid to turn halfway, then rises 23.6 cm. Stencil numbers and saved settings are unchanged. The [portrait inspection](portrait.json) now steps back enough to include the cork and the lit stern.

## Validation

The [frame run](frames.json) recorded 289 views, with 211 full at 1000 × 600 and 26 each on desktop plain, emulated 390 × 844 plain and 1440 × 810 light. The full run includes 96 turn angles. All 241 aboard views matched the unculled render pixel for pixel. All 24 repeated draws matched. Six side steps shortened at collisions, including the 0.584 m lookout step. The 95 changed pixels between the night pedestal views belong to the shade comparison. The dusk crossing and night return are illustrative.

The [keyboard walk](keyboard.json) and [two 30-tap routes](touch.json) completed both stair circuits. All [88 visibility pairs](views.json) matched, reaching at most 120 calls and 235,611 triangles with culling. The [depth scan](depth.jsonl) found zero exposed overlaps at 2,393 valid eyes in each of the resting, open and moving configurations. Its first run caught 36 competing triangle pairs on the flat boat supports in each configuration. Round bolsters now meet the keel. The scan samples walking positions and three control states.

All [19 recovery cases](recovery.json) passed. All [16 unboarded comparisons](baseline.json) matched with the ship switch off and on. The action run returned with the lamp lit on keyboard and closed on touch. An early check assumed the old dark first approach. Another switched from night to dusk on reboarding, which correctly restored the live light. The final test checks a closed return in the same study and verifies the independent live setting when switching studies.

## Walking and loading

[Profile data](profile.json) · [Earlier measurements](../performance/README.md)

The isolated walk ran for 30 seconds per setting in Chrome 159.0.8154.110 on Apple M1 with ANGLE Metal at 1440 × 810, pixel ratio one. No walk stalled for more than 100 ms. The two maxima in the last columns need not be from the same frame.

| Requested tier | Median fps | p95 interval (ms) | Longest (ms) | Peak calls | Peak triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full | 30.03 | 34.0 | 34.3 | 113 | 237,666 |
| Light | 30.03 | 34.0 | 34.4 | 111 | 237,344 |
| Plain | 30.03 | 34.1 | 52.4 | 111 | 237,344 |
| Adaptive | 30.03 | 34.0 | 34.4 | 113 | 237,346 |

Five cold loads and ten returns exercised the real boarding path. Medians use the five cold visits and the first five returns, matching the earlier method. Stages can overlap. The immutable deck template takes 24,743,472 bytes. Return visits used it without restarting the worker.

| Median (ms) | Cold | Return |
| --- | ---: | ---: |
| Deck worker | 148.0 | 0 |
| Main-thread assembly | 109.7 | 78.7 |
| Construction and first update | 277.9 | 93.7 |
| First draw | 340.8 | 128.5 |
| Offscreen submission | 111.6 | 102.2 |
| Ready | 697.2 | 340.7 |
| Longest gap while loading | 359.3 | 146.4 |

Cold construction increased from 228.1 ms in the previous run and exceeded the 100 ms target. Both assembly medians exceed the 8 ms work-slice target. The worst single cold gap was 423 ms. The measurements are separate runs, so they cannot isolate the cost of the new geometry. Leave loading and enablement open on the project.

## Sky Room check

The [queued Sky Room sample](sky-room.json) exceeded the 35 ms target. Three fresh daytime entries through the cottage door measured 41.5, 39.7 and 36 ms. To check the cost of the new miniature and globe, a follow-up alternated the four affected cabin modules between 8a68da5 and this revision in three ABBA blocks. Each entry used a fresh 1440 × 810 page on full detail and the same daytime walk, then read the Sky Room furniture set after completing the build. The original median was 37.85 ms and the revised median was 38.45 ms. Both versions used eight meshes with no missing pieces. Both exceeded the target on this machine. This was a focused repeat of the room measurement. The full cottage regression matrix remains part of release qualification.

## Reproduce

Use the [disposable preview instructions](../README.md) and a separate output directory for each run. The ship browser modes used here were `--frames`, `--circuits`, `--actions`, `--review`, `--weather-deck`, `--living-deck`, `--hold`, `--study-only`, `--recovery`, the unflagged baseline and an isolated `--profile`. Run `node scripts/check-ship-depth.mjs` for the three geometry scans. The portrait close-up was repeated with the hold suite’s touch driver after adjusting its distance.
