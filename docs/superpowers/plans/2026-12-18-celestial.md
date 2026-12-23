# The Celestial implementation plan

**18 December 2026 · Proposed work**

[Design](../specs/2026-12-18-celestial-design.md) · [Deck guide](../specs/2026-12-18-celestial-decks.svg) · [24 illustrated frames](../../storyboards/celestial.html) · [Printable plates](../../storyboards/celestial.pdf) · [Art direction and prompts](../../storyboards/celestial-art-direction.md)

**First playable result.** Approach the pedestal at dusk. Follow the red knot through the glass. Turn toward the telescope, walk past the helm, descend the blue stair and sit at the five stern windows. Flash the lantern twice. See the painted ship reply. Ring for home and pick out the same lit window on the miniature. Finish this walk to the standard of the illustrations **before** furnishing the rest of the ship.

Use the storyboard for light, materials, composition and evidence of human hands. Use the [Sky Room blueprint](../../../shared/lakeside-interior.js), [original bottle](../specs/2026-11-29-sky-room-ship-in-a-bottle-design.md) and [observatory](../specs/2026-11-30-sky-room-explorer-observatory-design.md) for position and scale. Preserve contradictions that tell a story, like the impossible reflection. Resolve accidental ones, like the brass gauges moving between illustrations, in favor of the built room.

## Delivery sequence

Each row ends in a reviewable change. Check a row only after saving the evidence in its last column. Keep incomplete work behind a preview flag. No new server state, runtime packages or build step.

| Stage | Scope and dependencies | Exit evidence |
| --- | --- | --- |
| [x] 0 | Record the baseline, extract common dimensions and prove the live room view. | Existing cabin comparisons, projected landmark coordinates, moving-eye glass study and a failed-pass recovery. |
| [x] 1 | Fit all three decks as walkable volumes. Build A, B and the mast crossings before committing to partitions. Requires 0. | Continuous keyboard and touch circuits, clearance report, section cuts and 13 reachable destinations. |
| [x] 2 | Complete the first playable walk in four passes, using 0 and 1. | Frames 01–06, 09, 19, 20 and 24, including approach, reverse views, dusk phone walk and a return with the light changed. This is the visual quality decision. |
| [x] 3 | Finish the working deck, rigging, lookout and water using the approved treatments. | Frames 05–08, trim extremes, visible rudder wake and anchor travel, climb and descent. |
| [x] 4 | Furnish the living deck in two passes. Reuse the cabin work in 2 and the sail controls in 3. | Frames 09–14, readable close views and a complete tea service. |
| [x] 5 | Complete the lower hold, sounding illusion and unseen watch. Requires 3–4 for the links between rooms. | Frames 15–20, steering linkage, two depths, offscreen changes, no visible crew. |
| [ ] 6 | Release the moored ship after the full review. | Twenty moored frames plus 24, all 13 destinations, performance, failure and accessibility results. |
| [ ] 7 | Optional night crossing, independently switchable after 6. | Matched 04/22 and 02/24 pairs, frames 21–23, dawn/abort/reload matrix and no change to the shared world. |

Stage 0–2 is the first milestone. Stages 3–6 make the complete everyday visit. The crossing can stay a mystery indefinitely. Branch implementation work from current HTTPS-backed main, accounting for the Oak stair changes in #64 since the design checkout. Carry the design, drawing and storyboard forward together. Keep each preview independently reversible.

## 0. Prove the scale and the view first

[Phase 0 review, captures and measurements](../../ship-validation/README.md) · Preview remains opt-in.

### 0A. Establish a baseline

- [x] Record the existing day and dusk approach, [current room](../../interior-validation/furnish-skyroom-close.jpg), pedestal broadside and telescope eyepiece. Capture the sky-room queue, mesh counts, u1 day/night calls, allocations and render cost on the same machine and browser used for the comparison. Save exact camera, viewport, time, motion and study inputs. Repeat with the ship disabled.
- [x] Use **ship** as the implementation namespace. The existing `shared/celestial.js`, `celestial-projection.js`, `scripts/check-celestial-browser.mjs` and celestial validation directory concern astronomy. Introduce `?ship=1` for preview within enabled 3D interiors, then default on at stage 6 with `?ship=0` retained. Keep failure injection, direct poses, timers, debug views and material switches behind `?check`. Do not couple entry to the Oak switch.
- [x] Create the capture harness first. Add `scripts/check-ship-browser.mjs`, a temporary `SHIP_VALIDATION_DIR`, frame IDs below and a separate `docs/ship-validation/` evidence folder. Record a walk and posed views independently. A teleported camera cannot prove that visitors can reach the shot.

### 0B. One hull at two scales

Move only the small dimensional data and pure interpolation out of the [miniature recipe](../../../public/space/interior/furniture.js) into proposed `shared/lakeside-ship.js`. Keep existing exports working. Both renderers consume the same station, glass profile, spar and attachment data. Leave the detailed walk plan, geometry and textures out of the initial cabin load. Test the unmodified miniature against its former bounds and geometry before intentional art changes.

Use ship metres `[s,p,h]`. The stern is s = 0, bow positive, port positive p, up positive h. The midship deck datum is the recipe’s 0.073 minus its 0.0022 deck inset. Preserve `toThree([s,p,h]) = [s,h,-p]`. The walker’s yaw zero looks along +p, so looking forward uses π/2. Map a ship eye back to the cabin as follows, using the resolved pedestal placement at runtime.

```text
X = -0.112 × BOTTLE_SCALE + s / 150
Y = p / 150
Z =  0.0708 × BOTTLE_SCALE + h / 150
a = pedestal.a + X cos(turn) - Y sin(turn)
d = pedestal.d + X sin(turn) + Y cos(turn)
z = floorRise + pedestal.height + Z
cabinYaw = wrap(shipYaw - turn)     cabinPitch = shipPitch
```

