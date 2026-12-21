# Returning safely from the Celestial

[Issue 105](https://github.com/hybridmachine/theplaces.online/issues/105) · [Results and poses](recovery.json) · [Earlier runs](attempts.json)

Run `SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.mjs --recovery` against the disposable server on port 4190. The retained set uses Chrome 159.0.8154.110 with ANGLE Metal, 1000 × 600 CSS pixels and device scale 1. The resize check changes to 390 × 844 mid-crossing.

| Rail · full | Stern · light |
| --- | --- |
| ![Direct Sky Room view after losing the optics target](rail.png) | ![An answer in words when sound and the storm picture are unavailable](stern.png) |
| **Lookout · full** | **Well · plain** |
| ![The broken telescope is absent from the spyglass choices](lookout.png) | ![Reduced motion with both kinds of storage denied, just before WebGL context loss](well.png) |

## What survived

- The deferred import accepted a cancellation and a fresh request. A second entry during preparation kept the same request. Capturing during transit was disabled. The keyboard stopped on loss of focus and Escape restored focus at the pedestal. Headless tabs can stay visible together, so the test drives blur and visibility events during shrinking. The separate save test opens a real second tab.
- A failed import left the upstairs telescope usable. A failed room draw returned to the same pedestal position and allowed a retry. Losing the room target or failing the glass shader preserved a direct view. Three failed deck shader programs left the deck flat and the cabin and rig lit. A subsequent failure of the required shell returned the visitor to the room.
- With the paper sheet missing, the log remained readable and Escape returned focus to its trigger. Without the storm atlas or audio the lantern still answered in words. A failed telescope recipe removed the instrument from the cabin mesh, description, walk obstacles and spyglass choices. The globe remained usable. The action tests cover the inverse case.
- With both storage APIs blocked, the visitor could leave and reboard with the same lantern setting. Losing WebGL at the well disposed the renderer and restored the painting. Forget and Undo restored a standing pose in a new tab while the original visitor stayed seated.
- With a saved ship visit, `ship=0` restored the cabin, `interior=0` and bare or earlier furnishing slices restored the yard, and `space=0` showed the painting. None requested ship detail. With `ship=1`, both `oak=0` and the furnished Sky Room in slice 4e allowed boarding and return.

These checks cover browser roles, named controls, keyboard focus and accessible descriptions. They do not include a physical phone, screen-reader session or operating-system suspension.

## Failures and retests

The first run timed out because the storage-denied fixture moved the eye upstairs before building the cabin. The second read the old description immediately after a reduced-motion return. The fixture now builds the room first and waits for the rendered cabin description. Review of the first stern capture also showed a sound error over the lantern buttons. The ship now puts that message above the controls and the suite checks their bounds. The third run passed all 18 original cases. The final run adds an independent deck shader and required-shell fault.

All 19 cases passed on the final run. The report lists the deliberately blocked resources and glass shader error separately. No unexpected page or console errors occurred.
