# First scene artwork

Generated with the built-in image-generation tool on September 18, 2026. Both original PNG outputs were copied into the project without deleting the generated originals. The second image is an edit of the first, preserving its composition as closely as the image model allows. Registration is visually close, not guaranteed pixel-identical.

- `public/assets/lakeside-day.png` — 1672 × 941 daytime oil painting.
- `public/assets/lakeside-night.png` — night illumination variation.

## Day prompt

Use case: illustration. Asset type: high-resolution background painting for a full-browser living landscape website, wide landscape 16:9, ideally 2048x1152 or larger. Primary request: an exquisite quiet oil painting of a temperate English-style lakeside woodland cottage in late spring, a scene to contemplate for a long time. Composition: broad tranquil lake occupies the right half and lower right, pale sage-blue water with soft painterly horizontal reflections, curved shore going from lower middle to middle right. A small old honey-colored stone cottage with a weathered slate pitched roof and a chimney sits left of center around x=37%, y=55%; clearly visible doorway and two small dark windows. A winding pale earth footpath leads from the bottom center-left foreground to the cottage door. A large beautiful old deciduous tree with visible forked dark trunk frames the far left edge, canopy across upper left, a small branch reaching toward the cottage; tree roots and long grasses in foreground. Low layered misty hills along the far shore, horizon around 43% of image height. Delicate reeds, wild grasses, restrained cream wildflowers. Spacious pale blue-gray sky with a few broad pearly clouds, open upper right. Style/medium: authentic fine-art oil on linen, perceptible confident brushwork, subtle impasto, luminous broken color, atmospheric depth, painterly edges and lost edges, restrained natural detail, sophisticated tonal harmony. Quiet pastoral naturalism with impressionist handling. Palette: moss and sage greens, muted ochres, warm stone, silvery blue water, cream sky, no oversaturation. Lighting: soft diffuse warm afternoon light, gentle sky illumination, no strongly directional hard shadows, no sun disk. Mood: intimate, spacious, timeless, contemplative, beautiful even without action. Constraints: image fills edge to edge; no border, no frame, no text, no lettering, no watermark, no UI. No people or animals baked into painting, no flying birds, no smoke, no boat. The cottage and foreground tree must remain identifiable at wide view. Natural believable proportions, not fantasy, not cartoon, not photorealistic photograph. This will be the stable first art plate, with movement added separately in code.

## Night edit prompt

Use case: lighting-only. Edit target: the supplied oil painting. Asset type: the NIGHT lighting plate for exactly the same living scene. Change ONLY illumination, sky brightness, and colors to a beautiful restrained blue-hour / early moonlit night. Preserve EVERY object, contour, branch silhouette, cottage geometry, doorway and window positions, lake shore, path, hill outlines, canvas dimensions and framing pixel-for-pixel as closely as possible. No new objects. Deep luminous slate blue sky, subdued distant hills, very dark moss green foliage still readable, silver-blue water reflections, subtle natural night illumination. Two existing cottage windows show a small soft amber interior glow. Cottage roof and walls stay readable but dark. Keep the same rich oil-on-linen painterly brushwork and sophistication. This is a believable night with gentle exposure, not pitch black and not saturated electric blue. No stars or moon disk (they will be added procedurally), no lanterns, no people, no animals, no text, no fog covering landmarks. Keep the same clouds and all exact forms; this is a registered lighting variation of the original painting, not a new composition.

## Dynamic sky, version 1

Prepared September 18–19, 2026. The original complete plates above remain untouched for fallback. New painted sources were created with the built-in image-generation tool, followed by deterministic native-resolution matting and export in `scripts/prepare-sky-assets.ts`. No runtime image processing or new graphics framework is used.

| Export under `public/assets/lakeside-sky-v1/` | Dimensions | Convention |
| --- | --- | --- |
| `sky-day.png`, `sky-night.png` | 1672 × 941 | Opaque, cloud-free, identically registered brush texture |
| `foreground-day.png`, `foreground-night.png` | 1672 × 941 | Straight RGBA PNG, byte-identical coverage alpha |
| `sky-mask.png` | 1672 × 941 | Grayscale; white is visible sky; foreground alpha = 255 − mask |
| `cloud-atlas.png` | 2048 × 1024 | Straight RGBA; neutral RGB brush shading; alpha is base density |

The daytime original is canonical geometry. The original night plate contributes regional illumination through an 8-pixel low-frequency RGB ratio, applied to canonical day detail. Original night window interiors are retained in small interior rectangles. This eliminates doubled day/night branches and avoids relying on the image model's approximate registration. It changes some night brush detail compared with the fallback; the original night image remains the fallback unmodified.

The oak uses an authored outer search envelope and native color matte, retaining transparent leaf gaps. The horizon uses a detailed traced contour with a narrow gradient-constrained continuous edge path. Partial edge colors are recovered from nearby fully covered foreground pixels within four native pixels. Coverage itself is not broadly blurred; partially covered silhouette pixels stay fixed in the renderer. Flat black, white, magenta, replacement skies, and five light blends are generated as inspection sheets. These are visibility masks, not depth maps for birds or other local effects.

Clear night sky uses the exact day brush registration with RGB scales 0.22, 0.31, and 0.43. There are no stationary clouds, moon, stars, or baked celestial glow in either sky plate. Cloud sources have transparent horizontal boundaries and are independently resized into two atlas interiors. Distant region: `(4, 4, 2040, 504)`; near region: `(4, 516, 2040, 504)`. Each interior has four duplicated gutter texels. An eight-texel transparent boundary guard makes the horizontal seam periodic and keeps vertical boundaries clear. RGB is neutralized; transparent texels carry neutral shading to avoid colored fringes.

All uploads explicitly use `UNPACK_PREMULTIPLY_ALPHA_WEBGL=true`, `UNPACK_FLIP_Y_WEBGL=false`, and no browser color conversion; pixel-store state is restored afterward. Shader samples are premultiplied and use explicit `over` once. A changed cloud alpha safely recovers straight shading before premultiplication by final density. Composition retains the original display/sRGB-value working space; linear-light color management is deferred.

The generated clear sky is retained as the runtime `sky-day.png`; the original transparent cloud source (1774 × 887) is retained at `artwork/lakeside-sky-v1/clouds-source.png`. With Sharp available, `node scripts/prepare-sky-assets.ts` re-exports the bundle and contact sheets. Optional positional arguments select alternate clear-sky and cloud source files. Generation originals were also left in the tool's generated-images directory. The generated filenames were `exec-ad838ff2-410a-4e9a-bdb0-9da50fb6c3e2.png` and `exec-7a5864da-87f8-4c57-87a4-61e999ca25b0.png`.

### Clear-sky generation prompt