Here the pedestal is at [1.25, 10.55], turn 1.25 radians, height 1.10 m above the 3 m upper floor. `BOTTLE_SCALE` is 2. Apply it once to recipe units. Use the existing 1.60 m eye (10.67 mm in the model) for normal walks. The design’s 1.65 m is illustrative. Never shrink the walking step or run collision in millimetres.

| Station s in m | 0 | 4.2 | 9 | 14.4 | 20.4 | 26.4 | 31.8 | 36 | 39 | 40.8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full moulded breadth in m | 6.30 | 8.28 | 9.48 | 10.08 | 10.20 | 9.72 | 8.52 | 6.30 | 2.88 | 0.48 |

These are calculated outer dimensions, not usable floor widths. The model’s deck uses 88% of that span. Subtract ribs, lining, rails and inward taper at each elevation. The nominal water is h = −4.14 m, glass axis +5.16 m, barrel radius 16.8 m, lowest barrel point −11.64 m. The mainmast tip is at +19.56 m with about 2.40 m to the outer crown before the pennant and glass allowance. The cork’s inner face is at s = 69 m and the jibboom tip at 52.2 m. Use the full revolved profile, including the returning punt and rolled lip, for containment. A constant-radius tube fails at both ends.

- [x] Verify the transform and inverse at the knot, window lamp, bowsprit, three mast tops and two off-axis points. Use basis-vector tests for handedness, not just scalar round trips. Compare screen projections within 2 CSS pixels at the same eye and FOV with optical effects disabled.
- [x] Compare these calculated plan bearings against the live render. Positive degrees point to port from the bow. Values use the listed furniture centers or inside wall plane, not the exact luminous pixels. Generate the final aim targets from built geometry, including instrument height and the actual painting crop.

| Landmark | Stern center | s = 17, p = 0 | Bow center |
| --- | ---: | ---: | ---: |
| Telescope | −127.1° | −130.1° | −134.0° |
| Daybed | −62.7° | −65.3° | −68.9° |
| Storm painting | +154.2° | +155.9° | +157.9° |
| Floor globe | −177.2° | −177.4° | −177.6° |
| Paired dials | +96.0° | +101.6° | +109.1° |

The globe belongs almost directly aft. The signal needs a port-facing return window or splayed outer pane. The captain must see it without a wall clipping through the desk. The telescope and bed centers span about 65° at midship. A 390 × 844 screen at 75° vertical FOV covers about 39° horizontally. Compose the telescope first and reveal the daybed with a turn. Scaling the entire room cannot enlarge its angular size. Use near rails, the waterline, occasional occlusion and the normal spyglass to sell scale. Never slide a landmark to follow the camera.

### 0C. Draw the real room once

- [x] Prototype `public/space/ship/room-view.js` with a local ship camera and a mapped cabin camera of equal aspect, zoom and vertical FOV. Use independent near/far planes and clear depth between spaces. Begin with the actual lit Sky Room drawn directly behind an open rail. Confirm parallax while moving fore and aft, and while strafing past the knot. A static panorama fails this test.
- [x] The bottle is merged into several material meshes. Use `buildFurniture`’s `object.userData.pieces` ranges for `sky-ship-bottle` to prepare alternate indices excluding every triangle belonging to it. Check indexed and non-indexed inputs, range boundaries and empty buckets. Share immutable vertex attributes. Preserve the pedestal and unrelated glass, including the bell jar. Do not hide the whole room or a material bucket. Apply the override only during the mapped draw and restore ownership and indices even on exceptions. Test that the ordinary furniture ray hits are identical afterward.
- [x] Factor the cabin pass in `space-view.js` so sight planes, `showFrom('sky-room', …)`, lighting and live roof opening use the mapped eye. The current `updateSight()` assumes a cabin pose. Never present ship coordinates to `roomAt`, `openWindows` or yard rain. Reuse the existing window stencil and sky time for the skylight. Reserve at most one live roof view aboard. No recursive cabin or ship draws.
- [x] Full tier may sample a single color target with depth/stencil for the room. Composite it behind the local water, opaque hull, cork and contents. Bend UVs gently near the glass shoulder, retain a clear center and clamp edge sampling. Add depth-tested inner glints and bubbles behind opaque rigging. Resolve color space once. Flat/direct rendering must work without the target. Avoid filtering twice with the yard painterly pass.
- [x] In `finally`, restore render target, viewport, scissor, stencil locks, clipping planes, clears, camera, visibility, sky/life aim, materials and lighting. Force a throw between passes and re-enter the telescope. A broken decorative effect loses that effect. If the real room cannot render, abandon boarding or return safely. A closed hold can skip the room draw only with a proven opaque enclosure.

**Decision before detailing.** Save plain and full views with a bare rail, a mast and a moving wave. Confirm the horizon ends at glass, the cork is a wall ahead, and the telescope moves relative to the charts. If the effect depends on extreme distortion or a false backdrop, fix the mapping and staging now.

## 1. Fit and walk the ship

[Deck guide](../specs/2026-12-18-celestial-decks.svg) numbers identify places. Storyboard numbers identify shots. See the [measured sections](../../ship-validation/sections.svg), [circuits and paired views](../../ship-validation/phase-1/README.md) for the built routes.

| Level | As built in ship metres | Route and conflict to resolve |
| --- | --- | --- |
| Weather | Quarterdeck s 0–5.85, main deck 5.85–32, forecastle 32–43 including the net. Begin at h = 0 with shallow stepped rises aft and forward following the measured sheer. | Keep two routes beside the longboat. Place the red knot near s 18 on the starboard rail. Align the grating above the mess. Limit the guarded bowsprit walk to the broad netted inboard portion. |
| Living | h = −2.45. Great cabin 0–6, A lobby 6–11.6, chart room to port and study to starboard 11.6–17, mess 17–23, galley and berths 23–26.2, B lobby 26.2–33.5. | Keep an open central spine with local bends around masts. Sight through the serving hatch to the table. Reserve the remaining bow for structure and lockers. |
| Hold | h = −4.90. Steering linkage aft, workshop through s 12, stores and B landing to s 32.1, sounding disc near s 35. | Continue submerged hull below the display model’s shallow keel. Cut the disc through to water and seal it. Keep dry walking edges around the well and a grated cargo opening beside the mast. |
| Aloft | Mizzen, main and fore feet at s 7.8, 18.6, 30.0. Main top near h +8.76 with the actual mast rake. | Use a guarded platform with its own surface and a reversible climb action. Shift the landing around the shrouds and clear the yards at every trim setting. |

