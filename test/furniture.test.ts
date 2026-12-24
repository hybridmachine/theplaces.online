import {hasKey, required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {KINDS, footprint, corners, solidObstacles, obstaclesOf, bareInterior, withoutPieces, piecesIn, withoutRooms} from '../shared/furniture.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const round = (f: {a:number[];d:number[]}) => f && {a: f.a.map(r2), d: f.d.map(r2)};
const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-9, `${x} vs ${y}`);
const interior = {
  rooms: [{id: 'living', floor: 0, a: [0, 9], d: [0, 6]}, {id: 'master', floor: 1, a: [0, 9], d: [0, 6]}],
  breasts: [{floor: 0, a: [0, .5], d: [2.5, 4.5]}],
  furniture: [],
};

test('a square-on piece keeps its size; a quarter turn swaps it', () => {
  const sofa = {id: 's', kind: 'sofa', room: 'living', at: [5, 3.5], turn: 0};
  assert.deepEqual(round(required(footprint(sofa), 'footprint result')), {a: [3.9, 6.1], d: [3.05, 3.95]});
  assert.deepEqual(round(required(footprint({...sofa, turn: Math.PI / 2}), 'footprint result')), {a: [4.55, 5.45], d: [2.4, 4.6]});
});
test('a turned piece gives the square-on rectangle that bounds it', () => {
  const f = required(footprint({id: 'c', kind: 'armchair', room: 'living', at: [2, 2], turn: Math.PI / 4}), 'f'), w = .85 * Math.SQRT2;
  near(f.a[1] - f.a[0], w); near(f.d[1] - f.d[0], w); near((f.a[0] + f.a[1]) / 2, 2);
});
test('corners are the turned rectangle, anticlockwise seen from above', () => {
  const c = required(corners({id: 's', kind: 'sofa', room: 'living', at: [5, 3.5], turn: Math.PI / 2}), 'c');
  assert.equal(c.length, 4);
  const xs = c.map(p => p[0]), ds = c.map(p => p[1]);
  near(Math.min(...xs), 4.55); near(Math.max(...xs), 5.45); near(Math.min(...ds), 2.4); near(Math.max(...ds), 4.6);
  assert.equal(corners({id: 'p', kind: 'picture'}), null);
});
test('only solid kinds become obstacles, on their room\'s floor', () => {
  const at = [3, 3], furn = [
    {id: 'rug1', kind: 'rug', room: 'living', at, size: [2, 3]},
    {id: 'pic', kind: 'picture', room: 'living', wall: 'a' as const, line: 0, along: [1, 2], z: 1.5},
    {id: 'tl', kind: 'table-lamp', room: 'living', on: 'sofa1'},
    {id: 'odd', kind: 'no-such-kind', room: 'living', at},
    {id: 'lost', kind: 'sofa', room: 'nowhere', at},
    {id: 'sofa1', kind: 'sofa', room: 'living', at},
    {id: 'bed', kind: 'sofa', room: 'master', at},
  ];
  const out = solidObstacles({...interior, furniture: furn});
  assert.equal(out.length, 2);
  assert.equal(out[0].id, 'sofa1'); assert.equal(out[0].floor, 0);
  assert.deepEqual(round(out[0]).a, [1.9, 4.1]);
  assert.equal(out[1].id, 'bed'); assert.equal(out[1].floor, 1);
  assert.deepEqual(Object.keys(out[0]).sort(), ['a', 'd', 'floor', 'id']);
});
test('obstaclesOf is the breasts followed by the furniture', () => {
  const i = {...interior, furniture: [{id: 's', kind: 'sofa', room: 'living', at: [4, 4]}]};
  const o = obstaclesOf(i);
  assert.equal(o.length, 2); assert.deepEqual(o[0], i.breasts[0]); assert.equal(o[1].id, 's');
});
test('an entry\'s own size overrides the kind\'s', () => {
  const e = {id: 'x', kind: 'sofa', room: 'living', at: [5, 5], size: [1, 2]};
  assert.deepEqual(round(required(footprint(e), 'footprint result')), {a: [4.5, 5.5], d: [4, 6]});
  assert.deepEqual(round(required(footprint({id: 'r', kind: 'rug', room: 'living', at: [5, 5], size: [4, 2]}), 'footprint result')), {a: [3, 7], d: [4, 6]});
});
test('bareInterior keeps the breasts and drops the furniture', () => {
  const i = {...interior, furniture: [{id: 's', kind: 'sofa', room: 'living', at: [4, 4]}]};
  const b = bareInterior(i);
  assert.deepEqual(b.obstacles, i.breasts);
  assert.equal(b.furniture.length, 0);
  assert.deepEqual(b.rooms, i.rooms);
  assert.ok(Object.isFrozen(b));
  assert.equal(i.furniture.length, 1);
});
test('bareInterior keeps a pre-furniture blueprint\'s own obstacles: its breasts stored there, with no breasts field', () => {
  const {breasts, furniture, ...old} = interior, legacy = {...old, obstacles: breasts};
  const b = bareInterior(legacy);
  assert.deepEqual(b.obstacles, breasts);
  assert.ok(Object.isFrozen(b));
});
test('withoutPieces drops the pieces named and everything set on them, and re-derives the obstacles', () => {
  const i = {...interior, furniture: [{id: 's', kind: 'sofa', room: 'living', at: [4, 4]}, {id: 't', kind: 'side-table', room: 'living', at: [7, 1]},
    {id: 'c', kind: 'cushion', room: 'living', on: 's'}, {id: 'l', kind: 'table-lamp', room: 'living', on: 't'}, {id: 'x', kind: 'cup', room: 'living', on: 'c'}]};
  Object.assign(i, {obstacles: obstaclesOf(i)});
  const w = withoutPieces(i, ['s']);
  assert.deepEqual(w.furniture.map(e => e.id), ['t', 'l']);
  assert.deepEqual(w.obstacles.map(o => o.id), [undefined, 't']);
  assert.deepEqual(w.obstacles, obstaclesOf(w));
  assert.ok(Object.isFrozen(w)); assert.equal(i.furniture.length, 5, 'the blueprint itself is untouched');
  assert.deepEqual(withoutPieces(i, []).obstacles, obstaclesOf(i));
});
test('footprint of an unknown kind is null and nothing throws', () => {
  assert.equal(footprint({id: 'q', kind: 'nope', room: 'living', at: [1, 1]}), null);
  assert.equal(footprint({id: 'q', kind: 'hooks', room: 'living'}), null);
  assert.equal(footprint({id: 'q', kind: 'book', room: 'living', on: 'mantel'}), null);
  assert.deepEqual(solidObstacles({rooms: [], breasts: []}), []);
  assert.ok(KINDS.sofa.standing === 'solid');
});

