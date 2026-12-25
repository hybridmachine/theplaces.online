import {hasKey} from '../../../shared/guards.ts';
import {required} from '../../../shared/guards.ts';
import {mounted, supportingPiece} from './furniture-materials.ts';
import type {Recipes} from './model.ts';
import {BOOKSHELF_SHELVES, BOOKSHELF_SLOTS, DRESSER_COUNTER, STONE_TILE, UPHOLSTERY, WICKER_TILE, WINDOW_SQUAB, halves, pegsOf, put, smooth, upholsteryOf} from './furniture-materials.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {landingRail, lined, middleOf, picture, rug, shade, stairRail, table, upholstered} from './furniture-forms.ts';
import {subtractSpans} from './furniture-details.ts';

export const livingRecipes: Recipes = {
  rug: rug('rugRed', 'rugRed', .16),
  runner: rug('slate', 'slate', .09),
  doormat: rug('ochre', 'ochre', .06),
  'low-table': table({colour: 'darkOak', top: .04, leg: .025, inset: .07}),
  'side-table': table({colour: 'oak', leg: .02, inset: .05}),
  console: table({colour: 'darkOak', leg: .022, inset: .05, shelf: .18}),
  // A carcass open at the front with its insides darkened, an upright in the middle, five shelves (the lowest a plinth) and books.
  // Any slotted set-on instruments (globe, microscope, sextant) on this bookcase clear their own pockets out of the book runs.
  bookshelf(kit, e, pal, {interior}) {
    const [hx, hy] = halves(e), h = KINDS[e.kind].height, at = kit.placed(e), wood = pal.oak(0, .07), T = .03;
    const shut = {tuck: ['under', 'back', 'left', 'right']};
    const carcass = [...kit.box(at, [-hx, hx], [-hy, hy], [0, h], wood, {hollow: T, tuck: ['inside', 'back'], seed: pal.seed}),
      ...kit.board(at, [-T / 2, T / 2], [-hy + .01, hy - T], [T, h - T], wood, {tuck: ['left', 'right', 'back']})];
    const shelves = BOOKSHELF_SHELVES, spines = -hy + .025;
    const covers = [pal.rugRed(2, .12, .8), pal.ochre(3, .12, .85), pal.blue(4, .12, .8), pal.green(5, .12, .85), pal.linen(6, .06, .8), pal.darkOak(7, .1, 1.2)];
    const cutouts = (interior?.furniture || [])
      .filter(c => c && c.on === e.id && Object.hasOwn(BOOKSHELF_SLOTS, c.kind))
      .flatMap(c => hasKey(BOOKSHELF_SLOTS, c.kind) ? [BOOKSHELF_SLOTS[c.kind]] : []);
    const cloth: import("three").BufferGeometry[] = [];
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
    const front = -hy + .04, proud = front - .02, frame = {tuck: ['under'], skip: ['back']}, base = .09, top = h - .035;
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
    const at = kit.placed(e), w = (mounted(e).along[1] - mounted(e).along[0]) / 2, h = KINDS[e.kind].height / 2, z = mounted(e).z, wood = pal.oak(0, .07), pegs = pal.darkOak(1, .06);
    const out = kit.box(at, [-w, w], [-.025, 0], [z - h, z + h], wood, {skip: ['back'], seed: pal.seed});
    for (const x of pegsOf(mounted(e)).xs) {
      const peg = (u: number, v: number, s: number) => at(x + u, -.025 - s, z + v);   // the peg's z runs out of the board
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
  // Lying on its parent's top, a little askew; on a small desk stacked by index, on a side table tucked clear of any lamp.
  book(kit, e, pal) {
    if (e.parent?.kind === 'small-desk') {
      const i = e.index || 0, pos = i === 0 ? [.34, .06, 0] : [.33, .07, .032], turn = i === 0 ? .22 : -.15;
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
  // A cup: on the living room's low table a short post with a handle; on the dresser or a side table a spun china cup.
  cup(kit, e, pal) {
    if (e.parent?.kind === 'dresser' || e.parent?.kind === 'side-table') {
      const pk = e.parent.kind, i = e.index || 0;
      const offset = pk === 'side-table' ? [.11, -.10, 0]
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
    const at = kit.placed(e), weave = pal.surface('wicker', 0, .06, .88), bark = pal.darkOak(1, .08), cut = pal.oak(2, .06, .95), j = (k: number) => (pal.random(k) - .5) * .02;
    const wicker = kit.turned(at, [0, 0], [[0, 0], [.17, 0], [.17, 0], [.2, .04], [.215, .27], [.222, .3], [.205, .305], [.2, .29], [.18, .05], [0, .05]], lined(weave, 7), {tile: WICKER_TILE});
    const wood = [];
    for (const [k, [from, to, r]] of ([[[-.19, -.06, .12], [.19, -.04, .15], .055], [[-.18, .07, .13], [.17, .08, .12], .05], [[-.17, -.01, .26], [.19, .03, .28], .06],
      [[-.12, .1, .3], [.16, -.08, .35], .045]] as const).entries())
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
    const belly = .07, s = Math.min(1, (((e.parent && 'deep' in e.parent ? e.parent.deep : undefined) ?? 2 * belly) / 2 - .002) / belly), r = ([x, z]: number[]) => [x * s, z];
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
    const hooks = mounted(supportingPiece(e)), i = e.index || 0, pegs = pegsOf(hooks).coats, x0 = pegs[i % pegs.length], at = kit.placed(e), top = hooks.z + .03, long = KINDS.coat.height - .05;
    const stand = [.03, .13, .03][i % 3], [colour, times] = ([['green', .65], ['darkOak', 1.3], ['blue', .7]] as const)[i % 3];
    const pointOf = (s: number, t: number) => {
      const wide = .14 + .32 * smooth(t / .12) - .05 * Math.sin(Math.PI * Math.min(1, t / .85)) + .08 * smooth((t - .5) / .5), body = .35 + .65 * smooth(t / .3);
      const opening = 1 - .35 * smooth((t - .1) / .1) * Math.exp(-(((s - .5) / .07) ** 2));
      return [x0 + (.5 - s) * wide, -(.02 + (stand + .08 * Math.sin(Math.PI * s) * opening) * body), top - long * t];
    };
    return {cloth: kit.drape(at, pointOf, .5, long, pal[colour](0, .08, times), {seed: pal.seed, folds: .04})};
  },
  // A felt hat hung crown up on the middle peg (the peg under its brim, inside the crown), tipped toward the room.
  hat(kit, e, pal) {
    const hooks = mounted(supportingPiece(e)), at = kit.moved(kit.placed(e), [pegsOf(hooks).hat, -.17, hooks.z + .02], {tilt: .45});
    return {cloth: kit.turned(at, [0, 0], [[.085, 0], [.16, 0], [.165, .008], [.16, .014], [.09, .016], [.088, .02], [.085, .08], [.078, .11], [.06, .12], [0, .125]],
      pal.darkOak(0, .08, .9), {segments: 10})};
  },
  // A throw over the sofa's (or chair's) arm at its +x end, toward the front: from the seat up the arm's inside, over its roll and down its
  // outside, resting on the roll and folding where it hangs.
  throw(kit, e, pal) {
    const parent = supportingPiece(e);
    if (parent?.kind === 'daybed') {
      const [hx, hy] = halves(parent), at = kit.placed(e), out = {};
      const x0 = hx - .56, x1 = hx - .14, topY = hy - .12, frontY = -hy + .01, hang = .26, across = topY - frontY, total = across + hang;
      const path = (l: number) => l < across ? [topY - l, .022] : [frontY, .022 - (l - across)];
      const pt = (s: number, t: number) => { const [y, z] = path(t * total); return [x0 + (x1 - x0) * s, y, z]; };
      const free = (s: number, t: number) => { const l = t * total; return l <= across ? 0 : (l - across) / hang; };
      put(out, 'cloth', kit.drape(at, pt, x1 - x0, total, pal.surface('cloth', 0, .09, .62), {seed: pal.seed, free, folds: .035, cell: .09}));
      return out;
    }
    if (!UPHOLSTERY[parent?.kind]) throw new Error('a throw goes over a sofa\'s or chair\'s arm');
    const [hx, hy] = halves(parent), seat = required(KINDS[parent.kind].seat, parent.kind + ' seat'), {armR, armTop} = upholsteryOf(parent), at = kit.moved(kit.placed(e), [0, 0, -seat]);
    const off = .012, R = armR + off, cx = hx - armR, inside = armTop - seat - .04, over = Math.PI * R, hang = .32, length = inside + over + hang, [y0, y1] = [-hy + .08, .06];
    const path = (l: number) => l < inside ? [hx - 2 * armR - off, seat + .04 + l] : l < inside + over ? [cx + R * Math.cos(Math.PI - (l - inside) / R), armTop + R * Math.sin(Math.PI - (l - inside) / R)]
      : [hx + off, armTop - (l - inside - over)];
    const pointOf = (s: number, t: number) => { const [x, z] = path(t * length); return [x, y1 - (y1 - y0) * s, z]; };
    const free = (s: number, t: number) => { const l = t * length; return l < inside ? .5 * (1 - l / inside) : l < inside + over ? 0 : (l - inside - over) / hang; };
    return {cloth: kit.drape(at, pointOf, y1 - y0, length, pal.ochre(0, .1, .78), {seed: pal.seed, free, folds: .05, cell: .07})};
  },
  // A pair of boots on the bench's lower shelf, toes out: a foot and a shaft each.
  boots(kit, e, pal) {
    const at = kit.placed(e), bench = KINDS[supportingPiece(e).kind], shelf = .125 - (bench.seat ?? bench.height), leather = pal.darkOak(0, .08, .75), out = [];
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
    const kind = e.parent?.kind, n = e.count || 1, i = e.index || 0, at = kit.placed(e), jitter = (k: number) => (pal.random(k) - .5);
    const choices: Record<string, import('./model.ts').Pigment[]> = {sofa: ['ochre', 'rugRed', 'linen'], armchair: ['blue', 'ochre'], 'window-seat': ['blue', 'green'], daybed: ['blue', 'ochre']};
    const colours = choices[kind ?? ''] ?? ['linen'];
    const colour = pal[colours[(i + pal.seed) % colours.length]](0, .1, .9);
    if (kind === 'daybed') {
      const hy = halves(supportingPiece(e))[1], x = (i - (n - 1) / 2) * .72 - .12 + jitter(1) * .06;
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
      const hy = halves(supportingPiece(e))[1], x = (i - (n - 1) / 2) * .7 + jitter(1) * .06;
      const pose = i % 2 ? kit.moved(at, [x, jitter(2) * .05 - .16, 0], {turn: .3 + jitter(3) * .3, tilt: .1}) : kit.moved(at, [x, hy - .3, 0], {turn: jitter(3) * .2, tilt: .5});
      return {cloth: kit.cushion(pose, [-.18, .18], [0, .32], [0, .14], colour, {seed: pal.seed, bulge: .8, sag: .4, taper: .6, cuts: 4})};
    }
    const x = (i - (n - 1) / 2) * .62 + jitter(1) * .05, flat = kit.moved(at, [x, jitter(2) * .04, 0], {turn: jitter(3) * .25});
    return {cloth: kit.cushion(flat, [-.26, .26], [-.19, .19], [0, .12], colour, {seed: pal.seed})};
  }
};