- [x] Define immutable surfaces, polygon edges, openings, guards, supports, furniture envelopes, visibility links and action points in `shared/ship-plan.js`. Generate both collision and visible treads from one flight schedule. Start A near s 8 and B near s 29 on the port side. Try two adjacent reversing flights per stair, each 13 rises of about 188 mm, 12 goings of 230 mm and a 1.2 m level landing. Reserve about 4 × 2.4 m plus approach, offset from mast trunks. Check the lower hull section before cutting decks. Move the lobby boundary inward along the hull if needed.
- [x] Keep clear passages ≥1.20 m, stair and door clear widths ≥1.00 m between finished trims, and overhead ≥2.10 m after beams. Check a 0.90 m wide walker as well as the normal one. Check horizontal slices at body and eye heights. Where a station narrows too far, end the walk and show fitted joinery. Preserve the normal camera and walking radius.
- [x] The lower main course foot is at recipe height 0.089 − 0.0155 = 0.0735, just 0.81 m above the midship datum. The fore course is similarly low. Raise the lower yards or gather the lower canvas with visible brails. Sweep the moving cloth, sheets, booms, stair beams and opened lockers against the full walking volume at both trim limits and between. Match the revised silhouette back onto the small model.
- [x] Implement `shared/ship-walk.js` around `stepOn` from `shared/walker.js`. Track the actual surface and accepted substeps, including separate A and B flight IDs per deck. Assign transitions only at adjoining thresholds. Use the stair ramp for eye height and treads for picks. Reject taps through rails, sails, furniture or ceilings. Keep the last safe pose if an asset fails.
- [x] Flood accessible space from the knot to every exit, instrument, seat and close-view stance. Check all doors and drawers fully open, both anchor states and the lookout return. Test fast diagonal entries, head clearance under flights, backtracking mid-step, and reload on overlapping floors. Walk A down, B up and the reverse. Prove that the routes agree with visible geometry.
- [x] Use `public/space/ship/` for local builders. Partition by deck, room and finish. Traverse open doorways, stair cuts, gratings, hatches, windows and the two-way serving hatch. Prebuild the next visible set before revealing its opening. Compare against an all-visible mode while turning and moving. Incomplete preview areas get a visible closed door with matching collision.

## 2. Finish one walk to storyboard quality

[Phase 2 review, controls and measured limits](../../ship-validation/phase-2/README.md) · The working helm, live trim and anchor remain in Phase 3.

Build the same route four times over the same camera marks. Keep intermediate captures. This follows the [Great Fork comparison method](2026-12-14-storyboard-richness.md). The result establishes how much detail to repeat in all other rooms.

### 2A. Boarding, input and return

- [x] In `public/space/space-view.js`, introduce a distinct `place: 'ship'` branch before generic surface / yard handling, with lazy `import('./ship/index.js')`. Give it explicit load, step, draw, dispose, description, pick and capture entry points. Keep `passage.js` for the existing doors. Never run a ship surface through an Oak or cabin step. Cover the startup, render, help, reset, context-loss and disposal branches.
- [x] Offer **Step aboard** from a clear approach to the built pedestal, only when both pieces exist, the room is ready, the visitor faces the model and a nearer object does not block it. Resolve with telescope and picture controls by visible hit and distance. Touch, pointer and a keyboard-focusable action must agree. In `public/app.js` resolve object actions before floor walking. Consume a handled tap once. Cancel held keys, drag and routes on any mode change.
- [x] Implement `moored cabin → preparing → shrinking → aboard → returning → moored cabin` as an explicit client transition. Store a validated cabin return pose before loading. Build the gangway plus visible surroundings and warm all essential materials offscreen. Use a request token to invalidate a cancelled transition, stale import or load completed after leaving. Arrival commits only after a successful draw. Keep cancellation and the working cottage available while waiting.
- [x] Match the red knot in screen space on both sides of the glass. Move between actual 3D cameras on a short, collision-checked path with a brief double reflection. A normal approach can use a near clipping adjustment for the macro detail. From an obstructed side use a matched cut. Reduced motion always cuts. Stop on a stable deck with no forced roll. Distinguish the forward watch bell from **Ring twice and return**, which is one action. Offer **Return to Sky Room** from every ship mode including the lookout, a book, failed art and the crossing. Revalidate the return point against actual built furniture, then use a pretested free spot facing the pedestal if necessary.
- [x] Separate walking, seated, inspection, aiming and operating modes. Preserve the accepted stance and facing for Back, Escape and a visible touch control. Do not trap focus or allow a close-up click to walk through its background. Provide named actions, discrete alternatives to dragging, keyboard focus order, state text and a repeatable exit. Respect Field notes, the existing Return action, pause, mute and reduced motion.

### 2B. Shape, craftsmanship and the enlarged room

