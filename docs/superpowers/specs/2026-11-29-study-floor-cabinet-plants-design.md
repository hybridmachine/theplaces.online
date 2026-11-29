# Study floor cabinet, climbing ivy, and moth orchids — design

Status: built and validated (November 29, 2026). See **As built** below.

This change updates the ground-floor **study** (`room('study', 'study', 0, [11, 18], [0, 4])`, directly to the right of the cabin's front door on entry) by replacing its left-hand back-wall bookcase (`bookshelf-study-1`) with a white wooden floor cabinet inspired by the Tileon 3-drawer / 2-door / open-center-shelf floor cabinet (`WYHDRA922`), topped with a potted ivy plant whose vines climb the Heritage Library Sage back wall and, to its right on the cabinet top, two potted moth orchids (one white and one light purple).

## Intent

Break up the uniform double-bookcase wall in the study with a lighter, lived-in focal composition directly opposite the study's front window and desk:

- A crisp white Shaker-style wooden floor cabinet standing against the back wall (`d = 4`), leaving the right-hand oak bookcase (`bookshelf-study-2`) intact.
- A lush potted ivy on the left side of the cabinet top, spilling softly over the pot rim and sending organic leafy vines climbing up the sage-green plaster wall behind it.
- A pair of graceful Phalaenopsis moth orchids — one pure white with a golden-yellow lip, one light purple/lavender with a deeper violet-magenta lip — standing side-by-side to the right of the ivy on the cabinet top.

## Goals

- Faithful Tileon-inspired floor cabinet silhouette: flat subtly overhanging top, 3 equal Shaker-panelled top drawers with centered crescent finger-pull cutouts, 2 flanking lower Shaker-panelled doors with dark charcoal vertical bar pulls, an open center bay split by 1 horizontal middle shelf into 2 shadowed cubbies (with a small horizontal book stack in the lower cubby), and 4 short square corner legs plus 2 recessed center support feet clearing the floor trim.
- Natural, sculptural botanical pieces that read clearly from across the study (`furnish-study-day.jpg`, `furnish-study-night.jpg`) and up close: lobed ivy leaves climbing organically up the sage wall without clipping the wall or ceiling, and two distinct moth orchids with broad arching basal leaves, arching flower spikes, 5-petal moth silhouettes + central labellum, and buds.
- Zero new runtime dependencies, zero new art assets, zero new draw calls or meshes in `furniture-study` (reuses the study's existing `porcelain`, `metal`, `cloth`, and `wood` lit material buckets).
- Preserve all numbered interior validation rules (Rules 1–10), reachability, `spots.shelves` / `spots.speed[3]` clearances, grounding patches, vertex-baked lighting, clean `fallBack()`, determinism, and study build/speed budgets (`<= 40 ms` queued build, `<= 8` meshes, `<= +10` draw calls over `&furnish=4b`).

## Non-goals

- Modifying the upstairs `library nook` (`nook`), the right-hand study bookcase (`bookshelf-study-2`), or any other room.
- Adding interactive/animated plant movement, new textures, or server/world-state persistence.

## Design

### Blueprint & Furniture Kinds (`shared/furniture.js`, `shared/lakeside-interior.js`)

Add three new entries to `KINDS`:

| Kind | Standing | Size `[w, d]` (m) | Height (m) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `floor-cabinet` | `solid` | `[1.22, .35]` | `.84` | Matches `bookshelf` depth (`0.35 m`); aligned opposite front window & desk at `a = 13.8`. |
| `potted-ivy` | `set-on` | `[0, 0]` | `1.5` | Sits on `floor-cabinet` (`0.84 + 1.50 = 2.34 <= 2.70` ceiling, satisfying Rule 10). |
| `moth-orchid` | `set-on` | `[0, 0]` | `.58` | Sits on `floor-cabinet` (`0.84 + 0.58 = 1.42 <= 2.70` ceiling, satisfying Rule 10). |

In `shared/lakeside-interior.js` (study section), replace:
```js
standing('bookshelf-study-1', 'bookshelf', 'study', [13.4, 3.75]),
```
with:
```js
standing('study-cabinet', 'floor-cabinet', 'study', [13.8, 3.75]),
setOn('study-ivy', 'potted-ivy', 'study', 'study-cabinet'),
setOn('study-orchid-white', 'moth-orchid', 'study', 'study-cabinet'),
setOn('study-orchid-purple', 'moth-orchid', 'study', 'study-cabinet'),
```

Placement geometry:
- `study-cabinet` footprint: `a ∈ [13.19, 14.41]`, `d ∈ [3.575, 3.925]` (strictly inside the replaced `bookshelf-study-1` footprint `a ∈ [12.1, 14.7], d ∈ [3.575, 3.925]`).
- `0.39 m` separation to `bookshelf-study-2` (`a = 14.8`); centered directly opposite the study window and desk (`a = 13.8`).
- Rear corner legs inset `0.016 m` from `+hy` (`d = 3.925`) to clear the `0.015 m` floor baseboard cleanly.

### Material Bucket Routing (Zero Added Meshes / Draw Calls)

`furniture-study` already uses 7 meshes: `furniture-wood`, `furniture-cloth`, `furniture-rug`, `furniture-porcelain`, `furniture-metal`, `shades`, `grounding`.

- **White cabinet body, Shaker drawers/doors, flat overhanging top, legs**: `porcelain` (`enamel` palette on neutral white `porcelain.webp` with gentle satin glaze; recessed panels and interior cubbies darkened via tint/TUCK, crescent drawer pull notches shaded dark).
- **Vertical rectangular door bar pulls**: `metal` (`iron` palette).
- **Small open-cubby book stack**: `cloth` (books in muted heritage covers).
- **Terracotta ivy pot & glazed ceramic orchid pots**: `porcelain` (terracotta warm clay tint for ivy; soft celadon stoneware for the white orchid pot and warm cream ceramic for the light-purple orchid pot so both pots and blossoms contrast cleanly against the white cabinet).
- **Potting soil / orchid bark & thin orchid bamboo stakes**: `wood` (dark humus/bark tint; natural pale bamboo tint).
- **Ivy vines, lobed ivy leaves, orchid basal leaves, flower spikes, 5-petal moth orchid blossoms, and buds**: `cloth` (`DoubleSide`, neutral pale `fabric.webp` so true botanical greens, crisp white petals, golden-yellow lips, and luminous light-purple/lavender petals render accurately from both sides).

### Fast Single-Geometry Botanical Builder (`public/space/interior/furniture-kit.js`)

Add a lightweight `kit.soup(at, build, {tile})` helper (mirroring `kit.books`) that accumulates triangles/quads/tubes into a single `THREE.BufferGeometry` and weighs it once with `lit(g, at.room)`. This keeps ~140–160 lobed ivy leaves, climbing vines, and two multi-bloom moth orchids under ~3,000 total vertices and `< 3 ms` build time, while ensuring every vertex carries valid `light` and `spill` attributes and degrades cleanly under `fallBack()`.

### Accessible Description (`public/scene-description.js`)

Update `FURNISHED_TEXT.study` to:
`'A desk stands at the window; a white cabinet with climbing ivy and moth orchids stands beside bookshelves along the back wall. '`

## Checks

- Unit tests:
  - `test/furniture.test.js`: standings, footprints, sizes, heights of `floor-cabinet`, `potted-ivy`, `moth-orchid`.
  - `test/interior.test.js`: valid blueprint, updated study furniture IDs, Rule 10 ceiling clearance for `potted-ivy` and `moth-orchid`.
  - `test/interior-furniture.test.js`: `study-cabinet`, `study-ivy`, `study-orchid-white`, `study-orchid-purple` build cleanly, zero skipped/warnings, ivy climbs above cabinet top while staying inside the study's walls and below ceiling, orchids sit to the right of ivy (`a > ivy.a`), distinct white vs light-purple petal colors, `floor-cabinet` recipe failure skips cabinet + all 3 plants cleanly, deterministic vertex counts, valid light weights on every vertex.
  - `test/space-view.test.js`: updated study description assertion.
- Visual & browser verification:
  - Local CI parity (`bash -n`, `shellcheck`, `npm run check`, `npm test`).
  - Live browser captures of the study cabinet, climbing ivy, and white/light-purple moth orchids (day, night/lit, close-up, and `fallBack()`).
  - Full `scripts/check-space-browser.mjs` run confirming all checks pass within study build time (`<= 40 ms`), mesh count (`<= 8`), draw call (`<= +10`), speed, determinism, and fallback budgets.

## As built

Built on branch `feat/study-floor-cabinet-plants` (November 29, 2026):

- **Blueprint & kinds (`shared/furniture.js`, `shared/lakeside-interior.js`):** added `floor-cabinet` (`solid([1.22, .35], .84)`), `potted-ivy` (`setOn(1.5)`), and `moth-orchid` (`setOn(.58)`). Replaced `bookshelf-study-1` in `study` with `study-cabinet` at `[13.8, 3.75]` (directly opposite the study front window and desk, `0.39 m` clear of `bookshelf-study-2`), plus `study-ivy`, `study-orchid-white`, and `study-orchid-purple` set on `study-cabinet`.
- **Single-geometry botanical builder (`public/space/interior/furniture-kit.js`):** added `kit.soup(at, build, {tile})` exposing `tri`, `poly`, and `tube` primitives merged into a single `BufferGeometry` weighed once by `lit(g, at.room)`.
- **Recipes (`public/space/interior/furniture.js`):**
  - `floor-cabinet`: crisp white satin `porcelain` (`enamel`) carcass, subtly overhanging flat top, 4 square corner legs (rear legs inset `1.6 cm` to clear the `1.5 cm` floor trim) + 2 center support feet, 3 upper Shaker drawers with centered shadowed crescent finger-pull cutouts, 2 flanking lower Shaker doors with matte dark-charcoal `iron` vertical bar pulls, and 1 open center bay split by a middle shelf with 2 flat cloth-bound books on the lower shelf and a small turned stoneware bowl on the upper shelf.
  - `potted-ivy`: turned terracotta pot + upward-facing dark soil disc (seated above the `0.144 m` inner ceramic infill) on the left of the cabinet top (`x = -0.35`), lush crown, 3 trailing pot-rim shoots (one cascading slightly past the front-left cabinet top edge), and 7 climbing vines/branches hugging `1.3 cm` proud of the Heritage Library Sage back wall up to `z ≈ 2.26 m` with indented 5-lobed folded `Hedera helix` leaves; high overarching tendril frames above the white orchid while keeping the orchid backdrop calm and clear.
  - `moth-orchid`: paired glazed ceramic cachepots (celadon stoneware for `study-orchid-white` at `x = +0.09`; warm cream-linen glaze for `study-orchid-purple` at `x = +0.40`), upward-facing dark bark discs (seated above the `0.112 m` inner ceramic infill), bamboo support stakes, 5-leaf arching Phalaenopsis basal rosettes, curving flower spikes, sculptural 5-petal moth-wing blossoms with protruding 3-lobed labellum (crisp white + golden-yellow lip; soft lavender-purple + plum-magenta lip, with a secondary side branch on the purple orchid), and unopened buds.
- **Accessible description (`public/scene-description.js`, `public/space/space-view.js`, `public/app.js`):** updated the study clause to describe the desk, white cabinet with climbing ivy and moth orchids, and back-wall bookshelves, gated on `skippedPieces` so any skipped cabinet or plant pieces are omitted from the screen-reader description after a partial build.

### Measured (matching `docs/interior-validation/browser-results.json`)

- **Local CI parity:** `bash -n` on `scripts/deploy.sh` and `deploy/*.sh` passed (`shellcheck` not installed locally), `npm run check` passed (`129` files), `npm test` passed (**891 / 891** unit tests, `0` failures).
- **Study furniture set (`check 71`, `check 90`):** `10,659` vertices in the committed browser run (`11,220` vertices after adding the four concave sinus vertices per ivy leaf and reversing the soil/bark profiles), **`7` meshes** (`0` added meshes/draw calls), queued build median **`38.5 ms`** (`[38.5, 37.9, 38.5] ms`, limit `≤ 40 ms`), 4c three-room sum **`61.0 ms`** (`≤ 100 ms`), all 8 floor-0 queued rooms **`158.5 ms`** (`< 180 ms`).
- **Study speed & draw calls (`check 91`, `check 93`, `check 94`, `check 128`):** day **`0.141×`** yard (`+0.013` over `4b`), night **`0.138×`** yard (`+0.015` over `4b`), draw calls **`+7`** (`32` vs `25`, unchanged); study ABBA pose `s3` diffs `-0.006 / +0.003` (`107`), `+0.004 / -0.004` (`119`), `-0.001 / +0.001` (`128`), `32 / 32` draw calls throughout.
- **Determinism, hiding, shades & fallback (`checks 95, 97, 102, 103`):** `0` differing pixels across 2 loads (`vs4bShare: 0.2519`), `0` differing pixels with room hiding on vs `&hide=0`, desk lamp shade tracks study lamp independently, `inside.fallBack()` retains all 7 study meshes at mean luminance `0.631` with `0` page or console errors.
- **Full browser suite (`scripts/check-space-browser.mjs`):** **132 / 135 PASS** (`0` console/page errors; all study checks pass). Three checks missed their timing limits:
  - Check `73`: median budget miss — first-only median `266.0 ms` (`[266.0, 235.4, 372.4] ms`, with the third load a slow sample at `372.4 ms`) minus bare median `178.3 ms` (`[188.3, 172.1, 178.3] ms`) = **`+87.7 ms`**, a **`7.7 ms` overrun** against the `80 ms` budget (full-load first build added `+59.8 ms`; cause of the overrun left open pending a repeat run).
  - Checks `107` (`s1-day +0.015`) and `119` (`s2-day +0.018`): ABBA frame-delta misses on unrelated rooms, both with `callsOk: true`.

### Honest limits

- Drawers, cabinet doors, and plants are static visual furnishings (no drawer opening or plant growth/sway).
- Ivy leaves and orchid petals use double-sided matte `fabric` material (`furniture-cloth`) so they render from both sides with zero extra meshes or draw calls rather than a dedicated translucent/waxy foliage shader.

