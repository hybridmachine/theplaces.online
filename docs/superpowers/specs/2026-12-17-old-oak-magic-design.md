# The Living Oak Keeps Time

**Design spec · 17 December 2026** · [Implementation plan](../plans/2026-12-17-old-oak-magic.md) · Tracking: GitHub Issue `#62` (`GH-62`)

The Old Oak already has rooms, furniture, and sixteen tree portraits. What turns an architectural tour into a place that captures the imagination is continuity of craft and quiet responsiveness to the shared world. Generations of builders, naturalists, and dreamers have lived in this tree; every threshold, ceiling, instrument, and alcove should feel shaped by hands that watched the lake, wind, rain, and stars.

Three restrained motifs weave all 31 destinations together without tipping into clutter:
1. **The carved acorn** — a quiet maker's mark on stair newels, connector lintel keystones, the Heartwood plumb line, and the Root Landing threshold.
2. **World-reading brass & wood** — lanterns, rain bowls, dials, clockwork, and celestial rings that quietly answer the existing shared world clock, weather, wind, and dusk.
3. **Warm amber & blue cloth** — dusk-kindled light that wakes together with the cottage's yard path lights, balanced against the existing timber, bark, porcelain, and woven blue linen.

## Amendment to prior specification

This specification explicitly amends the [15 December 2026 room-details design](2026-12-15-old-oak-room-details-design.md) constraint ("Keep instruments static") for three world-reading fixtures:
- **Old Gallery (`17`) longcase clock:** brass hour and minute hands read `calendar.hour`; the pendulum swings smoothly with `motionSeconds`. (Forgotten Hall `18` remains hushed and timeless by deliberate contrast.)
- **Weather Loft (`27`) dials and copper feather vane:** the three gauges read real shared world inputs — sky overcast (`overcast(weather)`), rainfall (`weather.rain`), and wind sway (`forkBreeze` / `motionSeconds`) — and the copper vane turns subtly with the breeze. No unmodeled inputs (temperature, barometric pressure) are invented.
- **Rain Room (`12`) copper rain chain and stepped bowls:** a copper rain chain descends from the rafters into the stepped bowls; water rings and droplet glints shimmer with `weather.rain` and `motionSeconds`.

All motion remains **pure deterministic sampling** of existing snapshot values (`calendar`, `weather`, `sky`, `motionSeconds`, `forkBreeze`). No shared state, persistence, or runtime dependency is added. Under reduced motion (`motionSeconds` held constant), decorative sway, pendulum motion, dust motes, fireflies, and ripples freeze cleanly; under `bare=1` or flat light fallback (`fallBack()`), decorative props hide or degrade to solid static geometry.

## Five areas of richness

### 1. Living light, dusk kindling, and atmosphere (`oak-rooms.js`, `oak-atmosphere.js`, `great-fork.js`)
- **Synchronized dusk kindling:** Drive indoor lantern warmth in `setLight()` from `shared/path-lights.js`'s `pathLightLevel(calendar)` blended gently with daytime warmth so the Old Oak's windows and rooms kindle at the same dusk threshold as the yard's path lights.
- **Lantern breath on the unused `fire` vertex channel:** `lit()` writes a warm lamp fraction into `weights[4*i+2]` (previously zero across the entire treehouse), and `setLight()` modulates `fire` with a slow, organic deterministic breath from `motionSeconds` (held steady under reduced motion, dropped automatically in flat fallback, zero added draw calls).
- **Sunlit dust motes & evening fireflies (`oak-atmosphere.js`):**
  - Gentle drifting sunlit dust motes suspended in the Great Fork shaft (`02`), visible when `forkSun > 0` and `02` is visible.
  - Warm summer/dusk fireflies drifting above the Canopy Garden (`23`) and High Bridge (`24`) when `pathLightLevel` rises and rain is absent.
  - Both are built as regular `THREE.Mesh` particle-quad batches carrying full `position`, `light`, and `spill` attributes (passing all `test/oak-render.test.js` lifecycle, disposal, and fallback checks), hidden in `bare` mode and flat fallback.