- [x] Model the silhouette first. Loft the hull through all ten stations with flared sides, copper lower band, dark topsides, ochre stripe and stepped cap rail. Carve the transom, five recessed windows with reveals, shallow curved seat, carved swallow at the bow, rounded channels for ropes and chipped navy panels. Give the helm actual spokes, pins, a drum, hooded compass and readable needle. A seated visitor can follow the same window mullion from outside to inside.
- [x] Make a reusable kit of cambered boards, scarf joints, tapered turned parts, swept mouldings, ribs and knees, seamed cloth, rope curves, coils, spliced ends, knots, pulley blocks and lantern cages. Give brass and window surrounds narrow highlight-catching bevels. Use real geometry where an edge crosses a view, receives a hand, changes silhouette or casts a recognizable shadow. Use stitched or painted atlas detail for shallow marks, thread twists at distance, fasteners and grain. Merge static objects by visible cell and material. Animate only the movable subparts and retain independent, simple pick volumes.
- [x] Build each room at three viewing distances. At its door, recognize it by the outline and largest light source. Standing inside, find the working object by wear and placement. At arm’s length, see the join, repair, handwriting or tool mark that tells the story. A room needs all three passes, a reverse view and a reason to linger.
- [x] The real Sky Room is a major part of these images. Compare the existing telescope, quilt, globe, wall chart and picture frame under the mapped camera and spyglass. If simpler geometry breaks the illusion, add **ship-only**, co-registered close detail to the mapped view. Use turned tube collars, tripod pivots, quilt seams and folds, globe graduations, frame step and dial faces. Substitute only the affected piece ranges. Share anchors, color and actual atlas art with the cottage. Keep both brass gauges side by side. Level of detail must not pop as visitors lower the glass.
- [x] For the exterior model, use existing material buckets for the CELESTIAL lettering, red knot and star, with the knot and stern pane ranges identified at assembly. Update a tiny dynamic range or existing material attribute for the thread and lantern. Avoid an extra permanent furniture mesh, full-room rebuild or shader variant per prop. Verify the lit window at an ordinary approach distance, as well as close up.

### 2C. Paint with light and surface detail

| Element | Full treatment | Preserve on every tier |
| --- | --- | --- |
| Timber | Follow real plank direction and end grain. Stagger seams, darken joints and scuppers, wear a pale path to stair A. Fit darker curved ribs against honey boards. | Board scale, joints, trim profile, grounded feet and shadow under each ledge. |
| Navy paint, metal and thread | Give touched spokes, brass corners and the knot individual wear. Vary roughness with handling. Cut an unfinished ray into the carpenter’s star. Keep red strongest at the seal, pennant and way home. | Distinct paint, brass, copper and wood under both warm and cool light. No uniform yellow trim. |
| Sails and fabric | Double-sided panelled sails with curved seams, reef points and one whiter repair. Weave at close range. Layer sag, hem thickness, piping, fringe and contact folds on cushions and hammocks. | Filled silhouettes, soft shadows, patched panels and recognizable stitches. |
| Daylight | Sample the displayed sky and skylight. Paint cool ambient fill and warmer directed light separately. Project window bars and a stable grating mask onto receivers in ship coordinates. Modulate with the actual yard angle and sail coverage. | Clear floor edges, crossbars, window light and the moving sail shadow in the mess. |
| Lanterns | Local amber pools using baked receiver weights, bright glass core, dark hood and restrained halo occluded by nearby timber. Keep blue in the shadows at night. | Steps, catches, log pages, compass and escape routes remain readable. The signal follows its shutter. |
| Glass and water | Preserve room detail through the center. Add Fresnel rim, pale green thickness, elongated skylight glints, trapped bubbles and the crescent Little Moon. Confine caustics to wet surfaces and the lower hull. | Curved inner boundary, cork pores, water contact, a clear sightline and a legible reflected lead. |

- [x] Use the established `face` / `lit` approach, linear vertex color, `light` and `spill` attributes and a ship-local set of light dials. Reuse `public/space/interior/light.js` where compatible. Define local daylight, lamp, fire and neighboring spill weights against ship openings. Never feed ship points into the cabin light field. Put extra vertices at occlusion boundaries. Keep moving shade in a small shared uniform or receiver mask. Check lit, unlit fallback and failed shader paths. No scene lights or shadow map per lantern.
- [x] Reuse interior wood, cloth, metal and porcelain where close-ups hold up. Propose `shared/lakeside-ship-art.js`, `artwork/lakeside-ship-v1/`, `scripts/prepare-ship-assets.mjs` and `public/assets/lakeside-ship-v1/` only for missing detail. Use seeded offline painting or authored plates with the dev tools already used by the project. Document authorship, source, license, dimensions, color space, padding and hashes in `ARTWORK.md` and the manifest. Do not project the storyboard onto room walls or ship the storyboard files to browsers.
- [x] Start with a 2048² surface atlas for teak, navy, linen and rope, a 2048² fittings atlas for stars, brass, joinery, wear and stitches, a 2048² paper atlas for charts and specimens, and at most one 1024² optical mask sheet. Use padded, mip-safe cells with UVs inset at each edge, explicit repeat rules and straight alpha where needed. Prefer a separate repeating tile when an atlas seam survives. Author legible log text and chart labels separately with readable DOM equivalents. Stream inspection detail on demand and release unused pages. Review seams, color and mip shimmer at all three distances.
- [x] Compare bare geometry, lit geometry, fully furnished, then final atmosphere at unchanged poses. Save the variants separately. If the picture still feels sparse, correct hierarchy, contact shade and believable use marks before increasing prop count.

### 2D. Complete the first interaction loop

