# The Celestial · Walking the three decks

**Phase 1 archive.** See [the first playable visit](../phase-2/README.md) for current controls, visual comparisons and timing.

[Phase 1](https://github.com/hybridmachine/theplaces.online/issues/66) · [Sections](../sections.svg) · [Clearances and reachability](../sections.json) · [Storyboard](../../storyboards/celestial.html) · [Phase 0 archive](../README.md)

Open the 3D cottage with `?ship=1`. Walk up to the bottled ship in the upstairs Sky Room and choose **Preview the Celestial**. You start at the red knot, facing the telescope. Drag or use the arrow keys to look. Use WASD, or tap clear planks and individual stair treads within sight. Walk up to the ladder at the mainmast for **Climb to lookout**. Come back to the ladder to descend. **Back to Sky Room** or Escape returns you to the pedestal.

![View between the sails from the mainmast lookout](04.jpg)

Try a circuit. Face the bow with the cork ahead. The two stairs are to port, on your left. Follow the blue handrail and star aft at A, turn back on the living deck landing, then go down again to the workshop. Pass the cargo on your way forward. From the sounding glass, come back to the pale rail at B and climb both flights. On the next pass, stop at the living deck and look through the serving hatch in the galley.

The table settings, tools and fittings mark future interactions. Only walking, looking, climbing, returning and same-tab reload are included here. The live room and the smaller model share the revised sail cut. No boarding sequence, crew events or voyage is enabled.

## Destinations

These are canvas captures in Chrome at 1000 × 600. Numbers follow the deck guide. The [paired view log](views.json) gives the position, direction, rooms drawn and rendering cost at every sample.

| Deck and cabin views |  |  |
| --- | --- | --- |
| 01 · Quarterdeck | 02 · Main deck | 03 · Forecastle |
| ![Helm and mizzen](01.jpg) | ![The red knot and telescope](02.jpg) | ![Windlass and neck](03.jpg) |
| 05 · Great cabin | 06 · Chart room | 07 · Naturalist’s study |
| ![Five stern lights](05.jpg) | ![Chart table](06.jpg) | ![Field case](07.jpg) |
| 08 · Mess | 09 · Galley | 10 · Crew berths |
| ![The laid table](08.jpg) | ![Looking across the stove](09.jpg) | ![Two bunks](10.jpg) |
| 11 · Carpenter’s workshop | 12 · Stores and cargo | 13 · Sounding well |
| ![Workbench](11.jpg) | ![Lit crate](12.jpg) | ![Sounding glass](13.jpg) |

[04 · Mainmast lookout](04.jpg) is pictured above. Compare the [ladder from below](ladder.jpg) and the [end of the bowsprit net](net.jpg).

## Fit and movement

![Deck plans, section cuts and stair schedule](../sections.svg)

The open stairs reverse beside one another. Each flight has 13 rises of 188.46 mm and 12 goings of 230 mm. The 300 mm extension at the end of each cut keeps the low edge away from the visitor’s head. The weather deck steps up at both ends. A 1.50 m wide guarded net continues to station 43 m.

| Measurement | Result |
| --- | --- |
| Clear passage and level landing | 1.20 m each |
| Narrowest of 11 doorways | 1.30 m |
| Clear upper and lower flights | 1.10 m and 1.05 m |
| Headroom below cuts and beams | 2.162 m and 2.20 m |
| Passage samples at heights 0.90, 1.60 and 2.10 m | 10,818 per slice |
| Minimum rig clearance over deck and lookout at 45 trims | 2.518 m and 2.870 m |
| Reachable 10 cm grid points at 0.50 m and 0.90 m body widths | 59,959 and 49,788 |

At the 0.28 rad trim limit the minimum overhead clearances are 2.668 m on the weather deck and 7.070 m at the lookout. At 0.72 rad they are 2.518 m and 2.870 m. The [sweep](views.json) includes all intermediate samples.

Both floods from the knot reach all 13 destinations and all 14 action stances, including the lookout return. The doors stand open. Seven drawer envelopes reserve their extended space and the anchor travels outboard. The section checks sample 21 positions of those envelopes. The displayed rig is fixed. The trim sweep samples the shared geometry offline.

* [Keyboard log](keyboard.json) · Each direction covers 87.94 m in plan, 19 legs and 378 movement frames using Shift and WASD. The browser uses real key events with elapsed steps capped at 100 ms. A reload on A-upper at (8.78, 1.61) retained the surface, position and view. The visitor climbed and descended the lookout, then returned to the same Sky Room spot.
* [Touch log](touch.json) · Chrome emulated a 390 × 844 touch viewport. Each circuit used 30 taps with drags to aim. See [the upper flight](touch-A-upper.jpg) and [return to the rail](touch-weather.jpg). These are input tests on a desktop GPU.
* The picker checks the closest rendered face and then validates each walking segment. Unit tests cover rails, cloth, ceilings, furniture, cross-deck taps, reversing on a flight, diagonal entry and overlapping saves. Clearance tests cast 1,176 rays up through the built stair openings.

## Sightlines and cost

| A · Blue rail | B · Pale rail |
| --- | --- |
| ![A upper](A-upper-0.5.jpg) | ![B upper](B-upper-0.5.jpg) |
| ![A lower](A-lower-0.5.jpg) | ![B lower](B-lower-0.5.jpg) |

| Through the serving hatch | Reverse view |
| --- | --- |
| ![Galley into mess](serving.jpg) | ![Mess into galley](mess-hatch.jpg) |

| Weather deck | Living deck |
| --- | --- |
| ![Grating above mess](mess-grating.jpg) | ![Grating above cargo](cargo-grating.jpg) |

Room groups are built before entry. Visibility follows openings with a conservative screen-space rectangle. The shell and both ends of an occupied stair remain available. At fixed daylight, all **87 pairs** matched with zero differing RGB pixels. The suite checks 13 destinations, five positions per flight, six detail views and four 12-step turns with a shifting eye. It compares the drawing buffer before JPEG compression. The paired poses are scripted separately from the input runs.

Culling reduced calls in 33 pairs, saving 49 of 5,759 total calls. The hull and live room account for much of the cost. In the [1440 × 810 regression run](study.json), the full rail view used 135 calls and 224,192 triangles. The full skylight view used 104 and 525,462. The later goals of 120 calls and 250,000 triangles still need work. These checks establish visibility at sampled poses. Sustained frame rate and physical phone performance remain unmeasured.

The [cabin regression](baseline.json) matched 16 enabled and disabled views before entry. This compares the updated miniature with itself under both flags. Both tiers recovered to the pedestal after a forced room failure and the telescope reopened. The regression logs name intermediate captures that can be regenerated locally.

## Trim repair

Look along the right edge of the serving hatch. The wall boards used to reach the inside face of the gold lining. As the camera moved, patches of blue showed through. The boards now end inside the casing and the brass bands replace short sections of wood.

| Before | After |
| --- | --- |
| ![Blue and gold alternate along the right jamb](trim-before.jpg) | ![Continuous gold lining beside the hatch](trim-after.jpg) |

The [close view and visibility results](trim.json) record the camera position and the rerun of all 87 pairs. The [mesh tests](../../../test/ship-render.test.js) also check the exposed faces from both approaches to every door and the hatch, plus deck steps, stair edges and the undersides of the gratings.

## Reproduce

Use separate terminals with the development Playwright installation. The recorded run used Chrome 159 on Apple M1 with Metal. Set `BROWSER_EXECUTABLE` to the Chrome binary and `SKY_GPU=metal` on a Mac to reproduce that configuration.

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
```

```sh
node scripts/ship-sections.mjs
node --test test/ship*.test.js
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.mjs --circuits
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.mjs --study
```

The first command regenerates the tracked section drawing and measurements. Select one input or view suite with `--keyboard-only`, `--touch-only` or `--views-only`.
