# Storyboard richness implementation plan

**Phase 1 implemented · 14 December 2026** · [Design and visual criteria](../specs/2026-12-14-storyboard-richness-design.md) · [Seven comparisons](../specs/2026-12-14-storyboard-richness.jpg) · [Old Oak release evidence](../../oak-validation/README.md#release-walk)

[Review the result](../../oak-validation/fork-comparison.jpg) · [Measurements and remaining checks](../../oak-validation/README.md#great-fork-visual-pass)

The [canopy and arched windows follow-up](2026-12-14-great-fork-canopy.md) extends the Great Fork before phase 2.

**First deliverable** — One finished walk from the entrance through the Great Fork, up stair A and back. Review the same walk after shaping the tree, after lighting it and after furnishing it. Keep those three comparisons so the contribution of each change is clear. Decide which treatments to repeat only after walking the result.

## 0 · Fix the comparison views

- [x] Extend the capture list in `scripts/check-oak-browser.mjs`. Use the existing `stand` and rendered-frame wait. Append assertions after the existing checks. Record pose, tier, light study, viewport, visible rooms and live views next to each image. Keep the original walking tests independent of the posed shots.
- [ ] Reproduce the remaining non-hall views on each later phase’s implementation base. The Great Fork baseline is captured. Use 1000 × 600, device scale 1, `?check&tier=full`, day except for arrival at dusk. Positions are metres in the named frame. Yaw and pitch are radians. Keep the visitor’s normal 1.60 m eye and field of view.

| Review name | Place / surface | Position | Yaw | Pitch |
| --- | --- | --- | ---: | ---: |
| fork-arch | treehouse 02 | [0.05, −5.12] | 0.36 | 0.17 |
| garden-stair | yard | [−0.5, 12.8] | 2.52 | 0.27 |
| hide-room | treehouse 08 | [17.5, −4.12] | 2.67 | −0.25 |
| bridge-west | treehouse 24 | [5.8, 9] | −π/2 | −0.12 |
| heartwood | treehouse 29 | [0.16, −1.27] | 0 | −1.2 |
| root-door | treehouse 31 | [0, −2.63] | π | −0.20 |
| arrival-dusk | yard | [0, 0] | π/2 | 0 |

- [x] Also capture the hall looking back from 02 at [5, −4.6], yaw −0.94, pitch 0.22, day and dusk. Keep the existing rise, table, gallery-table, lake and returning views. The garden round trip crosses the arch approach laterally.

## 1 · Finish the Great Fork

### 1A · Make the tree carry the gallery

- [x] Add sightline and clearance tests in `test/oak-render.test.js` and `test/oak-heartwood-render.test.js` before changing geometry. Preserve the gallery ray to the runner, the open arch and the view down through the well. Check the 90 cm walker on both sides of the trunk and 2.20 m overhead on the route.
- [x] Join `forkCollar` in `public/space/oak-heartwood.js` to the upper boughs in `public/space/oak-rooms.js` with a common profile at the seam. Anchor the shape at the existing openings. Keep the inner shaft, Green Landing cut and floor joins watertight. Sculpt the exterior between anchors. Shape braces and rim returns inside the existing gallery envelope.
- [x] Review the bare hall from below and above. Trace the arch up into a fork and out to a bearing. If the ceiling obscures the join, change the near edge and brace profile within the available space. Keep the gallery path, void, stair and camera fixed.

### 1B · Separate daylight, lantern light and materials

- [x] In `oak-rooms.js`, vary the baked day and lamp weights by proximity to openings and shelter beneath the gallery. Add vertices only where light changes across a broad face. Use vertex colour for grounding and the floor shader for table contact shade. Tie the sun patches to daylight. Use `setLight` to vary strength with the displayed frame. Verify no sun flecks remain at night or slide when the camera moves.
- [x] Give `lit` and `flush` a small finish selection independent of the pickable mesh name. Batch by room, mesh role and finish. Reuse `interior/light.js` material options and the wood already requested by `SpaceView.loadOak`. Reuse the existing texture downloads. Preserve `oak-floor`, `oak-stone-floor`, folding door names, flat fallback and disposal.
- [x] Compare day, rain, dusk and night with the same camera. Keep cool light at the lake opening and a warmer pool by the arch. Exercise the flat-light and failed-window fixtures.

### 1C · Show who uses the room

- [x] Refine the table, runner, cups, jug, lantern housings and wall bays in `oak-rooms.js` and `great-fork.js`. Follow the Tea Room’s turned profiles. Keep all tabletop pieces inside the existing `oakFittings.table` footprint and away from the gallery ray. Skip their geometry and contact marks in bare mode.
- [x] Run the round trip on keyboard and touch. At phone width, review the table, arch and rising stair from the two hall poses. From the gallery identify the same runner. On the way out, follow the rail to the entrance. Verify a paused **Keep this view** preview in the hall.

**Decision after 1C** — Compare the three passes at equal scale. Keep silhouette and route lighting on every tier. If entry stalls, simplify repeated profiles and defer off-route detail before adding another material or expanding to another room.

## 2–5 · Extend the approved treatments

Each row is a separate reviewable change. The yard work can proceed independently once the baseline exists.

| Order | Work and ownership | Proof before moving on |
| --- | --- | --- |
| 2 · [Garden stair](2026-12-15-garden-stair.md) and [Nest Hide](2026-12-14-nest-hide.md) | In `public/space/scene/trees.js` and `treehouse.js`, fit root flares inside the exclusion radius, support knees and the hood. In `oak-rooms.js`, shape the sill around the existing pane and refine the sketchbook on its current desk. | Repeat landing clearance, folding door and every tread pick. Review garden-stair, door and hide-room. Keep the centre and ±0.50/±0.90 m nest tests, empty, perched and delivery fixtures. Preserve the actual nest anchor and flight. |
| 3 · [Heartwood and root door](2026-12-15-heartwood.md) | In `oak-heartwood.js` and `oak-details.js`, profile the rail, taper the roots and build the stone surround. Update the lantern geometry and `heartLights` together. Use one carving recipe for 20 and 31. | Descend and return through all four recesses. Preserve the 72 steps, turn-aware picks and restores, open well and 2 m turning circle. Compare Ancient Hollow and root carving side by side. No door detail before the third turn. |
| 4 · [High Bridge and garden](2026-12-15-high-bridge.md), then [Crown](2026-12-15-crown.md) | In `oak-decks.js`, follow `highBridgeHeight` for collars and board ends. Add the open garden ribs and planting in the existing deck and furnishing batches. Keep the expanded branches local to the oak scene. | Cross both ways and from below. Review bridge-west, lantern-walk, hall-crossing and the Crown views. Keep the 40 cm sag, real lantern sightline, rain, sky and clear landings. |
| 5 · [Cottage approach](2026-12-15-cottage-door.md) and [shore](2026-12-15-lake.md) | Tune existing scatter groups in `shared/lakeside-dressing.js` and `scene/cover.js`. Work on eaves in `scene/cabin.js`, shoreline tone and water in `scene/ground.js`, distance in `scene/hills.js`. Preserve the path centre, garden cycle and weather samplers. | Compare arrival day, dusk, rain and plain tier, cabin-front, shore, a live cabin window and the Crown. Check lit and unlit cottage states. Keep the water quiet enough to see ripples. |

After these reviews, select the next room pair from actual walks. Start with the Library and Reading Nook if their repeated shelving still dominates. Reuse the finish and lighting work. Require a before frame and a clear reason to change each additional room.

## Verification and cost

The [phase 5 report](../../oak-validation/phase-5.json) recorded a 22.3 ms build and a further 67.6 ms first update. The existing build check is under 100 ms for the build alone. **Proposed target** for this pass is under 100 ms combined on the same reference setup. Record both components separately over five fresh loads, with median and worst case. Measure first rendered entry separately since construction excludes downloads and shader compilation.

- [ ] Record calls, triangles, new encoded bytes and paired frame times before and after at the affected views. Require zero extra calls at the culled woods pose and preserve the existing cabin timing checks. Keep at most three live views on full and two on light/plain, including the canopy background. Keep the yard art under 4,000,000 bytes. Any new map needs a demonstrated close-up benefit, an offline export, provenance in `ARTWORK.md` and a missing-art test.
- [ ] Run `npm run check` and `node --test test/oak*.test.js test/space*.test.js test/dressing.test.js test/life*.test.js test/walker.test.js test/tap-walk.test.js test/window-view*.test.js`. Register any new JS or MJS file in the syntax list. Keep runtime dependencies and the build process unchanged.
- [ ] Follow the [browser workflow](../../../.agents/skills/browser-validation/SKILL.md). Start with `A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 node src/server.js`. Point `OAK_VALIDATION_DIR`, `SPACE_VALIDATION_DIR`, `INTERIOR_VALIDATION_DIR` and `KEEP_VALIDATION_DIR` at separate temporary directories. Run `node scripts/check-oak-browser.mjs` per phase, then the space and telescope suites and `SKY_PREVIEW_URL=http://127.0.0.1:4190 KEEP_3D=1 node scripts/check-keep-view-browser.mjs` before release.
- [ ] Review full and plain frames, light-tier transitions, 390 × 844 touch with reduced motion, pause, bare rooms, corrupt wood, failed panes and flat light. Check `?oak=0`, `?interior=0` and `?space=0`. Keep descriptions accurate in degraded states.
- [ ] Run shell syntax checks per deployment script, ShellCheck, `npm run check` and `npm test` before pushing. Keep selected comparisons and matching JSON only. Update affected docs and append **As built** to the design with measured results, misses and unverified devices when implementation lands.