- [x] Use a pure local reducer in proposed `shared/ship-actions.js`, private to the visitor. Drive mesh changes, cues, help, descriptions and capture metadata from the same values. Test entering and leaving every mode with actions in progress. Give moving parts a current value, target, limits and reversible operation. A single light change must reach the model, deck and lens views.
- [x] Open shutters individually. Read three marked illustrated entries and flip the blue glass against the island outline. Choose closed, steady or two short flashes. Attach the answer to a measured UV within the actual storm artwork, accounting for its crop and atlas. Visibility and depth must respect the frame, glass, shutters and rigging. Only the spyglass adds the painted swell. The ordinary observer can see the reply. Never spawn a second floating picture.
- [x] Pick provisional timings of two 0.35 s pulses with a 0.35 s gap, then a 1 s wait and a 2 s reply. Keep the answer discoverable by repeating the action, with an equivalent visible status and a steady reduced-motion alternative. Do not require running to the lookout. Leave the lantern open after the pair so that the return shows the same pinprick. Closing it extinguishes the pinprick.
- [x] Extend `public/space/place-memory.js` before any ship pose can be saved. Its current surface serializer implies Oak v3. Use an explicit compact ship record v4 with plan revision, surface, position and facing. Retain v1–v3 parsing and the 512-character bound. Validate numbers, stair side and loaded layout on restore. Rebuild cabin and room view before publishing the ship. For a bad or unavailable save, prefer the safe pedestal approach, then the existing safe arrival. Never write an in-flight camera. Test forget/undo, disabled storage, opt-outs and an old Oak record.
- [x] Store helm, trim, chart and lamp privately for reboarding in this tab. Keep transient tea, watch and voyage state separate from saved position. Restore a safe moored stance after reload, never a half-served tray, zoom or crossing. Light studies use a disposable copy. Keep world version, SQLite, event history and SSE unchanged.
- [x] Integrate `public/scene-description.js`, `public/sound.js`, help, `captureKind`, `public/view-capture.js` and `public/keep-view.js`. Set ship capture identity before generic Oak surface handling. Suppress captures during transitions, support paused views and reproduce any lens mask. Describe only actual visible objects and active cues. Match room muffling, rope knocks and footsteps to the existing sound enablement path. No autoplay or sound-only instruction.

**Quality gate.** Compare 02/03/04, 05/06, 09 and 19/20/24 at equal display size. From standing height the framed painting, star rail, window seat, working shutter, blue glass and wet edge of the sea should read without a tooltip. Record differences and correct the first route before copying its materials into other spaces.

## 3. Finish the weather deck

- [x] **01 Quarterdeck.** Connect one normalized rudder value to wheel angle, drum winding, rope payout, the full-size tiller below, indicator and stern current. Verify both hard stops, release, recenter and reboarding. Keep true compass heading fixed at berth. Include the mitten, a place to sit and gold transom lettering readable from the rail.
- [x] **02 Main deck.** Build three raked masts, eight square sails, two jibs, spanker, pennants, standing rigging, blocks and running lines terminating at actual pins. Use segmented, rest-length-constrained curves for slack ropes. Anchor sail vertices along the yard and clews. Vary belly, leech flutter and line tension with displayed wind and the three trim settings. Test low wind, gusts and maximum deflection inside the profiled glass. Add the longboat on chocks, palm guard, white patch and a clear view through the grating. Verify the same strip of shade crosses the deck and mess.
- [x] **03 Forecastle.** Link windlass rotation, chain travel through the hawse and anchor depth, stopping at the white mark. Place the echoing watch bell, swallow carving, netting and walking stop. Match water displacement to the lacquer wave profile, add contact foam, a curved meniscus and fish scattering around the flukes. Sample deterministic low-frequency waves and wind in ship space. Drive wake from rudder or passage, never move the walker under a rocking camera. Reuse the painted water approach from the [lake work](2026-12-15-lake.md).
- [x] **04 Lookout.** Climb from a marked stance to a guarded main top in one action. Include oilskin, leather sling and three etched stops. Reuse the telescope’s aim isolation and safety pattern, using the ship and mapped room cameras at the same magnification. Honor occlusion by yardarms, rail and sail. Verify globe, eye and wave stops against the built meshes. If the picture atlas is missing, keep free aiming and omit the missing target. Retain the climb origin, cancel safely and descend without a jump.

[Phase 3 controls, captures and measured limits](../../ship-validation/phase-3/README.md)

## 4. Make the living deck feel occupied

For each destination author an entry view, reverse view, working distance and one inspection view. Put handle pivots, seat positions and interaction extents in the same data as their mesh. Openings remain navigable with the largest combination of props deployed.

| Destination | Room and small details | Action and proof |
| --- | --- | --- |
| [x] 05 Great cabin, final pass | Curved mahogany lining, padded five-bay bench, worn rug with compass star, sleeping curtain, square handwriting and messy corrections. | Revisit the stage 2 loop after the surrounding rooms load. Check all shutters independently, the view from the cushion and the captain's three ribbons. |
| [x] 06 Chart room | Shallow drawers and recessed pulls, chronometer, dividers, map weights, rolled charts, navy star plate. Draw the coast from actual quilt folds and fix two registration pins. | Select coastline, depths or night sheet. Rotate freely or one increment, snap close to the pins and lift it. Confirm the quilt, Eye and dashed route remain legible on a phone. Show the same room features from the lookout. |
| [x] 07 Naturalist’s study | Green painted drawers, curved porthole light, white tray, nautilus, gimballed lens, paired drawings with blue ties. Nest the gilt sample in the shell to reconcile shot 11 with the design. | Select thread, gilt or water. Switch light source, inspect magnification, turn each card. Show the rope twist, painted fleck and dusk organisms. Give each a text equivalent and a flat inspection if optics fail. |
| [x] 08 Mess | Long scrubbed table beside the lightning scar, hinged leaf, seven settings, an eighth cup with a matching ring, a drawer beneath the leaf. | Deploy the leaf, set the cup and wind the six-note music box. Drive its punched strip and sound from one sequence. Check the same tune muted and the moving grating pattern after a sail change. |
| [x] 09 Galley | Brick stove, copper rack, tied pot, herbs, kettle steam, recipe on a chart scrap, peel curling over the counter. | Choose mint or orange, pour and serve through the hatch. Give the tray a single owner. Serve with and without the eighth cup, retry, interrupt and leave. Verify both rooms agree before the unseen return. |
| [x] 10 Berths | Staggered catenary hammocks, patchwork, chests, painted dog, seven knots, crescent and star holes with a rear lamp. | Rest, look up through the punched constellation, still the hammock and stand. Start still under reduced motion. Check headroom from the lying eye and do not advance the clock. |

Finish 05–07 as the survey rooms, then 08–10 as the crew’s living spaces. Reuse the star in the atlas, log, hammock and Little Moon sightline. Keep the personal marks distinct. Avoid putting a smaller ship in these rooms.