test('the kitchen and dining kinds have the right standings, heights and footprints', () => {
  for (const [k, size, h] of [
    ['sink-unit', [1.3, .6], .9], ['range', [1.0, .6], .9], ['worktop', [1.6, .6], .9], ['dresser', [1.2, .45], 2.0],
    ['kitchen-table', [1.5, .8], .75], ['dining-table', [1.8, .9], .75], ['chair', [.45, .45], .9], ['sideboard', [1.6, .45], .85],
  ] as const) {
    assert.equal(KINDS[k].standing, 'solid', k);
    assert.deepEqual(KINDS[k].size, size, k);
    assert.equal(KINDS[k].height, h, k);
  }
  assert.equal(KINDS.chair.seat, .45);
  assert.equal(KINDS['pan-rail'].standing, 'wall-hung'); assert.equal(KINDS['pan-rail'].height, .05);
  for (const [k, h] of [['pan', .3], ['kettle', .22], ['cloth', .05], ['jar', .18], ['breadboard', .03], ['loaf', .1], ['bowl', .1], ['plates', .12], ['cup', .09]] as const) {
    assert.equal(KINDS[k].standing, 'set-on', k);
    assert.equal(KINDS[k].height, h, k);
  }
  const ch = required(footprint({id: 'c', kind: 'chair', room: 'living', at: [4, 4], turn: Math.PI / 2}), 'ch');
  near(ch.a[1] - ch.a[0], .45); near(ch.d[1] - ch.d[0], .45);
  const dt = required(footprint({id: 'd', kind: 'dining-table', room: 'living', at: [4, 4], turn: Math.PI / 2}), 'dt');
  near(dt.a[1] - dt.a[0], .9); near(dt.d[1] - dt.d[0], 1.8);
});
test('piecesIn lists ids of pieces in the named rooms', () => {
  const i = {furniture: [
    {id: 'a', kind: 'sofa', room: 'living', at: [3, 3]},
    {id: 'b', kind: 'chair', room: 'kitchen', at: [4, 8]},
    {id: 'c', kind: 'chair', room: 'dining', at: [9, 8]},
  ]};
  assert.deepEqual(piecesIn(i, ['kitchen', 'dining']), ['b', 'c']);
  assert.deepEqual(piecesIn(i, ['hall']), []);
});
test('withoutRooms drops those rooms\' pieces and what is set on them, re-derives obstacles and empties furnishLater', () => {
  const i = {
    rooms: [{id: 'living', floor: 0, a: [0, 7], d: [0, 7]}, {id: 'kitchen', floor: 0, a: [2.5, 7], d: [7, 12]}, {id: 'dining', floor: 0, a: [7, 11], d: [7, 12]}],
    breasts: [{floor: 0, a: [0, .5], d: [2.5, 4.5]}],
    furnishLater: ['kitchen', 'dining'],
    furniture: [
      {id: 's', kind: 'sofa', room: 'living', at: [4, 4]},
      {id: 'kt', kind: 'kitchen-table', room: 'kitchen', at: [4.75, 9.5]},
      {id: 'b', kind: 'bowl', room: 'kitchen', on: 'kt'},
      {id: 'dt', kind: 'dining-table', room: 'dining', at: [9, 9.5]},
    ],
  };
  Object.assign(i, {obstacles: obstaclesOf(i)});
  const w = withoutRooms(i, ['kitchen', 'dining']);
  assert.deepEqual(w.furniture.map(e => e.id), ['s']);
  assert.deepEqual(w.obstacles, obstaclesOf(w));
  assert.deepEqual(w.furnishLater, []);
  assert.ok(Object.isFrozen(w)); assert.ok(Object.isFrozen(w.furnishLater));
});