Use case: stylized-concept. Asset type: seamless clear sky texture for a layered oil painting landscape. Generate a 1672 by 941 (16:9) image filled edge to edge with ONLY clear pale muted sage blue-gray sky, subtly lighter warm silver near the bottom. Restrained authentic fine-art oil on linen, delicate low-contrast horizontal broken brush strokes and fine impasto grain. No recognizable cloud shapes, no wisps, no white cloud strokes, no celestial glow, sun, moon, stars, landscape, objects, text or border. This is an unobtrusive cloud-FREE backdrop whose brush texture must remain fine rather than look like clouds. Palette match an English lakeside pastoral painting: top RGB approximately 157,179,193; bottom 211,211,191. Opaque image. Save the result.

### Cloud-atlas generation prompt

Use case: stylized-concept. Asset type: RGBA cloud atlas for an oil painting landscape, 2048 x 1024. Genuine transparent background, no checkerboard baked in. Two independent horizontal cloud strips stacked, each within its own half of the image, with large transparent separation. Top half: broad thin elongated pearly gray cloud banks, soft sparse wisps and transparent gaps, hand-painted fine impasto and oil-on-linen brush texture. Bottom half: more distinct rounded cumulus forms, varied density, subtly warm ivory tops and neutral medium-gray undersides, irregular painted edges and substantial gaps. Clouds must be neutral grayscale with maximum lightness .95, NOT blue sky. The brushwork must evoke a restrained English landscape oil painting, not photorealistic, not vector. Leave both left and right image boundaries fully transparent (no cloud touching edges); leave top and bottom of each half fully transparent; all clouds contained within bounds. No landscape, sun, moon, stars, text, border or checkerboard. Preserve partial transparency in thin clouds and soft edges.

## Selective foliage, version 1

Prepared September 19, 2026. The built-in image-generation tool produced a ground repair source from the original daytime painting. Its saved project path is `artwork/lakeside-foliage-v1/ground-repair-source.png`; the generation original (`exec-e34330f7-3ac4-4a15-bf8c-a6cf8a95c6bc.png`) remains in the tool's generated-images directory. The full generated image is not used as a replacement scene.

`shared/lakeside-foliage.ts` records four terminal oak selections and six grass selections in native artwork coordinates, including atlas rectangles, attachments, and movement limits. `scripts/prepare-foliage-assets.ts` cuts the existing registered foreground pair into small painted subjects and repaired bases. The oak uses the existing precise foreground alpha; grass uses a color matte confined to the authored rectangles. Recovered edge colors and matched day/night alpha keep the partial silhouettes registered. The generated repair contributes only below selected grass pixels; night repair colors use the existing low-frequency illumination ratio. `artwork/lakeside-foliage-v1/selection-mask.png` retains the exact exported selections.

| Export under `public/assets/lakeside-foliage-v1/` | Dimensions | Convention |
| --- | --- | --- |
| `base-day.png`, `base-night.png` | 1672 × 941 | Registered RGBA foreground pair with backgrounds repaired beneath selected subjects |
| `foliage-day.png`, `foliage-night.png` | 512 × 512 | Registered straight-alpha RGBA atlases, native-resolution subjects, at least four clear texels around each rectangle |
| `export.json` | JSON | Export version, dimensions, patch count, alpha convention, rest-composite error |

Before writing exports, the exporter verifies matching day/night coverage in the source foregrounds, repaired bases, and atlases. It checks every pixel of both day and night rest compositions, rejecting color or alpha error above one 8-bit channel value. Color error is measured in premultiplied values, with separate day/night metrics recorded in `export.json`. Root/twig rows and side seams are pinned by the runtime mesh weights. Selected leaves can change the sky silhouette; selected grass reveals repaired vegetation or lake. The reconstructed background is an artistic approximation limited to a few pixels of travel. All original complete paintings and sky assets remain available as intact fallbacks.

Re-export with Sharp available: `node scripts/prepare-foliage-assets.ts`. This also produces the selection overview and day/night rest-composite inspection images under `docs/foliage-validation/`. The runtime uses no image-processing dependency.

### Ground repair edit prompt

Use case: precise-object-edit. Edit target: the supplied lakeside oil painting. Asset type: background repair source for tiny moving grass cutouts in a fixed-camera scene. Preserve the composition, exact camera, all large shapes, cottage, tree, rocks, winding path, lake, hills, sky, colors and brushwork. Change ONLY the lower foreground meadow: remove the tall individual upright grass blades and seed stalks in the bottom 30 percent, replacing them with plausible low short ground vegetation and subdued soil/understory. Keep the rocks and path unchanged. Also remove the tall reeds standing in front of lake along the lower right edge, repairing the lake behind their tips and low dark vegetation behind their bases. The purpose is to reveal plausible background when original individual grass blades move; do not introduce any new large objects, bare lawns, new rocks, blur, text or markings. Preserve the source landscape aspect ratio and framing. This is a painterly background plate, with no interface.

## Weather traces, version 1

Created September 19–20, 2026. The built-in image-generation tool edited the original daytime painting to provide a wet-earth color reference. The preserved source is `artwork/lakeside-weather-v1/wet-source.png`; its generation original is `exec-6e6aaed7-d52b-4c40-9b50-0dd409557ce7.png`. The generated scene is not used as a replacement painting.

`shared/lakeside-weather.ts` records a lower-path polygon, a small exposed shore-stone face, and a shallow path depression. `scripts/prepare-weather-assets.ts` keeps canonical registered foreground detail and transfers only a bounded, blurred color ratio from the generated reference. Matching day/night alpha, transparent padding, and a depression coverage gradient are exported in the 512 × 512 atlas pair under `public/assets/lakeside-weather-v1/`. The puddle mixes a restrained broad sky color into the original paint; it is not a reflected copy of the full sky. This deterministic export uses Sharp offline, with no runtime image-processing dependency.

### Wet-source edit prompt

Use case: lighting-weather. Edit target: the supplied 1672x941 oil painting. Make a wet-surface source plate for tiny selected ground patches. Preserve exact camera, dimensions, positions, geometry, all brushwork, cottage, oak, sky, lake, grass and scene lighting. Change ONLY the bare winding foreground path and exposed rocks: slightly damp, darker warm-gray earth and stone with restrained broad soft highlights. Add one SMALL shallow irregular silvery puddle on the bare path near native coordinates x=650,y=825, approximately 70 pixels wide by 18 pixels tall, confined to existing bare earth; preserve stone silhouettes. Do not add rain, mist, new vegetation, objects, people, or overall grading. The wet earth still has fine oil brush texture; no glossy photorealistic plastic. Everywhere except bare path and exposed stones should remain unchanged. No text or borders. This generated plate is an offline color reference; only authored small masks will be extracted.

## Cottage life, version 1