**As built** · [Frames 09–14 and verification](../../ship-validation/phase-4/README.md). All six destinations have paired approaches. The 129 desktop and touch captures cover the five shutters, three sheets, three samples, music strip, both brews and the lying eye. All 87 visibility pairs matched. Carry the mess and forward berth costs into the release pass.

## 5. Open the lower hold and the unseen watch

- [x] **11 Workshop.** Curve the ribs down around the bench. Fit chisels into their keeper, model wood curls and bench holes, and put a red pencil by the unfinished star. Connect the model wheel to its own crossed lines beneath a removable cover. Through the grille the real tiller indicates the helm setting independently. Open the star box to reveal an empty miniature pedestal.
- [x] **12 Cargo.** Alternate casks with fish-shaped chocks and marked crates under the hatch. Project three stencil shapes from the lantern onto the cloth with a local mask. Any opening order reveals the meridian, lens and the only nested Celestial. Use a bounded small model with a glowing stern and no recursion. Keep handles and lids clear of the path.
- [x] **13 Sounding well.** Inset the brass ring and disc flush with the planks. Cut an actual sight volume through the keel. Wind the marked line over a guide into a sealed tube. Derive the first stop from the local inner glass intersection. Show the physical lead stop, tap and tremor while a second, fainter weight continues with reel travel. Confine the impossible depth to the disc with a bounded local scene or masked shader. Depth order the line, caustics and luminous creatures from oblique angles. Test lowering, holding, hauling back and leaving mid-action. Provide a close view with a steeper pitch than walking permits. Under reduced motion use discrete depths and a visual stop mark.
- [x] Implement the watch as local staged changes sampled from displayed conditions. Morning peel and drying soundings, secured patch in wind, wet oilskin and drip pan in rain, halo sketch at dusk, sugared peel after tea and rare footsteps above the hold. Keep an event pending until **every** affected object is out of all active views, including the hatch, doorway, spyglass, inspection and any reflections. If visibility is uncertain, defer. Never move a selected object, change a route or undo a visitor setting. Test with culling disabled, a rapid turn, repeated serving and an interrupted visit.
- [x] Drive shared light and season from the displayed calendar. Use displayed motion seconds for waves, pennants, dust, steam and soft sounds. Use pausable local action progress for deliberate controls. Freeze decorative movement under reduced motion while leaving actions operable. Pause must not accumulate a backlog of sounds or movement. Exercise resume, reconnect and switching studies. Keep cues idempotent across redraws and dispose voices on exit.

**As built** · [Frames 15–20 and watch verification](../../ship-validation/phase-5/README.md). All three hold stations and the private watch are present. Both tea services and reboarding passed on desktop and emulated touch. All 87 visibility pairs matched. Include the workshop in the Phase 6 performance pass.

## Storyboard acceptance sheet

Use the exact numbered illustrations in the [viewer](../../storyboards/celestial.html). Add named, reachable poses in the ship fixtures. For the first blockout start 04 near [18, −3.4] aimed around −110° from the bow, 05 on the quarterdeck looking forward, 06 along the port rail around +140°, 07 just aft of the windlass facing the neck, 08 at the main top facing starboard and 09 facing aft from the cabin threshold. Adjust to finished clearances, then freeze position, surface, yaw, pitch, FOV, focus, study time and mechanism values in a versioned fixture. Only genuine action views use special optics. Never widen the test camera or remove collision to make a comparison pass.

| Frame | Fixed evidence in the ordinary view | Movement or change to record |
| --- | --- | --- |
| 01 | Attic, globe under storm painting, daybed, telescope, distant pedestal | Approach from the doorway without an arrow. |
| 02 | Both chocks, velvet, full glass outline, ochre stripe, cream sails, wax at right | Move off broadside and see glints move over the model. |
| 03 | Gilded stern, lit window, thread tied to navy rail | Track knot center across the scale change. |
| 04 | Bell, foreground knot, giant telescope, blue cushions | Strafe, then pan to the daybed. Same eye for 22. |
| 05 | Wheel rim, needle, longboat and working deck framed by shrouds | Turn, release, look aft at wake. |
| 06 | Pins and coils below the storm painting and two gauges | Trim to open a view between the lines. |
| 07 | Bell and windlass leading to bowsprit, pores and wax edge | Pay chain through the hawse and walk to the stop. |
| 08 | Sling, stitched sail below, quilt and charts beyond | Pan to the real telescope. Aim and descend. |
| 09 | Five stern lights, globe, lapis cushion, desk, berth | Sit, move the blue weight and open a shutter. |
| 10 | Tracing, pins, chronometer, dividers, star plate | Align coastline, then lift the tracing. |
| 11 | Rim-lit specimens, shell, working lens, blue ties | Change the light and read a card back. |
| 12 | Long table, mast, checkerboard, blue cup on a hook | Compare trim extremes. Set the cup down. |
| 13 | Steam, bright copper, curling peel and hatch | Follow the tray through to the mess. |
| 14 | Staggered canvas, dog portrait, pierced stars | Rest, still the hammock, stand. |
| 15 | Bench curls, star blank, pulley cords and rudder | Compare workshop model and ship linkage. |
| 16 | Lit crate against dark ribs and casks | Reveal one smaller ship and its lit stern. |
| 17 | Flush lens in floor, reel, knots and cyan spill | Follow the line from hand crank into the water. |
| 18 | Solid lead above faint double and jellyfish | Record the instant the two depths diverge. |
| 19 | Shuttered amber lamp, cool stern pane and distant frame | Two shutter motions, then darkness. |
| 20 | Same painting as 06 with one long reply | Test from both stern and lens, including muted. |
| 21 | Compass, cork, filled sail, night mist | Accept or decline while in full control. |
| 22 | Same rail, knot, telescope and skylight as 04, now luminous wake | Steer gently, then leave the wheel. |
| 23 | Three-masted sister with an empty deck and warm windows | Pass close enough to see the cups. Answer the tune. |
| 24 | Same pedestal composition as 02 after dark | Return with shade open, then closed. Only the pinprick changes at fixed time. |