test('the study, passage and master kinds have the right standings, heights and footprints', () => {
  for (const [k, size, h] of [
    ['desk', [1.8, .7], .75], ['wardrobe', [1.0, .6], 2.0], ['double-bed', [1.6, 2.05], 1.1], ['chest', [1.2, .45], .5],
  ] as const) {
    assert.equal(KINDS[k].standing, 'solid', k);
    assert.deepEqual(KINDS[k].size, size, k);
    assert.equal(KINDS[k].height, h, k);
  }
  for (const [k, h] of [['pillow', .14], ['blanket', .1]] as const) {
    assert.equal(KINDS[k].standing, 'set-on', k);
    assert.equal(KINDS[k].height, h, k);
  }
  const b = required(footprint({id: 'b', kind: 'double-bed', room: 'master', at: [14.5, 10.9], turn: 0}), 'b');
  near(b.a[1] - b.a[0], 1.6); near(b.d[1] - b.d[0], 2.05);
});
test('a piece set on the bed sits at its mattress, not its headboard', () => {
  assert.equal(KINDS['double-bed'].seat, .55);
});
test('withoutRooms with keepQueue keeps the other rooms queued', () => {
  const i = {
    rooms: [{id: 'living', floor: 0, a: [0, 7], d: [0, 7]}, {id: 'kitchen', floor: 0, a: [2.5, 7], d: [7, 12]}, {id: 'dining', floor: 0, a: [7, 11], d: [7, 12]}, {id: 'study', floor: 0, a: [11, 18], d: [0, 4]}],
    breasts: [{floor: 0, a: [0, .5], d: [2.5, 4.5]}],
    furnishLater: ['kitchen', 'dining', 'study'],
    furniture: [
      {id: 's', kind: 'sofa', room: 'living', at: [4, 4]},
      {id: 'kt', kind: 'kitchen-table', room: 'kitchen', at: [4.75, 9.5]},
      {id: 'dk', kind: 'desk', room: 'study', at: [13.8, .45]},
    ],
  };
  Object.assign(i, {obstacles: obstaclesOf(i)});
  const kept = withoutRooms(i, ['study'], {keepQueue: true});
  assert.deepEqual(kept.furniture.map(e => e.id), ['s', 'kt']);
  assert.deepEqual(kept.furnishLater, ['kitchen', 'dining']);
  assert.ok(Object.isFrozen(kept) && Object.isFrozen(kept.furnishLater));
  const emptied = withoutRooms(i, ['study']);
  assert.deepEqual(emptied.furnishLater, []);
});

