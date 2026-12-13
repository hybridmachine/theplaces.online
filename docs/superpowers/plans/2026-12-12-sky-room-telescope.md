# Sky-room telescope implementation plan

**One telescope block · 12 December 2026**

[Design and sampling results](../specs/2026-12-12-sky-room-telescope-design.md)

Deliver the telescope with **Venus, Mars, Jupiter, Saturn, Uranus and Neptune** in one release.
Use a single list of six planets for sampling, drawing and validation. The design records the layout, star-density and
orbital feasibility studies. See the [as-built notes](../specs/2026-12-12-sky-room-telescope-design.md#as-built) for measured results and coverage limits.

## 1. Prove the sightline and the sky

- [x] In `shared/lakeside-interior.js`, mirror the tripod and stool as proposed. Share the pivot height and tilt between
  `public/space/interior/furniture.js` and the optical calculations so the tube and camera agree. Rebuild obstacles normally.
- [x] Derive the aim from `viewOpenings` and `carryDirection` in `shared/window-views.js`. Constrain the cone against
  both reveal faces. Test the centre, edges and diagonals, including after portrait rotation. Confirm a reachable activation point
  at `upperSpots.skyWindow` and safe handling of an old saved position now occupied by the tripod.
- [x] In `shared/celestial.js`, expose the seeded catalog and existing coordinate transforms needed by the telescope.
  Test that IDs 0–319 match the original sky exactly, and that normal callers keep their existing sample size and shape.
- [x] Implement one pure sampler for all six using [JPL's planetary elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html).
  Compute the Earth–Moon barycentre once per displayed time. Return stable IDs, directions, distances and illumination.
  Document the epoch, supported dates and behaviour beyond Table 1's range. Check against independent reference samples,
  including Venus's phase and the continuity of the slow outer planets across midnight and New Year. Keep calculations local.
- [x] Reproduce the [six sightlines](../specs/2026-12-12-sky-room-telescope-design.md#six-sightlines-to-reproduce) with
  clear-weather fixtures. Assert the entire field clears the opening and each disc fits inside it. Include the off-centre
  Venus dawn case, five night cases, one moon crossing and one empty field. Report long gaps between sightings.
- [x] Review the [NASA candidates and rights criteria](../specs/2026-12-12-sky-room-telescope-design.md#nasa-imagery-and-public-domain-requirement).
  For each proposed image, record the file URL, NASA item ID, frame time if applicable, full credit, public-domain evidence
  and any exceptions in `ARTWORK.md`. Exclude anything unresolved, including third-party imagery with reuse permission alone.

**Review point** — Compare the new room from the doorway and the daybed with the retained day and lamplit frames.
Confirm each of the six can actually be seen through the opening. If necessary, adjust the tripod or review a longer time span.
Keep the planetary orbits, existing skylight and room clearance rules intact.

## 2. Walk up, look and step back

- [x] In `public/space/space-view.js`, check the built telescope, room, floor, distance and idle door passage. Keep aim
  separate from the walker. Cancel tap routes, drag deltas and held keys on entry and exit. A late load must not reopen
  the eyepiece after cancellation, a return home or disposal.
- [x] Connect a native button for both modes, focus return and controls in `public/index.html`, `public/style.css` and `public/app.js`.
  While looking, route drag and arrows to aim and suppress tap-to-walk, its error toast and walking input. Let open dialogs
  handle Escape first. Cover blur, resize, pointer cancellation, tab hiding, repeated entry and Return to arrival.
- [x] Update `public/scene-description.js` and Walking help. Test keyboard-only entry and exit, touch targets, focus visibility
  and the absence of a prompt in a bare room or after a failed furniture recipe.
- [x] Render the live sky with a separate perspective camera and circular mask. Use the existing `SkyDome` sampling,
  renderer and cloud atlas. Replace the room draw while active and restore renderer state on every exit, including failures.
  Keep ordinary frame measurements free of entry, exit and telescope frames.

**Review point** — From the room, choose Night study, look through the glass, aim at a recognizable star pattern, pause,
step back and look again. Confirm the same pattern at the same aim, the same saved pose and no accidental walking.
Repeat in daylight and in a narrow phone viewport. Check for stretched stars, an oval mask or a hidden exit.

## 3. Finish twilight and night views together

- [x] Prepare verified public-domain NASA images offline as small WebPs with shader masking. Record source hashes, crops, masking,
  output sizes and credits. Serve locally and load only on telescope use. Where rights remain uncertain, use original
  procedural artwork. Simulate one failed texture at a time and verify the affected planet stays recognizable.
- [x] Rotate faint stars with the displayed sidereal angle. Draw the six planets behind clouds and the moon. Test Venus's
  sun-facing phase during twilight, Mars's colour, Jupiter's bands, Saturn's ring gaps and the relative appearance of
  Uranus and Neptune. Verify the solar exclusion, lunar occlusion and edge shading. Record any illustrative enlargement.
- [x] Compare two clients at identical displayed time and aim. Test pause, reduced motion, private studies, reconnect,
  failed optional resources and WebGL context loss. Inspect ten open/close cycles for accumulating GPU resources or listeners.
- [x] Append browser checks after 135 in `scripts/check-space-browser.mjs`. Use `?check` fixtures and `waitRender`.
  Assert exactly six distinct expected planet IDs. Save one result per planet with time, aim, offset, image or fallback
  status and capture. Review every planet at desktop and phone sizes. Retain representative room, stars, twilight,
  planet, cloud and daylight frames. Include at least one touch viewport.
  Exercise `full`, `light`, `plain`, `?space=0`, `?interior=0` and the missing-telescope path.

## 4. Verify and close out

- [x] Register every new JS or MJS file in `package.json` under `scripts.check`. Run the focused tests, then local CI parity.

```sh
export A_VIEW_DB="$(mktemp -d)/world.sqlite"
node --test test/celestial.test.js test/sky.test.js test/space*.test.js test/interior*.test.js test/furniture.test.js test/walker.test.js test/sight.test.js test/window-view*.test.js test/tap-walk.test.js test/walk-keys.test.js
(for f in scripts/deploy.sh deploy/*.sh; do bash -n "$f" || exit 1; done)
shellcheck scripts/deploy.sh deploy/*.sh
npm run check
npm test
```

- [x] Start a separate throwaway server with `A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start`.
  In a second terminal, direct both capture sets outside the checkout.

```sh
out="$(mktemp -d)"
SPACE_VALIDATION_DIR="$out/space" INTERIOR_VALIDATION_DIR="$out/interior" ABBA_PAIRS=4 node scripts/check-space-browser.mjs
```

- [x] Check ordinary sky-room build ≤35 ms, ≤8 furniture meshes, ≤8 extra draw calls at u1 over 4d, upper floor ≤120 ms
  and all existing speed comparisons. Require zero added inactive draw calls and zero telescope asset loads at arrival.
  Measure first opening and steady eyepiece cost on the same machine. Target steady cost ≤1.1× the yard on each tier.
- [x] Require six passing sighting checks and six documented artwork decisions in the same release. A planet missing from
  the run fails the block. Stop the server. Review captures before selecting evidence. Sync README, ARTWORK, architecture notes, validation reports
  and the deferred telescope note. Append **As built** to the design with measured results, failures and device coverage.
  Check the diff for stray captures and databases. Before merge, require both Node 24 and Node 26 checks and squash the PR.