Created September 20, 2026. The built-in image-generation tool edited an enlarged crop of the canonical daytime foreground to repair the dark recess behind the left casement. The input is preserved at `artwork/lakeside-cottage-v1/interior-reference.png`; the output is `artwork/lakeside-cottage-v1/interior-source.png` (generation original `exec-4aa1ca6d-0858-495d-8910-8b5b160df953.png`). Only the 18 × 31 native-pixel recess uses the generated repair. Original registered foreground paint supplies the frames, vines, stonework, right window, and moving casement.

`shared/lakeside-cottage.ts` records two room envelopes and the left casement. `scripts/prepare-cottage-assets.ts` estimates neutral night illumination from surrounding stone, fully replaces the baked window glow inside the envelopes, feathers their edges, and exports independent restrained amber emission. The closed panel retains the canonical brush geometry. Its left hinge stays fixed while a shallow quad rotation reveals the repaired interior. This is a small painted motion, not a geometric reconstruction of the building.

Exports under `public/assets/lakeside-cottage-v1/` are a registered 256 × 256 day/night straight-alpha pair and `export.json`. Six non-overlapping, padded regions contain two room repairs, their emissions, and the casement pair. Alpha is identical between illumination variants and premultiplied exactly once during GPU upload. Re-export with Sharp: `node scripts/prepare-cottage-assets.ts`. No image-processing package is required at runtime.

### Interior repair edit prompt

Use case: precise-object-edit. Edit target: this enlarged crop from a fine oil painting of a stone cottage. Asset purpose: a repaired dark interior beneath a moving painted window panel. Change ONLY the inside of the LEFT window: remove all glass sash and interior mullion bars, leaving a quiet dark unlit rectangular recess with subtle oil-brush texture. Retain the exact outer window frame, sill, lintel, vines, stones, door, right window, lighting, all proportions, and framing. No person or furniture visible inside. No new light, symbols, text or objects. Keep authentic low-resolution painted texture, no photorealistic detail. The opening must be dark muted green charcoal, subtly varied and not a flat black rectangle. This will be cropped only to the left window's interior; preserve everything else.

## Familiar bird, version 1

Prepared September 20, 2026. This release retains the original procedural Canvas bird silhouette and colors. No new generated images, recorded animal calls, image-processing dependency, or GPU textures were introduced. The day/night landscape and all optional painted bundles remain unchanged.

`shared/lakeside-bird.ts` records native-pixel nest, oak-perch, roof-perch, and shelter anchors, reversible cubic flight curves, continuous perspective scale, and an eight-point fixed-bark occluder. These routes avoid the moving foliage patches. `public/bird-renderer.ts` draws only the small subject into a 96 × 96 scratch canvas, removes coverage hidden by the fixed trunk, then composites it with the painting's crop and pan transform. It never repairs or repaints scenery over another layer. The roof body anchor was lowered four native pixels after contact review so its feet meet the ridge.

The voice reuses the existing synthesized three-note motif, now scheduled from the bird's committed shared action. It is an artistic sound study without a species attribution. [Route and perch evidence](docs/bird-validation/README.md) records the review and remaining device limits.

## Quiet lake ripple, version 1

Prepared September 23, 2026. The ripple uses procedural displacement of the existing registered lake brushwork and a small broken-arc light/dark contribution. No new generated imagery or runtime texture is added. `shared/lakeside-coincidences.ts` fixes three open-water ellipses in native artwork coordinates; `public/ripple-shader.ts` defines the bounded wave shape. Shape variation comes from the committed episode seed. All original paintings and optional bundles remain unchanged.

The effect has zero contribution at both endpoints and stays inside each approved water footprint. The largest footprint is 64 × 20 native pixels. The [location sheet](docs/coincidences-validation/locations.png) and [daytime frame](docs/coincidences-validation/ripple-day.png) show the production-renderer study. These are shader-generated study captures, not replacement painting assets.

## Walkable yard, version 1

Prepared November 16, 2026. All thirteen slots of the walkable yard's art bundle are code-painted (the lit window was added November 16, 2026, for the living yard). No new generated images were used. `scripts/space-painter/painter.ts` lays seeded brush dabs in colours sampled from the canonical `public/assets/lakeside-day.png`; it runs offline in headless Chromium. `scripts/prepare-space-assets.ts` encodes each slot as WebP at quality 0.9 and writes `export.json`. `shared/lakeside-space-art.ts` records the slot table and the card-atlas cells. Every random number comes from a fixed per-slot seed, so two exports on one machine are byte-identical. The original paintings and every earlier bundle remain unchanged.

| Export under `public/assets/lakeside-space-v1/` | Dimensions | Convention | Seed |
| --- | --- | --- | --- |
| `meadow`, `earth`, `shore`, `stone`, `slate`, `bark`, `water` `.webp` | 1024 × 1024 | Opaque, seamless tile | 3, 5, 9, 13, 17, 19, 37 |
| `drystone.webp`, `hills.webp` | 512 × 512 | Opaque, seamless tile | 43, 41 |
| `door.webp` | 256 × 512 | Opaque panel | 47 |
| `window.webp` | 256 × 256 | Opaque panel | 53 |
| `window-lit.webp` | 256 × 256 | Opaque panel | 61 |
| `cards.webp` | 2048 × 2048 | Straight alpha, 4 × 4 cells of 512 px, cut at alpha 0.5 | 59 |

Colours are sampled from these native-pixel regions of the day painting, recorded in `scripts/space-painter/regions.ts`:

- Meadow: `(592, 588, 110, 40)`, `(700, 600, 60, 30)`, `(780, 780, 120, 50)`.
- Earth: `(616, 800, 50, 100)`, `(484, 628, 36, 30)`, `(560, 586, 30, 20)`.
- Shore: `(745, 618, 290, 24)`, `(1010, 842, 140, 44)`, `(880, 712, 60, 36)`.
- Stone: `(528, 462, 26, 80)`, `(618, 462, 22, 70)`, `(376, 396, 40, 40)`.
- Dry-stone wall `(228, 488, 150, 36)`, slate `(450, 400, 150, 45)`, bark `(118, 300, 80, 230)`, and water `(1090, 565, 470, 150)`.
- Hills: `(840, 436, 600, 66)`, `(800, 332, 370, 54)`, `(1200, 366, 420, 34)`.
- Foliage: `(4, 40, 110, 190)`, `(250, 250, 140, 120)`, `(610, 372, 110, 100)`, `(500, 325, 110, 50)`.
- Reeds `(1160, 792, 250, 120)`, woods `(290, 262, 120, 96)` and `(520, 330, 80, 40)`.
- Door `(558, 495, 12, 50)`, and windows `(507, 490, 15, 29)` and `(604, 495, 13, 25)`.

Each sample is filtered by colour so that sky, water or stone caught in a region is not used as foliage or grass.

