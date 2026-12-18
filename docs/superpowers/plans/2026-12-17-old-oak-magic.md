# Implementation Plan: The Living Oak Keeps Time (`GH-62`)

**Date:** 17 December 2026 · **Spec:** [2026-12-17-old-oak-magic-design.md](../specs/2026-12-17-old-oak-magic-design.md) · **Lead:** Antigravity (`SilverPeak`)

## Team slices (non-overlapping file ownership)

### Slice 1 — SilverPeak (Lead, branch `feat/old-oak-magic`)
- **Files:** `public/space/oak-atmosphere.js` (new), `public/space/oak-rooms.js`, `public/space/great-fork.js`, `package.json`, `docs/superpowers/specs/2026-12-17-old-oak-magic-design.md`, `docs/superpowers/plans/2026-12-17-old-oak-magic.md`, `test/oak-atmosphere.test.js` (new)
- **Deliverables:**
  1. `lit()` writes warm lamp fraction into the `fire` vertex channel (`weights[4*i+2]`); `setLight()` uses `pathLightLevel(calendar)` for dusk kindling + deterministic slow lantern breath on `fire` (frozen under reduced motion).
  2. `kit.animated(geometry, colour, name, pivotPlanXYZ, updateFn)` lifecycle (world-space lighting bake, pivot translation, room visibility gating, `fallBack()` conversion, `dispose()` cleanup).
  3. `public/space/oak-atmosphere.js`: Great Fork sunlit dust motes (`02`) and Canopy/High Bridge dusk fireflies (`23`, `24`) built as regular `THREE.Mesh` quad batches with `position`/`light`/`spill` attributes, hidden in `bare` and `fallBack`.
  4. `01` Entrance Hall stained-glass oak-leaf roundel tracery & carved jamb height marks.
  5. Integration wiring in `oak-rooms.js` for `oak-lamps.js`, `oak-fittings.js` (`hallShelves`, `hallChair`, `kitchenCeiling`, `rainChain`), `oak-old-walks.js` (`passageCraft`), `oak-lofts.js` (`loftCeilingStars`), and `oak-decks.js` (`gardenMobile`, `bridgeLanterns`, `crownDetails`), plus passing `bare` and `animated` into `buildHeartwood` / `nicheDetails` / `rootDoor`.
  6. Register all new `.js` files in `package.json` `scripts.check`.

### Slice 2 — AmberFox (Claude worktree, `agent/claude-work`)
- **Files:** `public/space/oak-lamps.js` (new), `public/space/oak-fittings.js`, `public/space/oak-old-walks.js`, `public/space/oak-lofts.js`, `public/space/oak-decks.js`, `test/oak-craft.test.js` (new)
- **Deliverables:**
  1. `public/space/oak-lamps.js`: `roomLamp`, `connectorLintel`, `acornFinial`.
  2. `public/space/oak-fittings.js`: `hallShelves` & `hallChair` (exact `02` footprints), `kitchenCeiling` (03 hanging copper pots & dried herbs), `rainChain` (12 copper rain chain & animated bowl ripples via `kit.animated`).
  3. `public/space/oak-old-walks.js`: animate `longcaseClock` hands & pendulum via `kit.animated`, add `passageCraft` for `09`/`18`/`19` (clearing portraits & `13 cm` limit).
  4. `public/space/oak-lofts.js`: animate `weatherStation` needles & copper feather vane via `kit.animated`, add `loftCeilingStars` for `22`.
  5. `public/space/oak-decks.js`: `gardenMobile` (23), `bridgeLanterns` (24), `crownDetails` (28 compass rose with zero coplanar overlap + wind chimes).
  6. `test/oak-craft.test.js` covering new builders, footprints, clearances, bare mode, animation hooks, and coplanar overlap safety.

### Slice 3 — CobaltBay (Codex worktree, `agent/codex-work`)
- **Files:** `public/space/oak-heartwood.js`, `public/space/oak-details.js`, `test/oak-heartwood-magic.test.js` (new)
- **Deliverables:**
  1. `public/space/oak-heartwood.js`: "Seed of the Sky" suspended brass plumb-line down the central well (`r < 0.45`), upper `29` open brass celestial orrery (animatable via `kit.animated`) & acorn ember lantern, lower `30` depth collars & turned brass acorn plumb-bob poised over the bottom well floor. Strictly clear of `test/oak-heartwood-render.test.js` rays.
  2. `public/space/oak-details.js`: enrich `nicheDetails` (`green` seed drawer, `listening` acoustic horn framing the 6 rings, `knothole` owl feather & acorn token, `keeper` pressed leaf + clasp + side-wall iron key rack) and `rootDoor` (subtle threshold acorn-and-spiral stone inlay respecting `z <= 4.70001`, `13 cm` jamb clearance, and untouched `branchCarving()`).
  3. `test/oak-heartwood-magic.test.js` covering well radius bounds, diagonal & vertical sightlines, niche apertures, `branchCarving()` invariance, bare mode, and zero overlaps.

## Verification & cross-check sequence

1. **Worker self-checks:** Each worker runs `node --check` on touched files and `node --test test/oak*.test.js test/window-view-draw.test.js` in its isolated worktree.
2. **Cross-check & integration:** Lead reviews both worker diffs, cherry-picks / merges both slices cleanly onto `feat/old-oak-magic`, wires everything in `oak-rooms.js` + `package.json`, and asks CobaltBay to cross-check AmberFox's slice and AmberFox to cross-check CobaltBay's + Lead's integration!
3. **Full CI parity:** `bash -n`, `shellcheck`, `npm run check`, `npm test`.
4. **Chromium visual & budget review:** Run `node scripts/check-oak-browser.mjs`, `--fork`, `--hide`, `--crown`, `--heart` against a throwaway `A_VIEW_DB`, visually inspect captured frames across day/dusk/night and key turns, record measured build/draw-call figures in the spec's **As built** section, and sync docs (`CLAUDE.md`, `README.md`).
