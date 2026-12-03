# Stair landing railing and stair skirting — plan

Spec: `docs/superpowers/specs/2026-12-02-stair-landing-railing-design.md`

1. `shared/lakeside-interior.js`: add the landing railing's numbers to `STAIR_RAIL` (plinth, post height).
2. `public/space/interior/furniture.js`: refactor the post profile out of `stairRail`; add the top post, corner post, landing
   handrails, balusters and plinth.
3. `public/space/interior/index.js`: drop the four guard boards (and their top, underside and end) from the `stair` mesh; pass
   the stair's wood and tile to the trim for the skirt.
4. `public/space/interior/trim.js`: `stairSkirt(I)` layout and its sheets in `buildTrim`.
5. `shared/sight.js`: raise `stairWellBox` to the railing's height.
6. Tests: update `test/interior-furniture.test.js` (landing's board rail → railing), `test/sight.test.js`,
   `test/interior-trim.test.js`; add skirt and railing tests.
7. Verify: unit suites, Chromium suite against a throwaway `A_VIEW_DB`; walk through.
8. Commit, push, PR; subagent review; address; merge; pull main.