**Review method.** Place the illustration, full render and representative phone crop together, with a nearby reverse angle beneath. Evaluate (1) silhouette and composition, (2) material distinction and joinery, (3) light direction, warmth and contact, (4) specific signs of use, and (5) legible action and spatial continuity. Mark each missing, partial or convincing, with one concrete difference and owner for any miss. Proposed full-tier gate is no missing criterion, convincing composition and interaction, and at least four convincing criteria per frame. Also require the normal view on plain to preserve the named focal objects, room bearing and action. Compare controlled renders to each other for regression pixels. Never use a pixel difference against a painting as the visual verdict.

## 6. Measure and release the moored ship

### Cost and resilience

**Existing limits.** Preserve the cabin and Oak suites. The [observatory report](../specs/2026-11-30-sky-room-explorer-observatory-design.md) recorded a 32 ms queued Sky Room build and eight furniture meshes. Those are historical observations. Checks 116 and 118 currently cap the Sky Room at 35 ms and eight meshes, the five-room sum at 120 ms, u1 at eight additional calls over 4d, 1.1× yard and +0.05 over 4d. Preserve the other queued-room and paired checks. Re-measure at stage 0. No ship detail imports, textures or passes on the yard route. Zero added draw calls at non-visible poses.

**Proposed ship targets.** Validate these in stage 2 before expanding. Publish evidence for any revisions. These are planning targets, not measured performance.

| Measure | Target and method |
| --- | --- |
| Entry | Five cold and five warm runs on the same reference hardware. Time request, transfer, decode, build, first update, first GPU draw and first controllable frame separately. Aim for ≤100 ms combined median CPU construction and first update, in roughly 8 ms work chunks. Warm entry ≤500 ms to readiness excluding the intentional transition. Keep the cottage responsive during cold loading. |
| Walking | Sample actual rendered frames after settling, at least 30 seconds per route. Aim for ≥24 fps median and ≤50 ms p95 frame interval at the selected tier, avoiding any steady-state stall over 100 ms. Record refresh rate, CPU, GPU, renderer, pixel ratio and tier drops. Measure the worst open deck including the room and skylight. |
| Work per frame | Initial full desktop guardrails of 120 calls and 250k visible triangles across all passes. Record totals and per-pass counts without renderer counter resets hiding the earlier draw. No extra room render per stern pane. One room target at most, bounded by drawing buffer size and a 2 MP cap. |
| Ship art | Separate envelope from yard and cabin. Aim for ≤2 MB additional encoded art needed for the first route and ≤6 MB total. Three 2048² plus one 1024² RGBA8 texture with mips cost about 69.3 MiB. Cap new resident texture storage at 80 MiB on full and 32 MiB on light/plain using smaller exports or eviction. Report target buffers and geometry separately. |
| Reboarding | Ten repeated board, inspect, return cycles. After warmup, renderer texture, geometry and program counts must plateau. No duplicate listeners, sounds, timers or retained render targets after disposal. |

If constrained, first cull unseen cells and batch static trim. Then reduce hidden subdivisions, particles, distant rope strands and target resolution. Light keeps geometry, artwork, light pools and parallax with cheaper edge highlights. Plain draws the real room directly, a simple inward shell, low-cost waves and flat fallback where needed. Preserve legible paper, tactile controls, story signals, navigation and the red knot on every tier. Use the downward-only meter and existing view budget. Do not permanently hold the meter just because a room background is present.

### Automated and visual checks

| Proposed coverage | Required regressions |
| --- | --- |
| `test/ship-plan.test.js`, `test/ship-walk.test.js` | Station profile, mast and rig containment, stair schedule, reachability, headroom, kinematic sweeps, wrong-deck taps, returning and save validation. |
| `test/ship-render.test.js`, `test/ship-room-view.test.js` | Frame mapping, piece exclusions, real parallax, depth order, sky visibility, thrown pass recovery, missing materials, deterministic builds and disposal. |
| `test/ship-actions.test.js`, `test/ship-art.test.js` | Linked controls, hidden changes, studies, pause, motion, atlas rects, asset budgets, masks, idempotent cues and missing detail. |
| Existing place, space, sound and capture tests | Yard, cabin, Oak, telescope and painting paths with and without saved ship state. Restore a valid standing pose after a reload, new tab, disabled storage and forget/undo. |
| Ship browser suite | Keyboard and 390 × 844 touch round trips. Full, light and plain, 1000 × 600 fixed comparison and large desktop. Day, dusk, rain, night, paused, muted and reduced motion. Walk both stair loops. Reproduce paired signal, trim, tea and sounding shots. Test actual phone hardware separately where available. |

- [x] Use `waitRender` or equivalent advancement of the rendered step before sampling. Freeze study and motion inputs for paired visual comparisons. Record exact browser poses, drawn IDs, live panes, shader state, local controls, selected tier and any skips. Repeat selected shots twice, including a changed focus, and record differences. Include a 360° turn on each level, approach in motion and an off-axis check one pace either side of each critical vignette.
- [x] Inject delayed and failed module, room target, atlas, shader, optional prop, sound and context loss. Exercise cancellation, double entry, resize, background tab, stale callbacks and lost focus during the transition. Remove failed optional props from picks, collisions and descriptions. A required shell failure restores the Sky Room. A lost 3D context follows the existing painting fallback. Check `?ship=0`, `?oak=0`, `?interior=0`, `?space=0`, `?check&bare=1` and partial furnishing fixtures. Keep a PNG at the rail, stern, lookout and well.
- [x] Register every new JS/MJS file, including tests and tools, in `package.json`’s explicit syntax list as it lands. Keep the ship suite independently runnable and append integration checks without changing existing check numbers. Record failures and retests. Do not replace previous evidence with a lucky run.

Run from the implementation checkout. In one terminal start a disposable world and stop it after validation.