The card atlas holds four lobed oak sprays, two flat-bottomed woodland masses, two neutral light dabs tinted in the scene, three grass tufts, one cow-parsley umbel, and two reed clusters. Each shape keeps eight clear pixels inside its cell. Grass, flowers and reeds stand at the bottom centre of their cells. Grass and reed blades are laid as overlapping tapered strokes along each blade. Edges are hardened around alpha 0.5. Edge colour is carried across the whole transparent interior of each cell under alpha 8/255, below the cut-off, so filtering and mipmaps never pull in black. Alpha 0 cannot carry colour through the browser's WebP encoder. The door is a weathered dark green ledged plank door in a painted frame. The window is a dark glazed casement with pale painted bars; nothing is lit inside it. The lit window has the same frame and glazing bars with a lamp lit inside: the glass a warm lamp-lit ochre, brightest toward the middle, the bars and frame dark against it. Its frame colour is sampled from the pale pixels of the same window regions. The yard's two front windows mix the dark and lit panels by their rooms' light, and show the lit one as emitted light.

Re-export with `node scripts/prepare-space-assets.ts`. Use `--only slot,slot` to export only the named slots. The command also writes the contact sheet `docs/space-validation/art-sheet.png`, which shows each surface tiled 2 × 2, the panels, and the atlas cut at 0.5 over mid-grey and sky blue. A PNG plate under `artwork/lakeside-space-v1/plates/<slot>.png` replaces that slot's painting when it has the slot's dimensions and alpha convention. Plates are never overwritten; `artwork/lakeside-space-v1/plates/README.md` gives the sizes. No slot uses a plate in this version. A plate slot records `"seed": null` in `export.json`, since nothing was painted for it. Two slots reach further than their names: the cabin's eave boards and soffits are drawn with the `hills` brushwork under their own dark colour, and the cabin's shrubs are cut from the `woods` cells of `cards`, so a hills or cards plate changes those too. The plate path has no automated test, because Node cannot decode the images here; it was verified by hand.

Code is weakest in four places, where a generated plate would help most. The spec describes the far-hills plate as a 360° band with a sky edge, but the `hills` slot is a 512 × 512 texture that tiles both ways over hill shapes the scene builds, so its draft prompt asks for slope brushwork only. The draft prompts below have not been run. The oak, woods and ground-cover plates all fill cells of the one `cards` slot, so a generated sheet would be cut into those cells over the painted atlas before export.

### Far hills and mist draft prompt

Use case: stylized-concept. Asset type: opaque texture, 512 x 512, seamless in both directions, laid over the far hills that ring a walkable lakeside yard. The scene builds the layered hill shapes and their sky edge itself; this texture is only the paint on their slopes, so it must contain no horizon, ridge line or sky. Hazy distant fell-side brushwork of an English lake valley in late spring: soft slanting strokes of muted moss and sage green broken with pale blue-gray haze and faint drifts of mist, very low contrast, as seen from miles away. Authentic fine-art oil on linen, perceptible confident brushwork, broken colour, lost edges, matching the stable day painting: palette moss and sage greens, silvery blue haze, no oversaturation. All four edges must join seamlessly. No trees, buildings, lake, sun, birds, people, text or border.

### Oak leaf clumps draft prompt

Use case: stylized-concept. Asset type: RGBA sprite sheet, 2048 x 512, genuine transparent background with no checkerboard baked in. Four separate lacy leaf sprays from an old English oak in late spring, one per 512-pixel square, each well inside its square with clear transparent margin. Each spray is lobed and irregular, never a round ball: small oak-leaf rosettes on fine dark twigs, light warm yellow-green where the leaves catch light from above, olive and deep moss green beneath, small sky gaps through the mass, a broken painterly outline. Authentic fine-art oil brushwork in the handling of the canonical lakeside painting's oak, perceptible strokes, no photographic detail. Firm opaque leaves with crisp edges, no soft translucent halo. No trunk, no sky, no text, no border.

### Distant woodland draft prompt

Use case: stylized-concept. Asset type: RGBA sprite sheet, 1024 x 512, genuine transparent background with no checkerboard. Two separate stretches of distant broadleaf woodland, each inside its own 512-pixel square with clear margin: broad, flat-bottomed tree-line silhouettes of several rounded crowns, in a narrow range of sage and moss greens so they sit back in the view, tops softly lit, undersides only slightly darker, a broken painterly crown outline. Restrained oil-on-linen brushwork matching the lakeside painting's background trees, low contrast, no camouflage patterning. Firm opaque edges, no soft halo. No trunks visible below, no ground, no sky, no text, no border.

### Foreground grass and flowers draft prompt

Use case: stylized-concept. Asset type: RGBA sprite sheet, 1536 x 1024, genuine transparent background with no checkerboard. Six separate subjects, one per 512-pixel square, each standing on the bottom edge of its square at the centre with clear margin on the other sides: three tufts of long meadow grass of different heights fanning from one root, a few with seed heads; one cow-parsley stem with a flat cream umbel; two upright clusters of lakeside reeds, some with feathery tan seed heads. Moss and yellow-green blades, darker at the root, lighter tips; restrained cream flowers. Authentic oil brushwork matching the lakeside painting's foreground grasses and reeds. Firm opaque blades with crisp edges, no soft halo. No ground, no stones, no water, no text, no border.

## Cabin interior, version 1

Prepared November 17–25, 2026 (parts 1–5; enabled by default in part 5). No new generated images, external 3D model files, or additional texture bundles were introduced. The cabin's eighteen furnished rooms — shell, pitched roof ceilings, stair, fireplace, lamp fittings, and 17 merged furniture sets (76,627 vertices in 65 meshes) — are authored in code under `public/space/interior/` from fixed per-piece seeds, so builds are deterministic and reproducible across loads and visitors.

All interior surfaces in parts 1–5 originally reused the yard's `public/assets/lakeside-space-v1/` brush textures. Those yard textures remain the automatic fallback if the dedicated interior material bundle below fails to load.

## Cabin interior realistic materials & wall finishes, version 1

Prepared November 28–30 and expanded December 12, 2026. The interior bundle in `public/assets/lakeside-interior-v1/` contains 15 opaque WebPs totalling **2,384,368 bytes** of the 2,500,000-byte budget. The 13 core surfaces total 1,467,402 bytes. The wall pictures load independently with the furnished interior and the explorer atlas loads on stair approach or upstairs start. Only the pictures override the default WebP quality of 0.9. Indoors, `SpaceView.drawIndoors()` renders directly to the WebGL2 canvas (bypassing `PainterlyPass`), and `public/space/interior/light.ts` adds lightweight per-material surface sheen/glaze under the existing zero-light vertex-baked light field.

