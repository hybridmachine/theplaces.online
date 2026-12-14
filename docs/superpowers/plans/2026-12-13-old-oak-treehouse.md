# The Old Oak treehouse implementation plan

**Started · 13 December 2026** · [Design and setting-out coordinates](../specs/2026-12-13-old-oak-treehouse-design.md) · [20-slide storyboard and dimensioned plans](../../storyboards/old-oak-treehouse.pptx)

**First playable walk** — Start at the familiar yard view, discover the stair from the garden, climb to the little door, walk through the Entrance Hall into the Great Fork and find the way back down unaided. Finish this round trip before expanding the branches.

| Phase | What opens | Drawing references | Review walk |
| --- | --- | --- | --- |
| 1 | Yard stair, 01 Entrance Hall and 02 Great Fork | Slides 2–4, A01–A02, A09 | Garden → landing → table → garden |
| 2 | Lower boughs and the Nest Hide | Slides 5–6, A02, A10 | Visit the real nest window and return by another path |
| 3 | Upper Gallery and the old hollows | Slide 5, A02–A03, A09 | Look down at the table, then return through the Library |
| 4 | High canopy, both bridges and Crown | Slides 5, 7, A04–A05, A09 | Recognize the Lantern Walk below and the cottage beyond |
| 5 | Heartwood spiral and Root Landing | Slides 1, 8–9, A06–A09 | Descend to the closed door and climb back to daylight |

Each phase ends at a walkable stopping point. Keep the preview opt-in while routes are incomplete. The order puts the nest first among the branches and lets visitors discover the Ancient Hollow carving before seeing it again underground. Once phase 1 fixes the core and the stair system, the descent can move earlier without changing the hall.

## Phase 1 · From the yard into the Great Fork

### 1A · Fit the exterior to the existing tree

