// What a painted colour looks like on the screen: its light, and then the same tone mapping as the renderer's. Checked against
// captures from straight above at seventeen hours and weathers, where both kinds of square were within 4% of this.
import {LAMP, bright, linear, type ChessLight, type Triple} from '../shared/chess-light.ts';
import {BOX_COLOURS} from '../shared/lakeside-chess.ts';
import {lampOnBoard} from '../public/space/chess/lanterns.ts';

// three's ACESFilmicToneMapping at an exposure of 1.
const IN = [[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]], OUT = [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]];
const through = (rows: readonly (readonly number[])[], [r, g, b]: Triple): Triple => { const [x, y, z] = rows.map(row => row[0] * r + row[1] * g + row[2] * b); return [x, y, z]; };
const each = ([r, g, b]: Triple, act: (v: number, i: number) => number): Triple => [act(r, 0), act(g, 1), act(b, 2)];
const toneMapped = (colour: Triple): Triple => each(through(OUT, each(through(IN, each(colour, v => v / .6)), v => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081))), v => Math.min(1, Math.max(0, v)));

// Wood as the material paints it, with as much grain as there is on the whole.
const GRAIN = .12;
// And its varnish, which gives back a little of the daylight or the moonlight as it is.
const SHEEN = .004;
// Seen from straight above, a high sun shines in it as well: three's own GGX, half way between the eye and the light, for wood as rough as this.
// The pieces are round, and only a spot of each catches it.
const ROUGH = .52, glare = (height: number) => { const a = ROUGH ** 4, half = (1 + height) / 2, visible = .5 / (Math.sqrt(a + (1 - a) * height * height) + height); return height * .04 * visible * a / (Math.PI * (half * (a - 1) + 1) ** 2); };
const PAINTS = {
  lightSquare: {colour: linear(BOX_COLOURS.honey), grain: .75, stained: false, flat: true}, darkSquare: {colour: linear(BOX_COLOURS.seaGreen), grain: .75, stained: true, flat: true},
  lightPiece: {colour: linear(0xefc98d), grain: .95, stained: false, flat: false}, darkPiece: {colour: linear(0x3b4384), grain: .85, stained: false, flat: false}
};
/** How bright one of them is on the screen, facing up at [x, z] with nothing between it and the light. */
export function seen(what: keyof typeof PAINTS, light: ChessLight, x = 0, z = 0) {
  const {colour, grain, stained, flat} = PAINTS[what], share = grain * GRAIN, shine = flat ? light.strength * glare(light.keyAt[1]) : 0, lamps = light.lanterns * lampOnBoard(x, z) / Math.PI;
  return bright(toneMapped(each(colour, (v, i) => { const own = v * (stained ? 1 - light.stain : 1); return (own * (1 + .12 * grain) * (1 - share) + own * own * .85 * share) * (light.onBoard[i] + LAMP[i] * lamps) + SHEEN * light.onBoard[i] + shine * light.key[i]; })));
}
