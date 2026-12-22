import {LAKESIDE_INTERIOR, TELESCOPE} from '../../../shared/lakeside-interior.js';
import {BOTTLE_PROFILE, BOTTLE_SCALE, SHIP_MASTS, SHIP_RECIPE, SHIP_STATIONS, SHIP_SCALE, bottleRadiusAt, mastX, squareSail} from '../../../shared/lakeside-ship.js';
import {KINDS, withDependents} from '../../../shared/furniture.js';
import {lightSum} from '../../../shared/interior-light.js';
import {ceilingHeight, roomAt} from '../../../shared/interior.js';
import {SPACE_ART} from '../../../shared/lakeside-space-art.js';
import {PICTURES, FRAME_WIDTH} from '../../../shared/lakeside-pictures.js';
import {INTERIOR_ART} from '../../../shared/lakeside-interior-art.js';
import {mergeGeometries, V} from '../geometry.js';
import {hash} from '../scene/noise.js';
import {createKit, TUCK} from './furniture-kit.js';
import {MANTEL} from './fireplace.js';
import {CLEAR_GLASS} from './light.js';
import {TRIM} from './trim.js';

export {BOTTLE_PROFILE, BOTTLE_SCALE};

// Bounds in the interior frame of a built piece or one of its material ranges.
function furnitureBounds(object, id, material) {
  const ranges = object.userData.pieces.get(id);
  if (!ranges) return null;
  const box = {a: [Infinity, -Infinity], d: [Infinity, -Infinity], z: [Infinity, -Infinity]};
  for (const {mesh, first, count} of ranges) {
    if (material && mesh !== material) continue;
    const p = object.getObjectByName(mesh).geometry.getAttribute('position');
    for (let i = first; i < first + count; i++) for (const [k, v] of [['a', p.getX(i)], ['d', -p.getZ(i)], ['z', p.getY(i)]]) {
      box[k][0] = Math.min(box[k][0], v); box[k][1] = Math.max(box[k][1], v);
    }
  }
  return Number.isFinite(box.a[0]) ? box : null;
}

// Plan bearings use the standing centres and west wall plane. Aim at the actual cloth, globe,
// cropped atlas canvas and printed dials (excluding the hook above them) or the telescope pivot.
export function shipLandmarks(inside) {
  const group = inside.scene.getObjectByName('furniture-sky-room'), landmarks = {};
  if (!group) return landmarks;
  const mid = ([lo, hi]) => (lo + hi) / 2;
  const materials = {telescope: 'metal', daybed: 'cloth', 'sky-floor-globe': 'porcelain',
    'sky-storm-painting': 'atlas', 'sky-west-instruments': 'atlas'};
  for (const [id, material] of Object.entries(materials)) {
    const box = furnitureBounds(group, id, 'furniture-' + material);
    if (!box) continue;
    const entry = LAKESIDE_INTERIOR.furniture.find(e => e.id === id);
    const plan = entry.at ?? [entry.line + LAKESIDE_INTERIOR.wall / 2, mid(entry.along)];
    const floor = LAKESIDE_INTERIOR.rooms.find(r => r.id === entry.room).floor * LAKESIDE_INTERIOR.floorRise;
    const target = id === 'telescope' ? [...plan, floor + TELESCOPE.pivot] : [mid(box.a), mid(box.d), mid(box.z)];
    landmarks[id] = {plan, target};
  }
  return landmarks;
}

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
export const SURFACES = Object.freeze({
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
const put = (out, surface, gs) => { const m = SURFACES[surface].mesh; (out[m] ??= []).push(...gs); };
const DRESSER_COUNTER = .86, DRESSER_SHELVES = [1.24, 1.62];
// Shelf top heights of `bookshelf` (0..4) and reserved shelf slots for instruments set on a bookcase.
export const BOOKSHELF_SHELVES = Object.freeze([.1, .5, .9, 1.3, 1.7]);
export const BOOKSHELF_SLOTS = Object.freeze({
  globe:      Object.freeze({shelf: 4, x: -.65, halfW: .23, y: -.01, turn: -.35}),
  sextant:    Object.freeze({shelf: 3, x:  .52, halfW: .22, y: -.02, turn: -.28}),
  microscope: Object.freeze({shelf: 2, x: -.44, halfW: .20, y: -.02, turn:  .68}),
});
const RACK_RAILS = [[0, 1.18], [-.08, .96], [.08, .96], [-.14, .72], [.14, .72], [-.17, .48]];
// How many jars/crocks/tins each pantry shelf carries; one edit adjusts the pantry's vertex budget.
const PANTRY_JARS_PER_SHELF = 6;
// Book density trim (fraction of bay width filled) for library nook bookcases; one edit adjusts the nook's vertex budget.
const NOOK_BOOK_FILL = .78;
// Folded-linen stack fill (fraction of shelf bay filled) for the linen press and low linen shelf; one edit tunes vertex budget.
const LINEN_FILL = .82;
const FLAT = .89;
const MESHES = {
  wood: 'furniture-wood', cloth: 'furniture-cloth', rug: 'furniture-rug',
  porcelain: 'furniture-porcelain', metal: 'furniture-metal', wicker: 'furniture-wicker',
  stone: 'furniture-stone', glass: 'furniture-glass', atlas: 'furniture-atlas', pictures: 'furniture-pictures', shades: 'shades',
};
// The grounding: each solid piece's patch is its turned footprint grown by `reach` metres, drawn in by `inner` at its dark middle, which is
// `dark` black (alpha) and fades to nothing at the rim; `lift` above the floor (or above the rug a piece stands on); the newel and the
// standing lamp's foot take a round patch of radius `disc`.
export const GROUND = {reach: .22, dark: .42, inner: .05, lift: .003, disc: .2};
const ROUND = ['newel', 'standing-lamp', 'floor-globe', 'observation-stool', 'map-rack'];
// The landing's top newel stands at the edge of the stairwell's void, so a patch of dark round its foot would hang over it.
const UNGROUNDED = ['landing-newel'];
// A lamp's shade, linear: pale (times the room's light there, without its lamp's own) with the lamp out, and glowing warm with its
// room's lamp lit; between them by that lamp's level. Lit, it stays under 1 even at the shade's brightest band (SHADE_FORM), so its warmth
// shows on the shade itself instead of clipping to a flat cream.
export const SHADE_PALE = [1.12, 1.08, 1.05], SHADE_WARM = [.98, .62, .3];
// The shade's form, painted into its vertex tint (the mesh takes one colour a frame): bands up the cone from its foot (t 0) to its top
// (t 1), each with how much of the colour it keeps: a darker rim at the foot, brightest low where the bulb shines through, fading upward
// to a darker top edge. And across it: the side away from the room's middle keeps `away` of it, so the cone reads round.
const SHADE_FORM = {bands: [[0, .66], [.06, .92], [.3, 1], [.75, .86], [.93, .76], [1, .56]], away: .78};
const clamp01 = x => Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
const finite = v => Number.isFinite(v) ? v : 0;
// Surface tile scales in metres.
const STONE_TILE = SPACE_ART.surfaces.stone.metres * .2;
const RUG_TILE = INTERIOR_ART.surfaces.rug.metres;
const WICKER_TILE = INTERIOR_ART.surfaces.wicker.metres;
const RAIL_RADIUS = .024;
const RAIL_TILE = INTERIOR_ART.surfaces.wood.metres;
// The window seat's squab cushion's thickness, metres: part of the seat's height, so what is set on the seat sits on it.
const WINDOW_SQUAB = .07;
const idSeed = id => [...String(id)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 100000;
// A piece's size: its entry's, or its kind's.
const sizeOf = e => e.size || KINDS[e.kind].size;
const halves = e => sizeOf(e).map(v => v / 2);
const smooth = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
// The pegs of a run of hooks (a resolved wall-hung entry): their x along it in its frame, one every 28 cm or so; the middle one (the hat's)
// and the others (the coats', in turn).
const pegsOf = e => {
  const w = (e.along[1] - e.along[0]) / 2, n = Math.max(2, Math.round(2 * w / .28)), xs = Array.from({length: n}, (_, k) => -w + (k + .5) * 2 * w / n), hat = Math.floor(n / 2);
  return {xs, hat: xs[hat], coats: xs.filter((_, k) => k !== hat)};
};
// The upholstered kinds' builds: colour (times), seat and back cushions, the arms' and back's thickness; and each piece's own build from
// its seed: its arms' and back's rolls a little fuller or leaner and its arms a little higher or lower (the throw reads its sofa's).
const UPHOLSTERY = {sofa: {colour: 'green', times: 1, seats: 2, backs: 2, arm: .18, back: .2}, armchair: {colour: 'rugRed', times: .75, seats: 1, backs: 1, arm: .15, back: .18}};
const upholsteryOf = e => {
  const u = UPHOLSTERY[e.kind], r = k => hash(k, 11, idSeed(e.id));
  return {...u, armR: u.arm / 2 * (.8 + .4 * r(21)), backR: u.back / 2 * (.85 + .15 * r(22)), armTop: .6 + .06 * (r(23) - .5)};
};

// ── the recipes: (kit, entry, palette, {interior, treads, plain}) → {wood?: [geometry], cloth?: [geometry], stone?: [geometry], shades?: [geometry]} ──
// `entry` is resolved: `at`, `turn` and `lift` place it (kit.placed), a set-on one also carries its `parent` (resolved), its `index`
// among the pieces of its kind on that parent and their `count`. `palette.<colour>(k = 0, spread = .08, times = 1)` is that colour's
// tint function (times `times`), varied by the piece's seed plus k; `palette.seed` is the piece's seed and `palette.random(k)` a
// fixed number in [0, 1) from it. The last argument is the whole interior, the stair's tread count (for the newel's rail) and a `plain` kit
// (the same, its geometry not weighed by the light's field) for what the shades draw.
const rug = (field, border, band) => (kit, e, pal) => {
  const [hx, hy] = halves(e);
  return {rug: kit.mat(kit.placed(e), [hx, hy], .01, pal[field](0, .06), pal[border](1, .06, .65), {band, seed: pal.seed, tile: RUG_TILE})};
};
// A table: a top board with broken edges, four posts, and on the console a lower shelf.
const table = ({colour, top = .035, leg = .022, inset = .06, shelf = null}) => (kit, e, pal) => {
  const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), wood = pal[colour](0, .07), legs = pal[colour](1, .06, .9);
  const out = kit.box(at, [-hx, hx], [-hy, hy], [h - top, h], wood, {tuck: ['under'], seed: pal.seed});
  for (const x of [-1, 1]) for (const y of [-1, 1]) out.push(...kit.post(at, [x * (hx - inset), y * (hy - inset)], [0, h - top], leg, legs));
  if (shelf) out.push(...kit.board(at, [-hx + inset - leg, hx - inset + leg], [-hy + inset - leg, hy - inset + leg], [shelf, shelf + .025], wood, {tuck: ['under']}));
  return {wood: out};
};

// A sofa or armchair: feet, a frame under the seat, arms that are boxes with a roll along their tops, a back that is a box with a roll
// along its top (both rolls a little different piece by piece), seat cushions on the frame and back cushions leaning on the back.
const upholstered = (kit, e, pal) => {
  const [hx, hy] = halves(e), {height: h, seat} = KINDS[e.kind], at = kit.placed(e), {colour, times, seats, backs, back, armR, backR, armTop} = upholsteryOf(e);
  const cover = pal[colour](0, .07, times), dim = pal[colour](1, .07, times * .85), feet = pal.darkOak(2, .06);
  const inner = hx - 2 * armR, base = seat - .15, wood = [], cloth = [];   // the arms' inner faces; the frame's top, under the seat cushions
  for (const x of [-1, 1]) for (const y of [-1, 1]) wood.push(...kit.post(at, [x * (hx - .06), y * (hy - .06)], [0, .08], .022, feet));
  cloth.push(...kit.box(at, [-inner, inner], [-hy + .02, hy - back], [.08, base], dim, {skip: ['top', 'back'], tuck: ['under'], seed: pal.seed}));
  for (const side of [-1, 1]) {
    const cx = side * (hx - armR);
    cloth.push(...kit.box(at, side < 0 ? [-hx, -inner] : [inner, hx], [-hy + .02, hy], [.08, armTop], cover, {skip: ['top'], tuck: ['under'], broken: 0}),
      ...kit.roll(at, [cx, -hy + .02, armTop], [cx, hy - .005, armTop], armR, cover, {ends: dim}));
  }
  const top = h - backR;
  cloth.push(...kit.box(at, [-inner, inner], [hy - back, hy], [.08, top], cover, {skip: ['top'], tuck: ['under'], broken: 0}),
    ...kit.roll(at, [-hx + armR * .4, hy - back / 2, top], [hx - armR * .4, hy - back / 2, top], backR, cover, {ends: dim}));
  const w = 2 * inner / seats, bw = 2 * inner / backs;
  for (let k = 0; k < seats; k++) cloth.push(...kit.cushion(at, [-inner + k * w + .005, -inner + (k + 1) * w - .005], [-hy + .03, hy - back], [base, seat], cover, {seed: pal.seed * 7 + k, sag: .35, skip: ['under']}));
  for (let k = 0; k < backs; k++) {
    const lean = kit.moved(at, [-inner + (k + .5) * bw, hy - back, seat - .02], {tilt: 1.32 + (pal.random(30 + k) - .5) * .08});
    cloth.push(...kit.cushion(lean, [-bw / 2 + .01, bw / 2 - .01], [0, h - seat - .1], [0, .15], cover, {seed: pal.seed * 7 + 10 + k, bulge: .6, sag: .2, skip: ['under']}));
  }
  return {wood, cloth};
};
// A lamp's shade, an open cone from [radius, z] at its foot to [radius, z] at its top, drawn by the plain kit (its geometry is not weighed:
// the shades' one colour is set a frame), its form painted in by SHADE_FORM: banded up the cone, darker on the side away from `middle`
// (the [a, d] of its room's middle).
const shade = (plain, at, [r0, z0], [r1, z1], colour, middle) => {
  const {bands, away} = SHADE_FORM, [a, d] = at(0, 0, 0), toward = Math.atan2(middle[1] - d, middle[0] - a);
  const side = p => { const facing = Math.cos(Math.atan2(p[1] - d, p[0] - a) - toward); return away + (1 - away) * (.5 + .5 * facing); };
  return plain.turned(at, [0, 0], bands.map(([t]) => [r0 + (r1 - r0) * t, z0 + (z1 - z0) * t]), (p, k) => colour(p).map(c => c * bands[k][1] * side(p)), {segments: 14});
};
const middleOf = (I, id) => { const r = I.rooms.find(x => x.id === id); return [(r.a[0] + r.a[1]) / 2, (r.d[0] + r.d[1]) / 2]; };
// The inside of an open turned piece (profile points from `from` on) darker than its outside.
const lined = (colour, from) => (p, k) => k >= from ? colour(p).map(c => c * TUCK) : colour(p);

// A newel's turned profile [[radius, z], …]: from `base` a foot (`baseR` wide), a shaft, a block over `foot ± .1` where the rail meets it
// (`block` out from its middle), a neck and a cap at `top` (heights are absolute z, so the landing's posts stand on the landing floor).
// A post whose block reaches up into its neck (the landing's, its rail only .2 under its top) drops the neck's points that would fold the
// turning back down: a profile only ever rises.
export const newelProfile = (base, foot, top, block = .078, baseR = .06) => [[0, base], [baseR, base], [baseR, base], [baseR, base + .12], [.048, base + .16], [.045, foot - .16], [block, foot - .1], [block, foot - .1],
  [block, foot + .1], [block, foot + .1], [.05, foot + .13], [.045, top - .12], [.07, top - .08], [.07, top - .045], [.045, top - .015], [0, top]]
  .filter(([, z], k, all) => all.slice(0, k).every(([, below]) => below <= z + 1e-9));
// A baluster from `z0` up into the rail's middle at `top`.
const balusterProfile = (z0, top) => [[0, z0], [.02, z0], [.02, z0], [.02, z0 + .05], [.014, z0 + .08], [.013, top - .06], [.018, top - .035], [0, top]];

// The stair's newel at its foot, a handrail from it up the flight's open side and a baluster on each tread beneath it (kit, the interior,
// the stair's tread count and the wood's tint). The rail's middle runs `height` above the treads' line, `inset` in from the flight's open
// side (a = stair.a[0]), up the whole flight inside the stairwell into the middle of the landing's top newel (landingRail); it is weighed
// in the room the newel stands in.
export function stairRail(kit, I, {treads, colour}) {
  const R = I.stairRail, a0 = I.stair.a[0] + R.inset, [d0, d1] = I.stair.d, rise = I.floorRise, run = (d1 - d0) / treads;
  const along = d => R.height + rise * (d - d0) / (d1 - d0), [na, nd] = R.newel, foot = along(nd), H = R.newelHeight;
  const at = kit.placed({at: [0, 0], room: roomAt(I, 0, R.newel)?.id}), wood = [];
  // the newel: a turned post with a block where the rail meets it, a neck and a cap (swapUv so oak grain runs vertically)
  const tile = RAIL_TILE;
  wood.push(...kit.turned(at, [na, nd], newelProfile(0, foot, H), colour, {segments: 10, tile, swapUv: true}));
  // the rail, from inside the newel's block up the flight into the top newel's
  const end = R.ends;
  wood.push(...kit.roll(at, [a0, nd, foot], [a0, end, along(end)], RAIL_RADIUS, colour, {sides: 6, tile}));
  // a baluster on each tread whose middle is under the rail, from the tread up into the rail's middle
  for (let k = 0; k < treads; k++) {
    const d = d0 + (k + .5) * run, z0 = (k + 1) * rise / treads, top = along(d);
    if (d >= end) break;
    wood.push(...kit.turned(at, [a0, d], balusterProfile(z0, top), colour, {segments: 6, tile, swapUv: true}));
  }
  return {wood};
}

// The landing's safety railing round the stairwell's open edges, standing on the landing floor beside the stair's own railing (which runs
// inside the stairwell): its top newel (the piece's own place, at the head of the flight, midway between the two rails' lines so both run
// into its block, which is a little fuller for it) and a corner newel where its two runs meet, the stair's turned posts; a handrail as the
// stair's at the stair's rail height along the west edge and along the front edge (to the east wall), a baluster as the stair's at the
// stair's spacing on the west (beside the flight's) and as many evenly along the front, on a shoe board along the floor's edge.
// It is weighed in the room the top newel stands in.
export function landingRail(kit, I, e, {treads, colour}) {
  const R = I.stairRail, G = R.gallery, [d0, d1] = I.stair.d, rise = I.floorRise, run = (d1 - d0) / treads, tile = RAIL_TILE;
  const edge = I.stair.a[0], ra = edge - G.out, df = d0 - G.out, wall = I.stair.a[1] - I.wall / 2, [ta, td] = e.at, W = G.shoe.width;
  const rail = rise + R.height, top = rise + R.newelHeight, foot = rise + G.shoe.height;
  const block = Math.max(.078, Math.abs(ta - ra) + RAIL_RADIUS + .004), baseR = Math.max(.06, Math.max(ta - (edge - W), edge - ta) + .004);
  const at = kit.placed({at: [0, 0], room: e.room}), wood = [];
  const post = (x, y, b, r) => kit.turned(at, [x, y], newelProfile(rise, rail, top, b, r), colour, {segments: 10, tile, swapUv: true});
  const baluster = (x, y) => kit.turned(at, [x, y], balusterProfile(foot, rail), colour, {segments: 6, tile, swapUv: true});
  wood.push(...post(ta, td, block, baseR), ...post(ra, df));
  // the shoe boards along the floor's edges: west between the newels' middles (their feet hide the ends), front from the stairwell edge
  // to the east wall's baseboard (so it butts into the baseboard cleanly without overlapping its cap at d = d0)
  wood.push(...kit.board(at, [edge - W, edge], [df, td], [rise, foot], colour, {tile, skip: ['under']}),
    ...kit.board(at, [edge, wall - TRIM.depth], [d0 - W, d0], [rise, foot], colour, {tile, skip: ['under']}));
  // the handrails: the west run from the corner newel into the top newel, the front run from the corner newel into the wall
  wood.push(...kit.roll(at, [ra, df, rail], [ra, td, rail], RAIL_RADIUS, colour, {sides: 6, tile}),
    ...kit.roll(at, [ra, df, rail], [wall, df, rail], RAIL_RADIUS, colour, {sides: 6, tile}));
  // the balusters: one a tread's run on the west, beside the flight's (any that would stand in a newel's block left out), and as many
  // evenly along the front
  for (let k = 0; k < treads; k++) {
    const d = d0 + (k + .5) * run;
    if (d - df > .11 && td - d > .11) wood.push(...baluster(ra, d));
  }
  const n = Math.max(1, Math.round((wall - ra) / run)), gap = (wall - ra) / n;
  for (let j = 0; j < n; j++) if (j > 0 || gap / 2 > .11) wood.push(...baluster(ra + (j + .5) * gap, df));
  return {wood};
}

function picture(kit, e, pal) {
  const {frame, uv} = PICTURES[e.id];
  return framedAtlasPiece(kit, e, pal, uv, {frameW: FRAME_WIDTH, frame, surface: 'pictures'});
}

export const RECIPES = {
  rug: rug('rugRed', 'rugRed', .16),
  runner: rug('slate', 'slate', .09),
  doormat: rug('ochre', 'ochre', .06),
  'low-table': table({colour: 'darkOak', top: .04, leg: .025, inset: .07}),
  'side-table': table({colour: 'oak', leg: .02, inset: .05}),
  console: table({colour: 'darkOak', leg: .022, inset: .05, shelf: .18}),
  // A carcass open at the front with its insides darkened, an upright in the middle, five shelves (the lowest a plinth) and books.
  // Any slotted set-on instruments (globe, microscope, sextant) on this bookcase clear their own pockets out of the book runs.
  bookshelf(kit, e, pal, {interior} = {}) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), wood = pal.oak(0, .07), T = .03;
    const shut = {tuck: ['under', 'back', 'left', 'right']};
    const carcass = [...kit.box(at, [-hx, hx], [-hy, hy], [0, h], wood, {hollow: T, tuck: ['inside', 'back'], seed: pal.seed}),
      ...kit.board(at, [-T / 2, T / 2], [-hy + .01, hy - T], [T, h - T], wood, {tuck: ['left', 'right', 'back']})];
    const shelves = BOOKSHELF_SHELVES, spines = -hy + .025;
    const covers = [pal.rugRed(2, .12, .8), pal.ochre(3, .12, .85), pal.blue(4, .12, .8), pal.green(5, .12, .85), pal.linen(6, .06, .8), pal.darkOak(7, .1, 1.2)];
    const cutouts = (interior?.furniture || [])
      .filter(c => c && c.on === e.id && Object.hasOwn(BOOKSHELF_SLOTS, c.kind))
      .map(c => BOOKSHELF_SLOTS[c.kind]);
    const cloth = [];
    shelves.forEach((z, k) => {
      const holes = cutouts.filter(s => s.shelf === k).map(s => [s.x - s.halfW, s.x + s.halfW]).sort((a, b) => a[0] - b[0]);
      for (const [x0, x1] of [[-hx + T, -T / 2], [T / 2, hx - T]]) {
        carcass.push(...kit.board(at, [x0, x1], [-hy + .008, hy - T], [z - .03, z], wood, shut));
        const room = (shelves[k + 1] ?? h - T) - z - (k + 1 < shelves.length ? .03 : 0);
        const spans = subtractSpans([x0, x1], holes);
        spans.forEach(([xa, xb], si) => {
          if (xb - xa < .08) return;
          cloth.push(...kit.books(at, [xa, xb], spines, z, {height: Math.min(.3, room * .8), seed: pal.seed * 10 + k * 2 + (x0 < 0 ? 0 : 1) + si * 37, colours: covers}));
        });
      }
    });
    return {wood: carcass, cloth};
  },
  // A boxed bench under the casement: a darker plinth set back, the painted body with two fielded panels on its front (stiles and rails
  // standing proud, their undersides in shadow), a seat board overhanging it, and a long squab cushion over the board, sagging where it is
  // sat on. The loose cushions sit on the squab (WINDOW_SQUAB high).
  'window-seat'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height - WINDOW_SQUAB, at = kit.placed(e), paint = pal.linen(0, .06, .78), seat = pal.oak(1, .07);
    const front = -hy + .04, proud = front - .02, frame = {tuck: ['under'], skip: ['back']}, base = .09, top = h - .035, mid = (base + top) / 2;
    const wood = [...kit.box(at, [-hx + .02, hx - .02], [-hy + .08, hy], [0, base], paint, {tuck: ['front', 'left', 'right', 'top'], skip: ['under', 'back'], broken: 0}),
      ...kit.box(at, [-hx + .015, hx - .015], [front, hy], [base, top], paint, {skip: ['under', 'back'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [top, h], seat, {tuck: ['under'], skip: ['back'], seed: pal.seed + 1})];
    // the panels' frame: a rail along the foot and the head, a stile at each end and one between
    for (const [z0, z1] of [[base, base + .06], [top - .06, top]]) wood.push(...kit.board(at, [-hx + .015, hx - .015], [proud, front], [z0, z1], paint, frame));
    for (const x of [-hx + .015, -.035, hx - .085]) wood.push(...kit.board(at, [x, x + .07], [proud, front], [base + .06, top - .06], paint, frame));
    // (the panels themselves, the body's front between them, a shade darker, as a recess holds a little shadow)
    wood.push(...[[-hx + .085, -.035], [.035, hx - .085]].flatMap(([x0, x1]) => kit.board(at, [x0, x1], [front - .002, front], [base + .06, top - .06], pal.linen(2, .05, .56), {skip: ['back', 'under', 'top', 'left', 'right']})));
    const squab = kit.cushion(at, [-hx + .03, hx - .03], [-hy + .015, hy - .02], [h, h + WINDOW_SQUAB], pal.ochre(3, .06, .82), {seed: pal.seed + 2, bulge: .7, sag: .6, skip: ['under']});
    return {wood, cloth: squab};
  },
  // A seat board, two ends and an open shelf beneath; its back, under the coats, darkened.
  'boot-bench'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), wood = pal.darkOak(0, .08), T = .04;
    return {wood: [...kit.box(at, [-hx, hx], [-hy, hy], [h - T, h], wood, {tuck: ['under', 'back'], seed: pal.seed}),
      ...kit.board(at, [-hx + .02, -hx + .02 + T], [-hy + .02, hy - .02], [0, h - T], wood, {tuck: ['back', 'right']}),
      ...kit.board(at, [hx - .02 - T, hx - .02], [-hy + .02, hy - .02], [0, h - T], wood, {tuck: ['back', 'left']}),
      ...kit.board(at, [-hx + .02 + T, hx - .02 - T], [-hy + .04, hy - .04], [.1, .125], wood, {tuck: ['under', 'back']})]};
  },
  // A board on the wall and a peg every 28 cm or so, each a short post standing out of the board.
  hooks(kit, e, pal) {
    const at = kit.placed(e), w = (e.along[1] - e.along[0]) / 2, h = KINDS[e.kind].height / 2, z = e.z, wood = pal.oak(0, .07), pegs = pal.darkOak(1, .06);
    const out = kit.box(at, [-w, w], [-.025, 0], [z - h, z + h], wood, {skip: ['back'], seed: pal.seed});
    for (const x of pegsOf(e).xs) {
      const peg = (u, v, s) => at(x + u, -.025 - s, z + v);   // the peg's z runs out of the board
      out.push(...kit.post(peg, [0, 0], [0, .07], .012, pegs));
    }
    return {wood: out};
  },
  picture,
  'picture-large': picture,
  mirror(kit, e, pal) {
    const parts = kit.framed(e, pal.oak(0, .06), {panel: [pal.glass(1, .02), pal.glass(2, .02, .94)], frame: .06});
    return {wood: parts.slice(0, -2), porcelain: parts.slice(-2)};
  },
  // Lying on its parent's top, a little askew; on a desk stacked by index, on a side table tucked clear of any lamp.
  book(kit, e, pal) {
    if (e.parent?.kind === 'desk' || e.parent?.kind === 'small-desk') {
      const small = e.parent.kind === 'small-desk';
      const i = e.index || 0, pos = small ? (i === 0 ? [.34, .06, 0] : [.33, .07, .032]) : (i === 0 ? [.42, .08, 0] : [.41, .09, .032]), turn = i === 0 ? .22 : -.15;
      const at = kit.moved(kit.placed(e), pos, {turn}), out = {};
      put(out, 'cloth', kit.box(at, [-.085, .085], [-.115, .115], [0, .03], pal.surface('cloth', i, .08, i === 0 ? .58 : .74), {skip: ['under'], seed: pal.seed}));
      return out;
    }
    if (e.parent?.kind === 'side-table') {
      const at = kit.moved(kit.placed(e), [.08, -.10, 0], {turn: .18}), out = {};
      put(out, 'cloth', kit.box(at, [-.07, .07], [-.095, .095], [0, .028], pal.surface('cloth', 0, .08, .62), {skip: ['under'], seed: pal.seed}));
      return out;
    }
    const at = kit.moved(kit.placed(e), [-.18, .04, 0], {turn: .35});
    return {cloth: kit.box(at, [-.08, .08], [-.115, .115], [0, .03], pal.blue(0, .1, .9), {skip: ['under'], seed: pal.seed})};
  },
  // A cup: on the living room's low table a short post with a handle; on the dresser or desk a spun china cup.
  cup(kit, e, pal) {
    if (e.parent?.kind === 'dresser' || e.parent?.kind === 'desk' || e.parent?.kind === 'side-table') {
      const pk = e.parent.kind, i = e.index || 0;
      const offset = pk === 'desk' ? [.18, -.14, 0]
        : pk === 'side-table' ? [.11, -.10, 0]
        : [i === 0 ? -.30 : .24, -.05 + (pal.random(1) - .5) * .03, DRESSER_COUNTER - KINDS.dresser.height];
      const at = kit.moved(kit.placed(e), offset, {turn: pk === 'dresser' ? .5 + i * 1.4 : .6}), out = {};
      const glaze = pal.surface('china', 0, .05, .96);
      put(out, 'china', [
        ...kit.turned(at, [0, 0], [[0, 0], [.032, 0], [.032, 0], [.038, .02], [.04, .08], [.035, .082], [.032, .076], [.028, .012], [0, .012]], lined(glaze, 6), {segments: 8, tile: STONE_TILE}),
        ...kit.board(at, [.036, .056], [-.007, .007], [.022, .064], glaze, {skip: ['left']}),
      ]);
      return out;
    }
    const at = kit.moved(kit.placed(e), [.22, -.08, 0], {turn: .8}), china = pal.surface('china', 0, .02, .98);
    return {porcelain: [...kit.post(at, [0, 0], [0, .085], .035, china, {tuck: ['top']}), ...kit.board(at, [.035, .055], [-.008, .008], [.025, .065], china, {skip: ['left']})]};
  },
  // A mantel clock: a dark wood case with a crisp white porcelain dial.
  clock(kit, e, pal) {
    const at = kit.placed(e), h = KINDS[e.kind].height;
    return {
      wood: kit.box(at, [-.13, .13], [-.05, .05], [0, h], pal.darkOak(0, .05), {skip: ['under'], seed: pal.seed}),
      porcelain: kit.board(at, [-.08, .08], [-.056, -.05], [h * .25, h * .9], pal.surface('enamel', 1, .015), {skip: ['back']}),
    };
  },
  sofa: upholstered,
  armchair: upholstered,
  // A turned stem on a weighted foot, a fitting at its top and the shade over it.
  'standing-lamp'(kit, e, pal, {plain, interior}) {
    const at = kit.placed(e), h = KINDS[e.kind].height, wood = pal.darkOak(0, .06), top = h - .25;
    return {wood: kit.turned(at, [0, 0], [[0, 0], [.13, 0], [.13, 0], [.135, .015], [.12, .035], [.05, .05], [.03, .08], [.02, .12], [.016, .14], [.016, top - .05],
      [.024, top - .04], [.024, top - .01], [.012, top], [0, top]], wood, {segments: 10, swapUv: true}),
      shades: shade(plain, at, [.165, h - .33], [.11, h - .02], pal.shade(1), middleOf(interior, e.room))};
  },
  // A rounded glazed ceramic pot base on its table (or desk's window-side corner), a short stem and the shade.
  'table-lamp'(kit, e, pal, {plain, interior}) {
    const offset = e.parent?.kind === 'desk' ? [-.76, .16, 0] : [-.04, .05, 0];
    const at = kit.moved(kit.placed(e), offset), h = KINDS[e.kind].height, pot = pal.blue(0, .04, .95);
    return {porcelain: kit.turned(at, [0, 0], [[0, 0], [.055, 0], [.055, 0], [.072, .03], [.078, .08], [.06, .14], [.026, .17], [.014, .19], [.014, .26], [0, .26]], pot, {segments: 10}),
      shades: shade(plain, at, [.14, .22], [.09, h - .02], pal.shade(1), middleOf(interior, e.room))};
  },
  // A woven wicker basket, open, its inside darker, and four logs across it, their cut ends paler than their bark.
  'log-basket'(kit, e, pal) {
    const at = kit.placed(e), weave = pal.surface('wicker', 0, .06, .88), bark = pal.darkOak(1, .08), cut = pal.oak(2, .06, .95), j = k => (pal.random(k) - .5) * .02;
    const wicker = kit.turned(at, [0, 0], [[0, 0], [.17, 0], [.17, 0], [.2, .04], [.215, .27], [.222, .3], [.205, .305], [.2, .29], [.18, .05], [0, .05]], lined(weave, 7), {tile: WICKER_TILE});
    const wood = [];
    for (const [k, [from, to, r]] of [[[-.19, -.06, .12], [.19, -.04, .15], .055], [[-.18, .07, .13], [.17, .08, .12], .05], [[-.17, -.01, .26], [.19, .03, .28], .06],
      [[-.12, .1, .3], [.16, -.08, .35], .045]].entries())
      wood.push(...kit.roll(at, from.map((v, i) => v + j(k * 6 + i)), to.map((v, i) => v + j(k * 6 + 3 + i)), r, bark, {sides: 6, ends: cut}));
    return {wicker, wood};
  },
  // A cast-iron stand with a weighted foot, crossbar, and three irons (poker, tongs, shovel) hanging from it, brass-handled.
  'fire-irons'(kit, e, pal) {
    const at = kit.placed(e), h = KINDS[e.kind].height, iron = pal.surface('iron', 0, .04), brass = pal.surface('brass', 1, .05, .95);
    const out = [...kit.box(at, [-.08, .08], [-.08, .08], [0, .025], iron, {skip: ['under'], seed: pal.seed}), ...kit.post(at, [0, .055], [.025, h - .04], .01, iron),
      ...kit.board(at, [-.075, .075], [.045, .065], [h - .08, h - .065], iron)];
    [-.055, 0, .055].forEach((x, k) => out.push(...kit.post(at, [x, .03], [.05 + .02 * k, h - .1], .006, iron),
      ...kit.box(at, [x - .012, x + .012], [.018, .042], [h - .1, h - .02], brass, {skip: ['under'], broken: .003})));
    out.push(...kit.board(at, [.02, .09], [.015, .035], [.03, .11], iron));   // the shovel's blade
    return {metal: out};
  },
  // A painted metal tin stand, open, its inside darker, with a wooden walking stick and a furled fabric umbrella in it.
  'umbrella-stand'(kit, e, pal) {
    const at = kit.placed(e), tin = pal.green(0, .05, .85);
    return {
      metal: kit.turned(at, [0, 0], [[0, 0], [.12, 0], [.12, 0], [.125, .02], [.13, .48], [.138, .5], [.125, .505], [.12, .49], [.115, .03], [0, .03]], lined(tin, 7), {segments: 10}),
      wood: kit.roll(at, [-.03, .02, .04], [-.07, .05, .58], .012, pal.darkOak(1, .06), {sides: 6}),
      cloth: kit.roll(at, [.03, -.02, .04], [.05, -.06, .575], .026, pal.rugRed(2, .07, .75), {sides: 7, ends: pal.darkOak(3, .06)}),
    };
  },
  // A jug: on the mantel toward its front-wall end, narrowed to fit the shelf's exposed depth; on a basin, a smaller washing jug
  // on the back corner ledge; on any other piece (e.g. sideboard), standing full width on its top through pal.surface.
  jug(kit, e, pal) {
    if (e.parent?.kind === 'basin') {
      const at = kit.moved(kit.placed(e), [-.20, .14, 0], {turn: .5}), out = {}, glaze = pal.surface('china', 0, .03, .98);
      put(out, 'china', [
        ...kit.turned(at, [0, 0], [[0, 0], [.036, 0], [.036, 0], [.045, .025], [.05, .07], [.044, .115], [.034, .145], [.040, .165], [.034, .165], [.028, .145], [0, .145]],
          lined(glaze, 8), {segments: 8, tile: STONE_TILE}),
        ...kit.roll(at, [.042, 0, .135], [.068, 0, .11], .007, glaze, {sides: 5, tile: STONE_TILE}),
        ...kit.roll(at, [.068, 0, .11], [.046, 0, .05], .007, glaze, {sides: 5, tile: STONE_TILE}),
      ]);
      return out;
    }
    if (e.parent?.kind !== 'mantel') {
      const offset = e.parent?.kind === 'chest-of-drawers' ? [-.26, .04, 0] : [-.45, .02, 0];
      const at = kit.moved(kit.placed(e), offset, {turn: .35}), out = {}, glaze = pal.surface('china', 0, .03, .98);
      put(out, 'china', [
        ...kit.turned(at, [0, 0], [[0, 0], [.05, 0], [.05, 0], [.062, .03], [.07, .09], [.064, .15], [.048, .2], [.046, .225], [.054, .25], [.046, .25], [.04, .23], [0, .23]],
          lined(glaze, 9), {segments: 10, tile: STONE_TILE}),
        ...kit.roll(at, [.06, 0, .2], [.1, 0, .17], .01, glaze, {sides: 5, tile: STONE_TILE}),
        ...kit.roll(at, [.1, 0, .17], [.066, 0, .07], .01, glaze, {sides: 5, tile: STONE_TILE}),
      ]);
      return out;
    }
    const at = kit.moved(kit.placed(e), [-.8, 0, 0]), glaze = pal.blue(0, .04, 1.05);   // (glazed blue porcelain, contrasts against hearthstone)
    const belly = .07, s = Math.min(1, ((e.parent?.deep ?? 2 * belly) / 2 - .002) / belly), r = ([x, z]) => [x * s, z];
    return {porcelain: [...kit.turned(at, [0, 0], [[0, 0], [.05, 0], [.05, 0], [.062, .03], [belly, .09], [.064, .15], [.048, .2], [.046, .225], [.054, .25], [.046, .25], [.04, .23], [0, .23]].map(r),
      lined(glaze, 9), {segments: 10, tile: STONE_TILE}),
      ...kit.roll(at, [.06 * s, 0, .2], [.1 * s, 0, .17], .01, glaze, {sides: 5, tile: STONE_TILE}), ...kit.roll(at, [.1 * s, 0, .17], [.066 * s, 0, .07], .01, glaze, {sides: 5, tile: STONE_TILE})]};
  },
  // A candlestick with its candle: on the mantel either side of the clock; on a table either side of the centre bowl.
  candlestick(kit, e, pal) {
    if (e.parent?.kind !== 'mantel') {
      const at = kit.moved(kit.placed(e), [((e.index || 0) - ((e.count || 1) - 1) / 2) * .68, 0, 0]), out = {};
      const brass = pal.surface('brass', 0, .05, .92), wax = pal.surface('china', 1, .02, .98);
      put(out, 'brass', kit.turned(at, [0, 0], [[0, 0], [.045, 0], [.045, 0], [.045, .012], [.03, .02], [.014, .04], [.012, .15], [.026, .16], [.026, .17], [0, .17]], brass, {segments: 8}));
      put(out, 'china', kit.turned(at, [0, 0], [[0, .17], [.01, .17], [.01, .25], [0, .25]], wax, {segments: 8, tile: STONE_TILE}));
      return out;
    }
    const at = kit.moved(kit.placed(e), [((e.index || 0) - ((e.count || 1) - 1) / 2) * .9, 0, 0]), out = {};
    const brass = pal.surface('brass', 0, .05, .92), wax = pal.surface('china', 1, .02, .98);
    put(out, 'brass', kit.turned(at, [0, 0], [[0, 0], [.045, 0], [.045, 0], [.045, .012], [.03, .02], [.014, .04], [.012, .15], [.026, .16], [.026, .17], [0, .17]], brass, {segments: 8}));
    put(out, 'china', kit.turned(at, [0, 0], [[0, .17], [.01, .17], [.01, .25], [0, .25]], wax, {segments: 8, tile: STONE_TILE}));
    return out;
  },
  // A coat hung on its peg: a sheet from the collar out over the shoulders, in at the waist and out to the hem, standing off the wall more
  // in the middle (less down its opening), folded toward the hem; each coat on its peg (the hat has the middle one), the second standing
  // farther out where it overlaps the first.
  coat(kit, e, pal) {
    const hooks = e.parent, i = e.index || 0, pegs = pegsOf(hooks).coats, x0 = pegs[i % pegs.length], at = kit.placed(e), top = hooks.z + .03, long = KINDS.coat.height - .05;
    const stand = [.03, .13, .03][i % 3], [colour, times] = [['green', .65], ['darkOak', 1.3], ['blue', .7]][i % 3];
    const pointOf = (s, t) => {
      const wide = .14 + .32 * smooth(t / .12) - .05 * Math.sin(Math.PI * Math.min(1, t / .85)) + .08 * smooth((t - .5) / .5), body = .35 + .65 * smooth(t / .3);
      const opening = 1 - .35 * smooth((t - .1) / .1) * Math.exp(-(((s - .5) / .07) ** 2));
      return [x0 + (.5 - s) * wide, -(.02 + (stand + .08 * Math.sin(Math.PI * s) * opening) * body), top - long * t];
    };
    return {cloth: kit.drape(at, pointOf, .5, long, pal[colour](0, .08, times), {seed: pal.seed, folds: .04})};
  },
  // A felt hat hung crown up on the middle peg (the peg under its brim, inside the crown), tipped toward the room.
  hat(kit, e, pal) {
    const hooks = e.parent, at = kit.moved(kit.placed(e), [pegsOf(hooks).hat, -.17, hooks.z + .02], {tilt: .45});
    return {cloth: kit.turned(at, [0, 0], [[.085, 0], [.16, 0], [.165, .008], [.16, .014], [.09, .016], [.088, .02], [.085, .08], [.078, .11], [.06, .12], [0, .125]],
      pal.darkOak(0, .08, .9), {segments: 10})};
  },
  // A throw over the sofa's (or chair's) arm at its +x end, toward the front: from the seat up the arm's inside, over its roll and down its
  // outside, resting on the roll and folding where it hangs.
  throw(kit, e, pal) {
    const parent = e.parent;
    if (parent?.kind === 'daybed') {
      const [hx, hy] = halves(parent), at = kit.placed(e), out = {};
      const x0 = hx - .56, x1 = hx - .14, topY = hy - .12, frontY = -hy + .01, hang = .26, across = topY - frontY, total = across + hang;
      const path = l => l < across ? [topY - l, .022] : [frontY, .022 - (l - across)];
      const pt = (s, t) => { const [y, z] = path(t * total); return [x0 + (x1 - x0) * s, y, z]; };
      const free = (s, t) => { const l = t * total; return l <= across ? 0 : (l - across) / hang; };
      put(out, 'cloth', kit.drape(at, pt, x1 - x0, total, pal.surface('cloth', 0, .09, .62), {seed: pal.seed, free, folds: .035, cell: .09}));
      return out;
    }
    if (!UPHOLSTERY[parent?.kind]) throw new Error('a throw goes over a sofa\'s or chair\'s arm');
    const [hx, hy] = halves(parent), seat = KINDS[parent.kind].seat, {armR, armTop} = upholsteryOf(parent), at = kit.moved(kit.placed(e), [0, 0, -seat]);
    const off = .012, R = armR + off, cx = hx - armR, inside = armTop - seat - .04, over = Math.PI * R, hang = .32, length = inside + over + hang, [y0, y1] = [-hy + .08, .06];
    const path = l => l < inside ? [hx - 2 * armR - off, seat + .04 + l] : l < inside + over ? [cx + R * Math.cos(Math.PI - (l - inside) / R), armTop + R * Math.sin(Math.PI - (l - inside) / R)]
      : [hx + off, armTop - (l - inside - over)];
    const pointOf = (s, t) => { const [x, z] = path(t * length); return [x, y1 - (y1 - y0) * s, z]; };
    const free = (s, t) => { const l = t * length; return l < inside ? .5 * (1 - l / inside) : l < inside + over ? 0 : (l - inside - over) / hang; };
    return {cloth: kit.drape(at, pointOf, y1 - y0, length, pal.ochre(0, .1, .78), {seed: pal.seed, free, folds: .05, cell: .07})};
  },
  // A pair of boots on the bench's lower shelf, toes out: a foot and a shaft each.
  boots(kit, e, pal) {
    const at = kit.placed(e), bench = KINDS[e.parent.kind], shelf = .125 - (bench.seat ?? bench.height), leather = pal.darkOak(0, .08, .75), out = [];
    for (const [k, x] of [.06, .19].entries()) {
      const skew = kit.moved(at, [x, 0, shelf], {turn: (pal.random(k) - .5) * .2});
      out.push(...kit.box(skew, [-.05, .05], [-.13, .12], [0, .08], leather, {skip: ['under'], seed: pal.seed + k}),
        ...kit.box(skew, [-.045, .045], [.02, .12], [.08, .26], leather, {skip: ['under'], tuck: ['back'], seed: pal.seed + k + 2}));
    }
    return {wood: out};
  },
  newel: (kit, e, pal, {interior, treads}) => stairRail(kit, interior, {treads, colour: pal.walnut(0, .05)}),
  'landing-newel': (kit, e, pal, {interior, treads}) => landingRail(kit, interior, e, {treads, colour: pal.walnut(0, .05)}),
  // A cushion on its parent: lying flat on a window seat (or anything else), standing up against the back on a sofa or chair.
  cushion(kit, e, pal) {
    const kind = e.parent?.kind, n = e.count || 1, i = e.index || 0, at = kit.placed(e), jitter = k => (pal.random(k) - .5);
    const colours = {sofa: ['ochre', 'rugRed', 'linen'], armchair: ['blue', 'ochre'], 'window-seat': ['blue', 'green'], daybed: ['blue', 'ochre']}[kind] ?? ['linen'];
    const colour = pal[colours[(i + pal.seed) % colours.length]](0, .1, .9);
    if (kind === 'daybed') {
      const hy = halves(e.parent)[1], x = (i - (n - 1) / 2) * .72 - .12 + jitter(1) * .06;
      const pose = kit.moved(at, [x, hy - .26, 0], {turn: jitter(2) * .18, tilt: .95 + jitter(3) * .12});
      return {cloth: kit.cushion(pose, [-.22, .22], [0, .38], [0, .14], colour, {seed: pal.seed, bulge: .8, sag: .4, taper: .6, cuts: 3})};
    }
    if (kind === 'sofa' || kind === 'armchair') {
      // (leaning on the back cushions' fronts, which stand about 0.1 m in front of the middle)
      const spread = kind === 'sofa' ? .58 : 0, x = (i - (n - 1) / 2) * spread + jitter(1) * .06, back = -.03;
      const upright = kit.moved(at, [x, back, 0], {turn: jitter(2) * .2, tilt: 1.15 + jitter(3) * .15});
      return {cloth: kit.cushion(upright, [-.22, .22], [0, .42], [0, .15], colour, {seed: pal.seed})};
    }
    // on the window seat: plump and square, askew; the first propped against the wall (the seat's +y side), the rest lying on the squab
    if (kind === 'window-seat') {
      const hy = halves(e.parent)[1], x = (i - (n - 1) / 2) * .7 + jitter(1) * .06;
      const pose = i % 2 ? kit.moved(at, [x, jitter(2) * .05 - .16, 0], {turn: .3 + jitter(3) * .3, tilt: .1}) : kit.moved(at, [x, hy - .3, 0], {turn: jitter(3) * .2, tilt: .5});
      return {cloth: kit.cushion(pose, [-.18, .18], [0, .32], [0, .14], colour, {seed: pal.seed, bulge: .8, sag: .4, taper: .6, cuts: 4})};
    }
    const x = (i - (n - 1) / 2) * .62 + jitter(1) * .05, flat = kit.moved(at, [x, jitter(2) * .04, 0], {turn: jitter(3) * .25});
    return {cloth: kit.cushion(flat, [-.26, .26], [-.19, .19], [0, .12], colour, {seed: pal.seed})};
  },
  // ── kitchen pieces: every tint through pal.surface, returned under SURFACES[name].mesh ──
  // A sink unit: cupboard below, timber deck round a sunk enamel basin, and a copper tap arching over it.
  'sink-unit'(kit, e, pal) {
    const [hx, hy] = halves(e), top = .82, at = kit.placed(e), out = {};
    const body = pal.surface('wood', 0, .07, .76), deck = pal.surface('wood', 1, .07, .96), plinth = pal.surface('wood', 2, .05, .55);
    const basin = pal.surface('enamel', 3, .04, .96), inside = pal.surface('enamel', 4, .04, .78);
    const tap = pal.surface('copper', 5, .05, .82), knob = pal.surface('iron', 6, .04);
    const bx = .28, by = .18, floor = top - .16;
    put(out, 'wood', [
      ...kit.box(at, [-hx + .02, hx - .02], [-hy + .06, hy], [0, .09], plinth, {tuck: ['front', 'left', 'right'], skip: ['under', 'back', 'top'], broken: 0}),
      ...kit.box(at, [-hx + .01, hx - .01], [-hy + .02, hy], [.09, top - .04], body, {skip: ['under', 'back', 'top'], seed: pal.seed}),
      ...kit.board(at, [-hx, -bx], [-hy, hy], [top - .04, top], deck, {tuck: ['under'], skip: ['back']}),
      ...kit.board(at, [bx, hx], [-hy, hy], [top - .04, top], deck, {tuck: ['under'], skip: ['back']}),
      ...kit.board(at, [-bx, bx], [-hy, -by], [top - .04, top], deck, {tuck: ['under']}),
      ...kit.board(at, [-bx, bx], [by, hy], [top - .04, top], deck, {tuck: ['under'], skip: ['back']}),
    ]);
    // two cabinet doors with small iron knobs
    for (const [x0, x1, kx] of [[-hx + .07, -.03, -.1], [.03, hx - .07, .1]]) {
      put(out, 'wood', kit.board(at, [x0, x1], [-hy + .005, -hy + .02], [.14, top - .1], pal.surface('wood', 7, .06, .84), {skip: ['back']}));
      put(out, 'iron', kit.board(at, [kx - .015, kx + .015], [-hy - .005, -hy + .005], [top - .2, top - .17], knob, {skip: ['back']}));
    }
    // sunk enamel basin
    put(out, 'enamel', [
      ...kit.board(at, [-bx, bx], [-by, by], [floor, floor + .015], basin, {skip: ['under', 'left', 'right', 'front', 'back']}),
      ...kit.board(at, [-bx, -bx + .015], [-by, by], [floor, top], inside, {skip: ['left', 'under']}),
      ...kit.board(at, [bx - .015, bx], [-by, by], [floor, top], inside, {skip: ['right', 'under']}),
      ...kit.board(at, [-bx, bx], [-by, -by + .015], [floor, top], inside, {skip: ['front', 'under']}),
      ...kit.board(at, [-bx, bx], [by - .015, by], [floor, top], inside, {skip: ['back', 'under']}),
    ]);
    // sculpted tap at the back of the basin, staying within KINDS['sink-unit'].height (0.90)
    put(out, 'copper', [
      ...kit.roll(at, [0, .22, top], [0, .22, .89], .012, tap, {sides: 6}),
      ...kit.roll(at, [0, .22, .885], [0, .1, .895], .01, tap, {sides: 6}),
      ...kit.roll(at, [0, .1, .895], [0, .09, .86], .009, tap, {sides: 6}),
      ...kit.roll(at, [-.045, .22, .855], [.045, .22, .855], .006, tap, {sides: 5}),
    ]);
    return out;
  },
  // A cast-iron range: dark iron body, two oven doors, hotplates, front towel rail and a flue pipe rising to the ceiling.
  range(kit, e, pal, {interior}) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const iron = pal.surface('iron', 0, .05), hob = pal.surface('iron', 1, .05, 1.15), door = pal.surface('iron', 2, .04, 1.32);
    const rail = pal.surface('copper', 3, .05, .85), flue = pal.surface('iron', 4, .04, .92);
    put(out, 'iron', [
      ...kit.box(at, [-hx, hx], [-hy + .055, hy], [.08, h - .03], iron, {tuck: ['under'], skip: ['back'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy + .04, hy], [h - .03, h - .01], hob, {tuck: ['under'], skip: ['back'], broken: .006}),
      // two flat hotplate lids
      ...kit.board(at, [-.37, -.07], [-.12, .16], [h - .01, h], door, {skip: ['under']}),
      ...kit.board(at, [.07, .37], [-.12, .16], [h - .01, h], door, {skip: ['under']}),
      // two oven doors on the front
      ...kit.board(at, [-hx + .06, -.03], [-hy + .04, -hy + .055], [.16, h - .18], door, {skip: ['back']}),
      ...kit.board(at, [.03, hx - .06], [-hy + .04, -hy + .055], [.16, h - .18], door, {skip: ['back']}),
      // rail brackets
      ...kit.board(at, [-hx + .07, -hx + .095], [-hy + .02, -hy + .055], [h - .105, h - .075], iron, {skip: ['back']}),
      ...kit.board(at, [hx - .095, hx - .07], [-hy + .02, -hy + .055], [h - .105, h - .075], iron, {skip: ['back']}),
      // flue pipe rising from the back of the range straight to the ground ceiling
      ...kit.roll(at, [0, hy - .1, h - .015], [0, hy - .1, interior.groundCeiling], .07, flue, {sides: 8}),
    ]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) put(out, 'iron', kit.post(at, [x * (hx - .07), y * (hy - .08)], [0, .08], .035, iron));
    // front towel rail and door handles
    put(out, 'copper', [
      ...kit.roll(at, [-hx + .05, -hy + .02, h - .09], [hx - .05, -hy + .02, h - .09], .011, rail, {sides: 6}),
      ...kit.board(at, [-.3, -.14], [-hy + .025, -hy + .04], [.55, .57], rail, {skip: ['back']}),
      ...kit.board(at, [.14, .3], [-hy + .025, -hy + .04], [.55, .57], rail, {skip: ['back']}),
    ]);
    return out;
  },
  // A kitchen worktop: cupboard below with three doors and an overhanging timber top whose underside is tucked.
  worktop(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const body = pal.surface('wood', 0, .07, .76), top = pal.surface('wood', 1, .07, 1.0), plinth = pal.surface('wood', 2, .05, .55);
    const door = pal.surface('wood', 3, .06, .84), knob = pal.surface('iron', 4, .04);
    put(out, 'wood', [
      ...kit.box(at, [-hx + .02, hx - .02], [-hy + .06, hy], [0, .09], plinth, {tuck: ['front', 'left', 'right'], skip: ['under', 'back', 'top'], broken: 0}),
      ...kit.box(at, [-hx + .01, hx - .01], [-hy + .04, hy], [.09, h - .04], body, {skip: ['under', 'back', 'top'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .04, h], top, {tuck: ['under'], skip: ['back'], seed: pal.seed + 1}),
    ]);
    const w = (2 * hx - .16) / 3;
    for (let k = 0; k < 3; k++) {
      const x0 = -hx + .05 + k * (w + .03), x1 = x0 + w;
      put(out, 'wood', kit.board(at, [x0, x1], [-hy + .025, -hy + .04], [.14, h - .1], door, {skip: ['back']}));
      put(out, 'iron', kit.board(at, [x1 - .07, x1 - .045], [-hy + .015, -hy + .025], [h - .22, h - .195], knob, {skip: ['back']}));
    }
    return out;
  },
  // A Welsh dresser: closed cupboard below, shallower open shelves above with tucked insides.
  dresser(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {}, T = .03;
    const wood = pal.surface('wood', 0, .07, .96), body = pal.surface('wood', 1, .07, .82), plinth = pal.surface('wood', 2, .05, .55);
    const knob = pal.surface('iron', 3, .04), shut = {tuck: ['under', 'back', 'left', 'right']};
    put(out, 'wood', [
      ...kit.box(at, [-hx + .02, hx - .02], [-hy + .05, hy], [0, .08], plinth, {tuck: ['front', 'left', 'right'], skip: ['under', 'back', 'top'], broken: 0}),
      ...kit.box(at, [-hx + .01, hx - .01], [-hy + .02, hy], [.08, DRESSER_COUNTER - .035], body, {skip: ['under', 'back', 'top'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [DRESSER_COUNTER - .035, DRESSER_COUNTER], wood, {tuck: ['under'], skip: ['back'], seed: pal.seed + 1}),
      // upper open hutch: full width so outer sides sit at ±hx, inner sides tucked at ±(hx - T)
      ...kit.box(at, [-hx, hx], [-hy + .14, hy], [DRESSER_COUNTER, h], wood, {hollow: T, tuck: ['inside', 'back'], seed: pal.seed + 2}),
    ]);
    for (const [x0, x1, kx] of [[-hx + .06, -.03, -.09], [.03, hx - .06, .09]]) {
      put(out, 'wood', kit.board(at, [x0, x1], [-hy + .005, -hy + .02], [.13, DRESSER_COUNTER - .09], pal.surface('wood', 4, .06, .88), {skip: ['back']}));
      put(out, 'iron', kit.board(at, [kx - .015, kx + .015], [-hy - .005, -hy + .005], [DRESSER_COUNTER - .19, DRESSER_COUNTER - .16], knob, {skip: ['back']}));
    }
    for (const z of DRESSER_SHELVES) put(out, 'wood', kit.board(at, [-hx + T, hx - T], [-hy + .15, hy - T], [z - .025, z], wood, shut));
    return out;
  },
  // A farmhouse kitchen table: thick plank top with tucked underside, apron, four stout legs and low stretchers.
  'kitchen-table'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const top = pal.surface('wood', 0, .07, .98), base = pal.surface('wood', 1, .06, .82);
    const ix = hx - .07, iy = hy - .07;
    put(out, 'wood', [
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .04, h], top, {tuck: ['under'], seed: pal.seed}),
      ...kit.board(at, [-ix, ix], [-iy, -iy + .03], [h - .11, h - .04], base, {tuck: ['under']}),
      ...kit.board(at, [-ix, ix], [iy - .03, iy], [h - .11, h - .04], base, {tuck: ['under']}),
      ...kit.board(at, [-ix, -ix + .03], [-iy + .03, iy - .03], [h - .11, h - .04], base, {tuck: ['under']}),
      ...kit.board(at, [ix - .03, ix], [-iy + .03, iy - .03], [h - .11, h - .04], base, {tuck: ['under']}),
      ...kit.board(at, [-ix, ix], [-.02, .02], [.14, .175], base, {tuck: ['under']}),
      ...kit.board(at, [-ix, -ix + .035], [-iy, iy], [.14, .175], base, {tuck: ['under']}),
      ...kit.board(at, [ix - .035, ix], [-iy, iy], [.14, .175], base, {tuck: ['under']}),
    ]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) put(out, 'wood', kit.post(at, [x * ix, y * iy], [0, h - .04], .03, base));
    return out;
  },
  // A wooden spindle-back chair: four turned legs, a seat board with tucked underside, two stiles, three spindles and a crest rail.
  // Faces local −y, so the back stands at +y.
  chair(kit, e, pal) {
    const [hx, hy] = halves(e), {height: h, seat} = KINDS[e.kind], at = kit.placed(e), out = {};
    const wood = pal.surface('wood', 0, .07, .88), dark = pal.surface('wood', 1, .06, .76);
    put(out, 'wood', [
      ...kit.box(at, [-hx + .02, hx - .02], [-hy + .02, hy - .02], [seat - .03, seat], wood, {tuck: ['under'], seed: pal.seed}),
      ...kit.box(at, [-hx + .035, hx - .035], [hy - .048, hy - .008], [h - .075, h], dark, {tuck: ['under'], broken: .005, seed: pal.seed + 1}),
    ]);
    for (const sx of [-1, 1]) for (const sy of [-1, 1])
      put(out, 'wood', kit.roll(at, [sx * (hx - .04), sy * (hy - .04), 0], [sx * (hx - .065), sy * (hy - .065), seat - .025], .017, dark, {sides: 6}));
    for (const sx of [-1, 1])
      put(out, 'wood', kit.roll(at, [sx * (hx - .055), hy - .045, seat - .01], [sx * (hx - .055), hy - .022, h - .03], .015, dark, {sides: 6}));
    for (const x of [-.085, 0, .085])
      put(out, 'wood', kit.roll(at, [x, hy - .045, seat], [x, hy - .026, h - .05], .008, wood, {sides: 5}));
    return out;
  },
  // A wrought-iron pan rail on the back wall: flat iron bar on two brackets.
  'pan-rail'(kit, e, pal) {
    const at = kit.placed(e), w = (e.along[1] - e.along[0]) / 2, z = e.z, out = {}, iron = pal.surface('iron', 0, .05);
    put(out, 'iron', [
      ...kit.board(at, [-w, w], [-.06, -.042], [z - .014, z + .014], iron, {tuck: ['under']}),
      ...kit.board(at, [-w + .05, -w + .09], [-.06, 0], [z - .024, z + .024], iron, {skip: ['back']}),
      ...kit.board(at, [w - .09, w - .05], [-.06, 0], [z - .024, z + .024], iron, {skip: ['back']}),
    ]);
    return out;
  },
  // A pan hanging from the pan rail: iron handle down from the bar, spun copper or iron body facing into the kitchen.
  pan(kit, e, pal) {
    const rail = e.parent, w = (rail.along[1] - rail.along[0]) / 2, i = e.index || 0, n = e.count || 1;
    const x = -w + .22 + i * (2 * w - .44) / Math.max(1, n - 1) + (pal.random(1) - .5) * .04;
    const r = [.12, .095, .11, .085, .105][i % 5], depth = [.055, .048, .05, .045, .052][i % 5], stem = [.15, .13, .16, .12, .14][i % 5];
    const surf = i % 2 === 0 ? 'copper' : 'iron', at = kit.placed(e), out = {};
    const body = pal.surface(surf, 0, .07, surf === 'copper' ? .95 : 1.05), iron = pal.surface('iron', 1, .04);
    put(out, 'iron', kit.roll(at, [x, -.05, rail.z - .005], [x, -.068, rail.z - stem], .009, iron, {sides: 5}));
    const face = kit.moved(at, [x, -.068, rail.z - stem - r], {tilt: Math.PI / 2});
    const prof = [[0, 0], [r * .85, 0], [r * .85, 0], [r, depth * .3], [r, depth], [r * .9, depth], [r * .85, .01], [0, .01]];
    put(out, surf, kit.turned(face, [0, 0], prof, lined(body, 5), {segments: 10}));
    return out;
  },
  // A copper kettle standing on the range's left hotplate, with spout and arched iron handle.
  kettle(kit, e, pal) {
    const at = kit.moved(kit.placed(e), [-.22, -.02, 0], {turn: .4}), out = {};
    const copper = pal.surface('copper', 0, .07, .96), iron = pal.surface('iron', 1, .05);
    put(out, 'copper', [
      ...kit.turned(at, [0, 0], [[0, 0], [.09, 0], [.09, 0], [.105, .04], [.10, .10], [.06, .145], [.05, .155], [0, .16]], copper, {segments: 10}),
      ...kit.roll(at, [.08, 0, .06], [.15, 0, .145], .014, copper, {sides: 6}),
    ]);
    put(out, 'iron', [
      ...kit.roll(at, [-.075, 0, .12], [-.045, 0, .205], .008, iron, {sides: 5}),
      ...kit.roll(at, [-.045, 0, .205], [.045, 0, .205], .008, iron, {sides: 5}),
      ...kit.roll(at, [.045, 0, .205], [.075, 0, .12], .008, iron, {sides: 5}),
      ...kit.turned(at, [0, 0], [[0, .16], [.016, .16], [.018, .178], [0, .182]], iron, {segments: 6}),
    ]);
    return out;
  },
  // A folded cloth: on the range draped over its front rail; on a drying rack hung at varied heights along its rails.
  cloth(kit, e, pal) {
    if (e.parent?.kind === 'drying-rack') {
      const i = e.index || 0, H = KINDS['drying-rack'].height, at = kit.placed(e), out = {};
      const slots = [
        {rail: RACK_RAILS[0], cx: -.25, hw: .13, drop: .36, times: .94},
        {rail: RACK_RAILS[1], cx: .22, hw: .14, drop: .33, times: .78},
        {rail: RACK_RAILS[3], cx: -.02, hw: .12, drop: .28, times: .86},
      ];
      const slot = slots[i % slots.length], [ry, zAbs] = slot.rail, rz = zAbs - H, R = .015;
      const back = slot.drop * .75, over = Math.PI * R, front = slot.drop, total = back + over + front;
      const path = l => l < back ? [ry + R, rz - back + l]
        : l < back + over ? [ry + R * Math.cos((l - back) / R), rz + R * Math.sin((l - back) / R)]
          : [ry - R, rz - (l - back - over)];
      const pt = (s, t) => { const [y, z] = path(t * total); return [slot.cx + slot.hw - 2 * slot.hw * s, y, z]; };
      const free = (s, t) => { const l = t * total; return l < back ? .5 * (1 - l / back) : l < back + over ? 0 : (l - back - over) / front; };
      put(out, 'cloth', kit.drape(at, pt, 2 * slot.hw, total, pal.surface('cloth', i, .08, slot.times), {seed: pal.seed, free, folds: .016, cell: .08}));
      return out;
    }
    const hy = halves(e.parent)[1], at = kit.placed(e), out = {};
    const railY = -hy + .02, railZ = -.09, R = .017, back = .14, over = Math.PI * R, front = .26, total = back + over + front;
    const path = l => l < back ? [railY + R, railZ - back + l]
      : l < back + over ? [railY + R * Math.cos((l - back) / R), railZ + R * Math.sin((l - back) / R)]
      : [railY - R, railZ - (l - back - over)];
    const pointOf = (s, t) => { const [y, z] = path(t * total); return [.34 - .24 * s, y, z]; };
    const free = (s, t) => { const l = t * total; return l < back ? .5 * (1 - l / back) : l < back + over ? 0 : (l - back - over) / front; };
    put(out, 'cloth', kit.drape(at, pointOf, .24, total, pal.surface('cloth', 0, .08, .9), {seed: pal.seed, free, folds: .015, cell: .06}));
    return out;
  },
  // A ceramic storage jar (kit, not sculpted) with a wood lid, grouped along the back of the worktop.
  jar(kit, e, pal) {
    const i = e.index || 0, xs = [-.54, -.36, -.2], hs = [.13, .175, .15], rs = [.055, .062, .052];
    const at = kit.moved(kit.placed(e), [xs[i % 3], .14 + (pal.random(1) - .5) * .04, 0], {turn: (pal.random(2) - .5) * .5}), out = {};
    const surf = i % 2 === 0 ? 'china' : 'enamel', r = rs[i % 3], h = hs[i % 3];
    put(out, surf, [
      ...kit.box(at, [-r, r], [-r, r], [0, h - .035], pal.surface(surf, 0, .05, .94), {skip: ['under'], seed: pal.seed, broken: .012}),
      ...kit.box(at, [-r * .75, r * .75], [-r * .75, r * .75], [h - .035, h - .015], pal.surface(surf, 1, .04, .88), {skip: ['under'], broken: .006}),
    ]);
    put(out, 'wood', kit.box(at, [-r * .8, r * .8], [-r * .8, r * .8], [h - .015, h], pal.surface('wood', 2, .06, .82), {skip: ['under'], broken: .005}));
    return out;
  },
  // A timber breadboard with a short handle on the worktop.
  breadboard(kit, e, pal) {
    const at = kit.moved(kit.placed(e), [.28, -.03, 0], {turn: .09}), out = {}, wood = pal.surface('wood', 0, .07, 1.04);
    put(out, 'wood', [
      ...kit.box(at, [-.18, .18], [-.12, .12], [0, .024], wood, {skip: ['under'], seed: pal.seed, broken: .006}),
      ...kit.board(at, [.18, .26], [-.035, .035], [.002, .022], wood, {skip: ['under', 'left']}),
    ]);
    return out;
  },
  // A round farmhouse cob loaf on the kitchen table.
  loaf(kit, e, pal) {
    const at = kit.moved(kit.placed(e), [-.26, -.05, 0], {turn: .25}), out = {};
    const crust = pal.surface('wood', 0, .1, 1.06), base = pal.surface('wood', 1, .06, .72);
    put(out, 'wood', kit.turned(at, [0, 0], [[0, 0], [.095, 0], [.108, .02], [.112, .045], [.098, .075], [.062, .092], [0, .098]],
      (p, k) => (k < 2 ? base : crust)(p), {segments: 10}));
    return out;
  },
  // A spun china bowl, centred on the dining table or set to one side on the kitchen table.
  bowl(kit, e, pal) {
    const onKitchen = e.parent?.kind === 'kitchen-table';
    const at = kit.moved(kit.placed(e), onKitchen ? [.25, .05, 0] : [0, 0, 0]), out = {};
    const glaze = pal.surface('china', 0, .05, .94);
    put(out, 'china', kit.turned(at, [0, 0], [[0, 0], [.06, 0], [.06, 0], [.105, .03], [.13, .075], [.135, .095], [.125, .098], [.118, .075], [.085, .022], [0, .02]],
      lined(glaze, 6), {segments: 10, tile: STONE_TILE}));
    return out;
  },
  // Plates: leaning on the dresser's open shelves (two pairs) and a flat stack on the dresser or sideboard.
  plates(kit, e, pal) {
    const out = {}, glaze = pal.surface('china', 0, .05, .98);
    const dish = (at, r = .11, h = .022) => kit.turned(at, [0, 0], [[0, 0], [r * .62, 0], [r * .62, 0], [r, h], [r * .92, h + .003], [r * .58, .008], [0, .008]],
      lined(glaze, 4), {segments: 10, tile: STONE_TILE});
    if (e.parent?.kind === 'dresser') {
      const i = e.index || 0, hy = halves(e.parent)[1], base = kit.placed(e), H = KINDS.dresser.height;
      if (i < 2) {
        const shelf = i === 0 ? DRESSER_SHELVES[1] : DRESSER_SHELVES[0];
        const xs = i === 0 ? [-.28, .22] : [-.02, .30];
        for (const x of xs) {
          const leaning = kit.moved(base, [x, hy - .085, shelf - H + .112], {tilt: 1.38});
          put(out, 'china', dish(leaning, .105, .02));
        }
      } else {
        for (let k = 0; k < 4; k++) put(out, 'china', dish(kit.moved(base, [-.34, .04, DRESSER_SHELVES[0] - H + k * .022]), .105, .022));
      }
      return out;
    }
    const base = kit.placed(e);
    for (let k = 0; k < 5; k++) put(out, 'china', dish(kit.moved(base, [.42, 0, k * .022]), .115, .022));
    return out;
  },
  // ── dining room pieces: every tint through pal.surface, returned under SURFACES[name].mesh ──
  // A dining table for six: darker oak top with tucked underside, apron and four square legs.
  'dining-table'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const top = pal.surface('wood', 0, .06, .72), base = pal.surface('wood', 1, .06, .6);
    const ix = hx - .08, iy = hy - .08;
    put(out, 'wood', [
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .04, h], top, {tuck: ['under'], seed: pal.seed}),
      ...kit.board(at, [-ix, ix], [-iy, -iy + .03], [h - .11, h - .04], base, {tuck: ['under']}),
      ...kit.board(at, [-ix, ix], [iy - .03, iy], [h - .11, h - .04], base, {tuck: ['under']}),
      ...kit.board(at, [-ix, -ix + .03], [-iy + .03, iy - .03], [h - .11, h - .04], base, {tuck: ['under']}),
      ...kit.board(at, [ix - .03, ix], [-iy + .03, iy - .03], [h - .11, h - .04], base, {tuck: ['under']}),
    ]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) put(out, 'wood', kit.post(at, [x * ix, y * iy], [0, h - .04], .028, base));
    return out;
  },
  // A dining sideboard: plinth, three upper drawers, three lower cupboard doors with iron pulls, overhanging top with tucked underside.
  sideboard(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const body = pal.surface('wood', 0, .06, .66), top = pal.surface('wood', 1, .06, .76), plinth = pal.surface('wood', 2, .05, .48);
    const panel = pal.surface('wood', 3, .06, .72), pull = pal.surface('iron', 4, .04);
    put(out, 'wood', [
      ...kit.box(at, [-hx + .02, hx - .02], [-hy + .05, hy], [0, .09], plinth, {tuck: ['front', 'left', 'right'], skip: ['under', 'back', 'top'], broken: 0}),
      ...kit.box(at, [-hx + .01, hx - .01], [-hy + .02, hy], [.09, h - .035], body, {skip: ['under', 'back', 'top'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .035, h], top, {tuck: ['under'], skip: ['back'], seed: pal.seed + 1}),
    ]);
    const w = (2 * hx - .16) / 3;
    for (let k = 0; k < 3; k++) {
      const x0 = -hx + .05 + k * (w + .03), x1 = x0 + w, mid = (x0 + x1) / 2;
      put(out, 'wood', [
        ...kit.board(at, [x0, x1], [-hy + .005, -hy + .02], [h - .19, h - .06], panel, {skip: ['back']}),
        ...kit.board(at, [x0, x1], [-hy + .005, -hy + .02], [.13, h - .22], panel, {skip: ['back']}),
      ]);
      put(out, 'iron', [
        ...kit.board(at, [mid - .03, mid + .03], [-hy - .005, -hy + .005], [h - .135, h - .115], pull, {skip: ['back']}),
        ...kit.board(at, [mid - .015, mid + .015], [-hy - .005, -hy + .005], [h - .32, h - .295], pull, {skip: ['back']}),
      ]);
    }
    return out;
  },
  // ── study, passage and master bedroom pieces: every tint through pal.surface, returned under SURFACES[name].mesh ──
  // A pedestal desk: overhanging top with broken edge and tucked underside, two pedestals with framed drawers on the kneehole side,
  // plain back toward the window, tucked kneehole, and sculpted iron knobs.
  desk(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    // Stained like the flat jigsaw table (jigsaw/table-draw.js), which takes this one's place when someone leans over it.
    const topWood = pal.surface('wood', 0, .07, .42), body = pal.surface('wood', 1, .06, .37);
    const plinth = pal.surface('wood', 2, .05, .29), front = pal.surface('wood', 3, .06, .40), knob = pal.surface('iron', 4, .04);
    const pw = .40, kx = hx - .02 - pw, fy = -hy + .04, by = hy - .02;
    const knobAt = (x, z) => kit.roll(at, [x, fy - .014, z], [x, fy - .032, z], .011, knob, {sides: 6});
    put(out, 'wood', [
      // overhanging desktop
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .04, h], topWood, {tuck: ['under'], seed: pal.seed}),
      // centre kneehole drawer under the top, and plain modesty back panel toward the window
      ...kit.box(at, [-kx, kx], [fy, by - .025], [h - .13, h - .04], body, {tuck: ['under'], skip: ['top', 'left', 'right'], broken: 0}),
      ...kit.board(at, [-kx + .03, kx - .03], [fy - .014, fy], [h - .12, h - .05], front, {skip: ['back']}),
      ...kit.board(at, [-kx, kx], [by - .025, by], [.14, h - .04], body, {tuck: ['front', 'under'], skip: ['top', 'left', 'right']}),
    ]);
    put(out, 'iron', knobAt(0, h - .085));
    for (const [side, x0, x1, inner] of [[-1, -hx + .02, -kx, 'right'], [1, kx, hx - .02, 'left']]) {
      const mid = (x0 + x1) / 2;
      put(out, 'wood', [
        ...kit.box(at, [x0 + .015, x1 - .015], [fy + .025, by], [0, .07], plinth, {tuck: ['front', 'left', 'right'], skip: ['under', 'top'], broken: 0}),
        ...kit.box(at, [x0, x1], [fy, by], [.07, h - .04], body, {tuck: [inner], skip: ['under', 'top'], seed: pal.seed + (side < 0 ? 1 : 2)}),
      ]);
      for (let k = 0; k < 3; k++) {
        const z0 = .09 + k * .20, z1 = z0 + .175;
        put(out, 'wood', kit.board(at, [x0 + .03, x1 - .03], [fy - .014, fy], [z0, z1], front, {skip: ['back']}));
        put(out, 'iron', knobAt(mid, (z0 + z1) / 2));
      }
    }
    return out;
  },
  // A tall wardrobe: plinth, carcass, cornice with broken edge, two framed doors and sculpted iron knobs.
  wardrobe(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const body = pal.surface('wood', 0, .06, .70), cornice = pal.surface('wood', 1, .06, .78);
    const plinth = pal.surface('wood', 2, .05, .48), stile = pal.surface('wood', 3, .06, .76), panel = pal.surface('wood', 4, .05, .58);
    const knob = pal.surface('iron', 5, .04);
    const fy = -hy + .04;
    put(out, 'wood', [
      ...kit.box(at, [-hx + .035, hx - .035], [fy + .02, hy], [0, .09], plinth, {tuck: ['front', 'left', 'right'], skip: ['under', 'back', 'top'], broken: 0}),
      ...kit.box(at, [-hx + .02, hx - .02], [fy, hy], [.09, h - .065], body, {skip: ['under', 'back', 'top'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .065, h], cornice, {tuck: ['under'], skip: ['back'], seed: pal.seed + 1}),
    ]);
    // two framed doors on the front face, each with an upper and lower recessed panel
    for (const [x0, x1, kx] of [[-hx + .045, -.01, -.06], [.01, hx - .045, .06]]) {
      const z0 = .12, z1 = h - .09, zm = .82, sw = .055;
      put(out, 'wood', [
        ...kit.board(at, [x0, x1], [fy - .018, fy], [z0, z0 + sw], stile, {skip: ['back']}),
        ...kit.board(at, [x0, x1], [fy - .018, fy], [zm - sw / 2, zm + sw / 2], stile, {skip: ['back']}),
        ...kit.board(at, [x0, x1], [fy - .018, fy], [z1 - sw, z1], stile, {skip: ['back']}),
        ...kit.board(at, [x0, x0 + sw], [fy - .018, fy], [z0 + sw, z1 - sw], stile, {skip: ['back']}),
        ...kit.board(at, [x1 - sw, x1], [fy - .018, fy], [z0 + sw, z1 - sw], stile, {skip: ['back']}),
        ...kit.board(at, [x0 + sw, x1 - sw], [fy - .008, fy], [z0 + sw, zm - sw / 2], panel, {skip: ['back', 'left', 'right', 'top', 'under']}),
        ...kit.board(at, [x0 + sw, x1 - sw], [fy - .008, fy], [zm + sw / 2, z1 - sw], panel, {skip: ['back', 'left', 'right', 'top', 'under']}),
      ]);
      put(out, 'iron', kit.roll(at, [kx, fy - .018, 1.05], [kx, fy - .036, 1.05], .012, knob, {sides: 6}));
    }
    return out;
  },
  // A double bed: kit frame, headboard and lower footboard, sculpted turned corner posts, mattress top at `seat`,
  // dark tucked underside, and sculpted draped bedclothes falling along the sides and foot.
  'double-bed'(kit, e, pal) {
    const [hx, hy] = halves(e), {height: h, seat} = KINDS[e.kind], at = kit.placed(e), out = {};
    const wood = pal.surface('wood', 0, .06, .66), trim = pal.surface('wood', 1, .06, .76), panel = pal.surface('wood', 2, .05, .56);
    const linen = pal.surface('cloth', 3, .06, .98), sheet = pal.surface('cloth', 4, .06, .92);
    const footH = .74, postProfile = top => [
      [0, 0], [.032, 0], [.032, 0], [.032, .05], [.022, .09], [.034, .18], [.036, .20],
      [.036, top - .10], [.024, top - .07], [.040, top - .035], [.030, top - .01], [0, top],
    ];
    for (const sx of [-1, 1]) {
      put(out, 'wood', [
        ...kit.turned(at, [sx * (hx - .04), hy - .04], postProfile(h), wood, {segments: 8, swapUv: true}),
        ...kit.turned(at, [sx * (hx - .04), -hy + .04], postProfile(footH), wood, {segments: 8, swapUv: true}),
      ]);
    }
    put(out, 'wood', [
      // side rails, foot rail and dark tucked under-mattress base (18 cm floor clearance)
      ...kit.board(at, [-hx + .03, -hx + .065], [-hy + .07, hy - .07], [.18, .35], wood, {tuck: ['under', 'right']}),
      ...kit.board(at, [hx - .065, hx - .03], [-hy + .07, hy - .07], [.18, .35], wood, {tuck: ['under', 'left']}),
      ...kit.board(at, [-hx + .07, hx - .07], [-hy + .025, -hy + .06], [.18, .35], wood, {tuck: ['under', 'back']}),
      ...kit.board(at, [-hx + .065, hx - .065], [-hy + .06, hy - .06], [.24, .28], wood, {tuck: ['under'], skip: ['top']}),
      // headboard (at +y) with top cap rail and framed panel
      ...kit.box(at, [-hx + .07, hx - .07], [hy - .06, hy - .025], [.34, h - .06], panel, {skip: ['under'], seed: pal.seed}),
      ...kit.box(at, [-hx + .07, hx - .07], [hy - .068, hy - .02], [h - .06, h - .015], trim, {tuck: ['under'], seed: pal.seed + 1}),
      // lower footboard (at -y) with top cap rail
      ...kit.box(at, [-hx + .07, hx - .07], [-hy + .025, -hy + .055], [.35, footH - .10], panel, {skip: ['under'], seed: pal.seed + 2}),
      ...kit.box(at, [-hx + .07, hx - .07], [-hy + .02, -hy + .062], [footH - .10, footH - .055], trim, {tuck: ['under'], seed: pal.seed + 3}),
    ]);
    // mattress and top linen up to `seat`, plus turned-down top cuff near the head
    put(out, 'cloth', [
      ...kit.box(at, [-hx + .055, hx - .055], [-hy + .065, hy - .065], [.28, seat], linen, {skip: ['under'], seed: pal.seed + 4}),
      ...kit.box(at, [-hx + .05, hx - .05], [.26, .48], [seat - .005, seat + .012], sheet, {skip: ['under'], broken: .006, seed: pal.seed + 5}),
    ]);
    // sculpted draped bedclothes falling over both sides (keeping the lower 24 cm open under the bed) and inside the footboard
    const sideY0 = -hy + .10, sideY1 = hy - .14, drop = seat - .24;
    for (const side of [-1, 1]) {
      const x = side * (hx - .042);
      const pt = (s, t) => [x, side < 0 ? sideY1 - (sideY1 - sideY0) * s : sideY0 + (sideY1 - sideY0) * s, seat - drop * t];
      put(out, 'cloth', kit.drape(at, pt, sideY1 - sideY0, drop, sheet, {seed: pal.seed + (side < 0 ? 10 : 11), folds: .018, cell: .2}));
    }
    const footX = hx - .065, footDrop = seat - .36;
    put(out, 'cloth', kit.drape(at, (s, t) => [-footX + 2 * footX * s, -hy + .062, seat - footDrop * t],
      2 * footX, footDrop, sheet, {seed: pal.seed + 12, folds: .015, cell: .2}));
    return out;
  },
  // A blanket chest: plinth, boarded carcass with framed front panels, lid standing 2 cm proud, and sculpted iron end handles.
  chest(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const body = pal.surface('wood', 0, .07, .70), lid = pal.surface('wood', 1, .07, .82);
    const plinth = pal.surface('wood', 2, .05, .48), panel = pal.surface('wood', 3, .06, .62), iron = pal.surface('iron', 4, .04);
    put(out, 'wood', [
      ...kit.box(at, [-hx + .03, hx - .03], [-hy + .03, hy - .03], [0, .055], plinth, {tuck: ['front', 'left', 'right'], skip: ['under', 'top'], broken: 0}),
      ...kit.box(at, [-hx + .02, hx - .02], [-hy + .02, hy - .02], [.055, h - .04], body, {skip: ['under', 'top'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .04, h], lid, {tuck: ['under'], seed: pal.seed + 1}),
    ]);
    for (const [x0, x1] of [[-hx + .08, -.04], [.04, hx - .08]]) {
      put(out, 'wood', kit.board(at, [x0, x1], [-hy + .012, -hy + .02], [.10, h - .09], panel, {skip: ['back']}));
    }
    for (const sx of [-1, 1]) {
      const x = sx * (hx - .01);
      put(out, 'iron', [
        ...kit.roll(at, [x, -.07, .31], [x, .07, .31], .009, iron, {sides: 5}),
        ...kit.roll(at, [x - sx * .01, -.07, .31], [x, -.07, .31], .008, iron, {sides: 5}),
        ...kit.roll(at, [x - sx * .01, .07, .31], [x, .07, .31], .008, iron, {sides: 5}),
      ]);
    }
    return out;
  },
  // A pillow on the bed: rolled and tapering to a seam as the window seat's cushions do, placed side by side at the head end.
  pillow(kit, e, pal) {
    const [, hy] = halves(e.parent), i = e.index || 0, n = e.count || 1;
    const x = (i - (n - 1) / 2) * .72 + (pal.random(1) - .5) * .03;
    const at = kit.moved(kit.placed(e), [x, hy - .32, 0], {turn: (pal.random(2) - .5) * .08, tilt: .06}), out = {};
    put(out, 'cloth', kit.cushion(at, [-.29, .29], [-.18, .18], [0, KINDS.pillow.height], pal.surface('cloth', i, .06, 1.02),
      {seed: pal.seed, bulge: .75, sag: .35, taper: .65, cuts: 3}));
    return out;
  },
  // A folded woollen blanket draped across the foot of the bed and hanging over both sides.
  blanket(kit, e, pal) {
    const [hx, hy] = halves(e.parent), at = kit.placed(e), out = {};
    const wool = pal.surface('cloth', 0, .09, .54);
    const y0 = -hy + .14, y1 = -hy + .66, topX = hx - .018, drop = .24, rise = .028;
    const total = drop + 2 * topX + drop;
    const path = l => l < drop ? [-topX, rise - (drop - l)]
      : l < drop + 2 * topX ? [-topX + (l - drop), rise]
        : [topX, rise - (l - drop - 2 * topX)];
    const pt = (s, t) => { const [x, z] = path(t * total); return [x, y0 + (y1 - y0) * s, z]; };
    const free = (s, t) => { const l = t * total; return l < drop ? (drop - l) / drop : l > drop + 2 * topX ? (l - drop - 2 * topX) / drop : 0; };
    put(out, 'cloth', kit.drape(at, pt, y1 - y0, total, wool, {seed: pal.seed, free, folds: .022, cell: .18}));
    return out;
  },
  // ── ground-floor bathroom pieces: every tint through pal.surface, returned under SURFACES[name].mesh ──
  // A pedestal washbasin: sculpted turned pedestal and hollow bowl in enamel, back tap ledge and iron taps.
  basin(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const enamel = pal.surface('enamel', 0, .04, 1.22), iron = pal.surface('iron', 1, .04);
    const ped = [[0, 0], [.125, 0], [.125, 0], [.12, .04], [.072, .12], [.065, .45], [.085, .58], [.12, .67], [0, .67]];
    const bowl = [[0, .64], [.12, .65], [.185, .71], [.215, .79], [.22, .845], [.20, .85], [.175, .83], [.155, .74], [.10, .69], [0, .685]];
    put(out, 'enamel', [
      ...kit.turned(at, [0, .02], ped, enamel, {segments: 10, tile: STONE_TILE}),
      ...kit.turned(at, [0, -.01], bowl, lined(enamel, 6), {segments: 12, tile: STONE_TILE}),
      // back ledge connecting the bowl to the wall and supporting the taps and jug
      ...kit.box(at, [-hx + .01, hx - .01], [.07, hy - .005], [.775, h], enamel, {tuck: ['under'], skip: ['back'], broken: .006, tile: STONE_TILE, seed: pal.seed}),
    ]);
    // two small iron taps on the back ledge curving slightly forward over the bowl
    for (const sx of [-1, 1]) {
      const x = sx * .085;
      put(out, 'iron', [
        ...kit.roll(at, [x, .145, h - .005], [x, .145, h + .015], .012, iron, {sides: 5}),
        ...kit.roll(at, [x, .145, h + .01], [x, .085, h - .005], .009, iron, {sides: 5}),
      ]);
    }
    return out;
  },
  // A ceramic toilet: low close-coupled cistern against the wall with lid and flush handle, sculpted enamel pedestal & hollow bowl, oak seat.
  toilet(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const enamel = pal.surface('enamel', 0, .04, 1.22), wood = pal.surface('wood', 1, .06, .74), iron = pal.surface('iron', 2, .04);
    const bowl = [[0, 0], [.12, 0], [.12, 0], [.11, .05], [.082, .14], [.145, .24], [.18, .35], [.188, .40], [.165, .402], [.14, .37], [.105, .23], [.05, .17], [0, .17]];
    put(out, 'enamel', [
      // close-coupled rear platform joining the bowl solidly to the cistern base
      ...kit.box(at, [-.135, .135], [.02, hy - .015], [.26, .425], enamel, {tuck: ['under'], skip: ['back'], broken: .004, tile: STONE_TILE}),
      // cistern against the +y wall, with overhanging lid
      ...kit.box(at, [-hx + .015, hx - .015], [.14, hy - .005], [.42, h - .03], enamel, {tuck: ['under'], skip: ['back'], broken: .006, tile: STONE_TILE, seed: pal.seed}),
      ...kit.box(at, [-hx + .005, hx - .005], [.13, hy], [h - .03, h], enamel, {tuck: ['under'], skip: ['back'], broken: .005, tile: STONE_TILE, seed: pal.seed + 1}),
      ...kit.turned(at, [0, -.085], bowl, lined(enamel, 8), {segments: 12, tile: STONE_TILE}),
    ]);
    // warm oak seat & closed lid resting on the bowl rim
    put(out, 'wood', [
      ...kit.turned(at, [0, -.085], [[0, .40], [.185, .40], [.185, .40], [.192, .418], [.178, .432], [0, .436]], wood, {segments: 12}),
      ...kit.box(at, [-.12, .12], [.06, .12], [.398, .43], wood, {skip: ['under'], broken: .003}),
    ]);
    // side flush lever
    put(out, 'iron', kit.roll(at, [-hx + .015, .21, h - .08], [-hx - .008, .21, h - .08], .009, iron, {sides: 5}));
    return out;
  },
  // A corner shower: kit enamel tray, L-shaped iron curtain rail and riser pipe, sculpted cloth curtain across both open sides (-y and +x).
  shower(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const enamel = pal.surface('enamel', 0, .04, 1.18), trayFloor = pal.surface('enamel', 1, .04, 1.18 * TUCK);
    const iron = pal.surface('iron', 2, .04), cloth = pal.surface('cloth', 3, .06, .96);
    const rim = .06, railZ = h - .04, cx = hx - .06, cy = -hy + .06;
    // tray base + raised perimeter lips (leaving recessed dark floor)
    put(out, 'enamel', [
      ...kit.box(at, [-hx, hx], [-hy, hy], [0, .055], enamel, {skip: ['under', 'back', 'left'], broken: 0, tile: STONE_TILE}),
      ...kit.board(at, [-hx + rim, hx - rim], [-hy + rim, hy - rim], [.055, .058], trayFloor, {skip: ['under', 'front', 'back', 'left', 'right'], tile: STONE_TILE}),
      ...kit.board(at, [-hx, hx], [-hy, -hy + rim], [.055, .105], enamel, {skip: ['under'], tile: STONE_TILE}),
      ...kit.board(at, [hx - rim, hx], [-hy + rim, hy], [.055, .105], enamel, {skip: ['under'], tile: STONE_TILE}),
    ]);
    // L-shaped rail along the two open edges, plus wall riser pipe & rose tucked inside
    put(out, 'iron', [
      ...kit.roll(at, [-hx + .01, cy, railZ], [cx, cy, railZ], .012, iron, {sides: 6}),
      ...kit.roll(at, [cx, cy, railZ], [cx, hy - .01, railZ], .012, iron, {sides: 6}),
      ...kit.roll(at, [-.12, hy - .045, .95], [-.12, hy - .045, railZ - .04], .012, iron, {sides: 6}),
      ...kit.roll(at, [-.12, hy - .045, railZ - .04], [-.12, hy - .22, railZ - .10], .011, iron, {sides: 6}),
      ...kit.turned(at, [-.12, hy - .23], [[0, railZ - .10], [.045, railZ - .14], [.01, railZ - .14], [0, railZ - .10]], iron, {segments: 8}),
    ]);
    // sculpted folded curtain hanging from railZ down inside the tray across both open sides (front -y and side +x)
    const topZ = railZ - .02, drop = topZ - .12;
    put(out, 'cloth', [
      ...kit.drape(at, (s, t) => [-hx + .02 + (cx + hx - .02) * s, cy, topZ - drop * t], cx + hx - .02, drop, cloth, {seed: pal.seed, folds: .028, cell: .16}),
      ...kit.drape(at, (s, t) => [cx, cy + (hy - .02 - cy) * s, topZ - drop * t], hy - .02 - cy, drop, cloth, {seed: pal.seed + 5, folds: .028, cell: .16}),
    ]);
    return out;
  },
  // A roll-top bathtub on four iron claw feet: sculpted stadium-plan enamel body raised off the floor, hollow tucked interior, rolled rim.
  bathtub(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const enamel = pal.surface('enamel', 0, .04, 1.22), iron = pal.surface('iron', 1, .04);
    // [rx, ry, z, shade] from outer underside around the rolled rim down to the inner floor
    const profile = [
      [0, 0, .13, TUCK],
      [hx - .17, hy - .13, .13, TUCK],
      [hx - .08, hy - .065, .22, .78],
      [hx - .04, hy - .035, .42, 1],
      [hx - .03, hy - .025, .55, 1],
      [hx - .005, hy - .003, .585, 1],
      [hx - .03, hy - .025, h, 1],
      [hx - .075, hy - .065, .58, .80],
      [hx - .105, hy - .095, .38, TUCK],
      [hx - .19, hy - .15, .18, TUCK],
      [0, 0, .17, TUCK],
    ];
    put(out, 'enamel', [stadiumLoft(kit, at, profile, (p, k) => enamel(p).map(c => c * profile[k][3]), {ends: 6, tile: STONE_TILE})]);
    // four sculpted iron claw feet lifting the tub 13 cm off the boards, plus low bath taps at the east (+x) end
    const footProf = [[0, 0], [.032, 0], [.032, 0], [.038, .025], [.024, .06], [.028, .12], [.042, .165], [0, .17]];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      put(out, 'iron', kit.turned(at, [sx * (hx - .27), sy * (hy - .145)], footProf, iron, {segments: 7}));
    }
    for (const sy of [-1, 1]) {
      put(out, 'iron', [
        ...kit.roll(at, [hx - .08, sy * .085, h - .02], [hx - .08, sy * .085, h + .015], .012, iron, {sides: 5}),
        ...kit.roll(at, [hx - .08, sy * .085, h + .01], [hx - .14, sy * .085, h - .005], .01, iron, {sides: 5}),
      ]);
    }
    return out;
  },
  // A woven cotton bath mat lying beside the tub.
  'bath-mat'(kit, e, pal) {
    const [hx, hy] = halves(e), out = {};
    put(out, 'cloth', kit.mat(kit.placed(e), [hx, hy], .012, pal.surface('cloth', 0, .07, .82), pal.surface('cloth', 1, .07, .64), {band: .07, seed: pal.seed}));
    return out;
  },
  // A wall-hung iron towel rail: two wall brackets and a round bar standing 7 cm off the wall.
  'towel-rail'(kit, e, pal) {
    const at = kit.placed(e), w = (e.along[1] - e.along[0]) / 2, z = e.z, out = {}, iron = pal.surface('iron', 0, .04);
    put(out, 'iron', [
      ...kit.roll(at, [-w + .02, -.07, z], [w - .02, -.07, z], .011, iron, {sides: 6}),
      ...kit.roll(at, [-w + .05, 0, z], [-w + .05, -.07, z], .012, iron, {sides: 6}),
      ...kit.roll(at, [w - .05, 0, z], [w - .05, -.07, z], .012, iron, {sides: 6}),
    ]);
    return out;
  },
  // A towel: hung over a towel rail, draped across the bathtub's front rim, or folded in a laundry basket.
  towel(kit, e, pal) {
    const at = kit.placed(e), out = {}, cloth = pal.surface('cloth', e.index || 0, .08, e.parent?.kind === 'bathtub' ? .84 : .94);
    if (e.parent?.kind === 'towel-rail') {
      const rail = e.parent, w = (rail.along[1] - rail.along[0]) / 2, i = e.index || 0;
      const cx = (i - ((e.count || 1) - 1) / 2) * .36 + (pal.random(1) - .5) * .05, hw = Math.min(.19, w - .08);
      const barY = -.07, R = .018, back = .38, over = Math.PI * R, front = .48, total = back + over + front;
      const path = l => l < back ? [barY + R, rail.z - back + l]
        : l < back + over ? [barY + R * Math.cos((l - back) / R), rail.z + R * Math.sin((l - back) / R)]
          : [barY - R, rail.z - (l - back - over)];
      const pt = (s, t) => { const [y, z] = path(t * total); return [cx + hw - 2 * hw * s, y, z]; };
      const free = (s, t) => { const l = t * total; return l < back ? .6 * (1 - l / back) : l < back + over ? 0 : (l - back - over) / front; };
      put(out, 'cloth', kit.drape(at, pt, 2 * hw, total, cloth, {seed: pal.seed, free, folds: .02, cell: .08}));
      return out;
    }
    if (e.parent?.kind === 'bathtub') {
      const hy = halves(e.parent)[1], y0 = -hy + .02, R = .03, inner = .18, over = Math.PI * R, outer = .24, total = inner + over + outer;
      const path = l => l < inner ? [y0 + R, -(inner - l)]
        : l < inner + over ? [y0 + R * Math.cos((l - inner) / R), R * Math.sin((l - inner) / R)]
          : [y0 - R, -(l - inner - over)];
      const pt = (s, t) => { const [y, z] = path(t * total); return [-.18 - .36 * s, y, z]; };
      const free = (s, t) => { const l = t * total; return l < inner ? .5 * (1 - l / inner) : l < inner + over ? 0 : (l - inner - over) / outer; };
      put(out, 'cloth', kit.drape(at, pt, .36, total, cloth, {seed: pal.seed, free, folds: .018, cell: .08}));
      return out;
    }
    // Folded linen mound resting in a basket (used in laundry)
    const stack = kit.moved(at, [0, 0, -.12], {turn: .3});
    put(out, 'cloth', [
      ...kit.cushion(stack, [-.15, .15], [-.13, .13], [0, .09], cloth, {seed: pal.seed, bulge: .65, sag: .2, taper: .4, cuts: 3}),
      ...kit.cushion(kit.moved(stack, [.01, -.01, .07], {turn: .45}), [-.13, .13], [-.11, .11], [0, .08], pal.surface('cloth', 2, .07, .82),
        {seed: pal.seed + 3, bulge: .65, sag: .2, taper: .45, cuts: 3}),
    ]);
    return out;
  },
  // ── laundry and pantry pieces: every tint through pal.surface, returned under SURFACES[name].mesh ──
  // A deep copper wash tub on a timber stand, with a ribbed wooden washboard leaning inside.
  'wash-tub'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const copper = pal.surface('copper', 0, .07, .96), wood = pal.surface('wood', 1, .06, .70), boardWood = pal.surface('wood', 2, .06, .88);
    // oak stand: four legs, lower stretchers, and cradle frame at z = 0.44..0.48
    const lx = hx - .08, ly = hy - .08;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) put(out, 'wood', kit.post(at, [sx * lx, sy * ly], [0, .48], .025, wood));
    put(out, 'wood', [
      ...kit.board(at, [-lx, lx], [-ly - .015, -ly + .015], [.14, .18], wood, {tuck: ['under']}),
      ...kit.board(at, [-lx, lx], [ly - .015, ly + .015], [.14, .18], wood, {tuck: ['under']}),
      ...kit.board(at, [-lx - .015, -lx + .015], [-ly, ly], [.14, .18], wood, {tuck: ['under']}),
      ...kit.board(at, [lx - .015, lx + .015], [-ly, ly], [.14, .18], wood, {tuck: ['under']}),
      ...kit.board(at, [-lx - .02, lx + .02], [-ly - .02, ly + .02], [.44, .475], wood, {tuck: ['under']}),
    ]);
    // sculpted deep copper tub body resting on the stand (z = 0.45..0.85)
    const profile = [
      [0, 0, .45, TUCK],
      [hx - .10, hy - .08, .45, TUCK],
      [hx - .05, hy - .04, .64, .92],
      [hx - .02, hy - .015, .82, 1],
      [hx - .005, hy - .005, .845, 1],
      [hx - .025, hy - .02, h, 1],
      [hx - .05, hy - .04, .82, .72],
      [hx - .09, hy - .07, .50, TUCK],
      [0, 0, .49, TUCK],
    ];
    put(out, 'copper', [stadiumLoft(kit, at, profile, (p, k) => copper(p).map(c => c * profile[k][3]), {ends: 5})]);
    // a wooden washboard leaning inside the tub against its back wall, staying below the rim height
    const wb = kit.moved(at, [.14, .03, .50], {turn: -.18, tilt: -.34});
    put(out, 'wood', [
      ...kit.board(wb, [-.13, -.10], [-.012, .012], [0, .34], boardWood),
      ...kit.board(wb, [.10, .13], [-.012, .012], [0, .34], boardWood),
      ...kit.board(wb, [-.10, .10], [-.01, .01], [.04, .29], pal.surface('iron', 3, .05, 1.35)),
      ...kit.board(wb, [-.13, .13], [-.014, .014], [.29, .34], boardWood),
    ]);
    return out;
  },
  // A standing wooden A-frame drying rack with rails at five heights.
  'drying-rack'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const wood = pal.surface('wood', 0, .06, .84), dark = pal.surface('wood', 1, .06, .68);
    const ex = hx - .025, fy = hy - .025;
    for (const sx of [-1, 1]) {
      const x = sx * ex;
      put(out, 'wood', [
        ...kit.roll(at, [x, -fy, 0], [x, -.01, h], .015, wood, {sides: 6}),
        ...kit.roll(at, [x, fy, 0], [x, .01, h], .015, wood, {sides: 6}),
        ...kit.roll(at, [x, -fy + .03, .18], [x, fy - .03, .18], .012, dark, {sides: 5}),
      ]);
    }
    for (const [ry, rz] of RACK_RAILS) {
      put(out, 'wood', kit.roll(at, [-ex, ry, rz], [ex, ry, rz], .011, wood, {sides: 6}));
    }
    return out;
  },
  // A round woven wicker laundry basket with a sculpted rolled rim, tucked interior and two side loop handles.
  basket(kit, e, pal) {
    const h = KINDS[e.kind].height, at = kit.placed(e), out = {}, wicker = pal.surface('wicker', 0, .06, .88);
    const profile = [[0, 0], [.16, 0], [.16, 0], [.195, .08], [.212, .34], [.222, .375], [.208, h], [.192, .385], [.185, .34], [.15, .04], [0, .04]];
    put(out, 'wicker', kit.turned(at, [0, 0], profile, lined(wicker, 7), {segments: 10, tile: WICKER_TILE}));
    for (const sx of [-1, 1]) {
      put(out, 'wicker', kit.roll(at, [sx * .205, -.05, .36], [sx * .205, .05, .36], .013, pal.surface('wicker', 1, .06, .78), {sides: 5, tile: WICKER_TILE}));
    }
    return out;
  },
  // A tall pantry shelf unit: kit timber uprights, tucked back and five shelves holding coarse turned china jars, stone crocks and pantry tins.
  'pantry-shelf'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const wood = pal.surface('wood', 0, .06, .78), backWood = pal.surface('wood', 1, .05, .64);
    const T = .026, px = hx - .022, py = hy - .022;
    // uprights, tucked back board, top board and five shelves
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) put(out, 'wood', kit.post(at, [sx * px, sy * py], [0, h], .02, wood));
    put(out, 'wood', [
      ...kit.board(at, [-hx + .01, hx - .01], [hy - .016, hy], [.02, h - .01], backWood, {tuck: ['front', 'back'], skip: ['under', 'top']}),
      ...kit.board(at, [-hx, hx], [-hy, hy], [h - T, h], wood, {tuck: ['under', 'back']}),
    ]);
    const shelves = [.16, .54, .92, 1.30, 1.68];
    const span = 2 * (hx - .13), n = PANTRY_JARS_PER_SHELF;
    shelves.forEach((z, si) => {
      put(out, 'wood', kit.board(at, [-hx + .02, hx - .02], [-hy + .005, hy - .016], [z - T, z], wood, {tuck: ['under', 'back']}));
      for (let ji = 0; ji < n; ji++) {
        const k = si * 13 + ji * 3;
        const x = -hx + .13 + (ji + .5 + (pal.random(k) - .5) * .45) * (span / n);
        const y = -hy + .12 + (pal.random(k + 1) - .5) * .08;
        const kind = pal.random(k + 2);
        if (kind < .16) {
          // a small copper or iron pantry tin (kit box)
          const r = .048 + pal.random(k + 3) * .018, th = .13 + pal.random(k + 4) * .07;
          const surf = (si + ji) % 2 === 0 ? 'copper' : 'iron';
          const tinAt = kit.moved(at, [x, y, z], {turn: (pal.random(k + 5) - .5) * .4});
          put(out, surf, kit.box(tinAt, [-r, r], [-r, r], [0, th], pal.surface(surf, k, .07, surf === 'copper' ? .88 : 1.05), {skip: ['under'], broken: .004}));
        } else if (kind < .46) {
          // coarse earthenware stone crock (at most 6 sides, 4 rings)
          const r = .052 + pal.random(k + 3) * .018, jh = .14 + pal.random(k + 4) * .08;
          const tone = pal.surface('stone', k, .07, .82 + pal.random(k + 5) * .22);
          const prof = [[r * .85, z], [r, z + jh * .52], [r * .82, z + jh], [0, z + jh]];
          put(out, 'stone', kit.turned(at, [x, y], prof, tone, {segments: 6, tile: STONE_TILE}));
        } else {
          // coarse glazed china preserve jar (at most 6 sides, 4 rings, flat lid)
          const r = .044 + pal.random(k + 3) * .016, jh = .15 + pal.random(k + 4) * .09;
          const tone = pal.surface('china', k, .06, .92 + pal.random(k + 5) * .20);
          const prof = [[r * .84, z], [r, z + jh * .52], [r * .72, z + jh], [0, z + jh]];
          put(out, 'china', kit.turned(at, [x, y], prof, tone, {segments: 6, tile: STONE_TILE}));
        }
      }
    });
    return out;
  },
  // Two plump slumped grain/flour sacks standing together inside the footprint.
  sack(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const specs = [
      {pos: [-.08, .04], r: .145, h: .57, times: .74},
      {pos: [.10, -.05], r: .13, h: .46, times: .64},
    ];
    specs.forEach((s, i) => {
      const cloth = pal.surface('cloth', i, .09, s.times);
      const prof = [[0, 0], [s.r * .88, 0], [s.r, s.h * .24], [s.r * .92, s.h * .62], [s.r * .42, s.h * .82], [s.r * .56, s.h], [0, s.h * .97]];
      put(out, 'cloth', kit.turned(at, s.pos, prof, cloth, {segments: 10}));
    });
    return out;
  },
  // Two wooden slatted crates, the upper stacked askew on the lower inside the footprint.
  crate(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const makeCrate = (frame, cx, cy, ch, seed, times) => {
      const wood = pal.surface('wood', seed, .07, times), inner = pal.surface('wood', seed + 1, .06, times * TUCK);
      // solid recessed inner shadow box + corner posts + horizontal slats on all four sides
      put(out, 'wood', [
        ...kit.box(frame, [-cx + .022, cx - .022], [-cy + .022, cy - .022], [.015, ch - .02], inner, {skip: ['under'], broken: 0}),
        ...kit.board(frame, [-cx, cx], [-cy, cy], [0, .022], wood, {skip: ['under']}),
      ]);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        put(out, 'wood', kit.post(frame, [sx * (cx - .016), sy * (cy - .016)], [0, ch], .015, wood));
      }
      for (const z0 of [.03, ch * .38, ch - .065]) {
        const z1 = z0 + .058;
        put(out, 'wood', [
          ...kit.board(frame, [-cx, cx], [-cy, -cy + .016], [z0, z1], wood),
          ...kit.board(frame, [-cx, cx], [cy - .016, cy], [z0, z1], wood),
          ...kit.board(frame, [-cx, -cx + .016], [-cy + .016, cy - .016], [z0, z1], wood),
          ...kit.board(frame, [cx - .016, cx], [-cy + .016, cy - .016], [z0, z1], wood),
        ]);
      }
    };
    makeCrate(at, .24, .21, .30, 0, .78);
    makeCrate(kit.moved(at, [0, 0, .30], {turn: .18}), .19, .16, .29, 3, .88);
    return out;
  },
  // ── upstairs landing and sky room pieces (Part 4e): tints through pal.surface, emitted under SURFACES[name].mesh ──
  // A timber daybed under the sky-room roof window: four square legs, slatted oak back and low end rails, tucked underside,
  // plump mattress top at `seat`, and two cylindrical end bolsters.
  daybed(kit, e, pal) {
    const [hx, hy] = halves(e), {height: h, seat} = KINDS[e.kind], at = kit.placed(e), out = {};
    const wood = pal.surface('wood', 0, .07, .78), trim = pal.surface('wood', 1, .06, .66);
    const fabric = pal.surface('cloth', 2, .08, .76), bolster = pal.surface('cloth', 3, .08, .68);
    const armH = .62, railZ0 = .22, railZ1 = .31, leg = .028;
    // four corner posts, side rails, tucked mattress deck
    for (const sx of [-1, 1]) {
      put(out, 'wood', [
        ...kit.post(at, [sx * (hx - leg), -hy + leg], [0, armH], leg, trim),
        ...kit.post(at, [sx * (hx - leg), hy - leg], [0, h], leg, trim),
        ...kit.board(at, [sx * (hx - .05), sx * (hx - .015)].sort((a, b) => a - b), [-hy + .05, hy - .05], [railZ0, railZ1], wood, {tuck: ['under']}),
        ...kit.board(at, [sx * (hx - .055), sx * (hx - .01)].sort((a, b) => a - b), [-hy + .02, hy - .02], [armH - .035, armH], trim, {tuck: ['under']}),
      ]);
      for (const y of [-.22, 0, .22]) {
        put(out, 'wood', kit.board(at, [sx * (hx - .044), sx * (hx - .022)].sort((a, b) => a - b), [y - .02, y + .02], [railZ1, armH - .035], wood));
      }
    }
    put(out, 'wood', [
      ...kit.board(at, [-hx + .05, hx - .05], [-hy + .015, -hy + .05], [railZ0, railZ1], wood, {tuck: ['under']}),
      ...kit.board(at, [-hx + .05, hx - .05], [hy - .05, hy - .015], [railZ0, railZ1], wood, {tuck: ['under']}),
      ...kit.board(at, [-hx + .05, hx - .05], [hy - .055, hy - .01], [h - .045, h], trim, {tuck: ['under']}),
      ...kit.board(at, [-hx + .05, hx - .05], [-hy + .05, hy - .05], [railZ0 + .02, railZ0 + .055], trim, {tuck: ['under'], skip: ['top']}),
    ]);
    for (let i = -3; i <= 3; i++) {
      const x = i * .24;
      put(out, 'wood', kit.board(at, [x - .022, x + .022], [hy - .045, hy - .02], [railZ1, h - .045], wood));
    }
    // sculpted mattress up to `seat` and two rolled end bolsters
    put(out, 'cloth', [
      ...kit.cushion(at, [-hx + .055, hx - .055], [-hy + .04, hy - .055], [railZ1 - .01, seat], fabric, {seed: pal.seed, bulge: .5, sag: .35, cuts: 3, skip: ['under']}),
      ...kit.roll(at, [-hx + .14, -hy + .12, seat + .065], [-hx + .14, hy - .12, seat + .065], .075, bolster, {sides: 8}),
      ...kit.roll(at, [hx - .14, -hy + .12, seat + .065], [hx - .14, hy - .12, seat + .065], .075, bolster, {sides: 8}),
    ]);
    return out;
  },
  // A plump woven floor cushion in the sky room.
  'floor-cushion'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const times = pal.seed % 2 === 0 ? .68 : .82;
    put(out, 'cloth', kit.cushion(at, [-hx + .01, hx - .01], [-hy + .01, hy - .01], [0, h * .78], pal.surface('cloth', 0, .1, times),
      {seed: pal.seed, bulge: .75, sag: .25, taper: .15, cuts: 3}));
    return out;
  },
  // A small brass refractor telescope on a three-legged wooden tripod, aimed upward along its local -y facing direction.
  telescope(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const wood = pal.surface('wood', 0, .07, .66), iron = pal.surface('iron', 1, .04), brass = pal.surface('brass', 2, .06, .95);
    const hubZ = TELESCOPE.pivot - .13, rFoot = .27, rMid = .15, spreadZ = .44;
    for (let k = 0; k < 3; k++) {
      const ang = Math.PI / 2 + k * 2 * Math.PI / 3, ca = Math.cos(ang), sa = Math.sin(ang);
      put(out, 'wood', kit.roll(at, [rFoot * ca, rFoot * sa, 0], [.025 * ca, .025 * sa, hubZ], .014, wood, {sides: 6}));
      put(out, 'iron', kit.roll(at, [rMid * ca, rMid * sa, spreadZ], [0, 0, spreadZ + .02], .007, iron, {sides: 5}));
    }
    // central iron hub, spreader boss and alt-azimuth yoke
    put(out, 'iron', [
      ...kit.turned(at, [0, 0], [[0, spreadZ], [.022, spreadZ], [.022, spreadZ + .04], [0, spreadZ + .04]], iron, {segments: 6}),
      ...kit.turned(at, [0, 0], [[0, hubZ - .03], [.045, hubZ - .03], [.045, hubZ + .02], [.022, hubZ + .03], [.022, hubZ + .08], [0, hubZ + .08]], iron, {segments: 8}),
      ...kit.board(at, [-.055, .055], [-.015, .015], [hubZ + .07, hubZ + .095], iron),
      ...kit.board(at, [-.055, -.035], [-.015, .015], [hubZ + .095, hubZ + .17], iron),
      ...kit.board(at, [.035, .055], [-.015, .015], [hubZ + .095, hubZ + .17], iron),
    ]);
    // brass refractor optical tube tilted upward ~38° toward local -y (z from -0.24 eyepiece to +0.36 dew shield)
    const tube = kit.moved(at, [0, 0, TELESCOPE.pivot], {tilt: TELESCOPE.tilt});
    const prof = [
      [0, -.24], [.014, -.24], [.014, -.21], [.018, -.20], [.018, -.16],
      [.028, -.15], [.032, -.02], [.036, .18], [.042, .20], [.042, .36], [.036, .36], [.034, .29], [0, .29],
    ];
    put(out, 'brass', kit.turned(tube, [0, 0], prof, lined(brass, 11), {segments: 10}));
    // dark iron finder scope mounted above the main tube
    put(out, 'iron', kit.roll(tube, [0, -.048, -.08], [0, -.048, .10], .009, iron, {sides: 6}));
    return out;
  },
  // ── upstairs bedroom pieces (Part 4e): single bed, chest of drawers, small desk ──
  // A cottage single bed under the front slope: kit frame, panelled headboard and low footboard, mattress cushion up to `seat`, and draped bedclothes.
  'single-bed'(kit, e, pal) {
    const [hx, hy] = halves(e), {height: h, seat} = KINDS[e.kind], at = kit.placed(e), out = {};
    const stain = pal.seed % 2 === 0 ? .84 : .64;
    const wood = pal.surface('wood', 0, .07, stain), trim = pal.surface('wood', 1, .06, stain * 1.12), panel = pal.surface('wood', 2, .05, stain * .86);
    const linen = pal.surface('cloth', 3, .06, .96), sheet = pal.surface('cloth', 4, .06, pal.seed % 2 === 0 ? .90 : .82);
    const footH = .64, post = .028;
    for (const sx of [-1, 1]) {
      put(out, 'wood', [
        ...kit.post(at, [sx * (hx - post), hy - post], [0, h], post, wood),
        ...kit.post(at, [sx * (hx - post), -hy + post], [0, footH], post, wood),
      ]);
    }
    put(out, 'wood', [
      ...kit.board(at, [-hx + .02, -hx + .055], [-hy + .055, hy - .055], [.18, .33], wood, {tuck: ['under', 'right']}),
      ...kit.board(at, [hx - .055, hx - .02], [-hy + .055, hy - .055], [.18, .33], wood, {tuck: ['under', 'left']}),
      ...kit.board(at, [-hx + .055, hx - .055], [-hy + .02, -hy + .055], [.18, .33], wood, {tuck: ['under', 'back']}),
      ...kit.board(at, [-hx + .055, hx - .055], [-hy + .055, hy - .055], [.23, .27], wood, {tuck: ['under'], skip: ['top']}),
      // headboard (at +y)
      ...kit.box(at, [-hx + .055, hx - .055], [hy - .055, hy - .02], [.33, h - .055], panel, {skip: ['under'], seed: pal.seed}),
      ...kit.box(at, [-hx + .05, hx - .05], [hy - .062, hy - .015], [h - .055, h - .01], trim, {tuck: ['under'], seed: pal.seed + 1}),
      // footboard (at -y)
      ...kit.box(at, [-hx + .055, hx - .055], [-hy + .02, -hy + .052], [.33, footH - .08], panel, {skip: ['under'], seed: pal.seed + 2}),
      ...kit.box(at, [-hx + .05, hx - .05], [-hy + .015, -hy + .058], [footH - .08, footH - .04], trim, {tuck: ['under'], seed: pal.seed + 3}),
    ]);
    put(out, 'cloth', [
      ...kit.cushion(at, [-hx + .05, hx - .05], [-hy + .06, hy - .06], [.27, seat - .02], linen, {seed: pal.seed + 4, bulge: .35, sag: .2, cuts: 3, skip: ['under']}),
      ...kit.box(at, [-hx + .045, hx - .045], [.24, .44], [seat - .005, seat + .01], sheet, {skip: ['under'], broken: .005, seed: pal.seed + 5}),
    ]);
    const sideY0 = -hy + .10, sideY1 = hy - .14, drop = seat - .24;
    for (const side of [-1, 1]) {
      const x = side * (hx - .038);
      const pt = (s, t) => [x, side < 0 ? sideY1 - (sideY1 - sideY0) * s : sideY0 + (sideY1 - sideY0) * s, seat - drop * t];
      put(out, 'cloth', kit.drape(at, pt, sideY1 - sideY0, drop, sheet, {seed: pal.seed + (side < 0 ? 10 : 11), folds: .016, cell: .2}));
    }
    return out;
  },
  // A four-drawer chest of drawers: setback plinth, oak carcass, overhanging top, recessed drawer fronts and turned wooden knobs.
  'chest-of-drawers'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const body = pal.surface('wood', 0, .06, .74), top = pal.surface('wood', 1, .06, .86);
    const plinth = pal.surface('wood', 2, .05, .52), front = pal.surface('wood', 3, .06, .80), knob = pal.surface('brass', 4, .05, .90);
    const fy = -hy + .035;
    put(out, 'wood', [
      ...kit.box(at, [-hx + .025, hx - .025], [fy + .02, hy], [0, .07], plinth, {tuck: ['front', 'left', 'right'], skip: ['under', 'back', 'top'], broken: 0}),
      ...kit.box(at, [-hx + .015, hx - .015], [fy, hy], [.07, h - .035], body, {skip: ['under', 'back', 'top'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .035, h], top, {tuck: ['under'], skip: ['back'], seed: pal.seed + 1}),
    ]);
    const knobAt = (x, z) => kit.turned(kit.moved(at, [x, fy - .014, z], {tilt: Math.PI / 2}), [0, 0], [[0, 0], [.008, 0], [.008, .012], [.014, .018], [.012, .026], [0, .028]], knob, {segments: 6});
    for (let k = 0; k < 4; k++) {
      const z0 = .09 + k * .19, z1 = z0 + .168, zm = (z0 + z1) / 2;
      if (k === 3) {
        // top row: two half-width drawers
        for (const [x0, x1] of [[-hx + .04, -.015], [.015, hx - .04]]) {
          put(out, 'wood', kit.board(at, [x0, x1], [fy - .014, fy], [z0, z1], front, {skip: ['back']}));
          put(out, 'brass', knobAt((x0 + x1) / 2, zm));
        }
      } else {
        put(out, 'wood', kit.board(at, [-hx + .04, hx - .04], [fy - .014, fy], [z0, z1], front, {skip: ['back']}));
        put(out, 'brass', [...knobAt(-hx * .48, zm), ...knobAt(hx * .48, zm)]);
      }
    }
    return out;
  },
  // A compact writing desk: overhanging top, apron with two shallow drawers and brass knobs, four square legs.
  'small-desk'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const top = pal.surface('wood', 0, .07, .82), base = pal.surface('wood', 1, .06, .68);
    const front = pal.surface('wood', 2, .06, .76), knob = pal.surface('brass', 3, .05, .92);
    const ix = hx - .055, iy = hy - .055, apronZ = h - .14;
    put(out, 'wood', [
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .035, h], top, {tuck: ['under'], seed: pal.seed}),
      ...kit.board(at, [-ix, ix], [-iy, -iy + .025], [apronZ, h - .035], base, {tuck: ['under']}),
      ...kit.board(at, [-ix, ix], [iy - .025, iy], [apronZ, h - .035], base, {tuck: ['under']}),
      ...kit.board(at, [-ix, -ix + .025], [-iy + .025, iy - .025], [apronZ, h - .035], base, {tuck: ['under']}),
      ...kit.board(at, [ix - .025, ix], [-iy + .025, iy - .025], [apronZ, h - .035], base, {tuck: ['under']}),
    ]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) put(out, 'wood', kit.post(at, [x * ix, y * iy], [0, h - .035], .024, base));
    for (const [x0, x1] of [[-ix + .04, -.02], [.02, ix - .04]]) {
      const mid = (x0 + x1) / 2, zm = (apronZ + h - .035) / 2;
      put(out, 'wood', kit.board(at, [x0, x1], [-iy - .012, -iy], [apronZ + .012, h - .048], front, {skip: ['back']}));
      put(out, 'brass', kit.roll(at, [mid, -iy - .012, zm], [mid, -iy - .028, zm], .01, knob, {sides: 6}));
    }
    return out;
  },
  // ── library nook bookshelves (Part 4e): low eave bookcase and roof-pitch sloped bookcases ──
  'eave-bookshelf'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {}, T = .03;
    const wood = pal.surface('wood', 0, .07, .76), shut = {tuck: ['under', 'back', 'left', 'right']};
    const bays = [[-hx + T, -hx / 3 - T / 2], [-hx / 3 + T / 2, hx / 3 - T / 2], [hx / 3 + T / 2, hx - T]];
    const shelves = [.10, .44, .78, 1.12, 1.46], spines = -hy + .025;
    const covers = [pal.rugRed(2, .12, .78), pal.ochre(3, .12, .82), pal.blue(4, .12, .80), pal.green(5, .12, .82), pal.surface('cloth', 6, .08, .78), pal.darkOak(7, .1, 1.15)];
    put(out, 'wood', [
      ...kit.box(at, [-hx, hx], [-hy, hy], [0, h], wood, {hollow: T, tuck: ['inside', 'back'], seed: pal.seed}),
      ...kit.board(at, [-hx / 3 - T / 2, -hx / 3 + T / 2], [-hy + .01, hy - T], [T, h - T], wood, {tuck: ['left', 'right', 'back']}),
      ...kit.board(at, [hx / 3 - T / 2, hx / 3 + T / 2], [-hy + .01, hy - T], [T, h - T], wood, {tuck: ['left', 'right', 'back']}),
    ]);
    shelves.forEach((z, k) => {
      bays.forEach(([x0, x1], b) => {
        put(out, 'wood', kit.board(at, [x0, x1], [-hy + .008, hy - T], [z - .03, z], wood, shut));
        const room = (shelves[k + 1] ?? h - T) - z - (k + 1 < shelves.length ? .03 : 0);
        const span = (x1 - x0) * NOOK_BOOK_FILL;
        if (span > .12) {
          put(out, 'cloth', kit.books(at, [x0, x0 + span], spines, z, {height: Math.min(.26, room * .8), seed: pal.seed * 13 + k * 3 + b, colours: covers}));
        }
      });
    });
    return out;
  },
  // A bookcase fitted to its room's roof pitch: uprights, back panel and top board follow ceilingHeight(I, floor, d) - 0.04,
  // and shelves/books clip wherever the slope comes down.
  'sloped-bookshelf'(kit, e, pal, {interior}) {
    const [hx, hy] = halves(e), at = kit.placed(e), out = {}, T = .03;
    const wood = pal.surface('wood', 0, .07, .76), topWood = pal.surface('wood', 1, .06, .84);
    const backWood = p => wood(p).map(c => c * TUCK), shut = {tuck: ['under', 'back', 'left', 'right']};
    const floor = interior.rooms.find(r => r.id === e.room)?.floor ?? 1;
    const ceilAt = x => Math.min(ceilingHeight(interior, floor, at(x, -hy, 0)[1]), ceilingHeight(interior, floor, at(x, hy, 0)[1])) - .04;
    const hL = ceilAt(-hx), hR = ceilAt(hx);
    const quad = (p00, p10, p01, p11, n, colour) => kit.grid(at, [[p00, p10], [p01, p11]], [[n, n], [n, n]], colour, .9);
    const dx = 2 * hx, dz = hR - hL, len = Math.hypot(dx, dz) || 1;
    const nTop = [-dz / len, 0, dx / len], nBot = [dz / len, 0, -dx / len];
    // uprights, plinth, trapezoid back and bevelled top board
    put(out, 'wood', [
      ...kit.board(at, [-hx, -hx + T], [-hy, hy], [0, Math.min(hL, ceilAt(-hx + T)) - T], wood, {tuck: ['right', 'back']}),
      ...kit.board(at, [hx - T, hx], [-hy, hy], [0, Math.min(hR, ceilAt(hx - T)) - T], wood, {tuck: ['left', 'back']}),
      ...kit.board(at, [-T / 2, T / 2], [-hy + .01, hy - T], [.10, Math.min(ceilAt(-T / 2), ceilAt(T / 2)) - T], wood, {tuck: ['left', 'right', 'back']}),
      ...kit.board(at, [-hx + T, hx - T], [-hy + .008, hy - T], [0, .10], wood, {tuck: ['under', 'back'], skip: ['under']}),
      quad([-hx + T, hy - T, .10], [hx - T, hy - T, .10], [-hx + T, hy - T, ceilAt(-hx + T) - T], [hx - T, hy - T, ceilAt(hx - T) - T], [0, -1, 0], backWood),
      quad([-hx, -hy, hL], [hx, -hy, hR], [-hx, hy, hL], [hx, hy, hR], nTop, topWood),
      quad([-hx, -hy, hL - T], [hx, -hy, hR - T], [-hx, hy, hL - T], [hx, hy, hR - T], nBot, backWood),
      quad([-hx, -hy, hL - T], [hx, -hy, hR - T], [-hx, -hy, hL], [hx, -hy, hR], [0, -1, 0], topWood),
      quad([-hx, -hy, hL - T], [-hx, hy, hL - T], [-hx, -hy, hL], [-hx, hy, hL], [-1, 0, 0], topWood),
      quad([hx, -hy, hR - T], [hx, hy, hR - T], [hx, -hy, hR], [hx, hy, hR], [1, 0, 0], topWood),
    ]);
    // clip [x0, x1] to the sub-interval where ceilAt(x) - T >= minZ (ceilAt is linear on one roof slope)
    const clip = (x0, x1, minZ) => {
      const z0 = ceilAt(x0) - T, z1 = ceilAt(x1) - T;
      if (z0 < minZ && z1 < minZ) return null;
      if (z0 >= minZ && z1 >= minZ) return [x0, x1];
      const xc = x0 + (minZ - z0) * (x1 - x0) / (z1 - z0);
      return z0 >= minZ ? [x0, xc] : [xc, x1];
    };
    const shelves = [.10, .46, .82, 1.18, 1.54, 1.90], spines = -hy + .025;
    const bays = [[-hx + T, -T / 2], [T / 2, hx - T]];
    const covers = [pal.rugRed(2, .12, .78), pal.ochre(3, .12, .82), pal.blue(4, .12, .80), pal.green(5, .12, .82), pal.surface('cloth', 6, .08, .78), pal.darkOak(7, .1, 1.15)];
    shelves.forEach((z, k) => {
      bays.forEach(([x0, x1], b) => {
        if (k > 0) {
          const sb = clip(x0, x1, z + .04);
          if (!sb || sb[1] - sb[0] < .16) return;
          put(out, 'wood', kit.board(at, sb, [-hy + .008, hy - T], [z - .03, z], wood, shut));
        }
        const kb = clip(x0, x1, z + .22);
        if (!kb) return;
        const span = (kb[1] - kb[0]) * NOOK_BOOK_FILL;
        if (span < .12) return;
        const nextRoom = shelves[k + 1] ? shelves[k + 1] - .03 - z : .34;
        const head = Math.min(nextRoom, Math.min(ceilAt(kb[0]), ceilAt(kb[0] + span)) - T - z);
        if (head < .18) return;
        put(out, 'cloth', kit.books(at, [kb[0], kb[0] + span], spines, z, {height: Math.min(.26, head * .78), seed: pal.seed * 17 + k * 2 + b, colours: covers}));
      });
    });
    return out;
  },
  // ── box room and linen cupboard pieces (Part 4f): travelling trunk, tall linen press, low eave linen shelf ──
  // A domed travelling trunk on timber skids, with dark binding straps, brass corner irons, front lock hasp and iron side handles.
  trunk(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const bodyTone = .56 + (pal.random(1) - .5) * .14;
    const body = pal.surface('wood', 0, .08, bodyTone), lid = pal.surface('wood', 2, .07, bodyTone * 1.12);
    const strap = pal.surface('wood', 3, .05, .34), brass = pal.surface('brass', 4, .06, .95), iron = pal.surface('iron', 5, .04);
    const lidZ = .36, rise = h - lidZ - .006, bx = hx - .015, by = hy - .015, lidY = hy - .005;
    // timber bottom runners and boarded chest carcass
    put(out, 'wood', [
      ...kit.board(at, [-bx + .04, -bx + .10], [-by + .02, by - .02], [0, .025], strap, {skip: ['under', 'top']}),
      ...kit.board(at, [bx - .10, bx - .04], [-by + .02, by - .02], [0, .025], strap, {skip: ['under', 'top']}),
      ...kit.box(at, [-bx, bx], [-by, by], [.025, lidZ], body, {skip: ['under', 'top'], broken: .004, seed: pal.seed}),
    ]);
    // domed lid across y ∈ [-lidY, lidY], arched up so the straps top out at h, with closed curved side end-caps
    const steps = 6, arch = Array.from({length: steps + 1}, (_, i) => {
      const a = Math.PI * i / steps, cy = -lidY * Math.cos(a), cz = lidZ + rise * Math.sin(a);
      const ny = -Math.cos(a) / lidY, nz = Math.sin(a) / rise, l = Math.hypot(ny, nz) || 1;
      return {y: cy, z: cz, ny: ny / l, nz: nz / l};
    });
    const lidRows = [arch.map(p => [-hx, p.y, p.z]), arch.map(p => [hx, p.y, p.z])];
    const lidNorms = [arch.map(p => [0, p.ny, p.nz]), arch.map(p => [0, p.ny, p.nz])];
    put(out, 'wood', [kit.grid(at, lidRows, lidNorms, lid, .9)]);
    for (const sx of [-1, 1]) {
      const x = sx * hx, capRows = [arch.map(p => [x, p.y, lidZ]), arch.map(p => [x, p.y, p.z])];
      const capNorms = [arch.map(() => [sx, 0, 0]), arch.map(() => [sx, 0, 0])];
      put(out, 'wood', [kit.grid(at, capRows, capNorms, lid, .9)]);
    }
    // two dark leather/timber binding straps wrapping front, back and over the domed lid
    for (const sx of [-1, 1]) {
      const cx = sx * (hx * .52), sw = .026;
      const sRows = [arch.map(p => [cx - sw, p.y * 1.015, p.z + .006]), arch.map(p => [cx + sw, p.y * 1.015, p.z + .006])];
      put(out, 'wood', [
        kit.grid(at, sRows, lidNorms, strap, .9),
        ...kit.board(at, [cx - sw, cx + sw], [-by - .008, -by + .005], [.03, lidZ], strap, {skip: ['back']}),
        ...kit.board(at, [cx - sw, cx + sw], [by - .005, by + .008], [.03, lidZ], strap, {skip: ['front']}),
      ]);
    }
    // brass corner irons on the front corners and a central brass lock plate & hasp
    for (const sx of [-1, 1]) {
      const x0 = sx < 0 ? -bx - .005 : bx - .055, x1 = sx < 0 ? -bx + .055 : bx + .005;
      put(out, 'brass', [
        ...kit.board(at, [x0, x1], [-by - .009, -by + .005], [.03, .085], brass, {skip: ['back']}),
        ...kit.board(at, [x0, x1], [-by - .009, -by + .005], [lidZ - .055, lidZ], brass, {skip: ['back']}),
      ]);
    }
    put(out, 'brass', [
      ...kit.board(at, [-.045, .045], [-by - .01, -by + .005], [lidZ - .065, lidZ + .02], brass, {skip: ['back']}),
      ...kit.board(at, [-.018, .018], [-by - .014, -by - .006], [lidZ - .04, lidZ + .03], brass, {skip: ['back']}),
    ]);
    // iron side carrying handles
    for (const sx of [-1, 1]) {
      const x = sx * (bx + .005);
      put(out, 'iron', [
        ...kit.roll(at, [x, -.07, .24], [x, .07, .24], .009, iron, {sides: 5}),
        ...kit.roll(at, [x - sx * .01, -.07, .24], [x, -.07, .24], .008, iron, {sides: 5}),
        ...kit.roll(at, [x - sx * .01, .07, .24], [x, .07, .24], .008, iron, {sides: 5}),
      ]);
    }
    return out;
  },
  // A tall open-shelved linen press: plinth, cornice, two bays of five shelves filled with folded sheets and rolled towels.
  'linen-press'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {}, T = .03, bx = hx - .015, fy = -hy + .015;
    const wood = pal.surface('wood', 0, .06, .76), topWood = pal.surface('wood', 1, .06, .84);
    const shut = {tuck: ['under', 'back', 'left', 'right']};
    put(out, 'wood', [
      ...kit.box(at, [-bx, bx], [fy, hy], [0, h - .04], wood, {hollow: T, tuck: ['inside', 'back'], seed: pal.seed}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [h - .04, h], topWood, {tuck: ['under', 'back'], seed: pal.seed + 1}),
      ...kit.board(at, [-T / 2, T / 2], [fy + .012, hy - T], [.10, h - .04 - T], wood, {tuck: ['left', 'right', 'back']}),
      ...kit.board(at, [-bx + T, bx - T], [fy + .01, hy - T], [0, .10], wood, {tuck: ['under', 'back'], skip: ['under']}),
    ]);
    const bays = [[-bx + T, -T / 2], [T / 2, bx - T]];
    const shelves = [.10, .46, .82, 1.18, 1.54];
    const tints = linenPalette(pal);
    shelves.forEach((z, k) => {
      const head = (shelves[k + 1] ?? h - .04 - T) - z - (k + 1 < shelves.length ? T : 0);
      bays.forEach(([x0, x1], b) => {
        if (k > 0) put(out, 'wood', kit.board(at, [x0, x1], [fy + .008, hy - T], [z - T, z], wood, shut));
        put(out, 'cloth', linens(kit, at, [x0, x1], fy + .025, hy - T - .01, z, {
          head, seed: pal.seed * 19 + k * 5 + b, colours: tints, rolled: k === 2 && b === 1,
        }));
      });
    });
    return out;
  },
  // Low open linen shelving under the back eave: three bays of folded linen whose top clears ceilingHeight(I, floor, d) - 0.04.
  'linen-shelf'(kit, e, pal, {interior}) {
    const [hx, hy] = halves(e), at = kit.placed(e), out = {}, T = .028;
    const floor = interior.rooms.find(r => r.id === e.room)?.floor ?? 1;
    const ceil = Math.min(
      ceilingHeight(interior, floor, at(-hx, -hy, 0)[1]), ceilingHeight(interior, floor, at(-hx, hy, 0)[1]),
      ceilingHeight(interior, floor, at(hx, -hy, 0)[1]), ceilingHeight(interior, floor, at(hx, hy, 0)[1]),
    ) - .04;
    const h = Math.min(KINDS[e.kind].height, ceil);
    const wood = pal.surface('wood', 0, .06, .80), shut = {tuck: ['under', 'back', 'left', 'right']};
    const bays = [[-hx + T, -hx / 3 - T / 2], [-hx / 3 + T / 2, hx / 3 - T / 2], [hx / 3 + T / 2, hx - T]];
    put(out, 'wood', [
      ...kit.box(at, [-hx, hx], [-hy, hy], [0, h], wood, {hollow: T, tuck: ['inside', 'back'], seed: pal.seed}),
      ...kit.board(at, [-hx / 3 - T / 2, -hx / 3 + T / 2], [-hy + .01, hy - T], [.10, h - T], wood, {tuck: ['left', 'right', 'back']}),
      ...kit.board(at, [hx / 3 - T / 2, hx / 3 + T / 2], [-hy + .01, hy - T], [.10, h - T], wood, {tuck: ['left', 'right', 'back']}),
      ...kit.board(at, [-hx + T, hx - T], [-hy + .01, hy - T], [0, .10], wood, {tuck: ['under', 'back'], skip: ['under']}),
    ]);
    const shelves = [.10, .44, .78, 1.12, 1.46];
    const tints = linenPalette(pal);
    shelves.forEach((z, k) => {
      const nextTop = k + 1 < shelves.length ? Math.min(shelves[k + 1] - T, h - T) : h - T;
      const head = nextTop - z;
      if (head < .14) return;
      bays.forEach(([x0, x1], b) => {
        if (k > 0) put(out, 'wood', kit.board(at, [x0, x1], [-hy + .008, hy - T], [z - T, z], wood, shut));
        put(out, 'cloth', linens(kit, at, [x0, x1], -hy + .025, hy - T - .01, z, {
          head, seed: pal.seed * 23 + k * 7 + b, colours: tints, rolled: k === 1 && b === 1,
        }));
      });
    });
    return out;
  },
  // A crisp white wooden floor cabinet (Tileon WYHDRA922-inspired): flat subtly overhanging top, 4 short square corner legs
  // plus 2 recessed center support feet, 3 upper Shaker-panelled drawers with centered crescent finger-pull cutouts,
  // 2 flanking lower Shaker-panelled doors with matte dark-charcoal vertical bar pulls, and an open center shelving bay
  // divided by a middle shelf into 2 shadowed cubbies with tidy study storage.
  'floor-cabinet'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const white = pal.surface('enamel', 0, .02, 1.0);
    const bodyWhite = pal.surface('enamel', 1, .02, .96);
    const panel = pal.surface('enamel', 2, .02, .88);
    const cubby = pal.surface('enamel', 3, .02, .78);
    const notch = pal.surface('enamel', 4, .01, .28);
    const pull = pal.surface('iron', 5, .04);
    const bx = hx - .015, fy = -hy + .018, by = hy - .016; // rear body clears the 1.5 cm baseboard cleanly
    const legH = .076, deckTop = .110, midBot = .584, midTop = .602, topBot = h - .032;
    const wallT = .018, divT = .018;
    const innerSpan = 2 * (bx - wallT), bayW = (innerSpan - 2 * divT) / 3;
    const divX = bayW / 2 + divT / 2; // x-centres of the two vertical bay dividers
    const openL = -divX + divT / 2, openR = divX - divT / 2;

    put(out, 'enamel', [
      // flat overhanging top (flush at +hy against the wall, subtle 1.5 cm overhang at front & sides)
      ...kit.box(at, [-hx, hx], [-hy, hy], [topBot, h], white, {tuck: ['under'], skip: ['back'], broken: .003, seed: pal.seed}),
      // bottom deck / lower apron
      ...kit.box(at, [-bx, bx], [fy, by], [legH, deckTop], bodyWhite, {tuck: ['under'], skip: ['back'], broken: 0}),
      // upper drawer carcass (solid behind the 3 drawers)
      ...kit.box(at, [-bx, bx], [fy, by], [midTop, topBot], bodyWhite, {skip: ['under', 'back', 'top'], broken: 0}),
      // lower left & right enclosed bays (their inward faces form the shadowed walls of the open center cubby)
      ...kit.box(at, [-bx, openL], [fy, by], [deckTop, midTop], bodyWhite, {tuck: ['right'], skip: ['under', 'back', 'top'], broken: 0}),
      ...kit.box(at, [openR, bx], [fy, by], [deckTop, midTop], bodyWhite, {tuck: ['left'], skip: ['under', 'back', 'top'], broken: 0}),
      // center open bay: ceiling divider, darkened back panel, and adjustable middle shelf
      ...kit.board(at, [openL, openR], [fy, by], [midBot, midTop], white, {tuck: ['under'], skip: ['back', 'left', 'right', 'top']}),
      ...kit.board(at, [openL, openR], [by - .016, by], [deckTop, midBot], cubby, {tuck: ['front'], skip: ['back', 'left', 'right', 'top', 'under']}),
      ...kit.board(at, [openL, openR], [fy + .008, by - .016], [.338, .356], white, {tuck: ['under'], skip: ['back', 'left', 'right']}),
    ]);
    // 4 short square corner legs + 2 slightly recessed center support feet under the dividers
    for (const sx of [-1, 1]) {
      put(out, 'enamel', [
        ...kit.post(at, [sx * (bx - .018), fy + .018], [0, legH], .018, bodyWhite, {swapUv: false}),
        ...kit.post(at, [sx * (bx - .018), by - .018], [0, legH], .018, bodyWhite, {swapUv: false}),
        ...kit.post(at, [sx * divX, 0], [0, legH], .015, cubby, {swapUv: false}),
      ]);
    }
    // 3 equal upper Shaker drawers with centered crescent finger-pull cutouts
    const dGap = .005, dSpan = (2 * bx - 4 * dGap) / 3, dZ0 = midTop + .008, dZ1 = topBot - .008;
    const dStile = .034, dRail = .024, cutW = .044, cutD = .026;
    for (let k = 0; k < 3; k++) {
      const x0 = -bx + dGap + k * (dSpan + dGap), x1 = x0 + dSpan, mid = (x0 + x1) / 2;
      put(out, 'enamel', [
        // recessed flat center panel
        ...kit.board(at, [x0 + dStile, x1 - dStile], [fy - .007, fy], [dZ0 + dRail, dZ1 - dRail], panel, {skip: ['back', 'left', 'right', 'top', 'under']}),
        // left stile, right stile, and bottom rail
        ...kit.board(at, [x0, x0 + dStile], [fy - .016, fy], [dZ0, dZ1], white, {skip: ['back']}),
        ...kit.board(at, [x1 - dStile, x1], [fy - .016, fy], [dZ0, dZ1], white, {skip: ['back']}),
        ...kit.board(at, [x0 + dStile, x1 - dStile], [fy - .016, fy], [dZ0, dZ0 + dRail], white, {skip: ['back', 'left', 'right']}),
        // split top rail flanking the centered crescent finger-pull cutout
        ...kit.board(at, [x0 + dStile, mid - cutW], [fy - .016, fy], [dZ1 - dRail, dZ1], white, {skip: ['back', 'left']}),
        ...kit.board(at, [mid + cutW, x1 - dStile], [fy - .016, fy], [dZ1 - dRail, dZ1], white, {skip: ['back', 'right']}),
        // stepped shoulder cheeks forming the rounded crescent curve
        ...kit.board(at, [mid - cutW, mid - cutW * .56], [fy - .016, fy], [dZ1 - cutD * .96, dZ1 - cutD * .42], white, {skip: ['back']}),
        ...kit.board(at, [mid + cutW * .56, mid + cutW], [fy - .016, fy], [dZ1 - cutD * .96, dZ1 - cutD * .42], white, {skip: ['back']}),
        // shadowed crescent recess inside the pull notch
        ...kit.board(at, [mid - cutW, mid + cutW], [fy - .005, fy], [dZ1 - cutD, dZ1], notch, {skip: ['back', 'left', 'right', 'top', 'under']}),
      ]);
    }
    // 2 flanking lower Shaker doors with matte dark-charcoal vertical bar pulls on their inner stiles
    const doorZ0 = deckTop + .008, doorZ1 = midBot - .006, sw = .042;
    const doors = [
      {x0: -bx + dGap, x1: openL - .004, pullX: openL - .004 - sw * .52},
      {x0: openR + .004, x1: bx - dGap, pullX: openR + .004 + sw * .52},
    ];
    for (const {x0, x1, pullX} of doors) {
      put(out, 'enamel', [
        ...kit.board(at, [x0 + sw, x1 - sw], [fy - .007, fy], [doorZ0 + sw, doorZ1 - sw], panel, {skip: ['back', 'left', 'right', 'top', 'under']}),
        ...kit.board(at, [x0, x0 + sw], [fy - .016, fy], [doorZ0, doorZ1], white, {skip: ['back']}),
        ...kit.board(at, [x1 - sw, x1], [fy - .016, fy], [doorZ0, doorZ1], white, {skip: ['back']}),
        ...kit.board(at, [x0 + sw, x1 - sw], [fy - .016, fy], [doorZ0, doorZ0 + sw], white, {skip: ['back', 'left', 'right']}),
        ...kit.board(at, [x0 + sw, x1 - sw], [fy - .016, fy], [doorZ1 - sw, doorZ1], white, {skip: ['back', 'left', 'right']}),
      ]);
      // vertical rectangular matte-black bar pull with two short standoffs
      put(out, 'iron', [
        ...kit.board(at, [pullX - .006, pullX + .006], [fy - .034, fy - .022], [.315, .435], pull, {tuck: ['under']}),
        ...kit.board(at, [pullX - .005, pullX + .005], [fy - .022, fy - .015], [.326, .338], pull, {skip: ['front', 'back']}),
        ...kit.board(at, [pullX - .005, pullX + .005], [fy - .022, fy - .015], [.412, .424], pull, {skip: ['front', 'back']}),
      ]);
    }
    // Tidy lived-in study storage in the open center cubbies (zero added meshes/draw calls):
    // two flat cloth-bound books on the bottom cubby, and a small turned stoneware bowl on the upper cubby.
    const bookBase = kit.moved(at, [-.01, .01, deckTop], {turn: .05});
    put(out, 'cloth', [
      ...kit.box(bookBase, [-.125, .125], [-.095, .095], [0, .034], pal.blue(7, .06, .88), {skip: ['under'], broken: .003}),
      ...kit.box(kit.moved(bookBase, [.012, .006, .034], {turn: -.09}), [-.105, .105], [-.082, .082], [0, .028], pal.ochre(8, .06, .82), {skip: ['under'], broken: .003}),
    ]);
    const cubbyBowl = pal.colour([.82, .78, .71], 9, .03);
    put(out, 'china', kit.turned(at, [.02, .01], [
      [0, .356], [.048, .356], [.048, .356], [.076, .378], [.084, .418], [.078, .432], [.070, .432], [.064, .414], [.042, .372], [0, .370],
    ], lined(cubbyBowl, 6), {segments: 10, tile: STONE_TILE}));
    return out;
  },
  // A lush potted English ivy (Hedera helix) standing on the left of the floor cabinet, spilling trailing shoots over its
  // terracotta pot rim and sending organic leafy vines climbing up the back wall behind it.
  'potted-ivy'(kit, e, pal) {
    const [, hy] = e.parent ? halves(e.parent) : [.61, .175];
    const at = kit.placed(e), out = {};
    const cx = -.35, cy = .02, wallY = hy; // wall inner face sits at y = +hy
    // Warm terracotta pot with classic rolled collar rim (porcelain mesh) and dark humus soil (wood mesh).
    const clay = pal.colour([.68, .35, .21], 0, .05);
    const soil = pal.colour([.17, .12, .09], 1, .08);
    const potProf = [
      [0, 0], [.072, 0], [.072, 0], [.078, .022], [.098, .135], [.106, .142],
      [.106, .166], [.094, .166], [.089, .144], [0, .144],
    ];
    put(out, 'enamel', kit.turned(at, [cx, cy], potProf, lined(clay, 7), {segments: 10, tile: STONE_TILE}));
    // Rim-to-center profile faces upward (nz > 0) and sits strictly above the pot's 0.144 m inner ceramic bottom across its full radius.
    put(out, 'wood', kit.turned(at, [cx, cy], [[.088, .147], [.055, .152], [0, .155]], soil, {segments: 8}));

    // Climbing vines, trailing shoots, and lush 5-lobed ivy leaves in one light-weighed cloth (DoubleSide) BufferGeometry.
    const stemDark = pal.colour([.12, .24, .09], 2, .08);
    const stemYoung = pal.colour([.18, .33, .12], 3, .08);
    const leafTones = [
      pal.colour([.08, .22, .08], 4, .07),
      pal.colour([.11, .28, .10], 5, .07),
      pal.colour([.15, .34, .12], 6, .07),
      pal.colour([.20, .39, .14], 7, .07),
      pal.colour([.27, .46, .17], 8, .07), // fresh young shoot tips
    ];
    const wy = wallY - .013; // vines cling ~1.3 cm proud of the plaster wall
    // Organic, asymmetrical wall-climbing composition: lush upward and leftward sweep over the left half of the wall,
    // with one high graceful arch drifting gently right ABOVE the white orchid (keeping the orchid's sage backdrop calm and uncluttered).
    const climbVines = [
      // 1. Tall main S-curving vine weaving up above the terracotta pot
      {pts: [[cx, cy + .03, .145], [cx - .02, wy - .022, .25], [cx - .09, wy, .44], [cx - .02, wy, .70],
        [cx - .12, wy, .98], [cx - .05, wy, 1.24], [cx + .04, wy, 1.42]], r0: .0048, r1: .0020, step: .062},
      // 1a. High overarching tendril curving gracefully rightward ABOVE the white orchid's blooms
      {pts: [[cx - .08, wy, .90], [cx + .06, wy, 1.04], [cx + .22, wy, 1.15], [cx + .38, wy, 1.19], [cx + .48, wy, 1.12]], r0: .0034, r1: .0018, step: .058},
      // 1b. Upper-left offshoot fanning out from the tall main stem
      {pts: [[cx - .05, wy, .66], [cx - .20, wy, .78], [cx - .35, wy, .94], [cx - .44, wy, 1.12]], r0: .0034, r1: .0018, step: .058},
      // 2. Wide left-sweeping sinuous climber across the open sage wall left of the cabinet
      {pts: [[cx - .05, cy + .02, .148], [cx - .15, wy - .018, .24], [cx - .30, wy, .36], [cx - .46, wy, .54],
        [cx - .56, wy, .76], [cx - .64, wy, .96], [cx - .58, wy, 1.15]], r0: .0045, r1: .0020, step: .062},
      // 2a. Soft drooping side shoot on the far left
      {pts: [[cx - .44, wy, .52], [cx - .57, wy, .56], [cx - .68, wy - .008, .48], [cx - .73, wy - .014, .37]], r0: .0030, r1: .0018, step: .055},
      // 3. Mid-height leftward vine filling the lower-left transition off the pot
      {pts: [[cx - .04, cy + .03, .146], [cx - .14, wy - .012, .20], [cx - .28, wy, .25], [cx - .42, wy, .34], [cx - .50, wy, .44]], r0: .0036, r1: .0018, step: .055},
      // 4. Inner-right vertical climber rising neatly behind the pot's right shoulder (clear of the white orchid at x = +0.08)
      {pts: [[cx + .04, cy + .03, .145], [cx + .08, wy - .018, .26], [cx + .13, wy, .48], [cx + .08, wy, .72], [cx + .16, wy, .94]], r0: .0040, r1: .0018, step: .060},
    ];
    // 3 lush trailing shoots spilling over the terracotta pot rim and draping softly past the cabinet's front-left lip
    const trailVines = [
      {pts: [[cx - .03, cy - .03, .152], [cx - .08, cy - .095, .174], [cx - .11, -hy + .01, .112],
        [cx - .13, -hy - .014, .020], [cx - .14, -hy - .018, -.095]], r0: .0038, r1: .0018, step: .048},
      {pts: [[cx + .02, cy - .03, .152], [cx + .05, cy - .100, .170], [cx + .07, cy - .128, .095],
        [cx + .06, cy - .132, .025]], r0: .0035, r1: .0018, step: .048},
      {pts: [[cx - .05, cy, .152], [cx - .110, cy - .015, .170], [cx - .155, cy - .025, .095],
        [cx - .175, cy - .032, .022]], r0: .0035, r1: .0018, step: .048},
    ];

    put(out, 'cloth', kit.soup(at, ({poly, tube}) => {
      let leafId = 1;
      const rng = k => hash(pal.seed * 41 + k, 29);
      const addIvyLeaf = (pos, dir, outHint, size, tone, maxY = wallY - .004) => {
        const up = V.len(dir) > 1e-6 ? V.norm(dir) : [0, 0, 1];
        const ref = V.len(outHint) > 1e-6 ? V.norm(outHint) : [0, -1, 0];
        let right = V.cross(up, ref);
        if (V.len(right) < 1e-4) right = V.cross(up, [1, 0, 0]);
        right = V.norm(right);
        const fwd = V.norm(V.cross(right, up));
        // Classic 5-lobed English ivy (Hedera helix) star-heart silhouette with concave sinuses between lobe tips and subtle midrib fold
        const raw = [
          [0, .38, -.05],        // 0: midrib center (gently cupped)
          [0, .06, .01],         // 1: cordate base notch
          [-.42, .06, .05],      // 2: lower-left basal lobe tip
          [-.26, .28, .02],      // 3: left lower sinus (indented)
          [-.58, .54, .08],      // 4: upper-left lateral lobe tip
          [-.22, .64, .01],      // 5: left upper sinus (indented)
          [0, 1.04, -.06],       // 6: pointed central apex tip
          [.22, .64, .01],       // 7: right upper sinus (indented)
          [.58, .54, .08],       // 8: upper-right lateral lobe tip
          [.26, .28, .02],       // 9: right lower sinus (indented)
          [.42, .06, .05],       // 10: lower-right basal lobe tip
        ];
        const pts = raw.map(([u, v, w]) => {
          const p = V.add(V.add(V.add(pos, right, u * size), up, v * size), fwd, w * size);
          if (p[1] > maxY) p[1] = maxY; // never clip into the plaster wall
          return p;
        });
        const uvs = raw.map(([u, v]) => [(u + .6) * size / .3, v * size / .3]);
        const tris = [
          [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 6],
          [0, 6, 7], [0, 7, 8], [0, 8, 9], [0, 9, 10], [0, 10, 1],
        ];
        poly(pts, tris, tone, {nHint: [0, -1, .2], uvs});
      };

      const drawVine = (v, isWall) => {
        const samples = sampleSpline(v.pts, isWall ? 2 : 2);
        const radii = samples.map((_, i) => v.r0 + (v.r1 - v.r0) * (i / Math.max(1, samples.length - 1)));
        tube(samples, radii, isWall ? stemDark : stemYoung, {sides: 3, capStart: false, capEnd: true});
        let acc = .018, side = 1;
        const totalLen = polylineLength(samples);
        let walked = 0;
        for (let i = 1; i < samples.length; i++) {
          const seg = V.sub(samples[i], samples[i - 1]), sl = V.len(seg);
          if (sl < 1e-6) continue;
          const tan = V.scale(seg, 1 / sl);
          let distInSeg = acc;
          while (distInSeg <= sl) {
            const k = leafId++ * 13;
            const frac = (walked + distInSeg) / Math.max(totalLen, .01);
            const p = V.add(samples[i - 1], tan, distInSeg);
            const sgn = side; side = -side;
            const spread = .46 + .36 * rng(k + 1);
            const outward = isWall ? -.32 - .24 * rng(k + 2) : -.50 - .22 * rng(k + 2);
            const lDir = isWall
              ? V.norm([tan[0] * .62 + sgn * spread, outward, tan[2] * .62 + (rng(k + 3) - .42) * .36])
              : V.norm([tan[0] * .38 + sgn * .66, outward, tan[2] * .55 - .30]);
            const anchor = V.add(p, lDir, .005);
            const mature = 1 - .40 * frac;
            // Fuller, lusher mature ivy leaves (5–8 cm) tapering cleanly toward young shoots
            const size = (.050 + .030 * rng(k + 4)) * mature;
            const toneIdx = frac > .80 ? 4 : Math.min(3, Math.floor(rng(k + 5) * 4));
            addIvyLeaf(anchor, lDir, [sgn * .18, -1, .24], size, leafTones[toneIdx]);
            distInSeg += v.step * (.82 + .34 * rng(k + 6));
          }
          acc = distInSeg - sl;
          walked += sl;
        }
        const last = samples[samples.length - 1], prev = samples[samples.length - 2];
        const tipTan = V.norm(V.sub(last, prev));
        addIvyLeaf(last, V.norm([tipTan[0], -.30, tipTan[2]]), [0, -1, .22], .038, leafTones[4]);
      };

      for (const v of climbVines) drawVine(v, true);
      for (const v of trailVines) drawVine(v, false);

      // Lush bushy crown of leaves tucked densely around the terracotta pot rim
      for (let i = 0; i < 18; i++) {
        const k = (leafId++ * 17) + 99;
        const ang = (i / 18) * Math.PI * 2 + (rng(k) - .5) * .28;
        const r = .026 + .056 * rng(k + 1);
        const pos = [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, .150 + .028 * rng(k + 2)];
        const dir = V.norm([Math.cos(ang) * .85, Math.sin(ang) * .85, .28 + .42 * rng(k + 3)]);
        const size = .052 + .024 * rng(k + 4);
        addIvyLeaf(pos, dir, [Math.cos(ang) * .2, Math.sin(ang) * .2 - .5, .85], size, leafTones[Math.floor(rng(k + 5) * 4)]);
      }
    }, {tile: .35}));
    return out;
  },
  // A potted Phalaenopsis moth orchid on the right side of the floor cabinet: glazed ceramic cachepot, arching basal rosette
  // of broad glossy leaves, slender bamboo support stake, gracefully curving flower spike, sculptural 5-petal moth-shaped
  // blossoms with contrasting central labellum, and unopened buds. White (`study-orchid-white`) or light purple (`study-orchid-purple`).
  'moth-orchid'(kit, e, pal) {
    const isPurple = /purple/i.test(e.id) || (!/white/i.test(e.id) && (e.index || 0) % 2 === 1);
    const cx = isPurple ? .40 : .09, cy = isPurple ? -.01 : .01, rot = isPurple ? .18 : -.12;
    const baseAt = kit.moved(kit.placed(e), [cx, cy, 0], {turn: rot}), out = {};

    // Sleek glazed ceramic cachepot (soft celadon stoneware for white orchid, warm cream-linen glaze for purple orchid)
    const potCol = isPurple ? pal.colour([.92, .90, .85], 0, .025) : pal.colour([.75, .81, .78], 0, .025);
    const barkCol = pal.colour([.20, .14, .10], 1, .08);
    const stakeCol = pal.colour([.60, .50, .30], 2, .05);
    const potProf = [
      [0, 0], [.054, 0], [.054, 0], [.066, .028], [.072, .085], [.073, .122],
      [.066, .125], [.062, .112], [0, .112],
    ];
    put(out, 'enamel', kit.turned(baseAt, [0, 0], potProf, lined(potCol, 6), {segments: 10, tile: STONE_TILE}));
    put(out, 'wood', [
      // Rim-to-center profile faces upward (nz > 0) and sits strictly above the pot's 0.112 m inner ceramic bottom across its full radius.
      ...kit.turned(baseAt, [0, 0], [[.061, .114], [.040, .117], [0, .119]], barkCol, {segments: 8}),
      // slender bamboo support stake rising behind the lower flower spike
      ...kit.roll(baseAt, [-.008, .014, .114], [-.005, .018, isPurple ? .36 : .34], .0030, stakeCol, {sides: 4}),
    ]);

    // Botanical palette for leaves, stems, petals, contrasting labellum (lip), and buds
    const leafDark = pal.colour([.12, .29, .11], 3, .06);
    const leafMid = pal.colour([.16, .35, .14], 4, .06);
    const spikeCol = pal.colour([.14, .29, .12], 5, .06);
    const petalOuter = isPurple ? pal.colour([.83, .60, .93], 6, .035) : pal.colour([.98, .97, .95], 6, .016);
    const petalInner = isPurple ? pal.colour([.70, .46, .84], 7, .035) : pal.colour([.92, .91, .87], 7, .016);
    const lipCol = isPurple ? pal.colour([.58, .15, .54], 8, .04) : pal.colour([.96, .74, .12], 8, .04);
    const throatCol = isPurple ? pal.colour([.94, .78, .28], 9, .04) : pal.colour([.88, .42, .38], 9, .04);
    const budCol = isPurple ? pal.colour([.66, .48, .74], 10, .04) : pal.colour([.86, .91, .82], 10, .03);

    put(out, 'cloth', kit.soup(baseAt, ({poly, tube}) => {
      // 1. Basal rosette of 5 broad, fleshy, arching oblong Phalaenopsis leaves with crisp V-fold midrib
      const leaves = isPurple
        ? [[-2.35, .175, .054, .34], [-1.05, .190, .058, .28], [.22, .185, .056, .26], [1.55, .165, .050, .36], [2.75, .145, .046, .44]]
        : [[-2.60, .165, .052, .36], [-1.35, .188, .058, .27], [-.05, .182, .056, .28], [1.22, .168, .052, .34], [2.42, .142, .046, .42]];
      leaves.forEach(([ang, len, maxW, lift], li) => {
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const rx = -sa, ry = ca;
        const segs = 4, pts = [], uvs = [], tris = [];
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const reach = .010 + len * Math.sin(t * Math.PI * .54);
          const archZ = .112 + lift * len * Math.sin(t * Math.PI * .78) - .042 * t * t;
          const w = maxW * .5 * Math.sin(Math.pow(t, .72) * Math.PI);
          const vDip = .008 * Math.sin(t * Math.PI);
          const cx0 = ca * reach, cy0 = sa * reach;
          pts.push(
            [cx0 - rx * w, cy0 - ry * w, archZ + vDip],
            [cx0, cy0, archZ],
            [cx0 + rx * w, cy0 + ry * w, archZ + vDip],
          );
          uvs.push([0, t * len / .3], [.5 * maxW / .3, t * len / .3], [maxW / .3, t * len / .3]);
          if (s > 0) {
            const p = (s - 1) * 3, c = s * 3;
            tris.push([p, p + 1, c + 1], [p, c + 1, c], [p + 1, p + 2, c + 2], [p + 1, c + 2, c + 1]);
          }
        }
        poly(pts, tris, li % 2 === 0 ? leafDark : leafMid, {nHint: [0, 0, 1], uvs});
      });

      // 2. Sculptural 5-petal moth orchid blossom (3 sepals + 2 wide moth-wing lateral petals + 3-lobed central labellum)
      const addBloom = (pos, forward, upRef, scale) => {
        const fwd = V.norm(forward);
        let right = V.cross(fwd, upRef);
        if (V.len(right) < 1e-4) right = V.cross(fwd, [0, 0, 1]);
        right = V.norm(right);
        const up = V.norm(V.cross(right, fwd));
        const atBloom = (u, v, w) => V.add(V.add(V.add(pos, right, u * scale), up, v * scale), fwd, w * scale);

        // Lean 7-vertex / 5-triangle rounded oval/wing petal with soft forward cup
        const addPetal = (angle, len, wid, cup, zBack, cols) => {
          const ca = Math.cos(angle), sa = Math.sin(angle);
          const pu = (x, y) => x * ca - y * sa, pv = (x, y) => x * sa + y * ca;
          const local = [
            [0, .04, zBack],                           // 0: narrow base
            [-wid * .85, len * .38, zBack + cup * .7], // 1: mid-left
            [-wid * .62, len * .88, zBack + cup * .8], // 2: upper-left
            [0, len, zBack + cup * .5],                // 3: rounded apex
            [wid * .62, len * .88, zBack + cup * .8],  // 4: upper-right
            [wid * .85, len * .38, zBack + cup * .7],  // 5: mid-right
            [0, len * .48, zBack + cup * .2],          // 6: petal heart
          ];
          const pts = local.map(([x, y, z]) => atBloom(pu(x, y), pv(x, y), z));
          const uvs = local.map(([x, y]) => [(x + 1) * scale / .25, y * scale / .25]);
          const vertCols = local.map((_, i) => i === 0 || i === 6 ? cols[1] : cols[0]);
          const tris = [[6, 0, 1], [6, 1, 2], [6, 2, 3], [6, 3, 4], [6, 4, 5], [6, 5, 0]];
          poly(pts, tris, vertCols, {nHint: fwd, uvs});
        };

        // Dorsal sepal (top upright) + 2 lower lateral sepals (behind the wide moth wings)
        addPetal(0, .92, .44, .12, -.05, [petalOuter, petalInner]);
        addPetal(2.44, .84, .38, .10, -.07, [petalOuter, petalInner]);
        addPetal(-2.44, .84, .38, .10, -.07, [petalOuter, petalInner]);
        // 2 wide rounded "moth-wing" lateral petals (iconic Phalaenopsis silhouette, slightly forward of sepals)
        addPetal(1.36, 1.02, .68, .18, .03, [petalOuter, petalInner]);
        addPetal(-1.36, 1.02, .68, .18, .03, [petalOuter, petalInner]);

        // Protruding 3-lobed central labellum (lip) + bright throat crest
        const lipPts = [
          atBloom(0, .02, .05),
          atBloom(-.23, -.04, .22),
          atBloom(-.14, -.34, .26),
          atBloom(0, -.54, .18),
          atBloom(.14, -.34, .26),
          atBloom(.23, -.04, .22),
          atBloom(0, -.18, .30),
        ];
        poly(lipPts, [[6, 0, 1], [6, 1, 2], [6, 2, 3], [6, 3, 4], [6, 4, 5], [6, 5, 0]], lipCol, {nHint: fwd});
        const thPts = [
          atBloom(0, .14, .16), atBloom(-.10, -.02, .20), atBloom(0, -.12, .24), atBloom(.10, -.02, .20),
        ];
        poly(thPts, [[0, 1, 2], [0, 2, 3]], throatCol, {nHint: fwd});
      };

      // Plump unopened teardrop bud near the arching spike tip
      const addBud = (pos, dir, size) => {
        const d = V.norm(dir);
        const r1 = V.norm(V.cross(d, Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0]));
        const r2v = V.norm(V.cross(d, r1));
        const base = pos, tip = V.add(pos, d, size * 1.45), mid = V.add(pos, d, size * .62), rad = size * .52;
        const ring = [0, 1, 2, 3].map(k => {
          const a = k * Math.PI / 2;
          return V.add(V.add(mid, r1, Math.cos(a) * rad), r2v, Math.sin(a) * rad);
        });
        const pts = [base, ...ring, tip], tris = [];
        for (let k = 0; k < 4; k++) { const kn = (k + 1) % 4; tris.push([0, 1 + kn, 1 + k], [5, 1 + k, 1 + kn]); }
        poly(pts, tris, budCol);
      };

      // 3. Gracefully arching main flower spike (and secondary branch on the light purple orchid)
      const drawSpike = (ctrl, bloomTs, budTs, archSign) => {
        const samples = sampleSpline(ctrl, 3);
        const radii = samples.map((_, i) => .0038 - .0019 * (i / Math.max(1, samples.length - 1)));
        tube(samples, radii, spikeCol, {sides: 4, capStart: false, capEnd: true});
        const sampleAt = t => {
          const f = Math.max(0, Math.min(1, t)) * (samples.length - 1);
          const i = Math.min(samples.length - 2, Math.floor(f)), a = f - i;
          const p = V.add(samples[i], V.sub(samples[i + 1], samples[i]), a);
          const tan = V.norm(V.sub(samples[i + 1], samples[i]));
          return {p, tan};
        };
        bloomTs.forEach(([t, side, sc], bi) => {
          const {p} = sampleAt(t);
          const pedDir = V.norm([side * .50 + archSign * .12, -.82, .12 - bi * .03]);
          const bPos = V.add(p, pedDir, .022);
          tube([p, bPos], [.0020, .0015], spikeCol, {sides: 3, capStart: false, capEnd: false});
          const faceFwd = V.norm([side * .30 + archSign * .08, -.94, -.14 - .025 * bi]);
          addBloom(bPos, faceFwd, [0, 0, 1], sc);
        });
        budTs.forEach(([t, side, sz]) => {
          const {p, tan} = sampleAt(t);
          const dir = V.norm([tan[0] * .6 + side * .35, -.55, tan[2] * .6 - .25]);
          const bPos = V.add(p, dir, .012);
          tube([p, bPos], [.0016, .0012], spikeCol, {sides: 3, capStart: false, capEnd: false});
          addBud(bPos, dir, sz);
        });
      };

      if (!isPurple) {
        // White moth orchid: graceful fountain arch leaning gently left-forward, 6 crisp blooms + 2 buds
        drawSpike(
          [[0, .008, .112], [-.004, .012, .27], [-.014, .006, .41], [-.048, -.032, .495], [-.108, -.072, .505], [-.162, -.100, .462]],
          [[.46, 1, .044], [.55, -1, .045], [.64, 1, .044], [.73, -1, .042], [.82, 1, .040], [.90, -1, .037]],
          [[.95, 1, .015], [.99, -.4, .011]],
          -1,
        );
      } else {
        // Light purple moth orchid: slightly taller arch leaning gently right-forward, 6 main blooms + 2 side-branch blooms + 3 buds
        drawSpike(
          [[0, .008, .112], [.005, .014, .28], [.018, .008, .44], [.058, -.026, .535], [.122, -.068, .548], [.178, -.098, .502]],
          [[.44, -1, .045], [.53, 1, .046], [.62, -1, .045], [.71, 1, .043], [.80, -1, .041], [.89, 1, .038]],
          [[.95, -1, .015], [.99, .3, .011]],
          1,
        );
        // Short graceful secondary branch off the mid-stem with 2 extra lavender blooms + 1 bud
        drawSpike(
          [[.012, .010, .36], [-.032, -.018, .420], [-.078, -.048, .435], [-.108, -.068, .410]],
          [[.52, -1, .040], [.78, 1, .037]],
          [[.96, -.4, .012]],
          -1,
        );
      }
    }, {tile: .30}));
    return out;
  },
  // A tabletop terrestrial globe of the Earth on a turned walnut pedestal with a 23.5°-tilted brass half-meridian arc.
  // Sits in its reserved shelf pocket when placed on a bookshelf (or on top of any other parent).
  globe(kit, e, pal) {
    const at = shelfSlotFrame(kit, e, 'globe'), out = {};
    const walnut = pal.walnut(0, .06, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.08);
    const brassDark = pal.surface('brass', 2, .04, .78);
    const R = .100, Rm = .112, cz = .194, tilt = 23.5 * Math.PI / 180;
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const rotTilt = ([x, y, z]) => [x * ct + z * st, y, cz - x * st + z * ct];

    // 1. Turned walnut wood pedestal base with stepped ogee foot and tapered column (z = 0..0.072)
    put(out, 'wood', kit.turned(at, [0, 0], [
      [0, 0], [.066, 0], [.066, 0], [.066, .011], [.054, .020],
      [.028, .030], [.016, .048], [.024, .064], [.022, .072], [0, .072],
    ], walnut, {segments: 10, swapUv: true}));

    // 2. Gleaming brass meridian cradle collar, tilted 23.5° half-meridian C-arc, polar axis pins, and north pole finial
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Half-meridian ring sweeping from south pole (-π/2) through bottom pedestal clasp around +x to north pole (+π/2)
      const arcPts = [], steps = 14;
      for (let i = 0; i <= steps; i++) {
        const a = -Math.PI / 2 + Math.PI * (i / steps);
        arcPts.push(rotTilt([Rm * Math.cos(a), 0, Rm * Math.sin(a)]));
      }
      tube(arcPts, .0055, brass, {sides: 5, capStart: true, capEnd: true});
      // Polar axis pins piercing from the meridian ends into Earth's south and north poles + small brass finial at north pole
      tube([rotTilt([0, 0, -Rm - .003]), rotTilt([0, 0, -R + .004])], [.0035, .0030], brassDark, {sides: 5, capStart: true, capEnd: false});
      tube([rotTilt([0, 0, R - .004]), rotTilt([0, 0, Rm + .009])], [.0030, .0042], brass, {sides: 5, capStart: false, capEnd: true});
      // Meridian pedestal collar & clasp supporting the lowest arc point at [0, 0, cz - Rm]
      tube([[0, 0, .070], [0, 0, .077], [0, 0, cz - Rm + .002]], [.021, .014, .007], brassDark, {sides: 8, capStart: false, capEnd: true});
    }, {tile: .25}));

    // 3. Glossy satin lacquered Earth sphere (porcelain bucket) with recognizable continents, oceans, and polar ice caps
    const earthPalette = {
      ice:       pal.colour([.86, .88, .90], 4, .016),
      ocean:     pal.colour([.10, .28, .54], 5, .016),
      coast:     pal.colour([.17, .39, .62], 6, .016),
      greenland: pal.colour([.76, .80, .79], 7, .016),
      arid:      pal.colour([.66, .56, .35], 8, .016),
      tundra:    pal.colour([.46, .54, .40], 9, .016),
      tropics:   pal.colour([.19, .43, .19], 10, .016),
      temperate: pal.colour([.28, .49, .24], 11, .016),
    };
    put(out, 'china', kit.soup(at, ({poly}) => {
      const nLon = 28, nLat = 14, colsCount = nLon + 1;
      const pts = [], uvs = [], cols = [];
      const pushEarth = (lat, lon, uOverride = null) => {
        const cl = Math.cos(lat), sl = Math.sin(lat);
        const p = rotTilt([R * cl * Math.cos(lon), R * cl * Math.sin(lon), R * sl]);
        const latDeg = lat * 180 / Math.PI;
        let lonDeg = (lon * 180 / Math.PI + 70) % 360;
        if (lonDeg > 180) lonDeg -= 360;
        if (lonDeg < -180) lonDeg += 360;
        pts.push(p);
        uvs.push([uOverride ?? (lon / (2 * Math.PI)), (lat + Math.PI / 2) / Math.PI]);
        cols.push(earthPalette[earthBiome(latDeg, lonDeg)]);
      };
      // Intermediate latitude rings with duplicated seam column (i = 0..nLon, U = 0..1) so no triangle wraps across U = 0..1.
      for (let j = 1; j < nLat; j++) {
        const lat = -Math.PI / 2 + Math.PI * (j / nLat);
        for (let i = 0; i <= nLon; i++) pushEarth(lat, (2 * Math.PI * i) / nLon, i / nLon);
      }
      const ringIdx = (j, i) => (j - 1) * colsCount + i;
      const tris = [];
      for (let j = 1; j < nLat - 1; j++) {
        for (let i = 0; i < nLon; i++) {
          const a = ringIdx(j, i), b = ringIdx(j, i + 1), c = ringIdx(j + 1, i + 1), d = ringIdx(j + 1, i);
          tris.push([a, b, c], [a, c, d]);
        }
      }
      // One south-pole and one north-pole vertex per wedge with midpoint U so polar triangles keep consistent texture scale.
      for (let i = 0; i < nLon; i++) {
        const uMid = (i + .5) / nLon, lonMid = 2 * Math.PI * uMid;
        const sIdx = pts.length;
        pushEarth(-Math.PI / 2, lonMid, uMid);
        tris.push([sIdx, ringIdx(1, i + 1), ringIdx(1, i)]);
        const nIdx = pts.length;
        pushEarth(Math.PI / 2, lonMid, uMid);
        tris.push([nIdx, ringIdx(nLat - 1, i), ringIdx(nLat - 1, i + 1)]);
      }
      poly(pts, tris, cols, {uvs});
    }, {tile: STONE_TILE}));
    return out;
  },
  // An antique Victorian brass and japanned-iron compound microscope: horseshoe foot, substage gimbal mirror, black specimen stage
  // with glass slide & clips, curved brass C-arm, tilted brass optical body tube, dual knurled focusing wheels, and triple-objective nosepiece.
  microscope(kit, e, pal) {
    const at = shelfSlotFrame(kit, e, 'microscope'), out = {};
    const iron = pal.surface('iron', 0, .03, 1.0);
    const ironMid = pal.surface('iron', 1, .03, 1.45);
    const brass = pal.surface('brass', 2, .04, 1.02);
    const brassBright = pal.surface('brass', 3, .04, 1.18);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const glass = pal.colour([.76, .86, .92], 5, .015);
    const mirrorCol = pal.colour([.88, .92, .95], 6, .012);
    const stain = pal.colour([.64, .22, .32], 7, .02);

    // Optical axis tilted back 11° from vertical so the eyepiece leans slightly toward +y and objectives aim cleanly at the stage slide
    const tilt = .19, u = [0, Math.sin(tilt), Math.cos(tilt)], fwd = [0, -Math.cos(tilt), Math.sin(tilt)];
    const P0 = [0, -.020, .165];
    const along = (s, dFwd = 0, dx = 0) => [P0[0] + dx, P0[1] + u[1] * s + fwd[1] * dFwd, P0[2] + u[2] * s + fwd[2] * dFwd];

    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      // 1. Heavy japanned-iron horseshoe base (open U pointing toward -y)
      const hsPts = [];
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (i / 8);
        hsPts.push([.044 * Math.cos(a), .010 + .044 * Math.sin(a), .010]);
      }
      tube([[.044, -.058, .010], ...hsPts, [-.044, -.058, .010]], .0105, iron, {sides: 5, capStart: true, capEnd: true});
      soupBox(poly, [-.024, .024], [.018, .054], [0, .024], iron, {skip: ['under'], tile: .25});

      // 2. Upright brass pillar and inclination pivot joint
      tube([[0, .036, .020], [0, .036, .092]], [.011, .010], brass, {sides: 6, capStart: false, capEnd: true});
      tube([[-.022, .036, .092], [.022, .036, .092]], [.011, .011], brassDark, {sides: 6, capStart: true, capEnd: true});

      // 3. Substage mirror stem & curved brass gimbal yoke
      tube([[0, .032, .062], [0, -.018, .050], [0, -.020, .058]], [.004, .0035, .0035], brassDark, {sides: 4, capStart: false, capEnd: true});
      tube([[-.021, -.020, .068], [-.016, -.020, .052], [0, -.020, .048], [.016, -.020, .052], [.021, -.020, .068]], .0028, brass, {sides: 4, capStart: true, capEnd: true});
      const mNorm = V.norm([0, -.70, .71]), mBack = V.add([0, -.020, .066], mNorm, -.003);
      tube([mBack, [0, -.020, .066]], [.019, .020], brass, {sides: 8, capStart: true, capEnd: false});

      // 4. Square black japanned specimen stage + brass spring slide clips + condenser collar underneath
      soupBox(poly, [-.045, .045], [-.064, .024], [.114, .122], iron, {tile: .25});
      soupBox(poly, [-.018, .018], [.020, .042], [.110, .122], ironMid, {tile: .25});
      tube([[0, -.020, .098], [0, -.020, .114]], [.016, .018], ironMid, {sides: 6, capStart: true, capEnd: false});
      for (const sx of [-1, 1]) {
        tube([[sx * .034, .006, .124], [sx * .026, -.016, .127], [sx * .018, -.022, .126]], .0018, brassBright, {sides: 3, capStart: true, capEnd: true});
      }

      // 5. Graceful curved brass C-arm sweeping behind the stage up to the body tube carrier
      const armPts = sampleSpline([
        [0, .036, .092], [0, .058, .135], [0, .054, .186], [0, .024, .225], along(.064, -.020),
      ], 2);
      tube(armPts, armPts.map((_, i) => .0105 - .002 * (i / (armPts.length - 1))), brass, {sides: 5, capStart: false, capEnd: true});

      // 6. Tilted optical brass body tube, rack housing, drawtube, and ocular eyepiece
      tube([along(.008), along(.104)], [.017, .017], brassBright, {sides: 8, capStart: true, capEnd: true});
      tube([along(.010), along(.017)], [.019, .019], brassDark, {sides: 8, capStart: true, capEnd: true});
      tube([along(.097), along(.104)], [.019, .019], brassDark, {sides: 8, capStart: true, capEnd: true});
      tube([along(.022, -.020), along(.094, -.020)], [.006, .006], brassDark, {sides: 4, capStart: true, capEnd: true});
      tube([along(.104), along(.132)], [.0125, .0125], brass, {sides: 8, capStart: false, capEnd: true});
      tube([along(.132), along(.144)], [.0145, .0175], iron, {sides: 8, capStart: true, capEnd: true});
      tube([along(.144), along(.148)], [.0180, .0175], brassBright, {sides: 8, capStart: false, capEnd: true});

      // 7. Prominent dual knurled brass coarse-focus wheels + smaller fine-focus wheels
      const cf = along(.060, -.025);
      tube([[cf[0] - .036, cf[1], cf[2]], [cf[0] + .036, cf[1], cf[2]]], .005, brassDark, {sides: 5, capStart: false, capEnd: false});
      for (const sx of [-1, 1]) {
        tube([[cf[0] + sx * .030, cf[1], cf[2]], [cf[0] + sx * .040, cf[1], cf[2]]], [.0175, .0175], brassBright, {sides: 8, capStart: true, capEnd: true});
      }
      const ff = [0, .048, .195];
      tube([[ff[0] - .022, ff[1], ff[2]], [ff[0] + .022, ff[1], ff[2]]], .0035, brassDark, {sides: 4, capStart: false, capEnd: false});
      for (const sx of [-1, 1]) {
        tube([[ff[0] + sx * .018, ff[1], ff[2]], [ff[0] + sx * .025, ff[1], ff[2]]], [.010, .010], brass, {sides: 6, capStart: true, capEnd: true});
      }

      // 8. Revolving nosepiece turret + 3 brass objective lenses
      tube([along(-.006), along(.008)], [.021, .022], ironMid, {sides: 8, capStart: true, capEnd: true});
      tube([along(-.006), along(-.028), along(-.035)], [.0068, .0060, .0042], brassBright, {sides: 6, capStart: false, capEnd: true});
      for (const [dx, dy, len] of [[-.012, -.010, .024], [.012, -.010, .019]]) {
        const base = along(-.005, 0, dx);
        const dir = V.norm([dx * 1.4, dy * 1.4 - u[1], -u[2]]);
        tube([base, V.add(base, dir, len)], [.0062, .0045], brass, {sides: 5, capStart: false, capEnd: true});
      }
    }, {tile: .25}));

    // 9. Glass components on porcelain bucket: silvered substage mirror face, glass specimen slide with stained specimen, and ocular lens
    put(out, 'china', kit.soup(at, ({poly, tube}) => {
      const mNorm = V.norm([0, -.70, .71]);
      tube([[0, -.020, .066], V.add([0, -.020, .066], mNorm, .0025)], [.0175, .0175], mirrorCol, {sides: 8, capStart: false, capEnd: true});
      soupBox(poly, [-.030, .030], [-.031, -.009], [.122, .1248], glass, {skip: ['under'], tile: STONE_TILE});
      soupBox(poly, [-.006, .006], [-.025, -.015], [.1248, .1258], stain, {skip: ['under'], tile: STONE_TILE});
      tube([along(.147), along(.1495)], [.012, .011], glass, {sides: 6, capStart: false, capEnd: true});
    }, {tile: STONE_TILE}));
    return out;
  },
  // A navigational brass sextant displayed upright on a compact walnut easel cradle: 60° brass lattice A-frame, curved graduated
  // arc limb with inlaid silvered scale, pivoting index arm with vernier clamp & micrometer drum, index & horizon mirrors,
  // colored ruby/emerald sun-filter shades, brass sighting telescope, and rear turned walnut handle.
  sextant(kit, e, pal) {
    const baseAt = shelfSlotFrame(kit, e, 'sextant'), out = {};
    const walnut = pal.walnut(0, .06, 1.05);
    const walnutDark = pal.walnut(1, .05, .82);
    const brass = pal.surface('brass', 2, .04, 1.04);
    const brassBright = pal.surface('brass', 3, .04, 1.20);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const scaleSilver = pal.colour([.92, .90, .84], 5, .014);
    const mirrorCol = pal.colour([.86, .91, .95], 6, .012);
    const rubyCol = pal.colour([.68, .11, .11], 7, .02);
    const emeraldCol = pal.colour([.11, .52, .20], 8, .02);

    // 1. Compact walnut display cradle plinth resting on the shelf (z = 0..0.048)
    put(out, 'wood', kit.soup(baseAt, ({poly}) => {
      soupBox(poly, [-.074, .074], [-.040, .040], [0, .016], walnut, {skip: ['under'], tile: .35});
      soupBox(poly, [-.066, .066], [-.033, .033], [.016, .022], walnutDark, {skip: ['under'], tile: .35});
      for (const sx of [-1, 1]) {
        soupBox(poly, [sx * .050 - .009, sx * .050 + .009], [-.022, .018], [.022, .048], walnut, {skip: ['under'], tile: .35});
        soupBox(poly, [sx * .050 - .009, sx * .050 + .009], [-.026, -.016], [.040, .055], walnutDark, {skip: ['under'], tile: .35});
      }
    }, {tile: .35}));

    // Tilted sextant plane (leans gently back 11° so the ornate brass face looks slightly upward into the room)
    const sexAt = kit.moved(baseAt, [0, -.004, .038], {tilt: -.19});
    const apexZ = .192, R = .190, Rin = .172, halfAng = 30 * Math.PI / 180;
    const scaleHalf = halfAng - 2 * Math.PI / 180;
    const arcPt = (r, a, y = 0) => [r * Math.sin(a), y, apexZ - r * Math.cos(a)];
    const idxAng = 14 * Math.PI / 180;

    // 2. Rear turned walnut handle mounted behind the brass frame
    put(out, 'wood', kit.soup(sexAt, ({tube}) => {
      tube([[0, .034, .068], [0, .038, .102], [0, .034, .136]], [.009, .012, .009], walnutDark, {sides: 6, capStart: true, capEnd: true});
    }, {tile: .3}));

    // 3. Brass lattice A-frame, curved graduated limb, index arm, vernier clamp, mirror housings, and sighting telescope
    put(out, 'brass', kit.soup(sexAt, ({poly, tube}) => {
      // Curved 60° brass arc limb (sweeping −30° to +30° around bottom of sector, shared-vertex strip)
      const nArc = 12, outer = [], inner = [];
      for (let i = 0; i <= nArc; i++) {
        const a = -halfAng + (2 * halfAng * i) / nArc;
        outer.push(arcPt(R, a, 0));
        inner.push(arcPt(Rin, a, 0));
      }
      soupArcBand(poly, inner, outer, -.0045, .0045, brass, {tile: .25});

      // Outer radial brass A-frame arms + concentric mid-arc brace + interior triangular lattice struts
      const apex = [0, 0, apexZ];
      for (const sgn of [-1, 1]) {
        tube([apex, arcPt(R - .004, sgn * halfAng)], [.0055, .0055], brass, {sides: 5, capStart: true, capEnd: true});
      }
      const midBrace = [];
      for (let i = 0; i <= 10; i++) midBrace.push(arcPt(.116, -halfAng + (2 * halfAng * i) / 10));
      tube(midBrace, .0042, brass, {sides: 5, capStart: false, capEnd: false});
      for (const sgn of [-1, 1]) {
        const aIn = sgn * halfAng * .4;
        tube([apex, arcPt(.116, aIn)], .0038, brassDark, {sides: 4, capStart: false, capEnd: false});
        tube([arcPt(.116, aIn), arcPt(Rin + .004, sgn * halfAng * .7)], .0036, brassDark, {sides: 4, capStart: false, capEnd: false});
        tube([arcPt(.116, aIn), arcPt(Rin + .004, 0)], .0036, brassDark, {sides: 4, capStart: false, capEnd: false});
      }
      for (const hz of [.074, .130]) tube([[0, .004, hz], [0, .034, hz]], .0035, brassDark, {sides: 4, capStart: false, capEnd: false});

      // Central apex brass pivot hub
      tube([[0, -.011, apexZ], [0, .009, apexZ]], [.018, .018], brassBright, {sides: 8, capStart: true, capEnd: true});

      // Pivoting brass index arm sweeping down across the graduated limb at +14° + vernier clamp shoe & micrometer drum
      const idxDir = [Math.sin(idxAng), 0, -Math.cos(idxAng)];
      const idxPerp = [Math.cos(idxAng), 0, Math.sin(idxAng)];
      tube([[0, -.009, apexZ], arcPt(R + .012, idxAng, -.009)], [.0085, .0065], brassBright, {sides: 5, capStart: false, capEnd: true});
      const clampCenter = arcPt(R + .006, idxAng, -.008);
      const cL = V.add(clampCenter, idxPerp, -.016), cR = V.add(clampCenter, idxPerp, .016);
      tube([cL, cR], [.007, .007], brassDark, {sides: 5, capStart: true, capEnd: true});
      tube([cR, V.add(cR, idxPerp, .014)], [.0055, .0055], brassBright, {sides: 6, capStart: false, capEnd: true});
      tube([clampCenter, V.add(clampCenter, idxDir, .016)], [.0035, .003], brass, {sides: 4, capStart: false, capEnd: true});

      // Index & horizon mirror brass housings
      soupBox(poly, [-.015, .015], [-.027, -.011], [apexZ - .011, apexZ + .013], brassDark, {tile: .25});
      const hm = arcPt(.092, -halfAng, -.016);
      soupBox(poly, [hm[0] - .011, hm[0] + .011], [-.025, -.005], [hm[2] - .011, hm[2] + .011], brassDark, {tile: .25});

      // Brass rims for the 3 colored sun-filter shade discs between index & horizon mirrors
      for (const [k, t] of [[0, .36], [1, .50], [2, .64]]) {
        const sp = [hm[0] * t - .004, -.016, apexZ + (hm[2] - apexZ) * t];
        tube([[sp[0] - .004, sp[1], sp[2]], [sp[0] + .004, sp[1], sp[2]]], .0085, k % 2 ? brass : brassDark, {sides: 6, capStart: true, capEnd: true});
        tube([[sp[0], -.004, sp[2]], [sp[0], sp[1], sp[2]]], .002, brassDark, {sides: 3, capStart: false, capEnd: false});
      }

      // Brass sighting telescope mounted in a collar on the right radial arm, aiming across toward the horizon mirror
      const tc = arcPt(.094, halfAng, -.016);
      const tAxis = V.norm(V.sub(hm, tc));
      const eyeEnd = V.add(tc, tAxis, -.050), objEnd = V.add(tc, tAxis, .054);
      tube([[tc[0], -.004, tc[2]], tc], .0045, brassDark, {sides: 5, capStart: false, capEnd: false});
      tube([V.add(tc, tAxis, -.006), V.add(tc, tAxis, .006)], .014, brassDark, {sides: 8, capStart: true, capEnd: true});
      tube([eyeEnd, V.add(tc, tAxis, -.026), objEnd], [.0075, .0105, .0125], brassBright, {sides: 8, capStart: true, capEnd: true});
      tube([objEnd, V.add(objEnd, tAxis, .008)], [.0125, .0140], brassDark, {sides: 8, capStart: false, capEnd: true});
    }, {tile: .25}));

    // 4. Porcelain/glass accents: inlaid silvered degree scale arc (front face only, inset from halfAng), reflective index & horizon mirrors, ruby/emerald sun-filter discs, and telescope lens
    put(out, 'china', kit.soup(sexAt, ({poly, tube}) => {
      const nArc = 12, sOuter = [], sInner = [];
      for (let i = 0; i <= nArc; i++) {
        const a = -scaleHalf + (2 * scaleHalf * i) / nArc;
        sOuter.push(arcPt(R - .003, a, 0));
        sInner.push(arcPt(Rin + .004, a, 0));
      }
      soupArcBand(poly, sInner, sOuter, -.0062, -.0045, scaleSilver, {frontOnly: true, tile: STONE_TILE});

      soupBox(poly, [-.012, .012], [-.0285, -.0265], [apexZ - .008, apexZ + .010], mirrorCol, {skip: ['back'], tile: STONE_TILE});
      const hm = arcPt(.092, -halfAng, -.016);
      soupBox(poly, [hm[0] - .008, hm[0] + .008], [-.0262, -.0245], [hm[2] - .008, hm[2] + .008], mirrorCol, {skip: ['back'], tile: STONE_TILE});

      for (const [, t, col] of [[0, .36, rubyCol], [1, .50, emeraldCol], [2, .64, rubyCol]]) {
        const sp = [hm[0] * t - .004, -.016, apexZ + (hm[2] - apexZ) * t];
        tube([[sp[0] - .005, sp[1], sp[2]], [sp[0] + .005, sp[1], sp[2]]], .0068, col, {sides: 6, capStart: true, capEnd: true});
      }
      const tc = arcPt(.094, halfAng, -.016);
      const tAxis = V.norm(V.sub(hm, tc));
      const lens = V.add(tc, tAxis, .060);
      tube([lens, V.add(lens, tAxis, .003)], [.0105, .0105], mirrorCol, {sides: 6, capStart: false, capEnd: true});
    }, {tile: STONE_TILE}));
    return out;
  },
  // A craftsman museum display pedestal: stepped walnut plinth, four-sided recessed gallery column, engraved brass plaque,
  // brass capital molding band, overhanging display deck, and a deep maritime-green velvet top pad.
  pedestal(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const body = pal.darkOak(1, .06, .88);
    const stile = pal.darkOak(2, .05, .96);
    const recess = pal.walnut(3, .05, .74);
    const brass = pal.surface('brass', 4, .04, 1.06);
    const brassDark = pal.surface('brass', 5, .04, .78);
    const velvet = pal.colour([.09, .24, .17], 6, .04);
    const sx0 = hx - .105, sy0 = hy - .082; // gallery column half-extents inside overhanging plinth & top deck
    const zBase = h * .118, zCap = h * .882;

    // 1. Stepped walnut & dark-oak plinth base, paneled shaft, molded capital, and overhanging top deck
    put(out, 'wood', [
      // lower plinth, cove step, and base fillet
      ...kit.box(at, [-hx + .005, hx - .005], [-hy + .005, hy - .005], [0, h * .055], walnut, {skip: ['under'], broken: .003, seed: pal.seed}),
      ...kit.box(at, [-hx + .040, hx - .040], [-hy + .035, hy - .035], [h * .055, h * .095], body, {skip: ['under'], broken: .003, seed: pal.seed + 1}),
      ...kit.box(at, [-hx + .072, hx - .072], [-hy + .058, hy - .058], [h * .095, zBase], walnut, {skip: ['under'], broken: .002, seed: pal.seed + 2}),
      // main rectangular gallery shaft
      ...kit.box(at, [-sx0, sx0], [-sy0, sy0], [zBase, zCap], body, {skip: ['under', 'top'], broken: 0}),
      // molded necking collar, flared frieze, and overhanging top slab
      ...kit.box(at, [-hx + .070, hx - .070], [-hy + .056, hy - .056], [zCap, h * .918], walnut, {tuck: ['under'], broken: .002, seed: pal.seed + 3}),
      ...kit.box(at, [-hx + .034, hx - .034], [-hy + .030, hy - .030], [h * .930, h * .962], body, {tuck: ['under'], broken: .002, seed: pal.seed + 4}),
      ...kit.box(at, [-hx, hx], [-hy, hy], [h * .962, h - .002], walnut, {tuck: ['under'], broken: .003, seed: pal.seed + 5}),
    ]);

    // Proud corner stiles, top/bottom rails, and recessed dark vertical panels on all four shaft faces in one soup
    put(out, 'wood', kit.soup(at, ({poly}) => {
      const z0 = zBase, z1 = zCap, rz = .040, sw = .032;
      // front (-y) and back (+y) faces
      for (const sy of [-1, 1]) {
        const yIn = sy * sy0, yOut = sy * (sy0 + .007);
        const ys = sy < 0 ? [yOut, yIn] : [yIn, yOut];
        const yRec = sy < 0 ? [yIn - .0015, yIn] : [yIn, yIn + .0015];
        soupBox(poly, [-sx0, -sx0 + sw], ys, [z0, z1], stile, {skip: [sy < 0 ? 'back' : 'front'], tile: .45});
        soupBox(poly, [sx0 - sw, sx0], ys, [z0, z1], stile, {skip: [sy < 0 ? 'back' : 'front'], tile: .45});
        soupBox(poly, [-sx0 + sw, sx0 - sw], ys, [z0, z0 + rz], stile, {skip: [sy < 0 ? 'back' : 'front'], tile: .45});
        soupBox(poly, [-sx0 + sw, sx0 - sw], ys, [z1 - rz, z1], stile, {skip: [sy < 0 ? 'back' : 'front'], tile: .45});
        soupBox(poly, [-sx0 + sw, sx0 - sw], yRec, [z0 + rz, z1 - rz], recess, {skip: ['under', 'top', 'left', 'right', sy < 0 ? 'back' : 'front'], tile: .45});
      }
      // left (-x) and right (+x) faces
      for (const sx of [-1, 1]) {
        const xIn = sx * sx0, xOut = sx * (sx0 + .007);
        const xs = sx < 0 ? [xOut, xIn] : [xIn, xOut];
        const xRec = sx < 0 ? [xIn - .0015, xIn] : [xIn, xIn + .0015];
        soupBox(poly, xs, [-sy0, -sy0 + sw], [z0, z1], stile, {skip: [sx < 0 ? 'right' : 'left'], tile: .45});
        soupBox(poly, xs, [sy0 - sw, sy0], [z0, z1], stile, {skip: [sx < 0 ? 'right' : 'left'], tile: .45});
        soupBox(poly, xs, [-sy0 + sw, sy0 - sw], [z0, z0 + rz], stile, {skip: [sx < 0 ? 'right' : 'left'], tile: .45});
        soupBox(poly, xs, [-sy0 + sw, sy0 - sw], [z1 - rz, z1], stile, {skip: [sx < 0 ? 'right' : 'left'], tile: .45});
        soupBox(poly, xRec, [-sy0 + sw, sy0 - sw], [z0 + rz, z1 - rz], recess, {skip: ['under', 'top', 'front', 'back', sx < 0 ? 'right' : 'left'], tile: .45});
      }
    }, {tile: .45}));

    // 2. Gleaming brass capital fillet band + engraved front exhibition nameplate with four corner studs
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      soupBox(poly, [-hx + .064, hx - .064], [-hy + .051, hy - .051], [h * .918, h * .930], brass, {tile: .25});
      const py = -sy0 - .001, pz0 = h * .768, pz1 = h * .816, pzm = (pz0 + pz1) / 2;
      soupBox(poly, [-.090, .090], [py - .006, py], [pz0, pz1], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-.082, .082], [py - .0075, py - .0058], [pz0 + .007, pz1 - .007], brassDark, {skip: ['back'], tile: .20});
      if (e.id==='sky-pedestal') {
        // Single-stroke raised lettering on the existing brass plate.
        // Digits are points in a 3 by 3 grid, numbered from top left.
        const letters={C:'2068',E:'2068/34',L:'068',S:'203586',T:'02/17',I:'02/17/68',A:'6028/35'};
        const enamel=pal.colour([.039,.021,.013],23,.01);
        for(const [i,c] of Array.from('CELESTIAL').entries()) for(const line of letters[c].split('/')) {
          const at=k=>[(i-4)*.015+(k%3-1)*.0049,py-.0084,pzm+(1-Math.floor(k/3))*.009];
          for(let j=1;j<line.length;j++) {
            const [x,y,z]=at(+line[j-1]),[u,,v]=at(+line[j]);
            const scale=.001/Math.hypot(u-x,v-z),dx=(v-z)*scale,dz=(x-u)*scale;
            poly([[x-dx,y,z-dz],[u-dx,y,v-dz],[u+dx,y,v+dz],[x+dx,y,z+dz]],[[0,1,2],[0,2,3]],enamel,{nHint:[0,-1,0]});
          }
        }
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = sx * .076, pz = pzm + sz * .017;
        tube([[px, py - .006, pz], [px, py - .0095, pz]], [.0024, .0018], brass, {sides: 5, capStart: false, capEnd: true});
      }
    }, {tile: .25}));

    // 3. Maritime-green velvet display pad flush on the pedestal top deck
    put(out, 'cloth', kit.board(at, [-hx + .035, hx - .035], [-hy + .035, hy - .035], [h - .002, h + .001], velvet, {skip: ['under'], tile: .35}));
    return out;
  },
  // A 60 cm ship in a bottle resting on carved wooden cradle chocks: spun translucent antique blown-glass bottle (0.600 m long),
  // sculpted glossy Prussian-teal ocean waves with white foam wake, three-masted full-rigged tall ship with billowing cream linen sails,
  // standing rigging, crimson pennants, gilded brass stern/bow trim, and a wax-sealed cork stopper.
  'ship-in-a-bottle'(kit, e, pal) {
    const baseAt = kit.placed(e), S = BOTTLE_SCALE;
    const at = Object.assign((x, y, z) => baseAt(x * S, y * S, z * S), {room: baseAt.room}), out = {};
    const zc = SHIP_RECIPE.axis; // horizontal bottle centerline height above pedestal top
    const walnut = pal.walnut(0, .05, 1.05);
    const darkOak = pal.darkOak(1, .05, .86);
    // The model is smaller than one brush stroke. Sample each pigment
    // once on the deck, retaining the room's light at every vertex.
    const sample=at(-.045,0,.073);
    const paint=(rgb,key,depth)=>pal.colour(rgb,key,depth)(sample);
    const sparWood = paint([.56, .39, .22], 2, .05);
    const teak = paint([.54, .38, .22], 3, .05);
    const hullDark = paint([.025, .078, .16], 4, .018);
    const hullStripe = paint([1.32, .61, .13], 5, .03);
    const copperHull = paint([.54, .20, .13], 6, .04);
    const corkCol = paint([.64, .48, .30], 7, .06);
    const brass = pal.surface('brass', 8, .04, 1.08);
    const brassDark = pal.surface('brass', 9, .04, .78);
    const waxCol = paint([.56, .10, .10], 10, .03);
    const seaDeep = paint([.03, .14, .22], 11, .03);
    const seaMid = paint([.06, .24, .34], 12, .03);
    const seaFoam = paint([.76, .83, .86], 13, .02);
    const sailLight = paint([.94, .90, .80], 14, .02);
    const sailShade = paint([.76, .71, .61], 15, .02);
    const rigging = paint([.17, .14, .11], 16, .03);
    const pennant = paint([.97, .055, .042], 17, .03);
    const glassBody = pal.colour([.82, .93, .90], 18, .012);
    const glassThick = pal.colour([.68, .85, .81], 19, .012);

    // 1. Carved wooden cradle (beveled plinth, two stretcher rails, and two crescent-notched saddle chocks hugging R = 0.057 m)
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-.122, .062], [-.046, .046], [0, .011], walnut, {skip: ['under'], tile: .30});
      soupBox(poly, [-.096, .030], [-.035, -.025], [.011, .023], darkOak, {skip: ['under'], tile: .30});
      soupBox(poly, [-.096, .030], [.025, .035], [.011, .023], darkOak, {skip: ['under'], tile: .30});
      const rCradle = .057, nArc = 10, ySpan = .043, chockT = .007;
      for (const cx of [-.094, .028]) {
        const x0 = cx - chockT, x1 = cx + chockT;
        const arc = [];
        for (let i = 0; i <= nArc; i++) {
          const y = -ySpan + (2 * ySpan * i) / nArc;
          const z = zc - Math.sqrt(Math.max(1e-6, rCradle * rCradle - y * y));
          arc.push([y, z]);
        }
        // front (-x) and back (+x) crescent faces
        for (const [x, nHint] of [[x0, [-1, 0, 0]], [x1, [1, 0, 0]]]) {
          const pts = [], uvs = [], tris = [];
          for (let i = 0; i <= nArc; i++) {
            const [y, z] = arc[i];
            pts.push([x, y, .011], [x, y, z]);
            uvs.push([y / .25, .011 / .25], [y / .25, z / .25]);
          }
          for (let i = 0; i < nArc; i++) {
            const a = 2 * i, b = a + 1, c = a + 3, d = a + 2;
            tris.push([a, b, c], [a, c, d]);
          }
          poly(pts, tris, walnut, {nHint, uvs});
        }
        // top concave saddle cradle ribbon
        const sadPts = [], sadUvs = [], sadTris = [];
        for (let i = 0; i <= nArc; i++) {
          const [y, z] = arc[i];
          sadPts.push([x0, y, z], [x1, y, z]);
          sadUvs.push([0, i / nArc], [.08, i / nArc]);
        }
        for (let i = 0; i < nArc; i++) {
          const a = 2 * i, b = a + 1, c = a + 3, d = a + 2;
          sadTris.push([a, b, c], [a, c, d]);
        }
        poly(sadPts, sadTris, darkOak, {nHint: [0, 0, 1], uvs: sadUvs});
        // left (-y) and right (+y) vertical horn cheeks
        const zHorn = arc[0][1];
        soupBox(poly, [x0, x1], [-ySpan - .002, -ySpan], [.011, zHorn], walnut, {skip: ['under', 'right'], tile: .25});
        soupBox(poly, [x0, x1], [ySpan, ySpan + .002], [.011, zHorn], walnut, {skip: ['under', 'left'], tile: .25});
      }
    }, {tile: .30}));

    // 2. Sculpted glossy Prussian-teal ocean waves + crimson wax seal cap on porcelain bucket
    put(out, 'china', kit.soup(at, ({poly, tube}) => {
      const nx = 15, ny = 8, xStart = -.139, xEnd = .056, zSeaBase = SHIP_RECIPE.water;
      const waveZ = (x, y) => {
        const swell = .0026 * Math.sin(x * 76 + y * 44) + .0016 * Math.cos(x * 134 - y * 68);
        const bowDist = Math.hypot((x - .022) * 1.1, y * 2.2);
        const bowWave = .0038 * Math.exp(-(bowDist * bowDist) / .00028);
        return zSeaBase + swell + bowWave;
      };
      const seaColor = (x, y, z) => {
        const bowDist = Math.hypot((x - .022) * 1.0, y * 1.9);
        const hullDist = Math.abs(y) - .0155;
        const alongHull = x >= -.112 && x <= .026 && Math.abs(hullDist) < .0045;
        const sternWake = x < -.106 && Math.abs(y) < .014 + (-.106 - x) * .35;
        if (bowDist < .015 || (alongHull && z > zSeaBase + .0004) || (sternWake && z > zSeaBase + .0016) || z > zSeaBase + .0033) return seaFoam;
        return z > zSeaBase + .0002 ? seaMid : seaDeep;
      };
      const topPts = [], topUvs = [], topCols = [], topTris = [];
      const botPts = [], botUvs = [], botTris = [];
      const colCount = ny + 1;
      for (let ix = 0; ix <= nx; ix++) {
        const x = xStart + (xEnd - xStart) * (ix / nx);
        const rIn = bottleRadiusAt(x) - .0034;
        const maxDz = Math.max(.004, zc - zSeaBase);
        const halfW = Math.sqrt(Math.max(1e-6, rIn * rIn - maxDz * maxDz));
        for (let iy = 0; iy <= ny; iy++) {
          const u = -1 + 2 * (iy / ny), y = u * halfW;
          const edgeFade = 1 - u * u;
          const zMaxAllowed = zc - Math.sqrt(Math.max(1e-6, rIn * rIn - y * y));
          const zTop = Math.max(zMaxAllowed + .0015, zSeaBase + (waveZ(x, y) - zSeaBase) * (.35 + .65 * edgeFade));
          const zBot = Math.min(zTop - .0008, zc - Math.sqrt(Math.max(1e-6, rIn * rIn - y * y)));
          topPts.push([x, y, zTop]);
          topUvs.push([x / STONE_TILE, y / STONE_TILE]);
          topCols.push(seaColor(x, y, zTop));
          // Only the shoulder and heel change the radius under the sea.
          if (ix<=1 || ix>=nx-1) {
            botPts.push([x, y, zBot]);
            botUvs.push([x / STONE_TILE, y / STONE_TILE]);
          }
        }
      }
      for (let ix = 0; ix < nx; ix++) {
        for (let iy = 0; iy < ny; iy++) {
          const a = ix * colCount + iy, b = a + 1, c = a + colCount + 1, d = a + colCount;
          topTris.push([a, b, c], [a, c, d]);
          if (ix < 3) botTris.push([a, c, b], [a, d, c]);
        }
      }
      poly(topPts, topTris, topCols, {nHint: [0, 0, 1], uvs: topUvs});
      poly(botPts, botTris, seaDeep, {nHint: [0, 0, -1], uvs: botUvs});
      // close aft (-x) and forward (+x) curved ocean end caps
      for (const [ix, nHint] of [[0, [-1, 0, 0]], [nx, [1, 0, 0]]]) {
        const capPts = [], capUvs = [], capTris = [];
        for (let iy = 0; iy <= ny; iy++) {
          const tp = topPts[ix * colCount + iy], bp = botPts[(ix ? 3 : 0) * colCount + iy];
          capPts.push(bp, tp);
          capUvs.push([bp[1] / STONE_TILE, bp[2] / STONE_TILE], [tp[1] / STONE_TILE, tp[2] / STONE_TILE]);
        }
        for (let iy = 0; iy < ny; iy++) {
          const a = 2 * iy, b = a + 1, c = a + 3, d = a + 2;
          capTris.push([a, b, c], [a, c, d]);
        }
        poly(capPts, capTris, seaDeep, {nHint, uvs: capUvs});
      }
      // Glossy crimson wax seal dome capping the outer end of the cork (x = +0.149..+0.157)
      tube([[.148, 0, zc], [.153, 0, zc], [.157, 0, zc]], [.0162, .0172, .0125], waxCol, {sides: 10, capStart: true, capEnd: true});
    }, {tile: STONE_TILE}));

    // 3. Three-masted full-rigged tall ship hull, deckhouses, masts, yards, bowsprit, spanker spars & cork stopper (wood)
    // Braced ~35° (classic ship-in-a-bottle broad-reach trim) so all 8 square sails open their billowing sunlit bellies toward the viewer.
    const brace = SHIP_RECIPE.brace, cb = Math.cos(brace), sb = Math.sin(brace);
    const masts = SHIP_MASTS;

    // Split the colour boundaries at the same stations. A shared row
    // interpolates away the navy band under the knot in the macro view.
    const stations=SHIP_STATIONS, zKeel=.056;
    put(out,'china',kit.soup(at,({poly})=>{
      const rows=[[0,.62],[.32,.88],[.46,1],[.94,.93],[1,.92]];
      for(const side of [-1,1]) {
        for(const [j,paint] of [copperHull,hullStripe,hullDark,hullStripe].entries()) {
          const pts=[],tris=[];
          for(const [x,beam,sheer] of stations) {
            for(const [height,width] of [rows[j],rows[j+1]]) {
              pts.push([x,side*beam*width,zKeel+(sheer-zKeel)*height]);
            }
            const a=pts.length-4;
            if(a>=0) tris.push([a,a+1,a+3],[a,a+3,a+2]);
          }
          poly(pts,tris,paint,{nHint:[0,side,.12]});
        }
      }
    },{tile:STONE_TILE}));

    put(out, 'wood', kit.soup(at, ({poly, tube}) => {
      // Honey-teak deck top & raised stern transom plate
      const deckPts = [], deckUvs = [], deckTris = [];
      for (let i = 0; i < stations.length; i++) {
        const [x, beam, sheer] = stations[i], w = beam * SHIP_RECIPE.deckFraction, zd = sheer - SHIP_RECIPE.deckInset;
        deckPts.push([x, -w, zd], [x, w, zd]);
        deckUvs.push([x / .20, -w / .20], [x / .20, w / .20]);
      }
      for (let i = 0; i < stations.length - 1; i++) {
        const a = 2 * i, b = a + 1, c = a + 3, d = a + 2;
        deckTris.push([a, b, c], [a, c, d]);
      }
      poly(deckPts, deckTris, teak, {nHint: [0, 0, 1], uvs: deckUvs});
      const [sx0, sb0, sz0] = stations[0];
      poly([[sx0, -sb0 * .85, zKeel], [sx0, sb0 * .85, zKeel], [sx0, sb0 * .92, sz0], [sx0, -sb0 * .92, sz0]],
        [[0, 1, 2], [0, 2, 3]], hullDark, {nHint: [-1, 0, 0]});
      // Miniature deckhouses / cabin hatches
      soupBox(poly, [-.072, -.058], [-.006, .006], [.071, .077], teak, {skip: ['under'], tile: .20});
      soupBox(poly, [-.036, -.024], [-.0055, .0055], [.071, .076], teak, {skip: ['under'], tile: .20});
      soupBox(poly, [-.108, -.094], [-.007, .007], [.075, .080], darkOak, {skip: ['under'], tile: .20});

      // Bowsprit, jibboom & dolphin striker reaching into bottle shoulder
      tube(SHIP_RECIPE.bowsprit, [.0024, .0017, .0010], sparWood, {sides: 5, capStart: false, capEnd: true});
      tube([[.036, 0, .081], [.038, 0, .071]], [.0010, .0007], sparWood, {sides: 4, capStart: false, capEnd: true});

      // Three tapered masts, fighting tops, and braced square yards
      for (const m of masts) {
        tube([[m.x0, 0, m.z0], [m.xTop, 0, m.zTop]], [m.r0, m.r1], sparWood, {sides: 6, capStart: false, capEnd: true});
        const tx = mastX(m, m.topZ);
        soupBox(poly, [tx - .004, tx + .004], [-.0065, .0065], [m.topZ - .0015, m.topZ + .001], darkOak, {tile: .20});
        for (const [yz, hw] of m.yards) {
          const cx = mastX(m, yz);
          // Yard runs from port-aft (-sb, -cb) to starboard-fwd (+sb, +cb) so the sail belly opens toward (+cb, -sb)
          const pL = [cx - hw * sb, -hw * cb, yz], pR = [cx + hw * sb, hw * cb, yz];
          tube([pL, [cx, 0, yz], pR], [.0008, .0014, .0008], sparWood, {sides: 4, capStart: true, capEnd: true});
        }
      }
      // Mizzen spanker boom and gaff
      tube([[mastX(masts[2], .082), 0, .082], [-.118, 0, .084]], [.0013, .0009], sparWood, {sides: 4, capStart: false, capEnd: true});
      tube([[mastX(masts[2], .101), 0, .101], [-.114, 0, .112]], [.0012, .0008], sparWood, {sides: 4, capStart: false, capEnd: true});

      // Natural cork stopper seated inside the bottle neck (x = +0.118..+0.153)
      tube([[SHIP_RECIPE.cork, 0, zc], [.140, 0, zc], [.152, 0, zc]], [SHIP_RECIPE.corkRadius, .0152, .0160], corkCol, {sides: 10, capStart: true, capEnd: true});
    }, {tile: .25}));

    // 4. Billowing cream-linen square sails, jibs, spanker, crimson pennants, and standing rigging (cloth, DoubleSide)
    put(out, 'cloth', kit.soup(at, ({poly, tube}) => {
      // Billowing square sails hanging from each braced yard, bellies curving forward & toward viewer (+cb, -sb)
      const addSquareSail = (cx, yz, hw, drop) => {
        const nu = 4, nv = 3, colsCount = nu + 1;
        const pts = [], uvs = [], cols = [], tris = [];
        for (let iv = 0; iv <= nv; iv++) {
          const v = iv / nv;
          for (let iu = 0; iu <= nu; iu++) {
            const u = -1 + 2 * (iu / nu);
            pts.push(squareSail(cx, yz, hw, drop, u, v, sb, cb));
            uvs.push([(iu / nu) * .15, v * .15]);
            cols.push(v > .16 && v < .84 && Math.abs(u) < .78 ? sailLight : sailShade);
          }
        }
        for (let iv = 0; iv < nv; iv++) {
          for (let iu = 0; iu < nu; iu++) {
            const a = iv * colsCount + iu, b = a + 1, c = a + colsCount + 1, d = a + colsCount;
            tris.push([a, b, c], [a, c, d]);
          }
        }
        poly(pts, tris, cols, {nHint: [cb, -sb, 0], uvs});
      };
      for (const m of masts) {
        for (const [yz, hw, drop] of m.yards) addSquareSail(mastX(m, yz), yz, hw * .92, drop);
      }

      // Two triangular head-sails (inner jib & flying jib) billowing softly between foremast and bowsprit
      const addTriSail = (pTop, pFwd, pAft, billowY = -.004) => {
        const mid = [
          (pTop[0] + pFwd[0] + pAft[0]) / 3 + .0015,
          (pTop[1] + pFwd[1] + pAft[1]) / 3 + billowY,
          (pTop[2] + pFwd[2] + pAft[2]) / 3,
        ];
        const pts = [pTop, pFwd, pAft, mid];
        const tris = [[0, 1, 3], [1, 2, 3], [2, 0, 3]];
        poly(pts, tris, [sailShade, sailShade, sailShade, sailLight], {nHint: [0, -1, 0]});
      };
      addTriSail([mastX(masts[0], .108), 0, .108], [.038, 0, .082], [.008, -.002, .081], -.0045);
      addTriSail([mastX(masts[0], .122), 0, .122], [.058, 0, .087], [.026, -.002, .081], -.0040);

      // Trapezoidal aft spanker sail between mizzen gaff and boom
      const sp0 = [mastX(masts[2], .101), 0, .101], sp1 = [-.113, -.001, .1115];
      const sp2 = [-.116, -.003, .084], sp3 = [mastX(masts[2], .082), 0, .082];
      const spMid = [(sp0[0] + sp1[0] + sp2[0] + sp3[0]) / 4, -.0045, (sp0[2] + sp1[2] + sp2[2] + sp3[2]) / 4];
      poly([sp0, sp1, sp2, sp3, spMid], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
        [sailShade, sailShade, sailShade, sailShade, sailLight], {nHint: [0, -1, 0]});

      // Crimson commissioning pennant at the mainmast truck and ensign flag off the spanker gaff peak
      poly([
        [masts[1].xTop, 0, .1368], [masts[1].xTop, 0, .1324],
        [masts[1].xTop - .014, -.0025, .1358], [masts[1].xTop - .027, .001, .1345],
      ], [[0, 1, 2], [1, 3, 2]], pennant, {nHint: [0, -1, 0]});
      poly([
        [-.114, -.001, .1125], [-.114, -.001, .1040],
        [-.128, -.0035, .1052], [-.128, -.0035, .1135],
      ], [[0, 1, 2], [0, 2, 3]], pennant, {nHint: [0, -1, 0]});

      // Standing rigging: jib stays, inter-mast stays, and port/starboard shrouds
      const stayR = .00075;
      tube([[mastX(masts[0], .126), 0, .126], [.060, 0, .087]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[0], .110), 0, .110], [.038, 0, .0815]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[1], .131), 0, .131], [mastX(masts[0], .097), 0, .097]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[1], .100), 0, .100], [mastX(masts[0], .074), 0, .074]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[2], .122), 0, .122], [mastX(masts[1], .100), 0, .100]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      tube([[mastX(masts[2], .124), 0, .124], [-.110, 0, .079]], stayR, rigging, {sides: 3, capStart: false, capEnd: false});
      for (const m of masts) {
        const tx = mastX(m, m.topZ);
        for (const side of [-1, 1]) {
          for (const dx of [-.005, .003]) {
            tube([[tx, side * .003, m.topZ], [m.x0 + dx, side * .0145, .0735]], .00065, rigging, {sides: 3, capStart: false, capEnd: false});
          }
        }
      }
    }, {tile: .20}));

    // 5. Gilded brass ship accents, cradle studs, and braided neck collar band (metal)
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      // Bow figurehead scroll
      tube([[.021, 0, .074], [.027, 0, .0775]], [.0018, .0011], brass, {sides: 5, capStart: false, capEnd: true});
      // Tiny cathead anchors on port & starboard bow
      for (const side of [-1, 1]) {
        tube([[.009, side * .0115, .0755], [.009, side * .0128, .0685]], [.0009, .0008], brassDark, {sides: 4, capStart: false, capEnd: true});
      }
      // Cradle chock front decorative brass pins
      for (const cx of [-.094, .028]) {
        tube([[cx, -.043, .026], [cx, -.0465, .026]], [.0022, .0016], brass, {sides: 5, capStart: false, capEnd: true});
      }
      // Gleaming braided brass collar ring hugging the bottle neck just behind the lip
      const collarR = .0204, segs = 14, cPts = [];
      for (let i = 0; i <= segs; i++) {
        const a = 2 * Math.PI * i / segs;
        cPts.push([.130, collarR * Math.cos(a), zc + collarR * Math.sin(a)]);
      }
      tube(cPts, .0018, brass, {sides: 4, capStart: false, capEnd: false});
    }, {tile: .20}));

    // Keep the thread anchored to the same rail as the full-scale pull. The
    // little free end moves without rebuilding the merged furniture mesh.
    const unit=BOTTLE_SCALE*SHIP_SCALE, datum=SHIP_STATIONS[4][2]-SHIP_RECIPE.deckInset;
    const xKnot=SHIP_STATIONS[0][0]+17.8/unit;
    const [x0,b0]=SHIP_STATIONS[3],[x1,b1]=SHIP_STATIONS[4];
    const beamAtKnot=b0+(b1-b0)*(xKnot-x0)/(x1-x0);
    const knot=[xKnot,-beamAtKnot*SHIP_RECIPE.deckFraction,datum+.98/unit];
    const [kx,ky,kz]=knot;
    const part=(name,surface,build)=>{
      const [g]=kit.soup(at,build,{tile:.20});
      g.userData.celestial={name,knot:at(...knot)};
      put(out,surface,[g]);
    };
    part('knot','cloth',({tube})=>{
      const loop=ringLoop(16,a=>[kx+.00048*(a-Math.PI),ky+.0017*Math.cos(a*2),kz+.0017*Math.sin(a*2)]);
      tube(loop,.00086,pennant,{sides:5});
    });
    part('thread','cloth',({tube})=>{
      tube([[kx,ky-.001,kz],[kx+.002,ky-.003,kz-.002],[kx+.001,ky-.004,kz-.006],[kx+.004,ky-.005,kz-.009]],.00072,pennant,{sides:5});
    });
    // A projecting gallery wraps around both quarters. Fit each arch to
    // the next, returning the frame into the opening to meet the glass.
    const gilt=pal.colour([1.65,.81,.19],21,.05), lapis=pal.colour([.022,.072,.14],22,.025);
    const quad=[[0,1,2],[0,2,3]], lights=[];
    put(out,'brass',kit.soup(at,({poly,tube})=>{
      const star=(at,nHint)=>{
        const rays=[at(0,0,.0008)],tris=[];
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8,r=i%2?.32:i%4?.66:1;
          rays.push(at(r*Math.cos(a),r*Math.sin(a),0));
          tris.push([0,i+1,(i+1)%16+1]);
        }
        poly(rays,tris,gilt,{nHint});
      };
      const [[stern,end],[,width]]=SHIP_RECIPE.transom;
      function gallery(at,start,stop,count,nHint) {
        const step=(stop-start)/count;
        const bar=(z0,z1,paint,d0=0,d1=0)=>{
          const row=(z,d)=>[at(start-d,z,d),at(nHint[0]?stop+d:stop,z,d)];
          poly([...row(z0,d0),...row(z1,d1).reverse()],quad,paint,{nHint});
        };
        bar(.062,.063,gilt,-.002,-.0016);
        bar(.063,.067,lapis,-.0016,0);
        bar(.067,.0682,gilt,0,.00065);
        bar(.0682,.0692,brassDark,.00065,0);
        bar(.077,.078,gilt,0,.0009);
        bar(.078,.0795,brass,.0009,0);
        for(let j=0;j<count;j++){
          const c=start+(j+.5)*step, h=step*.5;
          const w=h-.00094;
          const pane=[at(c-w,.0701,-.00055),at(c+w,.0701,-.00055),
            at(c+w,.075,-.00055),at(c+w*.57,.0763,-.00055),
            at(c-w*.57,.0763,-.00055),at(c-w,.075,-.00055)];
          const frame=[at(c-h,.0692),at(c+h,.0692),at(c+h,.075),
            at(c+h,.077),at(c-h,.077),at(c-h,.075)];
          const tris=[];
          for(let i=0;i<6;i++){
            const k=(i+1)%6;
            tris.push([i,k,k+6],[i,k+6,i+6]);
          }
          poly([...frame,...pane],tris,[...frame.map(()=>gilt),...pane.map(()=>brassDark)],{nHint});
          lights.push({pane,nHint});
        }
        // Emboss the star into the sloping apron, matching the taper of
        // the two gold bands so its points seat flush against the blue.
        star((x,y,d)=>at((start+stop)/2+x*.0028,.065+y*.00195,(y*.00195-.002)*.4+d),nHint);
      }
      gallery((y,z,d=0)=>[stern-d,y,z],-width,width,5,[-1,0,0]);
      for(const side of [-1,1]){
        const nHint=[0,side,0];
        gallery((x,z,d=0)=>[x,side*(width+d),z],stern,end,3,nHint);
        // Close the forward cheeks back into the hull.
        const cheek=[[.062,-.002],[.067,0],[.0682,.00065],[.0692,0],[.077,0],[.078,.0009],[.0795,0]];
        const pts=cheek.flatMap(([z,d])=>[[end,side*.011,z],[end,side*(width+d),z]]);
        const tris=cheek.slice(1).flatMap((_,j)=>[[2*j,2*j+1,2*j+3],[2*j,2*j+3,2*j+2]]);
        poly(pts,tris,brass,{nHint:[1,0,0]});
        // A turned rail carries the red knot above the painted bulwark.
        const rail=stations.slice(1,7).map(([x,r,h])=>[x,side*r*SHIP_RECIPE.deckFraction,h-SHIP_RECIPE.deckInset+.98/unit]);
        tube(rail,.00075,gilt,{sides:5,capStart:true});
        for(const [x,y,z] of rail)
          tube([[x,y,z-.98/unit],[x,y,z]],.00066,brass,{sides:4,capEnd:false});
      }
      poly([[stern,-width,.0795],[end,-width,.0795],[end,width,.0795],[stern,width,.0795]],quad,lapis,{nHint:[0,0,1]});
      // Fit a second compass star to the navy belt by the knot.
      star((x,y,d)=>{
        const u=kx+.013+x*.0035,z=.06795+y*.00355,t=(u-x1)/(stations[5][0]-x1);
        const beam=b1+(stations[5][1]-b1)*t,sheer=stations[4][2]+(stations[5][2]-stations[4][2])*t;
        return [u,-beam*(1-.07*((z-zKeel)/(sheer-zKeel)-.46)/.48)-d,z];
      },[0,-1,0]);
    }));
    part('stern','china',({poly})=>{
      const amber=[6,.94,.059], honey=[12,2.95,.29], shade=[3.6,.61,.022];
      for(const {pane,nHint} of lights)
        poly(pane,[[0,1,2],[0,2,5],[5,2,3],[5,3,4]],[amber,amber,honey,shade,shade,honey],{nHint});
    });
    // 6. Spun 60 cm translucent blown-glass bottle shell (base x = -0.150..+0.150 scaled by BOTTLE_SCALE, routed to `furniture-glass`)
    const segs = 22, profile = BOTTLE_PROFILE;
    const spans = profile.slice(1).map(([r, x], k) => {
      const [r0, x0] = profile[k], l = Math.hypot(r - r0, x - x0);
      return l < 1e-9 ? null : [(x - x0) / l, -(r - r0) / l];
    });
    const flatN = profile.map((_, k) => {
      const [p, q] = [spans[k - 1], spans[k]], m = p && q ? [p[0] + q[0], p[1] + q[1]] : p || q || [1, 0], l = Math.hypot(...m) || 1;
      return [m[0] / l, m[1] / l];
    });
    const ring = f => Array.from({length: segs + 1}, (_, i) => f(2 * Math.PI * i / segs));
    const rows = profile.map(([r, x]) => ring(a => [x, r * Math.cos(a), zc + r * Math.sin(a)]));
    const normals = flatN.map(([nr, nx]) => ring(a => [nx, nr * Math.cos(a), nr * Math.sin(a)]));
    const glassCol = (p, k) => (k <= 3 || k >= 13 ? glassThick : glassBody)(p);
    put(out, 'glass', [kit.grid(at, rows, normals, glassCol, .35)]);
    return out;
  },
  // ── Explorer's Observatory (`sky-room`) recipes ──
  // Dark walnut explorer's chart & specimen table: tapered square legs, H-stretcher, beaded apron, two shallow front map drawers with brass cup pulls, and molded overhanging top.
  'chart-table'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.04);
    const oakDark = pal.darkOak(1, .05, .86);
    const drawerFace = pal.darkOak(2, .05, .96);
    const brass = pal.surface('brass', 3, .04, 1.06);
    const topZ0 = h - .034, aprZ0 = h - .150, legInX = hx - .075, legInY = hy - .065;
    put(out, 'wood', kit.soup(at, ({poly}) => {
      // Overhanging molded tabletop + sub-bevel
      soupBox(poly, [-hx, hx], [-hy, hy], [topZ0, h], walnut, {tile: .55});
      soupBox(poly, [-hx + .022, hx - .022], [-hy + .020, hy - .020], [topZ0 - .014, topZ0], oakDark, {skip: ['top'], tile: .55});
      // Apron carcass
      soupBox(poly, [-legInX - .022, legInX + .022], [-legInY - .012, legInY + .012], [aprZ0, topZ0 - .014], oakDark, {skip: ['top'], tile: .50});
      // Two wide front map drawer faces proud by 8 mm
      for (const [x0, x1] of [[-legInX + .025, -.018], [.018, legInX - .025]]) {
        soupBox(poly, [x0, x1], [-legInY - .020, -legInY - .012], [aprZ0 + .016, topZ0 - .028], drawerFace, {skip: ['back'], tile: .45});
      }
      // Four tapered walnut legs
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const lx = sx * legInX, ly = sy * legInY;
        soupBox(poly, [lx - .026, lx + .026], [ly - .026, ly + .026], [0, aprZ0 + .01], walnut, {skip: ['under', 'top'], tile: .55});
      }
      // Side rails & central lower stretcher bar
      for (const sx of [-1, 1]) {
        soupBox(poly, [sx * legInX - .016, sx * legInX + .016], [-legInY + .02, legInY - .02], [.16, .195], oakDark, {tile: .50});
      }
      soupBox(poly, [-legInX + .015, legInX - .015], [-.022, .022], [.165, .192], oakDark, {tile: .50});
    }, {tile: .55}));
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      // Brass cup pulls & keyhole escutcheons on both drawers
      for (const cx of [-legInX * .5, legInX * .5]) {
        soupBox(poly, [cx - .042, cx + .042], [-legInY - .030, -legInY - .020], [aprZ0 + .046, aprZ0 + .068], brass, {skip: ['back'], tile: .20});
        for (const dx of [-.14, .14]) {
          tube([[cx + dx, -legInY - .020, aprZ0 + .057], [cx + dx, -legInY - .026, aprZ0 + .057]], [.005, .0035], brass, {sides: 5, capStart: false, capEnd: true});
        }
      }
    }, {tile: .20}));
    return out;
  },
  // Naturalist's flat-drawer map chest: mahogany plinth, beveled slab top, six stacked flat chart drawers with brass card holders and dual cup pulls.
  'map-chest'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.04);
    const body = pal.darkOak(1, .05, .86);
    const drawer = pal.darkOak(2, .05, .98);
    const brass = pal.surface('brass', 3, .04, 1.08);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const zPlinth = .065, zTop0 = h - .034, innerX = hx - .024, innerY = hy - .016;
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-hx + .006, hx - .006], [-hy + .006, hy - .006], [0, zPlinth], walnut, {skip: ['under'], tile: .55});
      soupBox(poly, [-innerX, innerX], [-innerY, innerY], [zPlinth, zTop0], body, {skip: ['under', 'top'], tile: .55});
      soupBox(poly, [-hx, hx], [-hy, hy], [zTop0, h], walnut, {tile: .55});
      // 6 stacked flat chart drawers proud on front (-y)
      const nD = 6, span = zTop0 - zPlinth - .028, step = span / nD;
      for (let i = 0; i < nD; i++) {
        const dz0 = zPlinth + .016 + i * step, dz1 = dz0 + step - .011;
        soupBox(poly, [-innerX + .032, innerX - .032], [-innerY - .012, -innerY], [dz0, dz1], drawer, {skip: ['back'], tile: .45});
      }
    }, {tile: .55}));
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      const nD = 6, span = zTop0 - zPlinth - .028, step = span / nD;
      for (let i = 0; i < nD; i++) {
        const zm = zPlinth + .016 + (i + .5) * step - .005;
        // Center brass index label frame
        soupBox(poly, [-.036, .036], [-innerY - .017, -innerY - .012], [zm - .014, zm + .014], brass, {skip: ['back'], tile: .20});
        soupBox(poly, [-.027, .027], [-innerY - .018, -innerY - .0165], [zm - .008, zm + .008], brassDark, {skip: ['back'], tile: .20});
        // Paired left & right brass cup pulls
        for (const sx of [-1, 1]) {
          const px = sx * (innerX * .54);
          soupBox(poly, [px - .038, px + .038], [-innerY - .024, -innerY - .012], [zm - .010, zm + .010], brass, {skip: ['back'], tile: .20});
        }
      }
    }, {tile: .20}));
    return out;
  },
  // Turned walnut circular map-scroll stand holding five rolled parchment charts and a brass-tipped wooden walking stick.
  'map-rack'(kit, e, pal) {
    const h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const oak = pal.oak(1, .06, .88);
    const parchment = pal.colour([.88, .82, .68], 2, .05);
    const parchDark = pal.colour([.64, .56, .42], 3, .05);
    const brass = pal.surface('brass', 4, .04, 1.06);
    const R = .165, topZ = .62;
    put(out, 'wood', [
      ...kit.turned(at, [0, 0], [[0, 0], [.175, 0], [.175, .024], [.145, .048], [.160, .068], [.160, .082], [0, .082]], walnut, {segments: 10, swapUv: true}),
      ...kit.soup(at, ({tube}) => {
        // 4 turned vertical spindles + upper wooden collar ring
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + k * Math.PI / 2, rx = R * .88 * Math.cos(a), ry = R * .88 * Math.sin(a);
          tube([[rx, ry, .078], [rx, ry, topZ]], [.012, .011], walnut, {sides: 5, capStart: false, capEnd: true});
        }
        tube(ringLoop(12, a => [R * .88 * Math.cos(a), R * .88 * Math.sin(a), topZ]), .014, walnut, {sides: 4, capStart: false, capEnd: false});
        // Carved wooden expedition walking stick / crook leaning inside the stand
        tube([[.05, .05, .08], [.11, .02, .94], [.14, .01, 1.01], [.18, .01, 1.035], [.20, .01, .995]], [.011, .012, .0125, .012, .010], oak, {sides: 5, capStart: true, capEnd: true});
      }, {tile: .35}),
    ]);
    put(out, 'brass', kit.soup(at, ({tube}) => {
      tube(ringLoop(12, a => [R * .93 * Math.cos(a), R * .93 * Math.sin(a), .36]), .007, brass, {sides: 4, capStart: false, capEnd: false});
      tube([[.05, .05, .08], [.058, .046, .16]], .012, brass, {sides: 5, capStart: true, capEnd: false});
    }, {tile: .20}));
    put(out, 'cloth', kit.soup(at, ({tube}) => {
      // 5 rolled parchment map scrolls of varied heights & gentle leans
      const scrolls = [
        [[-.05, -.04, .08], [-.09, -.08, .88], .028],
        [[.02, -.05, .08], [.03, -.09, .78], .025],
        [[-.06, .04, .08], [-.10, .07, .96], .030],
        [[.00, .02, .08], [-.01, .03, .84], .024],
        [[-.01, -.01, .08], [.06, -.05, .72], .022],
      ];
      for (const [p0, p1, r] of scrolls) {
        tube([p0, p1], [r, r * .98], parchment, {sides: 6, capStart: false, capEnd: false});
        const tip = [p1[0], p1[1], Math.min(h - .02, p1[2] + .002)];
        tube([[p1[0] - (p1[0] - p0[0]) * .04, p1[1] - (p1[1] - p0[1]) * .04, p1[2] - .02], tip], [r * .62, r * .60], parchDark, {sides: 5, capStart: false, capEnd: true});
      }
    }, {tile: .30}));
    return out;
  },
  // Classic free-standing mahogany library floor globe: four splayed legs, X-stretcher with brass compass finial, walnut horizon ring, full brass meridian ring tilted 23.5°, and 40 cm antique parchment-and-cerulean Earth sphere.
  'floor-globe'(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const mahog = pal.darkOak(1, .05, .92);
    const brass = pal.surface('brass', 2, .04, 1.08);
    const brassDark = pal.surface('brass', 3, .04, .78);
    const R = .205, Rm = .224, Rh = .262, cz = KINDS[e.kind].equator, zHoriz = cz;
    const tilt = 23.5 * Math.PI / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
    const rotTilt = ([x, y, z]) => [x * ct + z * st, y, cz - x * st + z * ct];

    put(out, 'wood', kit.soup(at, ({poly, tube}) => {
      // Four gracefully splayed mahogany legs from floor to horizon ring
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
        tube([[.235 * ca, .235 * sa, 0], [.205 * ca, .205 * sa, .36], [.245 * ca, .245 * sa, zHoriz - .015]], [.016, .021, .018], mahog, {sides: 7, capStart: true, capEnd: true});
      }
      // Cross-stretcher & central compass shelf disc at z = 0.34
      for (const a of [Math.PI / 4, -Math.PI / 4]) {
        const ca = Math.cos(a), sa = Math.sin(a);
        tube([[-.20 * ca, -.20 * sa, .34], [.20 * ca, .20 * sa, .34]], .013, walnut, {sides: 6, capStart: false, capEnd: false});
      }
      tube([[0, 0, .325], [0, 0, .355]], [.078, .078], walnut, {sides: 12, capStart: true, capEnd: true});
      // Broad circular mahogany horizon ring encircling the equator
      const segs = 16, pts = [], tris = [];
      const rIn = Rh - .036, rOut = Rh, z0 = zHoriz - .018, z1 = zHoriz + .018;
      for (let i = 0; i <= segs; i++) {
        const a = 2 * Math.PI * i / segs, ca = Math.cos(a), sa = Math.sin(a);
        pts.push([rIn * ca, rIn * sa, z1], [rOut * ca, rOut * sa, z1], [rOut * ca, rOut * sa, z0], [rIn * ca, rIn * sa, z0]);
      }
      for (let i = 0; i < segs; i++) {
        const b = i * 4, n = (i + 1) * 4;
        tris.push([b, b + 1, n + 1], [b, n + 1, n], [b + 1, b + 2, n + 2], [b + 1, n + 2, n + 1],
          [b + 2, b + 3, n + 3], [b + 2, n + 3, n + 2], [b + 3, b, n], [b + 3, n, n + 3]);
      }
      poly(pts, tris, mahog);
    }, {tile: .40}));

    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Full brass meridian ring + polar axis pins + lower meridian cradle + stretcher compass medallion
      tube(ringLoop(18, a => rotTilt([Rm * Math.cos(a), 0, Rm * Math.sin(a)])), .008, brass, {sides: 4, capStart: false, capEnd: false});
      tube([rotTilt([0, 0, -Rm - .006]), rotTilt([0, 0, -R + .005])], .0045, brassDark, {sides: 4, capStart: true, capEnd: false});
      tube([rotTilt([0, 0, R - .005]), rotTilt([0, 0, Rm + .018])], [.0045, .006], brass, {sides: 4, capStart: false, capEnd: true});
      // Meridian support post from stretcher to bottom of brass meridian
      tube([[0, 0, .355], [0, 0, cz - Rm + .005]], [.020, .011], brassDark, {sides: 6, capStart: false, capEnd: true});
      // Outer horizon brass rim accent
      tube(ringLoop(16, a => [(Rh + .003) * Math.cos(a), (Rh + .003) * Math.sin(a), zHoriz]), .0045, brass, {sides: 4, capStart: false, capEnd: false});
      // Brass compass finial cap on lower shelf
      tube([[0, 0, .355], [0, 0, .368]], [.052, .048], brass, {sides: 8, capStart: false, capEnd: true});
    }, {tile: .25}));

    // Antique warm parchment & cerulean lacquered Earth sphere (reuses earthBiome, distinct antique palette from study's bright modern globe)
    const antiqueEarth = {
      ice:       pal.colour([.88, .85, .76], 4, .016),
      ocean:     pal.colour([.20, .38, .48], 5, .016),
      coast:     pal.colour([.34, .52, .56], 6, .016),
      greenland: pal.colour([.78, .73, .58], 7, .016),
      arid:      pal.colour([.74, .62, .40], 8, .016),
      tundra:    pal.colour([.62, .58, .42], 9, .016),
      tropics:   pal.colour([.46, .52, .34], 10, .016),
      temperate: pal.colour([.60, .56, .38], 11, .016),
    };
    put(out, 'china', kit.soup(at, ({poly}) => {
      const nLon = 20, nLat = 10, colsCount = nLon + 1;
      const pts = [], uvs = [], cols = [];
      const pushEarth = (lat, lon, uOverride = null) => {
        const cl = Math.cos(lat), sl = Math.sin(lat);
        const p = rotTilt([R * cl * Math.cos(lon), R * cl * Math.sin(lon), R * sl]);
        const latDeg = lat * 180 / Math.PI;
        let lonDeg = (lon * 180 / Math.PI + 110) % 360;
        if (lonDeg > 180) lonDeg -= 360;
        if (lonDeg < -180) lonDeg += 360;
        pts.push(p);
        uvs.push([uOverride ?? (lon / (2 * Math.PI)), (lat + Math.PI / 2) / Math.PI]);
        cols.push(antiqueEarth[earthBiome(latDeg, lonDeg)]);
      };
      for (let j = 1; j < nLat; j++) {
        const lat = -Math.PI / 2 + Math.PI * (j / nLat);
        for (let i = 0; i <= nLon; i++) pushEarth(lat, (2 * Math.PI * i) / nLon, i / nLon);
      }
      const ringIdx = (j, i) => (j - 1) * colsCount + i, tris = [];
      for (let j = 1; j < nLat - 1; j++) {
        for (let i = 0; i < nLon; i++) {
          const a = ringIdx(j, i), b = ringIdx(j, i + 1), c = ringIdx(j + 1, i + 1), d = ringIdx(j + 1, i);
          tris.push([a, b, c], [a, c, d]);
        }
      }
      for (let i = 0; i < nLon; i++) {
        const uMid = (i + .5) / nLon, lonMid = 2 * Math.PI * uMid;
        const sIdx = pts.length; pushEarth(-Math.PI / 2, lonMid, uMid); tris.push([sIdx, ringIdx(1, i + 1), ringIdx(1, i)]);
        const nIdx = pts.length; pushEarth(Math.PI / 2, lonMid, uMid); tris.push([nIdx, ringIdx(nLat - 1, i), ringIdx(nLat - 1, i + 1)]);
      }
      poly(pts, tris, cols, {uvs});
    }, {tile: STONE_TILE}));
    return out;
  },
  // Compact turned walnut three-legged stargazer's observation stool with brass foot-ring stretcher.
  'observation-stool'(kit, e, pal) {
    const h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const walnut = pal.walnut(0, .05, 1.06);
    const oakDark = pal.darkOak(1, .05, .90);
    const brass = pal.surface('brass', 2, .04, 1.04);
    put(out, 'wood', [
      ...kit.turned(at, [0, 0], [[0, h - .034], [.145, h - .034], [.176, h - .022], [.176, h - .005], [.162, h], [0, h]], walnut, {segments: 14, swapUv: true}),
      ...kit.soup(at, ({tube}) => {
        for (let k = 0; k < 3; k++) {
          const a = k * 2 * Math.PI / 3 + .3, ca = Math.cos(a), sa = Math.sin(a);
          tube([[.155 * ca, .155 * sa, 0], [.108 * ca, .108 * sa, h - .028]], [.015, .021], oakDark, {sides: 7, capStart: true, capEnd: false});
        }
      }, {tile: .35}),
    ]);
    put(out, 'brass', kit.soup(at, ({tube}) => {
      tube(ringLoop(14, a => [.135 * Math.cos(a), .135 * Math.sin(a), .19]), .007, brass, {sides: 5, capStart: false, capEnd: false});
    }, {tile: .20}));
    return out;
  },
  // Vintage brass-bound leather-and-timber expedition steamer trunk with raised saddle straps, corner clasps, side handles, and brass lock plate.
  'explorer-trunk'(kit, e, pal) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), out = {};
    const leather = pal.colour([.34, .21, .11], 0, .06);
    const strap = pal.walnut(1, .05, .86);
    const trimWood = pal.darkOak(2, .05, .84);
    const brass = pal.surface('brass', 3, .04, 1.08);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const zLid = h * .76;
    put(out, 'wood', kit.soup(at, ({poly}) => {
      // Main steamer chest carcass & slightly overhanging flat-domed lid
      soupBox(poly, [-hx + .012, hx - .012], [-hy + .012, hy - .012], [.018, zLid], leather, {skip: ['under'], tile: .45});
      soupBox(poly, [-hx + .008, hx - .008], [-hy + .008, hy - .008], [zLid, h - .010], leather, {tile: .45});
      soupBox(poly, [-hx + .026, hx - .026], [-hy + .022, hy - .022], [h - .010, h], trimWood, {skip: ['under'], tile: .45});
      // Base hardwood runners
      for (const sy of [-1, 1]) {
        soupBox(poly, [-hx + .02, hx - .02], [sy * (hy - .042) - .022, sy * (hy - .042) + .022], [0, .020], strap, {skip: ['under'], tile: .45});
      }
      // Two raised leather cinch straps wrapping front, top, and back
      for (const sx of [-1, 1]) {
        const x0 = sx * hx * .52 - .026, x1 = sx * hx * .52 + .026;
        soupBox(poly, [x0, x1], [-hy - .002, -hy + .012], [.025, h - .006], strap, {skip: ['back'], tile: .35});
        soupBox(poly, [x0, x1], [hy - .012, hy + .002], [.025, h - .006], strap, {skip: ['front'], tile: .35});
        soupBox(poly, [x0, x1], [-hy + .006, hy - .006], [h - .005, h + .004], strap, {skip: ['under'], tile: .35});
      }
    }, {tile: .45}));
    put(out, 'brass', kit.soup(at, ({poly, tube}) => {
      // Brass lid-seam valance band & 8 brass corner protector guards
      soupBox(poly, [-hx + .004, hx - .004], [-hy + .004, hy - .004], [zLid - .012, zLid + .012], brassDark, {skip: ['under', 'top'], tile: .25});
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        for (const [z0, z1] of [[.016, .082], [h - .072, h - .006]]) {
          soupBox(poly, [sx > 0 ? hx - .055 : -hx + .002, sx > 0 ? hx - .002 : -hx + .055],
            [sy > 0 ? hy - .055 : -hy + .002, sy > 0 ? hy - .002 : -hy + .055], [z0, z1], brass, {tile: .20});
        }
      }
      // Central brass lock plate, hasp & strap buckles on front (-y)
      soupBox(poly, [-.052, .052], [-hy - .004, -hy + .008], [zLid - .062, zLid + .044], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-.018, .018], [-hy - .010, -hy - .003], [zLid - .030, zLid + .022], brassDark, {skip: ['back'], tile: .20});
      for (const sx of [-1, 1]) {
        const bx = sx * hx * .52;
        soupBox(poly, [bx - .032, bx + .032], [-hy - .008, -hy], [zLid - .022, zLid + .022], brass, {skip: ['back'], tile: .20});
        // Brass end carrying handles
        const ex = sx * (hx - .006);
        tube([[ex, -.075, h * .48], [ex + sx * .020, -.068, h * .44], [ex + sx * .020, .068, h * .44], [ex, .075, h * .48]], .006, brass, {sides: 4, capStart: true, capEnd: true});
      }
    }, {tile: .25}));
    return out;
  },
  // Sculptural brass celestial armillary sphere on a turned walnut stand (resting on the left end of the chart table).
  armillary(kit, e, pal) {
    const at = kit.moved(kit.placed(e), e.parent?.kind === 'chart-table' ? [-.54, -.02, 0] : [0, 0, 0], {turn: .35}), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.10);
    const brassBright = pal.surface('brass', 2, .04, 1.24);
    const brassDark = pal.surface('brass', 3, .04, .78);
    const R = .142, cz = .272, tilt = .41, ct = Math.cos(tilt), st = Math.sin(tilt);
    const tiltP = ([x, y, z]) => [x * ct + z * st, y, cz - x * st + z * ct];

    put(out, 'wood', kit.turned(at, [0, 0], [
      [0, 0], [.082, 0], [.082, .014], [.066, .026], [.032, .040], [.020, .076], [.030, .100], [.026, .112], [0, .112],
    ], walnut, {segments: 10, swapUv: true}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Pedestal neck & outer vertical meridian ring
      tube([[0, 0, .110], [0, 0, cz - R + .004]], [.018, .009], brassDark, {sides: 6, capStart: false, capEnd: true});
      tube(ringLoop(16, a => [R * Math.cos(a), 0, cz + R * Math.sin(a)]), .0065, brass, {sides: 4, capStart: false, capEnd: false});
      // Outer horizon ring
      tube(ringLoop(16, a => [(R + .008) * Math.cos(a), (R + .008) * Math.sin(a), cz]), .007, brassDark, {sides: 4, capStart: false, capEnd: false});
      // Inner tilted colure, equatorial ring & wider zodiac ecliptic band
      const rIn = R * .88;
      tube(ringLoop(14, a => tiltP([0, rIn * Math.cos(a), rIn * Math.sin(a)])), .005, brass, {sides: 4, capStart: false, capEnd: false});
      tube(ringLoop(14, a => tiltP([rIn * Math.cos(a), rIn * Math.sin(a), 0])), .0055, brassBright, {sides: 4, capStart: false, capEnd: false});
      tube(ringLoop(14, a => {
        const x = rIn * Math.cos(a), y = rIn * Math.sin(a), z = .38 * rIn * Math.sin(a);
        const l = Math.hypot(x, y, z) || 1;
        return tiltP([x * rIn / l, y * rIn / l, z * rIn / l]);
      }), .009, brassBright, {sides: 4, capStart: false, capEnd: false});
      // Tilted celestial axis arrow spear & central gilded Earth orb
      tube([tiltP([0, 0, -R - .032]), tiltP([0, 0, R + .046])], .0035, brassBright, {sides: 4, capStart: true, capEnd: true});
      tube([tiltP([0, 0, R + .026]), tiltP([0, 0, R + .054])], [.013, .002], brassBright, {sides: 4, capStart: true, capEnd: true});
      tube([tiltP([0, 0, -.024]), tiltP([0, 0, 0]), tiltP([0, 0, .024])], [.004, .024, .004], brass, {sides: 6, capStart: true, capEnd: true});
    }, {tile: .20}));
    return out;
  },
  // Working cartographer's spread on the chart table: unrolled vintage world map with curled scroll edges, brass dividers, brass spyglass, open leather field journal, and glass inkwell with feather quill.
  'table-chart'(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const atlasCol = pal.colour([.96, .95, .93], 0, .012);
    const parchment = pal.colour([.88, .82, .68], 1, .04);
    const leather = pal.walnut(2, .05, .90);
    const brass = pal.surface('brass', 3, .04, 1.08);
    const brassDark = pal.surface('brass', 4, .04, .76);
    const feather = pal.colour([.94, .92, .86], 5, .02);
    const glass = pal.colour([.64, .76, .84], 6, .02);

    // 1. Unrolled vintage parchment World Map (x = -0.34..+0.26, y = -0.19..+0.15) + open field journal spread (x = +0.34..+0.64)
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      atlasQuad(poly, [-.32, -.19, .004], [.26, -.19, .004], [.26, .15, .004], [-.32, .15, .004], EXPLORER_UV.world, atlasCol, [0, 0, 1]);
      // Open leather journal pages gently tented above spine (centered at x = +0.49, y = +0.04)
      atlasQuad(poly, [.34, -.07, .018], [.49, -.07, .012], [.49, .15, .012], [.34, .15, .018],
        [EXPLORER_UV.journal[0], EXPLORER_UV.journal[1], (EXPLORER_UV.journal[0] + EXPLORER_UV.journal[2]) / 2, EXPLORER_UV.journal[3]], atlasCol, [0, 0, 1]);
      atlasQuad(poly, [.49, -.07, .012], [.64, -.07, .018], [.64, .15, .018], [.49, .15, .012],
        [(EXPLORER_UV.journal[0] + EXPLORER_UV.journal[2]) / 2, EXPLORER_UV.journal[1], EXPLORER_UV.journal[2], EXPLORER_UV.journal[3]], atlasCol, [0, 0, 1]);
    }, {tile: 1}));

    // 2. Curled parchment scroll ends, feather quill & journal covers
    put(out, 'cloth', kit.soup(at, ({tube}) => {
      tube([[-.335, -.19, .020], [-.335, .15, .020]], .018, parchment, {sides: 8, capStart: true, capEnd: true});
      tube([[.268, -.19, .012], [.268, .15, .012]], .010, parchment, {sides: 6, capStart: true, capEnd: true});
      // White feather quill resting in the inkwell
      tube([[.30, .14, .048], [.34, .17, .125], [.37, .19, .175]], [.002, .007, .002], feather, {sides: 4, capStart: false, capEnd: true});
    }, {tile: .30}));
    put(out, 'wood', kit.soup(at, ({poly}) => {
      // Leather journal cover boards beneath open pages
      soupBox(poly, [.332, .648], [-.078, .158], [0, .011], leather, {skip: ['under'], tile: .30});
    }, {tile: .30}));

    // 3. Brass dividers, telescoping spyglass, compass paperweight & inkwell collar
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Brass chart dividers resting diagonally on map
      tube([[-.16, -.10, .009], [-.06, -.02, .013]], [.0025, .0045], brass, {sides: 4, capStart: true, capEnd: true});
      tube([[-.02, -.12, .009], [-.06, -.02, .013]], [.0025, .0045], brass, {sides: 4, capStart: true, capEnd: true});
      // Telescoping brass spyglass resting front-right (x = +0.36..+0.64, y = -0.17)
      tube([[.36, -.18, .020], [.49, -.15, .020]], [.019, .017], brass, {sides: 8, capStart: true, capEnd: true});
      tube([[.49, -.15, .020], [.59, -.128, .020]], [.015, .013], brassDark, {sides: 8, capStart: false, capEnd: true});
      tube([[.59, -.128, .020], [.65, -.114, .020]], [.011, .011], brass, {sides: 8, capStart: false, capEnd: true});
      // Brass inkwell collar at [0.29, 0.13]
      tube([[.29, .13, .036], [.29, .13, .048]], [.014, .012], brass, {sides: 8, capStart: false, capEnd: true});
    }, {tile: .20}));
    put(out, 'glass', kit.soup(at, ({tube}) => {
      // Translucent square-shouldered glass inkwell bottle
      tube([[.29, .13, 0], [.29, .13, .034], [.29, .13, .040]], [.024, .024, .014], glass, {sides: 8, capStart: true, capEnd: true});
    }, {tile: .20}));
    return out;
  },
  // Blown translucent glass specimen bell jar on a turned walnut base displaying branching pink sea coral and glossy sea shells (left side of map chest).
  'bell-jar'(kit, e, pal) {
    const at = kit.moved(kit.placed(e), e.parent?.kind === 'map-chest' ? [-.28, -.02, 0] : [0, 0, 0], {turn: .15}), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const coral = pal.colour([.82, .42, .36], 1, .06);
    const coralTip = pal.colour([.92, .56, .48], 2, .05);
    const shell = pal.colour([.94, .88, .78], 3, .04);
    const glassBody = pal.colour([.80, .90, .92], 4, .014);
    const R = .112, baseH = .034;

    put(out, 'wood', kit.turned(at, [0, 0], [
      [0, 0], [.130, 0], [.130, .016], [.120, .026], [.114, baseH], [0, baseH],
    ], walnut, {segments: 14, swapUv: true}));

    // Branching natural coral specimen & two glossy shells inside the dome
    put(out, 'china', kit.soup(at, ({tube}) => {
      const branches = [
        [[0, 0, baseH], [-.005, .005, .13], [-.032, -.010, .21], [-.048, -.018, .28]],
        [[-.005, .005, .13], [.024, .012, .20], [.045, .020, .275]],
        [[-.020, -.005, .17], [-.008, -.028, .24], [.002, -.036, .30]],
        [[.014, .008, .17], [.030, -.016, .235], [.050, -.022, .27]],
        [[0, 0, baseH + .03], [-.038, .024, .12], [-.056, .034, .19]],
      ];
      for (const pts of branches) {
        tube(pts, pts.map((_, i) => .012 - i * .0025), coral, {sides: 5, capStart: true, capEnd: true});
        const end = pts[pts.length - 1];
        tube([end, [end[0] * 1.12, end[1] * 1.12, end[2] + .022]], [.0045, .0025], coralTip, {sides: 4, capStart: false, capEnd: true});
      }
      // Two glossy conch/scallop shells resting on the plinth base
      tube([[-.058, -.045, baseH + .012], [-.022, -.055, baseH + .022]], [.012, .022], shell, {sides: 7, capStart: true, capEnd: true});
      tube([[.042, -.042, baseH + .014], [.068, -.032, baseH + .018]], [.019, .010], shell, {sides: 7, capStart: true, capEnd: true});
    }, {tile: STONE_TILE}));

    // Translucent spun blown-glass dome with rounded crown & top knob finial (`furniture-glass`)
    const profile = [
      [R, baseH], [R, .265], [R * .94, .308], [R * .76, .348], [R * .46, .378],
      [.014, .394], [.018, .406], [0, .418],
    ];
    put(out, 'glass', kit.turned(at, [0, 0], profile, glassBody, {segments: 14}));
    return out;
  },
  // Brass mariner's astrolabe on a mahogany easel stand paired with stacked leather expedition logs (right side of map chest).
  astrolabe(kit, e, pal) {
    const at = kit.moved(kit.placed(e), e.parent?.kind === 'map-chest' ? [.14, -.02, 0] : [0, 0, 0], {turn: -.18}), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.10);
    const brassDark = pal.surface('brass', 2, .04, .76);
    const leatherA = pal.colour([.46, .20, .14], 3, .05);
    const leatherB = pal.colour([.18, .30, .24], 4, .05);
    const pages = pal.colour([.88, .84, .74], 5, .03);
    const R = .098, cz = .175;

    put(out, 'wood', kit.turned(at, [0, 0], [[0, 0], [.058, 0], [.058, .016], [.024, .032], [.016, .068], [0, .068]], walnut, {segments: 10, swapUv: true}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Brass stand neck + outer graduated astrolabe mater ring + inner rete ring + cross arms + diagonal sighting alidade + top throne ring
      tube([[0, 0, .066], [0, 0, cz - R + .004]], [.012, .007], brassDark, {sides: 5, capStart: false, capEnd: true});
      tube(ringLoop(14, a => [R * Math.cos(a), 0, cz + R * Math.sin(a)]), .0085, brass, {sides: 4, capStart: false, capEnd: false});
      tube(ringLoop(12, a => [R * .62 * Math.cos(a), -.002, cz + R * .62 * Math.sin(a)]), .0045, brassDark, {sides: 4, capStart: false, capEnd: false});
      tube([[-R, 0, cz], [R, 0, cz]], .005, brassDark, {sides: 4, capStart: false, capEnd: false});
      tube([[0, 0, cz - R], [0, 0, cz + R]], .005, brassDark, {sides: 4, capStart: false, capEnd: false});
      // Pivoted diagonal alidade pointer & throne suspension ring
      tube([[-R * .86, -.009, cz - R * .42], [R * .86, -.009, cz + R * .42]], .0055, brass, {sides: 4, capStart: true, capEnd: true});
      tube(ringLoop(8, a => [.018 * Math.cos(a), 0, cz + R + .022 + .018 * Math.sin(a)]), .004, brass, {sides: 4, capStart: false, capEnd: false});
    }, {tile: .20}));
    // Pair of stacked leather expedition logbooks beside the astrolabe (x = +0.26)
    put(out, 'cloth', kit.soup(at, ({poly}) => {
      soupBox(poly, [.15, .36], [-.08, .08], [0, .036], leatherA, {skip: ['under'], tile: .30});
      soupBox(poly, [.16, .355], [-.074, .074], [.005, .031], pages, {skip: ['under', 'top', 'back'], tile: .30});
      soupBox(poly, [.16, .35], [-.07, .08], [.036, .068], leatherB, {skip: ['under'], tile: .30});
    }, {tile: .30}));
    return out;
  },
  // Open hardcover leather star atlas & hinged brass pocket compass resting on the observation stool beside the telescope.
  'star-atlas'(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const atlasCol = pal.colour([.96, .95, .93], 0, .012);
    const leather = pal.walnut(1, .05, .90);
    const brass = pal.surface('brass', 2, .04, 1.10);
    const glass = pal.colour([.82, .90, .94], 3, .015);
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-.135, .105], [-.095, .095], [0, .012], leather, {skip: ['under'], tile: .25});
    }, {tile: .25}));
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      // Open left & right pages displaying Northern Star Chart & Field Journal Spread
      atlasQuad(poly, [-.128, -.086, .022], [-.015, -.086, .014], [-.015, .086, .014], [-.128, .086, .022], EXPLORER_UV.starN, atlasCol, [0, 0, 1]);
      atlasQuad(poly, [-.015, -.086, .014], [.098, -.086, .022], [.098, .086, .022], [-.015, .086, .014], EXPLORER_UV.journal, atlasCol, [0, 0, 1]);
      // Pocket compass dial face at [0.095, -0.095]
      atlasDisc(poly, [.095, -.095, .016], .026, [0, 0, 1], [.3125, .0625, .056], atlasCol, 12);
    }, {tile: 1}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Hinged brass pocket compass body + thin open lid angled back at ~65°
      tube([[.095, -.095, 0], [.095, -.095, .015]], [.031, .031], brass, {sides: 12, capStart: true, capEnd: false});
      tube(ringLoop(12, a => [.095 + .030 * Math.cos(a), -.095 + .030 * Math.sin(a), .015]), .0035, brass, {sides: 4, capStart: false, capEnd: false});
      // Thin hinged cover disc standing open at rear hinge (y = -0.064)
      tube([[.095, -.058, .042], [.095, -.053, .040]], [.028, .028], brass, {sides: 12, capStart: true, capEnd: true});
    }, {tile: .20}));
    put(out, 'glass', kit.soup(at, ({poly}) => {
      atlasDisc(poly, [.095, -.095, .018], .027, [0, 0, 1], [.5, .5, .1], glass, 10);
    }, {tile: .20}));
    return out;
  },
  // Expedition steamer trunk topper: brass hurricane storm lantern with blown-glass chimney + coiled natural-hemp expedition rope.
  'expedition-gear'(kit, e, pal) {
    const at = kit.placed(e), out = {};
    const brass = pal.surface('brass', 0, .04, 1.08);
    const brassDark = pal.surface('brass', 1, .04, .76);
    const hemp = pal.colour([.74, .64, .44], 2, .07);
    const glassBody = pal.colour([.86, .92, .94], 3, .014);
    const lx = -.22, ly = -.01;

    // 1. Vintage brass hurricane storm lantern (left)
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Oil fount reservoir & burner collar
      tube([[lx, ly, 0], [lx, ly, .022], [lx, ly, .062], [lx, ly, .090]], [.082, .086, .072, .044], brass, {sides: 10, capStart: true, capEnd: true});
      // Ventilated brass hood cap & finial ring
      tube([[lx, ly, .240], [lx, ly, .268], [lx, ly, .308]], [.068, .052, .020], brassDark, {sides: 10, capStart: true, capEnd: true});
      // Paired side air-draft tubes flanking the glass chimney
      for (const sx of [-1, 1]) {
        tube([[lx + sx * .068, ly, .052], [lx + sx * .096, ly, .092], [lx + sx * .096, ly, .238], [lx + sx * .054, ly, .268]], .0085, brass, {sides: 4, capStart: false, capEnd: false});
      }
      // Arched brass wire bail handle over top
      const bail = [];
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (i / 8);
        bail.push([lx + .094 * Math.cos(a), ly, .245 + .115 * Math.sin(a)]);
      }
      tube(bail, .0038, brass, {sides: 4, capStart: true, capEnd: true});
    }, {tile: .25}));
    put(out, 'glass', kit.turned(at, [lx, ly], [
      [.044, .090], [.060, .135], [.064, .175], [.054, .218], [.044, .244],
    ], glassBody, {segments: 12}));

    // 2. Three-turn coiled natural-hemp expedition rope (right, at [0.18, 0.01])
    put(out, 'cloth', kit.soup(at, ({tube}) => {
      const rx = .18, ry = .01;
      for (const [rad, z] of [[.132, .017], [.098, .017], [.115, .046]]) {
        tube(ringLoop(12, a => [rx + rad * Math.cos(a), ry + rad * Math.sin(a), z]), .017, hemp, {sides: 5, capStart: false, capEnd: false});
      }
    }, {tile: .25}));
    return out;
  },
  // Carved mahogany eight-spoke nautical ship's wheel mounted on the sunlit west gable wall.
  'ships-wheel'(kit, e, pal) {
    const at = kit.moved(kit.placed(e), [0, -.042, e.z]), out = {};
    const mahog = pal.darkOak(0, .05, .94);
    const walnut = pal.walnut(1, .05, 1.04);
    const brass = pal.surface('brass', 2, .04, 1.08);
    const R = .275, hOut = .372;
    put(out, 'wood', kit.soup(at, ({tube}) => {
      // Laminated mahogany outer rim ring
      tube(ringLoop(16, a => [R * Math.cos(a), 0, R * Math.sin(a)]), .022, mahog, {sides: 5, capStart: false, capEnd: false});
      // Turned central nave hub
      tube([[0, .032, 0], [0, -.026, 0]], [.068, .056], walnut, {sides: 10, capStart: true, capEnd: true});
      // 8 turned radial spokes extending into tapered outer handles
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
        tube([[.052 * ca, 0, .052 * sa], [R * ca, 0, R * sa], [.33 * ca, 0, .33 * sa], [hOut * ca, 0, hOut * sa]],
          [.013, .011, .015, .009], mahog, {sides: 4, capStart: false, capEnd: true});
      }
    }, {tile: .35}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      // Gleaming brass hub cap & inner rim trim ring
      tube([[0, -.024, 0], [0, -.036, 0]], [.046, .036], brass, {sides: 8, capStart: false, capEnd: true});
      tube(ringLoop(16, a => [(R - .024) * Math.cos(a), -.008, (R - .024) * Math.sin(a)]), .006, brass, {sides: 4, capStart: false, capEnd: false});
    }, {tile: .20}));
    return out;
  },
  // Museum-framed 19th-century oil painting of a three-masted tall ship battling a storm at sea:
  // stepped dark-walnut gallery molding, recessed gilt brass inner slip, and a centered brass nameplate on the bottom rail.
  'storm-painting'(kit, e, pal) {
    const w = e.along[1] - e.along[0], h = KINDS[e.kind].height, at = kit.moved(kit.placed(e), [0, 0, e.z]), out = {};
    const walnut = pal.walnut(0, .05, 1.04);
    const walnutMid = pal.darkOak(1, .05, .88);
    const brass = pal.surface('brass', 2, .04, 1.08);
    const brassDark = pal.surface('brass', 3, .04, .76);
    const atlasCol = pal.colour([.97, .96, .94], 4, .010);
    const fw = .056, stepW = .028, dep = .044, hw = w / 2, hh = h / 2, iw = hw - fw, ih = hh - fw;
    // 1. Stepped dark-walnut gallery frame surround (outer molding + recessed inner cove)
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-hw, hw], [-dep, 0], [hh - stepW, hh], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-hw, hw], [-dep, 0], [-hh, -hh + stepW], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-hw, -hw + stepW], [-dep, 0], [-hh + stepW, hh - stepW], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [hw - stepW, hw], [-dep, 0], [-hh + stepW, hh - stepW], walnut, {skip: ['back'], tile: .35});
      // Recessed inner cove step
      const mw = hw - stepW, mh = hh - stepW, depIn = dep - .012;
      soupBox(poly, [-mw, mw], [-depIn, 0], [ih, mh], walnutMid, {skip: ['back'], tile: .35});
      soupBox(poly, [-mw, mw], [-depIn, 0], [-mh, -ih], walnutMid, {skip: ['back'], tile: .35});
      soupBox(poly, [-mw, -iw], [-depIn, 0], [-ih, ih], walnutMid, {skip: ['back'], tile: .35});
      soupBox(poly, [iw, mw], [-depIn, 0], [-ih, ih], walnutMid, {skip: ['back'], tile: .35});
    }, {tile: .35}));
    // 2. Gilt brass inner slip + centered museum brass nameplate on the bottom rail
    put(out, 'brass', kit.soup(at, ({poly}) => {
      const g = .010;
      soupBox(poly, [-iw - g, iw + g], [-.028, -.016], [ih, ih + g], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-iw - g, iw + g], [-.028, -.016], [-ih - g, -ih], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-iw - g, -iw], [-.028, -.016], [-ih, ih], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [iw, iw + g], [-.028, -.016], [-ih, ih], brass, {skip: ['back'], tile: .20});
      // Engraved brass gallery plaque centered on bottom rail
      const py = -dep, pz0 = -hh + .007, pz1 = -hh + .026;
      soupBox(poly, [-.078, .078], [py - .005, py], [pz0, pz1], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-.070, .070], [py - .0065, py - .0048], [pz0 + .004, pz1 - .004], brassDark, {skip: ['back'], tile: .20});
    }, {tile: .20}));
    // 3. Oil-on-linen storm-at-sea tall ship canvas (`explorer-atlas` Region S)
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      atlasQuad(poly, [-iw, -.018, -ih], [iw, -.018, -ih], [iw, -.018, ih], [-iw, -.018, ih], EXPLORER_UV.storm, atlasCol, [0, -1, 0]);
    }, {tile: 1}));
    return out;
  },
  // Matched wall-hung brass Ship's Barometer (left) and Ship's Chronometer (right) with walnut backplates and glass bezels.
  'ship-instruments'(kit, e, pal) {
    const at = kit.moved(kit.placed(e), [0, 0, e.z]), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.10);
    const atlasCol = pal.colour([.96, .95, .93], 2, .012);
    const glass = pal.colour([.82, .90, .94], 3, .015);
    const dials = [
      {x: -.14, r: .155, uv: [.0625, .0625, .056]}, // Ship's Barometer
      {x:  .19, r: .118, uv: [.1875, .0625, .056]}, // Ship's Chronometer
    ];
    put(out, 'wood', kit.soup(at, ({tube}) => {
      for (const d of dials) tube([[d.x, 0, 0], [d.x, -.018, 0]], [d.r + .022, d.r + .016], walnut, {sides: 12, capStart: false, capEnd: true});
    }, {tile: .35}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      for (const d of dials) {
        tube([[d.x, -.016, 0], [d.x, -.054, 0]], [d.r, d.r * .95], brass, {sides: 12, capStart: false, capEnd: false});
        tube(ringLoop(12, a => [d.x + d.r * .95 * Math.cos(a), -.054, d.r * .95 * Math.sin(a)]), .010, brass, {sides: 4, capStart: false, capEnd: false});
      }
      // Suspension ring atop barometer
      tube(ringLoop(8, a => [-.14 + .024 * Math.cos(a), -.026, .180 + .024 * Math.sin(a)]), .0045, brass, {sides: 4, capStart: false, capEnd: false});
    }, {tile: .20}));
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      for (const d of dials) atlasDisc(poly, [d.x, -.050, 0], d.r * .88, [0, -1, 0], d.uv, atlasCol, 12);
    }, {tile: 1}));
    put(out, 'glass', kit.soup(at, ({poly}) => {
      for (const d of dials) atlasDisc(poly, [d.x, -.057, 0], d.r * .89, [0, -1, 0], [.5, .5, .1], glass, 12);
    }, {tile: .20}));
    return out;
  },
  // Framed celestial star chart or coastal archipelago chart (South Eave Triptych behind the daybed).
  'chart-frame'(kit, e, pal) {
    const uv = e.id.endsWith('-1') ? EXPLORER_UV.starN : e.id.endsWith('-2') ? EXPLORER_UV.starS : EXPLORER_UV.coastal;
    return framedAtlasPiece(kit, e, pal, uv, {frameW: .038, depth: .030, gilt: true});
  },
  // Large double-molded dark walnut framed World & Ocean Chart centered on the tall North Wall.
  'framed-map'(kit, e, pal) {
    return framedAtlasPiece(kit, e, pal, EXPLORER_UV.world, {frameW: .048, depth: .038, gilt: true});
  },
  // Portrait dark walnut framed Botanical or Alpine Peak expedition plate on the North Wall.
  'expedition-plate'(kit, e, pal) {
    const uv = e.id.includes('east') ? EXPLORER_UV.alpine : EXPLORER_UV.botanical;
    return framedAtlasPiece(kit, e, pal, uv, {frameW: .032, depth: .028, gilt: false});
  },
  // Museum framed Butterfly Specimen Case: deep dark-walnut shadowbox, recessed linen pinning board with 6 labeled species, subtle 3D lifted wing reliefs, brass pins, and translucent glass glazing.
  'butterfly-case'(kit, e, pal) {
    const w = e.along[1] - e.along[0], h = KINDS[e.kind].height, at = kit.moved(kit.placed(e), [0, 0, e.z]), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const walnutIn = pal.darkOak(1, .05, .82);
    const brass = pal.surface('brass', 2, .04, 1.10);
    const atlasCol = pal.colour([.96, .95, .93], 3, .012);
    const glass = pal.colour([.84, .91, .94], 4, .014);
    const fw = .038, dep = .056, hw = w / 2, hh = h / 2, iw = hw - fw, ih = hh - fw;

    // 1. Deep shadowbox wooden surround (4 rails + back board)
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-hw, hw], [-dep, 0], [ih, hh], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-hw, hw], [-dep, 0], [-hh, -ih], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-hw, -iw], [-dep, 0], [-ih, ih], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [iw, hw], [-dep, 0], [-ih, ih], walnut, {skip: ['back'], tile: .35});
      soupBox(poly, [-iw, iw], [-.014, 0], [-ih, ih], walnutIn, {skip: ['back', 'front'], tile: .35});
    }, {tile: .35}));

    // 2. Recessed pinned Lepidoptera mounting board (`explorer-atlas` Region F)
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      atlasQuad(poly, [-iw, -.016, -ih], [iw, -.016, -ih], [iw, -.016, ih], [-iw, -.016, ih], EXPLORER_UV.butterflies, atlasCol, [0, -1, 0]);
    }, {tile: 1}));

    // 3. Subtle 3D gently lifted butterfly wing reliefs inside the shadowbox + tiny brass mounting pin heads
    const wingSpecs = [
      {col: pal.colour([.18, .50, .86], 10, .03)}, // Morpho blue
      {col: pal.colour([.88, .72, .22], 11, .03)}, // Tiger Swallowtail gold
      {col: pal.colour([.86, .42, .14], 12, .03)}, // Monarch orange
      {col: pal.colour([.18, .64, .34], 13, .03)}, // Emerald Birdwing
      {col: pal.colour([.64, .20, .15], 14, .03)}, // Peacock crimson
      {col: pal.colour([.88, .85, .74], 15, .03)}, // Ivory Apollo
    ];
    put(out, 'cloth', kit.soup(at, ({poly}) => {
      wingSpecs.forEach((sp, idx) => {
        const col = idx % 3, row = Math.floor(idx / 3);
        // Align 3×2 reliefs with painted specimen positions inside Region F (512×384)
        const bx = -iw + (iw * 2) * ((92 + col * 164) / 512);
        const bz = ih - (ih * 2) * ((114 + row * 164) / 384);
        const span = iw * .22, up = ih * .15, dn = ih * .14, liftY = -.030;
        for (const s of [-1, 1]) {
          poly([
            [bx, -.020, bz + up * .18], [bx + s * span, liftY, bz + up],
            [bx + s * span * .82, liftY + .003, bz - dn], [bx, -.020, bz - dn * .65],
          ], [[0, 1, 2], [0, 2, 3]], sp.col, {nHint: [0, -1, 0]});
        }
      });
    }, {tile: .20}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      for (let idx = 0; idx < 6; idx++) {
        const col = idx % 3, row = Math.floor(idx / 3);
        const bx = -iw + (iw * 2) * ((92 + col * 164) / 512);
        const bz = ih - (ih * 2) * ((114 + row * 164) / 384);
        tube([[bx, -.016, bz], [bx, -.029, bz]], [.0022, .0032], brass, {sides: 5, capStart: false, capEnd: true});
      }
      // Subtle brass corner corner-lacing brackets on shadowbox face
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        tube([[sx * (hw - .018), -dep, sz * (hh - .018)], [sx * (hw - .018), -dep - .004, sz * (hh - .018)]], .005, brass, {sides: 6, capStart: false, capEnd: true});
      }
    }, {tile: .20}));

    // 4. Translucent museum glass front pane sealing the shadowbox (`furniture-glass`)
    put(out, 'glass', kit.soup(at, ({poly}) => {
      atlasQuad(poly, [-iw, -dep + .006, -ih], [iw, -dep + .006, -ih], [iw, -dep + .006, ih], [-iw, -dep + .006, ih], [0, 0, 1, 1], glass, [0, -1, 0]);
    }, {tile: .40}));
    return out;
  },
  // Vertical walnut brass instrument panel flanking the Library Nook doorway: 16-point compass rose stacked above a ship's barometer.
  'compass-panel'(kit, e, pal) {
    const w = e.along[1] - e.along[0], h = KINDS[e.kind].height, at = kit.moved(kit.placed(e), [0, 0, e.z]), out = {};
    const walnut = pal.walnut(0, .05, 1.05);
    const brass = pal.surface('brass', 1, .04, 1.10);
    const atlasCol = pal.colour([.96, .95, .93], 2, .012);
    const glass = pal.colour([.82, .90, .94], 3, .015);
    const hw = w / 2, hh = h / 2, r = Math.min(hw - .055, hh * .38);
    const dials = [
      {z:  hh * .44, uv: [.3125, .0625, .056]}, // 16-Point Compass Rose
      {z: -hh * .44, uv: [.0625, .0625, .056]}, // Barometer
    ];
    put(out, 'wood', kit.soup(at, ({poly}) => {
      soupBox(poly, [-hw, hw], [-.024, 0], [-hh, hh], walnut, {skip: ['back'], tile: .35});
    }, {tile: .35}));
    put(out, 'brass', kit.soup(at, ({tube}) => {
      for (const d of dials) {
        tube([[0, -.022, d.z], [0, -.054, d.z]], [r, r * .95], brass, {sides: 12, capStart: false, capEnd: false});
        tube(ringLoop(12, a => [r * .95 * Math.cos(a), -.054, d.z + r * .95 * Math.sin(a)]), .009, brass, {sides: 4, capStart: false, capEnd: false});
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        tube([[sx * (hw - .028), -.024, sz * (hh - .028)], [sx * (hw - .028), -.030, sz * (hh - .028)]], .0055, brass, {sides: 5, capStart: false, capEnd: true});
      }
    }, {tile: .20}));
    put(out, 'atlas', kit.soup(at, ({poly}) => {
      for (const d of dials) atlasDisc(poly, [0, -.050, d.z], r * .88, [0, -1, 0], d.uv, atlasCol, 12);
    }, {tile: 1}));
    put(out, 'glass', kit.soup(at, ({poly}) => {
      for (const d of dials) atlasDisc(poly, [0, -.057, d.z], r * .89, [0, -1, 0], [.5, .5, .1], glass, 12);
    }, {tile: .20}));
    return out;
  },
};

// UV regions [u0, v0, u1, v1] inside public/assets/lakeside-interior-v1/explorer-atlas.webp (2048×2048, Three.js flipY = true).
export const EXPLORER_UV = Object.freeze({
  storm:       Object.freeze([.004, .691, .496, .996]),
  world:       Object.freeze([.504, .691, .996, .996]),
  starN:       Object.freeze([.004, .442, .246, .683]),
  starS:       Object.freeze([.254, .442, .496, .683]),
  coastal:     Object.freeze([.004, .192, .246, .433]),
  botanical:   Object.freeze([.254, .192, .371, .433]),
  alpine:      Object.freeze([.379, .192, .496, .433]),
  butterflies: Object.freeze([.504, .317, .996, .683]),
  journal:     Object.freeze([.379, .004, .496, .121]),
});

function ringLoop(n, fn) {
  return Array.from({length: n + 1}, (_, i) => fn((2 * Math.PI * i) / n));
}

function atlasQuad(poly, p00, p10, p11, p01, [u0, v0, u1, v1], col, nHint) {
  poly([p00, p10, p11, p01], [[0, 1, 2], [0, 2, 3]], col, {nHint, uvs: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]});
}

function atlasDisc(poly, [cx, cy, cz], r, nHint, [uc, vc, ur], col, segs = 14) {
  const pts = [[cx, cy, cz]], uvs = [[uc, vc]], tris = [];
  const horiz = Math.abs(nHint[2]) > .5;
  for (let i = 0; i <= segs; i++) {
    const a = (2 * Math.PI * i) / segs, ca = Math.cos(a), sa = Math.sin(a);
    pts.push(horiz ? [cx + r * ca, cy + r * sa, cz] : [cx + r * ca, cy, cz + r * sa]);
    uvs.push([uc + ur * ca, vc + ur * sa]);
  }
  for (let i = 1; i <= segs; i++) tris.push([0, i, i + 1]);
  poly(pts, tris, col, {nHint, uvs});
}

function framedAtlasPiece(kit, e, pal, uvRect, {frameW = .038, depth = .032, gilt = false, frame = 'walnut', surface = 'atlas'} = {}) {
  const w = e.along[1] - e.along[0], h = KINDS[e.kind].height, at = kit.moved(kit.placed(e), [0, 0, e.z]), out = {};
  const timber = pal[frame](0, .05, 1.05);
  const atlasCol = pal.colour([.96, .95, .93], 2, .012);
  const hw = w / 2, hh = h / 2, iw = hw - frameW, ih = hh - frameW;
  put(out, 'wood', kit.soup(at, ({poly}) => {
    soupBox(poly, [-hw, hw], [-depth, 0], [ih, hh], timber, {skip: ['back'], tile: .35});
    soupBox(poly, [-hw, hw], [-depth, 0], [-hh, -ih], timber, {skip: ['back'], tile: .35});
    soupBox(poly, [-hw, -iw], [-depth, 0], [-ih, ih], timber, {skip: ['back'], tile: .35});
    soupBox(poly, [iw, hw], [-depth, 0], [-ih, ih], timber, {skip: ['back'], tile: .35});
  }, {tile: .35}));
  if (gilt) {
    const brass = pal.surface('brass', 1, .04, 1.06), g = .008;
    put(out, 'brass', kit.soup(at, ({poly}) => {
      soupBox(poly, [-iw - g, iw + g], [-depth + .004, -.010], [ih, ih + g], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-iw - g, iw + g], [-depth + .004, -.010], [-ih - g, -ih], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-iw - g, -iw], [-depth + .004, -.010], [-ih, ih], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [iw, iw + g], [-depth + .004, -.010], [-ih, ih], brass, {skip: ['back'], tile: .20});
    }, {tile: .20}));
  }
  put(out, surface, kit.soup(at, ({poly}) => {
    atlasQuad(poly, [-iw, -.014, -ih], [iw, -.014, -ih], [iw, -.014, ih], [-iw, -.014, ih], uvRect, atlasCol, [0, -1, 0]);
  }, {tile: 1}));
  return out;
}

// Subtracts sorted cutout intervals `holes` ([lo, hi]) from [x0, x1], returning remaining non-empty spans.
function subtractSpans([x0, x1], holes) {
  let spans = [[x0, x1]];
  for (const [lo, hi] of holes) {
    const next = [];
    for (const [a, b] of spans) {
      if (hi <= a || lo >= b) { next.push([a, b]); continue; }
      if (lo > a) next.push([a, lo]);
      if (hi < b) next.push([hi, b]);
    }
    spans = next;
  }
  return spans;
}

// Local frame for a slotted shelf instrument: drops to its shelf when set on a bookshelf, else rests on its parent's top.
function shelfSlotFrame(kit, e, kind) {
  const base = kit.placed(e);
  if (e.parent?.kind !== 'bookshelf') return base;
  const slot = BOOKSHELF_SLOTS[kind];
  return kit.moved(base, [slot.x, slot.y, BOOKSHELF_SHELVES[slot.shelf] - KINDS.bookshelf.height], {turn: slot.turn});
}

// Axis-aligned box built inside a `kit.soup` callback with guaranteed outward normals and per-face planar UVs.
const BOX_TRIS = [[0, 1, 2], [0, 2, 3]];
const BOX_FACES = [
  ['under', [0, 2, 3, 1], [0, 0, -1], 0, 1],
  ['top',   [4, 5, 7, 6], [0, 0,  1], 0, 1],
  ['front', [0, 1, 5, 4], [0, -1, 0], 0, 2],
  ['back',  [2, 6, 7, 3], [0,  1, 0], 0, 2],
  ['left',  [0, 4, 6, 2], [-1, 0, 0], 1, 2],
  ['right', [1, 3, 7, 5], [ 1, 0, 0], 1, 2],
];

function soupBox(poly, [x0, x1], [y0, y1], [z0, z1], col, {skip = [], tile = .35} = {}) {
  const c = Array.from({length: 8}, (_, k) => [k & 1 ? x1 : x0, k & 2 ? y1 : y0, k & 4 ? z1 : z0]);
  for (const [name, idx, nHint, u, v] of BOX_FACES) {
    if (skip.includes(name)) continue;
    const pts = idx.map(k => c[k]);
    poly(pts, BOX_TRIS, col, {nHint, uvs: pts.map(p => [p[u] / tile, p[v] / tile])});
  }
}

// Extruded curved band between `inner` and `outer` polylines in the x-z plane across y ∈ [y0, y1], sharing vertices along each strip.
function soupArcBand(poly, inner, outer, y0, y1, col, {frontOnly = false, tile = .25} = {}) {
  const n = inner.length, stripTris = [];
  for (let i = 0; i < n - 1; i++) {
    const a = 2 * i, b = a + 1, c = a + 3, d = a + 2;
    stripTris.push([a, b, c], [a, c, d]);
  }
  const frontPts = [], frontUvs = [], backPts = [], backUvs = [], outPts = [], outUvs = [], inPts = [], inUvs = [];
  let sOut = 0, sIn = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      sOut += Math.hypot(outer[i][0] - outer[i - 1][0], outer[i][2] - outer[i - 1][2]);
      sIn += Math.hypot(inner[i][0] - inner[i - 1][0], inner[i][2] - inner[i - 1][2]);
    }
    frontPts.push([inner[i][0], y0, inner[i][2]], [outer[i][0], y0, outer[i][2]]);
    frontUvs.push([inner[i][0] / tile, inner[i][2] / tile], [outer[i][0] / tile, outer[i][2] / tile]);
    if (!frontOnly) {
      backPts.push([outer[i][0], y1, outer[i][2]], [inner[i][0], y1, inner[i][2]]);
      backUvs.push([outer[i][0] / tile, outer[i][2] / tile], [inner[i][0] / tile, inner[i][2] / tile]);
      outPts.push([outer[i][0], y0, outer[i][2]], [outer[i][0], y1, outer[i][2]]);
      outUvs.push([sOut / tile, y0 / tile], [sOut / tile, y1 / tile]);
      inPts.push([inner[i][0], y1, inner[i][2]], [inner[i][0], y0, inner[i][2]]);
      inUvs.push([sIn / tile, y1 / tile], [sIn / tile, y0 / tile]);
    }
  }
  poly(frontPts, stripTris, col, {nHint: [0, -1, 0], uvs: frontUvs});
  if (frontOnly) return;
  poly(backPts, stripTris, col, {nHint: [0, 1, 0], uvs: backUvs});
  poly(outPts, stripTris, col, {nHint: [0, 0, -1], uvs: outUvs});
  poly(inPts, stripTris, col, {nHint: [0, 0, 1], uvs: inUvs});
  for (const [k, dir] of [[0, [-1, 0, 0]], [n - 1, [1, 0, 0]]]) {
    const ik = inner[k], ok = outer[k], w = Math.hypot(ok[0] - ik[0], ok[2] - ik[2]);
    const capPts = [[ik[0], y0, ik[2]], [ok[0], y0, ok[2]], [ok[0], y1, ok[2]], [ik[0], y1, ik[2]]];
    const capUvs = [[0, y0 / tile], [w / tile, y0 / tile], [w / tile, y1 / tile], [0, y1 / tile]];
    poly(capPts, [[0, 1, 2], [0, 2, 3]], col, {nHint: dir, uvs: capUvs});
  }
}

// Analytical Earth biome key for a vintage terrestrial globe: deep cerulean oceans, shallow coastal shelves,
// lush green temperate/tropical landmasses, warm parchment-ochre deserts, and pale polar ice caps.
const EARTH_LOBES = [
  // North America & Greenland
  [58, -106, 14, 34], [40, -98, 12, 24], [64, -150, 7, 16], [21, -100, 9, 9], [13, -86, 5, 8], [72, -42, 9, 16],
  // South America
  [-5, -62, 14, 18], [-12, -46, 10, 12], [-28, -64, 16, 9], [-46, -70, 10, 5],
  // Europe
  [49, 12, 10, 17], [40, -4, 5, 6], [54, -3, 4.5, 4.5], [63, 17, 8, 9],
  // Africa & Madagascar
  [22, 12, 13, 24], [6, 38, 10, 11], [-8, 24, 18, 13], [-26, 24, 10, 9], [-19, 47, 6, 3],
  // Asia & Japan
  [56, 76, 16, 56], [62, 135, 11, 28], [26, 46, 9, 12], [21, 79, 10, 9], [35, 108, 13, 18], [15, 102, 8, 8], [0, 114, 6, 14], [37, 139, 6, 4],
  // Australia & New Zealand
  [-25, 134, 11, 18], [-42, 173, 5, 3],
];
function earthBiome(lat, lon) {
  if (lat > 76 || lat < -68) return 'ice';
  let best = 99;
  for (let i = 0; i < EARTH_LOBES.length; i++) {
    const [cLat, cLon, rLat, rLon] = EARTH_LOBES[i];
    const u = (lat - cLat) / rLat;
    let dl = lon - cLon;
    if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
    const v = dl / rLon, d = u * u + v * v;
    if (d < best) best = d;
  }
  if (best > 1.28) return 'ocean';
  if (best > 1.0) return 'coast';
  if (lat > 63 && lon > -60 && lon < -20) return 'greenland';
  const arid = (lat > 14 && lat < 33 && lon > -16 && lon < 58)
    || (lat > 32 && lat < 46 && lon > 52 && lon < 96)
    || (lat > -31 && lat < -17 && lon > 118 && lon < 144)
    || (lat > 26 && lat < 39 && lon > -117 && lon < -101);
  if (arid) return 'arid';
  if (lat > 60) return 'tundra';
  return Math.abs(lat) < 20 ? 'tropics' : 'temperate';
}

// Smooth Catmull-Rom interpolation through local 3D control points for organic climbing vines and arching orchid spikes.
function sampleSpline(ctrl, subs = 4) {
  if (ctrl.length < 2) return ctrl;
  const out = [];
  const at = i => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < subs; s++) {
      const t = s / subs, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map(c => .5 * (
        2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2
        + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3
      )));
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}
function polylineLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += V.len(V.sub(pts[i], pts[i - 1]));
  return len;
}

// Soft domestic cloth tints for folded linen: cream, warm ivory, oatmeal, faded blue, sage-grey.
function linenPalette(pal) {
  return [
    pal.surface('cloth', 1, .05, 1.02),
    pal.surface('cloth', 2, .05, .92),
    pal.surface('cloth', 3, .06, .82),
    pal.blue(4, .08, .92),
    pal.green(5, .08, .90),
  ];
}

// Stacks of folded sheets/towels across [x0, x1] on shelf z0 (reaching from y0 back to y1): horizontal layered cushions with softly
// rounded tapered front edges so each stack reads as folded cloth, with an optional triangle of three rolled towels on one side.
function linens(kit, at, [x0, x1], y0, y1, z0, {head = .30, seed = 1, colours, rolled = false} = {}) {
  const gs = [], span = (x1 - x0) * LINEN_FILL, rng = i => hash(seed * 31 + i, 17);
  const avail = Math.max(.08, head - .03);
  let x = x0 + .025 + rng(1) * .018, end = x0 + .02 + span, stackIdx = 0;
  if (rolled && end - x > .28 && avail >= .16) {
    // a neat pyramid of three rolled bath towels lying front-to-back along y
    const r = .044, rx = x + .10, ry0 = y0 + .01, ry1 = Math.min(y1 - .01, y0 + .24);
    const tone = colours[Math.floor(rng(2) * colours.length) % colours.length];
    const tone2 = colours[(Math.floor(rng(3) * colours.length) + 1) % colours.length];
    gs.push(
      ...kit.roll(at, [rx - r - .004, ry0, z0 + r], [rx - r - .004, ry1, z0 + r], r, tone, {sides: 7}),
      ...kit.roll(at, [rx + r + .004, ry0, z0 + r], [rx + r + .004, ry1, z0 + r], r, tone, {sides: 7}),
      ...kit.roll(at, [rx, ry0 + .006, z0 + r * 2.65], [rx, ry1 - .006, z0 + r * 2.65], r, tone2, {sides: 7}),
    );
    x += .23;
  }
  while (x + .22 < end) {
    const k = stackIdx++ * 19 + 10;
    const w = Math.min(end - x, .28 + rng(k) * .09);
    const layers = Math.min(3, Math.max(2, Math.floor((avail * (.70 + rng(k + 1) * .26)) / .072)));
    const baseTone = Math.floor(rng(k + 2) * colours.length);
    let z = z0;
    for (let li = 0; li < layers; li++) {
      const thick = .062 + rng(k + 3 + li) * .018;
      if (z + thick > z0 + avail) break;
      const jx = (rng(k + 9 + li) - .5) * .014, jy = rng(k + 14 + li) * .015;
      const colour = colours[(baseTone + (li === layers - 1 ? 1 : 0)) % colours.length];
      gs.push(...kit.cushion(at, [x + jx, x + w + jx], [y0 + jy, y1], [z, z + thick], colour,
        {seed: seed * 13 + stackIdx * 7 + li, bulge: .48, sag: .12, taper: .36, cuts: 2, skip: ['under', 'back']}));
      z += thick * .95;
    }
    x += w + .04 + rng(k + 18) * .025;
  }
  return gs;
}

// A stadium-plan lofted vessel (straight sides along x, semicircular ends of radius ry): `profile` is [[rx, ry, z], ...] from bottom to inside.
function stadiumLoft(kit, at, profile, colourOf, {ends = 6, tile = STONE_TILE} = {}) {
  const dirs = [];
  for (let i = 0; i <= ends; i++) { const a = -Math.PI / 2 + Math.PI * i / ends; dirs.push([1, Math.cos(a), Math.sin(a)]); }
  for (let i = 0; i <= ends; i++) { const a = Math.PI / 2 + Math.PI * i / ends; dirs.push([-1, Math.cos(a), Math.sin(a)]); }
  dirs.push(dirs[0]);
  const spans = profile.slice(1).map(([, ry, z], k) => {
    const [, ry0, z0] = profile[k], l = Math.hypot(ry - ry0, z - z0);
    return l < 1e-9 ? null : [(z - z0) / l, -(ry - ry0) / l];
  });
  const flat = profile.map((_, k) => {
    const [p, q] = [spans[k - 1], spans[k]], m = p && q ? [p[0] + q[0], p[1] + q[1]] : p || q || [1, 0], l = Math.hypot(...m) || 1;
    return [m[0] / l, m[1] / l];
  });
  const rows = profile.map(([rx, ry, z]) => dirs.map(([side, ca, sa]) => rx === 0 && ry === 0 ? [0, 0, z] : [side * Math.max(0, rx - ry) + ry * ca, ry * sa, z]));
  const normals = flat.map(([nr, nz]) => dirs.map(([, ca, sa]) => [nr * ca, nr * sa, nz]));
  return kit.grid(at, rows, normals, colourOf, tile);
}

// `treads` is the stair's tread count (buildInterior's), which the newel's balusters follow.
// `weightsAt(point, normal, roomId)` is the light field's weights at a point of the interior frame, in that room.
// `recipes` (RECIPES unless given) are the recipes by kind; `only` (a Set of room ids, or null) limits what is made, grounded and reported;
// `skipped` in the result names every piece passed over (empty when none).
export function buildFurniture(THREE, {interior: I, art, interiorArt = null, light, flat = null, face, lit, tint, materials, treads, recipes = RECIPES, only = null, name = 'furniture', weightsAt = () => ({day: 0, lamp: 0, fire: 0, room: -1, spill: 0, spillRoom: -1})}) {
  const kit = createKit(THREE, {face, lit}), plain = createKit(THREE, {face, lit: g => g}), byId = new Map(I.furniture.map(e => [e.id, e])), rooms = new Map(I.rooms.map(r => [r.id, r]));
  const entries = only ? I.furniture.filter(e => only.has(e?.room)) : I.furniture;
  const hasReal = !!interiorArt?.surfaces;
  const baseColours = hasReal ? REAL_COLOURS : COLOURS;
  const colours = light || flat ? baseColours : Object.fromEntries(Object.entries(baseColours).map(([k, c]) => [k, c.map(v => v / FLAT)]));
  const paletteFor = seed => ({seed, random: k => hash(k, 11, seed),
    // the shades' own: pale and neutral, not lit by the room's weights, so not taken back by the flat light's ratio
    shade: (k = 0, spread = .04) => tint([1, 1, 1], seed + k, spread),
    // custom linear RGB tint (for botanicals, terracotta, glazed ceramic pots), calibrated to unlit FLAT fallback like named colours
    colour: (rgb, k = 0, spread = .06) => tint(rgb.map(v => v * (light || flat ? 1 : 1 / FLAT)), seed + k, hasReal ? spread * .65 : spread),
    surface: (name, k = 0, spread = .08, times = 1) => {
      const s = SURFACES[name];
      if (!s) throw new Error(`unknown surface ${name}`);
      // Realistic white porcelain & bone china stay clean and crisp without the old dark-stone >1.0 brightness boost.
      const isPorc = hasReal && (name === 'enamel' || name === 'china');
      const mult = isPorc ? Math.min(1, times) : times;
      const noiseSpread = isPorc ? Math.min(spread, .018) : (hasReal ? spread * .65 : spread);
      return tint(colours[s.colour].map(v => v * mult), seed + k, noiseSpread);
    },
    ...Object.fromEntries(Object.entries(colours).map(([name, c]) => [name, (k = 0, spread = .08, times = 1) =>
      tint(c.map(v => v * times), seed + k, hasReal ? spread * .65 : spread)]))});

  // Where an entry stands: the entry with `at`, `turn` and `lift` (and, set on a piece, its parent and its place among its kind
  // there), or null when it cannot be placed.
  const resolve = (entry, depth = 0) => {
    const k = KINDS[entry?.kind], room = rooms.get(entry?.room);
    if (!k || !room || depth > 2) return null;
    const floor = room.floor * I.floorRise;
    if (k.standing === 'solid' || k.standing === 'walk-over') return Array.isArray(entry.at) ? {...entry, turn: entry.turn || 0, lift: floor} : null;
    if (k.standing === 'wall-hung') {
      // on the wall's face on the room's side, facing the room
      const axis = entry.wall === 'a' ? 'a' : 'd', side = room[axis][0] >= entry.line - 1e-6 ? 1 : -1, onFace = entry.line + side * I.wall / 2, mid = (entry.along[0] + entry.along[1]) / 2;
      return axis === 'a' ? {...entry, at: [onFace, mid], turn: side * Math.PI / 2, lift: floor} : {...entry, at: [mid, onFace], turn: side > 0 ? Math.PI : 0, lift: floor};
    }
    const siblings = I.furniture.filter(x => x.on === entry.on && x.kind === entry.kind), place = {index: siblings.indexOf(entry), count: siblings.length};
    if (entry.on === 'mantel') {
      // (centred on the part of the shelf in front of the breast's face, `deep` from it to the shelf's front edge: the rest is in the stone)
      const fp = I.fireplace, face = fp.a + fp.breast.depth, deep = MANTEL.depth - MANTEL.into;
      return {...entry, ...place, at: [face + deep / 2, fp.d], turn: Math.PI / 2, lift: floor + fp.mantel, parent: {kind: 'mantel', deep}};
    }
    const parent = resolve(byId.get(entry.on), depth + 1);
    if (!parent) return null;
    const pk = KINDS[parent.kind];
    return {...entry, ...place, at: parent.at, turn: parent.turn, lift: pk.standing === 'wall-hung' ? parent.lift : parent.lift + (pk.seat ?? pk.height), parent};
  };

  // Every piece's geometries by mesh, and the range of vertices each piece has in each.
  // (each piece made first; one that fails takes every piece set on it, directly or through a chain, with it, so nothing is drawn
  // standing on a piece that is not there and the walker's plan can leave them all out: withoutPieces)
  const lists = {wood: [], cloth: [], rug: [], porcelain: [], metal: [], wicker: [], stone: [], glass: [], atlas: [], pictures: [], shades: []};
  const counts = {wood: 0, cloth: 0, rug: 0, porcelain: 0, metal: 0, wicker: 0, stone: 0, glass: 0, atlas: 0, pictures: 0, shades: 0};
  const ranges = new Map(), scene = {interior: I, treads, plain}, shipParts = {};
  const why = new Map(), makes = [];
  for (const entry of entries) {
    const recipe = Object.hasOwn(recipes, entry?.kind) ? recipes[entry.kind] : null;
    if (!recipe) { why.set(entry?.id, `no recipe for ${entry?.kind}`); continue; }
    try {
      const where = resolve(entry);
      if (!where) throw new Error('it cannot be placed');
      const made = recipe(kit, where, paletteFor(idSeed(entry.id)), scene);
      for (const k of Object.keys(made)) if (!lists[k]) throw new Error(`no mesh for ${k}`);
      makes.push([entry, made]);
    } catch (error) { why.set(entry.id, error?.message ?? String(error)); }
  }
  const skipped = [...withDependents(entries, [...why.keys()])];
  for (const id of skipped) if (!why.has(id)) why.set(id, `set on ${byId.get(id).on}, which was passed over`);
  for (const [entry, made] of makes) {
    if (why.has(entry.id)) { for (const list of Object.values(made)) for (const g of list) g.dispose(); continue; }
    const own = [];
    for (const [k, list] of Object.entries(made)) {
      let count=0;
      for(const g of list) {
        const part=g.userData.celestial, size=g.getAttribute('position').count;
        if(part) shipParts[part.name]={mesh:MESHES[k],first:counts[k]+count,count:size,knot:part.knot};
        count+=size;
      }
      own.push({mesh: MESHES[k], first: counts[k], count}); lists[k].push(...list); counts[k] += count;
    }
    ranges.set(entry.id, own);
  }
  if (skipped.length) console.warn(`The cabin's furniture passed over ${skipped.length} piece(s) it could not draw: ${skipped.map(id => `${id} (${why.get(id)})`).join(', ')}.`);
  const shadeRooms = new Set();
  for (const [id, own] of ranges) if (own.some(r => r.mesh === MESHES.shades)) shadeRooms.add(byId.get(id).room);
  if (shadeRooms.size > 1) {
    for (const list of Object.values(lists)) for (const g of list) g.dispose();
    throw new Error(`shades in two rooms: ${[...shadeRooms].join(', ')}`);
  }

  const object = new THREE.Group(); object.name = name; object.userData.pieces = ranges;
  // Shared realistic materials from buildInterior (`materials.*`), with legacy stone fallback if a caller passes only {surface, leafed}.
  const stoneMap = art?.surfaces?.stone ? {map: art.surfaces.stone} : {};
  const atlasMap = interiorArt?.surfaces?.['explorer-atlas']
    ? {map: interiorArt.surfaces['explorer-atlas']}
    : {};
  let ownStone = null, ownGlass = null, ownAtlas = null;
  const getStone = () => {
    if (materials.hearthstone) return materials.hearthstone;
    if (!ownStone) ownStone = light ? light.material(stoneMap)
      : new THREE.MeshLambertMaterial({...stoneMap, vertexColors: true, ...(flat ? {color: new THREE.Color().setRGB(1 / FLAT, 1 / FLAT, 1 / FLAT, THREE.LinearSRGBColorSpace)} : {})});
    return ownStone;
  };
  const getGlass = () => {
    if (materials.clearGlass) return materials.clearGlass;
    if (!ownGlass) ownGlass = light
      ? light.material(hasReal ? CLEAR_GLASS.real : CLEAR_GLASS.legacy)
      : new THREE.MeshLambertMaterial({...CLEAR_GLASS.lambert});
    return ownGlass;
  };
  const getAtlas = () => {
    if (materials.explorerAtlas) return materials.explorerAtlas;
    if (!ownAtlas) ownAtlas = light
      ? light.material({...atlasMap, ...(hasReal ? {sheen: .04, gloss: 10} : {})})
      : new THREE.MeshLambertMaterial({...atlasMap, vertexColors: true, ...(flat ? {color: new THREE.Color().setRGB(1 / FLAT, 1 / FLAT, 1 / FLAT, THREE.LinearSRGBColorSpace)} : {})});
    return ownAtlas;
  };
  // The shades' own: one colour for the mesh, set by setLight; double-sided, as an open cone is seen inside and out.
  const shadeMaterial = lists.shades.length ? new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide, fog: false}) : null;
  const material = {
    wood: materials.wood ?? materials.surface,
    cloth: materials.cloth ?? materials.leafed,
    rug: materials.rug ?? materials.cloth ?? materials.leafed,
    porcelain: materials.porcelain ?? getStone(),
    metal: materials.metal ?? materials.wood ?? materials.surface,
    wicker: materials.wicker ?? materials.wood ?? materials.surface,
    stone: lists.stone.length ? getStone() : null,
    glass: lists.glass.length ? getGlass() : null,
    atlas: lists.atlas.length ? getAtlas() : null,
    pictures: materials.wallArt ?? materials.surface,
    shades: shadeMaterial,
  };
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const g = mergeGeometries(THREE, list); for (const x of list) x.dispose();
    const m = new THREE.Mesh(g, material[k]); m.name = MESHES[k]; object.add(m);
    // Ray hits retain the vertex indices of each piece in the merged mesh.
    m.userData.walkOverRanges = entries.filter(e => KINDS[e.kind]?.standing === 'walk-over')
      .flatMap(e => ranges.get(e.id) ?? []).filter(range => range.mesh === m.name);
  }
  if(shipParts.knot) object.userData.celestial=miniature(object,shipParts);
  const pieceBox = id => furnitureBounds(object, id);
  // ── the grounding: one patch a solid piece, merged into one mesh ──
  // A walk-over piece (a rug) the piece's middle stands on: the patch lies just over its top, not under it.
  const rugs = entries.filter(e => KINDS[e.kind]?.standing === 'walk-over' && ranges.has(e.id));
  const under = e => {
    const rug = rugs.find(r => { if (r.room !== e.room) return false; const [w, h] = sizeOf(r), c = Math.cos(r.turn || 0), s = Math.sin(r.turn || 0), x = e.at[0] - r.at[0], y = e.at[1] - r.at[1];
      return Math.abs(x * c + y * s) <= w / 2 && Math.abs(-x * s + y * c) <= h / 2; });
    return rug ? pieceBox(rug.id).z[1] : null;
  };
  const position = [], colour = [], index = [], grounded = new Map();
  const patchOf = e => {
    const room = rooms.get(e.room), first = position.length / 3, wall = I.wall / 2, z = (under(e) ?? room.floor * I.floorRise) + GROUND.lift;
    // (a vertex past a wall's face is brought to it, so the dark stops at the wall and shows nowhere past it, doorways included)
    const put = (a, d, alpha) => {
      position.push(Math.min(Math.max(a, room.a[0] + wall), room.a[1] - wall), z, -Math.min(Math.max(d, room.d[0] + wall), room.d[1] - wall)); colour.push(0, 0, 0, alpha);
    };
    // A triangle, wound to face up (three's y).
    const tri = (i, j, k) => {
      const at = n => [position[3 * (first + n)], position[3 * (first + n) + 2]], [A, B, C] = [i, j, k].map(at);
      (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) >= 0 ? index.push(first + i, first + j, first + k) : index.push(first + i, first + k, first + j);
    };
    if (ROUND.includes(e.kind)) {
      // a fan of rings: dark to the middle ring, nothing at the rim
      const rings = [[0, GROUND.dark], [GROUND.disc * .45, GROUND.dark], [GROUND.disc, 0]], n = 14;
      put(e.at[0], e.at[1], GROUND.dark);
      for (const [r, alpha] of rings.slice(1)) for (let k = 0; k < n; k++) put(e.at[0] + r * Math.cos(2 * Math.PI * k / n), e.at[1] + r * Math.sin(2 * Math.PI * k / n), alpha);
      const at = (ring, k) => 1 + ring * n + k % n;
      for (let k = 0; k < n; k++) tri(0, at(0, k), at(0, k + 1));
      for (let k = 0; k < n; k++) { tri(at(0, k), at(1, k), at(1, k + 1)); tri(at(0, k), at(1, k + 1), at(0, k + 1)); }
    } else {
      // a 3 × 3 cut about the turned footprint, the middle cell the footprint drawn in
      const [w, h] = sizeOf(e), cs = Math.cos(e.turn || 0), sn = Math.sin(e.turn || 0), R = GROUND.reach, k = GROUND.inner;
      const cuts = half => [-(half + R), -Math.max(half - k, 0), Math.max(half - k, 0), half + R], us = cuts(w / 2), vs = cuts(h / 2);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const inner = i > 0 && i < 3 && j > 0 && j < 3;
        put(e.at[0] + us[i] * cs - vs[j] * sn, e.at[1] + us[i] * sn + vs[j] * cs, inner ? GROUND.dark : 0);
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const v = 4 * j + i; tri(v, v + 1, v + 5); tri(v, v + 5, v + 4); }
    }
    grounded.set(e.id, {first, count: position.length / 3 - first});
  };
  for (const e of entries) if (KINDS[e.kind]?.standing === 'solid' && ranges.has(e.id) && !UNGROUNDED.includes(e.kind)) patchOf(e);
  let ground = null;
  if (grounded.size) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4)); g.setIndex(index);
    // Not lit: black with an alpha, blended over the floor (lifted just off it, and pulled toward the eye by its polygon offset) in the rooms'
    // own scene, never into the depth buffer, so it hides nothing drawn after it; nothing of it is in the overlay.
    ground = new THREE.Mesh(g, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1}));
    ground.name = 'grounding'; object.add(ground);
  }
  object.userData.grounding = grounded;

  // ── the shades' colour ──
  // The room's light at each shade but for its own lamp, as an unlit glass takes it (fittings.js): weighed at the shade's middle over four
  // sideways facings, and the frame's sum of them by lightSum. A neighbour's lamp is not in it: the shade follows its own room's lamp alone.
  const sideways = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]], mean = (ws, k) => ws.reduce((t, w) => t + w[k], 0) / ws.length;
  const atShades = (() => {
    const mesh = object.getObjectByName(MESHES.shades), ws = [];
    for (const [id, own] of ranges) for (const r of own) {
      if (r.mesh !== MESHES.shades) continue;
      const p = mesh.geometry.getAttribute('position'), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = r.first; i < r.first + r.count; i++) [p.getX(i), -p.getZ(i), p.getY(i)].forEach((v, c) => { lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); });
      const middle = lo.map((v, c) => (v + hi[c]) / 2);
      for (const n of sideways) ws.push(weightsAt(middle, n, byId.get(id).room));
    }
    return ws.length ? {day: mean(ws, 'day'), fire: mean(ws, 'fire'), lamp: 0, room: -1, spill: 0, spillRoom: -1} : null;
  })();
  // The dials as lightSum reads them, every value finite: refilled each frame, nothing allocated.
  const shadeAt = shadeRooms.size === 1 ? I.rooms.findIndex(r => r.id === [...shadeRooms][0]) : -1;
  const safe = {day: [0, 0, 0], fill: [0, 0, 0], fire: 0, lamps: new Float64Array(I.rooms.length)};
  function setLight(dials) {
    if (!shadeMaterial || !atShades) return;
    for (let c = 0; c < 3; c++) { safe.day[c] = finite(dials?.day?.[c]); safe.fill[c] = finite(dials?.fill?.[c]); }
    safe.fire = finite(dials?.fire); for (let i = 0; i < safe.lamps.length; i++) safe.lamps[i] = finite(dials?.lamps?.[i]);
    const level = clamp01(safe.lamps[shadeAt] ?? 0), [r, g, b] = [0, 1, 2].map(c => SHADE_PALE[c] * lightSum(safe, atShades, c) * (1 - level) + SHADE_WARM[c] * level);
    shadeMaterial.color.setRGB(r, g, b, THREE.LinearSRGBColorSpace);
  }
  setLight();
  const vertices = object.children.reduce((t, m) => t + m.geometry.getAttribute('position').count, 0);
  return {object, counts: {vertices, meshes: object.children.length}, pieceBox, skipped,
    // The frame's dials: the lit surfaces follow them through the shell's materials; the shades' colour is set here, from their room's
    // lamp and the light at the shades without it.
    setLight,
    // The lit surfaces given up (buildInterior's fallBack): wood and cloth take the shell's flat surface and its double-sided one, the
    // stone a Lambert of its own whose colour takes its lit tints back to the unlit ones. The shades and the grounding are not lit surfaces and carry on.
    fallBack(flat) {
      if (!light) return;
      if (ownStone) { ownStone.dispose(); ownStone = new THREE.MeshLambertMaterial({...stoneMap, vertexColors: true, color: new THREE.Color().setRGB(1 / FLAT, 1 / FLAT, 1 / FLAT, THREE.LinearSRGBColorSpace)}); }
      if (ownGlass) { ownGlass.dispose(); ownGlass = new THREE.MeshLambertMaterial({...CLEAR_GLASS.lambert}); }
      if (ownAtlas) { ownAtlas.dispose(); ownAtlas = new THREE.MeshLambertMaterial({...atlasMap, vertexColors: true, color: new THREE.Color().setRGB(1 / FLAT, 1 / FLAT, 1 / FLAT, THREE.LinearSRGBColorSpace)}); }
      const map = {
        [MESHES.wood]: flat.wood ?? flat.surface,
        [MESHES.cloth]: flat.cloth ?? flat.leafed,
        [MESHES.rug]: flat.rug ?? flat.cloth ?? flat.leafed,
        [MESHES.porcelain]: flat.porcelain ?? flat.hearthstone ?? ownStone,
        [MESHES.metal]: flat.metal ?? flat.wood ?? flat.surface,
        [MESHES.wicker]: flat.wicker ?? flat.wood ?? flat.surface,
        [MESHES.stone]: flat.hearthstone ?? ownStone,
        [MESHES.glass]: flat.clearGlass ?? ownGlass,
        [MESHES.pictures]: flat.wallArt ?? flat.surface,
        [MESHES.atlas]: flat.explorerAtlas ?? ownAtlas,
      };
      for (const m of object.children) if (map[m.name]) m.material = map[m.name];
    },
    dispose() { object.traverse(o => o.geometry?.dispose()); ownStone?.dispose(); ownGlass?.dispose(); ownAtlas?.dispose(); shadeMaterial?.dispose(); ground?.material.dispose(); }};
}

// Update just the tiny marked ranges of the original buffers. Keep immutable
// rest values so paused motion and closing the hood are exactly reversible.
function miniature(group,ranges) {
  function writer({mesh,first,count},attribute) {
    const target=group.getObjectByName(mesh).geometry.attributes[attribute];
    const rest=target.array.slice(first*3,(first+count)*3);
    return change=>{
      for(let i=0;i<count;i++) change(target,first+i,rest,i*3);
      target.clearUpdateRanges();
      target.addUpdateRange(first*3,count*3);
      target.needsUpdate=true;
    };
  }
  const paint=writer(ranges.stern,'color'), move=writer(ranges.thread,'position');
  const {knot}=ranges.knot;
  let lamp=1, seconds=0;
  return {
    knot,ranges,get lamp(){return lamp;},
    setLamp(value) {
      value=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
      if(lamp===value) return;
      lamp=value;
      paint((a,i,r,j)=>{
        const shade=1-lamp;
        a.setXYZ(i,r[j]*lamp+.055*shade,r[j+1]*lamp+.10*shade,r[j+2]*lamp+.14*shade);
      });
    },
    thread(time) {
      if(!Number.isFinite(time)||time===seconds) return;
      seconds=time;
      move((a,i,r,j)=>{
        const lift=Math.max(0,knot[2]-r[j+1]-.002)/.017;
        a.setY(i,r[j+1]+.003*lift*Math.sin(2.2*time));
        a.setZ(i,r[j+2]+.004*lift*Math.sin(1.6*time));
      });
    }
  };
}
