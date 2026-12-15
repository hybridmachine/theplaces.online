# Great Fork curved stair

Slide 4 of The Old Oak shows a polished rail curling into the right edge of the hall. Keep the [entrance composition](2026-12-14-great-fork-arrival-design.md) and let the stair bow towards the east glazing and return to the gallery. Preserve the water behind the tea things and the line of sight to the high fork.

## Geometry and movement

Give A a continuous walking line made from tangent circular arcs with straight approaches. Fan the 17 treads across the curve, keep 18 rises of 18 cm and a 1.4 m clear width. Drive the tread edges, paired stringers, turned posts, sloping rails, gallery edge and glass from the same local coordinates. Keep the inner side open to the hall and support the outer side from the gallery. Use the existing vertex lighting and fallback materials.

Derive walking height and legal surface transitions from progress along the curve. Block shortcuts through either side or the wrong floor. Route taps along the run and finish at the picked height. Preserve pitch and free look, including when backing down. Carry saved positions on the straight flight over to the same progress on the curve. Leave the other flights, exterior tree and phase 2 alone.

## Verification

Check both directions at walking and fast speeds, all tread picks, handrails, headroom, both landings, a 90 cm traveller through the upper and lower routes, a mid-flight reload, and touch from both ends. Compare matched day views with the entrance study and slide 4, inspect the stair from above, and record browser and build costs.

## As built

[Storyboard and matched pair](../../oak-validation/stair-comparison.jpg) · [Views, routes and cost](../../oak-validation/README.md#great-fork-curved-stair)

The two ends of A moved 42 cm towards the table. A 42° bend into the windows, an 84° return and a final 42° bend meet on common tangents, leaving the landings facing the same way. The radius is 1.588 m. The flight bows out 0.816 m, with a 4.656 m walk and 27.4 cm centreline going. The 17 timber treads fan between the stringers. The walk retains the nominal 1.40 m width and 18 rises of 18 cm. The gallery glass follows the outer stringer. The inner handrail faces the hall void. The other seven flights keep their straight runs.

The inverse arc calculation gives the walking height and rail clearance. Taps follow short segments through the same surface checks as keyboard movement. Version 3 saves now mark curved positions on A. Unmarked records on the two earlier straight flights are mapped by their original progress and offset. The phone test caught raised nosings obscuring the descent. The finished trim lies flush with the tread and accepts floor picks.

The 1,006 Node tests and all 70 Old Oak browser checks passed. The ten phone targets were reached within 3.3 cm. Chrome used touch emulation and reduced motion. Physical phones, other browsers and the full space benchmark remain unverified. JavaScript and Bash syntax checks passed. ShellCheck was unavailable.

In five paired runs the median build plus first update rose from 88.7 to 94.7 ms. The maximum was 95.4 ms for the curved flight. The full walkthrough measured 98.7 ms separately. The stair view gained 19,326 triangles and held at 33 direct room draws. The central opening now measures 9.43 × 7.10 m before the curved cut. The east gallery still admits a 90 cm traveller.

The [foliage study](2026-12-14-great-fork-foliage-design.md) uses this version as its baseline.