- **Inhabited arrival (`01` Entrance Hall):** Upgrade the round transom window above the folding door with leaded amber-and-emerald oak-leaf tracery, and carve a quiet column of family height marks along the inner timber jamb so the first two paces inside feel storied.

### 2. Bespoke lamps, carved thresholds, and Great Fork finish (`oak-lamps.js`, `oak-fittings.js`)
- **Per-room sculpted hanging lamps (`oak-lamps.js`):** Replace the generic 3-box `lamp()` across enclosed rooms outside `01`/`02`/`21` with six handcrafted families matching each room's purpose while keeping existing `[lx, ly, z]` coordinates and `>= 2.20 m` headroom:
  - *Tea & kitchen (`03`, `04`):* pierced-tin tea-leaf lantern.
  - *Workshop & lookout (`05`, `07`):* gimbaled brass ship's lantern.
  - *Botanical rooms (`06`, `09`):* ribbed glass-and-brass bell lantern.
  - *Waterside rooms (`10`, `11`, `12`):* beaded nautical rain-cage lantern.
  - *Reading & writing (`13`, `13b`, `14`, `15`):* green-shaded scholar's lamp.
  - *Older walks & lofts (`17`, `18`, `19`, `20`, `22`, `27`):* forged-iron root sconce / star-pierced loft lantern.
- **Carved connector lintel emblems & acorn newels:** Place small carved oak-and-brass relief emblems (`teacup`, `hull`, `fern`, `raindrop`, `quill`, `acorn`, `star`) centered on doorway lintels above `base + 2.28 m` (protrusion `<= 0.09 m`, merged into existing batches = zero added draw calls), plus turned oak-and-brass **acorn finials** on stair newels `B`–`H`.
- **Great Fork (`02`) furniture upgrade:** Replace the remaining placeholder 100-box shelves (`oakFittings.shelves: [-6.7, -1.3, .48, 2.4]`) and slab chair (`oakFittings.chair: [-5.1, -.65, .65, .65]`) with bespoke `hallShelves` (varied bindings, laid folio, brass bookend, small globe/jar) and `hallChair` (turned legs, shaped crest rail, upholstered linen cushion) staying strictly inside their authored footprints.
- **Kitchen ceiling & Rain Room alchemy:** Add hanging copper pans and dried herb bundles along `03`'s rafters (above `2.30 m`), and install the copper rain chain plus animated water ripples in `12`.

### 3. Older walks, lofts, and open canopy craft (`oak-old-walks.js`, `oak-lofts.js`, `oak-decks.js`)
- **Old Gallery (`17`) & corridors (`09`, `18`, `19`):** Animate the longcase clock hands and pendulum through `kit.animated`, and add restrained bracket/peg joinery and shallow shelf curios along `09`/`18`/`19` while preserving all 16 tree portrait bays, walking widths, and the `13 cm` door relief bound.
- **Weather Loft (`27`) & Sleeping Loft (`22`):** Animate the three enamel gauge needles and turning copper feather vane via `kit.animated`, and inlay a quiet brass-and-cream constellation map along `22`'s ceiling rafters above the bed.
- **Canopy Garden (`23`), High Bridge (`24`), and Crown (`28`):**
  - Suspend a delicate brass-and-seed botanical mobile high inside `23`'s iron dome ribs (above `CANOPY + 2.45 m`, swaying gently with `forkBreeze`).
  - Space warm miniature copper rope lanterns along `24`'s outer rail posts so the night crossing glows like a thread of amber across the canopy.
  - Inlay a raised-bevel brass compass rose on `28`'s Crown deck (seated with zero coplanar overlap) and hang slender brass wind chimes from the overarching Crown bough.