Six organic surface slots (`plaster`, `floorboards`, `wood`, `fabric`, `hearthstone`, `wicker`) were generated with the built-in image-generation tool and saved as source PNG plates under `artwork/lakeside-interior-v1/plates/<slot>.png` (never overwritten; originals remain in the conversation artifact directory). Three clean/geometric slots (`porcelain`, `metal`, `rug`) are generated deterministically from fixed seeds in `scripts/interior-painter/painter.ts` (`rug` uses a flatweave woven wool generator because image-generation quota was exhausted after the six organic plates), four seamless matte heritage wallpaper patterns (`wallpaper-stripe`, `wallpaper-botanical`, `wallpaper-sprig`, `wallpaper-trellis`) are generated deterministically from fixed seeds in `scripts/interior-painter/wallpapers.ts` (drawn with 3×3 toroidal wraparound and matte cotton-rag paper grain, and optionally replaceable via PNG plates under `artwork/lakeside-interior-v1/plates/`), and one clamped 2048 × 2048 cartography & curio atlas (`explorer-atlas`) is generated deterministically in `scripts/interior-painter/explorer-atlas.ts` (seed `167`) compositing the generated storm-at-sea tall-ship oil painting plate (`artwork/lakeside-interior-v1/plates/storm-ship.png`, generated with the built-in image-generation tool on November 30, 2026) alongside the procedural Mercator world & ocean chart, Northern and Southern celestial hemisphere star charts, archipelago coastal chart, botanical and alpine field plates, a six-species pinned Lepidoptera butterfly specimen plate, brass barometer/chronometer/compass dials, and an open illustrated field journal spread for the upstairs sky room. Per-room paint and wallpaper assignments live in `shared/lakeside-wall-finishes.ts`.

`scripts/prepare-interior-assets.ts` normalizes each PNG plate offline in headless Chrome/Chromium — flat-fielding uneven illumination with wrapped 3×3 box blur, blending seamless boundaries (with independent X/Y edge blending for horizontally coursed `floorboards`, `hearthstone`, and `wicker` so plank seams and stone courses never double), and calibrating luminance/contrast for vertex-color tinting — then encodes WebPs, writes `export.json` with SHA-256 hashes, and renders the [inspection sheet](docs/interior-validation/art-sheet.png). Repeating surfaces appear in a 2×2 grid to expose seams. Each clamped atlas appears once. Re-export with `node scripts/prepare-interior-assets.ts` (`--only slot,slot` for a subset).

| Export under `public/assets/lakeside-interior-v1/` | Dimensions | World tile (m) | Source | Seed | Bytes |
| --- | --- | ---: | --- | ---: | ---: |
| `plaster.webp` | 512 × 512 | 2.0 | Plate (`plaster.png`) | — | 12,774 |
| `floorboards.webp` | 1024 × 1024 | 1.8 | Plate (`floorboards.png`) | — | 279,046 |
| `wood.webp` | 1024 × 1024 | 0.9 | Plate (`wood.png`) | — | 355,610 |
| `porcelain.webp` | 512 × 512 | 0.5 | Procedural glazed vitreous ceramic | 109 | 1,890 |
| `fabric.webp` | 512 × 512 | 0.45 | Plate (`fabric.png`) | — | 115,474 |
| `rug.webp` | 512 × 512 | 0.65 | Procedural flatweave wool | 127 | 57,918 |
| `hearthstone.webp` | 1024 × 1024 | 1.8 | Plate (`hearthstone.png`) | — | 376,374 |
| `metal.webp` | 512 × 512 | 0.6 | Procedural fine brushed metal | 137 | 7,074 |
| `wicker.webp` | 512 × 512 | 0.35 | Plate (`wicker.png`) | — | 76,694 |
| `wallpaper-stripe.webp` | 512 × 512 | 0.72 | Procedural linen ticking stripe | 149 | 21,124 |
| `wallpaper-botanical.webp` | 1024 × 1024 | 0.92 | Procedural willow botanical print | 151 | 98,966 |
| `wallpaper-sprig.webp` | 512 × 512 | 0.68 | Procedural meadow wildflower sprig | 157 | 16,430 |
| `wallpaper-trellis.webp` | 512 × 512 | 0.64 | Procedural block-print diamond trellis | 163 | 48,028 |
| `wall-art.webp` | 2048 × 2048 | Clamped | 22 Met Open Access works | — | 483,312 |
| `explorer-atlas.webp` | 2048 × 2048 | 1.0 (clamped, lazy upstairs) | Storm-at-sea ship plate (`storm-ship.png`) + procedural maps, star charts, butterfly plate & dials | 167 | 433,654 |

Known limits: `rug` is procedural flatweave wool rather than a photographed patterned weave plate; the four wallpapers are procedural Canvas 2D heritage prints rather than scanned paper plates; bathrooms use painted plaster or ticking-stripe wallpaper rather than ceramic wall tile; and grounding still uses subtle darkened floor strips rather than cast shadows. The original paintings and `public/assets/lakeside-space-v1/` remain completely unchanged.

## Cabin wall pictures

All 22 reproductions come from The Metropolitan Museum of Art, New York. Each object page marks the image public domain and provides a download under the museum's [Open Access policy (CC0)](https://www.metmuseum.org/policies/image-resources). The [hanging schedule](docs/superpowers/specs/2026-12-12-cabin-wall-art-design.md#hanging-schedule) links the individual records. The [source manifest](artwork/lakeside-interior-v1/pictures/sources.json) records full titles, collaborators, dates, media, credits, accessions, image URLs and SHA-256 hashes for the 22 unmodified JPEGs retrieved December 12, 2026.

Run `node scripts/prepare-interior-assets.ts --only wall-art` to regenerate the atlas offline. The exporter fits the complete museum images to their physical frame openings with cream mounts, reserving ten pixels around each sampled rectangle. Printed seals, photographic borders and the bindings on Anna Atkins's two cyanotypes are retained. The atlas uses WebP quality 0.82. Local sRGB sampling, matte finishes and the cabin's own lighting make the colors vary with the time and weather. The JPEGs stay outside the public directory.

## The Celestial

The [six storyboard plates](docs/storyboards/celestial.html) are concept illustrations. The [art direction](docs/storyboards/celestial-art-direction.md) records their image prompts and room references. No plate is used as a backdrop or surface aboard the ship. The cabin, pictures, instruments and skylight are the existing live 3D scene.

The [foreground study](public/space/ship/study.ts) builds its own deck grain, seams, eight-pointed stars, laid rope, mast scar, cork, wax, glass streaks and bubbles procedurally. Its animated water uses the displayed motion clock. The room shader in [room-view.ts](public/space/ship/room-view.ts) samples the lit room once, bending the edges of the view on full tier. Glass tint and highlights come from the local revolved shell on every tier.

