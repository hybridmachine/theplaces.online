# The Old Oak walk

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
