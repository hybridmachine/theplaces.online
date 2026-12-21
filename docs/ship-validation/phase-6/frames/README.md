# The Celestial · moored storyboard review

**Initial review.** See [the seven revisions and current scores](../sightlines/README.md) for the follow-up.

Open a frame number to compare the original illustration, the full desktop render and an emulated phone. Below each are two side steps, a reverse view and the desktop plain tier. The camera uses the walking field of view. The knot in 03 uses the actual crossing path, and 18 uses the sounding glass. Step out of those views before moving sideways. The phone shows the whole 390 × 844 canvas. Interface controls are omitted to make the picture easy to compare.

[Original plates](../../../storyboards/celestial.html) · [Acceptance sheet](../../../superpowers/plans/2026-12-18-celestial.md#storyboard-acceptance-sheet) · [Frame data](frames.json) · [Eight action pairs](pairs.jpg)

## Reading the scores

C means convincing in the ordinary visit, P means partial and M means missing. Read across for composition and silhouette, material and joinery, light and contact, signs of use, then action and continuity. The proposed gate requires convincing composition and action, at least four Cs in total, no missing element and the same focal objects, orientation and operation on plain. An illustration supplies the design reference. Only controlled renders are compared numerically.

| Frame | Composition | Materials | Light | Use | Action | Visible difference and owner |
| --- | --- | --- | --- | --- | --- | --- |
| [01 Doorway](01.jpg) | C | C | P | C | C | Sky Room lighting could pick out the pedestal with a longer band of skylight on the rug. |
| [02 Bottle](02.jpg) | C | C | P | C | C | Miniature glass needs a clearer rim highlight, especially at the neck. |
| [03 First crossing](03.jpg) | P | P | M | C | C | Miniature joinery needs a distinct gilded stern and more readable quarter lights. The first crossing shows the broadside and a dark pane. Give the pane an initial amber glow while preserving a visitor’s choice to close it. |
| [04 Gangway](04.jpg) | C | C | P | C | C | Deck lighting needs stronger sail shadows on the knot and rail. The telescope shares the eye with the bell. Pan to see the cushions. |
| [05 Helm](05.jpg) | P | C | P | C | C | Weather deck layout should bring the longboat into view beside the mast. The wheel and needle are clear but the mast fills the central sightline. Deepen contact shade under the rig. |
| [06 Port](06.jpg) | P | C | C | P | C | Rigging needs a local run of pins and used coils under the picture. Both gauges are visible. The working bank is across the deck. |
| [07 Bow](07.jpg) | C | C | P | C | C | Bow lighting could carry more contrast from the wax rim to the drum. On the phone pan left for the bell. |
| [08 Lookout](08.jpg) | P | C | C | C | C | Lookout layout should expose the quilt beyond the stitched sail. The telescope is easy to pick out here. The quilt needs a separate pan. |
| [09 Cabin](09.jpg) | P | C | P | C | C | Stern layout needs a clearer view of the globe from the doorway. Its top barely clears the sill and the desk sits at the edge. Soften the bright patch on the berth. |
| [10 Chart](10.jpg) | C | C | P | C | C | Chart room lighting could show more relief at the edge of the tracing. The star plate, dividers, pins and open clock box stay readable. |
| [11 Study](11.jpg) | C | C | P | C | C | Cabinet lighting should catch the edges of the jars. The blue ties and nautilus stand out against the brass lens. |
| [12 Mess](12.jpg) | C | C | C | P | C | Mess dressing needs more evidence of breakfast around the spare place. The grating lights the bench. Approach the table for the blue cup. |
| [13 Galley](13.jpg) | C | C | P | C | C | Galley lighting could strengthen the stove glow and steam against the copper. The peel, kettle and serving hatch read together. |
| [14 Berths](14.jpg) | P | C | P | C | C | Berth layout stacks two hammocks directly beside the window. Stagger their depth and let the lamp bring out the pierced stars. The dog and striped throws survive the tighter space. |
| [15 Workshop](15.jpg) | C | C | P | C | C | Workshop lighting could cast the chisel shadows across the panel. The shavings and pencil lead to the wheel. Lift the cover to follow the cords. |
| [16 Stores](16.jpg) | P | C | C | C | C | Hold layout needs a view along dark ribs and casks behind the lit crate. Even opened, the model sits low behind the lip. The [working view](../../phase-5/crate-ship.jpg) reveals it. |
| [17 Well](17.jpg) | C | C | C | P | C | Hold dressing needs clearer marks where the line enters the plinth. The reel feeds under the deck to keep the path clear. |
| [18 Second sounding](18.jpg) | C | C | C | C | C | The guide, red knot, solid lead and fainter double separate on both layouts. The second descent leaves the first lead in place. |
| [19 Lantern](19.jpg) | C | P | C | C | C | Lantern metalwork needs more definition at the shutter edges. The warm core stays distinct against the cool pane. |
| [20 Answer](20.jpg) | C | C | P | C | C | Painting lighting could make the long reply clearer at 1×. Follow the light from the stern through the glass. The port view here is a controlled comparison with 06. |
| [24 Return](24.jpg) | C | C | P | C | C | Miniature lighting needs more reflected blue on the glass. The amber pinprick survives on the same pedestal mark as 02. |

**Keep boarding opt-in.** Fourteen of 21 meet the proposed threshold. Review 03, 05, 06, 08, 09, 14 and 16 again after the fixes above. These compare the whole moored ship to the illustrated scenes. The earlier first-visit review scored a shorter playable walk. In particular the light on a later crossing does not qualify the first encounter. Plain retains the focal objects visible on full at the same walking marks, including the same omissions. The phone needs a pan to see both ends of the bottle, both gauges or the full width of the wheel.

## What the run measures

Chrome 159.0.8154.110 on Metal recorded 279 views without page or console errors. Full at 1000 × 600 has 207 entries. Plain at 1000 × 600, emulated touch plain at 390 × 844 and light at 1440 × 810 have 24 each. Only the three illustrated passes retain images. The earlier 274-view pass also passed. Adding four shots of the open crate and one of reboarding changed the stores and pair sheets. All other sheets matched byte for byte.

Full samples the approach in 15 walking increments and turns through 24 angles on each of the weather deck, lookout, living deck and hold. Both sides of each mark use five 100 ms walking steps with collisions. Six of 42 moves fell below 0.69 m of the intended 0.70 m, as short as 0.511 m at the Sky Room door. No angles were skipped. In 16 the side views follow opening the ship crate. In 18 they follow leaving the glass at full payout.

The displayed clock stays at 1,234 seconds with the named light study. After waiting for a rendered step the suite advances draws synchronously and steps controls separately. Each frame records its standing pose, rendered eye, tier, shader status, visible cells where applicable and live panes. The zero-based `drawn` and `controls` indices point into the corresponding top-level tables in [frames.json](frames.json). Drawn names identify submitted mesh batches, which may group many objects. A lens changes the rendered eye independently of the saved standing pose.

Two redraws of each of 12 selected views gave **24 exact RGB matches** before JPEG encoding. These include the two zoom settings. The following differences count changed pixels out of 600,000 for the six controlled changes in [the pairs sheet](pairs.jpg).

| Change | Pixels |
| --- | ---: |
| Glass stop to full payout | 7,560 |
| Painted ship before and during its answer | 1,639 |
| Stern glass at 1× and 3× | 599,959 |
| Eased and drawn sail over the mess | 58,139 |
| Tea moved to the serving hatch | 38,808 |
| Night pedestal with the shade open and closed | 28 |

The first two rows of the sheet are illustrative. The first crossing is at dusk and reboarding at night. The stores show a closed crate, then the same stance after opening it. The comparison at port for 20 holds the reply while changing stations. A visitor sees the answer from the stern or through the glass before it fades. See the [continuous signal visit](../../phase-2/README.md), [rig controls](../../phase-3/README.md), [rooms and tea](../../phase-4/README.md) and [sounding sequence](../../phase-5/README.md) for the prior interaction evidence.

Run `SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.mjs --frames` against a disposable world. The script creates the 21 sheets, `pairs.jpg` and `frames.json`. Recheck the scores and numerical differences before replacing retained evidence. Frames 21–23 are reserved for the night crossing.

The integrated run also rendered all 233 aboard views with visibility optimizations disabled. All matched exactly on RGB, including the 96 angles in the four turns. The comparison excludes the approach, crossing and return shots in the cottage. See [the earlier trial differences](../trials.json).
