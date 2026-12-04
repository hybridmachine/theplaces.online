# Stair landing railing and stair skirting — design

## Goal

1. Replace the solid board guard around the stairwell on the landing (floor 1) with a turned-wood railing that matches the
   handrail already on the stair (round rail, turned balusters, turned posts, walnut) and joins it at the top of the flight.
2. Add trim where the flight meets the wall: a raked skirting board along the east wall following the stairs.

## Background

- `STAIR_RAIL` (`shared/lakeside-interior.js`) places the foot newel and a handrail 0.9 m over the treads, `inset` 0.09 m in from the
  flight's open side (a = 9.6), up to d = 5.4 (the top of the flight).
- The landing's open edges of the stairwell (a = 9.6 along d 1.5–5.4, and d = 1.5 along a 9.6–11) were four flat board faces,
  0.04 m thick and 0.9 m high, drawn in the always-visible `stair` mesh (`public/space/interior/index.js`).
- Floor-level baseboards (`public/space/interior/trim.js`) stop at the flight (`cap`s) so nothing covers where the treads meet the
  east wall.

## Design

### Railing (all built by `landingRail` in `public/space/interior/furniture.js`, one piece (`newel-top`, kind `landing-newel`), walnut `furniture-wood`)

- The landing railing runs on the same line as the stair handrail (a = 9.69 along the west edge) and its mirror along the front edge
  (d = 1.59), so the stair handrail and the landing rail meet in one post, centred on both.
- Parts: a **top post** just past the flight's top (d = d1 + 0.05) on the landing floor, a **corner post** where the two runs meet,
  a handrail (same radius as the stair's) along each run at 0.9 m over the landing floor, a turned baluster at the stair's own
  spacing (one a tread-run, so they stand over the stair's balusters), and a **plinth** (0.20 m wide, 0.05 m thick) the posts and
  balusters stand on, bridging from the floor's edge over the stairwell's void to the rail line. The front run ends in the east wall.
- The boards of the old guard are removed from the `stair` mesh.
- The top post is the one new solid (`landing-newel`, 0.12 m square, 1.1 m): rule 3 admits it within 0.2 m of the stairwell's top corner,
  outside the flight's box (as the foot newel is admitted at the foot corner); it takes no grounding patch (it stands at the void's edge).
  Its turning only ever rises (the block, `rail ± .1`, sits so near the top that the neck's lower points are dropped).
- The stairwell's sight box (`stairWellBox`) is raised to the railing's height so that any view of the railing keeps the hall's
  furniture mesh (which carries the railing) in sight from the landing.

### Skirting

- A raked skirt board on the east wall's face along the flight, in the trim's wood and profile (face + 45° top bevel): its lower
  edge on the line through the treads' risers' feet, 0.075 m above the line through the nosings at its top, ending square at the
  foot (the hall's baseboard butts into it) and meeting the landing's baseboard height at the top.
- Laid out by a pure function `stairSkirt(I)` in `trim.js` so it can be tested without three.js.

## Out of scope

- Moving the stair's walkable strip, the stairwell's hole, or any walking rule.
- The west (plastered) side of the flight.

## Validation

- Unit: railing parts exist above the landing floor, stand clear of the walker's eye clearance on floor 1, the rail's line is
  continuous with the stair handrail at the top post, no part is inside the hole's void except the plinth and rail; the old guard
  boards are gone; the skirt lies on the east wall, follows the pitch and stays within the flight's span.
- `npm run check`, interior/furniture/walker/sight/trim tests, Chromium suite `scripts/check-space-browser.mjs`.

## Revision (2026-12-03): two railings side by side

As built in #46 the landing railing ran on the stair handrail's own line (a = 9.69), on a plinth bridging the void, so the stair's
balusters hung under the plinth and its rising rail cut through the landing's balusters near the top. Revised, as a real gallery:

- The **stair railing** stays inside the stairwell: handrail and balusters at a = stair.a[0] + inset, the rail running up the flight into
  the middle of the top newel (`ends` = the top newel's d).
- The **landing safety railing** (`stairRail.gallery`) stands on the landing floor, outside the well: its rail's line `out` (0.025 m) outside
  the open edges (a = 9.575 along the west, d = 1.475 along the front), its balusters on a shoe board (0.045 × 0.04 m) along the floor's edge,
  a corner newel where its two runs meet. No plinth; nothing of it but the newels' turnings stands over the well.
- The **top newel** stands at the head of the flight midway between the two rails' lines (a = 9.6325), its block a little fuller (0.0855 m,
  the `landing-newel` footprint 0.17 m to match) so both rails run into it.
- Upstairs the walker's shut-off round the well grows by the railing's `reach` (0.11 m, the corner newel's block), so it keeps the eye's full
  clearance from every part.
- A **cut string** trims the flight's open (west) side, where the plastered side met the treads with no trim: a dark board 0.02 m proud of
  the side, its top cut to the steps 0.03 m under each tread's top, its lower edge raked 0.18 m under the line through the risers' feet (on
  the floor at the foot, up to the ground ceiling near the top), and each tread's end, 0.03 m thick, sitting on it and overhanging it by
  0.015 m. Laid out by `stairString(I)` in `trim.js` and drawn into the `stair` mesh; the hall's baseboard along that side now starts where
  the string's lower edge meets the floor, running on behind the (prouder) string, so no wallpaper shows between them.