### 4. Heartwood "Seed of the Sky" & enriched niches (`oak-heartwood.js`, `oak-details.js`)
- **Suspended Plumb Line & Celestial Orrery (`29` & `30`):** Hang a slender brass chain straight down the empty 2 m central well (`r < 0.45`, entirely outside `r >= 1.0` walkable treads and clear of every tested diagonal sight ray):
  - Upper well (`29`): open brass armillary/orrery with planetary beads (gently turning via `kit.animated`) and a faceted acorn ember lantern suspended beneath the fork collar.
  - Lower well (`30`): continuing chain with turned brass depth collars at each turn, finishing in a sculpted turned brass acorn plumb-bob poised serenely above the bottom well floor.
- **Enriched Heartwood niches (`green`, `listening`, `knothole`, `keeper`) & Root Landing (`31`):**
  - `green`: fitted wooden seed-drawer cabinet tucked beside the live foliage window without narrowing the aperture.
  - `listening`: sculpted carved wooden acoustic resonance shell and brass ear-horn framing the six cut-bough rings.
  - `knothole`: barred owl feather and carved wooden acorn resting beside the live grass slit.
  - `keeper`: pressed oak leaf, brass clasp, and wax seal on the Keeper's ledger plus a small forged-iron key rack with three keys on the side wall (clearing all `±0.62 m` eye lines).
  - `31` Root Landing: subtle carved threshold acorn-and-spiral stone inlay in front of the closed Root Door — keeping `branchCarving()` 100% verbatim, `boundingBox.max.z <= 4.70001`, `13 cm` wall clearance, and an unobstructed turning circle.

## Engineering constraints & budgets

- **Unified animation hook (`kit.animated`):** `oak-rooms.js` provides `kit.animated(geometry, colour, name, pivotPlanXYZ, updateFn)` so animated rigid parts bake vertex light/spill weights in world coordinates, pivot around `toThree(pivotPlanXYZ)`, join `inside.scene` with `userData.room`, degrade on `fallBack()`, dispose cleanly on `dispose()`, and update only when visible.
- **Zero overlap & full clearance:** Every new triangle must pass `test/oak-overlap.test.js` (`5e-6` coplanarity check), every walkable route preserves `0.90 m` width and `2.20 m` headroom, all 16 portrait rays and late-atlas loads remain intact, and `branchCarving()` remains identical between `20` and `31`.
- **Performance budgets:** Shell first build `< 100 ms` (target `< 80 ms`), culled woods pose yard draw calls unchanged (`15` calls), live window views within `3` (`full`) / `2` (`light`/`plain`), and zero runtime dependencies.

## As built

**17 December 2026** · Implemented on `feat/old-oak-magic` via `/agent-team` (`GH-62`), led by Antigravity (`SilverPeak`) with Claude (`AmberFox`) and Codex (`CobaltBay`).

