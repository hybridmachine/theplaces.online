# The Old Oak walk

## December 15 storyboard comparisons

Each pair uses the same viewpoint before and after that part of the walk changed. The lake pair revisits the view from the Crown after the lake pass.

| Along the walk | Before | After |
| --- | --- | --- |
| [Garden stair](#garden-stair) | [Landing](garden-hood-before.jpg) | [Leaded light and lantern](garden-hood.jpg) |
| [Nest Hide](#nest-hide) | [Window](hide-room-before.jpg) | [Bowed sill and desk](hide-room.jpg) |
| [Heartwood](#heartwood-and-root-landing) | [Root Landing](heart-door-before.jpg) | [Carving under the arch](heart-door.jpg) |
| [High Bridge](#high-bridge-and-canopy-garden) | [Crossing](bridge-west-before.jpg) | [Rope rails under the boughs](bridge-west.jpg) |
| [Canopy Garden](#high-bridge-and-canopy-garden) | [West bed](bridge-orchard-before.jpg) | [Ferns and hanging fruit](bridge-orchard.jpg) |
| [Crown](#a-seat-in-the-crown) | [West bench](crown-seat-bench-before.jpg) | [Fan back and cushion](crown-seat-bench.jpg) |
| [Lake from above](../space-validation/README.md#under-the-same-sky) | [Open water](../space-validation/review/lake-crown-before.jpg) | [Reflected hills](../space-validation/review/lake-crown.jpg) |
| [Cottage](../space-validation/README.md#under-the-cottage-eaves) | [Front wall](../space-validation/review/cottage-door-before.jpg) | [Vines and lintel](../space-validation/review/cottage-door.jpg) |

## Running the walk

Run `node scripts/check-oak-browser.mjs` with a throwaway database on port 4190. Use `OAK_VALIDATION_DIR` for temporary captures. The same checks follow the space suite. The driver aims the view and uses the forward key on desktop and screen picks at 390 × 844 with reduced motion. After placing the visitor at the approach it never assigns a position during the round trip. Each report includes the sequence of surfaces, reload checks and fallback cases.

The timing sample draws the yard directly twelve times at a north-facing woods pose and synchronizes with WebGL. This measures submission and completion of the scene draw, excluding the painterly pass and page loop. The byte sample totals encoded resource bodies for oak-named modules and the wood surface, including modules also loaded without the preview. Build time excludes downloads. Hardware, browser scheduling and concurrent tests affect timings.

[Phase 1](phase-1.json) passed 11/11 focused browser checks. The first build took 76.3 ms with 10 meshes and 390,347 encoded bytes in the resource sample. The lake pose used 1 live pane. At the woods pose, the preview changed 15 calls to 15 and 0.383 ms to 0.492 ms.

[arrival](arrival.jpg) · [arrival-dusk](arrival-dusk.jpg) · [garden](garden.jpg) · [garden-dusk](garden-dusk.jpg) · [approach](approach.jpg) · [landing](landing.jpg) · [rise](rise.jpg) · [table](table.jpg) · [returning](returning.jpg) · [lake](lake.jpg)


[Phase 2](phase-2.json) passed 24/24 focused browser checks. The first build took 27.1 ms with 13 meshes and 402,821 encoded bytes in the resource sample. The lake pose used 1 live pane. At the woods pose, the preview changed 33 calls to 33 and 0.217 ms to 0.225 ms.

[lookout](lookout.jpg) · [porch](porch.jpg) · [nest-empty](nest-empty.jpg) · [nest-perched](nest-perched.jpg) · [nest-delivery](nest-delivery.jpg) · [nest-shift-0.9](nest-shift-0.9.jpg)

[Phase 3](phase-3.json) passed 34/34 focused browser checks. The first build took 27.1 ms with 13 meshes and 417,217 encoded bytes in the resource sample. The lake pose used 1 live pane. At the woods pose, the preview changed 17 calls to 17 and 0.133 ms to 0.217 ms.

[gallery-table](gallery-table.jpg) · [ancient-hollow](ancient-hollow.jpg) · [overgrown](overgrown.jpg) · [high-shelves](high-shelves.jpg)

[Phase 4](phase-4.json) passed 44/44 focused browser checks. The first build took 20.6 ms with 13 meshes and 430,418 encoded bytes in the resource sample. The lake pose used 2 live views. At the woods pose, the preview changed 17 calls to 17 and 0.158 ms to 0.142 ms.

[lantern-walk](lantern-walk.jpg) · [hall-crossing](hall-crossing.jpg) · [crown-cottage](crown-cottage.jpg) · [crown-bench](crown-bench.jpg) · [crown-lake](crown-lake.jpg) · [crown-return-dusk](crown-return-dusk.jpg)

### Cabin regression and timing repeats

The [timing record](cabin-timings.json) covers the first full run and its repeats. The 163-check space suite ran against an isolated phase 1 checkout (`0e592ed`, preview off for the legacy fixtures). It passed 161 checks. Checks 107 and 119 exceeded the limit of +0.01 of a yard frame. With the same limit and a separate browser run, 119 passed. Check 107 still missed by 0.008 with 12 pairs per pose and by 0.001 with 36 pairs.

On the isolated phase 4 build (`16dc617`, oak enabled), both checks passed with 48 pairs per pose. The largest differences were +0.009 against furnishing 4c and +0.006 against 4d. Draw counts matched the comparison furnishings at every pose. The two window-facing views show five additional exterior calls with the oak enabled compared with the earlier disabled run. Both sides of each furnishing comparison use the same yard.

### Release walk

[Phase 5](phase-5.json) passed 63/63 focused browser checks. The first build took 22.3 ms with 15 meshes and 449,947 encoded bytes in the resource sample. The lake pose used 2 live views. At the woods pose, the preview changed 15 calls to 15 and 0.125 ms to 0.158 ms.

[heartwood](heartwood.jpg) · [green](green.jpg) · [listening](listening.jpg) · [knothole](knothole.jpg) · [keeper](keeper.jpg) · [last-turn](last-turn.jpg) · [root-door](root-door.jpg) · [root-carving](root-carving.jpg)

Phase 5 runs the full-tier walk without a URL override. The two live views at the lake are the outdoor background and the window. The first update inside the entrance took 67.6 ms including the deferred shaft. The visible exterior changed the arrival sample from 40 to 43 calls and 0.225 to 0.250 ms. The garden changed from 36 to 40 calls and 0.117 to 0.133 ms. Each cost is a short sample on this machine. The [telescope checks](telescope.json) passed 12/12 with the treehouse on by default.

The release walk reproduces the storyboard's final review in stages. It combines the garden round trips, a keyboard walk from the Great Fork through the east loop to the root door and out to the garden, both bridges, individual climbs, restored turns, phone taps and a paused Keep preview. The remaining room connections are checked by reversible movement tests on the shared floor plan. Phone checks use Chrome touch emulation. The 63 release checks and telescope checks ran separately from the earlier long suite.

### Great Fork visual pass

[Storyboard, original hall and three passes](fork-comparison.jpg) · [Entrance](fork-rise.jpg) · [Hall](fork-wide.jpg) · [Tea things](fork-setting.jpg) · [From above](fork-gallery.jpg) · [Dusk](fork-back-dusk.jpg) · [Night](fork-night.jpg) · [Phone](fork-phone-table.jpg)

The four browser frames in the comparison use the day study at [1.04, −5.17] in room 02, yaw 0.26 and pitch 0.04 radians, full tier, 1000 × 600. The painting has a wider, taller view. Use `node scripts/check-oak-browser.mjs --fork` with the setup above to capture 13 full-tier poses and light studies. The full walk adds the reduced-motion phone, plain bare room and a paused night capture.

The [focused walk](fork-results.json) passed 68/68 checks, including the return from the nest and root door, both garden round trips, the gallery ray, fallback cases and the new review views. The woods pose kept 15 calls with the oak off and on. The [telescope](fork-telescope.json) passed 12/12 and [3D Keep](fork-keep.json) passed 53/53. The walk ran during final trim adjustments. Its first frame used the earlier gallery rail and its byte filter excluded the new Great Fork module. The hall review at the end includes the revised rail. After reusing box topology, the [short review](fork-review.json) passed 2/2 checks and all 13 poses rendered lit. A separate comparison found identical index and vertex attribute values across 79 furnished and 76 bare meshes before and after topology reuse.

[Entry timings](fork-timings.json) use five fresh Chrome pages per version, swapping the original modules at 6c87acd into the same server for the baseline. The order is ABBA, ABBA, AB. Use the full tier and day study. Build includes the oak windows. First update includes the deferred shaft. Entry starts **after** loading and building, assigns the rise pose, waits for the next rendered step and synchronizes WebGL. It includes scheduling and first draw, overlaps the first update and excludes downloads. Times are milliseconds, median / worst.

| Sample | Build | First update | Combined | Entry after build |
| --- | ---: | ---: | ---: | ---: |
| Original, final comparison | 21.9 / 22.2 | 67.4 / 67.9 | 89.1 / 90.0 | 108.5 / 121.2 |
| Furnished, before box reuse | 43.1 / 44.1 | 55.9 / 57.2 | 98.8 / 101.3 | 131.9 / 142.6 |
| Furnished, final | 36.2 / 39.6 | 49.7 / 50.2 | 86.0 / 89.8 | 120.7 / 121.6 |

The combined target of 100 ms was missed once before box reuse. All five final samples cleared it. First rendered entry still costs more. In the arch view, a direct draw of the oak room scene went from 30 to 35 calls and 77,482 to 123,530 triangles. Median time per draw rose from 0.150 to 0.183 ms across the five 12-draw batches. These exclude live yard passes and the page loop. The four runtime modules grew by 20,642 source bytes in total with no new textures. Future oak byte samples include `great-fork.js`.

Checks used local Chrome with emulated touch. The full space and cabin timing matrix, physical devices and other browsers were outside this review.

### Great Fork canopy

[Storyboard and matched pairs](canopy-comparison.jpg) · [Hall](canopy-hall.jpg) · [Lake](canopy-south.jpg) · [Roof from the crossing](canopy-lantern.jpg) · [Night](canopy-night.jpg) · [Phone](canopy-phone-stair.jpg)

The comparison starts from the furnished phase 1 renderer. The stair pair uses [0.62, −4.83], yaw 0.66 and pitch 0.14. The lake pair uses [3.37, 0.17], yaw π and pitch 0.12. Both use the day study at 1000 × 600, eye 1.60 m. The first row faces the stair from [1.52, −5.16], yaw 0.39, pitch 0.22. The roof view looks up from the crossing. Use the same temporary setup and `--fork` for the 22 full-tier frames.

[Paired timings](canopy-timings.json) follow the method above. The earlier renderer was saved immediately before the architecture work, including the shared room and window definitions. All ten pages rendered lit. Times in ms are median / worst.

| Version | Build | First update | Combined | Entry after build |
| --- | ---: | ---: | ---: | ---: |
| Furnished phase 1 | 36.2 / 37.4 | 49.6 / 50.1 | 85.4 / 87.2 | 129.3 / 135.1 |
| Canopy and arches | 39.5 / 42.7 | 49.6 / 58.2 | 89.8 / 100.9 | 137.2 / 142.2 |

The direct hall draw at the arch rose from 35 to 38 calls and 123,530 to 161,852 triangles. Median draw time went from 0.192 to 0.200 ms. One combined entry sample exceeded the proposed 100 ms target. All builds cleared the separate browser gate. The tube builder now writes directly in Three axes. A local A/B comparison with the previous helper found identical indices and vertex attributes across 81 furnished meshes (223,398 vertices) and 78 bare meshes (199,628 vertices).

The [Old Oak walkthrough](canopy-results.json) passed 68/68, including the bridge sightlines, garden round trips, all eight stairs, paused capture and degraded modes. The lake sample used two live views with a 39.3 ms build, 51.3 ms first update and 480,078 encoded bytes in the oak resource filter. The [telescope](canopy-telescope.json) passed 12/12 and [3D Keep](canopy-keep.json) passed 53/53. These runs used local Chrome and emulated touch. The complete space and cabin benchmark suite and physical devices were outside this review.

### Great Fork arrival

[Storyboard and last rise before and after](arrival-comparison.jpg) · [At the threshold](arrival-hall.jpg) · [One step in](arrival-sweep.jpg) · [Night](arrival-night.jpg) · [Portrait phone](arrival-phone.jpg)

The matched pair faces forward on the entrance centreline at y = −8.50 m. Moving the entrance changed x from −3 to 4 m. The camera stays at eye height 1.60 m, yaw 0 and pitch 0.08 radians. The upper right view is at y = −5.93 m with pitch 0.04. The next step is at −5.16 m with pitch 0.08. The same live water appears beyond the tea things throughout. On a 390 × 844 portrait screen the stair is partly outside the frame. Use the same temporary setup and `--fork` to reproduce the 29 full-tier views. The [complete walk](arrival-results.json) includes five phone and two bare views.

[Paired timings](arrival-timings.json) use the canopy implementation saved just before the entrance move, following the five-page method above. All ten pages rendered lit. Times in ms are median / worst.

| Version | Build | First update | Combined | Entry after build |
| --- | ---: | ---: | ---: | ---: |
| Canopy | 37.5 / 37.8 | 47.3 / 47.8 | 84.6 / 85.6 | 129.4 / 131.3 |
| New entrance | 37.4 / 38.3 | 50.6 / 52.7 | 87.9 / 90.2 | 160.1 / 170.7 |

The median wait for a rendered entry grew 30.7 ms. The new approach renders the yard through the lake opening as well as above the hall. Drawing just the room at the threshold took 38 calls and 169,276 triangles, up from 37 and 163,906. Median time per direct draw was 0.075 ms versus 0.092 ms before. These isolated draws exclude both live outdoor views.

All five paired builds plus first updates were below 100 ms. Separately, the walkthrough measured 48.1 ms build and 65.1 ms first update, exceeding that combined target at 113.2 ms. The build itself passed the gate. The walk recorded 481,614 encoded bytes in the oak filter and 15 yard calls at the woods pose with the oak off and on.

Local Chrome passed 68/68 Old Oak, 12/12 [telescope](arrival-telescope.json) and 53/53 [3D Keep](arrival-keep.json) checks, including emulated touch. The full space benchmark, other browsers and physical phones remain untested for this change.

### Great Fork curved stair

[Storyboard and matched stair views](stair-comparison.jpg) · [Entrance](stair-entrance.jpg) · [From the table](stair-hall.jpg) · [Descent](stair-descent.jpg) · [Dusk](stair-dusk.jpg) · [Portrait phone](stair-phone.jpg)

The matched stair pair uses [4.65, −5.10], yaw 0.31 and pitch 0.13 radians in 02. The entrance view repeats [4, −5.93], yaw 0 and pitch 0.04 from the arrival study. Both use the full tier and day study at 1000 × 600. The earlier renderer is the saved arrival version. Use `--fork` for the 33 desktop frames and the phone tap round trip. The full walkthrough also includes the keyboard climb, mid-flight restore, six phone views and two bare views.

At the centre of A the handrail bows 0.816 m east. The path is 4.656 m long in plan, across a 4.25 m chord. The camera rises smoothly from 5.68 to 8.92 m. On the recorded key climb the largest height change between sampled frames was 0.081 m going up and 0.079 m backing down. Pitch stayed at 0.14 radians. Reload restored the camera at 7.30 m. The tap check aims at visible surfaces through the centre of the phone screen, then uses the app’s picking and walking code.

The first phone descent hit the raised nosing above the intended tread. The final nosing sits flush with the tread and accepts floor picks. A ray test repeats this view for the first five treads down. Separate tests check all 17 steps across three lanes, 2.20 m overhead clearance, both directions of travel at 90 cm width, and older saves on both previous straight versions.

[Paired timings](stair-timings.json) used five fresh pages per version in the order above. Both sides use the same entrance. All ten pages rendered lit. Times in ms are median / worst.

| Version | Build | First update | Combined | Entry after build |
| --- | ---: | ---: | ---: | ---: |
| Straight | 37.5 / 41.5 | 51.2 / 53.7 | 88.7 / 94.6 | 157.6 / 175.9 |
| Curved | 41.0 / 41.6 | 53.5 / 53.8 | 94.7 / 95.4 | 157.9 / 172.5 |

The stair view kept 33 direct room draw calls. Triangles rose from 160,954 to 180,280. The median direct draw was 0.067 ms for both versions. All paired samples cleared the 100 ms combined target.

The [Old Oak walk](stair-results.json) passed 70/70 checks. The separate walk recorded a 43.6 ms build, 55.1 ms first update, 487,713 encoded bytes in the oak filter and two live views. All ten phone picks stopped within 3.3 cm. The woods pose kept 15 calls with the oak off and on. This review used Chrome with emulated touch. It did not cover physical phones, other browsers or the complete space benchmark.

### Great Fork foliage

[Storyboard and matched views](foliage-comparison.jpg) · [Entrance](foliage-entrance.jpg) · [Boughs](foliage-boughs.jpg) · [Crown](foliage-crown.jpg) · [Rain](foliage-rain.jpg) · [Night](foliage-night.jpg) · [Phone](foliage-phone.jpg)

The upper pair repeats the view from the crossing at [4.75, −2.22], yaw −0.96, pitch 0.67. The lower pair uses [4.23, −3.28], yaw −0.10, pitch −0.40 in 02. Both compare the curved stair version with the planted hall in the day study at 1000 × 600. The entrance, rain and night frames share [4, −5.93], yaw 0, pitch 0.04 in 01. There is no change to the walking lens.

The crown fills in between the roof ribs. In the hall, a band of leaves hangs below the upper rail and the brighter pools on the boards break up around recognisable leaf edges. The gallery still crosses the top of the entrance view. Walk onto the crossing to see the high crown. The light pattern dims with the weather but stays still as the outdoor branches move.

The [Old Oak walk](foliage-results.json) passed 70/70 checks. The review loaded the oak sprays in all 34 full, six phone and two bare frames. All ten emulated phone taps on A finished within 3.3 cm. The high bridge ray reached Lantern Walk and the crossing ray reached the floor at 4.08 m. Both rays previously struck leaves. The test now checks them with the atlas enabled. The final outer crown trim went in after the initial walkthrough page loaded and before the review pages, phone taps and paired samples. Tests also check the full card bounds at four floor heights and 2.20 m of headroom on A and F.

[Paired timings](foliage-timings.json) use the same five fresh pages per version and alternating order as the earlier measurements. All ten rendered lit. Times in ms are median / worst.

| Version | Build | First update | Combined | Entry after build |
| --- | ---: | ---: | ---: | ---: |
| Curved stair | 41.8 / 42.3 | 54.3 / 55.0 | 96.1 / 97.3 | 161.9 / 177.6 |
| Foliage | 45.4 / 45.9 | 52.9 / 54.0 | 98.2 / 99.9 | 176.8 / 179.7 |

The entrance changed from 38 to 39 direct room draws and 188,602 to 196,172 triangles. Median draw time was 0.083 ms in both. The crossing changed from 30 to 31 draws and held at 0.067 ms. The woods pose retained 15 calls. Live yard draws and the painterly pass are excluded from these direct draws.

All five paired samples cleared the 100 ms combined target with little margin. The separate walk overlapped other checks and measured 54.4 ms build plus 60.1 ms first update, missing the combined target at 114.5 ms. The browser gate applies to build alone. This review used Chrome and emulated touch. Physical phones, other browsers and the full space benchmark remain untested.

### Great Fork sunlight

[Storyboard and matched views](light-comparison.jpg) · [Entrance](light-entrance.jpg) · [Boughs](light-boughs.jpg) · [Tea table](light-boards.jpg) · [Rain](light-rain.jpg) · [Night](light-night.jpg) · [Phone](light-phone.jpg)

The top pair shows slide 4 and a 1400 × 840 canvas frame from the daylight video at [4, −5.93], yaw 0 and pitch 0.04. The video repeats the same seven seconds from the threshold, upper crossing and table. Camera movement and frame timing measurements are suspended while saving the frames, so capture overhead cannot shed the live panes. The linked stills and both matched pairs are browser screenshots with normal window budgeting and the page’s edge shading. The pairs repeat the foliage version and the lighting version at [4, −5.21], yaw 0, pitch 0.35, and [4.23, −3.28], yaw −0.10, pitch −0.40.

Run the short review with `node scripts/check-oak-browser.mjs --fork`. The motion check stands still in the entrance and draws the day study at 111, 117 and 111 seconds after the epoch. It samples the green channel in an 800 × 54 strip of floor and a 164 × 103 patch of foliage against bark. A change counts above five levels out of 255. It repeats the first two times at night and runs the sequence again under reduced motion. The dark floor checks for stray moving highlights while the leaves still move.

The [Old Oak walk](light-results.json) passed 71/71 checks in Chrome, including 34 desktop, six emulated phone and two bare review frames. The ten stair taps finished within 3.3 cm. The walk measured 48.2 ms build, 56.7 ms first update and 500,122 encoded bytes in the oak filter. The 104.9 ms combined measurement exceeded the 100 ms target. The automated gate is on build alone.

| Changed pixels | Floor | Leaves |
| --- | ---: | ---: |
| Day | 23,061 | 8,989 |
| Night | 0 | 6,970 |
| Reduced motion, day or night | 0 | 0 |
| Replay of first daylight sample | 0 | 0 |

[Paired timings](light-timings.json) use five fresh pages per version in the same order as the earlier comparisons. All ten rendered lit. Times in ms are median / worst.

| Version | Build | First update | Combined | Entry after build |
| --- | ---: | ---: | ---: | ---: |
| Foliage | 44.8 / 47.2 | 52.4 / 53.5 | 97.2 / 100.7 | 178.0 / 204.0 |
| Moving sunlight | 46.8 / 47.3 | 53.3 / 53.7 | 99.9 / 100.6 | 175.1 / 200.7 |

One baseline and two new combined samples exceeded 100 ms. The entrance kept 39 direct room draws and 196,172 triangles. Median draw time changed from 0.083 to 0.092 ms. At the crossing both versions used 31 draws and 0.075 ms. Direct draws exclude the live yard and page loop. Physical phones, other browsers and the full space benchmark remain untested.

### Great Fork review fixes

The [review comparison](review-fixes.jpg) shows the tabletop from the same position before and after the shadow correction. The lower views show the open threshold from above and one of the three pressed sprigs. The earlier studies above preserve their original captures.

The phone walk now starts at [4, −5.93] in the Entrance Hall. It approaches the foot of the curved stair before entering the flight. The route test repeats the walk to every tread and the Upper Gallery with 90 cm clearance. The bare arrival check also verifies that the lake description omits the table.

### Nest Hide

[Design](../superpowers/specs/2026-12-14-nest-hide-design.md) · [Original poses](hide-before.json) · [Review results](hide-review.json) · [Night](hide-night.jpg) · [Phone](hide-room-phone.jpg)

| Slide 6 walk | Before | After |
| --- | --- | --- |
| From the doorway | ![Original window](hide-room-before.jpg) | ![Bowed sill and new fork](hide-room.jpg) |
| At the desk | ![Flat book](hide-desk-before.jpg) | ![Study of two feathers](hide-desk.jpg) |
| At the sill | ![Bird in the old radial twigs](hide-perched-before.jpg) | ![Bird in the woven rim](hide-perched.jpg) |

Run `node scripts/check-oak-browser.mjs --hide` with the usual temporary server and output directory. The room and desk compare 2963a01 with this pass in the day study at 1000 × 600. Each uses the current world, so the number of materials can change between visits. The bottom pair fixes the bird and ten deliveries using the existing perch fixture. Its first frame was taken after the joinery changes, before the weave, branch and exposure changes. The room itself is outside that close crop.

The short Chrome review passed 16/16 checks including light-tier touch emulation with reduced motion at 390 × 844 and plain-tier bare rooms. Room 08, including its connector, went from two meshes and 1,348 triangles to three and 11,148. The paper and ink share the added mesh. Bare 08 has two meshes and 8,116 triangles. The yard shoots share the original limb draw. The distant nest remains small from the doorway. Approach the sill for the rim and step east for the book.

The [full Chrome walk](hide-walk.json) passed 71/71 checks. The woods pose kept 15 calls. The initial build took 49.1 ms, the first update 53.8 ms and the oak resource sample totalled 507,208 encoded bytes. Combined time was 102.9 ms. The gate on build alone passed. The proposed 100 ms combined target was missed here and in every paired load of both versions.

[Paired timings](hide-timings.json) used five new full-tier 1000 × 600 pages per version, alternating the order of adjacent pairs. Playwright served the six previous rendering modules from 2963a01 for the baseline. Times in ms are median / worst. Entry runs from setting the pose to the next rendered step and a WebGL finish. The first rise follows the initial build. The doorway follows that rise, so its time includes deferred room construction. Frame scheduling affects both.

| Version | Build | First update | Combined | First rise | Hide doorway |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2963a01 | 48.0 / 51.2 | 60.5 / 61.7 | 108.4 / 112.6 | 197.8 / 201.0 | 48.2 / 49.7 |
| Nest Hide | 47.3 / 50.1 | 58.7 / 63.4 | 105.4 / 113.5 | 190.0 / 200.7 | 57.5 / 60.9 |

After one warm draw and a WebGL finish, each page timed 24 direct room draws followed by another finish. These exclude the live yard, page loop and compositing. The doorway changed from five calls and 3,876 triangles to six and 13,676. Median time per draw changed from 0.017 to 0.021 ms. The sill kept five calls and 0.021 ms. Physical phones, other browsers and the full space benchmark remain unverified in this pass.

### Garden stair

[Slide 3 design](../superpowers/specs/2026-12-15-garden-stair-design.md) · [Dusk](garden-stair-dusk.jpg) · [Night](garden-lamp.jpg) · [From below](garden-under.jpg) · [Phone](garden-stair-phone.jpg)

| Garden walk | Before | After |
| --- | --- | --- |
| Below the fork | ![Original garden stair](garden-stair-before.jpg) | ![Curved knees and amber doorway](garden-stair.jpg) |
| On the first turn | ![Dark bark on the treads](garden-ascent-before.jpg) | ![Worn tread edges and turned rail](garden-ascent.jpg) |
| Two steps below the landing | ![Original gable](garden-hood-before.jpg) | ![Leaded glass and caged lantern](garden-hood.jpg) |
| Beside the trunk | ![Original trunk](garden-roots-before.jpg) | ![Moss in the hollows and shade on the grass](garden-roots.jpg) |

Use `node scripts/check-oak-browser.mjs --garden` with the temporary server and output settings. [Before](garden-stair-before.json) and [after](garden-stair-review.json) each passed 4/4 checks. Each review covers ten poses on full and plain at 1000 × 600 and on light at 390 × 844 with touch and reduced motion. The recorded positions, viewing angles and draw counts match in all thirty pairs. The full garden view from [−0.5, 12.8] at yaw 2.52 and pitch 0.27 kept 46 calls and rose from 336,366 to 352,756 triangles. The short review times use twelve direct yard draws and a WebGL finish. They exclude the painterly pass.

The clearance tests shoot 60 downward rays onto the treads, 71 up from the grass under the saddle and 625 from the landing. The exterior still keeps clear of the authored limbs, bird routes and folded door. The original stair bends farther out than the one in the painting. The root flares stay inside the collision circle, and the living branch stub stays on the tree with the house disabled. The glass and reflected light are painted effects. They have no occupancy cycle.

The [full Chrome walk](garden-stair-walk.json) passed 71/71. The woods pose kept 15 calls with the house on and off. The oak resource sample reached 512,760 encoded bytes, up 5,552 from the Nest Hide walk. No new art files load. The build took 49.7 ms and the first room update 54.6 ms. The build passed its gate. Together they took 104.3 ms.

[Paired timings](garden-stair-timings.json) used five fresh full-tier pages per version at 1000 × 600. Adjacent pairs alternated order. Chrome used the previous treehouse, trees, ground and cover modules from 3fcd229 for the baseline. Each sample warms one yard draw, reads back a pixel, then times 16 direct draws and another readback. This excludes the painterly pass. The last column times the first rise after loading the oak, through the next step and a WebGL finish. Times are median / worst in ms.

| Version | Garden | Hood | Arrival | Woods | Build | First update | Combined | First rise |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 3fcd229 | 2.019 / 2.063 | 1.538 / 1.581 | 2.081 / 2.125 | 1.575 / 1.662 | 54.7 / 55.3 | 52.3 / 60.2 | 107.6 / 113.8 | 168.1 / 191.4 |
| Garden stair | 2.087 / 2.200 | 1.612 / 1.613 | 2.119 / 2.138 | 1.556 / 1.563 | 54.7 / 56.4 | 52.8 / 53.7 | 107.4 / 109.2 | 166.7 / 174.5 |

Neither version came in under the proposed 100 ms combined target. All paired pages kept 46, 23, 43 and 15 calls respectively. The woods still submit 312 more triangles for the tree itself. Triangle counts in the live yard vary between the visual review and this timing run.

### Heartwood and Root Landing

[Design](../superpowers/specs/2026-12-15-heartwood-design.md) · [Repaired handrail](heart-repair.jpg) · [Night descent](heart-lower.jpg) · [Last tread](heart-last.jpg) · [Door detail](heart-cut.jpg) · [Phone](heart-door-phone.jpg) · [Return](heart-return.jpg)

| Walk | Before | After |
| --- | --- | --- |
| Down the well | ![Original well](heart-well-before.jpg) | ![Turned newel and polished rail](heart-well.jpg) |
| Towards Green Landing | ![Original landing](heart-rail-before.jpg) | ![Lantern and worn treads](heart-rail.jpg) |
| Root Landing | ![Original door](heart-door-before.jpg) | ![Left lantern and arch under the roots](heart-door.jpg) |
| Ancient Hollow | ![Original panel](heart-hollow-before.jpg) | ![Tree repeated from the door](heart-hollow.jpg) |

Run `node scripts/check-oak-browser.mjs --heart` with the temporary preview server and output settings. [Before](heart-before.json) and [after](heart-review.json) passed 37/37 checks each. Positions and angles match in all 36 pairs. There are twelve views per tier including the entrance, upward view and return. Full and bare plain are 1000 × 600. Light uses 390 × 844 with touch and reduced motion. The lower stair uses night, the rest daylight.

In the first trial, building all three turns in the entrance took 118.3 and 120.2 ms for build and first update combined. The next pass deferred the lower two turns until the visitor leaves 01. The continuous rail still draws as one piece. The entrance retained 37 calls and went from 189,792 to 189,986 triangles. The cost shifts into the first hall frame.

[Paired timings](heart-timings.json) used five fresh pages per version in full-tier Chrome with adjacent pairs alternating order. Playwright served the three oak rendering modules from 79ecf0f for the baseline. Times are median / worst in ms. Entry starts after loading the shell. Each change of pose waits for the next rendered step and WebGL finish, so frame scheduling is included. The hall sample faces north from [4, −5.36], distinct from the oblique approach in the short review.

| Version | Build | First update | Combined | First rise | First hall | First door view |
| --- | --- | --- | --- | --- | --- | --- |
| 79ecf0f | 47.3 / 47.5 | 54.2 / 57.8 | 101.5 / 104.7 | 191.6 / 193.6 | 16.6 / 17.7 | 14.2 / 20.5 |
| Heartwood | 47.6 / 47.8 | 50.8 / 51.4 | 98.6 / 99.0 | 175.5 / 176.6 | 28.8 / 29.3 | 8.4 / 23.9 |

After warming a direct room draw and reading one pixel, each pose timed 16 draws and a second readback. These exclude live window updates, page composition and the painterly pass.

| View | Calls before → after | Triangles before → after | Before ms | After ms |
| --- | --- | --- | --- | --- |
| Hall | 39 → 42 | 196,878 → 215,394 | 2.081 / 2.181 | 2.081 / 2.119 |
| Well | 23 → 28 | 169,486 → 198,596 | 0.462 / 0.469 | 0.519 / 0.519 |
| Door | 6 → 11 | 28,640 → 54,416 | 0.156 / 0.163 | 0.244 / 0.250 |
| Hollow | 4 → 4 | 7,368 → 8,672 | 0.144 / 0.144 | 0.138 / 0.144 |

The [full Chrome walk](heart-walk.json) passed 71/71. Keyboard movement entered all four recesses on the descent and again on the climb, with a low eye height of −6.56 m and zero pitch drift. Phone taps crossed the turn in both directions. Reloading at steps 5, 29 and 53 retained the correct turn. The woods kept 15 calls with or without the oak. The oak resource sample reached 523,245 encoded bytes, up 10,485 over the garden stair. There are no new texture files. Build took 48.9 ms and the first update 51.8 ms. These met the build gate but together missed the proposed combined target by 0.7 ms, even though all five paired loads finished under it.

### High Bridge and Canopy Garden

[Design](../superpowers/specs/2026-12-15-high-bridge-design.md) · [First posts](bridge-start.jpg) · [Rope and worn boards](bridge-rope.jpg) · [Open ribs](bridge-sky.jpg) · [Looking back](bridge-east.jpg) · [Phone](bridge-west-phone.jpg) · [Rain](bridge-rain.jpg) · [Dusk](bridge-dusk.jpg)

| Walk | Before | After |
| --- | --- | --- |
| From Aviary Walk | ![Original west view](bridge-west-before.jpg) | ![Rope bridge under the oak](bridge-west.jpg) |
| Midspan | ![Original crossing](bridge-middle-before.jpg) | ![Garden and branches over the crossing](bridge-middle.jpg) |
| Garden entrance | ![Original landing](bridge-gate-before.jpg) | ![Open arch and trailing flowers](bridge-gate.jpg) |
| West bed | ![Original trellises](bridge-orchard-before.jpg) | ![Ferns, fruit and folded leaves](bridge-orchard.jpg) |

Use `node scripts/check-oak-browser.mjs --bridge` with a temporary preview database and output directory. The [before](bridge-before.json) and [after](bridge-review.json) runs passed 43/43 each, with identical poses, tiers, viewports and lighting selections across 42 pairs. Each tier covers fourteen views including both directions, Lantern Walk, the straight crossing and the Crown. Full and bare plain use 1000 × 600. Light uses 390 × 844 with touch and reduced motion.

The first trial drew the new west view in 1.94 and 2.02 ms. Fewer turns of geometry in the bindings, less overlap between leaf sprays and simpler light on the narrow parts brought the median to 1.59 ms. The first jump from the hall to the bridge still costs an extra 38 ms at the median. This jump builds the distant rooms at once. The direct draw timings below exclude that work.

[Five pairs of fresh pages](bridge-timings.json) alternated order in full-tier Chrome. The baseline used the four oak rendering modules from df042e6. All timings are median / worst in ms. The first rise starts after the shell loads. The first bridge view starts in the hall and includes waiting for the next step and WebGL finish.

| Version | Build | First update | Combined | First rise | First bridge view |
| --- | --- | --- | --- | --- | --- |
| df042e6 | 48.4 / 49.5 | 52.0 / 55.3 | 101.5 / 104.8 | 182.8 / 200.6 | 28.8 / 36.1 |
| High Bridge | 47.5 / 48.7 | 51.7 / 53.3 | 99.2 / 102.0 | 184.5 / 196.8 | 66.8 / 86.5 |

One warm draw and pixel readback preceded 16 timed draws and another readback. These measure the rooms alone, excluding the live yard, postprocessing and page composition.

| View | Calls before → after | Triangles before → after | Before ms | After ms |
| --- | --- | --- | --- | --- |
| Hall | 42 → 42 | 215,394 → 215,394 | 2.125 / 2.150 | 2.100 / 2.150 |
| Bridge west | 50 → 55 | 219,278 → 286,296 | 1.019 / 1.038 | 1.587 / 1.988 |
| Garden entrance | 19 → 24 | 39,524 → 106,542 | 0.225 / 0.231 | 0.663 / 0.675 |
| West bed | 3 → 7 | 8,244 → 54,462 | 0.144 / 0.150 | 0.381 / 0.388 |
| Crown | 4 → 4 | 7,312 → 7,312 | 0.100 / 0.106 | 0.094 / 0.094 |

The [full Chrome walk](bridge-walk.json) passed 71/71. The lowest eye height was 11.760 m in both directions with the pitch held at −0.12 radians. The ray from midspan reached room 16 at 6.66 m above the yard. The reverse camera in Lantern Walk still sees nearby foliage because the lower room set omits the bridge. Rays from underneath checked the deck and bearings in the canopy set.

The woods stayed at 15 calls with and without the oak. The resource sample rose by 18,001 encoded bytes to 541,246. The separate walk measured 47.5 ms for the build and 54.1 ms for the first update. The build passed its gate. The combined 101.6 ms exceeded the proposed 100 ms target, as did two of five paired loads.

#### PR #59 follow-up

The west view, gate and Crown bench images now show the reviewed version. All three match the baseline camera, lighting selection, tier and viewport. The earlier tables and JSON files above and below record the original construction passes. The revised west view drew 305,400 triangles in 57 calls, the gate 122,350 in 25 and the bench 29,182 in 9.

The brass edge continues over the gate. The southern rail ends meet the connector and its nearest upright clears the path. The hall keeps its haze while outdoor leaves retain the wind and sunlight. Nest Hide uses two program keys for its wood and paper. Chrome passed 43 bridge, 41 Crown, 16 hide and 71 full walk checks. The walk measured 84.9 ms for build and 64.3 ms for the first update while syntax checks were running.

For a separate comparison with other tests idle, five pairs of fresh 1000 × 600 full-tier Chrome pages alternated order. Only `oak-decks.js` and `great-fork.js` varied from a6db6c1. Each page visited the entrance, hall, west bridge view and Crown bench in order. Transitions include the next step and WebGL finish. Values are median / worst in ms.

| Version | Build + first update | Hall to bridge | Bridge to Crown |
| --- | --- | --- | --- |
| a6db6c1 | 101.9 / 135.6 | 77.1 / 80.8 | 1.9 / 2.0 |
| Reviewed | 102.3 / 102.9 | 74.2 / 84.7 | 1.8 / 3.7 |

All five reviewed loads exceeded the proposed 100 ms combined target. Phone coverage used Chrome touch emulation. Physical phone timings remain unknown.

### A seat in the Crown

[Design](../superpowers/specs/2026-12-15-crown-design.md) · [Seat detail](crown-seat-cushion.jpg) · [Lake](crown-seat-lake.jpg) · [Rain](crown-seat-rain.jpg) · [Phone](crown-seat-turn-phone.jpg) · [Bare deck](crown-seat-bench-plain.jpg) · [Return down H](crown-seat-return.jpg)

| Walk | Before | After |
| --- | --- | --- |
| Turn from the last step | ![Original landing](crown-seat-turn-before.jpg) | ![Dappled walk to the bench](crown-seat-turn.jpg) |
| West bench | ![Original seat](crown-seat-bench-before.jpg) | ![Fan back and striped cushion](crown-seat-bench.jpg) |
| Look up | ![Cut ends](crown-seat-fork-before.jpg) | ![Living fork above the seat](crown-seat-fork.jpg) |
| Cottage | ![Post in front of the cottage](crown-seat-cottage-before.jpg) | ![Roof beyond the slimmer rail](crown-seat-cottage.jpg) |

Run `node scripts/check-oak-browser.mjs --crown` with a temporary database and output directory. The [baseline](crown-seat-before.json) and [final review](crown-seat-review.json) both passed 41/41. All 39 pairs match in pose, tier, light study and viewport. Each set includes the last step, the bridge looking west and the bench in rain and dusk. Full and bare plain use 1000 × 600. Light uses 390 × 844 with touch and reduced motion. Each frame used one live view. The phone took seven taps from stair H past the bench to the lake rail and back to the landing. The eighth reached the fifteenth tread of H. All eight stopped within 3 cm of their targets on both versions.

[Five fresh pairs](crown-seat-timings.json) alternated order in full-tier Chrome. For the baseline Playwright served the four oak rendering modules from 42f2934. Times are median / worst in ms. The first rise starts after loading the shell. The direct jump from hall to bridge includes the first build of the Crown, waiting for the next step and WebGL finish. It is a stress case for loading several rooms together.

| Version | Build | First update | Combined | First rise | Hall to bridge |
| --- | --- | --- | --- | --- | --- |
| 42f2934 | 46.2 / 46.8 | 51.6 / 52.3 | 97.9 / 98.2 | 173.3 / 188.0 | 70.8 / 71.7 |
| Crown | 45.9 / 46.0 | 51.6 / 52.0 | 97.6 / 97.7 | 173.6 / 186.0 | 80.0 / 293.6 |

After a warm draw and one pixel readback, 16 direct draws and another readback measured the rooms alone. The live yard, painterly pass and page composition are excluded.

| View | Calls before → after | Triangles before → after | Before ms | After ms |
| --- | --- | --- | --- | --- |
| Hall | 42 → 42 | 215,394 → 215,394 | 2.269 / 2.306 | 2.237 / 2.369 |
| Bridge west | 55 → 57 | 286,296 → 305,402 | 1.681 / 2.175 | 1.981 / 2.219 |
| Turn from H | 7 → 9 | 10,076 → 29,182 | 0.175 / 0.181 | 0.712 / 0.725 |
| Bench | 7 → 9 | 10,076 → 29,182 | 0.169 / 0.175 | 0.656 / 0.669 |
| Cottage | 4 → 5 | 7,312 → 19,838 | 0.137 / 0.150 | 0.200 / 0.206 |
| Lake | 4 → 6 | 7,312 → 23,218 | 0.131 / 0.138 | 0.181 / 0.188 |

An earlier version used a separate floor program for the Crown. Its median jump from the hall to the bridge was 82.5 ms against 70.3 ms for the baseline. The shared deck program reduced the median difference to 9.2 ms. The 293.6 ms jump occurred on the first new page. A second run of five pairs gave 79.6 / 82.1 ms against 71.1 / 91.0 ms. That leaves an 8.5 ms median increase and one unexplained stall across the two runs. The repeat measured 0.650 ms at the bench and 1.712 ms on the bridge, up from 0.169 and 1.700 ms.

The [full oak walk](crown-seat-walk.json) passed 71/71. The keyboard climb of H reached an eye height of 15.40 m and the descent returned to 12.16 m. Pitch stayed at 0.14 radians both ways. The woods kept 15 calls. The encoded resource sample rose by 6,286 bytes to 547,532 without new texture files. The build took 51.3 ms and the first update 52.8 ms. The build met its gate but the combined 104.1 ms missed the proposed 100 ms target even though all ten paired Crown loads met it.
