import {hasKey} from '../../../shared/guards.ts';
import {required} from '../../../shared/guards.ts';
import type {InteriorPlan} from '../../../shared/interior-plan.ts';
import type {Colour, FurnitureKit, Pigment, Palette, Placed, Placement} from './model.ts';
import {FRAME_WIDTH, PICTURES} from '../../../shared/lakeside-pictures.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {RAIL_RADIUS, RAIL_TILE, RUG_TILE, SHADE_FORM, halves, upholsteryOf} from './furniture-materials.ts';
import {TRIM} from './trim.ts';
import {TUCK} from './furniture-kit.ts';
import {framedAtlasPiece} from './furniture-details.ts';
import {roomAt} from '../../../shared/interior.ts';

// ── the recipes: (kit, entry, palette, {interior, treads, plain}) → {wood?: [geometry], cloth?: [geometry], stone?: [geometry], shades?: [geometry]} ──
// `entry` is resolved: `at`, `turn` and `lift` place it (kit.placed), a set-on one also carries its `parent` (resolved), its `index`
// among the pieces of its kind on that parent and their `count`. `palette.<colour>(k = 0, spread = .08, times = 1)` is that colour's
// tint function (times `times`), varied by the piece's seed plus k; `palette.seed` is the piece's seed and `palette.random(k)` a
// fixed number in [0, 1) from it. The last argument is the whole interior, the stair's tread count (for the newel's rail) and a `plain` kit
// (the same, its geometry not weighed by the light's field) for what the shades draw.
export const rug = (field: Pigment, border: Pigment, band: number) => (kit: FurnitureKit, e: Placed, pal: Palette) => {
  const [hx, hy] = halves(e);
  return {rug: kit.mat(kit.placed(e), [hx, hy], .01, pal[field](0, .06), pal[border](1, .06, .65), {band, seed: pal.seed, tile: RUG_TILE})};
};
// A table: a top board with broken edges, four posts, and on the console a lower shelf.
export const table = ({colour, top = .035, leg = .022, inset = .06, shelf = null}: {colour: Pigment; top?: number; leg?: number; inset?: number; shelf?: number | null}) => (kit: FurnitureKit, e: Placed, pal: Palette) => {
  const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), wood = pal[colour](0, .07), legs = pal[colour](1, .06, .9);
  const out = kit.box(at, [-hx, hx], [-hy, hy], [h - top, h], wood, {tuck: ['under'], seed: pal.seed});
  for (const x of [-1, 1]) for (const y of [-1, 1]) out.push(...kit.post(at, [x * (hx - inset), y * (hy - inset)], [0, h - top], leg, legs));
  if (shelf) out.push(...kit.board(at, [-hx + inset - leg, hx - inset + leg], [-hy + inset - leg, hy - inset + leg], [shelf, shelf + .025], wood, {tuck: ['under']}));
  return {wood: out};
};