test('the bathroom, laundry and pantry kinds have the right standings, heights and footprints', () => {
  for (const [k, size, h] of [
    ['basin', [.6, .45], .85], ['toilet', [.45, .7], .8], ['shower', [.9, .9], 2.0], ['bathtub', [1.7, .75], .6],
    ['wash-tub', [.9, .6], .85], ['drying-rack', [1.0, .45], 1.2], ['basket', [.45, .45], .4],
    ['pantry-shelf', [2.0, .35], 2.0], ['sack', [.5, .45], .6], ['crate', [.5, .45], .6],
  ] as const) {
    assert.equal(KINDS[k].standing, 'solid', k);
    assert.deepEqual(KINDS[k].size, size, k);
    assert.equal(KINDS[k].height, h, k);
    const f0 = required(footprint({id: k, kind: k, room: 'living', at: [4, 4], turn: 0}), 'f0');
    const f90 = required(footprint({id: k, kind: k, room: 'living', at: [4, 4], turn: Math.PI / 2}), 'f90');
    near(f0.a[1] - f0.a[0], size[0]); near(f0.d[1] - f0.d[0], size[1]);
    near(f90.a[1] - f90.a[0], size[1]); near(f90.d[1] - f90.d[0], size[0]);
  }
  assert.equal(KINDS['bath-mat'].standing, 'walk-over'); assert.equal(KINDS['bath-mat'].height, .015);
  const bm0 = required(footprint({id: 'bm', kind: 'bath-mat', room: 'living', at: [4, 4], turn: 0, size: [.9, .55]}), 'bm0');
  const bm90 = required(footprint({id: 'bm', kind: 'bath-mat', room: 'living', at: [4, 4], turn: Math.PI / 2, size: [.9, .55]}), 'bm90');
  near(bm0.a[1] - bm0.a[0], .9); near(bm0.d[1] - bm0.d[0], .55);
  near(bm90.a[1] - bm90.a[0], .55); near(bm90.d[1] - bm90.d[0], .9);
  assert.equal(KINDS['towel-rail'].standing, 'wall-hung'); assert.equal(KINDS['towel-rail'].height, .05);
  assert.equal(footprint({id: 'tr', kind: 'towel-rail', room: 'living'}), null);
  assert.equal(KINDS.towel.standing, 'set-on'); assert.equal(KINDS.towel.height, .6);
  assert.equal(footprint({id: 'tw', kind: 'towel', room: 'living', on: 'tr'}), null);
});

test('withoutRooms filters furnishUpper alongside furnishLater', () => {
  const i = {
    rooms: [{id: 'living', floor: 0, a: [0, 7], d: [0, 7]}, {id: 'kitchen', floor: 0, a: [2.5, 7], d: [7, 12]},
      {id: 'landing', floor: 1, a: [7, 11], d: [0, 7]}, {id: 'nook', floor: 1, a: [7, 11], d: [7, 12]}],
    breasts: [],
    furniture: [
      {id: 's', kind: 'sofa', room: 'living', at: [4, 4]},
      {id: 'kt', kind: 'kitchen-table', room: 'kitchen', at: [4.75, 9.5]},
      {id: 'ls', kind: 'window-seat', room: 'landing', at: [9.8, .315]},
      {id: 'nc', kind: 'armchair', room: 'nook', at: [8.45, 10.7]},
    ],
    furnishLater: ['kitchen'],
    furnishUpper: ['landing', 'nook'],
  };
  Object.assign(i, {obstacles: obstaclesOf(i)});
  const kept = withoutRooms(i, ['nook'], {keepQueue: true});
  assert.deepEqual(kept.furniture.map(e => e.id), ['s', 'kt', 'ls']);
  assert.deepEqual(kept.furnishLater, ['kitchen']);
  assert.deepEqual(kept.furnishUpper, ['landing']);
  assert.ok(Object.isFrozen(kept.furnishUpper));
  const emptied = withoutRooms(i, ['nook']);
  assert.deepEqual(emptied.furnishLater, []);
  assert.deepEqual(emptied.furnishUpper, []);
});

