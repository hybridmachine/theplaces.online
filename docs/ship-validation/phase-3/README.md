# The Celestial · Working weather deck

[Project](https://github.com/users/hybridmachine/projects/13) · [Phase 3](https://github.com/hybridmachine/theplaces.online/issues/68) · [Storyboard](../../storyboards/celestial/plate-2.jpg) · [Measurements](browser-results.json)

Add `?ship=1`, approach the bottle in the upstairs Sky Room and choose **Step aboard**. Follow the blue stair rail aft to the wheel or the ivory rail forward to the watch bell. Named controls appear within reach. Select the fitting itself or choose its button. Use **Back** or Escape to leave a close view.

| 05 · Quarterdeck | 06 · Looking to port |
| --- | --- |
| ![The wheel, mitten and compass facing the rig](05.jpg) | ![The storm painting and gauges through the lines](06.jpg) |
| **07 · Forecastle** | **08 · Main top** |
| ![Watch bell and windlass below the bowsprit](07.jpg) | ![Spyglass in its sling with the real telescope beyond the rail](08.jpg) |

## 3A · Quarterdeck

**Take the helm** and give the wheel two turns toward port. Each press moves the rudder 12° to a limit of 24° either way. Choose **Watch wake** to see the water bend, then steer the other way. The compass keeps its bearing. **Release** leaves the helm set. Walk to the stern seat to look across the name. The [steering grille](tiller.jpg) is in the aft hold. Return to the wheel and choose [Center rudder](center.jpg).

| Port stop | Starboard stop |
| --- | --- |
| ![Wheel at port](wheel-port.jpg) | ![Wheel at starboard](wheel-starboard.jpg) |
| ![Current at port](wake-port.jpg) | ![Current at starboard](wake-starboard.jpg) |

## 3B · Main deck

Pass the [longboat and sailmaker’s palm](longboat.jpg). Just forward of the mainmast, look for the three whippings at the [pin rail](pins.jpg) on the same side as the red home pull. Choose **Trim the mainsail** and **Look up**. Compare the three marks and the [same middle mark in a gust](gust.jpg). The same projection moves the stripe of shade on the grating and the daylight on the table one deck down.

| Ease | Make fast | Draw in |
| --- | --- | --- |
| ![Eased](yard-ease.jpg) | ![Middle mark](yard-middle.jpg) | ![Hauled](yard-draw.jpg) |

| Receiver | Eased | Drawn in |
| --- | --- | --- |
| Grating | ![Grating at ease](grating-ease.jpg) | ![Grating drawn in](grating-draw.jpg) |
| Mess | ![Table at ease](mess-ease.jpg) | ![Table drawn in](mess-draw.jpg) |

## 3C · Forecastle

**Work the windlass** and choose **Watch anchor**. **Pay out** lowers the flukes five metres to the white mark. **Haul home** can reverse the movement at any point. A chain trunk connects the visible runs. The miniature wave pattern has a smaller amplitude aboard. A translucent patch over a painted bed lets you see the shoal scatter. [Ring the watch bell](phone-watch-bell.jpg) for a single high note and a quiet echo. The red home pull amidships sounds twice and returns you to the room.

| [Windlass](windlass.jpg) · Anchor home | [Netted stop](net.jpg) · Anchor down |
| --- | --- |
| ![Anchor stowed](anchor-up.jpg) | ![Chain at the mark and fish clear of the flukes](anchor-down.jpg) |

## 3D · Mainmast lookout

Approach the ladder behind the mainmast. **Climb to lookout** takes one step with no moving camera. Look for the [folded oilskin](oilskin.jpg) opposite the [three engraved marks](sling.jpg). **Raise the spyglass** and drag or use the arrows. After lowering the glass, **Descend** restores the position and facing you climbed from. After a reload aloft the surveyed foot of the ladder is the safe fallback.

| Globe | Eye | Wave |
| --- | --- | --- |
| ![Globe between mast and stays](sight-globe.jpg) | ![Telescope pivot](sight-eye.jpg) | ![Painted ship](sight-wave.jpg) |

The glass shares its aim and magnification with the room camera. Moving to port can hide the globe behind the mizzen. Without the picture atlas the Wave stop disappears and free aim, Globe and Eye remain. The dusk comparison replays the cabin signal from the lookout at 3×. The [unlit](reply-lookout-3-before.jpg) and [answering](reply-lookout-3-after.jpg) frames differ at 23,073 pixels. With the corresponding cabin shutter closed the signal changed zero pixels from the seat and lantern.

## Checks and limits

- Chrome 159 on Metal recorded 31 full desktop and 30 plain portrait views. The phone run uses touch emulation and reduced motion. See the [wheel](phone-wheel-port.jpg), [pins](phone-pins.jpg), [anchor](phone-anchor-down.jpg) and [spyglass](phone-sight-eye.jpg). The review uses fixed starting poses and real controls. Reboarding retained starboard helm and drawn trim. The anchor came home.
- Separate continuous keyboard and touch circuits traversed all three decks both ways. Both touch routes took 30 taps. Mid-flight reload and exact ladder return passed. All 87 comparison views matched with room culling on and off.
- The 45-angle sail and spar sweep measured minima of 2.518 m above the weather deck, 2.758 m above the main top, 0.919 m beside it and 5.190 m from the glass. The trim tests also check wind, pennants, braces and the marks on the actual rig.
- Frame 05 took 62 calls and 223,777 triangles. Frame 08 took 141 and 278,404. The pin rail took 133 and 262,476. At 3× the telescope drew 558,582 triangles. The later 120-call and 250,000-triangle goals remain open. This review covers the moored preview. Physical phones, other browser engines, release profiling and the night passage are outside this pass.

Run a temporary server on port 4190 with `A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 node src/server.js`. From another shell with Playwright installed, use the [browser setup](../../../.agents/skills/browser-validation/SKILL.md) and run the following. The suites use temporary output directories by default. The measurements list all views and identify the retained images.

```sh
node --test test/ship*.test.js
node scripts/check-ship-browser.mjs --weather-deck
node scripts/check-ship-browser.mjs --circuits
node scripts/ship-landmarks-browser.mjs
```
