# The Celestial · The living deck

[Project](https://github.com/users/hybridmachine/projects/13) · [Phase 4](https://github.com/hybridmachine/theplaces.online/issues/69) · [Storyboard 09–12](../../storyboards/celestial/plate-3.jpg) · [13–14](../../storyboards/celestial/plate-4.jpg) · [Measurements](browser-results.json)

Add `?ship=1`, approach the bottle upstairs and choose **Step aboard**. Follow the blue rail down one flight. Walk aft for the great cabin or forward for the chart, specimens, tea and hammocks. Tap the fitting or use the nearby button. **Back**, **Stand up** or Escape returns you to your standing position.

| From the doorway | Looking back |
| --- | --- |
| ![09 · The captain’s five windows and compass rug](09.jpg) | ![Great cabin looking back](09-reverse.jpg) |
| ![10 · Chart room and star plate](10.jpg) | ![Chart room looking back](10-reverse.jpg) |
| ![11 · The naturalist’s green cabinet](11.jpg) | ![Study looking back](11-reverse.jpg) |
| ![12 · Table by the lightning scar](12.jpg) | ![Mess looking back](12-reverse.jpg) |
| ![13 · The galley stove and hatch](13.jpg) | ![Galley looking back](13-reverse.jpg) |
| ![14 · Two hammocks beside the dog portrait](14.jpg) | ![Berths looking back](14-reverse.jpg) |

## 4A · Great cabin

Approach the [desk](desk.jpg). Follow the ribbons to the [first](log-1.jpg), [second](log-2.jpg) and [third](log-3.jpg) entries, then [fit the blue glass](island.jpg). Sit and close each shutter separately. Compare [one](shutter-1.jpg), [two](shutter-2.jpg), [three](shutter-3.jpg), [four](shutter-4.jpg) and [five](shutter-5.jpg). Rays from the seated eye also check every window in all 32 combinations. The [full dusk visit](../phase-2/README.md) was repeated on both layouts, including the signal and return.

| From the cushion | Middle shutter closed |
| --- | --- |
| ![The seated view](cushion.jpg) | ![One shutter closed](shutter-3.jpg) |

## 4B · Chart room

At the [chart table](chart-table.jpg), choose **Lay a tracing**. Six presses of −5° bring both rings to their pins. Try the continuous slider, then lift the sheet. Large print shows the [quilt coast](phone-coast.jpg), [depths around the Brass Eye](phone-depths.jpg) and [night passage](phone-night.jpg) at phone width. Only the chosen sheet persists between visits.

| 30° clockwise | Registered | Lifted |
| --- | --- | --- |
| ![Offset](offset.jpg) | ![Matched](matched.jpg) | ![Pins exposed](lifted.jpg) |

| Actual quilt seen past the eased sail | Sky Room telescope |
| --- | --- |
| ![The quilt is partly behind the sail](quilt.jpg) | ![The Great Brass Eye at 3×](eye.jpg) |

## 4C · Naturalist’s study

At the [cabinet](cabinet.jpg), find the gilt inside the [nautilus](nautilus.jpg). Choose **Magnify**, then **Use lamp**. Read each card or choose [Drawing](drawing.jpg) for a flat inspection. Return at [dusk](water-dusk.jpg) to find three glowing swimmers in the drop.

| Specimen and card back | Daylight | Lamp |
| --- | --- | --- |
| [Thread](phone-thread-card.jpg) | ![Twisted rope](thread.jpg) | ![Thread lit](thread-lamp.jpg) |
| [Gilt](phone-gilt-card.jpg) | ![Gilt](gilt.jpg) | ![Blue stroke](gilt-lamp.jpg) |
| [Water](phone-water-card.jpg) | ![Water](water.jpg) | ![Drop lit](water-lamp.jpg) |

## 4D · Mess

Compare the light on the table after easing and drawing in the mainsail. **Take the empty place**, find the [blue cup](hook.jpg), open the [leaf](leaf.jpg) and set the cup in the ring. Open the drawer and wind the music box. The moving holes, sound and highlighted notes follow the same six pitches. The strip works muted.

| Eased | Drawn in |
| --- | --- |
| ![Sunlight under the grating](mess-ease.jpg) | ![Shifted patch of light](mess-draw.jpg) |
| ![The spare place set](cup.jpg) | ![The music box playing](playing.jpg) |

## 4E · Galley

At the [stove](stove.jpg), choose [Brew watch tea](brew.jpg), then [mint](mint.jpg) or [orange peel](orange.jpg). Leave during a pour and you can start again. Once pushed, the tray finishes its trip even if you walk away. Look through the [hatch](served.jpg) or [check the phone view](phone-served.jpg). **Refill** brings back the same tray. The unseen crew’s return is planned for Phase 5.

| Galley | Mess |
| --- | --- |
| ![Pouring into the pot](pouring.jpg) | ![One tray on the sill](tray.jpg) |
| ![Mint in the eighth cup](filled.jpg) | ![Orange tea served for seven](seven.jpg) |

## 4F · Crew berths

Pass the [dog portrait](portrait.jpg) and lie in the lower of the [hammocks](hammocks.jpg). The lamp shines through seven openings in the canvas. Choose **Still hammock** to stop swaying. [Reduced motion](phone-night-stars.jpg) starts still. **Stand up** returns immediately, without changing the shared clock.

| Day | Night |
| --- | --- |
| ![White stars and stitched crescent](stars.jpg) | ![Amber stars under the canopy](night-stars.jpg) |

## What was measured

Chrome 159.0.8154.110 on macOS with Metal recorded 65 full desktop views at 1250 × 810 and 64 plain, reduced-motion touch views at 390 × 844. The phone was emulated. The living deck run uses fixed valid walking positions and a fixed displayed time for comparison, then operates the controls by keyboard or touch. The report lists all 129 views and identifies the 66 retained JPEGs. The dusk runs and the two keyboard and two touch circuits cover travel separately. Both touch routes took 30 taps. The 87 comparisons with and without room culling had zero changed pixels. No browser errors were reported.

| Entry | Desktop calls | Desktop triangles | Touch calls | Touch triangles |
| --- | ---: | ---: | ---: | ---: |
| 09 | 72 | 236,497 | 62 | 233,613 |
| 10 | 83 | 249,792 | 57 | 238,525 |
| 11 | 81 | 258,894 | 42 | 220,618 |
| 12 | 169 | 310,590 | 85 | 249,787 |
| 13 | 88 | 260,713 | 34 | 209,865 |
| 14 | 148 | 590,712 | 120 | 567,064 |

Counts include all passes. The most expensive desktop view by triangles was the working distance at the hammocks with 590,944. The corresponding touch view reached 567,110. The mess and forward berth views exceed the initial desktop targets of 120 calls and 250,000 triangles. Keep the ship opt-in pending the release performance pass and physical device testing.

Use the repository’s Playwright setup. Start the temporary server in one terminal and run each check in a second.

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 node src/server.js
```

```sh
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.mjs --living-deck
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.mjs --actions
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.mjs --circuits
```