test('the part 4e upstairs kinds have the right standings, sizes, heights, extras and footprints', () => {
  for (const [k, size, h, extra] of [
    ['single-bed', [1.05, 2.0], 1.0, {seat: .55}],
    ['chest-of-drawers', [1.0, .5], .9, {}],
    ['small-desk', [1.2, .6], .75, {}],
    ['daybed', [2.0, .9], .75, {seat: .45}],
    ['floor-cushion', [.55, .55], .16, {}],
    ['telescope', [.65, .65], 1.45, {}],
    ['eave-bookshelf', [3.0, .35], 1.88, {}],
    ['sloped-bookshelf', [1.45, .35], 2.40, {sloped: true, minHeight: 1.5}],
  ] as const) {
    assert.equal(KINDS[k].standing, 'solid', k);
    assert.deepEqual(KINDS[k].size, size, k);
    assert.equal(KINDS[k].height, h, k);
    const kind = KINDS[k];
    for (const [ek, ev] of Object.entries(extra)) { assert.ok(hasKey(kind, ek)); assert.equal(kind[ek], ev, `${k}.${ek}`); }
    const f0 = required(footprint({id: k, kind: k, room: 'landing', at: [8.5, 3], turn: 0}), 'f0');
    const f90 = required(footprint({id: k, kind: k, room: 'landing', at: [8.5, 3], turn: Math.PI / 2}), 'f90');
    near(f0.a[1] - f0.a[0], size[0]); near(f0.d[1] - f0.d[0], size[1]);
    near(f90.a[1] - f90.a[0], size[1]); near(f90.d[1] - f90.d[0], size[0]);
  }
});

test('the part 4f upstairs kinds have the right standings, sizes, heights and footprints', () => {
  for (const [k, size, h] of [
    ['trunk', [.9, .5], .5],
    ['linen-press', [1.6, .45], 2.0],
    ['linen-shelf', [2.0, .35], 1.85],
  ] as const) {
    assert.equal(KINDS[k].standing, 'solid', k);
    assert.deepEqual(KINDS[k].size, size, k);
    assert.equal(KINDS[k].height, h, k);
    const f0 = required(footprint({id: k, kind: k, room: 'linen', at: [16.5, 10.7], turn: 0}), 'f0');
    const f90 = required(footprint({id: k, kind: k, room: 'linen', at: [16.5, 10.7], turn: Math.PI / 2}), 'f90');
    near(f0.a[1] - f0.a[0], size[0]); near(f0.d[1] - f0.d[0], size[1]);
    near(f90.a[1] - f90.a[0], size[1]); near(f90.d[1] - f90.d[0], size[0]);
  }
});

test('the floor-cabinet, potted-ivy and moth-orchid kinds have the right standings, sizes, heights and footprints', () => {
  assert.equal(KINDS['floor-cabinet'].standing, 'solid');
  assert.deepEqual(KINDS['floor-cabinet'].size, [1.22, .35]);
  assert.equal(KINDS['floor-cabinet'].height, .84);
  const f0 = required(footprint({id: 'fc', kind: 'floor-cabinet', room: 'study', at: [13.8, 3.75], turn: 0}), 'f0');
  const f90 = required(footprint({id: 'fc', kind: 'floor-cabinet', room: 'study', at: [13.8, 3.75], turn: Math.PI / 2}), 'f90');
  near(f0.a[1] - f0.a[0], 1.22); near(f0.d[1] - f0.d[0], .35);
  near(f90.a[1] - f90.a[0], .35); near(f90.d[1] - f90.d[0], 1.22);
  assert.equal(KINDS['potted-ivy'].standing, 'set-on');
  assert.equal(KINDS['potted-ivy'].height, 1.5);
  assert.equal(footprint({id: 'ivy', kind: 'potted-ivy', room: 'study', on: 'fc'}), null);
  assert.equal(KINDS['moth-orchid'].standing, 'set-on');
  assert.equal(KINDS['moth-orchid'].height, .58);
  assert.equal(footprint({id: 'orc', kind: 'moth-orchid', room: 'study', on: 'fc'}), null);
});

