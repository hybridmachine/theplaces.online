import type {Placed, Support} from './model.ts';
import type {Meshes, Pigment} from './model.ts';
import {INTERIOR_ART} from '../../../shared/lakeside-interior-art.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {SPACE_ART} from '../../../shared/lakeside-space-art.ts';
import {hash} from '../scene/noise.ts';

// The furniture of the furnished rooms (the blueprint's interior.furniture), drawn from the kit (furniture-kit.js) by one recipe per
// kind and merged into a few meshes by material: wood (the shell's lit `surface` material), cloth (its double-sided `leafed` one) and
// stone (a lit material of its own over the stone brushwork, for the mantel's jug and candlesticks). Two more meshes are not lit by the
// room's weights: the lamps' shades (`shades`, one colour for the mesh, set by setLight from the room's light and that room's lamp)
// and the grounding (a soft dark patch on the floor under each solid piece).
// Where a piece stands comes from its entry: standing pieces at their `at` and `turn`, wall-hung ones on the face of their wall line,
// set-on ones on their parent (on a seat at the parent kind's `seat`, otherwise on its top) or on the fireplace's mantel. A piece
// whose kind has no recipe, whose parent cannot be found, or whose recipe throws, is passed over, and every piece set on it with it,
// with one warning for the whole build naming each and why. Every irregularity comes from a seed of the entry's id.

// Linear tints, lit; the flat light's (built unlit) is each divided by the flat light's irradiance on a floor, as the shell's boards are.
// COLOURS are calibrated for legacy yard brushwork fallback; REAL_COLOURS are calibrated for the neutral/balanced lakeside-interior-v1 textures.
export const COLOURS = {oak: [1.05, .78, .5], darkOak: [.6, .42, .28], walnut: [.26, .17, .11], rugRed: [.86, .46, .36], ochre: [1.05, .84, .5], green: [.52, .62, .5],
  blue: [.54, .6, .7], slate: [.6, .62, .64], linen: [1.2, 1.12, .95], glass: [.82, .9, .98],
  iron: [.24, .23, .24], copper: [1.02, .54, .34], brass: [1.08, .86, .42], china: [1.22, 1.18, 1.08], enamel: [.96, .98, .92]};
export const REAL_COLOURS = {oak: [.76, .60, .42], darkOak: [.44, .31, .21], walnut: [.24, .16, .11], rugRed: [.56, .24, .20], ochre: [.78, .61, .34], green: [.33, .44, .34],
  blue: [.34, .42, .54], slate: [.42, .45, .48], linen: [.88, .85, .79], glass: [.82, .88, .92],
  iron: [.15, .15, .16], copper: [.78, .38, .22], brass: [.82, .64, .28], china: [.96, .94, .90], enamel: [.98, .98, .97]};