The [deck builder](public/space/ship/decks.ts) reuses the board texture on the stair treads and cabin joinery. Blue rails, brass nosings, copper waterline trim and a turquoise sounding glass distinguish the routes. The miniature and full-size sails share the gathered cut. The [Phase 1 views](docs/ship-validation/phase-1/README.md) are in-engine captures of this procedural geometry.

### Geometry for boarding

The [deck archive](public/assets/lakeside-ship-v1/decks.bin) and [study archive](public/assets/lakeside-ship-v1/study.bin) are lossless gzip exports of the repository's own geometry. They include the cargo stencil, culling bounds, rest poses and original vertex attributes. The water, rigging and moving fittings still animate locally. The exports add 3,829,382 and 962,292 encoded bytes respectively. Texture art and its manifest are unchanged.

Run `node scripts/prepare-ship-decks.ts` or `node scripts/prepare-ship-study.ts` after changing the matching recipes. Update `DECK_INTEGRITY` or `STUDY_INTEGRITY` from the printed hash, then run `node --test test/ship-decks.test.ts test/ship-study.test.ts`. These exports are committed. Starting the app needs no generation step.

### First visit · ship surfaces and painted detail

The [offline painter](scripts/prepare-ship-assets.ts) draws all three opaque WebP sheets from seed `18050817`. The A View contributors authored these procedural drawings under MIT. The script uses the development Playwright installation and the canvas serif font for the compass letters. Run `node scripts/prepare-ship-assets.ts` to export both sizes. The [manifest](public/assets/lakeside-ship-v1/export.json) records the source, cell order, dimensions, exact bytes and SHA-256 for each export. Re-exporting with a different font or browser codec can change the hashes.

| Sheet | Marks | 2048 × 2048 full | 1024 × 1024 light and plain |
| --- | --- | ---: | ---: |
| surfaces | Staggered teak, pitch seams, pegs, brush grain | 115,412 B | 47,598 B |
| fittings | Sail seams, upholstery, compass rug, binnacle card | 389,392 B | 144,598 B |
| papers | Ink marks, island survey, botanical plate and soundings | 419,334 B | 164,786 B |

The renderer reads the channels as linear multipliers. The complete wood tile repeats in both directions. Fittings and paper cells use clamped sampling and a 32 px inset at full size, 16 px on reduced sheets. All have mipmaps. The artwork costs 924,138 encoded bytes and approximately 64 MiB of RGBA8 textures with mipmaps on full, or 356,982 bytes and 16 MiB on reduced tiers. These counts exclude geometry and render targets. The [loader](public/space/ship/art.ts) runs only at boarding. A missing wood tile uses the local plank generator. Missing illustrations preserve the page surfaces and readable log controls.

The [joinery](public/space/ship/joinery.ts) supplies the illustrated log on the desk, turned lamp cages, helm, rail fittings and five independently hinged shutters. [Receiver lighting](public/space/ship/lighting.ts) projects the stern lights and grating in ship coordinates. The physical shutters, glass weight and lamp also move in the flat fallback. Inspection text lives separately in the accessible controls.

### The working weather deck

The [rig](public/space/ship/rigging.ts) reuses the linen sheet, tints the repair directly on the cloth and adds stitched edges. The grating and table project to the same sail shadow. The [ocean](public/space/ship/ocean.ts) follows the lacquer wave phases with smaller amplitudes and a meniscus at the glass. A translucent patch above a painted shoal shows the chain and fish. The gold name, etched sights, mitten and oilskin are procedural meshes. The [review frames](docs/ship-validation/phase-3/README.md) come from the running preview. No new texture downloads.

### The living deck

[Frames 09–14](docs/ship-validation/phase-4/README.md) use the existing ship atlas and procedural geometry. The chart follows six vertices along the Sky Room quilt. The lens shows enlarged reliefs of rope, painted gilt and a drop of water. The large-print chart, specimen drawings and music strip are inline SVG in `public/space/ship/living-panel.ts`. The night stars are openings cut into the curved canvas with a light behind them. This pass adds no downloaded art or runtime textures.

### The lower hold and unseen watch

[Frames 15–20](docs/ship-validation/phase-5/README.md) use hand-built ship geometry, the existing boards and a small local texture made in `cargo.ts`. The lantern casts one of three cutout shapes on a folded cloth. A single miniature uses the original hull stations and gathered sail shapes. Its transparent bottle has no interior scene of its own. The sealed sounding well uses coloured profiles, real depth testing, wire, knots and two schools of luminous jellyfish. A local light pattern reaches the surrounding floorboards. The watch fittings are geometry, and all taps, footfalls and wooden notes are synthesized locally.

### Moored review

