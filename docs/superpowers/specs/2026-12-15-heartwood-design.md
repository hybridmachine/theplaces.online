# Down to the roots

[Slides 8 and 9](../../storyboards/old-oak-treehouse.pptx) · [Storyboard review](2026-12-14-storyboard-richness-design.md) · [Plan](../plans/2026-12-15-heartwood.md)

The painting leads the eye around a bright rail into progressively darker turns. In the built view the rail looks like bare pipe. Short straight runs of bark interrupt the curve and the close lanterns are hard to see. At the bottom the two lamps balance a square doorway and the carving reads as a separate sign.

Give the well a continuous eased crown, a darker underside, turned spindles and a visible repair. Let the treads catch light at the worn edge. Draw the bark up the shaft in longer folds and break up the lower wall with tapering roots. Put brackets and glowing glass where the room receives its light. Keep the upper daylight, with deeper gaps between lamps lower down.

From the last step the destination is a rounded door set into roughly dressed stone. Wind roots across the shoulders. Use one strong lantern on the visitor’s left, a smaller light on the way back and a pool of light at the threshold. Carry a delicate branching tree directly on the boards, with shadow and worn edges in the cut. Repeat the same tree on the Ancient Hollow panel. The straps belong on the visitor’s right and the hanging ring on the left. Keep all detail on this side of the wall.

Keep the three turns and their 72 pickable steps, four alcoves, two live panes, open well and two-metre turning circle. Do not change navigation, saves, the visitor’s eye or the world. Keep the closed door and its decoration out of the scene until the last turn. Work with existing textures, lighting and room batches. Avoid adding first-entry cost for a visitor in the hall.

## First walk

The first turned posts met the bottom rail but extended into air on the well side. Return their feet into the stringer and lift the flat guards clear of the arch. Keep the top of the rail darker and run the grain along its length. Fit the lantern brackets, stonework, roots and straps within the original 13 cm allowance at the door. Use shaped relief across the wall so the roots can have broad shoulders without taking any floor space.

The first arch view showed two angular, nearly mirrored roots and the upper strap across a branch. Bend the roots independently into the floor and ceiling, move the hinge higher and leave space for the carving. Darken the plaster between stones and let larger flagstones pick up light at the foot of the door. From the middle turn the near rail hid the repair. Move the splice two treads nearer.

## As built

[Matched frames, walk and timings](../../oak-validation/README.md#heartwood-and-root-landing)

The long grain follows the handrail around all three turns. Light picks out turned posts, two brass sleeves on the repair and worn edges on the treads. Lanterns share their positions with the lighting calculation. The last turn opens onto a closed, round-headed door. Its carved tree repeats the Ancient Hollow panel, with dark cuts and a pale edge. Roots thread over 21 shaped stones. The stronger lantern sits on the left and the return light sits on the side wall. Navigation, saves, panes and shared world code stayed unchanged.

The entrance keeps 37 calls. Deferring the lower flights until the visitor leaves 01 cut median build plus first update from 101.5 to 98.6 ms. First hall view rose from 16.6 to 28.8 ms. The well and door each gained five calls. The doorway draw rose from 0.156 to 0.244 ms. The independent full walk took 48.9 ms to build and another 51.8 ms to update, just over the proposed 100 ms combined target.

The two short reviews each passed 37/37 checks, the oak walk 71/71 and the Node suite 1,017/1,017. The movement trace reached all four alcoves both ways. Geometry tests cover 216 tread picks, 288 outer-edge positions and 45 sightlines from the entrance. Shell syntax and `npm run check` passed. ShellCheck was unavailable.

The built stair is tighter than the painting. At the well the nearby rail still fills much of the phone view. The live Green Landing occupies the place of the painted bookshelf. The door roots are shallow relief to preserve the turning circle and the carving suggests depth with layered strokes. This pass used headless Chrome and touch emulation. Other browsers, physical phones and the complete space and cabin benchmarks remain unverified.