```sh
TMP_DB_DIR="$(mktemp -d)"
A_VIEW_DB="$TMP_DB_DIR/world.sqlite" PORT=4190 node src/server.js
```

In another, once the listed tests and suite exist, run the following on the same machine without display sleep. Set `BROWSER_EXECUTABLE` if necessary. Keep the output directories separate from committed evidence.

```sh
OUT="$(mktemp -d)"
export SKY_PREVIEW_URL=http://127.0.0.1:4190
export SHIP_VALIDATION_DIR="$OUT/ship" SPACE_VALIDATION_DIR="$OUT/space"
export INTERIOR_VALIDATION_DIR="$OUT/interior" OAK_VALIDATION_DIR="$OUT/oak"
export KEEP_VALIDATION_DIR="$OUT/keep" SOUND_VALIDATION_DIR="$OUT/sound"
node --test test/ship*.test.js test/interior.test.js test/interior-furniture.test.js test/furniture.test.js test/walker.test.js test/tap-walk.test.js test/place-memory.test.js test/sight.test.js test/window-view*.test.js test/space-view.test.js test/view-capture.test.js test/sound.test.js
node scripts/check-ship-browser.mjs
ABBA_PAIRS=4 node scripts/check-space-browser.mjs
node scripts/check-telescope-browser.mjs
KEEP_3D=1 node scripts/check-keep-view-browser.mjs
node scripts/check-sound-browser.mjs
(for f in scripts/deploy.sh deploy/*.sh; do bash -n "$f" || exit 1; done)
shellcheck scripts/deploy.sh deploy/*.sh
npm run check
npm test
git status -sb
```

- [x] Select the comparison sheets, the mobile round trip, key failure frames and matching JSON. Add specific image exceptions to `.gitignore`. Document the result, equipment, budget misses and remaining visual differences in `docs/ship-validation/README.md`. Update README behavior and honest limits, CLAUDE architecture and commands, DESIGN progress and ARTWORK provenance. Append **As built** with actual numbers to the design at implementation close-out. Leave the preview opt-in until the everyday walk meets the review criteria. Run default-on and opt-out checks again after the switch. Before merge, require Checks/Node 24 and Checks/Node 26, then squash.

### As built · Phase 6 review, 20 December 2026

[Comparison sheets, routes and measurements](../../ship-validation/phase-6/README.md) · [Qualification design](../specs/2026-12-20-celestial-qualification-design.md)

The review covered all 21 illustrations, 13 destinations, 19 recovery scenarios and four layouts. All 321 visibility comparisons matched. Fourteen illustrations met the visual threshold. Keep boarding opt-in until the seven remaining views and performance misses in [#106](https://github.com/hybridmachine/theplaces.online/issues/106) are resolved. The default-on review and night crossing are still pending.

### As built · Phase 6 visual follow-up, 20 December 2026

[Seven revised views](../../ship-validation/phase-6/sightlines/README.md) complete the visual review. The repeat covered 289 views, 329 matched visibility pairs, both stair circuits, 19 recovery cases and four 30-second walks. Cold construction and main-thread assembly still miss their targets. Keep the loading and release tasks open.

### As built · Phase 6 boarding, 21 December 2026

The [boarding profile](../../ship-validation/phase-6/loading/README.md) measured 89.4 ms cold and 30.8 ms warm construction and first update. Median readiness reached 391.5 and 168.1 ms before the crossing. The longest assembly slice took 5.8 ms across 15 visits. The largest cold loading gap was 83.1 ms. A live rail view initially reached 144 calls with a burning hearth. After bounding the fireplace and outdoor objects against the two openings, the full walk peaked at 104 calls and 240,624 triangles. All 331 visibility comparisons and 21 recovery checks passed. Default enablement and its release checks remain open.

### As built · Phase 6 release, 21 December 2026

The [release review](../../ship-validation/phase-6/release/README.md) covers all 21 moored frames, 13 destinations, 331 visibility comparisons and 21 recovery cases. Default boarding, saved reload, `?ship=0`, the previous `?ship=1` link and touch return passed. The full-detail repeat reached 30.03 fps at 1440 × 810 with a 33.9 ms p95 interval. Construction and first update measured 97.8 ms cold and 30.8 ms warm. The first skylight interval fell from 228 ms in the isolated sweep to 38.2 ms after bounding the yard draw. The busy-machine run missed cold construction at 151.8 ms. The cottage suite passed 224 of 226 checks, with isolated passes for both timing misses. All 1,222 tests with two workers passed. Physical phone and screen-reader use remain unverified. Sailing is separate.

## 7. Optional night crossing

- [ ] Keep this chapter behind a separate switch until reviewed. With the chapter disabled, the tracing, log, second sounding and ordinary signal still work. With it enabled, use the displayed night condition to make a repeatable invitation available. After a pair of answering flashes reveal a second compass heading. Only **Sail the night crossing** starts it. Declining, missing a cue or turning away costs nothing.
- [ ] Add a private, pausable sequence of departure, open water, meeting and return. Save the moored controls. Haul the anchor and trim sails on departure. Keep geometry and collisions ship-local. Crossfade the bounded water edge into a distant mist band, extend water sampling at low elevation and carry the wake around a stable hull. Attenuate the lower room through mist while keeping the real upper room, cork and glints fixed. Steer the luminous lanes and wake without rotating the enormous room or forcing camera motion.
- [ ] Reuse the exterior hull at distance for the passing sister. Show eight cups in her lit stern windows, an empty deck and an answer using the last two music-box notes. Join the two sounding weights for the duration. Visitors can walk below or sit through every phase. Provide a quiet, discrete reduced-motion version.
- [ ] Restore the saved moored controls and normal sea on passage end, dawn or **Return to berth** without relocating the visitor. **Return to Sky Room** aborts directly. Reload moored. Test another tab at the same moment sees the ordinary vessel. Compare 04/22 and 02/24 at identical marks. Re-run stage 6 budgets and document the crossing separately before enabling it.