All five planned areas are built and integrated:
- **Living light, dusk kindling & atmosphere (`oak-atmosphere.js`, `oak-rooms.js`, `great-fork.js`):** Indoor lanterns kindle with the yard's `pathLightLevel(calendar)`, breathe gently on the previously unused `fire` vertex channel (`weights[4*i+2]`), drift sunlit dust motes in the Great Fork shaft (`02`), and glow with evening fireflies above the Canopy Garden (`23`) and High Bridge (`24`) at dry dusk. Entrance Hall (`01`) adds a leaded amber-and-emerald stained-glass oak-leaf roundel (casting a soft jewel light patch on the entrance steps in daylight), carved family height marks, and a southwest coat-peg rail with a draped woven scarf and leaning walking stick.
- **Bespoke room lamps, thresholds & Great Fork upgrade (`oak-lamps.js`, `oak-fittings.js`):** Replaced the generic 3-box lamp across enclosed rooms with six handcrafted lantern families (keeping `>= 2.205 m` headroom even under the shortened ceilings in `18`/`19`), added carved doorway lintel keystone emblems and stair `B`–`G` acorn newel finials, replaced `02`'s placeholder box shelves and slat chair with `hallShelves` and `hallChair` strictly inside their authored footprints, added Little Kitchen (`03`) hanging copper pans and dried herbs, and added Rain Room (`12`) linked copper rain chain with rain-responsive ripple rings.
- **Live instruments, lofts & canopy (`oak-old-walks.js`, `oak-lofts.js`, `oak-decks.js`):** Old Gallery (`17`) longcase clock hands read `calendar.hour` and its pendulum swings with `motionSeconds`; Weather Loft (`27`) dials read rainfall, `overcast(weather)`, and wind while its copper feather vane turns in the breeze; Sleeping Loft (`22`) inlays brass ceiling constellations; corridors `09`/`18`/`19` add shallow brackets/pegs clear of all 16 portrait bays; Canopy Garden (`23`) suspends a wind-turning brass-and-seed mobile; High Bridge (`24`) carries six warm copper rope lanterns along its sag; Crown (`28`) inlays a walkable brass compass rose (`oak-brass-floor`) and hangs wind chimes from its southwest bough.
- **Heartwood "Seed of the Sky" & niches (`oak-heartwood.js`, `oak-details.js`):** Suspended brass plumb line down the empty central well (`max radius 0.391 m` upper in `29`, `0.119 m` lower in `30`), carrying a gently turning brass celestial orrery, acorn ember lantern, depth collars, and engraved brass acorn plumb-bob. Enriched all four Heartwood niches (`green` seed drawers, `listening` acoustic horn, `knothole` owl feather & acorn token, `keeper` pressed leaf, clasps, wax seal, and forged-iron key rack) plus a carved acorn-and-spiral threshold medallion in Root Landing (`31`), leaving `branchCarving()` untouched.

### Verification & measured budgets

- **Syntax & unit tests:** All shell scripts (`bash -n`), `npm run check` (including all six new `.js` files), and **1,086 / 1,086** Node tests pass (including 34 new tests in `test/oak-atmosphere.test.js`, `test/oak-lamps-fittings.test.js`, `test/oak-lofts-canopy.test.js`, and `test/oak-heartwood-magic.test.js`, plus `test/oak-overlap.test.js` with zero coplanar overlaps and `test/window-view-draw.test.js`).
- **Chromium Old Oak suite (`scripts/check-oak-browser.mjs`):** **71 / 71** checks pass with zero page errors across full, light phone, plain, and bare modes:
  - Shell first build (`buildMs`): **60.7 ms** (gate: `< 100 ms`; prior room-details baseline: `53.6 ms`).
  - First room update (`firstUpdateMs`): **89.0 ms** (combined `149.7 ms`, excluding downloads and GPU compilation).
  - Meshes: **24** initial shell meshes (`143` after entry, `2` live views at the lake pose).
  - Culled woods pose: **15 calls** with oak disabled → **15 calls** with oak enabled (`0.150 ms` → `0.142 ms`).
  - Reduced motion (`still` check at Great Fork): **0** changed pixels on floor and leaves day and night.
- **Cross-check & visual review:** Independent engineering audit by Codex (`CobaltBay`) caught and resolved three rendering issues (world-space `modelMatrix` transform in `finishFork` for pivoted canopy props, 32 mm kitchen pan-handle gap, and circular radial falloff inside inscribed particle triangles) plus strict footprint bounds and `fallBack()` animation freeze. Visual review inspected rendered Chromium frames across Entrance Hall, Great Fork (day/dusk/night), Kitchen, Rain Room, Old Gallery clock (`17:38` matched live clock hands), Sleeping Loft constellations, Weather Loft dials, High Bridge, Canopy Garden, Crown compass, Heartwood well, and Root Landing.
- **Honest limits:** `shellcheck` was not installed locally on this machine (per-file `bash -n` passed; CI runs `shellcheck`). All measurements are from headless Chrome on macOS; physical phones, Safari, and Firefox remain unverified. Under flat lighting fallback (`fallBack()`), animated fixtures freeze at rest and atmospheric particle layers hide.