// Named surfaces mapped to dedicated realistic material mesh buckets and palette tints.
export const SURFACES: Readonly<Record<string, {mesh: string; colour: Pigment}>> = Object.freeze({
  wood: Object.freeze({mesh: 'wood', colour: 'oak'}),
  cloth: Object.freeze({mesh: 'cloth', colour: 'linen'}),
  rug: Object.freeze({mesh: 'rug', colour: 'rugRed'}),
  stone: Object.freeze({mesh: 'stone', colour: 'slate'}),
  iron: Object.freeze({mesh: 'metal', colour: 'iron'}),
  copper: Object.freeze({mesh: 'metal', colour: 'copper'}),
  brass: Object.freeze({mesh: 'metal', colour: 'brass'}),
  china: Object.freeze({mesh: 'porcelain', colour: 'china'}),
  enamel: Object.freeze({mesh: 'porcelain', colour: 'enamel'}),
  wicker: Object.freeze({mesh: 'wicker', colour: 'ochre'}),
  glass: Object.freeze({mesh: 'glass', colour: 'glass'}),
  pictures: Object.freeze({mesh: 'pictures', colour: 'enamel'}),
  atlas: Object.freeze({mesh: 'atlas', colour: 'enamel'}),
});
export const put = (out: Meshes, surface: string, gs: import('three').BufferGeometry[]) => { const m = SURFACES[surface].mesh; (out[m] ??= []).push(...gs); };
export const DRESSER_COUNTER = .86, DRESSER_SHELVES = [1.24, 1.62];
// Shelf top heights of `bookshelf` (0..4) and reserved shelf slots for instruments set on a bookcase.
export const BOOKSHELF_SHELVES = Object.freeze([.1, .5, .9, 1.3, 1.7]);
export const BOOKSHELF_SLOTS = Object.freeze({
  globe:      Object.freeze({shelf: 4, x: -.65, halfW: .23, y: -.01, turn: -.35}),
  sextant:    Object.freeze({shelf: 3, x:  .52, halfW: .22, y: -.02, turn: -.28}),
  microscope: Object.freeze({shelf: 2, x: -.44, halfW: .20, y: -.02, turn:  .68}),
});
export const RACK_RAILS = [[0, 1.18], [-.08, .96], [.08, .96], [-.14, .72], [.14, .72], [-.17, .48]];
// How many jars/crocks/tins each pantry shelf carries; one edit adjusts the pantry's vertex budget.
export const PANTRY_JARS_PER_SHELF = 6;
// Book density trim (fraction of bay width filled) for library nook bookcases; one edit adjusts the nook's vertex budget.
export const NOOK_BOOK_FILL = .78;
// Folded-linen stack fill (fraction of shelf bay filled) for the linen press and low linen shelf; one edit tunes vertex budget.
export const LINEN_FILL = .82;
export const FLAT = .89;
export const MESHES: Readonly<Record<string, string>> = {
  wood: 'furniture-wood', cloth: 'furniture-cloth', rug: 'furniture-rug',
  porcelain: 'furniture-porcelain', metal: 'furniture-metal', wicker: 'furniture-wicker',
  stone: 'furniture-stone', glass: 'furniture-glass', atlas: 'furniture-atlas', pictures: 'furniture-pictures', shades: 'shades',
};
// The grounding: each solid piece's patch is its turned footprint grown by `reach` metres, drawn in by `inner` at its dark middle, which is
// `dark` black (alpha) and fades to nothing at the rim; `lift` above the floor (or above the rug a piece stands on); the newel and the
// standing lamp's foot take a round patch of radius `disc`.
export const GROUND = {reach: .22, dark: .42, inner: .05, lift: .003, disc: .2};
export const ROUND = ['newel', 'standing-lamp', 'floor-globe', 'observation-stool', 'map-rack'];
// The landing's top newel stands at the edge of the stairwell's void, so a patch of dark round its foot would hang over it.
export const UNGROUNDED = ['landing-newel'];
// A lamp's shade, linear: pale (times the room's light there, without its lamp's own) with the lamp out, and glowing warm with its
// room's lamp lit; between them by that lamp's level. Lit, it stays under 1 even at the shade's brightest band (SHADE_FORM), so its warmth
// shows on the shade itself instead of clipping to a flat cream.
export const SHADE_PALE = [1.12, 1.08, 1.05], SHADE_WARM = [.98, .62, .3];
// The shade's form, painted into its vertex tint (the mesh takes one colour a frame): bands up the cone from its foot (t 0) to its top
// (t 1), each with how much of the colour it keeps: a darker rim at the foot, brightest low where the bulb shines through, fading upward
// to a darker top edge. And across it: the side away from the room's middle keeps `away` of it, so the cone reads round.
export const SHADE_FORM = {bands: [[0, .66], [.06, .92], [.3, 1], [.75, .86], [.93, .76], [1, .56]], away: .78};
export const clamp01 = (x: number) => Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
export const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : 0;
// Surface tile scales in metres.
export const STONE_TILE = SPACE_ART.surfaces.stone.metres * .2;
export const RUG_TILE = INTERIOR_ART.surfaces.rug.metres;
export const WICKER_TILE = INTERIOR_ART.surfaces.wicker.metres;
export const RAIL_RADIUS = .024;
export const RAIL_TILE = INTERIOR_ART.surfaces.wood.metres;
// The window seat's squab cushion's thickness, metres: part of the seat's height, so what is set on the seat sits on it.
export const WINDOW_SQUAB = .07;
export const idSeed = (id: string) => [...String(id)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 100000;
// A piece's size: its entry's, or its kind's.
export const sizeOf = (e: Pick<import('../../../shared/interior-plan.ts').FurnitureEntry, 'kind' | 'size'>) => e.size || KINDS[e.kind].size;
export const halves = (e: Pick<import('../../../shared/interior-plan.ts').FurnitureEntry, 'kind' | 'size'>) => sizeOf(e).map(v => v / 2);
export const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
// The pegs of a run of hooks (a resolved wall-hung entry): their x along it in its frame, one every 28 cm or so; the middle one (the hat's)
// and the others (the coats', in turn).
export const pegsOf = (e: {along: number[]}) => {
  const w = (e.along[1] - e.along[0]) / 2, n = Math.max(2, Math.round(2 * w / .28)), xs = Array.from({length: n}, (_, k) => -w + (k + .5) * 2 * w / n), hat = Math.floor(n / 2);
  return {xs, hat: xs[hat], coats: xs.filter((_, k) => k !== hat)};
};
// The upholstered kinds' builds: colour (times), seat and back cushions, the arms' and back's thickness; and each piece's own build from
// its seed: its arms' and back's rolls a little fuller or leaner and its arms a little higher or lower (the throw reads its sofa's).
export const UPHOLSTERY: Record<string, {colour: Pigment; times: number; seats: number; backs: number; arm: number; back: number}> = {sofa: {colour: 'green', times: 1, seats: 2, backs: 2, arm: .18, back: .2}, armchair: {colour: 'rugRed', times: .75, seats: 1, backs: 1, arm: .15, back: .18}};
export const upholsteryOf = (e: {kind: string; id: string}) => {
  const u = UPHOLSTERY[e.kind], r = (k: number) => hash(k, 11, idSeed(e.id));
  return {...u, armR: u.arm / 2 * (.8 + .4 * r(21)), backR: u.back / 2 * (.85 + .15 * r(22)), armTop: .6 + .06 * (r(23) - .5)};
};

/** Resolve the piece supporting a loose object before using its dimensions. */
export function supportingPiece(entry: Placed) {
  if (!entry.parent || !('id' in entry.parent)) throw new Error('Missing support for ' + entry.id);
  return entry.parent;
}

export function mounted(entry: Support) {
  if (!('along' in entry) || !entry.along || entry.z === undefined) throw new Error('Missing wall position for ' + entry.kind);
  return {...entry, along: entry.along, z: entry.z};
}