// A sofa or armchair: feet, a frame under the seat, arms that are boxes with a roll along their tops, a back that is a box with a roll
// along its top (both rolls a little different piece by piece), seat cushions on the frame and back cushions leaning on the back.
export const upholstered = (kit: FurnitureKit, e: Placed, pal: Palette) => {
  const [hx, hy] = halves(e), {height: h, seat} = KINDS[e.kind], at = kit.placed(e), {colour, times, seats, backs, back, armR, backR, armTop} = upholsteryOf(e);
  if (seat === undefined) throw new Error('Missing seat height for ' + e.kind);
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
export const shade = (plain: FurnitureKit, at: Placement, [r0, z0]: readonly number[], [r1, z1]: readonly number[], colour: Colour, middle: readonly number[]) => {
  const {bands, away} = SHADE_FORM, [a, d] = at(0, 0, 0), toward = Math.atan2(middle[1] - d, middle[0] - a);
  const side = (p: readonly number[]) => { const facing = Math.cos(Math.atan2(p[1] - d, p[0] - a) - toward); return away + (1 - away) * (.5 + .5 * facing); };
  return plain.turned(at, [0, 0], bands.map(([t]) => [r0 + (r1 - r0) * t, z0 + (z1 - z0) * t]), (p, k) => colour(p).map(c => c * bands[k][1] * side(p)), {segments: 14});
};
export const middleOf = (I: InteriorPlan, id: string) => { const r = required(I.rooms.find(x => x.id === id), id); return [(r.a[0] + r.a[1]) / 2, (r.d[0] + r.d[1]) / 2]; };
// The inside of an open turned piece (profile points from `from` on) darker than its outside.
export const lined = (colour: Colour, from: number) => (p: number[], k: number) => k >= from ? colour(p).map(c => c * TUCK) : colour(p);

// A newel's turned profile [[radius, z], …]: from `base` a foot (`baseR` wide), a shaft, a block over `foot ± .1` where the rail meets it
// (`block` out from its middle), a neck and a cap at `top` (heights are absolute z, so the landing's posts stand on the landing floor).
// A post whose block reaches up into its neck (the landing's, its rail only .2 under its top) drops the neck's points that would fold the
// turning back down: a profile only ever rises.
export const newelProfile = (base: number, foot: number, top: number, block = .078, baseR = .06) => [[0, base], [baseR, base], [baseR, base], [baseR, base + .12], [.048, base + .16], [.045, foot - .16], [block, foot - .1], [block, foot - .1],
  [block, foot + .1], [block, foot + .1], [.05, foot + .13], [.045, top - .12], [.07, top - .08], [.07, top - .045], [.045, top - .015], [0, top]]
  .filter(([, z], k, all) => all.slice(0, k).every(([, below]) => below <= z + 1e-9));
// A baluster from `z0` up into the rail's middle at `top`.
export const balusterProfile = (z0: number, top: number) => [[0, z0], [.02, z0], [.02, z0], [.02, z0 + .05], [.014, z0 + .08], [.013, top - .06], [.018, top - .035], [0, top]];

// The stair's newel at its foot, a handrail from it up the flight's open side and a baluster on each tread beneath it (kit, the interior,
// the stair's tread count and the wood's tint). The rail's middle runs `height` above the treads' line, `inset` in from the flight's open
// side (a = stair.a[0]), up the whole flight inside the stairwell into the middle of the landing's top newel (landingRail); it is weighed
// in the room the newel stands in.
export function stairRail(kit: FurnitureKit, I: InteriorPlan, {treads, colour}: {treads: number; colour: Colour}) {
  const R = required(I.stairRail, 'stair rail'), a0 = I.stair.a[0] + R.inset, [d0, d1] = I.stair.d, rise = I.floorRise, run = (d1 - d0) / treads;
  const along = (d: number) => R.height + rise * (d - d0) / (d1 - d0), [na, nd] = R.newel, foot = along(nd), H = R.newelHeight;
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
export function landingRail(kit: FurnitureKit, I: InteriorPlan, e: Placed, {treads, colour}: {treads: number; colour: Colour}) {
  const R = required(I.stairRail, 'stair rail'), G = R.gallery, [d0, d1] = I.stair.d, rise = I.floorRise, run = (d1 - d0) / treads, tile = RAIL_TILE;
  const edge = I.stair.a[0], ra = edge - G.out, df = d0 - G.out, wall = I.stair.a[1] - I.wall / 2, [ta, td] = e.at, W = G.shoe.width;
  const rail = rise + R.height, top = rise + R.newelHeight, foot = rise + G.shoe.height;
  const block = Math.max(.078, Math.abs(ta - ra) + RAIL_RADIUS + .004), baseR = Math.max(.06, Math.max(ta - (edge - W), edge - ta) + .004);
  const at = kit.placed({at: [0, 0], room: e.room}), wood = [];
  const post = (x: number, y: number, b?: number, r?: number) => kit.turned(at, [x, y], newelProfile(rise, rail, top, b, r), colour, {segments: 10, tile, swapUv: true});
  const baluster = (x: number, y: number) => kit.turned(at, [x, y], balusterProfile(foot, rail), colour, {segments: 6, tile, swapUv: true});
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

export function picture(kit: FurnitureKit, e: Placed, pal: Palette) {
  if (!hasKey(PICTURES, e.id)) throw new Error('Unknown picture ' + e.id);
  const {frame, uv} = PICTURES[e.id];
  return framedAtlasPiece(kit, e, pal, uv, {frameW: FRAME_WIDTH, frame, surface: 'pictures'});
}