- [x] Capture the [arrival](../../space-validation/review/arrival-day-full.jpg), [garden](../../space-validation/review/garden-behind-day-full.jpg) and [dusk](../../space-validation/review/arrival-dusk-full.jpg) views before changing the scene. Add repeatable poses for the foot, midway up, at the door and looking back over the garden. Use the existing 1.60 m eye height.
- [x] Start with tests for the four [A01 check points](../specs/2026-12-13-old-oak-treehouse-design.md#the-yard-and-the-larger-interior). Put proposed dimensions in `shared/lakeside-treehouse.js` and deterministic geometry and validation in `shared/treehouse.js`. Derive oak origin and grade from `LAKESIDE_SPACE` and `terrainHeight`. Reserve IDs 01–31 and A–H, enabling only built routes.
- [x] In `public/space/scene/`, attach a separately disposable exterior through `index.js`. First use plain volumes for the tapered shell, inset door, round window, landing, treads, rails and braces. Keep `trees.js` and the tree's silhouette as the reference. Exclude the expanded interior from the yard scene.
- [x] Sample the 1.20 m wide flight, landing and graded foot against `oakPlan` and `drawnWood`. Sweep vertical segments to 2.20 m at both edges and along the center. Test the modeled fittings and door swing separately. Check the nest, perch, shelter, flight paths and existing views from the cabin. Adjust carpentry around the oak if they conflict.
- [x] Review the plain model before adding finish. From arrival, retain the cottage composition and just a rail through the leaves. From the garden, reveal the stair before the door. From the landing, give the visitor a view back along the route. Fit shingled or boarded surfaces, worn edges and one later repair only after the silhouette passes.

**Review point** — Compare matched day and dusk frames from both approaches with slides 2–3. Walk around the trunk in both directions. A person looking up should guess there is one small room. Reject any view through the shell into the larger hall.

### 1B · Make the climb and descent work

- [x] Generate the 20 sectors, treads, guards and 1.20 m square landing from a single profile. Test 20 × 0.18 m = 3.60 m and 20 × 0.26 m = 5.20 m along the walking line. Blend the roughly 8 cm terrain difference at the foot into the approach mesh and height sampler.
- [x] Extend `shared/walker.js` using `stepOn` with surface-aware movement and eye height. Allow grass → stair only at the foot, stair → landing only at the top, and the inverse. Block low undersides, supports and rails. Keep clear ground under high sections usable. Match the eye path to the tread profile without bouncing or forcing pitch.
- [x] Extend `public/space/tap-walk.js` to identify the frontmost visible tread, landing and door. Follow the arc in small checked steps, since a straight chord cuts through the inner rail. A tap through the railing must never jump onto another surface. Check interrupted movement, reversing halfway and returning to arrival.
- [x] Test walking, fast walking, strafing, backing down and stopping on both edges with keyboard and touch. Check every tread in both directions, including step 1 and step 20. Disable the exterior in a failure fixture and confirm the original ground and its tap targets return together.

**Review point** — Climb from the grass, turn on the landing with the door closed and descend. No shortcut through a rail, drop to terrain, head strike or stuck position is acceptable.

### 1C · Cross the doorway in both directions

- [x] Extend `public/space/space-view.js` to distinguish yard, cabin and treehouse poses. Keep separate build readiness, door state and disposal for each entrance. Share the transition timing in `public/space/passage.js` and preserve the cabin rules in `shared/threshold.js`. Begin loading the small interior on stair approach. Gate crossing on a valid destination and an open doorway.
- [x] Build 01 and an empty 02 together so the first walk can test the reveal. Align both door floors at +3.60 m. Mask the frame change with the deep jamb. Test 151° yard → 0° local, 180° local → 331° yard, oblique approaches, wrapped yaw, retained pitch and lateral offset. Cross exactly once per forward approach, including reduced motion.
- [x] In the 4 × 4 m hall, climb three 0.16 m rises to +4.08 m before the side doors. Continue through the short connector into 02. Keep the Tea Room and Lake Gallery exits level and closed. Block glances out into empty geometry from every position on the steps.
- [x] Update `place-memory.js` to validate place, surface and pose on reload, including older yard and cabin saves. Unavailable surfaces return to a safe yard pose. Exercise reload on the landing, in the hall and mid-transition. A failed interior load must leave the visitor able to descend. Confirm the cabin still opens on the same visit.

**Review point** — Enter looking slightly sideways, turn back immediately and exit. Repeat from the far side of the hall. The turn feels continuous and the return starts on the landing at the right height. No step triggers a second crossing.

### 1D · Compose the Great Fork at walking height

- [x] Shape a 14 × 11 m hall around the central 4.80 m Heartwood shaft. Fit a closed arch at 29, keep the south approach free and carry a living bough above the table. Use ordinary chair and door heights to judge the proposed 9 m volume. Confirm visitors can pass on either side of the trunk.
- [x] Block the Library chair and shelves to the left, stair A at (5.35, 1) to the right and the table to the right of the trunk. Show the gallery rim at +7.32 m and the crossing at +10.56 m. Reserve the 8 × 6 m void and test sightlines from above. Use a fitted gate at the foot of A until the upper landing works. Close future paths with visible joinery that matches collision.
- [x] Fit one south-facing live lake view past the table. Use `shared/window-views.js` for mapping and `public/space/window-views.js` and `view-budget.js` for drawing. Replace unconditional cabin hiding with host-specific visibility and restore it even on failure. Check parallax by stepping sideways. Verify the real cottage still renders from a tree window.
- [x] Route new interior faces through the lit geometry builders with vertex weights and flat fallback. Compare day, dusk and lamplight. Keep the handrail and all three rises legible. Only after the walk reads correctly, add joints, worn boards and old repairs around the live wood.
- [x] Update `public/scene-description.js`, help, tap feedback and **Keep this view** for built rooms and the exterior stair. Suppress capture during transitions. Omit closed destinations, missing furniture and unavailable live views from descriptions.

**Phase 1 exit** — Record one uninterrupted keyboard round trip and one phone-width tap round trip. Save matched views of arrival, garden, landing looking back, the last shallow rise, the table looking up and the doorway on return. Compare with slides 2–4. Confirm the lake, Library, stair and Heartwood arch are discoverable without moving the camera for the visitor. Run the checks below before adding rooms.

## Phase 2 · Open the lower boughs and the nest window

- [ ] Open the east loop first. Walk **02 → 05 Workshop → 07 Cottage Lookout → 08 Nest Hide → 09 Fern Passage → 10 Lake Gallery → 01 → 02**. Connect 10 back to 02 and add 11 Water Porch. Let the dim approach to 08 make the real nest easy to find.
- [ ] Implement A10 at yard eye (4.738, 3.091, 8.080) looking toward rim (4.738, 1.591, 7.630), in metres above the lake for the last coordinate. Test the center and offsets ±0.50 and ±0.90 m in wind. The center ray has only about 0.10 m wood clearance. Eastern leaves may cross the rim. Inspect empty, perched and delivery states at the same displayed time as the yard. Never trigger a visit.
- [ ] Open the west loop through **13 Library → 16 Lantern Walk → 04 Tea Room → 03 Little Kitchen → 02**. Link 04 to 01 and 14 Reading Nook to 13. Extend north from 02 to 17 Old Gallery. Protect the stair footprints for B–E before placing furniture.

**Exit** — Complete both loops in both directions, reach the Water Porch and Reading Nook and watch the nest without moving any branch or bird route. Repeat after furnishing.

## Phase 3 · Climb to the upper rooms

- [ ] Build A from 02 to 21 Upper Gallery first. At +7.32 m, look down through the opening at the same table. Then connect the remaining flights using the schedule below. Each flight has 18 rises of 0.18 m, 17 treads of 0.25 m and 1.40 m clear width.

| Flight | From → to | Local center (m) | Axis |
| --- | --- | --- | --- |
| A | 02 → 21 Upper Gallery | (5.35, 1) | N–S |
| B | 13 → 13 high shelves | (−12, 1) | N–S |
| C | 05 → 06 Naturalist’s Study | (12, 1) | N–S |
| D | 10 → 12 Rain Room | (5, −9.25) | E–W |
| E | 17 → 18 Forgotten Hall | (0, 7.9) | E–W |
| F | 21 → canopy landing | (−1, 4.3) | E–W |
| G | 20 Ancient Hollow → 25 Aviary Walk | (10.5, 9) | E–W |
| H | 27 Weather Loft → 28 Crown | (−10, −2) | N–S |

- [ ] Open 21 to the high shelves, 06, 12 and 18. Follow **13 → 15 Scriptorium → 19 Rootwork Passage → 18 → 20 Ancient Hollow**. Connect 20 to 06 and leave the old overgrown doorway closed. Introduce the branch carving here. Reserve F and G for phase 4.
- [ ] Preserve the revised 7 m widths of 17, 20 and 25 and at least 1.375 m beyond each end of D, E and G on both levels. Check overhead openings, railing returns and exit space for every other flight independently. Validate with furniture and limbs in place.

**Exit** — Return to 02 via each of A–E. From 21, recognize the first entrance below. Check sightline culling from the hall, gallery and mid-flight before extending the canopy.

## Phase 4 · Cross the high canopy and reach the Crown

- [ ] Open F and G at +10.56 m. Link F to the hall crossing and 23 Canopy Garden. Connect **25 → 22 Sleeping Loft → 27 Weather Loft → 23**, with 26 Observatory Deck off 27. The 16 m crossing between 22 and 27 looks into the Great Fork.
- [ ] Complete the circuit via **25 → 24 High Bridge → 23**. Give this second bridge a 16 × 1.60 m deck with about 0.40 m midpoint sag. Use the same curve for planks, rails, tap targets and eye height. Keep both landings readable. From the midpoint, test the diagonal view southwest toward the lower Lantern Walk at (−17, −5.5) before adding foliage. No automatic sway.
- [ ] Open H from 27 to the 8 × 8 m Crown at +13.80 m. Set the west bench against a limb. Check the lake to the south, cottage to the east and the route back to H past the 1.05 m rail. Keep the real yard oak at 14 m.

**Exit** — Ascend by F and return by G, then reverse. From each bridge, identify a different place already visited. Verify the Crown horizon and the return path at dusk.

## Phase 5 · Descend the Heartwood and stop at the root door

Use A06 for the spiral footprint, A07 for the unrolled descent and A08 for the last turn. Check the total drop against A09.

- [ ] Open **29 Heartwood Vestibule → 30 Spiral Staircase → 31 Root Landing**. From the south seam, descend clockwise on a 1.70 m walking radius. Generate 72 steps at 15° and 0.17 m each, 24 per turn. Leave the 2 m well open with a continuous 1.05 m inner rail and 1.40 m clear stair. Track the turn as well as the angle.
- [ ] Provide 1.50 m square pauses beyond the shaft at Green (8, +2.72 m), Listening (16, +1.36 m), Knothole (24, grade) and Keeper’s (48, −4.08 m). Check the grass slit at eye height. Bring roots through the wall and change the final treads to stone. Let visitors decide when to look down.
- [ ] Arrive at step 72, −8.16 m. Center the 4 × 3 m landing at (0, −3.20) and the closed 1.20 × 2.20 m door at (0, −4.70). Keep a 2 m turning circle clear. Repeat the Ancient Hollow carving in lantern light. Build nothing beyond this door.

**Exit** — Look down several turns without seeing the door. Descend, stop at every niche, reload on each turn, turn around at the door and return to the garden without changing pitch automatically. Check that matching plan positions a turn apart never allow a shortcut.

## Checks for each phase and release

- [ ] Add failing geometry and route tests first. Flood the enabled surfaces from the yard with a 0.90 m clear walker, test return paths, then repeat with furniture and skipped pieces. Check visible barriers against collision. At completion reach all 31 IDs, both Library levels and all A–H endpoints. Verify the 21.96 m Crown-to-root span.
- [ ] Register every new JS/MJS file in `package.json` under `scripts.check`. Run the relevant walker, threshold, passage, place-memory, tap-walk, window, scene and interior tests. Before each push run per-file `bash -n` and ShellCheck on `scripts/deploy.sh` and `deploy/*.sh`, then `npm run check` and `npm test`. Use a disposable `A_VIEW_DB`.
- [ ] Follow the [browser workflow](../../../.agents/skills/browser-validation/SKILL.md). Append checks to `scripts/check-space-browser.mjs`. Use a temporary database on port 4190 and temporary capture directories. Exercise keyboard, tap, pause, reduced motion, full/light/plain, corrupt or missing assets, shader and window failures, disabled interiors and 2D fallback. Recheck the cabin door, live windows, telescope and saved places.
- [ ] Measure the same poses with the preview off and on. Track build time, downloaded bytes, meshes, calls, live panes and paired frame cost. Keep [existing cabin budgets](../../interior-validation/README.md) passing. Require zero additional draw calls at yard poses where the exterior is culled. Use phase 1 measurements to set separate treehouse limits before expanding. Defer distant rooms and verify disposal on repeat entry.
- [ ] Repeat slide 20 with the finished rooms. Retain selected captures and matching results. Document actual dimensions, deviations, test counts, timings and limitations in **As built** in the spec. Update affected validation notes, README, CLAUDE, DESIGN and ARTWORK. Enable by default only after testing the whole route and its fallbacks.
