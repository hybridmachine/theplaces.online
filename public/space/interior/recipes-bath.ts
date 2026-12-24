import {mounted, supportingPiece} from './furniture-materials.ts';
import type {Recipes, Placement} from './model.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {PANTRY_JARS_PER_SHELF, RACK_RAILS, STONE_TILE, WICKER_TILE, halves, put} from './furniture-materials.ts';
import {TUCK} from './furniture-kit.ts';
import {lined} from './furniture-forms.ts';
import {stadiumLoft} from './furniture-details.ts';

export const bathRecipes: Recipes = {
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
    const at = kit.placed(e), w = (mounted(e).along[1] - mounted(e).along[0]) / 2, z = mounted(e).z, out = {}, iron = pal.surface('iron', 0, .04);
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
      const rail = mounted(supportingPiece(e)), w = (rail.along[1] - rail.along[0]) / 2, i = e.index || 0;
      const cx = (i - ((e.count || 1) - 1) / 2) * .36 + (pal.random(1) - .5) * .05, hw = Math.min(.19, w - .08);
      const barY = -.07, R = .018, back = .38, over = Math.PI * R, front = .48, total = back + over + front;
      const path = (l: number) => l < back ? [barY + R, rail.z - back + l]
        : l < back + over ? [barY + R * Math.cos((l - back) / R), rail.z + R * Math.sin((l - back) / R)]
          : [barY - R, rail.z - (l - back - over)];
      const pt = (s: number, t: number) => { const [y, z] = path(t * total); return [cx + hw - 2 * hw * s, y, z]; };
      const free = (s: number, t: number) => { const l = t * total; return l < back ? .6 * (1 - l / back) : l < back + over ? 0 : (l - back - over) / front; };
      put(out, 'cloth', kit.drape(at, pt, 2 * hw, total, cloth, {seed: pal.seed, free, folds: .02, cell: .08}));
      return out;
    }
    if (e.parent?.kind === 'bathtub') {
      const hy = halves(supportingPiece(e))[1], y0 = -hy + .02, R = .03, inner = .18, over = Math.PI * R, outer = .24, total = inner + over + outer;
      const path = (l: number) => l < inner ? [y0 + R, -(inner - l)]
        : l < inner + over ? [y0 + R * Math.cos((l - inner) / R), R * Math.sin((l - inner) / R)]
          : [y0 - R, -(l - inner - over)];
      const pt = (s: number, t: number) => { const [y, z] = path(t * total); return [-.18 - .36 * s, y, z]; };
      const free = (s: number, t: number) => { const l = t * total; return l < inner ? .5 * (1 - l / inner) : l < inner + over ? 0 : (l - inner - over) / outer; };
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
    const makeCrate = (frame: Placement, cx: number, cy: number, ch: number, seed: number, times: number) => {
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
  }
};