test('the globe, microscope and sextant kinds have set-on standing, expected heights and null footprints', () => {
  for (const [k, h] of [['globe', .32], ['microscope', .32], ['sextant', .28]] as const) {
    assert.equal(KINDS[k].standing, 'set-on', k);
    assert.equal(KINDS[k].height, h, k);
    assert.equal(footprint({id: k, kind: k, room: 'study', on: 'bookshelf-study-2'}), null, k);
  }
});

test('the pedestal and ship-in-a-bottle kinds have the right standings, sizes, heights and footprints', () => {
  assert.equal(KINDS.pedestal.standing, 'solid');
  assert.deepEqual(KINDS.pedestal.size, [.74, .42]);
  assert.equal(KINDS.pedestal.height, 1.1);
  const f0 = required(footprint({id: 'ped', kind: 'pedestal', room: 'sky-room', at: [1.25, 10.55], turn: 0}), 'f0');
  const f90 = required(footprint({id: 'ped', kind: 'pedestal', room: 'sky-room', at: [1.25, 10.55], turn: Math.PI / 2}), 'f90');
  near(f0.a[1] - f0.a[0], .74); near(f0.d[1] - f0.d[0], .42);
  near(f90.a[1] - f90.a[0], .42); near(f90.d[1] - f90.d[0], .74);
  assert.equal(KINDS['ship-in-a-bottle'].standing, 'set-on');
  assert.equal(KINDS['ship-in-a-bottle'].height, .36);
  assert.equal(footprint({id: 'sb', kind: 'ship-in-a-bottle', room: 'sky-room', on: 'ped'}), null);
});

test('the sky room explorer observatory kinds have the right standings, sizes, heights and footprints', () => {
  for (const [k, size, h] of [
    ['chart-table', [1.56, .54], .78],
    ['map-chest', [1.14, .48], .88],
    ['map-rack', [.40, .40], 1.05],
    ['floor-globe', [.56, .56], 1.38],
    ['observation-stool', [.36, .36], .54],
    ['explorer-trunk', [.96, .50], .54],
  ] as const) {
    assert.equal(KINDS[k].standing, 'solid', k);
    assert.deepEqual(KINDS[k].size, size, k);
    assert.equal(KINDS[k].height, h, k);
    const f0 = required(footprint({id: k, kind: k, room: 'sky-room', at: [3, 9], turn: 0}), 'f0');
    const f90 = required(footprint({id: k, kind: k, room: 'sky-room', at: [3, 9], turn: Math.PI / 2}), 'f90');
    near(f0.a[1] - f0.a[0], size[0]); near(f0.d[1] - f0.d[0], size[1]);
    near(f90.a[1] - f90.a[0], size[1]); near(f90.d[1] - f90.d[0], size[0]);
  }
  for (const [k, h] of [
    ['armillary', .46], ['table-chart', .10], ['bell-jar', .42], ['astrolabe', .32], ['star-atlas', .10], ['expedition-gear', .38],
  ] as const) {
    assert.equal(KINDS[k].standing, 'set-on', k);
    assert.equal(KINDS[k].height, h, k);
    assert.equal(footprint({id: k, kind: k, room: 'sky-room', on: 'sky-chart-table'}), null, k);
  }
  for (const [k, h] of [
    ['ships-wheel', .76], ['storm-painting', .96], ['ship-instruments', .42], ['chart-frame', .60],
    ['framed-map', .94], ['butterfly-case', .54], ['expedition-plate', .46], ['compass-panel', .64],
  ] as const) {
    assert.equal(KINDS[k].standing, 'wall-hung', k);
    assert.equal(KINDS[k].height, h, k);
    assert.equal(footprint({id: k, kind: k, room: 'sky-room', wall: 'd', line: 7, along: [2, 3], z: 1.8}), null, k);
  }
});
