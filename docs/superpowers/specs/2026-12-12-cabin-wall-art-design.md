# Pictures for the lakeside cottage

**Implemented · 12 December 2026** · [Illustrated selection](2026-12-12-cabin-wall-art.jpg) · [Implementation plan](../plans/2026-12-12-cabin-wall-art.md)

## What a visitor sees

Give the cottage a collection someone might have assembled while living beside the lake. Start with a broad, misty view of water beside the living-room window. On the stairs, a pair of blue seaweed prints leads to two boat watercolors. Turn toward the telescope and the pictures change from a distant moon to the detail of its cratered edge.

Replace all **11** two-color panels in seven rooms and add **11** new pictures. The result is 22 distinct works across 11 rooms, excluding the existing [sky-room collection](2026-11-30-sky-room-explorer-observatory-design.md). Retain its ship painting, charts, maps and specimen case, along with all mirrors, hooks, rails and instruments. Leave the utility rooms, baths and storage spaces quiet. No wall labels, interactions, rotating selections, exterior changes or world state.

## Hanging schedule

Each title opens the individual public-domain record at The Metropolitan Museum of Art. The museum marks all 22 images **Public Domain** with a download option. Its [Open Access policy](https://www.metmuseum.org/policies/image-resources) releases these images under CC0. Verified against the object pages and the collection API on 12 December 2026. The contact sheet uses the museum's small previews. Some display titles are shortened. The two Atkins prints share a title but have different specimens and separate accession suffixes.

Use the [blueprint](../../../shared/lakeside-interior.js) axes in metres. On `a=7` the span runs along depth, on `d=7` it runs across the cottage. The centre height is relative to that room's floor, including on the stair. Sizes are outer frame dimensions in centimetres. Replacement IDs and walls stay fixed, with some spans and heights adjusted for the art.

| Room | Action and ID | Wall and span | Centre | Size | Artist and work | Accession |
| --- | --- | --- | ---: | --- | --- | --- |
| living | Replace `picture-1` | d=0 · 1.04–2.16 | 1.52 | 112 × 80 | John Frederick Kensett, [Lake George](https://www.metmuseum.org/art/collection/search/11311), 1869 | 15.30.61 |
| living | Replace `picture-2` | a=7 · 5.60–6.40 | 1.50 | 80 × 60 | George Inness, [Autumn Oaks](https://www.metmuseum.org/art/collection/search/11227), ca. 1878 | 87.8.8 |
| living | Replace `picture-3` | a=0 · 5.20–6.00 | 1.50 | 80 × 60 | Winslow Homer, [Camp Fire](https://www.metmuseum.org/art/collection/search/11112), 1880 | 27.181 |
| hall | Add `picture-stair-low` | a=11 · 1.85–2.35 | 2.10 | 50 × 60 | Anna Atkins, [Dictyota atomaria · sheet 19](https://www.metmuseum.org/art/collection/search/291516), ca. 1853 | 2005.100.557 (19) |
| landing | Add `picture-stair-high` | a=11 · 4.50–5.00 | 1.10 | 50 × 60 | Anna Atkins, [Dictyota atomaria · sheet 71](https://www.metmuseum.org/art/collection/search/291568), ca. 1853 | 2005.100.557 (71) |
| kitchen | Add `picture-sink` | d=12 · 2.85–3.65 | 1.65 | 80 × 60 | Paul Cézanne, [Still Life with Apples and Pears](https://www.metmuseum.org/art/collection/search/435883), ca. 1891–92 | 61.101.3 |
| dining | Replace `picture-4` | a=11 · 8.26–8.94 | 1.54 | 68 × 80 | Henri Fantin-Latour, [Still Life with Flowers and Fruit](https://www.metmuseum.org/art/collection/search/436293), 1866 | 1980.3 |
| dining | Replace `picture-5` | a=11 · 10.02–10.58 | 1.54 | 56 × 80 | Edouard Manet, [Peonies](https://www.metmuseum.org/art/collection/search/436961), 1864–65 | 1976.201.16 |
| study | Replace `picture-study` | a=18 · 1.88–2.52 | 1.54 | 64 × 80 | Carleton E. Watkins, [Lower Yosemite Falls](https://www.metmuseum.org/art/collection/search/286511), 1860s | 2005.100.1180 |
| study | Add `picture-study-river` | a=18 · 2.70–3.34 | 1.54 | 64 × 80 | Carleton E. Watkins, [Cape Horn, Columbia River, Oregon](https://www.metmuseum.org/art/collection/search/286513), 1867 | 2005.100.493 |
| passage | Add `picture-passage` | d=7 · 13.28–13.72 | 1.50 | 44 × 60 | Martin Johnson Heade, [Hummingbird and Passionflowers](https://www.metmuseum.org/art/collection/search/11052), ca. 1875–85 | 46.17 |
| master | Replace `picture-master-1` | d=12 · 14.06–14.94 | 1.68 | 88 × 60 | George Inness, [Spring Blossoms, Montclair, New Jersey](https://www.metmuseum.org/art/collection/search/11234), ca. 1891 | 11.116.4 |
| master | Replace `picture-master-2` | a=11 · 9.05–9.75 | 1.50 | 70 × 60 | Martin Johnson Heade, [Hummingbird and Apple Blossoms](https://www.metmuseum.org/art/collection/search/11051), 1875 | 1979.490.11 |
| master | Add `picture-master-orchard` | d=7 · 15.18–15.82 | 1.52 | 64 × 80 | Vincent van Gogh, [The Flowering Orchard](https://www.metmuseum.org/art/collection/search/436527), 1888 | 56.13 |
| landing | Replace `picture-landing` | a=7 · 1.20–2.00 | 1.50 | 80 × 60 | Winslow Homer, [Boys in a Dory](https://www.metmuseum.org/art/collection/search/17053), 1873 | 2001.608.1 |
| landing | Add `picture-landing-boats` | a=7 · 4.96–5.84 | 1.50 | 88 × 60 | Winslow Homer, [Fishing Boats, Key West](https://www.metmuseum.org/art/collection/search/11120), 1903 | 10.228.1 |
| nook | Add `picture-nook-moon` | a=7 · 7.36–7.86 | 1.52 | 50 × 60 | John Adams Whipple and James Wallace Black, [The Moon](https://www.metmuseum.org/art/collection/search/262301), 1857–60 | 1978.649.7 |
| nook | Add `picture-nook-pole` | a=7 · 8.04–8.54 | 1.52 | 50 × 60 | Paul and Prosper Henry, [Lunar Photograph, South Pole](https://www.metmuseum.org/art/collection/search/267137), 1890 | 1995.125 |
| bedroom-2 | Replace `picture-bed2` | a=0 · 4.96–5.84 | 1.50 | 88 × 60 | Utagawa Hiroshige, [Sunset, Seta, Lake Biwa](https://www.metmuseum.org/art/collection/search/36528), ca. 1835 | JP49 |
| bedroom-2 | Add `picture-bed2-snow` | d=7 · 4.64–5.76 | 1.54 | 112 × 80 | Utagawa Hiroshige, [Evening Snow on Hira, Lake Biwa](https://www.metmuseum.org/art/collection/search/36533), ca. 1835 | JP54 |
| bedroom-3 | Replace `picture-bed3` | a=18 · 3.00–3.80 | 1.50 | 80 × 60 | Katsushika Hokusai, [South Wind, Clear Sky (Red Fuji)](https://www.metmuseum.org/art/collection/search/36490), ca. 1830–32 | JP9 |
| bedroom-3 | Add `picture-bed3-storm` | d=7 · 12.94–14.06 | 1.54 | 112 × 80 | Katsushika Hokusai, [Storm below Mount Fuji](https://www.metmuseum.org/art/collection/search/36492), ca. 1830–32 | JP11 |

## How the groups work

- **Living room.** Enlarge the front-wall Kensett to 112 × 80 cm. Leave open plaster between it and the window. Check that Homer's fire remains legible by the hearth at dusk.
- **Stairs and landing.** Match the cyanotypes in pale oak on the striped stair wall. Their centres are 2.10 and 4.10 m above the ground floor, roughly following the climb. On the opposite wall the bedroom door separates the two boat scenes. Review from both directions, including the floor transition.
- **Kitchen and dining room.** Hang Cézanne over the sink clear of the tap and range flue. Align both flower paintings at the same top edge against the willow paper. Leave a band of plain mat around each.
- **Study and passage.** Pair the Watkins photographs at the reading corner with 18 cm between frames. The little Heade beside the bedroom doorway picks up the flowers in the next room.
- **Main bedroom.** Keep the headboard picture low and wide between the lamps. Make the upright van Gogh visible from the bed. Check that its blossom detail separates from the sprig wallpaper.
- **Library nook.** Hang the two moon photographs together before the sky-room door. Keep clear of the sloped shelves. Preserve the small photographic borders and the light edge of the moon.
- **Upstairs bedrooms.** Give each a pair of related woodblocks on adjacent walls. Lake Biwa changes season in the second bedroom. Mount Fuji changes weather in the third. Retain the inscriptions and seals.

Use dark oak for oils, lighter oak for prints and a narrow dark surround for the photographs. Keep a consistent finish within each pair. Reuse the cabin's timber and recessed panel construction. Fit each image proportionally inside warm paper, with a wider margin on patterned walls. Keep the full composition. Trim scanner surrounds or book gutters only after checking the plate and logging the crop. Avoid reflective glass and self-lit whites.

## Rendering and limits

The [picture recipe](../../../public/space/interior/furniture.js) currently draws a timber frame and two flat cloth panels. Keep the 60 cm `picture` and add a wall-hung `picture-large` at 80 cm using the same recipe. Width still comes from the span. A stable piece ID selects the work and frame finish. Keep the mirror's shared helper behavior intact.

Propose one optional, opaque, clamped sRGB `wall-art.webp` in the [interior bundle](../../../shared/lakeside-interior-art.js). A 2048² layout can hold twelve landscape cells in three rows of four at 512 × 352 and ten portrait cells in two rows of five at 400 × 496. Use at least 8 px of repeated edge color inside each cell boundary and inset UVs. Check distant mip levels for bleed. Allow approximately 21.3 MiB for RGBA8 with mipmaps. The current 14 WebPs total 1,901,056 bytes. The 2,500,000-byte cap leaves **598,944 bytes**. Target at most 550,000 bytes for the new WebP and measure a trial export before adopting this layout.

Load the pictures independently when the furnished cabin is requested, including an indoor start. Keep yard arrival, disabled interiors, bare fixtures and the 2D view free of picture requests. Never contact the museum at runtime. Keep the upstairs explorer atlas independently lazy. A missing or invalid picture atlas leaves intact frames with quiet paper panels and all other furnishings available. A shader fallback retains a successfully loaded picture texture. Text descriptions may name a work only when the room, piece and image are present.

Use the existing light weights, room culling and queued builds. Merge all picture faces in each furniture set into at most one extra mesh. Measure visible draw calls and preserve non-visible baselines. Check the small-screen view, close approaches and the exported **Keep this view** image before signing off.

## Planning evidence

An in-memory copy of the furniture definitions with the proposed 80 cm kind and the schedule above passed `validInterior` with unchanged obstacles. A separate span check found at least 10 cm between pictures and other wall hangings on the same room face. These checks do not model every moulding, projection, tread or viewing angle. Final sightlines, lighting, image resolution, export size and performance need a rendered build. The selection sheet approximates the wall colors and omits wallpaper patterns.

## As built

The cabin uses the hanging schedule above. The 11 existing picture IDs now show individual works, with 11 additions across the two floors. The 22 frames occupy 11 rooms and share one picture mesh per furnished set, ten in total because the hall and living room build together. The frames use the sky room's batched timber construction with 32 mm rails. The photographs have walnut frames, the prints light oak and the oils dark oak. All use cream paper with a minimum 32 mm margin. No image was cropped. The sky room keeps its separate atlas.

The [local source records](../../../artwork/lakeside-interior-v1/pictures/sources.json) and verified JPEGs reproduce a single 2048 × 2048 sRGB WebP with 10 px gutters and a quality setting of 0.82. Two exports produced the same [recorded SHA-256](../../../public/assets/lakeside-interior-v1/export.json). At 483,312 bytes the atlas brings the 15-file interior to 2,384,368 bytes. The optional request starts when building a furnished cabin. Empty mounts remain usable while it loads. Room descriptions name the works once loaded and omit any skipped pieces.

The comparison covers six rooms. The browser review includes 19 desktop viewpoints by daylight and lamplight, two phone-width views, a blocked request during a stair walk, a corrupt WebP, material fallback and a PNG download from an upstairs start. The visitor could climb and descend with both cyanotypes in place. Phone checks used a Chrome viewport. See the saved [moon photographs](../../interior-validation/picture-nook.jpg) and [Red Fuji](../../interior-validation/picture-fuji.jpg).

All 929 Node tests, 139 syntax checks and [five picture checks](../../interior-validation/picture-results.json) passed. After initial slow builds, the renderer switched to batched frames, precomputed the two planes of each opening and avoided allocating arrays during wall intersection tests. Against the previous implementation, 25,000 sampled light weights across both floors matched exactly. On nine fresh Chrome visits all six build checks passed at their original limits. The first set added 65.7 ms over bare, the full configuration added 64.9 ms and the living-room view added nine calls, with zero additional calls for the queued rooms. The eight queued sets per floor took 111.1 ms downstairs and 103.8 ms upstairs, summing the per-room medians. All 17 sets contained 90,837 vertices in 106 meshes.

The [full browser run and selected repeats](../../interior-validation/picture-regression.json) recorded 146 of 152 checks passing on the initial run, including all five picture cases. Four build checks used timings sampled before the optimizations described above. The other two misses concerned frame speed at the living-room window. With 24 pairs per view the 4d comparison passed and the 4c daytime comparison remained above the +0.01 allowance at +0.019 of a yard frame. The original comparisons had equal draw counts. When comparing directly with the fully furnished pre-artwork revision, the largest paired change across the living room and study was +0.011 of a yard frame in the daytime living room, within the +0.02 allowance for visible changes. [Validation notes](../../interior-validation/README.md#wall-pictures-december-12-2026) include measurements and test conditions. No browser timing limits changed. ShellCheck was unavailable locally. Per-file Bash syntax checks passed.

### December 13 review

The view skips the picture download if furniture construction fails and reuses an atlas supplied by the interior bundle. The bundle owns that texture through teardown. The description now compares the ordered titles by value. All 932 Node tests and the five focused browser checks passed, including the rendered scene description. Both clamped atlases appear once on the regenerated contact sheet. The runtime WebP and export manifest were unchanged.