The [comparison sheets](docs/ship-validation/phase-6/frames/README.md) place quadrants of the existing storyboard plates beside browser renders from the same standing marks on full and plain. The phone column uses an emulated touch viewport. The [seven revised views](docs/ship-validation/phase-6/sightlines/README.md) add modeled quarter galleries with recessed panes, pin racks with bound rope, a shorter topsail at both scales, quilt stitching, tilted canvas with a shielded lamp and a rising brass cradle. The globe, meridian and equator use a taller stand in the Sky Room. The cabin sees it through the real shutters. The sheets are review material only. The [moored release](docs/ship-validation/phase-6/release/README.md) reuses the existing ship, cottage and sky assets. The painted sheets and [two geometry archives](docs/ship-validation/phase-6/loading/README.md#cost-and-reuse) load only when boarding or resuming a saved visit.

## Sky-room telescope

Jupiter, Saturn, Uranus and Neptune use one still from NASA’s Goddard Space Flight Center,
[Hubble’s Grand Tour of the Outer Solar System, SVS 14022](https://svs.gsfc.nasa.gov/14022).
Source [horizontal WebM](https://svs.gsfc.nasa.gov/vis/a010000/a014000/a014022/14022_VOYAGER_YOUTUBE_MP4.webm)
at 00:03:21, SHA-256 `60e9f885c32d6d43b101d5155bedfb1b8d191f6171735f935dadfb3a7a39d04f`.
The [NASA SVS public-domain statement](https://science.nasa.gov/svs/svs-faq/) covers studio visuals unless otherwise indicated.
The item credits Goddard and identifies licensed music. It lists no exception for this visual. Only the isolated planet regions
are exported, excluding audio, identifiers, captions and dividers. Credit applies to all four. These are illustrative 2021 views,
including the photographed band orientation and ring tilt. NASA does not endorse this project.

Offline export from the source in the directory containing the video, once per row, with FFmpeg and cwebp.
Use the dimensions and origin in the table for WIDTH, HEIGHT, X and Y. The shader keys out the black field around the limb and through the rings.

```sh
ffmpeg -ss 201 -i 14022_VOYAGER_YOUTUBE_MP4.webm -frames:v 1 -vf "crop=WIDTH:HEIGHT:X:Y,scale=256:-2" NAME.png
cwebp -q 94 NAME.png -o NAME.webp
```

| File under public/assets/lakeside-telescope-v1 | Width | Height | X | Y |
| --- | ---: | ---: | ---: | ---: |
| jupiter.webp | 800 | 768 | 56 | 112 |
| saturn.webp | 800 | 400 | 994 | 90 |
| uranus.webp | 268 | 268 | 1040 | 584 |
| neptune.webp | 268 | 268 | 1504 | 584 |

Venus and Mars use original shader work. The Mariner 10 false-colour composite and the mixed-credit Hubble Mars panel
were excluded because the specific source images lacked sufficiently clear public-domain evidence.

## The Old Oak storyboard

The [treehouse storyboard](docs/storyboards/old-oak-treehouse.pptx) uses the existing yard captures [at arrival](docs/space-validation/review/arrival-day-full.jpg) and [at dusk](docs/space-validation/review/arrival-dusk-full.jpg) on slides 2 and 20. OpenAI’s ImageGen tool in Codex (`image_gen.imagegen`) produced the two architectural cutaways and six first-person concept paintings. The exterior also draws on the [garden view](docs/space-validation/review/garden-behind-day-full.jpg). The PowerPoint file embeds these eight illustrations as JPEGs at quality 90. The illustrations appear in the deck and the design comparisons only.

The playable oak uses procedural geometry, existing yard bark and panels, and the cabin’s repeating wood surface loaded on approach. If unavailable, the yard’s painted hills texture supplies the board grain. For walking clearance the preview hides intersecting leaf cards and one decorative twig, restoring the original mesh on removal. The authored limbs and nest anchor remain fixed.

The garden stair borrows the hills brushwork used on the cottage eaves for its sawn boards. The knees, rail and hood use the existing bark. The round glass and caged lantern share the painted jamb material. The Lambert materials add amber light by distance to the two panes in the exterior mesh. Grass and ground share a baked contact tint around the fluted trunk. Both the short supporting limb and root shoulders belong to the yard even with the stair disabled.

The [Great Fork comparison](docs/oak-validation/fork-comparison.jpg) pairs slide 4 with browser captures. The in-world decoration is original procedural work in `public/space/great-fork.ts`. Turned profiles form the lantern cages, table legs and tea things. Folded leaves hang on fixed stems. The framed sprigs use coloured geometry. The rug, board joints, contact shade and filtered daylight use local shader coordinates. No storyboard pixels or new texture files load into the scene.

The [architectural comparison](docs/oak-validation/canopy-comparison.jpg) uses the same slide with matched browser views of the stair and lake. The window heads, radial roof, folded leaves and gallery glazing are procedural geometry. The trees and water outside the arches come from the live yard. No storyboard pixels or additional texture maps are loaded by the walk.

The [entrance comparison](docs/oak-validation/arrival-comparison.jpg) pairs slide 4 with the walk at the new threshold. The lower frames show the last rise on each entrance axis. Both use the same walking lens, pitch, day study and distance from the hall. The water through the three arches is the live lake.

The [winding stair study](docs/oak-validation/stair-comparison.jpg) compares slide 4 with the visitor’s approach and two views from the same point beside the table. The fanned treads, turned balusters, brass bands and curved glass edge are procedural geometry in `public/space/great-fork.ts`. The timber uses the existing oak material.

The [foliage study](docs/oak-validation/foliage-comparison.jpg) uses the same slide and matched views from the crossing and tea table. The oak sprays use the first four cells of the yard's existing `cards.webp`. Crossed planes follow the limbs. Their painted silhouettes also filter the light in the hall shader. Small ferns, vines and folded tips use geometry. The mottling on the bark uses local noise and the slope of the surface.

The [light study](docs/oak-validation/light-comparison.jpg) compares the planted hall with the moving sunlight. The shader estimates the glow along each sightline through three shafts of light. Warm reflections on the floor follow the grain and stop at the rug. The sprays and the dapple use the same wind samples. The storyboard appears only in the comparison.

Lower bough furnishings use the same lit geometry and wood surface. The Nest Hide shares the Great Fork’s projected leaf gaps. Its bowed reveal is built from curved timber strips. A pair of feather studies follows the curl of untextured paper. The nest uses one supporting twig and two woven strands per delivered material, with two bark shoots in the yard limb mesh. The Nest Hide has no separate picture of a nest. The opening frames the existing procedural bowl, bird and branches at the yard’s displayed time.

Upper rooms continue the lit timber geometry. The Ancient Hollow carries a branching carving and the Forgotten Hall has an overgrown closed doorway. The table seen from the gallery is the lower hall’s original mesh.

The Crown and open decks frame the existing sky, lake and cottage. The [Crown seat](docs/oak-validation/README.md#a-seat-in-the-crown) has turned oak spindles and a buttoned cushion shaped from a single sheet. Its stripes use vertex colour. The west fork and its moving light use the same oak cards as the hall. Both crossings are built from timber geometry. The sag of the High Bridge is fixed, with no added camera sway. Its rope uses modelled bindings and a small repeating twist in the shader. The boughs above use the existing oak atlas and the hall wind. Dapple moves across the worn planks with the leaves. The garden dome, espalier, ferns and trailing flowers are geometry. The fruit and flowers stay fixed through the seasons. See the [bridge comparison](docs/oak-validation/README.md#high-bridge-and-canopy-garden).

The Heartwood uses curved timber, a polished inner rail and stone on the last turn. The slit at the Knothole and Green Landing’s opening use the yard itself. The Ancient Hollow and root door share one procedural carving. The ledger, ring and ironwork are modeled in the room.

The [stair and root arch](docs/superpowers/specs/2026-12-15-heartwood-design.md) use the existing wood, bark and stone maps. The shaft grain bends with height, the rail carries the cabin material’s sheen and each stone has a shaped rim. Curves in shallow relief carry the roots over the door. Dark strokes sunk into the planks and narrow highlights suggest the carved branches. The lanterns use the existing interior light field. Slides 8 and 9 supplied the reference compositions.

### Lake and shore

The [water study](docs/space-validation/README.md#under-the-same-sky) uses the original water tile for short strokes, the hills tile for broader strokes and the wall’s drystone for the 84 loose stones. The stone groups use stream 136, lane 4. Reflected clouds sample the sky’s existing atlas. At yard construction the four ridge profiles supply 512 RGBA samples and the bank, stones and reed beds supply 256 × 96 RG samples. Together they occupy 51,200 bytes of uncompressed data before driver overhead. The thirteen yard assets still total 1,821,202 bytes. There are no new source plates or exports.

### Cottage door

The [lintel and sills](docs/space-validation/README.md#under-the-cottage-eaves) use the wall stone with individual offsets. The six climbing stems use the hills brushwork from the eaves. The 154 sprays borrow the four oak cells from the yard atlas. Stone and foliage use streams 8 and 9 above the dressing seed, both on lane 12. No additional art loads.

## Trees of the world

The Old Oak displays sixteen public-domain tree plates and photographs. See the [per-image credits, rights statements, conservation references and offline export instructions](artwork/old-oak-trees-v1/README.md). The packed WebP is local to the treehouse.

## Things to carry

The objects a visitor can pick up have no artwork files. Their shapes and colours are made in code in `public/space/mementos/models.ts`, one model each, and take the light of the place they lie in. The soft light and the sparks round them are drawn by a shader in `sparks.ts` beside it. The small drawings in the bag are shapes drawn in `public/bag-drawings.ts`, and the two sounds are made in code as the others are. No image was generated for any of it.

The three cues the owner chose from are kept with [the design](docs/superpowers/specs/2026-12-27-mementos-and-map-design.md#finding-one). They are throwaway mockups and are not shipped.

## Library jigsaws

Each picture is cut into 200 pieces at the study desk. Exported to `public/assets/lakeside-puzzles-v1/`:

| File | Pixels | WebP quality | Bytes | Limit |
| --- | --- | --- | --- | --- |
| `cottage.webp` | 1672 × 941 | 0.94 | 676,010 | 700,000 |
| `cottage-small.webp` | 836 × 470 | 0.89 | 158,012 | 160,000 |
| `sealed-sea.webp` | 1672 × 941 | 0.92 | 676,274 | 700,000 |
| `sealed-sea-small.webp` | 836 × 470 | 0.88 | 158,146 | 160,000 |
| `lanterns.webp` | 1672 × 941 | 0.93 | 693,784 | 700,000 |
| `lanterns-small.webp` | 836 × 470 | 0.85 | 155,496 | 160,000 |

**The Lakeside Cottage** is the first scene's [day painting](#day-prompt), `public/assets/lakeside-day.png` (1672 × 941), unaltered apart from its WebP encoding. No new art was made for it. Exported on 21 December 2026.

**The Sealed Sea** and **Lanterns on the Lake** were painted on 22 December 2026 with the image tool built into Codex CLI (`codex exec -m gpt-6.1-terra`). Three candidates were made of each. The owner chose the second bottle and the third lake that day, and they were exported then. Both came back at 1672 × 941, not the 2048 × 1152 that the prompts ask for, which is exactly the size used. The originals are kept unaltered:

| Original | Reference supplied | SHA-256 |
| --- | --- | --- |
| `artwork/lakeside-puzzles-v1/sealed-sea.png` | Frame 02, "The sealed sea", from plate 1 in [the Celestial storyboard](docs/storyboards/celestial.html) | `729a1e667631b9aeeb1d14f48406dcc96b87f46d904865376850771aedb56696` |
| `artwork/lakeside-puzzles-v1/lanterns.png` | The first scene's night painting, `public/assets/lakeside-night.png`, for its hand, palette and subject | `51ba7e343fb6ab58fa87d7e15852ae28d0ce5a605cc64f795d330c6094d26961` |

The lanterns on the jetty are lit, though the prompt asks for unlit ones. The owner accepted that.

### The Sealed Sea prompt

> Repaint the supplied reference image as one finished 16:9 landscape oil painting, 2048 x 1152 pixels or larger. This version has warmer late-afternoon light through the skylight, stronger window reflections on the glass and richer shadow on the plinth. Keep its approved composition: a large horizontal glass bottle on two walnut chocks over green velvet with gold stitching, on a walnut plinth. The neck is to the right, with a cork and a red wax seal bearing an eight-pointed star. Inside, a three-masted ship with a navy and gold hull, cream sails and three red pennants faces right on a turquoise sea with small breaking waves. A powder-blue plaster wall behind has skylight falling across it from the upper left and two round brass instruments at upper right. Rich oil-on-linen brushwork. Give the wall visible strokes, shifts of colour and light, with no large flat areas. The painting will be cut into a 200-piece jigsaw, 20 across by 10 down, so every small area should hold something to recognise. The whole bottle must be inside the picture, with nothing cropped. No text, border, frame or people.

### Lanterns on the Lake prompt

> Create a new oil painting for a 200-piece jigsaw (20 across by 10 down), 16:9 landscape, 2048 x 1152 pixels or larger. Use the supplied image as a style, palette, and subject reference only: match the same hand and palette, and depict the same stone cottage and great oak viewed from the far shore across the lake. Use a low viewpoint among foreground reeds and stones, with a short weathered jetty reaching in from the left and a few unlit paper lanterns on it. Dozens of small glowing paper lanterns drift on the lake, including a few large, detailed lanterns close by and tiny points in the distance, each with a broken amber reflection. Across the water the cottage is small but clear, with two amber windows; the great oak beside it has a few warm lights among its branches. Layered hills behind, moonlit broken cloud and some stars above; a warmer blue hour with the last glow of dusk behind the hills. Keep shadows readable, never black. Spread lanterns, reflections, reeds, clouds, and stars throughout the picture so every area has something recognisable; avoid large plain areas of sky or water. No people, boats, text, or border.

### Exporting and replacing them

`node scripts/prepare-puzzle-assets.ts` encodes every source it finds in headless Chromium, taking the best quality under each limit, and records dimensions, sizes and hashes in `export.json`. `BROWSER_EXECUTABLE` names an existing Chromium. A source must be at least 1672 × 941 and within 1% of 16:9; anything left over is cropped equally from both sides. `--only id` exports one puzzle, and `--grid` also draws that puzzle's real cut to `docs/puzzle-validation/<id>-grid.jpg` for review.

To replace a picture:

1. Put the new original in place of the old one, and look at its cut: `node scripts/prepare-puzzle-assets.ts --only <id> --grid`. `--only` takes one puzzle, so run it once for each. Another version of Chromium may encode the others differently, which is why they are left out.
2. Raise `?v=` in `pictureUrl` in `shared/lakeside-puzzles.ts`, or browsers that have the old picture will keep it.
3. Leave the puzzle's `seed` alone. It fixes the shape of the pieces, and people have half-made puzzles saved.
4. Record the new prompt, date, hash and sizes here. `test/puzzles.test.ts` fails if an export was made from anything but its present original.

## The captain's chess set

No pictures were made or bought for it. The box, the pieces, the swallow, the sandglasses and the island are shaped in code, and their wood, letters and sea are painted in code from fixed seeds when the box is opened (`public/space/chess/`). The four pictures in [its design](docs/superpowers/specs/2026-12-27-captains-chess-design.md) are mockups and are not shown in the game.
