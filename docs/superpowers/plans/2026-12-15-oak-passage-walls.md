# Old Oak passage wall fix

1. Reproduce the depth conflict from room 10 at (7.32, −5.72) looking south
   toward the entrance, then inspect the reverse view and the link to 04.
2. Raycast through the overlapping areas in the merged room meshes. Check
   that a single wall surface wins at each sample and the door stays clear.
3. Separate the visible wall finish from the adjacent joinery at construction
   time. Verify the original relief and check matching Chromium views.
4. Run syntax checks, Node tests and the Great Fork browser review using a
   disposable world. Record results and limits in the design.

## Treehouse follow-up

1. Build the exterior and visit all deferred room groups in Node. Measure
   coplanar overlap on the final triangles, including non-axis-aligned faces.
2. Correct exposed joints at their source, then repeat the scan. Add
   regression checks for the reported bookcase and other repeated defects.
3. Compare walking views, run the oak browser checks and local tests, and
   record scope, results and any remaining limits.

## PR review

1. Reproduce the missing caps, exterior faces and skirting gaps with rays.
   Cover rounding boundaries with synthetic triangle pairs.
2. Retain exposed geometry, join skirting beneath windows and compare
   moving doors with the hall. Check the full treehouse for overlap again.
3. Run Node and Chrome validation, then record the final results.
