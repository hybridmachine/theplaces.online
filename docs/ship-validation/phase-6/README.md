# The Celestial · moored release review

[Phase 6](https://github.com/hybridmachine/theplaces.online/issues/71) · [First review](frames/README.md) · [Seven revised views](sightlines/README.md) · [Performance](performance/README.md) · [Recovery](recovery/README.md)

**Keep boarding opt-in.** Open the cottage with `?ship=1`, walk upstairs and face the glass. Use **Step aboard** at the pedestal. A saved place may take you straight back to the ship. **Return to Sky Room** leaves from any deck.

## What still needs work

The [first comparison](frames/README.md) qualified 14 of 21 views. The [seven revised views](sightlines/README.md) now meet the visual criteria. The [boarding follow-up](loading/README.md) meets the construction, assembly and warm readiness targets on the review Mac. Track default enablement and the remaining release checks in [#106](https://github.com/hybridmachine/theplaces.online/issues/106). Sailing belongs to a later chapter.

[![The taller globe and the open log from the cabin door](sightlines/09.jpg)](sightlines/09.jpg)

## Original qualification run

The figures below describe the first review. See [the boarding report](loading/README.md) for current costs, walking routes and visibility checks.

## Draw only what the eye can reach

The mapped cottage camera still moves with the visitor at 1:150. A line of sight into another cottage room must pass through the Sky Room door. The renderer tests the door edges from the mapped eye and excludes stationary landscape below the lowest ray through the roof. Weather, trees and the actual sky remain live. On the ship, batches keep their original triangle order. Each run of 64 triangles has its own bounds. Moving surfaces refresh those bounds and working hardware keeps its own range. The enclosed hold can skip the outside pass when there is no way to see through an opening.

The [early trials](trials.json) preserve failures. The first version changed one pixel on the lower B flight. All stairs now keep their background. A later version changed 29 pixels on the quarterdeck and 210 in a turn. The windlass owns the chain payout, so the optimizer now leaves hardware indices alone. Adding the side views caught a single pixel in a cabin turn and another at the well. Both areas retain the background. A test looking down from the quarterdeck also protects the outside faces of the raised shutters.

The [unboarded comparison](baseline.json) matched all 16 cabin canvas hashes. Switching between `ship=0` and `ship=1` left the daybed view at 41 calls by day and 43 at night. The [room study](study.json) includes a portrait pan, the live skylight, injected optics failure and return to the telescope. All browser runs use a disposable world and the installed Chrome on Apple M1. Phone measurements use emulation.

## Walking the decks

The [keyboard walk](keyboard.json) took Stair A down and B up, then B down and A up. The visitor reloaded halfway up A, climbed to the lookout and returned to the pedestal. Both [touch routes](touch.json) reached the weather deck in 30 taps each at 390 × 844.

| Upper flight of Stair A | Back on deck |
| --- | --- |
| ![Looking down Stair A](touch-A-upper.jpg) | ![Returning to the weather deck](touch-weather.jpg) |

All [88 pairs](views.json) matched pixel for pixel at 1000 × 600, including the 13 destinations, all four flights and the [raised shutters from above](shutters-above.jpg). The highest call count dropped from 185 to 120 and the highest triangle count from 617,091 to 229,661. The two original peaks came from different turns. With visibility checks on, both peaks were on the upper flight of B. The [timed walk](performance/README.md) covers a larger viewport and a moving view through the live skylight.

## Recovery and access

The [19 browser scenarios](recovery/README.md) exercise cancelled loads, failed imports and materials, a missing telescope, blocked storage, a second tab, WebGL loss and the public opt-outs. The spyglass now leaves out missing landmarks. The sound warning sits above the controls. The checks use keyboard and touch events, accessible names and descriptions, and simulated visibility and focus loss. They do not establish physical phone or screen-reader compatibility.

## Cottage regressions

[The initial run and repeat](regressions.json) keep the results separate. The space suite passed 225 of 226 checks. Check 116 built the Sky Room in 34 ms at the median with eight meshes and all five rooms in 77.7 ms. Check 118 measured 0.159 of a yard frame by day and 0.161 at night. Both increased by 0.013 over the 4d fixture with eight more calls.

Check 119 missed the +0.010 limit at the living room’s night pose by 0.002. It measured +0.012 across 24 pairs with 54 calls on both versions. All other ground-floor poses passed. Repeating only `s0-night` against `&furnish=4d` in isolation measured −0.005 across 48 pairs. The repeat used the same `measureAbba` helper and pose, eight loads instead of four and six rounds per load. There were no page errors. This repeat covers one pose.

All 53 Keep 3D checks passed after supplying the missing test tool Sharp 0.34.5 in a temporary directory. All 24 sound checks, 12 standalone telescope checks and 1,202 Node tests passed.

## Reproduce

Run from a clean checkout with Node 24 or newer and Playwright available. The Keep suite also requires Sharp. Start the server in a separate terminal with `A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start`. Keep other GPU workloads idle for timings. Set `BROWSER_EXECUTABLE` if Chromium is installed separately. On the review Mac we used `SKY_GPU=metal`.

```sh
OUT="$(mktemp -d)"
export SKY_PREVIEW_URL=http://127.0.0.1:4190
export SPACE_VALIDATION_DIR="$OUT/space" INTERIOR_VALIDATION_DIR="$OUT/interior"
export OAK_VALIDATION_DIR="$OUT/oak" KEEP_VALIDATION_DIR="$OUT/keep" SOUND_VALIDATION_DIR="$OUT/sound"
for mode in study frames recovery circuits profile; do
  SHIP_VALIDATION_DIR="$OUT/$mode" node scripts/check-ship-browser.mjs "--$mode" || break
done
ABBA_PAIRS=4 node scripts/check-space-browser.mjs
node scripts/check-telescope-browser.mjs
KEEP_3D=1 node scripts/check-keep-view-browser.mjs
node scripts/check-sound-browser.mjs
```
