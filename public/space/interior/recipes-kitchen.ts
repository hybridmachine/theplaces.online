import {required} from '../../../shared/guards.ts';
import {mounted, supportingPiece} from './furniture-materials.ts';
import type {Recipes, Placement} from './model.ts';
import {DRESSER_COUNTER, DRESSER_SHELVES, RACK_RAILS, STONE_TILE, halves, put} from './furniture-materials.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {lined} from './furniture-forms.ts';

export const kitchenRecipes: Recipes = {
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
    const [hx, hy] = halves(e), {height: h} = KINDS[e.kind], seat = required(KINDS[e.kind].seat, e.kind + ' seat'), at = kit.placed(e), out = {};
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
    const at = kit.placed(e), w = (mounted(e).along[1] - mounted(e).along[0]) / 2, z = mounted(e).z, out = {}, iron = pal.surface('iron', 0, .05);
    put(out, 'iron', [
      ...kit.board(at, [-w, w], [-.06, -.042], [z - .014, z + .014], iron, {tuck: ['under']}),
      ...kit.board(at, [-w + .05, -w + .09], [-.06, 0], [z - .024, z + .024], iron, {skip: ['back']}),
      ...kit.board(at, [w - .09, w - .05], [-.06, 0], [z - .024, z + .024], iron, {skip: ['back']}),
    ]);
    return out;
  },
  // A pan hanging from the pan rail: iron handle down from the bar, spun copper or iron body facing into the kitchen.
  pan(kit, e, pal) {
    const rail = mounted(supportingPiece(e)), w = (rail.along[1] - rail.along[0]) / 2, i = e.index || 0, n = e.count || 1;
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
      const path = (l: number) => l < back ? [ry + R, rz - back + l]
        : l < back + over ? [ry + R * Math.cos((l - back) / R), rz + R * Math.sin((l - back) / R)]
          : [ry - R, rz - (l - back - over)];
      const pt = (s: number, t: number) => { const [y, z] = path(t * total); return [slot.cx + slot.hw - 2 * slot.hw * s, y, z]; };
      const free = (s: number, t: number) => { const l = t * total; return l < back ? .5 * (1 - l / back) : l < back + over ? 0 : (l - back - over) / front; };
      put(out, 'cloth', kit.drape(at, pt, 2 * slot.hw, total, pal.surface('cloth', i, .08, slot.times), {seed: pal.seed, free, folds: .016, cell: .08}));
      return out;
    }
    const hy = halves(supportingPiece(e))[1], at = kit.placed(e), out = {};
    const railY = -hy + .02, railZ = -.09, R = .017, back = .14, over = Math.PI * R, front = .26, total = back + over + front;
    const path = (l: number) => l < back ? [railY + R, railZ - back + l]
      : l < back + over ? [railY + R * Math.cos((l - back) / R), railZ + R * Math.sin((l - back) / R)]
      : [railY - R, railZ - (l - back - over)];
    const pointOf = (s: number, t: number) => { const [y, z] = path(t * total); return [.34 - .24 * s, y, z]; };
    const free = (s: number, t: number) => { const l = t * total; return l < back ? .5 * (1 - l / back) : l < back + over ? 0 : (l - back - over) / front; };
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
    const dish = (at: Placement, r = .11, h = .022) => kit.turned(at, [0, 0], [[0, 0], [r * .62, 0], [r * .62, 0], [r, h], [r * .92, h + .003], [r * .58, .008], [0, .008]],
      lined(glaze, 4), {segments: 10, tile: STONE_TILE});
    if (e.parent?.kind === 'dresser') {
      const i = e.index || 0, hy = halves(supportingPiece(e))[1], base = kit.placed(e), H = KINDS.dresser.height;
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
  }
};
