import {required} from '../../../shared/guards.ts';
import type {Recipes, Colour} from './model.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {NOOK_BOOK_FILL, STONE_TILE, halves, put} from './furniture-materials.ts';
import {TELESCOPE} from '../../../shared/lakeside-interior.ts';
import {TUCK} from './furniture-kit.ts';
import {ceilingHeight} from '../../../shared/interior.ts';
import {lined} from './furniture-forms.ts';
import {linenPalette, linens} from './furniture-details.ts';

export const upstairsRecipes: Recipes = {
  // ── upstairs landing and sky room pieces (Part 4e): tints through pal.surface, emitted under SURFACES[name].mesh ──
  // A timber daybed under the sky-room roof window: four square legs, slatted oak back and low end rails, tucked underside,
  // plump mattress top at `seat`, and two cylindrical end bolsters.
  daybed(kit, e, pal) {
    const [hx, hy] = halves(e), {height: h} = KINDS[e.kind], seat = required(KINDS[e.kind].seat, e.kind + ' seat'), at = kit.placed(e), out = {};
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
    const [hx, hy] = halves(e), {height: h} = KINDS[e.kind], seat = required(KINDS[e.kind].seat, e.kind + ' seat'), at = kit.placed(e), out = {};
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
      const pt = (s: number, t: number) => [x, side < 0 ? sideY1 - (sideY1 - sideY0) * s : sideY0 + (sideY1 - sideY0) * s, seat - drop * t];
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
    const knobAt = (x: number, z: number) => kit.turned(kit.moved(at, [x, fy - .014, z], {tilt: Math.PI / 2}), [0, 0], [[0, 0], [.008, 0], [.008, .012], [.014, .018], [.012, .026], [0, .028]], knob, {segments: 6});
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
    const backWood = (p: number[]) => wood(p).map(c => c * TUCK), shut = {tuck: ['under', 'back', 'left', 'right']};
    const floor = interior.rooms.find(r => r.id === e.room)?.floor ?? 1;
    const ceilAt = (x: number) => Math.min(ceilingHeight(interior, floor, at(x, -hy, 0)[1]), ceilingHeight(interior, floor, at(x, hy, 0)[1])) - .04;
    const hL = ceilAt(-hx), hR = ceilAt(hx);
    const quad = (p00: number[], p10: number[], p01: number[], p11: number[], n: number[], colour: Colour) => kit.grid(at, [[p00, p10], [p01, p11]], [[n, n], [n, n]], colour, .9);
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
    const clip = (x0: number, x1: number, minZ: number) => {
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
  }
};
